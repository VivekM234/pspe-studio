import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { applyColorize, applyDepthBlur, applySkinSmoothing } from '../../engine/inpaintEngine';

interface NeuralFiltersModalProps {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  onClose: () => void;
  onApply: (outPixels: Uint8ClampedArray) => void;
}

export const NeuralFiltersModal: React.FC<NeuralFiltersModalProps> = ({
  pixels,
  width,
  height,
  onClose,
  onApply,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [skinOn, setSkinOn] = useState(false);
  const [skinSmooth, setSkinSmooth] = useState(65);
  const [colorizeOn, setColorizeOn] = useState(false);
  const [colorizeWarmth, setColorizeWarmth] = useState(50);
  const [depthOn, setDepthOn] = useState(false);
  const [depthFocalY, setDepthFocalY] = useState(55);
  const [depthBlur, setDepthBlur] = useState(6);
  const [output, setOutput] = useState<Uint8ClampedArray>(pixels);

  useEffect(() => {
    let cur = new Uint8ClampedArray(pixels);
    if (skinOn) cur = new Uint8ClampedArray(applySkinSmoothing(cur, width, height, skinSmooth / 100));
    if (colorizeOn) cur = new Uint8ClampedArray(applyColorize(cur, width, height, colorizeWarmth / 100, 0.72));
    if (depthOn) cur = new Uint8ClampedArray(applyDepthBlur(cur, width, height, depthFocalY / 100, 0.22, depthBlur, 0.14));
    setOutput(cur);

    if (canvasRef.current) {
      canvasRef.current.width = width;
      canvasRef.current.height = height;
      canvasRef.current.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(cur), width, height), 0, 0);
    }
  }, [skinOn, skinSmooth, colorizeOn, colorizeWarmth, depthOn, depthFocalY, depthBlur, pixels, width, height]);

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: '86vw', height: '82vh' }}>
        <div className="ps-modal-header">
          <span>Neural Filters Workspace</span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>

        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <div style={{ flex: 1, background: '#151515', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14 }}>
            <canvas ref={canvasRef} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          </div>

          <aside style={{ width: 280, background: 'var(--ps-bg-panel)', borderLeft: '1px solid var(--ps-border)', padding: 12, display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto' }}>
            <div style={{ background: '#242424', padding: 10, borderRadius: 4 }}>
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 600 }}>
                <span>Skin Smoothing</span>
                <input type="checkbox" checked={skinOn} onChange={(e) => setSkinOn(e.target.checked)} />
              </label>
              {skinOn && (
                <div className="ps-slider-row" style={{ marginTop: 8 }}>
                  <div className="ps-slider-label"><span>Smoothness</span><span>{skinSmooth}%</span></div>
                  <input type="range" min={10} max={100} value={skinSmooth} onChange={(e) => setSkinSmooth(Number(e.target.value))} />
                </div>
              )}
            </div>

            <div style={{ background: '#242424', padding: 10, borderRadius: 4 }}>
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 600 }}>
                <span>Colorize (B&amp;W → Color)</span>
                <input type="checkbox" checked={colorizeOn} onChange={(e) => setColorizeOn(e.target.checked)} />
              </label>
              {colorizeOn && (
                <div className="ps-slider-row" style={{ marginTop: 8 }}>
                  <div className="ps-slider-label"><span>Warmth Bias</span><span>{colorizeWarmth}%</span></div>
                  <input type="range" min={0} max={100} value={colorizeWarmth} onChange={(e) => setColorizeWarmth(Number(e.target.value))} />
                </div>
              )}
            </div>

            <div style={{ background: '#242424', padding: 10, borderRadius: 4 }}>
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 600 }}>
                <span>Depth Blur (Bokeh)</span>
                <input type="checkbox" checked={depthOn} onChange={(e) => setDepthOn(e.target.checked)} />
              </label>
              {depthOn && (
                <>
                  <div className="ps-slider-row" style={{ marginTop: 8 }}>
                    <div className="ps-slider-label"><span>Focal Plane Y</span><span>{depthFocalY}%</span></div>
                    <input type="range" min={10} max={90} value={depthFocalY} onChange={(e) => setDepthFocalY(Number(e.target.value))} />
                  </div>
                  <div className="ps-slider-row">
                    <div className="ps-slider-label"><span>Blur Strength</span><span>{depthBlur}px</span></div>
                    <input type="range" min={2} max={14} value={depthBlur} onChange={(e) => setDepthBlur(Number(e.target.value))} />
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Cancel</button>
          <button className="ps-btn primary" onClick={() => onApply(output)}>OK — Apply Filters</button>
        </div>
      </div>
    </div>
  );
};
