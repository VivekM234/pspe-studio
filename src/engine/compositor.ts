/**
 * Layer-tree compositor. Renders a document to a single RGBA buffer on the CPU.
 *
 * Features: nested groups (pass-through and isolated), adjustment layers (act on everything
 * composited below them in their group), clipping masks, raster + vector masks, fill vs. opacity,
 * 25 blend modes, layer effects, rotated/scaled layers (bilinear), timeline frame overrides.
 *
 * No DOM dependency: only `compositeDocument` touches a canvas, and only to present the result.
 */
import type { PsDocument, TimelineFrame } from './documentModel';
import { toneMapHdr32ToRgba8 } from './colorSpace';
import { applyAdjustment, hexToRgb, isIdentityAdjustment } from './adjustmentEngine';
import { blendSurfaceInto } from './blendModes';
import { buildChildMap, type ChildMap } from './layerTree';
import { hasPixels, type LayerEffects, type LayerNode } from './layerModel';

// ---------------------------------------------------------------------------------------------
// Render context + surface pool
// ---------------------------------------------------------------------------------------------

interface RenderContext {
  w: number;
  h: number;
  doc: PsDocument;
  frame?: TimelineFrame;
  children: ChildMap;
  pool: Uint8ClampedArray[];
}

function acquire(rc: RenderContext): Uint8ClampedArray {
  const buf = rc.pool.pop();
  if (buf) {
    buf.fill(0);
    return buf;
  }
  return new Uint8ClampedArray(rc.w * rc.h * 4);
}

function release(rc: RenderContext, buf: Uint8ClampedArray): void {
  if (rc.pool.length < 6) rc.pool.push(buf);
}

interface Effective {
  visible: boolean;
  opacity: number;
  x: number;
  y: number;
}

function effective(rc: RenderContext, l: LayerNode): Effective {
  const s = rc.frame?.layerStates[l.id];
  return s
    ? { visible: s.visible, opacity: s.opacity, x: s.x, y: s.y }
    : { visible: l.visible, opacity: l.opacity, x: l.x, y: l.y };
}

// ---------------------------------------------------------------------------------------------
// Masks
// ---------------------------------------------------------------------------------------------

/** Anti-aliased even-odd polygon fill into a w*h coverage mask (4 sub-scanlines per pixel row). */
export function rasterizePolygonMask(points: Array<{ x: number; y: number }>, w: number, h: number, invert = false): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h);
  if (points.length >= 3) {
    const SUB = 4;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of points) {
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(h - 1, Math.ceil(maxY));
    const cov = new Float32Array(w);
    const xs: number[] = [];
    for (let y = y0; y <= y1; y++) {
      cov.fill(0);
      for (let k = 0; k < SUB; k++) {
        const ys = y + (k + 0.5) / SUB;
        xs.length = 0;
        for (let i = 0; i < points.length; i++) {
          const a = points[i];
          const b = points[(i + 1) % points.length];
          if (a.y === b.y) continue;
          const lo = Math.min(a.y, b.y);
          const hi = Math.max(a.y, b.y);
          if (ys >= lo && ys < hi) xs.push(a.x + ((ys - a.y) * (b.x - a.x)) / (b.y - a.y));
        }
        xs.sort((p, q) => p - q);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          const xa = Math.max(0, xs[i]);
          const xb = Math.min(w, xs[i + 1]);
          if (xb <= xa) continue;
          for (let px = Math.floor(xa); px <= Math.min(w - 1, Math.floor(xb)); px++) {
            const overlap = Math.min(xb, px + 1) - Math.max(xa, px);
            if (overlap > 0) cov[px] += overlap / SUB;
          }
        }
      }
      const row = y * w;
      for (let x = 0; x < w; x++) out[row + x] = Math.min(1, cov[x]) * 255;
    }
  }
  if (invert) for (let i = 0; i < out.length; i++) out[i] = 255 - out[i];
  return out;
}

/** Combined raster * vector mask for a layer, or null when it has no active mask. */
function layerMask(rc: RenderContext, l: LayerNode): Uint8ClampedArray | null {
  const n = rc.w * rc.h;
  const raster = l.mask && l.maskEnabled !== false && l.mask.length === n ? l.mask : null;
  const vec = l.vectorMask && l.vectorMask.enabled && l.vectorMask.points.length >= 3 ? l.vectorMask : null;
  if (!raster && !vec) return null;
  if (raster && !vec) return raster;
  const v = rasterizePolygonMask(vec!.points, rc.w, rc.h, vec!.invert);
  if (!raster) return v;
  for (let i = 0; i < n; i++) v[i] = (v[i] * raster[i]) / 255;
  return v;
}

