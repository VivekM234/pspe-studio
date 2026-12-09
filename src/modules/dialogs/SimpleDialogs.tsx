import React, { useState } from 'react';
import { X } from 'lucide-react';

export const FillDialog: React.FC<{
  onClose: () => void;
  onFill: (kind: 'fg' | 'bg' | 'black' | 'gray' | 'white' | 'content-aware') => void;
}> = ({ onClose, onFill }) => {
  const [kind, setKind] = useState<'fg' | 'bg' | 'black' | 'gray' | 'white' | 'content-aware'>('fg');

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: 340 }}>
        <div className="ps-modal-header">
          <span>Fill (Shift+F5)</span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>
        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span>Contents:</span>
            <select className="ps-select" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              <option value="fg">Foreground Color</option>
              <option value="bg">Background Color</option>
              <option value="content-aware">Content-Aware</option>
              <option value="black">Black</option>
              <option value="gray">50% Gray</option>
              <option value="white">White</option>
            </select>
          </label>
        </div>
        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Cancel</button>
          <button className="ps-btn primary" onClick={() => onFill(kind)}>OK</button>
        </div>
      </div>
    </div>
  );
};

export const ImageSizeDialog: React.FC<{
  width: number;
  height: number;
  onClose: () => void;
  onApply: (w: number, h: number) => void;
}> = ({ width, height, onClose, onApply }) => {
  const [w, setW] = useState(width);
  const [h, setH] = useState(height);
  const [lockAspect, setLockAspect] = useState(true);
  const ratio = width / Math.max(1, height);

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: 360 }}>
        <div className="ps-modal-header">
          <span>Image Size (Ctrl+Alt+I)</span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>
        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Width (px)</span>
            <input
              className="ps-input"
              type="number"
              style={{ width: 120 }}
              value={w}
              onChange={(e) => {
                const nv = Math.max(1, Number(e.target.value));
                setW(nv);
                if (lockAspect) setH(Math.max(1, Math.round(nv / ratio)));
              }}
            />
          </label>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Height (px)</span>
            <input
              className="ps-input"
              type="number"
              style={{ width: 120 }}
              value={h}
              onChange={(e) => {
                const nv = Math.max(1, Number(e.target.value));
                setH(nv);
                if (lockAspect) setW(Math.max(1, Math.round(nv * ratio)));
              }}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="checkbox" checked={lockAspect} onChange={(e) => setLockAspect(e.target.checked)} />
            <span>Constrain Proportions</span>
          </label>
        </div>
        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Cancel</button>
          <button className="ps-btn primary" onClick={() => onApply(w, h)}>OK</button>
        </div>
      </div>
    </div>
  );
};
