/**
 * Layer model: pure data types and constructors for the layer tree.
 *
 * Storage is a FLAT z-ordered array (bottom -> top). Hierarchy is expressed with `parentId`
 * (null/undefined = document root). The relative order of siblings is the relative order of
 * their indices in the flat array. See layerTree.ts for tree operations.
 *
 * This file has no DOM dependency so it can be used from tests and workers.
 */

export type BlendMode =
  | 'pass-through' // groups only
  | 'normal'
  | 'darken'
  | 'multiply'
  | 'color-burn'
  | 'linear-burn'
  | 'darker-color'
  | 'lighten'
  | 'screen'
  | 'color-dodge'
  | 'linear-dodge'
  | 'lighter-color'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'vivid-light'
  | 'linear-light'
  | 'pin-light'
  | 'hard-mix'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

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

// ---------------------------------------------------------------------------------------------
// Non-destructive adjustment layers
// ---------------------------------------------------------------------------------------------

export interface GradientStop {
  pos: number; // 0..1
  color: string; // #rrggbb
}

export type AdjustmentSpec =
  | { type: 'brightness-contrast'; brightness: number; contrast: number }
  | { type: 'levels'; inBlack: number; gamma: number; inWhite: number; outBlack: number; outWhite: number }
  | { type: 'curves'; points: Array<{ x: number; y: number }> }
  | { type: 'hue-saturation'; hue: number; saturation: number; lightness: number; colorize: boolean }
  | { type: 'color-balance'; cyanRed: number; magentaGreen: number; yellowBlue: number }
  | {
      type: 'black-white';
      reds: number;
      yellows: number;
      greens: number;
      cyans: number;
      blues: number;
      magentas: number;
    }
  | { type: 'vibrance'; vibrance: number; saturation: number }
  | { type: 'exposure'; exposure: number; offset: number; gamma: number }
  | { type: 'photo-filter'; color: string; density: number; preserveLuminosity: boolean }
  | { type: 'gradient-map'; stops: GradientStop[]; reverse: boolean }
  | { type: 'invert' }
  | { type: 'threshold'; level: number }
  | { type: 'posterize'; levels: number };

export type AdjustmentType = AdjustmentSpec['type'];

// ---------------------------------------------------------------------------------------------
// Smart objects and smart filters
// ---------------------------------------------------------------------------------------------

export type SmartFilterSpec =
  | { type: 'gaussian-blur'; radius: number }
  | { type: 'motion-blur'; angle: number; distance: number }
  | { type: 'unsharp-mask'; amount: number; radius: number; threshold: number }
  | { type: 'high-pass'; radius: number }
  | { type: 'add-noise'; amount: number; monochromatic: boolean }
  | { type: 'emboss' };

export type SmartFilterType = SmartFilterSpec['type'];

export interface SmartFilter {
  id: string;
  enabled: boolean;
  spec: SmartFilterSpec;
}

export interface SmartObjectData {
  /** Immutable original pixels (sourceWidth x sourceHeight RGBA). Shared by reference between history/duplicates. */
  sourcePixels: Uint8ClampedArray;
  sourceWidth: number;
  sourceHeight: number;
  /** Applied bottom-up (index 0 first). */
  filters: SmartFilter[];
  /** Optional mask limiting the filter stack (sourceWidth*sourceHeight, 0..255). */
  filterMask?: Uint8ClampedArray;
}

// ---------------------------------------------------------------------------------------------
// Vector mask
// ---------------------------------------------------------------------------------------------

export interface VectorMask {
  /** Closed polygon in document coordinates. */
  points: Array<{ x: number; y: number }>;
  enabled: boolean;
  invert: boolean;
}

// ---------------------------------------------------------------------------------------------
// Layer node
// ---------------------------------------------------------------------------------------------

export type LayerKind = 'raster' | 'text' | 'shape' | 'group' | 'adjustment' | 'smart-object';

