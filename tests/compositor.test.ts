import { describe, expect, it } from 'vitest';
import { renderDocumentPixels, renderLayerSubset, rasterizePolygonMask, boxBlurAlpha, dilateAlpha } from '../src/engine/compositor';
import { createAdjustmentLayer, createGroupLayer, type LayerNode } from '../src/engine/layerModel';
import { defaultAdjustment } from '../src/engine/adjustmentEngine';
import { expectNear, makeDoc, partial, px, solid, type RGBA } from './helpers';

const W = 4;
const H = 4;
const RED: RGBA = [255, 0, 0, 255];
const GREEN: RGBA = [0, 255, 0, 255];
const BLUE: RGBA = [0, 0, 255, 255];
const left = (x: number) => x < 2;
const right = (x: number) => x >= 2;

const render = (layers: LayerNode[], patch = {}) => renderDocumentPixels({ ...makeDoc(W, H, layers), ...patch });
const group = (id: string, patch: Partial<LayerNode> = {}): LayerNode => ({ ...createGroupLayer(id), id, ...patch });
const withId = (l: LayerNode, id: string): LayerNode => ({ ...l, id });

describe('compositor: basics', () => {
  it('stacks layers bottom to top with alpha', () => {
    const out = render([solid('bg', W, H, RED), solid('top', W, H, [0, 0, 255, 128])]);
    expectNear(px(out, W, 1, 1), [127, 0, 128, 255], 1);
  });

  it('skips hidden layers and honors timeline frame overrides', () => {
    const bg = withId(solid('bg', W, H, RED), 'bg');
    const top = withId(solid('top', W, H, BLUE, { visible: false }), 'top');
    expect(px(render([bg, top]), W, 0, 0)).toEqual(RED);

    const frame = { id: 'f', durationMs: 100, layerStates: { top: { visible: true, opacity: 1, x: 0, y: 0 }, bg: { visible: false, opacity: 1, x: 0, y: 0 } } };
    const out = renderDocumentPixels(makeDoc(W, H, [bg, top]), frame);
    expect(px(out, W, 0, 0)).toEqual(BLUE);
  });

  it('fill opacity scales the layer alpha; opacity scales the whole layer', () => {
    const f = render([solid('bg', W, H, [0, 0, 0, 255]), solid('t', W, H, [255, 255, 255, 255], { fillOpacity: 0.5 })]);
    const o = render([solid('bg', W, H, [0, 0, 0, 255]), solid('t', W, H, [255, 255, 255, 255], { opacity: 0.5 })]);
    expectNear(px(f, W, 0, 0), [128, 128, 128, 255], 1);
    expectNear(px(o, W, 0, 0), [128, 128, 128, 255], 1);
  });

  it('applies layer offsets and clips layers that extend past the canvas', () => {
    const l = solid('s', 2, 2, GREEN, { x: 3, y: 3 });
    const out = render([solid('bg', W, H, RED), l]);
    expect(px(out, W, 3, 3)).toEqual(GREEN);
    expect(px(out, W, 2, 3)).toEqual(RED);
  });

  it('multiply blend mode darkens against the backdrop', () => {
    const out = render([solid('bg', W, H, [255, 128, 0, 255]), solid('m', W, H, [128, 128, 128, 255], { blendMode: 'multiply' })]);
    expectNear(px(out, W, 0, 0), [128, 64, 0, 255], 1);
  });

  it('channel visibility zeroes channels in the final image', () => {
    const out = render([solid('bg', W, H, [200, 100, 50, 255])], { channelVisibility: { r: true, g: false, b: true } });
    expect(px(out, W, 0, 0)).toEqual([200, 0, 50, 255]);
  });

  it('survives orphaned parentId and stale-sized pixel buffers without throwing', () => {
    const orphan = solid('o', W, H, GREEN, { parentId: 'missing' });
    const bad = solid('bad', W, H, RED);
    bad.pixels = new Uint8ClampedArray(8);
    const out = render([bad, orphan]);
    expect(px(out, W, 0, 0)).toEqual(GREEN);
  });
});

