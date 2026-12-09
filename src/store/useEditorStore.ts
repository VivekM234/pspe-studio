import { create } from 'zustand';
import {
  DEFAULT_BRUSH_SETTINGS,
  type BrushSettings,
  type MixerReservoir,
} from '../engine/brushEngine';
import {
  applyLabChannelShift,
  rgba8ToFloat32,
  type ColorMode,
} from '../engine/colorSpace';
import {
  cloneLayersForHistory,
  createNewDocument,
  createSolidLayer,
  type LayerNode,
  type PsDocument,
  type TextLayerProps,
} from '../engine/documentModel';
import type { AssetEntry, RecentFileEntry, SnapshotEntry } from '../types/desktop';

export type ToolId =
  | 'move'
  | 'marquee-rect'
  | 'marquee-ellipse'
  | 'lasso'
  | 'wand'
  | 'object-select'
  | 'crop'
  | 'eyedropper'
  | 'brush'
  | 'mixer-brush'
  | 'eraser'
  | 'history-brush'
  | 'art-history-brush'
  | 'color-replace'
  | 'clone'
  | 'gradient'
  | 'text'
  | 'shape'
  | 'hand'
  | 'zoom';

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
  | 'plugins';

export type RightPanelTab =
  | 'layers'
  | 'brush-settings'
  | 'type-glyphs'
  | 'history'
  | 'actions'
  | 'luts'
  | 'assets'
  | 'snapshots';

export interface RecordedActionStep {
  type: 'filter' | 'adjustment' | 'layer' | 'transform';
  label: string;
  params?: Record<string, number | string | boolean>;
}

export interface PsAction {
  id: string;
  name: string;
  steps: RecordedActionStep[];
}

export interface WorkspaceLayout {
  name: string;
  showTimeline: boolean;
  rightTab: RightPanelTab;
  showRightDock: boolean;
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
  fgColor: string;
  bgColor: string;
  brush: BrushSettings;
  mixerReservoir: MixerReservoir;
  wandTolerance: number;
  zoom: number;
  panX: number;
  panY: number;

  activeModal: ActiveModal;
  rightTab: RightPanelTab;
  showRightDock: boolean;
  showTimeline: boolean;
  timelinePlaying: boolean;
  activeFrameIndex: number;
  onionSkin: boolean;

  workspaceName: string;
  savedWorkspaces: WorkspaceLayout[];
  statusText: string;

  // Actions Recorder
  isRecordingAction: boolean;
  recordingActionName: string;
  draftActionSteps: RecordedActionStep[];
  actions: PsAction[];

  // Plugins & AI Endpoint
  plugins: LoadedPlugin[];
  aiEndpointUrl: string;
  aiApiKey: string;

  // Desktop persistence
  recentFiles: RecentFileEntry[];
  snapshots: SnapshotEntry[];
  assets: AssetEntry[];
  autoSaveMinutes: number;

