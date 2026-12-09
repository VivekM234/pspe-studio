import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Box, X } from 'lucide-react';

interface Studio3DModalProps {
  activeLayerPixels: Uint8ClampedArray;
  width: number;
  height: number;
  onClose: () => void;
  onRenderToLayer: (name: string, pixels: Uint8ClampedArray) => void;
}

export const Studio3DModal: React.FC<Studio3DModalProps> = ({
  activeLayerPixels,
  width,
  height,
  onClose,
  onRenderToLayer,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);

  const [primitive, setPrimitive] = useState<'box' | 'sphere' | 'torus' | 'cylinder'>('box');
  const [rotX, setRotX] = useState(25);
  const [rotY, setRotY] = useState(35);
  const [metalness, setMetalness] = useState(0.25);
  const [roughness, setRoughness] = useState(0.35);
  const [useLayerTexture, setUseLayerTexture] = useState(true);
  const [baseColor, setBaseColor] = useState('#31a8ff');

  useEffect(() => {
    if (!mountRef.current) return;
    const container = mountRef.current;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(640, 440);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 640 / 440, 0.1, 100);
    camera.position.set(0, 0.4, 3.6);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(3, 4, 4);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x88bbff, 0.9);
    fillLight.position.set(-3, -1, 2);
    scene.add(fillLight);

    scene.add(new THREE.AmbientLight(0xffffff, 0.45));

    rendererRef.current = renderer;
    sceneRef.current = scene;
    cameraRef.current = camera;

    return () => {
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    if (!scene || !renderer || !camera) return;

    if (meshRef.current) {
      scene.remove(meshRef.current);
      meshRef.current.geometry.dispose();
      (meshRef.current.material as THREE.Material).dispose();
    }

    const geom =
      primitive === 'sphere'
        ? new THREE.SphereGeometry(1.0, 48, 36)
        : primitive === 'torus'
          ? new THREE.TorusKnotGeometry(0.75, 0.25, 120, 24)
          : primitive === 'cylinder'
            ? new THREE.CylinderGeometry(0.85, 0.85, 1.5, 48)
            : new THREE.BoxGeometry(1.4, 1.4, 1.4);

    let mapTex: THREE.DataTexture | null = null;
    if (useLayerTexture) {
      mapTex = new THREE.DataTexture(activeLayerPixels, width, height, THREE.RGBAFormat);
      mapTex.flipY = true;
      mapTex.needsUpdate = true;
    }

    const mat = new THREE.MeshStandardMaterial({
      color: useLayerTexture ? 0xffffff : baseColor,
      map: mapTex,
      metalness,
      roughness,
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.rotation.set((rotX * Math.PI) / 180, (rotY * Math.PI) / 180, 0);
    scene.add(mesh);
    meshRef.current = mesh;

    renderer.render(scene, camera);
  }, [primitive, rotX, rotY, metalness, roughness, useLayerTexture, baseColor, activeLayerPixels, width, height]);

  const handleRenderToDocument = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;

    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);

    const outC = document.createElement('canvas');
    outC.width = width;
    outC.height = height;
    const ctx = outC.getContext('2d')!;
    ctx.drawImage(renderer.domElement, 0, 0, width, height);
    onRenderToLayer(`3D ${primitive}`, ctx.getImageData(0, 0, width, height).data);
  };

  return (
    <div className="ps-modal-backdrop">
      <div className="ps-modal" style={{ width: 920 }}>
        <div className="ps-modal-header">
          <span><Box size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />3D Design &amp; Modeling Studio</span>
          <button className="ps-icon-btn" onClick={onClose}><X size={14} /></button>
        </div>

        <div style={{ display: 'flex', minHeight: 460 }}>
          <div
            ref={mountRef}
            style={{
              flex: 1,
              background: 'radial-gradient(circle, #2a2a2a 0%, #141414 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          />

          <aside style={{ width: 260, background: 'var(--ps-bg-panel)', borderLeft: '1px solid var(--ps-border)', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>3D Mesh Primitive</span>
              <select className="ps-select" value={primitive} onChange={(e) => setPrimitive(e.target.value as typeof primitive)}>
                <option value="box">3D Cube</option>
                <option value="sphere">3D Sphere</option>
                <option value="torus">3D Torus Knot</option>
                <option value="cylinder">3D Cylinder</option>
              </select>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={useLayerTexture} onChange={(e) => setUseLayerTexture(e.target.checked)} />
              <span>Map Active Layer as Texture</span>
            </label>

            {!useLayerTexture && (
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>Material Color</span>
                <input type="color" value={baseColor} onChange={(e) => setBaseColor(e.target.value)} />
              </label>
            )}

            <div className="ps-slider-row">
              <div className="ps-slider-label"><span>Rotate X</span><span>{rotX}°</span></div>
              <input type="range" min={-180} max={180} value={rotX} onChange={(e) => setRotX(Number(e.target.value))} />
            </div>

            <div className="ps-slider-row">
              <div className="ps-slider-label"><span>Rotate Y</span><span>{rotY}°</span></div>
              <input type="range" min={-180} max={180} value={rotY} onChange={(e) => setRotY(Number(e.target.value))} />
            </div>

            <div className="ps-slider-row">
              <div className="ps-slider-label"><span>Metalness</span><span>{Math.round(metalness * 100)}%</span></div>
              <input type="range" min={0} max={100} value={Math.round(metalness * 100)} onChange={(e) => setMetalness(Number(e.target.value) / 100)} />
            </div>

            <div className="ps-slider-row">
              <div className="ps-slider-label"><span>Roughness</span><span>{Math.round(roughness * 100)}%</span></div>
              <input type="range" min={5} max={100} value={Math.round(roughness * 100)} onChange={(e) => setRoughness(Number(e.target.value) / 100)} />
            </div>
          </aside>
        </div>

        <div className="ps-modal-footer">
          <button className="ps-btn" onClick={onClose}>Cancel</button>
          <button className="ps-btn primary" onClick={handleRenderToDocument}>Render 3D to Raster Layer</button>
        </div>
      </div>
    </div>
  );
};
