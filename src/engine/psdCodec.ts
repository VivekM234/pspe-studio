import { compositeDocument, createNewDocument, type PsDocument } from './documentModel';
import { exportPsd, importPsd } from './psdFormat';

export async function decodeBufferToDocument(buffer: ArrayBuffer, fileName: string, filePath: string | null): Promise<PsDocument> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.psd') || lower.endsWith('.psb')) {
    return importPsd(buffer, fileName, filePath).doc;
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
    const out = exportPsd(doc);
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
