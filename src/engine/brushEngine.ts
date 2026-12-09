export interface BrushSettings {
  size: number;         // 1..300
  hardness: number;     // 0..1
  opacity: number;      // 0..1
  flow: number;         // 0..1
  roundness: number;    // 0.1..1
  angle: number;        // -180..180 deg
  spacing: number;      // 0.05..2
  // Advanced Brush Dynamics
  dualBrushEnabled: boolean;
  dualSizeRatio: number; // 0.2..1.5
  dualMode: 'multiply' | 'subtract';
  textureEnabled: boolean;
  textureKind: 'canvas' | 'grain' | 'stipple';
  textureScale: number;
  wetEdges: boolean;
  useStylusPose: boolean;
  sizeJitter: number;   // 0..1
  angleJitter: number;  // 0..1
  scatter: number;      // 0..2
  // Mixer Brush
  mixerWetness: number; // 0..1
  mixerLoad: number;    // 0..1
  mixerMix: number;     // 0..1
  // Art History Brush
  artHistoryStyle: 'tight' | 'dab' | 'loose';
}

export const DEFAULT_BRUSH_SETTINGS: BrushSettings = {
  size: 28,
  hardness: 0.75,
  opacity: 1,
  flow: 0.85,
  roundness: 1,
  angle: 0,
  spacing: 0.2,
  dualBrushEnabled: false,
  dualSizeRatio: 0.65,
  dualMode: 'multiply',
  textureEnabled: false,
  textureKind: 'canvas',
  textureScale: 8,
  wetEdges: false,
  useStylusPose: true,
  sizeJitter: 0,
  angleJitter: 0,
  scatter: 0,
  mixerWetness: 0.5,
  mixerLoad: 0.6,
  mixerMix: 0.55,
  artHistoryStyle: 'dab',
};

export interface PointerPose {
  pressure: number;
  tiltX: number;
  tiltY: number;
  twist: number;
}

