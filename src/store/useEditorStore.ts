import { create } from 'zustand';
import { DEFAULT_BRUSH_SETTINGS, type BrushSettings, type MixerReservoir } from '../engine/brushEngine';
import { applyLabChannelShift, rgba8ToFloat32, type ColorMode } from '../engine/colorSpace';
import {
  cloneLayersForHistory,
  createAdjustmentLayer,
  createGroupLayer,
  createNewDocument,
  createSolidLayer,
  hasPixels,
  isPaintable,
  parentOf,
  bakeLayerPixels,
  renderDocumentPixels,
  renderLayerSubset,
  renderTextLayerPixels,
  type AdjustmentSpec,
  type AdjustmentType,
  type LayerEffects,
  type LayerNode,
  type PsDocument,
  type SmartFilterSpec,
  type SmartFilterType,
  type TextLayerProps,
} from '../engine/documentModel';
import { ADJUSTMENT_LABELS, defaultAdjustment } from '../engine/adjustmentEngine';
import { cropLayerMasks, cropRgba, resizeLayerMasks, scalePoints, translatePoints } from '../engine/layerResample';
import {
  duplicateLayerTree,
  getChildren,
  getDescendantIds,
  groupLayer,
  insertAbove,
  moveLayer,
  pickActiveAfterRemoval,
  removeLayerTree,
  setClipToBelow,
  stepLayer,
  translateLayer,
  ungroupLayer,
  type MoveTarget,
} from '../engine/layerTree';
import {
  SMART_FILTER_LABELS,
  convertLayerToSmartObject,
  createSmartFilter,
  rasterizeSmartObjectLayer,
  refreshSmartObject,
} from '../engine/smartObject';
import {
  applyDesaturate,
  applyInvert,
} from '../engine/filtersEngine';
import { computeSelectionBounds, modifySelectionMask, selectSubjectAuto } from '../engine/selectionEngine';
import type { AssetEntry, RecentFileEntry, SnapshotEntry } from '../types/desktop';

export type ToolId =
  | 'move'
  | 'marquee-rect'
  | 'marquee-ellipse'
  | 'lasso'
  | 'object-select'
  | 'wand'
  | 'crop'
  | 'eyedropper'
  | 'spot-healing'
  | 'brush'
  | 'pencil'
  | 'mixer-brush'
  | 'color-replace'
  | 'clone'
  | 'history-brush'
  | 'art-history-brush'
  | 'eraser'
  | 'gradient'
  | 'bucket'
  | 'blur-brush'
  | 'sharpen-brush'
  | 'smudge'
  | 'dodge'
  | 'burn'
  | 'sponge'
  | 'pen'
  | 'text'
  | 'shape'
  | 'hand'
  | 'zoom';

export type SelectionCombineMode = 'replace' | 'add' | 'subtract' | 'intersect';

export type ActiveModal =
  | null
  | 'new-doc'
  | 'camera-raw'
  | 'content-aware-fill'
  | 'sky-replacement'
  | 'neural-filters'
  | 'select-and-mask'
  | 'color-range'
  | 'focus-area'
  | 'generative-fill'
  | 'studio-3d'
  | 'export-as'
  | 'batch'
  | 'plugins'
  | 'adjust-dialog'
  | 'filter-dialog'
  | 'liquify'
  | 'layer-style'
  | 'fill-dialog'
  | 'image-size'
  | 'search';

export type AdjustmentKind =
  | 'brightness-contrast'
  | 'levels'
  | 'curves'
  | 'hue-saturation'
  | 'color-balance'
  | 'threshold'
  | 'posterize';

export type FilterKind =
  | 'gaussian-blur'
  | 'motion-blur'
  | 'unsharp-mask'
  | 'high-pass'
  | 'add-noise';

export type TopPanelTab = 'color' | 'swatches' | 'gradients' | 'patterns';
export type MidPanelTab = 'properties' | 'adjustments' | 'libraries' | 'navigator' | 'brush-settings';
export type BottomPanelTab = 'layers' | 'channels' | 'paths';
export type DrawerPanelTab = null | 'history' | 'actions' | 'type-glyphs' | 'luts' | 'assets' | 'snapshots' | 'info';

export interface RecordedActionStep {
  type: 'filter' | 'adjustment' | 'layer' | 'transform';
  label: string;
}

export interface PsAction {
  id: string;
  name: string;
  steps: RecordedActionStep[];
}

export interface WorkspaceLayout {
  name: string;
  showTimeline: boolean;
  topTab: TopPanelTab;
  midTab: MidPanelTab;
  bottomTab: BottomPanelTab;
  drawerTab: DrawerPanelTab;
  twoColTools: boolean;
}

export interface LoadedPlugin {
  id: string;
  name: string;
  version: string;
  description: string;
  builtin?: boolean;
  code?: string;
}

interface EditorState {
  documents: PsDocument[];
  activeDocId: string | null;
  showHome: boolean;
  activeTool: ToolId;
  twoColTools: boolean;
  fgColor: string;
  bgColor: string;
  brush: BrushSettings;
  mixerReservoir: MixerReservoir;
  wandTolerance: number;
  selectionMode: SelectionCombineMode;
  gradientType: 'linear' | 'radial';
  shapeType: 'rect' | 'rounded-rect' | 'ellipse' | 'line' | 'polygon';
  shapeStrokeWidth: number;
  quickMaskMode: boolean;
  showRulers: boolean;
  showGrid: boolean;
  zoom: number;
  panX: number;
  panY: number;
  cursorInfo: { x: number; y: number; r: number; g: number; b: number; a: number };

  isFreeTransforming: boolean;
  transformDraft: { x: number; y: number; scaleX: number; scaleY: number; rotation: number } | null;
  cropDraft: { x: number; y: number; w: number; h: number } | null;
  clipboard: { width: number; height: number; pixels: Uint8ClampedArray } | null;

  activeModal: ActiveModal;
  pendingAdjustment: AdjustmentKind;
  pendingFilter: FilterKind;
  topTab: TopPanelTab;
  midTab: MidPanelTab;
  bottomTab: BottomPanelTab;
  drawerTab: DrawerPanelTab;
  showRightDock: boolean;
  showTimeline: boolean;
  timelinePlaying: boolean;
  activeFrameIndex: number;

  workspaceName: string;
  savedWorkspaces: WorkspaceLayout[];
  statusText: string;

  isRecordingAction: boolean;
  recordingActionName: string;
  draftActionSteps: RecordedActionStep[];
  actions: PsAction[];

  plugins: LoadedPlugin[];
  aiEndpointUrl: string;
  aiApiKey: string;
  recentFiles: RecentFileEntry[];
  snapshots: SnapshotEntry[];
  assets: AssetEntry[];
  autoSaveMinutes: number;

