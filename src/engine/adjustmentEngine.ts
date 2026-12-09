/**
 * Adjustment layer engine: pure RGBA -> RGBA transforms driven by an AdjustmentSpec.
 * Alpha is always preserved. The optional `mask` (one byte per pixel, 0..255) lerps between the
 * original and the adjusted result, which is how layer masks and opacity are applied.
 */
import {
  adjustBrightnessContrast,
  adjustColorBalance,
  adjustCurves,
  adjustHueSaturation,
  applyInvert,
  applyPosterize,
  applyThreshold,
} from './filtersEngine';
import { setLum } from './blendModes';
import type { AdjustmentSpec, AdjustmentType, GradientStop } from './layerModel';

export const ADJUSTMENT_LABELS: Record<AdjustmentType, string> = {
  'brightness-contrast': 'Brightness/Contrast',
  levels: 'Levels',
  curves: 'Curves',
  'hue-saturation': 'Hue/Saturation',
  'color-balance': 'Color Balance',
  'black-white': 'Black & White',
  vibrance: 'Vibrance',
  exposure: 'Exposure',
  'photo-filter': 'Photo Filter',
  'gradient-map': 'Gradient Map',
  invert: 'Invert',
  threshold: 'Threshold',
  posterize: 'Posterize',
};

export const ADJUSTMENT_TYPES = Object.keys(ADJUSTMENT_LABELS) as AdjustmentType[];

export function defaultAdjustment(type: AdjustmentType): AdjustmentSpec {
  switch (type) {
    case 'brightness-contrast':
      return { type, brightness: 0, contrast: 0 };
    case 'levels':
      return { type, inBlack: 0, gamma: 1, inWhite: 255, outBlack: 0, outWhite: 255 };
    case 'curves':
      return { type, points: [{ x: 0, y: 0 }, { x: 255, y: 255 }] };
    case 'hue-saturation':
      return { type, hue: 0, saturation: 0, lightness: 0, colorize: false };
    case 'color-balance':
      return { type, cyanRed: 0, magentaGreen: 0, yellowBlue: 0 };
    case 'black-white':
      return { type, reds: 40, yellows: 60, greens: 40, cyans: 60, blues: 20, magentas: 80 };
    case 'vibrance':
      return { type, vibrance: 0, saturation: 0 };
    case 'exposure':
      return { type, exposure: 0, offset: 0, gamma: 1 };
    case 'photo-filter':
      return { type, color: '#ec8a00', density: 25, preserveLuminosity: true };
    case 'gradient-map':
      return { type, stops: [{ pos: 0, color: '#000000' }, { pos: 1, color: '#ffffff' }], reverse: false };
    case 'invert':
      return { type };
    case 'threshold':
      return { type, level: 128 };
    case 'posterize':
      return { type, levels: 4 };
  }
}

/** True when applying this spec would leave every pixel unchanged (lets the compositor skip it). */
export function isIdentityAdjustment(spec: AdjustmentSpec): boolean {
  switch (spec.type) {
    case 'brightness-contrast':
      return spec.brightness === 0 && spec.contrast === 0;
    case 'levels':
      return spec.inBlack === 0 && spec.inWhite === 255 && spec.gamma === 1 && spec.outBlack === 0 && spec.outWhite === 255;
    case 'curves':
      return spec.points.length < 2 || spec.points.every((p) => p.x === p.y);
    case 'hue-saturation':
      return !spec.colorize && spec.hue === 0 && spec.saturation === 0 && spec.lightness === 0;
    case 'color-balance':
      return spec.cyanRed === 0 && spec.magentaGreen === 0 && spec.yellowBlue === 0;
    case 'vibrance':
      return spec.vibrance === 0 && spec.saturation === 0;
    case 'exposure':
      return spec.exposure === 0 && spec.offset === 0 && spec.gamma === 1;
    case 'photo-filter':
      return spec.density === 0;
    default:
      return false;
  }
}

