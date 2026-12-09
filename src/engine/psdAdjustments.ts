/**
 * Mapping between our AdjustmentSpec and ag-psd's adjustment layer records.
 * Only the adjustments whose semantics line up are mapped; anything else returns null so the
 * importer can keep a visible, clearly named placeholder instead of silently dropping the layer.
 */
import type { AdjustmentLayer, Color } from 'ag-psd';
import { hexToRgb } from './adjustmentEngine';
import type { AdjustmentSpec } from './layerModel';

const toHex = (c: Color | undefined): string => {
  const col = c as { r?: number; g?: number; b?: number } | undefined;
  const h = (v: number | undefined) => Math.max(0, Math.min(255, Math.round(v ?? 0))).toString(16).padStart(2, '0');
  return `#${h(col?.r)}${h(col?.g)}${h(col?.b)}`;
};

const toColor = (hex: string): Color => {
  const [r, g, b] = hexToRgb(hex);
  return { r, g, b };
};

const IDENTITY_CHANNEL = { shadowInput: 0, highlightInput: 255, shadowOutput: 0, highlightOutput: 255, midtoneInput: 1 };

export function toPsdAdjustment(spec: AdjustmentSpec): AdjustmentLayer | null {
  switch (spec.type) {
    case 'brightness-contrast':
      return { type: 'brightness/contrast', brightness: spec.brightness, contrast: spec.contrast, useLegacy: true };
    case 'levels':
      return {
        type: 'levels',
        channels: [
          { shadowInput: spec.inBlack, highlightInput: spec.inWhite, shadowOutput: spec.outBlack, highlightOutput: spec.outWhite, midtoneInput: spec.gamma },
          IDENTITY_CHANNEL,
          IDENTITY_CHANNEL,
          IDENTITY_CHANNEL,
        ],
      };
    case 'curves':
      return { type: 'curves', channels: [[...spec.points].sort((a, b) => a.x - b.x).map((p) => ({ input: p.x, output: p.y }))] };
    case 'hue-saturation':
      return spec.colorize
        ? {
            type: 'hue/saturation',
            colorize: true,
            colorization: { hue: (spec.hue + 360) % 360, saturation: spec.saturation, lightness: spec.lightness },
            master: { hue: 0, saturation: 0, lightness: 0 },
          }
        : { type: 'hue/saturation', master: { hue: spec.hue, saturation: spec.saturation, lightness: spec.lightness } };
    case 'color-balance':
      return {
        type: 'color balance',
        midtones: { cyanRed: spec.cyanRed, magentaGreen: spec.magentaGreen, yellowBlue: spec.yellowBlue },
        shadows: { cyanRed: 0, magentaGreen: 0, yellowBlue: 0 },
        highlights: { cyanRed: 0, magentaGreen: 0, yellowBlue: 0 },
        preserveLuminosity: false,
      };
    case 'black-white':
      return { type: 'black & white', reds: spec.reds, yellows: spec.yellows, greens: spec.greens, cyans: spec.cyans, blues: spec.blues, magentas: spec.magentas };
    case 'vibrance':
      return { type: 'vibrance', vibrance: spec.vibrance, saturation: spec.saturation };
    case 'exposure':
      return { type: 'exposure', exposure: spec.exposure, offset: spec.offset, gamma: spec.gamma };
    case 'photo-filter':
      return { type: 'photo filter', color: toColor(spec.color), density: spec.density, preserveLuminosity: spec.preserveLuminosity };
    case 'gradient-map':
      return {
        type: 'gradient map',
        gradientType: 'solid',
        reverse: spec.reverse,
        smoothness: 1,
        colorStops: spec.stops.map((s) => ({ color: toColor(s.color), location: s.pos, midpoint: 0.5 })),
        opacityStops: [
          { opacity: 1, location: 0, midpoint: 0.5 },
          { opacity: 1, location: 1, midpoint: 0.5 },
        ],
      };
    case 'invert':
      return { type: 'invert' };
    case 'threshold':
      return { type: 'threshold', level: spec.level };
    case 'posterize':
      return { type: 'posterize', levels: spec.levels };
  }
}

