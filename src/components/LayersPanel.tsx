import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  CornerDownRight,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  FolderPlus,
  Grid,
  Layers,
  Lock,
  Plus,
  SlidersHorizontal,
  SquareStack,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { AdjustmentType, BlendMode, LayerNode } from '../engine/documentModel';
import { ADJUSTMENT_LABELS, ADJUSTMENT_TYPES } from '../engine/adjustmentEngine';
import { BLEND_MODE_GROUPS, BLEND_MODE_LABELS } from '../engine/blendModes';
import { SMART_FILTER_LABELS } from '../engine/smartObject';
import { buildDisplayRows, type MoveTarget } from '../engine/layerTree';
import { useEditorStore } from '../store/useEditorStore';

const THUMB_W = 30;
const THUMB_H = 22;

/** Nearest-neighbour thumbnail straight from the pixel buffer (no full-size canvas per layer). */
const LayerThumb: React.FC<{ layer: LayerNode }> = ({ layer }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const hasBuffer = layer.width > 0 && layer.height > 0 && layer.pixels.length === layer.width * layer.height * 4;
  useEffect(() => {
    const c = ref.current;
    if (!c || !hasBuffer) return;
    const img = new ImageData(THUMB_W, THUMB_H);
    for (let y = 0; y < THUMB_H; y++) {
      const sy = Math.min(layer.height - 1, Math.floor(((y + 0.5) * layer.height) / THUMB_H));
      for (let x = 0; x < THUMB_W; x++) {
        const sx = Math.min(layer.width - 1, Math.floor(((x + 0.5) * layer.width) / THUMB_W));
        const s = (sy * layer.width + sx) * 4;
        const d = (y * THUMB_W + x) * 4;
        img.data[d] = layer.pixels[s];
        img.data[d + 1] = layer.pixels[s + 1];
        img.data[d + 2] = layer.pixels[s + 2];
        img.data[d + 3] = layer.pixels[s + 3];
      }
    }
    c.getContext('2d')!.putImageData(img, 0, 0);
  }, [layer.pixels, layer.width, layer.height, hasBuffer]);

  const box: React.CSSProperties = {
    width: THUMB_W,
    height: THUMB_H,
    border: '1px solid #222',
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };

  if (layer.kind === 'group') {
    return <div style={{ ...box, background: '#2a2a2a' }}>{layer.collapsed ? <Folder size={14} color="#d8b66a" /> : <FolderOpen size={14} color="#d8b66a" />}</div>;
  }
  if (layer.kind === 'adjustment') {
    return <div style={{ ...box, background: '#2a2a2a' }}><SlidersHorizontal size={13} color="#9ec5ff" /></div>;
  }
  return (
    <canvas
      ref={ref}
      width={THUMB_W}
      height={THUMB_H}
      style={{ ...box, background: 'repeating-conic-gradient(#555 0% 25%, #888 0% 50%) 50% / 8px 8px' }}
    />
  );
};

