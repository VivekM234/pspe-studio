import { describe, expect, it } from 'vitest';
import { blendSurfaceInto } from '../src/engine/blendModes';
import type { BlendMode } from '../src/engine/layerModel';
import { expectNear } from './helpers';

const blend = (dst: number[], src: number[], mode: BlendMode, opacity = 1, atop = false) => {
  const d = new Uint8ClampedArray(dst);
  blendSurfaceInto(d, new Uint8ClampedArray(src), mode, opacity, atop);
  return Array.from(d);
};

describe('blendSurfaceInto', () => {
  it('normal at partial source alpha mixes toward the source', () => {
    expectNear(blend([200, 100, 50, 255], [0, 0, 0, 128], 'normal'), [100, 50, 25, 255]);
  });

  it('normal over transparent backdrop takes the source color and alpha', () => {
    expect(blend([9, 9, 9, 0], [10, 20, 30, 128], 'normal')).toEqual([10, 20, 30, 128]);
  });

  it('opacity scales source alpha', () => {
    expectNear(blend([0, 0, 0, 255], [255, 255, 255, 255], 'normal', 0.5), [128, 128, 128, 255]);
  });

  it('multiply / screen / difference / linear-dodge', () => {
    expectNear(blend([200, 100, 50, 255], [128, 128, 128, 255], 'multiply'), [100, 50, 25]);
    expectNear(blend([200, 100, 50, 255], [128, 128, 128, 255], 'screen'), [228, 178, 153]);
    expectNear(blend([200, 100, 50, 255], [50, 150, 250, 255], 'difference'), [150, 50, 200]);
    expectNear(blend([200, 100, 50, 255], [100, 100, 100, 255], 'linear-dodge'), [255, 200, 150]);
  });

  it('linear-burn, hard-mix and pin-light have their defining behavior', () => {
    expectNear(blend([200, 100, 50, 255], [100, 100, 100, 255], 'linear-burn'), [45, 0, 0]);
    expectNear(blend([200, 100, 50, 255], [100, 200, 255, 255], 'hard-mix'), [255, 255, 255]);
    expectNear(blend([10, 10, 10, 255], [51, 51, 51, 255], 'pin-light'), [10, 10, 10]); // dark source: min(cb, 2cs)
    expectNear(blend([10, 10, 10, 255], [200, 200, 200, 255], 'pin-light'), [145, 145, 145]); // light: max(cb, 2cs-1)
  });

  it('a blend mode over a transparent backdrop degrades to normal', () => {
    expect(blend([0, 0, 0, 0], [10, 20, 30, 255], 'multiply')).toEqual([10, 20, 30, 255]);
  });

  it('luminosity of white over red gives white; hue over gray stays gray', () => {
    expectNear(blend([255, 0, 0, 255], [255, 255, 255, 255], 'luminosity'), [255, 255, 255]);
    expectNear(blend([128, 128, 128, 255], [0, 255, 0, 255], 'hue'), [128, 128, 128]);
  });

  it('atop preserves destination alpha and ignores empty backdrop', () => {
    expect(blend([0, 0, 255, 128], [255, 0, 0, 255], 'normal', 1, true)).toEqual([255, 0, 0, 128]);
    expect(blend([0, 0, 0, 0], [255, 0, 0, 255], 'normal', 1, true)).toEqual([0, 0, 0, 0]);
  });

  it('skips fully transparent source pixels', () => {
    expect(blend([5, 6, 7, 255], [255, 255, 255, 0], 'multiply')).toEqual([5, 6, 7, 255]);
  });
});