export function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  const full = c.length === 3 ? c.replace(/(.)/g, '$1$1') : c.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Lerp `src` toward `processed` by mask/255 (RGB only; alpha always kept from src). */
function finish(src: Uint8ClampedArray, processed: Uint8ClampedArray, mask?: Uint8ClampedArray | null): Uint8ClampedArray {
  if (!mask) return processed;
  const out = new Uint8ClampedArray(src.length);
  const n = Math.min(mask.length, src.length / 4);
  for (let p = 0; p < n; p++) {
    const m = mask[p] / 255;
    const i = p * 4;
    out[i] = src[i] + (processed[i] - src[i]) * m;
    out[i + 1] = src[i + 1] + (processed[i + 1] - src[i + 1]) * m;
    out[i + 2] = src[i + 2] + (processed[i + 2] - src[i + 2]) * m;
    out[i + 3] = src[i + 3];
  }
  return out;
}

function lutPass(src: Uint8ClampedArray, lut: Uint8Array | Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    out[i] = lut[src[i]];
    out[i + 1] = lut[src[i + 1]];
    out[i + 2] = lut[src[i + 2]];
    out[i + 3] = src[i + 3];
  }
  return out;
}

function levelsLut(inBlack: number, gamma: number, inWhite: number, outBlack: number, outWhite: number): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256);
  const span = Math.max(1, inWhite - inBlack);
  const g = Math.max(0.01, gamma);
  for (let v = 0; v < 256; v++) {
    const t = Math.min(1, Math.max(0, (v - inBlack) / span));
    lut[v] = outBlack + (outWhite - outBlack) * Math.pow(t, 1 / g);
  }
  return lut;
}

// --- Black & White ----------------------------------------------------------------------------

function blackWhite(src: Uint8ClampedArray, spec: Extract<AdjustmentSpec, { type: 'black-white' }>): Uint8ClampedArray {
  // Anchors every 60deg: red, yellow, green, cyan, blue, magenta, (red).
  const w = [spec.reds, spec.yellows, spec.greens, spec.cyans, spec.blues, spec.magentas].map((v) => v / 100);
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const r = src[i];
    const g = src[i + 1];
    const b = src[i + 2];
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    let gray = mn;
    if (mx > mn) {
      const d = mx - mn;
      let h: number;
      if (mx === r) h = ((g - b) / d + 6) % 6;
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      const k = Math.floor(h) % 6;
      const f = h - Math.floor(h);
      const weight = w[k] * (1 - f) + w[(k + 1) % 6] * f;
      gray = mn + d * weight;
    }
    out[i] = out[i + 1] = out[i + 2] = gray;
    out[i + 3] = src[i + 3];
  }
  return out;
}

// --- Vibrance ---------------------------------------------------------------------------------

function vibrance(src: Uint8ClampedArray, spec: Extract<AdjustmentSpec, { type: 'vibrance' }>): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const vib = spec.vibrance / 100;
  const sat = spec.saturation / 100;
  for (let i = 0; i < src.length; i += 4) {
    const r = src[i];
    const g = src[i + 1];
    const b = src[i + 2];
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const s = mx === 0 ? 0 : (mx - mn) / mx;
    // Vibrance acts mostly on muted colors; saturation acts uniformly.
    const amount = (1 + sat) * (1 + vib * (1 - s)) - 1;
    const avg = (r + g + b) / 3;
    out[i] = avg + (r - avg) * (1 + amount);
    out[i + 1] = avg + (g - avg) * (1 + amount);
    out[i + 2] = avg + (b - avg) * (1 + amount);
    out[i + 3] = src[i + 3];
  }
  return out;
}

// --- Exposure ---------------------------------------------------------------------------------

const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const linearToSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

function exposure(src: Uint8ClampedArray, spec: Extract<AdjustmentSpec, { type: 'exposure' }>): Uint8ClampedArray {
  const gain = Math.pow(2, spec.exposure);
  const invGamma = 1 / Math.max(0.01, spec.gamma);
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    let lin = srgbToLinear(v / 255) * gain + spec.offset;
    lin = Math.pow(Math.max(0, lin), invGamma);
    lut[v] = linearToSrgb(Math.min(1, lin)) * 255;
  }
  return lutPass(src, lut);
}

// --- Photo filter -----------------------------------------------------------------------------

