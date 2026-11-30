import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {
  NEXUS_CERT_NODES,
  NEXUS_CLUSTERS,
  NEXUS_SKILL_MAP,
  NEXUS_SKILL_NODES,
  NEXUS_SYNAPSES,
  type NeuralCertNode,
  type NeuralSkillNode,
  type NeuralSynapse,
} from '../config/neuralNexus';
import { CinematicPostShader, WORMHOLE_FRAGMENT_SHADER, WORMHOLE_VERTEX_SHADER } from './shaders';

export type NexusChamber = 'network' | 'verified' | 'return';

export interface NeuralNexusCallbacks {
  onSkillHover?: (skill: NeuralSkillNode | null) => void;
  onSkillSelect?: (skill: NeuralSkillNode) => void;
  onCertHover?: (cert: NeuralCertNode | null) => void;
  onCertSelect?: (cert: NeuralCertNode) => void;
  onScannerStep?: (clusterIndex: number, progress: number) => void;
  onScannerComplete?: () => void;
  onReturnPortalClick?: () => void;
  onHoverAnchorProjected?: (label: string, x: number, y: number, visible: boolean) => void;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

function easeInOutQuart(t: number): number {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------------------
// Custom GLSL Shaders for The Neural Nexus
// ---------------------------------------------------------------------------

const NEURAL_CORE_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;
  uniform float uTime;
  uniform float uPulse;

  void main() {
    vLocalPos = position;
    float ripple = sin(position.x * 4.5 + uTime * 2.4) *
                   cos(position.y * 4.5 - uTime * 2.0) *
                   sin(position.z * 4.5 + uTime * 1.7);
    vec3 displaced = position + normal * (ripple * 0.045 + uPulse * 0.08);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const NEURAL_CORE_FRAG = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;
  uniform float uTime;
  uniform float uPulse;
  uniform float uScanBoost;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPos);
    float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.4);

    float lattice = abs(sin(vLocalPos.x * 9.0 + uTime * 1.8) *
                        sin(vLocalPos.y * 9.0 - uTime * 1.4) *
                        sin(vLocalPos.z * 9.0 + uTime * 1.2));
    float energy = smoothstep(0.18, 0.72, lattice);

    vec3 deepBlue = vec3(0.02, 0.09, 0.24);
    vec3 electricBlue = vec3(0.16, 0.48, 0.98);
    vec3 neonCyan = vec3(0.0, 0.92, 1.0);
    vec3 silverCore = vec3(0.86, 0.97, 1.0);

    vec3 col = mix(deepBlue, electricBlue, energy * 0.85);
    col = mix(col, neonCyan, fresnel * 0.95);
    col += silverCore * (pow(fresnel, 3.2) * 0.7 + uPulse * 0.48 + uScanBoost * 0.35);

    gl_FragColor = vec4(col, 0.96);
  }
