export function computeHistogram(pixels: Uint8ClampedArray): Uint32Array {
  const hist = new Uint32Array(256);
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] === 0) continue;
    const l = Math.min(255, Math.round(0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]));
    hist[l]++;
  }
  return hist;
}

function withSelectionMask(
  src: Uint8ClampedArray,
  processed: Uint8ClampedArray,
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  if (!mask) return processed;
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < mask.length; i++) {
    const m = mask[i] / 255;
    const p4 = i * 4;
    out[p4] = Math.round(src[p4] * (1 - m) + processed[p4] * m);
    out[p4 + 1] = Math.round(src[p4 + 1] * (1 - m) + processed[p4 + 1] * m);
    out[p4 + 2] = Math.round(src[p4 + 2] * (1 - m) + processed[p4 + 2] * m);
    out[p4 + 3] = src[p4 + 3];
  }
  return out;
}

export function adjustBrightnessContrast(
  src: Uint8ClampedArray,
  brightness: number, // -100..100
  contrast: number,   // -100..100
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const bOff = brightness * 1.25;
  const cFactor = (259 * (contrast + 255)) / (255 * (259 - contrast));
  for (let i = 0; i < src.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const v = cFactor * (src[i + c] + bOff - 128) + 128;
      out[i + c] = Math.max(0, Math.min(255, Math.round(v)));
    }
    out[i + 3] = src[i + 3];
  }
  return withSelectionMask(src, out, mask);
}

export function adjustLevels(
  src: Uint8ClampedArray,
  inBlack: number, // 0..250
  gamma: number,   // 0.1..4
  inWhite: number, // 5..255
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const span = Math.max(1, inWhite - inBlack);
  const invGamma = 1 / Math.max(0.1, gamma);
  const lut = new Uint8Array(256);
  for (let v = 0; v < 256; v++) {
    const norm = Math.max(0, Math.min(1, (v - inBlack) / span));
    lut[v] = Math.round(Math.pow(norm, invGamma) * 255);
  }
  for (let i = 0; i < src.length; i += 4) {
    out[i] = lut[src[i]];
    out[i + 1] = lut[src[i + 1]];
    out[i + 2] = lut[src[i + 2]];
    out[i + 3] = src[i + 3];
  }
  return withSelectionMask(src, out, mask);
}

export function adjustCurves(
  src: Uint8ClampedArray,
  points: Array<{ x: number; y: number }>,
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const lut = new Uint8Array(256);
  for (let x = 0; x < 256; x++) {
    let seg = 0;
    while (seg < sorted.length - 2 && x > sorted[seg + 1].x) seg++;
    const p0 = sorted[seg];
    const p1 = sorted[Math.min(sorted.length - 1, seg + 1)];
    const t = p1.x === p0.x ? 0 : (x - p0.x) / (p1.x - p0.x);
    lut[x] = Math.max(0, Math.min(255, Math.round(p0.y + (p1.y - p0.y) * t)));
  }
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    out[i] = lut[src[i]];
    out[i + 1] = lut[src[i + 1]];
    out[i + 2] = lut[src[i + 2]];
    out[i + 3] = src[i + 3];
  }
  return withSelectionMask(src, out, mask);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 1) + 1) % 1;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    const tt = ((t % 1) + 1) % 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(h + 1 / 3) * 255),
    Math.round(hue2rgb(h) * 255),
    Math.round(hue2rgb(h - 1 / 3) * 255),
  ];
}

export function adjustHueSaturation(
  src: Uint8ClampedArray,
  hueDeg: number,     // -180..180
  saturation: number, // -100..100
  lightness: number,  // -100..100
  colorize = false,
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const hShift = hueDeg / 360;
  const sShift = saturation / 100;
  const lShift = lightness / 100;

  for (let i = 0; i < src.length; i += 4) {
    const [h, s, l] = rgbToHsl(src[i], src[i + 1], src[i + 2]);
    const nh = colorize ? ((hShift % 1) + 1) % 1 : h + hShift;
    const ns = colorize ? Math.max(0, Math.min(1, 0.5 + sShift * 0.5)) : Math.max(0, Math.min(1, s * (1 + sShift)));
    const nl = Math.max(0, Math.min(1, l + lShift * 0.5));
    const [r, g, b] = hslToRgb(nh, ns, nl);
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = src[i + 3];
  }
  return withSelectionMask(src, out, mask);
}

