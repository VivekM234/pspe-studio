export interface ContentAwareOptions {
  colorAdapt: number;    // 0..1
  rotationAdapt: boolean;
}

/**
 * Content-Aware Fill Workspace engine:
 * Searches exemplar patches inside `sampleMask` (green painted sampling region)
 * to reconstruct every pixel inside `targetMask` with boundary blending.
 */
export function contentAwareFill(
  srcPixels: Uint8ClampedArray,
  width: number,
  height: number,
  targetMask: Uint8ClampedArray,
  sampleMask: Uint8ClampedArray,
  options: ContentAwareOptions = { colorAdapt: 0.4, rotationAdapt: false }
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(srcPixels);

  // Collect valid sample anchor coordinates (strided for speed on large images)
  const samples: Array<{ x: number; y: number }> = [];
  const step = Math.max(2, Math.floor(Math.sqrt((width * height) / 4000)));
  for (let y = 4; y < height - 4; y += step) {
    for (let x = 4; x < width - 4; x += step) {
      const idx = y * width + x;
      if (sampleMask[idx] > 128 && targetMask[idx] < 64) {
        samples.push({ x, y });
      }
    }
  }

  // Fallback: if user cleared sample mask, sample any non-target pixel
  if (samples.length === 0) {
    for (let y = 4; y < height - 4; y += step) {
      for (let x = 4; x < width - 4; x += step) {
        if (targetMask[y * width + x] < 64) samples.push({ x, y });
      }
    }
  }
  if (samples.length === 0) return out;

  // Iterative onion-peel inward reconstruction so boundary structure propagates naturally
  const filled = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    filled[i] = targetMask[i] < 128 ? 1 : 0;
  }

  const maxPasses = Math.min(180, Math.max(width, height));
  for (let pass = 0; pass < maxPasses; pass++) {
    const frontier: number[] = [];
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if (filled[i] === 0 && (filled[i - 1] || filled[i + 1] || filled[i - width] || filled[i + width])) {
          frontier.push(i);
        }
      }
    }
    if (frontier.length === 0) break;

    for (const pos of frontier) {
      const px = pos % width;
      const py = (pos - px) / width;

      // Average known 3x3 neighborhood color around this frontier pixel
      let nr = 0;
      let ng = 0;
      let nb = 0;
      let nCnt = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const yy = py + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const xx = px + dx;
          if (xx < 0 || xx >= width) continue;
          const nPos = yy * width + xx;
          if (filled[nPos]) {
            const p4 = nPos * 4;
            nr += out[p4];
            ng += out[p4 + 1];
            nb += out[p4 + 2];
            nCnt++;
          }
        }
      }
      if (nCnt === 0) continue;
      nr /= nCnt;
      ng /= nCnt;
      nb /= nCnt;

      // Find best matching sample from `samples` (checking a deterministic subset for fast interactive response)
      let bestSample = samples[(px * 31 + py * 17) % samples.length];
      let bestErr = Infinity;
      const checks = Math.min(28, samples.length);
      const stride = Math.max(1, Math.floor(samples.length / checks));
      for (let s = pass % stride; s < samples.length; s += stride) {
        const cand = samples[s];
        const c4 = (cand.y * width + cand.x) * 4;
        const dr = srcPixels[c4] - nr;
        const dg = srcPixels[c4 + 1] - ng;
        const db = srcPixels[c4 + 2] - nb;
        const spatialPenalty = options.rotationAdapt ? 0 : Math.hypot(cand.x - px, cand.y - py) * 0.04;
        const err = dr * dr + dg * dg + db * db + spatialPenalty;
        if (err < bestErr) {
          bestErr = err;
          bestSample = cand;
        }
      }

      const s4 = (bestSample.y * width + bestSample.x) * 4;
      const d4 = pos * 4;
      const adapt = options.colorAdapt;
      out[d4] = Math.round(srcPixels[s4] * (1 - adapt) + (srcPixels[s4] * 0.6 + nr * 0.4) * adapt);
      out[d4 + 1] = Math.round(srcPixels[s4 + 1] * (1 - adapt) + (srcPixels[s4 + 1] * 0.6 + ng * 0.4) * adapt);
      out[d4 + 2] = Math.round(srcPixels[s4 + 2] * (1 - adapt) + (srcPixels[s4 + 2] * 0.6 + nb * 0.4) * adapt);
      out[d4 + 3] = 255;
    }

    for (const pos of frontier) filled[pos] = 1;
  }

  return out;
}

/** Neural Filter: Edge-Preserving Skin Smoothing */
export function applySkinSmoothing(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  smoothness = 0.65
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  const r = 3;
  const sigmaColor = 28 + smoothness * 24;
  const twoSigmaSq = 2 * sigmaColor * sigmaColor;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const cr = src[idx];
      const cg = src[idx + 1];
      const cb = src[idx + 2];

      let sr = 0;
      let sg = 0;
      let sb = 0;
      let wSum = 0;
      for (let dy = -r; dy <= r; dy++) {
        const ny = Math.max(0, Math.min(height - 1, y + dy));
        for (let dx = -r; dx <= r; dx++) {
          const nx = Math.max(0, Math.min(width - 1, x + dx));
          const nIdx = (ny * width + nx) * 4;
          const dr = src[nIdx] - cr;
          const dg = src[nIdx + 1] - cg;
          const db = src[nIdx + 2] - cb;
          const distSq = dr * dr + dg * dg + db * db;
          const w = Math.exp(-distSq / twoSigmaSq);
          sr += src[nIdx] * w;
          sg += src[nIdx + 1] * w;
          sb += src[nIdx + 2] * w;
          wSum += w;
        }
      }
      out[idx] = Math.round(cr * (1 - smoothness) + (sr / wSum) * smoothness);
      out[idx + 1] = Math.round(cg * (1 - smoothness) + (sg / wSum) * smoothness);
      out[idx + 2] = Math.round(cb * (1 - smoothness) + (sb / wSum) * smoothness);
    }
  }
  return out;
}