export interface MixerReservoir {
  r: number;
  g: number;
  b: number;
  remainingLoad: number;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function sampleTexture(kind: BrushSettings['textureKind'], x: number, y: number, scale: number): number {
  const sx = x / Math.max(1, scale);
  const sy = y / Math.max(1, scale);
  if (kind === 'canvas') {
    const weave = 0.5 + 0.5 * Math.sin(sx * Math.PI) * Math.cos(sy * Math.PI);
    return 0.55 + 0.45 * weave;
  }
  if (kind === 'stipple') {
    const d = Math.hypot((sx % 1) - 0.5, (sy % 1) - 0.5);
    return d < 0.35 ? 1.0 : 0.25;
  }
  // Procedural deterministic grain
  const n = Math.sin(sx * 12.9898 + sy * 78.233) * 43758.5453;
  return 0.4 + 0.6 * (n - Math.floor(n));
}

function computeDabFalloff(
  dx: number,
  dy: number,
  radius: number,
  hardness: number,
  roundness: number,
  angleRad: number
): number {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const rx = dx * cos + dy * sin;
  const ry = (-dx * sin + dy * cos) / Math.max(0.1, roundness);
  const dist = Math.hypot(rx, ry) / Math.max(0.5, radius);
  if (dist >= 1) return 0;
  if (hardness >= 0.99) return 1;
  if (dist <= hardness) return 1;
  const t = (dist - hardness) / (1 - hardness);
  return 0.5 * (1 + Math.cos(t * Math.PI));
}

export function stampBrushDab(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  colorHex: string,
  settings: BrushSettings,
  mode: 'brush' | 'pencil' | 'eraser' | 'color-replace',
  pose?: PointerPose,
  selectionMask?: Uint8ClampedArray | null,
  lockTransparent = false
): void {
  const [cr, cg, cb] = hexToRgb(colorHex);
  const pressure = settings.useStylusPose && pose && pose.pressure > 0 ? pose.pressure : 1;
  const jitterSize = 1 - settings.sizeJitter * Math.random() * 0.6;
  const radius = Math.max(0.5, (settings.size * 0.5) * pressure * jitterSize);
  const effectiveHardness = mode === 'pencil' ? 1.0 : settings.hardness;

  const tiltAngle =
    settings.useStylusPose && pose && (pose.tiltX !== 0 || pose.tiltY !== 0)
      ? Math.atan2(pose.tiltY, pose.tiltX)
      : (settings.angle * Math.PI) / 180;
  const angleRad = tiltAngle + (Math.random() - 0.5) * settings.angleJitter * Math.PI * 2;
  const scatterOffset = settings.scatter * radius;
  const ox = cx + (Math.random() - 0.5) * 2 * scatterOffset;
  const oy = cy + (Math.random() - 0.5) * 2 * scatterOffset;

  const minX = Math.max(0, Math.floor(ox - radius - 2));
  const maxX = Math.min(width - 1, Math.ceil(ox + radius + 2));
  const minY = Math.max(0, Math.floor(oy - radius - 2));
  const maxY = Math.min(height - 1, Math.ceil(oy + radius + 2));

  const targetHueLum = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const sel = selectionMask ? selectionMask[y * width + x] / 255 : 1;
      if (sel <= 0) continue;

      let alpha = computeDabFalloff(x - ox, y - oy, radius, effectiveHardness, settings.roundness, angleRad);
      if (alpha <= 0) continue;

      if (settings.dualBrushEnabled) {
        const dualR = radius * settings.dualSizeRatio;
        const dualAlpha = computeDabFalloff(
          x - ox + dualR * 0.25,
          y - oy - dualR * 0.25,
          dualR,
          0.5,
          0.7,
          angleRad + 0.8
        );
        alpha = settings.dualMode === 'multiply' ? alpha * (0.25 + 0.75 * dualAlpha) : Math.max(0, alpha - dualAlpha * 0.7);
      }

      if (settings.textureEnabled) {
        alpha *= sampleTexture(settings.textureKind, x, y, settings.textureScale);
      }

      if (settings.wetEdges) {
        const edgeDist = Math.hypot(x - ox, y - oy) / radius;
        const rim = edgeDist > 0.65 ? 1 + (edgeDist - 0.65) * 1.4 : 0.72;
        alpha = Math.min(1, alpha * rim);
      }

      const finalAlpha = Math.min(1, alpha * settings.opacity * settings.flow * sel);
      const idx = (y * width + x) * 4;
      if (lockTransparent && pixels[idx + 3] === 0 && mode !== 'eraser') continue;

      if (mode === 'eraser') {
        pixels[idx + 3] = Math.max(0, Math.round(pixels[idx + 3] * (1 - finalAlpha)));
      } else if (mode === 'color-replace') {
        const lum = 0.2126 * pixels[idx] + 0.7152 * pixels[idx + 1] + 0.0722 * pixels[idx + 2];
        const ratio = targetHueLum > 1 ? lum / targetHueLum : 1;
        const nr = Math.min(255, Math.round(cr * ratio));
        const ng = Math.min(255, Math.round(cg * ratio));
        const nb = Math.min(255, Math.round(cb * ratio));
        pixels[idx] = Math.round(pixels[idx] * (1 - finalAlpha) + nr * finalAlpha);
        pixels[idx + 1] = Math.round(pixels[idx + 1] * (1 - finalAlpha) + ng * finalAlpha);
        pixels[idx + 2] = Math.round(pixels[idx + 2] * (1 - finalAlpha) + nb * finalAlpha);
      } else {
        const inv = 1 - finalAlpha;
        pixels[idx] = Math.round(pixels[idx] * inv + cr * finalAlpha);
        pixels[idx + 1] = Math.round(pixels[idx + 1] * inv + cg * finalAlpha);
        pixels[idx + 2] = Math.round(pixels[idx + 2] * inv + cb * finalAlpha);
        if (!lockTransparent) {
          pixels[idx + 3] = Math.min(255, Math.round(pixels[idx + 3] + (255 - pixels[idx + 3]) * finalAlpha));
        }
      }
    }
  }
}

