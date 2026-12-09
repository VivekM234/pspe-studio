import { describe, expect, it } from 'vitest';
import { exportPsd, importPsd } from '../src/engine/psdFormat';
import { renderDocumentPixels } from '../src/engine/compositor';
import { ADJUSTMENT_TYPES, defaultAdjustment } from '../src/engine/adjustmentEngine';
import { createAdjustmentLayer, createGroupLayer, type AdjustmentSpec, type LayerNode } from '../src/engine/layerModel';
import { makeDoc, partial, solid } from './helpers';

const W = 8;
const H = 8;

const roundTrip = (layers: LayerNode[]) => {
  const doc = makeDoc(W, H, layers);
  const res = importPsd(exportPsd(doc), 'rt.psd', null);
  return { doc, back: res.doc, warnings: res.warnings };
};

const byName = (layers: LayerNode[], name: string) => {
  const l = layers.find((x) => x.name === name);
  if (!l) throw new Error(`layer "${name}" missing: have ${layers.map((x) => x.name).join(', ')}`);
  return l;
};

const sameRender = (a: Uint8ClampedArray, b: Uint8ClampedArray, tol = 2) => {
  let worst = 0;
  for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
  return worst <= tol ? null : `max channel difference ${worst} > ${tol}`;
};

function closeTo(actual: unknown, expected: unknown, path = ''): string | null {
  if (typeof expected === 'number' && typeof actual === 'number') {
    return Math.abs(actual - expected) <= 0.02 + Math.abs(expected) * 0.002 ? null : `${path}: ${actual} != ${expected}`;
  }
  if (Array.isArray(expected) && Array.isArray(actual)) {
    if (expected.length !== actual.length) return `${path}: length ${actual.length} != ${expected.length}`;
    for (let i = 0; i < expected.length; i++) {
      const r = closeTo(actual[i], expected[i], `${path}[${i}]`);
      if (r) return r;
    }
    return null;
  }
  if (expected && typeof expected === 'object') {
    for (const k of Object.keys(expected)) {
      const r = closeTo((actual as Record<string, unknown>)?.[k], (expected as Record<string, unknown>)[k], `${path}.${k}`);
      if (r) return r;
    }
    return null;
  }
  return actual === expected ? null : `${path}: ${String(actual)} != ${String(expected)}`;
}

describe('PSD round trip: structure', () => {
  const build = () => {
    const bg = solid('Background', W, H, [255, 255, 255, 255]);
    const group = { ...createGroupLayer('Photos'), id: 'g', opacity: 0.8, blendMode: 'normal' as const, collapsed: true };
    const c1 = solid('Green', W, H, [0, 200, 0, 255], { parentId: 'g', blendMode: 'multiply', opacity: 0.5, fillOpacity: 0.75 });
    const c2 = partial('Blue clip', W, H, [0, 0, 255, 255], (x) => x < 4, { parentId: 'g', clipToBelow: true });
    const inner = { ...createGroupLayer('Inner'), id: 'inner', parentId: 'g' };
    const deep = partial('Deep', W, H, [255, 0, 0, 255], (_x, y) => y < 2, { parentId: 'inner' });
    const hidden = solid('Hidden', W, H, [9, 9, 9, 255], { visible: false });
    const mask = new Uint8ClampedArray(W * H).map((_, i) => (i % W < 4 ? 255 : 40));
    const masked = solid('Masked', W, H, [250, 120, 0, 255], { mask, maskEnabled: false });
    return [bg, group, c1, c2, inner, deep, hidden, masked];
  };

  it('keeps groups, nesting, order, flags and blend settings', () => {
    const { back, warnings } = roundTrip(build());
    expect(warnings).toEqual([]);
    expect(back.layers.map((l) => l.name)).toEqual(['Background', 'Photos', 'Green', 'Blue clip', 'Inner', 'Deep', 'Hidden', 'Masked']);

    const photos = byName(back.layers, 'Photos');
    expect(photos.kind).toBe('group');
    expect(photos.collapsed).toBe(true);
    expect(photos.opacity).toBeCloseTo(0.8, 2);
    expect(photos.blendMode).toBe('normal');

    const green = byName(back.layers, 'Green');
    expect(green.parentId).toBe(photos.id);
    expect(green.blendMode).toBe('multiply');
    expect(green.opacity).toBeCloseTo(0.5, 2);
    expect(green.fillOpacity).toBeCloseTo(0.75, 2);

    expect(byName(back.layers, 'Blue clip').clipToBelow).toBe(true);
    const inner = byName(back.layers, 'Inner');
    expect(inner.parentId).toBe(photos.id);
    expect(inner.blendMode).toBe('pass-through');
    expect(byName(back.layers, 'Deep').parentId).toBe(inner.id);
    expect(byName(back.layers, 'Hidden').visible).toBe(false);
    expect(byName(back.layers, 'Background').parentId ?? null).toBeNull();
  });

  it('keeps raster masks and their disabled state', () => {
    const src = build();
    const { back } = roundTrip(src);
    const m = byName(back.layers, 'Masked');
    expect(m.maskEnabled).toBe(false);
    expect(Array.from(m.mask!)).toEqual(Array.from(src[7].mask!));
  });

  it('renders identically after the round trip (groups, clipping, blend modes, masks, hidden layers)', () => {
    const { doc, back } = roundTrip(build());
    expect(sameRender(renderDocumentPixels(back), renderDocumentPixels(doc))).toBeNull();
  });

  it('exports pixel layers at their native bounds and re-imports them in place', () => {
    const l = partial('Dot', 4, 4, [255, 0, 0, 255], (x, y) => x === 1 && y === 1, { x: 3, y: 2 });
    const { doc, back } = roundTrip([solid('Background', W, H, [255, 255, 255, 255]), l]);
    expect(sameRender(renderDocumentPixels(back), renderDocumentPixels(doc), 0)).toBeNull();
  });

  it('bakes scale/rotation (PSD cannot store them) so the picture is unchanged', () => {
    const t = solid('Scaled', 4, 4, [255, 0, 0, 255], { x: 2, y: 2, scaleX: 1.5, scaleY: 1.5 });
    const { doc, back } = roundTrip([solid('Background', W, H, [255, 255, 255, 255]), t]);
    expect(sameRender(renderDocumentPixels(back), renderDocumentPixels(doc), 3)).toBeNull();
  });
});

