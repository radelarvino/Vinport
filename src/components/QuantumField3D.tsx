import { MutableRefObject, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ThemeMode } from '../data/types';
import { AmbientFieldCanvas } from './AmbientFieldCanvas';
import type { CoreScreenPos, EmergenceState } from './EmergencePortalFX';
import {
  createArcReactorEmissiveMap,
  createBrushedMetalPbr,
  createDustSpriteTexture,
  createEldritchMandalaTexture,
  createHexFloorPbr,
} from '../three/proceduralTextures';
import {
  createRadialGlowDiscMaterial,
  createSkyDomeMaterial,
  createVolumetricBeamMaterial,
} from '../three/volumetricShader';
import {
  createInstancedTesseractField,
  TesseractInstanceConfig,
} from '../three/tesseractField';

export type IntroPhase = 'core' | 'reveal' | 'done';

interface QuantumField3DProps {
  theme: ThemeMode;
  motionPaused: boolean;
  coreScreenRef?: MutableRefObject<CoreScreenPos>;
  emergenceStateRef?: MutableRefObject<EmergenceState>;
  emergenceReplayKey?: number;
  introPhase?: IntroPhase;
}

const FLOOR_Y = -2.85;

// Pre-allocated scratch math objects (zero GC allocations inside render loop)
const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _coreWorldPos = new THREE.Vector3();
const _coreNdc = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface ShardOrbit {
  radius: number;
  height: number;
  speed: number;
  bobSpeed: number;
  phase: number;
  scale: number;
  tilt: number;
  rotSpeedX: number;
  rotSpeedY: number;
  tintGroup: number;
}

interface ThemeHooks {
  applyTheme: (mode: ThemeMode) => void;
  triggerPulse: () => void;
}