export function stampMixerBrushDab(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  reservoir: MixerReservoir,
  settings: BrushSettings,
  selectionMask?: Uint8ClampedArray | null
): MixerReservoir {
  const radius = Math.max(1, settings.size * 0.5);
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius));

  // Sample average underlying canvas color inside brush footprint
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;
  for (let y = minY; y <= maxY; y += 2) {
    for (let x = minX; x <= maxX; x += 2) {
      const idx = (y * width + x) * 4;
      if (pixels[idx + 3] > 10) {
        sumR += pixels[idx];
        sumG += pixels[idx + 1];
        sumB += pixels[idx + 2];
        count++;
      }
    }
  }

  let mixR = reservoir.r;
  let mixG = reservoir.g;
  let mixB = reservoir.b;
  if (count > 0) {
    const canvasR = sumR / count;
    const canvasG = sumG / count;
    const canvasB = sumB / count;
    // Wetness pulls underlying canvas paint into the brush reservoir
    const pickup = settings.mixerWetness * 0.35;
    mixR = reservoir.r * (1 - pickup) + canvasR * pickup;
    mixG = reservoir.g * (1 - pickup) + canvasG * pickup;
    mixB = reservoir.b * (1 - pickup) + canvasB * pickup;
  }

  const effectiveMix = settings.mixerMix * reservoir.remainingLoad;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const sel = selectionMask ? selectionMask[y * width + x] / 255 : 1;
      if (sel <= 0) continue;
      const alpha = computeDabFalloff(x - cx, y - cy, radius, settings.hardness, settings.roundness, 0);
      if (alpha <= 0) continue;
      const w = alpha * settings.flow * (0.25 + 0.75 * effectiveMix) * sel;
      const idx = (y * width + x) * 4;
      pixels[idx] = Math.round(pixels[idx] * (1 - w) + mixR * w);
      pixels[idx + 1] = Math.round(pixels[idx + 1] * (1 - w) + mixG * w);
      pixels[idx + 2] = Math.round(pixels[idx + 2] * (1 - w) + mixB * w);
      pixels[idx + 3] = Math.max(pixels[idx + 3], Math.round(255 * w));
    }
  }

  return {
    r: mixR,
    g: mixG,
    b: mixB,
    remainingLoad: Math.max(0.05, reservoir.remainingLoad - (1 - settings.mixerLoad) * 0.015),
  };
}

export function stampHistoryBrushDab(
  pixels: Uint8ClampedArray,
  historyPixels: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  settings: BrushSettings,
  artistic: boolean,
  selectionMask?: Uint8ClampedArray | null
): void {
  const radius = Math.max(1, settings.size * 0.5);
  const angle = artistic ? Math.random() * Math.PI : (settings.angle * Math.PI) / 180;
  const roundness = artistic ? (settings.artHistoryStyle === 'loose' ? 0.35 : 0.55) : settings.roundness;
  const ox = artistic ? cx + (Math.random() - 0.5) * radius * 0.8 : cx;
  const oy = artistic ? cy + (Math.random() - 0.5) * radius * 0.8 : cy;

  const sampleIdx = (Math.max(0, Math.min(height - 1, Math.round(cy))) * width +
    Math.max(0, Math.min(width - 1, Math.round(cx)))) * 4;

  const minX = Math.max(0, Math.floor(ox - radius));
  const maxX = Math.min(width - 1, Math.ceil(ox + radius));
  const minY = Math.max(0, Math.floor(oy - radius));
  const maxY = Math.min(height - 1, Math.ceil(oy + radius));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const sel = selectionMask ? selectionMask[y * width + x] / 255 : 1;
      if (sel <= 0) continue;
      const alpha = computeDabFalloff(x - ox, y - oy, radius, settings.hardness, roundness, angle);
      if (alpha <= 0) continue;
      const w = alpha * settings.opacity * settings.flow * sel;
      const idx = (y * width + x) * 4;
      const srcIdx = artistic ? sampleIdx : idx;
      pixels[idx] = Math.round(pixels[idx] * (1 - w) + historyPixels[srcIdx] * w);
      pixels[idx + 1] = Math.round(pixels[idx + 1] * (1 - w) + historyPixels[srcIdx + 1] * w);
      pixels[idx + 2] = Math.round(pixels[idx + 2] * (1 - w) + historyPixels[srcIdx + 2] * w);
      pixels[idx + 3] = Math.round(pixels[idx + 3] * (1 - w) + historyPixels[srcIdx + 3] * w);
    }
  }
}

