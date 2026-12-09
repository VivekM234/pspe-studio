import { describe, expect, it } from 'vitest';
import {
  computeSelectionBounds,
  createMarqueeMask,
  selectColorRange,
  selectFocusArea,
  selectSubjectAuto,
} from '../src/engine/selectionEngine';
import { contentAwareFill, replaceSky } from '../src/engine/inpaintEngine';

describe('selectionEngine & inpaintEngine', () => {
  it('selects matching pixels in Color Range', () => {
    const w = 16;
    const h = 16;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        px[idx] = x < 8 ? 255 : 0;
        px[idx + 2] = x < 8 ? 0 : 255;
        px[idx + 3] = 255;
      }
    }
    const mask = selectColorRange(px, w, h, [255, 0, 0], 30);
    expect(mask[0]).toBe(255);
    expect(mask[15]).toBe(0);
    const bounds = computeSelectionBounds(mask, w, h);
    expect(bounds).toEqual({ x: 0, y: 0, w: 8, h: 16 });
  });

  it('detects sharp edge regions in Focus Area', () => {
    const w = 24;
    const h = 24;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const val = x < 12 ? ((x + y) % 2 === 0 ? 255 : 0) : 128;
        px[idx] = val;
        px[idx + 1] = val;
        px[idx + 2] = val;
        px[idx + 3] = 255;
      }
    }
    const mask = selectFocusArea(px, w, h, 30);
    expect(mask[4 * w + 4]).toBeGreaterThan(200);
    expect(mask[4 * w + 20]).toBe(0);
  });

  it('fills masked hole using Content-Aware sampling and replaces sky', () => {
    const w = 16;
    const h = 16;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      px[i * 4] = 80;
      px[i * 4 + 1] = 140;
      px[i * 4 + 2] = 220;
      px[i * 4 + 3] = 255;
    }
    const targetMask = createMarqueeMask(w, h, 6, 6, 9, 9);
    // Zero out target hole
    for (let i = 0; i < w * h; i++) {
      if (targetMask[i] > 0) {
        px[i * 4] = 0;
        px[i * 4 + 1] = 0;
        px[i * 4 + 2] = 0;
      }
    }
    const sampleMask = new Uint8ClampedArray(w * h);
    for (let i = 0; i < w * h; i++) sampleMask[i] = targetMask[i] === 0 ? 255 : 0;

    const filled = contentAwareFill(px, w, h, targetMask, sampleMask);
    expect(filled[(7 * w + 7) * 4 + 2]).toBeGreaterThan(150);

    const newSky = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      newSky[i * 4] = 250;
      newSky[i * 4 + 1] = 120;
      newSky[i * 4 + 2] = 60;
      newSky[i * 4 + 3] = 255;
    }
    const skyReplaced = replaceSky(filled, w, h, newSky, 0.5, 0);
    expect(skyReplaced[0]).toBeGreaterThan(150);
  });

  it('isolates center foreground subject in selectSubjectAuto', () => {
    const w = 24;
    const h = 24;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const inCenter = x >= 8 && x <= 15 && y >= 8 && y <= 15;
        px[idx] = inCenter ? 220 : 20;
        px[idx + 1] = inCenter ? 40 : 20;
        px[idx + 2] = inCenter ? 40 : 20;
        px[idx + 3] = 255;
      }
    }
    const mask = selectSubjectAuto(px, w, h);
    expect(mask[12 * w + 12]).toBe(255);
    expect(mask[1 * w + 1]).toBe(0);
  });
});
