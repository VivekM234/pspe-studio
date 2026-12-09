import React, { useEffect, useRef, useState } from 'react';
import { Minus, Square, X } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { ADJUSTMENT_LABELS, ADJUSTMENT_TYPES } from '../engine/adjustmentEngine';

interface MenuItem {
  label?: string;
  shortcut?: string;
  separator?: boolean;
  action?: () => void;
}

interface TitleBarProps {
  onAction: (actionId: string) => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({ onAction }) => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [isMaximized, setIsMaximized] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const showHome = useEditorStore((s) => s.showHome);
  const setShowHome = useEditorStore((s) => s.setShowHome);
  const savedWorkspaces = useEditorStore((s) => s.savedWorkspaces);
  const saveCurrentWorkspace = useEditorStore((s) => s.saveCurrentWorkspace);
  const showTimeline = useEditorStore((s) => s.showTimeline);
  const setShowTimeline = useEditorStore((s) => s.setShowTimeline);
  const showRulers = useEditorStore((s) => s.showRulers);
  const setShowRulers = useEditorStore((s) => s.setShowRulers);
  const showGrid = useEditorStore((s) => s.showGrid);
  const setShowGrid = useEditorStore((s) => s.setShowGrid);

  useEffect(() => {
    window.desktopAPI?.isMaximized().then(setIsMaximized);
    const unsub = window.desktopAPI?.onMaximizedChange(setIsMaximized);
    return () => unsub?.();
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpenMenu(null);
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  const menus: Record<string, MenuItem[]> = {
    File: [
      { label: 'New...', shortcut: 'Ctrl+N', action: () => onAction('file:new') },
      { label: 'Open...', shortcut: 'Ctrl+O', action: () => onAction('file:open') },
      { separator: true },
      { label: 'Save (PSD)', shortcut: 'Ctrl+S', action: () => onAction('file:save-psd') },
      { label: 'Save As...', shortcut: 'Ctrl+Shift+S', action: () => onAction('file:save-as') },
      { label: 'Export As (1x/2x/3x)...', shortcut: 'Ctrl+Alt+Shift+W', action: () => onAction('file:export-as') },
      { separator: true },
      { label: 'Automate → Batch Image Processor...', action: () => onAction('file:batch') },
      { label: 'Save Local PSD Snapshot', action: () => onAction('file:snapshot') },
      { separator: true },
      { label: 'Exit', shortcut: 'Alt+F4', action: () => window.desktopAPI?.close() },
    ],
    Edit: [
      { label: 'Undo', shortcut: 'Ctrl+Z', action: () => onAction('edit:undo') },
      { label: 'Redo', shortcut: 'Ctrl+Shift+Z', action: () => onAction('edit:redo') },
      { separator: true },
      { label: 'Copy', shortcut: 'Ctrl+C', action: () => onAction('edit:copy') },
      { label: 'Paste', shortcut: 'Ctrl+V', action: () => onAction('edit:paste') },
      { label: 'Clear Selection', shortcut: 'Del', action: () => onAction('edit:clear') },
      { separator: true },
      { label: 'Fill...', shortcut: 'Shift+F5', action: () => onAction('edit:fill') },
      { label: 'Content-Aware Fill...', action: () => onAction('edit:content-aware') },
      { label: 'Generative Fill...', action: () => onAction('edit:generative-fill') },
      { label: 'Free Transform', shortcut: 'Ctrl+T', action: () => onAction('edit:transform') },
      { separator: true },
      { label: 'Sky Replacement...', action: () => onAction('edit:sky-replacement') },
    ],
    Image: [
      { label: 'Mode: RGB Color (8-bit)', action: () => onAction('mode:rgb8') },
      { label: 'Mode: RGB Color (16-bit)', action: () => onAction('mode:rgb16') },
      { label: 'Mode: RGB Color (32-bit HDR)', action: () => onAction('mode:rgb32') },
      { label: 'Mode: Lab Color (8-bit)', action: () => onAction('mode:lab') },
      { separator: true },
      { label: 'Adjustments → Brightness/Contrast...', action: () => onAction('adj:brightness-contrast') },
      { label: 'Adjustments → Levels...', shortcut: 'Ctrl+L', action: () => onAction('adj:levels') },
      { label: 'Adjustments → Curves...', shortcut: 'Ctrl+M', action: () => onAction('adj:curves') },
      { label: 'Adjustments → Hue/Saturation...', shortcut: 'Ctrl+U', action: () => onAction('adj:hue-saturation') },
      { label: 'Adjustments → Color Balance...', shortcut: 'Ctrl+B', action: () => onAction('adj:color-balance') },
      { label: 'Adjustments → Invert', shortcut: 'Ctrl+I', action: () => onAction('adj:invert') },
      { label: 'Adjustments → Desaturate', shortcut: 'Ctrl+Shift+U', action: () => onAction('adj:desaturate') },
      { label: 'Adjustments → Threshold...', action: () => onAction('adj:threshold') },
      { label: 'Adjustments → Posterize...', action: () => onAction('adj:posterize') },
      { separator: true },
      { label: 'Image Size...', shortcut: 'Ctrl+Alt+I', action: () => onAction('image:size') },
    ],
    Layer: [
      { label: 'New Layer', shortcut: 'Ctrl+Shift+N', action: () => onAction('layer:new') },
      { label: 'Duplicate Layer', action: () => onAction('layer:duplicate') },
      { label: 'Layer via Copy', shortcut: 'Ctrl+J', action: () => onAction('layer:via-copy') },
      { label: 'Delete Layer', action: () => onAction('layer:delete') },
      { separator: true },
      { label: 'Layer Style (fx)...', action: () => onAction('layer:fx') },
      { label: 'Add Layer Mask', action: () => onAction('layer:mask') },
      { label: 'Add Vector Mask from Path', action: () => onAction('layer:vector-mask') },
      { label: 'Enable/Disable Vector Mask', action: () => onAction('layer:vector-mask-toggle') },
      { label: 'New Dodge & Burn (50% Gray)', action: () => onAction('layer:dodge-burn') },
      { separator: true },
      ...ADJUSTMENT_TYPES.map((t) => ({ label: `New Adjustment Layer → ${ADJUSTMENT_LABELS[t]}`, action: () => onAction(`adjlayer:${t}`) })),
      { separator: true },
      { label: 'New Group', action: () => onAction('layer:new-group') },
      { label: 'Group Layers', shortcut: 'Ctrl+G', action: () => onAction('layer:group') },
      { label: 'Ungroup Layers', shortcut: 'Ctrl+Shift+G', action: () => onAction('layer:ungroup') },
      { label: 'Create/Release Clipping Mask', shortcut: 'Ctrl+Alt+G', action: () => onAction('layer:clip') },
      { label: 'Bring Forward', shortcut: 'Ctrl+]', action: () => onAction('layer:forward') },
      { label: 'Send Backward', shortcut: 'Ctrl+[', action: () => onAction('layer:backward') },
      { separator: true },
      { label: 'Convert to Smart Object', action: () => onAction('layer:smart-object') },
      { label: 'Rasterize Layer', action: () => onAction('layer:rasterize') },
      { separator: true },
      { label: 'Merge Down', shortcut: 'Ctrl+E', action: () => onAction('layer:merge-down') },
      { label: 'Merge Group', action: () => onAction('layer:merge-group') },
      { label: 'Flatten Image', action: () => onAction('layer:flatten') },
    ],
    Type: [
      { label: 'Add Type Layer', action: () => onAction('type:add') },
      { label: 'Character, Variable Fonts & Glyphs', action: () => onAction('window:type') },
      { label: 'Rasterize Type Layer', action: () => onAction('type:rasterize') },
    ],
    Select: [
      { label: 'All', shortcut: 'Ctrl+A', action: () => onAction('select:all') },
      { label: 'Deselect', shortcut: 'Ctrl+D', action: () => onAction('select:deselect') },
      { label: 'Inverse', shortcut: 'Ctrl+Shift+I', action: () => onAction('select:inverse') },
      { separator: true },
      { label: 'Subject', action: () => onAction('select:subject') },
      { label: 'Color Range...', action: () => onAction('select:color-range') },
      { label: 'Focus Area...', action: () => onAction('select:focus-area') },
      { label: 'Select and Mask...', action: () => onAction('select:refine') },
      { separator: true },
      { label: 'Modify → Feather (4px)', action: () => onAction('select:feather') },
      { label: 'Modify → Expand (4px)', action: () => onAction('select:expand') },
      { label: 'Modify → Contract (4px)', action: () => onAction('select:contract') },
    ],
    Filter: [
      { label: 'Camera Raw Filter...', shortcut: 'Ctrl+Shift+A', action: () => onAction('filter:camera-raw') },
      { label: 'Liquify...', shortcut: 'Ctrl+Shift+X', action: () => onAction('filter:liquify') },
      { label: 'Neural Filters...', action: () => onAction('filter:neural') },
      { separator: true },
      { label: 'Blur → Gaussian Blur...', action: () => onAction('flt:gaussian-blur') },
      { label: 'Blur → Motion Blur...', action: () => onAction('flt:motion-blur') },
      { label: 'Sharpen → Unsharp Mask...', action: () => onAction('flt:unsharp-mask') },
      { label: 'Noise → Add Noise...', action: () => onAction('flt:add-noise') },
      { label: 'Stylize → Emboss', action: () => onAction('flt:emboss') },
      { label: 'Other → High Pass...', action: () => onAction('flt:high-pass') },
    ],
    View: [
      { label: 'Zoom In', shortcut: 'Ctrl++', action: () => onAction('view:zoom-in') },
      { label: 'Zoom Out', shortcut: 'Ctrl+-', action: () => onAction('view:zoom-out') },
      { label: '100%', shortcut: 'Ctrl+1', action: () => onAction('view:zoom-100') },
      { label: 'Fit on Screen', shortcut: 'Ctrl+0', action: () => onAction('view:fit') },
      { separator: true },
      { label: showRulers ? '✓ Rulers' : 'Rulers', shortcut: 'Ctrl+R', action: () => setShowRulers(!showRulers) },
      { label: showGrid ? '✓ Pixel Grid' : 'Pixel Grid', action: () => setShowGrid(!showGrid) },
    ],
    Plugins: [
      { label: '3D Design & Modeling Studio...', action: () => onAction('3d:studio') },
      { label: 'Plugin & Extension Manager...', action: () => onAction('window:plugins') },
    ],
    Window: [
      { label: 'Home Screen', action: () => setShowHome(!showHome) },
      { label: showTimeline ? '✓ Timeline' : 'Timeline', action: () => setShowTimeline(!showTimeline) },
      { separator: true },
      { label: 'Color / Swatches / Gradients / Patterns', action: () => onAction('top:color') },
      { label: 'Properties', action: () => onAction('mid:properties') },
      { label: 'Adjustments', action: () => onAction('mid:adjustments') },
      { label: 'Navigator', action: () => onAction('mid:navigator') },
      { label: 'Brush Settings', action: () => onAction('mid:brush-settings') },
      { label: 'Layers / Channels / Paths', action: () => onAction('bottom:layers') },
      { separator: true },
      { label: 'History', action: () => onAction('drawer:history') },
      { label: 'Actions', action: () => onAction('drawer:actions') },
      { label: 'Character & Glyphs', action: () => onAction('drawer:type-glyphs') },
      { label: '3D LUT Studio', action: () => onAction('drawer:luts') },
      { label: 'Info Readout', action: () => onAction('drawer:info') },
      { label: 'Snapshots', action: () => onAction('drawer:snapshots') },
      { separator: true },
      { label: 'Save Custom Workspace...', action: () => saveCurrentWorkspace(`Custom-${savedWorkspaces.length + 1}`) },
    ],
    Help: [
      { label: 'Discover / Quick Search Tools...', shortcut: 'Ctrl+F', action: () => onAction('help:search') },
      { label: 'Photoshop Keyboard Shortcuts', action: () => onAction('help:search') },
    ],
  };

  return (
    <header className="ps-titlebar">
      <div className="ps-titlebar-left" ref={menuRef}>
        <div className="ps-badge" title="Adobe Photoshop 2026 Replica">Ps</div>

        <nav className="ps-menubar">
          {Object.entries(menus).map(([name, items]) => (
            <div className="ps-menu-wrapper" key={name}>
              <button
                className={`ps-menu-trigger ${openMenu === name ? 'open' : ''}`}
                onClick={() => setOpenMenu(openMenu === name ? null : name)}
                onMouseEnter={() => { if (openMenu) setOpenMenu(name); }}
              >
                {name}
              </button>
              {openMenu === name && (
                <div className="ps-dropdown">
                  {items.map((item, idx) =>
                    item.separator ? (
                      <div key={idx} className="ps-dropdown-sep" />
                    ) : (
                      <button
                        key={item.label}
                        className="ps-dropdown-item"
                        onClick={() => {
                          setOpenMenu(null);
                          item.action?.();
                        }}
                      >
                        <span>{item.label}</span>
                        {item.shortcut && <span className="ps-dropdown-shortcut">{item.shortcut}</span>}
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          ))}
        </nav>
      </div>

      <div className="ps-titlebar-center">Adobe Photoshop 2026</div>

      <div className="ps-titlebar-right">
        <button className="ps-win-btn" onClick={() => window.desktopAPI?.minimize()} title="Minimize"><Minus size={12} /></button>
        <button className="ps-win-btn" onClick={() => window.desktopAPI?.maximize()} title={isMaximized ? 'Restore' : 'Maximize'}><Square size={10} /></button>
        <button className="ps-win-btn close" onClick={() => window.desktopAPI?.close()} title="Close"><X size={13} /></button>
      </div>
    </header>
  );
};