// ---------------------------------------------------------------------------------------------
// Pixel layer -> document-sized surface
// ---------------------------------------------------------------------------------------------

function layerPixels(rc: RenderContext, l: LayerNode): Uint8ClampedArray | null {
  let px = l.pixels;
  if (rc.doc.colorMode === 'RGB/32 HDR' && l.hdrPixels && l.hdrPixels.length === l.width * l.height * 4) {
    px = toneMapHdr32ToRgba8(l.hdrPixels, rc.doc.hdrExposureEV);
  }
  return px.length === l.width * l.height * 4 && l.width > 0 && l.height > 0 ? px : null;
}

function drawIdentity(rc: RenderContext, src: Uint8ClampedArray, sw: number, sh: number, ox: number, oy: number, dst: Uint8ClampedArray): void {
  const { w, h } = rc;
  const x0 = Math.max(0, ox);
  const x1 = Math.min(w, ox + sw);
  const y0 = Math.max(0, oy);
  const y1 = Math.min(h, oy + sh);
  if (x1 <= x0 || y1 <= y0) return;
  for (let y = y0; y < y1; y++) {
    const s = ((y - oy) * sw + (x0 - ox)) * 4;
    const d = (y * w + x0) * 4;
    dst.set(src.subarray(s, s + (x1 - x0) * 4), d);
  }
}

/** Inverse-mapped bilinear resample of a rotated/scaled layer (about its center) into dst. */
function drawTransformed(
  rc: RenderContext,
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  l: LayerNode,
  e: Effective,
  dst: Uint8ClampedArray
): void {
  const { w, h } = rc;
  const sx = l.scaleX;
  const sy = l.scaleY;
  if (sx === 0 || sy === 0) return;
  const rad = (l.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = e.x + sw / 2;
  const cy = e.y + sh / 2;

  // Bounding box of the transformed rectangle.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [ux, uy] of [[-sw / 2, -sh / 2], [sw / 2, -sh / 2], [sw / 2, sh / 2], [-sw / 2, sh / 2]]) {
    const vx = ux * sx;
    const vy = uy * sy;
    const px = cx + vx * cos - vy * sin;
    const py = cy + vx * sin + vy * cos;
    minX = Math.min(minX, px);
    maxX = Math.max(maxX, px);
    minY = Math.min(minY, py);
    maxY = Math.max(maxY, py);
  }
  const bx0 = Math.max(0, Math.floor(minX));
  const bx1 = Math.min(w - 1, Math.ceil(maxX));
  const by0 = Math.max(0, Math.floor(minY));
  const by1 = Math.min(h - 1, Math.ceil(maxY));

  for (let py = by0; py <= by1; py++) {
    for (let px = bx0; px <= bx1; px++) {
      const dx = px + 0.5 - cx;
      const dy = py + 0.5 - cy;
      const u = (dx * cos + dy * sin) / sx + sw / 2 - 0.5;
      const v = (-dx * sin + dy * cos) / sy + sh / 2 - 0.5;
      // Coverage: how far (in destination pixels) this sample lies inside the layer rectangle.
      // 1 well inside, 0.5 exactly on the boundary, 0 outside -> anti-aliased silhouette.
      const ex = Math.min(u + 0.5, sw - 0.5 - u) * Math.abs(sx);
      const ey = Math.min(v + 0.5, sh - 0.5 - v) * Math.abs(sy);
      const cov = Math.min(1, Math.max(0, Math.min(ex, ey) + 0.5));
      if (cov <= 0) continue;

      const ix = Math.floor(u);
      const iy = Math.floor(v);
      const fx = u - ix;
      const fy = v - iy;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let j = 0; j < 2; j++) {
        const ty = Math.min(sh - 1, Math.max(0, iy + j)); // clamp-to-edge taps
        const wy = j ? fy : 1 - fy;
        for (let i = 0; i < 2; i++) {
          const tx = Math.min(sw - 1, Math.max(0, ix + i));
          const wgt = (i ? fx : 1 - fx) * wy;
          const o = (ty * sw + tx) * 4;
          const wa = wgt * src[o + 3];
          r += src[o] * wa;
          g += src[o + 1] * wa;
          b += src[o + 2] * wa;
          a += wa;
        }
      }
      if (a <= 0) continue;
      const d = (py * w + px) * 4;
      dst[d] = r / a;
      dst[d + 1] = g / a;
      dst[d + 2] = b / a;
      dst[d + 3] = a * cov;
    }
  }
}

