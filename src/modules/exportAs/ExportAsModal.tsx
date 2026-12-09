import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import type { PsDocument } from '../../engine/documentModel';
import { encodeDocumentToBuffer } from '../../engine/psdCodec';

interface ExportAsModalProps {
  doc: PsDocument;
  onClose: () => void;
}

export const ExportAsModal: React.FC<ExportAsModalProps> = ({ doc, onClose }) => {
  const [format, setFormat] = useState<'png' | 'jpg' | 'webp'>('png');
  const [quality, setQuality] = useState(90);
  const [scales, setScales] = useState<number[]>([1]);
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState('');

  const toggleScale = (s: number) => {
    setScales((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s].sort()));
  };

  const handleExport = async () => {
    if (scales.length === 0) return;
    setExporting(true);
    try {
      const baseName = doc.name.replace(/\.[^.]+$/, '');
      if (window.desktopAPI) {
        const folder = await window.desktopAPI.selectFolder();
        if (!folder) return;
        for (const s of scales) {
          const w = Math.round(doc.width * s);
          const h = Math.round(doc.height * s);
          const buf = await encodeDocumentToBuffer(doc, format, quality / 100, w, h);
          const suffix = s === 1 ? '' : `@${s}x`;
          await window.desktopAPI.writeBuffer(`${folder}\\${baseName}${suffix}.${format}`, buf);
        }
        setStatus(`Exported ${scales.length} file(s) to ${folder}`);
      } else {
        // Browser download fallback
        for (const s of scales) {
          const w = Math.round(doc.width * s);
          const h = Math.round(doc.height * s);
          const buf = await encodeDocumentToBuffer(doc, format, quality / 100, w, h);
          const suffix = s === 1 ? '' : `@${s}x`;
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([buf]));
          a.download = `${baseName}${suffix}.${format}`;
          a.click();
          URL.revokeObjectURL(a.href);
        }
        setStatus(`Downloaded ${scales.length} file(s)`);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: 520 }}>
        <div className="ps-modal-header">
          <span>Export As... (Multi-Scale)</span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>

        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Format</span>
              <select className="ps-select" value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
                <option value="png">PNG (Lossless)</option>
                <option value="jpg">JPG</option>
                <option value="webp">WebP</option>
              </select>
            </label>

            <div className="ps-slider-row" style={{ marginBottom: 0 }}>
              <div className="ps-slider-label">
                <span>Quality</span>
                <span>{quality}%</span>
              </div>
              <input type="range" min={10} max={100} disabled={format === 'png'} value={quality} onChange={(e) => setQuality(Number(e.target.value))} />
            </div>
          </div>

          <div>
            <div style={{ marginBottom: 6, color: 'var(--ps-text-muted)' }}>Scale Suffixes</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {[1, 2, 3].map((s) => (
                <button key={s} className={`ps-btn ${scales.includes(s) ? 'primary' : ''}`} onClick={() => toggleScale(s)}>
                  {s}x ({Math.round(doc.width * s)}×{Math.round(doc.height * s)})
                </button>
              ))}
            </div>
          </div>

          {status && <div style={{ fontSize: 11, color: 'var(--ps-ps-blue)' }}>{status}</div>}
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Close</button>
          <button className="ps-btn primary" disabled={exporting || scales.length === 0} onClick={handleExport}>
            <Download size={13} /> {exporting ? 'Exporting...' : 'Export'}
          </button>
        </div>
      </div>
    </div>
  );
};
