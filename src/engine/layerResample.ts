/**
 * Pure helpers used when the canvas geometry changes (Crop, Image Size). Everything that is
 * document-sized and per-layer (pixels, raster masks, vector masks, paths) must follow the canvas.
 * No DOM dependency.
 */
import type { LayerNode } from './layerModel';

export type Pt = { x: number; y: number };

/** Copy the (cx,cy,cw,ch) window out of a w*h single-channel buffer; out-of-range reads give `fill`. */
export function cropMask(src: Uint8ClampedArray, w: number, h: number, cx: number, cy: number, cw: number, ch: number, fill = 0): Uint8ClampedArray {
  const out = new Uint8ClampedArray(cw * ch);
  for (let y = 0; y < ch; y++) {
    const sy = y + cy;
    for (let x = 0; x < cw; x++) {
      const sx = x + cx;
      out[y * cw + x] = sx >= 0 && sx < w && sy >= 0 && sy < h ? src[sy * w + sx] : fill;
    }
  }
  return out;
}

/** Copy a window out of a w*h RGBA buffer; out-of-range reads are transparent. */
export function cropRgba(src: Uint8ClampedArray, w: number, h: number, cx: number, cy: number, cw: number, ch: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(cw * ch * 4);
  const x0 = Math.max(0, -cx);
  const x1 = Math.min(cw, w - cx);
  for (let y = 0; y < ch; y++) {
    const sy = y + cy;
    if (sy < 0 || sy >= h || x1 <= x0) continue;
    const s = (sy * w + x0 + cx) * 4;
    out.set(src.subarray(s, s + (x1 - x0) * 4), (y * cw + x0) * 4);
  }
  return out;
}

/** Bilinear resample of a single-channel buffer. */
export function resizeMask(src: Uint8ClampedArray, sw: number, sh: number, dw: number, dh: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(dw * dh);
  if (sw <= 0 || sh <= 0) return out;
  const rx = sw / dw;
  const ry = sh / dh;
  for (let y = 0; y < dh; y++) {
    const fy = Math.max(0, Math.min(sh - 1, (y + 0.5) * ry - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < dw; x++) {
      const fx = Math.max(0, Math.min(sw - 1, (x + 0.5) * rx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const tx = fx - x0;
      const top = src[y0 * sw + x0] * (1 - tx) + src[y0 * sw + x1] * tx;
      const bot = src[y1 * sw + x0] * (1 - tx) + src[y1 * sw + x1] * tx;
      out[y * dw + x] = top * (1 - ty) + bot * ty;
    }
  }
  return out;
}

export const translatePoints = (pts: Pt[], dx: number, dy: number): Pt[] => pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
export const scalePoints = (pts: Pt[], sx: number, sy: number): Pt[] => pts.map((p) => ({ x: p.x * sx, y: p.y * sy }));

/** Apply a canvas crop to the non-pixel parts of a layer (raster mask + vector mask). */
export function cropLayerMasks(l: LayerNode, docW: number, docH: number, cx: number, cy: number, cw: number, ch: number): Partial<LayerNode> {
  return {
    mask: l.mask && l.mask.length === docW * docH ? cropMask(l.mask, docW, docH, cx, cy, cw, ch, 255) : undefined,
    vectorMask: l.vectorMask ? { ...l.vectorMask, points: translatePoints(l.vectorMask.points, -cx, -cy) } : undefined,
  };
}

/** Apply an Image Size change to the non-pixel parts of a layer (raster mask + vector mask). */
export function resizeLayerMasks(l: LayerNode, docW: number, docH: number, w: number, h: number): Partial<LayerNode> {
  return {
    mask: l.mask && l.mask.length === docW * docH ? resizeMask(l.mask, docW, docH, w, h) : undefined,
    vectorMask: l.vectorMask ? { ...l.vectorMask, points: scalePoints(l.vectorMask.points, w / docW, h / docH) } : undefined,
  };
}
