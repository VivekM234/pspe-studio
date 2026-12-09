import React, { useState } from 'react';
import { Sparkles, Upload } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { isPaintable } from '../../engine/documentModel';
import { DEFAULT_CAMERA_RAW, WebGLImageProcessor } from '../cameraRaw/webglProcessor';
import { buildBuiltinLut, parseCubeLut, type ParsedCubeLut } from './cubeParser';

const BUILTINS: Array<{ id: 'teal-orange' | 'portra-warm' | 'noir-bw' | 'fuji-matte'; label: string }> = [
  { id: 'teal-orange', label: 'Teal & Orange Cinema' },
  { id: 'portra-warm', label: 'Warm Film (Portra)' },
  { id: 'fuji-matte', label: 'Fuji Soft Matte' },
  { id: 'noir-bw', label: 'High-Contrast Noir B&W' },
];

export const LutStudioPanel: React.FC = () => {
  const doc = useEditorStore((s) => s.getActiveDoc());
  const commitLayerPixels = useEditorStore((s) => s.commitLayerPixels);
  const setStatusText = useEditorStore((s) => s.setStatusText);

  const [selectedLut, setSelectedLut] = useState<ParsedCubeLut>(() => buildBuiltinLut('teal-orange'));
  const [intensity, setIntensity] = useState(80);

  const handleLoadCube = async () => {
    const paths = await window.desktopAPI?.openFiles([{ name: '3D LUT (.cube)', extensions: ['cube'] }]);
    if (!paths || paths.length === 0) return;
    const buf = await window.desktopAPI!.readBuffer(paths[0]);
    const parsed = parseCubeLut(new TextDecoder().decode(buf));
    setSelectedLut(parsed);
  };

  const handleApply = () => {
    if (!doc) return;
    const layer = doc.layers.find((l) => l.id === doc.activeLayerId);
    if (!layer || !isPaintable(layer)) return;

    const canvas = document.createElement('canvas');
    const proc = new WebGLImageProcessor(canvas);
    proc.setRgbaPixels(layer.pixels, layer.width, layer.height);
    proc.setLut3D(selectedLut.size, selectedLut.data);
    proc.render(DEFAULT_CAMERA_RAW, intensity / 100);
    const out = proc.readPixels();
    commitLayerPixels(`3D LUT: ${selectedLut.title}`, out);
    setStatusText(`Applied LUT "${selectedLut.title}" (${intensity}%)`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>
        Apply `.cube` 3D LUTs directly via WebGL2 GPU texture lookup.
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
          <span>Active: {selectedLut.title}</span>
          <span>{intensity}%</span>
        </div>
        <input type="range" min={0} max={100} value={intensity} onChange={(e) => setIntensity(Number(e.target.value))} />
      </div>

      <button className="ps-btn primary" disabled={!doc} onClick={handleApply} style={{ justifyContent: 'center' }}>
        <Sparkles size={13} /> Apply 3D LUT
      </button>
    </div>
  );
};
