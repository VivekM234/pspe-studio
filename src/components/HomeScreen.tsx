import React from 'react';
import { FilePlus2, FolderOpen, Clock, Camera, Layers, FolderCog } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';

interface HomeScreenProps {
  onNewDoc: () => void;
  onOpenFiles: () => void;
  onOpenRecent: (filePath: string) => void;
  onOpenBatch: () => void;
  onEnterEditor: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onNewDoc,
  onOpenFiles,
  onOpenRecent,
  onOpenBatch,
  onEnterEditor,
}) => {
  const recentFiles = useEditorStore((s) => s.recentFiles);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: '#1e1e1e',
        zIndex: 50,
        display: 'flex',
      }}
    >
      {/* Left Photoshop Sidebar */}
      <aside
        style={{
          width: 220,
          background: '#262626',
          borderRight: '1px solid var(--ps-border)',
          padding: '20px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <div className="ps-badge" style={{ width: 28, height: 28, fontSize: 14 }}>
            Ps
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>PsPe Studio</div>
            <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>Desktop Edition</div>
          </div>
        </div>

        <button className="ps-btn primary" style={{ justifyContent: 'center' }} onClick={onNewDoc}>
          <FilePlus2 size={14} /> New file
        </button>
        <button className="ps-btn" style={{ justifyContent: 'center' }} onClick={onOpenFiles}>
          <FolderOpen size={14} /> Open...
        </button>

        <div style={{ height: 1, background: 'var(--ps-border-subtle)', margin: '10px 0' }} />

        <button className="ps-icon-btn" onClick={onEnterEditor}>
          <Layers size={14} /> Go to Workspace
        </button>
        <button className="ps-icon-btn" onClick={onOpenBatch}>
          <FolderCog size={14} /> Batch Processor
        </button>
      </aside>

      {/* Main Content */}
      <main style={{ flex: 1, padding: '28px 36px', overflowY: 'auto' }}>
        <h1 style={{ margin: '0 0 6px 0', fontSize: 22, fontWeight: 600 }}>Welcome to PsPe Studio</h1>
        <p style={{ margin: '0 0 24px 0', color: 'var(--ps-text-muted)' }}>
          Powered by Photopea&apos;s PSD engine with native desktop I/O, WebGL2 Camera Raw, 3D LUTs, and Batch Automation.
        </p>

        {/* Quick Start Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12, marginBottom: 32 }}>
          <div
            onClick={onNewDoc}
            style={{
              background: '#2c2c2c',
              border: '1px solid var(--ps-border-subtle)',
              borderRadius: 6,
              padding: 16,
              cursor: 'pointer',
            }}
          >
            <FilePlus2 size={20} color="var(--ps-ps-blue)" />
            <div style={{ fontWeight: 600, marginTop: 10 }}>1920 × 1080 Canvas</div>
            <div style={{ fontSize: 11, color: 'var(--ps-text-muted)', marginTop: 4 }}>Create a new layered PSD document</div>
          </div>

          <div
            onClick={onOpenFiles}
            style={{
              background: '#2c2c2c',
              border: '1px solid var(--ps-border-subtle)',
              borderRadius: 6,
              padding: 16,
              cursor: 'pointer',
            }}
          >
            <Camera size={20} color="#2d9d78" />
            <div style={{ fontWeight: 600, marginTop: 10 }}>Open Photo / PSD</div>
            <div style={{ fontSize: 11, color: 'var(--ps-text-muted)', marginTop: 4 }}>Supports PSD, PNG, JPG, WebP, SVG, RAW</div>
          </div>

          <div
            onClick={onOpenBatch}
            style={{
              background: '#2c2c2c',
              border: '1px solid var(--ps-border-subtle)',
              borderRadius: 6,
              padding: 16,
              cursor: 'pointer',
            }}
          >
            <FolderCog size={20} color="#e68619" />
            <div style={{ fontWeight: 600, marginTop: 10 }}>Batch Image Processor</div>
            <div style={{ fontSize: 11, color: 'var(--ps-text-muted)', marginTop: 4 }}>Resize, convert &amp; run scripts on folders</div>
          </div>
        </div>

        {/* Recent Files */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Clock size={14} color="var(--ps-text-muted)" />
          <span style={{ fontWeight: 600, fontSize: 13 }}>Recent Files</span>
        </div>

        {recentFiles.length === 0 ? (
          <div
            style={{
              background: '#252525',
              border: '1px dashed var(--ps-border-subtle)',
              borderRadius: 6,
              padding: 28,
              textAlign: 'center',
              color: 'var(--ps-text-muted)',
            }}
          >
            No recent files yet. Open a local PSD or image to see it here.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
            {recentFiles.map((file) => (
              <div
                key={file.path}
                onClick={() => onOpenRecent(file.path)}
                style={{
                  background: '#2c2c2c',
                  border: '1px solid var(--ps-border)',
                  borderRadius: 5,
                  padding: '10px 12px',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {file.name}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--ps-text-muted)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    marginTop: 2,
                  }}
                >
                  {file.path}
                </div>
                <div style={{ fontSize: 10, color: '#777', marginTop: 4 }}>
                  {(file.sizeBytes / 1024).toFixed(1)} KB • {new Date(file.lastOpened).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};
