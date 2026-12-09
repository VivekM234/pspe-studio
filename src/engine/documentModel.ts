import type { ColorMode } from './colorSpace';
import { toneMapHdr32ToRgba8 } from './colorSpace';

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'color-dodge'
  | 'color-burn'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'color';

export interface LayerEffects {
  dropShadow?: {
    enabled: boolean;
    color: string;
    opacity: number;
    angle: number;
    distance: number;
    blur: number;
  };
  outerGlow?: {
    enabled: boolean;
    color: string;
    opacity: number;
    blur: number;
  };
  stroke?: {
    enabled: boolean;
    color: string;
    size: number;
    opacity: number;
  };
  colorOverlay?: {
    enabled: boolean;
    color: string;
    opacity: number;
  };
}

export type DynamicTextWarp = 'none' | 'arch-up' | 'arch-down' | 'circle';

export interface TextLayerProps {
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  weight: number;
  widthAxis: number;
  slantAxis: number;
  letterSpacing: number;
  align: 'left' | 'center' | 'right';
  anchorX: number;
  anchorY: number;
  warpMode: DynamicTextWarp;
  warpBend: number; // 10..100
}

export interface ShapeLayerProps {
  shapeType: 'rect' | 'rounded-rect' | 'ellipse' | 'line' | 'polygon';
  fill: string;
  stroke: string;
  strokeWidth: number;
}

export interface LayerNode {
  id: string;
  name: string;
  kind: 'raster' | 'text' | 'shape' | 'group';
  visible: boolean;
  locked: boolean;
  lockTransparent: boolean;
  opacity: number; // 0..1
  fillOpacity: number; // 0..1
  blendMode: BlendMode;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number; // degrees
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  hdrPixels?: Float32Array;
  mask?: Uint8ClampedArray;
  maskEnabled?: boolean;
  effects?: LayerEffects;
  textProps?: TextLayerProps;
  shapeProps?: ShapeLayerProps;
}

export interface VectorPath {
  id: string;
  name: string;
  closed: boolean;
  points: Array<{ x: number; y: number }>;
}

export interface TimelineFrame {
  id: string;
  durationMs: number;
  layerStates: Record<string, { visible: boolean; opacity: number; x: number; y: number }>;
}

export interface HistorySnapshot {
  id: string;
  label: string;
  timestamp: number;
  width: number;
  height: number;
  layers: LayerNode[];
}

export interface PsDocument {
  id: string;
  name: string;
  filePath: string | null;
  width: number;
  height: number;
  dpi: number;
  colorMode: ColorMode;
  hdrExposureEV: number;
  channelVisibility: { r: boolean; g: boolean; b: boolean };
  layers: LayerNode[];
  activeLayerId: string;
  selectionMask: Uint8ClampedArray | null;
  selectionBounds: { x: number; y: number; w: number; h: number } | null;
  paths: VectorPath[];
  activePathId: string | null;
  history: HistorySnapshot[];
  historyIndex: number;
  historyBrushIndex: number;
  timelineFrames: TimelineFrame[];
}

