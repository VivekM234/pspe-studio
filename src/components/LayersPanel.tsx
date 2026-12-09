import React, { useEffect, useRef } from 'react';
import { Copy, Eye, EyeOff, Grid, Layers, Lock, Plus, Sparkles, SquareStack, Trash2, Unlock } from 'lucide-react';
import type { BlendMode, LayerNode } from '../engine/documentModel';
import { useEditorStore } from '../store/useEditorStore';

const BLEND_MODES: BlendMode[] = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'soft-light',
  'hard-light',
  'color-dodge',
  'color-burn',
  'difference',
  'exclusion',
  'hue',
  'color',
];

const LayerThumb: React.FC<{ layer: LayerNode }> = ({ layer }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const src = document.createElement('canvas');
    src.width = layer.width;
    src.height = layer.height;
    src.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(layer.pixels), layer.width, layer.height), 0, 0);
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(src, 0, 0, c.width, c.height);
  }, [layer.pixels, layer.width, layer.height]);

  return (
    <canvas
      ref={ref}
      width={30}
      height={22}
      style={{
        border: '1px solid #222',
        background: 'repeating-conic-gradient(#555 0% 25%, #888 0% 50%) 50% / 8px 8px',
        flexShrink: 0,
      }}
    />
  );
};

export const LayersPanel: React.FC = () => {
  const doc = useEditorStore((s) => s.getActiveDoc());
  const bottomTab = useEditorStore((s) => s.bottomTab);
  const setActiveLayerId = useEditorStore((s) => s.setActiveLayerId);
  const updateLayerMeta = useEditorStore((s) => s.updateLayerMeta);
  const addNewLayer = useEditorStore((s) => s.addNewLayer);
  const addLayerMask = useEditorStore((s) => s.addLayerMask);
  const duplicateActiveLayer = useEditorStore((s) => s.duplicateActiveLayer);
  const deleteActiveLayer = useEditorStore((s) => s.deleteActiveLayer);
  const mergeDownActiveLayer = useEditorStore((s) => s.mergeDownActiveLayer);
  const setActiveModal = useEditorStore((s) => s.setActiveModal);
  const setChannelVisibility = useEditorStore((s) => s.setChannelVisibility);
  const strokeActivePath = useEditorStore((s) => s.strokeActivePath);
  const makeSelectionFromActivePath = useEditorStore((s) => s.makeSelectionFromActivePath);
  const deleteActivePath = useEditorStore((s) => s.deleteActivePath);

  if (!doc) return <div style={{ color: '#888' }}>No active document.</div>;

  // Channels Tab
  if (bottomTab === 'channels') {
    const cv = doc.channelVisibility;
    const rows: Array<{ key: 'rgb' | 'r' | 'g' | 'b'; label: string; color: string; on: boolean }> = [
      { key: 'rgb', label: 'RGB Composite', color: '#ddd', on: cv.r && cv.g && cv.b },
      { key: 'r', label: 'Red', color: '#e34850', on: cv.r },
      { key: 'g', label: 'Green', color: '#2d9d78', on: cv.g },
      { key: 'b', label: 'Blue', color: '#31a8ff', on: cv.b },
    ];
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {rows.map((r) => (
          <div
            key={r.key}
            style={{ background: '#363636', border: '1px solid #262626', padding: '5px 8px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: 3 }}
          >
            <button
              className="ps-icon-btn"
              style={{ width: 20, height: 20, padding: 0 }}
              onClick={() => {
                if (r.key === 'rgb') {
                  const target = !(cv.r && cv.g && cv.b);
                  setChannelVisibility('r', target);
                  setChannelVisibility('g', target);
                  setChannelVisibility('b', target);
                } else {
                  setChannelVisibility(r.key, !r.on);
                }
              }}
            >
              {r.on ? <Eye size={12} /> : <EyeOff size={12} color="#666" />}
            </button>
            <span style={{ width: 12, height: 12, borderRadius: 2, background: r.color }} />
            <span>{r.label}</span>
          </div>
        ))}
      </div>
    );
  }

  // Paths Tab
  if (bottomTab === 'paths') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {doc.paths.length === 0 ? (
          <div style={{ color: 'var(--ps-text-muted)', fontSize: 11 }}>
            Use the Pen Tool (P) to draw a vector path.
          </div>
        ) : (
          doc.paths.map((p) => (
            <div key={p.id} style={{ background: '#363636', border: '1px solid #262626', padding: '6px 8px', borderRadius: 3 }}>
              <div style={{ fontWeight: 600 }}>{p.name} ({p.points.length} pts)</div>
              <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
                <button className="ps-btn" style={{ padding: '2px 8px', fontSize: 10 }} onClick={strokeActivePath}>Stroke</button>
                <button className="ps-btn" style={{ padding: '2px 8px', fontSize: 10 }} onClick={makeSelectionFromActivePath}>Make Selection</button>
                <button className="ps-btn" style={{ padding: '2px 8px', fontSize: 10 }} onClick={deleteActivePath}>Delete</button>
              </div>
            </div>
          ))
        )}
      </div>
    );
  }

  const activeLayer = doc.layers.find((l) => l.id === doc.activeLayerId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}>
      {/* Blend Mode, Opacity & Fill */}
      {activeLayer && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
            <select
              className="ps-select"
              value={activeLayer.blendMode}
              onChange={(e) => updateLayerMeta(activeLayer.id, { blendMode: e.target.value as BlendMode })}
            >
              {BLEND_MODES.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ fontSize: 10, minWidth: 46 }}>Op: {Math.round(activeLayer.opacity * 100)}%</span>
              <input type="range" min={0} max={100} value={Math.round(activeLayer.opacity * 100)} onChange={(e) => updateLayerMeta(activeLayer.id, { opacity: Number(e.target.value) / 100 })} style={{ width: '100%' }} />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingBottom: 4, borderBottom: '1px solid var(--ps-border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>Lock:</span>
              <button
                className={`ps-icon-btn ${activeLayer.lockTransparent ? 'active' : ''}`}
                onClick={() => updateLayerMeta(activeLayer.id, { lockTransparent: !activeLayer.lockTransparent })}
                title="Lock Transparent Pixels"
              >
                <Grid size={11} />
              </button>
              <button
                className={`ps-icon-btn ${activeLayer.locked ? 'active' : ''}`}
                onClick={() => updateLayerMeta(activeLayer.id, { locked: !activeLayer.locked })}
                title="Lock All"
              >
                {activeLayer.locked ? <Lock size={11} color="#e68619" /> : <Unlock size={11} />}
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 4, width: 132, flexShrink: 0 }}>
              <span style={{ fontSize: 10, whiteSpace: 'nowrap' }}>Fill: {Math.round((activeLayer.fillOpacity ?? 1) * 100)}%</span>
              <input type="range" min={0} max={100} value={Math.round((activeLayer.fillOpacity ?? 1) * 100)} onChange={(e) => updateLayerMeta(activeLayer.id, { fillOpacity: Number(e.target.value) / 100 })} style={{ width: '100%' }} />
            </div>
          </div>
        </>
      )}

      {/* Layer Stack */}
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }}>
        {[...doc.layers].reverse().map((layer) => {
          const isActive = layer.id === doc.activeLayerId;
          const hasFx = layer.effects && (layer.effects.dropShadow?.enabled || layer.effects.outerGlow?.enabled || layer.effects.stroke?.enabled || layer.effects.colorOverlay?.enabled);
          return (
            <div
              key={layer.id}
              onClick={() => setActiveLayerId(layer.id)}
              style={{
                background: isActive ? '#5a5a5a' : '#383838',
                border: `1px solid ${isActive ? '#888' : '#262626'}`,
                borderRadius: 3,
                padding: '4px 6px',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <button
                className="ps-icon-btn"
                style={{ width: 18, height: 18, padding: 0 }}
                onClick={(e) => {
                  e.stopPropagation();
                  updateLayerMeta(layer.id, { visible: !layer.visible });
                }}
              >
                {layer.visible ? <Eye size={12} /> : <EyeOff size={12} color="#777" />}
              </button>

              <LayerThumb layer={layer} />

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {layer.name}
                </div>
                <div style={{ fontSize: 9.5, color: 'var(--ps-text-muted)' }}>
                  {layer.kind.toUpperCase()} {layer.mask ? '• Mask' : ''}
                </div>
              </div>

              {hasFx && (
                <button
                  className="ps-icon-btn"
                  style={{ fontSize: 10, fontStyle: 'italic', color: '#ffd478', padding: '0 3px' }}
                  onClick={(e) => { e.stopPropagation(); setActiveModal('layer-style'); }}
                >
                  fx
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Photoshop Layers Footer */}
      <div style={{ borderTop: '1px solid var(--ps-border)', paddingTop: 5, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button className="ps-icon-btn" style={{ fontStyle: 'italic', fontWeight: 700 }} onClick={() => setActiveModal('layer-style')} title="Add Layer Style (fx)">
          fx
        </button>
        <button className="ps-icon-btn" onClick={addLayerMask} title="Add Layer Mask"><Layers size={13} /></button>
        <button className="ps-icon-btn" onClick={() => setActiveModal('adjust-dialog')} title="Adjust Active Layer"><Sparkles size={13} /></button>
        <button className="ps-icon-btn" onClick={() => addNewLayer()} title="Create a New Layer"><Plus size={14} /></button>
        <button className="ps-icon-btn" onClick={duplicateActiveLayer} title="Duplicate Layer"><Copy size={12} /></button>
        <button className="ps-icon-btn" onClick={mergeDownActiveLayer} title="Merge Down"><SquareStack size={13} /></button>
        <button className="ps-icon-btn" onClick={deleteActiveLayer} title="Delete Layer"><Trash2 size={13} /></button>
      </div>
    </div>
  );
};
