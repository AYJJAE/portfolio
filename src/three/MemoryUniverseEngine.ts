import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { MEMORY_PHOTOGRAPHS, type MemoryPhotograph } from '../config/aboutMemories';
import {
  CinematicPostShader,
  LENSING_HALO_FRAGMENT_SHADER,
  LENSING_HALO_VERTEX_SHADER,
  PORTAL_VORTEX_FRAGMENT_SHADER,
  PORTAL_VORTEX_VERTEX_SHADER,
  WORMHOLE_FRAGMENT_SHADER,
  WORMHOLE_VERTEX_SHADER,
} from './shaders';

// ============================================================================
// WARM NOSTALGIC MEMORY UNIVERSE SHADERS (ATMOSPHERIC HAZE & OPTICAL BOKEH)
// ============================================================================
const MEMORY_SKY_VERTEX = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const MEMORY_SKY_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform vec2 uMouse;
varying vec3 vWorldDir;

float gyroid(vec3 p) {
  return dot(sin(p), cos(p.yzx));
}

float warmFbm(vec3 p) {
  float v = 0.0;
  float a = 0.52;
  v += a * gyroid(p); p = p * 2.02 + vec3(1.4, -1.1, 0.8); a *= 0.5;
  v += a * gyroid(p); p = p * 2.06 + vec3(-0.9, 1.3, -1.0); a *= 0.5;
  v += a * gyroid(p);
  return v * 0.46;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  vec3 q = dir * 2.2 + vec3(uMouse.x * 0.04, uMouse.y * 0.03, uProgress * 0.65 + uTime * 0.011);
  float n1 = warmFbm(q);
  float n2 = warmFbm(q * 1.6 + vec3(n1 * 1.2, -n1 * 0.8, uTime * 0.008));

  // Warm midnight plum-obsidian photographic darkroom base
  vec3 base = vec3(0.035, 0.022, 0.028);
  vec3 amber = vec3(0.56, 0.27, 0.08);
  vec3 roseGold = vec3(0.42, 0.17, 0.22);
  vec3 softIndigo = vec3(0.11, 0.09, 0.22);

  float horizon = exp(-pow(abs(dir.y * 0.85 - 0.05), 1.6) * 3.4);
  vec3 col = base;
  col += softIndigo * smoothstep(-0.25, 0.6, n1) * 0.52;
  col += amber * smoothstep(-0.1, 0.72, n2) * horizon * 0.48;
  col += roseGold * smoothstep(0.05, 0.78, n1 + n2 * 0.5) * 0.34;

  // Gentle cool cyan hint as we approach the Return Portal at the end of the corridor
  col += vec3(0.04, 0.22, 0.34) * smoothstep(0.75, 1.0, uProgress) * horizon * 0.45;

  gl_FragColor = vec4(col, 1.0);
}
`;

const BOKEH_VERTEX = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute vec3 aColor;

uniform float uTime;
uniform float uPixelRatio;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vColor = aColor;
  vec3 pos = position;
  pos.y += sin(uTime * 0.35 + aPhase) * 0.32;
  pos.x += cos(uTime * 0.28 + aPhase * 1.3) * 0.22;

  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  float dist = max(1.0, -mvPos.z);

  float breathe = 0.68 + 0.32 * sin(uTime * 1.15 + aPhase * 4.0);
  vAlpha = breathe * smoothstep(135.0, 14.0, dist) * smoothstep(2.0, 7.5, dist);

  gl_PointSize = clamp(aSize * uPixelRatio * (165.0 / dist), 1.5, 34.0);
  gl_Position = projectionMatrix * mvPos;
}
`;

