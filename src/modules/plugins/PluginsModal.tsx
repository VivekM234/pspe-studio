import React, { useState } from 'react';
import { FolderPlus, Play, Puzzle, X } from 'lucide-react';
import { useEditorStore, type LoadedPlugin } from '../../store/useEditorStore';

interface PluginsModalProps {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  onClose: () => void;
  onApplyPixels: (label: string, out: Uint8ClampedArray) => void;
  onAddLayer: (name: string, out: Uint8ClampedArray) => void;
}

function runBuiltinPlugin(
  pluginId: string,
  src: Uint8ClampedArray,
  width: number,
  height: number
): { mode: 'replace' | 'add'; name: string; pixels: Uint8ClampedArray } {
  const out = new Uint8ClampedArray(src);
  if (pluginId === 'builtin-halftone') {
    const cell = 8;
    out.fill(255);
    for (let cy = 0; cy < height; cy += cell) {
      for (let cx = 0; cx < width; cx += cell) {
        const idx = (Math.min(height - 1, cy + 4) * width + Math.min(width - 1, cx + 4)) * 4;
        const lum = (0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2]) / 255;
        const rad = (1 - lum) * (cell * 0.52);
        for (let y = cy; y < Math.min(height, cy + cell); y++) {
          for (let x = cx; x < Math.min(width, cx + cell); x++) {
            const d = Math.hypot(x - (cx + cell / 2), y - (cy + cell / 2));
            const p4 = (y * width + x) * 4;
            const v = d <= rad ? 22 : 242;
            out[p4] = v;
            out[p4 + 1] = v;
            out[p4 + 2] = v;
            out[p4 + 3] = 255;
          }
        }
      }
    }
    return { mode: 'replace', name: 'Plugin: Halftone Pop', pixels: out };
  }

  // builtin-vignette-border
  const border = Math.max(12, Math.round(Math.min(width, height) * 0.04));
  const frame = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < border || x >= width - border || y < border || y >= height - border) {
        const p4 = (y * width + x) * 4;
        frame[p4] = 248;
        frame[p4 + 1] = 248;
        frame[p4 + 2] = 245;
        frame[p4 + 3] = 255;
      }
    }
  }
  return { mode: 'add', name: 'Studio Border Frame', pixels: frame };
}

export const PluginsModal: React.FC<PluginsModalProps> = ({
  pixels,
  width,
  height,
  onClose,
  onApplyPixels,
  onAddLayer,
}) => {
  const plugins = useEditorStore((s) => s.plugins);
  const setPlugins = useEditorStore((s) => s.setPlugins);
  const [status, setStatus] = useState('');

  const handleLoadJsPlugin = async () => {
    const paths = await window.desktopAPI?.openFiles([{ name: 'Desktop Plugin (.js)', extensions: ['js'] }]);
    if (!paths || paths.length === 0) return;
    const buf = await window.desktopAPI!.readBuffer(paths[0]);
    const code = new TextDecoder().decode(buf);
    const name = paths[0].split(/[/\\]/).pop()!;
    const next: LoadedPlugin = {
      id: `custom-${Date.now()}`,
      name,
      version: '1.0',
      description: `Local desktop plugin (${paths[0]})`,
      code,
    };
    setPlugins([...plugins, next]);
    setStatus(`Loaded plugin: ${name}`);
  };

  const handleRun = (plugin: LoadedPlugin) => {
    if (plugin.builtin) {
      const res = runBuiltinPlugin(plugin.id, pixels, width, height);
      if (res.mode === 'add') onAddLayer(res.name, res.pixels);
      else onApplyPixels(res.name, res.pixels);
      onClose();
      return;
    }

    if (plugin.code) {
      try {
        const fn = new Function('pixels', 'width', 'height', plugin.code) as (
          p: Uint8ClampedArray,
          w: number,
          h: number
        ) => Uint8ClampedArray;
        const out = fn(new Uint8ClampedArray(pixels), width, height);
        if (out instanceof Uint8ClampedArray) {
          onApplyPixels(`Plugin: ${plugin.name}`, out);
          onClose();
        }
      } catch (err) {
        setStatus(err instanceof Error ? err.message : 'Plugin execution error');
      }
    }
  };

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: 540 }}>
        <div className="ps-modal-header">
          <span><Puzzle size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />Desktop Plugin &amp; Extension Manager</span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>

        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>
            Run built-in desktop extensions or load local JavaScript pixel-filter plugins (`(pixels, width, height) =&gt; Uint8ClampedArray`).
          </div>

          <button className="ps-btn" onClick={handleLoadJsPlugin} style={{ alignSelf: 'flex-start' }}>
            <FolderPlus size={13} /> Load Local .js Plugin...
          </button>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {plugins.map((pl) => (
              <div
                key={pl.id}
                style={{
                  background: '#242424',
                  border: '1px solid var(--ps-border)',
                  borderRadius: 4,
                  padding: '8px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>{pl.name} <span style={{ fontSize: 10, color: 'var(--ps-ps-blue)' }}>v{pl.version}</span></div>
                  <div style={{ fontSize: 11, color: 'var(--ps-text-muted)' }}>{pl.description}</div>
                </div>
                <button className="ps-btn primary" style={{ padding: '4px 10px' }} onClick={() => handleRun(pl)}>
                  <Play size={12} /> Run
                </button>
              </div>
            ))}
          </div>

          {status && <div style={{ fontSize: 11, color: '#8ad4ff' }}>{status}</div>}
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};