type DropZone = 'above' | 'below' | 'into';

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

  const setLayerCollapsed = useEditorStore((s) => s.setLayerCollapsed);
  const addGroup = useEditorStore((s) => s.addGroup);
  const groupActiveLayer = useEditorStore((s) => s.groupActiveLayer);
  const ungroupActiveGroup = useEditorStore((s) => s.ungroupActiveGroup);
  const mergeGroupActive = useEditorStore((s) => s.mergeGroupActive);
  const moveLayerTo = useEditorStore((s) => s.moveLayerTo);
  const toggleClippingMask = useEditorStore((s) => s.toggleClippingMask);
  const convertToSmartObject = useEditorStore((s) => s.convertToSmartObject);
  const rasterizeActiveLayer = useEditorStore((s) => s.rasterizeActiveLayer);
  const addAdjustmentLayer = useEditorStore((s) => s.addAdjustmentLayer);
  const updateSmartFilter = useEditorStore((s) => s.updateSmartFilter);
  const pushHistory = useEditorStore((s) => s.pushHistory);

  const [renaming, setRenaming] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [hint, setHint] = useState<{ id: string; zone: DropZone } | null>(null);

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
  const rows = buildDisplayRows(doc.layers);
  const isGroup = activeLayer?.kind === 'group';
  const isPixel = !!activeLayer && (activeLayer.kind === 'raster' || activeLayer.kind === 'text' || activeLayer.kind === 'shape');

  const zoneFor = (e: React.DragEvent, layer: LayerNode): DropZone => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const t = (e.clientY - r.top) / Math.max(1, r.height);
    if (layer.kind === 'group') return t < 0.25 ? 'above' : t > 0.75 ? 'below' : 'into';
    return t < 0.5 ? 'above' : 'below';
  };

  const commitRename = (id: string, value: string) => {
    setRenaming(null);
    const name = value.trim();
    const cur = doc.layers.find((l) => l.id === id);
    if (name && cur && name !== cur.name) {
      updateLayerMeta(id, { name });
      pushHistory('Rename Layer');
    }
  };

  const smallBtn: React.CSSProperties = { padding: '2px 6px', fontSize: 10, borderRadius: 3 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}>
      {/* Blend Mode, Opacity & Fill */}
      {activeLayer && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
            <select
              className="ps-select"
              value={activeLayer.blendMode}
              disabled={activeLayer.kind === 'adjustment'}
              title={activeLayer.kind === 'adjustment' ? 'Adjustment layers always apply to the composite below them' : undefined}
              onChange={(e) => {
                updateLayerMeta(activeLayer.id, { blendMode: e.target.value as BlendMode });
                pushHistory('Blend Mode');
              }}
            >
              {isGroup && <option value="pass-through">{BLEND_MODE_LABELS['pass-through']}</option>}
              {BLEND_MODE_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.modes.map((m) => (
                    <option key={m} value={m}>{BLEND_MODE_LABELS[m]}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ fontSize: 10, minWidth: 46 }}>Op: {Math.round(activeLayer.opacity * 100)}%</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(activeLayer.opacity * 100)}
                onChange={(e) => updateLayerMeta(activeLayer.id, { opacity: Number(e.target.value) / 100 })}
                onPointerUp={() => pushHistory('Layer Opacity')}
                style={{ width: '100%' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingBottom: 4, borderBottom: '1px solid var(--ps-border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>Lock:</span>
              <button
                className={`ps-icon-btn ${activeLayer.lockTransparent ? 'active' : ''}`}
                onClick={() => updateLayerMeta(activeLayer.id, { lockTransparent: !activeLayer.lockTransparent })}
                title="Lock Transparent Pixels"
                disabled={!isPixel}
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

            <div style={{ display: 'flex', alignItems: 'center', gap: 4, width: 132, flexShrink: 0, opacity: activeLayer.kind === 'adjustment' ? 0.4 : 1 }}>
              <span style={{ fontSize: 10, whiteSpace: 'nowrap' }}>Fill: {Math.round((activeLayer.fillOpacity ?? 1) * 100)}%</span>
              <input
                type="range"
                min={0}
                max={100}
                disabled={activeLayer.kind === 'adjustment'}
                value={Math.round((activeLayer.fillOpacity ?? 1) * 100)}
                onChange={(e) => updateLayerMeta(activeLayer.id, { fillOpacity: Number(e.target.value) / 100 })}
                onPointerUp={() => pushHistory('Layer Fill')}
                style={{ width: '100%' }}
              />
            </div>
          </div>
        </>
      )}

      {/* Layer Tree */}
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }} onDragLeave={() => setHint(null)}>
        {rows.map(({ layer, depth, hasChildren }) => {
          const isActive = layer.id === doc.activeLayerId;
          const hasFx = layer.effects && (layer.effects.dropShadow?.enabled || layer.effects.outerGlow?.enabled || layer.effects.stroke?.enabled || layer.effects.colorOverlay?.enabled);
          const dropHere = hint?.id === layer.id && dragId !== layer.id ? hint.zone : null;
          const badges = [
            layer.kind === 'smart-object' ? 'Smart' : layer.kind === 'adjustment' ? 'Adj' : layer.kind === 'group' ? 'Group' : layer.kind.toUpperCase(),
            layer.mask ? (layer.maskEnabled === false ? 'Mask (off)' : 'Mask') : '',
            layer.vectorMask ? (layer.vectorMask.enabled ? 'Vector' : 'Vector (off)') : '',
            layer.clipToBelow ? 'Clipped' : '',
          ].filter(Boolean);

          return (
            <React.Fragment key={layer.id}>
              <div
                draggable={renaming !== layer.id}
                onDragStart={(e) => {
                  setDragId(layer.id);
                  e.dataTransfer.setData('text/plain', layer.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setHint(null);
                }}
                onDragOver={(e) => {
                  if (!dragId || dragId === layer.id) return;
                  e.preventDefault();
                  const zone = zoneFor(e, layer);
                  if (hint?.id !== layer.id || hint.zone !== zone) setHint({ id: layer.id, zone });
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = dragId;
                  const zone = hint?.zone ?? zoneFor(e, layer);
                  setDragId(null);
                  setHint(null);
                  if (!id || id === layer.id) return;
                  const target: MoveTarget =
                    zone === 'into' ? { kind: 'into', groupId: layer.id } : { kind: zone, refId: layer.id };
                  moveLayerTo(id, target);
                }}
                onClick={() => setActiveLayerId(layer.id)}
                style={{
                  background: isActive ? '#5a5a5a' : '#383838',
                  border: `1px solid ${isActive ? '#888' : '#262626'}`,
                  borderTop: dropHere === 'above' ? '2px solid #31a8ff' : undefined,
                  borderBottom: dropHere === 'below' ? '2px solid #31a8ff' : undefined,
                  outline: dropHere === 'into' ? '2px solid #31a8ff' : undefined,
                  borderRadius: 3,
                  padding: '4px 6px',
                  paddingLeft: 6 + depth * 14,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: 'pointer',
                  opacity: dragId === layer.id ? 0.45 : layer.visible ? 1 : 0.7,
                }}
              >
                {layer.kind === 'group' ? (
                  <button
                    className="ps-icon-btn"
                    style={{ width: 14, height: 18, padding: 0, visibility: hasChildren ? 'visible' : 'hidden' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setLayerCollapsed(layer.id, !layer.collapsed);
                    }}
                    title={layer.collapsed ? 'Expand group' : 'Collapse group'}
                  >
                    {layer.collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                  </button>
                ) : layer.clipToBelow ? (
                  <CornerDownRight size={12} color="#9ec5ff" style={{ flexShrink: 0 }} />
                ) : null}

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
                  {renaming === layer.id ? (
                    <input
                      className="ps-input"
                      autoFocus
                      defaultValue={layer.name}
                      style={{ width: '100%', fontSize: 11, padding: '0 3px' }}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={(e) => commitRename(layer.id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(layer.id, (e.target as HTMLInputElement).value);
                        if (e.key === 'Escape') setRenaming(null);
                        e.stopPropagation();
                      }}
                    />
                  ) : (
                    <div
                      style={{ fontWeight: 600, fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      onDoubleClick={() => setRenaming(layer.id)}
                      title="Double-click to rename"
                    >
                      {layer.name}
                    </div>
                  )}
                  <div style={{ fontSize: 9.5, color: 'var(--ps-text-muted)' }}>{badges.join(' • ')}</div>
                </div>

                {hasFx && (
                  <button
                    className="ps-icon-btn"
                    style={{ fontSize: 10, fontStyle: 'italic', color: '#ffd478', padding: '0 3px' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveLayerId(layer.id);
                      setActiveModal('layer-style');
                    }}
                  >
                    fx
                  </button>
                )}
              </div>

              {/* Smart filter stack (PS shows these as sub-rows under the smart object) */}
              {layer.kind === 'smart-object' &&
                layer.smartObject &&
                layer.smartObject.filters.map((f) => (
                  <div
                    key={f.id}
                    onClick={() => setActiveLayerId(layer.id)}
                    style={{ marginLeft: 26 + depth * 14, display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: f.enabled ? '#ccc' : '#777', padding: '1px 6px' }}
                  >
                    <button
                      className="ps-icon-btn"
                      style={{ width: 16, height: 16, padding: 0 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        updateSmartFilter(layer.id, f.id, { enabled: !f.enabled });
                        pushHistory('Toggle Smart Filter');
                      }}
                    >
                      {f.enabled ? <Eye size={11} /> : <EyeOff size={11} color="#777" />}
                    </button>
                    {SMART_FILTER_LABELS[f.spec.type]}
                  </div>
                ))}
            </React.Fragment>
          );
        })}
      </div>

      {/* Contextual layer actions */}
      {activeLayer && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {isPixel && <button className="ps-btn" style={smallBtn} onClick={groupActiveLayer} title="Group Layers (Ctrl+G)">Group</button>}
          {isGroup && <button className="ps-btn" style={smallBtn} onClick={ungroupActiveGroup} title="Ungroup (Ctrl+Shift+G)">Ungroup</button>}
          {isGroup && <button className="ps-btn" style={smallBtn} onClick={mergeGroupActive}>Merge Group</button>}
          {!isGroup && (
            <button className={`ps-btn ${activeLayer.clipToBelow ? 'primary' : ''}`} style={smallBtn} onClick={toggleClippingMask} title="Clipping Mask (Ctrl+Alt+G)">
              {activeLayer.clipToBelow ? 'Release Clip' : 'Clip to Below'}
            </button>
          )}
          {isPixel && <button className="ps-btn" style={smallBtn} onClick={convertToSmartObject}>Smart Object</button>}
          {(activeLayer.kind === 'smart-object' || activeLayer.kind === 'text') && (
            <button className="ps-btn" style={smallBtn} onClick={rasterizeActiveLayer}>Rasterize</button>
          )}
        </div>
      )}

      {/* Photoshop Layers Footer */}
      <div style={{ borderTop: '1px solid var(--ps-border)', paddingTop: 5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
        <button className="ps-icon-btn" style={{ fontStyle: 'italic', fontWeight: 700 }} onClick={() => setActiveModal('layer-style')} title="Add Layer Style (fx)">
          fx
        </button>
        <button className="ps-icon-btn" onClick={addLayerMask} title="Add Layer Mask"><Layers size={13} /></button>
        <select
          className="ps-select"
          value=""
          style={{ width: 62, fontSize: 10 }}
          title="New Fill or Adjustment Layer"
          onChange={(e) => {
            if (e.target.value) addAdjustmentLayer(e.target.value as AdjustmentType);
          }}
        >
          <option value="">Adj…</option>
          {ADJUSTMENT_TYPES.map((t) => (
            <option key={t} value={t}>{ADJUSTMENT_LABELS[t]}</option>
          ))}
        </select>
        <button className="ps-icon-btn" onClick={addGroup} title="Create a New Group"><FolderPlus size={13} /></button>
        <button className="ps-icon-btn" onClick={() => addNewLayer()} title="Create a New Layer"><Plus size={14} /></button>
        <button className="ps-icon-btn" onClick={duplicateActiveLayer} title="Duplicate Layer"><Copy size={12} /></button>
        <button className="ps-icon-btn" onClick={mergeDownActiveLayer} title="Merge Down (Ctrl+E)"><SquareStack size={13} /></button>
        <button className="ps-icon-btn" onClick={deleteActiveLayer} title="Delete Layer"><Trash2 size={13} /></button>
      </div>
    </div>
  );
};
