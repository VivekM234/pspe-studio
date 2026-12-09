import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  applyAddNoise,
  applyGaussianBlur,
  applyHighPass,
  applyMotionBlur,
  applyUnsharpMask,
} from '../../engine/filtersEngine';
import type { FilterKind } from '../../store/useEditorStore';

interface FilterDialogProps {
  kind: FilterKind;
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  selectionMask: Uint8ClampedArray | null;
  onClose: () => void;
  onApply: (label: string, outPixels: Uint8ClampedArray) => void;
}

export const FilterDialog: React.FC<FilterDialogProps> = ({
  kind,
  pixels,
  width,
  height,
  selectionMask,
  onClose,
  onApply,
}) => {
  const previewRef = useRef<HTMLCanvasElement>(null);
  const [radius, setRadius] = useState(4);
  const [angle, setAngle] = useState(0);
  const [distance, setDistance] = useState(14);
  const [amount, setAmount] = useState(120);
  const [threshold, setThreshold] = useState(0);
  const [noiseAmt, setNoiseAmt] = useState(18);
  const [mono, setMono] = useState(true);

  const result = useMemo(() => {
    switch (kind) {
      case 'gaussian-blur':
        return applyGaussianBlur(pixels, width, height, radius, selectionMask);
      case 'motion-blur':
        return applyMotionBlur(pixels, width, height, angle, distance, selectionMask);
      case 'unsharp-mask':
        return applyUnsharpMask(pixels, width, height, amount, radius, threshold, selectionMask);
      case 'high-pass':
        return applyHighPass(pixels, width, height, radius, selectionMask);
      case 'add-noise':
        return applyAddNoise(pixels, noiseAmt, mono, selectionMask);
    }
  }, [kind, pixels, width, height, selectionMask, radius, angle, distance, amount, threshold, noiseAmt, mono]);

  useEffect(() => {
    const c = previewRef.current;
    if (!c) return;
    c.width = width;
    c.height = height;
    c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(result), width, height), 0, 0);
  }, [result, width, height]);

  const titles: Record<FilterKind, string> = {
    'gaussian-blur': 'Gaussian Blur',
    'motion-blur': 'Motion Blur',
    'unsharp-mask': 'Unsharp Mask',
    'high-pass': 'High Pass',
    'add-noise': 'Add Noise',
  };

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: 720, height: '70vh' }}>
        <div className="ps-modal-header">
          <span>{titles[kind]}</span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>

        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <div style={{ flex: 1, background: '#191919', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
            <canvas ref={previewRef} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          </div>

          <aside style={{ width: 240, borderLeft: '1px solid var(--ps-border)', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(kind === 'gaussian-blur' || kind === 'high-pass') && (
              <div className="ps-slider-row"><div className="ps-slider-label"><span>Radius</span><span>{radius} px</span></div><input type="range" min={1} max={30} value={radius} onChange={(e) => setRadius(Number(e.target.value))} /></div>
            )}

            {kind === 'motion-blur' && (
              <>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Angle</span><span>{angle}°</span></div><input type="range" min={-180} max={180} value={angle} onChange={(e) => setAngle(Number(e.target.value))} /></div>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Distance</span><span>{distance} px</span></div><input type="range" min={2} max={50} value={distance} onChange={(e) => setDistance(Number(e.target.value))} /></div>
              </>
            )}

            {kind === 'unsharp-mask' && (
              <>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Amount</span><span>{amount}%</span></div><input type="range" min={10} max={300} value={amount} onChange={(e) => setAmount(Number(e.target.value))} /></div>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Radius</span><span>{radius} px</span></div><input type="range" min={1} max={15} value={radius} onChange={(e) => setRadius(Number(e.target.value))} /></div>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Threshold</span><span>{threshold}</span></div><input type="range" min={0} max={50} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} /></div>
              </>
            )}

            {kind === 'add-noise' && (
              <>
                <div className="ps-slider-row"><div className="ps-slider-label"><span>Amount</span><span>{noiseAmt}%</span></div><input type="range" min={1} max={80} value={noiseAmt} onChange={(e) => setNoiseAmt(Number(e.target.value))} /></div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}><input type="checkbox" checked={mono} onChange={(e) => setMono(e.target.checked)} /> Monochromatic</label>
              </>
            )}
          </aside>
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Cancel</button>
          <button className="ps-btn primary" onClick={() => onApply(titles[kind], new Uint8ClampedArray(result))}>OK</button>
        </div>
      </div>
    </div>
  );
};
