import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { LayerEffects } from '../../engine/documentModel';

interface LayerStyleModalProps {
  initial?: LayerEffects;
  onClose: () => void;
  onApply: (effects: LayerEffects) => void;
}

export const LayerStyleModal: React.FC<LayerStyleModalProps> = ({ initial, onClose, onApply }) => {
  const [dsEnabled, setDsEnabled] = useState(initial?.dropShadow?.enabled ?? true);
  const [dsColor, setDsColor] = useState(initial?.dropShadow?.color ?? '#000000');
  const [dsAngle, setDsAngle] = useState(initial?.dropShadow?.angle ?? 120);
  const [dsDist, setDsDist] = useState(initial?.dropShadow?.distance ?? 8);
  const [dsBlur, setDsBlur] = useState(initial?.dropShadow?.blur ?? 12);

  const [ogEnabled, setOgEnabled] = useState(initial?.outerGlow?.enabled ?? false);
  const [ogColor, setOgColor] = useState(initial?.outerGlow?.color ?? '#ffff99');
  const [ogBlur, setOgBlur] = useState(initial?.outerGlow?.blur ?? 14);

  const [stEnabled, setStEnabled] = useState(initial?.stroke?.enabled ?? false);
  const [stColor, setStColor] = useState(initial?.stroke?.color ?? '#ffffff');
  const [stSize, setStSize] = useState(initial?.stroke?.size ?? 4);

  const [coEnabled, setCoEnabled] = useState(initial?.colorOverlay?.enabled ?? false);
  const [coColor, setCoColor] = useState(initial?.colorOverlay?.color ?? '#31a8ff');
  const [coOp, setCoOp] = useState(Math.round((initial?.colorOverlay?.opacity ?? 0.6) * 100));

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: 520 }}>
        <div className="ps-modal-header">
          <span>Layer Style (fx)</span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>

        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
          <div style={{ background: '#333', padding: 10, borderRadius: 4 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
              <input type="checkbox" checked={dsEnabled} onChange={(e) => setDsEnabled(e.target.checked)} />
              <span>Drop Shadow</span>
              <input type="color" value={dsColor} onChange={(e) => setDsColor(e.target.value)} style={{ marginLeft: 'auto' }} />
            </label>
            {dsEnabled && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 8 }}>
                <label style={{ fontSize: 10 }}>Angle ({dsAngle}°)<input type="range" min={0} max={360} value={dsAngle} onChange={(e) => setDsAngle(Number(e.target.value))} style={{ width: '100%' }} /></label>
                <label style={{ fontSize: 10 }}>Distance ({dsDist}px)<input type="range" min={0} max={40} value={dsDist} onChange={(e) => setDsDist(Number(e.target.value))} style={{ width: '100%' }} /></label>
                <label style={{ fontSize: 10 }}>Size ({dsBlur}px)<input type="range" min={0} max={40} value={dsBlur} onChange={(e) => setDsBlur(Number(e.target.value))} style={{ width: '100%' }} /></label>
              </div>
            )}
          </div>

          <div style={{ background: '#333', padding: 10, borderRadius: 4 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
              <input type="checkbox" checked={ogEnabled} onChange={(e) => setOgEnabled(e.target.checked)} />
              <span>Outer Glow</span>
              <input type="color" value={ogColor} onChange={(e) => setOgColor(e.target.value)} style={{ marginLeft: 'auto' }} />
            </label>
            {ogEnabled && (
              <div className="ps-slider-row" style={{ marginTop: 6 }}>
                <div className="ps-slider-label"><span>Glow Blur</span><span>{ogBlur}px</span></div>
                <input type="range" min={2} max={50} value={ogBlur} onChange={(e) => setOgBlur(Number(e.target.value))} />
              </div>
            )}
          </div>

          <div style={{ background: '#333', padding: 10, borderRadius: 4 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
              <input type="checkbox" checked={stEnabled} onChange={(e) => setStEnabled(e.target.checked)} />
              <span>Stroke</span>
              <input type="color" value={stColor} onChange={(e) => setStColor(e.target.value)} style={{ marginLeft: 'auto' }} />
            </label>
            {stEnabled && (
              <div className="ps-slider-row" style={{ marginTop: 6 }}>
                <div className="ps-slider-label"><span>Size</span><span>{stSize}px</span></div>
                <input type="range" min={1} max={24} value={stSize} onChange={(e) => setStSize(Number(e.target.value))} />
              </div>
            )}
          </div>

          <div style={{ background: '#333', padding: 10, borderRadius: 4 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
              <input type="checkbox" checked={coEnabled} onChange={(e) => setCoEnabled(e.target.checked)} />
              <span>Color Overlay</span>
              <input type="color" value={coColor} onChange={(e) => setCoColor(e.target.value)} style={{ marginLeft: 'auto' }} />
            </label>
            {coEnabled && (
              <div className="ps-slider-row" style={{ marginTop: 6 }}>
                <div className="ps-slider-label"><span>Opacity</span><span>{coOp}%</span></div>
                <input type="range" min={5} max={100} value={coOp} onChange={(e) => setCoOp(Number(e.target.value))} />
              </div>
            )}
          </div>
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Cancel</button>
          <button
            className="ps-btn primary"
            onClick={() =>
              onApply({
                dropShadow: { enabled: dsEnabled, color: dsColor, opacity: 0.75, angle: dsAngle, distance: dsDist, blur: dsBlur },
                outerGlow: { enabled: ogEnabled, color: ogColor, opacity: 0.85, blur: ogBlur },
                stroke: { enabled: stEnabled, color: stColor, size: stSize, opacity: 1 },
                colorOverlay: { enabled: coEnabled, color: coColor, opacity: coOp / 100 },
              })
            }
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};
