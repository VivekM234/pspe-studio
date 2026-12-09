import { createNewDocument, type PsDocument } from '../src/engine/documentModel';
import { createSolidLayer, type LayerNode } from '../src/engine/layerModel';

export type RGBA = [number, number, number, number];

export function solid(name: string, w: number, h: number, rgba: RGBA, patch: Partial<LayerNode> = {}): LayerNode {
  return { ...createSolidLayer(name, w, h, rgba), ...patch };
}

/** Opaque `rgba` on pixels where keep(x,y) is true, transparent elsewhere. */
export function partial(name: string, w: number, h: number, rgba: RGBA, keep: (x: number, y: number) => boolean, patch: Partial<LayerNode> = {}): LayerNode {
  const l = solid(name, w, h, [0, 0, 0, 0], patch);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!keep(x, y)) continue;
      l.pixels.set(rgba, (y * w + x) * 4);
    }
  }
  return l;
}

export function makeDoc(w: number, h: number, layers: LayerNode[]): PsDocument {
  const d = createNewDocument('t', w, h, 72, 'transparent');
  return { ...d, layers, activeLayerId: layers[layers.length - 1]?.id ?? '' };
}

export function px(buf: Uint8ClampedArray, w: number, x: number, y: number): RGBA {
  const i = (y * w + x) * 4;
  return [buf[i], buf[i + 1], buf[i + 2], buf[i + 3]];
}

export function expectNear(actual: ArrayLike<number>, expected: ArrayLike<number>, tol = 1): void {
  for (let i = 0; i < expected.length; i++) {
    if (Math.abs(actual[i] - expected[i]) > tol) {
      throw new Error(`channel ${i}: got [${Array.from(actual).join(', ')}] expected [${Array.from(expected).join(', ')}] (tol ${tol})`);
    }
  }
}
