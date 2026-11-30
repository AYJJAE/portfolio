import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {
  VAULT_EXHIBITS,
  type ArtifactArchetype,
  type VaultExhibitStop,
} from '../config/legacyVault';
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
// LEGACY VAULT CUSTOM ARCHITECTURAL SHADERS (REFLECTIVE FLOOR & VOLUMETRIC BEAMS)
// ============================================================================
const VAULT_FLOOR_VERTEX = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const VAULT_FLOOR_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uIllumination;
uniform float uCameraZ;
varying vec3 vWorldPos;

void main() {
  vec2 p = vWorldPos.xz;
  float distCam = abs(vWorldPos.z - uCameraZ);
  float depthFade = smoothstep(82.0, 6.0, distCam);

  // Machined black-titanium floor slabs with ultra-fine brushed silver seams
  vec2 grid = abs(fract(p * 0.25 - 0.5) - 0.5) / fwidth(p * 0.25);
  float seam = 1.0 - min(min(grid.x, grid.y), 1.0);

  // Dual illuminated champagne-gold floor guide rails running down the infinite boulevard
  float railLeft  = exp(-pow((p.x + 1.55) * 18.0, 2.0));
  float railRight = exp(-pow((p.x - 1.55) * 18.0, 2.0));
  float centerGuide = exp(-pow(p.x * 42.0, 2.0)) * 0.35;
  float pulse = 0.84 + 0.16 * sin(vWorldPos.z * 0.22 + uTime * 1.4);

  // Subtle metallic spotlight reflection pool along the corridor
  float spotPool = exp(-p.x * p.x * 0.045) * 0.28;

  // Warmer golden floor shift inside Wing II (Hall of Distinction: z < -138)
  float wingII = smoothstep(-132.0, -148.0, vWorldPos.z);

  vec3 obsidian = vec3(0.018, 0.02, 0.026);
  vec3 silver = vec3(0.32, 0.36, 0.42);
  vec3 gold = mix(vec3(0.84, 0.68, 0.32), vec3(0.96, 0.8, 0.42), wingII);

  vec3 col = obsidian;
  col += silver * seam * 0.14 * depthFade;
  col += mix(silver * 0.18, gold * 0.22, wingII) * spotPool * depthFade;
  col += gold * (railLeft + railRight + centerGuide) * 0.85 * pulse * depthFade;

  gl_FragColor = vec4(col * (0.18 + 0.82 * uIllumination), 1.0);
}
`;

const SPOTLIGHT_CONE_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const SPOTLIGHT_CONE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uIllumination;
uniform float uIntensity;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  float edge = pow(abs(dot(vNormal, vViewDir)), 1.6);
  float vertical = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
  float alpha = edge * vertical * uIntensity * uIllumination * 0.14;
  gl_FragColor = vec4(uColor, alpha);
}
`;

export interface VaultEngineCallbacks {
  onExhibitHoverChange?: (exhibit: VaultExhibitStop | null) => void;
  onExhibitSelect?: (exhibit: VaultExhibitStop) => void;
  onReturnPortalClick?: () => void;
  onReturnPortalProjected?: (x: number, y: number, visible: boolean) => void;
  onIntroComplete?: () => void;
}