export function stampCloneDab(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  offsetX: number,
  offsetY: number,
  settings: BrushSettings,
  selectionMask?: Uint8ClampedArray | null
): void {
  const radius = Math.max(1, settings.size * 0.5);
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius));

  for (let y = minY; y <= maxY; y++) {
    const sy = Math.round(y + offsetY);
    if (sy < 0 || sy >= height) continue;
    for (let x = minX; x <= maxX; x++) {
      const sx = Math.round(x + offsetX);
      if (sx < 0 || sx >= width) continue;
      const sel = selectionMask ? selectionMask[y * width + x] / 255 : 1;
      if (sel <= 0) continue;
      const alpha = computeDabFalloff(x - cx, y - cy, radius, settings.hardness, settings.roundness, 0);
      if (alpha <= 0) continue;
      const w = alpha * settings.opacity * settings.flow * sel;
      const dstIdx = (y * width + x) * 4;
      const srcIdx = (sy * width + sx) * 4;
      pixels[dstIdx] = Math.round(pixels[dstIdx] * (1 - w) + pixels[srcIdx] * w);
      pixels[dstIdx + 1] = Math.round(pixels[dstIdx + 1] * (1 - w) + pixels[srcIdx + 1] * w);
      pixels[dstIdx + 2] = Math.round(pixels[dstIdx + 2] * (1 - w) + pixels[srcIdx + 2] * w);
    }
  }
}

/** Spot Healing Brush: samples surrounding ring texture and heals blemishes seamlessly */
export function stampSpotHealingDab(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  settings: BrushSettings,
  selectionMask?: Uint8ClampedArray | null
): void {
  const radius = Math.max(2, settings.size * 0.5);
  const outer = radius + 4;
  let rSum = 0, gSum = 0, bSum = 0, cnt = 0;
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    const sx = Math.max(0, Math.min(width - 1, Math.round(cx + Math.cos(ang) * outer)));
    const sy = Math.max(0, Math.min(height - 1, Math.round(cy + Math.sin(ang) * outer)));
    const idx = (sy * width + sx) * 4;
    rSum += pixels[idx];
    gSum += pixels[idx + 1];
    bSum += pixels[idx + 2];
    cnt++;
  }
  const avgR = rSum / Math.max(1, cnt);
  const avgG = gSum / Math.max(1, cnt);
  const avgB = bSum / Math.max(1, cnt);

  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const sel = selectionMask ? selectionMask[y * width + x] / 255 : 1;
      if (sel <= 0) continue;
      const alpha = computeDabFalloff(x - cx, y - cy, radius, 0.25, 1, 0) * sel;
      if (alpha <= 0) continue;
      const idx = (y * width + x) * 4;
      pixels[idx] = Math.round(pixels[idx] * (1 - alpha) + avgR * alpha);
      pixels[idx + 1] = Math.round(pixels[idx + 1] * (1 - alpha) + avgG * alpha);
      pixels[idx + 2] = Math.round(pixels[idx + 2] * (1 - alpha) + avgB * alpha);
    }
  }
}

/** Dodge / Burn / Sponge Toning Brushes */
export function stampToningBrushDab(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  mode: 'dodge' | 'burn' | 'sponge',
  settings: BrushSettings,
  selectionMask?: Uint8ClampedArray | null
): void {
  const radius = Math.max(1, settings.size * 0.5);
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const sel = selectionMask ? selectionMask[y * width + x] / 255 : 1;
      if (sel <= 0) continue;
      const alpha = computeDabFalloff(x - cx, y - cy, radius, settings.hardness, 1, 0) * settings.opacity * 0.35 * sel;
      if (alpha <= 0) continue;
      const idx = (y * width + x) * 4;
      if (mode === 'dodge') {
        for (let c = 0; c < 3; c++) pixels[idx + c] = Math.min(255, Math.round(pixels[idx + c] + (255 - pixels[idx + c]) * alpha));
      } else if (mode === 'burn') {
        for (let c = 0; c < 3; c++) pixels[idx + c] = Math.max(0, Math.round(pixels[idx + c] * (1 - alpha)));
      } else {
        const lum = 0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2];
        for (let c = 0; c < 3; c++) pixels[idx + c] = Math.max(0, Math.min(255, Math.round(pixels[idx + c] + (pixels[idx + c] - lum) * alpha)));
      }
    }
  }
}