export function createSolidLayer(
  name: string,
  width: number,
  height: number,
  fill: 'white' | 'black' | 'transparent' | [number, number, number, number] = 'transparent'
): LayerNode {
  const pixels = new Uint8ClampedArray(width * height * 4);
  if (fill !== 'transparent') {
    const rgba: [number, number, number, number] =
      fill === 'white' ? [255, 255, 255, 255] : fill === 'black' ? [0, 0, 0, 255] : fill;
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = rgba[0];
      pixels[i + 1] = rgba[1];
      pixels[i + 2] = rgba[2];
      pixels[i + 3] = rgba[3];
    }
  }
  return {
    id: `layer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    kind: 'raster',
    visible: true,
    locked: false,
    lockTransparent: false,
    opacity: 1,
    fillOpacity: 1,
    blendMode: 'normal',
    x: 0,
    y: 0,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    width,
    height,
    pixels,
  };
}

export function cloneLayersForHistory(layers: LayerNode[]): LayerNode[] {
  return layers.map((l) => ({
    ...l,
    pixels: new Uint8ClampedArray(l.pixels),
    mask: l.mask ? new Uint8ClampedArray(l.mask) : undefined,
    hdrPixels: l.hdrPixels ? new Float32Array(l.hdrPixels) : undefined,
    effects: l.effects ? JSON.parse(JSON.stringify(l.effects)) : undefined,
    textProps: l.textProps ? { ...l.textProps } : undefined,
    shapeProps: l.shapeProps ? { ...l.shapeProps } : undefined,
  }));
}

export function createNewDocument(
  name: string,
  width: number,
  height: number,
  dpi = 72,
  bg: 'white' | 'black' | 'transparent' = 'white',
  colorMode: ColorMode = 'RGB/8'
): PsDocument {
  const baseLayer = createSolidLayer('Background', width, height, bg);
  const initialLayers = [baseLayer];
  const initialSnap: HistorySnapshot = {
    id: `hist-0`,
    label: 'New Document',
    timestamp: Date.now(),
    width,
    height,
    layers: cloneLayersForHistory(initialLayers),
  };

  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    filePath: null,
    width,
    height,
    dpi,
    colorMode,
    hdrExposureEV: 0,
    channelVisibility: { r: true, g: true, b: true },
    layers: initialLayers,
    activeLayerId: baseLayer.id,
    selectionMask: null,
    selectionBounds: null,
    paths: [],
    activePathId: null,
    history: [initialSnap],
    historyIndex: 0,
    historyBrushIndex: 0,
    timelineFrames: [
      {
        id: 'frame-1',
        durationMs: 200,
        layerStates: {
          [baseLayer.id]: { visible: true, opacity: 1, x: 0, y: 0 },
        },
      },
    ],
  };
}

function mapBlendMode(mode: BlendMode): GlobalCompositeOperation {
  switch (mode) {
    case 'multiply':
    case 'screen':
    case 'overlay':
    case 'soft-light':
    case 'hard-light':
    case 'color-dodge':
    case 'color-burn':
    case 'difference':
    case 'exclusion':
    case 'hue':
    case 'color':
      return mode;
    default:
      return 'source-over';
  }
}

export function renderTextLayerPixels(layer: LayerNode): Uint8ClampedArray {
  const props = layer.textProps;
  if (!props) return layer.pixels;
  const c = document.createElement('canvas');
  c.width = layer.width;
  c.height = layer.height;
  const ctx = c.getContext('2d');
  if (!ctx) return layer.pixels;

  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = props.color;
  const oblique = props.slantAxis !== 0 ? `oblique ${props.slantAxis}deg ` : '';
  ctx.font = `${oblique}${props.weight} ${props.fontSize}px "${props.fontFamily}", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${props.letterSpacing}px`;
  }

  const warp = props.warpMode ?? 'none';
  if (warp === 'none') {
    ctx.textBaseline = 'top';
    ctx.textAlign = props.align;
    const lines = props.text.split('\n');
    lines.forEach((line, idx) => {
      ctx.fillText(line, props.anchorX, props.anchorY + idx * props.fontSize * 1.25);
    });
    return ctx.getImageData(0, 0, c.width, c.height).data;
  }

  // Dynamic curved / arched / circular text (matches Photoshop 2026 Dynamic Text)
  const chars = Array.from(props.text.replace(/\n/g, ' '));
  const widths = chars.map((ch) => ctx.measureText(ch).width + props.letterSpacing);
  const totalW = widths.reduce((a, b) => a + b, 0);
  const bendNorm = Math.max(0.15, (props.warpBend ?? 50) / 100);
  const radius =
    warp === 'circle'
      ? Math.max(40, totalW / (Math.PI * 1.65))
      : Math.max(60, (totalW / (Math.PI * bendNorm)) * 0.9);

  const cx = props.anchorX + totalW * 0.35;
  const cy = warp === 'arch-down' ? props.anchorY - radius * 0.6 : props.anchorY + radius;
  const totalAngle = totalW / radius;
  let cursorAngle = warp === 'arch-down' ? Math.PI / 2 + totalAngle / 2 : -Math.PI / 2 - totalAngle / 2;

  for (let i = 0; i < chars.length; i++) {
    const chAngle = widths[i] / radius;
    const mid = warp === 'arch-down' ? cursorAngle - chAngle / 2 : cursorAngle + chAngle / 2;
    ctx.save();
    ctx.translate(cx + Math.cos(mid) * radius, cy + Math.sin(mid) * radius);
    ctx.rotate(warp === 'arch-down' ? mid - Math.PI / 2 : mid + Math.PI / 2);
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
    cursorAngle = warp === 'arch-down' ? cursorAngle - chAngle : cursorAngle + chAngle;
  }

  return ctx.getImageData(0, 0, c.width, c.height).data;
}

export function compositeDocument(
  doc: PsDocument,
  targetCanvas: HTMLCanvasElement,
  frameOverrides?: TimelineFrame
): void {
  targetCanvas.width = doc.width;
  targetCanvas.height = doc.height;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, doc.width, doc.height);

  const scratch = document.createElement('canvas');
  const sCtx = scratch.getContext('2d')!;

  for (const layer of doc.layers) {
    const override = frameOverrides?.layerStates[layer.id];
    const visible = override ? override.visible : layer.visible;
    if (!visible) continue;

    const opacity = (override ? override.opacity : layer.opacity) * (layer.fillOpacity ?? 1);
    const ox = override ? override.x : layer.x;
    const oy = override ? override.y : layer.y;

    let rgba = layer.pixels;
    if (doc.colorMode === 'RGB/32 HDR' && layer.hdrPixels) {
      rgba = toneMapHdr32ToRgba8(layer.hdrPixels, doc.hdrExposureEV);
    } else if (layer.kind === 'text' && layer.textProps) {
      rgba = renderTextLayerPixels(layer);
    }

    scratch.width = layer.width;
    scratch.height = layer.height;
    const imgData = new ImageData(new Uint8ClampedArray(rgba), layer.width, layer.height);
    if (layer.mask && layer.maskEnabled !== false) {
      const d = imgData.data;
      for (let p = 0; p < layer.mask.length; p++) {
        d[p * 4 + 3] = Math.round((d[p * 4 + 3] * layer.mask[p]) / 255);
      }
    }
    sCtx.putImageData(imgData, 0, 0);

    // Optional Color Overlay effect inside scratch
    if (layer.effects?.colorOverlay?.enabled) {
      sCtx.save();
      sCtx.globalCompositeOperation = 'source-atop';
      sCtx.globalAlpha = layer.effects.colorOverlay.opacity;
      sCtx.fillStyle = layer.effects.colorOverlay.color;
      sCtx.fillRect(0, 0, scratch.width, scratch.height);
      sCtx.restore();
    }

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = mapBlendMode(layer.blendMode);

    // Drop Shadow / Outer Glow
    if (layer.effects?.dropShadow?.enabled) {
      const ds = layer.effects.dropShadow;
      const rad = (ds.angle * Math.PI) / 180;
      ctx.shadowColor = ds.color;
      ctx.shadowBlur = ds.blur;
      ctx.shadowOffsetX = Math.cos(rad) * ds.distance;
      ctx.shadowOffsetY = Math.sin(rad) * ds.distance;
    } else if (layer.effects?.outerGlow?.enabled) {
      const og = layer.effects.outerGlow;
      ctx.shadowColor = og.color;
      ctx.shadowBlur = og.blur;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    }

    const cx = ox + layer.width / 2;
    const cy = oy + layer.height / 2;
    ctx.translate(cx, cy);
    if (layer.rotation) ctx.rotate((layer.rotation * Math.PI) / 180);
    if (layer.scaleX !== 1 || layer.scaleY !== 1) ctx.scale(layer.scaleX, layer.scaleY);

    if (layer.effects?.stroke?.enabled) {
      const st = layer.effects.stroke;
      ctx.save();
      ctx.shadowColor = st.color;
      ctx.shadowBlur = st.size;
      ctx.drawImage(scratch, -layer.width / 2, -layer.height / 2);
      ctx.restore();
    }

    ctx.drawImage(scratch, -layer.width / 2, -layer.height / 2);
    ctx.restore();
  }

  // Apply Photoshop Channels solo/visibility filter (R/G/B toggles)
  const cv = doc.channelVisibility;
  if (!cv.r || !cv.g || !cv.b) {
    const img = ctx.getImageData(0, 0, doc.width, doc.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!cv.r) d[i] = 0;
      if (!cv.g) d[i + 1] = 0;
      if (!cv.b) d[i + 2] = 0;
    }
    ctx.putImageData(img, 0, 0);
  }
}
