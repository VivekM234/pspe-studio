import React, { useRef, useState } from 'react';
import { useEditorStore } from '../store/useEditorStore';

const SWATCH_COLORS = [
  '#000000', '#333333', '#666666', '#999999', '#cccccc', '#ffffff', '#ff0000', '#ff6600',
  '#ffcc00', '#99ff00', '#00ff33', '#00ffcc', '#0099ff', '#31a8ff', '#0033ff', '#7700ff',
  '#cc00ff', '#ff0088', '#7f0000', '#7f3300', '#7f6600', '#007f1a', '#00667f', '#00197f',
  '#4b0082', '#d9b391', '#c78c62', '#8f593c', '#2d9d78', '#1473e6', '#e34850', '#a64d79',
];

const GRADIENT_PRESETS = [
  { name: 'Warm Sunset', stops: ['#ff6a00', '#ee0979'] },
  { name: 'Ocean Blue', stops: ['#1473e6', '#31a8ff'] },
  { name: 'Emerald Mint', stops: ['#11998e', '#38ef7d'] },
  { name: 'Noir Monochrome', stops: ['#111111', '#eeeeee'] },
  { name: 'Twilight', stops: ['#2a225a', '#f7b2bd'] },
  { name: 'Gold Dust', stops: ['#b78628', '#f5e19c'] },
];

