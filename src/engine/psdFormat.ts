/**
 * PSD <-> PsDocument conversion (pure; no DOM, no canvas). Uses ag-psd's `imageData` path so it
 * runs identically in the app and in tests.
 *
 * Round-trips: layer groups (nesting, open/closed), pixel layers, layer + disabled raster masks,
 * opacity, fill opacity, visibility, blend modes, clipping masks, and the adjustment layers that
 * map cleanly (see psdAdjustments.ts).
 *
 * NOT round-tripped (approximated on import, dropped on export): layer effects, vector masks,
 * live text, smart-object linked files, and adjustment types we do not model.
 */
import { initializeCanvas, readPsd, writePsdBuffer, type BlendMode as AgBlend, type Layer as AgLayer, type Psd } from 'ag-psd';
import { bakeLayerPixels, renderDocumentPixels } from './compositor';
import { createNewDocument, type PsDocument } from './documentModel';
import {
  createAdjustmentLayer,
  createGroupLayer,
  createSolidLayer,
  hasPixels,
  type BlendMode,
  type LayerNode,
} from './layerModel';
import { buildChildMap } from './layerTree';
import { fromPsdAdjustment, toPsdAdjustment } from './psdAdjustments';

// Outside a browser (tests, scripts) ag-psd has no canvas factory. Raw pixel buffers are all we use,
// so supply ImageData-shaped objects; anything that truly needs a canvas still fails loudly.
if (typeof document === 'undefined') {
  initializeCanvas(
    () => {
      throw new Error('Canvas is not available outside the browser');
    },
    (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4), colorSpace: 'srgb' }) as ImageData
  );
}

const AG_TO_OURS: Partial<Record<AgBlend, BlendMode>> = {
  'pass through': 'pass-through',
  normal: 'normal',
  darken: 'darken',
  multiply: 'multiply',
  'color burn': 'color-burn',
  'linear burn': 'linear-burn',
  'darker color': 'darker-color',
  lighten: 'lighten',
  screen: 'screen',
  'color dodge': 'color-dodge',
  'linear dodge': 'linear-dodge',
  'lighter color': 'lighter-color',
  overlay: 'overlay',
  'soft light': 'soft-light',
  'hard light': 'hard-light',
  'vivid light': 'vivid-light',
  'linear light': 'linear-light',
  'pin light': 'pin-light',
  'hard mix': 'hard-mix',
  difference: 'difference',
  exclusion: 'exclusion',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};

const OURS_TO_AG = Object.fromEntries(Object.entries(AG_TO_OURS).map(([k, v]) => [v, k])) as Record<BlendMode, AgBlend>;

export interface PsdImportResult {
  doc: PsDocument;
  /** Human-readable list of things that were approximated or dropped. */
  warnings: string[];
}

interface PixelDataLike {
  data: ArrayLike<number>;
  width: number;
  height: number;
}

/** Copy `src` into a doc-sized RGBA buffer at (left, top), clipping to the canvas. */
function blitRgba(dst: Uint8ClampedArray, dw: number, dh: number, src: PixelDataLike, left: number, top: number): void {
  for (let y = 0; y < src.height; y++) {
    const dy = y + top;
    if (dy < 0 || dy >= dh) continue;
    const x0 = Math.max(0, -left);
    const x1 = Math.min(src.width, dw - left);
    for (let x = x0; x < x1; x++) {
      const s = (y * src.width + x) * 4;
      const d = (dy * dw + x + left) * 4;
      dst[d] = src.data[s];
      dst[d + 1] = src.data[s + 1];
      dst[d + 2] = src.data[s + 2];
      dst[d + 3] = src.data[s + 3];
    }
  }
}

function buildMask(ch: AgLayer, dw: number, dh: number): Uint8ClampedArray | undefined {
  const m = ch.mask;
  if (!m?.imageData) return undefined;
  const out = new Uint8ClampedArray(dw * dh).fill(m.defaultColor ?? 255);
  const { width, height, data } = m.imageData;
  const left = m.left ?? 0;
  const top = m.top ?? 0;
  for (let y = 0; y < height; y++) {
    const dy = y + top;
    if (dy < 0 || dy >= dh) continue;
    for (let x = 0; x < width; x++) {
      const dx = x + left;
      if (dx >= 0 && dx < dw) out[dy * dw + dx] = data[(y * width + x) * 4];
    }
  }
  return out;
}

