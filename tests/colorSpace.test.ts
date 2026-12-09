import { describe, expect, it } from 'vitest';
import {
  applyLabChannelShift,
  labToSrgb,
  rgba8ToFloat32,
  srgbToLab,
  toneMapHdr32ToRgba8,
} from '../src/engine/colorSpace';

describe('colorSpace', () => {
  it('round-trips sRGB through CIE L*a*b* within 1 LSB', () => {
    const samples: Array<[number, number, number]> = [
      [255, 255, 255],
      [0, 0, 0],
      [49, 168, 255],
      [215, 92, 64],
    ];
    for (const [r, g, b] of samples) {
      const [L, a, bLab] = srgbToLab(r, g, b);
      const [rr, gg, bb] = labToSrgb(L, a, bLab);
      expect(Math.abs(rr - r)).toBeLessThanOrEqual(1);
      expect(Math.abs(gg - g)).toBeLessThanOrEqual(1);
      expect(Math.abs(bb - b)).toBeLessThanOrEqual(1);
    }
  });

  it('tone-maps 32-bit HDR float buffers back to valid 8-bit RGBA', () => {
    const src = new Uint8ClampedArray([200, 120, 60, 255]);
    const hdr = rgba8ToFloat32(src);
    expect(hdr[0]).toBeGreaterThan(0.5);
    const out = toneMapHdr32ToRgba8(hdr, 0.5, 1.0);
    expect(out[3]).toBe(255);
    expect(out[0]).toBeGreaterThan(out[2]);
  });

  it('shifts Lab luminance without altering alpha', () => {
    const src = new Uint8ClampedArray([100, 100, 100, 200]);
    const brighter = applyLabChannelShift(src, 15, 1, 1);
    expect(brighter[0]).toBeGreaterThan(src[0]);
    expect(brighter[3]).toBe(200);
  });
});
