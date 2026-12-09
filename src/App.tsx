import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, History, Palette, X } from 'lucide-react';
import { PhotopeaBridge } from './bridge/photopeaBridge';
import { psScripts, type NewDocParams } from './bridge/psScripts';
import { useEditorStore } from './store/useEditorStore';
import { TitleBar } from './components/TitleBar';
import { HomeScreen } from './components/HomeScreen';
import { NewDocumentModal } from './components/NewDocumentModal';
import { CameraRawModal } from './modules/cameraRaw/CameraRawModal';
import { ExportAsModal } from './modules/exportAs/ExportAsModal';
import { BatchProcessorModal } from './modules/batch/BatchProcessorModal';
import { LutStudioPanel } from './modules/lutStudio/LutStudioPanel';
import { AssetLibraryPanel } from './modules/assets/AssetLibraryPanel';
import { SnapshotPanel } from './modules/history/SnapshotPanel';

export const App: React.FC = () => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [cameraRawBuffer, setCameraRawBuffer] = useState<ArrayBuffer | null>(null);

  const showHome = useEditorStore((s) => s.showHome);
  const setShowHome = useEditorStore((s) => s.setShowHome);
  const activeModal = useEditorStore((s) => s.activeModal);
  const setActiveModal = useEditorStore((s) => s.setActiveModal);
  const rightTab = useEditorStore((s) => s.rightTab);
  const setRightTab = useEditorStore((s) => s.setRightTab);
  const statusText = useEditorStore((s) => s.statusText);
  const setStatusText = useEditorStore((s) => s.setStatusText);
  const docInfo = useEditorStore((s) => s.docInfo);
  const setDocInfo = useEditorStore((s) => s.setDocInfo);
  const currentFilePath = useEditorStore((s) => s.currentFilePath);
  const setCurrentFilePath = useEditorStore((s) => s.setCurrentFilePath);
  const setRecentFiles = useEditorStore((s) => s.setRecentFiles);
  const setSnapshots = useEditorStore((s) => s.setSnapshots);
  const autoSaveMinutes = useEditorStore((s) => s.autoSaveMinutes);
  const photopeaReady = useEditorStore((s) => s.photopeaReady);
  const setPhotopeaReady = useEditorStore((s) => s.setPhotopeaReady);

  const handleUnsolicitedSave = useCallback(
    async (psdBuffer: ArrayBuffer) => {
      if (!window.desktopAPI) return;
      const target =
        currentFilePath ??
        (await window.desktopAPI.saveFile(`${docInfo.name.replace(/\.[^.]+$/, '')}.psd`));
      if (target) {
        await window.desktopAPI.writeBuffer(target, psdBuffer);
        setCurrentFilePath(target);
        setStatusText(`Saved ${target}`);
      }
    },
    [currentFilePath, docInfo.name, setCurrentFilePath, setStatusText]
  );

  const bridge = useMemo(
    () =>
      new PhotopeaBridge({
        onReady: () => {
          setPhotopeaReady(true);
          setStatusText('Photopea engine ready');
        },
        onUnsolicitedBuffer: handleUnsolicitedSave,
      }),
    [handleUnsolicitedSave, setPhotopeaReady, setStatusText]
  );

  const launchUrl = useMemo(() => PhotopeaBridge.buildLaunchUrl({ theme: 2 }), []);

  useEffect(() => {
    if (!iframeRef.current) return;
    const detach = bridge.attach(iframeRef.current);
    window.desktopAPI?.getRecentFiles().then(setRecentFiles);
    return detach;
  }, [bridge, setRecentFiles]);

  const refreshDocInfo = useCallback(async () => {
    try {
      const res = await bridge.runScript(psScripts.getDocumentInfo());
      const jsonMsg = res.messages.find((m) => m.startsWith('{'));
      if (jsonMsg) {
        const parsed = JSON.parse(jsonMsg);
        if (parsed.hasDoc) {
          setDocInfo({
            hasDoc: true,
            name: parsed.name ?? 'Untitled',
            width: parsed.width ?? 1920,
            height: parsed.height ?? 1080,
            activeLayer: parsed.activeLayer ?? null,
          });
        }
      }
    } catch {
      // Ignore transient query errors
    }
  }, [bridge, setDocInfo]);

  const openLocalPaths = useCallback(
    async (paths: string[]) => {
      if (!window.desktopAPI || paths.length === 0) return;
      setShowHome(false);
      await bridge.waitUntilReady();
      for (const p of paths) {
        setStatusText(`Opening ${p}...`);
        const buf = await window.desktopAPI.readBuffer(p);
        await bridge.openBuffer(buf);
        const recent = await window.desktopAPI.addRecentFile(p);
        setRecentFiles(recent);
        setCurrentFilePath(p);
      }
      await refreshDocInfo();
      setStatusText('Ready');
    },
    [bridge, refreshDocInfo, setCurrentFilePath, setRecentFiles, setShowHome, setStatusText]
  );

  const takeSnapshot = useCallback(async () => {
    if (!window.desktopAPI || !photopeaReady) return;
    try {
      setStatusText('Saving local PSD snapshot...');
      const psd = await bridge.exportDocument('psd');
      const next = await window.desktopAPI.saveSnapshot(docInfo.name, psd);
      setSnapshots(next);
      setStatusText('Snapshot saved');
    } catch (err) {
      setStatusText(err instanceof Error ? err.message : 'Snapshot failed');
    }
  }, [bridge, docInfo.name, photopeaReady, setSnapshots, setStatusText]);

  useEffect(() => {
    if (autoSaveMinutes <= 0 || !photopeaReady) return;
    const id = setInterval(() => {
      if (docInfo.hasDoc) void takeSnapshot();
    }, autoSaveMinutes * 60 * 1000);
    return () => clearInterval(id);
  }, [autoSaveMinutes, docInfo.hasDoc, photopeaReady, takeSnapshot]);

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
          const psd = await bridge.exportDocument('psd');
          await handleUnsolicitedSave(psd);
          break;
        }
        case 'file:save-as': {
          if (!window.desktopAPI) break;
          const target = await window.desktopAPI.saveFile(`${docInfo.name.replace(/\.[^.]+$/, '')}.psd`);
          if (target) {
            const ext = target.split('.').pop()?.toLowerCase();
            const fmt = ext === 'png' || ext === 'jpg' || ext === 'webp' ? ext : 'psd';
            const buf = await bridge.exportDocument(fmt);
            await window.desktopAPI.writeBuffer(target, buf);
            setCurrentFilePath(target);
            setStatusText(`Saved ${target}`);
          }
          break;
        }
        case 'file:export-as':
          await refreshDocInfo();
          setActiveModal('export-as');
          break;
        case 'file:batch':
          setActiveModal('batch');
          break;
        case 'file:snapshot':
          await takeSnapshot();
          break;
        case 'edit:undo':
          await bridge.runScript('app.activeDocument.activeHistoryState = app.activeDocument.historyStates[app.activeDocument.historyStates.length - 2];');
          break;
        case 'edit:redo':
          await bridge.runScript('app.activeDocument.activeHistoryState = app.activeDocument.historyStates[app.activeDocument.historyStates.length - 1];');
          break;
        case 'image:info':
          await refreshDocInfo();
          setStatusText(`${docInfo.name} — ${docInfo.width}×${docInfo.height} px`);
          break;
        case 'image:rotate90':
          await bridge.runScript('app.activeDocument.rotateCanvas(90);');
          break;
        case 'image:fliph':
          await bridge.runScript('app.activeDocument.flipCanvas(Direction.HORIZONTAL);');
          break;
        case 'layer:dodge-burn':
          await bridge.runScript(psScripts.createDodgeAndBurnLayer());
          setStatusText('Added 50% Gray Dodge & Burn layer');
          break;
        case 'layer:freq-sep':
          await bridge.runScript(psScripts.applyFrequencySeparation(6));
          setStatusText('Applied Frequency Separation layers');
          break;
        case 'layer:flatten':
          await bridge.runScript('app.activeDocument.flatten();');
          break;
        case 'filter:camera-raw': {
          setStatusText('Preparing Camera Raw buffer...');
          const png = await bridge.exportDocument('png');
          setCameraRawBuffer(png);
          setActiveModal('camera-raw');
          setStatusText('Ready');
          break;
        }
        case 'filter:luts':
        case 'window:luts':
          setRightTab(rightTab === 'luts' ? 'none' : 'luts');
          break;
        case 'window:assets':
          setRightTab(rightTab === 'assets' ? 'none' : 'assets');
          break;
        case 'window:snapshots':
          setRightTab(rightTab === 'snapshots' ? 'none' : 'snapshots');
          break;
      }
    },
    [
      bridge,
      docInfo.height,
      docInfo.name,
      docInfo.width,
      handleUnsolicitedSave,
      openLocalPaths,
      refreshDocInfo,
      rightTab,
      setActiveModal,
      setCurrentFilePath,
      setRightTab,
      setStatusText,
      takeSnapshot,
    ]
  );

  const handleCreateNewDoc = async (params: NewDocParams) => {
    setActiveModal(null);
    setShowHome(false);
    await bridge.waitUntilReady();
    await bridge.runScript(psScripts.createDocument(params));
    await refreshDocInfo();
    setStatusText(`Created ${params.name} (${params.width}×${params.height})`);
  };

  return (
    <div className="ps-app-shell">
      <TitleBar onAction={handleAction} />

      <div className="ps-workspace">
        <div className="ps-canvas-area">
          <iframe
            ref={iframeRef}
            className="ps-photopea-frame"
            src={launchUrl}
            title="Photopea Editor Engine"
            allow="clipboard-read; clipboard-write"
          />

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

        {/* Right Companion Dock */}
        <div className="ps-right-dock">
          {rightTab !== 'none' && (
            <div className="ps-dock-panel">
              <div className="ps-dock-header">
                <span>
                  {rightTab === 'luts' && '3D LUT Studio'}
                  {rightTab === 'assets' && 'Asset Library'}
                  {rightTab === 'snapshots' && 'PSD Snapshots'}
                </span>
                <button className="ps-icon-btn" onClick={() => setRightTab('none')}>
                  <X size={13} />
                </button>
              </div>
              <div className="ps-dock-body">
                {rightTab === 'luts' && (
                  <LutStudioPanel
                    onExportActivePng={() => bridge.exportDocument('png')}
                    onPushPngLayer={async (png) => {
                      await bridge.openBuffer(png);
                      setStatusText('Applied 3D LUT layer');
                    }}
                  />
                )}
                {rightTab === 'assets' && (
                  <AssetLibraryPanel
                    onLoadBufferIntoPhotopea={async (buf, name) => {
                      await bridge.openBuffer(buf);
                      setStatusText(`Loaded asset ${name}`);
                    }}
                  />
                )}
                {rightTab === 'snapshots' && (
                  <SnapshotPanel
                    onTakeSnapshot={takeSnapshot}
                    onRestoreSnapshot={(p) => openLocalPaths([p])}
                  />
                )}
              </div>
            </div>
          )}

          <div className="ps-dock-rail">
            <button
              className={`ps-rail-btn ${rightTab === 'luts' ? 'active' : ''}`}
              onClick={() => setRightTab(rightTab === 'luts' ? 'none' : 'luts')}
              title="3D LUT Studio"
            >
              <Palette size={16} />
            </button>
            <button
              className={`ps-rail-btn ${rightTab === 'assets' ? 'active' : ''}`}
              onClick={() => setRightTab(rightTab === 'assets' ? 'none' : 'assets')}
              title="Asset Library"
            >
              <FolderOpen size={16} />
            </button>
            <button
              className={`ps-rail-btn ${rightTab === 'snapshots' ? 'active' : ''}`}
              onClick={() => setRightTab(rightTab === 'snapshots' ? 'none' : 'snapshots')}
              title="Local Version Snapshots"
            >
              <History size={16} />
            </button>
          </div>
        </div>
      </div>

      <footer className="ps-statusbar">
        <span>{statusText}</span>
        <span>
          {docInfo.hasDoc ? `${docInfo.name} (${docInfo.width}×${docInfo.height}px)` : 'No active document'}
        </span>
      </footer>

      {activeModal === 'new-doc' && (
        <NewDocumentModal onClose={() => setActiveModal(null)} onCreate={handleCreateNewDoc} />
      )}

      {activeModal === 'camera-raw' && (
        <CameraRawModal
          sourceBuffer={cameraRawBuffer}
          onClose={() => setActiveModal(null)}
          onApply={async (png) => {
            await bridge.openBuffer(png);
            setActiveModal(null);
            setStatusText('Applied Camera Raw adjustments');
          }}
        />
      )}

      {activeModal === 'export-as' && (
        <ExportAsModal
          docName={docInfo.name}
          docWidth={docInfo.width}
          docHeight={docInfo.height}
          onClose={() => setActiveModal(null)}
          onExportScale={async (scale, format, quality) => {
            if (scale === 1) {
              return bridge.exportDocument(format, quality);
            }
            const w = Math.round(docInfo.width * scale);
            const h = Math.round(docInfo.height * scale);
            const res = await bridge.runScript(psScripts.resizeAndExport(w, h, format, quality));
            if (res.buffers.length === 0) throw new Error('Export failed');
            return res.buffers[0];
          }}
        />
      )}

      {activeModal === 'batch' && (
        <BatchProcessorModal bridge={bridge} onClose={() => setActiveModal(null)} />
      )}
    </div>
  );
};
export default App;
