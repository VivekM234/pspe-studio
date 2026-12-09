export interface SelectionBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function computeSelectionBounds(mask: Uint8ClampedArray, width: number, height: number): SelectionBounds | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export function createMarqueeMask(
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  elliptical = false
): Uint8ClampedArray {
  const mask = new Uint8ClampedArray(width * height);
  const left = Math.max(0, Math.floor(Math.min(x0, x1)));
  const right = Math.min(width - 1, Math.ceil(Math.max(x0, x1)));
  const top = Math.max(0, Math.floor(Math.min(y0, y1)));
  const bottom = Math.min(height - 1, Math.ceil(Math.max(y0, y1)));

  const cx = (left + right) * 0.5;
  const cy = (top + bottom) * 0.5;
  const rx = Math.max(1, (right - left) * 0.5);
  const ry = Math.max(1, (bottom - top) * 0.5);

  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      if (!elliptical) {
        mask[y * width + x] = 255;
      } else {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d <= 1) mask[y * width + x] = 255;
      }
    }
  }
  return mask;
}

export function createLassoMask(
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>
): Uint8ClampedArray {
  const mask = new Uint8ClampedArray(width * height);
  if (points.length < 3) return mask;

  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  for (const p of points) {
    minX = Math.max(0, Math.min(minX, Math.floor(p.x)));
    maxX = Math.min(width - 1, Math.max(maxX, Math.ceil(p.x)));
    minY = Math.max(0, Math.min(minY, Math.floor(p.y)));
    maxY = Math.min(height - 1, Math.max(maxY, Math.ceil(p.y)));
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const xi = points[i].x;
        const yi = points[i].y;
        const xj = points[j].x;
        const yj = points[j].y;
        const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-7) + xi;
        if (intersect) inside = !inside;
      }
      if (inside) mask[y * width + x] = 255;
    }
  }
  return mask;
}

/** Magic Wand / Object Selection edge-aware flood fill */
export function selectMagicWand(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  seedX: number,
  seedY: number,
  tolerance = 32
): Uint8ClampedArray {
  const mask = new Uint8ClampedArray(width * height);
  const sx = Math.max(0, Math.min(width - 1, Math.round(seedX)));
  const sy = Math.max(0, Math.min(height - 1, Math.round(seedY)));
  const sIdx = (sy * width + sx) * 4;
  const sr = pixels[sIdx];
  const sg = pixels[sIdx + 1];
  const sb = pixels[sIdx + 2];
  const sa = pixels[sIdx + 3];

  const visited = new Uint8Array(width * height);
  const stack = [sx + sy * width];
  visited[sx + sy * width] = 1;
  const tolSq = tolerance * tolerance * 3;

  while (stack.length > 0) {
    const pos = stack.pop()!;
    const px = pos % width;
    const py = (pos - px) / width;
    const idx = pos * 4;
    const dr = pixels[idx] - sr;
    const dg = pixels[idx + 1] - sg;
    const db = pixels[idx + 2] - sb;
    const da = pixels[idx + 3] - sa;
    if (dr * dr + dg * dg + db * db + da * da <= tolSq) {
      mask[pos] = 255;
      if (px > 0 && !visited[pos - 1]) {
        visited[pos - 1] = 1;
        stack.push(pos - 1);
      }
      if (px < width - 1 && !visited[pos + 1]) {
        visited[pos + 1] = 1;
        stack.push(pos + 1);
      }
      if (py > 0 && !visited[pos - width]) {
        visited[pos - width] = 1;
        stack.push(pos - width);
      }
      if (py < height - 1 && !visited[pos + width]) {
        visited[pos + width] = 1;
        stack.push(pos + width);
      }
    }
  }
  return mask;
}

