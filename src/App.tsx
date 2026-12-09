import React, { useCallback, useEffect } from 'react';
import { Camera, FolderOpen, History, Info, Palette, Play, Type, X } from 'lucide-react';
import { createNewDocument, createSolidLayer } from './engine/documentModel';
import { applyEmboss as runEmboss } from './engine/filtersEngine';
import { applySkinSmoothing as runSkinSmooth } from './engine/inpaintEngine';
import { decodeBufferToDocument, encodeDocumentToBuffer } from './engine/psdCodec';
import type { AdjustmentType } from './engine/layerModel';
import {
  useEditorStore,
  type BottomPanelTab,
  type DrawerPanelTab,
  type MidPanelTab,
  type TopPanelTab,
} from './store/useEditorStore';
import { TitleBar } from './components/TitleBar';
import { ToolPalette } from './components/ToolPalette';
import { OptionsBar } from './components/OptionsBar';
import { CanvasViewport } from './components/CanvasViewport';
import { TopColorPanel } from './components/TopColorPanel';
import { MidDockPanels } from './components/MidDockPanels';
import { LayersPanel } from './components/LayersPanel';
import { ActionsPanel, HistoryPanel, InfoPanel, TypeGlyphsPanel } from './components/RightPanels';
import { HomeScreen } from './components/HomeScreen';
import { NewDocumentModal, type NewDocParams } from './components/NewDocumentModal';
import { CameraRawModal } from './modules/cameraRaw/CameraRawModal';
import { ContentAwareModal } from './modules/inpaint/ContentAwareModal';
import { SkyReplacementModal } from './modules/sky/SkyReplacementModal';
import { NeuralFiltersModal } from './modules/neural/NeuralFiltersModal';
import { SelectionModals } from './modules/selection/SelectionModals';
import { GenerativeFillModal } from './modules/ai/GenerativeFillModal';
import { Studio3DModal } from './modules/studio3d/Studio3DModal';
import { TimelinePanel } from './modules/timeline/TimelinePanel';
import { LutStudioPanel } from './modules/lutStudio/LutStudioPanel';
import { AssetLibraryPanel } from './modules/assets/AssetLibraryPanel';
import { SnapshotPanel } from './modules/history/SnapshotPanel';
import { ExportAsModal } from './modules/exportAs/ExportAsModal';
import { BatchProcessorModal } from './modules/batch/BatchProcessorModal';
import { PluginsModal } from './modules/plugins/PluginsModal';
import { AdjustmentDialog } from './modules/adjustments/AdjustmentDialog';
import { FilterDialog } from './modules/filters/FilterDialog';
import { LiquifyModal } from './modules/filters/LiquifyModal';
import { LayerStyleModal } from './modules/layers/LayerStyleModal';
import { FillDialog, ImageSizeDialog } from './modules/dialogs/SimpleDialogs';
import { SearchDiscoverModal } from './modules/dialogs/SearchDiscoverModal';

const TOP_TABS: Array<{ id: TopPanelTab; label: string }> = [
  { id: 'color', label: 'Color' },
  { id: 'swatches', label: 'Swatches' },
  { id: 'gradients', label: 'Gradients' },
  { id: 'patterns', label: 'Patterns' },
];

const MID_TABS: Array<{ id: MidPanelTab; label: string }> = [
  { id: 'properties', label: 'Properties' },
  { id: 'adjustments', label: 'Adjustments' },
  { id: 'libraries', label: 'Libraries' },
  { id: 'navigator', label: 'Navigator' },
  { id: 'brush-settings', label: 'Brushes' },
];

const BOTTOM_TABS: Array<{ id: BottomPanelTab; label: string }> = [
  { id: 'layers', label: 'Layers' },
  { id: 'channels', label: 'Channels' },
  { id: 'paths', label: 'Paths' },
];

const DRAWER_ICONS: Array<{ id: Exclude<DrawerPanelTab, null>; label: string; icon: React.ReactNode }> = [
  { id: 'history', label: 'History', icon: <History size={14} /> },
  { id: 'actions', label: 'Actions', icon: <Play size={14} /> },
  { id: 'type-glyphs', label: 'Character & Glyphs', icon: <Type size={14} /> },
  { id: 'info', label: 'Info Readout', icon: <Info size={14} /> },
  { id: 'luts', label: '3D LUTs', icon: <Palette size={14} /> },
  { id: 'assets', label: 'Assets', icon: <FolderOpen size={14} /> },
  { id: 'snapshots', label: 'Snapshots', icon: <Camera size={14} /> },
];