export function adjustColorBalance(
  src: Uint8ClampedArray,
  cyanRed: number,    // -100..100
  magentaGreen: number,
  yellowBlue: number,
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    out[i] = Math.max(0, Math.min(255, Math.round(src[i] + cyanRed * 1.2)));
    out[i + 1] = Math.max(0, Math.min(255, Math.round(src[i + 1] + magentaGreen * 1.2)));
    out[i + 2] = Math.max(0, Math.min(255, Math.round(src[i + 2] + yellowBlue * 1.2)));
    out[i + 3] = src[i + 3];
  }
  return withSelectionMask(src, out, mask);
}

export function applyInvert(src: Uint8ClampedArray, mask?: Uint8ClampedArray | null): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    out[i] = 255 - src[i];
    out[i + 1] = 255 - src[i + 1];
    out[i + 2] = 255 - src[i + 2];
    out[i + 3] = src[i + 3];
  }
  return withSelectionMask(src, out, mask);
}

export function applyDesaturate(src: Uint8ClampedArray, mask?: Uint8ClampedArray | null): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const g = Math.round(0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]);
    out[i] = g;
    out[i + 1] = g;
    out[i + 2] = g;
    out[i + 3] = src[i + 3];
  }
  return withSelectionMask(src, out, mask);
}

export function applyThreshold(src: Uint8ClampedArray, level = 128, mask?: Uint8ClampedArray | null): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const lum = 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
    const v = lum >= level ? 255 : 0;
    out[i] = v;
    out[i + 1] = v;
    out[i + 2] = v;
    out[i + 3] = src[i + 3];
  }
  return withSelectionMask(src, out, mask);
}

export function applyPosterize(src: Uint8ClampedArray, levels = 4, mask?: Uint8ClampedArray | null): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const n = Math.max(2, Math.round(levels));
  for (let i = 0; i < src.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      out[i + c] = Math.round((Math.round((src[i + c] / 255) * (n - 1)) / (n - 1)) * 255);
    }
    out[i + 3] = src[i + 3];
  }
  return withSelectionMask(src, out, mask);
}

/** Separable 2-Pass Gaussian Blur */
export function applyGaussianBlur(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  const r = Math.max(1, Math.round(radius));
  const sigma = Math.max(0.5, radius / 2);
  const kernel = new Float32Array(r * 2 + 1);
  let kSum = 0;
  for (let i = -r; i <= r; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + r] = w;
    kSum += w;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= kSum;

  const tmp = new Float32Array(src.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let k = -r; k <= r; k++) {
        const nx = Math.max(0, Math.min(width - 1, x + k));
        const idx = (y * width + nx) * 4;
        const w = kernel[k + r];
        sr += src[idx] * w;
        sg += src[idx + 1] * w;
        sb += src[idx + 2] * w;
        sa += src[idx + 3] * w;
      }
      const d = (y * width + x) * 4;
      tmp[d] = sr;
      tmp[d + 1] = sg;
      tmp[d + 2] = sb;
      tmp[d + 3] = sa;
    }
  }

  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let k = -r; k <= r; k++) {
        const ny = Math.max(0, Math.min(height - 1, y + k));
        const idx = (ny * width + x) * 4;
        const w = kernel[k + r];
        sr += tmp[idx] * w;
        sg += tmp[idx + 1] * w;
        sb += tmp[idx + 2] * w;
        sa += tmp[idx + 3] * w;
      }
      const d = (y * width + x) * 4;
      out[d] = Math.round(sr);
      out[d + 1] = Math.round(sg);
      out[d + 2] = Math.round(sb);
      out[d + 3] = Math.round(sa);
    }
  }
  return withSelectionMask(src, out, mask);
}

export function applyMotionBlur(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  angleDeg: number,
  distance: number,
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const steps = Math.max(2, Math.round(distance));
  const half = steps / 2;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let s = 0; s < steps; s++) {
        const off = s - half;
        const nx = Math.max(0, Math.min(width - 1, Math.round(x + dx * off)));
        const ny = Math.max(0, Math.min(height - 1, Math.round(y + dy * off)));
        const idx = (ny * width + nx) * 4;
        sr += src[idx];
        sg += src[idx + 1];
        sb += src[idx + 2];
        sa += src[idx + 3];
      }
      const d = (y * width + x) * 4;
      out[d] = Math.round(sr / steps);
      out[d + 1] = Math.round(sg / steps);
      out[d + 2] = Math.round(sb / steps);
      out[d + 3] = Math.round(sa / steps);
    }
  }
  return withSelectionMask(src, out, mask);
}

