import React, { useRef } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ADJUSTMENT_LABELS } from '../engine/adjustmentEngine';
import { SMART_FILTER_LABELS, SMART_FILTER_TYPES } from '../engine/smartObject';
import type { AdjustmentSpec, GradientStop, LayerNode, SmartFilterSpec } from '../engine/documentModel';
import { useEditorStore } from '../store/useEditorStore';

interface Field {
  key: string;
  label: string;
  min: number;
  max: number;
  step?: number;
}

const ADJUSTMENT_FIELDS: Partial<Record<AdjustmentSpec['type'], Field[]>> = {
  'brightness-contrast': [
    { key: 'brightness', label: 'Brightness', min: -100, max: 100 },
    { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
  ],
  levels: [
    { key: 'inBlack', label: 'Input black', min: 0, max: 250 },
    { key: 'gamma', label: 'Midtones (gamma)', min: 0.1, max: 4, step: 0.01 },
    { key: 'inWhite', label: 'Input white', min: 5, max: 255 },
    { key: 'outBlack', label: 'Output black', min: 0, max: 255 },
    { key: 'outWhite', label: 'Output white', min: 0, max: 255 },
  ],
  'hue-saturation': [
    { key: 'hue', label: 'Hue', min: -180, max: 180 },
    { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
    { key: 'lightness', label: 'Lightness', min: -100, max: 100 },
  ],
  'color-balance': [
    { key: 'cyanRed', label: 'Cyan – Red', min: -100, max: 100 },
    { key: 'magentaGreen', label: 'Magenta – Green', min: -100, max: 100 },
    { key: 'yellowBlue', label: 'Yellow – Blue', min: -100, max: 100 },
  ],
  'black-white': [
    { key: 'reds', label: 'Reds', min: -200, max: 300 },
    { key: 'yellows', label: 'Yellows', min: -200, max: 300 },
    { key: 'greens', label: 'Greens', min: -200, max: 300 },
    { key: 'cyans', label: 'Cyans', min: -200, max: 300 },
    { key: 'blues', label: 'Blues', min: -200, max: 300 },
    { key: 'magentas', label: 'Magentas', min: -200, max: 300 },
  ],
  vibrance: [
    { key: 'vibrance', label: 'Vibrance', min: -100, max: 100 },
    { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  ],
  exposure: [
    { key: 'exposure', label: 'Exposure (EV)', min: -5, max: 5, step: 0.05 },
    { key: 'offset', label: 'Offset', min: -0.5, max: 0.5, step: 0.005 },
    { key: 'gamma', label: 'Gamma', min: 0.1, max: 4, step: 0.01 },
  ],
  'photo-filter': [{ key: 'density', label: 'Density', min: 0, max: 100 }],
  threshold: [{ key: 'level', label: 'Threshold level', min: 1, max: 255 }],
  posterize: [{ key: 'levels', label: 'Levels', min: 2, max: 32 }],
};

const SMART_FILTER_FIELDS: Record<string, Field[]> = {
  'gaussian-blur': [{ key: 'radius', label: 'Radius (px)', min: 1, max: 60 }],
  'motion-blur': [
    { key: 'angle', label: 'Angle', min: -90, max: 90 },
    { key: 'distance', label: 'Distance', min: 1, max: 120 },
  ],
  'unsharp-mask': [
    { key: 'amount', label: 'Amount (%)', min: 1, max: 300 },
    { key: 'radius', label: 'Radius', min: 1, max: 30 },
    { key: 'threshold', label: 'Threshold', min: 0, max: 255 },
  ],
  'high-pass': [{ key: 'radius', label: 'Radius', min: 1, max: 60 }],
  'add-noise': [{ key: 'amount', label: 'Amount (%)', min: 1, max: 100 }],
};

const Slider: React.FC<{ field: Field; value: number; onChange: (v: number) => void; onCommit: () => void }> = ({ field, value, onChange, onCommit }) => (
  <label style={{ fontSize: 10, display: 'block' }}>
    <span style={{ display: 'flex', justifyContent: 'space-between' }}>
      <span>{field.label}</span>
      <span style={{ color: 'var(--ps-text-muted)' }}>{Number.isInteger(value) ? value : value.toFixed(2)}</span>
    </span>
    <input
      type="range"
      min={field.min}
      max={field.max}
      step={field.step ?? 1}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerUp={onCommit}
      onKeyUp={onCommit}
      style={{ width: '100%' }}
    />
  </label>
);

// ---------------------------------------------------------------------------------------------
// Curves editor (piecewise-linear, matches the renderer)
// ---------------------------------------------------------------------------------------------

const CurvesEditor: React.FC<{ points: Array<{ x: number; y: number }>; onChange: (p: Array<{ x: number; y: number }>) => void; onCommit: () => void }> = ({ points, onChange, onCommit }) => {
  const ref = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const SIZE = 200;
  const sorted = [...points].sort((a, b) => a.x - b.x);

  const toValue = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return {
      x: Math.round(Math.max(0, Math.min(255, ((e.clientX - r.left) / r.width) * 255))),
      y: Math.round(Math.max(0, Math.min(255, 255 - ((e.clientY - r.top) / r.height) * 255))),
    };
  };

  const onDown = (e: React.PointerEvent) => {
    const v = toValue(e);
    let idx = sorted.findIndex((p) => Math.hypot(p.x - v.x, p.y - v.y) < 12);
    let next = sorted;
    if (idx < 0) {
      next = [...sorted, v].sort((a, b) => a.x - b.x);
      idx = next.findIndex((p) => p === v);
    }
    drag.current = idx;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    onChange(next);
  };

  const onMove = (e: React.PointerEvent) => {
    if (drag.current === null) return;
    const v = toValue(e);
    const i = drag.current;
    const lo = i > 0 ? sorted[i - 1].x + 1 : 0;
    const hi = i < sorted.length - 1 ? sorted[i + 1].x - 1 : 255;
    // End points keep their x so the curve always spans the full range.
    const x = i === 0 ? sorted[0].x : i === sorted.length - 1 ? sorted[i].x : Math.max(lo, Math.min(hi, v.x));
    onChange(sorted.map((p, k) => (k === i ? { x, y: v.y } : p)));
  };

  const onUp = () => {
    if (drag.current !== null) onCommit();
    drag.current = null;
  };

  const remove = (i: number) => {
    if (i === 0 || i === sorted.length - 1) return;
    onChange(sorted.filter((_, k) => k !== i));
    onCommit();
  };

  const px = (v: number) => (v / 255) * SIZE;
  return (
    <svg
      ref={ref}
      width="100%"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      style={{ background: '#1d1d1d', border: '1px solid #111', touchAction: 'none', cursor: 'crosshair' }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
    >
      {[1, 2, 3].map((k) => (
        <g key={k} stroke="#333" strokeWidth={1}>
          <line x1={(k * SIZE) / 4} y1={0} x2={(k * SIZE) / 4} y2={SIZE} />
          <line x1={0} y1={(k * SIZE) / 4} x2={SIZE} y2={(k * SIZE) / 4} />
        </g>
      ))}
      <line x1={0} y1={SIZE} x2={SIZE} y2={0} stroke="#444" strokeDasharray="3 3" />
      <polyline fill="none" stroke="#ddd" strokeWidth={1.5} points={sorted.map((p) => `${px(p.x)},${SIZE - px(p.y)}`).join(' ')} />
      {sorted.map((p, i) => (
        <circle
          key={i}
          cx={px(p.x)}
          cy={SIZE - px(p.y)}
          r={4}
          fill="#31a8ff"
          stroke="#fff"
          onDoubleClick={() => remove(i)}
        />
      ))}
    </svg>
  );
};

// ---------------------------------------------------------------------------------------------
// Gradient map editor
// ---------------------------------------------------------------------------------------------

const GradientStops: React.FC<{ stops: GradientStop[]; onChange: (s: GradientStop[]) => void; onCommit: () => void }> = ({ stops, onChange, onCommit }) => {
  const css = `linear-gradient(90deg, ${[...stops].sort((a, b) => a.pos - b.pos).map((s) => `${s.color} ${Math.round(s.pos * 100)}%`).join(', ')})`;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ height: 14, background: css, border: '1px solid #111' }} />
      {stops.map((s, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <input type="color" value={s.color} onChange={(e) => onChange(stops.map((x, k) => (k === i ? { ...x, color: e.target.value } : x)))} onBlur={onCommit} style={{ width: 26, height: 20, padding: 0 }} />
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(s.pos * 100)}
            onChange={(e) => onChange(stops.map((x, k) => (k === i ? { ...x, pos: Number(e.target.value) / 100 } : x)))}
            onPointerUp={onCommit}
            style={{ flex: 1 }}
          />
          <button
            className="ps-icon-btn"
            disabled={stops.length <= 2}
            onClick={() => {
              onChange(stops.filter((_, k) => k !== i));
              onCommit();
            }}
          >
            <Trash2 size={11} />
          </button>
        </div>
      ))}
      <button
        className="ps-btn"
        style={{ padding: '2px 6px', fontSize: 10 }}
        onClick={() => {
          onChange([...stops, { pos: 0.5, color: '#808080' }]);
          onCommit();
        }}
      >
        <Plus size={11} /> Add stop
      </button>
    </div>
  );
};