function photoFilter(src: Uint8ClampedArray, spec: Extract<AdjustmentSpec, { type: 'photo-filter' }>): Uint8ClampedArray {
  const [fr, fg, fb] = hexToRgb(spec.color).map((v) => v / 255);
  const d = Math.max(0, Math.min(1, spec.density / 100));
  const out = new Uint8ClampedArray(src.length);
  const tinted: [number, number, number] = [0, 0, 0];
  const fixed: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < src.length; i += 4) {
    const r = src[i] / 255;
    const g = src[i + 1] / 255;
    const b = src[i + 2] / 255;
    tinted[0] = r * fr;
    tinted[1] = g * fg;
    tinted[2] = b * fb;
    let t = tinted;
    if (spec.preserveLuminosity) {
      setLum(tinted, 0.3 * r + 0.59 * g + 0.11 * b, fixed);
      t = fixed;
    }
    out[i] = (r + (t[0] - r) * d) * 255;
    out[i + 1] = (g + (t[1] - g) * d) * 255;
    out[i + 2] = (b + (t[2] - b) * d) * 255;
    out[i + 3] = src[i + 3];
  }
  return out;
}

// --- Gradient map -----------------------------------------------------------------------------

export function buildGradientLut(stops: GradientStop[], reverse: boolean): Uint8ClampedArray {
  const sorted = [...stops].sort((a, b) => a.pos - b.pos);
  const lut = new Uint8ClampedArray(256 * 3);
  if (sorted.length === 0) {
    for (let i = 0; i < 256; i++) lut[i * 3] = lut[i * 3 + 1] = lut[i * 3 + 2] = i;
    return lut;
  }
  const cols = sorted.map((s) => hexToRgb(s.color));
  for (let v = 0; v < 256; v++) {
    const t = (reverse ? 255 - v : v) / 255;
    let k = 0;
    while (k < sorted.length - 1 && t > sorted[k + 1].pos) k++;
    const a = sorted[k];
    const b = sorted[Math.min(k + 1, sorted.length - 1)];
    const span = b.pos - a.pos;
    const f = span <= 0 ? (t >= b.pos ? 1 : 0) : Math.min(1, Math.max(0, (t - a.pos) / span));
    for (let c = 0; c < 3; c++) {
      lut[v * 3 + c] = cols[k][c] + (cols[Math.min(k + 1, cols.length - 1)][c] - cols[k][c]) * f;
    }
  }
  return lut;
}

function gradientMap(src: Uint8ClampedArray, spec: Extract<AdjustmentSpec, { type: 'gradient-map' }>): Uint8ClampedArray {
  const lut = buildGradientLut(spec.stops, spec.reverse);
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const l = Math.round(0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]);
    out[i] = lut[l * 3];
    out[i + 1] = lut[l * 3 + 1];
    out[i + 2] = lut[l * 3 + 2];
    out[i + 3] = src[i + 3];
  }
  return out;
}

/**
 * Apply an adjustment to an RGBA buffer. Never mutates `src`.
 * `mask` must have one byte per pixel (width*height) or it is ignored.
 */
export function applyAdjustment(
  src: Uint8ClampedArray,
  spec: AdjustmentSpec,
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  const m = mask && mask.length === src.length / 4 ? mask : null;
  switch (spec.type) {
    case 'brightness-contrast':
      return adjustBrightnessContrast(src, spec.brightness, spec.contrast, m);
    case 'levels':
      return finish(src, lutPass(src, levelsLut(spec.inBlack, spec.gamma, spec.inWhite, spec.outBlack, spec.outWhite)), m);
    case 'curves':
      return adjustCurves(src, spec.points, m);
    case 'hue-saturation':
      return adjustHueSaturation(src, spec.hue, spec.saturation, spec.lightness, spec.colorize, m);
    case 'color-balance':
      return adjustColorBalance(src, spec.cyanRed, spec.magentaGreen, spec.yellowBlue, m);
    case 'black-white':
      return finish(src, blackWhite(src, spec), m);
    case 'vibrance':
      return finish(src, vibrance(src, spec), m);
    case 'exposure':
      return finish(src, exposure(src, spec), m);
    case 'photo-filter':
      return finish(src, photoFilter(src, spec), m);
    case 'gradient-map':
      return finish(src, gradientMap(src, spec), m);
    case 'invert':
      return applyInvert(src, m);
    case 'threshold':
      return applyThreshold(src, spec.level, m);
    case 'posterize':
      return applyPosterize(src, spec.levels, m);
  }
}