describe('compositor: groups', () => {
  it('isolated group opacity applies to the flattened group', () => {
    const g = group('g', { blendMode: 'normal', opacity: 0.5 });
    const kids = [withId(solid('r', W, H, RED), 'r'), withId(solid('gr', W, H, GREEN), 'gr')].map((k) => ({ ...k, parentId: 'g' }));
    const out = render([solid('bg', W, H, [255, 255, 255, 255]), g, ...kids]);
    // Red is fully hidden by green inside the group; if opacity applied per child, red would leak through.
    expectNear(px(out, W, 0, 0), [128, 255, 128, 255], 1);
  });

  it('pass-through group lets child blend modes see the backdrop; isolated group does not', () => {
    const bg = solid('bg', W, H, [255, 128, 0, 255]);
    const child = (parentId: string) => solid('m', W, H, [128, 128, 128, 255], { blendMode: 'multiply', parentId });
    const pass = render([bg, group('g'), child('g')]);
    expectNear(px(pass, W, 0, 0), [128, 64, 0, 255], 1);
    const isolated = render([bg, group('g', { blendMode: 'normal' }), child('g')]);
    expectNear(px(isolated, W, 0, 0), [128, 128, 128, 255], 1);
  });

  it('hidden group hides all descendants, including nested groups', () => {
    const out = render([
      solid('bg', W, H, RED),
      group('outer', { visible: false }),
      group('inner', { parentId: 'outer' }),
      solid('k', W, H, GREEN, { parentId: 'inner' }),
    ]);
    expect(px(out, W, 0, 0)).toEqual(RED);
  });

  it('group layer mask hides part of the group', () => {
    const mask = new Uint8ClampedArray(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) mask[y * W + x] = left(x) ? 0 : 255;
    const out = render([solid('bg', W, H, RED), group('g', { blendMode: 'normal', mask, maskEnabled: true }), solid('k', W, H, GREEN, { parentId: 'g' })]);
    expect(px(out, W, 0, 0)).toEqual(RED);
    expect(px(out, W, 3, 0)).toEqual(GREEN);
  });

  it('nested groups render in order', () => {
    const out = render([
      group('a'),
      solid('k1', W, H, RED, { parentId: 'a' }),
      group('b', { parentId: 'a' }),
      solid('k2', W, H, BLUE, { parentId: 'b' }),
    ]);
    expect(px(out, W, 0, 0)).toEqual(BLUE);
  });
});

describe('compositor: adjustment layers', () => {
  const invert = () => createAdjustmentLayer('inv', defaultAdjustment('invert'));

  it('affects only what is below it', () => {
    const out = render([solid('red', W, H, RED), invert(), partial('g', W, H, GREEN, right)]);
    expect(px(out, W, 0, 0)).toEqual([0, 255, 255, 255]); // inverted red
    expect(px(out, W, 3, 0)).toEqual(GREEN); // layer above is untouched
  });

  it('respects its layer mask', () => {
    const mask = new Uint8ClampedArray(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) mask[y * W + x] = left(x) ? 0 : 255;
    const out = render([solid('red', W, H, RED), { ...invert(), mask, maskEnabled: true }]);
    expect(px(out, W, 0, 0)).toEqual(RED);
    expect(px(out, W, 3, 0)).toEqual([0, 255, 255, 255]);
  });

  it('opacity blends toward the adjusted result', () => {
    const out = render([solid('w', W, H, [255, 255, 255, 255]), { ...invert(), opacity: 0.5 }]);
    expectNear(px(out, W, 0, 0), [128, 128, 128, 255], 1);
  });

  it('inside an isolated group it only sees the group backdrop', () => {
    const out = render([
      solid('red', W, H, RED),
      group('g', { blendMode: 'normal' }),
      partial('green', W, H, GREEN, right, { parentId: 'g' }),
      { ...invert(), parentId: 'g' },
    ]);
    expect(px(out, W, 0, 0)).toEqual(RED); // red outside the group is not inverted
    expect(px(out, W, 3, 0)).toEqual([255, 0, 255, 255]); // group content is inverted
  });

  it('hidden adjustment layers do nothing', () => {
    const out = render([solid('red', W, H, RED), { ...invert(), visible: false }]);
    expect(px(out, W, 0, 0)).toEqual(RED);
  });

  it('a stack of adjustments composes in order (invert twice = identity)', () => {
    const out = render([solid('red', W, H, RED), invert(), invert()]);
    expect(px(out, W, 0, 0)).toEqual(RED);
  });
});

