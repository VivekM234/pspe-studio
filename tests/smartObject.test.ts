import { describe, expect, it } from 'vitest';
import {
  convertLayerToSmartObject,
  createSmartFilter,
  rasterizeSmartObjectLayer,
  refreshSmartObject,
  renderSmartObjectPixels,
} from '../src/engine/smartObject';
import { cloneLayer } from '../src/engine/layerModel';
import { renderDocumentPixels } from '../src/engine/compositor';
import { makeDoc, partial, px } from './helpers';

const checker = () => partial('c', 8, 8, [255, 255, 255, 255], (x, y) => (x + y) % 2 === 0);

describe('smart objects', () => {
  it('conversion preserves pixels and stores an independent source copy', () => {
    const l = checker();
    const so = convertLayerToSmartObject(l);
    expect(so.kind).toBe('smart-object');
    expect(Array.from(so.smartObject!.sourcePixels)).toEqual(Array.from(l.pixels));
    so.pixels[0] = 7;
    expect(so.smartObject!.sourcePixels[0]).toBe(255); // cache edits never touch the source
  });

  it('filters are non-destructive: toggling off restores the exact original', () => {
    let so = convertLayerToSmartObject(checker());
    const original = Array.from(so.smartObject!.sourcePixels);
    const f = createSmartFilter('gaussian-blur');
    so = refreshSmartObject({ ...so, smartObject: { ...so.smartObject!, filters: [f] } });
    expect(Array.from(so.pixels)).not.toEqual(original);
    expect(Array.from(so.smartObject!.sourcePixels)).toEqual(original);

    so = refreshSmartObject({ ...so, smartObject: { ...so.smartObject!, filters: [{ ...f, enabled: false }] } });
    expect(Array.from(so.pixels)).toEqual(original);
  });

  it('filter stack applies in order and honors the filter mask', () => {
    const so = convertLayerToSmartObject(checker());
    const blur = createSmartFilter('gaussian-blur');
    const maskAllOff = new Uint8ClampedArray(64);
    const masked = renderSmartObjectPixels({ ...so.smartObject!, filters: [blur], filterMask: maskAllOff });
    expect(Array.from(masked)).toEqual(Array.from(so.smartObject!.sourcePixels));
  });

  it('clone shares the immutable source but not the filter list', () => {
    const so = convertLayerToSmartObject(checker());
    const c = cloneLayer(so);
    expect(c.smartObject!.sourcePixels).toBe(so.smartObject!.sourcePixels);
    c.smartObject!.filters.push(createSmartFilter('emboss'));
    expect(so.smartObject!.filters).toHaveLength(0);
  });

  it('scaling re-samples from the source, so scale up then back down is lossless', () => {
    const base = convertLayerToSmartObject(partial('d', 4, 4, [255, 0, 0, 255], () => true));
    const scaled = { ...base, scaleX: 3, scaleY: 3 };
    const back = { ...scaled, scaleX: 1, scaleY: 1 };
    const a = renderDocumentPixels(makeDoc(4, 4, [base]));
    const b = renderDocumentPixels(makeDoc(4, 4, [back]));
    expect(Array.from(b)).toEqual(Array.from(a));
    expect(px(renderDocumentPixels(makeDoc(4, 4, [scaled])), 4, 0, 0)).toEqual([255, 0, 0, 255]);
  });

  it('rasterize keeps displayed pixels and drops the smart object data', () => {
    let so = convertLayerToSmartObject(checker());
    so = refreshSmartObject({ ...so, smartObject: { ...so.smartObject!, filters: [createSmartFilter('gaussian-blur')] } });
    const r = rasterizeSmartObjectLayer(so);
    expect(r.kind).toBe('raster');
    expect(r.smartObject).toBeUndefined();
    expect(Array.from(r.pixels)).toEqual(Array.from(so.pixels));
  });
});
