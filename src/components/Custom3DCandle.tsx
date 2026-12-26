import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Flame, FlameKindling, RotateCw } from 'lucide-react';
import type { CustomRimFinish, CustomVesselShape } from '../types/store';

interface Custom3DCandleProps {
  photoUrl?: string;
  shape?: CustomVesselShape;
  waxColor?: string;
  rimFinish?: CustomRimFinish;
  glbUrl?: string;
  compact?: boolean;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createFlameMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float h = clamp(uv.y, 0.0, 1.0);
        pos.x += sin(uTime * 5.0 + h * 3.0) * 0.022 * h * h;
        pos.z += cos(uTime * 4.2 + h * 2.2) * 0.016 * h * h;
        pos.y *= 1.0 + sin(uTime * 8.2) * 0.04 * h;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        float h = clamp(vUv.y, 0.0, 1.0);
        vec3 col = mix(vec3(0.28, 0.48, 1.0), vec3(1.0, 0.96, 0.80), smoothstep(0.0, 0.3, h));
        col = mix(col, vec3(1.0, 0.48, 0.08), smoothstep(0.45, 0.95, h));
        float alpha = (1.0 - smoothstep(0.72, 1.0, h)) * smoothstep(0.0, 0.14, h) * uIntensity;
        gl_FragColor = vec4(col * 1.3, alpha);
      }
    `,
  });
}

export default function Custom3DCandle({
  photoUrl,
  shape = 'jar',
  waxColor = '#f4ede0',
  rimFinish = 'brass',
  glbUrl,
  compact = false,
}: Custom3DCandleProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const litRef = useRef(true);
  const autoRotateRef = useRef(true);
  const [lit, setLit] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [loadingGlb, setLoadingGlb] = useState(false);

  useEffect(() => {
    litRef.current = lit;
  }, [lit]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setStatusError(null);
    const isSoftwareGl = detectSoftwareWebGL();
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setStatusError('WebGL unavailable on this browser.');
      return;
    }

    const width = Math.max(240, container.clientWidth);
    const height = Math.max(240, container.clientHeight);
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#14110f');
    scene.fog = new THREE.FogExp2('#14110f', 0.08);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 1.95, shape === 'card' ? 4.35 : 4.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, shape === 'card' ? 0.95 : 0.72, 0);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.4;
    controls.maxDistance = 8.0;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2.05;
    controls.autoRotate = !isSoftwareGl && !prefersReduced && autoRotateRef.current;
    controls.autoRotateSpeed = 0.8;

    scene.add(new THREE.HemisphereLight('#d6deea', '#2b1e16', 0.65));
    const key = new THREE.DirectionalLight('#ffecd2', 2.0);
    key.position.set(3.5, 5.2, 3.8);
    if (!isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.02;
    }
    scene.add(key);

    const rim = new THREE.DirectionalLight('#d6b07c', 0.9);
    rim.position.set(-4, 2.8, -3);
    scene.add(rim);

    const flameLight = new THREE.PointLight('#ffaa55', 2.6, 8, 1.8);
    scene.add(flameLight);

    // Studio plinth
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.78, 1.86, 0.2, 56),
      new THREE.MeshStandardMaterial({ color: '#d7ccbc', roughness: 0.82, metalness: 0.04 }),
    );
    plinth.position.y = -0.1;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const flameMat = createFlameMaterial();
    let flameGroup: THREE.Group | null = null;
    let photoTex: THREE.Texture | null = null;
    let disposed = false;

    const rimMat =
      rimFinish === 'none'
        ? null
        : new THREE.MeshPhysicalMaterial({
            color: rimFinish === 'brass' ? '#c79b4b' : '#25211e',
            metalness: rimFinish === 'brass' ? 0.94 : 0.65,
            roughness: rimFinish === 'brass' ? 0.22 : 0.35,
            clearcoat: 0.4,
          });

    const waxMat = new THREE.MeshStandardMaterial({
      color: waxColor,
      roughness: 0.56,
      emissive: '#4a2b0d',
      emissiveIntensity: 0.14,
    });

    const addFlameAt = (y: number, scale = 1) => {
      const wick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.022, 0.16, 10),
        new THREE.MeshStandardMaterial({ color: '#1d1510', roughness: 0.92 }),
      );
      wick.position.y = y + 0.06;
      scene.add(wick);

      const g = new THREE.Group();
      const pts = [
        new THREE.Vector2(0.002, 0),
        new THREE.Vector2(0.065 * scale, 0.07 * scale),
        new THREE.Vector2(0.058 * scale, 0.16 * scale),
        new THREE.Vector2(0.028 * scale, 0.27 * scale),
        new THREE.Vector2(0.001, 0.35 * scale),
      ];
      g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 18), flameMat));
      g.position.y = y + 0.12;
      scene.add(g);
      flameGroup = g;
      flameLight.position.set(0, y + 0.35, 0.1);
    };

    const buildWithTexture = (tex: THREE.Texture | null) => {
      if (tex) {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        tex.wrapS = THREE.RepeatWrapping;
      }

      if (shape === 'card') {
        const frameGroup = new THREE.Group();
        // Thick brushed backing plaque (gives real 3D sculptural depth from all angles)
        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(1.92, 1.92, 0.12),
          new THREE.MeshPhysicalMaterial({
            color: rimFinish === 'brass' ? '#b6893a' : '#241f1c',
            metalness: 0.72,
            roughness: 0.28,
            clearcoat: 0.45,
          }),
        );
        slab.position.y = 1.04;
        slab.castShadow = true;
        frameGroup.add(slab);

        const photoFaceMat = new THREE.MeshStandardMaterial({
          map: tex,
          color: tex ? '#ffffff' : '#e6ddd0',
          roughness: 0.42,
          metalness: 0.02,
        });
        const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 1.78), photoFaceMat);
        frontFace.position.set(0, 1.04, 0.065);
        frameGroup.add(frontFace);

        const backFace = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 1.78), photoFaceMat);
        backFace.position.set(0, 1.04, -0.065);
        backFace.rotation.y = Math.PI;
        frameGroup.add(backFace);

        // Support stand resting flush on plinth
        const stand = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 0.08, 0.56),
          new THREE.MeshStandardMaterial({ color: '#1f1a17', roughness: 0.5, metalness: 0.4 }),
        );
        stand.position.y = 0.04;
        stand.castShadow = true;
        frameGroup.add(stand);

        flameLight.position.set(1.0, 2.2, 1.5);
        flameLight.intensity = 1.4;
        scene.add(frameGroup);
        return;
      }

      if (shape === 'bowl') {
        const pts = [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.55, 0),
          new THREE.Vector2(0.78, 0.12),
          new THREE.Vector2(1.08, 0.42),
          new THREE.Vector2(1.18, 0.72),
          new THREE.Vector2(1.1, 0.75),
          new THREE.Vector2(0.96, 0.58),
          new THREE.Vector2(0, 0.56),
        ];
        const bowlGeo = new THREE.LatheGeometry(pts, 56);
        const bowl = new THREE.Mesh(
          bowlGeo,
          new THREE.MeshStandardMaterial({
            map: tex,
            color: tex ? '#ffffff' : '#b56a45',
            roughness: 0.82,
            metalness: 0.04,
          }),
        );
        bowl.castShadow = true;
        bowl.receiveShadow = true;
        scene.add(bowl);

        const wax = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 0.92, 0.14, 44), waxMat);
        wax.position.y = 0.6;
        scene.add(wax);

        if (rimMat) {
          const rimRing = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.024, 10, 56), rimMat);
          rimRing.rotation.x = Math.PI / 2;
          rimRing.position.y = 0.73;
          scene.add(rimRing);
        }
        addFlameAt(0.67, 1.0);
        return;
      }

      if (shape === 'pillar') {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.64, 0.68, 1.72, 48),
          new THREE.MeshStandardMaterial({
            map: tex,
            color: tex ? '#ffffff' : waxColor,
            roughness: 0.58,
            metalness: 0.02,
          }),
        );
        pillar.position.y = 0.86;
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        scene.add(pillar);

        const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.635, 0.64, 0.05, 48), waxMat);
        topCap.position.y = 1.72;
        scene.add(topCap);

        if (rimMat) {
          const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.032, 10, 48), rimMat);
          baseRing.rotation.x = Math.PI / 2;
          baseRing.position.y = 0.03;
          scene.add(baseRing);
        }
        addFlameAt(1.74, 0.92);
        return;
      }

      // Default: 'jar' — Real photo wrapped around luxury candle jar + lid beside it
      const jarBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.76, 0.74, 1.46, 52, 1, true),
        new THREE.MeshPhysicalMaterial({
          map: tex,
          color: tex ? '#ffffff' : '#9c5a2a',
          roughness: 0.24,
          metalness: 0.06,
          clearcoat: 0.85,
          clearcoatRoughness: 0.14,
          side: THREE.DoubleSide,
        }),
      );
      jarBody.position.y = 0.74;
      jarBody.castShadow = true;
      jarBody.receiveShadow = true;
      scene.add(jarBody);

      const jarBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.74, 0.72, 0.08, 48),
        new THREE.MeshStandardMaterial({ color: '#2b221c', roughness: 0.5, metalness: 0.2 }),
      );
      jarBase.position.y = 0.04;
      scene.add(jarBase);

      const waxFill = new THREE.Mesh(new THREE.CylinderGeometry(0.71, 0.71, 0.16, 44), waxMat);
      waxFill.position.y = 1.32;
      scene.add(waxFill);

      if (rimMat) {
        const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.755, 0.025, 10, 52), rimMat);
        topRim.rotation.x = Math.PI / 2;
        topRim.position.y = 1.46;
        scene.add(topRim);

        // Matching lid resting beside jar
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.14, 44), rimMat);
        lid.position.set(1.02, 0.07, 0.34);
        lid.castShadow = true;
        lid.receiveShadow = true;
        scene.add(lid);
      }

      addFlameAt(1.38, 0.96);
    };

    if (glbUrl && glbUrl.trim().startsWith('http')) {
      setLoadingGlb(true);
      const loader = new GLTFLoader();
      loader.load(
        glbUrl.trim(),
        (gltf) => {
          if (disposed) return;
          setLoadingGlb(false);
          const root = gltf.scene;
          const box = new THREE.Box3().setFromObject(root);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const maxAxis = Math.max(size.x, size.y, size.z, 0.001);
          const scale = 2.0 / maxAxis;
          root.scale.setScalar(scale);
          root.position.set(
            -center.x * scale,
            -box.min.y * scale,
            -center.z * scale,
          );
          scene.add(root);
        },
        undefined,
        () => {
          if (disposed) return;
          setLoadingGlb(false);
          setStatusError('Could not load GLB model URL. Make sure CORS is enabled on the host.');
        },
      );
    } else if (photoUrl) {
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');
      loader.load(
        photoUrl,
        (tex) => {
          if (disposed) {
            tex.dispose();
            return;
          }
          photoTex = tex;
          buildWithTexture(tex);
        },
        undefined,
        () => {
          if (!disposed) buildWithTexture(null);
        },
      );
    } else {
      buildWithTexture(null);
    }

    const ro = new ResizeObserver((entries) => {
      const e = entries[0];
      if (!e) return;
      const w = Math.max(240, e.contentRect.width);
      const h = Math.max(240, e.contentRect.height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let isVisible = true;
    const io = new IntersectionObserver((entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
    });
    io.observe(container);

    let frameId = 0;
    let lastTime = performance.now();
    const getDelta = () => {
      const now = performance.now();
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      return Math.max(0, Math.min(dt, 0.05));
    };
    let elapsed = 0;
    let flameStrength = 1;

    const tick = () => {
      if (disposed) return;
      if (!isVisible && !isSoftwareGl) {
        getDelta();
        frameId = window.setTimeout(tick, 180);
        return;
      }
      const delta = getDelta();
      elapsed += delta;

      flameStrength = THREE.MathUtils.damp(flameStrength, litRef.current ? 1 : 0, 7, delta);
      flameMat.uniforms.uTime.value = elapsed;
      flameMat.uniforms.uIntensity.value = flameStrength;
      if (flameGroup) {
        flameGroup.visible = flameStrength > 0.02;
      }
      if (shape !== 'card' && !glbUrl) {
        flameLight.intensity = 2.6 * flameStrength * (1 + Math.sin(elapsed * 9) * 0.08);
      }

      controls.autoRotate = !isSoftwareGl && !prefersReduced && autoRotateRef.current;
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 90);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      io.disconnect();
      controls.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          const mat = m.material;
          if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
          else mat?.dispose();
        }
      });
      photoTex?.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [photoUrl, shape, waxColor, rimFinish, glbUrl]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#14110f] select-none">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {loadingGlb && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#14110f]/60 text-xs text-[#f3e6cf]">
          Loading 3D GLB model...
        </div>
      )}

      {statusError && (
        <div className="absolute inset-x-4 bottom-16 rounded-lg bg-red-950/90 border border-red-400/30 px-3 py-2 text-xs text-red-100">
          {statusError}
        </div>
      )}

      {!compact && (
        <div className="pointer-events-none absolute top-4 right-4 rounded-md border border-white/10 bg-[#14110f]/75 px-3 py-1.5 text-[11px] font-medium text-[#d8cec2]">
          Drag to orbit 360°
        </div>
      )}

      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#1a1512]/92 p-1.5 text-[11px] text-[#f4ede4]">
        {!glbUrl && shape !== 'card' && (
          <button
            type="button"
            onClick={() => setLit((v) => !v)}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium transition-colors ${
              lit ? 'bg-amber-500/20 text-amber-200' : 'text-[#c9beb2] hover:text-white'
            }`}
          >
            {lit ? <Flame className="h-3.5 w-3.5" /> : <FlameKindling className="h-3.5 w-3.5" />}
            {lit ? 'Lit' : 'Unlit'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setAutoRotate((v) => !v)}
          className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium transition-colors ${
            autoRotate ? 'bg-white/15 text-white' : 'text-[#c9beb2] hover:text-white'
          }`}
        >
          <RotateCw className="h-3.5 w-3.5" />
          Spin
        </button>
      </div>
    </div>
  );
}
