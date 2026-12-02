import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { MULTIVERSE_PORTALS, type PortalDefinition } from '../config/portals';
import { createPortalInstance, type PortalInstance } from './PortalFactory';
import {
  AdaptiveFramePacer,
  detectGpuQualityProfile,
  disposeThreeResources,
} from './gpuQuality';
import {
  ACCRETION_FRAGMENT_SHADER,
  ACCRETION_VERTEX_SHADER,
  CinematicPostShader,
  GALAXY_FRAGMENT_SHADER,
  GALAXY_VERTEX_SHADER,
  LENSING_HALO_FRAGMENT_SHADER,
  LENSING_HALO_VERTEX_SHADER,
  MONOLITH_FRAGMENT_SHADER,
  MONOLITH_VERTEX_SHADER,
  NEBULA_FRAGMENT_SHADER,
  NEBULA_VERTEX_SHADER,
  STARFIELD_FRAGMENT_SHADER,
  STARFIELD_VERTEX_SHADER,
  WORMHOLE_FRAGMENT_SHADER,
  WORMHOLE_VERTEX_SHADER,
} from './shaders';

export interface ProjectedPortal {
  id: string;
  def: PortalDefinition;
  x: number;
  y: number;
  distance: number;
  visible: boolean;
  isHovered: boolean;
  proximity: number;
}

export interface UniversePerformanceMetrics {
  fps: number;
  frameTimeMs: number;
  dpr: number;
  drawCalls: number;
  geometries: number;
  textures: number;
}

export interface UniverseCallbacks {
  onFrame?: (scrollCurrent: number, projected: ProjectedPortal[]) => void;
  onPortalHoverChange?: (portal: PortalDefinition | null) => void;
  onPortalClick?: (portal: PortalDefinition) => void;
}

interface ActiveWarpState {
  portal: PortalInstance;
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  startQuat: THREE.Quaternion;
  breachPos: THREE.Vector3;
  deepPos: THREE.Vector3;
  dir: THREE.Vector3;
  startFov: number;
  midpointFired: boolean;
  onMidpoint: () => void;
  onComplete: () => void;
}

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

/** Frame-rate-independent exponential damping (identical feel at 60Hz, 120Hz, 240Hz). */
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

export class UniverseEngine {
  private container: HTMLElement;
  private callbacks: UniverseCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private cinematicPass: ShaderPass;

  // Synchronized single-loop clock & frame-pacing profiler
  private rafId: number | null = null;
  private startTimeMs = performance.now();
  private lastFrameMs = performance.now();
  private disposed = false;
  private isPaused = false;
  private frameCounter = 0;

  // Rolling performance telemetry + adaptive GPU quality pacer
  private pacer: AdaptiveFramePacer;
  private currentDpr: number;
  private isCoarsePointer: boolean;
  private baseFov = 56;
  private viewportW = 1280;
  private viewportH = 720;

  // Scroll & unified pointer state (zero fighting, smooth neutral return)
  private scrollTarget = 0;
  private scrollCurrent = 0;
  private pointerTarget = new THREE.Vector2(0, 0);
  private pointerSmooth = new THREE.Vector2(0, 0);
  private pointerNdc = new THREE.Vector2(99, 99);
  private pointerActive = false;
  private pointerDirty = false;
  private hoverStabilize = 0; // Smoothly attenuates parallax while hovering a portal

  // Unified touch gesture state (distinguishes vertical scroll vs horizontal look vs tap)
  private activeTouchId: number | null = null;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchMaxDist = 0;
  private touchGesture: 'undecided' | 'vertical-scroll' | 'horizontal-look' = 'undecided';

  // Raycasting & portal focus
  private raycaster = new THREE.Raycaster();
  private hoveredPortalId: string | null = null;
  private focusedPortalId: string | null = null;

  // Scene objects & uniforms
  private cameraSpline: THREE.CatmullRomCurve3;
  private nebulaMesh!: THREE.Mesh;
  private nebulaUniforms!: {
    uTime: { value: number };
    uScroll: { value: number };
    uMouse: { value: THREE.Vector2 };
  };
  private starUniforms!: {
    uTime: { value: number };
    uPixelRatio: { value: number };
    uWarp: { value: number };
  };
  private galaxyUniforms: { uTime: { value: number }; uPixelRatio: { value: number } }[] = [];
  private blackHoleGroup!: THREE.Group;
  private accretionUniforms!: { uTime: { value: number } };
  private lensingUniforms!: { uTime: { value: number }; uColor: { value: THREE.Color } };
  private monolithUniforms!: { uTime: { value: number } };
  private cosmicDust!: THREE.Points;
  private portals: PortalInstance[] = [];
  private hitMeshes: THREE.Mesh[] = [];
  private infinityFoldGroup!: THREE.Group;
  private loopEmergenceDecay = 0;

  // Real-time 3D Hyperspace Wormhole Rig (single synchronized RAF loop — zero GSAP conflict)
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
  private memoryFlashGroup!: THREE.Group;
  private memoryFlashItems: { mesh: THREE.Mesh; baseSpeed: number; baseZ: number }[] = [];
  private vaultTunnelGroup!: THREE.Group;
  private vaultTunnelPlates: { mesh: THREE.Mesh; baseSpeed: number; baseZ: number }[] = [];
  private neuralTunnelGroup!: THREE.Group;
  private neuralTunnelItems: { mesh: THREE.Mesh; baseSpeed: number; baseZ: number; isChip: boolean }[] = [];
  private arenaTunnelGroup!: THREE.Group;
  private arenaTunnelItems: { mesh: THREE.Mesh; baseSpeed: number; baseZ: number }[] = [];
  private contactTunnelGroup!: THREE.Group;
  private contactTunnelItems: {
    obj: THREE.Object3D;
    mats: THREE.MeshBasicMaterial[];
    baseSpeed: number;
    baseZ: number;
    isWave: boolean;
  }[] = [];
  private temporalTunnelGroup!: THREE.Group;
  private temporalTunnelItems: {
    mesh: THREE.Mesh;
    baseSpeed: number;
    baseZ: number;
    isFrame: boolean;
  }[] = [];
  private activeWarp: ActiveWarpState | null = null;

  // Zero-allocation scratch math objects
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
  private projectedBuffer: ProjectedPortal[] = [];

  constructor(container: HTMLElement, callbacks: UniverseCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    const quality = detectGpuQualityProfile();
    this.pacer = new AdaptiveFramePacer('UniverseEngine', quality);
    this.isCoarsePointer = quality.isCoarsePointer;
    this.currentDpr = this.pacer.currentDpr;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.viewportW = width;
    this.viewportH = height;

    // 1. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !quality.usePostProcessing,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
      depth: true,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = quality.usePostProcessing ? 1.12 : 1.24;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // 2. Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#03050c');
    this.scene.fog = new THREE.FogExp2('#03050c', 0.0052);

    this.baseFov = this.computeResponsiveFov(width, height);
    this.camera = new THREE.PerspectiveCamera(this.baseFov, width / height, 0.1, 600);
    this.scene.add(this.camera);

    // 3. Half-Resolution Bloom + Cinematic Post-Processing (4x faster bloom fillrate!)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5))),
      this.isCoarsePointer ? 0.38 : 0.56,
      0.55,
      0.3
    );
    this.composer.addPass(this.bloomPass);

    this.cinematicPass = new ShaderPass(CinematicPostShader);
    this.composer.addPass(this.cinematicPass);

