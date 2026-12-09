import React from 'react';
import {
  Move,
  SquareDashed,
  CircleDashed,
  Lasso,
  Wand2,
  ScanSearch,
  Crop,
  Pipette,
  Brush,
  PaintBucket,
  Eraser,
  History,
  Sparkles,
  Stamp,
  Type,
  Shapes,
  Hand,
  ZoomIn,
  ArrowLeftRight,
  Droplets,
  Replace,
} from 'lucide-react';
import { useEditorStore, type ToolId } from '../store/useEditorStore';

interface ToolButtonDef {
  id: ToolId;
  label: string;
  shortcut: string;
  icon: React.ReactNode;
}

const TOOLS: ToolButtonDef[] = [
  { id: 'move', label: 'Move Tool', shortcut: 'V', icon: <Move size={15} /> },
  { id: 'marquee-rect', label: 'Rectangular Marquee', shortcut: 'M', icon: <SquareDashed size={15} /> },
  { id: 'marquee-ellipse', label: 'Elliptical Marquee', shortcut: 'Shift+M', icon: <CircleDashed size={15} /> },
  { id: 'lasso', label: 'Lasso Tool', shortcut: 'L', icon: <Lasso size={15} /> },
  { id: 'object-select', label: 'Object Selection Tool', shortcut: 'W', icon: <ScanSearch size={15} /> },
  { id: 'wand', label: 'Magic Wand Tool', shortcut: 'Shift+W', icon: <Wand2 size={15} /> },
  { id: 'crop', label: 'Crop Tool', shortcut: 'C', icon: <Crop size={15} /> },
  { id: 'eyedropper', label: 'Eyedropper Tool', shortcut: 'I', icon: <Pipette size={15} /> },
  { id: 'brush', label: 'Brush Tool', shortcut: 'B', icon: <Brush size={15} /> },
  { id: 'mixer-brush', label: 'Mixer Brush (Wet Paint)', shortcut: 'Shift+B', icon: <Droplets size={15} /> },
  { id: 'color-replace', label: 'Color Replacement Brush', shortcut: 'R', icon: <Replace size={15} /> },
  { id: 'clone', label: 'Clone Stamp (Alt+Click)', shortcut: 'S', icon: <Stamp size={15} /> },
  { id: 'history-brush', label: 'History Brush', shortcut: 'Y', icon: <History size={15} /> },
  { id: 'art-history-brush', label: 'Art History Brush', shortcut: 'Shift+Y', icon: <Sparkles size={15} /> },
  { id: 'eraser', label: 'Eraser Tool', shortcut: 'E', icon: <Eraser size={15} /> },
  { id: 'gradient', label: 'Paint Bucket / Fill', shortcut: 'G', icon: <PaintBucket size={15} /> },
  { id: 'text', label: 'Horizontal Type Tool', shortcut: 'T', icon: <Type size={15} /> },
  { id: 'shape', label: 'Shape Tool', shortcut: 'U', icon: <Shapes size={15} /> },
  { id: 'hand', label: 'Hand Tool', shortcut: 'H', icon: <Hand size={15} /> },
  { id: 'zoom', label: 'Zoom Tool', shortcut: 'Z', icon: <ZoomIn size={15} /> },
];

export const ToolPalette: React.FC = () => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const fgColor = useEditorStore((s) => s.fgColor);
  const bgColor = useEditorStore((s) => s.bgColor);
  const setFgColor = useEditorStore((s) => s.setFgColor);
  const setBgColor = useEditorStore((s) => s.setBgColor);
  const swapColors = useEditorStore((s) => s.swapColors);
  const resetColors = useEditorStore((s) => s.resetColors);

  return (
    <aside
      style={{
        width: 44,
        background: 'var(--ps-bg-panel)',
        borderRight: '1px solid var(--ps-border)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '6px 0',
        gap: 2,
        overflowY: 'auto',
      }}
    >
      {TOOLS.map((t) => (
        <button
          key={t.id}
          title={`${t.label} (${t.shortcut})`}
          onClick={() => setActiveTool(t.id)}
          style={{
            width: 32,
            height: 28,
            borderRadius: 4,
            border: activeTool === t.id ? '1px solid var(--ps-accent)' : '1px solid transparent',
            background: activeTool === t.id ? '#3e3e3e' : 'transparent',
            color: activeTool === t.id ? '#fff' : '#bdbdbd',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          {t.icon}
        </button>
      ))}

      <div style={{ flex: 1 }} />

      {/* Foreground / Background Color Swatches */}
      <div style={{ position: 'relative', width: 34, height: 38, marginTop: 8, marginBottom: 4 }}>
        <input
          type="color"
          value={bgColor}
          onChange={(e) => setBgColor(e.target.value)}
          title="Background Color"
          style={{
            position: 'absolute',
            right: 2,
            bottom: 2,
            width: 18,
            height: 18,
            padding: 0,
            border: '1px solid #111',
            cursor: 'pointer',
          }}
        />
        <input
          type="color"
          value={fgColor}
          onChange={(e) => setFgColor(e.target.value)}
          title="Foreground Color"
          style={{
            position: 'absolute',
            left: 2,
            top: 2,
            width: 20,
            height: 20,
            padding: 0,
            border: '1px solid #fff',
            cursor: 'pointer',
            zIndex: 2,
          }}
        />
      </div>

      <div style={{ display: 'flex', gap: 2 }}>
        <button
          className="ps-icon-btn"
          style={{ padding: '0 3px', height: 18 }}
          onClick={swapColors}
          title="Swap Colors (X)"
        >
          <ArrowLeftRight size={10} />
        </button>
        <button
          className="ps-icon-btn"
          style={{ padding: '0 3px', height: 18, fontSize: 9 }}
          onClick={resetColors}
          title="Default B&W (D)"
        >
          D
        </button>
      </div>
    </aside>
  );
};
