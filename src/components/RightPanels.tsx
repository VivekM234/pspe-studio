import React, { useState } from 'react';
import { Brush, CircleDot, Play, Plus, Square, Trash2 } from 'lucide-react';
import { srgbToLab } from '../engine/colorSpace';
import { useEditorStore } from '../store/useEditorStore';

const GLYPHS = [
  '©', '®', '™', '§', '¶', '†', '‡', '•', '…', '—', '–', '«', '»', '‹', '›',
  '°', '±', '×', '÷', '≈', '≠', '≤', '≥', '∞', '∑', '∏', '√', '∫', '∂', '∆',
  'α', 'β', 'γ', 'δ', 'θ', 'λ', 'μ', 'π', 'σ', 'φ', 'ω', 'Ω',
  '→', '←', '↑', '↓', '↔', '⇒', '★', '☆', '✦', '✧', '♥', '♦', '♣', '♠', '♪', '♫',
];

export const BrushSettingsPanel: React.FC = () => {
  const brush = useEditorStore((s) => s.brush);
  const updateBrush = useEditorStore((s) => s.updateBrush);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontWeight: 600, color: 'var(--ps-ps-blue)' }}>Brush Dynamics &amp; Pose</div>

      <div className="ps-slider-row">
        <div className="ps-slider-label">
          <span>Roundness</span>
          <span>{Math.round(brush.roundness * 100)}%</span>
        </div>
        <input type="range" min={10} max={100} value={Math.round(brush.roundness * 100)} onChange={(e) => updateBrush({ roundness: Number(e.target.value) / 100 })} />
      </div>

      <div className="ps-slider-row">
        <div className="ps-slider-label">
          <span>Angle</span>
          <span>{brush.angle}°</span>
        </div>
        <input type="range" min={-180} max={180} value={brush.angle} onChange={(e) => updateBrush({ angle: Number(e.target.value) })} />
      </div>

      <div className="ps-slider-row">
        <div className="ps-slider-label">
          <span>Size Jitter</span>
          <span>{Math.round(brush.sizeJitter * 100)}%</span>
        </div>
        <input type="range" min={0} max={100} value={Math.round(brush.sizeJitter * 100)} onChange={(e) => updateBrush({ sizeJitter: Number(e.target.value) / 100 })} />
      </div>

      <div className="ps-slider-row">
        <div className="ps-slider-label">
          <span>Scatter</span>
          <span>{Math.round(brush.scatter * 100)}%</span>
        </div>
        <input type="range" min={0} max={200} value={Math.round(brush.scatter * 100)} onChange={(e) => updateBrush({ scatter: Number(e.target.value) / 100 })} />
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input type="checkbox" checked={brush.dualBrushEnabled} onChange={(e) => updateBrush({ dualBrushEnabled: e.target.checked })} />
        <span>Dual Brush (Combine 2 Tips)</span>
      </label>

      {brush.dualBrushEnabled && (
        <div className="ps-slider-row">
          <div className="ps-slider-label">
            <span>Dual Tip Ratio</span>
            <span>{Math.round(brush.dualSizeRatio * 100)}%</span>
          </div>
          <input type="range" min={20} max={150} value={Math.round(brush.dualSizeRatio * 100)} onChange={(e) => updateBrush({ dualSizeRatio: Number(e.target.value) / 100 })} />
        </div>
      )}

      <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input type="checkbox" checked={brush.textureEnabled} onChange={(e) => updateBrush({ textureEnabled: e.target.checked })} />
        <span>Texture Inside Stroke</span>
      </label>

      {brush.textureEnabled && (
        <select className="ps-select" value={brush.textureKind} onChange={(e) => updateBrush({ textureKind: e.target.value as typeof brush.textureKind })}>
          <option value="canvas">Canvas Weave</option>
          <option value="grain">Paper Grain</option>
          <option value="stipple">Stipple Dots</option>
        </select>
      )}

      <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input type="checkbox" checked={brush.wetEdges} onChange={(e) => updateBrush({ wetEdges: e.target.checked })} />
        <span>Wet Edges (Watercolor Rim)</span>
      </label>

      <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input type="checkbox" checked={brush.useStylusPose} onChange={(e) => updateBrush({ useStylusPose: e.target.checked })} />
        <span>Stylus Pose (Tilt / Pressure)</span>
      </label>
    </div>
  );
};