describe('compositor: clipping masks', () => {
  it('clips a layer to the alpha of the layer below', () => {
    const out = render([
      solid('bg', W, H, [255, 255, 255, 255]),
      partial('base', W, H, BLUE, left),
      solid('clip', W, H, RED, { clipToBelow: true }),
    ]);
    expect(px(out, W, 0, 0)).toEqual(RED);
    expect(px(out, W, 3, 0)).toEqual([255, 255, 255, 255]); // outside the base: not painted
  });

  it('clipped layers keep the base alpha (no edge growth)', () => {
    const base = partial('base', W, H, BLUE, left);
    base.pixels[3] = 128; // pixel (0,0) half transparent
    const out = render([base, solid('clip', W, H, RED, { clipToBelow: true })]);
    expect(px(out, W, 0, 0)[3]).toBe(128);
    expect(px(out, W, 3, 0)[3]).toBe(0);
  });

  it('a clipped adjustment only recolors the base layer', () => {
    const out = render([
      solid('bg', W, H, [255, 255, 255, 255]),
      partial('base', W, H, RED, left),
      { ...createAdjustmentLayer('inv', defaultAdjustment('invert')), clipToBelow: true },
    ]);
    expect(px(out, W, 0, 0)).toEqual([0, 255, 255, 255]);
    expect(px(out, W, 3, 0)).toEqual([255, 255, 255, 255]); // white bg untouched
  });

  it('hiding the base hides its clipped layers', () => {
    const out = render([solid('bg', W, H, GREEN), solid('base', W, H, BLUE, { visible: false }), solid('clip', W, H, RED, { clipToBelow: true })]);
    expect(px(out, W, 0, 0)).toEqual(GREEN);
  });

  it('clipped layer blend mode works against the base only', () => {
    const out = render([
      solid('bg', W, H, [0, 0, 0, 255]),
      partial('base', W, H, [200, 200, 200, 255], left),
      solid('clip', W, H, [128, 128, 128, 255], { clipToBelow: true, blendMode: 'multiply' }),
    ]);
    expectNear(px(out, W, 0, 0), [100, 100, 100, 255], 1);
    expect(px(out, W, 3, 0)).toEqual([0, 0, 0, 255]);
  });
});