export function QuantumField3D({
  theme,
  motionPaused,
  coreScreenRef,
  emergenceStateRef,
  emergenceReplayKey = 0,
  introPhase = 'done',
}: QuantumField3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef<ThemeMode>(theme);
  const introPhaseRef = useRef<IntroPhase>(introPhase);
  const coreScreenRefHolder = useRef(coreScreenRef);
  const emergenceStateRefHolder = useRef(emergenceStateRef);
  const hooksRef = useRef<ThemeHooks | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);

  useEffect(() => {
    introPhaseRef.current = introPhase;
    if (introPhase === 'core') {
      hooksRef.current?.triggerPulse();
    }
  }, [introPhase]);

  useEffect(() => {
    coreScreenRefHolder.current = coreScreenRef;
  }, [coreScreenRef]);

  useEffect(() => {
    emergenceStateRefHolder.current = emergenceStateRef;
  }, [emergenceStateRef]);

  useEffect(() => {
    themeRef.current = theme;
    hooksRef.current?.applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (emergenceReplayKey > 0) {
      hooksRef.current?.triggerPulse();
    }
  }, [emergenceReplayKey]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || motionPaused) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = themeRef.current === 'dark' ? 1.12 : 1.02;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2(0x060b24, 0.036);
    scene.fog = fog;
    scene.background = new THREE.Color(0x060b24);

    // Mandatory studio environment map for crisp metallic reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.2, 95);
    camera.position.set(0, 1.35, 11.4);
    camera.lookAt(0, -0.35, 0);

    // Clean symmetrical 3-point lighting rig (warm Sanctum gold key + subtle cool ice rim)
    const hemiLight = new THREE.HemisphereLight(0xd9e8ff, 0x161224, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffd28a, 2.0);
    keyLight.position.set(0, 12, 10);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -14;
      keyLight.shadow.camera.right = 14;
      keyLight.shadow.camera.top = 14;
      keyLight.shadow.camera.bottom = -14;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 36;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7be0f0, 1.15);
    rimLight.position.set(0, 7, -11);
    scene.add(rimLight);

    const corePointLight = new THREE.PointLight(0xffaa33, 5.8, 24, 1.7);
    corePointLight.position.set(0, 0.35, -2.5);
    scene.add(corePointLight);

    // Track disposable resources
    const disposables: { dispose: () => void }[] = [];

    // ─── STAGE 0: Atmospheric Gradient Sky Dome ───
    const skyGeo = new THREE.SphereGeometry(52, 32, 24);
    const skyMat = createSkyDomeMaterial(0x030718, 0x0c1646, 0x1a687c);
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);
    disposables.push(skyGeo, skyMat);

    // ─── STAGE 1: Procedural PBR Textures ───
    const metalPbr = createBrushedMetalPbr(maxAnisotropy, 2);
    const floorPbr = createHexFloorPbr(maxAnisotropy, 12);
    const reactorEmissive = createArcReactorEmissiveMap(maxAnisotropy);
    const dustSprite = createDustSpriteTexture();
    disposables.push(metalPbr, floorPbr, reactorEmissive, dustSprite);

    const brushedMetalMat = new THREE.MeshPhysicalMaterial({
      color: 0xbac7e8,
      map: metalPbr.map,
      roughnessMap: metalPbr.roughnessMap,
      normalMap: metalPbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      metalnessMap: metalPbr.metalnessMap,
      metalness: 0.92,
      roughness: 0.28,
      clearcoat: 0.5,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.25,
    });

    const brushedGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xf5b942,
      map: metalPbr.map,
      roughnessMap: metalPbr.roughnessMap,
      normalMap: metalPbr.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      metalnessMap: metalPbr.metalnessMap,
      metalness: 0.94,
      roughness: 0.24,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
      envMapIntensity: 1.35,
    });

    const reactorCoreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x5ce1e6,
      emissiveMap: reactorEmissive,
      emissiveIntensity: 2.35,
      roughness: 0.15,
      metalness: 0.2,
      toneMapped: false,
    });

    const energyRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x5ce1e6).multiplyScalar(1.6),
      toneMapped: false,
    });

    const accentRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xf5b942).multiplyScalar(1.5),
      toneMapped: false,
    });
    disposables.push(brushedMetalMat, brushedGoldMat, reactorCoreMat, energyRingMat, accentRingMat);

    // ─── STAGE 2: Planar Reflections + Textured PBR Obsidian Glaze ───
    const floorGeo = new THREE.CircleGeometry(38, 64);
    disposables.push(floorGeo);

    let reflector: Reflector | null = null;
    if (!isSoftwareGl) {
      reflector = new Reflector(floorGeo, {
        clipBias: 0.003,
        textureWidth: Math.min(1024, Math.floor(width * 0.75)),
        textureHeight: Math.min(1024, Math.floor(height * 0.75)),
        color: 0x7a8bb8,
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.y = FLOOR_Y;
      scene.add(reflector);
    }

    // Offset PBR hex-tile glaze slightly above reflector (+0.025) to avoid Z-fighting
    const floorGlazeGeo = new THREE.CircleGeometry(38, 64);
    const floorGlazeMat = new THREE.MeshPhysicalMaterial({
      color: 0x162252,
      map: floorPbr.map,
      roughnessMap: floorPbr.roughnessMap,
      normalMap: floorPbr.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      metalness: 0.65,
      roughness: isSoftwareGl ? 0.18 : 0.34,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      transparent: !isSoftwareGl,
      opacity: isSoftwareGl ? 1 : 0.58,
      depthWrite: isSoftwareGl,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      envMapIntensity: 1.15,
    });
    const floorGlaze = new THREE.Mesh(floorGlazeGeo, floorGlazeMat);
    floorGlaze.rotation.x = -Math.PI / 2;
    floorGlaze.position.y = FLOOR_Y + (reflector ? 0.025 : 0);
    if (!isSoftwareGl) floorGlaze.receiveShadow = true;
    scene.add(floorGlaze);
    disposables.push(floorGlazeGeo, floorGlazeMat);

    // Radial glowing plasma contact pool beneath the central sculpture (reflected cleanly)
    const poolGeo = new THREE.PlaneGeometry(14, 14);
    const poolMat = createRadialGlowDiscMaterial(0xffaa33, 0.48);
    const poolMesh = new THREE.Mesh(poolGeo, poolMat);
    poolMesh.rotation.x = -Math.PI / 2;
    poolMesh.position.set(0, FLOOR_Y + 0.045, -2.5);
    scene.add(poolMesh);
    disposables.push(poolGeo, poolMat);

    // ─── STAGE 2B: Procedural Eldritch Mandala Sacred Geometry Sigils (Doctor Strange inspired) ───
    const mandalaOuterTex = createEldritchMandalaTexture('outer', maxAnisotropy);
    const mandalaMidTex = createEldritchMandalaTexture('middle', maxAnisotropy);
    const mandalaInnerTex = createEldritchMandalaTexture('inner', maxAnisotropy);
    const mandalaFloorTex = createEldritchMandalaTexture('floor', maxAnisotropy);
    disposables.push(mandalaOuterTex, mandalaMidTex, mandalaInnerTex, mandalaFloorTex);

    const makeMandalaMat = (tex: THREE.CanvasTexture, colorHex: number, opacity: number) =>
      new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(colorHex),
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });

    // Large Sanctum floor seal laid flush above the obsidian mirror
    const floorMandalaGeo = new THREE.PlaneGeometry(16.5, 16.5);
    const floorMandalaMat = makeMandalaMat(mandalaFloorTex, 0xffaa33, 0.56);
    const floorMandala = new THREE.Mesh(floorMandalaGeo, floorMandalaMat);
    floorMandala.rotation.x = -Math.PI / 2;
    floorMandala.position.set(0, FLOOR_Y + 0.055, -2.5);
    scene.add(floorMandala);
    disposables.push(floorMandalaGeo, floorMandalaMat);

    // Vertical concentric counter-rotating spell circle assembly behind the core
    const mandalaGroup = new THREE.Group();
    mandalaGroup.position.set(0, 0.35, -3.1);
    scene.add(mandalaGroup);

    const outerMandalaGeo = new THREE.PlaneGeometry(8.8, 8.8);
    const outerMandalaMat = makeMandalaMat(mandalaOuterTex, 0xff9d2e, 0.78);
    const outerMandala = new THREE.Mesh(outerMandalaGeo, outerMandalaMat);
    outerMandala.position.z = -0.35;
    mandalaGroup.add(outerMandala);

    const midMandalaGeo = new THREE.PlaneGeometry(6.9, 6.9);
    const midMandalaMat = makeMandalaMat(mandalaMidTex, 0xffc857, 0.85);
    const midMandala = new THREE.Mesh(midMandalaGeo, midMandalaMat);
    midMandala.position.z = -0.05;
    mandalaGroup.add(midMandala);

    const innerMandalaGeo = new THREE.PlaneGeometry(4.6, 4.6);
    const innerMandalaMat = makeMandalaMat(mandalaInnerTex, 0xffe09c, 0.82);
    const innerMandala = new THREE.Mesh(innerMandalaGeo, innerMandalaMat);
    innerMandala.position.z = 0.25;
    mandalaGroup.add(innerMandala);

    // Orbiting Doctor Strange golden spark ember ring around the mandala perimeter
    const SPARK_COUNT = 120;
    const sparkPositions = new Float32Array(SPARK_COUNT * 3);
    const sparkAngles = new Float32Array(SPARK_COUNT);
    const sparkRadii = new Float32Array(SPARK_COUNT);
    const sparkZOffsets = new Float32Array(SPARK_COUNT);
    for (let i = 0; i < SPARK_COUNT; i++) {
      const a = (i / SPARK_COUNT) * Math.PI * 2;
      const r = 4.25 + ((i * 13) % 9) * 0.032 - 0.14;
      sparkAngles[i] = a;
      sparkRadii[i] = r;
      sparkZOffsets[i] = (((i * 7) % 11) / 11 - 0.5) * 0.35;
      sparkPositions[i * 3] = Math.cos(a) * r;
      sparkPositions[i * 3 + 1] = Math.sin(a) * r;
      sparkPositions[i * 3 + 2] = sparkZOffsets[i];
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
    const sparkMat = new THREE.PointsMaterial({
      size: 0.18,
      map: dustSprite,
      color: 0xffc04d,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const sparkRing = new THREE.Points(sparkGeo, sparkMat);
    sparkRing.position.z = -0.15;
    mandalaGroup.add(sparkRing);

    disposables.push(
      outerMandalaGeo,
      outerMandalaMat,
      midMandalaGeo,
      midMandalaMat,
      innerMandalaGeo,
      innerMandalaMat,
      sparkGeo,
      sparkMat
    );

    // ─── STAGE 3: Monumental Composite Centerpiece Assembly ───
    const centerGroup = new THREE.Group();
    centerGroup.position.set(0, 0.35, -2.5);
    scene.add(centerGroup);

    // Beveled hexagonal gimbal ring
    const outerRimGeo = new THREE.TorusGeometry(2.65, 0.085, 16, 72);
    const outerRim = new THREE.Mesh(outerRimGeo, brushedMetalMat);
    centerGroup.add(outerRim);

    const midRimGeo = new THREE.TorusGeometry(2.15, 0.06, 16, 64);
    const midRim = new THREE.Mesh(midRimGeo, brushedGoldMat);
    centerGroup.add(midRim);

    const innerGlowRingGeo = new THREE.TorusGeometry(1.78, 0.026, 12, 64);
    const innerGlowRing = new THREE.Mesh(innerGlowRingGeo, energyRingMat);
    centerGroup.add(innerGlowRing);

    const outerGlowRingGeo = new THREE.TorusGeometry(2.96, 0.018, 12, 72);
    const outerGlowRing = new THREE.Mesh(outerGlowRingGeo, accentRingMat);
    centerGroup.add(outerGlowRing);

    const coreSphereGeo = new THREE.IcosahedronGeometry(0.62, 2);
    const coreSphere = new THREE.Mesh(coreSphereGeo, reactorCoreMat);
    centerGroup.add(coreSphere);

    // Subtle expanding 4D portal shockwave torus emitted when the hero Arc Reactor emerges
    const emergenceRingGeo = new THREE.TorusGeometry(0.9, 0.022, 12, 64);
    const emergenceRingMat = new THREE.MeshBasicMaterial({
      color: 0xffc861,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const emergenceRing = new THREE.Mesh(emergenceRingGeo, emergenceRingMat);
    centerGroup.add(emergenceRing);

    // Grounded brushed metallic pedestal base ring flush on floor
    const basePlinthGeo = new THREE.CylinderGeometry(2.35, 2.85, 0.24, 6);
    const basePlinth = new THREE.Mesh(basePlinthGeo, brushedMetalMat);
    basePlinth.position.set(0, FLOOR_Y + 0.12, -2.5);
    if (!isSoftwareGl) {
      basePlinth.castShadow = true;
      basePlinth.receiveShadow = true;
    }
    scene.add(basePlinth);
    disposables.push(
      outerRimGeo,
      midRimGeo,
      innerGlowRingGeo,
      outerGlowRingGeo,
      coreSphereGeo,
      emergenceRingGeo,
      emergenceRingMat,
      basePlinthGeo
    );

    // ─── STAGE 4: Procedural Instancing (Monolith Ring + Crystal Shards + 4D Tesseract Fleet) ───
    // 4A. 48 beveled hexagonal monolith pylons grounded around the reflective arena perimeter
    const PYLON_COUNT = 48;
    const hexShape = new THREE.Shape();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * 0.28;
      const py = Math.sin(a) * 0.28;
      if (i === 0) hexShape.moveTo(px, py);
      else hexShape.lineTo(px, py);
    }
    hexShape.closePath();
    const pylonGeo = new THREE.ExtrudeGeometry(hexShape, {
      depth: 1.0,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    pylonGeo.rotateX(-Math.PI / 2); // Upright along +Y, pivot at bottom-center (y = 0)
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: metalPbr.map,
      roughnessMap: metalPbr.roughnessMap,
      normalMap: metalPbr.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      metalness: 0.88,
      roughness: 0.34,
    });
    const pylonMesh = new THREE.InstancedMesh(pylonGeo, pylonMat, PYLON_COUNT);
    if (!isSoftwareGl) {
      pylonMesh.castShadow = true;
      pylonMesh.receiveShadow = true;
    }
    const pylonHeights: number[] = [];
    const pylonAngles: number[] = [];
    const pylonRadii: number[] = [];
    for (let i = 0; i < PYLON_COUNT; i++) {
      const angle = (i / PYLON_COUNT) * Math.PI * 2;
      const tier = i % 3;
      const radius = 8.4 + tier * 2.1 + Math.sin(i * 2.17) * 0.65;
      const h = 0.65 + ((i * 7) % 11) * 0.22 + (tier === 1 ? 0.55 : 0);
      pylonAngles.push(angle);
      pylonRadii.push(radius);
      pylonHeights.push(h);

      _dummy.position.set(Math.cos(angle) * radius, FLOOR_Y, Math.sin(angle) * radius - 2.5);
      _dummy.rotation.set(0, -angle, 0);
      const sx = 0.85 + ((i * 5) % 4) * 0.14;
      _dummy.scale.set(sx, h, sx);
      _dummy.updateMatrix();
      pylonMesh.setMatrixAt(i, _dummy.matrix);
      _tmpColor.setHex(i % 4 === 0 ? 0x3b4f82 : i % 2 === 0 ? 0x243462 : 0x1c2952);
      pylonMesh.setColorAt(i, _tmpColor);
    }
    pylonMesh.instanceMatrix.needsUpdate = true;
    if (pylonMesh.instanceColor) pylonMesh.instanceColor.needsUpdate = true;
    pylonMesh.computeBoundingSphere();
    scene.add(pylonMesh);
    disposables.push(pylonGeo, pylonMat);

    // Subtle HDR beacon caps on top of each instanced monolith
    const capGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.06, 6);
    const capMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    const capMesh = new THREE.InstancedMesh(capGeo, capMat, PYLON_COUNT);
    capMesh.frustumCulled = false;
    scene.add(capMesh);
    disposables.push(capGeo, capMat);

    // 4B. 180 instanced octahedral crystal shards orbiting in 3D harmonic shells
    const SHARD_COUNT = 180;
    const shardGeo = new THREE.OctahedronGeometry(0.09, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x39b9c8,
      emissiveIntensity: 0.72,
      roughness: 0.18,
      metalness: 0.82,
      toneMapped: false,
    });
    const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, SHARD_COUNT);
    shardMesh.frustumCulled = false;
    shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const shardOrbits: ShardOrbit[] = Array.from({ length: SHARD_COUNT }, (_, i) => {
      const golden = (i + 1) * 1.6180339;
      return {
        radius: 3.1 + ((i * 19) % 100) * 0.088,
        height: -1.8 + ((i * 31) % 100) * 0.064,
        speed: (i % 2 === 0 ? 1 : -1) * (0.09 + ((i * 13) % 15) * 0.015),
        bobSpeed: 0.6 + ((i * 7) % 11) * 0.12,
        phase: golden * Math.PI * 2,
        scale: 0.55 + ((i * 17) % 10) * 0.13,
        tilt: ((i * 23) % 10) * 0.05 - 0.25,
        rotSpeedX: 0.5 + (i % 7) * 0.18,
        rotSpeedY: 0.6 + (i % 5) * 0.22,
        tintGroup: i % 3,
      };
    });
    scene.add(shardMesh);
    disposables.push(shardGeo, shardMat);

    // 4C. 6 Autonomous drifting 4D wireframe tesseracts rendered via ONLY 2 InstancedMesh draw calls
    const tesseractConfigs: TesseractInstanceConfig[] = [
      {
        basePos: new THREE.Vector3(0, 0.35, -2.5),
        amp: new THREE.Vector3(0.45, 0.32, 0.25),
        freq: new THREE.Vector3(0.42, 0.36, 0.29),
        phase: 0.0,
        scale: 1.02,
        rotSpeed: [0.46, 0.32, 0.21, 0.14],
        colorA: new THREE.Color(0x5ce1e6),
        colorB: new THREE.Color(0xf5b942),
      },
      {
        basePos: new THREE.Vector3(-4.8, 1.4, -3.2),
        amp: new THREE.Vector3(1.15, 0.9, 0.75),
        freq: new THREE.Vector3(0.24, 0.19, 0.16),
        phase: 1.2,
        scale: 0.66,
        rotSpeed: [-0.38, 0.41, 0.22, 0.18],
        colorA: new THREE.Color(0xf5b942),
        colorB: new THREE.Color(0x5ce1e6),
      },
      {
        basePos: new THREE.Vector3(4.9, 1.15, -3.8),
        amp: new THREE.Vector3(1.2, 0.95, 0.8),
        freq: new THREE.Vector3(0.21, 0.26, 0.17),
        phase: 2.7,
        scale: 0.7,
        rotSpeed: [0.35, -0.44, 0.19, -0.15],
        colorA: new THREE.Color(0x94e2ff),
        colorB: new THREE.Color(0xff5fa2),
      },
      {
        basePos: new THREE.Vector3(-3.6, -1.0, -0.9),
        amp: new THREE.Vector3(1.05, 0.65, 0.65),
        freq: new THREE.Vector3(0.29, 0.22, 0.2),
        phase: 3.9,
        scale: 0.48,
        rotSpeed: [-0.52, -0.34, 0.26, 0.19],
        colorA: new THREE.Color(0x5ce1e6),
        colorB: new THREE.Color(0xff5fa2),
      },
      {
        basePos: new THREE.Vector3(3.8, -0.95, -0.4),
        amp: new THREE.Vector3(0.95, 0.62, 0.58),
        freq: new THREE.Vector3(0.27, 0.25, 0.21),
        phase: 4.8,
        scale: 0.46,
        rotSpeed: [0.49, 0.28, -0.31, 0.16],
        colorA: new THREE.Color(0xff5fa2),
        colorB: new THREE.Color(0xf5b942),
      },
      {
        basePos: new THREE.Vector3(0.0, 2.7, -5.8),
        amp: new THREE.Vector3(2.4, 0.75, 0.9),
        freq: new THREE.Vector3(0.18, 0.23, 0.15),
        phase: 5.5,
        scale: 0.62,
        rotSpeed: [0.32, 0.36, -0.24, 0.2],
        colorA: new THREE.Color(0x94e2ff),
        colorB: new THREE.Color(0x5ce1e6),
      },
    ];
    const tesseractField = createInstancedTesseractField(tesseractConfigs);
    scene.add(tesseractField.group);
    disposables.push(tesseractField);

    // ─── STAGE 5: Clean Symmetrical Volumetric Light Pillars & Atmospheric Dust Motes ───
    const beamGroup = new THREE.Group();
    beamGroup.position.set(0, 0, -2.5);
    scene.add(beamGroup);

    // Primary precision-aligned central volumetric pillar descending cleanly onto the Sanctum seal
    const beamGeo1 = new THREE.CylinderGeometry(1.4, 5.2, 13.0, 40, 1, true);
    const beamMat1 = createVolumetricBeamMaterial(0xffb347, 0.14, 2.8);
    const beam1 = new THREE.Mesh(beamGeo1, beamMat1);
    beam1.position.set(0, 3.6, 0);
    beamGroup.add(beam1);

    // Narrow crisp inner energy core shaft aligned identically along Y
    const beamGeo2 = new THREE.CylinderGeometry(0.45, 2.1, 11.5, 32, 1, true);
    const beamMat2 = createVolumetricBeamMaterial(0xffe19c, 0.11, 3.2);
    const beam2 = new THREE.Mesh(beamGeo2, beamMat2);
    beam2.position.set(0, 3.0, 0);
    beamGroup.add(beam2);

    // Wide subtle cool rim atmospheric veil keeping silhouette crisp and balanced
    const beamGeo3 = new THREE.CylinderGeometry(2.8, 7.6, 13.0, 40, 1, true);
    const beamMat3 = createVolumetricBeamMaterial(0x6ad7e6, 0.06, 3.4);
    const beam3 = new THREE.Mesh(beamGeo3, beamMat3);
    beam3.position.set(0, 3.8, -0.4);
    beamGroup.add(beam3);

    disposables.push(beamGeo1, beamMat1, beamGeo2, beamMat2, beamGeo3, beamMat3);

    // Volumetric floating dust motes catching light beams
    const DUST_COUNT = 260;
    const dustPositions = new Float32Array(DUST_COUNT * 3);
    const dustPhases = new Float32Array(DUST_COUNT);
    for (let i = 0; i < DUST_COUNT; i++) {
      dustPositions[i * 3] = (((i * 73.13) % 100) / 100 - 0.5) * 20;
      dustPositions[i * 3 + 1] = (((i * 41.77) % 100) / 100) * 8.5 - 2.6;
      dustPositions[i * 3 + 2] = (((i * 29.91) % 100) / 100 - 0.5) * 14 - 1.5;
      dustPhases[i] = i * 0.71;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 0.14,
      map: dustSprite,
      color: 0x9bf0f4,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);
    disposables.push(dustGeo, dustMat);

    // ─── STAGE 6: HDR Emissive Bloom Post-Processing ───
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      const renderTarget = new THREE.WebGLRenderTarget(width, height, {
        type: THREE.HalfFloatType,
        samples: 2,
      });
      composer = new EffectComposer(renderer, renderTarget);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(width * 0.6), Math.floor(height * 0.6)),
        0.58,
        0.52,
        0.78
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      disposables.push(renderTarget);
    }

    // Dynamic theme synchronizer (zero renderer teardown) — unified filmic color grading
    const applyTheme = (mode: ThemeMode) => {
      const isDark = mode === 'dark';
      const bgHex = isDark ? 0x060914 : 0xf5f2eb;
      const horizonHex = isDark ? 0x0d1324 : 0xeae4d8;
      const glowHex = isDark ? 0x6b4c1f : 0xc6aa78;

      scene.background = new THREE.Color(bgHex);
      fog.color.setHex(bgHex);
      fog.density = isDark ? 0.032 : 0.028;

      skyMat.uniforms.uTopColor.value.setHex(isDark ? 0x03050c : 0xfaf8f3);
      skyMat.uniforms.uHorizonColor.value.setHex(horizonHex);
      skyMat.uniforms.uGlowColor.value.setHex(glowHex);

      renderer.toneMappingExposure = isDark ? 0.98 : 0.96;

      hemiLight.color.setHex(isDark ? 0xdde8f2 : 0xfaf6ee);
      hemiLight.groundColor.setHex(isDark ? 0x161214 : 0xc8c0b2);
      hemiLight.intensity = isDark ? 0.56 : 1.02;

      keyLight.color.setHex(isDark ? 0xf5d496 : 0xfff5e4);
      keyLight.intensity = isDark ? 1.5 : 1.32;

      rimLight.color.setHex(isDark ? 0x64dbe2 : 0x1b5563);
      rimLight.intensity = isDark ? 0.88 : 0.72;

      corePointLight.color.setHex(isDark ? 0xe6ad4a : 0x9b6c22);
      corePointLight.intensity = isDark ? 2.9 : 1.45;

      floorGlazeMat.color.setHex(isDark ? 0x0d1326 : 0xdcd6c8);
      floorGlazeMat.opacity = isSoftwareGl ? 1 : isDark ? 0.64 : 0.72;

      if (reflector && reflector.material instanceof THREE.ShaderMaterial) {
        reflector.material.uniforms.color?.value?.setHex(isDark ? 0x6d788f : 0xc5bfb3);
      }

      brushedMetalMat.color.setHex(isDark ? 0xaab4c7 : 0x768291);
      brushedGoldMat.color.setHex(isDark ? 0xe0a943 : 0x9e6f26);
      pylonMat.color.setHex(isDark ? 0xd8dce6 : 0xdad4c9);

      // Unified Filmic Palette: Sanctum Amber-Gold, Solar Champagne, Arc Ice-Cyan, Burnished Bronze
      const cyanHex = isDark ? 0x64dbe2 : 0x1b5563;
      const goldHex = isDark ? 0xe6ad4a : 0x9b6c22;
      const solarHex = isDark ? 0xf4d18b : 0xb4873e;
      const bronzeHex = isDark ? 0xa66f34 : 0x7a5528;

      const mBlend = isDark ? THREE.AdditiveBlending : THREE.NormalBlending;
      outerMandalaMat.blending = mBlend;
      midMandalaMat.blending = mBlend;
      innerMandalaMat.blending = mBlend;
      floorMandalaMat.blending = mBlend;
      sparkMat.blending = mBlend;

      const mScale = isDark ? 0.94 : 0.8;
      outerMandalaMat.color.setHex(goldHex).multiplyScalar(mScale);
      outerMandalaMat.opacity = isDark ? 0.56 : 0.36;
      midMandalaMat.color.setHex(solarHex).multiplyScalar(mScale * 1.04);
      midMandalaMat.opacity = isDark ? 0.62 : 0.4;
      innerMandalaMat.color.setHex(isDark ? 0xffe6b3 : 0x9b6c22).multiplyScalar(mScale);
      innerMandalaMat.opacity = isDark ? 0.58 : 0.34;
      floorMandalaMat.color.setHex(goldHex).multiplyScalar(isDark ? 0.86 : 0.72);
      floorMandalaMat.opacity = isDark ? 0.4 : 0.24;
      sparkMat.color.setHex(solarHex).multiplyScalar(isDark ? 0.98 : 0.76);
      sparkMat.opacity = isDark ? 0.66 : 0.34;

      reactorCoreMat.emissive.setHex(goldHex);
      reactorCoreMat.emissiveIntensity = isDark ? 1.32 : 0.66;
      energyRingMat.color.setHex(cyanHex).multiplyScalar(isDark ? 1.12 : 0.78);
      accentRingMat.color.setHex(goldHex).multiplyScalar(isDark ? 1.14 : 0.78);
      shardMat.emissive.setHex(goldHex);
      shardMat.emissiveIntensity = isDark ? 0.42 : 0.16;

      poolMat.uniforms.uColor.value.setHex(goldHex);
      poolMat.uniforms.uOpacity.value = isDark ? 0.28 : 0.12;

      beamMat1.uniforms.uColor.value.setHex(goldHex);
      beamMat1.uniforms.uOpacity.value = isDark ? 0.085 : 0.024;
      beamMat2.uniforms.uColor.value.setHex(solarHex);
      beamMat2.uniforms.uOpacity.value = isDark ? 0.068 : 0.018;
      beamMat3.uniforms.uColor.value.setHex(cyanHex);
      beamMat3.uniforms.uOpacity.value = isDark ? 0.042 : 0.014;

      dustMat.color.setHex(isDark ? 0xf2d18e : 0x9b6c22);
      dustMat.opacity = isDark ? 0.32 : 0.16;

      for (let i = 0; i < PYLON_COUNT; i++) {
        _tmpColor.setHex(
          isDark
            ? i % 4 === 0
              ? 0x35415c
              : i % 2 === 0
                ? 0x202a3f
                : 0x161d2e
            : i % 4 === 0
              ? 0x6f7c8c
              : i % 2 === 0
                ? 0x9098a3
                : 0xa5a7ab
        );
        pylonMesh.setColorAt(i, _tmpColor);
        const capCol = i % 3 === 0 ? goldHex : i % 3 === 1 ? solarHex : cyanHex;
        _tmpColor.setHex(capCol).multiplyScalar(isDark ? 1.08 : 0.72);
        capMesh.setColorAt(i, _tmpColor);
      }
      if (pylonMesh.instanceColor) pylonMesh.instanceColor.needsUpdate = true;
      if (capMesh.instanceColor) capMesh.instanceColor.needsUpdate = true;

      for (let i = 0; i < SHARD_COUNT; i++) {
        const g = shardOrbits[i].tintGroup;
        const c = g === 0 ? goldHex : g === 1 ? solarHex : cyanHex;
        _tmpColor.setHex(c).multiplyScalar(isDark ? 0.94 : 0.66);
        shardMesh.setColorAt(i, _tmpColor);
      }
      if (shardMesh.instanceColor) shardMesh.instanceColor.needsUpdate = true;

      tesseractField.setPalette(goldHex, cyanHex, solarHex, bronzeHex, isDark);

      emergenceRingMat.color.setHex(isDark ? goldHex : cyanHex);
      emergenceRingMat.blending = isDark ? THREE.AdditiveBlending : THREE.NormalBlending;

      if (bloomPass) {
        bloomPass.strength = isDark ? 0.3 : 0.12;
        bloomPass.threshold = isDark ? 0.82 : 0.94;
        bloomPass.radius = isDark ? 0.38 : 0.28;
      }
    };

    let portalPulse = 1;
    let portalSpinBoost = 0;

    const triggerPulse = () => {
      portalPulse = 1;
    };

    applyTheme(themeRef.current);
    hooksRef.current = { applyTheme, triggerPulse };

    // Pre-compile shaders on GPUs to eliminate first-frame stutter
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Subtle pointer parallax targets
    const pointer = { targetX: 0, targetY: 0, currentX: 0, currentY: 0 };
    const onPointerMove = (e: PointerEvent) => {
      pointer.targetX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      pointer.targetY = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) {
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.resolution.set(Math.floor(w * 0.6), Math.floor(h * 0.6));
      }
    };
    window.addEventListener('resize', onResize, { passive: true });

    let tabVisible = !document.hidden;
    const onVisibility = () => {
      tabVisible = !document.hidden;
      lastTime = performance.now();
    };
    document.addEventListener('visibilitychange', onVisibility);

    let frameId = 0;
    let disposed = false;
    let elapsed = 0;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (tabVisible) {
        elapsed += dt;
        const isDark = themeRef.current === 'dark';

        // Smooth camera parallax + serene orbital drift (+ gentle opening push-in during 'core' phase)
        const activeIntro = introPhaseRef.current;
        const isOpeningCore = activeIntro === 'core';
        const targetCamZ = isOpeningCore ? 10.4 : 11.4;
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, isOpeningCore ? 2.2 : 2.6, dt);
        pointer.currentX = THREE.MathUtils.damp(pointer.currentX, pointer.targetX, 2.4, dt);
        pointer.currentY = THREE.MathUtils.damp(pointer.currentY, pointer.targetY, 2.4, dt);
        camera.position.x = pointer.currentX * 1.15 + Math.sin(elapsed * 0.14) * 0.65;
        camera.position.y = 1.35 - pointer.currentY * 0.45 + Math.cos(elapsed * 0.11) * 0.28;
        camera.lookAt(0, -0.35, -2.5);

        // Smooth decaying portal pulse emitted during opening ignition or Arc Reactor emergence
        if (portalPulse > 0) {
          portalPulse = Math.max(0, portalPulse - dt * 0.36);
          portalSpinBoost += dt * portalPulse * (isOpeningCore ? 3.2 : 2.2);
        }
        const pulseEase = portalPulse * portalPulse;
        const pulseProgress = 1 - portalPulse;

        // Animate counter-rotating Eldritch Mandala sacred geometry layers & spark ring
        mandalaGroup.position.y = 0.35 + Math.sin(elapsed * 0.55) * 0.14;
        mandalaGroup.rotation.y = pointer.currentX * 0.16;
        mandalaGroup.rotation.x = -pointer.currentY * 0.08;
        outerMandala.rotation.z = -elapsed * 0.18 - portalSpinBoost * 0.35;
        midMandala.rotation.z = elapsed * 0.26 + portalSpinBoost * 0.5;
        innerMandala.rotation.z = -elapsed * 0.42 - portalSpinBoost * 0.72;
        floorMandala.rotation.z = elapsed * 0.08;
        sparkRing.rotation.z = -elapsed * 0.65 - portalSpinBoost * 0.9;

        // Animate central composite monument
        centerGroup.position.y = 0.35 + Math.sin(elapsed * 0.55) * 0.18;
        outerRim.rotation.x = elapsed * 0.18 + portalSpinBoost * 0.45;
        outerRim.rotation.y = elapsed * 0.27 + portalSpinBoost * 0.55;
        midRim.rotation.y = -elapsed * 0.36 - portalSpinBoost * 0.65;
        midRim.rotation.z = elapsed * 0.22;
        innerGlowRing.rotation.x = -elapsed * 0.48 - portalSpinBoost * 0.9;
        innerGlowRing.rotation.z = elapsed * 0.31;
        outerGlowRing.rotation.x = Math.PI / 2 + Math.sin(elapsed * 0.34) * 0.2;
        outerGlowRing.rotation.z = elapsed * 0.15;
        coreSphere.rotation.y = elapsed * 0.55 + portalSpinBoost * 1.1;
        coreSphere.rotation.x = elapsed * 0.32;
        const pulseScale = 1 + Math.sin(elapsed * 2.2) * 0.05 + pulseEase * 0.18;
        coreSphere.scale.setScalar(pulseScale);
        reactorCoreMat.emissiveIntensity = (isDark ? 1.15 : 0.6) + pulseEase * (isDark ? 0.38 : 0.22);
        corePointLight.intensity =
          (isDark ? 2.6 : 1.4) * (0.95 + Math.sin(elapsed * 2.1) * 0.08 + pulseEase * 0.36);

        // Expanding thin dimensional portal shockwave ring
        if (portalPulse > 0.01) {
          emergenceRing.visible = true;
          emergenceRing.quaternion.copy(camera.quaternion);
          emergenceRing.scale.setScalar(0.55 + (1 - Math.pow(1 - pulseProgress, 2.5)) * 4.6);
          emergenceRingMat.opacity = pulseEase * (isDark ? 0.5 : 0.34);
        } else {
          emergenceRing.visible = false;
          emergenceRingMat.opacity = 0;
        }

        // Opacity choreography: spotlight tesseract core during opening, dip slightly during Arc Reactor flight, settle persistently dimmed for readability
        const restOpacity = isDark ? 0.24 : 0.28;
        let targetBgOpacity = restOpacity;
        if (isOpeningCore) {
          const introFadeIn = Math.min(1, elapsed / 0.55);
          targetBgOpacity = (isDark ? 0.9 : 0.84) * (1 - Math.pow(1 - introFadeIn, 3));
        } else {
          const emState = emergenceStateRefHolder.current?.current;
          if (emState && emState.active && emState.progress < 1) {
            const p = Math.max(0, Math.min(1, emState.progress));
            let dimFactor = 0;
            if (p < 0.14) {
              dimFactor = 1 - Math.pow(1 - p / 0.14, 3);
            } else if (p < 0.7) {
              dimFactor = 1;
            } else {
              const outT = (p - 0.7) / 0.3;
              dimFactor = 1 - outT * outT * (3 - 2 * outT);
            }
            const peakOpacity = isDark ? 0.16 : 0.2;
            targetBgOpacity = restOpacity - dimFactor * (restOpacity - peakOpacity);
          }
        }
        const currOpacity = parseFloat(container.style.opacity || String(restOpacity));
        const smoothedOpacity = THREE.MathUtils.damp(
          Number.isFinite(currOpacity) ? currOpacity : restOpacity,
          targetBgOpacity,
          isOpeningCore ? 5.2 : 4.2,
          dt
        );
        container.style.opacity = smoothedOpacity.toFixed(3);

        // Project central tesseract core world position to CSS screen coordinates (zero allocations)
        const screenTarget = coreScreenRefHolder.current?.current;
        if (screenTarget) {
          camera.updateMatrixWorld();
          _coreWorldPos.copy(centerGroup.position);
          _coreNdc.copy(_coreWorldPos).project(camera);
          screenTarget.x = (_coreNdc.x * 0.5 + 0.5) * window.innerWidth;
          screenTarget.y = (-_coreNdc.y * 0.5 + 0.5) * window.innerHeight;
          screenTarget.ready = true;
        }

        // Animate subtle breathing beacon caps on instanced monolith pylons
        for (let i = 0; i < PYLON_COUNT; i++) {
          const ang = pylonAngles[i];
          const rad = pylonRadii[i];
          const h = pylonHeights[i];
          const hover = 0.08 + Math.sin(elapsed * 1.6 + i * 0.45) * 0.05;
          _dummy.position.set(
            Math.cos(ang) * rad,
            FLOOR_Y + h + hover,
            Math.sin(ang) * rad - 2.5
          );
          _dummy.rotation.set(0, elapsed * 0.4 + i, 0);
          _dummy.scale.setScalar(1 + Math.sin(elapsed * 2.2 + i) * 0.1);
          _dummy.updateMatrix();
          capMesh.setMatrixAt(i, _dummy.matrix);
        }
        capMesh.instanceMatrix.needsUpdate = true;

        // Animate 180 instanced crystal shards orbiting in 3D space
        for (let i = 0; i < SHARD_COUNT; i++) {
          const s = shardOrbits[i];
          const a = elapsed * s.speed + s.phase;
          const x = Math.cos(a) * s.radius;
          const z = Math.sin(a) * s.radius - 2.5;
          const y = s.height + Math.sin(elapsed * s.bobSpeed + s.phase) * 0.45 + Math.cos(a) * s.tilt * 2.0;
          _dummy.position.set(x, y, z);
          _dummy.rotation.set(
            elapsed * s.rotSpeedX + s.phase,
            elapsed * s.rotSpeedY,
            s.phase * 0.5
          );
          _dummy.scale.setScalar(s.scale);
          _dummy.updateMatrix();
          shardMesh.setMatrixAt(i, _dummy.matrix);
        }
        shardMesh.instanceMatrix.needsUpdate = true;

        // Animate 6 drifting & rotating 4D wireframe tesseracts (2 InstancedMesh draw calls)
        tesseractField.update(elapsed, isDark);

        // Animate clean symmetrical volumetric light pillars, breathing emissive bloom & sky shaders
        const beamPulse = Math.max(pulseEase * 0.85, isOpeningCore ? 0.55 + Math.sin(elapsed * 2.4) * 0.2 : 0);
        const breathe = 0.5 + 0.5 * Math.sin(elapsed * 1.45);
        beamGroup.rotation.y = elapsed * 0.12;
        const beamScaleXZ = 1 + breathe * 0.06 + pulseEase * 0.14;
        beam1.scale.set(beamScaleXZ, 1 + breathe * 0.03, beamScaleXZ);
        beam2.scale.set(1 + pulseEase * 0.22, 1, 1 + pulseEase * 0.22);
        beam3.scale.set(1 + (1 - breathe) * 0.05, 1, 1 + (1 - breathe) * 0.05);

        skyMat.uniforms.uTime.value = elapsed;
        poolMat.uniforms.uTime.value = elapsed;
        beamMat1.uniforms.uTime.value = elapsed;
        beamMat1.uniforms.uPulse.value = beamPulse;
        beamMat1.uniforms.uOpacity.value = (isDark ? 0.085 : 0.024) * (0.9 + breathe * 0.22 + pulseEase * 0.55);
        beamMat2.uniforms.uTime.value = elapsed + 2.4;
        beamMat2.uniforms.uPulse.value = beamPulse * 1.1;
        beamMat2.uniforms.uOpacity.value = (isDark ? 0.068 : 0.018) * (0.88 + breathe * 0.24 + pulseEase * 0.65);
        beamMat3.uniforms.uTime.value = elapsed + 5.1;
        beamMat3.uniforms.uPulse.value = beamPulse * 0.85;
        beamMat3.uniforms.uOpacity.value = (isDark ? 0.042 : 0.014) * (0.85 + (1 - breathe) * 0.28 + pulseEase * 0.45);

        if (bloomPass) {
          const baseStrength = isDark ? 0.3 : 0.12;
          const targetStrength = baseStrength + breathe * (isDark ? 0.06 : 0.02) + pulseEase * (isDark ? 0.22 : 0.08) + (isOpeningCore ? 0.06 : 0);
          bloomPass.strength = THREE.MathUtils.damp(bloomPass.strength, targetStrength, 4.5, dt);
          const baseRadius = isDark ? 0.38 : 0.28;
          bloomPass.radius = THREE.MathUtils.damp(bloomPass.radius, baseRadius + pulseEase * 0.14 + breathe * 0.04, 4.2, dt);
        }

        // Gentle drift for volumetric dust motes
        dustPoints.rotation.y = elapsed * 0.032;
        dustPoints.position.y = Math.sin(elapsed * 0.24) * 0.2;

        if (composer && !isSoftwareGl) {
          composer.render();
        } else {
          renderer.render(scene, camera);
        }
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      hooksRef.current = null;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (reflector) {
        reflector.getRenderTarget().dispose();
        reflector.geometry.dispose();
        (reflector.material as THREE.Material).dispose();
      }
      composer?.dispose();
      disposables.forEach((d) => d.dispose());
      envTarget.dispose();
      renderer.dispose();
    };
  }, [motionPaused]);

  if (motionPaused || webglFallback) {
    return <AmbientFieldCanvas theme={theme} motionPaused={motionPaused} />;
  }

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-0 pointer-events-none select-none overflow-hidden transition-colors duration-300 ${
        theme === 'dark' ? 'bg-[#060914]' : 'bg-[#f5f2eb]'
      }`}
    >
      <div
        ref={mountRef}
        style={{ opacity: introPhase === 'core' ? 0 : theme === 'dark' ? 0.24 : 0.28 }}
        className="absolute inset-0 w-full h-full will-change-[opacity]"
      />
    </div>
  );
}
