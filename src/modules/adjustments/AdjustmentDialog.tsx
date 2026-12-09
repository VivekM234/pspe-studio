import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  adjustBrightnessContrast,
  adjustColorBalance,
  adjustCurves,
  adjustHueSaturation,
  adjustLevels,
  applyPosterize,
  applyThreshold,
  computeHistogram,
} from '../../engine/filtersEngine';
import type { AdjustmentKind } from '../../store/useEditorStore';

interface AdjustmentDialogProps {
  kind: AdjustmentKind;
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  selectionMask: Uint8ClampedArray | null;
  onClose: () => void;
  onApply: (label: string, outPixels: Uint8ClampedArray) => void;
}

export const AdjustmentDialog: React.FC<AdjustmentDialogProps> = ({
  kind,
  pixels,
  width,
  height,
  selectionMask,
  onClose,
  onApply,
}) => {
  const previewRef = useRef<HTMLCanvasElement>(null);

  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [inBlack, setInBlack] = useState(0);
  const [gamma, setGamma] = useState(1.0);
  const [inWhite, setInWhite] = useState(255);
  const [curveMidX, setCurveMidX] = useState(128);
  const [curveMidY, setCurveMidY] = useState(128);
  const [hue, setHue] = useState(0);
  const [sat, setSat] = useState(0);
  const [light, setLight] = useState(0);
  const [colorize, setColorize] = useState(false);
  const [cbRed, setCbRed] = useState(0);
  const [cbGreen, setCbGreen] = useState(0);
  const [cbBlue, setCbBlue] = useState(0);
  const [thresh, setThresh] = useState(128);
  const [posterLevels, setPosterLevels] = useState(4);

  const hist = useMemo(() => (kind === 'levels' ? computeHistogram(pixels) : null), [kind, pixels]);

  const result = useMemo(() => {
    switch (kind) {
      case 'brightness-contrast':
        return adjustBrightnessContrast(pixels, brightness, contrast, selectionMask);
      case 'levels':
        return adjustLevels(pixels, inBlack, gamma, inWhite, selectionMask);
      case 'curves':
        return adjustCurves(pixels, [{ x: 0, y: 0 }, { x: curveMidX, y: curveMidY }, { x: 255, y: 255 }], selectionMask);
      case 'hue-saturation':
        return adjustHueSaturation(pixels, hue, sat, light, colorize, selectionMask);
      case 'color-balance':
        return adjustColorBalance(pixels, cbRed, cbGreen, cbBlue, selectionMask);
      case 'threshold':
        return applyThreshold(pixels, thresh, selectionMask);
      case 'posterize':
        return applyPosterize(pixels, posterLevels, selectionMask);
    }
  }, [kind, pixels, selectionMask, brightness, contrast, inBlack, gamma, inWhite, curveMidX, curveMidY, hue, sat, light, colorize, cbRed, cbGreen, cbBlue, thresh, posterLevels]);

  useEffect(() => {
    const c = previewRef.current;
    if (!c) return;
    c.width = width;
    c.height = height;
    c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(result), width, height), 0, 0);
  }, [result, width, height]);

  const titleMap: Record<AdjustmentKind, string> = {
    'brightness-contrast': 'Brightness / Contrast',
    levels: 'Levels (Ctrl+L)',
    curves: 'Curves (Ctrl+M)',
    'hue-saturation': 'Hue / Saturation (Ctrl+U)',
    'color-balance': 'Color Balance (Ctrl+B)',
    threshold: 'Threshold',
    posterize: 'Posterize',
  };

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: 760, height: '74vh' }}>
        <div className="ps-modal-header">
          <span>{titleMap[kind]}</span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>

        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <div style={{ flex: 1, background: '#191919', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
            <canvas ref={previewRef} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          </div>

          <aside style={{ width: 260, borderLeft: '1px solid var(--ps-border)', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {kind === 'brightness-contrast' && (
              <>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Brightness</span><span>{brightness}</span></div><input type="range" min={-100} max={100} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} /></div>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Contrast</span><span>{contrast}</span></div><input type="range" min={-100} max={100} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} /></div>
              </>
            )}

            {kind === 'levels' && hist && (
              <>
                <svg viewBox="0 0 256 64" style={{ width: '100%', height: 64, background: '#222', border: '1px solid #444' }}>
                  {Array.from(hist).map((val, idx) => {
                    const maxVal = Math.max(1, ...Array.from(hist));
                    const h = (val / maxVal) * 60;
                    return <line key={idx} x1={idx} y1={64} x2={idx} y2={64 - h} stroke="#ccc" strokeWidth={1} />;
                  })}
                </svg>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Black Point</span><span>{inBlack}</span></div><input type="range" min={0} max={200} value={inBlack} onChange={(e) => setInBlack(Number(e.target.value))} /></div>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Midtone Gamma</span><span>{gamma.toFixed(2)}</span></div><input type="range" min={20} max={300} value={Math.round(gamma * 100)} onChange={(e) => setGamma(Number(e.target.value) / 100)} /></div>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>White Point</span><span>{inWhite}</span></div><input type="range" min={60} max={255} value={inWhite} onChange={(e) => setInWhite(Number(e.target.value))} /></div>
              </>
            )}

            {kind === 'curves' && (
              <>
                <svg
                  viewBox="0 0 255 255"
                  style={{ width: '100%', height: 180, background: '#222', border: '1px solid #444', cursor: 'crosshair' }}
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setCurveMidX(Math.round(((e.clientX - r.left) / r.width) * 255));
                    setCurveMidY(Math.round((1 - (e.clientY - r.top) / r.height) * 255));
                  }}
                >
                  <line x1={0} y1={255} x2={255} y2={0} stroke="#444" strokeDasharray="4" />
                  <polyline fill="none" stroke="#31a8ff" strokeWidth={3} points={`0,255 ${curveMidX},${255 - curveMidY} 255,0`} />
                  <circle cx={curveMidX} cy={255 - curveMidY} r={6} fill="#fff" stroke="#1473e6" strokeWidth={2} />
                </svg>
                <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>Click curve grid to bend midtones ({curveMidX}, {curveMidY}).</div>
              </>
            )}

            {kind === 'hue-saturation' && (
              <>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Hue</span><span>{hue}°</span></div><input type="range" min={-180} max={180} value={hue} onChange={(e) => setHue(Number(e.target.value))} /></div>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Saturation</span><span>{sat}</span></div><input type="range" min={-100} max={100} value={sat} onChange={(e) => setSat(Number(e.target.value))} /></div>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Lightness</span><span>{light}</span></div><input type="range" min={-100} max={100} value={light} onChange={(e) => setLight(Number(e.target.value))} /></div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}><input type="checkbox" checked={colorize} onChange={(e) => setColorize(e.target.checked)} /> Colorize</label>
              </>
            )}

            {kind === 'color-balance' && (
              <>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Cyan / Red</span><span>{cbRed}</span></div><input type="range" min={-100} max={100} value={cbRed} onChange={(e) => setCbRed(Number(e.target.value))} /></div>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Magenta / Green</span><span>{cbGreen}</span></div><input type="range" min={-100} max={100} value={cbGreen} onChange={(e) => setCbGreen(Number(e.target.value))} /></div>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Yellow / Blue</span><span>{cbBlue}</span></div><input type="range" min={-100} max={100} value={cbBlue} onChange={(e) => setCbBlue(Number(e.target.value))} /></div>
              </>
            )}

            {kind === 'threshold' && (
              <div className="ps-slider-row"><div className="ps-slider-label"><span>Threshold Level</span><span>{thresh}</span></div><input type="range" min={1} max={254} value={thresh} onChange={(e) => setThresh(Number(e.target.value))} /></div>
            )}

            {kind === 'posterize' && (
              <div className="ps-slider-row"><div className="ps-slider-label"><span>Levels</span><span>{posterLevels}</span></div><input type="range" min={2} max={16} value={posterLevels} onChange={(e) => setPosterLevels(Number(e.target.value))} /></div>
            )}
          </aside>
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Cancel</button>
          <button className="ps-btn primary" onClick={() => onApply(titleMap[kind], new Uint8ClampedArray(result))}>OK</button>
        </div>
      </div>
    </div>
  );
};