function scaleAlpha(buf: Uint8ClampedArray, mask: Uint8ClampedArray | null, fill: number): void {
  if (!mask && fill >= 1) return;
  for (let p = 0, i = 3; i < buf.length; p++, i += 4) {
    if (buf[i] === 0) continue;
    buf[i] = buf[i] * fill * (mask ? mask[p] / 255 : 1);
  }
}

// ---------------------------------------------------------------------------------------------
// Layer effects
// ---------------------------------------------------------------------------------------------

function hasEffects(fx?: LayerEffects): boolean {
  return !!fx && !!(fx.dropShadow?.enabled || fx.outerGlow?.enabled || fx.stroke?.enabled || fx.colorOverlay?.enabled);
}

/** Approximate Gaussian blur of a single-channel image via three box blurs. */
export function boxBlurAlpha(src: Uint8ClampedArray, w: number, h: number, sigma: number): Uint8ClampedArray {
  if (sigma <= 0.3) return new Uint8ClampedArray(src);
  const n = 3;
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let wl = Math.floor(wIdeal);
  if (wl % 2 === 0) wl--;
  const wu = wl + 2;
  const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
  let cur = Float32Array.from(src);
  let tmp = new Float32Array(src.length);
  for (let pass = 0; pass < n; pass++) {
    const r = ((pass < m ? wl : wu) - 1) / 2;
    boxPass(cur, tmp, w, h, r, true);
    boxPass(tmp, cur, w, h, r, false);
  }
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < out.length; i++) out[i] = cur[i];
  return out;
}

function boxPass(src: Float32Array, dst: Float32Array, w: number, h: number, r: number, horizontal: boolean): void {
  const len = horizontal ? w : h;
  const lines = horizontal ? h : w;
  const stride = horizontal ? 1 : w;
  const lineStride = horizontal ? w : 1;
  const inv = 1 / (2 * r + 1);
  for (let line = 0; line < lines; line++) {
    const base = line * lineStride;
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += src[base + Math.min(len - 1, Math.max(0, k)) * stride];
    for (let i = 0; i < len; i++) {
      dst[base + i * stride] = acc * inv;
      const add = Math.min(len - 1, i + r + 1);
      const sub = Math.max(0, i - r);
      acc += src[base + add * stride] - src[base + sub * stride];
    }
  }
}

/** Square dilation (running max) of a single-channel image. */
export function dilateAlpha(src: Uint8ClampedArray, w: number, h: number, radius: number): Uint8ClampedArray {
  const r = Math.max(0, Math.min(40, Math.round(radius)));
  if (r === 0) return new Uint8ClampedArray(src);
  const tmp = new Uint8ClampedArray(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = Math.max(m, src[y * w + k]);
      tmp[y * w + x] = m;
    }
  }
  const out = new Uint8ClampedArray(src.length);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let m = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = Math.max(m, tmp[k * w + x]);
      out[y * w + x] = m;
    }
  }
  return out;
}

function shiftAlpha(src: Uint8ClampedArray, w: number, h: number, dx: number, dy: number): Uint8ClampedArray {
  if (dx === 0 && dy === 0) return src;
  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < h; y++) {
    const sy = y - dy;
    if (sy < 0 || sy >= h) continue;
    for (let x = 0; x < w; x++) {
      const sx = x - dx;
      if (sx >= 0 && sx < w) out[y * w + x] = src[sy * w + sx];
    }
  }
  return out;
}

/** Source-over a flat color through an alpha coverage map. */
function overColor(dst: Uint8ClampedArray, alpha: Uint8ClampedArray, color: [number, number, number], opacity: number): void {
  for (let p = 0, i = 0; p < alpha.length; p++, i += 4) {
    const as = (alpha[p] / 255) * opacity;
    if (as <= 0) continue;
    const ab = dst[i + 3] / 255;
    const ar = as + ab * (1 - as);
    const wb = (ab * (1 - as)) / ar;
    const ws = as / ar;
    dst[i] = dst[i] * wb + color[0] * ws;
    dst[i + 1] = dst[i + 1] * wb + color[1] * ws;
    dst[i + 2] = dst[i + 2] * wb + color[2] * ws;
    dst[i + 3] = ar * 255;
  }
}

