import React from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Ban,
  Check,
  Home,
  LayoutGrid,
  Lightbulb,
  Search,
  Share,
  Sliders,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useEditorStore, type SelectionCombineMode } from '../store/useEditorStore';
import { hasPixels } from '../engine/documentModel';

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
  const showHome = useEditorStore((s) => s.showHome);
  const setShowHome = useEditorStore((s) => s.setShowHome);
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

  const setMidTab = useEditorStore((s) => s.setMidTab);
  const setDrawerTab = useEditorStore((s) => s.setDrawerTab);
  const setActiveModal = useEditorStore((s) => s.setActiveModal);

  const workspaceName = useEditorStore((s) => s.workspaceName);
  const savedWorkspaces = useEditorStore((s) => s.savedWorkspaces);
  const applyWorkspace = useEditorStore((s) => s.applyWorkspace);

  const doc = useEditorStore((s) => s.getActiveDoc());
  const activeLayer = doc?.layers.find((l) => l.id === doc.activeLayerId);
  const updateLayerMeta = useEditorStore((s) => s.updateLayerMeta);
  const updateActiveTextProps = useEditorStore((s) => s.updateActiveTextProps);
  const addTextLayerAt = useEditorStore((s) => s.addTextLayerAt);

  const isFreeTransforming = useEditorStore((s) => s.isFreeTransforming);
  const transformDraft = useEditorStore((s) => s.transformDraft);
  const updateTransformDraft = useEditorStore((s) => s.updateTransformDraft);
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
      <div className="ps-options-left">
        {/* Photoshop 2026 Home Icon directly on left of Options Bar */}
        <button
          className={`ps-icon-btn ${showHome ? 'active' : ''}`}
          style={{ width: 26, height: 24, justifyContent: 'center' }}
          onClick={() => setShowHome(!showHome)}
          title="Home Screen"
        >
          <Home size={14} />
        </button>

        <div style={{ width: 1, height: 18, background: '#4b4b4b' }} />

        {/* Photoshop 2026 Free Transform Options Bar (matches reference image 2) */}
        {isFreeTransforming && transformDraft ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span style={{ color: 'var(--ps-text-muted)' }}>X:</span>
              <input
                className="ps-input"
                type="number"
                style={{ width: 58, padding: '2px 4px' }}
                value={Math.round(transformDraft.x)}
                onChange={(e) => updateTransformDraft({ x: Number(e.target.value) })}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span style={{ color: 'var(--ps-text-muted)' }}>Y:</span>
              <input
                className="ps-input"
                type="number"
                style={{ width: 58, padding: '2px 4px' }}
                value={Math.round(transformDraft.y)}
                onChange={(e) => updateTransformDraft({ y: Number(e.target.value) })}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span style={{ color: 'var(--ps-text-muted)' }}>W:</span>
              <input
                className="ps-input"
                type="number"
                style={{ width: 56, padding: '2px 4px' }}
                value={Math.round(transformDraft.scaleX * 100)}
                onChange={(e) => updateTransformDraft({ scaleX: Math.max(0.05, Number(e.target.value) / 100) })}
              />
              <span>%</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span style={{ color: 'var(--ps-text-muted)' }}>H:</span>
              <input
                className="ps-input"
                type="number"
                style={{ width: 56, padding: '2px 4px' }}
                value={Math.round(transformDraft.scaleY * 100)}
                onChange={(e) => updateTransformDraft({ scaleY: Math.max(0.05, Number(e.target.value) / 100) })}
              />
              <span>%</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span style={{ color: 'var(--ps-text-muted)' }}>∠:</span>
              <input
                className="ps-input"
                type="number"
                style={{ width: 50, padding: '2px 4px' }}
                value={transformDraft.rotation}
                onChange={(e) => updateTransformDraft({ rotation: Number(e.target.value) })}
              />
              <span>°</span>
            </label>
            <button className="ps-icon-btn" onClick={cancelFreeTransform} title="Cancel Transform (Esc)">
              <Ban size={13} />
            </button>
            <button className="ps-icon-btn" style={{ color: '#fff' }} onClick={commitFreeTransform} title="Commit Transform (Enter)">
              <Check size={14} />
            </button>
          </div>
        ) : activeTool === 'move' ? (
          /* Photoshop 2026 Move Tool Options Bar (matches reference image 1) */
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input type="checkbox" defaultChecked />
              <span>Auto-Select:</span>
              <select className="ps-select" style={{ padding: '1px 5px', height: 21 }} defaultValue="Layer">
                <option value="Layer">Layer</option>
                <option value="Group">Group</option>
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }} onClick={beginFreeTransform}>
              <input type="checkbox" checked={isFreeTransforming} readOnly />
              <span>Show Transform Controls</span>
            </label>
            <div style={{ width: 1, height: 16, background: '#4b4b4b' }} />
            {doc && activeLayer && hasPixels(activeLayer) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <button className="ps-icon-btn" title="Align Left Edge" onClick={() => updateLayerMeta(activeLayer.id, { x: 0 })}><AlignStartVertical size={12} /></button>
                <button className="ps-icon-btn" title="Center Horizontally" onClick={() => updateLayerMeta(activeLayer.id, { x: Math.round((doc.width - activeLayer.width) / 2) })}><AlignCenterVertical size={12} /></button>
                <button className="ps-icon-btn" title="Align Right Edge" onClick={() => updateLayerMeta(activeLayer.id, { x: doc.width - activeLayer.width })}><AlignEndVertical size={12} /></button>
                <button className="ps-icon-btn" title="Align Top Edge" onClick={() => updateLayerMeta(activeLayer.id, { y: 0 })}><AlignStartHorizontal size={12} /></button>
                <button className="ps-icon-btn" title="Center Vertically" onClick={() => updateLayerMeta(activeLayer.id, { y: Math.round((doc.height - activeLayer.height) / 2) })}><AlignCenterHorizontal size={12} /></button>
                <button className="ps-icon-btn" title="Align Bottom Edge" onClick={() => updateLayerMeta(activeLayer.id, { y: doc.height - activeLayer.height })}><AlignEndHorizontal size={12} /></button>
              </div>
            )}
          </div>
        ) : activeTool === 'crop' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>Drag on canvas to define crop bounds</span>
            {cropDraft && (
              <>
                <span style={{ color: '#8ad4ff' }}>{Math.round(cropDraft.w)} × {Math.round(cropDraft.h)} px</span>
                <button className="ps-btn primary" style={{ padding: '2px 8px' }} onClick={commitCropDraft}><Check size={12} /> Crop</button>
                <button className="ps-btn" style={{ padding: '2px 8px' }} onClick={cancelCropDraft}><X size={12} /> Cancel</button>
              </>
            )}
          </div>
        ) : isBrushLike ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>{activeTool.replace(/-/g, ' ')}</span>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span>Size: {brush.size}px</span>
              <input type="range" min={1} max={200} value={brush.size} onChange={(e) => updateBrush({ size: Number(e.target.value) })} style={{ width: 70 }} />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span>Hard: {Math.round(brush.hardness * 100)}%</span>
              <input type="range" min={0} max={100} value={Math.round(brush.hardness * 100)} onChange={(e) => updateBrush({ hardness: Number(e.target.value) / 100 })} style={{ width: 55 }} />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span>Opacity: {Math.round(brush.opacity * 100)}%</span>
              <input type="range" min={5} max={100} value={Math.round(brush.opacity * 100)} onChange={(e) => updateBrush({ opacity: Number(e.target.value) / 100 })} style={{ width: 55 }} />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span>Flow: {Math.round(brush.flow * 100)}%</span>
              <input type="range" min={5} max={100} value={Math.round(brush.flow * 100)} onChange={(e) => updateBrush({ flow: Number(e.target.value) / 100 })} style={{ width: 50 }} />
            </label>
            {activeTool === 'mixer-brush' && (
              <>
                <label style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#8ad4ff' }}>
                  <span>Wet {Math.round(brush.mixerWetness * 100)}%</span>
                  <input type="range" min={0} max={100} value={Math.round(brush.mixerWetness * 100)} onChange={(e) => updateBrush({ mixerWetness: Number(e.target.value) / 100 })} style={{ width: 45 }} />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#8ad4ff' }}>
                  <span>Mix {Math.round(brush.mixerMix * 100)}%</span>
                  <input type="range" min={0} max={100} value={Math.round(brush.mixerMix * 100)} onChange={(e) => updateBrush({ mixerMix: Number(e.target.value) / 100 })} style={{ width: 45 }} />
                </label>
              </>
            )}
            <button className="ps-icon-btn" onClick={() => setMidTab('brush-settings')}><Sliders size={12} /> Brush Settings</button>
          </div>
        ) : isSelectionTool ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {(['replace', 'add', 'subtract', 'intersect'] as SelectionCombineMode[]).map((m) => (
              <button key={m} className={`ps-icon-btn ${selectionMode === m ? 'active' : ''}`} onClick={() => setSelectionMode(m)} style={{ textTransform: 'capitalize' }}>
                {m === 'replace' ? 'New' : m}
              </button>
            ))}
            {(activeTool === 'wand' || activeTool === 'object-select') && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span>Tolerance: {wandTolerance}</span>
                <input type="range" min={1} max={128} value={wandTolerance} onChange={(e) => setWandTolerance(Number(e.target.value))} style={{ width: 70 }} />
              </label>
            )}
            <button className="ps-icon-btn" onClick={() => setActiveModal('select-and-mask')}><Wand2 size={12} /> Select and Mask...</button>
            <button className="ps-icon-btn" onClick={() => setActiveModal('color-range')}>Color Range...</button>
          </div>
        ) : activeTool === 'gradient' || activeTool === 'bucket' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {activeTool === 'gradient' ? (
              <>
                <button className={`ps-icon-btn ${gradientType === 'linear' ? 'active' : ''}`} onClick={() => setGradientType('linear')}>Linear</button>
                <button className={`ps-icon-btn ${gradientType === 'radial' ? 'active' : ''}`} onClick={() => setGradientType('radial')}>Radial</button>
                <span style={{ color: 'var(--ps-text-muted)' }}>Drag across canvas</span>
              </>
            ) : (
              <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span>Tolerance: {wandTolerance}</span>
                <input type="range" min={1} max={128} value={wandTolerance} onChange={(e) => setWandTolerance(Number(e.target.value))} style={{ width: 80 }} />
              </label>
            )}
          </div>
        ) : activeTool === 'shape' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <select className="ps-select" style={{ padding: '2px 5px' }} value={shapeType} onChange={(e) => setShapeType(e.target.value as typeof shapeType)}>
              <option value="rect">Rectangle</option>
              <option value="rounded-rect">Rounded Rect</option>
              <option value="ellipse">Ellipse</option>
              <option value="polygon">Polygon</option>
              <option value="line">Line</option>
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span>Stroke: {shapeStrokeWidth}px</span>
              <input type="range" min={0} max={24} value={shapeStrokeWidth} onChange={(e) => setShapeStrokeWidth(Number(e.target.value))} style={{ width: 60 }} />
            </label>
          </div>
        ) : activeTool === 'pen' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button className="ps-icon-btn" onClick={closeActivePath}>Close Path</button>
            <button className="ps-icon-btn" onClick={strokeActivePath}>Stroke Path</button>
            <button className="ps-icon-btn" onClick={makeSelectionFromActivePath}>Make Selection</button>
          </div>
        ) : activeTool === 'text' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button className="ps-icon-btn" onClick={() => doc && addTextLayerAt('Photoshop Type', doc.width * 0.25, doc.height * 0.4)}>+ Add Type</button>
            {activeLayer?.textProps && (
              <>
                <select className="ps-select" style={{ padding: '2px 5px' }} value={activeLayer.textProps.fontFamily} onChange={(e) => updateActiveTextProps({ fontFamily: e.target.value })}>
                  {FONT_LIST.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
                <input className="ps-input" type="number" style={{ width: 48, padding: '2px 4px' }} value={activeLayer.textProps.fontSize} onChange={(e) => updateActiveTextProps({ fontSize: Math.max(6, Number(e.target.value)) })} />
                <input type="color" value={activeLayer.textProps.color} onChange={(e) => updateActiveTextProps({ color: e.target.value })} style={{ width: 22, height: 20, padding: 0, border: '1px solid #222' }} />
                <button className="ps-icon-btn" onClick={() => setDrawerTab('type-glyphs')}>Dynamic Text &amp; Glyphs</button>
              </>
            )}
          </div>
        ) : (
          <span style={{ color: 'var(--ps-text-muted)', textTransform: 'capitalize' }}>{activeTool.replace(/-/g, ' ')}</span>
        )}
      </div>

      {/* Photoshop 2026 Far-Right Options Bar Icons (Share / Search / Discover / Workspace Switcher) */}
      <div className="ps-options-right">
        {doc?.selectionBounds && (
          <button className="ps-btn primary" style={{ padding: '2px 8px', fontSize: 10.5 }} onClick={() => setActiveModal('generative-fill')}>
            <Sparkles size={11} /> Generative Fill
          </button>
        )}
        <button className="ps-icon-btn" onClick={() => setActiveModal('export-as')} title="Share / Export As"><Share size={13} /></button>
        <button className="ps-icon-btn" onClick={() => setActiveModal('search')} title="Discover & Search Tools (Ctrl+F)"><Search size={13} /></button>
        <button className="ps-icon-btn" onClick={() => setActiveModal('camera-raw')} title="Camera Raw Studio"><Lightbulb size={13} /></button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 3, background: '#292929', borderRadius: 3, padding: '1px 4px', border: '1px solid #444' }} title="Choose a Workspace">
          <LayoutGrid size={12} color="#bbb" />
          <select
            style={{ background: 'transparent', border: 'none', color: '#ddd', fontSize: 10.5, outline: 'none', cursor: 'pointer' }}
            value={workspaceName}
            onChange={(e) => applyWorkspace(e.target.value)}
          >
            {savedWorkspaces.map((w) => (
              <option key={w.name} value={w.name} style={{ background: '#333' }}>{w.name}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
};
