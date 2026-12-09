import React from 'react';
import { Copy, Eye, EyeOff, Layers, Lock, Plus, SquareStack, Trash2, Unlock } from 'lucide-react';
import type { BlendMode } from '../engine/documentModel';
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

export const LayersPanel: React.FC = () => {
  const doc = useEditorStore((s) => s.getActiveDoc());
  const setActiveLayerId = useEditorStore((s) => s.setActiveLayerId);
  const updateLayerMeta = useEditorStore((s) => s.updateLayerMeta);
  const addNewLayer = useEditorStore((s) => s.addNewLayer);
  const addLayerMask = useEditorStore((s) => s.addLayerMask);
  const duplicateActiveLayer = useEditorStore((s) => s.duplicateActiveLayer);
  const deleteActiveLayer = useEditorStore((s) => s.deleteActiveLayer);
  const mergeDownActiveLayer = useEditorStore((s) => s.mergeDownActiveLayer);

  if (!doc) return <div style={{ color: '#777' }}>No active document.</div>;

  const activeLayer = doc.layers.find((l) => l.id === doc.activeLayerId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 8 }}>
      {/* Blend Mode & Opacity */}
      {activeLayer && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <select
            className="ps-select"
            value={activeLayer.blendMode}
            onChange={(e) => updateLayerMeta(activeLayer.id, { blendMode: e.target.value as BlendMode })}
          >
            {BLEND_MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>
              {Math.round(activeLayer.opacity * 100)}%
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(activeLayer.opacity * 100)}
              onChange={(e) => updateLayerMeta(activeLayer.id, { opacity: Number(e.target.value) / 100 })}
              style={{ width: '100%' }}
            />
          </div>
        </div>
      )}

      {/* Layer Stack (Top-to-Bottom display) */}
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {[...doc.layers].reverse().map((layer) => {
          const isActive = layer.id === doc.activeLayerId;
          return (
            <div
              key={layer.id}
              onClick={() => setActiveLayerId(layer.id)}
              style={{
                background: isActive ? '#3f4f63' : '#242424',
                border: `1px solid ${isActive ? 'var(--ps-accent)' : 'var(--ps-border)'}`,
                borderRadius: 4,
                padding: '6px 8px',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <button
                className="ps-icon-btn"
                style={{ width: 20, height: 20, padding: 0 }}
                onClick={(e) => {
                  e.stopPropagation();
                  updateLayerMeta(layer.id, { visible: !layer.visible });
                }}
              >
                {layer.visible ? <Eye size={12} /> : <EyeOff size={12} color="#666" />}
              </button>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {layer.name}
                </div>
                <div style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>
                  {layer.kind.toUpperCase()} {layer.mask ? '• Mask' : ''}
                </div>
              </div>

              <button
                className="ps-icon-btn"
                style={{ width: 20, height: 20, padding: 0 }}
                onClick={(e) => {
                  e.stopPropagation();
                  updateLayerMeta(layer.id, { locked: !layer.locked });
                }}
                title="Lock Layer"
              >
                {layer.locked ? <Lock size={11} color="#e68619" /> : <Unlock size={11} color="#777" />}
              </button>
            </div>
          );
        })}
      </div>

      {/* Layer Footer Actions */}
      <div
        style={{
          borderTop: '1px solid var(--ps-border)',
          paddingTop: 6,
          display: 'flex',
          justifyContent: 'space-between',
        }}
      >
        <button className="ps-icon-btn" onClick={() => addNewLayer()} title="New Layer">
          <Plus size={14} />
        </button>
        <button className="ps-icon-btn" onClick={addLayerMask} title="Add Layer Mask">
          <Layers size={14} />
        </button>
        <button className="ps-icon-btn" onClick={duplicateActiveLayer} title="Duplicate Layer">
          <Copy size={14} />
        </button>
        <button className="ps-icon-btn" onClick={mergeDownActiveLayer} title="Merge Down">
          <SquareStack size={14} />
        </button>
        <button className="ps-icon-btn" onClick={deleteActiveLayer} title="Delete Layer">
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
};
