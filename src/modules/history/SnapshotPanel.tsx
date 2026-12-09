import React, { useEffect } from 'react';
import { Camera, RotateCcw, Trash2 } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';

interface SnapshotPanelProps {
  onTakeSnapshot: () => Promise<void>;
  onRestoreSnapshot: (psdPath: string) => Promise<void>;
}

export const SnapshotPanel: React.FC<SnapshotPanelProps> = ({ onTakeSnapshot, onRestoreSnapshot }) => {
  const snapshots = useEditorStore((s) => s.snapshots);
  const setSnapshots = useEditorStore((s) => s.setSnapshots);
  const autoSaveMinutes = useEditorStore((s) => s.autoSaveMinutes);
  const setAutoSaveMinutes = useEditorStore((s) => s.setAutoSaveMinutes);

  useEffect(() => {
    window.desktopAPI?.listSnapshots().then(setSnapshots);
  }, [setSnapshots]);

  const handleDelete = async (id: string) => {
    const next = await window.desktopAPI?.deleteSnapshot(id);
    if (next) setSnapshots(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>
        Local `.psd` version snapshots saved to disk so you can roll back any time.
      </div>

      <button className="ps-btn primary" onClick={onTakeSnapshot} style={{ justifyContent: 'center' }}>
        <Camera size={13} /> Take PSD Snapshot Now
      </button>

      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11 }}>
        <span>Auto-Save Interval</span>
        <select
          className="ps-select"
          value={autoSaveMinutes}
          onChange={(e) => setAutoSaveMinutes(Number(e.target.value))}
        >
          <option value={0}>Off</option>
          <option value={2}>Every 2 min</option>
          <option value={5}>Every 5 min</option>
          <option value={10}>Every 10 min</option>
        </select>
      </label>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {snapshots.map((s) => (
          <div
            key={s.id}
            style={{
              background: '#242424',
              border: '1px solid var(--ps-border)',
              borderRadius: 4,
              padding: '7px 9px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {s.docName}
              </div>
              <div style={{ fontSize: 10, color: 'var(--ps-text-muted)' }}>
                {new Date(s.timestamp).toLocaleTimeString()} • {(s.sizeBytes / 1024).toFixed(0)} KB
              </div>
            </div>
            <div style={{ display: 'flex', gap: 2 }}>
              <button className="ps-icon-btn" onClick={() => onRestoreSnapshot(s.psdPath)} title="Restore Snapshot">
                <RotateCcw size={13} />
              </button>
              <button className="ps-icon-btn" onClick={() => handleDelete(s.id)} title="Delete Snapshot">
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