    // 4. Precision 8-segment Camera Flight Spline (linear Z from +7 to -137 = 8 * 18 units).
    // Stop k/8 lands at z = 7 - 18*k, framing Portal k (at z = -18*k - 8) at an exact 15-unit hero distance!
    this.cameraSpline = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 1.1, 7),      // 0/8: Origin Hero
      new THREE.Vector3(-0.9, 0.55, -11),  // 1/8: 01 About Me (-26)
      new THREE.Vector3(0.9, 0.45, -29),   // 2/8: 02 Playground (-44)
      new THREE.Vector3(-0.9, 0.4, -47),   // 3/8: 03 Previous Projects (-62)
      new THREE.Vector3(0.9, 0.45, -65),   // 4/8: 04 Skills (-80)
      new THREE.Vector3(-0.9, 0.55, -83),  // 5/8: 05 Journey (-98)
      new THREE.Vector3(0.9, 0.4, -101),   // 6/8: 06 Competitions (-116)
      new THREE.Vector3(-0.85, 0.55, -119),// 7/8: 07 Connect (-134)
      new THREE.Vector3(0.0, 0.35, -137),  // 8/8: Infinity Fold Breach (-148)
    ]);

    // 5. Build Universe
    this.setupLighting();
    this.buildNebulaSkybox();
    this.buildStarfield();
    this.buildSpiralGalaxies();
    this.buildGargantuaBlackHole();
    this.buildGPUInstancedMonoliths();
    this.buildCosmicDust();
    this.buildPortals();
    this.buildInfinityFoldRing();
    this.buildHyperspaceWormholeRig();

    // Responsive X-spread positioning for portrait / split-screen viewports
    this.applyResponsivePortalLayout(width, height);

    // Pre-allocate projected portal telemetry buffer (zero per-frame array allocations)
    this.projectedBuffer = this.portals.map((p) => ({
      id: p.def.id,
      def: p.def,
      x: 0,
      y: 0,
      distance: 100,
      visible: false,
      isHovered: false,
      proximity: 0,
    }));

    // 6. Initialize camera pose cleanly & PRECOMPILE ALL SHADERS (including wormhole!)
    this.snapCameraToScroll(0);
    this.precompileShaders();

    // 7. Bind unified input & lifecycle events
    this.bindEvents();

    // Expose live metrics handle for DevTools & automated profiling
    this.pacer.publishGlobalTelemetry(this.renderer);
    (window as unknown as { __AAARYA_UNIVERSE_METRICS__?: () => UniversePerformanceMetrics })
      .__AAARYA_UNIVERSE_METRICS__ = () => this.getPerformanceMetrics();

    this.start();
  }

  private computeResponsiveFov(width: number, height: number): number {
    const aspect = width / Math.max(1, height);
    if (aspect < 0.72) return 70; // Portrait smartphones
    if (aspect < 1.05) return 63; // Portrait iPad / Split View
    return 56; // Landscape tablet & desktop
  }

  private applyResponsivePortalLayout(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    const isPortrait = aspect < 0.78;
    // On portrait phones, center portals horizontally & lift slightly so under-portal text never crowds bottom controls
    const xCompression = isPortrait ? 0.16 : THREE.MathUtils.clamp(aspect * 0.72, 0.48, 1.0);
    const yLift = isPortrait ? 0.85 : 0;
    const scaleFactor = isPortrait ? 0.7 : aspect < 1.05 ? 0.86 : 1.0;

    for (let i = 0; i < this.portals.length; i++) {
      const p = this.portals[i];
      p.basePosition.set(
        p.def.position[0] * xCompression,
        p.def.position[1] + yLift,
        p.def.position[2]
      );
      p.baseScale = p.def.scale * scaleFactor;
      p.group.position.x = p.basePosition.x;
      p.group.position.z = p.basePosition.z;
    }
  }

  /**
   * Compiles all shaders (including hidden hyperspace wormhole rig) before the
   * first user interaction so triggering a portal jump has zero main-thread hitch.
   */
  private precompileShaders(): void {
    this.wormholeRig.visible = true;
    this.renderer.compile(this.scene, this.camera);
    this.wormholeRig.visible = false;
  }

  private setupLighting(): void {
    this.scene.add(new THREE.AmbientLight('#8fb6ff', 0.58));

    const keyLight = new THREE.DirectionalLight('#ffe4b5', 1.45);
    keyLight.position.set(18, 14, 10);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#22d3ee', 1.05);
    rimLight.position.set(-22, -8, -40);
    this.scene.add(rimLight);
  }

  private buildNebulaSkybox(): void {
    this.nebulaUniforms = {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
    };
    const geo = new THREE.SphereGeometry(380, 28, 20);
    const mat = new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERTEX_SHADER,
      fragmentShader: NEBULA_FRAGMENT_SHADER,
      uniforms: this.nebulaUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.nebulaMesh = new THREE.Mesh(geo, mat);
    this.nebulaMesh.frustumCulled = false;
    this.scene.add(this.nebulaMesh);
  }

  private buildStarfield(): void {
    const count = Math.round(11000 * this.pacer.profile.particleScale);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    const palette = [
      new THREE.Color('#b6d4ff'),
      new THREE.Color('#eef5ff'),
      new THREE.Color('#fff5dc'),
      new THREE.Color('#ffd39a'),
      new THREE.Color('#9ee8ff'),
    ];

    for (let i = 0; i < count; i++) {
      const spreadRadius = 14 + Math.pow(Math.random(), 0.75) * 145;
      const theta = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(theta) * spreadRadius;
      positions[i * 3 + 1] = Math.sin(theta) * spreadRadius * 0.78;
      positions[i * 3 + 2] = 45 - Math.random() * 290;

      const c = palette[Math.floor(Math.random() * palette.length)];
      const brightness = 0.62 + Math.random() * 0.38;
      colors[i * 3] = c.r * brightness;
      colors[i * 3 + 1] = c.g * brightness;
      colors[i * 3 + 2] = c.b * brightness;

      sizes[i] = Math.random() < 0.06 ? 2.3 + Math.random() * 2.0 : 0.7 + Math.random() * 1.3;
      phases[i] = Math.random() * 6.2831;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.starUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: this.currentDpr },
      uWarp: { value: 0 },
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: STARFIELD_VERTEX_SHADER,
      fragmentShader: STARFIELD_FRAGMENT_SHADER,
      uniforms: this.starUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.scene.add(new THREE.Points(geo, mat));
  }

  private buildSpiralGalaxies(): void {
    const configs = [
      {
        pos: [-26, 12, -46] as [number, number, number],
        rot: [0.75, 0.35, 0.4] as [number, number, number],
        radius: 17,
        arms: 3,
        inner: '#ffe1a8',
        outer: '#38bdf8',
      },
      {
        pos: [28, -11, -108] as [number, number, number],
        rot: [-0.62, -0.45, 0.28] as [number, number, number],
        radius: 20,
        arms: 4,
        inner: '#fbbf24',
        outer: '#a855f7',
      },
      {
        pos: [-22, -9, -174] as [number, number, number],
        rot: [0.55, 0.52, -0.3] as [number, number, number],
        radius: 18,
        arms: 3,
        inner: '#f9a8d4',
        outer: '#22d3ee',
      },
    ];

    const perGalaxy = Math.round(2600 * this.pacer.profile.particleScale);

    configs.forEach((cfg) => {
      const positions = new Float32Array(perGalaxy * 3);
      const colors = new Float32Array(perGalaxy * 3);
      const scales = new Float32Array(perGalaxy);
      const cInner = new THREE.Color(cfg.inner);
      const cOuter = new THREE.Color(cfg.outer);
      const mixed = new THREE.Color();

      for (let i = 0; i < perGalaxy; i++) {
        const r = Math.pow(Math.random(), 1.55) * cfg.radius;
        const armAngle = ((i % cfg.arms) / cfg.arms) * Math.PI * 2;
        const spinAngle = r * 0.46;
        const scatter = (Math.random() - 0.5) * (0.4 + r * 0.16);

        const angle = armAngle + spinAngle;
        positions[i * 3] = Math.cos(angle) * r + (Math.random() - 0.5) * scatter;
        positions[i * 3 + 1] = (Math.random() - 0.5) * (1.25 / (1 + r * 0.12));
        positions[i * 3 + 2] = Math.sin(angle) * r + (Math.random() - 0.5) * scatter;

        mixed.copy(cInner).lerp(cOuter, r / cfg.radius);
        colors[i * 3] = mixed.r;
        colors[i * 3 + 1] = mixed.g;
        colors[i * 3 + 2] = mixed.b;
        scales[i] = (1.0 - (r / cfg.radius) * 0.5) * (1.2 + Math.random() * 1.7);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
      geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));

      const uniforms = {
        uTime: { value: 0 },
        uPixelRatio: { value: this.currentDpr },
      };
      this.galaxyUniforms.push(uniforms);

      const mat = new THREE.ShaderMaterial({
        vertexShader: GALAXY_VERTEX_SHADER,
        fragmentShader: GALAXY_FRAGMENT_SHADER,
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const points = new THREE.Points(geo, mat);
      points.position.set(...cfg.pos);
      points.rotation.set(...cfg.rot);
      this.scene.add(points);
    });
  }

  private buildGargantuaBlackHole(): void {
    this.blackHoleGroup = new THREE.Group();
    this.blackHoleGroup.position.set(14.5, 4.2, -48);
    this.blackHoleGroup.rotation.set(0.24, -0.35, -0.18);

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(2.22, 36, 36),
      new THREE.MeshBasicMaterial({ color: '#000000' })
    );
    this.blackHoleGroup.add(core);

    this.lensingUniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#ffad42') },
    };
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(2.58, 36, 36),
      new THREE.ShaderMaterial({
        vertexShader: LENSING_HALO_VERTEX_SHADER,
        fragmentShader: LENSING_HALO_FRAGMENT_SHADER,
        uniforms: this.lensingUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.blackHoleGroup.add(halo);

    this.accretionUniforms = { uTime: { value: 0 } };
    const accretionMat = new THREE.ShaderMaterial({
      vertexShader: ACCRETION_VERTEX_SHADER,
      fragmentShader: ACCRETION_FRAGMENT_SHADER,
      uniforms: this.accretionUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const diskMain = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), accretionMat);
    diskMain.rotation.x = Math.PI * 0.46;
    this.blackHoleGroup.add(diskMain);

    const diskBent = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 11.6), accretionMat);
    diskBent.rotation.y = 0.08;
    diskBent.scale.set(0.84, 0.84, 1);
    this.blackHoleGroup.add(diskBent);

    this.scene.add(this.blackHoleGroup);
  }

  /**
   * 100% GPU-animated instanced monoliths (zero CPU matrix updates per frame!).
   */
  private buildGPUInstancedMonoliths(): void {
    const count = this.isCoarsePointer ? 80 : 160;
    const baseGeo = new THREE.DodecahedronGeometry(0.42, 0);
    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = baseGeo.index;
    instGeo.attributes.position = baseGeo.attributes.position;
    instGeo.attributes.normal = baseGeo.attributes.normal;
    instGeo.instanceCount = count;

    const offsets = new Float32Array(count * 3);
    const axisSpeeds = new Float32Array(count * 4);
    const scales = new Float32Array(count);
    const axisVec = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      offsets[i * 3] = side * (9.5 + Math.random() * 24);
      offsets[i * 3 + 1] = (Math.random() - 0.5) * 26;
      offsets[i * 3 + 2] = 8 - Math.random() * 210;

      axisVec.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      axisSpeeds[i * 4] = axisVec.x;
      axisSpeeds[i * 4 + 1] = axisVec.y;
      axisSpeeds[i * 4 + 2] = axisVec.z;
      axisSpeeds[i * 4 + 3] = 0.14 + Math.random() * 0.28;

      scales[i] = 0.35 + Math.random() * 1.4;
    }

    instGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    instGeo.setAttribute('aAxisSpeed', new THREE.InstancedBufferAttribute(axisSpeeds, 4));
    instGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 1));

    this.monolithUniforms = { uTime: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      vertexShader: MONOLITH_VERTEX_SHADER,
      fragmentShader: MONOLITH_FRAGMENT_SHADER,
      uniforms: this.monolithUniforms,
    });

    const mesh = new THREE.Mesh(instGeo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    baseGeo.dispose();
  }

  private buildCosmicDust(): void {
    const count = this.isCoarsePointer ? 600 : 1200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c1 = new THREE.Color('#38bdf8');
    const c2 = new THREE.Color('#f59e0b');
    const c3 = new THREE.Color('#c084fc');

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 32;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 2] = 20 - Math.random() * 225;

      const pick = i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : c3;
      colors[i * 3] = pick.r;
      colors[i * 3 + 1] = pick.g;
      colors[i * 3 + 2] = pick.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.082,
      vertexColors: true,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.cosmicDust = new THREE.Points(geo, mat);
    this.scene.add(this.cosmicDust);
  }

  private buildPortals(): void {
    MULTIVERSE_PORTALS.forEach((def) => {
      const portal = createPortalInstance(def);
      this.scene.add(portal.group);
      this.portals.push(portal);
      this.hitMeshes.push(portal.hitMesh);
    });
  }

  private buildInfinityFoldRing(): void {
    this.infinityFoldGroup = new THREE.Group();
    this.infinityFoldGroup.position.set(0, 0.35, -148);

    const goldMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cyanMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const outer = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.06, 14, 96), goldMat);
    const mid = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.04, 12, 80), cyanMat);
    mid.rotation.x = 0.28;
    const inner = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.03, 10, 64), goldMat);
    inner.rotation.y = -0.24;

    this.infinityFoldGroup.add(outer, mid, inner);
    this.scene.add(this.infinityFoldGroup);
  }

  private buildHyperspaceWormholeRig(): void {
    this.wormholeRig = new THREE.Group();
    this.wormholeRig.visible = false;

    this.wormholeUniforms = {
      uTime: { value: 0 },
      uWarpProgress: { value: 0 },
      uWarpIntensity: { value: 0 },
      uColorA: { value: new THREE.Color('#22d3ee') },
      uColorB: { value: new THREE.Color('#f59e0b') },
    };

    const tunnelGeo = new THREE.CylinderGeometry(4.4, 1.2, 90, 36, 44, true);
    tunnelGeo.rotateX(Math.PI / 2);
    tunnelGeo.translate(0, 0, -42);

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

    const ringGeo = new THREE.TorusGeometry(3.4, 0.045, 6, 8);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#22d3ee' : '#f59e0b',
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.position.z = -5 - i * 5.2;
      ring.rotation.z = i * 0.45;
      this.wormholeRig.add(ring);
      this.tunnelRings.push(ring);
    }

    const streakCount = this.isCoarsePointer ? 750 : 1500;
    this.starStreakPositions = new Float32Array(streakCount * 6);
    this.starStreakSpeeds = new Float32Array(streakCount);

    for (let i = 0; i < streakCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.8 + Math.random() * 4.1;
      const z = -Math.random() * 88;
      const len = 1.6 + Math.random() * 4.5;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;

      this.starStreakPositions[i * 6] = x;
      this.starStreakPositions[i * 6 + 1] = y;
      this.starStreakPositions[i * 6 + 2] = z;
      this.starStreakPositions[i * 6 + 3] = x;
      this.starStreakPositions[i * 6 + 4] = y;
      this.starStreakPositions[i * 6 + 5] = z + len;
      this.starStreakSpeeds[i] = 42 + Math.random() * 68;
    }

    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(this.starStreakPositions, 3));
    this.starStreakMat = new THREE.LineBasicMaterial({
      color: '#e0f7ff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starStreaks = new THREE.LineSegments(streakGeo, this.starStreakMat);
    this.wormholeRig.add(this.starStreaks);

    // 4. Memory Photo-Flash Tunnel Planes (activated exclusively during About Me warp!)
    this.memoryFlashGroup = new THREE.Group();
    this.memoryFlashGroup.visible = false;
    const loader = new THREE.TextureLoader();
    const texA = loader.load('/pfp.jpeg');
    texA.colorSpace = THREE.SRGBColorSpace;
    const texB = loader.load('/profilecard.jpeg');
    texB.colorSpace = THREE.SRGBColorSpace;

    for (let i = 0; i < 12; i++) {
      const isNight = i % 2 === 0;
      const angle = (i / 12) * Math.PI * 2 + 0.35;
      const radius = 1.65 + (i % 3) * 0.58;
      const z = -9 - i * 6.2;

      const mat = new THREE.MeshBasicMaterial({
        map: isNight ? texA : texB,
        color: new THREE.Color('#ffebc8'),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(isNight ? 1.45 : 1.72, isNight ? 1.45 : 1.28),
        mat
      );
      mesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, z);
      mesh.rotation.set((i % 3 - 1) * 0.14, Math.cos(angle) * -0.25, (i % 2 === 0 ? 1 : -1) * 0.08);
      this.memoryFlashGroup.add(mesh);
      this.memoryFlashItems.push({ mesh, baseSpeed: 32 + (i % 4) * 7, baseZ: z });
    }
    this.wormholeRig.add(this.memoryFlashGroup);

    // 5. Metallic Geometric Vault Formations (activated exclusively during Previous Achievements warp!)
    this.vaultTunnelGroup = new THREE.Group();
    this.vaultTunnelGroup.visible = false;
    const hexPlateGeo = new THREE.TorusGeometry(2.65, 0.055, 6, 6);
    const goldEdgeMat = new THREE.MeshBasicMaterial({
      color: '#e5c158',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const silverEdgeMat = new THREE.MeshBasicMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (let i = 0; i < 12; i++) {
      const z = -7 - i * 6.5;
      const plate = new THREE.Mesh(
        hexPlateGeo,
        (i % 2 === 0 ? goldEdgeMat : silverEdgeMat).clone()
      );
      plate.position.set(0, 0, z);
      plate.rotation.z = (i * Math.PI) / 6;
      this.vaultTunnelGroup.add(plate);
      this.vaultTunnelPlates.push({ mesh: plate, baseSpeed: 40 + (i % 3) * 8, baseZ: z });
    }
    this.wormholeRig.add(this.vaultTunnelGroup);

    // 6. Digital Neural Circuitry & Fragmented Tech Symbols Tunnel (activated during Skills warp!)
    this.neuralTunnelGroup = new THREE.Group();
    this.neuralTunnelGroup.visible = false;
    const circuitOctGeo = new THREE.TorusGeometry(2.75, 0.04, 6, 8);
    const techSymbols = ['C++', 'HDL', 'IOT', 'PCB', 'APP', 'WEB', '3D', 'UE5', 'MCU', 'NET', 'VID', 'AI'];

    for (let i = 0; i < 12; i++) {
      const z = -6 - i * 6.4;
      const ringMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#00e5ff' : '#3b82f6',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const circuitFrame = new THREE.Mesh(circuitOctGeo, ringMat);
      circuitFrame.position.set(0, 0, z);
      circuitFrame.rotation.z = (i * Math.PI) / 8;
      this.neuralTunnelGroup.add(circuitFrame);
      this.neuralTunnelItems.push({
        mesh: circuitFrame,
        baseSpeed: 46 + (i % 3) * 9,
        baseZ: z,
        isChip: false,
      });

      // Fragmented holographic tech symbol chip orbiting the data tunnel
      const chipCanvas = document.createElement('canvas');
      chipCanvas.width = 128;
      chipCanvas.height = 128;
      const c2d = chipCanvas.getContext('2d');
      if (c2d) {
        c2d.strokeStyle = i % 2 === 0 ? 'rgba(0, 229, 255, 0.85)' : 'rgba(96, 165, 250, 0.85)';
        c2d.lineWidth = 4;
        c2d.strokeRect(10, 10, 108, 108);
        c2d.fillStyle = 'rgba(2, 12, 27, 0.65)';
        c2d.fillRect(14, 14, 100, 100);
        c2d.fillStyle = '#e0f7ff';
        c2d.font = '700 38px monospace';
        c2d.textAlign = 'center';
        c2d.textBaseline = 'middle';
        c2d.fillText(techSymbols[i % techSymbols.length], 64, 66);
      }
      const chipTex = new THREE.CanvasTexture(chipCanvas);
      chipTex.colorSpace = THREE.SRGBColorSpace;
      const chipMat = new THREE.MeshBasicMaterial({
        map: chipTex,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const chipMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), chipMat);
      const ang = (i / 12) * Math.PI * 2 + 0.25;
      const rad = 1.9 + (i % 3) * 0.45;
      chipMesh.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad, z - 2.4);
      chipMesh.rotation.z = ang * 0.2;
      this.neuralTunnelGroup.add(chipMesh);
      this.neuralTunnelItems.push({
        mesh: chipMesh,
        baseSpeed: 52 + (i % 4) * 8,
        baseZ: z - 2.4,
        isChip: true,
      });
    }
    this.wormholeRig.add(this.neuralTunnelGroup);

    // 7. High-Energy Crimson Hexagonal Arena Tunnel (activated during Competitions warp!)
    this.arenaTunnelGroup = new THREE.Group();
    this.arenaTunnelGroup.visible = false;
    const arenaHexGeo = new THREE.TorusGeometry(2.8, 0.055, 6, 6);
    const barGeo = new THREE.BoxGeometry(0.12, 2.2, 0.12);

    for (let i = 0; i < 12; i++) {
      const z = -6 - i * 6.5;
      const frame = new THREE.Mesh(
        arenaHexGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#ff1e3c' : '#e2e8f0',
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      frame.position.set(0, 0, z);
      frame.rotation.z = (i * Math.PI) / 6;
      this.arenaTunnelGroup.add(frame);
      this.arenaTunnelItems.push({ mesh: frame, baseSpeed: 50 + (i % 3) * 9, baseZ: z });

      // Geometric energy obstacle pylon orbiting perimeter
      const ang = (i / 12) * Math.PI * 2;
      const pylon = new THREE.Mesh(
        barGeo,
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? '#ffffff' : '#ff2a47',
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      pylon.position.set(Math.cos(ang) * 2.55, Math.sin(ang) * 2.55, z - 2.6);
      pylon.rotation.z = ang + Math.PI / 2;
      this.arenaTunnelGroup.add(pylon);
      this.arenaTunnelItems.push({ mesh: pylon, baseSpeed: 56 + (i % 4) * 8, baseZ: z - 2.6 });
    }
    this.wormholeRig.add(this.arenaTunnelGroup);

    // 8. Expanding Radio Waves, Signal Beams & Satellite Formations (activated during Contact warp!)
    this.contactTunnelGroup = new THREE.Group();
    this.contactTunnelGroup.visible = false;
    const radioRingGeo = new THREE.TorusGeometry(2.65, 0.036, 10, 48);
    const satCoreGeo = new THREE.OctahedronGeometry(0.18, 0);
    const satWingGeo = new THREE.BoxGeometry(0.95, 0.14, 0.03);
    const beamGeo = new THREE.BoxGeometry(0.05, 0.05, 4.4);

    for (let i = 0; i < 12; i++) {
      const z = -6 - i * 6.5;
      // Expanding concentric radio wave pulse ring
      const waveMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#10b981' : '#fef3c7',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const waveRing = new THREE.Mesh(radioRingGeo, waveMat);
      waveRing.position.set(0, 0, z);
      this.contactTunnelGroup.add(waveRing);
      this.contactTunnelItems.push({
        obj: waveRing,
        mats: [waveMat],
        baseSpeed: 42 + (i % 3) * 8,
        baseZ: z,
        isWave: true,
      });

      // Orbiting silver relay satellite + emerald transmission beam
      const satGroup = new THREE.Group();
      const ang = (i / 12) * Math.PI * 2 + 0.4;
      const rad = 2.35 + (i % 3) * 0.42;
      satGroup.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad, z - 2.8);
      satGroup.rotation.z = ang + Math.PI / 2;

      const coreMat = new THREE.MeshBasicMaterial({
        color: '#fef3c7',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const wingMat = new THREE.MeshBasicMaterial({
        color: '#cbd5e1',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const beamMat = new THREE.MeshBasicMaterial({
        color: '#34d399',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const coreMesh = new THREE.Mesh(satCoreGeo, coreMat);
      const wingMesh = new THREE.Mesh(satWingGeo, wingMat);
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      beamMesh.position.z = -2.2;
      satGroup.add(coreMesh, wingMesh, beamMesh);
      this.contactTunnelGroup.add(satGroup);
      this.contactTunnelItems.push({
        obj: satGroup,
        mats: [coreMat, wingMat, beamMat],
        baseSpeed: 48 + (i % 4) * 7,
        baseZ: z - 2.8,
        isWave: false,
      });
    }
    this.wormholeRig.add(this.contactTunnelGroup);

    // 9. Space-Folding Tesseract & Milestone Glimpse Tunnel (activated during Journey warp!)
    this.temporalTunnelGroup = new THREE.Group();
    this.temporalTunnelGroup.visible = false;
    const tesseractFrameGeo = new THREE.TorusGeometry(2.95, 0.044, 6, 4);
    const milestoneTags = ['2014', '2022', '2025', 'NOW'];

    for (let i = 0; i < 12; i++) {
      const z = -6 - i * 6.4;
      const foldMat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? '#f8fafc' : i % 2 === 0 ? '#8b5cf6' : '#f59e0b',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const foldFrame = new THREE.Mesh(tesseractFrameGeo, foldMat);
      foldFrame.position.set(0, 0, z);
      foldFrame.rotation.z = (i * Math.PI) / 4;
      this.temporalTunnelGroup.add(foldFrame);
      this.temporalTunnelItems.push({
        mesh: foldFrame,
        baseSpeed: 44 + (i % 3) * 8,
        baseZ: z,
        isFrame: true,
      });

      // Alternating real photo flashes & milestone year glimpses folding past the camera
      const ang = (i / 12) * Math.PI * 2 + 0.5;
      const rad = 1.95 + (i % 3) * 0.44;
      let glimpseTex: THREE.Texture;
      if (i % 3 === 0) {
        glimpseTex = i % 2 === 0 ? texA : texB;
      } else {
        const yCanvas = document.createElement('canvas');
        yCanvas.width = 256;
        yCanvas.height = 128;
        const yCtx = yCanvas.getContext('2d');
        if (yCtx) {
          yCtx.fillStyle = 'rgba(12, 4, 28, 0.72)';
          yCtx.fillRect(8, 8, 240, 112);
          yCtx.strokeStyle = i % 2 === 0 ? 'rgba(245, 158, 11, 0.85)' : 'rgba(139, 92, 246, 0.9)';
          yCtx.lineWidth = 3;
          yCtx.strokeRect(8, 8, 240, 112);
          yCtx.fillStyle = '#f8fafc';
          yCtx.font = '700 44px monospace';
          yCtx.textAlign = 'center';
          yCtx.textBaseline = 'middle';
          yCtx.fillText(milestoneTags[i % milestoneTags.length], 128, 66);
        }
        glimpseTex = new THREE.CanvasTexture(yCanvas);
        glimpseTex.colorSpace = THREE.SRGBColorSpace;
      }

      const glimpseMat = new THREE.MeshBasicMaterial({
        map: glimpseTex,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const glimpseMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(i % 3 === 0 ? 1.32 : 1.55, i % 3 === 0 ? 1.32 : 0.78),
        glimpseMat
      );
      glimpseMesh.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad, z - 2.6);
      glimpseMesh.rotation.set((i % 2 === 0 ? 1 : -1) * 0.16, Math.cos(ang) * -0.28, ang * 0.12);
      this.temporalTunnelGroup.add(glimpseMesh);
      this.temporalTunnelItems.push({
        mesh: glimpseMesh,
        baseSpeed: 38 + (i % 4) * 7,
        baseZ: z - 2.6,
        isFrame: false,
      });
    }
    this.wormholeRig.add(this.temporalTunnelGroup);

    this.camera.add(this.wormholeRig);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('orientationchange', this.handleResize, { passive: true });
    window.visualViewport?.addEventListener('resize', this.handleResize, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    // Canvas-scoped pointerdown prevents UI buttons/drawers/scrollables from causing camera jitter!
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', this.handlePointerReset, { passive: true });
    document.addEventListener('pointerleave', this.handlePointerReset, { passive: true });
    window.addEventListener('blur', this.handlePointerReset);
  }

  private handleVisibilityChange = (): void => {
    this.setPaused(document.hidden);
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width < 2 || height < 2) return;

    this.viewportW = width;
    this.viewportH = height;
    const nextProfile = detectGpuQualityProfile();
    this.isCoarsePointer = nextProfile.isCoarsePointer;
    this.currentDpr = Math.min(this.currentDpr, nextProfile.maxDpr);

    this.baseFov = this.computeResponsiveFov(width, height);
    this.camera.aspect = width / height;
    if (!this.activeWarp) {
      this.camera.fov = this.baseFov;
    }
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.currentDpr);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(
      Math.max(2, Math.floor(width * 0.5)),
      Math.max(2, Math.floor(height * 0.5))
    );

    this.starUniforms.uPixelRatio.value = this.currentDpr;
    this.galaxyUniforms.forEach((u) => {
      u.uPixelRatio.value = this.currentDpr;
    });
    this.applyResponsivePortalLayout(width, height);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.activeWarp) return;
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      if (this.activeTouchId !== null) return;
      this.activeTouchId = e.pointerId;
      this.touchStartX = e.clientX;
      this.touchStartY = e.clientY;
      this.touchMaxDist = 0;
      this.touchGesture = 'undecided';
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
      return;
    }

    // Touch / Stylus: never hijack vertical scrolling; smoothly allow intentional horizontal cosmic look
    if (e.pointerId === this.activeTouchId) {
      const dx = e.clientX - this.touchStartX;
      const dy = e.clientY - this.touchStartY;
      const dist = Math.hypot(dx, dy);
      if (dist > this.touchMaxDist) this.touchMaxDist = dist;

      if (this.touchGesture === 'undecided' && dist > 10) {
        this.touchGesture = Math.abs(dy) >= Math.abs(dx) * 0.9 ? 'vertical-scroll' : 'horizontal-look';
      }

      if (this.touchGesture === 'horizontal-look') {
        const nx = THREE.MathUtils.clamp(dx / Math.max(160, window.innerWidth * 0.42), -1, 1);
        const ny = THREE.MathUtils.clamp(-dy / Math.max(220, window.innerHeight * 0.5), -0.6, 0.6);
        this.pointerTarget.set(nx, ny);
        this.pointerActive = true;
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.activeWarp) return;

    // Mouse click on canvas directly (ignoring clicks on UI buttons which handle themselves)
    if (e.pointerType === 'mouse' && e.target === this.renderer.domElement) {
      if (this.hoveredPortalId) {
        const target = this.portals.find((p) => p.def.id === this.hoveredPortalId);
        if (target) this.callbacks.onPortalClick?.(target.def);
      }
      return;
    }

    // Single tap on a 3D portal on touchscreen devices (no hover required!)
    if (e.pointerId === this.activeTouchId) {
      const wasTap = this.touchMaxDist < 16 && e.target === this.renderer.domElement;
      this.activeTouchId = null;
      this.touchGesture = 'undecided';
      // Gently spring touch look back to neutral
      this.pointerTarget.set(0, 0);
      this.pointerActive = false;

      if (wasTap && this.scrollCurrent > 0.045) {
        const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        const ny = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;
        this.pointerNdc.set(nx, ny);
        this.raycaster.setFromCamera(this.pointerNdc, this.camera);
        const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
        if (hits.length > 0 && hits[0].distance < 85) {
          const portalId = hits[0].object.userData.portalId as string;
          const target = this.portals.find((p) => p.def.id === portalId);
          if (target) {
            this.callbacks.onPortalClick?.(target.def);
          }
        }
      }
    }
  };

  /** Smoothly returns camera to neutral pose whenever pointer leaves viewport or window blurs. */
  private handlePointerReset = (): void => {
    this.activeTouchId = null;
    this.touchGesture = 'undecided';
    this.pointerTarget.set(0, 0);
    this.pointerActive = false;
    this.pointerNdc.set(99, 99);
    this.pointerDirty = false;
    if (this.hoveredPortalId !== null) {
      this.hoveredPortalId = null;
      this.renderer.domElement.style.cursor = 'default';
      this.callbacks.onPortalHoverChange?.(null);
    }
  };

  public setScrollProgress(progress: number): void {
    this.scrollTarget = Math.max(0, Math.min(1, progress));
  }

  /** Restores the exact saved multiverse stop cleanly when returning from an internal dimension. */
  public restoreScrollInstant(progress: number): void {
    const clamped = Math.max(0, Math.min(1, progress));
    this.scrollTarget = clamped;
    this.scrollCurrent = clamped;
    this.snapCameraToScroll(clamped);
  }

  public wrapToOrigin(): void {
    this.scrollTarget = 0;
    this.scrollCurrent = 0;
    this.loopEmergenceDecay = 1.0;
    this.snapCameraToScroll(0);
  }

  public setFocusedPortal(portalId: string | null): void {
    this.focusedPortalId = portalId;
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (!paused && !this.rafId && !this.disposed) {
      this.lastFrameMs = performance.now();
      this.start();
    }
  }

  public getPerformanceMetrics(): UniversePerformanceMetrics {
    const snap = this.pacer.getSnapshot(this.renderer);
    return {
      fps: snap.fps,
      frameTimeMs: snap.frameTimeMs,
      dpr: snap.dpr,
      drawCalls: snap.drawCalls,
      geometries: snap.geometries,
      textures: snap.textures,
    };
  }

  /**
   * Initiates a deterministic, single-loop 3D Hyperspace Portal Jump with strict
   * overlap protection and quaternion camera flight directly through the portal.
   */
  public triggerPortalHyperspace(
    portalId: string,
    onMidpoint: () => void,
    onComplete: () => void
  ): boolean {
    if (this.activeWarp) return false;
    const portal = this.portals.find((p) => p.def.id === portalId);
    if (!portal) {
      onMidpoint();
      onComplete();
      return true;
    }

    const cA = new THREE.Color(portal.def.primaryColor);
    const cB = new THREE.Color(portal.def.secondaryColor);
    this.wormholeUniforms.uColorA.value.copy(cA);
    this.wormholeUniforms.uColorB.value.copy(cB);
    for (let i = 0; i < this.tunnelRings.length; i++) {
      (this.tunnelRings[i].material as THREE.MeshBasicMaterial).color.copy(
        i % 2 === 0 ? cA : cB
      );
    }
    this.starStreakMat.color.copy(cA).lerp(new THREE.Color('#ffffff'), 0.65);

    const startPos = this.camera.position.clone();
    const portalPos = portal.group.position.clone();
    const dir = portalPos.clone().sub(startPos).normalize();

    this.wormholeRig.visible = true;
    const isAboutWarp = portal.def.id === 'about';
    const isVaultWarp = portal.def.targetView === 'achievements';
    const isNeuralWarp = portal.def.targetView === 'skills';
    const isArenaWarp = portal.def.targetView === 'competitions';
    const isContactWarp = portal.def.targetView === 'contact';
    const isTemporalWarp = portal.def.targetView === 'journey';
    this.memoryFlashGroup.visible = isAboutWarp;
    this.vaultTunnelGroup.visible = isVaultWarp;
    this.neuralTunnelGroup.visible = isNeuralWarp;
    this.arenaTunnelGroup.visible = isArenaWarp;
    this.contactTunnelGroup.visible = isContactWarp;
    this.temporalTunnelGroup.visible = isTemporalWarp;

    if (isAboutWarp) {
      for (let i = 0; i < this.memoryFlashItems.length; i++) {
        this.memoryFlashItems[i].mesh.position.z = this.memoryFlashItems[i].baseZ;
        (this.memoryFlashItems[i].mesh.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    }
    if (isVaultWarp) {
      for (let i = 0; i < this.vaultTunnelPlates.length; i++) {
        this.vaultTunnelPlates[i].mesh.position.z = this.vaultTunnelPlates[i].baseZ;
        (this.vaultTunnelPlates[i].mesh.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    }
    if (isNeuralWarp) {
      for (let i = 0; i < this.neuralTunnelItems.length; i++) {
        this.neuralTunnelItems[i].mesh.position.z = this.neuralTunnelItems[i].baseZ;
        (this.neuralTunnelItems[i].mesh.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    }
    if (isArenaWarp) {
      for (let i = 0; i < this.arenaTunnelItems.length; i++) {
        this.arenaTunnelItems[i].mesh.position.z = this.arenaTunnelItems[i].baseZ;
        (this.arenaTunnelItems[i].mesh.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    }
    if (isContactWarp) {
      for (let i = 0; i < this.contactTunnelItems.length; i++) {
        const item = this.contactTunnelItems[i];
        item.obj.position.z = item.baseZ;
        item.obj.scale.setScalar(1);
        for (let m = 0; m < item.mats.length; m++) {
          item.mats[m].opacity = 0;
        }
      }
    }
    if (isTemporalWarp) {
      for (let i = 0; i < this.temporalTunnelItems.length; i++) {
        this.temporalTunnelItems[i].mesh.position.z = this.temporalTunnelItems[i].baseZ;
        (this.temporalTunnelItems[i].mesh.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    }
    this.renderer.domElement.style.cursor = 'default';

    this.activeWarp = {
      portal,
      elapsed: 0,
      duration: 2.02,
      startPos,
      startQuat: this.camera.quaternion.clone(),
      breachPos: portalPos.clone().add(dir.clone().multiplyScalar(1.6)),
      deepPos: portalPos.clone().add(dir.clone().multiplyScalar(24)),
      dir,
      startFov: this.camera.fov,
      midpointFired: false,
      onMidpoint,
      onComplete,
    };
    return true;
  }

  private snapCameraToScroll(progress: number): void {
    const t = THREE.MathUtils.clamp(progress, 0.0001, 0.999);
    const lookT = Math.min(0.9999, t + 0.055);
    this.cameraSpline.getPointAt(t, this.tmpPos);
    this.cameraSpline.getPointAt(lookT, this.tmpLook);
    this.camera.position.copy(this.tmpPos);
    this.tmpMat4.lookAt(this.tmpPos, this.tmpLook, WORLD_UP);
    this.camera.quaternion.setFromRotationMatrix(this.tmpMat4);
    this.nebulaMesh.position.copy(this.camera.position);
  }

  /**
   * Frame-rate-independent quaternion camera update.
   * Cleanly separates spline flight from damped, bounded pointer parallax so
   * mouse movement and scrolling never fight or jitter.
   */
  private updateCameraFromScroll(elapsed: number, dt: number): void {
    // 1. Frame-rate-independent damping
    this.scrollCurrent = damp(this.scrollCurrent, this.scrollTarget, 7.2, dt);

    const pointerLambda = this.pointerActive ? 5.6 : 3.2;
    this.pointerSmooth.x = damp(this.pointerSmooth.x, this.pointerTarget.x, pointerLambda, dt);
    this.pointerSmooth.y = damp(this.pointerSmooth.y, this.pointerTarget.y, pointerLambda, dt);

    // Smoothly attenuate camera sway when inspecting a hovered portal (prevents hover flicker!)
    const wantsStabilize = this.hoveredPortalId || this.focusedPortalId ? 1 : 0;
    this.hoverStabilize = damp(this.hoverStabilize, wantsStabilize, 6.0, dt);
    const swayGain = 1 - this.hoverStabilize * 0.62;

    // 2. Space-time loop fold & emergence energy
    const foldT = Math.max(0, Math.min(1, (this.scrollCurrent - 0.91) / 0.085));
    if (this.loopEmergenceDecay > 0.001) {
      this.loopEmergenceDecay = Math.max(0, this.loopEmergenceDecay - dt * 1.45);
    }
    const loopEnergy = Math.max(foldT, this.loopEmergenceDecay);

    // 3. Smooth FOV & post-processing modulation across loop fold
    const targetFov = this.baseFov + loopEnergy * 11;
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov = damp(this.camera.fov, targetFov, 7.5, dt);
      this.camera.updateProjectionMatrix();
    }
    this.starUniforms.uWarp.value = loopEnergy * 1.1;
    this.bloomPass.strength = (this.isCoarsePointer ? 0.38 : 0.56) + loopEnergy * 0.55;
    this.cinematicPass.uniforms.uChromatic.value = 0.0009 + loopEnergy * 0.006;
    this.cinematicPass.uniforms.uWarpFlash.value =
      Math.pow(foldT, 2.6) * 0.52 + Math.pow(this.loopEmergenceDecay, 1.8) * 0.45;

    // 4. Spin Space-Time Infinity Fold Ring
    if (this.infinityFoldGroup) {
      this.infinityFoldGroup.rotation.z = elapsed * 0.24;
      this.infinityFoldGroup.children[1].rotation.z = -elapsed * 0.4;
      this.infinityFoldGroup.children[2].rotation.z = elapsed * 0.52;
    }

    // 5. Compute spline position + subtle bounded spatial drift
    const t = THREE.MathUtils.clamp(this.scrollCurrent, 0.0001, 0.999);
    const lookT = Math.min(0.9999, t + 0.055);
    this.cameraSpline.getPointAt(t, this.tmpPos);
    this.cameraSpline.getPointAt(lookT, this.tmpLook);

    const posScale = (0.55 + t * 0.45) * swayGain;
    this.tmpPos.x += this.pointerSmooth.x * 0.85 * posScale + Math.sin(elapsed * 0.34) * 0.09;
    this.tmpPos.y += this.pointerSmooth.y * 0.48 * posScale + Math.cos(elapsed * 0.27) * 0.07;
    this.camera.position.copy(this.tmpPos);

    // 6. Pure quaternion camera orientation (base spline lookAt * bounded local yaw/pitch/roll)
    this.tmpMat4.lookAt(this.tmpPos, this.tmpLook, WORLD_UP);
    this.tmpBaseQuat.setFromRotationMatrix(this.tmpMat4);

    const maxYaw = 0.092 * swayGain;   // ~5.3 deg bounded
    const maxPitch = 0.056 * swayGain; // ~3.2 deg bounded
    const maxRoll = 0.03 * swayGain;   // ~1.7 deg subtle banking

    this.tmpYawQuat.setFromAxisAngle(AXIS_Y, -this.pointerSmooth.x * maxYaw);
    this.tmpPitchQuat.setFromAxisAngle(AXIS_X, this.pointerSmooth.y * maxPitch);
    this.tmpRollQuat.setFromAxisAngle(AXIS_Z, -this.pointerSmooth.x * maxRoll);

    this.tmpTargetQuat
      .copy(this.tmpBaseQuat)
      .multiply(this.tmpYawQuat)
      .multiply(this.tmpPitchQuat)
      .multiply(this.tmpRollQuat);

    const quatAlpha = 1 - Math.exp(-11.0 * dt);
    this.camera.quaternion.slerp(this.tmpTargetQuat, quatAlpha);

    // Keep nebula skybox centered around camera
    this.nebulaMesh.position.copy(this.camera.position);
    this.nebulaUniforms.uScroll.value = this.scrollCurrent;
    this.nebulaUniforms.uMouse.value.copy(this.pointerSmooth);
  }

  /**
   * Synchronized single-RAF Hyperspace Warp controller (zero competing loops!).
   */
  private updateActiveWarp(dt: number, elapsed: number): void {
    const warp = this.activeWarp;
    if (!warp) return;

    warp.elapsed += dt;
    const t = warp.elapsed;

    // Stage 1: Approach & Lock-On (0.0 -> 0.68s)
    // Stage 2: Wormhole Breach & Acceleration (0.58 -> 1.48s)
    // Stage 3: Radiance Peak & Preloaded Mount (1.30 -> 1.54s)
    // Stage 4: Smooth Emergence Dissolve (1.54 -> 2.02s)
    const approachU = THREE.MathUtils.clamp(t / 0.68, 0, 1);
    const diveU = THREE.MathUtils.clamp((t - 0.68) / 0.9, 0, 1);
    const warpIn = easeInOutQuart(THREE.MathUtils.clamp((t - 0.54) / 0.44, 0, 1));
    const warpOut = 1 - easeOutCubic(THREE.MathUtils.clamp((t - 1.56) / 0.44, 0, 1));
    const warpIntensity = Math.min(warpIn, warpOut);

    if (t <= 0.68) {
      const k = easeInCubic(approachU);
      this.camera.position.lerpVectors(warp.startPos, warp.breachPos, k);
      this.tmpLook.copy(warp.portal.group.position);
      this.tmpMat4.lookAt(this.camera.position, this.tmpLook, WORLD_UP);
      this.tmpBaseQuat.setFromRotationMatrix(this.tmpMat4);
      const bank = Math.sin(approachU * Math.PI) * 0.14;
      this.tmpRollQuat.setFromAxisAngle(AXIS_Z, bank);
      this.tmpBaseQuat.multiply(this.tmpRollQuat);
      this.camera.quaternion.slerp(this.tmpBaseQuat, 1 - Math.exp(-12 * dt));
    } else {
      const k = easeInOutQuart(diveU);
      this.camera.position.lerpVectors(warp.breachPos, warp.deepPos, k);
      this.tmpLook.copy(this.camera.position).addScaledVector(warp.dir, 18);
      this.tmpMat4.lookAt(this.camera.position, this.tmpLook, WORLD_UP);
      this.tmpBaseQuat.setFromRotationMatrix(this.tmpMat4);
      const bank = -0.18 * warpIntensity + Math.sin(elapsed * 22.0) * 0.032 * warpIntensity;
      this.tmpRollQuat.setFromAxisAngle(AXIS_Z, bank);
      this.tmpBaseQuat.multiply(this.tmpRollQuat);
      this.camera.quaternion.slerp(this.tmpBaseQuat, 1 - Math.exp(-14 * dt));
    }

    // FOV expansion
    const targetFov =
      t <= 0.68
        ? THREE.MathUtils.lerp(warp.startFov, this.baseFov + 20, easeInCubic(approachU))
        : THREE.MathUtils.lerp(this.baseFov + 20, this.baseFov + 34, warpIntensity);
    this.camera.fov = targetFov;
    this.camera.updateProjectionMatrix();

    // Flash curve peaking at 1.52s
    let flash = 0;
    if (t >= 1.28 && t <= 1.54) {
      flash = easeInCubic((t - 1.28) / 0.26);
    } else if (t > 1.54) {
      flash = 1 - easeOutCubic(THREE.MathUtils.clamp((t - 1.54) / 0.46, 0, 1));
    }

    if (t >= 1.50 && !warp.midpointFired) {
      warp.midpointFired = true;
      warp.onMidpoint();
    }

    // Shader & post-processing sync
    warp.portal.vortexUniforms.uActiveWarp.value = Math.min(1, approachU * 1.2);
    this.wormholeUniforms.uTime.value = elapsed;
    this.wormholeUniforms.uWarpIntensity.value = warpIntensity;
    this.wormholeUniforms.uWarpProgress.value = warpIntensity;
    this.starUniforms.uWarp.value = warpIntensity * 2.1;
    this.starStreakMat.opacity = warpIntensity * 0.92;
    for (let i = 0; i < this.tunnelRings.length; i++) {
      const ring = this.tunnelRings[i];
      (ring.material as THREE.MeshBasicMaterial).opacity = warpIntensity * 0.55;
      ring.position.z += dt * 44 * (1 + warpIntensity * 2.3);
      ring.rotation.z += dt * (i % 2 === 0 ? 1.8 : -1.8) * (1 + warpIntensity * 2.3);
      if (ring.position.z > 2) ring.position.z -= 16 * 5.2;
    }

    // Star streaks motion
    const posArr = this.starStreakPositions;
    const count = this.starStreakSpeeds.length;
    const speedMult = 1 + warpIntensity * 2.3;
    for (let i = 0; i < count; i++) {
      const step = this.starStreakSpeeds[i] * dt * speedMult;
      posArr[i * 6 + 2] += step;
      posArr[i * 6 + 5] += step;
      if (posArr[i * 6 + 2] > 4) {
        const len = 2.2 + Math.random() * 5.0;
        const z = -84 - Math.random() * 14;
        posArr[i * 6 + 2] = z;
        posArr[i * 6 + 5] = z + len;
      }
    }
    this.starStreaks.geometry.attributes.position.needsUpdate = true;

    // Brief flashes of Aarya's photographs streaming through the tunnel during About Me warp,
    // gradually decelerating into nostalgic slow-motion right before revealing the Memory Universe!
    if (this.memoryFlashGroup.visible) {
      const decelFactor =
        t < 1.05 ? 1.0 : Math.max(0.14, 1.0 - easeOutCubic(THREE.MathUtils.clamp((t - 1.05) / 0.55, 0, 1)) * 0.86);
      const flashAlpha = Math.sin(THREE.MathUtils.clamp((t - 0.42) / 1.18, 0, 1) * Math.PI);

      for (let i = 0; i < this.memoryFlashItems.length; i++) {
        const item = this.memoryFlashItems[i];
        item.mesh.position.z += dt * item.baseSpeed * decelFactor * (0.6 + warpIntensity);
        if (item.mesh.position.z > 2) {
          item.mesh.position.z -= 76;
        }
        const zVis = THREE.MathUtils.smoothstep(item.mesh.position.z, -74, -22) *
          (1 - THREE.MathUtils.smoothstep(item.mesh.position.z, -4.5, 1.5));
        (item.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(0.85, flashAlpha * zVis * 0.92);
      }
    }

    // Metallic hexagonal vault frames & golden geometric formations during Achievements warp
    if (this.vaultTunnelGroup.visible) {
      for (let i = 0; i < this.vaultTunnelPlates.length; i++) {
        const item = this.vaultTunnelPlates[i];
        item.mesh.position.z += dt * item.baseSpeed * (0.8 + warpIntensity * 2.1);
        item.mesh.rotation.z += dt * (i % 2 === 0 ? 1.35 : -1.35) * (1 + warpIntensity);
        if (item.mesh.position.z > 2) {
          item.mesh.position.z -= 78;
        }
        (item.mesh.material as THREE.MeshBasicMaterial).opacity = warpIntensity * 0.72;
      }
    }

    // Digital circuitry frames & fragmented tech symbols during Skills Neural Nexus warp
    if (this.neuralTunnelGroup.visible) {
      for (let i = 0; i < this.neuralTunnelItems.length; i++) {
        const item = this.neuralTunnelItems[i];
        item.mesh.position.z += dt * item.baseSpeed * (0.9 + warpIntensity * 2.4);
        item.mesh.rotation.z += dt * (item.isChip ? 0.85 : i % 2 === 0 ? 1.75 : -1.75) * (1 + warpIntensity);
        if (item.mesh.position.z > 2) {
          item.mesh.position.z -= 78;
        }
        (item.mesh.material as THREE.MeshBasicMaterial).opacity = warpIntensity * (item.isChip ? 0.85 : 0.72);
      }
    }

    // High-energy crimson hexagonal obstacle frames during Competitions Arena warp
    if (this.arenaTunnelGroup.visible) {
      for (let i = 0; i < this.arenaTunnelItems.length; i++) {
        const item = this.arenaTunnelItems[i];
        item.mesh.position.z += dt * item.baseSpeed * (0.95 + warpIntensity * 2.5);
        item.mesh.rotation.z += dt * (i % 2 === 0 ? 1.85 : -1.85) * (1 + warpIntensity);
        if (item.mesh.position.z > 2) {
          item.mesh.position.z -= 78;
        }
        (item.mesh.material as THREE.MeshBasicMaterial).opacity = warpIntensity * 0.78;
      }
    }

    // Expanding radio waves, signal beams & orbiting satellites during Contact Array warp
    if (this.contactTunnelGroup.visible) {
      for (let i = 0; i < this.contactTunnelItems.length; i++) {
        const item = this.contactTunnelItems[i];
        item.obj.position.z += dt * item.baseSpeed * (0.85 + warpIntensity * 2.15);
        if (item.isWave) {
          const depthFactor = THREE.MathUtils.clamp((item.obj.position.z + 78) / 80, 0.25, 1.85);
          item.obj.scale.setScalar(0.65 + depthFactor * 0.95);
          item.obj.rotation.z += dt * (i % 2 === 0 ? 0.6 : -0.6);
        } else {
          item.obj.rotation.z += dt * 0.9 * (1 + warpIntensity);
        }
        if (item.obj.position.z > 2) {
          item.obj.position.z -= 78;
        }
        const op = warpIntensity * (item.isWave ? 0.72 : 0.85);
        for (let m = 0; m < item.mats.length; m++) {
          item.mats[m].opacity = op;
        }
      }
    }

    // Space-folding tesseract frames & brief milestone/photo glimpses during Journey warp
    if (this.temporalTunnelGroup.visible) {
      for (let i = 0; i < this.temporalTunnelItems.length; i++) {
        const item = this.temporalTunnelItems[i];
        item.mesh.position.z += dt * item.baseSpeed * (0.82 + warpIntensity * 2.1);
        if (item.isFrame) {
          item.mesh.rotation.z += dt * (i % 2 === 0 ? 1.55 : -1.55) * (1 + warpIntensity);
          item.mesh.rotation.x = Math.sin(elapsed * 2.2 + i) * 0.28 * warpIntensity;
        } else {
          item.mesh.rotation.y += dt * (i % 2 === 0 ? 0.55 : -0.55);
        }
        if (item.mesh.position.z > 2) {
          item.mesh.position.z -= 78;
        }
        (item.mesh.material as THREE.MeshBasicMaterial).opacity =
          warpIntensity * (item.isFrame ? 0.72 : 0.84);
      }
    }

    this.bloomPass.strength = (this.isCoarsePointer ? 0.42 : 0.6) + warpIntensity * 0.9;
    this.cinematicPass.uniforms.uChromatic.value = 0.001 + warpIntensity * 0.0135;
    this.cinematicPass.uniforms.uWarpFlash.value = flash;
    this.nebulaMesh.position.copy(this.camera.position);

    if (t >= warp.duration) {
      warp.portal.vortexUniforms.uActiveWarp.value = 0;
      this.wormholeRig.visible = false;
      this.memoryFlashGroup.visible = false;
      this.vaultTunnelGroup.visible = false;
      this.neuralTunnelGroup.visible = false;
      this.arenaTunnelGroup.visible = false;
      this.contactTunnelGroup.visible = false;
      this.temporalTunnelGroup.visible = false;
      this.wormholeUniforms.uWarpIntensity.value = 0;
      this.starUniforms.uWarp.value = 0;
      this.bloomPass.strength = this.isCoarsePointer ? 0.38 : 0.56;
      this.cinematicPass.uniforms.uChromatic.value = 0.0009;
      this.cinematicPass.uniforms.uWarpFlash.value = 0;
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
      const done = warp.onComplete;
      this.activeWarp = null;
      done();
    }
  }

  /**
   * Throttled, dirty-checked desktop raycasting (zero wasted CPU on touchscreens
   * or static frames, plus smooth hover hysteresis).
   */
  private updateRaycasting(): void {
    if (this.activeWarp || this.isCoarsePointer || this.scrollCurrent < 0.045) {
      if (this.hoveredPortalId !== null) {
        this.hoveredPortalId = null;
        this.renderer.domElement.style.cursor = 'default';
        this.callbacks.onPortalHoverChange?.(null);
      }
      return;
    }

    // Only raycast when pointer moved or every 3rd frame while scrolling
    const isScrolling = Math.abs(this.scrollTarget - this.scrollCurrent) > 0.0005;
    if (!this.pointerDirty && !(isScrolling && this.frameCounter % 3 === 0)) {
      return;
    }
    this.pointerDirty = false;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);

    let nextId: string | null = null;
    if (hits.length > 0 && hits[0].distance < 78) {
      nextId = (hits[0].object.userData.portalId as string) || null;
    }

    if (nextId !== this.hoveredPortalId) {
      this.hoveredPortalId = nextId;
      const found = nextId ? this.portals.find((p) => p.def.id === nextId)?.def || null : null;
      this.renderer.domElement.style.cursor = found ? 'pointer' : 'default';
      this.callbacks.onPortalHoverChange?.(found);
    }
  }

  private updatePortalsAndProject(dt: number, elapsed: number): void {
    const width = this.viewportW;
    const height = this.viewportH;
    this.camera.getWorldDirection(this.tmpCamDir);

    for (let i = 0; i < this.portals.length; i++) {
      const p = this.portals[i];
      const isActiveHover = p.def.id === this.hoveredPortalId || p.def.id === this.focusedPortalId;
      p.hoverTarget = isActiveHover ? 1 : 0;
      p.hoverCurrent = damp(p.hoverCurrent, p.hoverTarget, 8.5, dt);

      p.vortexUniforms.uTime.value = elapsed;
      p.vortexUniforms.uHover.value = p.hoverCurrent;
      p.lensingUniforms.uTime.value = elapsed;

      p.group.position.y = p.basePosition.y + Math.sin(elapsed * 0.9 + p.def.seed) * 0.22;
      p.group.scale.setScalar(p.baseScale * (1 + p.hoverCurrent * 0.12));

      const spinBoost = 1 + p.hoverCurrent * 1.8;
      for (let r = 0; r < p.rings.length; r++) {
        const ring = p.rings[r];
        ring.object.rotation.x += ring.speed[0] * dt * spinBoost;
        ring.object.rotation.y += ring.speed[1] * dt * spinBoost;
        ring.object.rotation.z += ring.speed[2] * dt * spinBoost;
      }

      p.particles.rotation.z += dt * (0.42 + p.hoverCurrent * 1.5) * (i % 2 === 0 ? 1 : -1);

      // Project the BOTTOM rim of each 3D portal so its typography sits cleanly UNDERNEATH
      // the spinning rings without ever overlapping the portal core or mixing with neighbors.
      const out = this.projectedBuffer[i];
      this.tmpToPortal.copy(p.group.position).sub(this.camera.position);
      const distance = this.tmpToPortal.length();
      const dot = this.tmpToPortal.normalize().dot(this.tmpCamDir);

      this.tmpProj
        .set(
          p.group.position.x,
          p.group.position.y - 3.45 * p.baseScale,
          p.group.position.z
        )
        .project(this.camera);

      const sx = (this.tmpProj.x * 0.5 + 0.5) * width;
      const sy = (-this.tmpProj.y * 0.5 + 0.5) * height;
      const inBounds = sx > -40 && sx < width + 40 && sy > 70 && sy < height + 40;
      const visible =
        !this.activeWarp &&
        dot > 0.38 &&
        distance > 6.0 &&
        distance < 32 &&
        inBounds &&
        this.scrollCurrent > 0.045;
      const proximity = visible ? Math.max(0, 1 - Math.abs(distance - 15.0) / 17.0) : 0;

      out.x = sx;
      out.y = sy;
      out.distance = distance;
      out.visible = visible;
      out.isHovered = isActiveHover;
      out.proximity = proximity;
    }

    this.callbacks.onFrame?.(this.scrollCurrent, this.projectedBuffer);
  }

  private setDynamicDpr(nextDpr: number): void {
    this.currentDpr = nextDpr;
    this.renderer.setPixelRatio(this.currentDpr);
    this.composer.setPixelRatio(this.currentDpr);
    this.starUniforms.uPixelRatio.value = this.currentDpr;
    for (let i = 0; i < this.galaxyUniforms.length; i++) {
      this.galaxyUniforms[i].uPixelRatio.value = this.currentDpr;
    }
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

      this.pacer.sample(rawMs, (nextDpr) => this.setDynamicDpr(nextDpr));

      // Uniforms
      this.nebulaUniforms.uTime.value = elapsed;
      this.starUniforms.uTime.value = elapsed;
      this.accretionUniforms.uTime.value = elapsed;
      this.lensingUniforms.uTime.value = elapsed;
      this.monolithUniforms.uTime.value = elapsed;
      this.cinematicPass.uniforms.uTime.value = elapsed;
      for (let i = 0; i < this.galaxyUniforms.length; i++) {
        this.galaxyUniforms[i].uTime.value = elapsed;
      }

      this.cosmicDust.rotation.z = elapsed * 0.007;

      if (!this.activeWarp) {
        this.updateCameraFromScroll(elapsed, dt);
        this.updateRaycasting();
      } else {
        this.updateActiveWarp(dt, elapsed);
      }

      this.updatePortalsAndProject(dt, elapsed);
      if (this.pacer.postProcessingEnabled) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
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
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerReset);
    document.removeEventListener('pointerleave', this.handlePointerReset);
    window.removeEventListener('blur', this.handlePointerReset);

    disposeThreeResources(this.scene, this.renderer, this.composer, this.container);
  }
}