// ---------------------------------------------------------------------------------------------
// Adjustment layer properties
// ---------------------------------------------------------------------------------------------

export const AdjustmentProperties: React.FC<{ layer: LayerNode }> = ({ layer }) => {
  const updateAdjustment = useEditorStore((s) => s.updateAdjustment);
  const pushHistory = useEditorStore((s) => s.pushHistory);
  const spec = layer.adjustment;
  if (!spec) return null;

  const label = ADJUSTMENT_LABELS[spec.type];
  const set = (patch: Partial<AdjustmentSpec>) => updateAdjustment(layer.id, { ...spec, ...patch } as AdjustmentSpec);
  const commit = () => pushHistory(label);
  const fields = ADJUSTMENT_FIELDS[spec.type] ?? [];
  const values = spec as unknown as Record<string, number>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
      <div style={{ fontWeight: 600, color: '#ddd' }}>{label} <span style={{ color: 'var(--ps-text-muted)', fontWeight: 400 }}>(adjustment layer)</span></div>

      {fields.map((f) => (
        <Slider key={f.key} field={f} value={values[f.key]} onChange={(v) => set({ [f.key]: v } as Partial<AdjustmentSpec>)} onCommit={commit} />
      ))}

      {spec.type === 'hue-saturation' && (
        <label style={{ fontSize: 10, display: 'flex', gap: 5, alignItems: 'center' }}>
          <input type="checkbox" checked={spec.colorize} onChange={(e) => { set({ colorize: e.target.checked }); commit(); }} /> Colorize
        </label>
      )}

      {spec.type === 'photo-filter' && (
        <>
          <label style={{ fontSize: 10, display: 'flex', gap: 6, alignItems: 'center' }}>
            Filter color
            <input type="color" value={spec.color} onChange={(e) => set({ color: e.target.value })} onBlur={commit} />
          </label>
          <label style={{ fontSize: 10, display: 'flex', gap: 5, alignItems: 'center' }}>
            <input type="checkbox" checked={spec.preserveLuminosity} onChange={(e) => { set({ preserveLuminosity: e.target.checked }); commit(); }} /> Preserve luminosity
          </label>
        </>
      )}

      {spec.type === 'curves' && <CurvesEditor points={spec.points} onChange={(points) => set({ points })} onCommit={commit} />}

      {spec.type === 'gradient-map' && (
        <>
          <GradientStops stops={spec.stops} onChange={(stops) => set({ stops })} onCommit={commit} />
          <label style={{ fontSize: 10, display: 'flex', gap: 5, alignItems: 'center' }}>
            <input type="checkbox" checked={spec.reverse} onChange={(e) => { set({ reverse: e.target.checked }); commit(); }} /> Reverse
          </label>
        </>
      )}

      {spec.type === 'invert' && <div style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>Inverts everything below this layer. No settings.</div>}

      <div style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>
        Affects every layer below it in the same group. Paint on its mask or use clipping to limit it.
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------------------------
// Smart object properties (smart filters)
// ---------------------------------------------------------------------------------------------

export const SmartObjectProperties: React.FC<{ layer: LayerNode }> = ({ layer }) => {
  const addSmartFilter = useEditorStore((s) => s.addSmartFilter);
  const updateSmartFilter = useEditorStore((s) => s.updateSmartFilter);
  const removeSmartFilter = useEditorStore((s) => s.removeSmartFilter);
  const rasterize = useEditorStore((s) => s.rasterizeActiveLayer);
  const pushHistory = useEditorStore((s) => s.pushHistory);
  const so = layer.smartObject;
  if (!so) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontWeight: 600, color: '#ddd' }}>Smart Object</div>
      <div style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>
        Source {so.sourceWidth}×{so.sourceHeight}px • transforms and filters are non-destructive.
      </div>

      <div style={{ display: 'flex', gap: 5 }}>
        <select
          className="ps-select"
          value=""
          style={{ flex: 1 }}
          onChange={(e) => e.target.value && addSmartFilter(e.target.value as (typeof SMART_FILTER_TYPES)[number])}
        >
          <option value="">Add smart filter…</option>
          {SMART_FILTER_TYPES.map((t) => (
            <option key={t} value={t}>{SMART_FILTER_LABELS[t]}</option>
          ))}
        </select>
        <button className="ps-btn" style={{ padding: '2px 8px', fontSize: 10 }} onClick={rasterize}>Rasterize</button>
      </div>

      {so.filters.length === 0 && <div style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>No smart filters yet.</div>}

      {so.filters.map((f) => {
        const fields = SMART_FILTER_FIELDS[f.spec.type] ?? [];
        const values = f.spec as unknown as Record<string, number>;
        return (
          <div key={f.id} style={{ background: '#2e2e2e', border: '1px solid #1b1b1b', borderRadius: 3, padding: 6, display: 'flex', flexDirection: 'column', gap: 5, opacity: f.enabled ? 1 : 0.6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input
                type="checkbox"
                checked={f.enabled}
                onChange={(e) => {
                  updateSmartFilter(layer.id, f.id, { enabled: e.target.checked });
                  pushHistory('Toggle Smart Filter');
                }}
              />
              <span style={{ flex: 1, fontWeight: 600, fontSize: 11 }}>{SMART_FILTER_LABELS[f.spec.type]}</span>
              <button className="ps-icon-btn" onClick={() => removeSmartFilter(layer.id, f.id)} title="Delete smart filter"><Trash2 size={11} /></button>
            </div>
            {fields.map((fd) => (
              <Slider
                key={fd.key}
                field={fd}
                value={values[fd.key]}
                onChange={(v) => updateSmartFilter(layer.id, f.id, { spec: { ...f.spec, [fd.key]: v } as SmartFilterSpec })}
                onCommit={() => pushHistory(`Edit ${SMART_FILTER_LABELS[f.spec.type]}`)}
              />
            ))}
            {f.spec.type === 'add-noise' && (
              <label style={{ fontSize: 10, display: 'flex', gap: 5, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={f.spec.monochromatic}
                  onChange={(e) => {
                    updateSmartFilter(layer.id, f.id, { spec: { ...f.spec, monochromatic: e.target.checked } as SmartFilterSpec });
                    pushHistory('Edit Add Noise');
                  }}
                />
                Monochromatic
              </label>
            )}
          </div>
        );
      })}
    </div>
  );
};

// ---------------------------------------------------------------------------------------------
// Group properties
// ---------------------------------------------------------------------------------------------

export const GroupProperties: React.FC<{ layer: LayerNode; childCount: number }> = ({ layer, childCount }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <div style={{ fontWeight: 600, color: '#ddd' }}>Group: {layer.name}</div>
    <div style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>
      {childCount} direct {childCount === 1 ? 'layer' : 'layers'} •{' '}
      {layer.blendMode === 'pass-through'
        ? 'Pass Through: children blend with everything below the group.'
        : 'Isolated: children are flattened first, then the group blends as one layer.'}
    </div>
  </div>
);
