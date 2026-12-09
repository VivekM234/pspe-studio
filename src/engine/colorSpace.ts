export type ColorMode = 'RGB/8' | 'RGB/16' | 'RGB/32 HDR' | 'Lab/8';

export function srgbToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(lin: number): number {
  const clamped = Math.max(0, Math.min(1, lin));
  const s = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(s * 255);
}

function labF(t: number): number {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

function labInvF(t: number): number {
  const t3 = t * t * t;
  return t3 > 0.008856 ? t3 : (t - 16 / 116) / 7.787;
}

/** Convert sRGB [0..255] to CIE L*a*b* (D65): L in [0..100], a,b in [-128..127] */
export function srgbToLab(r: number, g: number, b: number): [number, number, number] {
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);

  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750;
  const z = (rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) / 1.08883;

  const fx = labF(x);
  const fy = labF(y);
  const fz = labF(z);

  const L = 116 * fy - 16;
  const a = 500 * (fx - fy);
  const bLab = 200 * (fy - fz);
  return [L, a, bLab];
}

/** Convert CIE L*a*b* (D65) back to sRGB [0..255] */
export function labToSrgb(L: number, a: number, bLab: number): [number, number, number] {
  const fy = (L + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - bLab / 200;

  const x = 0.95047 * labInvF(fx);
  const y = 1.0 * labInvF(fy);
  const z = 1.08883 * labInvF(fz);

  const rl = x * 3.2404542 + y * -1.5371385 + z * -0.4985314;
  const gl = x * -0.9692660 + y * 1.8760108 + z * 0.0415560;
  const bl = x * 0.0556434 + y * -0.2040259 + z * 1.0572252;

  return [linearToSrgb(rl), linearToSrgb(gl), linearToSrgb(bl)];
}

export function applyLabChannelShift(
  src: Uint8ClampedArray,
  lShift: number,
  aScale: number,
  bScale: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const [L, a, b] = srgbToLab(src[i], src[i + 1], src[i + 2]);
    const [r, g, bl] = labToSrgb(
      Math.max(0, Math.min(100, L + lShift)),
      a * aScale,
      b * bScale
    );
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = bl;
    out[i + 3] = src[i + 3];
  }
  return out;
}

export function rgba8ToFloat32(src: Uint8ClampedArray): Float32Array {
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 4) {
    out[i] = srgbToLinear(src[i]);
    out[i + 1] = srgbToLinear(src[i + 1]);
    out[i + 2] = srgbToLinear(src[i + 2]);
    out[i + 3] = src[i + 3] / 255;
  }
  return out;
}

/** ACES Filmic 32-bit HDR float tone mapping to 8-bit sRGB display buffer */
export function toneMapHdr32ToRgba8(
  hdr: Float32Array,
  exposureEV = 0,
  gamma = 1.0
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(hdr.length);
  const mult = Math.pow(2, exposureEV);
  const aces = (x: number) => {
    const a = 2.51;
    const b = 0.03;
    const c = 2.43;
    const d = 0.59;
    const e = 0.14;
    return Math.max(0, Math.min(1, (x * (a * x + b)) / (x * (c * x + d) + e)));
  };

  for (let i = 0; i < hdr.length; i += 4) {
    const r = Math.pow(aces(hdr[i] * mult), 1 / gamma);
    const g = Math.pow(aces(hdr[i + 1] * mult), 1 / gamma);
    const b = Math.pow(aces(hdr[i + 2] * mult), 1 / gamma);
    out[i] = linearToSrgb(r);
    out[i + 1] = linearToSrgb(g);
    out[i + 2] = linearToSrgb(b);
    out[i + 3] = Math.max(0, Math.min(255, Math.round(hdr[i + 3] * 255)));
  }
  return out;
}
