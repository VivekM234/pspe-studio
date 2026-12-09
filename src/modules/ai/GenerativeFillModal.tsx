import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { contentAwareFill } from '../../engine/inpaintEngine';
import { useEditorStore } from '../../store/useEditorStore';

interface GenerativeFillModalProps {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  selectionMask: Uint8ClampedArray | null;
  onClose: () => void;
  onApply: (label: string, outPixels: Uint8ClampedArray) => void;
}

export const GenerativeFillModal: React.FC<GenerativeFillModalProps> = ({
  pixels,
  width,
  height,
  selectionMask,
  onClose,
  onApply,
}) => {
  const aiEndpointUrl = useEditorStore((s) => s.aiEndpointUrl);
  const aiApiKey = useEditorStore((s) => s.aiApiKey);
  const setAiConfig = useEditorStore((s) => s.setAiConfig);

  const [prompt, setPrompt] = useState('');
  const [endpoint, setEndpoint] = useState(aiEndpointUrl);
  const [apiKey, setApiKey] = useState(aiApiKey);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  const handleGenerate = async () => {
    setAiConfig(endpoint, apiKey);
    const mask = selectionMask ?? new Uint8ClampedArray(width * height).fill(255);
    setBusy(true);
    try {
      if (endpoint.trim()) {
        setStatus('Sending masked canvas to AI endpoint...');
        // Encode current image & mask to base64 PNGs for Automatic1111 / compatible inpaint endpoint
        const imgC = document.createElement('canvas');
        imgC.width = width;
        imgC.height = height;
        imgC.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
        const initB64 = imgC.toDataURL('image/png').split(',')[1];

        const mC = document.createElement('canvas');
        mC.width = width;
        mC.height = height;
        const mRgba = new Uint8ClampedArray(width * height * 4);
        for (let i = 0; i < width * height; i++) {
          const v = mask[i];
          mRgba[i * 4] = v;
          mRgba[i * 4 + 1] = v;
          mRgba[i * 4 + 2] = v;
          mRgba[i * 4 + 3] = 255;
        }
        mC.getContext('2d')!.putImageData(new ImageData(mRgba, width, height), 0, 0);
        const maskB64 = mC.toDataURL('image/png').split(',')[1];

        const res = await fetch(endpoint.trim(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          },
          body: JSON.stringify({
            prompt: prompt || 'seamless photorealistic fill',
            init_images: [initB64],
            mask: maskB64,
            width,
            height,
          }),
        });
        if (!res.ok) throw new Error(`AI Endpoint HTTP ${res.status}`);
        const json = (await res.json()) as { images?: string[] };
        if (!json.images || json.images.length === 0) throw new Error('No image returned from endpoint');
        const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${json.images[0]}`)).blob());
        const outC = document.createElement('canvas');
        outC.width = width;
        outC.height = height;
        outC.getContext('2d')!.drawImage(bmp, 0, 0, width, height);
        onApply(`Generative Fill (${prompt || 'AI'})`, outC.getContext('2d')!.getImageData(0, 0, width, height).data);
        return;
      }

      // Offline local PatchMatch synthesis when no cloud/local SD endpoint is configured
      setStatus('Running local PatchMatch inpainting...');
      const sampleMask = new Uint8ClampedArray(width * height);
      for (let i = 0; i < sampleMask.length; i++) sampleMask[i] = mask[i] < 128 ? 255 : 0;
      const out = contentAwareFill(pixels, width, height, mask, sampleMask, { colorAdapt: 0.55, rotationAdapt: true });
      onApply('Generative Fill (Local)', out);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: 520 }}>
        <div className="ps-modal-header">
          <span>Generative Fill &amp; AI Inpaint</span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>

        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span>Prompt (leave blank to seamlessly remove/fill selection)</span>
            <input
              className="ps-input"
              placeholder="e.g. misty pine mountains, soft morning light"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </label>

          <div style={{ background: '#242424', padding: 10, borderRadius: 4, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ps-ps-blue)' }}>
              Optional Cloud / Local Stable Diffusion API (Leave empty for offline local PatchMatch)
            </div>
            <input
              className="ps-input"
              placeholder="Endpoint URL (e.g. http://127.0.0.1:7860/sdapi/v1/img2img)"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
            />
            <input
              className="ps-input"
              type="password"
              placeholder="Optional Bearer API Key"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </div>

          {status && <div style={{ fontSize: 11, color: '#8ad4ff' }}>{status}</div>}
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Cancel</button>
          <button className="ps-btn primary" disabled={busy} onClick={handleGenerate}>
            <Sparkles size={13} /> {busy ? 'Generating...' : 'Generate'}
          </button>
        </div>
      </div>
    </div>
  );
};
