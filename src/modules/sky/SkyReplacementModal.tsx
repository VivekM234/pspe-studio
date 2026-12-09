import React, { useEffect, useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { replaceSky } from '../../engine/inpaintEngine';

interface SkyReplacementModalProps {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  onClose: () => void;
  onApply: (outPixels: Uint8ClampedArray) => void;
}

type SkyPreset = 'golden-sunset' | 'blue-day' | 'dramatic-storm' | 'pink-twilight';

function generatePresetSky(preset: SkyPreset, width: number, height: number): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, height * 0.75);
  if (preset === 'golden-sunset') {
    grad.addColorStop(0, '#1e355e');
    grad.addColorStop(0.5, '#d96b43');
    grad.addColorStop(1, '#ffd478');
  } else if (preset === 'dramatic-storm') {
    grad.addColorStop(0, '#1b222c');
    grad.addColorStop(0.6, '#435061');
    grad.addColorStop(1, '#98a6b5');
  } else if (preset === 'pink-twilight') {
    grad.addColorStop(0, '#2a225a');
    grad.addColorStop(0.55, '#a64d79');
    grad.addColorStop(1, '#f7b2bd');
  } else {
    grad.addColorStop(0, '#1c64c7');
    grad.addColorStop(0.6, '#6cb2eb');
    grad.addColorStop(1, '#dceefb');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  return ctx.getImageData(0, 0, width, height).data;
}

export const SkyReplacementModal: React.FC<SkyReplacementModalProps> = ({
  pixels,
  width,
  height,
  onClose,
  onApply,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [preset, setPreset] = useState<SkyPreset>('golden-sunset');
  const [customSky, setCustomSky] = useState<Uint8ClampedArray | null>(null);
  const [relight, setRelight] = useState(45);
  const [tempShift, setTempShift] = useState(0);
  const [result, setResult] = useState<Uint8ClampedArray>(pixels);

  useEffect(() => {
    const sky = customSky ?? generatePresetSky(preset, width, height);
    const out = replaceSky(pixels, width, height, sky, relight / 100, tempShift);
    setResult(out);
    if (canvasRef.current) {
      canvasRef.current.width = width;
      canvasRef.current.height = height;
      canvasRef.current.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(out), width, height), 0, 0);
    }
  }, [preset, customSky, relight, tempShift, pixels, width, height]);

  const handleUploadSky = async () => {
    const paths = await window.desktopAPI?.openFiles([{ name: 'Sky Image', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]);
    if (!paths || paths.length === 0) return;
    const buf = await window.desktopAPI!.readBuffer(paths[0]);
    const bmp = await createImageBitmap(new Blob([buf]));
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    c.getContext('2d')!.drawImage(bmp, 0, 0, width, height);
    setCustomSky(c.getContext('2d')!.getImageData(0, 0, width, height).data);
  };

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: '86vw', height: '82vh' }}>
        <div className="ps-modal-header">
          <span>Sky Replacement &amp; Foreground Relighting</span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>

        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <div style={{ flex: 1, background: '#151515', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14 }}>
            <canvas ref={canvasRef} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          </div>

          <aside style={{ width: 260, background: 'var(--ps-bg-panel)', borderLeft: '1px solid var(--ps-border)', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <select
              className="ps-select"
              value={preset}
              onChange={(e) => {
                setCustomSky(null);
                setPreset(e.target.value as SkyPreset);
              }}
            >
              <option value="golden-sunset">Golden Hour Sunset</option>
              <option value="blue-day">Crisp Blue Day</option>
              <option value="dramatic-storm">Dramatic Storm Clouds</option>
              <option value="pink-twilight">Pink Twilight</option>
            </select>

            <button className="ps-btn" onClick={handleUploadSky}>
              <Upload size={13} /> Import Custom Sky...
            </button>

            <div className="ps-slider-row">
              <div className="ps-slider-label">
                <span>Foreground Relighting</span>
                <span>{relight}%</span>
              </div>
              <input type="range" min={0} max={100} value={relight} onChange={(e) => setRelight(Number(e.target.value))} />
            </div>

            <div className="ps-slider-row">
              <div className="ps-slider-label">
                <span>Sky Temperature</span>
                <span>{tempShift}</span>
              </div>
              <input type="range" min={-80} max={80} value={tempShift} onChange={(e) => setTempShift(Number(e.target.value))} />
            </div>
          </aside>
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Cancel</button>
          <button className="ps-btn primary" onClick={() => onApply(result)}>OK — Replace Sky</button>
        </div>
      </div>
    </div>
  );
};
