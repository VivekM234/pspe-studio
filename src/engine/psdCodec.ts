import { readPsd, writePsdBuffer, type Layer as AgLayer, type Psd } from 'ag-psd';
import {
  compositeDocument,
  createNewDocument,
  createSolidLayer,
  type BlendMode,
  type LayerNode,
  type PsDocument,
} from './documentModel';

function mapAgBlendMode(mode?: string): BlendMode {
  switch (mode) {
    case 'multiply':
    case 'screen':
    case 'overlay':
    case 'soft light':
      return mode === 'soft light' ? 'soft-light' : mode;
    case 'hard light':
      return 'hard-light';
    case 'color dodge':
      return 'color-dodge';
    case 'color burn':
      return 'color-burn';
    case 'difference':
    case 'exclusion':
    case 'hue':
    case 'color':
      return mode;
    default:
      return 'normal';
  }
}

export async function decodeBufferToDocument(buffer: ArrayBuffer, fileName: string, filePath: string | null): Promise<PsDocument> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.psd') || lower.endsWith('.psb')) {
    const psd = readPsd(new Uint8Array(buffer));
    const width = psd.width;
    const height = psd.height;
    const layers: LayerNode[] = [];

    const collectLayers = (children: AgLayer[] | undefined) => {
      if (!children) return;
      for (const ch of children) {
        if (ch.children && ch.children.length > 0) {
          collectLayers(ch.children);
          continue;
        }
        const layer = createSolidLayer(ch.name || 'Layer', width, height, 'transparent');
        layer.visible = !ch.hidden;
        layer.opacity = typeof ch.opacity === 'number' ? ch.opacity : 1;
        layer.blendMode = mapAgBlendMode(ch.blendMode);
        if (ch.canvas) {
          const ctx = ch.canvas.getContext('2d');
          if (ctx) {
            const tmp = document.createElement('canvas');
            tmp.width = width;
            tmp.height = height;
            const tCtx = tmp.getContext('2d')!;
            tCtx.drawImage(ch.canvas, ch.left ?? 0, ch.top ?? 0);
            layer.pixels = tCtx.getImageData(0, 0, width, height).data;
          }
        }
        layers.push(layer);
      }
    };

    collectLayers(psd.children);
    if (layers.length === 0 && psd.canvas) {
      const ctx = psd.canvas.getContext('2d');
      if (ctx) {
        const base = createSolidLayer('Background', width, height, 'transparent');
        base.pixels = ctx.getImageData(0, 0, width, height).data;
        layers.push(base);
      }
    }

    const doc = createNewDocument(fileName, width, height, 72, 'transparent');
    if (layers.length > 0) {
      doc.layers = layers;
      doc.activeLayerId = layers[layers.length - 1].id;
    }
    doc.filePath = filePath;
    return doc;
  }

  // Standard raster / SVG decoding via ImageBitmap / Image
  const blob = new Blob([buffer]);
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Failed to decode ${fileName}`));
      el.src = url;
    });

    const width = img.naturalWidth || 1024;
    const height = img.naturalHeight || 1024;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, width, height);

    const doc = createNewDocument(fileName, width, height, 72, 'transparent');
    const base = doc.layers[0];
    base.name = fileName.replace(/\.[^.]+$/, '');
    base.pixels = ctx.getImageData(0, 0, width, height).data;
    doc.filePath = filePath;
    return doc;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function encodeDocumentToBuffer(
  doc: PsDocument,
  format: 'psd' | 'png' | 'jpg' | 'webp',
  quality = 0.92,
  targetWidth?: number,
  targetHeight?: number
): Promise<ArrayBuffer> {
  if (format === 'psd') {
    const children: AgLayer[] = doc.layers.map((layer) => {
      const c = document.createElement('canvas');
      c.width = layer.width;
      c.height = layer.height;
      c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(layer.pixels), layer.width, layer.height), 0, 0);
      return {
        name: layer.name,
        hidden: !layer.visible,
        opacity: layer.opacity,
        left: layer.x,
        top: layer.y,
        canvas: c,
      };
    });

    const compCanvas = document.createElement('canvas');
    compositeDocument(doc, compCanvas);

    const psd: Psd = {
      width: doc.width,
      height: doc.height,
      canvas: compCanvas,
      children,
    };
    const out = writePsdBuffer(psd) as ArrayBuffer | Uint8Array;
    if (out instanceof ArrayBuffer) return out;
    return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
  }

  const comp = document.createElement('canvas');
  compositeDocument(doc, comp);

  let outCanvas = comp;
  if (targetWidth && targetHeight && (targetWidth !== doc.width || targetHeight !== doc.height)) {
    outCanvas = document.createElement('canvas');
    outCanvas.width = targetWidth;
    outCanvas.height = targetHeight;
    const oCtx = outCanvas.getContext('2d')!;
    oCtx.imageSmoothingQuality = 'high';
    oCtx.drawImage(comp, 0, 0, targetWidth, targetHeight);
  }

  const mime = format === 'jpg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
  const blob = await new Promise<Blob | null>((resolve) => outCanvas.toBlob(resolve, mime, quality));
  if (!blob) throw new Error(`Failed to encode ${format}`);
  return blob.arrayBuffer();
}
