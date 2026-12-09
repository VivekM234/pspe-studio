export interface ParsedCubeLut {
  title: string;
  size: number;
  data: Uint8Array;
}

export function parseCubeLut(text: string): ParsedCubeLut {
  let title = 'Custom LUT';
  let size = 0;
  const floats: number[] = [];

  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    if (line.startsWith('TITLE')) {
      title = line.replace(/^TITLE\s+/, '').replace(/^"|"$/g, '');
      continue;
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      size = parseInt(line.split(/\s+/)[1], 10);
      continue;
    }
    if (line.startsWith('DOMAIN_MIN') || line.startsWith('DOMAIN_MAX') || line.startsWith('LUT_1D_SIZE')) {
      continue;
    }

    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const r = parseFloat(parts[0]);
      const g = parseFloat(parts[1]);
      const b = parseFloat(parts[2]);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        floats.push(r, g, b);
      }
    }
  }

  if (size < 2 || floats.length !== size * size * size * 3) {
    throw new Error(`Invalid .cube LUT: expected ${size}^3 entries, got ${floats.length / 3}`);
  }

  const data = new Uint8Array(floats.length);
  for (let i = 0; i < floats.length; i++) {
    data[i] = Math.max(0, Math.min(255, Math.round(floats[i] * 255)));
  }

  return { title, size, data };
}

export function buildBuiltinLut(preset: 'teal-orange' | 'portra-warm' | 'noir-bw' | 'fuji-matte'): ParsedCubeLut {
  const size = 17;
  const data = new Uint8Array(size * size * size * 3);
  let idx = 0;

  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        let rf = r / (size - 1);
        let gf = g / (size - 1);
        let bf = b / (size - 1);
        const luma = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;

        if (preset === 'teal-orange') {
          const shadow = 1 - luma;
          rf = rf + luma * 0.14 - shadow * 0.1;
          gf = gf + shadow * 0.03;
          bf = bf + shadow * 0.15 - luma * 0.12;
        } else if (preset === 'portra-warm') {
          rf = rf * 1.05 + 0.03;
          gf = gf * 1.01 + 0.015;
          bf = bf * 0.94 + 0.02;
        } else if (preset === 'noir-bw') {
          const c = (luma - 0.5) * 1.25 + 0.5;
          rf = c;
          gf = c;
          bf = c;
        } else if (preset === 'fuji-matte') {
          rf = rf * 0.9 + 0.06;
          gf = gf * 0.92 + 0.05;
          bf = bf * 0.95 + 0.06;
        }

        data[idx++] = Math.max(0, Math.min(255, Math.round(rf * 255)));
        data[idx++] = Math.max(0, Math.min(255, Math.round(gf * 255)));
        data[idx++] = Math.max(0, Math.min(255, Math.round(bf * 255)));
      }
    }
  }

  return { title: preset, size, data };
}