/** Neural Filter: Colorize Monochrome / B&W Photos */
export function applyColorize(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  warmth = 0.5,
  saturation = 0.7
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < height; y++) {
    const vPos = y / Math.max(1, height - 1);
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const lum = (0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2]) / 255;

      // Sky-blue upper highlights, warm skin/earth midtones, cool/green foliage shadows
      let tr = lum * (1.05 + warmth * 0.25);
      let tg = lum * (0.98 + (1 - vPos) * 0.04);
      let tb = lum * (0.86 + (1 - vPos) * 0.28);

      if (vPos < 0.42 && lum > 0.55) {
        tr *= 0.88;
        tg *= 0.96;
        tb *= 1.18;
      } else if (vPos > 0.6 && lum < 0.45) {
        tr *= 0.92;
        tg *= 1.06;
        tb *= 0.88;
      }

      const gray = lum * 255;
      out[idx] = Math.max(0, Math.min(255, Math.round(gray * (1 - saturation) + tr * 255 * saturation)));
      out[idx + 1] = Math.max(0, Math.min(255, Math.round(gray * (1 - saturation) + tg * 255 * saturation)));
      out[idx + 2] = Math.max(0, Math.min(255, Math.round(gray * (1 - saturation) + tb * 255 * saturation)));
      out[idx + 3] = src[idx + 3];
    }
  }
  return out;
}

/** Neural Filter: Depth Blur (Bokeh + Atmospheric Haze) */
export function applyDepthBlur(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  focalY = 0.55,
  focalSpan = 0.22,
  blurStrength = 6,
  haze = 0.12
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  for (let y = 0; y < height; y++) {
    const dist = Math.max(0, Math.abs(y / Math.max(1, height - 1) - focalY) - focalSpan);
    const factor = Math.min(1, dist * 2.2);
    const rad = Math.round(factor * blurStrength);
    if (rad <= 0 && haze <= 0) continue;

    for (let x = 0; x < width; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let cnt = 0;
      for (let dy = -rad; dy <= rad; dy += Math.max(1, Math.floor(rad / 2))) {
        const ny = Math.max(0, Math.min(height - 1, y + dy));
        for (let dx = -rad; dx <= rad; dx += Math.max(1, Math.floor(rad / 2))) {
          const nx = Math.max(0, Math.min(width - 1, x + dx));
          const nIdx = (ny * width + nx) * 4;
          sr += src[nIdx];
          sg += src[nIdx + 1];
          sb += src[nIdx + 2];
          cnt++;
        }
      }
      const idx = (y * width + x) * 4;
      const hMix = factor * haze;
      out[idx] = Math.min(255, Math.round((sr / cnt) * (1 - hMix) + 235 * hMix));
      out[idx + 1] = Math.min(255, Math.round((sg / cnt) * (1 - hMix) + 240 * hMix));
      out[idx + 2] = Math.min(255, Math.round((sb / cnt) * (1 - hMix) + 248 * hMix));
    }
  }
  return out;
}

/** Edit > Sky Replacement: automatic sky mask + foreground color/brightness relighting */
export function replaceSky(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  skyPixels: Uint8ClampedArray,
  relightStrength = 0.45,
  skyTempShift = 0
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  // Compute average color of replacement sky for foreground relighting
  let skyR = 0;
  let skyG = 0;
  let skyB = 0;
  const sampleCount = Math.max(1, Math.floor((width * height) / 64));
  for (let i = 0; i < width * height; i += 64) {
    const p4 = i * 4;
    skyR += skyPixels[p4];
    skyG += skyPixels[p4 + 1];
    skyB += skyPixels[p4 + 2];
  }
  skyR /= sampleCount;
  skyG /= sampleCount;
  skyB /= sampleCount;

  for (let y = 0; y < height; y++) {
    const vNorm = y / Math.max(1, height - 1);
    const verticalPrior = Math.max(0, 1 - vNorm / 0.72);
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = src[idx];
      const g = src[idx + 1];
      const b = src[idx + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const blueRatio = b >= g - 12 && b >= r - 18 ? 1 : 0.4;
      const skyScore = Math.max(0, Math.min(1, (lum * 1.15 - 0.35) * verticalPrior * 1.8 * blueRatio));
      const skyMask = Math.min(1, Math.max(0, (skyScore - 0.25) / 0.45));

      const sr = Math.max(0, Math.min(255, skyPixels[idx] + skyTempShift * 0.4));
      const sg = skyPixels[idx + 1];
      const sb = Math.max(0, Math.min(255, skyPixels[idx + 2] - skyTempShift * 0.4));

      // Relight foreground slightly toward new sky atmosphere
      const fr = r * (1 - relightStrength * 0.28) + skyR * (relightStrength * 0.28);
      const fg = g * (1 - relightStrength * 0.28) + skyG * (relightStrength * 0.28);
      const fb = b * (1 - relightStrength * 0.28) + skyB * (relightStrength * 0.28);

      out[idx] = Math.round(fr * (1 - skyMask) + sr * skyMask);
      out[idx + 1] = Math.round(fg * (1 - skyMask) + sg * skyMask);
      out[idx + 2] = Math.round(fb * (1 - skyMask) + sb * skyMask);
      out[idx + 3] = src[idx + 3];
    }
  }
  return out;
}