  // Actions
  getActiveDoc: () => PsDocument | null;
  setShowHome: (show: boolean) => void;
  setActiveTool: (tool: ToolId) => void;
  setFgColor: (hex: string) => void;
  setBgColor: (hex: string) => void;
  swapColors: () => void;
  resetColors: () => void;
  updateBrush: (patch: Partial<BrushSettings>) => void;
  setMixerReservoir: (res: MixerReservoir) => void;
  setWandTolerance: (tol: number) => void;
  setZoom: (z: number) => void;
  setPan: (x: number, y: number) => void;
  setActiveModal: (modal: ActiveModal) => void;
  setRightTab: (tab: RightPanelTab) => void;
  setShowRightDock: (show: boolean) => void;
  setShowTimeline: (show: boolean) => void;
  setTimelinePlaying: (playing: boolean) => void;
  setActiveFrameIndex: (idx: number) => void;
  setOnionSkin: (on: boolean) => void;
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
  addTextLayer: (text?: string) => void;
  addShapeLayer: (shapeType: 'rect' | 'ellipse' | 'line') => void;
  addLayerMask: () => void;
  duplicateActiveLayer: () => void;
  deleteActiveLayer: () => void;
  mergeDownActiveLayer: () => void;
  flattenDocument: () => void;
  updateLayerMeta: (layerId: string, patch: Partial<LayerNode>) => void;
  updateActiveTextProps: (patch: Partial<TextLayerProps>) => void;
  setSelectionMask: (mask: Uint8ClampedArray | null, bounds: PsDocument['selectionBounds']) => void;
  convertColorMode: (mode: ColorMode) => void;
  setHdrExposureEV: (ev: number) => void;
  cropActiveDocument: (x: number, y: number, w: number, h: number) => void;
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
  { name: 'Essentials', showTimeline: false, rightTab: 'layers', showRightDock: true },
  { name: 'Photography', showTimeline: false, rightTab: 'luts', showRightDock: true },
  { name: 'Painting', showTimeline: false, rightTab: 'brush-settings', showRightDock: true },
  { name: 'Motion', showTimeline: true, rightTab: 'layers', showRightDock: true },
  { name: 'Typography', showTimeline: false, rightTab: 'type-glyphs', showRightDock: true },
];

const BUILTIN_PLUGINS: LoadedPlugin[] = [
  {
    id: 'builtin-halftone',
    name: 'Halftone Pop Screen',
    version: '1.0.0',
    description: 'Applies a retro comic halftone dot screen to the active layer.',
    builtin: true,
  },
  {
    id: 'builtin-vignette-border',
    name: 'Studio Polaroid Frame',
    version: '1.0.0',
    description: 'Adds a clean studio gallery border layer around the active canvas.',
    builtin: true,
  },
];

const initialDoc = createNewDocument('Untitled-1', 1280, 720, 72, 'white');

