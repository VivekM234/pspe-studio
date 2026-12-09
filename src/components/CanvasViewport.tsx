import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Wand2, X } from 'lucide-react';
import {
  stampBrushDab,
  stampCloneDab,
  stampHistoryBrushDab,
  stampMixerBrushDab,
} from '../engine/brushEngine';
import { compositeDocument } from '../engine/documentModel';
import {
  computeSelectionBounds,
  createLassoMask,
  createMarqueeMask,
  selectMagicWand,
} from '../engine/selectionEngine';
import { useEditorStore } from '../store/useEditorStore';

export const CanvasViewport: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const documents = useEditorStore((s) => s.documents);
  const activeDocId = useEditorStore((s) => s.activeDocId);
  const setActiveDocId = useEditorStore((s) => s.setActiveDocId);
  const closeDocument = useEditorStore((s) => s.closeDocument);
  const doc = useEditorStore((s) => s.getActiveDoc());

  const activeTool = useEditorStore((s) => s.activeTool);
  const fgColor = useEditorStore((s) => s.fgColor);
  const setFgColor = useEditorStore((s) => s.setFgColor);
  const brush = useEditorStore((s) => s.brush);
  const mixerReservoir = useEditorStore((s) => s.mixerReservoir);
  const setMixerReservoir = useEditorStore((s) => s.setMixerReservoir);
  const wandTolerance = useEditorStore((s) => s.wandTolerance);
  const zoom = useEditorStore((s) => s.zoom);
  const setZoom = useEditorStore((s) => s.setZoom);
  const panX = useEditorStore((s) => s.panX);
  const panY = useEditorStore((s) => s.panY);
  const setPan = useEditorStore((s) => s.setPan);
  const setActiveModal = useEditorStore((s) => s.setActiveModal);
  const setStatusText = useEditorStore((s) => s.setStatusText);

  const commitLayerPixels = useEditorStore((s) => s.commitLayerPixels);
  const updateLayerMeta = useEditorStore((s) => s.updateLayerMeta);
  const pushHistory = useEditorStore((s) => s.pushHistory);
  const setSelectionMask = useEditorStore((s) => s.setSelectionMask);
  const cropActiveDocument = useEditorStore((s) => s.cropActiveDocument);
  const addTextLayer = useEditorStore((s) => s.addTextLayer);

  const showTimeline = useEditorStore((s) => s.showTimeline);
  const timelinePlaying = useEditorStore((s) => s.timelinePlaying);
  const activeFrameIndex = useEditorStore((s) => s.activeFrameIndex);
  const setActiveFrameIndex = useEditorStore((s) => s.setActiveFrameIndex);

  const [dragBox, setDragBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [lassoPts, setLassoPts] = useState<Array<{ x: number; y: number }>>([]);
  const [cloneOffset, setCloneOffset] = useState<{ dx: number; dy: number } | null>(null);
  const [cloneSource, setCloneSource] = useState<{ x: number; y: number } | null>(null);

  const paintingRef = useRef<{
    active: boolean;
    pixels: Uint8ClampedArray | null;
    lastX: number;
    lastY: number;
    startX: number;
    startY: number;
    layerStartX: number;
    layerStartY: number;
    reservoir: typeof mixerReservoir;
  }>({
    active: false,
    pixels: null,
    lastX: 0,
    lastY: 0,
    startX: 0,
    startY: 0,
    layerStartX: 0,
    layerStartY: 0,
    reservoir: mixerReservoir,
  });

  // Render composite whenever document or timeline frame changes
  const renderComposite = (overridePixels?: Uint8ClampedArray) => {
    if (!doc || !canvasRef.current) return;
    const frameOverride = showTimeline ? doc.timelineFrames[activeFrameIndex] : undefined;

    if (overridePixels) {
      const tempDoc = {
        ...doc,
        layers: doc.layers.map((l) => (l.id === doc.activeLayerId ? { ...l, pixels: overridePixels } : l)),
      };
      compositeDocument(tempDoc, canvasRef.current, frameOverride);
    } else {
      compositeDocument(doc, canvasRef.current, frameOverride);
    }
  };

  useEffect(() => {
    renderComposite();
  }, [doc, showTimeline, activeFrameIndex]);

  // Timeline playback loop
  useEffect(() => {
    if (!timelinePlaying || !doc || doc.timelineFrames.length <= 1) return;
    const curFrame = doc.timelineFrames[activeFrameIndex] ?? doc.timelineFrames[0];
    const timer = setTimeout(() => {
      setActiveFrameIndex((activeFrameIndex + 1) % doc.timelineFrames.length);
    }, curFrame?.durationMs ?? 200);
    return () => clearTimeout(timer);
  }, [timelinePlaying, activeFrameIndex, doc, setActiveFrameIndex]);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * doc!.width;
    const y = ((e.clientY - rect.top) / rect.height) * doc!.height;
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!doc) return;
    const activeLayer = doc.layers.find((l) => l.id === doc.activeLayerId);
    if (!activeLayer) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = toCanvasCoords(e);

    if (activeTool === 'hand') {
      paintingRef.current = {
        ...paintingRef.current,
        active: true,
        startX: e.clientX - panX,
        startY: e.clientY - panY,
      };
      return;
    }

    if (activeTool === 'zoom') {
      setZoom(e.altKey ? zoom * 0.8 : zoom * 1.25);
      return;
    }

    if (activeTool === 'eyedropper') {
      const ix = Math.max(0, Math.min(doc.width - 1, Math.round(x)));
      const iy = Math.max(0, Math.min(doc.height - 1, Math.round(y)));
      const ctx = canvasRef.current!.getContext('2d')!;
      const px = ctx.getImageData(ix, iy, 1, 1).data;
      const hex = `#${[px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      setFgColor(hex);
      setStatusText(`Sampled color ${hex}`);
      return;
    }

    if (activeTool === 'text') {
      addTextLayer('New Type Layer');
      return;
    }

    if (activeTool === 'wand' || activeTool === 'object-select') {
      const tol = activeTool === 'object-select' ? Math.max(28, wandTolerance + 14) : wandTolerance;
      const mask = selectMagicWand(activeLayer.pixels, doc.width, doc.height, x - activeLayer.x, y - activeLayer.y, tol);
      setSelectionMask(mask, computeSelectionBounds(mask, doc.width, doc.height));
      return;
    }

    if (activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse' || activeTool === 'crop') {
      setDragBox({ x0: x, y0: y, x1: x, y1: y });
      paintingRef.current.active = true;
      return;
    }

    if (activeTool === 'lasso') {
      setLassoPts([{ x, y }]);
      paintingRef.current.active = true;
      return;
    }

    if (activeTool === 'move') {
      paintingRef.current = {
        ...paintingRef.current,
        active: true,
        startX: x,
        startY: y,
        layerStartX: activeLayer.x,
        layerStartY: activeLayer.y,
      };
      return;
    }

    if (activeTool === 'gradient') {
      const copy = new Uint8ClampedArray(activeLayer.pixels);
      const c = document.createElement('canvas');
      c.width = doc.width;
      c.height = doc.height;
      const ctx = c.getContext('2d')!;
      ctx.putImageData(new ImageData(copy, doc.width, doc.height), 0, 0);
      const grad = ctx.createLinearGradient(0, 0, doc.width, doc.height);
      grad.addColorStop(0, fgColor);
      grad.addColorStop(1, useEditorStore.getState().bgColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, doc.width, doc.height);
      commitLayerPixels('Gradient Fill', ctx.getImageData(0, 0, doc.width, doc.height).data);
      return;
    }

    if (activeTool === 'clone' && e.altKey) {
      setCloneSource({ x, y });
      setCloneOffset(null);
      setStatusText(`Clone source set at (${Math.round(x)}, ${Math.round(y)})`);
      return;
    }

    if (activeLayer.locked) {
      setStatusText('Active layer is locked');
      return;
    }

    // Brush-like stroke start
    const work = new Uint8ClampedArray(activeLayer.pixels);
    const localX = x - activeLayer.x;
    const localY = y - activeLayer.y;
    const pose = { pressure: e.pressure || 1, tiltX: e.tiltX || 0, tiltY: e.tiltY || 0, twist: e.twist || 0 };

    if (activeTool === 'clone' && cloneSource && !cloneOffset) {
      setCloneOffset({ dx: cloneSource.x - x, dy: cloneSource.y - y });
    }

    let nextRes = mixerReservoir;
    if (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'color-replace') {
      stampBrushDab(work, doc.width, doc.height, localX, localY, fgColor, brush, activeTool, pose, doc.selectionMask);
    } else if (activeTool === 'mixer-brush') {
      nextRes = stampMixerBrushDab(work, doc.width, doc.height, localX, localY, mixerReservoir, brush, doc.selectionMask);
    } else if (activeTool === 'history-brush' || activeTool === 'art-history-brush') {
      const histSnap = doc.history[doc.historyBrushIndex] ?? doc.history[0];
      const histLayer = histSnap.layers.find((l) => l.id === activeLayer.id) ?? histSnap.layers[0];
      if (histLayer) {
        stampHistoryBrushDab(
          work,
          histLayer.pixels,
          doc.width,
          doc.height,
          localX,
          localY,
          brush,
          activeTool === 'art-history-brush',
          doc.selectionMask
        );
      }
    } else if (activeTool === 'clone' && (cloneOffset || cloneSource)) {
      const off = cloneOffset ?? { dx: cloneSource!.x - x, dy: cloneSource!.y - y };
      stampCloneDab(work, doc.width, doc.height, localX, localY, off.dx, off.dy, brush, doc.selectionMask);
    }

    paintingRef.current = {
      active: true,
      pixels: work,
      lastX: localX,
      lastY: localY,
      startX: x,
      startY: y,
      layerStartX: activeLayer.x,
      layerStartY: activeLayer.y,
      reservoir: nextRes,
    };
    renderComposite(work);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!doc || !paintingRef.current.active) return;

    if (activeTool === 'hand') {
      setPan(e.clientX - paintingRef.current.startX, e.clientY - paintingRef.current.startY);
      return;
    }

    const { x, y } = toCanvasCoords(e);

    if (dragBox) {
      setDragBox({ ...dragBox, x1: x, y1: y });
      return;
    }

    if (activeTool === 'lasso') {
      setLassoPts((pts) => [...pts, { x, y }]);
      return;
    }

    if (activeTool === 'move') {
      const dx = Math.round(x - paintingRef.current.startX);
      const dy = Math.round(y - paintingRef.current.startY);
      updateLayerMeta(doc.activeLayerId, {
        x: paintingRef.current.layerStartX + dx,
        y: paintingRef.current.layerStartY + dy,
      });
      return;
    }

    const work = paintingRef.current.pixels;
    if (!work) return;
    const activeLayer = doc.layers.find((l) => l.id === doc.activeLayerId);
    if (!activeLayer) return;

    const lx = x - activeLayer.x;
    const ly = y - activeLayer.y;
    const dist = Math.hypot(lx - paintingRef.current.lastX, ly - paintingRef.current.lastY);
    const stepPx = Math.max(1.5, brush.size * brush.spacing);
    const steps = Math.max(1, Math.floor(dist / stepPx));
    const pose = { pressure: e.pressure || 1, tiltX: e.tiltX || 0, tiltY: e.tiltY || 0, twist: e.twist || 0 };

    let res = paintingRef.current.reservoir;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const px = paintingRef.current.lastX + (lx - paintingRef.current.lastX) * t;
      const py = paintingRef.current.lastY + (ly - paintingRef.current.lastY) * t;

      if (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'color-replace') {
        stampBrushDab(work, doc.width, doc.height, px, py, fgColor, brush, activeTool, pose, doc.selectionMask);
      } else if (activeTool === 'mixer-brush') {
        res = stampMixerBrushDab(work, doc.width, doc.height, px, py, res, brush, doc.selectionMask);
      } else if (activeTool === 'history-brush' || activeTool === 'art-history-brush') {
        const histSnap = doc.history[doc.historyBrushIndex] ?? doc.history[0];
        const histLayer = histSnap.layers.find((l) => l.id === activeLayer.id) ?? histSnap.layers[0];
        if (histLayer) {
          stampHistoryBrushDab(
            work,
            histLayer.pixels,
            doc.width,
            doc.height,
            px,
            py,
            brush,
            activeTool === 'art-history-brush',
            doc.selectionMask
          );
        }
      } else if (activeTool === 'clone' && cloneOffset) {
        stampCloneDab(work, doc.width, doc.height, px, py, cloneOffset.dx, cloneOffset.dy, brush, doc.selectionMask);
      }
    }

    paintingRef.current.lastX = lx;
    paintingRef.current.lastY = ly;
    paintingRef.current.reservoir = res;
    renderComposite(work);
  };

  const handlePointerUp = () => {
    if (!doc || !paintingRef.current.active) return;
    paintingRef.current.active = false;

    if (dragBox) {
      const left = Math.min(dragBox.x0, dragBox.x1);
      const top = Math.min(dragBox.y0, dragBox.y1);
      const w = Math.abs(dragBox.x1 - dragBox.x0);
      const h = Math.abs(dragBox.y1 - dragBox.y0);
      setDragBox(null);

      if (w > 4 && h > 4) {
        if (activeTool === 'crop') {
          cropActiveDocument(left, top, w, h);
        } else {
          const mask = createMarqueeMask(
            doc.width,
            doc.height,
            dragBox.x0,
            dragBox.y0,
            dragBox.x1,
            dragBox.y1,
            activeTool === 'marquee-ellipse'
          );
          setSelectionMask(mask, computeSelectionBounds(mask, doc.width, doc.height));
        }
      }
      return;
    }

    if (activeTool === 'lasso' && lassoPts.length > 2) {
      const mask = createLassoMask(doc.width, doc.height, lassoPts);
      setSelectionMask(mask, computeSelectionBounds(mask, doc.width, doc.height));
      setLassoPts([]);
      return;
    }

    if (activeTool === 'move') {
      pushHistory('Move Layer');
      return;
    }

    if (paintingRef.current.pixels) {
      const label =
        activeTool === 'mixer-brush'
          ? 'Mixer Brush Stroke'
          : activeTool === 'history-brush'
            ? 'History Brush'
            : activeTool === 'art-history-brush'
              ? 'Art History Brush'
              : activeTool === 'eraser'
                ? 'Eraser'
                : 'Brush Stroke';
      setMixerReservoir(paintingRef.current.reservoir);
      commitLayerPixels(label, paintingRef.current.pixels);
      paintingRef.current.pixels = null;
    }
  };

  if (!doc) {
    return (
      <div className="ps-canvas-area" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#777' }}>
        Create a new document or open an image from File.
      </div>
    );
  }

  return (
    <div className="ps-canvas-area" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Document Tabs */}
      <div
        style={{
          height: 26,
          background: '#222',
          borderBottom: '1px solid var(--ps-border)',
          display: 'flex',
          alignItems: 'center',
          overflowX: 'auto',
        }}
      >
        {documents.map((d) => {
          const active = d.id === activeDocId;
          return (
            <div
              key={d.id}
              onClick={() => setActiveDocId(d.id)}
              style={{
                height: '100%',
                padding: '0 10px',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 11,
                cursor: 'pointer',
                background: active ? '#1e1e1e' : '#2a2a2a',
                borderRight: '1px solid var(--ps-border)',
                borderTop: active ? '2px solid var(--ps-accent)' : '2px solid transparent',
                color: active ? '#fff' : 'var(--ps-text-muted)',
              }}
            >
              <span>
                {d.name} @ {Math.round(zoom * 100)}% ({d.colorMode})
              </span>
              <button
                className="ps-icon-btn"
                style={{ width: 16, height: 16, padding: 0 }}
                onClick={(ev) => {
                  ev.stopPropagation();
                  closeDocument(d.id);
                }}
              >
                <X size={11} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Viewport */}
      <div
        ref={containerRef}
        onWheel={(e) => {
          if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
            setZoom(zoom * (e.deltaY < 0 ? 1.1 : 0.9));
          }
        }}
        style={{
          flex: 1,
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#181818',
        }}
      >
        <div
          style={{
            position: 'relative',
            transform: `translate(${panX}px, ${panY}px)`,
            boxShadow: '0 8px 36px rgba(0,0,0,0.7)',
            border: '1px solid #333',
            backgroundImage:
              'linear-gradient(45deg, #2b2b2b 25%, transparent 25%), linear-gradient(-45deg, #2b2b2b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2b2b2b 75%), linear-gradient(-45deg, transparent 75%, #2b2b2b 75%)',
            backgroundSize: '16px 16px',
            backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
          }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{
              display: 'block',
              width: doc.width * zoom,
              height: doc.height * zoom,
              cursor: activeTool === 'hand' ? 'grab' : activeTool === 'move' ? 'move' : 'crosshair',
              touchAction: 'none',
            }}
          />

          {/* Selection Marching-Ants Box */}
          {doc.selectionBounds && (
            <div
              style={{
                position: 'absolute',
                left: doc.selectionBounds.x * zoom,
                top: doc.selectionBounds.y * zoom,
                width: doc.selectionBounds.w * zoom,
                height: doc.selectionBounds.h * zoom,
                border: '1.5px dashed #ffffff',
                boxShadow: '0 0 0 1px rgba(0,0,0,0.8)',
                pointerEvents: 'none',
              }}
            />
          )}

          {/* Drag Marquee / Crop Preview */}
          {dragBox && (
            <div
              style={{
                position: 'absolute',
                left: Math.min(dragBox.x0, dragBox.x1) * zoom,
                top: Math.min(dragBox.y0, dragBox.y1) * zoom,
                width: Math.abs(dragBox.x1 - dragBox.x0) * zoom,
                height: Math.abs(dragBox.y1 - dragBox.y0) * zoom,
                border: `1.5px dashed ${activeTool === 'crop' ? '#31a8ff' : '#fff'}`,
                borderRadius: activeTool === 'marquee-ellipse' ? '50%' : 0,
                pointerEvents: 'none',
              }}
            />
          )}
        </div>

        {/* Photoshop Contextual Task Bar when a selection is active */}
        {doc.selectionBounds && (
          <div
            style={{
              position: 'absolute',
              bottom: 16,
              left: '50%',
              transform: 'translateX(-50%)',
              background: '#2c2c2c',
              border: '1px solid #454545',
              borderRadius: 8,
              padding: '5px 8px',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
              zIndex: 20,
            }}
          >
            <button className="ps-btn primary" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => setActiveModal('generative-fill')}>
              <Sparkles size={12} /> Generative Fill
            </button>
            <button className="ps-btn" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => setActiveModal('content-aware-fill')}>
              Content-Aware Fill
            </button>
            <button className="ps-btn" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => setActiveModal('select-and-mask')}>
              <Wand2 size={12} /> Select &amp; Mask
            </button>
            <button className="ps-btn" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => setSelectionMask(null, null)}>
              Deselect
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
