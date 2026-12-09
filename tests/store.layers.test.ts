import { beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from '../src/store/useEditorStore';
import { renderDocumentPixels } from '../src/engine/compositor';
import { getChildren } from '../src/engine/layerTree';
import { makeDoc, px, solid } from './helpers';

const W = 6;
const H = 6;
const st = () => useEditorStore.getState();
const doc = () => st().getActiveDoc()!;
const layerNames = () => doc().layers.map((l) => l.name);

function reset(extra: Parameters<typeof makeDoc>[2] = []) {
  const layers = [solid('Background', W, H, [255, 255, 255, 255], { id: 'bg' }), ...extra];
  const d = makeDoc(W, H, layers);
  d.history = [{ id: 'h0', label: 'init', timestamp: 0, width: W, height: H, layers: layers.map((l) => ({ ...l })) }];
  useEditorStore.setState({ documents: [d], activeDocId: d.id, selectionMask: null } as never);
  st().setActiveLayerId(layers[layers.length - 1].id);
}

beforeEach(() => reset([solid('Red', W, H, [255, 0, 0, 255], { id: 'red' })]));

describe('store: layer tree actions', () => {
  it('new layers are created directly above the active layer, inside its group', () => {
    st().groupActiveLayer(); // wraps "Red"
    const groupId = doc().activeLayerId;
    st().setActiveLayerId('red');
    st().addNewLayer('Inside');
    const inside = doc().layers.find((l) => l.name === 'Inside')!;
    expect(inside.parentId).toBe(groupId);
    expect(doc().activeLayerId).toBe(inside.id);
  });

  it('group / undo / redo keep the active layer valid', () => {
    st().groupActiveLayer();
    expect(doc().layers.some((l) => l.kind === 'group')).toBe(true);
    st().undo();
    expect(doc().layers.some((l) => l.kind === 'group')).toBe(false);
    expect(doc().layers.some((l) => l.id === doc().activeLayerId)).toBe(true);
    st().redo();
    expect(doc().layers.some((l) => l.kind === 'group')).toBe(true);
  });

  it('undoing the creation of the active layer falls back to an existing layer', () => {
    st().addAdjustmentLayer('invert');
    const adjId = doc().activeLayerId;
    st().undo();
    expect(doc().layers.some((l) => l.id === adjId)).toBe(false);
    expect(doc().layers.some((l) => l.id === doc().activeLayerId)).toBe(true);
  });

  it('deleting a group removes its children; the last layer cannot be deleted', () => {
    st().groupActiveLayer();
    st().deleteActiveLayer();
    expect(layerNames()).toEqual(['Background']);
    st().setActiveLayerId('bg');
    st().deleteActiveLayer();
    expect(layerNames()).toEqual(['Background']);
  });

  it('duplicating a group duplicates its subtree', () => {
    st().groupActiveLayer();
    st().duplicateActiveLayer();
    const groups = doc().layers.filter((l) => l.kind === 'group');
    expect(groups).toHaveLength(2);
    for (const g of groups) expect(getChildren(doc().layers, g.id)).toHaveLength(1);
  });

  it('ungroup restores the children at the root', () => {
    st().groupActiveLayer();
    st().ungroupActiveGroup();
    expect(doc().layers.some((l) => l.kind === 'group')).toBe(false);
    expect(doc().layers.find((l) => l.id === 'red')!.parentId ?? null).toBeNull();
  });

  it('merge group flattens children into one raster layer with the same look', () => {
    st().groupActiveLayer();
    const before = renderDocumentPixels(doc());
    st().mergeGroupActive();
    expect(doc().layers.filter((l) => l.kind === 'group')).toHaveLength(0);
    expect(Array.from(renderDocumentPixels(doc()))).toEqual(Array.from(before));
  });

  it('clipping mask toggles on and off; refuses on the bottom layer', () => {
    st().toggleClippingMask();
    expect(doc().layers.find((l) => l.id === 'red')!.clipToBelow).toBe(true);
    st().toggleClippingMask();
    expect(doc().layers.find((l) => l.id === 'red')!.clipToBelow).toBe(false);
    st().setActiveLayerId('bg');
    const n = doc().history.length;
    st().toggleClippingMask();
    expect(doc().history.length).toBe(n); // no history entry for a refused action
  });

  it('merge down bakes both layers and matches the on-screen result', () => {
    st().addNewLayer('Blue');
    const blue = doc().layers.find((l) => l.name === 'Blue')!;
    st().setActiveLayerId(blue.id);
    useEditorStore.setState((s) => ({
      documents: s.documents.map((d) => ({
        ...d,
        layers: d.layers.map((l) => (l.id === blue.id ? { ...l, pixels: new Uint8ClampedArray(W * H * 4).fill(0).map((_, i) => (i % 4 === 2 || i % 4 === 3 ? 255 : 0)), opacity: 0.5 } : l)),
      })),
    }));
    const before = renderDocumentPixels(doc());
    st().mergeDownActiveLayer();
    expect(layerNames()).toEqual(['Background', 'Red']);
    expect(Array.from(renderDocumentPixels(doc()))).toEqual(Array.from(before));
  });

  it('merge down refuses when the layer below is a group or adjustment', () => {
    st().addAdjustmentLayer('invert');
    st().addNewLayer('Top');
    const n = layerNames().length;
    st().mergeDownActiveLayer();
    expect(layerNames()).toHaveLength(n);
  });

  it('flatten composites everything including adjustment layers', () => {
    st().addAdjustmentLayer('invert');
    const expected = renderDocumentPixels(doc());
    st().flattenDocument();
    expect(doc().layers).toHaveLength(1);
    expect(Array.from(doc().layers[0].pixels)).toEqual(Array.from(expected));
  });
});

describe('store: adjustment layers', () => {
  it('adds an adjustment layer above the active layer that affects the composite', () => {
    st().addAdjustmentLayer('invert');
    expect(layerNames()).toEqual(['Background', 'Red', 'Invert']);
    expect(px(renderDocumentPixels(doc()), W, 0, 0)).toEqual([0, 255, 255, 255]);
  });

  it('uses the active selection as the layer mask', () => {
    const sel = new Uint8ClampedArray(W * H);
    sel.fill(255, 0, 3); // first 3 pixels only
    useEditorStore.setState((s) => ({ documents: s.documents.map((d) => ({ ...d, selectionMask: sel })) }));
    st().addAdjustmentLayer('invert');
    const out = renderDocumentPixels(doc());
    expect(px(out, W, 0, 0)).toEqual([0, 255, 255, 255]);
    expect(px(out, W, 4, 0)).toEqual([255, 0, 0, 255]);
  });

  it('live updates do not add history; the final edit can be committed explicitly', () => {
    st().addAdjustmentLayer('brightness-contrast');
    const id = doc().activeLayerId;
    const n = doc().history.length;
    st().updateAdjustment(id, { type: 'brightness-contrast', brightness: 40, contrast: 0 });
    expect(doc().history.length).toBe(n);
    st().pushHistory('Brightness/Contrast');
    expect(doc().history.length).toBe(n + 1);
    st().undo();
    expect((doc().layers.find((l) => l.id === id)!.adjustment as { brightness: number }).brightness).toBe(0);
  });

  it('painting / destructive pixel commits are refused on adjustment layers and groups', () => {
    st().addAdjustmentLayer('invert');
    const id = doc().activeLayerId;
    st().commitLayerPixels('Paint', new Uint8ClampedArray(W * H * 4).fill(1));
    expect(doc().layers.find((l) => l.id === id)!.pixels).toHaveLength(0);
    st().fillSelectionOrLayer('fg');
    expect(doc().layers.find((l) => l.id === id)!.pixels).toHaveLength(0);
  });
});

describe('store: smart objects', () => {
  it('smart filters convert the layer, apply non-destructively, and undo', () => {
    st().setActiveLayerId('red');
    st().addSmartFilter('gaussian-blur');
    const so = doc().layers.find((l) => l.id === 'red')!;
    expect(so.kind).toBe('smart-object');
    expect(so.smartObject!.filters).toHaveLength(1);
    st().updateSmartFilter('red', so.smartObject!.filters[0].id, { enabled: false });
    const off = doc().layers.find((l) => l.id === 'red')!;
    expect(Array.from(off.pixels)).toEqual(Array.from(off.smartObject!.sourcePixels));
    st().removeSmartFilter('red', so.smartObject!.filters[0].id);
    expect(doc().layers.find((l) => l.id === 'red')!.smartObject!.filters).toHaveLength(0);
  });

  it('smart objects cannot be painted on until rasterized', () => {
    st().convertToSmartObject();
    st().commitLayerPixels('Paint', new Uint8ClampedArray(W * H * 4).fill(3));
    expect(doc().layers.find((l) => l.id === 'red')!.pixels[0]).toBe(255);
    st().rasterizeActiveLayer();
    expect(doc().layers.find((l) => l.id === 'red')!.kind).toBe('raster');
    st().commitLayerPixels('Paint', new Uint8ClampedArray(W * H * 4).fill(3));
    expect(doc().layers.find((l) => l.id === 'red')!.pixels[0]).toBe(3);
  });
});

describe('store: crop keeps every layer type consistent', () => {
  it('crops pixels, masks and vector masks; shifts smart objects without touching their source', () => {
    st().addAdjustmentLayer('invert');
    st().setActiveLayerId('red');
    st().convertToSmartObject();
    st().setActiveLayerId('bg');
    st().addLayerMask();
    st().setCropDraft({ x: 2, y: 1, w: 4, h: 4 });
    st().commitCropDraft();

    const d = doc();
    expect([d.width, d.height]).toEqual([4, 4]);
    const bg = d.layers.find((l) => l.id === 'bg')!;
    expect(bg.pixels).toHaveLength(4 * 4 * 4);
    expect(bg.mask).toHaveLength(4 * 4);
    const so = d.layers.find((l) => l.id === 'red')!;
    expect([so.x, so.y]).toEqual([-2, -1]);
    expect(so.pixels).toHaveLength(W * H * 4); // source resolution untouched
    const adj = d.layers.find((l) => l.kind === 'adjustment')!;
    expect(adj.pixels).toHaveLength(0);
    expect(() => renderDocumentPixels(d)).not.toThrow();
  });
});
