import React, { useEffect, useRef, useState } from 'react';
import { FlipHorizontal, FlipVertical, RotateCcw, RotateCw, Scissors, Sparkles, Wand2, X } from 'lucide-react';
import {
  floodFillPixels,
  stampBrushDab,
  stampCloneDab,
  stampFilterBrushDab,
  stampHistoryBrushDab,
  stampMixerBrushDab,
  stampSpotHealingDab,
  stampToningBrushDab,
} from '../engine/brushEngine';
import { compositeDocument, createSolidLayer, hasPixels, isPaintable } from '../engine/documentModel';
import {
  combineSelectionMasks,
  computeSelectionBounds,
  createLassoMask,
  createMarqueeMask,
  extractSelectionBoundaryCoords,
  selectMagicWand,
} from '../engine/selectionEngine';
import { useEditorStore } from '../store/useEditorStore';

function paintBlockedMessage(kind: string): string {
  switch (kind) {
    case 'smart-object':
      return 'Smart objects are non-destructive: use smart filters, or Rasterize the layer to paint on it';
    case 'group':
      return 'Select a pixel layer inside the group to paint';
    case 'adjustment':
      return 'Adjustment layers have no pixels: paint on a pixel layer, or edit the adjustment in Properties';
    default:
      return 'This layer cannot be painted on';
  }
}