const clampNum = (v: number | undefined, lo: number, hi: number, fallback: number) =>
  v === undefined || Number.isNaN(v) ? fallback : Math.max(lo, Math.min(hi, v));

export function fromPsdAdjustment(adj: AdjustmentLayer): AdjustmentSpec | null {
  switch (adj.type) {
    case 'brightness/contrast':
      return { type: 'brightness-contrast', brightness: clampNum(adj.brightness, -100, 100, 0), contrast: clampNum(adj.contrast, -100, 100, 0) };
    case 'levels': {
      const c = adj.channels?.[0];
      return {
        type: 'levels',
        inBlack: clampNum(c?.shadowInput, 0, 250, 0),
        inWhite: clampNum(c?.highlightInput, 5, 255, 255),
        outBlack: clampNum(c?.shadowOutput, 0, 255, 0),
        outWhite: clampNum(c?.highlightOutput, 0, 255, 255),
        gamma: clampNum(c?.midtoneInput, 0.1, 4, 1),
      };
    }
    case 'curves': {
      const ch = adj.channels?.[0];
      const pts = (ch ?? []).map((p) => ({ x: p.input, y: p.output })).sort((a, b) => a.x - b.x);
      return { type: 'curves', points: pts.length >= 2 ? pts : [{ x: 0, y: 0 }, { x: 255, y: 255 }] };
    }
    case 'hue/saturation': {
      if (adj.colorize && adj.colorization) {
        const h = adj.colorization.hue > 180 ? adj.colorization.hue - 360 : adj.colorization.hue;
        return { type: 'hue-saturation', hue: h, saturation: adj.colorization.saturation, lightness: adj.colorization.lightness, colorize: true };
      }
      return {
        type: 'hue-saturation',
        hue: clampNum(adj.master?.hue, -180, 180, 0),
        saturation: clampNum(adj.master?.saturation, -100, 100, 0),
        lightness: clampNum(adj.master?.lightness, -100, 100, 0),
        colorize: false,
      };
    }
    case 'color balance': {
      const m = adj.midtones;
      return { type: 'color-balance', cyanRed: m?.cyanRed ?? 0, magentaGreen: m?.magentaGreen ?? 0, yellowBlue: m?.yellowBlue ?? 0 };
    }
    case 'black & white':
      return {
        type: 'black-white',
        reds: adj.reds ?? 40,
        yellows: adj.yellows ?? 60,
        greens: adj.greens ?? 40,
        cyans: adj.cyans ?? 60,
        blues: adj.blues ?? 20,
        magentas: adj.magentas ?? 80,
      };
    case 'vibrance':
      return { type: 'vibrance', vibrance: adj.vibrance ?? 0, saturation: adj.saturation ?? 0 };
    case 'exposure':
      return { type: 'exposure', exposure: adj.exposure ?? 0, offset: adj.offset ?? 0, gamma: adj.gamma ?? 1 };
    case 'photo filter':
      return { type: 'photo-filter', color: toHex(adj.color), density: adj.density ?? 25, preserveLuminosity: adj.preserveLuminosity ?? true };
    case 'gradient map': {
      if (adj.gradientType !== 'solid' || !adj.colorStops?.length) return null;
      return {
        type: 'gradient-map',
        reverse: !!adj.reverse,
        stops: adj.colorStops.map((s) => ({ pos: Math.max(0, Math.min(1, s.location)), color: toHex(s.color) })),
      };
    }
    case 'invert':
      return { type: 'invert' };
    case 'threshold':
      return { type: 'threshold', level: clampNum(adj.level, 1, 255, 128) };
    case 'posterize':
      return { type: 'posterize', levels: clampNum(adj.levels, 2, 32, 4) };
    default:
      return null; // channel mixer, color lookup, selective color, ...
  }
}