function triggerBrowserFilePicker(accept: string): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = true;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}

function downloadBufferBrowser(filename: string, buffer: ArrayBuffer) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buffer]));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export const App: React.FC = () => {
  const doc = useEditorStore((s) => s.getActiveDoc());
  const activeLayer = doc?.layers.find((l) => l.id === doc.activeLayerId) ?? null;

  const showHome = useEditorStore((s) => s.showHome);
  const setShowHome = useEditorStore((s) => s.setShowHome);
  const activeModal = useEditorStore((s) => s.activeModal);
  const setActiveModal = useEditorStore((s) => s.setActiveModal);
  const pendingAdjustment = useEditorStore((s) => s.pendingAdjustment);
  const pendingFilter = useEditorStore((s) => s.pendingFilter);

  const topTab = useEditorStore((s) => s.topTab);
  const setTopTab = useEditorStore((s) => s.setTopTab);
  const midTab = useEditorStore((s) => s.midTab);
  const setMidTab = useEditorStore((s) => s.setMidTab);
  const bottomTab = useEditorStore((s) => s.bottomTab);
  const setBottomTab = useEditorStore((s) => s.setBottomTab);
  const drawerTab = useEditorStore((s) => s.drawerTab);
  const setDrawerTab = useEditorStore((s) => s.setDrawerTab);
  const showRightDock = useEditorStore((s) => s.showRightDock);
  const showTimeline = useEditorStore((s) => s.showTimeline);
  const statusText = useEditorStore((s) => s.statusText);
  const setStatusText = useEditorStore((s) => s.setStatusText);

  const openDocument = useEditorStore((s) => s.openDocument);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const commitLayerPixels = useEditorStore((s) => s.commitLayerPixels);
  const addNewLayer = useEditorStore((s) => s.addNewLayer);
  const addRasterLayerWithPixels = useEditorStore((s) => s.addRasterLayerWithPixels);
  const addTextLayerAt = useEditorStore((s) => s.addTextLayerAt);
  const rasterizeActiveLayer = useEditorStore((s) => s.rasterizeActiveLayer);
  const addLayerMask = useEditorStore((s) => s.addLayerMask);
  const duplicateActiveLayer = useEditorStore((s) => s.duplicateActiveLayer);
  const deleteActiveLayer = useEditorStore((s) => s.deleteActiveLayer);
  const mergeDownActiveLayer = useEditorStore((s) => s.mergeDownActiveLayer);
  const flattenDocument = useEditorStore((s) => s.flattenDocument);
  const updateLayerEffects = useEditorStore((s) => s.updateLayerEffects);
  const setSelectionMask = useEditorStore((s) => s.setSelectionMask);
  const selectAll = useEditorStore((s) => s.selectAll);
  const selectSubject = useEditorStore((s) => s.selectSubject);
  const removeBackground = useEditorStore((s) => s.removeBackground);
  const modifySelection = useEditorStore((s) => s.modifySelection);
  const clearSelectedPixels = useEditorStore((s) => s.clearSelectedPixels);
  const fillSelectionOrLayer = useEditorStore((s) => s.fillSelectionOrLayer);
  const copySelectionOrLayer = useEditorStore((s) => s.copySelectionOrLayer);
  const pasteClipboard = useEditorStore((s) => s.pasteClipboard);
  const layerViaCopy = useEditorStore((s) => s.layerViaCopy);
  const quickInvert = useEditorStore((s) => s.quickInvertActiveLayer);
  const quickDesat = useEditorStore((s) => s.quickDesaturateActiveLayer);
  const beginFreeTransform = useEditorStore((s) => s.beginFreeTransform);
  const commitFreeTransform = useEditorStore((s) => s.commitFreeTransform);
  const cancelFreeTransform = useEditorStore((s) => s.cancelFreeTransform);
  const commitCropDraft = useEditorStore((s) => s.commitCropDraft);
  const cancelCropDraft = useEditorStore((s) => s.cancelCropDraft);
  const convertColorMode = useEditorStore((s) => s.convertColorMode);
  const resizeActiveDocument = useEditorStore((s) => s.resizeActiveDocument);
  const openAdjustmentDialog = useEditorStore((s) => s.openAdjustmentDialog);
  const openFilterDialog = useEditorStore((s) => s.openFilterDialog);
  const zoom = useEditorStore((s) => s.zoom);
  const setZoom = useEditorStore((s) => s.setZoom);
  const setPan = useEditorStore((s) => s.setPan);
  const setRecentFiles = useEditorStore((s) => s.setRecentFiles);
  const setSnapshots = useEditorStore((s) => s.setSnapshots);
  const autoSaveMinutes = useEditorStore((s) => s.autoSaveMinutes);
  const actions = useEditorStore((s) => s.actions);
  const recordStep = useEditorStore((s) => s.recordStep);

  useEffect(() => {
    window.desktopAPI?.getRecentFiles().then(setRecentFiles);
  }, [setRecentFiles]);

  const openLocalPaths = useCallback(
    async (paths: string[]) => {
      if (!window.desktopAPI || paths.length === 0) return;
      for (const p of paths) {
        const buf = await window.desktopAPI.readBuffer(p);
        const name = p.split(/[/\\]/).pop() || 'Image';
        openDocument(await decodeBufferToDocument(buf, name, p));
        setRecentFiles(await window.desktopAPI.addRecentFile(p));
      }
    },
    [openDocument, setRecentFiles]
  );

  const takeSnapshot = useCallback(async () => {
    if (!window.desktopAPI || !doc) return;
    const psdBuf = await encodeDocumentToBuffer(doc, 'psd');
    setSnapshots(await window.desktopAPI.saveSnapshot(doc.name, psdBuf));
    setStatusText(`Saved local PSD snapshot for ${doc.name}`);
  }, [doc, setSnapshots, setStatusText]);

  useEffect(() => {
    if (autoSaveMinutes <= 0 || !doc) return;
    const id = setInterval(() => { void takeSnapshot(); }, autoSaveMinutes * 60 * 1000);
    return () => clearInterval(id);
  }, [autoSaveMinutes, doc, takeSnapshot]);

  const handleAction = useCallback(
    async (actionId: string) => {
      if (actionId.startsWith('adjlayer:')) {
        useEditorStore.getState().addAdjustmentLayer(actionId.slice('adjlayer:'.length) as AdjustmentType);
        return;
      }
      switch (actionId) {
        case 'file:new': setActiveModal('new-doc'); break;
        case 'file:open': {
          if (window.desktopAPI) {
            const paths = await window.desktopAPI.openFiles();
            if (paths) await openLocalPaths(paths);
          } else {
            const files = await triggerBrowserFilePicker('.psd,.psb,.png,.jpg,.jpeg,.webp,.svg');
            for (const f of files) {
              openDocument(await decodeBufferToDocument(await f.arrayBuffer(), f.name, null));
            }
          }
          break;
        }
        case 'file:save-psd': {
          if (!doc) break;
          const buf = await encodeDocumentToBuffer(doc, 'psd');
          if (window.desktopAPI) {
            const target = doc.filePath ?? (await window.desktopAPI.saveFile(`${doc.name.replace(/\.[^.]+$/, '')}.psd`));
            if (target) {
              await window.desktopAPI.writeBuffer(target, buf);
              setStatusText(`Saved ${target}`);
            }
          } else {
            downloadBufferBrowser(`${doc.name.replace(/\.[^.]+$/, '')}.psd`, buf);
          }
          break;
        }
        case 'file:save-as': {
          if (!doc) break;
          if (window.desktopAPI) {
            const target = await window.desktopAPI.saveFile(`${doc.name.replace(/\.[^.]+$/, '')}.psd`);
            if (target) {
              const ext = target.split('.').pop()?.toLowerCase();
              const fmt = ext === 'png' || ext === 'jpg' || ext === 'webp' ? ext : 'psd';
              await window.desktopAPI.writeBuffer(target, await encodeDocumentToBuffer(doc, fmt));
              setStatusText(`Saved ${target}`);
            }
          } else {
            downloadBufferBrowser(`${doc.name.replace(/\.[^.]+$/, '')}.png`, await encodeDocumentToBuffer(doc, 'png'));
          }
          break;
        }
        case 'file:export-as': setActiveModal('export-as'); break;
        case 'file:batch': setActiveModal('batch'); break;
        case 'file:snapshot': await takeSnapshot(); break;
        case 'edit:undo': undo(); break;
        case 'edit:redo': redo(); break;
        case 'edit:copy': copySelectionOrLayer(); break;
        case 'edit:paste': pasteClipboard(); break;
        case 'edit:clear': clearSelectedPixels(); break;
        case 'edit:fill': setActiveModal('fill-dialog'); break;
        case 'edit:content-aware': setActiveModal('content-aware-fill'); break;
        case 'edit:generative-fill': setActiveModal('generative-fill'); break;
        case 'edit:transform': beginFreeTransform(); break;
        case 'edit:sky-replacement': setActiveModal('sky-replacement'); break;
        case 'mode:rgb8': convertColorMode('RGB/8'); break;
        case 'mode:rgb16': convertColorMode('RGB/16'); break;
        case 'mode:rgb32': convertColorMode('RGB/32 HDR'); break;
        case 'mode:lab': convertColorMode('Lab/8'); break;
        case 'adj:brightness-contrast': openAdjustmentDialog('brightness-contrast'); break;
        case 'adj:levels': openAdjustmentDialog('levels'); break;
        case 'adj:curves': openAdjustmentDialog('curves'); break;
        case 'adj:hue-saturation': openAdjustmentDialog('hue-saturation'); break;
        case 'adj:color-balance': openAdjustmentDialog('color-balance'); break;
        case 'adj:threshold': openAdjustmentDialog('threshold'); break;
        case 'adj:posterize': openAdjustmentDialog('posterize'); break;
        case 'adj:invert': quickInvert(); break;
        case 'adj:desaturate': quickDesat(); break;
        case 'image:size': setActiveModal('image-size'); break;
        case 'layer:new': addNewLayer(); break;
        case 'layer:duplicate': duplicateActiveLayer(); break;
        case 'layer:via-copy': layerViaCopy(); break;
        case 'layer:delete': deleteActiveLayer(); break;
        case 'layer:fx': setActiveModal('layer-style'); break;
        case 'layer:mask': addLayerMask(); break;
        case 'layer:dodge-burn': {
          if (!doc) break;
          const db = createSolidLayer('Dodge & Burn (50% Gray)', doc.width, doc.height, [128, 128, 128, 255]);
          db.blendMode = 'soft-light';
          addRasterLayerWithPixels(db.name, db.pixels);
          break;
        }
        case 'layer:merge-down': mergeDownActiveLayer(); break;
        case 'layer:new-group': useEditorStore.getState().addGroup(); break;
        case 'layer:group': useEditorStore.getState().groupActiveLayer(); break;
        case 'layer:ungroup': useEditorStore.getState().ungroupActiveGroup(); break;
        case 'layer:merge-group': useEditorStore.getState().mergeGroupActive(); break;
        case 'layer:clip': useEditorStore.getState().toggleClippingMask(); break;
        case 'layer:smart-object': useEditorStore.getState().convertToSmartObject(); break;
        case 'layer:rasterize': rasterizeActiveLayer(); break;
        case 'layer:forward': useEditorStore.getState().stepActiveLayer('up'); break;
        case 'layer:backward': useEditorStore.getState().stepActiveLayer('down'); break;
        case 'layer:vector-mask': useEditorStore.getState().addVectorMaskFromActivePath(); break;
        case 'layer:vector-mask-toggle': useEditorStore.getState().toggleVectorMask(); break;
        case 'layer:flatten': flattenDocument(); break;
        case 'type:add': if (doc) addTextLayerAt('Photoshop Type', doc.width * 0.25, doc.height * 0.4); break;
        case 'type:rasterize': rasterizeActiveLayer(); break;
        case 'select:all': selectAll(); break;
        case 'select:deselect': setSelectionMask(null, null); break;
        case 'select:inverse': modifySelection('invert'); break;
        case 'select:subject': selectSubject(); break;
        case 'quick:remove-bg': removeBackground(); break;
        case 'select:feather': modifySelection('feather', 4); break;
        case 'select:expand': modifySelection('expand', 4); break;
        case 'select:contract': modifySelection('contract', 4); break;
        case 'select:color-range': setActiveModal('color-range'); break;
        case 'select:focus-area': setActiveModal('focus-area'); break;
        case 'select:refine': setActiveModal('select-and-mask'); break;
        case 'filter:camera-raw': setActiveModal('camera-raw'); break;
        case 'filter:liquify': setActiveModal('liquify'); break;
        case 'filter:neural': setActiveModal('neural-filters'); break;
        case 'flt:gaussian-blur': openFilterDialog('gaussian-blur'); break;
        case 'flt:motion-blur': openFilterDialog('motion-blur'); break;
        case 'flt:unsharp-mask': openFilterDialog('unsharp-mask'); break;
        case 'flt:high-pass': openFilterDialog('high-pass'); break;
        case 'flt:add-noise': openFilterDialog('add-noise'); break;
        case 'flt:emboss':
          if (doc && activeLayer) commitLayerPixels('Emboss', new Uint8ClampedArray(runEmboss(activeLayer.pixels, activeLayer.width, activeLayer.height, doc.selectionMask)));
          break;
        case '3d:studio': setActiveModal('studio-3d'); break;
        case 'view:zoom-in': setZoom(zoom * 1.25); break;
        case 'view:zoom-out': setZoom(zoom * 0.8); break;
        case 'view:zoom-100': setZoom(1); setPan(0, 0); break;
        case 'view:fit': setZoom(0.72); setPan(0, 0); break;
        case 'window:plugins': setActiveModal('plugins'); break;
        case 'window:type': setDrawerTab('type-glyphs'); break;
        case 'help:search': setActiveModal('search'); break;
        default:
          if (actionId.startsWith('top:')) setTopTab(actionId.slice(4) as TopPanelTab);
          else if (actionId.startsWith('mid:')) setMidTab(actionId.slice(4) as MidPanelTab);
          else if (actionId.startsWith('bottom:')) setBottomTab(actionId.slice(7) as BottomPanelTab);
          else if (actionId.startsWith('drawer:')) setDrawerTab(actionId.slice(7) as Exclude<DrawerPanelTab, null>);
          break;
      }
    },
    [
      activeLayer,
      addLayerMask,
      addNewLayer,
      addRasterLayerWithPixels,
      addTextLayerAt,
      beginFreeTransform,
      clearSelectedPixels,
      commitLayerPixels,
      convertColorMode,
      copySelectionOrLayer,
      deleteActiveLayer,
      doc,
      duplicateActiveLayer,
      flattenDocument,
      layerViaCopy,
      mergeDownActiveLayer,
      modifySelection,
      openAdjustmentDialog,
      openDocument,
      openFilterDialog,
      openLocalPaths,
      pasteClipboard,
      quickDesat,
      quickInvert,
      rasterizeActiveLayer,
      redo,
      removeBackground,
      selectAll,
      selectSubject,
      setActiveModal,
      setBottomTab,
      setDrawerTab,
      setMidTab,
      setPan,
      setSelectionMask,
      setStatusText,
      setTopTab,
      setZoom,
      takeSnapshot,
      undo,
      zoom,
    ]
  );

  // Photoshop Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const s = useEditorStore.getState();

      if (e.key === 'Enter') {
        if (s.isFreeTransforming) { commitFreeTransform(); return; }
        if (s.cropDraft) { commitCropDraft(); return; }
      }
      if (e.key === 'Escape') {
        if (s.isFreeTransforming) { cancelFreeTransform(); return; }
        if (s.cropDraft) { cancelCropDraft(); return; }
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && s.getActiveDoc()?.selectionMask) {
        e.preventDefault();
        clearSelectedPixels();
        return;
      }

      if (e.ctrlKey) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
        else if (k === 'z' && e.shiftKey) { e.preventDefault(); redo(); }
        else if (k === 'f') { e.preventDefault(); setActiveModal('search'); }
        else if (k === 'a' && !e.shiftKey) { e.preventDefault(); selectAll(); }
        else if (k === 'a' && e.shiftKey) { e.preventDefault(); setActiveModal('camera-raw'); }
        else if (k === 'd') { e.preventDefault(); setSelectionMask(null, null); }
        else if (k === 'i' && e.shiftKey) { e.preventDefault(); modifySelection('invert'); }
        else if (k === 'i' && e.altKey) { e.preventDefault(); setActiveModal('image-size'); }
        else if (k === 'i' && !e.shiftKey) { e.preventDefault(); quickInvert(); }
        else if (k === 'u' && e.shiftKey) { e.preventDefault(); quickDesat(); }
        else if (k === 'u') { e.preventDefault(); openAdjustmentDialog('hue-saturation'); }
        else if (k === 'l') { e.preventDefault(); openAdjustmentDialog('levels'); }
        else if (k === 'm') { e.preventDefault(); openAdjustmentDialog('curves'); }
        else if (k === 'b') { e.preventDefault(); openAdjustmentDialog('color-balance'); }
        else if (k === 'c') { e.preventDefault(); copySelectionOrLayer(); }
        else if (k === 'v') { e.preventDefault(); pasteClipboard(); }
        else if (k === 'j') { e.preventDefault(); layerViaCopy(); }
        else if (k === 'g' && e.altKey) { e.preventDefault(); s.toggleClippingMask(); }
        else if (k === 'g' && e.shiftKey) { e.preventDefault(); s.ungroupActiveGroup(); }
        else if (k === 'g') { e.preventDefault(); s.groupActiveLayer(); }
        else if (k === 'e') { e.preventDefault(); mergeDownActiveLayer(); }
        else if (e.key === ']') { e.preventDefault(); s.stepActiveLayer('up'); }
        else if (e.key === '[') { e.preventDefault(); s.stepActiveLayer('down'); }
        else if (k === 't') { e.preventDefault(); beginFreeTransform(); }
        else if (k === 'r') { e.preventDefault(); s.setShowRulers(!s.showRulers); }
        else if (k === 'x' && e.shiftKey) { e.preventDefault(); setActiveModal('liquify'); }
        return;
      }

      if (e.shiftKey && e.key === 'F5') { e.preventDefault(); setActiveModal('fill-dialog'); return; }

      if (!e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'v') s.setActiveTool('move');
        else if (k === 'm') s.setActiveTool(e.shiftKey ? 'marquee-ellipse' : 'marquee-rect');
        else if (k === 'l') s.setActiveTool('lasso');
        else if (k === 'w') s.setActiveTool(e.shiftKey ? 'wand' : 'object-select');
        else if (k === 'c') s.setActiveTool('crop');
        else if (k === 'i') s.setActiveTool('eyedropper');
        else if (k === 'j') s.setActiveTool('spot-healing');
        else if (k === 'b') s.setActiveTool(e.shiftKey ? 'mixer-brush' : 'brush');
        else if (k === 's') s.setActiveTool('clone');
        else if (k === 'y') s.setActiveTool(e.shiftKey ? 'art-history-brush' : 'history-brush');
        else if (k === 'e') s.setActiveTool('eraser');
        else if (k === 'g') s.setActiveTool(e.shiftKey ? 'bucket' : 'gradient');
        else if (k === 'o') s.setActiveTool('dodge');
        else if (k === 'p') s.setActiveTool('pen');
        else if (k === 't') s.setActiveTool('text');
        else if (k === 'u') s.setActiveTool('shape');
        else if (k === 'h') s.setActiveTool('hand');
        else if (k === 'z') s.setActiveTool('zoom');
        else if (k === 'q') s.toggleQuickMask();
        else if (k === 'x') s.swapColors();
        else if (k === 'd') s.resetColors();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    beginFreeTransform,
    cancelCropDraft,
    cancelFreeTransform,
    clearSelectedPixels,
    commitCropDraft,
    commitFreeTransform,
    copySelectionOrLayer,
    layerViaCopy,
    modifySelection,
    openAdjustmentDialog,
    pasteClipboard,
    quickDesat,
    quickInvert,
    redo,
    selectAll,
    setActiveModal,
    setSelectionMask,
    undo,
  ]);

  const handlePlayAction = (actionId: string) => {
    const act = actions.find((a) => a.id === actionId);
    if (!act || !activeLayer) return;
    let cur = new Uint8ClampedArray(activeLayer.pixels);
    for (const step of act.steps) {
      if (step.label.includes('Desaturate')) {
        for (let p = 0; p < cur.length; p += 4) {
          const g = Math.round(0.299 * cur[p] + 0.587 * cur[p + 1] + 0.114 * cur[p + 2]);
          cur[p] = g; cur[p + 1] = g; cur[p + 2] = g;
        }
      } else if (step.label.includes('Contrast')) {
        for (let p = 0; p < cur.length; p += 4) {
          for (let c = 0; c < 3; c++) cur[p + c] = Math.max(0, Math.min(255, Math.round((cur[p + c] - 128) * 1.35 + 128)));
        }
      } else if (step.label.includes('Skin')) {
        cur = new Uint8ClampedArray(runSkinSmooth(cur, activeLayer.width, activeLayer.height, 0.55));
      }
    }
    commitLayerPixels(`Action: ${act.name}`, cur);
    setStatusText(`Played Action "${act.name}"`);
  };

  const handleCreateNewDoc = (params: NewDocParams) => {
    setActiveModal(null);
    openDocument(createNewDocument(params.name, params.width, params.height, params.dpi, params.background, params.colorMode));
  };

  return (
    <div className="ps-app-shell">
      <TitleBar onAction={handleAction} />
      <OptionsBar />

      <div className="ps-workspace">
        <ToolPalette />

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, position: 'relative' }}>
          <CanvasViewport />
          {showTimeline && <TimelinePanel />}
        </div>

        {/* Photoshop 2026 3-Tier Right Dock */}
        <div className="ps-right-dock">
          <div className="ps-dock-rail">
            {DRAWER_ICONS.map((d) => (
              <button key={d.id} className={`ps-rail-btn ${drawerTab === d.id ? 'active' : ''}`} onClick={() => setDrawerTab(d.id)} title={d.label}>
                {d.icon}
              </button>
            ))}
          </div>

          {drawerTab && (
            <div className="ps-dock-columns" style={{ width: 255, borderRight: '1px solid var(--ps-border)' }}>
              <div className="ps-panel-tabs" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 600, paddingLeft: 4 }}>
                  {DRAWER_ICONS.find((d) => d.id === drawerTab)?.label}
                </span>
                <button className="ps-icon-btn" onClick={() => setDrawerTab(null)}><X size={12} /></button>
              </div>
              <div className="ps-panel-body">
                {drawerTab === 'history' && <HistoryPanel />}
                {drawerTab === 'actions' && <ActionsPanel onPlayAction={handlePlayAction} />}
                {drawerTab === 'type-glyphs' && <TypeGlyphsPanel />}
                {drawerTab === 'info' && <InfoPanel />}
                {drawerTab === 'luts' && <LutStudioPanel />}
                {drawerTab === 'assets' && <AssetLibraryPanel />}
                {drawerTab === 'snapshots' && <SnapshotPanel onTakeSnapshot={takeSnapshot} onRestoreSnapshot={(p) => openLocalPaths([p])} />}
              </div>
            </div>
          )}

          {showRightDock && (
            <div className="ps-dock-columns">
              {/* Tier 1: Color | Swatches | Gradients | Patterns */}
              <div className="ps-panel-group" style={{ height: 158, flexShrink: 0 }}>
                <div className="ps-panel-tabs">
                  {TOP_TABS.map((t) => (
                    <button key={t.id} className={`ps-panel-tab ${topTab === t.id ? 'active' : ''}`} onClick={() => setTopTab(t.id)}>
                      {t.label}
                    </button>
                  ))}
                </div>
                <div className="ps-panel-body">
                  <TopColorPanel />
                </div>
              </div>

              {/* Tier 2: Properties | Adjustments | Libraries | Navigator | Brushes */}
              <div className="ps-panel-group" style={{ flex: 1, minHeight: 170 }}>
                <div className="ps-panel-tabs">
                  {MID_TABS.map((t) => (
                    <button key={t.id} className={`ps-panel-tab ${midTab === t.id ? 'active' : ''}`} onClick={() => setMidTab(t.id)}>
                      {t.label}
                    </button>
                  ))}
                </div>
                <div className="ps-panel-body">
                  <MidDockPanels />
                </div>
              </div>

              {/* Tier 3: Layers | Channels | Paths */}
              <div className="ps-panel-group" style={{ flex: 1, minHeight: 165 }}>
                <div className="ps-panel-tabs">
                  {BOTTOM_TABS.map((t) => (
                    <button key={t.id} className={`ps-panel-tab ${bottomTab === t.id ? 'active' : ''}`} onClick={() => setBottomTab(t.id)}>
                      {t.label}
                    </button>
                  ))}
                </div>
                <div className="ps-panel-body">
                  <LayersPanel />
                </div>
              </div>
            </div>
          )}
        </div>

        {showHome && (
          <HomeScreen
            onNewDoc={() => setActiveModal('new-doc')}
            onOpenFiles={() => handleAction('file:open')}
            onOpenRecent={(p) => openLocalPaths([p])}
            onOpenBatch={() => setActiveModal('batch')}
            onEnterEditor={() => setShowHome(false)}
          />
        )}
      </div>

      <footer className="ps-statusbar">
        <span>{statusText}</span>
        <span>{doc ? `${doc.name} • ${doc.width}×${doc.height}px • ${doc.colorMode}` : 'No document open'}</span>
      </footer>

      {activeModal === 'new-doc' && <NewDocumentModal onClose={() => setActiveModal(null)} onCreate={handleCreateNewDoc} />}

      {activeModal === 'camera-raw' && activeLayer && (
        <CameraRawModal
          pixels={activeLayer.pixels}
          width={activeLayer.width}
          height={activeLayer.height}
          onClose={() => setActiveModal(null)}
          onApply={(out) => {
            commitLayerPixels('Camera Raw Filter', out);
            recordStep({ type: 'filter', label: 'Camera Raw' });
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'adjust-dialog' && doc && activeLayer && (
        <AdjustmentDialog
          kind={pendingAdjustment}
          pixels={activeLayer.pixels}
          width={activeLayer.width}
          height={activeLayer.height}
          selectionMask={doc.selectionMask}
          onClose={() => setActiveModal(null)}
          onApply={(label, out) => {
            commitLayerPixels(label, out);
            recordStep({ type: 'adjustment', label });
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'filter-dialog' && doc && activeLayer && (
        <FilterDialog
          kind={pendingFilter}
          pixels={activeLayer.pixels}
          width={activeLayer.width}
          height={activeLayer.height}
          selectionMask={doc.selectionMask}
          onClose={() => setActiveModal(null)}
          onApply={(label, out) => {
            commitLayerPixels(label, out);
            recordStep({ type: 'filter', label });
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'liquify' && activeLayer && (
        <LiquifyModal
          pixels={activeLayer.pixels}
          width={activeLayer.width}
          height={activeLayer.height}
          onClose={() => setActiveModal(null)}
          onApply={(out) => {
            commitLayerPixels('Liquify', out);
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'layer-style' && activeLayer && (
        <LayerStyleModal
          initial={activeLayer.effects}
          onClose={() => setActiveModal(null)}
          onApply={(fx) => {
            updateLayerEffects(activeLayer.id, fx);
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'fill-dialog' && (
        <FillDialog
          onClose={() => setActiveModal(null)}
          onFill={(kind) => {
            setActiveModal(null);
            if (kind === 'content-aware') setActiveModal('content-aware-fill');
            else fillSelectionOrLayer(kind);
          }}
        />
      )}

      {activeModal === 'image-size' && doc && (
        <ImageSizeDialog
          width={doc.width}
          height={doc.height}
          onClose={() => setActiveModal(null)}
          onApply={(w, h) => {
            resizeActiveDocument(w, h);
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'search' && (
        <SearchDiscoverModal
          onClose={() => setActiveModal(null)}
          onSelectAction={(id) => { void handleAction(id); }}
        />
      )}

      {activeModal === 'content-aware-fill' && doc && activeLayer && (
        <ContentAwareModal
          pixels={activeLayer.pixels}
          width={activeLayer.width}
          height={activeLayer.height}
          selectionMask={doc.selectionMask ?? new Uint8ClampedArray(doc.width * doc.height).fill(255)}
          onClose={() => setActiveModal(null)}
          onApply={(out) => {
            commitLayerPixels('Content-Aware Fill', out);
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'sky-replacement' && activeLayer && (
        <SkyReplacementModal
          pixels={activeLayer.pixels}
          width={activeLayer.width}
          height={activeLayer.height}
          onClose={() => setActiveModal(null)}
          onApply={(out) => {
            commitLayerPixels('Sky Replacement', out);
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'neural-filters' && activeLayer && (
        <NeuralFiltersModal
          pixels={activeLayer.pixels}
          width={activeLayer.width}
          height={activeLayer.height}
          onClose={() => setActiveModal(null)}
          onApply={(out) => {
            commitLayerPixels('Neural Filters', out);
            recordStep({ type: 'filter', label: 'Skin Smoothing' });
            setActiveModal(null);
          }}
        />
      )}

      {(activeModal === 'color-range' || activeModal === 'focus-area' || activeModal === 'select-and-mask') && doc && activeLayer && (
        <SelectionModals
          mode={activeModal}
          pixels={activeLayer.pixels}
          width={activeLayer.width}
          height={activeLayer.height}
          existingMask={doc.selectionMask}
          onClose={() => setActiveModal(null)}
          onApply={(mask, bounds) => {
            setSelectionMask(mask, bounds);
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'generative-fill' && doc && activeLayer && (
        <GenerativeFillModal
          pixels={activeLayer.pixels}
          width={activeLayer.width}
          height={activeLayer.height}
          selectionMask={doc.selectionMask}
          onClose={() => setActiveModal(null)}
          onApply={(label, out) => {
            addRasterLayerWithPixels(label, out);
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'studio-3d' && activeLayer && (
        <Studio3DModal
          activeLayerPixels={activeLayer.pixels}
          width={activeLayer.width}
          height={activeLayer.height}
          onClose={() => setActiveModal(null)}
          onRenderToLayer={(name, out) => {
            addRasterLayerWithPixels(name, out);
            setActiveModal(null);
          }}
        />
      )}

      {activeModal === 'export-as' && doc && <ExportAsModal doc={doc} onClose={() => setActiveModal(null)} />}
      {activeModal === 'batch' && <BatchProcessorModal onClose={() => setActiveModal(null)} />}

      {activeModal === 'plugins' && activeLayer && (
        <PluginsModal
          pixels={activeLayer.pixels}
          width={activeLayer.width}
          height={activeLayer.height}
          onClose={() => setActiveModal(null)}
          onApplyPixels={(label, out) => commitLayerPixels(label, out)}
          onAddLayer={(name, out) => addRasterLayerWithPixels(name, out)}
        />
      )}
    </div>
  );
};
export default App;