export function applyUnsharpMask(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  amount = 100, // 0..300%
  radius = 2,
  threshold = 0,
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  const blurred = applyGaussianBlur(src, width, height, radius);
  const out = new Uint8ClampedArray(src.length);
  const amt = amount / 100;
  for (let i = 0; i < src.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const diff = src[i + c] - blurred[i + c];
      out[i + c] = Math.abs(diff) >= threshold ? Math.max(0, Math.min(255, Math.round(src[i + c] + diff * amt))) : src[i + c];
    }
    out[i + 3] = src[i + 3];
  }
  return withSelectionMask(src, out, mask);
}

export function applyHighPass(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius = 4,
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  const blurred = applyGaussianBlur(src, width, height, radius);
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      out[i + c] = Math.max(0, Math.min(255, Math.round(128 + (src[i + c] - blurred[i + c]))));
    }
    out[i + 3] = src[i + 3];
  }
  return withSelectionMask(src, out, mask);
}

export function applyAddNoise(
  src: Uint8ClampedArray,
  amount = 15,
  monochromatic = false,
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const amp = amount * 2.55;
  for (let i = 0; i < src.length; i += 4) {
    const n1 = (Math.random() - 0.5) * 2 * amp;
    const n2 = monochromatic ? n1 : (Math.random() - 0.5) * 2 * amp;
    const n3 = monochromatic ? n1 : (Math.random() - 0.5) * 2 * amp;
    out[i] = Math.max(0, Math.min(255, Math.round(src[i] + n1)));
    out[i + 1] = Math.max(0, Math.min(255, Math.round(src[i + 1] + n2)));
    out[i + 2] = Math.max(0, Math.min(255, Math.round(src[i + 2] + n3)));
    out[i + 3] = src[i + 3];
  }
  return withSelectionMask(src, out, mask);
}

export function applyEmboss(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - 1);
      const y1 = Math.max(0, y - 1);
      const x2 = Math.min(width - 1, x + 1);
      const y2 = Math.min(height - 1, y + 1);
      const i1 = (y1 * width + x1) * 4;
      const i2 = (y2 * width + x2) * 4;
      const d = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        out[d + c] = Math.max(0, Math.min(255, 128 + src[i2 + c] - src[i1 + c]));
      }
      out[d + 3] = src[d + 3];
    }
  }
  return withSelectionMask(src, out, mask);
}

export function applyLiquifyBrush(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  radius: number,
  mode: 'warp' | 'bloat' | 'pucker' | 'twirl',
  strength = 0.55
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  const r = Math.max(8, radius);
  const minX = Math.max(0, Math.floor(cx - r));
  const maxX = Math.min(width - 1, Math.ceil(cx + r));
  const minY = Math.max(0, Math.floor(cy - r));
  const maxY = Math.min(height - 1, Math.ceil(cy + r));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const vx = x - cx;
      const vy = y - cy;
      const dist = Math.hypot(vx, vy);
      if (dist >= r) continue;

      const falloff = Math.pow(1 - dist / r, 2) * strength;
      let sx = x;
      let sy = y;

      if (mode === 'warp') {
        sx = x - dx * falloff;
        sy = y - dy * falloff;
      } else if (mode === 'bloat') {
        const s = 1 - falloff * 0.45;
        sx = cx + vx * s;
        sy = cy + vy * s;
      } else if (mode === 'pucker') {
        const s = 1 + falloff * 0.55;
        sx = cx + vx * s;
        sy = cy + vy * s;
      } else if (mode === 'twirl') {
        const a = falloff * 1.4;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        sx = cx + vx * cos - vy * sin;
        sy = cy + vx * sin + vy * cos;
      }

      const ix = Math.max(0, Math.min(width - 1, Math.round(sx)));
      const iy = Math.max(0, Math.min(height - 1, Math.round(sy)));
      const d4 = (y * width + x) * 4;
      const s4 = (iy * width + ix) * 4;
      out[d4] = src[s4];
      out[d4 + 1] = src[s4 + 1];
      out[d4 + 2] = src[s4 + 2];
      out[d4 + 3] = src[s4 + 3];
    }
  }
  return out;
}
