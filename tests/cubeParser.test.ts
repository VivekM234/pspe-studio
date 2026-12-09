import { describe, expect, it } from 'vitest';
import { buildBuiltinLut, parseCubeLut } from '../src/modules/lutStudio/cubeParser';

describe('cubeParser', () => {
  it('parses a valid 2x2x2 .cube LUT and clamps out-of-range values', () => {
    const sample = [
      'TITLE "Test Lut"',
      'LUT_3D_SIZE 2',
      '0.0 0.0 0.0',
      '1.0 0.0 0.0',
      '0.0 1.0 0.0',
      '1.0 1.0 0.0',
      '0.0 0.0 1.0',
      '1.0 0.0 1.0',
      '0.0 1.0 1.0',
      '1.2 -0.1 1.0',
    ].join('\n');

    const parsed = parseCubeLut(sample);
    expect(parsed.title).toBe('Test Lut');
    expect(parsed.size).toBe(2);
    expect(parsed.data.length).toBe(24);
    expect(parsed.data[21]).toBe(255);
    expect(parsed.data[22]).toBe(0);
  });

  it('throws on mismatched LUT entry count', () => {
    const bad = 'LUT_3D_SIZE 3\n0 0 0\n1 1 1\n';
    expect(() => parseCubeLut(bad)).toThrow(/Invalid .cube LUT/);
  });

  it('builds builtin 17^3 LUTs with valid byte length', () => {
    const lut = buildBuiltinLut('teal-orange');
    expect(lut.size).toBe(17);
    expect(lut.data.length).toBe(17 * 17 * 17 * 3);
  });
});
