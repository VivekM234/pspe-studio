import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { applyLiquifyBrush } from '../../engine/filtersEngine';

interface LiquifyModalProps {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  onClose: () => void;
  onApply: (outPixels: Uint8ClampedArray) => void;
}

export const LiquifyModal: React.FC<LiquifyModalProps> = ({ pixels, width, height, onClose, onApply }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [work, setWork] = useState<Uint8ClampedArray>(() => new Uint8ClampedArray(pixels));
  const [mode, setMode] = useState<'warp' | 'bloat' | 'pucker' | 'twirl'>('warp');
  const [brushRadius, setBrushRadius] = useState(48);
  const [strength, setStrength] = useState(55);
  const dragRef = useRef<{ active: boolean; lx: number; ly: number }>({ active: false, lx: 0, ly: 0 });

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    c.width = width;
    c.height = height;
    c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(work), width, height), 0, 0);
  }, [work, width, height]);

  const toCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * width,
      y: ((e.clientY - r.top) / r.height) * height,
    };
  };

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: '86vw', height: '82vh' }}>
        <div className="ps-modal-header">
          <span>Liquify Workspace (Ctrl+Shift+X)</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="ps-icon-btn" onClick={() => setWork(new Uint8ClampedArray(pixels))}><RotateCcw size={13} /> Restore All</button>
            <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
          </div>
        </div>

        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <div style={{ flex: 1, background: '#171717', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14 }}>
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const pt = toCoords(e);
                dragRef.current = { active: true, lx: pt.x, ly: pt.y };
                if (mode !== 'warp') {
                  setWork((prev) => new Uint8ClampedArray(applyLiquifyBrush(prev, width, height, pt.x, pt.y, 0, 0, brushRadius, mode, strength / 100)));
                }
              }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                const pt = toCoords(e);
                const dx = pt.x - dragRef.current.lx;
                const dy = pt.y - dragRef.current.ly;
                dragRef.current.lx = pt.x;
                dragRef.current.ly = pt.y;
                setWork((prev) => new Uint8ClampedArray(applyLiquifyBrush(prev, width, height, pt.x, pt.y, dx, dy, brushRadius, mode, strength / 100)));
              }}
              onPointerUp={() => { dragRef.current.active = false; }}
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', cursor: 'crosshair', touchAction: 'none' }}
            />
          </div>

          <aside style={{ width: 240, borderLeft: '1px solid var(--ps-border)', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {(['warp', 'bloat', 'pucker', 'twirl'] as const).map((m) => (
                <button key={m} className={`ps-btn ${mode === m ? 'primary' : ''}`} style={{ borderRadius: 4, justifyContent: 'center', textTransform: 'capitalize' }} onClick={() => setMode(m)}>
                  {m}
                </button>
              ))}
            </div>
            <div className="ps-slider-row"><div className="ps-slider-label"><span>Brush Size</span><span>{brushRadius}px</span></div><input type="range" min={12} max={180} value={brushRadius} onChange={(e) => setBrushRadius(Number(e.target.value))} /></div>
            <div className="ps-slider-row"><div className="ps-slider-label"><span>Pressure / Strength</span><span>{strength}%</span></div><input type="range" min={10} max={100} value={strength} onChange={(e) => setStrength(Number(e.target.value))} /></div>
          </aside>
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Cancel</button>
          <button className="ps-btn primary" onClick={() => onApply(work)}>OK</button>
        </div>
      </div>
    </div>
  );
};
