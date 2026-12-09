/**
 * Pure tree operations over the flat `LayerNode[]` storage (see layerModel.ts).
 * Every function returns new arrays and never mutates its input.
 * Sibling order = relative order of indices in the flat array (bottom -> top).
 */
import { cloneLayer, createGroupLayer, generateId, parentOf, type LayerNode } from './layerModel';

export type ChildMap = Map<string | null, LayerNode[]>;

export function buildChildMap(layers: LayerNode[]): ChildMap {
  const map: ChildMap = new Map();
  const ids = new Set(layers.map((l) => l.id));
  for (const l of layers) {
    let p = parentOf(l);
    // Orphans (dangling parentId) are treated as root children so they never silently vanish.
    if (p !== null && !ids.has(p)) p = null;
    const list = map.get(p);
    if (list) list.push(l);
    else map.set(p, [l]);
  }
  return map;
}

export function getLayer(layers: LayerNode[], id: string): LayerNode | undefined {
  return layers.find((l) => l.id === id);
}

export function getChildren(layers: LayerNode[], parentId: string | null): LayerNode[] {
  return buildChildMap(layers).get(parentId) ?? [];
}

export function getDescendantIds(layers: LayerNode[], id: string): Set<string> {
  const map = buildChildMap(layers);
  const out = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const c of map.get(cur) ?? []) {
      if (!out.has(c.id)) {
        out.add(c.id);
        stack.push(c.id);
      }
    }
  }
  return out;
}

/** True when `id` is `ancestorId` itself or lives anywhere beneath it. */
export function isWithin(layers: LayerNode[], id: string, ancestorId: string): boolean {
  if (id === ancestorId) return true;
  const byId = new Map(layers.map((l) => [l.id, l]));
  let cur = byId.get(id);
  const guard = new Set<string>();
  while (cur) {
    const p = parentOf(cur);
    if (p === null || guard.has(p)) return false;
    if (p === ancestorId) return true;
    guard.add(p);
    cur = byId.get(p);
  }
  return false;
}

export function depthOf(layers: LayerNode[], id: string): number {
  const byId = new Map(layers.map((l) => [l.id, l]));
  let d = 0;
  let cur = byId.get(id);
  const guard = new Set<string>();
  while (cur) {
    const p = parentOf(cur);
    if (p === null || guard.has(p)) break;
    guard.add(p);
    d++;
    cur = byId.get(p);
  }
  return d;
}

export interface DisplayRow {
  layer: LayerNode;
  depth: number;
  hasChildren: boolean;
}