/** Select > Color Range: global selection by Euclidean RGB distance + fuzziness */
export function selectColorRange(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  targetRgb: [number, number, number],
  fuzziness = 40
): Uint8ClampedArray {
  const mask = new Uint8ClampedArray(width * height);
  const [tr, tg, tb] = targetRgb;
  const maxDist = Math.max(4, fuzziness * 1.8);
  const softRange = maxDist * 0.35;

  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    const dr = pixels[idx] - tr;
    const dg = pixels[idx + 1] - tg;
    const db = pixels[idx + 2] - tb;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    if (dist <= maxDist - softRange) {
      mask[i] = 255;
    } else if (dist < maxDist) {
      mask[i] = Math.round(((maxDist - dist) / softRange) * 255);
    }
  }
  return mask;
}

/** Select > Focus Area: Sobel high-frequency sharpness map to isolate in-focus regions */
export function selectFocusArea(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 22
): Uint8ClampedArray {
  const luma = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    luma[i] = 0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2];
  }

  const edge = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const gx =
        -luma[i - width - 1] + luma[i - width + 1] - 2 * luma[i - 1] + 2 * luma[i + 1] - luma[i + width - 1] + luma[i + width + 1];
      const gy =
        -luma[i - width - 1] - 2 * luma[i - width] - luma[i - width + 1] + luma[i + width - 1] + 2 * luma[i + width] + luma[i + width + 1];
      const lap = Math.abs(4 * luma[i] - luma[i - 1] - luma[i + 1] - luma[i - width] - luma[i + width]);
      edge[i] = Math.max(Math.hypot(gx, gy), lap * 0.5);
    }
  }

  // Box-smooth the gradient energy over a 9x9 window so regions inside sharp textures are filled
  const mask = new Uint8ClampedArray(width * height);
  const r = 4;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let cnt = 0;
      for (let dy = -r; dy <= r; dy += 2) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -r; dx <= r; dx += 2) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          sum += edge[ny * width + nx];
          cnt++;
        }
      }
      const avg = sum / Math.max(1, cnt);
      mask[y * width + x] = avg >= threshold ? 255 : Math.max(0, Math.round((avg / threshold) * 160));
    }
  }
  return mask;
}

/** Select & Mask / Refine Hair: edge-aware matting, feather, and shift-edge */
export function refineSelectionMask(
  mask: Uint8ClampedArray,
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  options: { radius: number; feather: number; shiftEdge: number }
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(mask);
  const blurR = Math.max(1, Math.round(options.feather + options.radius));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      // Only refine transition bands or feather broadly
      let sum = 0;
      let cnt = 0;
      const cIdx = i * 4;
      const cr = pixels[cIdx];
      const cg = pixels[cIdx + 1];
      const cb = pixels[cIdx + 2];

      for (let dy = -blurR; dy <= blurR; dy += 2) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -blurR; dx <= blurR; dx += 2) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const nPos = ny * width + nx;
          const nIdx = nPos * 4;
          const colorDiff = Math.abs(pixels[nIdx] - cr) + Math.abs(pixels[nIdx + 1] - cg) + Math.abs(pixels[nIdx + 2] - cb);
          // Edge-preserving bilateral weight for hair/fine edges
          const weight = options.radius > 0 ? Math.exp(-(colorDiff * colorDiff) / (2 * 45 * 45)) : 1;
          sum += mask[nPos] * weight;
          cnt += weight;
        }
      }

      const refined = cnt > 0 ? sum / cnt : mask[i];
      const shifted = Math.max(0, Math.min(255, Math.round(refined + options.shiftEdge * 2.5)));
      out[i] = shifted;
    }
  }
  return out;
}

export function combineSelectionMasks(
  base: Uint8ClampedArray | null,
  incoming: Uint8ClampedArray,
  mode: 'replace' | 'add' | 'subtract' | 'intersect'
): Uint8ClampedArray {
  if (!base || mode === 'replace') return incoming;
  const out = new Uint8ClampedArray(incoming.length);
  for (let i = 0; i < incoming.length; i++) {
    if (mode === 'add') out[i] = Math.max(base[i], incoming[i]);
    else if (mode === 'subtract') out[i] = Math.max(0, base[i] - incoming[i]);
    else out[i] = Math.min(base[i], incoming[i]);
  }
  return out;
}

