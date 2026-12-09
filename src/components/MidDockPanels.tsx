import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Minus, Circle, Scissors, Sparkles } from 'lucide-react';
import { applyLabChannelShift, type ColorMode } from '../engine/colorSpace';
import { compositeDocument, type DynamicTextWarp } from '../engine/documentModel';
import { useEditorStore } from '../store/useEditorStore';
import { BrushSettingsPanel } from './RightPanels';
import { AssetLibraryPanel } from '../modules/assets/AssetLibraryPanel';
import { ADJUSTMENT_LABELS, ADJUSTMENT_TYPES } from '../engine/adjustmentEngine';
import { getChildren } from '../engine/layerTree';
import { AdjustmentProperties, GroupProperties, SmartObjectProperties } from './LayerPropertiesPanels';

export const MidDockPanels: React.FC = () => {
  const midTab = useEditorStore((s) => s.midTab);
  const doc = useEditorStore((s) => s.getActiveDoc());
  const activeLayer = doc?.layers.find((l) => l.id === doc.activeLayerId);

  const zoom = useEditorStore((s) => s.zoom);
  const setZoom = useEditorStore((s) => s.setZoom);
  const showRulers = useEditorStore((s) => s.showRulers);
  const setShowRulers = useEditorStore((s) => s.setShowRulers);
  const showGrid = useEditorStore((s) => s.showGrid);
  const setShowGrid = useEditorStore((s) => s.setShowGrid);

  const updateLayerMeta = useEditorStore((s) => s.updateLayerMeta);
  const updateActiveTextProps = useEditorStore((s) => s.updateActiveTextProps);
  const convertColorMode = useEditorStore((s) => s.convertColorMode);
  const setHdrExposureEV = useEditorStore((s) => s.setHdrExposureEV);
  const commitLayerPixels = useEditorStore((s) => s.commitLayerPixels);
  const selectSubject = useEditorStore((s) => s.selectSubject);
  const removeBackground = useEditorStore((s) => s.removeBackground);

  const openAdjustmentDialog = useEditorStore((s) => s.openAdjustmentDialog);
  const quickInvert = useEditorStore((s) => s.quickInvertActiveLayer);
  const quickDesat = useEditorStore((s) => s.quickDesaturateActiveLayer);
  const setActiveModal = useEditorStore((s) => s.setActiveModal);
  const addAdjustmentLayer = useEditorStore((s) => s.addAdjustmentLayer);

  const navCanvasRef = useRef<HTMLCanvasElement>(null);
  const [openSections, setOpenSections] = useState({
    canvas: true,
    rulers: true,
    quick: true,
    transform: true,
    char: true,
    dynamic: true,
  });
  const [labL, setLabL] = useState(0);

  useEffect(() => {
    if (midTab !== 'navigator' || !doc || !navCanvasRef.current) return;
    compositeDocument(doc, navCanvasRef.current);
  }, [midTab, doc]);

  const toggle = (k: keyof typeof openSections) => setOpenSections((p) => ({ ...p, [k]: !p[k] }));

  if (midTab === 'adjustments') {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
        <div style={{ gridColumn: '1 / -1', fontWeight: 600, color: '#ddd' }}>Add an adjustment layer</div>
        {ADJUSTMENT_TYPES.map((t) => (
          <button key={t} className="ps-btn" style={{ borderRadius: 4, padding: '5px 6px', justifyContent: 'center' }} onClick={() => addAdjustmentLayer(t)} title="Non-destructive: edit any time from Properties">
            {ADJUSTMENT_LABELS[t]}
          </button>
        ))}
        <div style={{ gridColumn: '1 / -1', fontWeight: 600, color: '#ddd', marginTop: 6 }}>Apply directly to pixels (destructive)</div>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 6px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('brightness-contrast')}>Brightness/Contrast</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 6px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('levels')}>Levels</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 6px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('curves')}>Curves</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 6px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('hue-saturation')}>Hue/Saturation</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 6px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('color-balance')}>Color Balance</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 6px', justifyContent: 'center' }} onClick={quickDesat}>Black &amp; White</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 6px', justifyContent: 'center' }} onClick={quickInvert}>Invert</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 6px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('threshold')}>Threshold</button>
        <button className="ps-btn" style={{ borderRadius: 4, padding: '5px 6px', justifyContent: 'center' }} onClick={() => openAdjustmentDialog('posterize')}>Posterize</button>
        <button className="ps-btn primary" style={{ borderRadius: 4, padding: '5px 6px', justifyContent: 'center' }} onClick={() => setActiveModal('camera-raw')}>Camera Raw</button>
      </div>
    );
  }

  if (midTab === 'libraries') {
    return <AssetLibraryPanel />;
  }

  if (midTab === 'brush-settings') {
    return <BrushSettingsPanel />;
  }

  if (midTab === 'navigator') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}>
        <div style={{ flex: 1, background: '#222', border: '1px solid #1b1b1b', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden', padding: 6 }}>
          <canvas ref={navCanvasRef} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', border: '1.5px solid #e34850' }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ minWidth: 42 }}>{Math.round(zoom * 100)}%</span>
          <input type="range" min={10} max={400} value={Math.round(zoom * 100)} onChange={(e) => setZoom(Number(e.target.value) / 100)} style={{ flex: 1 }} />
        </div>
      </div>
    );
  }

  // Properties Tab (Matches Reference Image 1 Document Properties OR Image 2 Type + Dynamic Text!)
  if (!doc || !activeLayer) return <div style={{ color: '#888' }}>No document selected.</div>;

  if (activeLayer.kind === 'adjustment') return <AdjustmentProperties layer={activeLayer} />;
  if (activeLayer.kind === 'smart-object') return <SmartObjectProperties layer={activeLayer} />;
  if (activeLayer.kind === 'group') return <GroupProperties layer={activeLayer} childCount={getChildren(doc.layers, activeLayer.id).length} />;

  if (activeLayer.kind === 'text' && activeLayer.textProps) {
    const tp = activeLayer.textProps;
    const warpBtns: Array<{ id: DynamicTextWarp; label: string }> = [
      { id: 'none', label: 'Normal' },
      { id: 'circle', label: 'Circle' },
      { id: 'arch-up', label: 'Arch Up' },
      { id: 'arch-down', label: 'Arch Down' },
    ];
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontWeight: 600, color: '#ddd', paddingBottom: 4 }}>T Type Layer</div>

        <div className="ps-section-header" onClick={() => toggle('transform')}>
          {openSections.transform ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Transform
        </div>
        {openSections.transform && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, paddingBottom: 4 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ color: 'var(--ps-text-muted)' }}>X</span>
              <input className="ps-input" type="number" style={{ width: '100%' }} value={tp.anchorX} onChange={(e) => updateActiveTextProps({ anchorX: Number(e.target.value) })} />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ color: 'var(--ps-text-muted)' }}>Y</span>
              <input className="ps-input" type="number" style={{ width: '100%' }} value={tp.anchorY} onChange={(e) => updateActiveTextProps({ anchorY: Number(e.target.value) })} />
            </label>
          </div>
        )}

        <div className="ps-section-header" onClick={() => toggle('char')}>
          {openSections.char ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Character
        </div>
        {openSections.char && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, paddingBottom: 4 }}>
            <input className="ps-input" value={tp.text} onChange={(e) => updateActiveTextProps({ text: e.target.value })} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <label style={{ fontSize: 10 }}>Size: {tp.fontSize}px<input type="range" min={12} max={180} value={tp.fontSize} onChange={(e) => updateActiveTextProps({ fontSize: Number(e.target.value) })} style={{ width: '100%' }} /></label>
              <label style={{ fontSize: 10 }}>Weight: {tp.weight}<input type="range" min={100} max={900} step={100} value={tp.weight} onChange={(e) => updateActiveTextProps({ weight: Number(e.target.value) })} style={{ width: '100%' }} /></label>
            </div>
          </div>
        )}

        <div className="ps-section-header" onClick={() => toggle('dynamic')}>
          {openSections.dynamic ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Dynamic Text (Warp)
        </div>
        {openSections.dynamic && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
              {warpBtns.map((b) => (
                <button
                  key={b.id}
                  className={`ps-icon-btn ${tp.warpMode === b.id ? 'active' : ''}`}
                  style={{ justifyContent: 'center', border: '1px solid #484848', height: 26 }}
                  onClick={() => updateActiveTextProps({ warpMode: b.id })}
                  title={b.label}
                >
                  {b.id === 'none' && <Minus size={12} />}
                  {b.id === 'circle' && <Circle size={12} />}
                  {b.id === 'arch-up' && '⌒'}
                  {b.id === 'arch-down' && '◡'}
                </button>
              ))}
            </div>
            {tp.warpMode !== 'none' && (
              <div className="ps-slider-row">
                <div className="ps-slider-label"><span>Curve Bend</span><span>{tp.warpBend}%</span></div>
                <input type="range" min={15} max={100} value={tp.warpBend} onChange={(e) => updateActiveTextProps({ warpBend: Number(e.target.value) })} />
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // Document & Layer Properties (Reference Image 1)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ fontWeight: 600, color: '#ddd', paddingBottom: 4 }}>Document</div>

      <div className="ps-section-header" onClick={() => toggle('canvas')}>
        {openSections.canvas ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Canvas
      </div>
      {openSections.canvas && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingBottom: 6 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <div><span style={{ color: 'var(--ps-text-muted)' }}>W: </span>{doc.width} px</div>
            <div><span style={{ color: 'var(--ps-text-muted)' }}>X: </span>{activeLayer.x} px</div>
            <div><span style={{ color: 'var(--ps-text-muted)' }}>H: </span>{doc.height} px</div>
            <div><span style={{ color: 'var(--ps-text-muted)' }}>Y: </span>{activeLayer.y} px</div>
          </div>

          <div style={{ fontSize: 10.5, color: 'var(--ps-text-muted)' }}>Resolution: {doc.dpi} pixels/inch</div>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={{ color: 'var(--ps-text-muted)' }}>Mode</span>
            <select
              className="ps-select"
              style={{ width: 150 }}
              value={doc.colorMode}
              onChange={(e) => convertColorMode(e.target.value as ColorMode)}
            >
              <option value="RGB/8">RGB Color (8-bit)</option>
              <option value="RGB/16">RGB Color (16-bit)</option>
              <option value="RGB/32 HDR">RGB Color (32-bit HDR)</option>
              <option value="Lab/8">Lab Color (8-bit)</option>
            </select>
          </label>

          {doc.colorMode === 'RGB/32 HDR' && (
            <div className="ps-slider-row">
              <div className="ps-slider-label"><span>HDR Exposure</span><span>{doc.hdrExposureEV.toFixed(1)} EV</span></div>
              <input type="range" min={-4} max={4} step={0.1} value={doc.hdrExposureEV} onChange={(e) => setHdrExposureEV(Number(e.target.value))} />
            </div>
          )}

          {doc.colorMode === 'Lab/8' && (
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <input type="range" min={-30} max={30} value={labL} onChange={(e) => setLabL(Number(e.target.value))} style={{ flex: 1 }} />
              <button className="ps-btn" style={{ padding: '2px 8px', fontSize: 10 }} onClick={() => commitLayerPixels('Lab L* Shift', applyLabChannelShift(activeLayer.pixels, labL, 1, 1))}>
                Lab L*
              </button>
            </div>
          )}
        </div>
      )}

      <div className="ps-section-header" onClick={() => toggle('rulers')}>
        {openSections.rulers ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Rulers &amp; Grids
      </div>
      {openSections.rulers && (
        <div style={{ display: 'flex', gap: 6, paddingBottom: 6 }}>
          <button className={`ps-icon-btn ${showRulers ? 'active' : ''}`} style={{ border: '1px solid #4d4d4d' }} onClick={() => setShowRulers(!showRulers)}>Rulers</button>
          <button className={`ps-icon-btn ${showGrid ? 'active' : ''}`} style={{ border: '1px solid #4d4d4d' }} onClick={() => setShowGrid(!showGrid)}>Pixel Grid</button>
          <button className="ps-icon-btn" style={{ border: '1px solid #4d4d4d' }} onClick={() => updateLayerMeta(activeLayer.id, { x: 0, y: 0 })}>Reset Pos</button>
        </div>
      )}

      <div className="ps-section-header" onClick={() => toggle('quick')}>
        {openSections.quick ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Quick Actions
      </div>
      {openSections.quick && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
          <button className="ps-btn" style={{ borderRadius: 4, padding: '4px 6px', justifyContent: 'center', fontSize: 10.5 }} onClick={selectSubject}>
            <Sparkles size={11} /> Select Subject
          </button>
          <button className="ps-btn" style={{ borderRadius: 4, padding: '4px 6px', justifyContent: 'center', fontSize: 10.5 }} onClick={removeBackground}>
            <Scissors size={11} /> Remove BG
          </button>
          <button className="ps-btn" style={{ borderRadius: 4, padding: '4px 6px', justifyContent: 'center', fontSize: 10.5 }} onClick={() => setActiveModal('camera-raw')}>
            Camera Raw
          </button>
          <button className="ps-btn" style={{ borderRadius: 4, padding: '4px 6px', justifyContent: 'center', fontSize: 10.5 }} onClick={() => setActiveModal('image-size')}>
            Image Size
          </button>
        </div>
      )}
    </div>
  );
};