export const CanvasViewport: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);

  const documents = useEditorStore((s) => s.documents);
  const activeDocId = useEditorStore((s) => s.activeDocId);
  const setActiveDocId = useEditorStore((s) => s.setActiveDocId);
  const closeDocument = useEditorStore((s) => s.closeDocument);
  const doc = useEditorStore((s) => s.getActiveDoc());

  const activeTool = useEditorStore((s) => s.activeTool);
  const fgColor = useEditorStore((s) => s.fgColor);
  const bgColor = useEditorStore((s) => s.bgColor);
  const setFgColor = useEditorStore((s) => s.setFgColor);
  const brush = useEditorStore((s) => s.brush);
  const mixerReservoir = useEditorStore((s) => s.mixerReservoir);
  const setMixerReservoir = useEditorStore((s) => s.setMixerReservoir);
  const wandTolerance = useEditorStore((s) => s.wandTolerance);
  const selectionMode = useEditorStore((s) => s.selectionMode);
  const gradientType = useEditorStore((s) => s.gradientType);
  const shapeType = useEditorStore((s) => s.shapeType);
  const shapeStrokeWidth = useEditorStore((s) => s.shapeStrokeWidth);
  const quickMaskMode = useEditorStore((s) => s.quickMaskMode);
  const showRulers = useEditorStore((s) => s.showRulers);
  const showGrid = useEditorStore((s) => s.showGrid);
  const zoom = useEditorStore((s) => s.zoom);
  const setZoom = useEditorStore((s) => s.setZoom);
  const panX = useEditorStore((s) => s.panX);
  const panY = useEditorStore((s) => s.panY);
  const setPan = useEditorStore((s) => s.setPan);
  const setCursorInfo = useEditorStore((s) => s.setCursorInfo);
  const setActiveModal = useEditorStore((s) => s.setActiveModal);
  const setStatusText = useEditorStore((s) => s.setStatusText);

  const commitLayerPixels = useEditorStore((s) => s.commitLayerPixels);
  const addRasterLayerWithPixels = useEditorStore((s) => s.addRasterLayerWithPixels);
  const addTextLayerAt = useEditorStore((s) => s.addTextLayerAt);
  const translateLayerBy = useEditorStore((s) => s.translateLayerBy);
  const pushHistory = useEditorStore((s) => s.pushHistory);
  const setSelectionMask = useEditorStore((s) => s.setSelectionMask);
  const addPathPoint = useEditorStore((s) => s.addPathPoint);

  const isFreeTransforming = useEditorStore((s) => s.isFreeTransforming);
  const transformDraft = useEditorStore((s) => s.transformDraft);
  const updateTransformDraft = useEditorStore((s) => s.updateTransformDraft);
  const commitFreeTransform = useEditorStore((s) => s.commitFreeTransform);
  const cancelFreeTransform = useEditorStore((s) => s.cancelFreeTransform);
  const selectSubject = useEditorStore((s) => s.selectSubject);
  const removeBackground = useEditorStore((s) => s.removeBackground);
  const cropDraft = useEditorStore((s) => s.cropDraft);
  const setCropDraft = useEditorStore((s) => s.setCropDraft);

  const showTimeline = useEditorStore((s) => s.showTimeline);
  const timelinePlaying = useEditorStore((s) => s.timelinePlaying);
  const activeFrameIndex = useEditorStore((s) => s.activeFrameIndex);
  const setActiveFrameIndex = useEditorStore((s) => s.setActiveFrameIndex);

  const [dragBox, setDragBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [lassoPts, setLassoPts] = useState<Array<{ x: number; y: number }>>([]);
  const [cloneSource, setCloneSource] = useState<{ x: number; y: number } | null>(null);
  const [cloneOffset, setCloneOffset] = useState<{ dx: number; dy: number } | null>(null);
  const [inlineTextPos, setInlineTextPos] = useState<{ x: number; y: number; value: string; openedAt: number } | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [antsPhase, setAntsPhase] = useState(0);

  const paintingRef = useRef<{
    active: boolean;
    pixels: Uint8ClampedArray | null;
    quickMask: Uint8ClampedArray | null;
    lastX: number;
    lastY: number;
    startX: number;
    startY: number;
    layerStartX: number;
    layerStartY: number;
    transformDrag?: { mode: 'scale-br' | 'rotate'; startScaleX: number; startScaleY: number; startRot: number };
    reservoir: typeof mixerReservoir;
  }>({
    active: false,
    pixels: null,
    quickMask: null,
    lastX: 0,
    lastY: 0,
    startX: 0,
    startY: 0,
    layerStartX: 0,
    layerStartY: 0,
    reservoir: mixerReservoir,
  });

  const renderComposite = (overridePixels?: Uint8ClampedArray) => {
    if (!doc || !canvasRef.current) return;
    const frameOverride = showTimeline ? doc.timelineFrames[activeFrameIndex] : undefined;
    const tempDoc = {
      ...doc,
      layers: doc.layers.map((l) => {
        if (l.id === doc.activeLayerId) {
          const base = overridePixels ? { ...l, pixels: overridePixels } : l;
          return isFreeTransforming && transformDraft ? { ...base, ...transformDraft } : base;
        }
        return l;
      }),
    };
    compositeDocument(tempDoc, canvasRef.current, frameOverride);
  };

  useEffect(() => {
    renderComposite();
  }, [doc, showTimeline, activeFrameIndex, isFreeTransforming, transformDraft]);

  // Animate marching ants phase
  useEffect(() => {
    if (!doc?.selectionMask && !quickMaskMode) return;
    const id = setInterval(() => setAntsPhase((p) => (p + 1) % 8), 160);
    return () => clearInterval(id);
  }, [doc?.selectionMask, quickMaskMode]);

  // Render Overlay (Marching Ants, Quick Mask Rubylith, Lasso, Pen Path, Grid)
  useEffect(() => {
    const ov = overlayRef.current;
    if (!ov || !doc) return;
    ov.width = doc.width;
    ov.height = doc.height;
    const ctx = ov.getContext('2d')!;
    ctx.clearRect(0, 0, doc.width, doc.height);

    // Quick Mask red rubylith tint
    if (quickMaskMode && doc.selectionMask) {
      const img = ctx.createImageData(doc.width, doc.height);
      const d = img.data;
      for (let i = 0; i < doc.selectionMask.length; i++) {
        if (doc.selectionMask[i] < 128) {
          d[i * 4] = 235;
          d[i * 4 + 1] = 28;
          d[i * 4 + 2] = 28;
          d[i * 4 + 3] = 105;
        }
      }
      ctx.putImageData(img, 0, 0);
    }

    // Marching ants contour for ANY selection shape
    if (doc.selectionMask && !quickMaskMode) {
      const boundary = extractSelectionBoundaryCoords(doc.selectionMask, doc.width, doc.height);
      const img = ctx.getImageData(0, 0, doc.width, doc.height);
      const d = img.data;
      for (let k = 0; k < boundary.length; k++) {
        const pos = boundary[k];
        const px = pos % doc.width;
        const py = (pos - px) / doc.width;
        const white = ((px + py + antsPhase) % 8) < 4;
        const p4 = pos * 4;
        d[p4] = white ? 255 : 0;
        d[p4 + 1] = white ? 255 : 0;
        d[p4 + 2] = white ? 255 : 0;
        d[p4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }

    // Active Lasso live preview
    if (lassoPts.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(lassoPts[0].x, lassoPts[0].y);
      for (let i = 1; i < lassoPts.length; i++) ctx.lineTo(lassoPts[i].x, lassoPts[i].y);
      ctx.stroke();
      ctx.restore();
    }

    // Vector Paths (Pen Tool)
    const activePath = doc.paths.find((p) => p.id === doc.activePathId);
    if (activePath && activePath.points.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#31a8ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(activePath.points[0].x, activePath.points[0].y);
      for (let i = 1; i < activePath.points.length; i++) ctx.lineTo(activePath.points[i].x, activePath.points[i].y);
      if (activePath.closed) ctx.closePath();
      ctx.stroke();
      for (const pt of activePath.points) {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#1473e6';
        ctx.fillRect(pt.x - 3, pt.y - 3, 6, 6);
        ctx.strokeRect(pt.x - 3, pt.y - 3, 6, 6);
      }
      ctx.restore();
    }

    // Gradient / Shape Rubberband Preview
    if (dragBox && (activeTool === 'gradient' || activeTool === 'shape')) {
      ctx.save();
      if (activeTool === 'gradient') {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(dragBox.x0, dragBox.y0);
        ctx.lineTo(dragBox.x1, dragBox.y1);
        ctx.stroke();
      } else {
        const left = Math.min(dragBox.x0, dragBox.x1);
        const top = Math.min(dragBox.y0, dragBox.y1);
        const w = Math.abs(dragBox.x1 - dragBox.x0);
        const h = Math.abs(dragBox.y1 - dragBox.y0);
        ctx.fillStyle = fgColor;
        ctx.globalAlpha = 0.7;
        if (shapeType === 'ellipse') {
          ctx.beginPath();
          ctx.ellipse(left + w / 2, top + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (shapeType === 'line') {
          ctx.strokeStyle = fgColor;
          ctx.lineWidth = Math.max(3, shapeStrokeWidth);
          ctx.beginPath();
          ctx.moveTo(dragBox.x0, dragBox.y0);
          ctx.lineTo(dragBox.x1, dragBox.y1);
          ctx.stroke();
        } else {
          ctx.fillRect(left, top, w, h);
        }
      }
      ctx.restore();
    }

    // Optional Pixel Grid
    if (showGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      const step = 32;
      for (let x = step; x < doc.width; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, doc.height);
        ctx.stroke();
      }
      for (let y = step; y < doc.height; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(doc.width, y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }, [doc, antsPhase, quickMaskMode, lassoPts, dragBox, activeTool, fgColor, shapeType, shapeStrokeWidth, showGrid]);

  // Timeline playback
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
    return {
      x: ((e.clientX - rect.left) / rect.width) * doc!.width,
      y: ((e.clientY - rect.top) / rect.height) * doc!.height,
    };
  };

  const applySelection = (incoming: Uint8ClampedArray, shiftHeld: boolean, altHeld: boolean) => {
    const mode = shiftHeld ? 'add' : altHeld ? 'subtract' : selectionMode;
    const combined = combineSelectionMasks(doc!.selectionMask, incoming, mode);
    setSelectionMask(combined, computeSelectionBounds(combined, doc!.width, doc!.height));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!doc) return;
    const activeLayer = doc.layers.find((l) => l.id === doc.activeLayerId);
    if (!activeLayer) return;

    const { x, y } = toCanvasCoords(e);

    if (activeTool === 'text') {
      e.preventDefault();
      setInlineTextPos({ x: Math.round(x), y: Math.round(y), value: '', openedAt: Date.now() });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    if (activeTool === 'hand') {
      paintingRef.current = { ...paintingRef.current, active: true, startX: e.clientX - panX, startY: e.clientY - panY };
      return;
    }

    if (activeTool === 'zoom') {
      setZoom(e.altKey ? zoom * 0.8 : zoom * 1.25);
      return;
    }

    if (activeTool === 'eyedropper') {
      const ix = Math.max(0, Math.min(doc.width - 1, Math.round(x)));
      const iy = Math.max(0, Math.min(doc.height - 1, Math.round(y)));
      const px = canvasRef.current!.getContext('2d')!.getImageData(ix, iy, 1, 1).data;
      const hex = `#${[px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      setFgColor(hex);
      setStatusText(`Sampled ${hex} at (${ix}, ${iy})`);
      return;
    }

    if (activeTool === 'pen') {
      addPathPoint(x, y);
      return;
    }

    if (activeTool === 'wand' || activeTool === 'object-select') {
      const tol = activeTool === 'object-select' ? Math.max(26, wandTolerance + 14) : wandTolerance;
      const ownPixels = hasPixels(activeLayer);
      const src = ownPixels ? activeLayer.pixels : canvasRef.current!.getContext('2d')!.getImageData(0, 0, doc.width, doc.height).data;
      const mask = selectMagicWand(src, doc.width, doc.height, x - (ownPixels ? activeLayer.x : 0), y - (ownPixels ? activeLayer.y : 0), tol);
      applySelection(mask, e.shiftKey, e.altKey);
      return;
    }

    if (['marquee-rect', 'marquee-ellipse', 'crop', 'gradient', 'shape'].includes(activeTool)) {
      setDragBox({ x0: x, y0: y, x1: x, y1: y });
      paintingRef.current.active = true;
      return;
    }

    if (activeTool === 'lasso') {
      setLassoPts([{ x, y }]);
      paintingRef.current.active = true;
      return;
    }

    if (activeTool === 'bucket') {
      if (activeLayer.locked) return;
      if (!isPaintable(activeLayer)) {
        setStatusText(paintBlockedMessage(activeLayer.kind));
        return;
      }
      const copy = new Uint8ClampedArray(activeLayer.pixels);
      floodFillPixels(copy, doc.width, doc.height, x - activeLayer.x, y - activeLayer.y, fgColor, wandTolerance, doc.selectionMask);
      commitLayerPixels('Paint Bucket', copy);
      return;
    }

    if (activeTool === 'move') {
      paintingRef.current = {
        ...paintingRef.current,
        active: true,
        startX: x,
        startY: y,
        lastX: x,
        lastY: y,
        layerStartX: activeLayer.x,
        layerStartY: activeLayer.y,
      };
      return;
    }

    if (activeTool === 'clone' && e.altKey) {
      setCloneSource({ x, y });
      setCloneOffset(null);
      setStatusText(`Clone source set at (${Math.round(x)}, ${Math.round(y)})`);
      return;
    }

    // Quick Mask Painting Mode [Q]
    if (quickMaskMode) {
      const qm = doc.selectionMask ? new Uint8ClampedArray(doc.selectionMask) : new Uint8ClampedArray(doc.width * doc.height).fill(255);
      const qRgba = new Uint8ClampedArray(doc.width * doc.height * 4);
      for (let i = 0; i < qm.length; i++) {
        qRgba[i * 4] = qm[i];
        qRgba[i * 4 + 3] = 255;
      }
      stampBrushDab(qRgba, doc.width, doc.height, x, y, activeTool === 'eraser' ? '#000000' : '#ffffff', brush, 'brush');
      for (let i = 0; i < qm.length; i++) qm[i] = qRgba[i * 4];
      setSelectionMask(qm, computeSelectionBounds(qm, doc.width, doc.height));
      paintingRef.current = { ...paintingRef.current, active: true, quickMask: qm, lastX: x, lastY: y };
      return;
    }

    if (activeLayer.locked) {
      setStatusText('Layer is locked');
      return;
    }
    if (!isPaintable(activeLayer)) {
      setStatusText(paintBlockedMessage(activeLayer.kind));
      return;
    }

    const work = new Uint8ClampedArray(activeLayer.pixels);
    const localX = x - activeLayer.x;
    const localY = y - activeLayer.y;
    const pose = { pressure: e.pressure || 1, tiltX: e.tiltX || 0, tiltY: e.tiltY || 0, twist: e.twist || 0 };

    if (activeTool === 'clone' && cloneSource && !cloneOffset) {
      setCloneOffset({ dx: cloneSource.x - x, dy: cloneSource.y - y });
    }

    let nextRes = mixerReservoir;
    if (activeTool === 'brush' || activeTool === 'pencil' || activeTool === 'eraser' || activeTool === 'color-replace') {
      stampBrushDab(work, doc.width, doc.height, localX, localY, fgColor, brush, activeTool, pose, doc.selectionMask, activeLayer.lockTransparent);
    } else if (activeTool === 'mixer-brush') {
      nextRes = stampMixerBrushDab(work, doc.width, doc.height, localX, localY, mixerReservoir, brush, doc.selectionMask);
    } else if (activeTool === 'spot-healing') {
      stampSpotHealingDab(work, doc.width, doc.height, localX, localY, brush, doc.selectionMask);
    } else if (activeTool === 'dodge' || activeTool === 'burn' || activeTool === 'sponge') {
      stampToningBrushDab(work, doc.width, doc.height, localX, localY, activeTool, brush, doc.selectionMask);
    } else if (activeTool === 'blur-brush' || activeTool === 'sharpen-brush' || activeTool === 'smudge') {
      const m = activeTool === 'blur-brush' ? 'blur' : activeTool === 'sharpen-brush' ? 'sharpen' : 'smudge';
      stampFilterBrushDab(work, doc.width, doc.height, localX, localY, 0, 0, m, brush, doc.selectionMask);
    } else if (activeTool === 'history-brush' || activeTool === 'art-history-brush') {
      const histSnap = doc.history[doc.historyBrushIndex] ?? doc.history[0];
      const histLayer = histSnap.layers.find((l) => l.id === activeLayer.id) ?? histSnap.layers[0];
      if (histLayer) {
        stampHistoryBrushDab(work, histLayer.pixels, doc.width, doc.height, localX, localY, brush, activeTool === 'art-history-brush', doc.selectionMask);
      }
    } else if (activeTool === 'clone' && (cloneOffset || cloneSource)) {
      const off = cloneOffset ?? { dx: cloneSource!.x - x, dy: cloneSource!.y - y };
      stampCloneDab(work, doc.width, doc.height, localX, localY, off.dx, off.dy, brush, doc.selectionMask);
    }

    paintingRef.current = {
      active: true,
      pixels: work,
      quickMask: null,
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
    if (!doc) return;
    const { x, y } = toCanvasCoords(e);
    setHoverPos({ x, y });

    if (canvasRef.current) {
      const ix = Math.max(0, Math.min(doc.width - 1, Math.round(x)));
      const iy = Math.max(0, Math.min(doc.height - 1, Math.round(y)));
      const px = canvasRef.current.getContext('2d')!.getImageData(ix, iy, 1, 1).data;
      setCursorInfo({ x: ix, y: iy, r: px[0], g: px[1], b: px[2], a: px[3] });
    }

    if (!paintingRef.current.active) return;

    if (activeTool === 'hand') {
      setPan(e.clientX - paintingRef.current.startX, e.clientY - paintingRef.current.startY);
      return;
    }

    if (dragBox) {
      setDragBox({ ...dragBox, x1: x, y1: y });
      return;
    }

    if (activeTool === 'lasso') {
      setLassoPts((pts) => [...pts, { x, y }]);
      return;
    }

    if (activeTool === 'move') {
      const dx = Math.round(x - paintingRef.current.lastX);
      const dy = Math.round(y - paintingRef.current.lastY);
      if (dx !== 0 || dy !== 0) {
        translateLayerBy(doc.activeLayerId, dx, dy);
        paintingRef.current.lastX += dx; // keep sub-pixel remainder so slow drags are not lost
        paintingRef.current.lastY += dy;
      }
      return;
    }

    if (quickMaskMode && paintingRef.current.quickMask) {
      const qm = paintingRef.current.quickMask;
      const qRgba = new Uint8ClampedArray(doc.width * doc.height * 4);
      for (let i = 0; i < qm.length; i++) {
        qRgba[i * 4] = qm[i];
        qRgba[i * 4 + 3] = 255;
      }
      stampBrushDab(qRgba, doc.width, doc.height, x, y, activeTool === 'eraser' ? '#000000' : '#ffffff', brush, 'brush');
      for (let i = 0; i < qm.length; i++) qm[i] = qRgba[i * 4];
      setSelectionMask(qm, computeSelectionBounds(qm, doc.width, doc.height));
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
      const ddx = lx - paintingRef.current.lastX;
      const ddy = ly - paintingRef.current.lastY;

      if (activeTool === 'brush' || activeTool === 'pencil' || activeTool === 'eraser' || activeTool === 'color-replace') {
        stampBrushDab(work, doc.width, doc.height, px, py, fgColor, brush, activeTool, pose, doc.selectionMask, activeLayer.lockTransparent);
      } else if (activeTool === 'mixer-brush') {
        res = stampMixerBrushDab(work, doc.width, doc.height, px, py, res, brush, doc.selectionMask);
      } else if (activeTool === 'spot-healing') {
        stampSpotHealingDab(work, doc.width, doc.height, px, py, brush, doc.selectionMask);
      } else if (activeTool === 'dodge' || activeTool === 'burn' || activeTool === 'sponge') {
        stampToningBrushDab(work, doc.width, doc.height, px, py, activeTool, brush, doc.selectionMask);
      } else if (activeTool === 'blur-brush' || activeTool === 'sharpen-brush' || activeTool === 'smudge') {
        const m = activeTool === 'blur-brush' ? 'blur' : activeTool === 'sharpen-brush' ? 'sharpen' : 'smudge';
        stampFilterBrushDab(work, doc.width, doc.height, px, py, ddx, ddy, m, brush, doc.selectionMask);
      } else if (activeTool === 'history-brush' || activeTool === 'art-history-brush') {
        const histSnap = doc.history[doc.historyBrushIndex] ?? doc.history[0];
        const histLayer = histSnap.layers.find((l) => l.id === activeLayer.id) ?? histSnap.layers[0];
        if (histLayer) {
          stampHistoryBrushDab(work, histLayer.pixels, doc.width, doc.height, px, py, brush, activeTool === 'art-history-brush', doc.selectionMask);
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

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!doc || !paintingRef.current.active) return;
    paintingRef.current.active = false;
    paintingRef.current.quickMask = null;

    if (dragBox) {
      const box = dragBox;
      setDragBox(null);
      const left = Math.min(box.x0, box.x1);
      const top = Math.min(box.y0, box.y1);
      const w = Math.abs(box.x1 - box.x0);
      const h = Math.abs(box.y1 - box.y0);

      if (activeTool === 'crop' && w > 8 && h > 8) {
        setCropDraft({ x: left, y: top, w, h });
        return;
      }

      if (activeTool === 'gradient' && Math.hypot(box.x1 - box.x0, box.y1 - box.y0) > 4) {
        const activeLayer = doc.layers.find((l) => l.id === doc.activeLayerId);
        if (!activeLayer || activeLayer.locked) return;
        const c = document.createElement('canvas');
        c.width = doc.width;
        c.height = doc.height;
        const ctx = c.getContext('2d')!;
        ctx.putImageData(new ImageData(new Uint8ClampedArray(activeLayer.pixels), doc.width, doc.height), 0, 0);
        const grad =
          gradientType === 'radial'
            ? ctx.createRadialGradient(box.x0, box.y0, 0, box.x0, box.y0, Math.hypot(box.x1 - box.x0, box.y1 - box.y0))
            : ctx.createLinearGradient(box.x0, box.y0, box.x1, box.y1);
        grad.addColorStop(0, fgColor);
        grad.addColorStop(1, bgColor);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, doc.width, doc.height);
        commitLayerPixels('Gradient', ctx.getImageData(0, 0, doc.width, doc.height).data);
        return;
      }

      if (activeTool === 'shape' && w > 4 && h > 4) {
        const c = document.createElement('canvas');
        c.width = doc.width;
        c.height = doc.height;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = fgColor;
        ctx.strokeStyle = bgColor;
        ctx.lineWidth = shapeStrokeWidth;
        if (shapeType === 'rect') {
          ctx.fillRect(left, top, w, h);
          if (shapeStrokeWidth > 0) ctx.strokeRect(left, top, w, h);
        } else if (shapeType === 'rounded-rect') {
          ctx.beginPath();
          ctx.roundRect(left, top, w, h, Math.min(w, h) * 0.2);
          ctx.fill();
          if (shapeStrokeWidth > 0) ctx.stroke();
        } else if (shapeType === 'ellipse') {
          ctx.beginPath();
          ctx.ellipse(left + w / 2, top + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
          ctx.fill();
          if (shapeStrokeWidth > 0) ctx.stroke();
        } else if (shapeType === 'polygon') {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
            const px = left + w / 2 + Math.cos(a) * (w / 2);
            const py = top + h / 2 + Math.sin(a) * (h / 2);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          if (shapeStrokeWidth > 0) ctx.stroke();
        } else {
          ctx.strokeStyle = fgColor;
          ctx.lineWidth = Math.max(3, shapeStrokeWidth);
          ctx.beginPath();
          ctx.moveTo(box.x0, box.y0);
          ctx.lineTo(box.x1, box.y1);
          ctx.stroke();
        }
        const shapeLayer = createSolidLayer(`Shape (${shapeType})`, doc.width, doc.height, 'transparent');
        shapeLayer.kind = 'shape';
        addRasterLayerWithPixels(shapeLayer.name, ctx.getImageData(0, 0, doc.width, doc.height).data);
        return;
      }

      if ((activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse') && w > 2 && h > 2) {
        const mask = createMarqueeMask(doc.width, doc.height, box.x0, box.y0, box.x1, box.y1, activeTool === 'marquee-ellipse');
        applySelection(mask, e.shiftKey, e.altKey);
      }
      return;
    }

    if (activeTool === 'lasso' && lassoPts.length > 2) {
      const mask = createLassoMask(doc.width, doc.height, lassoPts);
      applySelection(mask, e.shiftKey, e.altKey);
      setLassoPts([]);
      return;
    }

    if (activeTool === 'move') {
      pushHistory('Move Layer');
      return;
    }

    if (paintingRef.current.pixels) {
      setMixerReservoir(paintingRef.current.reservoir);
      commitLayerPixels(activeTool.replace(/-/g, ' '), paintingRef.current.pixels);
      paintingRef.current.pixels = null;
    }
  };

  if (!doc) {
    return (
      <div className="ps-canvas-area" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#888' }}>
        Create or open a document from File.
      </div>
    );
  }

  const rulerTicksX = Array.from({ length: Math.ceil(doc.width / 100) + 1 }, (_, i) => i * 100);
  const rulerTicksY = Array.from({ length: Math.ceil(doc.height / 100) + 1 }, (_, i) => i * 100);

  return (
    <div className="ps-canvas-area" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Document Tabs */}
      <div style={{ height: 24, background: '#2e2e2e', borderBottom: '1px solid var(--ps-border)', display: 'flex', alignItems: 'center', overflowX: 'auto' }}>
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
                background: active ? '#424242' : '#323232',
                borderRight: '1px solid var(--ps-border)',
                color: active ? '#fff' : 'var(--ps-text-muted)',
              }}
            >
              <span>{d.name} @ {Math.round(zoom * 100)}% ({d.colorMode})</span>
              <button className="ps-icon-btn" style={{ width: 15, height: 15, padding: 0 }} onClick={(ev) => { ev.stopPropagation(); closeDocument(d.id); }}>
                <X size={10} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Main Canvas + Rulers */}
      <div
        onWheel={(e) => {
          if (e.ctrlKey || Math.abs(e.deltaY) > 0) setZoom(zoom * (e.deltaY < 0 ? 1.1 : 0.9));
        }}
        style={{ flex: 1, position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#282828' }}
      >
        {/* Top Ruler */}
        {showRulers && (
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 16, background: '#363636', borderBottom: '1px solid #222', zIndex: 15, display: 'flex', alignItems: 'flex-end', fontSize: 9, color: '#aaa', overflow: 'hidden', pointerEvents: 'none' }}>
            <div style={{ width: 16, height: 16, background: '#2d2d2d', borderRight: '1px solid #222', zIndex: 2 }} />
            {rulerTicksX.map((t) => (
              <span key={t} style={{ position: 'absolute', left: `calc(50% + ${(t - doc.width / 2) * zoom + panX}px)`, borderLeft: '1px solid #777', paddingLeft: 2, height: 10 }}>
                {t}
              </span>
            ))}
          </div>
        )}

        {/* Left Ruler */}
        {showRulers && (
          <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 16, background: '#363636', borderRight: '1px solid #222', zIndex: 14, fontSize: 8, color: '#aaa', overflow: 'hidden', pointerEvents: 'none' }}>
            {rulerTicksY.map((t) => (
              <span key={t} style={{ position: 'absolute', top: `calc(50% + ${(t - doc.height / 2) * zoom + panY}px)`, borderTop: '1px solid #777', width: 14, paddingTop: 1 }}>
                {t}
              </span>
            ))}
          </div>
        )}

        {/* Artboard / Canvas Container */}
        <div
          style={{
            position: 'relative',
            transform: `translate(${panX}px, ${panY}px)`,
            boxShadow: '0 6px 28px rgba(0,0,0,0.75)',
            backgroundImage:
              'linear-gradient(45deg, #ccc 25%, #fff 25%), linear-gradient(-45deg, #ccc 25%, #fff 25%), linear-gradient(45deg, #fff 75%, #ccc 75%), linear-gradient(-45deg, #fff 75%, #ccc 75%)',
            backgroundSize: '16px 16px',
            backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
          }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => setHoverPos(null)}
            style={{
              display: 'block',
              width: doc.width * zoom,
              height: doc.height * zoom,
              cursor: activeTool === 'hand' ? 'grab' : activeTool === 'move' ? 'move' : activeTool === 'text' ? 'text' : 'crosshair',
              touchAction: 'none',
            }}
          />

          <canvas
            ref={overlayRef}
            style={{
              position: 'absolute',
              inset: 0,
              width: doc.width * zoom,
              height: doc.height * zoom,
              pointerEvents: 'none',
            }}
          />

          {/* Live Brush Cursor Ring */}
          {hoverPos && ['brush', 'pencil', 'mixer-brush', 'eraser', 'clone', 'spot-healing', 'dodge', 'burn', 'sponge', 'smudge'].includes(activeTool) && (
            <div
              style={{
                position: 'absolute',
                left: (hoverPos.x - brush.size / 2) * zoom,
                top: (hoverPos.y - brush.size / 2) * zoom,
                width: Math.max(4, brush.size * zoom),
                height: Math.max(4, brush.size * zoom),
                border: '1px solid rgba(255,255,255,0.85)',
                boxShadow: '0 0 0 1px rgba(0,0,0,0.6)',
                borderRadius: '50%',
                pointerEvents: 'none',
              }}
            />
          )}

          {/* Free Transform Bounding Box (Ctrl+T — 8 handles + pivot crosshair like Photoshop 2026) */}
          {isFreeTransforming && transformDraft && (
            <div
              style={{
                position: 'absolute',
                left: transformDraft.x * zoom,
                top: transformDraft.y * zoom,
                width: doc.width * transformDraft.scaleX * zoom,
                height: doc.height * transformDraft.scaleY * zoom,
                border: '1.5px solid #1473e6',
                transform: `rotate(${transformDraft.rotation}deg)`,
                pointerEvents: 'none',
              }}
            >
              {/* Center Pivot Crosshair */}
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  border: '1.5px solid #fff',
                  boxShadow: '0 0 0 1px #1473e6',
                }}
              />
              {/* 8 White Square Handles */}
              {[
                { left: -4, top: -4 },
                { left: '50%', top: -4, transform: 'translateX(-50%)' },
                { right: -4, top: -4 },
                { left: -4, top: '50%', transform: 'translateY(-50%)' },
                { right: -4, top: '50%', transform: 'translateY(-50%)' },
                { left: -4, bottom: -4 },
                { left: '50%', bottom: -4, transform: 'translateX(-50%)' },
              ].map((pos, idx) => (
                <div
                  key={idx}
                  style={{
                    position: 'absolute',
                    ...pos,
                    width: 8,
                    height: 8,
                    background: '#fff',
                    border: '1px solid #1473e6',
                  }}
                />
              ))}
              {/* Interactive Bottom-Right Scale Handle */}
              <div
                style={{
                  position: 'absolute',
                  right: -5,
                  bottom: -5,
                  width: 9,
                  height: 9,
                  background: '#fff',
                  border: '1px solid #1473e6',
                  pointerEvents: 'auto',
                  cursor: 'nwse-resize',
                }}
                onPointerDown={(ev) => {
                  ev.stopPropagation();
                  const sx = ev.clientX;
                  const startScaleX = transformDraft.scaleX;
                  const startScaleY = transformDraft.scaleY;
                  const onMove = (m: PointerEvent) => {
                    const delta = (m.clientX - sx) / (doc.width * zoom);
                    updateTransformDraft({
                      scaleX: Math.max(0.1, startScaleX + delta),
                      scaleY: Math.max(0.1, startScaleY + delta),
                    });
                  };
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: -20,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: 11,
                  height: 11,
                  borderRadius: '50%',
                  background: '#1473e6',
                  border: '1.5px solid #fff',
                  pointerEvents: 'auto',
                  cursor: 'grab',
                }}
                title="Drag to Rotate"
                onPointerDown={(ev) => {
                  ev.stopPropagation();
                  const sx = ev.clientX;
                  const startRot = transformDraft.rotation;
                  const onMove = (m: PointerEvent) => updateTransformDraft({ rotation: Math.round(startRot + (m.clientX - sx) * 0.5) });
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
              />
            </div>
          )}

          {/* Crop Draft Box with Rule-of-Thirds */}
          {cropDraft && (
            <div
              style={{
                position: 'absolute',
                left: cropDraft.x * zoom,
                top: cropDraft.y * zoom,
                width: cropDraft.w * zoom,
                height: cropDraft.h * zoom,
                border: '2px solid #ffffff',
                boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)',
                pointerEvents: 'none',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gridTemplateRows: '1fr 1fr 1fr',
              }}
            >
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} style={{ border: '0.5px solid rgba(255,255,255,0.35)' }} />
              ))}
            </div>
          )}

          {/* Drag Marquee Preview */}
          {dragBox && (activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse' || activeTool === 'crop') && (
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

          {/* On-Canvas Inline Text Placement Box */}
          {inlineTextPos && (
            <div
              style={{
                position: 'absolute',
                left: inlineTextPos.x * zoom,
                top: inlineTextPos.y * zoom,
                zIndex: 30,
                display: 'flex',
                gap: 4,
              }}
              onPointerDown={(ev) => ev.stopPropagation()}
            >
              <input
                autoFocus
                className="ps-input"
                placeholder="Type & press Enter..."
                value={inlineTextPos.value}
                onChange={(e) => setInlineTextPos({ ...inlineTextPos, value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && inlineTextPos.value.trim()) {
                    addTextLayerAt(inlineTextPos.value, inlineTextPos.x, inlineTextPos.y);
                    setInlineTextPos(null);
                  } else if (e.key === 'Escape') {
                    setInlineTextPos(null);
                  }
                }}
                onBlur={() => {
                  if (Date.now() - inlineTextPos.openedAt < 250) return;
                  if (inlineTextPos.value.trim()) addTextLayerAt(inlineTextPos.value, inlineTextPos.x, inlineTextPos.y);
                  setInlineTextPos(null);
                }}
                style={{ minWidth: 180, background: 'rgba(20,20,20,0.92)', border: '1px solid #31a8ff', color: fgColor }}
              />
              <button
                className="ps-btn primary"
                style={{ padding: '2px 8px', fontSize: 11 }}
                onClick={() => {
                  if (inlineTextPos.value.trim()) addTextLayerAt(inlineTextPos.value, inlineTextPos.x, inlineTextPos.y);
                  setInlineTextPos(null);
                }}
              >
                OK
              </button>
            </div>
          )}
        </div>

        {/* Photoshop 2026 Floating Contextual Task Bar (Transform / Selection / Default Subject) */}
        {isFreeTransforming && transformDraft ? (
          <div
            style={{
              position: 'absolute',
              top: 12,
              left: '50%',
              transform: 'translateX(-50%)',
              background: '#323232',
              border: '1px solid #4d4d4d',
              borderRadius: 7,
              padding: '4px 8px',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 6px 20px rgba(0,0,0,0.65)',
              zIndex: 25,
            }}
          >
            <button className="ps-icon-btn" title="Rotate 90° CCW" onClick={() => updateTransformDraft({ rotation: transformDraft.rotation - 90 })}><RotateCcw size={12} /></button>
            <button className="ps-icon-btn" title="Rotate 90° CW" onClick={() => updateTransformDraft({ rotation: transformDraft.rotation + 90 })}><RotateCw size={12} /></button>
            <button className="ps-icon-btn" title="Flip Horizontal" onClick={() => updateTransformDraft({ scaleX: -transformDraft.scaleX })}><FlipHorizontal size={12} /></button>
            <button className="ps-icon-btn" title="Flip Vertical" onClick={() => updateTransformDraft({ scaleY: -transformDraft.scaleY })}><FlipVertical size={12} /></button>
            <div style={{ width: 1, height: 14, background: '#555' }} />
            <button className="ps-btn" style={{ padding: '2px 10px', fontSize: 11, borderRadius: 4 }} onClick={cancelFreeTransform}>Cancel</button>
            <button className="ps-btn primary" style={{ padding: '2px 10px', fontSize: 11, borderRadius: 4 }} onClick={commitFreeTransform}>Done</button>
          </div>
        ) : doc.selectionBounds && !quickMaskMode ? (
          <div
            style={{
              position: 'absolute',
              bottom: 28,
              left: '50%',
              transform: 'translateX(-50%)',
              background: '#323232',
              border: '1px solid #4d4d4d',
              borderRadius: 7,
              padding: '4px 8px',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 6px 20px rgba(0,0,0,0.6)',
              zIndex: 25,
            }}
          >
            <button className="ps-btn primary" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => setActiveModal('generative-fill')}>
              <Sparkles size={11} /> Generative Fill
            </button>
            <button className="ps-btn" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => setActiveModal('content-aware-fill')}>
              Content-Aware Fill
            </button>
            <button className="ps-btn" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => setActiveModal('select-and-mask')}>
              <Wand2 size={11} /> Select &amp; Mask
            </button>
            <button className="ps-btn" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => setSelectionMask(null, null)}>
              Deselect
            </button>
          </div>
        ) : (
          <div
            style={{
              position: 'absolute',
              bottom: 28,
              left: '50%',
              transform: 'translateX(-50%)',
              background: '#323232',
              border: '1px solid #4d4d4d',
              borderRadius: 7,
              padding: '4px 8px',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 6px 20px rgba(0,0,0,0.6)',
              zIndex: 25,
            }}
          >
            <button className="ps-icon-btn" onClick={selectSubject}><Sparkles size={12} /> Select subject</button>
            <div style={{ width: 1, height: 14, background: '#505050' }} />
            <button className="ps-icon-btn" onClick={removeBackground}><Scissors size={12} /> Remove background</button>
            <div style={{ width: 1, height: 14, background: '#505050' }} />
            <button className="ps-icon-btn" onClick={() => setActiveModal('camera-raw')}>Camera Raw</button>
          </div>
        )}

        {/* Photoshop Bottom-Left Viewport Info Strip */}
        <div
          style={{
            position: 'absolute',
            left: showRulers ? 20 : 6,
            bottom: 4,
            background: 'rgba(38,38,38,0.9)',
            border: '1px solid #484848',
            borderRadius: 3,
            padding: '2px 8px',
            display: 'flex',
            gap: 10,
            fontSize: 10.5,
            color: '#ccc',
            zIndex: 20,
          }}
        >
          <span>{Math.round(zoom * 100)}%</span>
          <span>|</span>
          <span>{doc.width} px × {doc.height} px ({doc.dpi} ppi)</span>
          <span>|</span>
          <span>Doc: {((doc.width * doc.height * 4 * doc.layers.filter(hasPixels).length) / (1024 * 1024)).toFixed(1)} MB</span>
        </div>
      </div>
    </div>
  );
};