export const TypeGlyphsPanel: React.FC = () => {
  const doc = useEditorStore((s) => s.getActiveDoc());
  const activeLayer = doc?.layers.find((l) => l.id === doc.activeLayerId);
  const updateActiveTextProps = useEditorStore((s) => s.updateActiveTextProps);

  if (!activeLayer?.textProps) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ color: 'var(--ps-text-muted)' }}>Select or create a Text layer to edit Variable Font axes &amp; Glyphs.</div>
        <button className="ps-btn primary" onClick={() => doc && useEditorStore.getState().addTextLayerAt('Variable Type', doc.width * 0.25, doc.height * 0.4)}>
          Create Variable Type Layer
        </button>
      </div>
    );
  }

  const tp = activeLayer.textProps;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <textarea
        className="ps-input"
        rows={2}
        value={tp.text}
        onChange={(e) => updateActiveTextProps({ text: e.target.value })}
      />

      <div className="ps-slider-row">
        <div className="ps-slider-label">
          <span>Variable Weight (wght)</span>
          <span>{tp.weight}</span>
        </div>
        <input type="range" min={100} max={900} step={50} value={tp.weight} onChange={(e) => updateActiveTextProps({ weight: Number(e.target.value) })} />
      </div>

      <div className="ps-slider-row">
        <div className="ps-slider-label">
          <span>Variable Width (wdth)</span>
          <span>{tp.widthAxis}%</span>
        </div>
        <input type="range" min={50} max={200} value={tp.widthAxis} onChange={(e) => updateActiveTextProps({ widthAxis: Number(e.target.value) })} />
      </div>

      <div className="ps-slider-row">
        <div className="ps-slider-label">
          <span>Slant Axis (slnt)</span>
          <span>{tp.slantAxis}°</span>
        </div>
        <input type="range" min={-15} max={15} value={tp.slantAxis} onChange={(e) => updateActiveTextProps({ slantAxis: Number(e.target.value) })} />
      </div>

      <div className="ps-slider-row">
        <div className="ps-slider-label">
          <span>Tracking</span>
          <span>{tp.letterSpacing}px</span>
        </div>
        <input type="range" min={-10} max={40} value={tp.letterSpacing} onChange={(e) => updateActiveTextProps({ letterSpacing: Number(e.target.value) })} />
      </div>

      <div style={{ fontWeight: 600, fontSize: 11, color: 'var(--ps-text-muted)' }}>GLYPHS PANEL (Click to Insert)</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 3 }}>
        {GLYPHS.map((g) => (
          <button
            key={g}
            className="ps-icon-btn"
            style={{ justifyContent: 'center', height: 24, background: '#222', border: '1px solid var(--ps-border)' }}
            onClick={() => updateActiveTextProps({ text: tp.text + g })}
          >
            {g}
          </button>
        ))}
      </div>
    </div>
  );
};

export const HistoryPanel: React.FC = () => {
  const doc = useEditorStore((s) => s.getActiveDoc());
  const jumpHistory = useEditorStore((s) => s.jumpHistory);
  const setHistoryBrushIndex = useEditorStore((s) => s.setHistoryBrushIndex);

  if (!doc) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ fontSize: 11, color: 'var(--ps-text-muted)', marginBottom: 4 }}>
        Click state to restore; click Brush icon to set History / Art History Brush source.
      </div>
      {doc.history.map((h, i) => (
        <div
          key={h.id}
          onClick={() => jumpHistory(i)}
          style={{
            background: i === doc.historyIndex ? '#3f4f63' : '#242424',
            border: '1px solid var(--ps-border)',
            borderRadius: 3,
            padding: '5px 8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
          }}
        >
          <button
            className="ps-icon-btn"
            style={{ width: 20, height: 20, padding: 0 }}
            title="Set History Brush Source"
            onClick={(e) => {
              e.stopPropagation();
              setHistoryBrushIndex(i);
            }}
          >
            <Brush size={11} color={i === doc.historyBrushIndex ? '#31a8ff' : '#555'} />
          </button>
          <span style={{ flex: 1, marginLeft: 6, fontSize: 11 }}>{h.label}</span>
        </div>
      ))}
    </div>
  );
};

export const ActionsPanel: React.FC<{ onPlayAction: (actionId: string) => void }> = ({ onPlayAction }) => {
  const isRecording = useEditorStore((s) => s.isRecordingAction);
  const startRecording = useEditorStore((s) => s.startRecordingAction);
  const stopRecording = useEditorStore((s) => s.stopRecordingAction);
  const actions = useEditorStore((s) => s.actions);
  const deleteAction = useEditorStore((s) => s.deleteAction);
  const draftSteps = useEditorStore((s) => s.draftActionSteps);
  const [newName, setNewName] = useState('My Custom Action');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 4 }}>
        <input className="ps-input" style={{ flex: 1 }} value={newName} onChange={(e) => setNewName(e.target.value)} />
        {!isRecording ? (
          <button className="ps-btn" style={{ padding: '4px 10px' }} onClick={() => startRecording(newName)} title="Record Action">
            <CircleDot size={13} color="#e34850" /> Record
          </button>
        ) : (
          <button className="ps-btn primary" style={{ padding: '4px 10px' }} onClick={stopRecording} title="Stop Recording">
            <Square size={12} /> Stop ({draftSteps.length})
          </button>
        )}
      </div>

      {actions.map((a) => (
        <div
          key={a.id}
          style={{
            background: '#242424',
            border: '1px solid var(--ps-border)',
            borderRadius: 4,
            padding: '7px 9px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontWeight: 600 }}>{a.name}</div>
            <div style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>{a.steps.length} step(s)</div>
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className="ps-icon-btn" onClick={() => onPlayAction(a.id)} title="Play Action">
              <Play size={12} color="#2d9d78" />
            </button>
            <button className="ps-icon-btn" onClick={() => deleteAction(a.id)} title="Delete Action">
              <Trash2 size={12} />
            </button>
          </div>
        </div>
      ))}

      {actions.length === 0 && (
        <div style={{ color: '#777', fontSize: 11 }}>
          <Plus size={12} /> Click Record, run filters or adjustments, then Stop to save an Action.
        </div>
      )}
    </div>
  );
};

export const InfoPanel: React.FC = () => {
  const c = useEditorStore((s) => s.cursorInfo);
  const doc = useEditorStore((s) => s.getActiveDoc());
  const [L, a, b] = srgbToLab(c.r, c.g, c.b);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontFamily: 'monospace', fontSize: 11 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, background: '#363636', padding: 8, borderRadius: 4 }}>
        <div>R: {c.r}</div>
        <div>L*: {Math.round(L)}</div>
        <div>G: {c.g}</div>
        <div>a*: {Math.round(a)}</div>
        <div>B: {c.b}</div>
        <div>b*: {Math.round(b)}</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, background: '#363636', padding: 8, borderRadius: 4 }}>
        <div>X: {c.x} px</div>
        <div>Y: {c.y} px</div>
        <div>W: {doc?.width ?? 0}</div>
        <div>H: {doc?.height ?? 0}</div>
      </div>
    </div>
  );
};
