import React, { useEffect, useRef, useState } from 'react';
import { Home, Minus, Square, X, Layers, Camera, Download, FolderCog } from 'lucide-react';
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
  const workspacePreset = useEditorStore((s) => s.workspacePreset);
  const setWorkspacePreset = useEditorStore((s) => s.setWorkspacePreset);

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
      { separator: true },
      { label: 'Take Local Snapshot', action: () => onAction('file:snapshot') },
      { label: 'Exit', shortcut: 'Alt+F4', action: () => window.desktopAPI?.close() },
    ],
    Edit: [
      { label: 'Undo', shortcut: 'Ctrl+Z', action: () => onAction('edit:undo') },
      { label: 'Redo', shortcut: 'Ctrl+Shift+Z', action: () => onAction('edit:redo') },
      { separator: true },
      { label: 'Preferences: Dark Gray Theme', action: () => onAction('edit:theme-dark') },
    ],
    Image: [
      { label: 'Image Size...', shortcut: 'Ctrl+Alt+I', action: () => onAction('image:info') },
      { label: 'Rotate Canvas 90° CW', action: () => onAction('image:rotate90') },
      { label: 'Flip Horizontal', action: () => onAction('image:fliph') },
    ],
    Layer: [
      { label: 'New Dodge & Burn (50% Gray)', action: () => onAction('layer:dodge-burn') },
      { label: 'Frequency Separation (Retouch)', action: () => onAction('layer:freq-sep') },
      { label: 'Flatten Image', action: () => onAction('layer:flatten') },
    ],
    Filter: [
      { label: 'Camera Raw Studio (Enhanced)...', shortcut: 'Ctrl+Shift+A', action: () => onAction('filter:camera-raw') },
      { label: '3D LUT & Color Lookup...', action: () => onAction('filter:luts') },
    ],
    Window: [
      { label: 'Home Screen', action: () => setShowHome(!showHome) },
      { separator: true },
      { label: '3D LUT Studio', action: () => onAction('window:luts') },
      { label: 'Asset Library (.abr / .pat / .cube)', action: () => onAction('window:assets') },
      { label: 'Local Version Snapshots', action: () => onAction('window:snapshots') },
    ],
  };

  return (
    <header className="ps-titlebar">
      <div className="ps-titlebar-left" ref={menuRef}>
        <div className="ps-badge" title="PsPe Studio">
          Ps
        </div>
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
                onMouseEnter={() => {
                  if (openMenu) setOpenMenu(name);
                }}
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

        <button className="ps-icon-btn" onClick={() => onAction('filter:camera-raw')} title="Camera Raw Studio">
          <Camera size={13} /> Camera Raw
        </button>
        <button className="ps-icon-btn" onClick={() => onAction('file:export-as')} title="Export As (1x/2x/3x)">
          <Download size={13} /> Export As
        </button>
        <button className="ps-icon-btn" onClick={() => onAction('file:batch')} title="Batch Image Processor">
          <FolderCog size={13} /> Batch
        </button>
      </div>

      <div className="ps-titlebar-right">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginRight: 10 }}>
          <Layers size={13} color="var(--ps-text-muted)" />
          <select
            className="ps-select"
            style={{ padding: '2px 6px', fontSize: 11 }}
            value={workspacePreset}
            onChange={(e) => setWorkspacePreset(e.target.value as typeof workspacePreset)}
          >
            <option value="Essentials">Essentials</option>
            <option value="Photography">Photography</option>
            <option value="Graphic & Web">Graphic & Web</option>
          </select>
        </div>

        <button className="ps-win-btn" onClick={() => window.desktopAPI?.minimize()} title="Minimize">
          <Minus size={13} />
        </button>
        <button className="ps-win-btn" onClick={() => window.desktopAPI?.maximize()} title={isMaximized ? 'Restore' : 'Maximize'}>
          <Square size={11} />
        </button>
        <button className="ps-win-btn close" onClick={() => window.desktopAPI?.close()} title="Close">
          <X size={14} />
        </button>
      </div>
    </header>
  );
};
