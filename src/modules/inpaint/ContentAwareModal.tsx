import React, { useEffect, useRef, useState } from 'react';
import { Brush, Eraser, Play, X } from 'lucide-react';
import { contentAwareFill } from '../../engine/inpaintEngine';

interface ContentAwareModalProps {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  selectionMask: Uint8ClampedArray;
  onClose: () => void;
  onApply: (outPixels: Uint8ClampedArray) => void;
}

export const ContentAwareModal: React.FC<ContentAwareModalProps> = ({
  pixels,
  width,
  height,
  selectionMask,
  onClose,
  onApply,
}) => {
  const previewRef = useRef<HTMLCanvasElement>(null);
  const [sampleMask, setSampleMask] = useState<Uint8ClampedArray>(() => {
    const m = new Uint8ClampedArray(width * height);
    for (let i = 0; i < m.length; i++) m[i] = selectionMask[i] < 128 ? 255 : 0;
    return m;
  });
  const [paintMode, setPaintMode] = useState<'add' | 'erase'>('erase');
  const [colorAdapt, setColorAdapt] = useState(0.45);
  const [rotationAdapt, setRotationAdapt] = useState(false);
  const [resultPixels, setResultPixels] = useState<Uint8ClampedArray>(() => pixels);
  const painting = useRef(false);

  const runPreview = () => {
    const out = contentAwareFill(pixels, width, height, selectionMask, sampleMask, {
      colorAdapt,
      rotationAdapt,
    });
    setResultPixels(out);
  };

  useEffect(() => {
    runPreview();
  }, []);

  useEffect(() => {
    if (!previewRef.current) return;
    const c = previewRef.current;
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d')!;
    const view = new Uint8ClampedArray(resultPixels);
    // Tint green sampling overlay lightly
    for (let i = 0; i < width * height; i++) {
      if (sampleMask[i] > 128 && selectionMask[i] < 64) {
        const p4 = i * 4;
        view[p4] = Math.round(view[p4] * 0.75);
        view[p4 + 1] = Math.min(255, Math.round(view[p4 + 1] * 0.75 + 65));
        view[p4 + 2] = Math.round(view[p4 + 2] * 0.75);
      }
    }
    ctx.putImageData(new ImageData(view, width, height), 0, 0);
  }, [resultPixels, sampleMask, selectionMask, width, height]);

  const paintSampleAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * width;
    const cy = ((e.clientY - rect.top) / rect.height) * height;
    const rad = Math.max(10, Math.round(Math.min(width, height) * 0.04));
    const next = new Uint8ClampedArray(sampleMask);
    for (let y = Math.max(0, Math.floor(cy - rad)); y <= Math.min(height - 1, Math.ceil(cy + rad)); y++) {
      for (let x = Math.max(0, Math.floor(cx - rad)); x <= Math.min(width - 1, Math.ceil(cx + rad)); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) {
          next[y * width + x] = paintMode === 'add' ? 255 : 0;
        }
      }
    }
    setSampleMask(next);
  };

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: '88vw', height: '84vh' }}>
        <div className="ps-modal-header">
          <span>Content-Aware Fill Workspace</span>
          <button className="ps-icon-btn" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <div style={{ flex: 1, background: '#151515', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14 }}>
            <canvas
              ref={previewRef}
              onPointerDown={(e) => {
                painting.current = true;
                paintSampleAt(e);
              }}
              onPointerMove={(e) => {
                if (painting.current) paintSampleAt(e);
              }}
              onPointerUp={() => {
                painting.current = false;
                runPreview();
              }}
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', cursor: 'crosshair' }}
            />
          </div>

          <aside style={{ width: 270, background: 'var(--ps-bg-panel)', borderLeft: '1px solid var(--ps-border)', padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>
              Green overlay marks the Sampling Area. Paint to include/exclude source pixels.
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className={`ps-btn ${paintMode === 'add' ? 'primary' : ''}`} onClick={() => setPaintMode('add')}>
                <Brush size={12} /> Add Sample
              </button>
              <button className={`ps-btn ${paintMode === 'erase' ? 'primary' : ''}`} onClick={() => setPaintMode('erase')}>
                <Eraser size={12} /> Exclude
              </button>
            </div>

            <div className="ps-slider-row">
              <div className="ps-slider-label">
                <span>Color Adaptation</span>
                <span>{Math.round(colorAdapt * 100)}%</span>
              </div>
              <input type="range" min={0} max={100} value={Math.round(colorAdapt * 100)} onChange={(e) => setColorAdapt(Number(e.target.value) / 100)} />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={rotationAdapt} onChange={(e) => setRotationAdapt(e.target.checked)} />
              <span>Rotation Adaptation</span>
            </label>

            <button className="ps-btn" onClick={runPreview}>
              <Play size={12} /> Recompute Preview
            </button>
          </aside>
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Cancel</button>
          <button className="ps-btn primary" onClick={() => onApply(resultPixels)}>OK — Apply Fill</button>
        </div>
      </div>
    </div>
  );
};
