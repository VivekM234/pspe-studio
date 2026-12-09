/**
 * CPU blend modes (W3C Compositing and Blending Level 1 formulas plus the Photoshop-only modes).
 * Colors are non-premultiplied, channels in 0..1. No DOM dependency.
 */
import type { BlendMode } from './layerModel';

export const BLEND_MODE_GROUPS: Array<{ label: string; modes: BlendMode[] }> = [
  { label: 'Basic', modes: ['normal'] },
  { label: 'Darken', modes: ['darken', 'multiply', 'color-burn', 'linear-burn', 'darker-color'] },
  { label: 'Lighten', modes: ['lighten', 'screen', 'color-dodge', 'linear-dodge', 'lighter-color'] },
  { label: 'Contrast', modes: ['overlay', 'soft-light', 'hard-light', 'vivid-light', 'linear-light', 'pin-light', 'hard-mix'] },
  { label: 'Comparative', modes: ['difference', 'exclusion'] },
  { label: 'Component', modes: ['hue', 'saturation', 'color', 'luminosity'] },
];

export const BLEND_MODE_LABELS: Record<BlendMode, string> = {
  'pass-through': 'Pass Through',
  normal: 'Normal',
  darken: 'Darken',
  multiply: 'Multiply',
  'color-burn': 'Color Burn',
  'linear-burn': 'Linear Burn',
  'darker-color': 'Darker Color',
  lighten: 'Lighten',
  screen: 'Screen',
  'color-dodge': 'Color Dodge',
  'linear-dodge': 'Linear Dodge (Add)',
  'lighter-color': 'Lighter Color',
  overlay: 'Overlay',
  'soft-light': 'Soft Light',
  'hard-light': 'Hard Light',
  'vivid-light': 'Vivid Light',
  'linear-light': 'Linear Light',
  'pin-light': 'Pin Light',
  'hard-mix': 'Hard Mix',
  difference: 'Difference',
  exclusion: 'Exclusion',
  hue: 'Hue',
  saturation: 'Saturation',
  color: 'Color',
  luminosity: 'Luminosity',
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function colorDodge(cb: number, cs: number): number {
  if (cb === 0) return 0;
  if (cs >= 1) return 1;
  return Math.min(1, cb / (1 - cs));
}

function colorBurn(cb: number, cs: number): number {
  if (cb >= 1) return 1;
  if (cs <= 0) return 0;
  return 1 - Math.min(1, (1 - cb) / cs);
}

function hardLight(cb: number, cs: number): number {
  return cs <= 0.5 ? cb * 2 * cs : cb + (2 * cs - 1) - cb * (2 * cs - 1);
}

function softLight(cb: number, cs: number): number {
  if (cs <= 0.5) return cb - (1 - 2 * cs) * cb * (1 - cb);
  const d = cb <= 0.25 ? ((16 * cb - 12) * cb + 4) * cb : Math.sqrt(cb);
  return cb + (2 * cs - 1) * (d - cb);
}

/** Separable blend function B(cb, cs) for a single channel. Returns null for non-separable modes. */
export function separableBlend(mode: BlendMode): ((cb: number, cs: number) => number) | null {
  switch (mode) {
    case 'normal':
    case 'pass-through':
      return (_cb, cs) => cs;
    case 'darken':
      return Math.min;
    case 'multiply':
      return (cb, cs) => cb * cs;
    case 'color-burn':
      return colorBurn;
    case 'linear-burn':
      return (cb, cs) => clamp01(cb + cs - 1);
    case 'lighten':
      return Math.max;
    case 'screen':
      return (cb, cs) => cb + cs - cb * cs;
    case 'color-dodge':
      return colorDodge;
    case 'linear-dodge':
      return (cb, cs) => clamp01(cb + cs);
    case 'overlay':
      return (cb, cs) => hardLight(cs, cb);
    case 'soft-light':
      return softLight;
    case 'hard-light':
      return hardLight;
    case 'vivid-light':
      return (cb, cs) => (cs <= 0.5 ? colorBurn(cb, 2 * cs) : colorDodge(cb, 2 * (cs - 0.5)));
    case 'linear-light':
      return (cb, cs) => clamp01(cb + 2 * cs - 1);
    case 'pin-light':
      return (cb, cs) => (cs < 0.5 ? Math.min(cb, 2 * cs) : Math.max(cb, 2 * cs - 1));
    case 'hard-mix':
      return (cb, cs) => (cb + cs >= 1 ? 1 : 0);
    case 'difference':
      return (cb, cs) => Math.abs(cb - cs);
    case 'exclusion':
      return (cb, cs) => cb + cs - 2 * cb * cs;
    default:
      return null;
  }
}

const lum = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;

function clipColor(c: [number, number, number]): void {
  const l = lum(c[0], c[1], c[2]);
  const n = Math.min(c[0], c[1], c[2]);
  const x = Math.max(c[0], c[1], c[2]);
  if (n < 0) for (let i = 0; i < 3; i++) c[i] = l + ((c[i] - l) * l) / (l - n);
  if (x > 1) for (let i = 0; i < 3; i++) c[i] = l + ((c[i] - l) * (1 - l)) / (x - l);
}

export function setLum(c: [number, number, number], l: number, out: [number, number, number]): void {
  const d = l - lum(c[0], c[1], c[2]);
  out[0] = c[0] + d;
  out[1] = c[1] + d;
  out[2] = c[2] + d;
  clipColor(out);
}

const sat = (r: number, g: number, b: number) => Math.max(r, g, b) - Math.min(r, g, b);

function setSat(c: [number, number, number], s: number, out: [number, number, number]): void {
  let imax = 0;
  let imin = 0;
  for (let i = 1; i < 3; i++) {
    if (c[i] > c[imax]) imax = i;
    if (c[i] < c[imin]) imin = i;
  }
  if (imax === imin) {
    out[0] = out[1] = out[2] = 0;
    return;
  }
  const imid = 3 - imax - imin;
  const cmax = c[imax];
  const cmin = c[imin];
  const cmid = c[imid];
  out[imid] = ((cmid - cmin) * s) / (cmax - cmin);
  out[imax] = s;
  out[imin] = 0;
}

const tmpA: [number, number, number] = [0, 0, 0];
const tmpB: [number, number, number] = [0, 0, 0];
const cbArr: [number, number, number] = [0, 0, 0];
const csArr: [number, number, number] = [0, 0, 0];

/** Non-separable and whole-color modes. Writes B(cb, cs) into `out`. */
function blendNonSeparable(mode: BlendMode, cb: [number, number, number], cs: [number, number, number], out: [number, number, number]): void {
  switch (mode) {
    case 'hue':
      setSat(cs, sat(cb[0], cb[1], cb[2]), tmpA);
      setLum(tmpA, lum(cb[0], cb[1], cb[2]), out);
      return;
    case 'saturation':
      setSat(cb, sat(cs[0], cs[1], cs[2]), tmpA);
      setLum(tmpA, lum(cb[0], cb[1], cb[2]), out);
      return;
    case 'color':
      setLum(cs, lum(cb[0], cb[1], cb[2]), out);
      return;
    case 'luminosity':
      setLum(cb, lum(cs[0], cs[1], cs[2]), out);
      return;
    case 'darker-color':
      if (lum(cs[0], cs[1], cs[2]) < lum(cb[0], cb[1], cb[2])) {
        out[0] = cs[0]; out[1] = cs[1]; out[2] = cs[2];
      } else {
        out[0] = cb[0]; out[1] = cb[1]; out[2] = cb[2];
      }
      return;
    case 'lighter-color':
      if (lum(cs[0], cs[1], cs[2]) > lum(cb[0], cb[1], cb[2])) {
        out[0] = cs[0]; out[1] = cs[1]; out[2] = cs[2];
      } else {
        out[0] = cb[0]; out[1] = cb[1]; out[2] = cb[2];
      }
      return;
    default:
      out[0] = cs[0]; out[1] = cs[1]; out[2] = cs[2];
  }
}

/**
 * Blend one source layer (doc-sized RGBA surface `src`) onto `dst` in place.
 *
 * @param opacity  0..1 multiplier on source alpha
 * @param atop     when true the destination alpha is preserved (used for clipping masks)
 * @param dstW/H   dimensions of dst; src must be the same size
 */
export function blendSurfaceInto(
  dst: Uint8ClampedArray,
  src: Uint8ClampedArray,
  mode: BlendMode,
  opacity: number,
  atop = false
): void {
  const n = Math.min(dst.length, src.length);
  const sep = separableBlend(mode);
  const normal = mode === 'normal' || mode === 'pass-through';

  for (let i = 0; i < n; i += 4) {
    const sa8 = src[i + 3];
    if (sa8 === 0) continue;
    const as = (sa8 / 255) * opacity;
    if (as <= 0) continue;
    const ab = dst[i + 3] / 255;

    if (atop) {
      if (ab === 0) continue;
      if (normal) {
        dst[i] = dst[i] + (src[i] - dst[i]) * as;
        dst[i + 1] = dst[i + 1] + (src[i + 1] - dst[i + 1]) * as;
        dst[i + 2] = dst[i + 2] + (src[i + 2] - dst[i + 2]) * as;
        continue;
      }
      cbArr[0] = dst[i] / 255; cbArr[1] = dst[i + 1] / 255; cbArr[2] = dst[i + 2] / 255;
      csArr[0] = src[i] / 255; csArr[1] = src[i + 1] / 255; csArr[2] = src[i + 2] / 255;
      if (sep) {
        tmpB[0] = sep(cbArr[0], csArr[0]); tmpB[1] = sep(cbArr[1], csArr[1]); tmpB[2] = sep(cbArr[2], csArr[2]);
      } else {
        blendNonSeparable(mode, cbArr, csArr, tmpB);
      }
      dst[i] = ((1 - as) * cbArr[0] + as * tmpB[0]) * 255;
      dst[i + 1] = ((1 - as) * cbArr[1] + as * tmpB[1]) * 255;
      dst[i + 2] = ((1 - as) * cbArr[2] + as * tmpB[2]) * 255;
      continue;
    }

    const ar = as + ab * (1 - as);
    if (ar <= 0) continue;

    if (normal || ab === 0) {
      // Fast path: source-over (blend modes degrade to normal over transparent backdrop).
      const wb = (ab * (1 - as)) / ar;
      const ws = as / ar;
      dst[i] = dst[i] * wb + src[i] * ws;
      dst[i + 1] = dst[i + 1] * wb + src[i + 1] * ws;
      dst[i + 2] = dst[i + 2] * wb + src[i + 2] * ws;
      dst[i + 3] = ar * 255;
      continue;
    }

    cbArr[0] = dst[i] / 255; cbArr[1] = dst[i + 1] / 255; cbArr[2] = dst[i + 2] / 255;
    csArr[0] = src[i] / 255; csArr[1] = src[i + 1] / 255; csArr[2] = src[i + 2] / 255;
    if (sep) {
      tmpB[0] = sep(cbArr[0], csArr[0]); tmpB[1] = sep(cbArr[1], csArr[1]); tmpB[2] = sep(cbArr[2], csArr[2]);
    } else {
      blendNonSeparable(mode, cbArr, csArr, tmpB);
    }
    for (let c = 0; c < 3; c++) {
      const co = (1 - as) * ab * cbArr[c] + as * ((1 - ab) * csArr[c] + ab * tmpB[c]);
      dst[i + c] = (co / ar) * 255;
    }
    dst[i + 3] = ar * 255;
  }
}
