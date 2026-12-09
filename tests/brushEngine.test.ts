import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BRUSH_SETTINGS,
  stampBrushDab,
  stampHistoryBrushDab,
  stampMixerBrushDab,
} from '../src/engine/brushEngine';

describe('brushEngine', () => {
  it('stamps a standard brush dab onto pixels', () => {
    const px = new Uint8ClampedArray(20 * 20 * 4).fill(255);
    stampBrushDab(px, 20, 20, 10, 10, '#000000', { ...DEFAULT_BRUSH_SETTINGS, size: 8, hardness: 1 }, 'brush');
    const centerIdx = (10 * 20 + 10) * 4;
    expect(px[centerIdx]).toBeLessThan(80);
  });

  it('blends wet paint with underlying canvas via Mixer Brush and updates reservoir', () => {
    const px = new Uint8ClampedArray(20 * 20 * 4);
    for (let i = 0; i < px.length; i += 4) {
      px[i] = 200;
      px[i + 1] = 200;
      px[i + 2] = 200;
      px[i + 3] = 255;
    }
    const nextRes = stampMixerBrushDab(
      px,
      20,
      20,
      10,
      10,
      { r: 0, g: 100, b: 255, remainingLoad: 1 },
      { ...DEFAULT_BRUSH_SETTINGS, size: 8, mixerWetness: 0.5, mixerMix: 0.8 }
    );
    expect(nextRes.r).toBeGreaterThan(0);
    expect(px[(10 * 20 + 10) * 4 + 2]).toBeGreaterThan(200);
  });

  it('restores pixels from a history snapshot via History & Art History Brush', () => {
    const hist = new Uint8ClampedArray(20 * 20 * 4);
    for (let i = 0; i < hist.length; i += 4) {
      hist[i] = 40;
      hist[i + 1] = 180;
      hist[i + 2] = 90;
      hist[i + 3] = 255;
    }
    const cur = new Uint8ClampedArray(20 * 20 * 4).fill(255);
    stampHistoryBrushDab(cur, hist, 20, 20, 10, 10, { ...DEFAULT_BRUSH_SETTINGS, size: 8, opacity: 1, flow: 1 }, false);
    const centerIdx = (10 * 20 + 10) * 4;
    expect(cur[centerIdx]).toBeLessThan(100);
    expect(cur[centerIdx + 1]).toBeGreaterThan(150);
  });
});
