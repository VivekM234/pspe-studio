import { describe, expect, it } from 'vitest';
import { cropLayerMasks, cropMask, cropRgba, resizeLayerMasks, resizeMask } from '../src/engine/layerResample';
import { solid } from './helpers';

describe('layerResample', () => {
  it('cropMask copies the window and fills out-of-range reads', () => {
    const m = Uint8ClampedArray.from({ length: 16 }, (_, i) => i * 10); // 4x4
    expect(Array.from(cropMask(m, 4, 4, 1, 1, 2, 2))).toEqual([50, 60, 90, 100]);
    expect(Array.from(cropMask(m, 4, 4, 3, 3, 2, 2, 255))).toEqual([150, 255, 255, 255]);
  });

  it('cropRgba copies rows and leaves out-of-range area transparent', () => {
    const w = 3;
    const src = new Uint8ClampedArray(w * w * 4).fill(200);
    const out = cropRgba(src, w, w, 2, 2, 2, 2);
    expect(Array.from(out.slice(0, 4))).toEqual([200, 200, 200, 200]);
    expect(Array.from(out.slice(4, 8))).toEqual([0, 0, 0, 0]);
    expect(Array.from(out.slice(8, 12))).toEqual([0, 0, 0, 0]);
  });

  it('resizeMask preserves constants and interpolates gradients', () => {
    expect(Array.from(resizeMask(new Uint8ClampedArray(4).fill(77), 2, 2, 5, 3)).every((v) => v === 77)).toBe(true);
    const up = resizeMask(new Uint8ClampedArray([0, 255]), 2, 1, 4, 1);
    expect(up[0]).toBe(0);
    expect(up[3]).toBe(255);
    expect(up[1]).toBeGreaterThan(0);
    expect(up[2]).toBeLessThan(255);
  });

  it('layer helpers move raster and vector masks together with the canvas', () => {
    const l = solid('l', 4, 4, [1, 2, 3, 255], {
      mask: new Uint8ClampedArray(16).fill(9),
      vectorMask: { points: [{ x: 2, y: 2 }, { x: 4, y: 2 }, { x: 4, y: 4 }], enabled: true, invert: false },
    });
    const c = cropLayerMasks(l, 4, 4, 1, 1, 2, 2);
    expect(c.mask).toHaveLength(4);
    expect(c.vectorMask!.points[0]).toEqual({ x: 1, y: 1 });
    const r = resizeLayerMasks(l, 4, 4, 8, 2);
    expect(r.mask).toHaveLength(16);
    expect(r.vectorMask!.points[1]).toEqual({ x: 8, y: 1 });
  });

  it('drops a stale-sized raster mask instead of mis-indexing it', () => {
    const l = solid('l', 4, 4, [1, 2, 3, 255], { mask: new Uint8ClampedArray(5) });
    expect(cropLayerMasks(l, 4, 4, 0, 0, 2, 2).mask).toBeUndefined();
    expect(resizeLayerMasks(l, 4, 4, 2, 2).mask).toBeUndefined();
  });
});
