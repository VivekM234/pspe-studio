import { describe, expect, it } from 'vitest';
import {
  adjustBrightnessContrast,
  adjustCurves,
  adjustHueSaturation,
  adjustLevels,
  applyGaussianBlur,
  applyInvert,
  applyLiquifyBrush,
  applyUnsharpMask,
  computeHistogram,
} from '../src/engine/filtersEngine';
import {
  combineSelectionMasks,
  extractSelectionBoundaryCoords,
  modifySelectionMask,
} from '../src/engine/selectionEngine';

describe('filtersEngine & advanced selections', () => {
  it('computes histogram and adjusts brightness/levels/curves/hue', () => {
    const px = new Uint8ClampedArray([100, 120, 140, 255, 50, 60, 70, 255]);
    const hist = computeHistogram(px);
    expect(hist[116]).toBe(1);

    const brighter = adjustBrightnessContrast(px, 40, 20);
    expect(brighter[0]).toBeGreaterThan(px[0]);

    const leveled = adjustLevels(px, 20, 1.2, 200);
    expect(leveled[0]).toBeGreaterThan(px[0]);

    const curved = adjustCurves(px, [{ x: 0, y: 0 }, { x: 128, y: 180 }, { x: 255, y: 255 }]);
    expect(curved[0]).toBeGreaterThan(px[0]);

    const hued = adjustHueSaturation(px, 60, 30, 10);
    expect(hued).toHaveLength(px.length);

    const inv = applyInvert(px);
    expect(inv[0]).toBe(155);
  });

  it('applies Gaussian Blur, Unsharp Mask, and Liquify warp', () => {
    const w = 16;
    const h = 16;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const v = x < 8 ? 20 : 230;
        px[idx] = v; px[idx + 1] = v; px[idx + 2] = v; px[idx + 3] = 255;
      }
    }
    const blurred = applyGaussianBlur(px, w, h, 2);
    expect(blurred[(8 * w + 8) * 4]).toBeLessThan(230);

    const sharp = applyUnsharpMask(blurred, w, h, 150, 2, 0);
    expect(sharp[(8 * w + 9) * 4]).toBeGreaterThan(blurred[(8 * w + 9) * 4]);

    const liq = applyLiquifyBrush(px, w, h, 8, 8, 4, 0, 6, 'warp', 0.9);
    expect(liq[(8 * w + 9) * 4]).toBeLessThan(230);
  });

  it('combines, modifies, and extracts marching-ants boundary coords from selection masks', () => {
    const w = 10;
    const h = 10;
    const m1 = new Uint8ClampedArray(w * h);
    const m2 = new Uint8ClampedArray(w * h);
    for (let y = 2; y <= 6; y++) {
      for (let x = 2; x <= 6; x++) m1[y * w + x] = 255;
    }
    for (let y = 4; y <= 8; y++) {
      for (let x = 4; x <= 8; x++) m2[y * w + x] = 255;
    }

    const added = combineSelectionMasks(m1, m2, 'add');
    expect(added[8 * w + 8]).toBe(255);

    const sub = combineSelectionMasks(m1, m2, 'subtract');
    expect(sub[5 * w + 5]).toBe(0);
    expect(sub[2 * w + 2]).toBe(255);

    const inverted = modifySelectionMask(m1, w, h, 'invert');
    expect(inverted[0]).toBe(255);
    expect(inverted[4 * w + 4]).toBe(0);

    const boundary = extractSelectionBoundaryCoords(m1, w, h);
    expect(boundary.length).toBe(16); // 5x5 square perimeter = 16 boundary pixels
  });
});
