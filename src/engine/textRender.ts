/** Rasterizes a text layer's props to RGBA using a 2D canvas (DOM required). */
import type { LayerNode } from './layerModel';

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
