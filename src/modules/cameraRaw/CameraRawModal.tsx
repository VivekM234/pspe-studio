import React, { useEffect, useRef, useState } from 'react';
import { Eye, RotateCcw, X } from 'lucide-react';
import { DEFAULT_CAMERA_RAW, WebGLImageProcessor, type CameraRawParams } from './webglProcessor';

interface CameraRawModalProps {
  sourceBuffer: ArrayBuffer | null;
  onClose: () => void;
  onApply: (pngBuffer: ArrayBuffer) => Promise<void>;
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
  { key: 'clarity', label: 'Clarity', min: -100, max: 100 },
  { key: 'dehaze', label: 'Dehaze', min: -100, max: 100 },
  { key: 'vibrance', label: 'Vibrance', min: -100, max: 100 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { key: 'vignette', label: 'Vignette', min: -100, max: 100 },
  { key: 'grain', label: 'Grain', min: 0, max: 100 },
];

export const CameraRawModal: React.FC<CameraRawModalProps> = ({ sourceBuffer, onClose, onApply }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const procRef = useRef<WebGLImageProcessor | null>(null);
  const [params, setParams] = useState<CameraRawParams>(DEFAULT_CAMERA_RAW);
  const [showOriginal, setShowOriginal] = useState(false);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (!sourceBuffer || !canvasRef.current) return;
    const blob = new Blob([sourceBuffer], { type: 'image/png' });
    let cancelled = false;
    createImageBitmap(blob).then((bitmap) => {
      if (cancelled || !canvasRef.current) return;
      const proc = new WebGLImageProcessor(canvasRef.current);
      proc.setImage(bitmap);
      proc.render(params);
      procRef.current = proc;
    });
    return () => {
      cancelled = true;
    };
  }, [sourceBuffer]);

  useEffect(() => {
    if (!procRef.current) return;
    procRef.current.render(showOriginal ? DEFAULT_CAMERA_RAW : params);
  }, [params, showOriginal]);

  const handleApply = async () => {
    if (!procRef.current) return;
    setApplying(true);
    try {
      procRef.current.render(params);
      const out = await procRef.current.toPngBuffer();
      await onApply(out);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: '90vw', height: '86vh' }}>
        <div className="ps-modal-header">
          <span>Camera Raw Studio (WebGL2)</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className={`ps-icon-btn ${showOriginal ? 'active' : ''}`}
              onMouseDown={() => setShowOriginal(true)}
              onMouseUp={() => setShowOriginal(false)}
              onMouseLeave={() => setShowOriginal(false)}
              title="Hold to preview original"
            >
              <Eye size={13} /> Before/After
            </button>
            <button className="ps-icon-btn" onClick={() => setParams(DEFAULT_CAMERA_RAW)} title="Reset All">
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
              background: '#161616',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
              overflow: 'hidden',
            }}
          >
            <canvas
              ref={canvasRef}
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', boxShadow: '0 4px 20px rgba(0,0,0,0.6)' }}
            />
          </div>

          <aside
            style={{
              width: 280,
              background: 'var(--ps-bg-panel)',
              borderLeft: '1px solid var(--ps-border)',
              padding: 12,
              overflowY: 'auto',
            }}
          >
            {SLIDERS.map((s) => (
              <div className="ps-slider-row" key={s.key}>
                <div className="ps-slider-label">
                  <span>{s.label}</span>
                  <span>{params[s.key]}</span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step ?? 1}
                  value={params[s.key]}
                  onChange={(e) => setParams({ ...params, [s.key]: Number(e.target.value) })}
                />
              </div>
            ))}
          </aside>
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>
            Cancel
          </button>
          <button className="ps-btn primary" disabled={applying || !sourceBuffer} onClick={handleApply}>
            {applying ? 'Applying...' : 'OK — Push to Photopea'}
          </button>
        </div>
      </div>
    </div>
  );
};