export const useEditorStore = create<EditorState>((set, get) => ({
  documents: [initialDoc],
  activeDocId: initialDoc.id,
  showHome: true,
  activeTool: 'brush',
  fgColor: '#31a8ff',
  bgColor: '#ffffff',
  brush: DEFAULT_BRUSH_SETTINGS,
  mixerReservoir: { r: 49, g: 168, b: 255, remainingLoad: 0.8 },
  wandTolerance: 32,
  zoom: 0.75,
  panX: 0,
  panY: 0,

  activeModal: null,
  rightTab: 'layers',
  showRightDock: true,
  showTimeline: false,
  timelinePlaying: false,
  activeFrameIndex: 0,
  onionSkin: false,

  workspaceName: 'Essentials',
  savedWorkspaces: DEFAULT_WORKSPACES,
  statusText: 'Ready — Standalone Photoshop Engine (RGB/8)',

  isRecordingAction: false,
  recordingActionName: 'Custom Action 1',
  draftActionSteps: [],
  actions: [
    {
      id: 'act-bw-contrast',
      name: 'High-Contrast Noir',
      steps: [
        { type: 'adjustment', label: 'Desaturate / Noir' },
        { type: 'adjustment', label: 'Boost Contrast +35' },
      ],
    },
    {
      id: 'act-warm-portrait',
      name: 'Soft Portrait Glow',
      steps: [
        { type: 'filter', label: 'Skin Smoothing' },
        { type: 'adjustment', label: 'Warm Highlights' },
      ],
    },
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
  setFgColor: (fgColor) => set({ fgColor }),
  setBgColor: (bgColor) => set({ bgColor }),
  swapColors: () => set((s) => ({ fgColor: s.bgColor, bgColor: s.fgColor })),
  resetColors: () => set({ fgColor: '#000000', bgColor: '#ffffff' }),
  updateBrush: (patch) => set((s) => ({ brush: { ...s.brush, ...patch } })),
  setMixerReservoir: (mixerReservoir) => set({ mixerReservoir }),
  setWandTolerance: (wandTolerance) => set({ wandTolerance }),
  setZoom: (zoom) => set({ zoom: Math.max(0.1, Math.min(8, zoom)) }),
  setPan: (panX, panY) => set({ panX, panY }),
  setActiveModal: (activeModal) => set({ activeModal }),
  setRightTab: (rightTab) => set({ rightTab, showRightDock: true }),
  setShowRightDock: (showRightDock) => set({ showRightDock }),
  setShowTimeline: (showTimeline) => set({ showTimeline }),
  setTimelinePlaying: (timelinePlaying) => set({ timelinePlaying }),
  setActiveFrameIndex: (activeFrameIndex) => set({ activeFrameIndex }),
  setOnionSkin: (onionSkin) => set({ onionSkin }),
  setStatusText: (statusText) => set({ statusText }),

  openDocument: (doc) =>
    set((s) => ({
      documents: [...s.documents, doc],
      activeDocId: doc.id,
      showHome: false,
      activeFrameIndex: 0,
      statusText: `Opened ${doc.name} (${doc.width}×${doc.height}, ${doc.colorMode})`,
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
                pixels: new Uint8ClampedArray(pixels),
                hdrPixels: d.colorMode === 'RGB/32 HDR' ? rgba8ToFloat32(pixels) : l.hdrPixels,
              }
            : l
        );
        const slicedHistory = d.history.slice(0, d.historyIndex + 1);
        const snap = {
          id: `hist-${Date.now()}`,
          label,
          timestamp: Date.now(),
          width: d.width,
          height: d.height,
          layers: cloneLayersForHistory(nextLayers),
        };
        const history = [...slicedHistory, snap].slice(-30);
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
        const history = [...sliced, snap].slice(-30);
        return { ...d, history, historyIndex: history.length - 1 };
      }),
    })),

  undo: () =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId || d.historyIndex <= 0) return d;
        const nextIdx = d.historyIndex - 1;
        const snap = d.history[nextIdx];
        return {
          ...d,
          width: snap.width,
          height: snap.height,
          layers: cloneLayersForHistory(snap.layers),
          historyIndex: nextIdx,
        };
      }),
    })),

  redo: () =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId || d.historyIndex >= d.history.length - 1) return d;
        const nextIdx = d.historyIndex + 1;
        const snap = d.history[nextIdx];
        return {
          ...d,
          width: snap.width,
          height: snap.height,
          layers: cloneLayersForHistory(snap.layers),
          historyIndex: nextIdx,
        };
      }),
    })),

  jumpHistory: (index) =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId || index < 0 || index >= d.history.length) return d;
        const snap = d.history[index];
        return {
          ...d,
          width: snap.width,
          height: snap.height,
          layers: cloneLayersForHistory(snap.layers),
          historyIndex: index,
        };
      }),
    })),

  setHistoryBrushIndex: (index) =>
    set((s) => ({
      documents: s.documents.map((d) => (d.id === s.activeDocId ? { ...d, historyBrushIndex: index } : d)),
    })),

  setActiveLayerId: (layerId) =>
    set((s) => ({
      documents: s.documents.map((d) => (d.id === s.activeDocId ? { ...d, activeLayerId: layerId } : d)),
    })),

  addNewLayer: (name) => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const layer = createSolidLayer(name || `Layer ${d.layers.length}`, d.width, d.height, 'transparent');
        const nextLayers = [...d.layers, layer];
        return { ...d, layers: nextLayers, activeLayerId: layer.id };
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

  addTextLayer: (text = 'Photoshop Type') => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const layer = createSolidLayer(`Type: ${text.slice(0, 14)}`, d.width, d.height, 'transparent');
        layer.kind = 'text';
        layer.textProps = {
          text,
          fontFamily: 'Segoe UI',
          fontSize: 64,
          color: s.fgColor,
          weight: 600,
          widthAxis: 100,
          slantAxis: 0,
          letterSpacing: 0,
        };
        return { ...d, layers: [...d.layers, layer], activeLayerId: layer.id };
      }),
      rightTab: 'type-glyphs',
      showRightDock: true,
    }));
    get().pushHistory('Add Type Layer');
  },

  addShapeLayer: (shapeType) => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const layer = createSolidLayer(`Shape (${shapeType})`, d.width, d.height, 'transparent');
        layer.kind = 'shape';
        const c = document.createElement('canvas');
        c.width = d.width;
        c.height = d.height;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = s.fgColor;
        const cx = d.width / 2;
        const cy = d.height / 2;
        const w = Math.round(d.width * 0.25);
        const h = Math.round(d.height * 0.25);
        if (shapeType === 'rect') ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
        else if (shapeType === 'ellipse') {
          ctx.beginPath();
          ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = s.fgColor;
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(cx - w / 2, cy);
          ctx.lineTo(cx + w / 2, cy);
          ctx.stroke();
        }
        layer.pixels = ctx.getImageData(0, 0, d.width, d.height).data;
        return { ...d, layers: [...d.layers, layer], activeLayerId: layer.id };
      }),
    }));
    get().pushHistory(`Add ${shapeType} Shape`);
  },

  addLayerMask: () => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        return {
          ...d,
          layers: d.layers.map((l) => {
            if (l.id !== d.activeLayerId) return l;
            const mask = d.selectionMask
              ? new Uint8ClampedArray(d.selectionMask)
              : new Uint8ClampedArray(d.width * d.height).fill(255);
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

  updateActiveTextProps: (patch) =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId
          ? {
              ...d,
              layers: d.layers.map((l) =>
                l.id === d.activeLayerId && l.textProps
                  ? { ...l, textProps: { ...l.textProps, ...patch } }
                  : l
              ),
            }
          : d
      ),
    })),

  setSelectionMask: (selectionMask, selectionBounds) =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId ? { ...d, selectionMask, selectionBounds } : d
      ),
    })),

  convertColorMode: (mode) => {
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const layers = d.layers.map((l) => {
          if (mode === 'RGB/32 HDR') {
            return { ...l, hdrPixels: l.hdrPixels ?? rgba8ToFloat32(l.pixels) };
          }
          if (mode === 'Lab/8') {
            return { ...l, pixels: applyLabChannelShift(l.pixels, 0, 1.0, 1.0) };
          }
          return l;
        });
        return { ...d, colorMode: mode, layers };
      }),
      statusText: `Color Mode switched to ${mode}`,
    }));
    get().pushHistory(`Mode: ${mode}`);
  },

  setHdrExposureEV: (hdrExposureEV) =>
    set((s) => ({
      documents: s.documents.map((d) => (d.id === s.activeDocId ? { ...d, hdrExposureEV } : d)),
    })),

  cropActiveDocument: (x, y, w, h) => {
    if (w < 4 || h < 4) return;
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const cx = Math.max(0, Math.round(x));
        const cy = Math.max(0, Math.round(y));
        const cw = Math.min(d.width - cx, Math.round(w));
        const ch = Math.min(d.height - cy, Math.round(h));
        const layers = d.layers.map((l) => {
          const canvas = document.createElement('canvas');
          canvas.width = d.width;
          canvas.height = d.height;
          canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(l.pixels), l.width, l.height), l.x, l.y);
          const cropped = canvas.getContext('2d')!.getImageData(cx, cy, cw, ch).data;
          return { ...l, x: 0, y: 0, width: cw, height: ch, pixels: cropped, mask: undefined };
        });
        return { ...d, width: cw, height: ch, layers, selectionMask: null, selectionBounds: null };
      }),
    }));
    get().pushHistory('Crop');
  },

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
    get().pushHistory(`Resize ${w}×${h}`);
  },

  addTimelineFrame: () =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const layerStates: Record<string, { visible: boolean; opacity: number; x: number; y: number }> = {};
        for (const l of d.layers) {
          layerStates[l.id] = { visible: l.visible, opacity: l.opacity, x: l.x, y: l.y };
        }
        const frames = [
          ...d.timelineFrames,
          { id: `frame-${Date.now()}`, durationMs: 200, layerStates },
        ];
        return { ...d, timelineFrames: frames };
      }),
    })),

  duplicateTimelineFrame: () =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const cur = d.timelineFrames[s.activeFrameIndex] ?? d.timelineFrames[0];
        if (!cur) return d;
        const copy = {
          id: `frame-${Date.now()}`,
          durationMs: cur.durationMs,
          layerStates: JSON.parse(JSON.stringify(cur.layerStates)),
        };
        const frames = [...d.timelineFrames];
        frames.splice(s.activeFrameIndex + 1, 0, copy);
        return { ...d, timelineFrames: frames };
      }),
    })),

  deleteTimelineFrame: (idx) =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId || d.timelineFrames.length <= 1) return d;
        return { ...d, timelineFrames: d.timelineFrames.filter((_, i) => i !== idx) };
      }),
      activeFrameIndex: Math.max(0, Math.min(idx - 1, get().activeFrameIndex)),
    })),

  updateTimelineFrameDuration: (idx, ms) =>
    set((s) => ({
      documents: s.documents.map((d) =>
        d.id === s.activeDocId
          ? {
              ...d,
              timelineFrames: d.timelineFrames.map((f, i) => (i === idx ? { ...f, durationMs: ms } : f)),
            }
          : d
      ),
    })),

  syncActiveLayerStateToFrame: () =>
    set((s) => ({
      documents: s.documents.map((d) => {
        if (d.id !== s.activeDocId) return d;
        const layerStates: Record<string, { visible: boolean; opacity: number; x: number; y: number }> = {};
        for (const l of d.layers) {
          layerStates[l.id] = { visible: l.visible, opacity: l.opacity, x: l.x, y: l.y };
        }
        return {
          ...d,
          timelineFrames: d.timelineFrames.map((f, i) =>
            i === s.activeFrameIndex ? { ...f, layerStates } : f
          ),
        };
      }),
    })),

  startRecordingAction: (name) =>
    set({ isRecordingAction: true, recordingActionName: name, draftActionSteps: [] }),

  stopRecordingAction: () =>
    set((s) => {
      if (!s.isRecordingAction) return s;
      const newAction: PsAction = {
        id: `act-${Date.now()}`,
        name: s.recordingActionName || `Action ${s.actions.length + 1}`,
        steps: s.draftActionSteps,
      };
      return {
        isRecordingAction: false,
        draftActionSteps: [],
        actions: [...s.actions, newAction],
      };
    }),

  recordStep: (step) =>
    set((s) => (s.isRecordingAction ? { draftActionSteps: [...s.draftActionSteps, step] } : s)),

  deleteAction: (id) => set((s) => ({ actions: s.actions.filter((a) => a.id !== id) })),

  saveCurrentWorkspace: (name) =>
    set((s) => {
      const next: WorkspaceLayout = {
        name,
        showTimeline: s.showTimeline,
        rightTab: s.rightTab,
        showRightDock: s.showRightDock,
      };
      const filtered = s.savedWorkspaces.filter((w) => w.name !== name);
      return { workspaceName: name, savedWorkspaces: [...filtered, next] };
    }),

  applyWorkspace: (name) =>
    set((s) => {
      const found = s.savedWorkspaces.find((w) => w.name === name);
      if (!found) return s;
      return {
        workspaceName: found.name,
        showTimeline: found.showTimeline,
        rightTab: found.rightTab,
        showRightDock: found.showRightDock,
      };
    }),

  setAiConfig: (aiEndpointUrl, aiApiKey) => set({ aiEndpointUrl, aiApiKey }),
  setPlugins: (plugins) => set({ plugins }),
  setRecentFiles: (recentFiles) => set({ recentFiles }),
  setSnapshots: (snapshots) => set({ snapshots }),
  setAssets: (assets) => set({ assets }),
  setAutoSaveMinutes: (autoSaveMinutes) => set({ autoSaveMinutes }),
}));
