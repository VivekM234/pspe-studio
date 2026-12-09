import React, { useState } from 'react';
import { applyLabChannelShift } from '../engine/colorSpace';
import { useEditorStore } from '../store/useEditorStore';
import { BrushSettingsPanel } from './RightPanels';

const SWATCH_COLORS = [
  '#000000', '#444444', '#888888', '#cccccc', '#ffffff', '#ff0000', '#ff8800', '#ffff00',
  '#88ff00', '#00ff00', '#00ff88', '#00ffff', '#0088ff', '#31a8ff', '#0000ff', '#8800ff',
  '#ff00ff', '#ff0088', '#7f0000', '#7f4400', '#7f7f00', '#007f00', '#007f7f', '#00007f',
  '#4b0082', '#d96b43', '#e6b89c', '#2d9d78', '#1473e6', '#e34850', '#f5c400', '#a64d79',
];

function hslToHex(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round((l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))) * 255);
  return `#${[f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

export const TopDockPanels: React.FC = () => {
  const topTab = useEditorStore((s) => s.topTab);
  const fgColor = useEditorStore((s) => s.fgColor);
  const setFgColor = useEditorStore((s) => s.setFgColor);
  const doc = useEditorStore((s) => s.getActiveDoc());
  const activeLayer = doc?.layers.find((l) => l.id === doc.activeLayerId);
  const updateLayerMeta = useEditorStore((s) => s.updateLayerMeta);
  const setHdrExposureEV = useEditorStore((s) => s.setHdrExposureEV);
  const commitLayerPixels = useEditorStore((s) => s.commitLayerPixels);

  const openAdjustmentDialog = useEditorStore((s) => s.openAdjustmentDialog);
  const quickInvert = useEditorStore((s) => s.quickInvertActiveLayer);
  const quickDesat = useEditorStore((s) => s.quickDesaturateActiveLayer);
  const setActiveModal = useEditorStore((s) => s.setActiveModal);

  const [hue, setHue] = useState(205);
  const [sat, setSat] = useState(90);
  const [lit, setLit] = useState(55);
  const [labL, setLabL] = useState(0);
  const [labA, setLabA] = useState(100);
  const [labB, setLabB] = useState(100);

  if (topTab === 'color') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            type="color"
            value={fgColor}
            onChange={(e) => setFgColor(e.target.value)}
            style={{ width: 34, height: 28, padding: 0, border: '1px solid #222', cursor: 'pointer' }}
          />
          <input
            className="ps-input"
            style={{ flex: 1, fontFamily: 'monospace' }}
            value={fgColor}
            onChange={(e) => setFgColor(e.target.value)}
          />
        </div>

        <div className="ps-slider-row">
          <div className="ps-slider-label"><span>H (Hue)</span><span>{hue}°</span></div>
          <input
            type="range"
            min={0}
            max={360}
            value={hue}
            onChange={(e) => {
              const h = Number(e.target.value);
              setHue(h);
              setFgColor(hslToHex(h, sat, lit));
            }}
            style={{ background: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)' }}
          />
        </div>

        <div className="ps-slider-row">
          <div className="ps-slider-label"><span>S (Saturation)</span><span>{sat}%</span></div>
          <input
            type="range"
            min={0}
            max={100}
            value={sat}
            onChange={(e) => {
              const s = Number(e.target.value);
              setSat(s);
              setFgColor(hslToHex(hue, s, lit));
            }}
          />
        </div>

        <div className="ps-slider-row">
          <div className="ps-slider-label"><span>L (Brightness)</span><span>{lit}%</span></div>
          <input
            type="range"
            min={0}
            max={100}
            value={lit}
            onChange={(e) => {
              const l = Number(e.target.value);
              setLit(l);
              setFgColor(hslToHex(hue, sat, l));
            }}
          />
        </div>
      </div>
    );
  }

  if (topTab === 'swatches') {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 3 }}>
        {SWATCH_COLORS.map((c) => (
          <button
            key={c}
            onClick={() => setFgColor(c)}
            title={c}
            style={{
              height: 20,
              background: c,
              border: fgColor.toLowerCase() === c ? '2px solid #fff' : '1px solid #222',
              borderRadius: 2,
              cursor: 'pointer',
            }}
          />
        ))}
      </div>
    );
  }

  if (topTab === 'adjustments') {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 8px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('brightness-contrast')}>Brightness / Contrast</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 8px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('levels')}>Levels (Ctrl+L)</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 8px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('curves')}>Curves (Ctrl+M)</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 8px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('hue-saturation')}>Hue / Saturation</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 8px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('color-balance')}>Color Balance</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 8px', justifyContent: 'center' }} onClick={quickDesat}>Black &amp; White</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 8px', justifyContent: 'center' }} onClick={quickInvert}>Invert (Ctrl+I)</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 8px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('threshold')}>Threshold</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 8px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('posterize')}>Posterize</button>
        <button className="ps-btn primary" style={{ borderRadius: 4, padding: '5px 8px', justifyContent: 'center' }} onClick={() => setActiveModal('camera-raw')}>Camera Raw</button>
      </div>
    );
  }

  if (topTab === 'brush-settings') {
    return <BrushSettingsPanel />;
  }

  // Properties tab
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {doc && activeLayer ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>X (px)</span>
              <input className="ps-input" type="number" value={activeLayer.x} onChange={(e) => updateLayerMeta(activeLayer.id, { x: Number(e.target.value) })} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>Y (px)</span>
              <input className="ps-input" type="number" value={activeLayer.y} onChange={(e) => updateLayerMeta(activeLayer.id, { y: Number(e.target.value) })} />
            </label>
          </div>

          <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>
            Canvas: {doc.width} × {doc.height} px • Mode: <strong style={{ color: '#fff' }}>{doc.colorMode}</strong>
          </div>

          {doc.colorMode === 'RGB/32 HDR' && (
            <div className="ps-slider-row">
              <div className="ps-slider-label"><span>32-Bit HDR Exposure (EV)</span><span>{doc.hdrExposureEV.toFixed(1)}</span></div>
              <input type="range" min={-4} max={4} step={0.1} value={doc.hdrExposureEV} onChange={(e) => setHdrExposureEV(Number(e.target.value))} />
            </div>
          )}

          {doc.colorMode === 'Lab/8' && (
            <div style={{ background: '#363636', padding: 8, borderRadius: 4, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontWeight: 600, color: 'var(--ps-ps-blue)' }}>CIE L*a*b* Channel Shift</div>
              <div className="ps-slider-row">
                <div className="ps-slider-label"><span>L* Lightness</span><span>{labL}</span></div>
                <input type="range" min={-40} max={40} value={labL} onChange={(e) => setLabL(Number(e.target.value))} />
              </div>
              <div className="ps-slider-row">
                <div className="ps-slider-label"><span>a* (Green-Red)</span><span>{labA}%</span></div>
                <input type="range" min={0} max={200} value={labA} onChange={(e) => setLabA(Number(e.target.value))} />
              </div>
              <div className="ps-slider-row">
                <div className="ps-slider-label"><span>b* (Blue-Yellow)</span><span>{labB}%</span></div>
                <input type="range" min={0} max={200} value={labB} onChange={(e) => setLabB(Number(e.target.value))} />
              </div>
              <button
                className="ps-btn primary"
                style={{ justifyContent: 'center' }}
                onClick={() => commitLayerPixels('Lab Channel Adjust', applyLabChannelShift(activeLayer.pixels, labL, labA / 100, labB / 100))}
              >
                Apply Lab Shift
              </button>
            </div>
          )}

          <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
            <button className="ps-btn" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setActiveModal('image-size')}>Image Size</button>
            <button className="ps-btn" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setActiveModal('studio-3d')}>3D Studio</button>
          </div>
        </>
      ) : (
        <div style={{ color: '#888' }}>No document selected</div>
      )}
    </div>
  );
};
