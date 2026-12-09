import React, { useEffect } from 'react';
import { FolderPlus, Send } from 'lucide-react';
import { decodeBufferToDocument } from '../../engine/psdCodec';
import { useEditorStore } from '../../store/useEditorStore';
import type { AssetEntry } from '../../types/desktop';

export const AssetLibraryPanel: React.FC = () => {
  const assets = useEditorStore((s) => s.assets);
  const setAssets = useEditorStore((s) => s.setAssets);
  const openDocument = useEditorStore((s) => s.openDocument);
  const setStatusText = useEditorStore((s) => s.setStatusText);

  useEffect(() => {
    window.desktopAPI?.listAssets().then(setAssets);
  }, [setAssets]);

  const handleImport = async () => {
    const paths = await window.desktopAPI?.openFiles([
      { name: 'Creative Assets (.svg, .png, .cube, .abr, .pat, .ttf)', extensions: ['svg', 'png', 'jpg', 'cube', 'abr', 'pat', 'grd', 'ttf', 'otf'] },
    ]);
    if (!paths || paths.length === 0) return;
    for (const p of paths) await window.desktopAPI!.importAsset(p);
    setAssets(await window.desktopAPI!.listAssets());
  };

  const handleUseAsset = async (asset: AssetEntry) => {
    const buf = await window.desktopAPI?.readBuffer(asset.path);
    if (!buf) return;
    if (['.svg', '.png', '.jpg', '.jpeg', '.webp', '.psd'].includes(asset.ext)) {
      const doc = await decodeBufferToDocument(buf, asset.name, asset.path);
      openDocument(doc);
    } else {
      setStatusText(`Loaded ${asset.category} resource: ${asset.name}`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>
        Manage local vectors, overlays, LUTs, brushes, and fonts in your desktop library.
      </div>
      <button className="ps-btn" onClick={handleImport} style={{ justifyContent: 'center' }}>
        <FolderPlus size={13} /> Import Asset...
      </button>

      {assets.map((a) => (
        <div
          key={a.id}
          style={{ background: '#242424', border: '1px solid var(--ps-border)', borderRadius: 4, padding: '7px 9px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</div>
            <div style={{ fontSize: 10, color: 'var(--ps-ps-blue)', textTransform: 'uppercase' }}>{a.category} • {(a.sizeBytes / 1024).toFixed(1)} KB</div>
          </div>
          <button className="ps-icon-btn" onClick={() => handleUseAsset(a)} title="Open Asset">
            <Send size={13} />
          </button>
        </div>
      ))}
    </div>
  );
};
