import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bandage,
  Brush,
  ChevronsLeft,
  ChevronsRight,
  CircleDashed,
  Crop,
  Droplet,
  Droplets,
  Eraser,
  Flame,
  Hand,
  History,
  Lasso,
  Move,
  PaintBucket,
  PenTool,
  Pencil,
  Pipette,
  Replace,
  ScanSearch,
  Shapes,
  Sparkles,
  SquareDashed,
  Stamp,
  Sun,
  Type,
  Wand2,
  Waves,
  ZoomIn,
} from 'lucide-react';
import { useEditorStore, type ToolId } from '../store/useEditorStore';

interface SubTool {
  id: ToolId;
  label: string;
  shortcut: string;
  icon: React.ReactNode;
}

const TOOL_GROUPS: SubTool[][] = [
  [{ id: 'move', label: 'Move Tool', shortcut: 'V', icon: <Move size={14} /> }],
  [
    { id: 'marquee-rect', label: 'Rectangular Marquee', shortcut: 'M', icon: <SquareDashed size={14} /> },
    { id: 'marquee-ellipse', label: 'Elliptical Marquee', shortcut: 'M', icon: <CircleDashed size={14} /> },
  ],
  [{ id: 'lasso', label: 'Lasso Tool', shortcut: 'L', icon: <Lasso size={14} /> }],
  [
    { id: 'object-select', label: 'Object Selection Tool', shortcut: 'W', icon: <ScanSearch size={14} /> },
    { id: 'wand', label: 'Magic Wand Tool', shortcut: 'W', icon: <Wand2 size={14} /> },
  ],
  [{ id: 'crop', label: 'Crop Tool', shortcut: 'C', icon: <Crop size={14} /> }],
  [{ id: 'eyedropper', label: 'Eyedropper Tool', shortcut: 'I', icon: <Pipette size={14} /> }],
  [{ id: 'spot-healing', label: 'Spot Healing Brush', shortcut: 'J', icon: <Bandage size={14} /> }],
  [
    { id: 'brush', label: 'Brush Tool', shortcut: 'B', icon: <Brush size={14} /> },
    { id: 'pencil', label: 'Pencil Tool', shortcut: 'B', icon: <Pencil size={14} /> },
    { id: 'color-replace', label: 'Color Replacement Tool', shortcut: 'B', icon: <Replace size={14} /> },
    { id: 'mixer-brush', label: 'Mixer Brush Tool', shortcut: 'B', icon: <Droplets size={14} /> },
  ],
  [{ id: 'clone', label: 'Clone Stamp (Alt+Click)', shortcut: 'S', icon: <Stamp size={14} /> }],
  [
    { id: 'history-brush', label: 'History Brush Tool', shortcut: 'Y', icon: <History size={14} /> },
    { id: 'art-history-brush', label: 'Art History Brush Tool', shortcut: 'Y', icon: <Sparkles size={14} /> },
  ],
  [{ id: 'eraser', label: 'Eraser Tool', shortcut: 'E', icon: <Eraser size={14} /> }],
  [
    { id: 'gradient', label: 'Gradient Tool', shortcut: 'G', icon: <Waves size={14} /> },
    { id: 'bucket', label: 'Paint Bucket Tool', shortcut: 'G', icon: <PaintBucket size={14} /> },
  ],
  [
    { id: 'blur-brush', label: 'Blur Tool', shortcut: '', icon: <Droplet size={14} /> },
    { id: 'sharpen-brush', label: 'Sharpen Tool', shortcut: '', icon: <Sparkles size={14} /> },
    { id: 'smudge', label: 'Smudge Tool', shortcut: '', icon: <Waves size={14} /> },
  ],
  [
    { id: 'dodge', label: 'Dodge Tool', shortcut: 'O', icon: <Sun size={14} /> },
    { id: 'burn', label: 'Burn Tool', shortcut: 'O', icon: <Flame size={14} /> },
    { id: 'sponge', label: 'Sponge Tool', shortcut: 'O', icon: <Droplet size={14} /> },
  ],
  [{ id: 'pen', label: 'Pen Tool', shortcut: 'P', icon: <PenTool size={14} /> }],
  [{ id: 'text', label: 'Horizontal Type Tool', shortcut: 'T', icon: <Type size={14} /> }],
  [{ id: 'shape', label: 'Rectangle / Shape Tool', shortcut: 'U', icon: <Shapes size={14} /> }],
  [{ id: 'hand', label: 'Hand Tool', shortcut: 'H', icon: <Hand size={14} /> }],
  [{ id: 'zoom', label: 'Zoom Tool', shortcut: 'Z', icon: <ZoomIn size={14} /> }],
];

