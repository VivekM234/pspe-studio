import React from 'react';
import { Check, Sliders, Sparkles, Wand2, X } from 'lucide-react';
import { useEditorStore, type SelectionCombineMode } from '../store/useEditorStore';

const FONT_LIST = [
  'Segoe UI',
  'Arial',
  'Georgia',
  'Times New Roman',
  'Courier New',
  'Verdana',
  'Impact',
  'Trebuchet MS',
];

export const OptionsBar: React.FC = () => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const brush = useEditorStore((s) => s.brush);
  const updateBrush = useEditorStore((s) => s.updateBrush);
  const wandTolerance = useEditorStore((s) => s.wandTolerance);
  const setWandTolerance = useEditorStore((s) => s.setWandTolerance);
  const selectionMode = useEditorStore((s) => s.selectionMode);
  const setSelectionMode = useEditorStore((s) => s.setSelectionMode);
  const gradientType = useEditorStore((s) => s.gradientType);
  const setGradientType = useEditorStore((s) => s.setGradientType);
  const shapeType = useEditorStore((s) => s.shapeType);
  const setShapeType = useEditorStore((s) => s.setShapeType);
  const shapeStrokeWidth = useEditorStore((s) => s.shapeStrokeWidth);
  const setShapeStrokeWidth = useEditorStore((s) => s.setShapeStrokeWidth);

  const setTopTab = useEditorStore((s) => s.setTopTab);
  const setDrawerTab = useEditorStore((s) => s.setDrawerTab);
  const setActiveModal = useEditorStore((s) => s.setActiveModal);

  const doc = useEditorStore((s) => s.getActiveDoc());
  const activeLayer = doc?.layers.find((l) => l.id === doc.activeLayerId);
  const updateActiveTextProps = useEditorStore((s) => s.updateActiveTextProps);
  const addTextLayerAt = useEditorStore((s) => s.addTextLayerAt);

  const isFreeTransforming = useEditorStore((s) => s.isFreeTransforming);
  const beginFreeTransform = useEditorStore((s) => s.beginFreeTransform);
  const commitFreeTransform = useEditorStore((s) => s.commitFreeTransform);
  const cancelFreeTransform = useEditorStore((s) => s.cancelFreeTransform);

  const cropDraft = useEditorStore((s) => s.cropDraft);
  const commitCropDraft = useEditorStore((s) => s.commitCropDraft);
  const cancelCropDraft = useEditorStore((s) => s.cancelCropDraft);

  const closeActivePath = useEditorStore((s) => s.closeActivePath);
  const strokeActivePath = useEditorStore((s) => s.strokeActivePath);
  const makeSelectionFromActivePath = useEditorStore((s) => s.makeSelectionFromActivePath);

  const isBrushLike = [
    'brush',
    'pencil',
    'mixer-brush',
    'eraser',
    'history-brush',
    'art-history-brush',
    'color-replace',
    'clone',
    'spot-healing',
    'blur-brush',
    'sharpen-brush',
    'smudge',
    'dodge',
    'burn',
    'sponge',
  ].includes(activeTool);

  const isSelectionTool = ['marquee-rect', 'marquee-ellipse', 'lasso', 'wand', 'object-select'].includes(activeTool);

  return (
    <div className="ps-options-bar">
      <span style={{ color: 'var(--ps-ps-blue)', fontWeight: 600, textTransform: 'capitalize', minWidth: 90 }}>
        {activeTool.replace(/-/g, ' ')}
      </span>

      <div style={{ width: 1, height: 16, background: '#5e5e5e' }} />

      {activeTool === 'move' && !isFreeTransforming && (
        <button className="ps-icon-btn" onClick={beginFreeTransform}>
          Show Transform Controls (Ctrl+T)
        </button>
      )}

      {isFreeTransforming && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ color: '#ffd478' }}>Free Transform Active</span>
          <button className="ps-btn primary" style={{ padding: '2px 8px' }} onClick={commitFreeTransform}>
            <Check size={12} /> Commit
          </button>
          <button className="ps-btn" style={{ padding: '2px 8px' }} onClick={cancelFreeTransform}>
            <X size={12} /> Cancel
          </button>
        </div>
      )}

      {activeTool === 'crop' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span>Drag on canvas to define crop region</span>
          {cropDraft && (
            <>
              <span style={{ color: '#8ad4ff' }}>
                ({Math.round(cropDraft.w)} × {Math.round(cropDraft.h)} px)
              </span>
              <button className="ps-btn primary" style={{ padding: '2px 8px' }} onClick={commitCropDraft}>
                <Check size={12} /> Crop
              </button>
              <button className="ps-btn" style={{ padding: '2px 8px' }} onClick={cancelCropDraft}>
                <X size={12} /> Cancel
              </button>
            </>
          )}
        </div>
      )}

      {isBrushLike && (
        <>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span>Size: {brush.size}px</span>
            <input type="range" min={1} max={200} value={brush.size} onChange={(e) => updateBrush({ size: Number(e.target.value) })} style={{ width: 75 }} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span>Hard: {Math.round(brush.hardness * 100)}%</span>
            <input type="range" min={0} max={100} value={Math.round(brush.hardness * 100)} onChange={(e) => updateBrush({ hardness: Number(e.target.value) / 100 })} style={{ width: 60 }} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span>Opacity: {Math.round(brush.opacity * 100)}%</span>
            <input type="range" min={5} max={100} value={Math.round(brush.opacity * 100)} onChange={(e) => updateBrush({ opacity: Number(e.target.value) / 100 })} style={{ width: 60 }} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span>Flow: {Math.round(brush.flow * 100)}%</span>
            <input type="range" min={5} max={100} value={Math.round(brush.flow * 100)} onChange={(e) => updateBrush({ flow: Number(e.target.value) / 100 })} style={{ width: 55 }} />
          </label>

          {activeTool === 'mixer-brush' && (
            <>
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#8ad4ff' }}>
                <span>Wet {Math.round(brush.mixerWetness * 100)}%</span>
                <input type="range" min={0} max={100} value={Math.round(brush.mixerWetness * 100)} onChange={(e) => updateBrush({ mixerWetness: Number(e.target.value) / 100 })} style={{ width: 50 }} />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#8ad4ff' }}>
                <span>Load {Math.round(brush.mixerLoad * 100)}%</span>
                <input type="range" min={0} max={100} value={Math.round(brush.mixerLoad * 100)} onChange={(e) => updateBrush({ mixerLoad: Number(e.target.value) / 100 })} style={{ width: 50 }} />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#8ad4ff' }}>
                <span>Mix {Math.round(brush.mixerMix * 100)}%</span>
                <input type="range" min={0} max={100} value={Math.round(brush.mixerMix * 100)} onChange={(e) => updateBrush({ mixerMix: Number(e.target.value) / 100 })} style={{ width: 50 }} />
              </label>
            </>
          )}

          <button className="ps-icon-btn" onClick={() => setTopTab('brush-settings')}>
            <Sliders size={12} /> Brush Settings
          </button>
        </>
      )}

      {isSelectionTool && (
        <>
          <div style={{ display: 'flex', gap: 2 }}>
            {(['replace', 'add', 'subtract', 'intersect'] as SelectionCombineMode[]).map((m) => (
              <button
                key={m}
                className={`ps-icon-btn ${selectionMode === m ? 'active' : ''}`}
                onClick={() => setSelectionMode(m)}
                style={{ textTransform: 'capitalize' }}
              >
                {m === 'replace' ? 'New' : m}
              </button>
            ))}
          </div>

          {(activeTool === 'wand' || activeTool === 'object-select') && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span>Tolerance: {wandTolerance}</span>
              <input type="range" min={1} max={128} value={wandTolerance} onChange={(e) => setWandTolerance(Number(e.target.value))} style={{ width: 75 }} />
            </label>
          )}

          <button className="ps-icon-btn" onClick={() => setActiveModal('select-and-mask')}>
            <Wand2 size={12} /> Select and Mask...
          </button>
          <button className="ps-icon-btn" onClick={() => setActiveModal('color-range')}>Color Range...</button>
          <button className="ps-icon-btn" onClick={() => setActiveModal('focus-area')}>Focus Area...</button>
        </>
      )}

      {(activeTool === 'gradient' || activeTool === 'bucket') && (
        <>
          {activeTool === 'gradient' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>Type:</span>
              <button className={`ps-icon-btn ${gradientType === 'linear' ? 'active' : ''}`} onClick={() => setGradientType('linear')}>Linear</button>
              <button className={`ps-icon-btn ${gradientType === 'radial' ? 'active' : ''}`} onClick={() => setGradientType('radial')}>Radial</button>
              <span style={{ color: 'var(--ps-text-muted)' }}>Drag across canvas to apply FG→BG gradient</span>
            </div>
          ) : (
            <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span>Fill Tolerance: {wandTolerance}</span>
              <input type="range" min={1} max={128} value={wandTolerance} onChange={(e) => setWandTolerance(Number(e.target.value))} style={{ width: 80 }} />
            </label>
          )}
        </>
      )}

      {activeTool === 'shape' && (
        <>
          <select className="ps-select" style={{ padding: '2px 5px' }} value={shapeType} onChange={(e) => setShapeType(e.target.value as typeof shapeType)}>
            <option value="rect">Rectangle</option>
            <option value="rounded-rect">Rounded Rect</option>
            <option value="ellipse">Ellipse</option>
            <option value="polygon">Polygon (Hexagon)</option>
            <option value="line">Line</option>
          </select>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span>Stroke: {shapeStrokeWidth}px</span>
            <input type="range" min={0} max={24} value={shapeStrokeWidth} onChange={(e) => setShapeStrokeWidth(Number(e.target.value))} style={{ width: 65 }} />
          </label>
          <span style={{ color: 'var(--ps-text-muted)' }}>Drag on canvas to draw shape</span>
        </>
      )}

      {activeTool === 'pen' && (
        <>
          <span style={{ color: 'var(--ps-text-muted)' }}>Click canvas to place path anchor points</span>
          <button className="ps-icon-btn" onClick={closeActivePath}>Close Path</button>
          <button className="ps-icon-btn" onClick={strokeActivePath}>Stroke Path</button>
          <button className="ps-icon-btn" onClick={makeSelectionFromActivePath}>Make Selection</button>
        </>
      )}

      {activeTool === 'text' && (
        <>
          <button className="ps-icon-btn" onClick={() => doc && addTextLayerAt('Photoshop Type', doc.width * 0.25, doc.height * 0.4)}>
            + Add Type
          </button>
          {activeLayer?.textProps && (
            <>
              <select
                className="ps-select"
                style={{ padding: '2px 5px' }}
                value={activeLayer.textProps.fontFamily}
                onChange={(e) => updateActiveTextProps({ fontFamily: e.target.value })}
              >
                {FONT_LIST.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
              <input
                className="ps-input"
                type="number"
                style={{ width: 52, padding: '2px 4px' }}
                value={activeLayer.textProps.fontSize}
                onChange={(e) => updateActiveTextProps({ fontSize: Math.max(6, Number(e.target.value)) })}
              />
              <input
                type="color"
                value={activeLayer.textProps.color}
                onChange={(e) => updateActiveTextProps({ color: e.target.value })}
                style={{ width: 22, height: 20, padding: 0, border: '1px solid #222' }}
              />
              <button className="ps-icon-btn" onClick={() => setDrawerTab('type-glyphs')}>Glyphs &amp; Variable Axes</button>
            </>
          )}
        </>
      )}

      {doc?.selectionBounds && (
        <button
          className="ps-btn primary"
          style={{ marginLeft: 'auto', padding: '2px 10px', fontSize: 11 }}
          onClick={() => setActiveModal('generative-fill')}
        >
          <Sparkles size={11} /> Generative Fill
        </button>
      )}
    </div>
  );
};
