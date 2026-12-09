import React, { useState } from 'react';
import { Upload, Sparkles } from 'lucide-react';
import { buildBuiltinLut, parseCubeLut, type ParsedCubeLut } from './cubeParser';
import { DEFAULT_CAMERA_RAW, WebGLImageProcessor } from '../cameraRaw/webglProcessor';

interface LutStudioPanelProps {
  onExportActivePng: () => Promise<ArrayBuffer>;
  onPushPngLayer: (pngBuffer: ArrayBuffer) => Promise<void>;
}

const BUILTINS: Array<{ id: 'teal-orange' | 'portra-warm' | 'noir-bw' | 'fuji-matte'; label: string }> = [
  { id: 'teal-orange', label: 'Teal & Orange Cinema' },
  { id: 'portra-warm', label: 'Warm Film (Portra)' },
  { id: 'fuji-matte', label: 'Fuji Soft Matte' },
  { id: 'noir-bw', label: 'High-Contrast Noir B&W' },
];

export const LutStudioPanel: React.FC<LutStudioPanelProps> = ({ onExportActivePng, onPushPngLayer }) => {
  const [selectedLut, setSelectedLut] = useState<ParsedCubeLut>(() => buildBuiltinLut('teal-orange'));
  const [intensity, setIntensity] = useState(80);
  const [busy, setBusy] = useState(false);

  const handleLoadCube = async () => {
    const paths = await window.desktopAPI?.openFiles([{ name: '3D LUT (.cube)', extensions: ['cube'] }]);
    if (!paths || paths.length === 0) return;
    const buf = await window.desktopAPI!.readBuffer(paths[0]);
    const text = new TextDecoder().decode(buf);
    const parsed = parseCubeLut(text);
    setSelectedLut(parsed);
  };

  const handleApply = async () => {
    setBusy(true);
    try {
      const png = await onExportActivePng();
      const bitmap = await createImageBitmap(new Blob([png], { type: 'image/png' }));
      const canvas = document.createElement('canvas');
      const proc = new WebGLImageProcessor(canvas);
      proc.setImage(bitmap);
      proc.setLut3D(selectedLut.size, selectedLut.data);
      proc.render(DEFAULT_CAMERA_RAW, intensity / 100);
      const out = await proc.toPngBuffer();
      await onPushPngLayer(out);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>
        Apply 3D LUTs (`.cube`) non-destructively onto the active Photopea document.
      </div>

      <button className="ps-btn" onClick={handleLoadCube} style={{ justifyContent: 'center' }}>
        <Upload size={13} /> Load .cube File...
      </button>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {BUILTINS.map((b) => (
          <button
            key={b.id}
            className={`ps-icon-btn ${selectedLut.title === b.id ? 'active' : ''}`}
            style={{ justifyContent: 'flex-start', padding: '6px 8px', height: 'auto' }}
            onClick={() => setSelectedLut(buildBuiltinLut(b.id))}
          >
            {b.label}
          </button>
        ))}
      </div>

      <div className="ps-slider-row">
        <div className="ps-slider-label">
          <span>Active LUT: {selectedLut.title}</span>
          <span>{intensity}%</span>
        </div>
        <input type="range" min={0} max={100} value={intensity} onChange={(e) => setIntensity(Number(e.target.value))} />
      </div>

      <button className="ps-btn primary" disabled={busy} onClick={handleApply} style={{ justifyContent: 'center' }}>
        <Sparkles size={13} /> {busy ? 'Grading...' : 'Apply LUT Layer'}
      </button>
    </div>
  );
};
