import React, { useEffect, useRef, useState } from 'react';
import { Eye, RotateCcw, X } from 'lucide-react';
import { DEFAULT_CAMERA_RAW, WebGLImageProcessor, type CameraRawParams } from './webglProcessor';

interface CameraRawModalProps {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  onClose: () => void;
  onApply: (outPixels: Uint8ClampedArray) => void;
}

const SLIDERS: Array<{ key: keyof CameraRawParams; label: string; min: number; max: number; step?: number }> = [
  { key: 'temp', label: 'Temp', min: -100, max: 100 },
  { key: 'tint', label: 'Tint', min: -100, max: 100 },
  { key: 'exposure', label: 'Exposure', min: -3, max: 3, step: 0.05 },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
  { key: 'highlights', label: 'Highlights', min: -100, max: 100 },
  { key: 'shadows', label: 'Shadows', min: -100, max: 100 },
  { key: 'whites', label: 'Whites', min: -100, max: 100 },
  { key: 'blacks', label: 'Blacks', min: -100, max: 100 },
  { key: 'texture', label: 'Texture', min: -100, max: 100 },
  { key: 'clarity', label: 'Clarity', min: -100, max: 100 },
  { key: 'dehaze', label: 'Dehaze', min: -100, max: 100 },
  { key: 'vibrance', label: 'Vibrance', min: -100, max: 100 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { key: 'vignette', label: 'Vignette', min: -100, max: 100 },
  { key: 'grain', label: 'Grain', min: 0, max: 100 },
];

export const CameraRawModal: React.FC<CameraRawModalProps> = ({ pixels, width, height, onClose, onApply }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const procRef = useRef<WebGLImageProcessor | null>(null);
  const [params, setParams] = useState<CameraRawParams>(DEFAULT_CAMERA_RAW);
  const [tab, setTab] = useState<'basic' | 'mask'>('basic');
  const [showOriginal, setShowOriginal] = useState(false);

  useEffect(() => {
    if (!canvasRef.current) return;
    const proc = new WebGLImageProcessor(canvasRef.current);
    proc.setRgbaPixels(pixels, width, height);
    proc.render(params);
    procRef.current = proc;
  }, [pixels, width, height]);

  useEffect(() => {
    procRef.current?.render(showOriginal ? DEFAULT_CAMERA_RAW : params);
  }, [params, showOriginal]);

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: '92vw', height: '88vh' }}>
        <div className="ps-modal-header">
          <span>Adobe Camera Raw Studio (WebGL2 + Local Masks)</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className={`ps-icon-btn ${showOriginal ? 'active' : ''}`}
              onMouseDown={() => setShowOriginal(true)}
              onMouseUp={() => setShowOriginal(false)}
              onMouseLeave={() => setShowOriginal(false)}
            >
              <Eye size={13} /> Before/After
            </button>
            <button className="ps-icon-btn" onClick={() => setParams(DEFAULT_CAMERA_RAW)}>
              <RotateCcw size={13} /> Reset
            </button>
            <button className="ps-icon-btn" onClick={onClose}>
              <X size={14} />
            </button>
          </div>
        </div>

        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <div
            style={{
              flex: 1,
              background: '#151515',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
              overflow: 'hidden',
            }}
          >
            <canvas
              ref={canvasRef}
              onClick={(e) => {
                if (params.localMaskType === 'none') return;
                const r = e.currentTarget.getBoundingClientRect();
                setParams({
                  ...params,
                  localMaskX: (e.clientX - r.left) / r.width,
                  localMaskY: (e.clientY - r.top) / r.height,
                });
              }}
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', cursor: params.localMaskType !== 'none' ? 'crosshair' : 'default' }}
            />
          </div>

          <aside
            style={{
              width: 295,
              background: 'var(--ps-bg-panel)',
              borderLeft: '1px solid var(--ps-border)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div style={{ display: 'flex', borderBottom: '1px solid var(--ps-border)' }}>
              <button
                className="ps-menu-trigger"
                style={{ flex: 1, padding: '8px', background: tab === 'basic' ? '#383838' : 'transparent' }}
                onClick={() => setTab('basic')}
              >
                Basic &amp; Detail
              </button>
              <button
                className="ps-menu-trigger"
                style={{ flex: 1, padding: '8px', background: tab === 'mask' ? '#383838' : 'transparent' }}
                onClick={() => setTab('mask')}
              >
                Local Gradient Mask
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
              {tab === 'basic' ? (
                SLIDERS.map((s) => (
                  <div className="ps-slider-row" key={s.key}>
                    <div className="ps-slider-label">
                      <span>{s.label}</span>
                      <span>{String(params[s.key])}</span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={s.step ?? 1}
                      value={Number(params[s.key])}
                      onChange={(e) => setParams({ ...params, [s.key]: Number(e.target.value) })}
                    />
                  </div>
                ))
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>
                    Click on the preview image to reposition the Radial or Linear gradient mask center.
                  </div>
                  <select
                    className="ps-select"
                    value={params.localMaskType}
                    onChange={(e) => setParams({ ...params, localMaskType: e.target.value as CameraRawParams['localMaskType'] })}
                  >
                    <option value="none">None (Disabled)</option>
                    <option value="radial">Radial Gradient Mask</option>
                    <option value="linear">Linear Sky/Horizon Gradient</option>
                  </select>

                  <div className="ps-slider-row">
                    <div className="ps-slider-label">
                      <span>Mask Radius / Feather</span>
                      <span>{Math.round(params.localMaskRadius * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={Math.round(params.localMaskRadius * 100)}
                      onChange={(e) => setParams({ ...params, localMaskRadius: Number(e.target.value) / 100 })}
                    />
                  </div>

                  <div className="ps-slider-row">
                    <div className="ps-slider-label">
                      <span>Local Exposure</span>
                      <span>{params.localMaskExposure}</span>
                    </div>
                    <input
                      type="range"
                      min={-2}
                      max={2}
                      step={0.05}
                      value={params.localMaskExposure}
                      onChange={(e) => setParams({ ...params, localMaskExposure: Number(e.target.value) })}
                    />
                  </div>

                  <div className="ps-slider-row">
                    <div className="ps-slider-label">
                      <span>Local Temp</span>
                      <span>{params.localMaskTemp}</span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={params.localMaskTemp}
                      onChange={(e) => setParams({ ...params, localMaskTemp: Number(e.target.value) })}
                    />
                  </div>

                  <div className="ps-slider-row">
                    <div className="ps-slider-label">
                      <span>Local Saturation</span>
                      <span>{params.localMaskSaturation}</span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={params.localMaskSaturation}
                      onChange={(e) => setParams({ ...params, localMaskSaturation: Number(e.target.value) })}
                    />
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="ps-btn primary"
            onClick={() => {
              if (!procRef.current) return;
              procRef.current.render(params);
              onApply(procRef.current.readPixels());
            }}
          >
            OK — Apply to Layer
          </button>
        </div>
      </div>
    </div>
  );
};