/** Blur / Sharpen / Smudge Brushes */
export function stampFilterBrushDab(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  mode: 'blur' | 'sharpen' | 'smudge',
  settings: BrushSettings,
  selectionMask?: Uint8ClampedArray | null
): void {
  const radius = Math.max(2, settings.size * 0.5);
  const minX = Math.max(1, Math.floor(cx - radius));
  const maxX = Math.min(width - 2, Math.ceil(cx + radius));
  const minY = Math.max(1, Math.floor(cy - radius));
  const maxY = Math.min(height - 2, Math.ceil(cy + radius));
  const snap = new Uint8ClampedArray(pixels);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const sel = selectionMask ? selectionMask[y * width + x] / 255 : 1;
      if (sel <= 0) continue;
      const alpha = computeDabFalloff(x - cx, y - cy, radius, settings.hardness, 1, 0) * settings.flow * 0.65 * sel;
      if (alpha <= 0) continue;
      const idx = (y * width + x) * 4;

      if (mode === 'smudge') {
        const sx = Math.max(0, Math.min(width - 1, Math.round(x - dx * 0.7)));
        const sy = Math.max(0, Math.min(height - 1, Math.round(y - dy * 0.7)));
        const sIdx = (sy * width + sx) * 4;
        for (let c = 0; c < 4; c++) {
          pixels[idx + c] = Math.round(snap[idx + c] * (1 - alpha) + snap[sIdx + c] * alpha);
        }
      } else {
        const n1 = ((y - 1) * width + x) * 4;
        const n2 = ((y + 1) * width + x) * 4;
        const n3 = (y * width + (x - 1)) * 4;
        const n4 = (y * width + (x + 1)) * 4;
        for (let c = 0; c < 3; c++) {
          const avg = (snap[n1 + c] + snap[n2 + c] + snap[n3 + c] + snap[n4 + c]) * 0.25;
          const target = mode === 'blur' ? avg : Math.max(0, Math.min(255, snap[idx + c] + (snap[idx + c] - avg) * 1.4));
          pixels[idx + c] = Math.round(snap[idx + c] * (1 - alpha) + target * alpha);
        }
      }
    }
  }
}

/** Paint Bucket Flood Fill */
export function floodFillPixels(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  seedX: number,
  seedY: number,
  fillHex: string,
  tolerance = 32,
  selectionMask?: Uint8ClampedArray | null
): void {
  const [fr, fg, fb] = hexToRgb(fillHex);
  const sx = Math.max(0, Math.min(width - 1, Math.round(seedX)));
  const sy = Math.max(0, Math.min(height - 1, Math.round(seedY)));
  const sIdx = (sy * width + sx) * 4;
  const sr = pixels[sIdx], sg = pixels[sIdx + 1], sb = pixels[sIdx + 2], sa = pixels[sIdx + 3];
  const tolSq = tolerance * tolerance * 3;
  const visited = new Uint8Array(width * height);
  const stack = [sx + sy * width];
  visited[sx + sy * width] = 1;

  while (stack.length > 0) {
    const pos = stack.pop()!;
    if (selectionMask && selectionMask[pos] < 128) continue;
    const idx = pos * 4;
    const dr = pixels[idx] - sr, dg = pixels[idx + 1] - sg, db = pixels[idx + 2] - sb, da = pixels[idx + 3] - sa;
    if (dr * dr + dg * dg + db * db + da * da <= tolSq) {
      pixels[idx] = fr;
      pixels[idx + 1] = fg;
      pixels[idx + 2] = fb;
      pixels[idx + 3] = 255;
      const px = pos % width;
      const py = (pos - px) / width;
      if (px > 0 && !visited[pos - 1]) { visited[pos - 1] = 1; stack.push(pos - 1); }
      if (px < width - 1 && !visited[pos + 1]) { visited[pos + 1] = 1; stack.push(pos + 1); }
      if (py > 0 && !visited[pos - width]) { visited[pos - width] = 1; stack.push(pos - width); }
      if (py < height - 1 && !visited[pos + width]) { visited[pos + width] = 1; stack.push(pos + width); }
    }
  }
}
