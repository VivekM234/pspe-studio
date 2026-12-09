import React, { useEffect } from 'react';
import { FolderPlus, Send } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import type { AssetEntry } from '../../types/desktop';

interface AssetLibraryPanelProps {
  onLoadBufferIntoPhotopea: (buffer: ArrayBuffer, name: string) => Promise<void>;
}

export const AssetLibraryPanel: React.FC<AssetLibraryPanelProps> = ({ onLoadBufferIntoPhotopea }) => {
  const assets = useEditorStore((s) => s.assets);
  const setAssets = useEditorStore((s) => s.setAssets);

  useEffect(() => {
    window.desktopAPI?.listAssets().then(setAssets);
  }, [setAssets]);

  const handleImport = async () => {
    const paths = await window.desktopAPI?.openFiles([
      {
        name: 'Creative Assets (.abr, .pat, .grd, .ttf, .otf, .svg)',
        extensions: ['abr', 'pat', 'grd', 'ttf', 'otf', 'svg', 'cube'],
      },
    ]);
    if (!paths || paths.length === 0) return;
    for (const p of paths) {
      await window.desktopAPI!.importAsset(p);
    }
    const updated = await window.desktopAPI!.listAssets();
    setAssets(updated);
  };

  const handleLoadAsset = async (asset: AssetEntry) => {
    const buf = await window.desktopAPI?.readBuffer(asset.path);
    if (buf) {
      await onLoadBufferIntoPhotopea(buf, asset.name);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>
        Store local Photoshop brushes (`.abr`), patterns (`.pat`), gradients (`.grd`), fonts, and SVGs for one-click injection.
      </div>

      <button className="ps-btn" onClick={handleImport} style={{ justifyContent: 'center' }}>
        <FolderPlus size={13} /> Import Asset...
      </button>

      {assets.length === 0 ? (
        <div style={{ fontSize: 11, color: '#777', textAlign: 'center', padding: 16 }}>
          No local assets yet. Click Import Asset to add `.abr`, `.pat`, `.grd`, `.ttf`, or `.svg` files.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {assets.map((a) => (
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
                gap: 8,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {a.name}
                </div>
                <div style={{ fontSize: 10, color: 'var(--ps-ps-blue)', textTransform: 'uppercase' }}>
                  {a.category} • {(a.sizeBytes / 1024).toFixed(1)} KB
                </div>
              </div>
              <button className="ps-icon-btn" onClick={() => handleLoadAsset(a)} title="Load into Photopea">
                <Send size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