const PATTERN_PRESETS: Array<{ id: 'checker' | 'stripes' | 'dots' | 'grid'; name: string }> = [
  { id: 'checker', name: 'Checkerboard' },
  { id: 'stripes', name: 'Diagonal Stripes' },
  { id: 'dots', name: 'Polka Dots' },
  { id: 'grid', name: 'Studio Grid' },
];

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export const TopColorPanel: React.FC = () => {
  const topTab = useEditorStore((s) => s.topTab);
  const fgColor = useEditorStore((s) => s.fgColor);
  const bgColor = useEditorStore((s) => s.bgColor);
  const setFgColor = useEditorStore((s) => s.setFgColor);
  const setBgColor = useEditorStore((s) => s.setBgColor);
  const swapColors = useEditorStore((s) => s.swapColors);
  const doc = useEditorStore((s) => s.getActiveDoc());
  const commitLayerPixels = useEditorStore((s) => s.commitLayerPixels);

  const [hue, setHue] = useState(28);
  const [sat, setSat] = useState(0.33);
  const [val, setVal] = useState(0.85);
  const boxRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);

  const pickSB = (clientX: number, clientY: number) => {
    if (!boxRef.current) return;
    const r = boxRef.current.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - r.top) / r.height));
    setSat(s);
    setVal(v);
    setFgColor(hsvToHex(hue, s, v));
  };

  const pickHue = (clientY: number) => {
    if (!hueRef.current) return;
    const r = hueRef.current.getBoundingClientRect();
    const h = Math.max(0, Math.min(360, Math.round(((clientY - r.top) / r.height) * 360)));
    setHue(h);
    setFgColor(hsvToHex(h, sat, val));
  };

  const applyGradientFill = (stops: string[], name: string) => {
    if (!doc) return;
    const layer = doc.layers.find((l) => l.id === doc.activeLayerId);
    if (!layer || layer.locked) return;
    const c = document.createElement('canvas');
    c.width = doc.width;
    c.height = doc.height;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, doc.width, doc.height);
    grad.addColorStop(0, stops[0]);
    grad.addColorStop(1, stops[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, doc.width, doc.height);
    commitLayerPixels(`Gradient: ${name}`, ctx.getImageData(0, 0, doc.width, doc.height).data);
  };

  const applyPatternFill = (kind: 'checker' | 'stripes' | 'dots' | 'grid', name: string) => {
    if (!doc) return;
    const layer = doc.layers.find((l) => l.id === doc.activeLayerId);
    if (!layer || layer.locked) return;
    const tile = document.createElement('canvas');
    tile.width = 24;
    tile.height = 24;
    const tCtx = tile.getContext('2d')!;
    tCtx.fillStyle = bgColor;
    tCtx.fillRect(0, 0, 24, 24);
    tCtx.fillStyle = fgColor;
    tCtx.strokeStyle = fgColor;
    if (kind === 'checker') {
      tCtx.fillRect(0, 0, 12, 12);
      tCtx.fillRect(12, 12, 12, 12);
    } else if (kind === 'stripes') {
      tCtx.lineWidth = 4;
      tCtx.beginPath();
      tCtx.moveTo(-4, 24);
      tCtx.lineTo(24, -4);
      tCtx.moveTo(4, 28);
      tCtx.lineTo(28, 4);
      tCtx.stroke();
    } else if (kind === 'dots') {
      tCtx.beginPath();
      tCtx.arc(12, 12, 5, 0, Math.PI * 2);
      tCtx.fill();
    } else {
      tCtx.lineWidth = 1.5;
      tCtx.strokeRect(0, 0, 24, 24);
    }
    const c = document.createElement('canvas');
    c.width = doc.width;
    c.height = doc.height;
    const ctx = c.getContext('2d')!;
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, doc.width, doc.height);
      commitLayerPixels(`Pattern: ${name}`, ctx.getImageData(0, 0, doc.width, doc.height).data);
    }
  };

  if (topTab === 'swatches') {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 3 }}>
        {SWATCH_COLORS.map((c) => (
          <button
            key={c}
            onClick={() => setFgColor(c)}
            title={c}
            style={{
              height: 18,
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

  if (topTab === 'gradients') {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        {GRADIENT_PRESETS.map((g) => (
          <button
            key={g.name}
            onClick={() => applyGradientFill(g.stops, g.name)}
            title={`Apply ${g.name}`}
            style={{
              height: 28,
              background: `linear-gradient(135deg, ${g.stops[0]}, ${g.stops[1]})`,
              border: '1px solid #222',
              borderRadius: 3,
              color: '#fff',
              textShadow: '0 1px 2px rgba(0,0,0,0.8)',
              fontSize: 10,
              cursor: 'pointer',
            }}
          >
            {g.name}
          </button>
        ))}
      </div>
    );
  }

  if (topTab === 'patterns') {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        {PATTERN_PRESETS.map((p) => (
          <button
            key={p.id}
            className="ps-btn"
            style={{ borderRadius: 4, justifyContent: 'center', fontSize: 10.5 }}
            onClick={() => applyPatternFill(p.id, p.name)}
          >
            {p.name}
          </button>
        ))}
      </div>
    );
  }

  // Exact Photoshop 2026 Color Panel (FG/BG boxes + 2D Saturation/Brightness field + Vertical Rainbow Hue strip)
  const pureHue = hsvToHex(hue, 1, 1);

  return (
    <div style={{ display: 'flex', gap: 8, height: '100%', alignItems: 'stretch' }}>
      {/* Left FG / BG Stacked Boxes */}
      <div style={{ width: 32, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ position: 'relative', width: 30, height: 32 }}>
          <input
            type="color"
            value={bgColor}
            onChange={(e) => setBgColor(e.target.value)}
            title="Background Color"
            style={{ position: 'absolute', right: 0, bottom: 0, width: 18, height: 18, padding: 0, border: '1px solid #1b1b1b', cursor: 'pointer' }}
          />
          <input
            type="color"
            value={fgColor}
            onChange={(e) => setFgColor(e.target.value)}
            title="Foreground Color"
            style={{ position: 'absolute', left: 0, top: 0, width: 20, height: 20, padding: 0, border: '1px solid #eee', cursor: 'pointer', zIndex: 2 }}
          />
        </div>
        <button className="ps-icon-btn" style={{ fontSize: 9.5, padding: '0 3px' }} onClick={swapColors} title="Swap FG/BG">
          ⇄
        </button>
        <div style={{ fontSize: 9, fontFamily: 'monospace', color: '#aaa' }}>{fgColor}</div>
      </div>

      {/* 2D Saturation/Brightness Gradient Square */}
      <div
        ref={boxRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pickSB(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) pickSB(e.clientX, e.clientY);
        }}
        style={{
          flex: 1,
          minHeight: 112,
          position: 'relative',
          borderRadius: 2,
          border: '1px solid #222',
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pureHue})`,
          cursor: 'crosshair',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: `${sat * 100}%`,
            top: `${(1 - val) * 100}%`,
            transform: 'translate(-50%, -50%)',
            width: 10,
            height: 10,
            borderRadius: '50%',
            border: '1.5px solid #fff',
            boxShadow: '0 0 0 1px #000',
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* Vertical Hue Strip */}
      <div
        ref={hueRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pickHue(e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) pickHue(e.clientY);
        }}
        style={{
          width: 16,
          minHeight: 112,
          position: 'relative',
          borderRadius: 2,
          border: '1px solid #222',
          background: 'linear-gradient(to bottom, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)',
          cursor: 'ns-resize',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: `${(hue / 360) * 100}%`,
            left: -2,
            right: -2,
            height: 4,
            transform: 'translateY(-50%)',
            border: '1.5px solid #fff',
            boxShadow: '0 0 2px #000',
            pointerEvents: 'none',
          }}
        />
      </div>
    </div>
  );
};
