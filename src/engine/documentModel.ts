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

export interface TextLayerProps {
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  weight: number;    // Variable font wght: 100..900
  widthAxis: number; // Variable font wdth: 50..200
  slantAxis: number; // Variable font slnt: -15..15
  letterSpacing: number;
}

export interface ShapeLayerProps {
  shapeType: 'rect' | 'ellipse' | 'line';
  fill: string;
  stroke: string;
  strokeWidth: number;
}

export interface LayerNode {
  id: string;
  name: string;
  kind: 'raster' | 'text' | 'shape';
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1
  blendMode: BlendMode;
  x: number;
  y: number;
  width: number;
  height: number;
  pixels: Uint8ClampedArray; // width * height * 4
  hdrPixels?: Float32Array;  // optional 32-bit float buffer
  mask?: Uint8ClampedArray;  // optional width * height grayscale mask
  maskEnabled?: boolean;
  textProps?: TextLayerProps;
  shapeProps?: ShapeLayerProps;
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
  layers: Array<Omit<LayerNode, 'pixels' | 'mask' | 'hdrPixels'> & {
    pixels: Uint8ClampedArray;
    mask?: Uint8ClampedArray;
    hdrPixels?: Float32Array;
  }>;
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
  layers: LayerNode[];
  activeLayerId: string;
  selectionMask: Uint8ClampedArray | null; // width * height (0..255)
  selectionBounds: { x: number; y: number; w: number; h: number } | null;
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
    opacity: 1,
    blendMode: 'normal',
    x: 0,
    y: 0,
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
    layers: initialLayers,
    activeLayerId: baseLayer.id,
    selectionMask: null,
    selectionBounds: null,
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
  ctx.textBaseline = 'top';
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${props.letterSpacing}px`;
  }
  const lines = props.text.split('\n');
  lines.forEach((line, idx) => {
    ctx.fillText(line, 12, 12 + idx * props.fontSize * 1.25);
  });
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

  // Bottom-to-top rendering (layers[0] is bottom, layers[last] is top)
  for (const layer of doc.layers) {
    const override = frameOverrides?.layerStates[layer.id];
    const visible = override ? override.visible : layer.visible;
    if (!visible) continue;

    const opacity = override ? override.opacity : layer.opacity;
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

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = mapBlendMode(layer.blendMode);
    ctx.drawImage(scratch, ox, oy);
    ctx.restore();
  }
}
