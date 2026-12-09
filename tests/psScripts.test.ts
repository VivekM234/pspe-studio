import { describe, expect, it } from 'vitest';
import { psScripts } from '../src/bridge/psScripts';

describe('psScripts', () => {
  it('generates valid document creation script', () => {
    const jsx = psScripts.createDocument({
      name: 'Poster "1"',
      width: 1920,
      height: 1080,
      dpi: 300,
      background: 'transparent',
    });
    expect(jsx).toContain('app.documents.add(1920, 1080, 300, "Poster \\"1\\""');
    expect(jsx).toContain('DocumentFill.TRANSPARENT');
  });

  it('generates frequency separation script with blur radius', () => {
    const jsx = psScripts.applyFrequencySeparation(8);
    expect(jsx).toContain('applyGaussianBlur(8)');
    expect(jsx).toContain('applyHighPass(8)');
    expect(jsx).toContain('BlendMode.LINEARLIGHT');
  });
});