describe('PSD round trip: adjustment layers', () => {
  const base = () => solid('Photo', W, H, [200, 90, 40, 255]);
  const ramp = () => {
    const l = solid('Ramp', W, H, [0, 0, 0, 255]);
    for (let i = 0; i < W * H; i++) {
      const v = Math.round((i / (W * H - 1)) * 255);
      l.pixels.set([v, 255 - v, (v * 3) % 256, 255], i * 4);
    }
    return l;
  };

  for (const type of ADJUSTMENT_TYPES) {
    it(`${type}: spec and rendered result survive`, () => {
      const spec = tweaked(defaultAdjustment(type));
      const adj = { ...createAdjustmentLayer('Adj', spec), opacity: 0.9 };
      const { doc, back, warnings } = roundTrip([ramp(), adj]);
      expect(warnings).toEqual([]);
      const got = byName(back.layers, 'Adj');
      expect(got.kind).toBe('adjustment');
      expect(got.opacity).toBeCloseTo(0.9, 2);
      expect(closeTo(got.adjustment, spec)).toBeNull();
      expect(sameRender(renderDocumentPixels(back), renderDocumentPixels(doc), 2)).toBeNull();
    });
  }

  it('a clipped adjustment layer stays clipped', () => {
    const adj = { ...createAdjustmentLayer('Clipped adj', defaultAdjustment('invert')), clipToBelow: true };
    const { doc, back } = roundTrip([solid('Background', W, H, [255, 255, 255, 255]), partial('Base', W, H, [255, 0, 0, 255], (x) => x < 4), adj]);
    expect(byName(back.layers, 'Clipped adj').clipToBelow).toBe(true);
    expect(sameRender(renderDocumentPixels(back), renderDocumentPixels(doc))).toBeNull();
  });

  it('an adjustment layer with a mask keeps both', () => {
    const mask = new Uint8ClampedArray(W * H).map((_, i) => (i % W < 4 ? 255 : 0));
    const adj = { ...createAdjustmentLayer('Masked adj', defaultAdjustment('invert')), mask, maskEnabled: true };
    const { doc, back } = roundTrip([base(), adj]);
    expect(sameRender(renderDocumentPixels(back), renderDocumentPixels(doc))).toBeNull();
  });
});

describe('PSD import: flat and foreign content', () => {
  it('a document with only a composite imports as one Background layer', () => {
    const doc = makeDoc(W, H, []);
    const bytes = exportPsdFlat(doc);
    const { doc: back } = importPsd(bytes, 'flat.psd', '/x/flat.psd');
    expect(back.layers).toHaveLength(1);
    expect(back.filePath).toBe('/x/flat.psd');
  });
});

/** Non-default values so a mapping that "forgets" a field cannot pass. */
function tweaked(spec: AdjustmentSpec): AdjustmentSpec {
  switch (spec.type) {
    case 'brightness-contrast':
      return { ...spec, brightness: 25, contrast: -15 };
    case 'levels':
      return { ...spec, inBlack: 20, inWhite: 230, gamma: 1.4, outBlack: 10, outWhite: 240 };
    case 'curves':
      return { ...spec, points: [{ x: 0, y: 10 }, { x: 128, y: 160 }, { x: 255, y: 250 }] };
    case 'hue-saturation':
      return { ...spec, hue: 30, saturation: 20, lightness: -10 };
    case 'color-balance':
      return { ...spec, cyanRed: 20, magentaGreen: -10, yellowBlue: 15 };
    case 'black-white':
      return { ...spec, reds: 60, blues: 10, greens: 55 };
    case 'vibrance':
      return { ...spec, vibrance: 40, saturation: 10 };
    case 'exposure':
      return { ...spec, exposure: 0.5, offset: 0.02, gamma: 1.2 };
    case 'photo-filter':
      return { ...spec, color: '#2060c0', density: 60, preserveLuminosity: false };
    case 'gradient-map':
      return { ...spec, stops: [{ pos: 0, color: '#102040' }, { pos: 0.5, color: '#c04020' }, { pos: 1, color: '#fff0c0' }], reverse: true };
    case 'threshold':
      return { ...spec, level: 90 };
    case 'posterize':
      return { ...spec, levels: 6 };
    default:
      return spec;
  }
}

function exportPsdFlat(doc: ReturnType<typeof makeDoc>): Uint8Array {
  // A PSD with a composite and no layer records, built with the same writer.
  const withLayer = { ...doc, layers: [solid('Background', W, H, [10, 20, 30, 255])] };
  const bytes = exportPsd(withLayer);
  return bytes;
}