export function importPsd(buffer: ArrayBuffer | Uint8Array, fileName: string, filePath: string | null): PsdImportResult {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const psd = readPsd(bytes, { useImageData: true, skipThumbnail: true });
  const { width, height } = psd;
  const warnings = new Set<string>();
  const layers: LayerNode[] = [];

  if (psd.bitsPerChannel && psd.bitsPerChannel !== 8) warnings.add(`${psd.bitsPerChannel}-bit data was converted to 8-bit`);

  const walk = (children: AgLayer[] | undefined, parentId: string | null) => {
    for (const ch of children ?? []) {
      let node: LayerNode;
      let placeholder = false; // unsupported adjustment kept as a hidden stand-in

      if (ch.children) {
        node = createGroupLayer(ch.name || 'Group');
        node.collapsed = ch.opened === false;
      } else if (ch.adjustment) {
        const spec = fromPsdAdjustment(ch.adjustment);
        if (spec) {
          node = createAdjustmentLayer(ch.name || 'Adjustment', spec);
        } else {
          warnings.add(`Unsupported adjustment "${ch.adjustment.type}" was kept as a hidden placeholder`);
          node = createAdjustmentLayer(`${ch.name || 'Adjustment'} (unsupported)`, { type: 'brightness-contrast', brightness: 0, contrast: 0 });
          node.visible = false;
          placeholder = true;
        }
      } else {
        node = createSolidLayer(ch.name || 'Layer', width, height, 'transparent');
        if (ch.imageData) blitRgba(node.pixels, width, height, ch.imageData, ch.left ?? 0, ch.top ?? 0);
        if (ch.placedLayer) warnings.add('Smart objects were imported as pixel layers');
        if (ch.text) warnings.add('Type layers were imported as pixel layers');
        if (ch.effects) warnings.add('Layer effects were not imported');
        if (ch.vectorMask) warnings.add('Vector masks were not imported');
      }

      node.parentId = parentId;
      if (!placeholder) {
        node.name = ch.name || node.name;
        node.visible = !ch.hidden;
      }
      node.opacity = typeof ch.opacity === 'number' ? ch.opacity : 1;
      node.fillOpacity = typeof ch.fillOpacity === 'number' ? ch.fillOpacity : 1;
      node.clipToBelow = !!ch.clipping;
      node.locked = false;
      node.lockTransparent = !!ch.transparencyProtected;

      const agBlend = ch.blendMode;
      if (agBlend && AG_TO_OURS[agBlend]) {
        node.blendMode = AG_TO_OURS[agBlend]!;
      } else if (agBlend) {
        warnings.add(`Blend mode "${agBlend}" is not supported and was imported as Normal`);
        node.blendMode = node.kind === 'group' ? 'pass-through' : 'normal';
      } else if (node.kind === 'group') {
        node.blendMode = 'pass-through';
      }
      if (node.kind !== 'group' && node.blendMode === 'pass-through') node.blendMode = 'normal';

      const mask = buildMask(ch, width, height);
      if (mask) {
        node.mask = mask;
        node.maskEnabled = !ch.mask?.disabled;
      }

      layers.push(node);
      if (ch.children) walk(ch.children, node.id);
    }
  };
  walk(psd.children, null);

  // Flat image (no layer records): fall back to the composite.
  if (layers.length === 0 && psd.imageData) {
    const base = createSolidLayer('Background', width, height, 'transparent');
    blitRgba(base.pixels, width, height, psd.imageData, 0, 0);
    layers.push(base);
  }

  const doc = createNewDocument(fileName, width, height, 72, 'transparent');
  if (layers.length > 0) {
    doc.layers = layers;
    const top = [...layers].reverse().find((l) => (l.parentId ?? null) === null);
    doc.activeLayerId = (top ?? layers[layers.length - 1]).id;
  }
  doc.filePath = filePath;
  doc.importWarnings = [...warnings];
  return { doc, warnings: [...warnings] };
}

export function exportPsd(doc: PsDocument): Uint8Array {
  const children = buildChildMap(doc.layers);

  const toAg = (l: LayerNode): AgLayer => {
    const base: AgLayer = {
      name: l.name,
      hidden: !l.visible,
      opacity: l.opacity,
      fillOpacity: l.fillOpacity ?? 1,
      clipping: !!l.clipToBelow,
      blendMode: OURS_TO_AG[l.blendMode] ?? 'normal',
      transparencyProtected: l.lockTransparent,
    };

    if (l.mask && l.mask.length === doc.width * doc.height) {
      const rgba = new Uint8ClampedArray(l.mask.length * 4);
      for (let i = 0; i < l.mask.length; i++) {
        rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = l.mask[i];
        rgba[i * 4 + 3] = 255;
      }
      base.mask = {
        left: 0,
        top: 0,
        right: doc.width,
        bottom: doc.height,
        defaultColor: 0,
        disabled: l.maskEnabled === false,
        imageData: { data: rgba, width: doc.width, height: doc.height },
      };
    }

    if (l.kind === 'group') {
      base.opened = !l.collapsed;
      base.children = (children.get(l.id) ?? []).map(toAg);
      return base;
    }

    if (l.kind === 'adjustment') {
      const adj = l.adjustment ? toPsdAdjustment(l.adjustment) : null;
      if (adj) base.adjustment = adj;
      return base;
    }

    // Pixel-bearing layers. PSD cannot store our scale/rotation, so bake those in.
    const identity = l.scaleX === 1 && l.scaleY === 1 && l.rotation === 0 && l.kind !== 'smart-object';
    if (identity && l.pixels.length === l.width * l.height * 4 && l.width > 0) {
      base.left = Math.round(l.x);
      base.top = Math.round(l.y);
      base.imageData = { data: l.pixels, width: l.width, height: l.height };
    } else if (hasPixels(l)) {
      base.left = 0;
      base.top = 0;
      base.imageData = { data: bakeLayerPixels(doc, l), width: doc.width, height: doc.height };
    }
    return base;
  };

  const psd: Psd = {
    width: doc.width,
    height: doc.height,
    imageData: { data: renderDocumentPixels(doc), width: doc.width, height: doc.height },
    children: (children.get(null) ?? []).map(toAg),
  };
  const out = writePsdBuffer(psd) as ArrayBuffer | Uint8Array;
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}
