import { describe, expect, it, vi } from 'vitest';
import { PhotopeaBridge } from '../src/bridge/photopeaBridge';

describe('PhotopeaBridge', () => {
  it('builds an encoded Photopea launch URL with dark theme and customIO', () => {
    const url = PhotopeaBridge.buildLaunchUrl({ theme: 2 });
    expect(url.startsWith('https://www.photopea.com#')).toBe(true);
    const decoded = JSON.parse(decodeURIComponent(url.split('#')[1]));
    expect(decoded.environment.theme).toBe(2);
    expect(decoded.customIO.save).toContain('saveToOE');
  });

  it('queues commands sequentially and correlates echo + ArrayBuffer + done', async () => {
    const bridge = new PhotopeaBridge();
    const posted: unknown[] = [];

    const mockContentWindow = {
      postMessage: vi.fn((payload: unknown) => {
        posted.push(payload);
      }),
    } as unknown as Window;

    const mockIframe = {
      contentWindow: mockContentWindow,
    } as unknown as HTMLIFrameElement;

    const mockTargetWindow = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as Window;

    bridge.attach(mockIframe, mockTargetWindow);

    const p1 = bridge.runScript('app.echoToOE("first");');
    const p2 = bridge.runScript('app.activeDocument.saveToOE("png");');

    expect(posted).toHaveLength(1);

    bridge.handleMessage({ source: mockContentWindow, data: 'first' } as MessageEvent);
    bridge.handleMessage({ source: mockContentWindow, data: 'done' } as MessageEvent);

    const res1 = await p1;
    expect(res1.messages).toEqual(['first']);
    expect(posted).toHaveLength(2);

    const buf = new ArrayBuffer(8);
    bridge.handleMessage({ source: mockContentWindow, data: buf } as MessageEvent);
    bridge.handleMessage({ source: mockContentWindow, data: 'done' } as MessageEvent);

    const res2 = await p2;
    expect(res2.buffers).toHaveLength(1);
    expect(res2.buffers[0].byteLength).toBe(8);
  });
});
