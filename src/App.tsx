import React, { useCallback, useEffect } from 'react';
import {
  Brush,
  FolderOpen,
  History,
  Layers,
  Palette,
  Play,
  Type,
  X,
} from 'lucide-react';
import { createNewDocument, createSolidLayer } from './engine/documentModel';
import { applySkinSmoothing } from './engine/inpaintEngine';
import { decodeBufferToDocument, encodeDocumentToBuffer } from './engine/psdCodec';
import { useEditorStore, type RightPanelTab } from './store/useEditorStore';
import { TitleBar } from './components/TitleBar';
import { ToolPalette } from './components/ToolPalette';
import { OptionsBar } from './components/OptionsBar';
import { CanvasViewport } from './components/CanvasViewport';
import { LayersPanel } from './components/LayersPanel';
import { ActionsPanel, BrushSettingsPanel, HistoryPanel, TypeGlyphsPanel } from './components/RightPanels';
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

const RAIL_TABS: Array<{ id: RightPanelTab; label: string; icon: React.ReactNode }> = [
  { id: 'layers', label: 'Layers', icon: <Layers size={15} /> },
  { id: 'brush-settings', label: 'Brush Settings', icon: <Brush size={15} /> },
  { id: 'type-glyphs', label: 'Type & Glyphs', icon: <Type size={15} /> },
  { id: 'history', label: 'History', icon: <History size={15} /> },
  { id: 'actions', label: 'Actions', icon: <Play size={15} /> },
  { id: 'luts', label: '3D LUTs', icon: <Palette size={15} /> },
  { id: 'assets', label: 'Assets', icon: <FolderOpen size={15} /> },
  { id: 'snapshots', label: 'Snapshots', icon: <History size={15} /> },
];

