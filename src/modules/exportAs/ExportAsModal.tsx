import React, { useState } from 'react';
import { X, Download } from 'lucide-react';

interface ExportAsModalProps {
  docName: string;
  docWidth: number;
  docHeight: number;
  onClose: () => void;
  onExportScale: (scale: number, format: 'png' | 'jpg' | 'webp', quality: number) => Promise<ArrayBuffer>;
}

export const ExportAsModal: React.FC<ExportAsModalProps> = ({
  docName,
  docWidth,
  docHeight,
  onClose,
  onExportScale,
}) => {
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
    const folder = await window.desktopAPI?.selectFolder();
    if (!folder) return;

    setExporting(true);
    setStatus('Exporting...');
    try {
      const baseName = docName.replace(/\.[^.]+$/, '');
      for (const s of scales) {
        const buf = await onExportScale(s, format, quality / 100);
        const suffix = s === 1 ? '' : `@${s}x`;
        const outPath = `${folder}\\${baseName}${suffix}.${format}`;
        await window.desktopAPI!.writeBuffer(outPath, buf);
      }
      setStatus(`Exported ${scales.length} file(s) to ${folder}`);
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
          <span>Export As...</span>
          <button className="ps-icon-btn" onClick={onClose}>
            <X size={14} />
          </button>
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
              <input
                type="range"
                min={10}
                max={100}
                disabled={format === 'png'}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
              />
            </div>
          </div>

          <div>
            <div style={{ marginBottom: 6, color: 'var(--ps-text-muted)' }}>Scale Suffixes</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {[1, 2, 3].map((s) => (
                <button
                  key={s}
                  className={`ps-btn ${scales.includes(s) ? 'primary' : ''}`}
                  onClick={() => toggleScale(s)}
                >
                  {s}x ({Math.round(docWidth * s)}×{Math.round(docHeight * s)})
                </button>
              ))}
            </div>
          </div>

          {status && <div style={{ fontSize: 11, color: 'var(--ps-ps-blue)' }}>{status}</div>}
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>
            Close
          </button>
          <button className="ps-btn primary" disabled={exporting || scales.length === 0} onClick={handleExport}>
            <Download size={13} /> {exporting ? 'Exporting...' : 'Export'}
          </button>
        </div>
      </div>
    </div>
  );
};
