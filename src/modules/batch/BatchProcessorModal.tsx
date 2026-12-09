import React, { useState } from 'react';
import { FolderOpen, Play, X } from 'lucide-react';
import type { PhotopeaBridge } from '../../bridge/photopeaBridge';
import { psScripts } from '../../bridge/psScripts';

interface BatchProcessorModalProps {
  bridge: PhotopeaBridge;
  onClose: () => void;
}

export const BatchProcessorModal: React.FC<BatchProcessorModalProps> = ({ bridge, onClose }) => {
  const [inputDir, setInputDir] = useState('');
  const [outputDir, setOutputDir] = useState('');
  const [format, setFormat] = useState<'png' | 'jpg' | 'webp' | 'psd'>('jpg');
  const [resizeEnabled, setResizeEnabled] = useState(false);
  const [targetWidth, setTargetWidth] = useState(1920);
  const [targetHeight, setTargetHeight] = useState(1080);
  const [customJsx, setCustomJsx] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState('');

  const handleRun = async () => {
    if (!inputDir || !outputDir || !window.desktopAPI) return;
    setRunning(true);
    try {
      const files = await window.desktopAPI.listFolderImages(inputDir);
      if (files.length === 0) {
        setProgress('No supported image files found in input folder.');
        return;
      }

      for (let i = 0; i < files.length; i++) {
        const filePath = files[i];
        const baseName = filePath.split(/[/\\]/).pop()!.replace(/\.[^.]+$/, '');
        setProgress(`Processing ${i + 1}/${files.length}: ${baseName}`);

        const buf = await window.desktopAPI.readBuffer(filePath);
        await bridge.openBuffer(buf);

        if (customJsx.trim()) {
          await bridge.runScript(customJsx);
        }

        const outBuf = resizeEnabled
          ? (await bridge.runScript(psScripts.resizeAndExport(targetWidth, targetHeight, format, 0.9))).buffers[0]
          : await bridge.exportDocument(format, 0.9);

        if (outBuf) {
          await window.desktopAPI.writeBuffer(`${outputDir}\\${baseName}.${format}`, outBuf);
        }

        await bridge.runScript(psScripts.closeActiveDocumentNoSave());
      }
      setProgress(`Completed! Processed ${files.length} file(s).`);
    } catch (err) {
      setProgress(err instanceof Error ? err.message : 'Batch error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: 580 }}>
        <div className="ps-modal-header">
          <span>Batch Image Processor</span>
          <button className="ps-icon-btn" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input className="ps-input" style={{ flex: 1 }} placeholder="Source folder..." value={inputDir} readOnly />
            <button
              className="ps-btn"
              onClick={async () => {
                const f = await window.desktopAPI?.selectFolder();
                if (f) setInputDir(f);
              }}
            >
              <FolderOpen size={13} /> Source
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input className="ps-input" style={{ flex: 1 }} placeholder="Destination folder..." value={outputDir} readOnly />
            <button
              className="ps-btn"
              onClick={async () => {
                const f = await window.desktopAPI?.selectFolder();
                if (f) setOutputDir(f);
              }}
            >
              <FolderOpen size={13} /> Output
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Output Format</span>
              <select className="ps-select" value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
                <option value="jpg">JPG (90%)</option>
                <option value="png">PNG (Lossless)</option>
                <option value="webp">WebP (90%)</option>
                <option value="psd">PSD (Layered)</option>
              </select>
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input type="checkbox" checked={resizeEnabled} onChange={(e) => setResizeEnabled(e.target.checked)} />
                <span>Resize to Fit (px)</span>
              </label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="ps-input"
                  style={{ width: '50%' }}
                  type="number"
                  disabled={!resizeEnabled}
                  value={targetWidth}
                  onChange={(e) => setTargetWidth(Number(e.target.value))}
                />
                <input
                  className="ps-input"
                  style={{ width: '50%' }}
                  type="number"
                  disabled={!resizeEnabled}
                  value={targetHeight}
                  onChange={(e) => setTargetHeight(Number(e.target.value))}
                />
              </div>
            </div>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span>Optional Photopea Action Script (.jsx)</span>
            <textarea
              className="ps-input"
              rows={3}
              placeholder="e.g. app.activeDocument.activeLayer.invert();"
              value={customJsx}
              onChange={(e) => setCustomJsx(e.target.value)}
            />
          </label>

          {progress && <div style={{ fontSize: 11, color: 'var(--ps-ps-blue)' }}>{progress}</div>}
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>
            Close
          </button>
          <button className="ps-btn primary" disabled={running || !inputDir || !outputDir} onClick={handleRun}>
            <Play size={13} /> {running ? 'Running...' : 'Run Batch'}
          </button>
        </div>
      </div>
    </div>
  );
};
