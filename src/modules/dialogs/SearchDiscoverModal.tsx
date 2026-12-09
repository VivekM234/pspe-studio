import React, { useState } from 'react';
import { Search, X } from 'lucide-react';

interface SearchItem {
  label: string;
  category: string;
  actionId: string;
}

const ITEMS: SearchItem[] = [
  { label: 'Camera Raw Filter (Exposure, Clarity, Dehaze, Local Masks)', category: 'Filter', actionId: 'filter:camera-raw' },
  { label: 'Liquify (Warp, Bloat, Pucker, Twirl)', category: 'Filter', actionId: 'filter:liquify' },
  { label: 'Neural Filters (Skin Smoothing, Colorize, Depth Blur)', category: 'Filter', actionId: 'filter:neural' },
  { label: 'Gaussian Blur', category: 'Filter', actionId: 'flt:gaussian-blur' },
  { label: 'Motion Blur', category: 'Filter', actionId: 'flt:motion-blur' },
  { label: 'Unsharp Mask', category: 'Filter', actionId: 'flt:unsharp-mask' },
  { label: 'High Pass', category: 'Filter', actionId: 'flt:high-pass' },
  { label: 'Brightness / Contrast', category: 'Adjustment', actionId: 'adj:brightness-contrast' },
  { label: 'Levels (Histogram)', category: 'Adjustment', actionId: 'adj:levels' },
  { label: 'Curves (Spline)', category: 'Adjustment', actionId: 'adj:curves' },
  { label: 'Hue / Saturation', category: 'Adjustment', actionId: 'adj:hue-saturation' },
  { label: 'Color Balance', category: 'Adjustment', actionId: 'adj:color-balance' },
  { label: 'Select Subject', category: 'Select', actionId: 'select:subject' },
  { label: 'Remove Background', category: 'Quick Action', actionId: 'quick:remove-bg' },
  { label: 'Color Range Selection', category: 'Select', actionId: 'select:color-range' },
  { label: 'Focus Area Selection', category: 'Select', actionId: 'select:focus-area' },
  { label: 'Select and Mask (Refine Hair)', category: 'Select', actionId: 'select:refine' },
  { label: 'Content-Aware Fill Workspace', category: 'Edit', actionId: 'edit:content-aware' },
  { label: 'Generative Fill / AI Inpaint', category: 'Edit', actionId: 'edit:generative-fill' },
  { label: 'Sky Replacement', category: 'Edit', actionId: 'edit:sky-replacement' },
  { label: 'Free Transform (Ctrl+T)', category: 'Edit', actionId: 'edit:transform' },
  { label: '3D Design & Modeling Studio', category: '3D', actionId: '3d:studio' },
  { label: 'Layer Style (fx: Drop Shadow, Stroke, Glow)', category: 'Layer', actionId: 'layer:fx' },
  { label: 'Export As (1x / 2x / 3x)', category: 'File', actionId: 'file:export-as' },
  { label: 'Batch Image Processor', category: 'Automate', actionId: 'file:batch' },
  { label: 'Desktop Plugin Manager', category: 'Plugins', actionId: 'window:plugins' },
];

export const SearchDiscoverModal: React.FC<{
  onClose: () => void;
  onSelectAction: (actionId: string) => void;
}> = ({ onClose, onSelectAction }) => {
  const [q, setQ] = useState('');
  const filtered = ITEMS.filter(
    (it) => it.label.toLowerCase().includes(q.toLowerCase()) || it.category.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div className="ps-modal-backdrop" onClick={onClose}>
      <div className="ps-modal" style={{ width: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="ps-modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Search size={13} /> Discover &amp; Search Photoshop Commands
          </span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>

        <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input
            autoFocus
            className="ps-input"
            placeholder="Search tools, filters, adjustments, quick actions..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div style={{ maxHeight: 320, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }}>
            {filtered.map((it) => (
              <button
                key={it.label}
                className="ps-dropdown-item"
                style={{ background: '#2b2b2b', borderRadius: 3 }}
                onClick={() => {
                  onClose();
                  onSelectAction(it.actionId);
                }}
              >
                <span>{it.label}</span>
                <span className="ps-dropdown-shortcut">{it.category}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