const BOKEH_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float r = length(uv);
  if (r > 0.5) discard;

  // Realistic optical circular fairy-light bokeh (soft disc + delicate bright rim)
  float disc = 1.0 - smoothstep(0.28, 0.5, r);
  float rim = exp(-pow((r - 0.36) * 14.0, 2.0)) * 0.45;
  float core = exp(-r * r * 14.0) * 0.6;

  float intensity = disc * 0.55 + rim + core;
  gl_FragColor = vec4(vColor * intensity * 1.15, intensity * vAlpha * 0.65);
}
`;

export interface MemoryEngineCallbacks {
  onPhotoHoverChange?: (photo: MemoryPhotograph | null) => void;
  onPhotoSelect?: (photo: MemoryPhotograph) => void;
  onReturnPortalHoverChange?: (hovered: boolean) => void;
  onReturnPortalClick?: () => void;
  onReturnPortalProjected?: (x: number, y: number, visible: boolean) => void;
}

interface FloatingPhotoFrame {
  def: MemoryPhotograph;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  borderMat: THREE.MeshBasicMaterial;
  haloMat: THREE.MeshBasicMaterial;
  basePos: THREE.Vector3;
  baseScale: number;
  hoverCurrent: number;
}

interface ActiveReverseWarp {
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  portalPos: THREE.Vector3;
  dir: THREE.Vector3;
  startFov: number;
  midpointFired: boolean;
  onMidpoint: () => void;
  onComplete: () => void;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function easeInCubic(t: number): number {
  return t * t * t;
}

function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

function easeInOutQuart(t: number): number {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);

/**
 * Real-time 120Hz 3D Memory Universe WebGL Engine for Phase 02 (About Me).
 * Warm nostalgic darkroom-amber atmosphere, floating optical bokeh fairy lights,
 * interactive 3D photographic frames of Aarya's real photos, spatial timeline
 * constellation threads, and an integrated 3D Reverse Return Portal.
 */
export class MemoryUniverseEngine {
  private container: HTMLElement;
  private callbacks: MemoryEngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private cinematicPass: ShaderPass;

  private rafId: number | null = null;
  private startTimeMs = performance.now();
  private lastFrameMs = performance.now();
  private disposed = false;
  private isPaused = false;
  private frameCounter = 0;

  private emaFrameMs = 8.33;
  private currentDpr: number;
  private maxDpr: number;
  private minDpr = 0.75;
  private highLoadFrames = 0;
  private lowLoadFrames = 0;
  private isCoarsePointer: boolean;
  private baseFov = 54;
  private viewportW = 1280;
  private viewportH = 720;

  // Scroll & damped quaternion pointer state
  private progressTarget = 0;
  private progressCurrent = 0;
  private pointerTarget = new THREE.Vector2(0, 0);
  private pointerSmooth = new THREE.Vector2(0, 0);
  private pointerNdc = new THREE.Vector2(99, 99);
  private pointerActive = false;
  private pointerDirty = false;
  private hoverStabilize = 0;

  // Touch state
  private activeTouchId: number | null = null;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchMaxDist = 0;

  // Raycast state
  private raycaster = new THREE.Raycaster();
  private hitMeshes: THREE.Mesh[] = [];
  private hoveredPhotoId: string | null = null;
  private hoveredReturnPortal = false;

  // Scene objects
  private cameraSpline: THREE.CatmullRomCurve3;
  private skyMesh!: THREE.Mesh;
  private skyUniforms!: {
    uTime: { value: number };
    uProgress: { value: number };
    uMouse: { value: THREE.Vector2 };
  };
  private bokehUniforms!: { uTime: { value: number }; uPixelRatio: { value: number } };
  private photoFrames: FloatingPhotoFrame[] = [];
  private timelineOrbs: THREE.Mesh[] = [];

  // Return Portal at end of Memory Universe
  private returnPortalGroup!: THREE.Group;
  private returnPortalHit!: THREE.Mesh;
  private returnVortexUniforms!: {
    uTime: { value: number };
    uHover: { value: number };
    uActiveWarp: { value: number };
    uSeed: { value: number };
    uIsFuture: { value: number };
    uColorA: { value: THREE.Color };
    uColorB: { value: THREE.Color };
    uCoreColor: { value: THREE.Color };
  };
  private returnLensingUniforms!: { uTime: { value: number }; uColor: { value: THREE.Color } };
  private returnRings: { obj: THREE.Object3D; speed: [number, number, number] }[] = [];
  private returnHoverCurrent = 0;

  // Reverse Hyperspace Wormhole Rig
  private wormholeRig!: THREE.Group;
  private wormholeUniforms!: {
    uTime: { value: number };
    uWarpProgress: { value: number };
    uWarpIntensity: { value: number };
    uColorA: { value: THREE.Color };
    uColorB: { value: THREE.Color };
  };
  private tunnelRings: THREE.Mesh[] = [];
  private starStreaks!: THREE.LineSegments;
  private starStreakPositions!: Float32Array;
  private starStreakSpeeds!: Float32Array;
  private starStreakMat!: THREE.LineBasicMaterial;
  private activeWarp: ActiveReverseWarp | null = null;

  // Scratch objects
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();
  private tmpProj = new THREE.Vector3();
  private tmpCamDir = new THREE.Vector3();
  private tmpToPortal = new THREE.Vector3();
  private tmpMat4 = new THREE.Matrix4();
  private tmpBaseQuat = new THREE.Quaternion();
  private tmpTargetQuat = new THREE.Quaternion();
  private tmpYawQuat = new THREE.Quaternion();
  private tmpPitchQuat = new THREE.Quaternion();
  private tmpRollQuat = new THREE.Quaternion();

  constructor(container: HTMLElement, callbacks: MemoryEngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isCoarsePointer =
      window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.viewportW = width;
    this.viewportH = height;

    const deviceDpr = window.devicePixelRatio || 1;
    this.maxDpr = Math.min(deviceDpr, this.isCoarsePointer ? 1.5 : 1.75);
    this.currentDpr = Math.min(deviceDpr, this.isCoarsePointer ? 1.25 : 1.5);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c070a');
    this.scene.fog = new THREE.FogExp2('#0c070a', 0.0085);

    this.baseFov = this.computeResponsiveFov(width, height);
    this.camera = new THREE.PerspectiveCamera(this.baseFov, width / height, 0.1, 420);
    this.scene.add(this.camera);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5))),
      this.isCoarsePointer ? 0.36 : 0.5,
      0.65,
      0.32
    );
    this.composer.addPass(this.bloomPass);
    this.cinematicPass = new ShaderPass(CinematicPostShader);
    this.cinematicPass.uniforms.uVignette.value = 0.42;
    this.composer.addPass(this.cinematicPass);

    // 5-Chapter Nostalgic Spline: Intro -> Story I (Photo 1) -> Story II (Photo 2) -> Spatial Timeline -> Return Portal
    this.cameraSpline = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.6, 4.0),    // Chapter I: Intro
      new THREE.Vector3(0.45, 0.45, -10.5),// Chapter II: Who I Am + Night Portrait (-19)
      new THREE.Vector3(-0.55, 0.35, -30.5),// Chapter III: Beyond Academics + Formal Portrait (-39)
      new THREE.Vector3(0.3, 0.55, -51.5), // Chapter IV: Spatial Timeline Constellation (-58..-72)
      new THREE.Vector3(0.0, 0.3, -76.5),  // Chapter V: Return Portal (-90)
    ]);

    this.setupLighting();
    this.buildMemorySky();
    this.buildWarmBokehConstellation();
    this.buildFloatingPhotographs();
    this.buildTimelineConstellation();
    this.buildReturnPortal();
    this.buildReverseWormholeRig();

    this.applyResponsiveLayout(width, height);
    this.snapCamera(0);

    // Precompile shaders including reverse wormhole before frame 1
    this.wormholeRig.visible = true;
    this.renderer.compile(this.scene, this.camera);
    this.wormholeRig.visible = false;

    this.bindEvents();
    this.start();
  }

  private computeResponsiveFov(width: number, height: number): number {
    const aspect = width / Math.max(1, height);
    if (aspect < 0.72) return 68;
    if (aspect < 1.05) return 61;
    return 54;
  }

  private applyResponsiveLayout(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    const isPortrait = aspect < 0.78;
    // On portrait phones, float 3D photograph frames cleanly in the upper half ABOVE the story card!
    const xCompress = isPortrait ? 0.08 : THREE.MathUtils.clamp(aspect * 0.72, 0.45, 1.0);
    const yLift = isPortrait ? 1.55 : 0;
    const scaleFactor = isPortrait ? 0.64 : aspect < 1.05 ? 0.86 : 1.0;

    for (let i = 0; i < this.photoFrames.length; i++) {
      const f = this.photoFrames[i];
      f.basePos.set(
        f.def.worldPosition[0] * xCompress,
        f.def.worldPosition[1] + yLift,
        f.def.worldPosition[2]
      );
      f.baseScale = scaleFactor;
      f.group.position.x = f.basePos.x;
      f.group.position.z = f.basePos.z;
      f.group.rotation.y = isPortrait ? 0 : f.def.worldRotation[1];
    }
  }

  private setupLighting(): void {
    this.scene.add(new THREE.AmbientLight('#ffe4c4', 0.7));
    const warmKey = new THREE.DirectionalLight('#ffd28a', 1.4);
    warmKey.position.set(12, 10, 14);
    this.scene.add(warmKey);

    const roseRim = new THREE.DirectionalLight('#f4a28c', 0.85);
    roseRim.position.set(-14, -6, -30);
    this.scene.add(roseRim);
  }

  private buildMemorySky(): void {
    this.skyUniforms = {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: MEMORY_SKY_VERTEX,
      fragmentShader: MEMORY_SKY_FRAGMENT,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(260, 28, 20), mat);
    this.skyMesh.frustumCulled = false;
    this.scene.add(this.skyMesh);
  }

  private buildWarmBokehConstellation(): void {
    const count = this.isCoarsePointer ? 1300 : 2600;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    const palette = [
      new THREE.Color('#fde68a'), // Warm fairy-light gold
      new THREE.Color('#fbbf24'), // Amber
      new THREE.Color('#fda4af'), // Soft nostalgic rose
      new THREE.Color('#fffbeb'), // Warm ivory starlight
      new THREE.Color('#fed7aa'), // Candle peach
    ];

    for (let i = 0; i < count; i++) {
      const r = 4.5 + Math.pow(Math.random(), 0.72) * 34;
      const theta = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.sin(theta) * r * 0.68;
      positions[i * 3 + 2] = 14 - Math.random() * 124;

      const c = palette[Math.floor(Math.random() * palette.length)];
      const lum = 0.65 + Math.random() * 0.35;
      colors[i * 3] = c.r * lum;
      colors[i * 3 + 1] = c.g * lum;
      colors[i * 3 + 2] = c.b * lum;

      sizes[i] = Math.random() < 0.14 ? 3.2 + Math.random() * 3.8 : 0.9 + Math.random() * 1.8;
      phases[i] = Math.random() * 6.2831;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.bokehUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: this.currentDpr },
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: BOKEH_VERTEX,
      fragmentShader: BOKEH_FRAGMENT,
      uniforms: this.bokehUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.scene.add(new THREE.Points(geo, mat));
  }

  /**
   * Builds floating 3D gallery frames for Aarya's real personal photographs.
   */
  private buildFloatingPhotographs(): void {
    const loader = new THREE.TextureLoader();

    MEMORY_PHOTOGRAPHS.forEach((def) => {
      const group = new THREE.Group();
      group.position.set(...def.worldPosition);
      group.rotation.set(...def.worldRotation);

      const h = 3.55;
      const w = h * def.aspect;

      const tex = loader.load(def.imageUrl);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

      // Warm backlit aura behind the frame
      const haloMat = new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(w + 1.25, h + 1.25), haloMat);
      halo.position.z = -0.14;
      group.add(halo);

      // Sleek dark obsidian gallery backing
      const back = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.08),
        new THREE.MeshStandardMaterial({
          color: '#1a110e',
          metalness: 0.65,
          roughness: 0.35,
        })
      );
      back.position.z = -0.05;
      group.add(back);

      // Fine brushed-gold metallic perimeter border
      const borderMat = new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.55,
      });
      const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.22, h + 0.22, 0.1));
      const borderLines = new THREE.LineSegments(borderGeo, borderMat);
      borderLines.position.z = -0.03;
      group.add(borderLines);

      // Actual high-resolution photograph surface
      const photoMat = new THREE.MeshBasicMaterial({
        map: tex,
      });
      const photoMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), photoMat);
      photoMesh.position.z = 0.01;
      group.add(photoMesh);

      // Forgiving raycast hit plane
      const hitMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w + 0.6, h + 0.6),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.z = 0.05;
      hitMesh.userData.photoId = def.id;
      group.add(hitMesh);

      this.scene.add(group);
      this.hitMeshes.push(hitMesh);
      this.photoFrames.push({
        def,
        group,
        hitMesh,
        borderMat,
        haloMat,
        basePos: new THREE.Vector3(...def.worldPosition),
        baseScale: 1,
        hoverCurrent: 0,
      });
    });
  }

  /**
   * Golden constellation filament threads & chapter memory orbs connecting
   * Aarya's photographs through the 3 chronological chapters to the Return Portal.
   */
  private buildTimelineConstellation(): void {
    const timelinePoints = [
      new THREE.Vector3(3.2, 0.45, -19),   // Photo 1
      new THREE.Vector3(-3.3, 0.35, -39),  // Photo 2
      new THREE.Vector3(-2.6, 1.35, -58),  // Cambridge GCSE
      new THREE.Vector3(2.8, 0.2, -65),    // Thakur Polytechnic
      new THREE.Vector3(-2.2, 0.95, -72),  // VCET VLSI
      new THREE.Vector3(0.0, 0.3, -90),    // Return Portal
    ];

    const curve = new THREE.CatmullRomCurve3(timelinePoints);
    const sampled = curve.getPoints(120);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(sampled);
    const lineMat = new THREE.LineBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
    });
    this.scene.add(new THREE.Line(lineGeo, lineMat));

    // Luminous memory orbs at the 3 education milestones
    const orbGeo = new THREE.SphereGeometry(0.32, 20, 20);
    const ringGeo = new THREE.TorusGeometry(0.62, 0.02, 10, 48);
    const orbColors = ['#fda4af', '#fbbf24', '#38bdf8'];

    for (let i = 0; i < 3; i++) {
      const pt = timelinePoints[2 + i];
      const col = new THREE.Color(orbColors[i]);
      const orb = new THREE.Mesh(
        orbGeo,
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.85,
        })
      );
      orb.position.copy(pt);

      const haloRing = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
        })
      );
      orb.add(haloRing);

      this.scene.add(orb);
      this.timelineOrbs.push(orb);
    }
  }

  /**
   * Visually integrated 3D Return Portal at the end of the Memory Universe (z = -90)
   * blending warm golden memory energy back into Multiverse cyan.
   */
  private buildReturnPortal(): void {
    this.returnPortalGroup = new THREE.Group();
    this.returnPortalGroup.position.set(0, 0.3, -90);

    this.returnVortexUniforms = {
      uTime: { value: 0 },
      uHover: { value: 0 },
      uActiveWarp: { value: 0 },
      uSeed: { value: 3.14 },
      uIsFuture: { value: 0 },
      uColorA: { value: new THREE.Color('#22d3ee') },
      uColorB: { value: new THREE.Color('#fbbf24') },
      uCoreColor: { value: new THREE.Color('#04111f') },
    };

    const vortex = new THREE.Mesh(
      new THREE.CircleGeometry(2.5, 56),
      new THREE.ShaderMaterial({
        vertexShader: PORTAL_VORTEX_VERTEX_SHADER,
        fragmentShader: PORTAL_VORTEX_FRAGMENT_SHADER,
        uniforms: this.returnVortexUniforms,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.returnPortalGroup.add(vortex);

    const backing = new THREE.Mesh(
      new THREE.CircleGeometry(2.2, 48),
      new THREE.MeshBasicMaterial({
        color: '#040a16',
        transparent: true,
        opacity: 0.78,
      })
    );
    backing.position.z = -0.05;
    this.returnPortalGroup.add(backing);

    this.returnLensingUniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#fbbf24') },
    };
    const lens = new THREE.Mesh(
      new THREE.TorusGeometry(2.58, 0.16, 18, 72),
      new THREE.ShaderMaterial({
        vertexShader: LENSING_HALO_VERTEX_SHADER,
        fragmentShader: LENSING_HALO_FRAGMENT_SHADER,
        uniforms: this.returnLensingUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.returnPortalGroup.add(lens);

    const goldMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 1.45,
      metalness: 0.8,
      roughness: 0.2,
    });
    const cyanMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#06b6d4',
      emissiveIntensity: 1.4,
      metalness: 0.8,
      roughness: 0.2,
    });

    const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.048, 12, 84), goldMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.036, 12, 84), cyanMat);
    r2.rotation.x = 0.35;
    const r3 = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.025, 10, 72), goldMat);
    r3.rotation.y = -0.35;

    this.returnPortalGroup.add(r1, r2, r3);
    this.returnRings.push(
      { obj: r1, speed: [0, 0, -0.36] },
      { obj: r2, speed: [0.24, -0.32, 0.44] },
      { obj: r3, speed: [-0.18, 0.28, -0.32] }
    );

    this.returnPortalHit = new THREE.Mesh(
      new THREE.SphereGeometry(3.5, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.returnPortalHit.userData.isReturnPortal = true;
    this.returnPortalGroup.add(this.returnPortalHit);
    this.hitMeshes.push(this.returnPortalHit);

    this.scene.add(this.returnPortalGroup);
  }

  private buildReverseWormholeRig(): void {
    this.wormholeRig = new THREE.Group();
    this.wormholeRig.visible = false;

    this.wormholeUniforms = {
      uTime: { value: 0 },
      uWarpProgress: { value: 0 },
      uWarpIntensity: { value: 0 },
      uColorA: { value: new THREE.Color('#fbbf24') },
      uColorB: { value: new THREE.Color('#22d3ee') },
    };

    const tunnelGeo = new THREE.CylinderGeometry(4.3, 1.2, 86, 36, 40, true);
    tunnelGeo.rotateX(Math.PI / 2);
    tunnelGeo.translate(0, 0, -40);
    const tunnelMat = new THREE.ShaderMaterial({
      vertexShader: WORMHOLE_VERTEX_SHADER,
      fragmentShader: WORMHOLE_FRAGMENT_SHADER,
      uniforms: this.wormholeUniforms,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.wormholeRig.add(new THREE.Mesh(tunnelGeo, tunnelMat));

    const ringGeo = new THREE.TorusGeometry(3.3, 0.045, 6, 8);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#fbbf24' : '#22d3ee',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.position.z = -4 - i * 5.6;
      ring.rotation.z = i * 0.4;
      this.wormholeRig.add(ring);
      this.tunnelRings.push(ring);
    }

    const count = this.isCoarsePointer ? 650 : 1200;
    this.starStreakPositions = new Float32Array(count * 6);
    this.starStreakSpeeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.75 + Math.random() * 4.0;
      const z = -Math.random() * 82;
      const len = 1.8 + Math.random() * 4.2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      this.starStreakPositions[i * 6] = x;
      this.starStreakPositions[i * 6 + 1] = y;
      this.starStreakPositions[i * 6 + 2] = z;
      this.starStreakPositions[i * 6 + 3] = x;
      this.starStreakPositions[i * 6 + 4] = y;
      this.starStreakPositions[i * 6 + 5] = z + len;
      this.starStreakSpeeds[i] = 44 + Math.random() * 58;
    }

    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(this.starStreakPositions, 3));
    this.starStreakMat = new THREE.LineBasicMaterial({
      color: '#fef3c7',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starStreaks = new THREE.LineSegments(sGeo, this.starStreakMat);
    this.wormholeRig.add(this.starStreaks);

    this.camera.add(this.wormholeRig);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('orientationchange', this.handleResize, { passive: true });
    window.visualViewport?.addEventListener('resize', this.handleResize, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibility);

    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', this.handlePointerReset, { passive: true });
    document.addEventListener('pointerleave', this.handlePointerReset, { passive: true });
    window.addEventListener('blur', this.handlePointerReset);
  }

  private handleVisibility = (): void => {
    this.isPaused = document.hidden;
    if (!this.isPaused && !this.rafId && !this.disposed) {
      this.lastFrameMs = performance.now();
      this.start();
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width < 2 || height < 2) return;

    this.viewportW = width;
    this.viewportH = height;
    this.baseFov = this.computeResponsiveFov(width, height);
    this.camera.aspect = width / height;
    if (!this.activeWarp) this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.currentDpr);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(
      Math.max(2, Math.floor(width * 0.5)),
      Math.max(2, Math.floor(height * 0.5))
    );
    this.bokehUniforms.uPixelRatio.value = this.currentDpr;
    this.applyResponsiveLayout(width, height);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.activeWarp) return;
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      if (this.activeTouchId !== null) return;
      this.activeTouchId = e.pointerId;
      this.touchStartX = e.clientX;
      this.touchStartY = e.clientY;
      this.touchMaxDist = 0;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.activeWarp) return;
    if (e.pointerType === 'mouse') {
      const nx = THREE.MathUtils.clamp((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
      const ny = THREE.MathUtils.clamp(-(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1, -1, 1);
      this.pointerTarget.set(nx, ny);
      this.pointerNdc.set(nx, ny);
      this.pointerActive = true;
      this.pointerDirty = true;
    } else if (e.pointerId === this.activeTouchId) {
      const dx = e.clientX - this.touchStartX;
      const dy = e.clientY - this.touchStartY;
      const dist = Math.hypot(dx, dy);
      if (dist > this.touchMaxDist) this.touchMaxDist = dist;
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        this.pointerTarget.set(THREE.MathUtils.clamp(dx / 200, -0.8, 0.8), 0);
        this.pointerActive = true;
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.activeWarp) return;

    if (e.pointerType === 'mouse' && e.target === this.renderer.domElement) {
      if (this.hoveredReturnPortal) {
        this.callbacks.onReturnPortalClick?.();
        return;
      }
      if (this.hoveredPhotoId) {
        const photo = MEMORY_PHOTOGRAPHS.find((p) => p.id === this.hoveredPhotoId);
        if (photo) this.callbacks.onPhotoSelect?.(photo);
      }
      return;
    }

    if (e.pointerId === this.activeTouchId) {
      const wasTap = this.touchMaxDist < 12 && e.target === this.renderer.domElement;
      this.activeTouchId = null;
      this.pointerTarget.set(0, 0);
      this.pointerActive = false;

      if (wasTap) {
        const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        const ny = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;
        this.pointerNdc.set(nx, ny);
        this.raycaster.setFromCamera(this.pointerNdc, this.camera);
        const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
        if (hits.length > 0 && hits[0].distance < 48) {
          const ud = hits[0].object.userData;
          if (ud.isReturnPortal) {
            this.callbacks.onReturnPortalClick?.();
          } else if (ud.photoId) {
            const photo = MEMORY_PHOTOGRAPHS.find((p) => p.id === ud.photoId);
            if (photo) this.callbacks.onPhotoSelect?.(photo);
          }
        }
      }
    }
  };

  private handlePointerReset = (): void => {
    this.activeTouchId = null;
    this.pointerTarget.set(0, 0);
    this.pointerActive = false;
    this.pointerNdc.set(99, 99);
    this.pointerDirty = false;
    if (this.hoveredPhotoId !== null) {
      this.hoveredPhotoId = null;
      this.callbacks.onPhotoHoverChange?.(null);
    }
    if (this.hoveredReturnPortal) {
      this.hoveredReturnPortal = false;
      this.callbacks.onReturnPortalHoverChange?.(false);
    }
    this.renderer.domElement.style.cursor = 'default';
  };

  public setProgress(progress: number): void {
    this.progressTarget = THREE.MathUtils.clamp(progress, 0, 1);
  }

  /**
   * Executes the cinematic Reverse Hyperspace Warp through the Return Portal
   * back into the Multiverse Hub.
   */
  public triggerReturnWarp(onMidpoint: () => void, onComplete: () => void): boolean {
    if (this.activeWarp) return false;

    const startPos = this.camera.position.clone();
    const portalPos = this.returnPortalGroup.position.clone();
    const dir = portalPos.clone().sub(startPos).normalize();

    this.wormholeRig.visible = true;
    this.renderer.domElement.style.cursor = 'default';

    this.activeWarp = {
      elapsed: 0,
      duration: 1.72,
      startPos,
      portalPos,
      dir,
      startFov: this.camera.fov,
      midpointFired: false,
      onMidpoint,
      onComplete,
    };
    return true;
  }

  private snapCamera(progress: number): void {
    const t = THREE.MathUtils.clamp(progress, 0.0001, 0.999);
    const lookT = Math.min(0.9999, t + 0.08);
    this.cameraSpline.getPointAt(t, this.tmpPos);
    this.cameraSpline.getPointAt(lookT, this.tmpLook);
    this.camera.position.copy(this.tmpPos);
    this.tmpMat4.lookAt(this.tmpPos, this.tmpLook, WORLD_UP);
    this.camera.quaternion.setFromRotationMatrix(this.tmpMat4);
    this.skyMesh.position.copy(this.camera.position);
  }

  private updateCamera(elapsed: number, dt: number): void {
    this.progressCurrent = damp(this.progressCurrent, this.progressTarget, 6.2, dt);

    const pLambda = this.pointerActive ? 5.2 : 3.0;
    this.pointerSmooth.x = damp(this.pointerSmooth.x, this.pointerTarget.x, pLambda, dt);
    this.pointerSmooth.y = damp(this.pointerSmooth.y, this.pointerTarget.y, pLambda, dt);

    const wantsStab = this.hoveredPhotoId || this.hoveredReturnPortal ? 1 : 0;
    this.hoverStabilize = damp(this.hoverStabilize, wantsStab, 6.0, dt);
    const sway = 1 - this.hoverStabilize * 0.65;

    const t = THREE.MathUtils.clamp(this.progressCurrent, 0.0001, 0.999);
    const lookT = Math.min(0.9999, t + 0.08);
    this.cameraSpline.getPointAt(t, this.tmpPos);
    this.cameraSpline.getPointAt(lookT, this.tmpLook);

    this.tmpPos.x += this.pointerSmooth.x * 0.65 * sway + Math.sin(elapsed * 0.3) * 0.07;
    this.tmpPos.y += this.pointerSmooth.y * 0.38 * sway + Math.cos(elapsed * 0.24) * 0.06;
    this.camera.position.copy(this.tmpPos);

    this.tmpMat4.lookAt(this.tmpPos, this.tmpLook, WORLD_UP);
    this.tmpBaseQuat.setFromRotationMatrix(this.tmpMat4);

    this.tmpYawQuat.setFromAxisAngle(AXIS_Y, -this.pointerSmooth.x * 0.075 * sway);
    this.tmpPitchQuat.setFromAxisAngle(AXIS_X, this.pointerSmooth.y * 0.048 * sway);
    this.tmpRollQuat.setFromAxisAngle(AXIS_Z, -this.pointerSmooth.x * 0.022 * sway);

    this.tmpTargetQuat
      .copy(this.tmpBaseQuat)
      .multiply(this.tmpYawQuat)
      .multiply(this.tmpPitchQuat)
      .multiply(this.tmpRollQuat);

    this.camera.quaternion.slerp(this.tmpTargetQuat, 1 - Math.exp(-10 * dt));

    this.skyMesh.position.copy(this.camera.position);
    this.skyUniforms.uProgress.value = this.progressCurrent;
    this.skyUniforms.uMouse.value.copy(this.pointerSmooth);
  }

  private updateReverseWarp(dt: number, elapsed: number): void {
    const warp = this.activeWarp;
    if (!warp) return;

    warp.elapsed += dt;
    const t = warp.elapsed;

    const approachU = THREE.MathUtils.clamp(t / 0.56, 0, 1);
    const warpIn = easeInOutQuart(THREE.MathUtils.clamp((t - 0.42) / 0.38, 0, 1));
    const warpOut = 1 - easeOutCubic(THREE.MathUtils.clamp((t - 1.28) / 0.44, 0, 1));
    const intensity = Math.min(warpIn, warpOut);

    const breachPos = warp.portalPos.clone().addScaledVector(warp.dir, 1.5);
    this.camera.position.lerpVectors(warp.startPos, breachPos, easeInCubic(approachU));
    this.tmpMat4.lookAt(this.camera.position, warp.portalPos, WORLD_UP);
    this.tmpBaseQuat.setFromRotationMatrix(this.tmpMat4);
    this.tmpRollQuat.setFromAxisAngle(AXIS_Z, -0.22 * intensity);
    this.tmpBaseQuat.multiply(this.tmpRollQuat);
    this.camera.quaternion.slerp(this.tmpBaseQuat, 1 - Math.exp(-13 * dt));

    this.camera.fov = warp.startFov + intensity * 32;
    this.camera.updateProjectionMatrix();

    let flash = 0;
    if (t >= 1.04 && t <= 1.28) {
      flash = easeInCubic((t - 1.04) / 0.24);
    } else if (t > 1.28) {
      flash = 1 - easeOutCubic(THREE.MathUtils.clamp((t - 1.28) / 0.44, 0, 1));
    }

    if (t >= 1.25 && !warp.midpointFired) {
      warp.midpointFired = true;
      warp.onMidpoint();
    }

    this.returnVortexUniforms.uActiveWarp.value = Math.min(1, approachU * 1.4);
    this.wormholeUniforms.uTime.value = -elapsed * 1.2; // Reverse space-time flow!
    this.wormholeUniforms.uWarpIntensity.value = intensity;
    this.wormholeUniforms.uWarpProgress.value = intensity;
    this.starStreakMat.opacity = intensity * 0.9;

    const speed = 1 + intensity * 2.2;
    for (let i = 0; i < this.tunnelRings.length; i++) {
      const ring = this.tunnelRings[i];
      (ring.material as THREE.MeshBasicMaterial).opacity = intensity * 0.55;
      ring.position.z -= dt * 38 * speed; // Reverse tunnel rings pulling outward!
      ring.rotation.z -= dt * (i % 2 === 0 ? 1.6 : -1.6) * speed;
      if (ring.position.z < -82) ring.position.z += 14 * 5.6;
    }

    const arr = this.starStreakPositions;
    for (let i = 0; i < this.starStreakSpeeds.length; i++) {
      const step = this.starStreakSpeeds[i] * dt * speed;
      arr[i * 6 + 2] -= step;
      arr[i * 6 + 5] -= step;
      if (arr[i * 6 + 2] < -82) {
        const len = 2.0 + Math.random() * 4.2;
        const z = 2 + Math.random() * 6;
        arr[i * 6 + 2] = z;
        arr[i * 6 + 5] = z + len;
      }
    }
    this.starStreaks.geometry.attributes.position.needsUpdate = true;

    this.bloomPass.strength = 0.52 + intensity * 0.9;
    this.cinematicPass.uniforms.uChromatic.value = 0.001 + intensity * 0.013;
    this.cinematicPass.uniforms.uWarpFlash.value = flash;
    this.skyMesh.position.copy(this.camera.position);

    if (t >= warp.duration) {
      const done = warp.onComplete;
      this.activeWarp = null;
      done();
    }
  }

  private updateRaycasting(): void {
    if (this.activeWarp || this.isCoarsePointer) return;
    const isMoving = Math.abs(this.progressTarget - this.progressCurrent) > 0.0005;
    if (!this.pointerDirty && !(isMoving && this.frameCounter % 3 === 0)) return;
    this.pointerDirty = false;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);

    let nextPhotoId: string | null = null;
    let nextReturnHover = false;

    if (hits.length > 0 && hits[0].distance < 48) {
      const ud = hits[0].object.userData;
      if (ud.isReturnPortal) {
        nextReturnHover = true;
      } else if (ud.photoId) {
        nextPhotoId = ud.photoId as string;
      }
    }

    if (nextPhotoId !== this.hoveredPhotoId) {
      this.hoveredPhotoId = nextPhotoId;
      const found = nextPhotoId
        ? MEMORY_PHOTOGRAPHS.find((p) => p.id === nextPhotoId) || null
        : null;
      this.callbacks.onPhotoHoverChange?.(found);
    }

    if (nextReturnHover !== this.hoveredReturnPortal) {
      this.hoveredReturnPortal = nextReturnHover;
      this.callbacks.onReturnPortalHoverChange?.(nextReturnHover);
    }

    this.renderer.domElement.style.cursor =
      nextPhotoId || nextReturnHover ? 'pointer' : 'default';
  }

  private updateSceneObjects(dt: number, elapsed: number): void {
    // Animate floating 3D photographic frames
    for (let i = 0; i < this.photoFrames.length; i++) {
      const f = this.photoFrames[i];
      const isHovered = f.def.id === this.hoveredPhotoId;
      f.hoverCurrent = damp(f.hoverCurrent, isHovered ? 1 : 0, 8.0, dt);

      f.group.position.y = f.basePos.y + Math.sin(elapsed * 0.8 + i * 2.1) * 0.16 + f.hoverCurrent * 0.12;
      f.group.scale.setScalar(f.baseScale * (1 + f.hoverCurrent * 0.07));
      f.borderMat.opacity = 0.45 + f.hoverCurrent * 0.5;
      f.haloMat.opacity = 0.15 + f.hoverCurrent * 0.25;
    }

    // Animate timeline milestone orbs
    for (let i = 0; i < this.timelineOrbs.length; i++) {
      const orb = this.timelineOrbs[i];
      orb.rotation.y += dt * (0.45 + i * 0.12);
      orb.rotation.x += dt * 0.22;
    }

    // Animate Return Portal & project its bottom rim for label anchor
    this.returnHoverCurrent = damp(this.returnHoverCurrent, this.hoveredReturnPortal ? 1 : 0, 8.0, dt);
    this.returnVortexUniforms.uTime.value = elapsed;
    this.returnVortexUniforms.uHover.value = this.returnHoverCurrent;
    this.returnLensingUniforms.uTime.value = elapsed;

    const spin = 1 + this.returnHoverCurrent * 1.8;
    for (let i = 0; i < this.returnRings.length; i++) {
      const r = this.returnRings[i];
      r.obj.rotation.x += r.speed[0] * dt * spin;
      r.obj.rotation.y += r.speed[1] * dt * spin;
      r.obj.rotation.z += r.speed[2] * dt * spin;
    }

    this.camera.getWorldDirection(this.tmpCamDir);
    this.tmpToPortal.copy(this.returnPortalGroup.position).sub(this.camera.position);
    const dist = this.tmpToPortal.length();
    const dot = this.tmpToPortal.normalize().dot(this.tmpCamDir);
    this.tmpProj
      .set(this.returnPortalGroup.position.x, this.returnPortalGroup.position.y - 3.6, this.returnPortalGroup.position.z)
      .project(this.camera);
    const sx = (this.tmpProj.x * 0.5 + 0.5) * this.viewportW;
    const sy = (-this.tmpProj.y * 0.5 + 0.5) * this.viewportH;
    const vis = !this.activeWarp && dot > 0.35 && dist > 5 && dist < 24 && this.progressCurrent > 0.8;
    this.callbacks.onReturnPortalProjected?.(sx, sy, vis);
  }

  private start(): void {
    const tick = () => {
      if (this.disposed || this.isPaused) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);
      this.frameCounter++;

      const nowMs = performance.now();
      const rawMs = nowMs - this.lastFrameMs;
      this.lastFrameMs = nowMs;
      const dt = Math.min(Math.max(rawMs / 1000, 0.001), 0.05);
      const elapsed = (nowMs - this.startTimeMs) / 1000;

      if (this.frameCounter > 20) {
        this.emaFrameMs = this.emaFrameMs * 0.92 + Math.min(rawMs, 60) * 0.08;
        const limit = this.isCoarsePointer ? 19.5 : 13.5;
        const lowLimit = this.isCoarsePointer ? 11.5 : 7.5;
        if (this.emaFrameMs > limit && this.currentDpr > this.minDpr) {
          this.highLoadFrames++;
          this.lowLoadFrames = 0;
          if (this.highLoadFrames > 45) {
            this.highLoadFrames = 0;
            this.currentDpr = Math.max(this.minDpr, this.currentDpr - 0.15);
            this.renderer.setPixelRatio(this.currentDpr);
            this.composer.setPixelRatio(this.currentDpr);
            this.bokehUniforms.uPixelRatio.value = this.currentDpr;
          }
        } else if (this.emaFrameMs < lowLimit && this.currentDpr < this.maxDpr) {
          this.lowLoadFrames++;
          this.highLoadFrames = 0;
          if (this.lowLoadFrames > 140) {
            this.lowLoadFrames = 0;
            this.currentDpr = Math.min(this.maxDpr, this.currentDpr + 0.1);
            this.renderer.setPixelRatio(this.currentDpr);
            this.composer.setPixelRatio(this.currentDpr);
            this.bokehUniforms.uPixelRatio.value = this.currentDpr;
          }
        }
      }

      this.skyUniforms.uTime.value = elapsed;
      this.bokehUniforms.uTime.value = elapsed;
      this.cinematicPass.uniforms.uTime.value = elapsed;

      if (!this.activeWarp) {
        this.updateCamera(elapsed, dt);
        this.updateRaycasting();
      } else {
        this.updateReverseWarp(dt, elapsed);
      }

      this.updateSceneObjects(dt, elapsed);
      this.composer.render();
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerReset);
    document.removeEventListener('pointerleave', this.handlePointerReset);
    window.removeEventListener('blur', this.handlePointerReset);

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material?.dispose();
      }
    });

    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
