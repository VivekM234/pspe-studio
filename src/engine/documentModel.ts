/**
 * Document model facade.
 *
 * The layer types/constructors live in layerModel.ts, tree operations in layerTree.ts and the
 * renderer in compositor.ts. This file keeps the document-level types and re-exports the rest so
 * existing imports (`from '../engine/documentModel'`) keep working.
 */
import type { ColorMode } from './colorSpace';
import { cloneLayersForHistory, createSolidLayer, type LayerNode } from './layerModel';

export * from './layerModel';
export { bakeLayerPixels, compositeDocument, renderDocumentPixels, renderLayerSubset } from './compositor';
export { renderTextLayerPixels } from './textRender';

export interface VectorPath {
  id: string;
  name: string;
  closed: boolean;
  points: Array<{ x: number; y: number }>;
}

export interface TimelineFrame {
  id: string;
  durationMs: number;
  layerStates: Record<string, { visible: boolean; opacity: number; x: number; y: number }>;
}

export interface HistorySnapshot {
  id: string;
  label: string;
  timestamp: number;
  width: number;
  height: number;
  layers: LayerNode[];
}

export interface PsDocument {
  id: string;
  name: string;
  filePath: string | null;
  width: number;
  height: number;
  dpi: number;
  colorMode: ColorMode;
  hdrExposureEV: number;
  channelVisibility: { r: boolean; g: boolean; b: boolean };
  /** Flat z-ordered layer storage (bottom -> top); hierarchy via LayerNode.parentId. */
  layers: LayerNode[];
  activeLayerId: string;
  selectionMask: Uint8ClampedArray | null;
  selectionBounds: { x: number; y: number; w: number; h: number } | null;
  paths: VectorPath[];
  activePathId: string | null;
  history: HistorySnapshot[];
  historyIndex: number;
  historyBrushIndex: number;
  timelineFrames: TimelineFrame[];
  /** Features that were approximated or dropped when this document was imported (e.g. from a PSD). */
  importWarnings?: string[];
}

export function createNewDocument(
  name: string,
  width: number,
  height: number,
  dpi = 72,
  bg: 'white' | 'black' | 'transparent' = 'white',
  colorMode: ColorMode = 'RGB/8'
): PsDocument {
  const baseLayer = createSolidLayer('Background', width, height, bg);
  const initialLayers = [baseLayer];
  const initialSnap: HistorySnapshot = {
    id: `hist-0`,
    label: 'New Document',
    timestamp: Date.now(),
    width,
    height,
    layers: cloneLayersForHistory(initialLayers),
  };

  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    filePath: null,
    width,
    height,
    dpi,
    colorMode,
    hdrExposureEV: 0,
    channelVisibility: { r: true, g: true, b: true },
    layers: initialLayers,
    activeLayerId: baseLayer.id,
    selectionMask: null,
    selectionBounds: null,
    paths: [],
    activePathId: null,
    history: [initialSnap],
    historyIndex: 0,
    historyBrushIndex: 0,
    timelineFrames: [
      {
        id: 'frame-1',
        durationMs: 200,
        layerStates: {
          [baseLayer.id]: { visible: true, opacity: 1, x: 0, y: 0 },
        },
      },
    ],
  };
}
