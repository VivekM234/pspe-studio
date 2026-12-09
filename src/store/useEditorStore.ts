import { create } from 'zustand';
import { DEFAULT_BRUSH_SETTINGS, type BrushSettings, type MixerReservoir } from '../engine/brushEngine';
import { applyLabChannelShift, rgba8ToFloat32, type ColorMode } from '../engine/colorSpace';
import {
  cloneLayersForHistory,
  createNewDocument,
  createSolidLayer,
  renderTextLayerPixels,
  type LayerEffects,
  type LayerNode,
  type PsDocument,
  type TextLayerProps,
} from '../engine/documentModel';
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

  commitLayerPixels: (label, pixels) =>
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
    })),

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
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId || d.historyIndex <= 0) return d;
        const nextIdx = d.historyIndex - 1;
        const snap = d.history[nextIdx];
        return { ...d, width: snap.width, height: snap.height, layers: cloneLayersForHistory(snap.layers), historyIndex: nextIdx };
      }),
    })),

  redo: () =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId || d.historyIndex >= d.history.length - 1) return d;
        const nextIdx = d.historyIndex + 1;
        const snap = d.history[nextIdx];
        return { ...d, width: snap.width, height: snap.height, layers: cloneLayersForHistory(snap.layers), historyIndex: nextIdx };
      }),
    })),

  jumpHistory: (index) =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId || index < 0 || index >= d.history.length) return d;
        const snap = d.history[index];
        return { ...d, width: snap.width, height: snap.height, layers: cloneLayersForHistory(snap.layers), historyIndex: index };
      }),
    })),

  setHistoryBrushIndex: (index) =>
    set((s) => ({ documents: s.documents.map((d) => (d.id === s.activeDocId ? { ...d, historyBrushIndex: index } : d)) })),

  setActiveLayerId: (layerId) =>
    set((s) => ({ documents: s.documents.map((d) => (d.id === s.activeDocId ? { ...d, activeLayerId: layerId } : d)) })),

  addNewLayer: (name) => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const layer = createSolidLayer(name || `Layer ${d.layers.length}`, d.width, d.height, 'transparent');
        return { ...d, layers: [...d.layers, layer], activeLayerId: layer.id };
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
        return { ...d, layers: [...d.layers, layer], activeLayerId: layer.id };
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
        return { ...d, layers: [...d.layers, layer], activeLayerId: layer.id };
      }),
      drawerTab: 'type-glyphs',
    }));
    get().pushHistory('Type Tool');
  },

  rasterizeActiveLayer: () => {
    const doc = get().getActiveDoc();
    if (!doc) return;
    const layer = doc.layers.find((l) => l.id === doc.activeLayerId);
    if (!layer || layer.kind !== 'text') return;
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
        const idx = d.layers.findIndex((l) => l.id === d.activeLayerId);
        if (idx < 0) return d;
        const src = d.layers[idx];
        const copy: LayerNode = {
          ...src,
          id: `layer-${Date.now()}`,
          name: `${src.name} copy`,
          pixels: new Uint8ClampedArray(src.pixels),
          mask: src.mask ? new Uint8ClampedArray(src.mask) : undefined,
        };
        const next = [...d.layers];
        next.splice(idx + 1, 0, copy);
        return { ...d, layers: next, activeLayerId: copy.id };
      }),
    }));
    get().pushHistory('Duplicate Layer');
  },

  deleteActiveLayer: () => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId || d.layers.length <= 1) return d;
        const next = d.layers.filter((l) => l.id !== d.activeLayerId);
        return { ...d, layers: next, activeLayerId: next[next.length - 1].id };
      }),
    }));
    get().pushHistory('Delete Layer');
  },

  mergeDownActiveLayer: () => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const idx = d.layers.findIndex((l) => l.id === d.activeLayerId);
        if (idx <= 0) return d;
        const top = d.layers[idx];
        const bottom = d.layers[idx - 1];
        const c = document.createElement('canvas');
        c.width = d.width;
        c.height = d.height;
        const ctx = c.getContext('2d')!;
        ctx.putImageData(new ImageData(new Uint8ClampedArray(bottom.pixels), d.width, d.height), bottom.x, bottom.y);
        const topC = document.createElement('canvas');
        topC.width = top.width;
        topC.height = top.height;
        topC.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(top.pixels), top.width, top.height), 0, 0);
        ctx.globalAlpha = top.opacity;
        ctx.drawImage(topC, top.x, top.y);
        const merged = { ...bottom, pixels: ctx.getImageData(0, 0, d.width, d.height).data };
        const next = d.layers.filter((_, i) => i !== idx).map((l, i) => (i === idx - 1 ? merged : l));
        return { ...d, layers: next, activeLayerId: merged.id };
      }),
    }));
    get().pushHistory('Merge Down');
  },

  flattenDocument: () => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const c = document.createElement('canvas');
        c.width = d.width;
        c.height = d.height;
        const ctx = c.getContext('2d')!;
        for (const l of d.layers) {
          if (!l.visible) continue;
          const lc = document.createElement('canvas');
          lc.width = l.width;
          lc.height = l.height;
          lc.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(l.pixels), l.width, l.height), 0, 0);
          ctx.globalAlpha = l.opacity;
          ctx.drawImage(lc, l.x, l.y);
        }
        const flat = createSolidLayer('Background', d.width, d.height, 'transparent');
        flat.pixels = ctx.getImageData(0, 0, d.width, d.height).data;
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
    if (!doc || !layer) return;
    const mask = selectSubjectAuto(layer.pixels, doc.width, doc.height);
    get().setSelectionMask(mask, computeSelectionBounds(mask, doc.width, doc.height));
    set({ statusText: 'Selected Subject' });
  },

  removeBackground: () => {
    const doc = get().getActiveDoc();
    const layer = doc?.layers.find((l) => l.id === doc.activeLayerId);
    if (!doc || !layer) return;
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
    if (!layer || layer.locked) return;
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
    if (!layer || layer.locked) return;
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
    if (!layer) return;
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
        const layers = d.layers.map((l) => {
          const canvas = document.createElement('canvas');
          canvas.width = d.width;
          canvas.height = d.height;
          canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(l.pixels), l.width, l.height), l.x, l.y);
          const cropped = canvas.getContext('2d')!.getImageData(cx, cy, cw, ch).data;
          return {
            ...l,
            x: 0,
            y: 0,
            width: cw,
            height: ch,
            pixels: cropped,
            mask: undefined,
            textProps: l.textProps
              ? { ...l.textProps, anchorX: l.textProps.anchorX - cx, anchorY: l.textProps.anchorY - cy }
              : undefined,
          };
        });
        return { ...d, width: cw, height: ch, layers, selectionMask: null, selectionBounds: null };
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
    if (!doc || !layer || !pathObj || pathObj.points.length < 2) return;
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
        const layers = d.layers.map((l) => {
          const srcC = document.createElement('canvas');
          srcC.width = l.width;
          srcC.height = l.height;
          srcC.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(l.pixels), l.width, l.height), 0, 0);
          const dstC = document.createElement('canvas');
          dstC.width = w;
          dstC.height = h;
          const ctx = dstC.getContext('2d')!;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(srcC, 0, 0, w, h);
          return { ...l, x: 0, y: 0, width: w, height: h, pixels: ctx.getImageData(0, 0, w, h).data, mask: undefined };
        });
        return { ...d, width: w, height: h, layers, selectionMask: null, selectionBounds: null };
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