export interface LayerNode {
  id: string;
  name: string;
  kind: LayerKind;
  /** Containing group id, or null/undefined for the document root. */
  parentId?: string | null;
  visible: boolean;
  locked: boolean;
  lockTransparent: boolean;
  opacity: number; // 0..1
  fillOpacity: number; // 0..1
  blendMode: BlendMode;
  /** When true this layer is clipped to the nearest non-clipped sibling below it. */
  clipToBelow?: boolean;
  /** Group UI state. */
  collapsed?: boolean;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number; // degrees
  /** Pixel buffer size. 0x0 for groups and adjustment layers. */
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  hdrPixels?: Float32Array;
  /** Document-sized raster mask (0..255). */
  mask?: Uint8ClampedArray;
  maskEnabled?: boolean;
  vectorMask?: VectorMask;
  effects?: LayerEffects;
  textProps?: TextLayerProps;
  shapeProps?: ShapeLayerProps;
  adjustment?: AdjustmentSpec;
  smartObject?: SmartObjectData;
}

let idCounter = 0;
export function generateId(prefix = 'layer'): string {
  idCounter = (idCounter + 1) % 1_000_000;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Layers that own a pixel buffer (can be composited from `pixels`). */
export function hasPixels(layer: LayerNode): boolean {
  return layer.kind === 'raster' || layer.kind === 'text' || layer.kind === 'shape' || layer.kind === 'smart-object';
}

/** Layers whose pixels may be edited directly by painting tools / destructive filters. */
export function isPaintable(layer: LayerNode): boolean {
  return layer.kind === 'raster' || layer.kind === 'text' || layer.kind === 'shape';
}

export function parentOf(layer: LayerNode): string | null {
  return layer.parentId ?? null;
}

function baseLayer(name: string, kind: LayerKind): LayerNode {
  return {
    id: generateId(kind === 'group' ? 'group' : kind === 'adjustment' ? 'adj' : 'layer'),
    name,
    kind,
    parentId: null,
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
    width: 0,
    height: 0,
    pixels: new Uint8ClampedArray(0),
  };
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
  const layer = baseLayer(name, 'raster');
  layer.width = width;
  layer.height = height;
  layer.pixels = pixels;
  return layer;
}

export function createGroupLayer(name = 'Group 1'): LayerNode {
  const g = baseLayer(name, 'group');
  g.blendMode = 'pass-through';
  g.collapsed = false;
  return g;
}

export function createAdjustmentLayer(name: string, spec: AdjustmentSpec): LayerNode {
  const l = baseLayer(name, 'adjustment');
  l.adjustment = spec;
  return l;
}

// ---------------------------------------------------------------------------------------------
// Cloning
// ---------------------------------------------------------------------------------------------

function cloneAdjustment(spec: AdjustmentSpec): AdjustmentSpec {
  return JSON.parse(JSON.stringify(spec)) as AdjustmentSpec;
}

/** Deep copy of everything mutable. Smart-object source pixels are immutable and shared. */
export function cloneLayer(l: LayerNode): LayerNode {
  return {
    ...l,
    pixels: new Uint8ClampedArray(l.pixels),
    mask: l.mask ? new Uint8ClampedArray(l.mask) : undefined,
    hdrPixels: l.hdrPixels ? new Float32Array(l.hdrPixels) : undefined,
    vectorMask: l.vectorMask ? { ...l.vectorMask, points: l.vectorMask.points.map((p) => ({ ...p })) } : undefined,
    effects: l.effects ? JSON.parse(JSON.stringify(l.effects)) : undefined,
    textProps: l.textProps ? { ...l.textProps } : undefined,
    shapeProps: l.shapeProps ? { ...l.shapeProps } : undefined,
    adjustment: l.adjustment ? cloneAdjustment(l.adjustment) : undefined,
    smartObject: l.smartObject
      ? {
          ...l.smartObject,
          filters: l.smartObject.filters.map((f) => ({ ...f, spec: { ...f.spec } as SmartFilterSpec })),
          filterMask: l.smartObject.filterMask ? new Uint8ClampedArray(l.smartObject.filterMask) : undefined,
        }
      : undefined,
  };
}

export function cloneLayersForHistory(layers: LayerNode[]): LayerNode[] {
  return layers.map(cloneLayer);
}
