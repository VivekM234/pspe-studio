/**
 * Smart objects: a layer keeps its original pixels immutable and re-derives the displayed pixels
 * from a stack of smart filters. Transform (move/scale/rotate) is applied at composite time from
 * the source resolution, so repeated scaling never degrades the image.
 *
 * Invariant: for a smart-object layer, `layer.pixels` is the *filtered cache* of
 * `smartObject.sourcePixels` and `layer.width/height` equal the source dimensions.
 */
import {
  applyAddNoise,
  applyEmboss,
  applyGaussianBlur,
  applyHighPass,
  applyMotionBlur,
  applyUnsharpMask,
} from './filtersEngine';
import {
  generateId,
  type LayerNode,
  type SmartFilter,
  type SmartFilterSpec,
  type SmartFilterType,
  type SmartObjectData,
} from './layerModel';

export const SMART_FILTER_LABELS: Record<SmartFilterType, string> = {
  'gaussian-blur': 'Gaussian Blur',
  'motion-blur': 'Motion Blur',
  'unsharp-mask': 'Unsharp Mask',
  'high-pass': 'High Pass',
  'add-noise': 'Add Noise',
  emboss: 'Emboss',
};

export const SMART_FILTER_TYPES = Object.keys(SMART_FILTER_LABELS) as SmartFilterType[];

export function defaultSmartFilterSpec(type: SmartFilterType): SmartFilterSpec {
  switch (type) {
    case 'gaussian-blur':
      return { type, radius: 4 };
    case 'motion-blur':
      return { type, angle: 0, distance: 12 };
    case 'unsharp-mask':
      return { type, amount: 100, radius: 2, threshold: 0 };
    case 'high-pass':
      return { type, radius: 4 };
    case 'add-noise':
      return { type, amount: 15, monochromatic: false };
    case 'emboss':
      return { type };
  }
}

export function createSmartFilter(type: SmartFilterType): SmartFilter {
  return { id: generateId('sf'), enabled: true, spec: defaultSmartFilterSpec(type) };
}

function applySmartFilter(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  spec: SmartFilterSpec,
  mask?: Uint8ClampedArray | null
): Uint8ClampedArray {
  const m = mask && mask.length === w * h ? mask : null;
  switch (spec.type) {
    case 'gaussian-blur':
      return applyGaussianBlur(src, w, h, spec.radius, m);
    case 'motion-blur':
      return applyMotionBlur(src, w, h, spec.angle, spec.distance, m);
    case 'unsharp-mask':
      return applyUnsharpMask(src, w, h, spec.amount, spec.radius, spec.threshold, m);
    case 'high-pass':
      return applyHighPass(src, w, h, spec.radius, m);
    case 'add-noise':
      return applyAddNoise(src, spec.amount, spec.monochromatic, m);
    case 'emboss':
      return applyEmboss(src, w, h, m);
  }
}

/** Run the enabled smart filters over the immutable source. Returns a fresh buffer. */
export function renderSmartObjectPixels(so: SmartObjectData): Uint8ClampedArray {
  let cur: Uint8ClampedArray = new Uint8ClampedArray(so.sourcePixels);
  for (const f of so.filters) {
    if (!f.enabled) continue;
    cur = new Uint8ClampedArray(applySmartFilter(cur, so.sourceWidth, so.sourceHeight, f.spec, so.filterMask));
  }
  return cur;
}

/** Turn a pixel layer into a smart object (original pixels preserved, no filters yet). */
export function convertLayerToSmartObject(layer: LayerNode): LayerNode {
  if (layer.kind === 'smart-object' || layer.kind === 'group' || layer.kind === 'adjustment') return layer;
  const source = new Uint8ClampedArray(layer.pixels);
  return {
    ...layer,
    kind: 'smart-object',
    textProps: undefined,
    shapeProps: undefined,
    smartObject: {
      sourcePixels: source,
      sourceWidth: layer.width,
      sourceHeight: layer.height,
      filters: [],
    },
  };
}

/** Re-derive the cached pixels after the filter stack (or its mask) changed. */
export function refreshSmartObject(layer: LayerNode): LayerNode {
  if (layer.kind !== 'smart-object' || !layer.smartObject) return layer;
  return { ...layer, pixels: renderSmartObjectPixels(layer.smartObject) };
}

/** Drop smart-object-ness, keeping the currently displayed (filtered) pixels. */
export function rasterizeSmartObjectLayer(layer: LayerNode): LayerNode {
  if (layer.kind !== 'smart-object') return layer;
  return { ...layer, kind: 'raster', smartObject: undefined };
}
