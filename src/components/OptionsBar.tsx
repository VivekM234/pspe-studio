import React from 'react';
import { Sliders, Sparkles, Wand2 } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';

export const OptionsBar: React.FC = () => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const brush = useEditorStore((s) => s.brush);
  const updateBrush = useEditorStore((s) => s.updateBrush);
  const wandTolerance = useEditorStore((s) => s.wandTolerance);
  const setWandTolerance = useEditorStore((s) => s.setWandTolerance);
  const setRightTab = useEditorStore((s) => s.setRightTab);
  const setActiveModal = useEditorStore((s) => s.setActiveModal);
  const doc = useEditorStore((s) => s.getActiveDoc());
  const activeLayer = doc?.layers.find((l) => l.id === doc.activeLayerId);
  const updateActiveTextProps = useEditorStore((s) => s.updateActiveTextProps);
  const addTextLayer = useEditorStore((s) => s.addTextLayer);
  const addShapeLayer = useEditorStore((s) => s.addShapeLayer);

  const isBrushLike = [
    'brush',
    'mixer-brush',
    'eraser',
    'history-brush',
    'art-history-brush',
    'color-replace',
    'clone',
  ].includes(activeTool);

  return (
    <div
      style={{
        height: 30,
        background: '#262626',
        borderBottom: '1px solid var(--ps-border)',
        display: 'flex',
        alignItems: 'center',
        padding: '0 10px',
        gap: 14,
        fontSize: 11,
        overflowX: 'auto',
      }}
    >
      <span style={{ color: 'var(--ps-ps-blue)', fontWeight: 600, textTransform: 'uppercase' }}>
        {activeTool.replace('-', ' ')}
      </span>

      <div style={{ width: 1, height: 16, background: 'var(--ps-border-subtle)' }} />

      {isBrushLike && (
        <>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span>Size: {brush.size}px</span>
            <input
              type="range"
              min={1}
              max={200}
              value={brush.size}
              onChange={(e) => updateBrush({ size: Number(e.target.value) })}
              style={{ width: 80 }}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span>Hardness: {Math.round(brush.hardness * 100)}%</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(brush.hardness * 100)}
              onChange={(e) => updateBrush({ hardness: Number(e.target.value) / 100 })}
              style={{ width: 65 }}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span>Opacity: {Math.round(brush.opacity * 100)}%</span>
            <input
              type="range"
              min={5}
              max={100}
              value={Math.round(brush.opacity * 100)}
              onChange={(e) => updateBrush({ opacity: Number(e.target.value) / 100 })}
              style={{ width: 65 }}
            />
          </label>

          {activeTool === 'mixer-brush' && (
            <>
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#8ad4ff' }}>
                <span>Wet: {Math.round(brush.mixerWetness * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(brush.mixerWetness * 100)}
                  onChange={(e) => updateBrush({ mixerWetness: Number(e.target.value) / 100 })}
                  style={{ width: 55 }}
                />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#8ad4ff' }}>
                <span>Load: {Math.round(brush.mixerLoad * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(brush.mixerLoad * 100)}
                  onChange={(e) => updateBrush({ mixerLoad: Number(e.target.value) / 100 })}
                  style={{ width: 55 }}
                />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#8ad4ff' }}>
                <span>Mix: {Math.round(brush.mixerMix * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(brush.mixerMix * 100)}
                  onChange={(e) => updateBrush({ mixerMix: Number(e.target.value) / 100 })}
                  style={{ width: 55 }}
                />
              </label>
            </>
          )}

          <button className="ps-icon-btn" onClick={() => setRightTab('brush-settings')}>
            <Sliders size={12} /> Brush Dynamics
          </button>
        </>
      )}

      {(activeTool === 'wand' || activeTool === 'object-select') && (
        <>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>Tolerance: {wandTolerance}</span>
            <input
              type="range"
              min={2}
              max={120}
              value={wandTolerance}
              onChange={(e) => setWandTolerance(Number(e.target.value))}
              style={{ width: 90 }}
            />
          </label>
          <button className="ps-icon-btn" onClick={() => setActiveModal('select-and-mask')}>
            <Wand2 size={12} /> Select and Mask...
          </button>
          <button className="ps-icon-btn" onClick={() => setActiveModal('color-range')}>
            Color Range...
          </button>
          <button className="ps-icon-btn" onClick={() => setActiveModal('focus-area')}>
            Focus Area...
          </button>
        </>
      )}

      {activeTool === 'text' && (
        <>
          <button className="ps-btn" style={{ padding: '2px 10px' }} onClick={() => addTextLayer('Photoshop Type')}>
            + New Text Layer
          </button>
          {activeLayer?.textProps && (
            <>
              <input
                className="ps-input"
                style={{ width: 130, padding: '2px 6px' }}
                value={activeLayer.textProps.fontFamily}
                onChange={(e) => updateActiveTextProps({ fontFamily: e.target.value })}
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span>Size</span>
                <input
                  className="ps-input"
                  type="number"
                  style={{ width: 52, padding: '2px 5px' }}
                  value={activeLayer.textProps.fontSize}
                  onChange={(e) => updateActiveTextProps({ fontSize: Math.max(6, Number(e.target.value)) })}
                />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span>Weight {activeLayer.textProps.weight}</span>
                <input
                  type="range"
                  min={100}
                  max={900}
                  step={50}
                  value={activeLayer.textProps.weight}
                  onChange={(e) => updateActiveTextProps({ weight: Number(e.target.value) })}
                  style={{ width: 65 }}
                />
              </label>
              <button className="ps-icon-btn" onClick={() => setRightTab('type-glyphs')}>
                Glyphs &amp; Variable Axes
              </button>
            </>
          )}
        </>
      )}

      {activeTool === 'shape' && (
        <>
          <button className="ps-btn" style={{ padding: '2px 10px' }} onClick={() => addShapeLayer('rect')}>
            + Rectangle
          </button>
          <button className="ps-btn" style={{ padding: '2px 10px' }} onClick={() => addShapeLayer('ellipse')}>
            + Ellipse
          </button>
          <button className="ps-btn" style={{ padding: '2px 10px' }} onClick={() => addShapeLayer('line')}>
            + Line
          </button>
        </>
      )}

      {doc?.selectionBounds && (
        <button
          className="ps-btn primary"
          style={{ marginLeft: 'auto', padding: '2px 10px', fontSize: 11 }}
          onClick={() => setActiveModal('generative-fill')}
        >
          <Sparkles size={12} /> Generative Fill
        </button>
      )}
    </div>
  );
};