  getActiveDoc: () => PsDocument | null;
  setShowHome: (show: boolean) => void;
  setActiveTool: (tool: ToolId) => void;
  setTwoColTools: (twoCol: boolean) => void;
  setFgColor: (hex: string) => void;
  setBgColor: (hex: string) => void;
  swapColors: () => void;
  resetColors: () => void;
  updateBrush: (patch: Partial<BrushSettings>) => void;
  setMixerReservoir: (res: MixerReservoir) => void;
  setWandTolerance: (tol: number) => void;
  setSelectionMode: (mode: SelectionCombineMode) => void;
  setGradientType: (t: 'linear' | 'radial') => void;
  setShapeType: (t: EditorState['shapeType']) => void;
  setShapeStrokeWidth: (w: number) => void;
  toggleQuickMask: () => void;
  setShowRulers: (show: boolean) => void;
  setShowGrid: (show: boolean) => void;
  setZoom: (z: number) => void;
  setPan: (x: number, y: number) => void;
  setCursorInfo: (info: EditorState['cursorInfo']) => void;

  setActiveModal: (modal: ActiveModal) => void;
  openAdjustmentDialog: (kind: AdjustmentKind) => void;
  openFilterDialog: (kind: FilterKind) => void;
  setTopTab: (tab: TopPanelTab) => void;
  setMidTab: (tab: MidPanelTab) => void;
  setBottomTab: (tab: BottomPanelTab) => void;
  setDrawerTab: (tab: DrawerPanelTab) => void;
  setShowRightDock: (show: boolean) => void;
  setShowTimeline: (show: boolean) => void;
  setTimelinePlaying: (playing: boolean) => void;
  setActiveFrameIndex: (idx: number) => void;
  setStatusText: (text: string) => void;

  openDocument: (doc: PsDocument) => void;
  closeDocument: (id: string) => void;
  setActiveDocId: (id: string) => void;
  commitLayerPixels: (label: string, pixels: Uint8ClampedArray) => void;
  pushHistory: (label: string) => void;
  undo: () => void;
  redo: () => void;
  jumpHistory: (index: number) => void;
  setHistoryBrushIndex: (index: number) => void;

  setActiveLayerId: (layerId: string) => void;
  addNewLayer: (name?: string) => void;
  addRasterLayerWithPixels: (name: string, pixels: Uint8ClampedArray) => void;
  addTextLayerAt: (text: string, x: number, y: number) => void;
  rasterizeActiveLayer: () => void;
  addLayerMask: () => void;
  duplicateActiveLayer: () => void;
  deleteActiveLayer: () => void;
  mergeDownActiveLayer: () => void;
  flattenDocument: () => void;
  updateLayerMeta: (layerId: string, patch: Partial<LayerNode>) => void;
  updateLayerEffects: (layerId: string, effects: LayerEffects) => void;
  updateActiveTextProps: (patch: Partial<TextLayerProps>) => void;
  setChannelVisibility: (ch: 'r' | 'g' | 'b', visible: boolean) => void;

  // Layer tree
  setLayerCollapsed: (id: string, collapsed: boolean) => void;
  addGroup: () => void;
  groupActiveLayer: () => void;
  ungroupActiveGroup: () => void;
  mergeGroupActive: () => void;
  moveLayerTo: (id: string, target: MoveTarget) => void;
  stepActiveLayer: (dir: 'up' | 'down') => void;
  translateLayerBy: (id: string, dx: number, dy: number) => void;
  toggleClippingMask: () => void;

  // Adjustment layers
  addAdjustmentLayer: (type: AdjustmentType) => void;
  /** Live update (no history entry). Call pushHistory(label) when the edit is finished. */
  updateAdjustment: (layerId: string, spec: AdjustmentSpec) => void;

  // Smart objects & smart filters
  convertToSmartObject: () => void;
  addSmartFilter: (type: SmartFilterType) => void;
  /** Live update (no history entry). */
  updateSmartFilter: (layerId: string, filterId: string, patch: { enabled?: boolean; spec?: SmartFilterSpec }) => void;
  removeSmartFilter: (layerId: string, filterId: string) => void;

  // Vector masks
  addVectorMaskFromActivePath: () => void;
  toggleVectorMask: () => void;

  setSelectionMask: (mask: Uint8ClampedArray | null, bounds: PsDocument['selectionBounds']) => void;
  selectAll: () => void;
  selectSubject: () => void;
  removeBackground: () => void;
  modifySelection: (op: 'invert' | 'expand' | 'contract' | 'feather', amount?: number) => void;
  clearSelectedPixels: () => void;
  fillSelectionOrLayer: (fillWith: 'fg' | 'bg' | 'black' | 'white' | 'gray') => void;
  copySelectionOrLayer: () => void;
  pasteClipboard: () => void;
  layerViaCopy: () => void;
  quickInvertActiveLayer: () => void;
  quickDesaturateActiveLayer: () => void;

  beginFreeTransform: () => void;
  updateTransformDraft: (patch: Partial<NonNullable<EditorState['transformDraft']>>) => void;
  commitFreeTransform: () => void;
  cancelFreeTransform: () => void;

  setCropDraft: (draft: EditorState['cropDraft']) => void;
  commitCropDraft: () => void;
  cancelCropDraft: () => void;

  addPathPoint: (x: number, y: number) => void;
  closeActivePath: () => void;
  strokeActivePath: () => void;
  makeSelectionFromActivePath: () => void;
  deleteActivePath: () => void;

  convertColorMode: (mode: ColorMode) => void;
  setHdrExposureEV: (ev: number) => void;
  resizeActiveDocument: (w: number, h: number) => void;

  addTimelineFrame: () => void;
  duplicateTimelineFrame: () => void;
  deleteTimelineFrame: (idx: number) => void;
  updateTimelineFrameDuration: (idx: number, ms: number) => void;
  syncActiveLayerStateToFrame: () => void;

  startRecordingAction: (name: string) => void;
  stopRecordingAction: () => void;
  recordStep: (step: RecordedActionStep) => void;
  deleteAction: (id: string) => void;

  saveCurrentWorkspace: (name: string) => void;
  applyWorkspace: (name: string) => void;
  setAiConfig: (url: string, key: string) => void;
  setPlugins: (plugins: LoadedPlugin[]) => void;
  setRecentFiles: (files: RecentFileEntry[]) => void;
  setSnapshots: (snapshots: SnapshotEntry[]) => void;
  setAssets: (assets: AssetEntry[]) => void;
  setAutoSaveMinutes: (mins: number) => void;
}

const DEFAULT_WORKSPACES: WorkspaceLayout[] = [
  { name: 'Essentials', showTimeline: false, topTab: 'color', midTab: 'properties', bottomTab: 'layers', drawerTab: null, twoColTools: false },
  { name: 'Photography', showTimeline: false, topTab: 'color', midTab: 'adjustments', bottomTab: 'layers', drawerTab: 'luts', twoColTools: false },
  { name: 'Painting', showTimeline: false, topTab: 'swatches', midTab: 'brush-settings', bottomTab: 'layers', drawerTab: 'history', twoColTools: true },
  { name: 'Motion', showTimeline: true, topTab: 'color', midTab: 'properties', bottomTab: 'layers', drawerTab: null, twoColTools: false },
  { name: 'Typography', showTimeline: false, topTab: 'color', midTab: 'properties', bottomTab: 'layers', drawerTab: 'type-glyphs', twoColTools: false },
];

