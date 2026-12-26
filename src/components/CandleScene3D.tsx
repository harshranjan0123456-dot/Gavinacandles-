import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Flame, FlameKindling, RotateCw } from 'lucide-react';
import type { CandleVesselId } from '../types/store';
import { CANDLE_3D_PRESETS } from '../data/showcase';

interface CandleScene3DProps {
  activePreset: CandleVesselId;
  onSelectPreset?: (id: CandleVesselId) => void;
  compact?: boolean;
  showDock?: boolean;
}

type CameraView = 'studio' | 'closeup' | 'top';

const CAMERA_TARGETS: Record<CameraView, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  studio: { pos: new THREE.Vector3(0, 2.35, 5.15), target: new THREE.Vector3(0, 0.72, 0) },
  closeup: { pos: new THREE.Vector3(1.55, 1.55, 2.75), target: new THREE.Vector3(0, 0.92, 0) },
  top: { pos: new THREE.Vector3(0.05, 4.9, 1.75), target: new THREE.Vector3(0, 0.55, 0) },
};

// Reusable math objects allocated once (zero GC in render loop)
const _tmpPos = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();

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

function createClayTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#c77a52');
    grad.addColorStop(0.55, '#ad613d');
    grad.addColorStop(1, '#85462a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Subtle hand-carved floral band around the diya rim
    ctx.strokeStyle = 'rgba(245, 224, 198, 0.28)';
    ctx.lineWidth = 2;
    for (let x = 0; x < 512; x += 32) {
      ctx.beginPath();
      ctx.arc(x + 16, 56, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 16, 56, 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(92, 43, 24, 0.35)';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(0, 32);
    ctx.lineTo(512, 32);
    ctx.moveTo(0, 82);
    ctx.lineTo(512, 82);
    ctx.stroke();

    // Fine terracotta mineral speckles
    for (let i = 0; i < 900; i++) {
      const rx = Math.random() * 512;
      const ry = Math.random() * 256;
      const s = Math.random() * 2 + 0.5;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(65,30,18,0.16)' : 'rgba(255,220,190,0.12)';
      ctx.fillRect(rx, ry, s, s);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createTravertineTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ddd3c4';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 42; i++) {
      const y = Math.random() * 512;
      ctx.fillStyle =
        i % 2 === 0 ? 'rgba(182, 166, 145, 0.25)' : 'rgba(248, 243, 234, 0.22)';
      ctx.fillRect(0, y, 512, Math.random() * 14 + 3);
    }
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      ctx.fillStyle = 'rgba(110, 96, 80, 0.14)';
      ctx.fillRect(x, y, Math.random() * 6 + 1, Math.random() * 2 + 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createLabelTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f6efe4';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#b6893a';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, 476, 220);
    ctx.fillStyle = '#1f1a17';
    ctx.font = '600 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('GAVINA', 256, 108);
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillStyle = '#6b5a4b';
    ctx.fillText('AMBER · SANDALWOOD · OUD', 256, 152);
    ctx.font = '400 15px system-ui, sans-serif';
    ctx.fillStyle = '#8b7662';
    ctx.fillText('HAND-POURED SOY BLEND · 220G', 256, 192);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(128, 128, 14, 128, 128, 122);
    g.addColorStop(0, 'rgba(0,0,0,0.58)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
        float swayX = sin(uTime * 5.2 + h * 3.0) * 0.025 * h * h;
        float swayZ = cos(uTime * 4.3 + h * 2.4) * 0.018 * h * h;
        pos.x += swayX;
        pos.z += swayZ;
        pos.y *= 1.0 + sin(uTime * 8.4) * 0.045 * h;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        float h = clamp(vUv.y, 0.0, 1.0);
        vec3 blueBase = vec3(0.28, 0.48, 1.0);
        vec3 whiteCore = vec3(1.0, 0.96, 0.80);
        vec3 amberTip = vec3(1.0, 0.48, 0.08);
        vec3 col = mix(blueBase, whiteCore, smoothstep(0.0, 0.28, h));
        col = mix(col, amberTip, smoothstep(0.45, 0.95, h));
        float alpha = (1.0 - smoothstep(0.72, 1.0, h)) * smoothstep(0.0, 0.14, h) * uIntensity;
        gl_FragColor = vec4(col * 1.35, alpha);
      }
    `,
  });
}

function createFlameGroup(
  flameMat: THREE.ShaderMaterial,
  haloMat: THREE.MeshBasicMaterial,
  scale = 1,
): THREE.Group {
  const g = new THREE.Group();
  // Teardrop lathe profile
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.002, 0),
    new THREE.Vector2(0.068 * scale, 0.07 * scale),
    new THREE.Vector2(0.062 * scale, 0.16 * scale),
    new THREE.Vector2(0.032 * scale, 0.27 * scale),
    new THREE.Vector2(0.001, 0.36 * scale),
  ];
  const flameGeo = new THREE.LatheGeometry(pts, 18);
  const flame = new THREE.Mesh(flameGeo, flameMat);
  g.add(flame);

  const haloGeo = new THREE.SphereGeometry(0.18 * scale, 16, 16);
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.y = 0.14 * scale;
  g.add(halo);
  return g;
}

function createRibbedCylinderGeometry(
  topR: number,
  botR: number,
  height: number,
  ribs: number,
  ribAmp: number,
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(topR, botR, height, 64, 20, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.001) {
      const ang = Math.atan2(z, x);
      const t = (y + height / 2) / height;
      const taper = 1 + 0.08 * Math.sin(t * Math.PI * 1.15);
      const wave = 1 + Math.sin(ang * ribs) * ribAmp * (0.65 + 0.35 * Math.sin(t * Math.PI));
      const dome = t > 0.96 ? 0.95 : 1;
      pos.setX(i, x * taper * wave * dome);
      pos.setZ(i, z * taper * wave * dome);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export default function CandleScene3D({
  activePreset,
  onSelectPreset,
  compact = false,
  showDock = true,
}: CandleScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const activePresetRef = useRef<CandleVesselId>(activePreset);
  const litRef = useRef<boolean>(true);
  const autoRotateRef = useRef<boolean>(true);
  const targetCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  const [lit, setLit] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [cameraView, setCameraView] = useState<CameraView>('studio');
  const [dockOpen, setDockOpen] = useState(true);
  const [webglFailed, setWebglFailed] = useState(false);

  const currentMeta =
    CANDLE_3D_PRESETS.find((p) => p.id === activePreset) ?? CANDLE_3D_PRESETS[0];

  useEffect(() => {
    activePresetRef.current = activePreset;
  }, [activePreset]);

  useEffect(() => {
    litRef.current = lit;
  }, [lit]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  const handleCameraPreset = (view: CameraView) => {
    setCameraView(view);
    const dest = CAMERA_TARGETS[view];
    targetCamRef.current = {
      pos: dest.pos.clone(),
      target: dest.target.clone(),
    };
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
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
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D Gavina candle preview');
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#14110f');
    scene.fog = new THREE.FogExp2('#14110f', 0.082);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.copy(CAMERA_TARGETS.studio.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(CAMERA_TARGETS.studio.target);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.6;
    controls.maxDistance = 8.2;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2.08;
    controls.autoRotate = !isSoftwareGl && !prefersReduced && autoRotateRef.current;
    controls.autoRotateSpeed = 0.7;

    const onControlStart = () => {
      targetCamRef.current = null;
    };
    controls.addEventListener('start', onControlStart);

    // 3-point warm/cool studio lighting rig
    const hemi = new THREE.HemisphereLight('#cad4e6', '#2b1e16', 0.55);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffecd2', 2.0);
    keyLight.position.set(3.8, 5.4, 3.6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 16;
      const d = 3.6;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#d6b07c', 0.95);
    rimLight.position.set(-4.0, 2.8, -3.5);
    scene.add(rimLight);

    // Warm dynamic candle flame point light
    const flamePointLight = new THREE.PointLight('#ffaa55', 2.8, 8.5, 1.8);
    flamePointLight.position.set(0, 1.45, 0);
    scene.add(flamePointLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const travertineTex = createTravertineTexture(maxAniso);
    const clayTex = createClayTexture(maxAniso);
    const labelTex = createLabelTexture(maxAniso);
    const shadowTex = createContactShadowTexture();

    // Studio surface floor
    const floorGeo = new THREE.CircleGeometry(14, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#1b1613',
      roughness: 0.88,
      metalness: 0.06,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.22;
    floor.receiveShadow = true;
    scene.add(floor);

    // Honed Travertine Stone Plinth (top surface sits at y = 0)
    const plinthPts = [
      new THREE.Vector2(0, -0.22),
      new THREE.Vector2(1.92, -0.22),
      new THREE.Vector2(1.95, -0.18),
      new THREE.Vector2(1.95, -0.03),
      new THREE.Vector2(1.88, 0),
      new THREE.Vector2(0, 0),
    ];
    const plinthGeo = new THREE.LatheGeometry(plinthPts, 56);
    const plinthMat = new THREE.MeshStandardMaterial({
      map: travertineTex,
      roughness: 0.78,
      metalness: 0.03,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    scene.add(plinth);

    // Subtle brass inlay ring around plinth edge
    const ringGeo = new THREE.TorusGeometry(1.91, 0.012, 12, 64);
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: '#c79b4b',
      metalness: 0.94,
      roughness: 0.24,
      clearcoat: 0.4,
    });
    const plinthRing = new THREE.Mesh(ringGeo, brassMat);
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.y = -0.015;
    scene.add(plinthRing);

    // Ground contact shadow plane on plinth top (offset slightly to prevent Z-fighting)
    const contactGeo = new THREE.PlaneGeometry(3.2, 3.2);
    const contactMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const contactPlane = new THREE.Mesh(contactGeo, contactMat);
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = 0.008;
    scene.add(contactPlane);

    // Shared flame shader & glow materials
    const flameMat = createFlameMaterial();
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#ff9d3b',
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const wickMat = new THREE.MeshStandardMaterial({
      color: '#211812',
      roughness: 0.92,
      metalness: 0.0,
    });
    const waxCreamMat = new THREE.MeshStandardMaterial({
      color: '#f4ede0',
      roughness: 0.56,
      metalness: 0.0,
      emissive: '#4d2b0d',
      emissiveIntensity: 0.18,
    });
    const waxSandMat = new THREE.MeshStandardMaterial({
      color: '#caa578',
      roughness: 0.62,
      metalness: 0.0,
      emissive: '#3d220a',
      emissiveIntensity: 0.12,
    });

    const allFlames: THREE.Group[] = [];

    // ------------------------------------------------------------------
    // MODEL 1: Terracotta Clay Bowl Diya (composite 10+ parts)
    // ------------------------------------------------------------------
    const terracottaGroup = new THREE.Group();
    const diyaPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.56, 0),
      new THREE.Vector2(0.76, 0.09),
      new THREE.Vector2(1.04, 0.34),
      new THREE.Vector2(1.16, 0.66),
      new THREE.Vector2(1.19, 0.72),
      new THREE.Vector2(1.12, 0.75),
      new THREE.Vector2(1.06, 0.68),
      new THREE.Vector2(0.95, 0.56),
      new THREE.Vector2(0, 0.54),
    ];
    const diyaGeo = new THREE.LatheGeometry(diyaPts, 56);
    const diyaMat = new THREE.MeshStandardMaterial({
      map: clayTex,
      roughness: 0.88,
      metalness: 0.02,
    });
    const diyaBowl = new THREE.Mesh(diyaGeo, diyaMat);
    diyaBowl.castShadow = true;
    diyaBowl.receiveShadow = true;
    terracottaGroup.add(diyaBowl);

    // Sculpted wax pool inside bowl
    const diyaWaxGeo = new THREE.CylinderGeometry(1.04, 0.94, 0.16, 48);
    const diyaWax = new THREE.Mesh(diyaWaxGeo, waxCreamMat);
    diyaWax.position.y = 0.58;
    diyaWax.receiveShadow = true;
    terracottaGroup.add(diyaWax);

    // Recessed melted wax meniscus ring around wick
    const poolGeo = new THREE.RingGeometry(0.03, 0.36, 32);
    const poolMat = new THREE.MeshPhysicalMaterial({
      color: '#fff4de',
      roughness: 0.12,
      metalness: 0.0,
      clearcoat: 0.8,
      transparent: true,
      opacity: 0.75,
    });
    const poolMesh = new THREE.Mesh(poolGeo, poolMat);
    poolMesh.rotation.x = -Math.PI / 2;
    poolMesh.position.y = 0.665;
    terracottaGroup.add(poolMesh);

    // Dried marigold & rose petals arranged organically
    const marigoldMat = new THREE.MeshStandardMaterial({ color: '#e5921c', roughness: 0.82 });
    const roseMat = new THREE.MeshStandardMaterial({ color: '#8f2637', roughness: 0.78 });
    const budMat = new THREE.MeshStandardMaterial({ color: '#ebe2cc', roughness: 0.72 });
    const petalGeo = new THREE.CylinderGeometry(0.08, 0.06, 0.018, 8);
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + (i % 3) * 0.14;
      const rad = 0.55 + (i % 3) * 0.13;
      const pMat = i % 3 === 0 ? roseMat : i % 3 === 1 ? marigoldMat : budMat;
      const petal = new THREE.Mesh(petalGeo, pMat);
      petal.position.set(Math.cos(ang) * rad, 0.668, Math.sin(ang) * rad);
      petal.scale.set(1.25, 0.7, 0.78);
      petal.rotation.set((i % 2) * 0.12, ang, (i % 3 - 1) * 0.1);
      terracottaGroup.add(petal);
    }

    // Wick & Flame
    const diyaWick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.16, 10), wickMat);
    diyaWick.position.y = 0.72;
    terracottaGroup.add(diyaWick);

    const diyaFlame = createFlameGroup(flameMat, haloMat, 1.05);
    diyaFlame.position.y = 0.78;
    terracottaGroup.add(diyaFlame);
    allFlames.push(diyaFlame);
    scene.add(terracottaGroup);

    // ------------------------------------------------------------------
    // MODEL 2: Amber Apothecary Jar + Brushed Brass Lid (composite)
    // ------------------------------------------------------------------
    const amberGroup = new THREE.Group();
    const jarWaxGeo = new THREE.CylinderGeometry(0.69, 0.68, 1.12, 40);
    const jarWax = new THREE.Mesh(jarWaxGeo, waxCreamMat);
    jarWax.position.y = 0.62;
    jarWax.renderOrder = 1;
    amberGroup.add(jarWax);

    // Glass vessel shell
    const jarPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.7, 0),
      new THREE.Vector2(0.77, 0.08),
      new THREE.Vector2(0.77, 1.32),
      new THREE.Vector2(0.69, 1.44),
      new THREE.Vector2(0.69, 1.56),
      new THREE.Vector2(0.64, 1.56),
      new THREE.Vector2(0.64, 1.44),
      new THREE.Vector2(0.71, 1.3),
      new THREE.Vector2(0.71, 0.08),
      new THREE.Vector2(0, 0.06),
    ];
    const jarGlassGeo = new THREE.LatheGeometry(jarPts, 48);
    const amberGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#9c4a14',
      roughness: 0.1,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: isSoftwareGl ? 0.52 : 0.88,
      ior: 1.52,
      thickness: 0.5,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      depthWrite: false,
      attenuationColor: new THREE.Color('#7a3208'),
      attenuationDistance: 1.6,
    });
    const jarGlass = new THREE.Mesh(jarGlassGeo, amberGlassMat);
    jarGlass.castShadow = true;
    jarGlass.renderOrder = 3;
    amberGroup.add(jarGlass);

    // Minimalist front cotton label
    const lblGeo = new THREE.CylinderGeometry(0.782, 0.782, 0.62, 32, 1, true, -0.78, 1.56);
    const lblMat = new THREE.MeshStandardMaterial({
      map: labelTex,
      roughness: 0.88,
      metalness: 0.0,
    });
    const labelMesh = new THREE.Mesh(lblGeo, lblMat);
    labelMesh.position.y = 0.7;
    labelMesh.renderOrder = 4;
    amberGroup.add(labelMesh);

    // Brushed brass lid resting beside the jar
    const lidGeo = new THREE.CylinderGeometry(0.74, 0.74, 0.18, 44);
    const lidMesh = new THREE.Mesh(lidGeo, brassMat);
    lidMesh.position.set(1.06, 0.09, 0.35);
    lidMesh.castShadow = true;
    lidMesh.receiveShadow = true;
    amberGroup.add(lidMesh);

    const lidRim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.018, 10, 44), brassMat);
    lidRim.rotation.x = Math.PI / 2;
    lidRim.position.set(1.06, 0.18, 0.35);
    amberGroup.add(lidRim);

    const jarWick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.16, 10), wickMat);
    jarWick.position.y = 1.24;
    amberGroup.add(jarWick);

    const jarFlame = createFlameGroup(flameMat, haloMat, 0.95);
    jarFlame.position.y = 1.3;
    jarFlame.renderOrder = 5;
    amberGroup.add(jarFlame);
    allFlames.push(jarFlame);
    amberGroup.visible = false;
    scene.add(amberGroup);

    // ------------------------------------------------------------------
    // MODEL 3: Sculptural Ribbed Pillar Trio
    // ------------------------------------------------------------------
    const pillarGroup = new THREE.Group();
    const specs = [
      { x: -0.58, z: -0.18, r: 0.36, h: 1.85, mat: waxCreamMat },
      { x: 0.08, z: 0.32, r: 0.33, h: 1.22, mat: waxSandMat },
      { x: 0.62, z: -0.12, r: 0.35, h: 1.56, mat: waxCreamMat },
    ];
    specs.forEach((sp) => {
      const pGeo = createRibbedCylinderGeometry(sp.r * 0.92, sp.r, sp.h, 18, 0.085);
      const pMesh = new THREE.Mesh(pGeo, sp.mat);
      pMesh.position.set(sp.x, sp.h / 2, sp.z);
      pMesh.castShadow = true;
      pMesh.receiveShadow = true;
      pillarGroup.add(pMesh);

      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(sp.r * 0.94, 0.22, 32),
        sp.mat,
      );
      cap.position.set(sp.x, sp.h + 0.1, sp.z);
      pillarGroup.add(cap);

      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.14, 8), wickMat);
      w.position.set(sp.x, sp.h + 0.24, sp.z);
      pillarGroup.add(w);

      const f = createFlameGroup(flameMat, haloMat, 0.8);
      f.position.set(sp.x, sp.h + 0.29, sp.z);
      pillarGroup.add(f);
      allFlames.push(f);
    });
    pillarGroup.visible = false;
    scene.add(pillarGroup);

    // ------------------------------------------------------------------
    // MODEL 4: Botanical Fluted Gel Vessel
    // ------------------------------------------------------------------
    const gelGroup = new THREE.Group();
    const gelCoreMat = new THREE.MeshPhysicalMaterial({
      color: '#edd082',
      roughness: 0.18,
      metalness: 0.02,
      transmission: isSoftwareGl ? 0 : 0.68,
      transparent: true,
      opacity: isSoftwareGl ? 0.68 : 0.9,
      ior: 1.45,
      thickness: 0.8,
      depthWrite: false,
      emissive: '#6e4d12',
      emissiveIntensity: 0.18,
    });
    const gelCore = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.66, 1.18, 40), gelCoreMat);
    gelCore.position.y = 0.65;
    gelCore.renderOrder = 2;
    gelGroup.add(gelCore);

    // Suspended jasmine buds & gold leaf flecks inside gel
    const goldLeafMat = new THREE.MeshPhysicalMaterial({
      color: '#f0c45d',
      metalness: 0.96,
      roughness: 0.18,
      side: THREE.DoubleSide,
    });
    const budGeo = new THREE.SphereGeometry(0.065, 10, 8);
    const fleckGeo = new THREE.PlaneGeometry(0.08, 0.06);
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 * 1.7;
      const rad = 0.24 + (i % 4) * 0.1;
      const py = 0.2 + ((i * 0.11) % 0.88);
      if (i % 2 === 0) {
        const bud = new THREE.Mesh(budGeo, budMat);
        bud.position.set(Math.cos(ang) * rad, py, Math.sin(ang) * rad);
        bud.scale.set(0.85, 1.35, 0.85);
        bud.rotation.set(i * 0.4, ang, 0.2);
        bud.renderOrder = 1;
        gelGroup.add(bud);
      } else {
        const fleck = new THREE.Mesh(fleckGeo, goldLeafMat);
        fleck.position.set(Math.cos(ang) * rad, py, Math.sin(ang) * rad);
        fleck.rotation.set(i * 0.7, ang, i * 0.3);
        fleck.renderOrder = 1;
        gelGroup.add(fleck);
      }
    }

    // Thick fluted clear crystal tumbler
    const tumblerGeo = createRibbedCylinderGeometry(0.82, 0.76, 1.42, 24, 0.032);
    const clearGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#fff8ea',
      roughness: 0.08,
      metalness: 0.04,
      transmission: isSoftwareGl ? 0 : 0.85,
      transparent: true,
      opacity: isSoftwareGl ? 0.34 : 0.72,
      ior: 1.54,
      thickness: 0.4,
      clearcoat: 1.0,
      depthWrite: false,
    });
    const tumbler = new THREE.Mesh(tumblerGeo, clearGlassMat);
    tumbler.position.y = 0.71;
    tumbler.castShadow = true;
    tumbler.renderOrder = 3;
    gelGroup.add(tumbler);

    const gelRim = new THREE.Mesh(new THREE.TorusGeometry(0.755, 0.025, 10, 48), brassMat);
    gelRim.rotation.x = Math.PI / 2;
    gelRim.position.y = 1.42;
    gelRim.renderOrder = 4;
    gelGroup.add(gelRim);

    const gelWick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.22, 10), wickMat);
    gelWick.position.y = 1.32;
    gelGroup.add(gelWick);

    const gelFlame = createFlameGroup(flameMat, haloMat, 0.98);
    gelFlame.position.y = 1.4;
    gelFlame.renderOrder = 5;
    gelGroup.add(gelFlame);
    allFlames.push(gelFlame);
    gelGroup.visible = false;
    scene.add(gelGroup);

    const modelMap: Record<CandleVesselId, THREE.Group> = {
      terracotta: terracottaGroup,
      amber: amberGroup,
      pillar: pillarGroup,
      gel: gelGroup,
    };

    const flameHeights: Record<CandleVesselId, number> = {
      terracotta: 1.05,
      amber: 1.52,
      pillar: 1.98,
      gel: 1.62,
    };

    // Subtle rising warm ambient dust motes
    const moteCount = 34;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = (Math.random() - 0.5) * 4.2;
      motePositions[i * 3 + 1] = Math.random() * 2.8 + 0.1;
      motePositions[i * 3 + 2] = (Math.random() - 0.5) * 4.2;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: '#ffd996',
      size: 0.04,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ResizeObserver for crisp layout across mobile, tablet, and desktop
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(240, entry.contentRect.width);
      const h = Math.max(240, entry.contentRect.height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // IntersectionObserver pauses rendering when scrolled out of viewport
    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(container);

    let disposed = false;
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

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      if (!isVisible && !isSoftwareGl) {
        getDelta();
        frameId = window.setTimeout(tick, 180);
        return;
      }

      const delta = getDelta();
      elapsed += delta;

      // Toggle visible model instantaneously and smoothly settle scale
      const currentId = activePresetRef.current;
      (Object.keys(modelMap) as CandleVesselId[]).forEach((id) => {
        const g = modelMap[id];
        const active = id === currentId;
        g.visible = active;
        if (active) {
          const s = THREE.MathUtils.damp(g.scale.x, 1, 7, delta);
          g.scale.setScalar(s);
        } else {
          g.scale.setScalar(0.92);
        }
      });

      // Smoothly ignite / extinguish flames
      const targetFlame = litRef.current ? 1 : 0;
      flameStrength = THREE.MathUtils.damp(flameStrength, targetFlame, 7, delta);
      flameMat.uniforms.uTime.value = elapsed;
      flameMat.uniforms.uIntensity.value = flameStrength;
      haloMat.opacity = 0.16 * flameStrength * (0.9 + Math.sin(elapsed * 7.2) * 0.1);
      allFlames.forEach((f) => {
        f.visible = flameStrength > 0.02;
      });

      const flicker =
        flameStrength > 0.01
          ? 1 + Math.sin(elapsed * 9.5) * 0.09 + Math.cos(elapsed * 13.7) * 0.06
          : 0;
      flamePointLight.intensity = 2.85 * flameStrength * flicker;
      flamePointLight.position.y = flameHeights[currentId];
      waxCreamMat.emissiveIntensity = 0.18 * flameStrength;
      waxSandMat.emissiveIntensity = 0.12 * flameStrength;

      // Drift warm motes softly upward
      if (!prefersReduced) {
        const mPos = moteGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < moteCount; i++) {
          let y = mPos.getY(i) + delta * 0.16;
          if (y > 3.1) y = 0.1;
          mPos.setY(i, y);
        }
        mPos.needsUpdate = true;
        moteMat.opacity = 0.42 * flameStrength + 0.1;
      }

      // Smooth damped camera preset transitions
      if (targetCamRef.current) {
        const { pos, target } = targetCamRef.current;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, pos.x, 5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, pos.y, 5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, pos.z, 5, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, target.x, 5, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, target.y, 5, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, target.z, 5, delta);
        if (
          _tmpPos.copy(camera.position).distanceTo(pos) < 0.03 &&
          _tmpTarget.copy(controls.target).distanceTo(target) < 0.03
        ) {
          targetCamRef.current = null;
        }
      }

      controls.autoRotate = !isSoftwareGl && !prefersReduced && autoRotateRef.current;
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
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
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          const mat = m.material;
          if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
          else mat?.dispose();
        }
      });
      travertineTex.dispose();
      clayTex.dispose();
      labelTex.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-[#14110f]">
        <img
          src={currentMeta.fallbackImage}
          alt={currentMeta.name}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#14110f]/80 via-transparent to-transparent" />
        {showDock && onSelectPreset && (
          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2 bg-[#1a1512]/90 px-3 py-2 border border-white/10 rounded-lg">
            {CANDLE_3D_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                  activePreset === preset.id
                    ? 'bg-[#b6893a] text-white'
                    : 'text-[#e8dfd5] hover:bg-white/10'
                }`}
              >
                {preset.name.split(' ')[0]}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#14110f] select-none">
      {/* Isolated WebGL canvas mount — sibling HUD never causes canvas teardown */}
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Subtle corner drag cue */}
      {!compact && (
        <div className="pointer-events-none absolute top-4 right-4 text-[11px] font-medium tracking-wide text-[#d8cec2]/80 bg-[#14110f]/75 px-3 py-1.5 border border-white/10 rounded-md">
          Drag to orbit 360°
        </div>
      )}

      {/* Sleek Collapsible Bottom Control Dock (no backdrop-filter over WebGL) */}
      {showDock && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-center px-3 z-10">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#1b1613]/92 px-3 py-1 text-[11px] font-medium text-[#e8dfd5] hover:bg-[#2a221d] transition-colors whitespace-nowrap"
          >
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            {dockOpen ? 'Hide Controls' : 'Show Controls'}
          </button>

          {dockOpen && (
            <div className="pointer-events-auto w-full max-w-[780px] rounded-xl border border-white/12 bg-[#1a1512]/94 p-2 text-[#f4ede4] shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {onSelectPreset && (
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {CANDLE_3D_PRESETS.map((preset) => {
                      const active = preset.id === activePreset;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onSelectPreset(preset.id)}
                          className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                            active
                              ? 'bg-[#b6893a] text-[#14110f]'
                              : 'text-[#ded4c8] hover:bg-white/10'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-white/30 shrink-0"
                            style={{ backgroundColor: preset.swatchColor }}
                          />
                          {preset.name.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center gap-1 ml-auto">
                  <div className="hidden sm:flex items-center gap-1 border-r border-white/12 pr-1.5 mr-0.5">
                    {(['studio', 'closeup', 'top'] as CameraView[]).map((view) => (
                      <button
                        key={view}
                        type="button"
                        onClick={() => handleCameraPreset(view)}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize whitespace-nowrap transition-colors ${
                          cameraView === view
                            ? 'bg-white/18 text-white'
                            : 'text-[#c9beb2] hover:text-white'
                        }`}
                      >
                        {view}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setLit((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      lit
                        ? 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                        : 'bg-white/8 text-[#c9beb2] border border-white/10'
                    }`}
                  >
                    {lit ? <Flame className="h-3.5 w-3.5" /> : <FlameKindling className="h-3.5 w-3.5" />}
                    {lit ? 'Lit' : 'Unlit'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setAutoRotate((v) => !v)}
                    aria-label="Toggle auto rotate"
                    className={`inline-flex items-center justify-center rounded-md p-1.5 text-xs transition-colors border ${
                      autoRotate
                        ? 'bg-white/15 text-white border-white/25'
                        : 'bg-white/5 text-[#b5a99c] border-white/10 hover:text-white'
                    }`}
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
