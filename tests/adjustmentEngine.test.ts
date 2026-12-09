import { describe, expect, it } from 'vitest';
import {
  ADJUSTMENT_TYPES,
  applyAdjustment,
  buildGradientLut,
  defaultAdjustment,
  isIdentityAdjustment,
} from '../src/engine/adjustmentEngine';
import { expectNear } from './helpers';

const one = (r: number, g: number, b: number, a = 255) => new Uint8ClampedArray([r, g, b, a]);

describe('adjustmentEngine', () => {
  it('every default spec round-trips through applyAdjustment without throwing and keeps alpha', () => {
    for (const t of ADJUSTMENT_TYPES) {
      const out = applyAdjustment(one(10, 120, 240, 77), defaultAdjustment(t));
      expect(out[3]).toBe(77);
    }
  });

  it('identity detection matches actual behavior for the "no-op" defaults', () => {
    for (const t of ADJUSTMENT_TYPES) {
      const spec = defaultAdjustment(t);
      if (!isIdentityAdjustment(spec)) continue;
      expectNear(applyAdjustment(one(10, 120, 240), spec), [10, 120, 240], 1);
    }
    expect(isIdentityAdjustment({ type: 'invert' })).toBe(false);
  });

  it('levels: input black/white clipping, output range and gamma', () => {
    const lv = (patch: object, v: number) =>
      applyAdjustment(one(v, v, v), { ...(defaultAdjustment('levels') as object), ...patch } as never)[0];
    expect(lv({ inBlack: 50 }, 50)).toBe(0);
    expect(lv({ inBlack: 50 }, 255)).toBe(255);
    expect(lv({ outWhite: 128 }, 255)).toBe(128);
    expect(lv({ outBlack: 100 }, 0)).toBe(100);
    expect(lv({ gamma: 2 }, 128)).toBeGreaterThan(170); // gamma > 1 brightens midtones
    expect(lv({ gamma: 0.5 }, 128)).toBeLessThan(90);
  });

  it('invert', () => {
    expectNear(applyAdjustment(one(10, 20, 30), { type: 'invert' }), [245, 235, 225]);
  });

  it('black & white uses hue weights and leaves neutrals alone', () => {
    const bw = defaultAdjustment('black-white');
    expectNear(applyAdjustment(one(255, 0, 0), bw), [102, 102, 102], 1); // reds 40%
    expectNear(applyAdjustment(one(0, 0, 255), bw), [51, 51, 51], 1); // blues 20%
    expectNear(applyAdjustment(one(90, 90, 90), bw), [90, 90, 90], 0);
    expectNear(applyAdjustment(one(255, 255, 0), bw), [153, 153, 153], 1); // yellows 60% of 255
  });

  it('gradient map maps luminance onto the gradient (and can reverse)', () => {
    const spec = { type: 'gradient-map' as const, stops: [{ pos: 0, color: '#ff0000' }, { pos: 1, color: '#0000ff' }], reverse: false };
    expectNear(applyAdjustment(one(0, 0, 0), spec), [255, 0, 0]);
    expectNear(applyAdjustment(one(255, 255, 255), spec), [0, 0, 255]);
    expectNear(applyAdjustment(one(0, 0, 0), { ...spec, reverse: true }), [0, 0, 255]);
    const lut = buildGradientLut([], false);
    expect(lut[128 * 3]).toBe(128); // empty stops fall back to identity ramp
  });

  it('exposure +1 EV brightens mid-gray in linear light; -inf EV approaches black', () => {
    const up = applyAdjustment(one(128, 128, 128), { type: 'exposure', exposure: 1, offset: 0, gamma: 1 });
    expectNear(up, [176, 176, 176], 1); // srgb(2 * linear(128/255)) = 175.6
    const down = applyAdjustment(one(128, 128, 128), { type: 'exposure', exposure: -10, offset: 0, gamma: 1 });
    expect(down[0]).toBeLessThan(5);
  });

  it('photo filter at density 0 is a no-op and preserves luminosity when asked', () => {
    expectNear(applyAdjustment(one(100, 150, 200), { type: 'photo-filter', color: '#ec8a00', density: 0, preserveLuminosity: true }), [100, 150, 200]);
    const out = applyAdjustment(one(100, 150, 200), { type: 'photo-filter', color: '#ec8a00', density: 100, preserveLuminosity: true });
    const lum = (p: ArrayLike<number>) => 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2];
    expect(Math.abs(lum(out) - lum([100, 150, 200]))).toBeLessThan(3);
    expect(out[0]).toBeGreaterThan(out[2]); // warmed
  });

  it('vibrance boosts muted colors more than saturated ones; neutrals untouched', () => {
    const spec = { type: 'vibrance' as const, vibrance: 80, saturation: 0 };
    const muted = applyAdjustment(one(130, 120, 110), spec);
    const vivid = applyAdjustment(one(250, 20, 10), spec);
    const mutedGain = muted[0] - muted[2] - (130 - 110);
    const vividGain = vivid[0] - vivid[2] - (250 - 10);
    expect(mutedGain).toBeGreaterThan(0);
    expect(mutedGain / 20).toBeGreaterThan(vividGain / 240);
    expectNear(applyAdjustment(one(100, 100, 100), spec), [100, 100, 100], 0);
  });

  it('mask lerps between original and adjusted per pixel', () => {
    const src = new Uint8ClampedArray([10, 10, 10, 255, 10, 10, 10, 255, 10, 10, 10, 255]);
    const mask = new Uint8ClampedArray([0, 255, 128]);
    const out = applyAdjustment(src, { type: 'invert' }, mask);
    expect(out[0]).toBe(10);
    expect(out[4]).toBe(245);
    expect(out[8]).toBeGreaterThan(120);
    expect(out[8]).toBeLessThan(135);
  });

  it('ignores a mask of the wrong size instead of corrupting output', () => {
    const out = applyAdjustment(one(10, 10, 10), { type: 'invert' }, new Uint8ClampedArray(7));
    expect(out[0]).toBe(245);
  });
});