interface ExhibitObject3D {
  def: VaultExhibitStop;
  group: THREE.Group;
  artifactGroup: THREE.Object3D;
  hitMesh: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  beamUniforms: { uIntensity: { value: number }; uIllumination: { value: number }; uColor: { value: THREE.Color } };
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

function damp(cur: number, target: number, lambda: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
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
 * Real-time 120Hz 3D Legacy Vault Exhibition Hall WebGL Engine (Phase 03).
 * Features black-titanium instanced rib architecture, reflective illuminated floor,
 * volumetric spotlight cones, rotating atrium gyroscope, 9 holographic project exhibits,
 * 2 illuminated certification plaques, and an integrated 3D Reverse Return Portal.
 */
export class LegacyVaultEngine {
  private container: HTMLElement;
  private callbacks: VaultEngineCallbacks;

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

  // Grand Arrival illumination sequence (skippable immediately)
  private introActive = true;
  private introElapsed = 0;
  private readonly introDuration = 1.65;
  private illumination = 0.08;

  // Navigation & quaternion pointer state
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
  private hoveredExhibitId: string | null = null;
  private hoveredReturnPortal = false;

  // Scene elements
  private cameraSpline: THREE.CatmullRomCurve3;
  private floorUniforms!: {
    uTime: { value: number };
    uIllumination: { value: number };
    uCameraZ: { value: number };
  };
  private keyLights: THREE.Light[] = [];
  private atriumGyro!: THREE.Group;
  private dustPoints!: THREE.Points;
  private exhibits: ExhibitObject3D[] = [];

  // Return Portal at z = -194
  private returnPortalGroup!: THREE.Group;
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

  // Scratch math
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

  constructor(
    container: HTMLElement,
    initialProgress: number,
    skipInitialIntro: boolean,
    callbacks: VaultEngineCallbacks = {}
  ) {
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
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#07080c');
    this.scene.fog = new THREE.FogExp2('#07080c', 0.011);

    this.baseFov = this.computeResponsiveFov(width, height);
    this.camera = new THREE.PerspectiveCamera(this.baseFov, width / height, 0.1, 320);
    this.scene.add(this.camera);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5))),
      this.isCoarsePointer ? 0.34 : 0.48,
      0.58,
      0.34
    );
    this.composer.addPass(this.bloomPass);
    this.cinematicPass = new ShaderPass(CinematicPostShader);
    this.cinematicPass.uniforms.uVignette.value = 0.4;
    this.composer.addPass(this.cinematicPass);

    // Build exact 11-point camera spline aligned with Atrium, all 9 Projects, and Return Portal
    const splinePts: THREE.Vector3[] = VAULT_EXHIBITS.map((ex) => {
      if (ex.wing === 'atrium') return new THREE.Vector3(0, 2.0, 6);
      if (ex.wing === 'return') return new THREE.Vector3(0, 1.4, -138);
      const camX = ex.worldPosition[0] * 0.28;
      return new THREE.Vector3(camX, 1.65, ex.worldPosition[2] + 11.5);
    });
    this.cameraSpline = new THREE.CatmullRomCurve3(splinePts);

    this.setupLighting();
    this.buildReflectiveVaultFloor();
    this.buildMonumentalArchitecture();
    this.buildAtriumGyroscope();
    this.buildExhibits();
    this.buildReturnPortal();
    this.buildAtmosphericDust();
    this.buildReverseWormholeRig();

    this.applyResponsiveLayout(width, height);

    if (skipInitialIntro || initialProgress > 0.01) {
      this.introActive = false;
      this.illumination = 1.0;
      this.progressTarget = initialProgress;
      this.progressCurrent = initialProgress;
      this.snapCamera(initialProgress);
    } else {
      this.introActive = true;
      this.illumination = 0.08;
      this.camera.position.set(0, 3.6, 22);
      this.tmpMat4.lookAt(this.camera.position, new THREE.Vector3(0, 1.4, -12), WORLD_UP);
      this.camera.quaternion.setFromRotationMatrix(this.tmpMat4);
    }

    // Precompile all shaders (including wormhole) before frame 1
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
    // On portrait phones, center pedestals and lift artifacts cleanly into the upper half above the info card
    const xCompress = isPortrait ? 0.08 : THREE.MathUtils.clamp(aspect * 0.76, 0.45, 1.0);
    const yLift = isPortrait ? 1.25 : 0;
    const scaleFactor = isPortrait ? 0.68 : aspect < 1.05 ? 0.86 : 1.0;

    for (let i = 0; i < this.exhibits.length; i++) {
      const ex = this.exhibits[i];
      ex.basePos.set(
        ex.def.worldPosition[0] * xCompress,
        ex.def.worldPosition[1] + yLift,
        ex.def.worldPosition[2]
      );
      ex.baseScale = scaleFactor;
      ex.group.position.set(ex.basePos.x, ex.basePos.y, ex.basePos.z);
    }
  }

  private setupLighting(): void {
    const ambient = new THREE.AmbientLight('#c7d2e4', 0.42);
    this.scene.add(ambient);
    this.keyLights.push(ambient);

    const goldKey = new THREE.DirectionalLight('#f6dca0', 1.45);
    goldKey.position.set(10, 18, 12);
    this.scene.add(goldKey);
    this.keyLights.push(goldKey);

    const silverRim = new THREE.DirectionalLight('#b8cce0', 0.95);
    silverRim.position.set(-14, 10, -40);
    this.scene.add(silverRim);
    this.keyLights.push(silverRim);
  }

  private buildReflectiveVaultFloor(): void {
    this.floorUniforms = {
      uTime: { value: 0 },
      uIllumination: { value: this.illumination },
      uCameraZ: { value: 22 },
    };

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 260),
      new THREE.ShaderMaterial({
        vertexShader: VAULT_FLOOR_VERTEX,
        fragmentShader: VAULT_FLOOR_FRAGMENT,
        uniforms: this.floorUniforms,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -1.65, -96);
    this.scene.add(floor);
  }

  /**
   * Instanced monumental black-titanium vault rib arches + brushed-silver side
   * monoliths + champagne-gold overhead guide rails (zero CPU cost per frame!).
   */
  private buildMonumentalArchitecture(): void {
    const ribCount = 26;
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: '#12151c',
      metalness: 0.9,
      roughness: 0.28,
    });
    const goldTrimMat = new THREE.MeshBasicMaterial({
      color: '#d4af37',
      transparent: true,
      opacity: 0.55,
    });

    // Left & Right monumental vertical titanium pillars (instanced)
    const pillarGeo = new THREE.BoxGeometry(0.9, 13.5, 1.35);
    const leftPillars = new THREE.InstancedMesh(pillarGeo, titaniumMat, ribCount);
    const rightPillars = new THREE.InstancedMesh(pillarGeo, titaniumMat, ribCount);

    // Overhead spanning beams (instanced)
    const beamGeo = new THREE.BoxGeometry(19.5, 0.72, 1.25);
    const ceilingBeams = new THREE.InstancedMesh(beamGeo, titaniumMat, ribCount);

    // Champagne-gold vertical hairline accent strips on inner pillar faces
    const trimGeo = new THREE.BoxGeometry(0.06, 11.8, 0.06);
    const leftTrim = new THREE.InstancedMesh(trimGeo, goldTrimMat, ribCount);
    const rightTrim = new THREE.InstancedMesh(trimGeo, goldTrimMat, ribCount);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < ribCount; i++) {
      const z = 14 - i * 8.6;

      dummy.position.set(-9.4, 5.1, z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      leftPillars.setMatrixAt(i, dummy.matrix);

      dummy.position.set(9.4, 5.1, z);
      dummy.updateMatrix();
      rightPillars.setMatrixAt(i, dummy.matrix);

      dummy.position.set(0, 11.4, z);
      dummy.updateMatrix();
      ceilingBeams.setMatrixAt(i, dummy.matrix);

      dummy.position.set(-8.88, 4.4, z);
      dummy.updateMatrix();
      leftTrim.setMatrixAt(i, dummy.matrix);

      dummy.position.set(8.88, 4.4, z);
      dummy.updateMatrix();
      rightTrim.setMatrixAt(i, dummy.matrix);
    }

    this.scene.add(leftPillars, rightPillars, ceilingBeams, leftTrim, rightTrim);

    // Twin continuous champagne-gold overhead ceiling runners leading into infinite depth
    const runnerGeo = new THREE.BoxGeometry(0.08, 0.06, 240);
    const rLeft = new THREE.Mesh(runnerGeo, goldTrimMat);
    rLeft.position.set(-4.6, 10.9, -98);
    const rRight = new THREE.Mesh(runnerGeo, goldTrimMat);
    rRight.position.set(4.6, 10.9, -98);
    this.scene.add(rLeft, rRight);
  }

  private buildAtriumGyroscope(): void {
    this.atriumGyro = new THREE.Group();
    this.atriumGyro.position.set(0, 5.6, -5);

    const goldMat = new THREE.MeshStandardMaterial({
      color: '#e5c158',
      emissive: '#d4af37',
      emissiveIntensity: 0.9,
      metalness: 0.92,
      roughness: 0.16,
    });
    const silverMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      emissive: '#475569',
      emissiveIntensity: 0.35,
      metalness: 0.9,
      roughness: 0.2,
    });

    const g1 = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.055, 12, 84), goldMat);
    const g2 = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.04, 12, 72), silverMat);
    g2.rotation.x = Math.PI * 0.35;
    const g3 = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.032, 10, 64), goldMat);
    g3.rotation.y = Math.PI * 0.4;

    this.atriumGyro.add(g1, g2, g3);
    this.scene.add(this.atriumGyro);
  }

  private createArtifactSculpture(
    archetype: ArtifactArchetype | undefined,
    accentHex: string
  ): THREE.Group {
    const g = new THREE.Group();
    const accent = new THREE.Color(accentHex);

    const coreMat = new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 0.95,
      metalness: 0.88,
      roughness: 0.18,
    });
    const wireMat = new THREE.MeshBasicMaterial({
      color: accent,
      wireframe: true,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
    });
    const silverMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      emissive: '#64748b',
      emissiveIntensity: 0.45,
      metalness: 0.94,
      roughness: 0.18,
    });

    switch (archetype) {
      case 'flagship-knot': {
        // Peak Project DHVANI: monumental champagne-gold acoustic harmonic torus knot + dual rings
        g.add(new THREE.Mesh(new THREE.TorusKnotGeometry(0.95, 0.14, 96, 12, 2, 3), coreMat));
        const halo = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.03, 10, 64), silverMat);
        halo.rotation.x = Math.PI * 0.35;
        g.add(halo);
        break;
      }
      case 'crystal-octa': {
        g.add(new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), coreMat));
        g.add(new THREE.Mesh(new THREE.OctahedronGeometry(1.42, 0), wireMat));
        break;
      }
      case 'data-gyro': {
        const a = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.055, 10, 48), coreMat);
        const b = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.045, 10, 48), silverMat);
        b.rotation.x = Math.PI / 2;
        g.add(a, b, new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), coreMat));
        break;
      }
      case 'prism-ring': {
        g.add(new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.09, 6, 6), coreMat));
        g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 0), wireMat));
        break;
      }
      case 'bio-helix': {
        g.add(new THREE.Mesh(new THREE.TorusKnotGeometry(0.85, 0.09, 72, 8, 3, 4), coreMat));
        break;
      }
      case 'shield-cage': {
        g.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.88, 0), silverMat));
        g.add(new THREE.Mesh(new THREE.DodecahedronGeometry(1.32, 0), wireMat));
        break;
      }
      case 'orbit-core': {
        g.add(new THREE.Mesh(new THREE.SphereGeometry(0.58, 24, 24), coreMat));
        const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.035, 10, 56), silverMat);
        const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.035, 10, 56), coreMat);
        r1.rotation.x = 0.65;
        r2.rotation.y = 0.65;
        g.add(r1, r2);
        break;
      }
      case 'thermal-torus': {
        g.add(new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.22, 16, 48), coreMat));
        g.add(new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.025, 8, 48), wireMat));
        break;
      }
      case 'dna-lattice':
      default: {
        g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.92, 1), wireMat));
        g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), coreMat));
        break;
      }
    }

    return g;
  }

  /**
   * Builds all 9 Engineering Archive floating project pedestals & holographic artifacts.
   */
  private buildExhibits(): void {
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#151820',
      metalness: 0.92,
      roughness: 0.24,
    });
    const coneGeo = new THREE.ConeGeometry(3.2, 11.5, 24, 1, true);

    VAULT_EXHIBITS.forEach((def) => {
      if (def.wing !== 'projects') return;

      const group = new THREE.Group();
      group.position.set(...def.worldPosition);

      const accentColor = new THREE.Color(def.accentColor);
      const ringMat = new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 1.1,
        metalness: 0.9,
        roughness: 0.18,
      });

      const beamUniforms = {
        uColor: { value: accentColor.clone() },
        uIllumination: { value: this.illumination },
        uIntensity: { value: 0.85 },
      };
      const beam = new THREE.Mesh(
        coneGeo,
        new THREE.ShaderMaterial({
          vertexShader: SPOTLIGHT_CONE_VERTEX,
          fragmentShader: SPOTLIGHT_CONE_FRAGMENT,
          uniforms: beamUniforms,
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      beam.position.set(0, 4.4, 0);
      group.add(beam);

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.9, 0.55, 6), plinthMat);
      plinth.position.y = -1.35;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.04, 10, 6), ringMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = -1.04;
      group.add(plinth, collar);

      const artifactGroup = this.createArtifactSculpture(def.artifact, def.accentColor);
      artifactGroup.position.y = 1.45;
      group.add(artifactGroup);

      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 4.4, 3.8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 1.2;
      hitMesh.userData.exhibitId = def.id;
      group.add(hitMesh);

      this.scene.add(group);
      this.hitMeshes.push(hitMesh);
      this.exhibits.push({
        def,
        group,
        artifactGroup,
        hitMesh,
        ringMat,
        beamUniforms,
        basePos: new THREE.Vector3(...def.worldPosition),
        baseScale: 1,
        hoverCurrent: 0,
      });
    });
  }

  private buildReturnPortal(): void {
    this.returnPortalGroup = new THREE.Group();
    this.returnPortalGroup.position.set(0, 1.4, -152);

    this.returnVortexUniforms = {
      uTime: { value: 0 },
      uHover: { value: 0 },
      uActiveWarp: { value: 0 },
      uSeed: { value: 6.28 },
      uIsFuture: { value: 0 },
      uColorA: { value: new THREE.Color('#22d3ee') },
      uColorB: { value: new THREE.Color('#e5c158') },
      uCoreColor: { value: new THREE.Color('#050c18') },
    };

    const vortex = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 56),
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
      new THREE.CircleGeometry(2.3, 48),
      new THREE.MeshBasicMaterial({ color: '#040914', transparent: true, opacity: 0.82 })
    );
    backing.position.z = -0.05;
    this.returnPortalGroup.add(backing);

    this.returnLensingUniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#e5c158') },
    };
    const lens = new THREE.Mesh(
      new THREE.TorusGeometry(2.68, 0.16, 16, 72),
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
      color: '#e5c158',
      emissive: '#d4af37',
      emissiveIntensity: 1.35,
      metalness: 0.9,
      roughness: 0.18,
    });
    const cyanMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#06b6d4',
      emissiveIntensity: 1.35,
      metalness: 0.88,
      roughness: 0.2,
    });

    const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.96, 0.06, 10, 8), goldMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(3.32, 0.036, 12, 84), cyanMat);
    r2.rotation.x = 0.34;
    const r3 = new THREE.Mesh(new THREE.TorusGeometry(3.62, 0.025, 10, 72), goldMat);
    r3.rotation.y = -0.34;

    this.returnPortalGroup.add(r1, r2, r3);
    this.returnRings.push(
      { obj: r1, speed: [0, 0, -0.3] },
      { obj: r2, speed: [0.22, -0.3, 0.42] },
      { obj: r3, speed: [-0.16, 0.26, -0.3] }
    );

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(3.6, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.userData.isReturnPortal = true;
    this.returnPortalGroup.add(hit);
    this.hitMeshes.push(hit);

    this.scene.add(this.returnPortalGroup);
  }

  private buildAtmosphericDust(): void {
    const count = this.isCoarsePointer ? 650 : 1400;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const cGold = new THREE.Color('#f5d57a');
    const cSilver = new THREE.Color('#cbd5e1');

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = -1.2 + Math.random() * 11.5;
      positions[i * 3 + 2] = 16 - Math.random() * 218;

      const c = i % 3 === 0 ? cSilver : cGold;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.dustPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.075,
        vertexColors: true,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scene.add(this.dustPoints);
  }

  private buildReverseWormholeRig(): void {
    this.wormholeRig = new THREE.Group();
    this.wormholeRig.visible = false;

    this.wormholeUniforms = {
      uTime: { value: 0 },
      uWarpProgress: { value: 0 },
      uWarpIntensity: { value: 0 },
      uColorA: { value: new THREE.Color('#e5c158') },
      uColorB: { value: new THREE.Color('#22d3ee') },
    };

    const tunnelGeo = new THREE.CylinderGeometry(4.3, 1.2, 86, 36, 40, true);
    tunnelGeo.rotateX(Math.PI / 2);
    tunnelGeo.translate(0, 0, -40);
    this.wormholeRig.add(
      new THREE.Mesh(
        tunnelGeo,
        new THREE.ShaderMaterial({
          vertexShader: WORMHOLE_VERTEX_SHADER,
          fragmentShader: WORMHOLE_FRAGMENT_SHADER,
          uniforms: this.wormholeUniforms,
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );

    const ringGeo = new THREE.TorusGeometry(3.3, 0.048, 6, 6);
    for (let i = 0; i < 14; i++) {
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#e5c158' : '#22d3ee',
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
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
      this.starStreakSpeeds[i] = 46 + Math.random() * 58;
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
      if (this.hoveredExhibitId) {
        const ex = VAULT_EXHIBITS.find((v) => v.id === this.hoveredExhibitId);
        if (ex) this.callbacks.onExhibitSelect?.(ex);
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
        if (hits.length > 0 && hits[0].distance < 44) {
          const ud = hits[0].object.userData;
          if (ud.isReturnPortal) {
            this.callbacks.onReturnPortalClick?.();
          } else if (ud.exhibitId) {
            const ex = VAULT_EXHIBITS.find((v) => v.id === ud.exhibitId);
            if (ex) this.callbacks.onExhibitSelect?.(ex);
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
    if (this.hoveredExhibitId !== null) {
      this.hoveredExhibitId = null;
      this.callbacks.onExhibitHoverChange?.(null);
    }
    this.hoveredReturnPortal = false;
    this.renderer.domElement.style.cursor = 'default';
  };

  public skipIntro(): void {
    if (!this.introActive) return;
    this.introActive = false;
    this.illumination = 1.0;
    this.callbacks.onIntroComplete?.();
  }

  public setProgress(progress: number): void {
    if (this.introActive) this.skipIntro();
    this.progressTarget = THREE.MathUtils.clamp(progress, 0, 1);
  }

  public triggerReturnWarp(onMidpoint: () => void, onComplete: () => void): boolean {
    if (this.activeWarp) return false;
    if (this.introActive) this.skipIntro();

    const startPos = this.camera.position.clone();
    const portalPos = this.returnPortalGroup.position.clone();
    const dir = portalPos.clone().sub(startPos).normalize();

    this.wormholeRig.visible = true;
    this.renderer.domElement.style.cursor = 'default';

    this.activeWarp = {
      elapsed: 0,
      duration: 1.68,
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
    const lookT = Math.min(0.9999, t + 0.06);
    this.cameraSpline.getPointAt(t, this.tmpPos);
    this.cameraSpline.getPointAt(lookT, this.tmpLook);
    this.camera.position.copy(this.tmpPos);
    this.tmpMat4.lookAt(this.tmpPos, this.tmpLook, WORLD_UP);
    this.camera.quaternion.setFromRotationMatrix(this.tmpMat4);
  }

  private updateCamera(elapsed: number, dt: number): void {
    if (this.introActive) {
      this.introElapsed += dt;
      const u = THREE.MathUtils.clamp(this.introElapsed / this.introDuration, 0, 1);
      const eased = easeOutCubic(u);
      this.illumination = 0.08 + eased * 0.92;

      this.camera.position.set(0, 3.6 - eased * 1.6, 22 - eased * 16);
      this.tmpLook.set(0, 1.5, -12);
      this.tmpMat4.lookAt(this.camera.position, this.tmpLook, WORLD_UP);
      this.camera.quaternion.setFromRotationMatrix(this.tmpMat4);

      if (u >= 1) {
        this.introActive = false;
        this.illumination = 1.0;
        this.callbacks.onIntroComplete?.();
      }
      return;
    }

    this.progressCurrent = damp(this.progressCurrent, this.progressTarget, 6.4, dt);

    const pLambda = this.pointerActive ? 5.2 : 3.0;
    this.pointerSmooth.x = damp(this.pointerSmooth.x, this.pointerTarget.x, pLambda, dt);
    this.pointerSmooth.y = damp(this.pointerSmooth.y, this.pointerTarget.y, pLambda, dt);

    const wantsStab = this.hoveredExhibitId || this.hoveredReturnPortal ? 1 : 0;
    this.hoverStabilize = damp(this.hoverStabilize, wantsStab, 6.0, dt);
    const sway = 1 - this.hoverStabilize * 0.65;

    const t = THREE.MathUtils.clamp(this.progressCurrent, 0.0001, 0.999);
    const lookT = Math.min(0.9999, t + 0.06);
    this.cameraSpline.getPointAt(t, this.tmpPos);
    this.cameraSpline.getPointAt(lookT, this.tmpLook);

    this.tmpPos.x += this.pointerSmooth.x * 0.62 * sway + Math.sin(elapsed * 0.28) * 0.05;
    this.tmpPos.y += this.pointerSmooth.y * 0.34 * sway + Math.cos(elapsed * 0.22) * 0.04;
    this.camera.position.copy(this.tmpPos);

    this.tmpMat4.lookAt(this.tmpPos, this.tmpLook, WORLD_UP);
    this.tmpBaseQuat.setFromRotationMatrix(this.tmpMat4);

    this.tmpYawQuat.setFromAxisAngle(AXIS_Y, -this.pointerSmooth.x * 0.072 * sway);
    this.tmpPitchQuat.setFromAxisAngle(AXIS_X, this.pointerSmooth.y * 0.045 * sway);
    this.tmpRollQuat.setFromAxisAngle(AXIS_Z, -this.pointerSmooth.x * 0.02 * sway);

    this.tmpTargetQuat
      .copy(this.tmpBaseQuat)
      .multiply(this.tmpYawQuat)
      .multiply(this.tmpPitchQuat)
      .multiply(this.tmpRollQuat);

    this.camera.quaternion.slerp(this.tmpTargetQuat, 1 - Math.exp(-10 * dt));
  }

  private updateReverseWarp(dt: number, elapsed: number): void {
    const warp = this.activeWarp;
    if (!warp) return;

    warp.elapsed += dt;
    const t = warp.elapsed;

    const approachU = THREE.MathUtils.clamp(t / 0.54, 0, 1);
    const warpIn = easeInOutQuart(THREE.MathUtils.clamp((t - 0.4) / 0.38, 0, 1));
    const warpOut = 1 - easeOutCubic(THREE.MathUtils.clamp((t - 1.24) / 0.44, 0, 1));
    const intensity = Math.min(warpIn, warpOut);

    const breachPos = warp.portalPos.clone().addScaledVector(warp.dir, 1.5);
    this.camera.position.lerpVectors(warp.startPos, breachPos, easeInCubic(approachU));
    this.tmpMat4.lookAt(this.camera.position, warp.portalPos, WORLD_UP);
    this.tmpBaseQuat.setFromRotationMatrix(this.tmpMat4);
    this.tmpRollQuat.setFromAxisAngle(AXIS_Z, -0.2 * intensity);
    this.tmpBaseQuat.multiply(this.tmpRollQuat);
    this.camera.quaternion.slerp(this.tmpBaseQuat, 1 - Math.exp(-13 * dt));

    this.camera.fov = warp.startFov + intensity * 30;
    this.camera.updateProjectionMatrix();

    let flash = 0;
    if (t >= 1.0 && t <= 1.24) flash = easeInCubic((t - 1.0) / 0.24);
    else if (t > 1.24) flash = 1 - easeOutCubic(THREE.MathUtils.clamp((t - 1.24) / 0.44, 0, 1));

    if (t >= 1.21 && !warp.midpointFired) {
      warp.midpointFired = true;
      warp.onMidpoint();
    }

    this.returnVortexUniforms.uActiveWarp.value = Math.min(1, approachU * 1.4);
    this.wormholeUniforms.uTime.value = -elapsed * 1.2;
    this.wormholeUniforms.uWarpIntensity.value = intensity;
    this.wormholeUniforms.uWarpProgress.value = intensity;
    this.starStreakMat.opacity = intensity * 0.9;

    const speed = 1 + intensity * 2.2;
    for (let i = 0; i < this.tunnelRings.length; i++) {
      const ring = this.tunnelRings[i];
      (ring.material as THREE.MeshBasicMaterial).opacity = intensity * 0.58;
      ring.position.z -= dt * 38 * speed;
      ring.rotation.z -= dt * (i % 2 === 0 ? 1.5 : -1.5) * speed;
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

    this.bloomPass.strength = 0.5 + intensity * 0.9;
    this.cinematicPass.uniforms.uChromatic.value = 0.001 + intensity * 0.013;
    this.cinematicPass.uniforms.uWarpFlash.value = flash;

    if (t >= warp.duration) {
      const done = warp.onComplete;
      this.activeWarp = null;
      done();
    }
  }

  private updateRaycasting(): void {
    if (this.activeWarp || this.isCoarsePointer || this.introActive) return;
    const isMoving = Math.abs(this.progressTarget - this.progressCurrent) > 0.0005;
    if (!this.pointerDirty && !(isMoving && this.frameCounter % 3 === 0)) return;
    this.pointerDirty = false;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);

    let nextExId: string | null = null;
    let nextReturn = false;

    if (hits.length > 0 && hits[0].distance < 42) {
      const ud = hits[0].object.userData;
      if (ud.isReturnPortal) nextReturn = true;
      else if (ud.exhibitId) nextExId = ud.exhibitId as string;
    }

    if (nextExId !== this.hoveredExhibitId) {
      this.hoveredExhibitId = nextExId;
      const found = nextExId ? VAULT_EXHIBITS.find((v) => v.id === nextExId) || null : null;
      this.callbacks.onExhibitHoverChange?.(found);
    }
    this.hoveredReturnPortal = nextReturn;
    this.renderer.domElement.style.cursor = nextExId || nextReturn ? 'pointer' : 'default';
  }

  private updateSceneObjects(dt: number, elapsed: number): void {
    // Sync architectural illumination across floor, beams, and lights
    this.floorUniforms.uTime.value = elapsed;
    this.floorUniforms.uIllumination.value = this.illumination;
    this.floorUniforms.uCameraZ.value = this.camera.position.z;

    if (this.keyLights.length >= 3) {
      this.keyLights[0].intensity = 0.12 + 0.36 * this.illumination;
      this.keyLights[1].intensity = 0.2 + 1.3 * this.illumination;
      this.keyLights[2].intensity = 0.15 + 0.85 * this.illumination;
    }

    // Rotate monumental Atrium Gyroscope
    this.atriumGyro.children[0].rotation.z = elapsed * 0.18;
    this.atriumGyro.children[1].rotation.y = -elapsed * 0.28;
    this.atriumGyro.children[2].rotation.x = elapsed * 0.34;

    // Animate all Project Artifacts & Certificate Display Frames
    for (let i = 0; i < this.exhibits.length; i++) {
      const ex = this.exhibits[i];
      const isHovered = ex.def.id === this.hoveredExhibitId;
      ex.hoverCurrent = damp(ex.hoverCurrent, isHovered ? 1 : 0, 8.0, dt);

      ex.beamUniforms.uIllumination.value = this.illumination;
      ex.beamUniforms.uIntensity.value = 0.8 + ex.hoverCurrent * 0.7;
      ex.ringMat.emissiveIntensity = (0.95 + ex.hoverCurrent * 0.9) * this.illumination;
      ex.group.scale.setScalar(ex.baseScale);

      if (ex.def.wing === 'projects') {
        ex.artifactGroup.position.y = 1.45 + Math.sin(elapsed * 1.15 + i) * 0.14 + ex.hoverCurrent * 0.18;
        ex.artifactGroup.rotation.y += dt * (0.42 + ex.hoverCurrent * 1.15);
        ex.artifactGroup.rotation.x = Math.sin(elapsed * 0.6 + i) * 0.14;
      } else {
        ex.artifactGroup.position.y = 1.7 + Math.sin(elapsed * 0.85 + i) * 0.1 + ex.hoverCurrent * 0.15;
      }
    }

    // Dust subtle drift
    this.dustPoints.rotation.y = Math.sin(elapsed * 0.05) * 0.02;

    // Return portal animation + under-portal projection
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
      .set(this.returnPortalGroup.position.x, this.returnPortalGroup.position.y - 3.7, this.returnPortalGroup.position.z)
      .project(this.camera);
    const sx = (this.tmpProj.x * 0.5 + 0.5) * this.viewportW;
    const sy = (-this.tmpProj.y * 0.5 + 0.5) * this.viewportH;
    const vis = !this.activeWarp && dot > 0.35 && dist > 5 && dist < 24 && this.progressCurrent > 0.92;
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
          }
        } else if (this.emaFrameMs < lowLimit && this.currentDpr < this.maxDpr) {
          this.lowLoadFrames++;
          this.highLoadFrames = 0;
          if (this.lowLoadFrames > 140) {
            this.lowLoadFrames = 0;
            this.currentDpr = Math.min(this.maxDpr, this.currentDpr + 0.1);
            this.renderer.setPixelRatio(this.currentDpr);
            this.composer.setPixelRatio(this.currentDpr);
          }
        }
      }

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
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.LineSegments) {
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