export const App: React.FC = () => {
  const doc = useEditorStore((s) => s.getActiveDoc());
  const activeLayer = doc?.layers.find((l) => l.id === doc.activeLayerId) ?? null;

  const showHome = useEditorStore((s) => s.showHome);
  const setShowHome = useEditorStore((s) => s.setShowHome);
  const activeModal = useEditorStore((s) => s.activeModal);
  const setActiveModal = useEditorStore((s) => s.setActiveModal);
  const rightTab = useEditorStore((s) => s.rightTab);
  const setRightTab = useEditorStore((s) => s.setRightTab);
  const showRightDock = useEditorStore((s) => s.showRightDock);
  const setShowRightDock = useEditorStore((s) => s.setShowRightDock);
  const showTimeline = useEditorStore((s) => s.showTimeline);
  const statusText = useEditorStore((s) => s.statusText);
  const setStatusText = useEditorStore((s) => s.setStatusText);

  const openDocument = useEditorStore((s) => s.openDocument);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const commitLayerPixels = useEditorStore((s) => s.commitLayerPixels);
  const addNewLayer = useEditorStore((s) => s.addNewLayer);
  const addRasterLayerWithPixels = useEditorStore((s) => s.addRasterLayerWithPixels);
  const addLayerMask = useEditorStore((s) => s.addLayerMask);
  const duplicateActiveLayer = useEditorStore((s) => s.duplicateActiveLayer);
  const mergeDownActiveLayer = useEditorStore((s) => s.mergeDownActiveLayer);
  const flattenDocument = useEditorStore((s) => s.flattenDocument);
  const setSelectionMask = useEditorStore((s) => s.setSelectionMask);
  const convertColorMode = useEditorStore((s) => s.convertColorMode);
  const resizeActiveDocument = useEditorStore((s) => s.resizeActiveDocument);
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
        const loaded = await decodeBufferToDocument(buf, name, p);
        openDocument(loaded);
        setRecentFiles(await window.desktopAPI.addRecentFile(p));
      }
    },
    [openDocument, setRecentFiles]
  );

  const takeSnapshot = useCallback(async () => {
    if (!window.desktopAPI || !doc) return;
    const psdBuf = await encodeDocumentToBuffer(doc, 'psd');
    const next = await window.desktopAPI.saveSnapshot(doc.name, psdBuf);
    setSnapshots(next);
    setStatusText(`Saved local PSD snapshot for ${doc.name}`);
  }, [doc, setSnapshots, setStatusText]);

  useEffect(() => {
    if (autoSaveMinutes <= 0 || !doc) return;
    const id = setInterval(() => {
      void takeSnapshot();
    }, autoSaveMinutes * 60 * 1000);
    return () => clearInterval(id);
  }, [autoSaveMinutes, doc, takeSnapshot]);

  const handleAction = useCallback(
    async (actionId: string) => {
      switch (actionId) {
        case 'file:new':
          setActiveModal('new-doc');
          break;
        case 'file:open': {
          const paths = await window.desktopAPI?.openFiles();
          if (paths) await openLocalPaths(paths);
          break;
        }
        case 'file:save-psd': {
          if (!doc || !window.desktopAPI) break;
          const target = doc.filePath ?? (await window.desktopAPI.saveFile(`${doc.name.replace(/\.[^.]+$/, '')}.psd`));
          if (target) {
            const buf = await encodeDocumentToBuffer(doc, 'psd');
            await window.desktopAPI.writeBuffer(target, buf);
            setStatusText(`Saved ${target}`);
          }
          break;
        }
        case 'file:save-as': {
          if (!doc || !window.desktopAPI) break;
          const target = await window.desktopAPI.saveFile(`${doc.name.replace(/\.[^.]+$/, '')}.psd`);
          if (target) {
            const ext = target.split('.').pop()?.toLowerCase();
            const fmt = ext === 'png' || ext === 'jpg' || ext === 'webp' ? ext : 'psd';
            const buf = await encodeDocumentToBuffer(doc, fmt);
            await window.desktopAPI.writeBuffer(target, buf);
            setStatusText(`Saved ${target}`);
          }
          break;
        }
        case 'file:export-as':
          setActiveModal('export-as');
          break;
        case 'file:batch':
          setActiveModal('batch');
          break;
        case 'file:snapshot':
          await takeSnapshot();
          break;
        case 'edit:undo':
          undo();
          break;
        case 'edit:redo':
          redo();
          break;
        case 'edit:content-aware':
          setActiveModal('content-aware-fill');
          break;
        case 'edit:generative-fill':
          setActiveModal('generative-fill');
          break;
        case 'edit:sky-replacement':
          setActiveModal('sky-replacement');
          break;
        case 'mode:rgb8':
          convertColorMode('RGB/8');
          break;
        case 'mode:rgb16':
          convertColorMode('RGB/16');
          break;
        case 'mode:rgb32':
          convertColorMode('RGB/32 HDR');
          break;
        case 'mode:lab':
          convertColorMode('Lab/8');
          break;
        case 'image:half':
          if (doc) resizeActiveDocument(Math.max(1, Math.round(doc.width / 2)), Math.max(1, Math.round(doc.height / 2)));
          break;
        case 'layer:new':
          addNewLayer();
          break;
        case 'layer:mask':
          addLayerMask();
          break;
        case 'layer:dodge-burn': {
          if (!doc) break;
          const db = createSolidLayer('Dodge & Burn (50% Gray)', doc.width, doc.height, [128, 128, 128, 255]);
          db.blendMode = 'soft-light';
          addRasterLayerWithPixels(db.name, db.pixels);
          break;
        }
        case 'layer:duplicate':
          duplicateActiveLayer();
          break;
        case 'layer:merge-down':
          mergeDownActiveLayer();
          break;
        case 'layer:flatten':
          flattenDocument();
          break;
        case 'select:color-range':
          setActiveModal('color-range');
          break;
        case 'select:focus-area':
          setActiveModal('focus-area');
          break;
        case 'select:refine':
          setActiveModal('select-and-mask');
          break;
        case 'select:deselect':
          setSelectionMask(null, null);
          break;
        case 'filter:camera-raw':
          setActiveModal('camera-raw');
          break;
        case 'filter:neural':
          setActiveModal('neural-filters');
          break;
        case '3d:studio':
          setActiveModal('studio-3d');
          break;
        case 'window:layers':
          setRightTab('layers');
          break;
        case 'window:brush':
          setRightTab('brush-settings');
          break;
        case 'window:type':
          setRightTab('type-glyphs');
          break;
        case 'window:history':
          setRightTab('history');
          break;
        case 'window:actions':
          setRightTab('actions');
          break;
        case 'window:luts':
          setRightTab('luts');
          break;
        case 'window:assets':
          setRightTab('assets');
          break;
        case 'window:snapshots':
          setRightTab('snapshots');
          break;
        case 'window:plugins':
          setActiveModal('plugins');
          break;
      }
    },
    [
      addLayerMask,
      addNewLayer,
      addRasterLayerWithPixels,
      convertColorMode,
      doc,
      duplicateActiveLayer,
      flattenDocument,
      mergeDownActiveLayer,
      openLocalPaths,
      redo,
      resizeActiveDocument,
      setActiveModal,
      setRightTab,
      setSelectionMask,
      setStatusText,
      takeSnapshot,
      undo,
    ]
  );

  // Global keyboard shortcuts matching Photoshop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        redo();
      } else if (e.ctrlKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setSelectionMask(null, null);
      } else if (!e.ctrlKey && !e.altKey) {
        const k = e.key.toLowerCase();
        const store = useEditorStore.getState();
        if (k === 'v') store.setActiveTool('move');
        else if (k === 'm') store.setActiveTool('marquee-rect');
        else if (k === 'l') store.setActiveTool('lasso');
        else if (k === 'w') store.setActiveTool('object-select');
        else if (k === 'c') store.setActiveTool('crop');
        else if (k === 'i') store.setActiveTool('eyedropper');
        else if (k === 'b') store.setActiveTool(e.shiftKey ? 'mixer-brush' : 'brush');
        else if (k === 'e') store.setActiveTool('eraser');
        else if (k === 'y') store.setActiveTool(e.shiftKey ? 'art-history-brush' : 'history-brush');
        else if (k === 'g') store.setActiveTool('gradient');
        else if (k === 's') store.setActiveTool('clone');
        else if (k === 't') store.setActiveTool('text');
        else if (k === 'u') store.setActiveTool('shape');
        else if (k === 'h') store.setActiveTool('hand');
        else if (k === 'z') store.setActiveTool('zoom');
        else if (k === 'x') store.swapColors();
        else if (k === 'd') store.resetColors();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [redo, setSelectionMask, undo]);

  const handlePlayAction = (actionId: string) => {
    const act = actions.find((a) => a.id === actionId);
    if (!act || !activeLayer) return;
    let cur = new Uint8ClampedArray(activeLayer.pixels);
    for (const step of act.steps) {
      if (step.label.includes('Desaturate')) {
        for (let p = 0; p < cur.length; p += 4) {
          const g = Math.round(0.299 * cur[p] + 0.587 * cur[p + 1] + 0.114 * cur[p + 2]);
          cur[p] = g;
          cur[p + 1] = g;
          cur[p + 2] = g;
        }
      } else if (step.label.includes('Contrast')) {
        for (let p = 0; p < cur.length; p += 4) {
          for (let c = 0; c < 3; c++) {
            cur[p + c] = Math.max(0, Math.min(255, Math.round((cur[p + c] - 128) * 1.35 + 128)));
          }
        }
      } else if (step.label.includes('Skin')) {
        cur = new Uint8ClampedArray(applySkinSmoothing(cur, activeLayer.width, activeLayer.height, 0.55));
      }
    }
    commitLayerPixels(`Action: ${act.name}`, cur);
    setStatusText(`Played Action "${act.name}"`);
  };

  const handleCreateNewDoc = (params: NewDocParams) => {
    setActiveModal(null);
    const created = createNewDocument(params.name, params.width, params.height, params.dpi, params.background, params.colorMode);
    openDocument(created);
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

        {/* Right Dock */}
        <div className="ps-right-dock">
          {showRightDock && (
            <div className="ps-dock-panel">
              <div className="ps-dock-header">
                <span>{RAIL_TABS.find((t) => t.id === rightTab)?.label}</span>
                <button className="ps-icon-btn" onClick={() => setShowRightDock(false)}><X size={13} /></button>
              </div>
              <div className="ps-dock-body">
                {rightTab === 'layers' && <LayersPanel />}
                {rightTab === 'brush-settings' && <BrushSettingsPanel />}
                {rightTab === 'type-glyphs' && <TypeGlyphsPanel />}
                {rightTab === 'history' && <HistoryPanel />}
                {rightTab === 'actions' && <ActionsPanel onPlayAction={handlePlayAction} />}
                {rightTab === 'luts' && <LutStudioPanel />}
                {rightTab === 'assets' && <AssetLibraryPanel />}
                {rightTab === 'snapshots' && (
                  <SnapshotPanel onTakeSnapshot={takeSnapshot} onRestoreSnapshot={(p) => openLocalPaths([p])} />
                )}
              </div>
            </div>
          )}

          <div className="ps-dock-rail">
            {RAIL_TABS.map((t) => (
              <button
                key={t.id}
                className={`ps-rail-btn ${showRightDock && rightTab === t.id ? 'active' : ''}`}
                onClick={() => {
                  if (showRightDock && rightTab === t.id) setShowRightDock(false);
                  else setRightTab(t.id);
                }}
                title={t.label}
              >
                {t.icon}
              </button>
            ))}
          </div>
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
        <span>
          {doc ? `${doc.name} • ${doc.width}×${doc.height}px • ${doc.colorMode}` : 'No document open'}
        </span>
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