/** Returns a new surface: shadow/glow/stroke beneath the (color-overlaid) content. Releases `content`. */
function applyEffects(rc: RenderContext, content: Uint8ClampedArray, fx: LayerEffects): Uint8ClampedArray {
  const { w, h } = rc;
  const n = w * h;
  const alpha = new Uint8ClampedArray(n);
  for (let p = 0; p < n; p++) alpha[p] = content[p * 4 + 3];

  const out = acquire(rc);

  if (fx.dropShadow?.enabled) {
    const ds = fx.dropShadow;
    const rad = (ds.angle * Math.PI) / 180;
    const shifted = shiftAlpha(alpha, w, h, Math.round(Math.cos(rad) * ds.distance), Math.round(Math.sin(rad) * ds.distance));
    overColor(out, boxBlurAlpha(shifted, w, h, ds.blur / 2), hexToRgb(ds.color), ds.opacity);
  }
  if (fx.outerGlow?.enabled) {
    const og = fx.outerGlow;
    overColor(out, boxBlurAlpha(alpha, w, h, og.blur / 2), hexToRgb(og.color), og.opacity);
  }
  if (fx.stroke?.enabled) {
    const st = fx.stroke;
    overColor(out, dilateAlpha(alpha, w, h, st.size), hexToRgb(st.color), st.opacity);
  }

  if (fx.colorOverlay?.enabled) {
    const [r, g, b] = hexToRgb(fx.colorOverlay.color);
    const o = fx.colorOverlay.opacity;
    for (let i = 0; i < content.length; i += 4) {
      if (content[i + 3] === 0) continue;
      content[i] += (r - content[i]) * o;
      content[i + 1] += (g - content[i + 1]) * o;
      content[i + 2] += (b - content[i + 2]) * o;
    }
  }
  blendSurfaceInto(out, content, 'normal', 1);
  release(rc, content);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Layer rendering
// ---------------------------------------------------------------------------------------------

/**
 * Render one layer (pixel layer or group) to an isolated document-sized surface in `rc` pool.
 * Layer opacity and blend mode are NOT applied here; fill, masks and (optionally) effects are.
 * Returns null when the layer contributes nothing.
 */
function renderLayerSurface(rc: RenderContext, l: LayerNode, e: Effective, withEffects: boolean): Uint8ClampedArray | null {
  if (l.kind === 'group') {
    const s = acquire(rc);
    renderChildren(rc, l.id, s);
    const mask = layerMask(rc, l);
    if (mask) scaleAlpha(s, mask, 1);
    return s;
  }
  if (!hasPixels(l)) return null;
  const px = layerPixels(rc, l);
  if (!px) return null;

  const s = acquire(rc);
  if (l.scaleX === 1 && l.scaleY === 1 && l.rotation === 0) {
    drawIdentity(rc, px, l.width, l.height, Math.round(e.x), Math.round(e.y), s);
  } else {
    drawTransformed(rc, px, l.width, l.height, l, e, s);
  }
  scaleAlpha(s, layerMask(rc, l), l.fillOpacity ?? 1);
  return withEffects && hasEffects(l.effects) ? applyEffects(rc, s, l.effects!) : s;
}

function applyAdjustmentLayer(rc: RenderContext, buf: Uint8ClampedArray, l: LayerNode, opacity: number): void {
  const spec = l.adjustment;
  if (!spec || isIdentityAdjustment(spec) || opacity <= 0) return;
  let mask = layerMask(rc, l);
  if (opacity < 1) {
    const m = new Uint8ClampedArray(rc.w * rc.h);
    for (let p = 0; p < m.length; p++) m[p] = (mask ? mask[p] : 255) * opacity;
    mask = m;
  }
  buf.set(applyAdjustment(buf, spec, mask));
}

const asMode = (l: LayerNode) => (l.blendMode === 'pass-through' ? 'normal' : l.blendMode);

function drawUnit(rc: RenderContext, acc: Uint8ClampedArray, base: LayerNode, clipped: LayerNode[]): void {
  const e = effective(rc, base);
  if (!e.visible) return;

  if (base.kind === 'adjustment') {
    applyAdjustmentLayer(rc, acc, base, e.opacity);
    return;
  }

  // Pass-through group with nothing special: render children straight into the backdrop.
  if (base.kind === 'group' && base.blendMode === 'pass-through' && e.opacity >= 1 && clipped.length === 0 && !layerMask(rc, base)) {
    renderChildren(rc, base.id, acc);
    return;
  }

  if (clipped.length === 0) {
    const s = renderLayerSurface(rc, base, e, true);
    if (!s) return;
    blendSurfaceInto(acc, s, asMode(base), e.opacity);
    release(rc, s);
    return;
  }

  // Clipping group: base content first (no effects yet), clipped layers composited "atop", then effects.
  let u = renderLayerSurface(rc, base, e, false);
  if (!u) return;
  for (const c of clipped) {
    const ce = effective(rc, c);
    if (!ce.visible) continue;
    if (c.kind === 'adjustment') {
      applyAdjustmentLayer(rc, u, c, ce.opacity);
      continue;
    }
    const s = renderLayerSurface(rc, c, ce, true);
    if (!s) continue;
    blendSurfaceInto(u, s, asMode(c), ce.opacity, true);
    release(rc, s);
  }
  if (base.kind !== 'group' && hasEffects(base.effects)) u = applyEffects(rc, u, base.effects!);
  blendSurfaceInto(acc, u, asMode(base), e.opacity);
  release(rc, u);
}

function renderChildren(rc: RenderContext, parentId: string | null, acc: Uint8ClampedArray): void {
  const sibs = rc.children.get(parentId) ?? [];
  let i = 0;
  while (i < sibs.length) {
    const base = sibs[i];
    const clipped: LayerNode[] = [];
    let j = i + 1;
    if (base.kind !== 'adjustment') {
      while (j < sibs.length && sibs[j].clipToBelow) clipped.push(sibs[j++]);
    }
    i = j;
    drawUnit(rc, acc, base, clipped);
  }
}

// ---------------------------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------------------------

function makeContext(doc: PsDocument, frame?: TimelineFrame): RenderContext {
  return { w: doc.width, h: doc.height, doc, frame, children: buildChildMap(doc.layers), pool: [] };
}

/** Render the whole document to a fresh RGBA buffer (doc.width * doc.height * 4). */
export function renderDocumentPixels(doc: PsDocument, frame?: TimelineFrame): Uint8ClampedArray {
  const rc = makeContext(doc, frame);
  const acc = new Uint8ClampedArray(rc.w * rc.h * 4);
  renderChildren(rc, null, acc);

  const cv = doc.channelVisibility;
  if (!cv.r || !cv.g || !cv.b) {
    for (let i = 0; i < acc.length; i += 4) {
      if (!cv.r) acc[i] = 0;
      if (!cv.g) acc[i + 1] = 0;
      if (!cv.b) acc[i + 2] = 0;
    }
  }
  return acc;
}

/**
 * Render one layer alone into document space: offset, scale and rotation are baked in, but mask,
 * effects, opacity, blend mode and clipping are not (used when geometry changes or exporting).
 */
export function bakeLayerPixels(doc: PsDocument, l: LayerNode): Uint8ClampedArray {
  const solo: LayerNode = {
    ...l,
    parentId: null,
    visible: true,
    opacity: 1,
    fillOpacity: 1,
    blendMode: 'normal',
    clipToBelow: false,
    mask: undefined,
    vectorMask: undefined,
    effects: undefined,
  };
  return renderDocumentPixels({ ...doc, layers: [solo], channelVisibility: { r: true, g: true, b: true } });
}

/**
 * Render only the given layers (as if every other layer were deleted). Used by Merge Down,
 * Merge Group and "Layer via Merge". Layers whose parent is not in the set are lifted to the root.
 */
export function renderLayerSubset(doc: PsDocument, ids: Set<string>): Uint8ClampedArray {
  const layers = doc.layers.filter((l) => ids.has(l.id));
  return renderDocumentPixels({ ...doc, layers, channelVisibility: { r: true, g: true, b: true } });
}

/** Render to a canvas for display. */
export function compositeDocument(doc: PsDocument, target: HTMLCanvasElement, frame?: TimelineFrame): void {
  target.width = doc.width;
  target.height = doc.height;
  const ctx = target.getContext('2d');
  if (!ctx) return;
  const pixels = renderDocumentPixels(doc, frame);
  ctx.putImageData(new ImageData(pixels as Uint8ClampedArray<ArrayBuffer>, doc.width, doc.height), 0, 0);
}
