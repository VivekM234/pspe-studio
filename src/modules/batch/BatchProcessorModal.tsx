import React, { useState } from 'react';
import { FolderOpen, Play, X } from 'lucide-react';
import { decodeBufferToDocument, encodeDocumentToBuffer } from '../../engine/psdCodec';
import { applySkinSmoothing } from '../../engine/inpaintEngine';
import { isPaintable } from '../../engine/documentModel';
import { useEditorStore } from '../../store/useEditorStore';

interface BatchProcessorModalProps {
  onClose: () => void;
}

export const BatchProcessorModal: React.FC<BatchProcessorModalProps> = ({ onClose }) => {
  const actions = useEditorStore((s) => s.actions);
  const [inputDir, setInputDir] = useState('');
  const [outputDir, setOutputDir] = useState('');
  const [format, setFormat] = useState<'png' | 'jpg' | 'webp' | 'psd'>('jpg');
  const [resizeEnabled, setResizeEnabled] = useState(false);
  const [targetWidth, setTargetWidth] = useState(1920);
  const [targetHeight, setTargetHeight] = useState(1080);
  const [selectedActionId, setSelectedActionId] = useState('');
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

      const chosenAction = actions.find((a) => a.id === selectedActionId);

      for (let i = 0; i < files.length; i++) {
        const filePath = files[i];
        const fileName = filePath.split(/[/\\]/).pop()!;
        const baseName = fileName.replace(/\.[^.]+$/, '');
        setProgress(`Processing ${i + 1}/${files.length}: ${baseName}`);

        const buf = await window.desktopAPI.readBuffer(filePath);
        const doc = await decodeBufferToDocument(buf, fileName, filePath);

        if (chosenAction) {
          for (const step of chosenAction.steps) {
            const l = [...doc.layers].reverse().find(isPaintable);
            if (!l) continue; // nothing editable (e.g. only groups/adjustments)
            if (step.label.includes('Desaturate')) {
              for (let p = 0; p < l.pixels.length; p += 4) {
                const g = Math.round(0.299 * l.pixels[p] + 0.587 * l.pixels[p + 1] + 0.114 * l.pixels[p + 2]);
                l.pixels[p] = g;
                l.pixels[p + 1] = g;
                l.pixels[p + 2] = g;
              }
            } else if (step.label.includes('Contrast')) {
              for (let p = 0; p < l.pixels.length; p += 4) {
                for (let c = 0; c < 3; c++) {
                  l.pixels[p + c] = Math.max(0, Math.min(255, Math.round((l.pixels[p + c] - 128) * 1.35 + 128)));
                }
              }
            } else if (step.label.includes('Skin')) {
              l.pixels = applySkinSmoothing(l.pixels, l.width, l.height, 0.55);
            }
          }
        }

        const outBuf = await encodeDocumentToBuffer(
          doc,
          format,
          0.92,
          resizeEnabled ? targetWidth : undefined,
          resizeEnabled ? targetHeight : undefined
        );
        await window.desktopAPI.writeBuffer(`${outputDir}\\${baseName}.${format}`, outBuf);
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
          <span>Batch Image Processor (Native Desktop)</span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>

        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input className="ps-input" style={{ flex: 1 }} placeholder="Source folder..." value={inputDir} readOnly />
            <button className="ps-btn" onClick={async () => { const f = await window.desktopAPI?.selectFolder(); if (f) setInputDir(f); }}>
              <FolderOpen size={13} /> Source
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input className="ps-input" style={{ flex: 1 }} placeholder="Destination folder..." value={outputDir} readOnly />
            <button className="ps-btn" onClick={async () => { const f = await window.desktopAPI?.selectFolder(); if (f) setOutputDir(f); }}>
              <FolderOpen size={13} /> Output
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Output Format</span>
              <select className="ps-select" value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
                <option value="jpg">JPG (92%)</option>
                <option value="png">PNG (Lossless)</option>
                <option value="webp">WebP (92%)</option>
                <option value="psd">PSD (Layered)</option>
              </select>
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Run Action</span>
              <select className="ps-select" value={selectedActionId} onChange={(e) => setSelectedActionId(e.target.value)}>
                <option value="">None</option>
                {actions.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={resizeEnabled} onChange={(e) => setResizeEnabled(e.target.checked)} />
              <span>Resize to Target (px)</span>
            </label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input className="ps-input" style={{ width: '50%' }} type="number" disabled={!resizeEnabled} value={targetWidth} onChange={(e) => setTargetWidth(Number(e.target.value))} />
              <input className="ps-input" style={{ width: '50%' }} type="number" disabled={!resizeEnabled} value={targetHeight} onChange={(e) => setTargetHeight(Number(e.target.value))} />
            </div>
          </div>

          {progress && <div style={{ fontSize: 11, color: 'var(--ps-ps-blue)' }}>{progress}</div>}
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Close</button>
          <button className="ps-btn primary" disabled={running || !inputDir || !outputDir} onClick={handleRun}>
            <Play size={13} /> {running ? 'Running...' : 'Run Batch'}
          </button>
        </div>
      </div>
    </div>
  );
};
