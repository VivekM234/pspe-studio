import React, { useEffect, useRef, useState } from 'react';
import { Home, Minus, Square, X, Layers, Camera, Download, Sparkles, Box, Film } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';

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
  const workspaceName = useEditorStore((s) => s.workspaceName);
  const savedWorkspaces = useEditorStore((s) => s.savedWorkspaces);
  const applyWorkspace = useEditorStore((s) => s.applyWorkspace);
  const saveCurrentWorkspace = useEditorStore((s) => s.saveCurrentWorkspace);
  const showTimeline = useEditorStore((s) => s.showTimeline);
  const setShowTimeline = useEditorStore((s) => s.setShowTimeline);

  useEffect(() => {
    window.desktopAPI?.isMaximized().then(setIsMaximized);
    const unsub = window.desktopAPI?.onMaximizedChange(setIsMaximized);
    return () => unsub?.();
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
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
      { label: 'Automate: Batch Image Processor...', action: () => onAction('file:batch') },
      { label: 'Take Local PSD Snapshot', action: () => onAction('file:snapshot') },
      { separator: true },
      { label: 'Exit', shortcut: 'Alt+F4', action: () => window.desktopAPI?.close() },
    ],
    Edit: [
      { label: 'Undo', shortcut: 'Ctrl+Z', action: () => onAction('edit:undo') },
      { label: 'Redo', shortcut: 'Ctrl+Shift+Z', action: () => onAction('edit:redo') },
      { separator: true },
      { label: 'Content-Aware Fill Workspace...', action: () => onAction('edit:content-aware') },
      { label: 'Generative Fill / Expand...', action: () => onAction('edit:generative-fill') },
      { label: 'Sky Replacement...', action: () => onAction('edit:sky-replacement') },
    ],
    Image: [
      { label: 'Mode: 8-Bit RGB', action: () => onAction('mode:rgb8') },
      { label: 'Mode: 16-Bit RGB', action: () => onAction('mode:rgb16') },
      { label: 'Mode: 32-Bit HDR Float', action: () => onAction('mode:rgb32') },
      { label: 'Mode: CIE Lab Color', action: () => onAction('mode:lab') },
      { separator: true },
      { label: 'Resize 50%', action: () => onAction('image:half') },
    ],
    Layer: [
      { label: 'New Layer', shortcut: 'Ctrl+Shift+N', action: () => onAction('layer:new') },
      { label: 'Add Layer Mask', action: () => onAction('layer:mask') },
      { label: 'New Dodge & Burn (50% Gray)', action: () => onAction('layer:dodge-burn') },
      { separator: true },
      { label: 'Duplicate Layer', action: () => onAction('layer:duplicate') },
      { label: 'Merge Down', action: () => onAction('layer:merge-down') },
      { label: 'Flatten Image', action: () => onAction('layer:flatten') },
    ],
    Select: [
      { label: 'Color Range...', action: () => onAction('select:color-range') },
      { label: 'Focus Area...', action: () => onAction('select:focus-area') },
      { label: 'Select and Mask (Refine Hair)...', action: () => onAction('select:refine') },
      { separator: true },
      { label: 'Deselect', shortcut: 'Ctrl+D', action: () => onAction('select:deselect') },
    ],
    Filter: [
      { label: 'Camera Raw Studio (WebGL2 + Masks)...', shortcut: 'Ctrl+Shift+A', action: () => onAction('filter:camera-raw') },
      { label: 'Neural Filters (Skin / Colorize / Depth)...', action: () => onAction('filter:neural') },
      { label: '3D LUT Studio (.cube)...', action: () => onAction('window:luts') },
    ],
    '3D': [
      { label: '3D Design & Modeling Studio...', action: () => onAction('3d:studio') },
    ],
    Window: [
      { label: 'Home Screen', action: () => setShowHome(!showHome) },
      { label: showTimeline ? 'Hide Timeline (Animation)' : 'Show Timeline (Animation)', action: () => setShowTimeline(!showTimeline) },
      { separator: true },
      { label: 'Layers', action: () => onAction('window:layers') },
      { label: 'Brush Settings & Dynamics', action: () => onAction('window:brush') },
      { label: 'Type, Variable Fonts & Glyphs', action: () => onAction('window:type') },
      { label: 'History & History Brush', action: () => onAction('window:history') },
      { label: 'Actions Recorder', action: () => onAction('window:actions') },
      { label: '3D LUT Studio', action: () => onAction('window:luts') },
      { label: 'Asset Library', action: () => onAction('window:assets') },
      { label: 'Local PSD Snapshots', action: () => onAction('window:snapshots') },
      { separator: true },
      { label: 'Desktop Plugins & Extensions...', action: () => onAction('window:plugins') },
      { label: 'Save Custom Workspace...', action: () => saveCurrentWorkspace(`Custom-${savedWorkspaces.length + 1}`) },
    ],
  };

  return (
    <header className="ps-titlebar">
      <div className="ps-titlebar-left" ref={menuRef}>
        <div className="ps-badge" title="PsPe Studio 2.0">Ps</div>
        <button
          className={`ps-icon-btn ${showHome ? 'active' : ''}`}
          onClick={() => setShowHome(!showHome)}
          title="Toggle Home Screen"
        >
          <Home size={14} />
        </button>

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

        <div style={{ width: 1, height: 16, background: 'var(--ps-border-subtle)', margin: '0 4px' }} />

        <button className="ps-icon-btn" onClick={() => onAction('filter:camera-raw')}><Camera size={13} /> Camera Raw</button>
        <button className="ps-icon-btn" onClick={() => onAction('filter:neural')}><Sparkles size={13} /> Neural</button>
        <button className="ps-icon-btn" onClick={() => onAction('3d:studio')}><Box size={13} /> 3D</button>
        <button className="ps-icon-btn" onClick={() => setShowTimeline(!showTimeline)}><Film size={13} /> Timeline</button>
        <button className="ps-icon-btn" onClick={() => onAction('file:export-as')}><Download size={13} /> Export</button>
      </div>

      <div className="ps-titlebar-right">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginRight: 10 }}>
          <Layers size={13} color="var(--ps-text-muted)" />
          <select
            className="ps-select"
            style={{ padding: '2px 6px', fontSize: 11 }}
            value={workspaceName}
            onChange={(e) => applyWorkspace(e.target.value)}
          >
            {savedWorkspaces.map((w) => (
              <option key={w.name} value={w.name}>{w.name}</option>
            ))}
          </select>
        </div>

        <button className="ps-win-btn" onClick={() => window.desktopAPI?.minimize()} title="Minimize"><Minus size={13} /></button>
        <button className="ps-win-btn" onClick={() => window.desktopAPI?.maximize()} title={isMaximized ? 'Restore' : 'Maximize'}><Square size={11} /></button>
        <button className="ps-win-btn close" onClick={() => window.desktopAPI?.close()} title="Close"><X size={14} /></button>
      </div>
    </header>
  );
};
