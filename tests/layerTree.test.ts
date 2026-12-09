import { describe, expect, it } from 'vitest';
import {
  buildDisplayRows,
  clippingBaseOf,
  duplicateLayerTree,
  getChildren,
  getDescendantIds,
  groupLayer,
  insertAbove,
  isWithin,
  moveLayer,
  pickActiveAfterRemoval,
  removeLayerTree,
  setClipToBelow,
  stepLayer,
  translateLayer,
  ungroupLayer,
} from '../src/engine/layerTree';
import { createGroupLayer, type LayerNode } from '../src/engine/layerModel';
import { solid } from './helpers';

const mk = (name: string, patch: Partial<LayerNode> = {}) => solid(name, 2, 2, [255, 0, 0, 255], { id: name, ...patch });
const names = (ls: LayerNode[]) => ls.map((l) => l.name);

describe('layerTree', () => {
  it('groups a layer in place and keeps sibling order', () => {
    const layers = [mk('a'), mk('b'), mk('c')];
    const r = groupLayer(layers, 'b', 'G')!;
    expect(getChildren(r.layers, null).map((l) => l.name)).toEqual(['a', 'G', 'c']);
    expect(getChildren(r.layers, r.groupId).map((l) => l.name)).toEqual(['b']);
  });

  it('ungroup puts children in the group slot with the group parent', () => {
    const g = { ...createGroupLayer('G'), id: 'G' };
    const layers = [mk('a'), g, mk('x', { parentId: 'G' }), mk('y', { parentId: 'G' }), mk('c')];
    const r = ungroupLayer(layers, 'G')!;
    expect(getChildren(r.layers, null).map((l) => l.name)).toEqual(['a', 'x', 'y', 'c']);
    expect(r.layers.find((l) => l.id === 'G')).toBeUndefined();
  });

  it('ungroup of a nested group lifts children into the outer group', () => {
    const outer = { ...createGroupLayer('O'), id: 'O' };
    const inner = { ...createGroupLayer('I'), id: 'I', parentId: 'O' };
    const layers = [outer, inner, mk('k', { parentId: 'I' })];
    const r = ungroupLayer(layers, 'I')!;
    expect(r.layers.find((l) => l.id === 'k')!.parentId).toBe('O');
  });

  it('moves a layer into a group on top of its children', () => {
    const g = { ...createGroupLayer('G'), id: 'G' };
    const layers = [mk('a'), g, mk('x', { parentId: 'G' }), mk('b')];
    const r = moveLayer(layers, 'b', { kind: 'into', groupId: 'G' })!;
    expect(getChildren(r, 'G').map((l) => l.name)).toEqual(['x', 'b']);
    expect(getChildren(r, null).map((l) => l.name)).toEqual(['a', 'G']);
  });

  it('refuses to move a group into itself or its descendants', () => {
    const g = { ...createGroupLayer('G'), id: 'G' };
    const h = { ...createGroupLayer('H'), id: 'H', parentId: 'G' };
    const layers = [g, h];
    expect(moveLayer(layers, 'G', { kind: 'into', groupId: 'H' })).toBeNull();
    expect(moveLayer(layers, 'G', { kind: 'into', groupId: 'G' })).toBeNull();
    expect(moveLayer([mk('a'), mk('b')], 'a', { kind: 'into', groupId: 'b' })).toBeNull();
  });

  it('moves above/below a reference across parents', () => {
    const g = { ...createGroupLayer('G'), id: 'G' };
    const layers = [g, mk('x', { parentId: 'G' }), mk('y', { parentId: 'G' }), mk('free')];
    const r = moveLayer(layers, 'free', { kind: 'below', refId: 'y' })!;
    expect(getChildren(r, 'G').map((l) => l.name)).toEqual(['x', 'free', 'y']);
    expect(r.find((l) => l.id === 'free')!.parentId).toBe('G');
  });

  it('steps up/down among siblings only', () => {
    const layers = [mk('a'), mk('b'), mk('c')];
    expect(names(getChildren(stepLayer(layers, 'a', 'up'), null))).toEqual(['b', 'a', 'c']);
    expect(stepLayer(layers, 'c', 'up')).toBe(layers);
    expect(stepLayer(layers, 'a', 'down')).toBe(layers);
  });

  it('removes a subtree and chooses a sensible next active layer', () => {
    const g = { ...createGroupLayer('G'), id: 'G' };
    const layers = [mk('a'), g, mk('x', { parentId: 'G' }), mk('c')];
    const r = removeLayerTree(layers, 'G');
    expect(names(r.layers)).toEqual(['a', 'c']);
    expect([...r.removedIds].sort()).toEqual(['G', 'x']);
    expect(pickActiveAfterRemoval(layers, 'G', r.layers)).toBe('a');
  });

  it('duplicates a group subtree with fresh ids and remapped parents', () => {
    const g = { ...createGroupLayer('G'), id: 'G' };
    const layers = [g, mk('x', { parentId: 'G' }), mk('y', { parentId: 'G' })];
    const r = duplicateLayerTree(layers, 'G')!;
    expect(r.layers).toHaveLength(6);
    const copy = r.layers.find((l) => l.id === r.newRootId)!;
    expect(copy.name).toBe('G copy');
    const kids = getChildren(r.layers, r.newRootId);
    expect(kids.map((k) => k.name)).toEqual(['x', 'y']);
    expect(new Set(r.layers.map((l) => l.id)).size).toBe(6);
    expect(getChildren(r.layers, 'G')).toHaveLength(2);
  });

  it('display rows are top-down and skip collapsed groups', () => {
    const g = { ...createGroupLayer('G'), id: 'G', collapsed: true };
    const layers = [mk('a'), g, mk('x', { parentId: 'G' }), mk('c')];
    expect(buildDisplayRows(layers).map((r) => r.layer.name)).toEqual(['c', 'G', 'a']);
    const open = layers.map((l) => (l.id === 'G' ? { ...l, collapsed: false } : l));
    const rows = buildDisplayRows(open);
    expect(rows.map((r) => `${r.layer.name}:${r.depth}`)).toEqual(['c:0', 'G:0', 'x:1', 'a:0']);
    expect(rows[1].hasChildren).toBe(true);
  });

  it('clipping masks bind to the nearest unclipped layer below', () => {
    const layers = [mk('base'), mk('c1', { clipToBelow: true }), mk('c2', { clipToBelow: true }), mk('top')];
    expect(clippingBaseOf(layers, 'c2')!.name).toBe('base');
    expect(clippingBaseOf(layers, 'top')).toBeNull();
    expect(setClipToBelow(layers, 'base', true)).toBe(layers); // nothing below the bottom layer
    expect(setClipToBelow(layers, 'top', true).find((l) => l.id === 'top')!.clipToBelow).toBe(true);
  });

  it('insertAbove inherits the reference parent', () => {
    const g = { ...createGroupLayer('G'), id: 'G' };
    const layers = [g, mk('x', { parentId: 'G' }), mk('free')];
    const r = insertAbove(layers, 'x', mk('n'));
    expect(r.find((l) => l.id === 'n')!.parentId).toBe('G');
    expect(getChildren(r, 'G').map((l) => l.name)).toEqual(['x', 'n']);
  });

  it('translating a group moves pixel descendants only', () => {
    const g = { ...createGroupLayer('G'), id: 'G' };
    const layers = [g, mk('x', { parentId: 'G' }), mk('free')];
    const r = translateLayer(layers, 'G', 5, -3);
    expect(r.find((l) => l.id === 'x')).toMatchObject({ x: 5, y: -3 });
    expect(r.find((l) => l.id === 'free')).toMatchObject({ x: 0, y: 0 });
    expect(r.find((l) => l.id === 'G')).toMatchObject({ x: 0, y: 0 });
  });

  it('isWithin / getDescendantIds agree and survive cycles', () => {
    const a = { ...createGroupLayer('A'), id: 'A', parentId: 'B' };
    const b = { ...createGroupLayer('B'), id: 'B', parentId: 'A' };
    expect(isWithin([a, b], 'A', 'ZZZ')).toBe(false); // corrupt cycle must terminate
    const g = { ...createGroupLayer('G'), id: 'G' };
    const layers = [g, mk('x', { parentId: 'G' })];
    expect(isWithin(layers, 'x', 'G')).toBe(true);
    expect([...getDescendantIds(layers, 'G')]).toEqual(['x']);
  });
});
