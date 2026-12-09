import React, { useState } from 'react';
import { Copy, Film, Pause, Play, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { compositeDocument } from '../../engine/documentModel';
import { useEditorStore } from '../../store/useEditorStore';

export const TimelinePanel: React.FC = () => {
  const doc = useEditorStore((s) => s.getActiveDoc());
  const timelinePlaying = useEditorStore((s) => s.timelinePlaying);
  const setTimelinePlaying = useEditorStore((s) => s.setTimelinePlaying);
  const activeFrameIndex = useEditorStore((s) => s.activeFrameIndex);
  const setActiveFrameIndex = useEditorStore((s) => s.setActiveFrameIndex);
  const setShowTimeline = useEditorStore((s) => s.setShowTimeline);

  const addTimelineFrame = useEditorStore((s) => s.addTimelineFrame);
  const duplicateTimelineFrame = useEditorStore((s) => s.duplicateTimelineFrame);
  const deleteTimelineFrame = useEditorStore((s) => s.deleteTimelineFrame);
  const updateTimelineFrameDuration = useEditorStore((s) => s.updateTimelineFrameDuration);
  const syncActiveLayerStateToFrame = useEditorStore((s) => s.syncActiveLayerStateToFrame);
  const setStatusText = useEditorStore((s) => s.setStatusText);

  const [exporting, setExporting] = useState(false);

  if (!doc) return null;

  const handleExportWebm = async () => {
    if (!window.desktopAPI) return;
    const outPath = await window.desktopAPI.saveFile(`${doc.name.replace(/\.[^.]+$/, '')}.webm`, [
      { name: 'WebM Video', extensions: ['webm'] },
    ]);
    if (!outPath) return;

    setExporting(true);
    try {
      const c = document.createElement('canvas');
      c.width = doc.width;
      c.height = doc.height;
      const stream = c.captureStream(30);
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const done = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      });

      recorder.start();
      for (const frame of doc.timelineFrames) {
        compositeDocument(doc, c, frame);
        await new Promise((r) => setTimeout(r, frame.durationMs));
      }
      recorder.stop();
      const videoBlob = await done;
      await window.desktopAPI.writeBuffer(outPath, await videoBlob.arrayBuffer());
      setStatusText(`Exported Timeline Video: ${outPath}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      style={{
        height: 155,
        background: 'var(--ps-bg-panel)',
        borderTop: '1px solid var(--ps-border)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div className="ps-dock-header" style={{ height: 28, padding: '0 8px', gap: 6, flexWrap: 'nowrap', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', overflow: 'hidden' }}>
          <span style={{ fontSize: 10.5 }}>Timeline</span>
          <button
            className="ps-icon-btn"
            onClick={() => setTimelinePlaying(!timelinePlaying)}
            title={timelinePlaying ? 'Pause' : 'Play'}
          >
            {timelinePlaying ? <Pause size={12} /> : <Play size={12} />}
          </button>
          <button className="ps-icon-btn" onClick={addTimelineFrame} title="New Frame">
            <Plus size={12} /> Frame
          </button>
          <button className="ps-icon-btn" onClick={duplicateTimelineFrame} title="Duplicate Frame">
            <Copy size={12} />
          </button>
          <button className="ps-icon-btn" onClick={syncActiveLayerStateToFrame} title="Save Layer Positions/Visibility to Active Frame">
            <RefreshCw size={12} /> Keyframe
          </button>
          <button className="ps-icon-btn" onClick={() => deleteTimelineFrame(activeFrameIndex)} title="Delete Frame">
            <Trash2 size={12} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, whiteSpace: 'nowrap' }}>
          <button className="ps-btn" style={{ padding: '2px 8px', fontSize: 10.5 }} disabled={exporting} onClick={handleExportWebm}>
            <Film size={11} /> {exporting ? 'Rendering...' : 'Export .webm'}
          </button>
          <button className="ps-icon-btn" onClick={() => setShowTimeline(false)}>
            <X size={13} />
          </button>
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', overflowX: 'auto' }}>
        {doc.timelineFrames.map((f, idx) => (
          <div
            key={f.id}
            onClick={() => setActiveFrameIndex(idx)}
            style={{
              minWidth: 105,
              height: 92,
              background: idx === activeFrameIndex ? '#3f4f63' : '#232323',
              border: `1px solid ${idx === activeFrameIndex ? 'var(--ps-accent)' : 'var(--ps-border-subtle)'}`,
              borderRadius: 4,
              padding: 8,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 11 }}>Frame {idx + 1}</div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10 }}>
              <span>ms:</span>
              <input
                className="ps-input"
                type="number"
                style={{ width: 54, padding: '2px 4px', fontSize: 10 }}
                value={f.durationMs}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => updateTimelineFrameDuration(idx, Math.max(30, Number(e.target.value)))}
              />
            </label>
          </div>
        ))}
      </div>
    </div>
  );
};