const BUILTIN_PLUGINS: LoadedPlugin[] = [
  { id: 'builtin-halftone', name: 'Halftone Pop Screen', version: '1.0.0', description: 'Comic halftone dot screen filter.', builtin: true },
  { id: 'builtin-vignette-border', name: 'Studio Polaroid Frame', version: '1.0.0', description: 'Adds a clean gallery border layer.', builtin: true },
];

const initialDoc = createNewDocument('Untitled-1', 1280, 720, 72, 'white');

/** Restore layers from a history entry, keeping the active layer valid (it may not exist in that state). */
function restoreSnapshot(d: PsDocument, index: number): PsDocument {
  const snap = d.history[index];
  const layers = cloneLayersForHistory(snap.layers);
  const activeLayerId = layers.some((l) => l.id === d.activeLayerId)
    ? d.activeLayerId
    : (layers[layers.length - 1]?.id ?? d.activeLayerId);
  return { ...d, width: snap.width, height: snap.height, layers, activeLayerId, historyIndex: index };
}

function activeOf(d: PsDocument): LayerNode | undefined {
  return d.layers.find((l) => l.id === d.activeLayerId);
}

function hexToRgba(hex: string): [number, number, number, number] {
  const c = hex.replace('#', '');
  const n = parseInt(c.length === 3 ? c.replace(/(.)/g, '$1$1') : c, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

export const useEditorStore = create<EditorState>((set, get) => ({
  documents: [initialDoc],
  activeDocId: initialDoc.id,
  showHome: false,
  activeTool: 'move',
  twoColTools: false,
  fgColor: '#d9b391',
  bgColor: '#ffffff',
  brush: DEFAULT_BRUSH_SETTINGS,
  mixerReservoir: { r: 49, g: 168, b: 255, remainingLoad: 0.85 },
  wandTolerance: 32,
  selectionMode: 'replace',
  gradientType: 'linear',
  shapeType: 'rect',
  shapeStrokeWidth: 0,
  quickMaskMode: false,
  showRulers: false,
  showGrid: false,
  zoom: 0.72,
  panX: 0,
  panY: 0,
  cursorInfo: { x: 0, y: 0, r: 255, g: 255, b: 255, a: 255 },

  isFreeTransforming: false,
  transformDraft: null,
  cropDraft: null,
  clipboard: null,

  activeModal: null,
  pendingAdjustment: 'brightness-contrast',
  pendingFilter: 'gaussian-blur',
  topTab: 'color',
  midTab: 'properties',
  bottomTab: 'layers',
  drawerTab: null,
  showRightDock: true,
  showTimeline: false,
  timelinePlaying: false,
  activeFrameIndex: 0,

  workspaceName: 'Essentials',
  savedWorkspaces: DEFAULT_WORKSPACES,
  statusText: 'Ready',

  isRecordingAction: false,
  recordingActionName: 'Custom Action 1',
  draftActionSteps: [],
  actions: [
    { id: 'act-bw-contrast', name: 'High-Contrast Noir', steps: [{ type: 'adjustment', label: 'Desaturate' }, { type: 'adjustment', label: 'Contrast +35' }] },
    { id: 'act-warm-portrait', name: 'Soft Portrait Glow', steps: [{ type: 'filter', label: 'Skin Smoothing' }] },
  ],

  plugins: BUILTIN_PLUGINS,
  aiEndpointUrl: '',
  aiApiKey: '',
  recentFiles: [],
  snapshots: [],
  assets: [],
  autoSaveMinutes: 5,

  getActiveDoc: () => {
    const s = get();
    return s.documents.find((d) => d.id === s.activeDocId) ?? null;
  },

  setShowHome: (showHome) => set({ showHome }),
  setActiveTool: (activeTool) => set({ activeTool }),
  setTwoColTools: (twoColTools) => set({ twoColTools }),
  setFgColor: (fgColor) => set({ fgColor }),
  setBgColor: (bgColor) => set({ bgColor }),
  swapColors: () => set((s) => ({ fgColor: s.bgColor, bgColor: s.fgColor })),
  resetColors: () => set({ fgColor: '#000000', bgColor: '#ffffff' }),
  updateBrush: (patch) => set((s) => ({ brush: { ...s.brush, ...patch } })),
  setMixerReservoir: (mixerReservoir) => set({ mixerReservoir }),
  setWandTolerance: (wandTolerance) => set({ wandTolerance }),
  setSelectionMode: (selectionMode) => set({ selectionMode }),
  setGradientType: (gradientType) => set({ gradientType }),
  setShapeType: (shapeType) => set({ shapeType }),
  setShapeStrokeWidth: (shapeStrokeWidth) => set({ shapeStrokeWidth }),
  toggleQuickMask: () => set((s) => ({ quickMaskMode: !s.quickMaskMode, statusText: !s.quickMaskMode ? 'Quick Mask Mode ON (Paint to edit selection)' : 'Quick Mask Mode OFF' })),
  setShowRulers: (showRulers) => set({ showRulers }),
  setShowGrid: (showGrid) => set({ showGrid }),
  setZoom: (zoom) => set({ zoom: Math.max(0.1, Math.min(8, zoom)) }),
  setPan: (panX, panY) => set({ panX, panY }),
  setCursorInfo: (cursorInfo) => set({ cursorInfo }),

  setActiveModal: (activeModal) => set({ activeModal }),
  openAdjustmentDialog: (pendingAdjustment) => set({ pendingAdjustment, activeModal: 'adjust-dialog' }),
  openFilterDialog: (pendingFilter) => set({ pendingFilter, activeModal: 'filter-dialog' }),
  setTopTab: (topTab) => set({ topTab, showRightDock: true }),
  setMidTab: (midTab) => set({ midTab, showRightDock: true }),
  setBottomTab: (bottomTab) => set({ bottomTab, showRightDock: true }),
  setDrawerTab: (drawerTab) => set((s) => ({ drawerTab: s.drawerTab === drawerTab ? null : drawerTab })),
  setShowRightDock: (showRightDock) => set({ showRightDock }),
  setShowTimeline: (showTimeline) => set({ showTimeline }),
  setTimelinePlaying: (timelinePlaying) => set({ timelinePlaying }),
  setActiveFrameIndex: (activeFrameIndex) => set({ activeFrameIndex }),
  setStatusText: (statusText) => set({ statusText }),

  openDocument: (doc) =>
    set((s) => ({
      documents: [...s.documents, doc],
      activeDocId: doc.id,
      showHome: false,
      activeFrameIndex: 0,
      statusText: `Opened ${doc.name}`,
    })),

  closeDocument: (id) =>
    set((s) => {
      const next = s.documents.filter((d) => d.id !== id);
      return {
        documents: next,
        activeDocId: next.length > 0 ? next[next.length - 1].id : null,
        showHome: next.length === 0,
      };
    }),

  setActiveDocId: (activeDocId) => set({ activeDocId, activeFrameIndex: 0 }),

  commitLayerPixels: (label, pixels) => {
    const cur = get().getActiveDoc();
    const target = cur ? activeOf(cur) : undefined;
    if (!target) return;
    if (!isPaintable(target)) {
      // Groups/adjustment layers have no pixels; smart objects are edited via smart filters.
      set({
        statusText:
          target.kind === 'smart-object'
            ? `"${label}" can't edit a smart object directly: add it as a smart filter or Rasterize first`
            : `"${label}" needs a pixel layer selected`,
      });
      return;
    }
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const nextLayers = d.layers.map((l) =>
          l.id === d.activeLayerId
            ? {
                ...l,
                kind: 'raster' as const,
                pixels: new Uint8ClampedArray(pixels),
                hdrPixels: d.colorMode === 'RGB/32 HDR' ? rgba8ToFloat32(pixels) : l.hdrPixels,
              }
            : l
        );
        const slicedHistory = d.history.slice(0, d.historyIndex + 1);
        const snap = {
          id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          label,
          timestamp: Date.now(),
          width: d.width,
          height: d.height,
          layers: cloneLayersForHistory(nextLayers),
        };
        const history = [...slicedHistory, snap].slice(-40);
        return { ...d, layers: nextLayers, history, historyIndex: history.length - 1 };
      }),
    }));
  },

  pushHistory: (label) =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const sliced = d.history.slice(0, d.historyIndex + 1);
        const snap = {
          id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          label,
          timestamp: Date.now(),
          width: d.width,
          height: d.height,
          layers: cloneLayersForHistory(d.layers),
        };
        const history = [...sliced, snap].slice(-40);
        return { ...d, history, historyIndex: history.length - 1 };
      }),
    })),

  undo: () =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id !== s.activeDocId || d.historyIndex <= 0 ? d : restoreSnapshot(d, d.historyIndex - 1)
      ),
    })),

  redo: () =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id !== s.activeDocId || d.historyIndex >= d.history.length - 1 ? d : restoreSnapshot(d, d.historyIndex + 1)
      ),
    })),

  jumpHistory: (index) =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id !== s.activeDocId || index < 0 || index >= d.history.length ? d : restoreSnapshot(d, index)
      ),
    })),

  setHistoryBrushIndex: (index) =>
    set((s) => ({ documents: s.documents.map((d) => (d.id === s.activeDocId ? { ...d, historyBrushIndex: index } : d)) })),

  setActiveLayerId: (layerId) =>
    set((s) => ({ documents: s.documents.map((d) => (d.id === s.activeDocId ? { ...d, activeLayerId: layerId } : d)) })),

  addNewLayer: (name) => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const count = d.layers.filter(hasPixels).length;
        const layer = createSolidLayer(name || `Layer ${count}`, d.width, d.height, 'transparent');
        return { ...d, layers: insertAbove(d.layers, d.activeLayerId, layer), activeLayerId: layer.id };
      }),
    }));
    get().pushHistory('New Layer');
  },

  addRasterLayerWithPixels: (name, pixels) => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const layer = createSolidLayer(name, d.width, d.height, 'transparent');
        layer.pixels = new Uint8ClampedArray(pixels);
        return { ...d, layers: insertAbove(d.layers, d.activeLayerId, layer), activeLayerId: layer.id };
      }),
    }));
    get().pushHistory(`Add ${name}`);
  },

  addTextLayerAt: (text, x, y) => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const layer = createSolidLayer(`Type: ${text.slice(0, 14)}`, d.width, d.height, 'transparent');
        layer.kind = 'text';
        layer.textProps = {
          text,
          fontFamily: 'Segoe UI',
          fontSize: 56,
          color: s.fgColor,
          weight: 700,
          widthAxis: 100,
          slantAxis: 0,
          letterSpacing: 0,
          align: 'left',
          anchorX: Math.round(x),
          anchorY: Math.round(y),
          warpMode: 'none',
          warpBend: 50,
        };
        layer.pixels = renderTextLayerPixels(layer);
        return { ...d, layers: insertAbove(d.layers, d.activeLayerId, layer), activeLayerId: layer.id };
      }),
      drawerTab: 'type-glyphs',
    }));
    get().pushHistory('Type Tool');
  },

  /** Rasterize Type / Smart Object: bake the current appearance into a plain raster layer. */
  rasterizeActiveLayer: () => {
    const doc = get().getActiveDoc();
    if (!doc) return;
    const layer = activeOf(doc);
    if (!layer) return;
    if (layer.kind === 'smart-object') {
      set((s) => ({
        documents: s.documents.map((d) =>
          d.id === s.activeDocId
            ? { ...d, layers: d.layers.map((l) => (l.id === layer.id ? rasterizeSmartObjectLayer(l) : l)) }
            : d
        ),
        statusText: 'Rasterized Smart Object',
      }));
      get().pushHistory('Rasterize Smart Object');
      return;
    }
    if (layer.kind !== 'text') return;
    const pixels = renderTextLayerPixels(layer);
    get().commitLayerPixels('Rasterize Type', pixels);
  },

  addLayerMask: () => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        return {
          ...d,
          layers: d.layers.map((l) => {
            if (l.id !== d.activeLayerId) return l;
            const mask = d.selectionMask ? new Uint8ClampedArray(d.selectionMask) : new Uint8ClampedArray(d.width * d.height).fill(255);
            return { ...l, mask, maskEnabled: true };
          }),
        };
      }),
    }));
    get().pushHistory('Add Layer Mask');
  },

  duplicateActiveLayer: () => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const r = duplicateLayerTree(d.layers, d.activeLayerId);
        return r ? { ...d, layers: r.layers, activeLayerId: r.newRootId } : d;
      }),
    }));
    get().pushHistory('Duplicate Layer');
  },

  deleteActiveLayer: () => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const { layers: next } = removeLayerTree(d.layers, d.activeLayerId);
        if (next.length === 0) return d; // a document always keeps at least one layer
        const activeLayerId = pickActiveAfterRemoval(d.layers, d.activeLayerId, next) ?? next[next.length - 1].id;
        return { ...d, layers: next, activeLayerId };
      }),
    }));
    get().pushHistory('Delete Layer');
  },

  /** Merge the active layer into the layer directly below it (same group). Effects, masks and clipping are baked in. */
  mergeDownActiveLayer: () => {
    let merged = false;
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const top = activeOf(d);
        if (!top || top.kind === 'group') return d;
        const sibs = getChildren(d.layers, parentOf(top));
        const below = sibs[sibs.findIndex((l) => l.id === top.id) - 1];
        if (!below || !hasPixels(below) || (top.clipToBelow && below.clipToBelow)) return d;

        const pixels = renderLayerSubset(d, new Set([top.id, below.id]));
        const base: LayerNode = {
          ...below,
          kind: 'raster',
          x: 0,
          y: 0,
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          width: d.width,
          height: d.height,
          pixels,
          hdrPixels: undefined,
          opacity: 1,
          fillOpacity: 1,
          mask: undefined,
          vectorMask: undefined,
          effects: undefined,
          textProps: undefined,
          shapeProps: undefined,
          smartObject: undefined,
          clipToBelow: below.clipToBelow,
        };
        merged = true;
        return {
          ...d,
          layers: d.layers.filter((l) => l.id !== top.id).map((l) => (l.id === below.id ? base : l)),
          activeLayerId: base.id,
        };
      }),
    }));
    if (merged) get().pushHistory('Merge Down');
    else set({ statusText: 'Merge Down needs a pixel layer directly below' });
  },

  flattenDocument: () => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const flat = createSolidLayer('Background', d.width, d.height, 'transparent');
        flat.pixels = renderDocumentPixels({ ...d, channelVisibility: { r: true, g: true, b: true } });
        return { ...d, layers: [flat], activeLayerId: flat.id };
      }),
    }));
    get().pushHistory('Flatten Image');
  },

  updateLayerMeta: (layerId, patch) =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId
          ? { ...d, layers: d.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)) }
          : d
      ),
    })),

  updateLayerEffects: (layerId, effects) => {
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId
          ? { ...d, layers: d.layers.map((l) => (l.id === layerId ? { ...l, effects } : l)) }
          : d
      ),
    }));
    get().pushHistory('Layer Styles (fx)');
  },

  updateActiveTextProps: (patch) =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId
          ? {
              ...d,
              layers: d.layers.map((l) => {
                if (l.id !== d.activeLayerId || !l.textProps) return l;
                const nextText = patch.text !== undefined ? patch.text : l.textProps.text;
                const updated = {
                  ...l,
                  name: patch.text !== undefined ? `Type: ${nextText.slice(0, 18) || 'Empty'}` : l.name,
                  textProps: { ...l.textProps, ...patch },
                };
                updated.pixels = renderTextLayerPixels(updated);
                return updated;
              }),
            }
          : d
      ),
    })),

  // ---------------------------------------------------------------------------------------------
  // Layer tree: groups, ordering, clipping
  // ---------------------------------------------------------------------------------------------

  setLayerCollapsed: (id, collapsed) =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId ? { ...d, layers: d.layers.map((l) => (l.id === id ? { ...l, collapsed } : l)) } : d
      ),
    })),

  addGroup: () => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const n = d.layers.filter((l) => l.kind === 'group').length + 1;
        const g = createGroupLayer(`Group ${n}`);
        return { ...d, layers: insertAbove(d.layers, d.activeLayerId, g), activeLayerId: g.id };
      }),
    }));
    get().pushHistory('New Group');
  },

  groupActiveLayer: () => {
    let ok = false;
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const r = groupLayer(d.layers, d.activeLayerId);
        if (!r) return d;
        ok = true;
        return { ...d, layers: r.layers, activeLayerId: r.groupId };
      }),
    }));
    if (ok) get().pushHistory('Group Layers');
  },

  ungroupActiveGroup: () => {
    let ok = false;
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const r = ungroupLayer(d.layers, d.activeLayerId);
        if (!r) return d;
        ok = true;
        return { ...d, layers: r.layers, activeLayerId: r.childIds[r.childIds.length - 1] ?? r.layers[r.layers.length - 1]?.id ?? '' };
      }),
    }));
    if (ok) get().pushHistory('Ungroup Layers');
  },

  /** Flatten the active group (with everything inside it) into one raster layer. */
  mergeGroupActive: () => {
    let ok = false;
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const g = activeOf(d);
        if (!g || g.kind !== 'group') return d;
        const ids = getDescendantIds(d.layers, g.id);
        ids.add(g.id);
        const raster: LayerNode = {
          ...createSolidLayer(g.name, d.width, d.height, 'transparent'),
          parentId: parentOf(g),
          blendMode: g.blendMode === 'pass-through' ? 'normal' : g.blendMode,
          clipToBelow: g.clipToBelow,
        };
        raster.pixels = renderLayerSubset(d, ids);
        ok = true;
        const layers: LayerNode[] = [];
        for (const l of d.layers) {
          if (l.id === g.id) layers.push(raster);
          else if (!ids.has(l.id)) layers.push(l);
        }
        return { ...d, layers, activeLayerId: raster.id };
      }),
    }));
    if (ok) get().pushHistory('Merge Group');
  },

  moveLayerTo: (id, target) => {
    let ok = false;
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const next = moveLayer(d.layers, id, target);
        if (!next) return d;
        ok = true;
        return { ...d, layers: next };
      }),
    }));
    if (ok) get().pushHistory('Reorder Layers');
  },

  stepActiveLayer: (dir) => {
    let ok = false;
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const next = stepLayer(d.layers, d.activeLayerId, dir);
        if (next === d.layers) return d;
        ok = true;
        return { ...d, layers: next };
      }),
    }));
    if (ok) get().pushHistory(dir === 'up' ? 'Bring Forward' : 'Send Backward');
  },

  translateLayerBy: (id, dx, dy) =>
    set((s) => ({
      documents: s.documents.map((d) => (d.id === s.activeDocId ? { ...d, layers: translateLayer(d.layers, id, dx, dy) } : d)),
    })),

  toggleClippingMask: () => {
    let label = '';
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const l = activeOf(d);
        if (!l) return d;
        const next = setClipToBelow(d.layers, l.id, !l.clipToBelow);
        if (next === d.layers) return d;
        label = l.clipToBelow ? 'Release Clipping Mask' : 'Create Clipping Mask';
        return { ...d, layers: next };
      }),
    }));
    if (label) get().pushHistory(label);
    else set({ statusText: 'Clipping masks need a layer below to clip to' });
  },

  // ---------------------------------------------------------------------------------------------
  // Adjustment layers
  // ---------------------------------------------------------------------------------------------

  addAdjustmentLayer: (type) => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const layer = createAdjustmentLayer(ADJUSTMENT_LABELS[type], defaultAdjustment(type));
        if (d.selectionMask) {
          layer.mask = new Uint8ClampedArray(d.selectionMask); // active selection becomes the layer mask
          layer.maskEnabled = true;
        }
        return { ...d, layers: insertAbove(d.layers, d.activeLayerId, layer), activeLayerId: layer.id };
      }),
      midTab: 'properties',
      showRightDock: true,
    }));
    get().pushHistory(`New ${ADJUSTMENT_LABELS[type]} Layer`);
  },

  updateAdjustment: (layerId, spec) =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId
          ? { ...d, layers: d.layers.map((l) => (l.id === layerId && l.kind === 'adjustment' ? { ...l, adjustment: spec } : l)) }
          : d
      ),
    })),

  // ---------------------------------------------------------------------------------------------
  // Smart objects
  // ---------------------------------------------------------------------------------------------

  convertToSmartObject: () => {
    let ok = false;
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const l = activeOf(d);
        if (!l || !isPaintable(l)) return d;
        ok = true;
        return { ...d, layers: d.layers.map((x) => (x.id === l.id ? convertLayerToSmartObject(x) : x)) };
      }),
    }));
    if (ok) get().pushHistory('Convert to Smart Object');
    else set({ statusText: 'Select a pixel or type layer to convert' });
  },

  addSmartFilter: (type) => {
    const doc = get().getActiveDoc();
    const l = doc ? activeOf(doc) : undefined;
    if (!doc || !l || !hasPixels(l)) {
      set({ statusText: 'Smart filters need a pixel layer' });
      return;
    }
    if (l.kind !== 'smart-object') get().convertToSmartObject(); // PS: "Convert for Smart Filters"
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        return {
          ...d,
          layers: d.layers.map((x) =>
            x.id === d.activeLayerId && x.kind === 'smart-object' && x.smartObject
              ? refreshSmartObject({ ...x, smartObject: { ...x.smartObject, filters: [...x.smartObject.filters, createSmartFilter(type)] } })
              : x
          ),
        };
      }),
    }));
    get().pushHistory(`Smart Filter: ${SMART_FILTER_LABELS[type]}`);
  },

  updateSmartFilter: (layerId, filterId, patch) =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id !== s.activeDocId
          ? d
          : {
              ...d,
              layers: d.layers.map((x) => {
                if (x.id !== layerId || x.kind !== 'smart-object' || !x.smartObject) return x;
                const filters = x.smartObject.filters.map((f) =>
                  f.id === filterId ? { ...f, enabled: patch.enabled ?? f.enabled, spec: patch.spec ?? f.spec } : f
                );
                return refreshSmartObject({ ...x, smartObject: { ...x.smartObject, filters } });
              }),
            }
      ),
    })),

  removeSmartFilter: (layerId, filterId) => {
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id !== s.activeDocId
          ? d
          : {
              ...d,
              layers: d.layers.map((x) =>
                x.id === layerId && x.kind === 'smart-object' && x.smartObject
                  ? refreshSmartObject({ ...x, smartObject: { ...x.smartObject, filters: x.smartObject.filters.filter((f) => f.id !== filterId) } })
                  : x
              ),
            }
      ),
    }));
    get().pushHistory('Delete Smart Filter');
  },

  // ---------------------------------------------------------------------------------------------
  // Vector masks
  // ---------------------------------------------------------------------------------------------

  addVectorMaskFromActivePath: () => {
    let ok = false;
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const path = d.paths.find((p) => p.id === d.activePathId);
        if (!path || path.points.length < 3) return d;
        ok = true;
        return {
          ...d,
          layers: d.layers.map((l) =>
            l.id === d.activeLayerId
              ? { ...l, vectorMask: { points: path.points.map((p) => ({ ...p })), enabled: true, invert: false } }
              : l
          ),
        };
      }),
    }));
    if (ok) get().pushHistory('Add Vector Mask');
    else set({ statusText: 'Draw a closed path with the Pen tool (3+ points) first' });
  },

  toggleVectorMask: () => {
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId
          ? {
              ...d,
              layers: d.layers.map((l) =>
                l.id === d.activeLayerId && l.vectorMask ? { ...l, vectorMask: { ...l.vectorMask, enabled: !l.vectorMask.enabled } } : l
              ),
            }
          : d
      ),
    }));
    get().pushHistory('Toggle Vector Mask');
  },

  setChannelVisibility: (ch, visible) =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId
          ? { ...d, channelVisibility: { ...d.channelVisibility, [ch]: visible } }
          : d
      ),
    })),

  setSelectionMask: (selectionMask, selectionBounds) =>
    set((s) => ({
      documents: s.documents.map((d) => (d.id === s.activeDocId ? { ...d, selectionMask, selectionBounds } : d)),
    })),

  selectAll: () => {
    const doc = get().getActiveDoc();
    if (!doc) return;
    const mask = new Uint8ClampedArray(doc.width * doc.height).fill(255);
    get().setSelectionMask(mask, { x: 0, y: 0, w: doc.width, h: doc.height });
  },

  selectSubject: () => {
    const doc = get().getActiveDoc();
    const layer = doc?.layers.find((l) => l.id === doc.activeLayerId);
    if (!doc || !layer || !hasPixels(layer)) return;
    const mask = selectSubjectAuto(layer.pixels, doc.width, doc.height);
    get().setSelectionMask(mask, computeSelectionBounds(mask, doc.width, doc.height));
    set({ statusText: 'Selected Subject' });
  },

  removeBackground: () => {
    const doc = get().getActiveDoc();
    const layer = doc?.layers.find((l) => l.id === doc.activeLayerId);
    if (!doc || !layer || !hasPixels(layer)) return;
    const mask = selectSubjectAuto(layer.pixels, doc.width, doc.height);
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId
          ? {
              ...d,
              layers: d.layers.map((l) => (l.id === d.activeLayerId ? { ...l, mask, maskEnabled: true } : l)),
            }
          : d
      ),
      statusText: 'Background removed via Layer Mask',
    }));
    get().pushHistory('Remove Background');
  },

  modifySelection: (op, amount = 4) => {
    const doc = get().getActiveDoc();
    if (!doc || !doc.selectionMask) return;
    const next = modifySelectionMask(doc.selectionMask, doc.width, doc.height, op, amount);
    get().setSelectionMask(next, computeSelectionBounds(next, doc.width, doc.height));
  },

  clearSelectedPixels: () => {
    const doc = get().getActiveDoc();
    if (!doc || !doc.selectionMask) return;
    const layer = doc.layers.find((l) => l.id === doc.activeLayerId);
    if (!layer || layer.locked || !isPaintable(layer)) return;
    const out = new Uint8ClampedArray(layer.pixels);
    const bgRgba = hexToRgba(get().bgColor);
    const isBg = layer.name === 'Background';
    for (let i = 0; i < doc.selectionMask.length; i++) {
      const m = doc.selectionMask[i] / 255;
      if (m <= 0) continue;
      const p4 = i * 4;
      if (isBg) {
        out[p4] = Math.round(out[p4] * (1 - m) + bgRgba[0] * m);
        out[p4 + 1] = Math.round(out[p4 + 1] * (1 - m) + bgRgba[1] * m);
        out[p4 + 2] = Math.round(out[p4 + 2] * (1 - m) + bgRgba[2] * m);
      } else {
        out[p4 + 3] = Math.round(out[p4 + 3] * (1 - m));
      }
    }
    get().commitLayerPixels('Clear Selection', out);
  },

  fillSelectionOrLayer: (fillWith) => {
    const doc = get().getActiveDoc();
    if (!doc) return;
    const layer = doc.layers.find((l) => l.id === doc.activeLayerId);
    if (!layer || layer.locked || !isPaintable(layer)) return;
    const rgba: [number, number, number, number] =
      fillWith === 'fg'
        ? hexToRgba(get().fgColor)
        : fillWith === 'bg'
          ? hexToRgba(get().bgColor)
          : fillWith === 'black'
            ? [0, 0, 0, 255]
            : fillWith === 'gray'
              ? [128, 128, 128, 255]
              : [255, 255, 255, 255];
    const out = new Uint8ClampedArray(layer.pixels);
    for (let i = 0; i < doc.width * doc.height; i++) {
      const m = doc.selectionMask ? doc.selectionMask[i] / 255 : 1;
      if (m <= 0) continue;
      const p4 = i * 4;
      out[p4] = Math.round(out[p4] * (1 - m) + rgba[0] * m);
      out[p4 + 1] = Math.round(out[p4 + 1] * (1 - m) + rgba[1] * m);
      out[p4 + 2] = Math.round(out[p4 + 2] * (1 - m) + rgba[2] * m);
      out[p4 + 3] = Math.max(out[p4 + 3], Math.round(255 * m));
    }
    get().commitLayerPixels(`Fill (${fillWith})`, out);
  },

  copySelectionOrLayer: () => {
    const doc = get().getActiveDoc();
    if (!doc) return;
    const layer = doc.layers.find((l) => l.id === doc.activeLayerId);
    if (!layer || !hasPixels(layer)) return;
    const copied = new Uint8ClampedArray(layer.pixels);
    if (doc.selectionMask) {
      for (let i = 0; i < doc.selectionMask.length; i++) {
        copied[i * 4 + 3] = Math.round((copied[i * 4 + 3] * doc.selectionMask[i]) / 255);
      }
    }
    set({ clipboard: { width: layer.width, height: layer.height, pixels: copied }, statusText: 'Copied to Clipboard' });
  },

  pasteClipboard: () => {
    const clip = get().clipboard;
    if (!clip) return;
    get().addRasterLayerWithPixels('Pasted Layer', clip.pixels);
  },

  layerViaCopy: () => {
    get().copySelectionOrLayer();
    get().pasteClipboard();
  },

  quickInvertActiveLayer: () => {
    const doc = get().getActiveDoc();
    const layer = doc?.layers.find((l) => l.id === doc.activeLayerId);
    if (!doc || !layer) return;
    get().commitLayerPixels('Invert', applyInvert(layer.pixels, doc.selectionMask));
  },

  quickDesaturateActiveLayer: () => {
    const doc = get().getActiveDoc();
    const layer = doc?.layers.find((l) => l.id === doc.activeLayerId);
    if (!doc || !layer) return;
    get().commitLayerPixels('Desaturate', applyDesaturate(layer.pixels, doc.selectionMask));
  },

  beginFreeTransform: () => {
    const doc = get().getActiveDoc();
    const layer = doc?.layers.find((l) => l.id === doc.activeLayerId);
    if (!layer) return;
    if (!hasPixels(layer)) {
      set({ statusText: 'Free Transform needs a pixel, type or smart object layer' });
      return;
    }
    set({
      isFreeTransforming: true,
      transformDraft: {
        x: layer.x,
        y: layer.y,
        scaleX: layer.scaleX,
        scaleY: layer.scaleY,
        rotation: layer.rotation,
      },
      statusText: 'Free Transform (Drag handles or Enter to commit, Esc to cancel)',
    });
  },

  updateTransformDraft: (patch) =>
    set((s) => (s.transformDraft ? { transformDraft: { ...s.transformDraft, ...patch } } : s)),

  commitFreeTransform: () => {
    const { transformDraft } = get();
    const doc = get().getActiveDoc();
    if (!doc || !transformDraft) return;
    get().updateLayerMeta(doc.activeLayerId, transformDraft);
    set({ isFreeTransforming: false, transformDraft: null, statusText: 'Committed Free Transform' });
    get().pushHistory('Free Transform');
  },

  cancelFreeTransform: () => set({ isFreeTransforming: false, transformDraft: null, statusText: 'Cancelled Transform' }),

  setCropDraft: (cropDraft) => set({ cropDraft }),

  commitCropDraft: () => {
    const { cropDraft } = get();
    const doc = get().getActiveDoc();
    if (!doc || !cropDraft) return;
    const cx = Math.max(0, Math.round(cropDraft.x));
    const cy = Math.max(0, Math.round(cropDraft.y));
    const cw = Math.min(doc.width - cx, Math.round(cropDraft.w));
    const ch = Math.min(doc.height - cy, Math.round(cropDraft.h));
    if (cw < 4 || ch < 4) return;
    set((s) => ({
      cropDraft: null,
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const hdr = d.colorMode === 'RGB/32 HDR';
        const layers = d.layers.map((l): LayerNode => {
          const masks = cropLayerMasks(l, d.width, d.height, cx, cy, cw, ch);
          if (!hasPixels(l)) return { ...l, ...masks }; // groups / adjustment layers
          // Smart objects stay non-destructive: keep the source, just move the layer under the new canvas.
          if (l.kind === 'smart-object') return { ...l, ...masks, x: l.x - cx, y: l.y - cy };
          const pixels = cropRgba(bakeLayerPixels(d, l), d.width, d.height, cx, cy, cw, ch);
          return {
            ...l,
            ...masks,
            x: 0,
            y: 0,
            scaleX: 1,
            scaleY: 1,
            rotation: 0,
            width: cw,
            height: ch,
            pixels,
            hdrPixels: hdr ? rgba8ToFloat32(pixels) : undefined,
            textProps: l.textProps ? { ...l.textProps, anchorX: l.textProps.anchorX - cx, anchorY: l.textProps.anchorY - cy } : undefined,
          };
        });
        const paths = d.paths.map((p) => ({ ...p, points: translatePoints(p.points, -cx, -cy) }));
        return { ...d, width: cw, height: ch, layers, paths, selectionMask: null, selectionBounds: null };
      }),
      statusText: `Cropped to ${cw}×${ch}px`,
    }));
    get().pushHistory('Crop');
  },

  cancelCropDraft: () => set({ cropDraft: null, statusText: 'Cancelled Crop' }),

  addPathPoint: (x, y) =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        let pathObj = d.paths.find((p) => p.id === d.activePathId);
        if (!pathObj) {
          pathObj = { id: `path-${Date.now()}`, name: `Work Path ${d.paths.length + 1}`, closed: false, points: [{ x, y }] };
          return { ...d, paths: [...d.paths, pathObj], activePathId: pathObj.id };
        }
        return {
          ...d,
          paths: d.paths.map((p) => (p.id === pathObj!.id ? { ...p, points: [...p.points, { x, y }] } : p)),
        };
      }),
    })),

  closeActivePath: () =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId
          ? { ...d, paths: d.paths.map((p) => (p.id === d.activePathId ? { ...p, closed: true } : p)) }
          : d
      ),
    })),

  strokeActivePath: () => {
    const doc = get().getActiveDoc();
    const layer = doc?.layers.find((l) => l.id === doc.activeLayerId);
    const pathObj = doc?.paths.find((p) => p.id === doc.activePathId);
    if (!doc || !layer || !isPaintable(layer) || !pathObj || pathObj.points.length < 2) return;
    const c = document.createElement('canvas');
    c.width = doc.width;
    c.height = doc.height;
    const ctx = c.getContext('2d')!;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(layer.pixels), doc.width, doc.height), 0, 0);
    ctx.strokeStyle = get().fgColor;
    ctx.lineWidth = Math.max(1, get().brush.size * 0.25);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pathObj.points[0].x, pathObj.points[0].y);
    for (let i = 1; i < pathObj.points.length; i++) ctx.lineTo(pathObj.points[i].x, pathObj.points[i].y);
    if (pathObj.closed) ctx.closePath();
    ctx.stroke();
    get().commitLayerPixels('Stroke Path', ctx.getImageData(0, 0, doc.width, doc.height).data);
  },

  makeSelectionFromActivePath: () => {
    const doc = get().getActiveDoc();
    const pathObj = doc?.paths.find((p) => p.id === doc.activePathId);
    if (!doc || !pathObj || pathObj.points.length < 3) return;
    const c = document.createElement('canvas');
    c.width = doc.width;
    c.height = doc.height;
    const ctx = c.getContext('2d')!;
    ctx.beginPath();
    ctx.moveTo(pathObj.points[0].x, pathObj.points[0].y);
    for (let i = 1; i < pathObj.points.length; i++) ctx.lineTo(pathObj.points[i].x, pathObj.points[i].y);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    const data = ctx.getImageData(0, 0, doc.width, doc.height).data;
    const mask = new Uint8ClampedArray(doc.width * doc.height);
    for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3];
    get().setSelectionMask(mask, computeSelectionBounds(mask, doc.width, doc.height));
  },

  deleteActivePath: () =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId
          ? { ...d, paths: d.paths.filter((p) => p.id !== d.activePathId), activePathId: null }
          : d
      ),
    })),

  convertColorMode: (mode) => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const layers = d.layers.map((l) => {
          if (!hasPixels(l)) return l;
          if (mode === 'RGB/32 HDR') return { ...l, hdrPixels: l.hdrPixels ?? rgba8ToFloat32(l.pixels) };
          if (mode === 'Lab/8') return { ...l, pixels: applyLabChannelShift(l.pixels, 0, 1, 1) };
          return l;
        });
        return { ...d, colorMode: mode, layers };
      }),
      statusText: `Color Mode switched to ${mode}`,
    }));
    get().pushHistory(`Mode: ${mode}`);
  },

  setHdrExposureEV: (hdrExposureEV) =>
    set((s) => ({ documents: s.documents.map((d) => (d.id === s.activeDocId ? { ...d, hdrExposureEV } : d)) })),

  resizeActiveDocument: (w, h) => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const rx = w / d.width;
        const ry = h / d.height;
        const hdr = d.colorMode === 'RGB/32 HDR';
        const layers = d.layers.map((l): LayerNode => {
          const masks = resizeLayerMasks(l, d.width, d.height, w, h);
          if (!hasPixels(l)) return { ...l, ...masks };
          if (l.kind === 'smart-object') {
            // Non-destructive: scale the transform about the layer center, resample from the source later.
            return {
              ...l,
              ...masks,
              x: (l.x + l.width / 2) * rx - l.width / 2,
              y: (l.y + l.height / 2) * ry - l.height / 2,
              scaleX: l.scaleX * rx,
              scaleY: l.scaleY * ry,
            };
          }
          const srcC = document.createElement('canvas');
          srcC.width = d.width;
          srcC.height = d.height;
          srcC.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(bakeLayerPixels(d, l)), d.width, d.height), 0, 0);
          const dstC = document.createElement('canvas');
          dstC.width = w;
          dstC.height = h;
          const ctx = dstC.getContext('2d')!;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(srcC, 0, 0, w, h);
          const pixels = ctx.getImageData(0, 0, w, h).data;
          return {
            ...l,
            ...masks,
            x: 0,
            y: 0,
            scaleX: 1,
            scaleY: 1,
            rotation: 0,
            width: w,
            height: h,
            pixels,
            hdrPixels: hdr ? rgba8ToFloat32(pixels) : undefined,
          };
        });
        const paths = d.paths.map((p) => ({ ...p, points: scalePoints(p.points, rx, ry) }));
        return { ...d, width: w, height: h, layers, paths, selectionMask: null, selectionBounds: null };
      }),
    }));
    get().pushHistory(`Image Size ${w}×${h}`);
  },

  addTimelineFrame: () =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const layerStates: Record<string, { visible: boolean; opacity: number; x: number; y: number }> = {};
        for (const l of d.layers) layerStates[l.id] = { visible: l.visible, opacity: l.opacity, x: l.x, y: l.y };
        return { ...d, timelineFrames: [...d.timelineFrames, { id: `frame-${Date.now()}`, durationMs: 200, layerStates }] };
      }),
    })),

  duplicateTimelineFrame: () =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const cur = d.timelineFrames[s.activeFrameIndex] ?? d.timelineFrames[0];
        if (!cur) return d;
        const frames = [...d.timelineFrames];
        frames.splice(s.activeFrameIndex + 1, 0, { id: `frame-${Date.now()}`, durationMs: cur.durationMs, layerStates: JSON.parse(JSON.stringify(cur.layerStates)) });
        return { ...d, timelineFrames: frames };
      }),
    })),

  deleteTimelineFrame: (idx) =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId && d.timelineFrames.length > 1
          ? { ...d, timelineFrames: d.timelineFrames.filter((_, i) => i !== idx) }
          : d
      ),
      activeFrameIndex: Math.max(0, Math.min(idx - 1, get().activeFrameIndex)),
    })),

  updateTimelineFrameDuration: (idx, ms) =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId
          ? { ...d, timelineFrames: d.timelineFrames.map((f, i) => (i === idx ? { ...f, durationMs: ms } : f)) }
          : d
      ),
    })),

  syncActiveLayerStateToFrame: () =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const layerStates: Record<string, { visible: boolean; opacity: number; x: number; y: number }> = {};
        for (const l of d.layers) layerStates[l.id] = { visible: l.visible, opacity: l.opacity, x: l.x, y: l.y };
        return { ...d, timelineFrames: d.timelineFrames.map((f, i) => (i === s.activeFrameIndex ? { ...f, layerStates } : f)) };
      }),
    })),

  startRecordingAction: (name) => set({ isRecordingAction: true, recordingActionName: name, draftActionSteps: [] }),
  stopRecordingAction: () =>
    set((s) =>
      s.isRecordingAction
        ? {
            isRecordingAction: false,
            draftActionSteps: [],
            actions: [...s.actions, { id: `act-${Date.now()}`, name: s.recordingActionName || `Action ${s.actions.length + 1}`, steps: s.draftActionSteps }],
          }
        : s
    ),
  recordStep: (step) => set((s) => (s.isRecordingAction ? { draftActionSteps: [...s.draftActionSteps, step] } : s)),
  deleteAction: (id) => set((s) => ({ actions: s.actions.filter((a) => a.id !== id) })),

  saveCurrentWorkspace: (name) =>
    set((s) => {
      const next: WorkspaceLayout = { name, showTimeline: s.showTimeline, topTab: s.topTab, midTab: s.midTab, bottomTab: s.bottomTab, drawerTab: s.drawerTab, twoColTools: s.twoColTools };
      return { workspaceName: name, savedWorkspaces: [...s.savedWorkspaces.filter((w) => w.name !== name), next] };
    }),

  applyWorkspace: (name) =>
    set((s) => {
      const found = s.savedWorkspaces.find((w) => w.name === name);
      if (!found) return s;
      return {
        workspaceName: found.name,
        showTimeline: found.showTimeline,
        topTab: found.topTab,
        midTab: found.midTab,
        bottomTab: found.bottomTab,
        drawerTab: found.drawerTab,
        twoColTools: found.twoColTools,
        showRightDock: true,
      };
    }),

  setAiConfig: (aiEndpointUrl, aiApiKey) => set({ aiEndpointUrl, aiApiKey }),
  setPlugins: (plugins) => set({ plugins }),
  setRecentFiles: (recentFiles) => set({ recentFiles }),
  setSnapshots: (snapshots) => set({ snapshots }),
  setAssets: (assets) => set({ assets }),
  setAutoSaveMinutes: (autoSaveMinutes) => set({ autoSaveMinutes }),
}));
