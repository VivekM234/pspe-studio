import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { NewDocParams } from '../bridge/psScripts';

interface Preset {
  category: string;
  name: string;
  width: number;
  height: number;
  dpi: number;
}

const PRESETS: Preset[] = [
  { category: 'Web', name: 'Full HD (1920 × 1080)', width: 1920, height: 1080, dpi: 72 },
  { category: 'Web', name: '4K UHD (3840 × 2160)', width: 3840, height: 2160, dpi: 72 },
  { category: 'Photo', name: 'Landscape 6×4 in', width: 1800, height: 1200, dpi: 300 },
  { category: 'Photo', name: 'Portrait 8×10 in', width: 2400, height: 3000, dpi: 300 },
  { category: 'Print', name: 'A4 (300 DPI)', width: 2480, height: 3508, dpi: 300 },
  { category: 'Social', name: 'Instagram Square', width: 1080, height: 1080, dpi: 72 },
  { category: 'Social', name: 'YouTube Thumbnail', width: 1280, height: 720, dpi: 72 },
];

interface NewDocumentModalProps {
  onClose: () => void;
  onCreate: (params: NewDocParams) => void;
}

export const NewDocumentModal: React.FC<NewDocumentModalProps> = ({ onClose, onCreate }) => {
  const [name, setName] = useState('Untitled-1');
  const [width, setWidth] = useState(1920);
  const [height, setHeight] = useState(1080);
  const [dpi, setDpi] = useState(72);
  const [background, setBackground] = useState<'white' | 'black' | 'transparent'>('white');

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: 680 }}>
        <div className="ps-modal-header">
          <span>New Document</span>
          <button className="ps-icon-btn" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div style={{ display: 'flex', minHeight: 340 }}>
          {/* Presets */}
          <div style={{ flex: 1, padding: 14, borderRight: '1px solid var(--ps-border)' }}>
            <div style={{ fontWeight: 600, marginBottom: 10, color: 'var(--ps-text-muted)' }}>PRESETS</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {PRESETS.map((p) => (
                <div
                  key={p.name}
                  onClick={() => {
                    setWidth(p.width);
                    setHeight(p.height);
                    setDpi(p.dpi);
                  }}
                  style={{
                    background: width === p.width && height === p.height ? '#35495e' : '#242424',
                    border: `1px solid ${width === p.width && height === p.height ? 'var(--ps-accent)' : 'var(--ps-border-subtle)'}`,
                    borderRadius: 4,
                    padding: 10,
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: 10, color: 'var(--ps-ps-blue)', textTransform: 'uppercase' }}>{p.category}</div>
                  <div style={{ fontWeight: 600, marginTop: 2 }}>{p.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--ps-text-muted)', marginTop: 2 }}>
                    {p.width} × {p.height} px @ {p.dpi} ppi
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Preset Details */}
          <div style={{ width: 250, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 600, color: 'var(--ps-text-muted)' }}>PRESET DETAILS</div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Name</span>
              <input className="ps-input" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>Width (px)</span>
                <input
                  className="ps-input"
                  type="number"
                  value={width}
                  onChange={(e) => setWidth(Math.max(1, Number(e.target.value)))}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>Height (px)</span>
                <input
                  className="ps-input"
                  type="number"
                  value={height}
                  onChange={(e) => setHeight(Math.max(1, Number(e.target.value)))}
                />
              </label>
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Resolution (DPI)</span>
              <input
                className="ps-input"
                type="number"
                value={dpi}
                onChange={(e) => setDpi(Math.max(1, Number(e.target.value)))}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Background Contents</span>
              <select
                className="ps-select"
                value={background}
                onChange={(e) => setBackground(e.target.value as typeof background)}
              >
                <option value="white">White</option>
                <option value="black">Black</option>
                <option value="transparent">Transparent</option>
              </select>
            </label>
          </div>
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="ps-btn primary"
            onClick={() => onCreate({ name, width, height, dpi, background })}
          >
            Create
          </button>
        </div>
      </div>
    </div>
  );
};
