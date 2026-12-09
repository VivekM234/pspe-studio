import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  computeSelectionBounds,
  refineSelectionMask,
  selectColorRange,
  selectFocusArea,
} from '../../engine/selectionEngine';

interface SelectionModalProps {
  mode: 'color-range' | 'focus-area' | 'select-and-mask';
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  existingMask: Uint8ClampedArray | null;
  onClose: () => void;
  onApply: (mask: Uint8ClampedArray, bounds: ReturnType<typeof computeSelectionBounds>) => void;
}

export const SelectionModals: React.FC<SelectionModalProps> = ({
  mode,
  pixels,
  width,
  height,
  existingMask,
  onClose,
  onApply,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [targetColor, setTargetColor] = useState<[number, number, number]>([49, 168, 255]);
  const [fuzziness, setFuzziness] = useState(40);
  const [focusThresh, setFocusThresh] = useState(22);
  const [radius, setRadius] = useState(3);
  const [feather, setFeather] = useState(2);
  const [shiftEdge, setShiftEdge] = useState(0);
  const [mask, setMask] = useState<Uint8ClampedArray>(() => existingMask ?? new Uint8ClampedArray(width * height));

  useEffect(() => {
    let computed: Uint8ClampedArray;
    if (mode === 'color-range') {
      computed = selectColorRange(pixels, width, height, targetColor, fuzziness);
    } else if (mode === 'focus-area') {
      computed = selectFocusArea(pixels, width, height, focusThresh);
    } else {
      const base = existingMask ?? new Uint8ClampedArray(width * height).fill(255);
      computed = refineSelectionMask(base, pixels, width, height, { radius, feather, shiftEdge });
    }
    setMask(computed);

    if (canvasRef.current) {
      canvasRef.current.width = width;
      canvasRef.current.height = height;
      const view = new Uint8ClampedArray(width * height * 4);
      for (let i = 0; i < width * height; i++) {
        const m = computed[i] / 255;
        const p4 = i * 4;
        // White = selected, red-tinted dark = masked out
        view[p4] = Math.round(pixels[p4] * m + 160 * (1 - m) * 0.45);
        view[p4 + 1] = Math.round(pixels[p4 + 1] * m + 25 * (1 - m));
        view[p4 + 2] = Math.round(pixels[p4 + 2] * m + 25 * (1 - m));
        view[p4 + 3] = 255;
      }
      canvasRef.current.getContext('2d')!.putImageData(new ImageData(view, width, height), 0, 0);
    }
  }, [mode, pixels, width, height, existingMask, targetColor, fuzziness, focusThresh, radius, feather, shiftEdge]);

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: '82vw', height: '80vh' }}>
        <div className="ps-modal-header">
          <span>
            {mode === 'color-range' && 'Select > Color Range'}
            {mode === 'focus-area' && 'Select > Focus Area'}
            {mode === 'select-and-mask' && 'Select and Mask (Refine Hair & Edges)'}
          </span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>

        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <div style={{ flex: 1, background: '#151515', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14 }}>
            <canvas
              ref={canvasRef}
              onClick={(e) => {
                if (mode !== 'color-range') return;
                const r = e.currentTarget.getBoundingClientRect();
                const px = Math.max(0, Math.min(width - 1, Math.round(((e.clientX - r.left) / r.width) * width)));
                const py = Math.max(0, Math.min(height - 1, Math.round(((e.clientY - r.top) / r.height) * height)));
                const idx = (py * width + px) * 4;
                setTargetColor([pixels[idx], pixels[idx + 1], pixels[idx + 2]]);
              }}
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', cursor: mode === 'color-range' ? 'crosshair' : 'default' }}
            />
          </div>

          <aside style={{ width: 260, background: 'var(--ps-bg-panel)', borderLeft: '1px solid var(--ps-border)', padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {mode === 'color-range' && (
              <>
                <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>
                  Click anywhere on the preview to sample the target color.
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>Sampled:</span>
                  <div style={{ width: 24, height: 24, borderRadius: 4, background: `rgb(${targetColor.join(',')})`, border: '1px solid #fff' }} />
                </div>
                <div className="ps-slider-row">
                  <div className="ps-slider-label"><span>Fuzziness</span><span>{fuzziness}</span></div>
                  <input type="range" min={5} max={150} value={fuzziness} onChange={(e) => setFuzziness(Number(e.target.value))} />
                </div>
              </>
            )}

            {mode === 'focus-area' && (
              <>
                <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>
                  Detects sharp in-focus subjects vs blurred background using Sobel edge energy.
                </div>
                <div className="ps-slider-row">
                  <div className="ps-slider-label"><span>In-Focus Range</span><span>{focusThresh}</span></div>
                  <input type="range" min={4} max={80} value={focusThresh} onChange={(e) => setFocusThresh(Number(e.target.value))} />
                </div>
              </>
            )}

            {mode === 'select-and-mask' && (
              <>
                <div className="ps-slider-row">
                  <div className="ps-slider-label"><span>Edge Detection (Find Hair)</span><span>{radius}px</span></div>
                  <input type="range" min={0} max={10} value={radius} onChange={(e) => setRadius(Number(e.target.value))} />
                </div>
                <div className="ps-slider-row">
                  <div className="ps-slider-label"><span>Feather</span><span>{feather}px</span></div>
                  <input type="range" min={0} max={15} value={feather} onChange={(e) => setFeather(Number(e.target.value))} />
                </div>
                <div className="ps-slider-row">
                  <div className="ps-slider-label"><span>Shift Edge</span><span>{shiftEdge}%</span></div>
                  <input type="range" min={-50} max={50} value={shiftEdge} onChange={(e) => setShiftEdge(Number(e.target.value))} />
                </div>
              </>
            )}
          </aside>
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Cancel</button>
          <button
            className="ps-btn primary"
            onClick={() => onApply(mask, computeSelectionBounds(mask, width, height))}
          >
            OK — Set Selection
          </button>
        </div>
      </div>
    </div>
  );
};