`;

const CIRCUIT_FLOOR_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CIRCUIT_FLOOR_FRAG = /* glsl */ `
  varying vec3 vWorldPos;
  uniform float uTime;
  uniform float uScanRadius;
  uniform float uScanAlpha;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float dist = length(p);
    float fade = 1.0 - smoothstep(10.0, 48.0, dist);

    // Primary macro grid (semiconductor bus lines)
    vec2 g1 = abs(fract(p * 0.35 - 0.5) - 0.5) / fwidth(p * 0.35);
    float line1 = 1.0 - min(min(g1.x, g1.y), 1.0);

    // Fine PCB sub-grid
    vec2 g2 = abs(fract(p * 1.4 - 0.5) - 0.5) / fwidth(p * 1.4);
    float line2 = (1.0 - min(min(g2.x, g2.y), 1.0)) * 0.32;

    // Procedural PCB trace pads & traveling data pulses along orthogonal buses
    vec2 cell = floor(p * 0.35);
    float rnd = hash21(cell);
    vec2 cellUv = fract(p * 0.35) - 0.5;
    float pad = smoothstep(0.11, 0.04, length(cellUv)) * step(0.62, rnd);

    float pulseX = smoothstep(0.92, 1.0, sin(p.x * 0.8 - uTime * 2.6 + rnd * 6.28)) * line1;
    float pulseZ = smoothstep(0.92, 1.0, sin(p.y * 0.8 + uTime * 2.1 + rnd * 6.28)) * line1;

    // Concentric radial rings around the Neural Core
    float radialRing = smoothstep(0.06, 0.0, abs(fract(dist * 0.18 - uTime * 0.04) - 0.5)) * 0.25;

    // Skill Scanner expanding holographic wave
    float scanRing = smoothstep(1.35, 0.0, abs(dist - uScanRadius)) * uScanAlpha;

    vec3 obsidian = vec3(0.008, 0.014, 0.032);
    vec3 traceBlue = vec3(0.06, 0.24, 0.52);
    vec3 traceCyan = vec3(0.0, 0.88, 1.0);
    vec3 scanCol = vec3(0.45, 0.96, 1.0);

    vec3 col = obsidian;
    col += traceBlue * (line1 * 0.38 + line2 * 0.28 + radialRing);
    col += traceCyan * (pad * 0.65 + (pulseX + pulseZ) * 0.85);
    col += scanCol * scanRing * 1.65;

    float alpha = clamp(fade * (0.65 + line1 * 0.25 + scanRing * 0.6), 0.0, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`;

// ---------------------------------------------------------------------------
// Runtime Node Handles
// ---------------------------------------------------------------------------

interface SkillNodeRuntime {
  def: NeuralSkillNode;
  group: THREE.Group;
  crystal: THREE.Mesh;
  crystalMat: THREE.MeshStandardMaterial;
  bezel: THREE.Mesh;
  bezelMat: THREE.MeshStandardMaterial;
  halo: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  badge: THREE.Sprite;
  badgeMat: THREE.SpriteMaterial;
  hitMesh: THREE.Mesh;
  basePos: THREE.Vector3;
  energy: number;
  targetEnergy: number;
  dimFactor: number;
  targetDim: number;
  scanFlash: number;
}

interface CertNodeRuntime {
  def: NeuralCertNode;
  group: THREE.Group;
  frameMat: THREE.MeshStandardMaterial;
  screenMat: THREE.MeshBasicMaterial;
  glowMat: THREE.MeshBasicMaterial;
  hitMesh: THREE.Mesh;
  basePos: THREE.Vector3;
  highlight: number;
}

interface SynapseRuntime {
  def: NeuralSynapse;
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  fromVec: THREE.Vector3;
  toVec: THREE.Vector3;
  baseColor: THREE.Color;
  activeColor: THREE.Color;
  currentOpacity: number;
  pulseBoost: number;
}

interface SignalPacket {
  synapseIdx: number;
  t: number;
  speed: number;
  scale: number;
}

interface CertBurstPulse {
  from: THREE.Vector3;
  to: THREE.Vector3;
  progress: number;
  speed: number;
  synapseIdx: number;
}

interface ReturnWarpState {
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  startQuat: THREE.Quaternion;
  startFov: number;
  midpointFired: boolean;
  onMidpoint: () => void;
  onComplete: () => void;
}

export class NeuralNexusEngine {
  private container: HTMLElement;
  private callbacks: NeuralNexusCallbacks;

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

  // Camera state (single unified damped orbital + chamber controller)
  private activeChamber: NexusChamber = 'network';
  private selectedSkillId: string | null = null;
  private selectedCertId: string | null = null;
  private hoveredKind: 'skill' | 'cert' | 'return' | null = null;
  private hoveredId: string | null = null;
  private activeCategoryFilter: string | null = null;

  private orbitYawTarget = 0;
  private orbitYaw = 0;
  private orbitPitchTarget = 0.14;
  private orbitPitch = 0.14;
  private pointerTarget = new THREE.Vector2(0, 0);
  private pointerSmooth = new THREE.Vector2(0, 0);
  private pointerNdc = new THREE.Vector2(99, 99);
  private pointerDirty = false;

  private dragActive = false;
  private dragPointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragLastX = 0;
  private dragLastY = 0;
  private dragMaxDist = 0;

  private camPosCurrent = new THREE.Vector3(0, 2.2, 16.2);
  private camLookCurrent = new THREE.Vector3(0, 0.2, 0);
  private introProgress = 0;

  // Interactive Scene Groups & Uniforms
  private raycaster = new THREE.Raycaster();
  private hitMeshes: THREE.Object3D[] = [];

  private coreGroup!: THREE.Group;
  private coreUniforms!: {
    uTime: { value: number };
    uPulse: { value: number };
    uScanBoost: { value: number };
  };
  private coreRings: { obj: THREE.Object3D; speed: [number, number, number] }[] = [];
  private corePulseDecay = 0;

  private floorUniforms!: {
    uTime: { value: number };
    uScanRadius: { value: number };
    uScanAlpha: { value: number };
  };

  private scanShell!: THREE.Mesh;
  private scanShellMat!: THREE.MeshBasicMaterial;
  private scannerActive = false;
  private scannerElapsed = 0;
  private readonly scannerDuration = 3.8;
  private lastScannedCluster = -1;

  private skillNodes: SkillNodeRuntime[] = [];
  private certNodes: CertNodeRuntime[] = [];
  private synapses: SynapseRuntime[] = [];

  // GPU-instanced electrical pulses traveling along synapses
  private packetMesh!: THREE.InstancedMesh;
  private packets: SignalPacket[] = [];
  private burstPulses: CertBurstPulse[] = [];

  // Ambient data particles & return gate
  private dataParticles!: THREE.Points;
  private returnPortalGroup!: THREE.Group;
  private returnPortalRings: THREE.Object3D[] = [];
  private returnHitMesh!: THREE.Mesh;

  // Reverse Digital Hyperspace Warp Rig
  private wormholeRig!: THREE.Group;
  private wormholeUniforms!: {
    uTime: { value: number };
    uWarpProgress: { value: number };
    uWarpIntensity: { value: number };
    uColorA: { value: THREE.Color };
    uColorB: { value: THREE.Color };
  };
  private tunnelRings: THREE.Mesh[] = [];
  private returnWarp: ReturnWarpState | null = null;

  // Scratch math (zero per-frame heap allocations)
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();
  private tmpProj = new THREE.Vector3();
  private tmpMat4 = new THREE.Matrix4();
  private tmpQuat = new THREE.Quaternion();
  private tmpScale = new THREE.Vector3();
  private tmpColor = new THREE.Color();
  private tmpDir = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: NeuralNexusCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isCoarsePointer =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.viewportW = width;
    this.viewportH = height;

    const deviceDpr = window.devicePixelRatio || 1;
    this.maxDpr = Math.min(deviceDpr, this.isCoarsePointer ? 1.5 : 1.75);
    this.currentDpr = Math.min(deviceDpr, this.isCoarsePointer ? 1.25 : 1.5);

    // 1. WebGL Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
      depth: true,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // 2. Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#02050e');
    this.scene.fog = new THREE.FogExp2('#02050e', 0.018);

    this.baseFov = this.computeResponsiveFov(width, height);
    this.camera = new THREE.PerspectiveCamera(this.baseFov, width / height, 0.1, 220);
    this.camera.position.set(0, 3.6, 22.0);
    this.scene.add(this.camera);

    // 3. Post-Processing (half-res bloom + crisp cinematic vignette)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5))),
      this.isCoarsePointer ? 0.36 : 0.58,
      0.52,
      0.28
    );
    this.composer.addPass(this.bloomPass);
    this.cinematicPass = new ShaderPass(CinematicPostShader);
    this.cinematicPass.uniforms.uChromatic.value = 0.0007;
    this.composer.addPass(this.cinematicPass);

    // 4. Construct Neural Nexus Architecture
    this.setupLighting();
    this.buildCircuitDeckAndArchitecture();
    this.buildNeuralCore();
    this.buildSkillNodes();
    this.buildVerifiedKnowledgeChamber();
    this.buildSynapsesAndPackets();
    this.buildScanWaveShell();
    this.buildAmbientDataParticles();
    this.buildReturnPortal();
    this.buildReverseHyperspaceRig();

    // 5. Precompile shaders (including hidden reverse hyperspace rig)
    this.wormholeRig.visible = true;
    this.renderer.compile(this.scene, this.camera);
    this.wormholeRig.visible = false;

    this.bindEvents();
    this.start();
  }

  private computeResponsiveFov(width: number, height: number): number {
    const aspect = width / Math.max(1, height);
    if (aspect < 0.72) return 68;
    if (aspect < 1.05) return 60;
    return 52;
  }

  private setupLighting(): void {
    this.scene.add(new THREE.AmbientLight('#8bd8ff', 0.55));

    const coreLight = new THREE.PointLight('#00e5ff', 3.4, 34, 1.4);
    coreLight.position.set(0, 0.2, 0);
    this.scene.add(coreLight);

    const topKey = new THREE.DirectionalLight('#dbeafe', 1.25);
    topKey.position.set(8, 16, 12);
    this.scene.add(topKey);

    const verifiedLight = new THREE.PointLight('#38bdf8', 2.8, 26, 1.4);
    verifiedLight.position.set(0, 2.5, -13.2);
    this.scene.add(verifiedLight);

    const rimBlue = new THREE.DirectionalLight('#3b82f6', 0.9);
    rimBlue.position.set(-14, -6, -18);
    this.scene.add(rimBlue);
  }

  private buildCircuitDeckAndArchitecture(): void {
    this.floorUniforms = {
      uTime: { value: 0 },
      uScanRadius: { value: 0 },
      uScanAlpha: { value: 0 },
    };

    const floorMat = new THREE.ShaderMaterial({
      vertexShader: CIRCUIT_FLOOR_VERT,
      fragmentShader: CIRCUIT_FLOOR_FRAG,
      uniforms: this.floorUniforms,
      transparent: true,
      depthWrite: false,
    });

    const deckGeo = new THREE.PlaneGeometry(110, 110, 1, 1);
    const floorMesh = new THREE.Mesh(deckGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -5.2;
    this.scene.add(floorMesh);

    const ceilMesh = new THREE.Mesh(deckGeo, floorMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.y = 7.4;
    this.scene.add(ceilMesh);

    // GPU-Instanced Infinite-Depth Architectural Silicon Monolith Pillars
    const pillarCount = this.isCoarsePointer ? 32 : 64;
    const pillarGeo = new THREE.BoxGeometry(0.45, 13.5, 0.45);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#0b1324',
      emissive: '#072448',
      emissiveIntensity: 0.55,
      metalness: 0.9,
      roughness: 0.26,
    });
    const instPillars = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < pillarCount; i++) {
      const ring = i < pillarCount * 0.5 ? 18.5 : 29.0;
      const idxInRing = i % (pillarCount / 2);
      const angle = (idxInRing / (pillarCount / 2)) * Math.PI * 2 + (ring > 20 ? 0.14 : 0);
      const r = ring + (i % 3) * 1.8;
      dummy.position.set(Math.cos(angle) * r, 1.0, Math.sin(angle) * r - 2.0);
      dummy.rotation.set(0, -angle, 0);
      dummy.scale.set(1, 0.75 + (i % 4) * 0.2, 1);
      dummy.updateMatrix();
      instPillars.setMatrixAt(i, dummy.matrix);
    }
    instPillars.instanceMatrix.needsUpdate = true;
    this.scene.add(instPillars);
  }

  private buildNeuralCore(): void {
    this.coreGroup = new THREE.Group();
    this.coreUniforms = {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uScanBoost: { value: 0 },
    };

    // Inner GLSL Neural Plasma Sphere
    const coreSphere = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.18, 4),
      new THREE.ShaderMaterial({
        vertexShader: NEURAL_CORE_VERT,
        fragmentShader: NEURAL_CORE_FRAG,
        uniforms: this.coreUniforms,
        transparent: true,
      })
    );
    this.coreGroup.add(coreSphere);

    // Wireframe neural geodesic lattice shell
    const latticeShell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.52, 1),
      new THREE.MeshBasicMaterial({
        color: '#00e5ff',
        wireframe: true,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
      })
    );
    this.coreGroup.add(latticeShell);

    const silverMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      emissive: '#38bdf8',
      emissiveIntensity: 0.65,
      metalness: 0.92,
      roughness: 0.18,
    });
    const cyanRingMat = new THREE.MeshStandardMaterial({
      color: '#00e5ff',
      emissive: '#00e5ff',
      emissiveIntensity: 1.5,
      metalness: 0.85,
      roughness: 0.16,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#0d1526',
      emissive: '#0c2748',
      emissiveIntensity: 0.45,
      metalness: 0.94,
      roughness: 0.22,
    });

    const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.042, 12, 84), cyanRingMat);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(2.18, 0.028, 12, 84), silverMat);
    ringB.rotation.x = Math.PI * 0.32;
    const ringC = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.055, 8, 8), darkMetalMat);
    ringC.rotation.y = Math.PI * 0.25;

    // Segmented holographic telemetry arc
    const arcHolder = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Mesh(
        new THREE.TorusGeometry(2.74, 0.02, 8, 20, Math.PI * 0.19),
        i % 2 === 0 ? cyanRingMat : silverMat
      );
      seg.rotation.z = (i / 6) * Math.PI * 2;
      arcHolder.add(seg);
    }

    this.coreGroup.add(ringA, ringB, ringC, arcHolder);
    this.coreRings.push(
      { obj: latticeShell, speed: [0.16, 0.24, 0.1] },
      { obj: ringA, speed: [0.22, 0.35, -0.18] },
      { obj: ringB, speed: [-0.28, 0.18, 0.34] },
      { obj: ringC, speed: [0.12, -0.26, 0.2] },
      { obj: arcHolder, speed: [0.08, 0.14, -0.42] }
    );

    this.scene.add(this.coreGroup);
  }

  private createSymbolBadgeTexture(symbol: string, accentHex: string, inProgress: boolean): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 256, 128);
      // Translucent futuristic pill plate
      const r = 20;
      ctx.beginPath();
      ctx.roundRect(14, 20, 228, 88, r);
      ctx.fillStyle = inProgress ? 'rgba(28, 19, 4, 0.78)' : 'rgba(3, 14, 30, 0.78)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = accentHex;
      ctx.stroke();

      // Corner accent dot
      ctx.beginPath();
      ctx.arc(42, 64, 7, 0, Math.PI * 2);
      ctx.fillStyle = accentHex;
      ctx.fill();

      // Crisp symbol text
      ctx.fillStyle = '#f0f9ff';
      ctx.font = '700 44px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(symbol, 138, 66);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private buildSkillNodes(): void {
    const crystalGeo = new THREE.OctahedronGeometry(0.36, 0);
    const bezelGeo = new THREE.TorusGeometry(0.56, 0.032, 10, 36);
    const haloGeo = new THREE.RingGeometry(0.62, 0.72, 32);
    const hitGeo = new THREE.SphereGeometry(0.95, 14, 14);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    NEXUS_SKILL_NODES.forEach((def) => {
      const group = new THREE.Group();
      group.position.set(...def.position);

      const accentColor = new THREE.Color(def.color);

      const crystalMat = new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: def.inProgress ? 1.5 : 1.15,
        metalness: 0.72,
        roughness: 0.18,
        transparent: true,
        opacity: 0.94,
      });
      const crystal = new THREE.Mesh(crystalGeo, crystalMat);

      const bezelMat = new THREE.MeshStandardMaterial({
        color: '#dbeafe',
        emissive: accentColor,
        emissiveIntensity: 0.65,
        metalness: 0.9,
        roughness: 0.2,
        transparent: true,
        opacity: 0.88,
      });
      const bezel = new THREE.Mesh(bezelGeo, bezelMat);

      const haloMat = new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);

      const badgeTex = this.createSymbolBadgeTexture(def.symbol, def.color, def.inProgress);
      const badgeMat = new THREE.SpriteMaterial({
        map: badgeTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const badge = new THREE.Sprite(badgeMat);
      badge.position.set(0, 0.92, 0);
      badge.scale.set(1.38, 0.69, 1);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData = { kind: 'skill', id: def.id };

      group.add(crystal, bezel, halo, badge, hitMesh);
      this.scene.add(group);
      this.hitMeshes.push(hitMesh);

      this.skillNodes.push({
        def,
        group,
        crystal,
        crystalMat,
        bezel,
        bezelMat,
        halo,
        haloMat,
        badge,
        badgeMat,
        hitMesh,
        basePos: new THREE.Vector3(...def.position),
        energy: 0,
        targetEnergy: 0,
        dimFactor: 1,
        targetDim: 1,
        scanFlash: 0,
      });
    });
  }

  /**
   * Renders a crisp high-DPI holographic credential texture containing ONLY real
   * certification fields from `portfolioData.certifications` (issuer, title, date, tags).
   */
  private createCertPanelTexture(node: NeuralCertNode): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 1024, 640);
      grad.addColorStop(0, '#041226');
      grad.addColorStop(0.55, '#071b36');
      grad.addColorStop(1, '#020b18');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1024, 640);

      // Subtle holographic scanlines
      ctx.fillStyle = 'rgba(0, 229, 255, 0.045)';
      for (let y = 0; y < 640; y += 8) {
        ctx.fillRect(0, y, 1024, 2);
      }

      // Outer precision frame
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.72)';
      ctx.lineWidth = 5;
      ctx.strokeRect(24, 24, 976, 592);

      // Inner hairline
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(42, 42, 940, 556);

      // Header metadata
      ctx.fillStyle = '#00e5ff';
      ctx.font = '700 22px ui-monospace, monospace';
      ctx.fillText('VERIFIED KNOWLEDGE · CREDENTIAL RECORD', 76, 106);

      // Issuer badge
      ctx.fillStyle = '#7dd3fc';
      ctx.font = '700 30px system-ui, -apple-system, sans-serif';
      ctx.fillText(node.cert.issuer.toUpperCase(), 76, 174);

      // Wrap real title cleanly across lines
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 48px system-ui, -apple-system, sans-serif';
      const words = node.cert.title.split(' ');
      let line = '';
      let yCursor = 248;
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > 860 && line) {
          ctx.fillText(line, 76, yCursor);
          line = word;
          yCursor += 58;
        } else {
          line = test;
        }
      }
      if (line) ctx.fillText(line, 76, yCursor);

      // Date row
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 24px ui-monospace, monospace';
      ctx.fillText(`ISSUED ${node.cert.date.toUpperCase()}`, 76, 428);

      // Real tags row
      let tagX = 76;
      const tagY = 474;
      ctx.font = '600 20px ui-monospace, monospace';
      node.cert.tags.forEach((tag) => {
        const w = ctx.measureText(tag).width + 32;
        if (tagX + w > 940) return;
        ctx.fillStyle = 'rgba(0, 229, 255, 0.14)';
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(tagX, tagY, w, 40, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e0f7ff';
        ctx.fillText(tag, tagX + 16, tagY + 27);
        tagX += w + 14;
      });

      // Footer prompt
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 20px ui-monospace, monospace';
      ctx.fillText('TAP PANEL TO INSPECT & VERIFY CREDENTIAL ↗', 76, 566);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private buildVerifiedKnowledgeChamber(): void {
    // Architectural holographic halo arch marking Verified Knowledge chamber
    const chamberArch = new THREE.Mesh(
      new THREE.TorusGeometry(6.8, 0.045, 12, 84, Math.PI),
      new THREE.MeshBasicMaterial({
        color: '#00e5ff',
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
      })
    );
    chamberArch.position.set(0, -1.6, -14.2);
    this.scene.add(chamberArch);

    const frameGeo = new THREE.BoxGeometry(5.15, 3.25, 0.1);
    const screenGeo = new THREE.PlaneGeometry(4.92, 3.06);
    const hitGeo = new THREE.BoxGeometry(5.35, 3.45, 0.8);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    NEXUS_CERT_NODES.forEach((def, idx) => {
      const group = new THREE.Group();
      group.position.set(...def.position);
      group.rotation.y = NEXUS_CERT_NODES.length > 1 ? (idx === 0 ? 0.16 : -0.16) : 0;

      const frameMat = new THREE.MeshStandardMaterial({
        color: '#1e293b',
        emissive: '#0284c7',
        emissiveIntensity: 0.55,
        metalness: 0.92,
        roughness: 0.18,
      });
      const frame = new THREE.Mesh(frameGeo, frameMat);

      const tex = this.createCertPanelTexture(def);
      const screenMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.96,
      });
      const screenFront = new THREE.Mesh(screenGeo, screenMat);
      screenFront.position.z = 0.062;

      const screenBack = new THREE.Mesh(screenGeo, screenMat);
      screenBack.position.z = -0.062;
      screenBack.rotation.y = Math.PI;

      const glowMat = new THREE.MeshBasicMaterial({
        color: '#00e5ff',
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glowBorder = new THREE.Mesh(new THREE.PlaneGeometry(5.36, 3.44), glowMat);
      glowBorder.position.z = -0.02;

      // Floating pedestal light cone below each credential monolith
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(1.4, 3.6, 24, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#00e5ff',
          transparent: true,
          opacity: 0.075,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      beam.position.y = -3.45;

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData = { kind: 'cert', id: def.id };

      group.add(frame, screenFront, screenBack, glowBorder, beam, hitMesh);
      this.scene.add(group);
      this.hitMeshes.push(hitMesh);

      this.certNodes.push({
        def,
        group,
        frameMat,
        screenMat,
        glowMat,
        hitMesh,
        basePos: new THREE.Vector3(...def.position),
        highlight: 0,
      });
    });
  }

  private buildSynapsesAndPackets(): void {
    NEXUS_SYNAPSES.forEach((syn) => {
      const fromVec = new THREE.Vector3(...syn.from);
      const toVec = new THREE.Vector3(...syn.to);
      const geo = new THREE.BufferGeometry().setFromPoints([fromVec, toVec]);
      const baseColor = new THREE.Color(syn.color);
      const activeColor = new THREE.Color('#a5f3fc');

      const mat = new THREE.LineBasicMaterial({
        color: baseColor.clone(),
        transparent: true,
        opacity: syn.kind === 'core-skill' ? 0.3 : 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const line = new THREE.Line(geo, mat);
      this.scene.add(line);

      this.synapses.push({
        def: syn,
        line,
        mat,
        fromVec,
        toVec,
        baseColor,
        activeColor,
        currentOpacity: mat.opacity,
        pulseBoost: 0,
      });
    });

    // GPU-instanced electrical energy packets racing along synapses
    const packetCount = this.isCoarsePointer ? 64 : 112;
    const pktGeo = new THREE.OctahedronGeometry(0.085, 0);
    pktGeo.scale(1, 1, 2.4);
    const pktMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.packetMesh = new THREE.InstancedMesh(pktGeo, pktMat, packetCount);
    this.packetMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < packetCount; i++) {
      this.packets.push({
        synapseIdx: i % Math.max(1, this.synapses.length),
        t: Math.random(),
        speed: 0.22 + Math.random() * 0.36,
        scale: 0.75 + Math.random() * 0.65,
      });
      this.packetMesh.setColorAt(i, this.tmpColor.set(i % 3 === 0 ? '#7dd3fc' : '#00e5ff'));
    }
    if (this.packetMesh.instanceColor) {
      this.packetMesh.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.packetMesh);
  }

  private buildScanWaveShell(): void {
    this.scanShellMat = new THREE.MeshBasicMaterial({
      color: '#00e5ff',
      wireframe: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.scanShell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 2), this.scanShellMat);
    this.scanShell.visible = false;
    this.scene.add(this.scanShell);
  }

  private buildAmbientDataParticles(): void {
    const count = this.isCoarsePointer ? 550 : 1200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c1 = new THREE.Color('#00e5ff');
    const c2 = new THREE.Color('#3b82f6');
    const c3 = new THREE.Color('#cbd5e1');

    for (let i = 0; i < count; i++) {
      const r = 3.5 + Math.random() * 24;
      const a = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 12.5;
      positions[i * 3 + 2] = Math.sin(a) * r - 3.5;

      const pick = i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : c3;
      colors[i * 3] = pick.r;
      colors[i * 3 + 1] = pick.g;
      colors[i * 3 + 2] = pick.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.dataParticles = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.08,
        vertexColors: true,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scene.add(this.dataParticles);
  }

  private buildReturnPortal(): void {
    this.returnPortalGroup = new THREE.Group();
    this.returnPortalGroup.position.set(0, 0.3, 14.5);

    const cyanMat = new THREE.MeshStandardMaterial({
      color: '#00e5ff',
      emissive: '#00e5ff',
      emissiveIntensity: 1.4,
      metalness: 0.85,
      roughness: 0.16,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 1.25,
      metalness: 0.88,
      roughness: 0.18,
    });

    const outer = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.055, 12, 64), cyanMat);
    const mid = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.035, 8, 8), goldMat);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.92, 48),
      new THREE.MeshBasicMaterial({
        color: '#082f49',
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
      })
    );

    this.returnHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 14, 14),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.returnHitMesh.userData = { kind: 'return', id: 'return-portal' };

    this.returnPortalGroup.add(outer, mid, disc, this.returnHitMesh);
    this.returnPortalRings.push(outer, mid);
    this.scene.add(this.returnPortalGroup);
    this.hitMeshes.push(this.returnHitMesh);
  }

  private buildReverseHyperspaceRig(): void {
    this.wormholeRig = new THREE.Group();
    this.wormholeRig.visible = false;

    this.wormholeUniforms = {
      uTime: { value: 0 },
      uWarpProgress: { value: 0 },
      uWarpIntensity: { value: 0 },
      uColorA: { value: new THREE.Color('#00e5ff') },
      uColorB: { value: new THREE.Color('#3b82f6') },
    };

    const tunnelGeo = new THREE.CylinderGeometry(4.2, 1.2, 84, 32, 36, true);
    tunnelGeo.rotateX(Math.PI / 2);
    tunnelGeo.translate(0, 0, -39);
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

    const ringGeo = new THREE.TorusGeometry(3.1, 0.04, 6, 8);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#00e5ff' : '#3b82f6',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const r = new THREE.Mesh(ringGeo, mat);
      r.position.z = -5 - i * 5.4;
      r.rotation.z = (i * Math.PI) / 8;
      this.wormholeRig.add(r);
      this.tunnelRings.push(r);
    }

    this.camera.add(this.wormholeRig);
  }

  // ---------------------------------------------------------------------------
  // Public Control API
  // ---------------------------------------------------------------------------

  public setChamber(chamber: NexusChamber): void {
    this.activeChamber = chamber;
    if (chamber === 'verified') {
      this.selectedSkillId = null;
    } else if (chamber === 'return') {
      this.selectedSkillId = null;
      this.selectedCertId = null;
    }
  }

  public setSelectedSkill(skillId: string | null): void {
    this.selectedSkillId = skillId;
    if (skillId) {
      this.selectedCertId = null;
      this.activeChamber = 'network';
      this.corePulseDecay = 0.85;
      // Boost connected synapses immediately
      this.synapses.forEach((syn) => {
        if (syn.def.fromId === skillId || syn.def.toId === skillId) {
          syn.pulseBoost = 1.0;
        }
      });
    }
  }

  public setSelectedCert(certId: string | null): void {
    this.selectedCertId = certId;
    if (certId) {
      this.selectedSkillId = null;
      this.corePulseDecay = 1.0;
      this.triggerCertEnergyWave(certId);
    }
  }

  public setCategoryFilter(categoryId: string | null): void {
    this.activeCategoryFilter = categoryId;
  }

  /**
   * Fires a high-energy cyan pulse wave from the Central Neural Core -> Selected Certificate
   * -> All associated skill nodes!
   */
  public triggerCertEnergyWave(certId: string): void {
    this.corePulseDecay = 1.0;
    this.synapses.forEach((syn, idx) => {
      if (syn.def.toId === certId || syn.def.fromId === certId) {
        syn.pulseBoost = 1.25;
        this.burstPulses.push({
          from: syn.fromVec.clone(),
          to: syn.toVec.clone(),
          progress: 0,
          speed: syn.def.kind === 'core-cert' ? 1.5 : 1.05,
          synapseIdx: idx,
        });
      }
    });
  }

  /**
   * Activates the holographic Skill Scanner wave sweeping outward from the central core
   * across every real skill cluster and certification in sequence.
   */
  public triggerSkillScanner(): boolean {
    if (this.scannerActive || this.returnWarp) return false;
    this.scannerActive = true;
    this.scannerElapsed = 0;
    this.lastScannedCluster = -1;
    this.corePulseDecay = 1.0;
    this.scanShell.visible = true;
    return true;
  }

  public triggerReturnWarp(onMidpoint: () => void, onComplete: () => void): boolean {
    if (this.returnWarp) return false;
    this.wormholeRig.visible = true;
    this.returnWarp = {
      elapsed: 0,
      duration: 1.72,
      startPos: this.camera.position.clone(),
      startQuat: this.camera.quaternion.clone(),
      startFov: this.camera.fov,
      midpointFired: false,
      onMidpoint,
      onComplete,
    };
    return true;
  }

  // ---------------------------------------------------------------------------
  // Unified Pointer + Touch Interaction (Drag Orbit + Crisp Tap Selection)
  // ---------------------------------------------------------------------------

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('orientationchange', this.handleResize, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', this.handlePointerCancel, { passive: true });
  }

  private handleVisibilityChange = (): void => {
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
    this.isCoarsePointer =
      window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    const deviceDpr = window.devicePixelRatio || 1;
    this.maxDpr = Math.min(deviceDpr, this.isCoarsePointer ? 1.5 : 1.75);
    this.currentDpr = Math.min(this.currentDpr, this.maxDpr);

    this.baseFov = this.computeResponsiveFov(width, height);
    this.camera.aspect = width / height;
    if (!this.returnWarp) {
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
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.returnWarp) return;
    if (this.dragPointerId !== null) return;
    this.dragActive = true;
    this.dragPointerId = e.pointerId;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;
    this.dragMaxDist = 0;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.returnWarp) return;

    const nx = THREE.MathUtils.clamp((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
    const ny = THREE.MathUtils.clamp(-(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1, -1, 1);

    if (e.pointerType === 'mouse') {
      this.pointerTarget.set(nx, ny);
      this.pointerNdc.set(nx, ny);
      this.pointerDirty = true;
    }

    if (this.dragActive && e.pointerId === this.dragPointerId) {
      const dx = e.clientX - this.dragLastX;
      const dy = e.clientY - this.dragLastY;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      const totalDist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
      if (totalDist > this.dragMaxDist) this.dragMaxDist = totalDist;

      if (this.activeChamber === 'network' && totalDist > 6) {
        this.orbitYawTarget = THREE.MathUtils.clamp(this.orbitYawTarget - dx * 0.0052, -1.25, 1.25);
        this.orbitPitchTarget = THREE.MathUtils.clamp(this.orbitPitchTarget + dy * 0.004, -0.35, 0.58);
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.returnWarp) return;
    if (e.pointerId !== this.dragPointerId) return;

    const wasTap = this.dragMaxDist < 12 && e.target === this.renderer.domElement;
    this.dragActive = false;
    this.dragPointerId = null;

    if (!wasTap) return;

    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;
    this.pointerNdc.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);

    if (hits.length > 0) {
      const { kind, id } = hits[0].object.userData as { kind: string; id: string };
      if (kind === 'skill') {
        const found = NEXUS_SKILL_MAP.get(id);
        if (found) {
          this.setSelectedSkill(found.id);
          this.callbacks.onSkillSelect?.(found);
        }
      } else if (kind === 'cert') {
        const found = NEXUS_CERT_NODES.find((c) => c.id === id);
        if (found) {
          this.setSelectedCert(found.id);
          this.callbacks.onCertSelect?.(found);
        }
      } else if (kind === 'return') {
        this.callbacks.onReturnPortalClick?.();
      }
    }
  };

  private handlePointerCancel = (): void => {
    this.dragActive = false;
    this.dragPointerId = null;
  };

  // ---------------------------------------------------------------------------
  // Main 120Hz Synchronized Animation Loop
  // ---------------------------------------------------------------------------

  private start(): void {
    const tick = (nowMs: number) => {
      if (this.disposed || this.isPaused) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);

      const rawDtMs = nowMs - this.lastFrameMs;
      this.lastFrameMs = nowMs;
      const dt = Math.min(0.05, Math.max(0.001, rawDtMs * 0.001));
      const elapsed = (nowMs - this.startTimeMs) * 0.001;
      this.frameCounter++;

      this.updateAdaptiveDpr(rawDtMs);

      if (this.returnWarp) {
        this.updateReturnWarp(dt, elapsed);
      } else {
        this.updateScanner(dt);
        this.updateCamera(dt, elapsed);
        this.updateRaycasting();
        this.updateSceneEntities(dt, elapsed);
      }

      this.composer.render();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private updateAdaptiveDpr(rawDtMs: number): void {
    if (rawDtMs > 0.5 && rawDtMs < 120) {
      this.emaFrameMs = this.emaFrameMs * 0.92 + rawDtMs * 0.08;
    }
    if (this.frameCounter % 45 !== 0) return;

    if (this.emaFrameMs > 18.5 && this.currentDpr > this.minDpr) {
      this.highLoadFrames++;
      this.lowLoadFrames = 0;
      if (this.highLoadFrames >= 2) {
        this.currentDpr = Math.max(this.minDpr, Number((this.currentDpr - 0.15).toFixed(2)));
        this.renderer.setPixelRatio(this.currentDpr);
        this.highLoadFrames = 0;
      }
    } else if (this.emaFrameMs < 10.2 && this.currentDpr < this.maxDpr) {
      this.lowLoadFrames++;
      this.highLoadFrames = 0;
      if (this.lowLoadFrames >= 4) {
        this.currentDpr = Math.min(this.maxDpr, Number((this.currentDpr + 0.1).toFixed(2)));
        this.renderer.setPixelRatio(this.currentDpr);
        this.lowLoadFrames = 0;
      }
    }
  }

  private updateScanner(dt: number): void {
    if (!this.scannerActive) {
      this.floorUniforms.uScanAlpha.value = damp(this.floorUniforms.uScanAlpha.value, 0, 6, dt);
      this.coreUniforms.uScanBoost.value = damp(this.coreUniforms.uScanBoost.value, 0, 5, dt);
      return;
    }

    this.scannerElapsed += dt;
    const progress = THREE.MathUtils.clamp(this.scannerElapsed / this.scannerDuration, 0, 1);
    const radius = progress * 24.0;

    this.floorUniforms.uScanRadius.value = radius;
    this.floorUniforms.uScanAlpha.value = Math.sin(progress * Math.PI) * 1.1;
    this.coreUniforms.uScanBoost.value = Math.sin(progress * Math.PI);

    this.scanShell.scale.setScalar(Math.max(1.2, radius * 0.62));
    this.scanShell.rotation.y += dt * 0.7;
    this.scanShellMat.opacity = Math.sin(progress * Math.PI) * 0.24;

    // Illuminate skill nodes & clusters as the wave physically crosses their distance from the core
    this.skillNodes.forEach((n) => {
      const d = n.basePos.length();
      if (Math.abs(radius - d) < 2.2) {
        n.scanFlash = 1.0;
      }
    });

    const clusterIdx = Math.min(
      NEXUS_CLUSTERS.length - 1,
      Math.floor(progress * NEXUS_CLUSTERS.length)
    );
    if (clusterIdx !== this.lastScannedCluster) {
      this.lastScannedCluster = clusterIdx;
      this.callbacks.onScannerStep?.(clusterIdx, progress);
    }

    if (progress >= 1) {
      this.scannerActive = false;
      this.scanShell.visible = false;
      this.callbacks.onScannerComplete?.();
    }
  }

  private updateCamera(dt: number, elapsed: number): void {
    this.introProgress = Math.min(1, this.introProgress + dt * 0.85);
    const introEase = easeOutCubic(this.introProgress);

    this.orbitYaw = damp(this.orbitYaw, this.orbitYawTarget, 6.2, dt);
    this.orbitPitch = damp(this.orbitPitch, this.orbitPitchTarget, 6.2, dt);
    this.pointerSmooth.x = damp(this.pointerSmooth.x, this.pointerTarget.x, 5.2, dt);
    this.pointerSmooth.y = damp(this.pointerSmooth.y, this.pointerTarget.y, 5.2, dt);

    const aspect = this.viewportW / Math.max(1, this.viewportH);
    const isPortrait = aspect < 0.78;
    const hasDrawerOpen = Boolean(this.selectedSkillId || this.selectedCertId);

    if (this.activeChamber === 'verified') {
      const dist = isPortrait ? 10.6 : 7.8;
      this.tmpPos.set(
        this.pointerSmooth.x * 0.85,
        (isPortrait ? 0.2 : 0.75) + this.pointerSmooth.y * 0.4,
        -13.2 + dist
      );
      this.tmpLook.set(0, isPortrait ? -0.9 : 0.25, -13.2);
    } else if (this.activeChamber === 'return') {
      const dist = isPortrait ? 9.2 : 7.4;
      this.tmpPos.set(this.pointerSmooth.x * 0.55, 0.45 + this.pointerSmooth.y * 0.3, 14.5 - dist);
      this.tmpLook.set(0, isPortrait ? -0.35 : 0.3, 14.5);
    } else {
      // Neural Network Chamber
      const selectedNode = this.selectedSkillId
        ? this.skillNodes.find((s) => s.def.id === this.selectedSkillId)
        : null;

      if (selectedNode) {
        // Smoothly focus toward the selected skill node while keeping the neural core visible in frame!
        const p = selectedNode.basePos;
        const focusDist = isPortrait ? 9.6 : 7.6;
        this.tmpDir.copy(p).normalize();
        this.tmpPos.set(
          p.x * 0.62 + this.pointerSmooth.x * 0.45,
          p.y * 0.58 + (isPortrait ? 0.55 : 0.6) + this.pointerSmooth.y * 0.32,
          p.z + focusDist
        );
        this.tmpLook.set(
          p.x * 0.55,
          p.y * 0.52 - (isPortrait && hasDrawerOpen ? 1.45 : 0.1),
          p.z * 0.45
        );
      } else {
        const radius = isPortrait ? 18.8 : 14.8;
        const yaw = this.orbitYaw + Math.sin(elapsed * 0.14) * 0.08 + this.pointerSmooth.x * 0.18;
        const pitch = this.orbitPitch + this.pointerSmooth.y * 0.12;
        const dist = THREE.MathUtils.lerp(radius + 6.5, radius, introEase);

        this.tmpPos.set(
          Math.sin(yaw) * Math.cos(pitch) * dist,
          Math.sin(pitch) * dist + (isPortrait ? 0.65 : 0.45),
          Math.cos(yaw) * Math.cos(pitch) * dist
        );
        this.tmpLook.set(0, isPortrait ? -0.55 : 0.05, -0.4);
      }
    }

    const posAlpha = 1 - Math.exp(-5.4 * dt);
    this.camPosCurrent.lerp(this.tmpPos, posAlpha);
    this.camLookCurrent.lerp(this.tmpLook, posAlpha);

    this.camera.position.copy(this.camPosCurrent);
    this.tmpMat4.lookAt(this.camera.position, this.camLookCurrent, WORLD_UP);
    this.tmpQuat.setFromRotationMatrix(this.tmpMat4);
    this.camera.quaternion.slerp(this.tmpQuat, 1 - Math.exp(-9.0 * dt));
  }

  private updateRaycasting(): void {
    if (this.isCoarsePointer || this.dragActive || !this.pointerDirty) return;
    this.pointerDirty = false;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);

    let nextKind: 'skill' | 'cert' | 'return' | null = null;
    let nextId: string | null = null;

    if (hits.length > 0 && hits[0].distance < 42) {
      const data = hits[0].object.userData as { kind: 'skill' | 'cert' | 'return'; id: string };
      nextKind = data.kind;
      nextId = data.id;
    }

    if (nextId !== this.hoveredId || nextKind !== this.hoveredKind) {
      this.hoveredKind = nextKind;
      this.hoveredId = nextId;
      this.renderer.domElement.style.cursor = nextId ? 'pointer' : 'grab';

      if (nextKind === 'skill' && nextId) {
        this.callbacks.onSkillHover?.(NEXUS_SKILL_MAP.get(nextId) ?? null);
        this.callbacks.onCertHover?.(null);
      } else if (nextKind === 'cert' && nextId) {
        this.callbacks.onCertHover?.(NEXUS_CERT_NODES.find((c) => c.id === nextId) ?? null);
        this.callbacks.onSkillHover?.(null);
      } else {
        this.callbacks.onSkillHover?.(null);
        this.callbacks.onCertHover?.(null);
      }
    }
  }

  private updateSceneEntities(dt: number, elapsed: number): void {
    this.floorUniforms.uTime.value = elapsed;
    this.coreUniforms.uTime.value = elapsed;
    this.corePulseDecay = Math.max(0, this.corePulseDecay - dt * 1.15);
    this.coreUniforms.uPulse.value = this.corePulseDecay;

    // Spin Central Neural Core & Rings
    for (let i = 0; i < this.coreRings.length; i++) {
      const r = this.coreRings[i];
      const boost = 1 + this.corePulseDecay * 1.6 + (this.scannerActive ? 1.4 : 0);
      r.obj.rotation.x += r.speed[0] * dt * boost;
      r.obj.rotation.y += r.speed[1] * dt * boost;
      r.obj.rotation.z += r.speed[2] * dt * boost;
    }

    // Determine currently focused skill or cert for pathway illumination
    const focusSkillId =
      this.selectedSkillId ?? (this.hoveredKind === 'skill' ? this.hoveredId : null);
    const focusSkill = focusSkillId ? NEXUS_SKILL_MAP.get(focusSkillId) ?? null : null;

    const focusCertId =
      this.selectedCertId ?? (this.hoveredKind === 'cert' ? this.hoveredId : null);
    const focusCert = focusCertId
      ? NEXUS_CERT_NODES.find((c) => c.id === focusCertId) ?? null
      : null;

    const hasFocus = Boolean(focusSkill || focusCert || this.activeCategoryFilter);

    // Update all 15 Skill Nodes
    let projectedLabel = '';
    let projectedX = 0;
    let projectedY = 0;
    let projectedVisible = false;

    for (let i = 0; i < this.skillNodes.length; i++) {
      const n = this.skillNodes[i];
      const isDirect = focusSkill?.id === n.def.id;
      const isConnectedSkill = Boolean(focusSkill?.connectedSkillIds.includes(n.def.id));
      const isCertLinked = Boolean(focusCert?.relatedSkillIds.includes(n.def.id));
      const isCategoryMatch =
        !this.activeCategoryFilter || n.def.categoryId === this.activeCategoryFilter;

      n.scanFlash = Math.max(0, n.scanFlash - dt * 1.3);

      const isLit = isDirect || isConnectedSkill || isCertLinked || n.scanFlash > 0.05;
      n.targetEnergy = isDirect ? 1.0 : isConnectedSkill || isCertLinked ? 0.65 : n.scanFlash;
      n.targetDim =
        !hasFocus || isLit || (this.activeCategoryFilter && isCategoryMatch && !focusSkill && !focusCert)
          ? 1.0
          : 0.24;

      n.energy = damp(n.energy, n.targetEnergy, 8.0, dt);
      n.dimFactor = damp(n.dimFactor, n.targetDim, 7.0, dt);

      // Gentle levitation + spin
      n.group.position.y = n.basePos.y + Math.sin(elapsed * 1.15 + i * 0.7) * 0.14;
      n.crystal.rotation.y += dt * (0.75 + n.energy * 2.2);
      n.crystal.rotation.x += dt * (0.35 + n.energy * 1.1);
      n.bezel.rotation.z -= dt * (0.5 + n.energy * 1.6);
      n.bezel.lookAt(this.camera.position);
      n.halo.lookAt(this.camera.position);

      const goldPulse = n.def.inProgress ? 0.55 + Math.sin(elapsed * 3.4 + i) * 0.45 : 0;
      const scale = 1.0 + n.energy * 0.28 + goldPulse * 0.06;
      n.group.scale.setScalar(scale);

      n.crystalMat.emissiveIntensity =
        (n.def.inProgress ? 1.2 + goldPulse * 0.9 : 1.05) * n.dimFactor + n.energy * 1.6;
      n.crystalMat.opacity = THREE.MathUtils.lerp(0.28, 0.98, n.dimFactor);
      n.bezelMat.opacity = THREE.MathUtils.lerp(0.2, 0.92, n.dimFactor);
      n.haloMat.opacity = (0.28 + n.energy * 0.55 + goldPulse * 0.22) * n.dimFactor;
      n.badgeMat.opacity = THREE.MathUtils.lerp(0.24, 0.98, n.dimFactor);

      // Project hovered skill label cleanly to HUD pill
      if (this.hoveredKind === 'skill' && this.hoveredId === n.def.id) {
        this.tmpProj.copy(n.group.position);
        this.tmpProj.y -= 0.78;
        this.tmpProj.project(this.camera);
        if (this.tmpProj.z < 1) {
          projectedLabel = n.def.name;
          projectedX = (this.tmpProj.x * 0.5 + 0.5) * this.viewportW;
          projectedY = (-this.tmpProj.y * 0.5 + 0.5) * this.viewportH;
          projectedVisible = true;
        }
      }
    }

    // Update Verified Knowledge Certificate Monoliths
    for (let i = 0; i < this.certNodes.length; i++) {
      const c = this.certNodes[i];
      const isSelected = focusCert?.id === c.def.id;
      const isSkillLinked = Boolean(focusSkill?.relatedCertIds.includes(c.def.id));
      const targetH = isSelected ? 1.0 : isSkillLinked ? 0.72 : 0;
      c.highlight = damp(c.highlight, targetH, 7.5, dt);

      c.group.position.y = c.basePos.y + Math.sin(elapsed * 0.85 + i * 1.8) * 0.12;
      c.group.scale.setScalar(1 + c.highlight * 0.06);
      c.frameMat.emissiveIntensity = 0.45 + c.highlight * 1.15;
      c.glowMat.opacity = 0.22 + c.highlight * 0.5;

      if (this.hoveredKind === 'cert' && this.hoveredId === c.def.id) {
        this.tmpProj.copy(c.group.position);
        this.tmpProj.y -= 2.05;
        this.tmpProj.project(this.camera);
        if (this.tmpProj.z < 1) {
          projectedLabel = `${c.def.cert.issuer} · ${c.def.cert.title}`;
          projectedX = (this.tmpProj.x * 0.5 + 0.5) * this.viewportW;
          projectedY = (-this.tmpProj.y * 0.5 + 0.5) * this.viewportH;
          projectedVisible = true;
        }
      }
    }

    this.callbacks.onHoverAnchorProjected?.(
      projectedLabel,
      projectedX,
      projectedY,
      projectedVisible
    );

    // Update Synapses dynamic glow
    for (let i = 0; i < this.synapses.length; i++) {
      const syn = this.synapses[i];
      syn.pulseBoost = Math.max(0, syn.pulseBoost - dt * 1.2);

      const activeBySkill =
        focusSkill &&
        (syn.def.fromId === focusSkill.id || syn.def.toId === focusSkill.id);
      const activeByCert =
        focusCert &&
        (syn.def.fromId === focusCert.id || syn.def.toId === focusCert.id);

      let targetOp = syn.def.kind === 'core-skill' ? 0.28 : 0.18;
      if (activeBySkill || activeByCert) {
        targetOp = 0.92;
      } else if (hasFocus) {
        targetOp = 0.06;
      }
      targetOp = Math.min(1, targetOp + syn.pulseBoost * 0.65);

      syn.currentOpacity = damp(syn.currentOpacity, targetOp, 8.5, dt);
      syn.mat.opacity = syn.currentOpacity;
      syn.mat.color
        .copy(syn.baseColor)
        .lerp(syn.activeColor, activeBySkill || activeByCert ? 0.72 : syn.pulseBoost * 0.7);
    }

    // Update GPU-Instanced Traveling Electrical Signals
    for (let i = this.burstPulses.length - 1; i >= 0; i--) {
      this.burstPulses[i].progress += dt * this.burstPulses[i].speed;
      if (this.burstPulses[i].progress >= 1) {
        this.burstPulses.splice(i, 1);
      }
    }

    const totalPackets = this.packets.length;
    for (let i = 0; i < totalPackets; i++) {
      const pkt = this.packets[i];
      // First N slots display active certificate energy burst waves if firing
      if (i < this.burstPulses.length) {
        const bp = this.burstPulses[i];
        this.tmpPos.lerpVectors(bp.from, bp.to, bp.progress);
        this.tmpMat4.lookAt(bp.from, bp.to, WORLD_UP);
        this.tmpQuat.setFromRotationMatrix(this.tmpMat4);
        this.tmpScale.setScalar(2.4);
        this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.packetMesh.setMatrixAt(i, this.tmpMat4);
        continue;
      }

      const syn = this.synapses[pkt.synapseIdx];
      if (!syn) continue;

      const isHot = syn.currentOpacity > 0.55;
      pkt.t += dt * pkt.speed * (isHot ? 2.4 : 1.0);
      if (pkt.t > 1) {
        pkt.t -= 1;
      }

      this.tmpPos.lerpVectors(syn.fromVec, syn.toVec, pkt.t);
      this.tmpMat4.lookAt(syn.fromVec, syn.toVec, WORLD_UP);
      this.tmpQuat.setFromRotationMatrix(this.tmpMat4);
      const s = pkt.scale * (isHot ? 1.55 : syn.currentOpacity < 0.1 ? 0.35 : 0.85);
      this.tmpScale.setScalar(s);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.packetMesh.setMatrixAt(i, this.tmpMat4);
    }
    this.packetMesh.instanceMatrix.needsUpdate = true;

    // Gentle drift of ambient particles & spin of Return Portal
    this.dataParticles.rotation.y = elapsed * 0.024;
    if (this.returnPortalRings.length >= 2) {
      this.returnPortalRings[0].rotation.z = elapsed * 0.45;
      this.returnPortalRings[1].rotation.z = -elapsed * 0.62;
    }
  }

  private updateReturnWarp(dt: number, elapsed: number): void {
    const warp = this.returnWarp;
    if (!warp) return;

    warp.elapsed += dt;
    const t = warp.elapsed;
    const u = THREE.MathUtils.clamp(t / warp.duration, 0, 1);

    const warpIn = easeInOutQuart(THREE.MathUtils.clamp((t - 0.12) / 0.42, 0, 1));
    const warpOut = 1 - easeOutCubic(THREE.MathUtils.clamp((t - 1.3) / 0.42, 0, 1));
    const intensity = Math.min(warpIn, warpOut);

    this.camera.fov = THREE.MathUtils.lerp(warp.startFov, this.baseFov + 30, intensity);
    this.camera.updateProjectionMatrix();

    this.wormholeUniforms.uTime.value = elapsed;
    this.wormholeUniforms.uWarpIntensity.value = intensity;
    this.wormholeUniforms.uWarpProgress.value = intensity;

    for (let i = 0; i < this.tunnelRings.length; i++) {
      const r = this.tunnelRings[i];
      (r.material as THREE.MeshBasicMaterial).opacity = intensity * 0.68;
      r.position.z += dt * 48 * (0.9 + intensity * 2.2);
      r.rotation.z += dt * (i % 2 === 0 ? 1.8 : -1.8);
      if (r.position.z > 2) r.position.z -= 14 * 5.4;
    }

    let flash = 0;
    if (t >= 1.05 && t <= 1.32) {
      flash = easeInOutQuart((t - 1.05) / 0.27);
    } else if (t > 1.32) {
      flash = 1 - easeOutCubic(THREE.MathUtils.clamp((t - 1.32) / 0.4, 0, 1));
    }

    this.bloomPass.strength = (this.isCoarsePointer ? 0.36 : 0.58) + intensity * 0.85;
    this.cinematicPass.uniforms.uChromatic.value = 0.0007 + intensity * 0.012;
    this.cinematicPass.uniforms.uWarpFlash.value = flash;

    if (t >= 1.24 && !warp.midpointFired) {
      warp.midpointFired = true;
      warp.onMidpoint();
    }

    if (u >= 1) {
      this.wormholeRig.visible = false;
      this.cinematicPass.uniforms.uWarpFlash.value = 0;
      const done = warp.onComplete;
      this.returnWarp = null;
      done();
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) {
        (obj as THREE.Mesh).geometry.dispose();
      }
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });

    this.composer.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