export function modifySelectionMask(
  mask: Uint8ClampedArray,
  width: number,
  height: number,
  op: 'invert' | 'expand' | 'contract' | 'feather',
  amount = 4
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(mask.length);
  if (op === 'invert') {
    for (let i = 0; i < mask.length; i++) out[i] = 255 - mask[i];
    return out;
  }
  const r = Math.max(1, Math.round(amount));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = op === 'contract' ? 255 : 0;
      let cnt = 0;
      for (let dy = -r; dy <= r; dy += Math.max(1, Math.floor(r / 2))) {
        const ny = Math.max(0, Math.min(height - 1, y + dy));
        for (let dx = -r; dx <= r; dx += Math.max(1, Math.floor(r / 2))) {
          const nx = Math.max(0, Math.min(width - 1, x + dx));
          const v = mask[ny * width + nx];
          if (op === 'expand') acc = Math.max(acc, v);
          else if (op === 'contract') acc = Math.min(acc, v);
          else {
            acc += v;
            cnt++;
          }
        }
      }
      out[y * width + x] = op === 'feather' ? Math.round(acc / Math.max(1, cnt)) : acc;
    }
  }
  return out;
}

/** Extract boundary pixels of any selection mask for rendering exact marching-ants contours */
export function extractSelectionBoundaryCoords(
  mask: Uint8ClampedArray,
  width: number,
  height: number
): Uint32Array {
  const coords: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (mask[i] < 128) continue;
      const isEdge =
        x === 0 ||
        y === 0 ||
        x === width - 1 ||
        y === height - 1 ||
        mask[i - 1] < 128 ||
        mask[i + 1] < 128 ||
        mask[i - width] < 128 ||
        mask[i + width] < 128;
      if (isEdge) coords.push(i);
    }
  }
  return new Uint32Array(coords);
}

/**
 * Select Subject / Remove Background foreground isolator:
 * Estimates background color distribution from image borders and combines
 * color-distance contrast + center-weighted saliency + gradient edges.
 */
export function selectSubjectAuto(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  let br = 0, bg = 0, bb = 0, bCnt = 0;
  const stride = Math.max(1, Math.floor(Math.min(width, height) / 32));
  for (let x = 0; x < width; x += stride) {
    for (const y of [0, 1, height - 2, height - 1]) {
      const yy = Math.max(0, Math.min(height - 1, y));
      const idx = (yy * width + x) * 4;
      if (pixels[idx + 3] > 20) {
        br += pixels[idx];
        bg += pixels[idx + 1];
        bb += pixels[idx + 2];
        bCnt++;
      }
    }
  }
  for (let y = 0; y < height; y += stride) {
    for (const x of [0, 1, width - 2, width - 1]) {
      const xx = Math.max(0, Math.min(width - 1, x));
      const idx = (y * width + xx) * 4;
      if (pixels[idx + 3] > 20) {
        br += pixels[idx];
        bg += pixels[idx + 1];
        bb += pixels[idx + 2];
        bCnt++;
      }
    }
  }
  if (bCnt > 0) {
    br /= bCnt;
    bg /= bCnt;
    bb /= bCnt;
  }

  const mask = new Uint8ClampedArray(width * height);
  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxR = Math.hypot(cx, cy);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const p4 = i * 4;
      if (pixels[p4 + 3] < 20) continue;
      const colorDist = Math.hypot(pixels[p4] - br, pixels[p4 + 1] - bg, pixels[p4 + 2] - bb);
      const centerWeight = 1.15 - (Math.hypot(x - cx, y - cy) / Math.max(1, maxR)) * 0.55;
      const score = colorDist * centerWeight;
      if (score > 48) mask[i] = 255;
      else if (score > 30) mask[i] = Math.round(((score - 30) / 18) * 255);
    }
  }
  return mask;
}