/** Top-to-bottom rows for the Layers panel; children of collapsed groups are omitted. */
export function buildDisplayRows(layers: LayerNode[]): DisplayRow[] {
  const map = buildChildMap(layers);
  const rows: DisplayRow[] = [];
  const walk = (parent: string | null, depth: number) => {
    const kids = map.get(parent) ?? [];
    for (let i = kids.length - 1; i >= 0; i--) {
      const l = kids[i];
      const sub = map.get(l.id) ?? [];
      rows.push({ layer: l, depth, hasChildren: l.kind === 'group' && sub.length > 0 });
      if (l.kind === 'group' && !l.collapsed) walk(l.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

/** Insert `layer` directly above `refId` (same parent). With no ref it goes on top of the root. */
export function insertAbove(layers: LayerNode[], refId: string | null, layer: LayerNode): LayerNode[] {
  const idx = refId ? layers.findIndex((l) => l.id === refId) : -1;
  if (idx < 0) return [...layers, { ...layer, parentId: null }];
  const placed = { ...layer, parentId: parentOf(layers[idx]) };
  const next = [...layers];
  next.splice(idx + 1, 0, placed);
  return next;
}

/** Wrap one layer in a new group at the same position. */
export function groupLayer(layers: LayerNode[], id: string, name?: string): { layers: LayerNode[]; groupId: string } | null {
  const idx = layers.findIndex((l) => l.id === id);
  if (idx < 0) return null;
  const target = layers[idx];
  const group = { ...createGroupLayer(name ?? `Group ${layers.filter((l) => l.kind === 'group').length + 1}`), parentId: parentOf(target) };
  const next = [...layers];
  next[idx] = { ...target, parentId: group.id, clipToBelow: false };
  next.splice(idx, 0, group);
  return { layers: next, groupId: group.id };
}

/** Dissolve a group: its direct children take the group's slot under the group's parent. */
export function ungroupLayer(layers: LayerNode[], groupId: string): { layers: LayerNode[]; childIds: string[] } | null {
  const group = layers.find((l) => l.id === groupId);
  if (!group || group.kind !== 'group') return null;
  const newParent = parentOf(group);
  const kids = layers.filter((l) => parentOf(l) === groupId);
  const kidIds = new Set(kids.map((k) => k.id));
  const out: LayerNode[] = [];
  for (const l of layers) {
    if (l.id === groupId) {
      for (const k of kids) out.push({ ...k, parentId: newParent });
    } else if (!kidIds.has(l.id)) {
      out.push(l);
    }
  }
  return { layers: out, childIds: kids.map((k) => k.id) };
}

export type MoveTarget =
  | { kind: 'above'; refId: string }
  | { kind: 'below'; refId: string }
  | { kind: 'into'; groupId: string };

/** Move a layer (and implicitly its subtree). Returns null when the move would be invalid. */
export function moveLayer(layers: LayerNode[], id: string, target: MoveTarget): LayerNode[] | null {
  const moving = layers.find((l) => l.id === id);
  if (!moving) return null;
  const refId = target.kind === 'into' ? target.groupId : target.refId;
  if (refId === id || isWithin(layers, refId, id)) return null;
  const ref = layers.find((l) => l.id === refId);
  if (!ref) return null;
  if (target.kind === 'into' && ref.kind !== 'group') return null;

  const without = layers.filter((l) => l.id !== id);
  const refIdx = without.findIndex((l) => l.id === refId);
  let insertAt: number;
  let parent: string | null;

  if (target.kind === 'above') {
    parent = parentOf(ref);
    insertAt = refIdx + 1;
  } else if (target.kind === 'below') {
    parent = parentOf(ref);
    insertAt = refIdx;
  } else {
    parent = ref.id;
    let last = refIdx;
    without.forEach((l, i) => {
      if (parentOf(l) === ref.id) last = Math.max(last, i);
    });
    insertAt = last + 1;
  }

  const out = [...without];
  out.splice(insertAt, 0, { ...moving, parentId: parent });
  return out;
}

/** Move one step within the siblings list. Returns the input array when already at the edge. */
export function stepLayer(layers: LayerNode[], id: string, dir: 'up' | 'down'): LayerNode[] {
  const l = layers.find((x) => x.id === id);
  if (!l) return layers;
  const siblings = getChildren(layers, parentOf(l));
  const i = siblings.findIndex((s) => s.id === id);
  const neighbor = dir === 'up' ? siblings[i + 1] : siblings[i - 1];
  if (!neighbor) return layers;
  return moveLayer(layers, id, { kind: dir === 'up' ? 'above' : 'below', refId: neighbor.id }) ?? layers;
}

export function removeLayerTree(layers: LayerNode[], id: string): { layers: LayerNode[]; removedIds: Set<string> } {
  const removed = getDescendantIds(layers, id);
  removed.add(id);
  return { layers: layers.filter((l) => !removed.has(l.id)), removedIds: removed };
}

/**
 * Pick which layer should become active after `id` is removed from `before`:
 * the sibling below, else the sibling above, else the parent, else any remaining layer.
 */
export function pickActiveAfterRemoval(before: LayerNode[], id: string, after: LayerNode[]): string | null {
  const l = before.find((x) => x.id === id);
  if (!l) return after.length ? after[after.length - 1].id : null;
  const siblings = getChildren(before, parentOf(l));
  const i = siblings.findIndex((s) => s.id === id);
  const keep = (s?: LayerNode) => (s && after.some((a) => a.id === s.id) ? s.id : null);
  return keep(siblings[i - 1]) ?? keep(siblings[i + 1]) ?? (parentOf(l) && after.some((a) => a.id === parentOf(l)) ? parentOf(l) : null) ?? (after.length ? after[after.length - 1].id : null);
}

export function duplicateLayerTree(layers: LayerNode[], id: string): { layers: LayerNode[]; newRootId: string } | null {
  const rootIdx = layers.findIndex((l) => l.id === id);
  if (rootIdx < 0) return null;
  const ids = getDescendantIds(layers, id);
  ids.add(id);
  const originals = layers.filter((l) => ids.has(l.id));
  const idMap = new Map<string, string>();
  for (const o of originals) idMap.set(o.id, generateId(o.kind === 'group' ? 'group' : 'layer'));
  const copies = originals.map((o) => {
    const c = cloneLayer(o);
    c.id = idMap.get(o.id)!;
    if (o.id === id) {
      c.name = `${o.name} copy`;
    } else {
      c.parentId = idMap.get(parentOf(o)!) ?? parentOf(o);
    }
    return c;
  });
  const next = [...layers];
  next.splice(rootIdx + 1, 0, ...copies);
  return { layers: next, newRootId: idMap.get(id)! };
}

/** The sibling a clipped layer is clipped to (nearest non-clipped layer below it), if any. */
export function clippingBaseOf(layers: LayerNode[], id: string): LayerNode | null {
  const l = layers.find((x) => x.id === id);
  if (!l || !l.clipToBelow) return null;
  const siblings = getChildren(layers, parentOf(l));
  let i = siblings.findIndex((s) => s.id === id) - 1;
  while (i >= 0 && siblings[i].clipToBelow) i--;
  return i >= 0 ? siblings[i] : null;
}

/** Create/release a clipping mask. Refuses (returns input) when there is no layer below to clip to. */
export function setClipToBelow(layers: LayerNode[], id: string, clip: boolean): LayerNode[] {
  const l = layers.find((x) => x.id === id);
  if (!l) return layers;
  if (clip) {
    const siblings = getChildren(layers, parentOf(l));
    if (siblings.findIndex((s) => s.id === id) <= 0) return layers;
  }
  return layers.map((x) => (x.id === id ? { ...x, clipToBelow: clip } : x));
}

/** Translate a layer; for a group, translate every pixel-bearing descendant instead. */
export function translateLayer(layers: LayerNode[], id: string, dx: number, dy: number): LayerNode[] {
  const target = layers.find((l) => l.id === id);
  if (!target) return layers;
  const ids = target.kind === 'group' ? getDescendantIds(layers, id) : new Set([id]);
  return layers.map((l) => (ids.has(l.id) && l.kind !== 'group' && l.kind !== 'adjustment' ? { ...l, x: l.x + dx, y: l.y + dy } : l));
}