export const ToolPalette: React.FC = () => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const twoCol = useEditorStore((s) => s.twoColTools);
  const setTwoCol = useEditorStore((s) => s.setTwoColTools);
  const fgColor = useEditorStore((s) => s.fgColor);
  const bgColor = useEditorStore((s) => s.bgColor);
  const setFgColor = useEditorStore((s) => s.setFgColor);
  const setBgColor = useEditorStore((s) => s.setBgColor);
  const swapColors = useEditorStore((s) => s.swapColors);
  const resetColors = useEditorStore((s) => s.resetColors);
  const quickMaskMode = useEditorStore((s) => s.quickMaskMode);
  const toggleQuickMask = useEditorStore((s) => s.toggleQuickMask);

  const [groupSelected, setGroupSelected] = useState<Record<number, ToolId>>({});
  const [flyoutGroup, setFlyoutGroup] = useState<number | null>(null);
  const dockRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) setFlyoutGroup(null);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);

  return (
    <aside
      ref={dockRef}
      className="ps-tools-dock"
      style={{ width: twoCol ? 68 : 38 }}
    >
      {/* Top double-chevron collapse toggle like Photoshop */}
      <button
        className="ps-icon-btn"
        style={{ width: '100%', height: 14, justifyContent: 'flex-start', padding: '0 4px', marginBottom: 3, color: '#9a9a9a' }}
        onClick={() => setTwoCol(!twoCol)}
        title={twoCol ? 'Collapse to Single Column' : 'Expand to 2 Columns'}
      >
        {twoCol ? <ChevronsLeft size={11} /> : <ChevronsRight size={11} />}
      </button>

      {/* Tool Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: twoCol ? '1fr 1fr' : '1fr',
          gap: 2,
          width: '100%',
          justifyItems: 'center',
        }}
      >
        {TOOL_GROUPS.map((group, gIdx) => {
          const currentInGroup =
            group.find((t) => t.id === activeTool) ??
            group.find((t) => t.id === groupSelected[gIdx]) ??
            group[0];
          const isActive = group.some((t) => t.id === activeTool);

          return (
            <div key={gIdx} style={{ position: 'relative' }}>
              <button
                className={`ps-tool-btn ${isActive ? 'active' : ''}`}
                title={`${currentInGroup.label}${currentInGroup.shortcut ? ` (${currentInGroup.shortcut})` : ''}${group.length > 1 ? ' — Right-click for more' : ''}`}
                onClick={() => setActiveTool(currentInGroup.id)}
                onContextMenu={(e) => {
                  if (group.length > 1) {
                    e.preventDefault();
                    setFlyoutGroup(flyoutGroup === gIdx ? null : gIdx);
                  }
                }}
                onDoubleClick={() => {
                  if (group.length > 1) setFlyoutGroup(flyoutGroup === gIdx ? null : gIdx);
                }}
              >
                {currentInGroup.icon}
                {group.length > 1 && <span className="ps-tool-flyout-dot" />}
              </button>

              {flyoutGroup === gIdx && (
                <div className="ps-flyout-menu">
                  {group.map((sub) => (
                    <button
                      key={sub.id}
                      className="ps-dropdown-item"
                      onClick={() => {
                        setGroupSelected((prev) => ({ ...prev, [gIdx]: sub.id }));
                        setActiveTool(sub.id);
                        setFlyoutGroup(null);
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {sub.icon} {sub.label}
                      </span>
                      <span className="ps-dropdown-shortcut">{sub.shortcut}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div style={{ flex: 1 }} />

      {/* Photoshop Foreground / Background Swatches */}
      <div style={{ position: 'relative', width: 32, height: 32, marginTop: 6 }}>
        <input
          type="color"
          value={bgColor}
          onChange={(e) => setBgColor(e.target.value)}
          title="Background Color"
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: 18,
            height: 18,
            padding: 0,
            border: '1px solid #1b1b1b',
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
            left: 0,
            top: 0,
            width: 19,
            height: 19,
            padding: 0,
            border: '1px solid #f0f0f0',
            cursor: 'pointer',
            zIndex: 2,
          }}
        />
        <button
          onClick={swapColors}
          title="Switch Foreground and Background Colors (X)"
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            width: 12,
            height: 12,
            padding: 0,
            background: 'transparent',
            border: 'none',
            color: '#ccc',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ArrowLeftRight size={9} />
        </button>
        <button
          onClick={resetColors}
          title="Default Foreground and Background Colors (D)"
          style={{
            position: 'absolute',
            left: 0,
            bottom: 0,
            width: 12,
            height: 12,
            padding: 0,
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          <span style={{ display: 'inline-block', width: 7, height: 7, background: '#000', border: '1px solid #fff' }} />
        </button>
      </div>

      {/* Quick Mask Mode [Q] */}
      <button
        className={`ps-tool-btn ${quickMaskMode ? 'active' : ''}`}
        style={{ marginTop: 4, width: 28, height: 22 }}
        onClick={toggleQuickMask}
        title="Edit in Quick Mask Mode (Q)"
      >
        <span
          style={{
            width: 14,
            height: 11,
            border: `1.5px solid ${quickMaskMode ? '#ff5555' : '#cfcfcf'}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: quickMaskMode ? '#ff5555' : '#cfcfcf' }} />
        </span>
      </button>
    </aside>
  );
};