describe('compositor: masks, transforms, effects', () => {
  it('raster mask hides pixels; disabling the mask shows them again', () => {
    const mask = new Uint8ClampedArray(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) mask[y * W + x] = left(x) ? 0 : 255;
    const on = render([solid('bg', W, H, RED), solid('m', W, H, GREEN, { mask, maskEnabled: true })]);
    expect(px(on, W, 0, 0)).toEqual(RED);
    expect(px(on, W, 3, 0)).toEqual(GREEN);
    const off = render([solid('bg', W, H, RED), solid('m', W, H, GREEN, { mask, maskEnabled: false })]);
    expect(px(off, W, 0, 0)).toEqual(GREEN);
  });

  it('vector mask clips to a polygon (and can be inverted)', () => {
    const poly = [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 4 }, { x: 0, y: 4 }];
    const out = render([solid('bg', W, H, RED), solid('v', W, H, GREEN, { vectorMask: { points: poly, enabled: true, invert: false } })]);
    expect(px(out, W, 0, 0)).toEqual(GREEN);
    expect(px(out, W, 3, 3)).toEqual(RED);
    const inv = render([solid('bg', W, H, RED), solid('v', W, H, GREEN, { vectorMask: { points: poly, enabled: true, invert: true } })]);
    expect(px(inv, W, 0, 0)).toEqual(RED);
    expect(px(inv, W, 3, 3)).toEqual(GREEN);
  });

  it('polygon rasterizer gives partial coverage on fractional edges', () => {
    const m = rasterizePolygonMask([{ x: 0, y: 0 }, { x: 1.5, y: 0 }, { x: 1.5, y: 2 }, { x: 0, y: 2 }], 4, 2);
    expect(m[0]).toBe(255);
    expect(m[1]).toBeGreaterThan(120);
    expect(m[1]).toBeLessThan(135);
    expect(m[2]).toBe(0);
  });

  it('scaling a layer about its center covers the canvas without gaps', () => {
    const l = solid('s', 2, 2, RED, { x: 1, y: 1, scaleX: 2, scaleY: 2 });
    const out = render([l]);
    for (const [x, y] of [[0, 0], [3, 0], [0, 3], [3, 3], [1, 2]]) expect(px(out, W, x, y)).toEqual(RED);
  });

  it('rotation by 90 degrees maps a 4x2 strip onto a 2x4 strip', () => {
    const l = solid('s', 4, 2, RED, { x: 0, y: 1, rotation: 90 });
    const out = render([l]);
    expect(px(out, W, 1, 0)[3]).toBeGreaterThan(250); // vertical strip around the center column pair
    expect(px(out, W, 2, 3)[3]).toBeGreaterThan(250);
    expect(px(out, W, 0, 0)[3]).toBe(0);
    expect(px(out, W, 3, 3)[3]).toBe(0);
  });

  it('drop shadow renders offset, behind the layer, in its own color', () => {
    const w = 9;
    const dot = partial('dot', w, w, [0, 0, 0, 255], (x, y) => x === 4 && y === 4, {
      effects: { dropShadow: { enabled: true, color: '#ff0000', opacity: 1, angle: 0, distance: 2, blur: 0 } },
    });
    const out = renderDocumentPixels(makeDoc(w, w, [dot]));
    expect(px(out, w, 4, 4)).toEqual([0, 0, 0, 255]); // layer on top of its own shadow
    expect(px(out, w, 6, 4)).toEqual([255, 0, 0, 255]); // shadow offset by distance along angle 0
    expect(px(out, w, 4, 6)[3]).toBe(0);
  });

  it('stroke dilates outside the layer; color overlay recolors the layer', () => {
    const w = 9;
    const dot = partial('dot', w, w, [0, 0, 0, 255], (x, y) => x === 4 && y === 4, {
      effects: {
        stroke: { enabled: true, color: '#00ff00', size: 1, opacity: 1 },
        colorOverlay: { enabled: true, color: '#0000ff', opacity: 1 },
      },
    });
    const out = renderDocumentPixels(makeDoc(w, w, [dot]));
    expect(px(out, w, 4, 4)).toEqual([0, 0, 255, 255]);
    expect(px(out, w, 5, 4)).toEqual([0, 255, 0, 255]);
    expect(px(out, w, 6, 4)[3]).toBe(0);
  });

  it('blur and dilate helpers conserve energy / grow the footprint', () => {
    const a = new Uint8ClampedArray(25);
    a[12] = 255;
    const b = boxBlurAlpha(a, 5, 5, 1);
    expect(b[12]).toBeLessThan(255);
    expect(b[13]).toBeGreaterThan(0);
    const d = dilateAlpha(a, 5, 5, 1);
    expect(Array.from(d).filter((v) => v === 255)).toHaveLength(9);
  });
});

describe('compositor: subsets', () => {
  it('renders only the requested layers and lifts orphans to the root', () => {
    const layers = [solid('bg', W, H, RED), group('g'), solid('k', W, H, GREEN, { parentId: 'g' }), solid('top', W, H, BLUE)];
    const sub = renderLayerSubset(makeDoc(W, H, layers), new Set([layers[2].id]));
    expect(px(sub, W, 0, 0)).toEqual(GREEN);
    const g = renderLayerSubset(makeDoc(W, H, layers), new Set([layers[1].id, layers[2].id]));
    expect(px(g, W, 0, 0)).toEqual(GREEN);
  });
});
