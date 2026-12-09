export interface PhotopeaResponse {
  messages: string[];
  buffers: ArrayBuffer[];
}

export interface PhotopeaLaunchOptions {
  theme?: number;
  files?: string[];
  startupScript?: string;
}

interface QueuedCommand {
  payload: string | ArrayBuffer;
  messages: string[];
  buffers: ArrayBuffer[];
  resolve: (res: PhotopeaResponse) => void;
  reject: (err: Error) => void;
  timeoutId?: ReturnType<typeof setTimeout>;
}

export class PhotopeaBridge {
  private iframe: HTMLIFrameElement | null = null;
  private queue: QueuedCommand[] = [];
  private active: QueuedCommand | null = null;
  private isReady = false;
  private readyResolvers: Array<() => void> = [];
  private onUnsolicitedBuffer?: (buffer: ArrayBuffer) => void;
  private onReadyCallback?: () => void;
  private boundHandleMessage: (event: MessageEvent) => void;

  constructor(options?: {
    onUnsolicitedBuffer?: (buffer: ArrayBuffer) => void;
    onReady?: () => void;
  }) {
    this.onUnsolicitedBuffer = options?.onUnsolicitedBuffer;
    this.onReadyCallback = options?.onReady;
    this.boundHandleMessage = this.handleMessage.bind(this);
  }

  static buildLaunchUrl(options: PhotopeaLaunchOptions = {}): string {
    const config: Record<string, unknown> = {
      environment: {
        theme: options.theme ?? 2,
        localsave: false,
      },
      customIO: {
        save: 'app.activeDocument.saveToOE("psd");',
      },
    };
    if (options.files && options.files.length > 0) {
      config.files = options.files;
    }
    if (options.startupScript) {
      config.script = options.startupScript;
    }
    return `https://www.photopea.com#${encodeURIComponent(JSON.stringify(config))}`;
  }

  attach(iframe: HTMLIFrameElement, targetWindow: Window = window): () => void {
    this.iframe = iframe;
    targetWindow.addEventListener('message', this.boundHandleMessage);
    return () => {
      targetWindow.removeEventListener('message', this.boundHandleMessage);
      this.iframe = null;
    };
  }

  markReady(): void {
    if (this.isReady) return;
    this.isReady = true;
    this.onReadyCallback?.();
    for (const resolve of this.readyResolvers) {
      resolve();
    }
    this.readyResolvers = [];
    this.pumpQueue();
  }

  waitUntilReady(timeoutMs = 20000): Promise<void> {
    if (this.isReady) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('Timed out waiting for Photopea to initialize'));
      }, timeoutMs);
      this.readyResolvers.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  handleMessage(event: MessageEvent): void {
    if (this.iframe && event.source && event.source !== this.iframe.contentWindow) {
      return;
    }

    const data = event.data;

    if (data === 'done') {
      if (!this.isReady) {
        this.markReady();
      }
      if (this.active) {
        if (this.active.timeoutId) clearTimeout(this.active.timeoutId);
        const finished = this.active;
        this.active = null;
        finished.resolve({
          messages: finished.messages,
          buffers: finished.buffers,
        });
        this.pumpQueue();
      }
      return;
    }

    if (data instanceof ArrayBuffer) {
      if (this.active) {
        this.active.buffers.push(data);
      } else {
        this.onUnsolicitedBuffer?.(data);
      }
      return;
    }

    if (typeof data === 'string') {
      if (data === 'pe-ready' && !this.isReady) {
        this.markReady();
      }
      if (this.active) {
        this.active.messages.push(data);
      }
    }
  }

  runScript(jsx: string, timeoutMs = 30000): Promise<PhotopeaResponse> {
    return this.enqueue(jsx, timeoutMs);
  }

  openBuffer(buffer: ArrayBuffer, timeoutMs = 30000): Promise<PhotopeaResponse> {
    return this.enqueue(buffer, timeoutMs);
  }

  async exportDocument(format: 'psd' | 'png' | 'jpg' | 'webp' | 'svg' = 'png', quality = 0.92): Promise<ArrayBuffer> {
    const fmt = format === 'jpg' ? `jpg:${quality}` : format === 'webp' ? `webp:${quality}` : format;
    const res = await this.runScript(`app.activeDocument.saveToOE("${fmt}");`);
    if (res.buffers.length === 0) {
      throw new Error(`Photopea returned no ${format} buffer (is a document open?)`);
    }
    return res.buffers[0];
  }

  private enqueue(payload: string | ArrayBuffer, timeoutMs: number): Promise<PhotopeaResponse> {
    return new Promise((resolve, reject) => {
      const cmd: QueuedCommand = {
        payload,
        messages: [],
        buffers: [],
        resolve,
        reject,
      };
      cmd.timeoutId = setTimeout(() => {
        if (this.active === cmd) {
          this.active = null;
          reject(new Error('Photopea command timed out'));
          this.pumpQueue();
        }
      }, timeoutMs);
      this.queue.push(cmd);
      this.pumpQueue();
    });
  }

  private pumpQueue(): void {
    if (this.active || this.queue.length === 0) return;
    if (!this.iframe?.contentWindow) return;

    const next = this.queue.shift()!;
    this.active = next;
    if (next.payload instanceof ArrayBuffer) {
      this.iframe.contentWindow.postMessage(next.payload, '*');
    } else {
      this.iframe.contentWindow.postMessage(next.payload, '*');
    }
  }
}
