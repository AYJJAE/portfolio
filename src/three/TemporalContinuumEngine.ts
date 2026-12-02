import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { TEMPORAL_CHAPTERS, type TemporalChapter } from '../config/temporalContinuum';
import {
  AdaptiveFramePacer,
  detectGpuQualityProfile,
  disposeThreeResources,
} from './gpuQuality';

export interface TemporalContinuumCallbacks {
  onChapterChange?: (chapterIndex: number) => void;
  onMilestoneSelect?: (chapterIndex: number) => void;
  onReturnPortalClick?: () => void;
}

interface MilestoneInstallation {
  chapter: TemporalChapter;
  group: THREE.Group;
  rings: { obj: THREE.Object3D; speed: [number, number, number] }[];
  haloMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshStandardMaterial;
  plaqueMat: THREE.MeshBasicMaterial;
  photoMesh: THREE.Mesh | null;
  photoMat: THREE.MeshBasicMaterial | null;
  photoLoaded: boolean;
  hitMesh: THREE.Mesh;
  illumination: number;
}

interface ReturnWarpState {
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  startFov: number;
  midpointFired: boolean;
  onMidpoint: () => void;
  onComplete: () => void;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

const STREAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const STREAM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uWarpSurge;
  varying vec2 vUv;

  void main() {
    // Chronological color evolution along the river of time: Amber -> Deep Violet -> Iridescent White
    vec3 cAmber = vec3(0.98, 0.65, 0.12);
    vec3 cViolet = vec3(0.58, 0.34, 0.98);
    vec3 cIridescent = vec3(0.95, 0.96, 1.0);

    vec3 baseCol = mix(cAmber, cViolet, smoothstep(0.08, 0.52, vUv.x));
    baseCol = mix(baseCol, cIridescent, smoothstep(0.58, 0.96, vUv.x));

    float flowA = sin((vUv.x * 38.0 - uTime * (2.6 + uWarpSurge * 5.0)) + sin(vUv.y * 6.2831) * 1.4);
    float flowB = sin((vUv.x * 74.0 - uTime * (4.2 + uWarpSurge * 7.5)) - vUv.y * 12.566);
    float pulse = smoothstep(-0.2, 0.95, flowA * 0.6 + flowB * 0.4);

    // Highlight active temporal cursor along the pathway
    float cursorGlow = exp(-pow((vUv.x - uProgress) * 9.5, 2.0));
    float alpha = (0.34 + pulse * 0.42 + cursorGlow * 0.5 + uWarpSurge * 0.25);

    vec3 finalCol = baseCol * (0.95 + pulse * 0.65) + vec3(1.0, 0.96, 0.88) * (cursorGlow * 0.85 + uWarpSurge * 0.4);
    gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.96));
  }
`;

const HORIZON_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HORIZON_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uReveal;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float angle = atan(p.y, p.x);

    float ringA = exp(-pow((r - 0.58) * 18.0, 2.0));
    float ringB = exp(-pow((r - 0.78) * 12.0, 2.0)) * 0.55;
    float rays = pow(max(0.0, sin(angle * 8.0 + uTime * 0.35) * 0.5 + 0.5), 3.0) * smoothstep(0.98, 0.25, r);
    float core = exp(-r * r * 5.2);

    vec3 cViolet = vec3(0.55, 0.36, 0.98);
    vec3 cAmber = vec3(0.98, 0.72, 0.22);
    vec3 cWhite = vec3(0.98, 0.98, 1.0);

    vec3 col = mix(cViolet, cAmber, sin(angle * 2.0 - uTime * 0.2) * 0.5 + 0.5) * (ringA + ringB + rays * 0.42);
    col += cWhite * (core * 0.78 + ringA * 0.45);
    float alpha = (ringA + ringB + core * 0.52 + rays * 0.16) * smoothstep(1.0, 0.78, r) * (0.35 + uReveal * 0.65);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
  }
`;

function createMilestonePlaqueTexture(chapter: TemporalChapter): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, 'rgba(12, 6, 26, 0.92)');
    grad.addColorStop(1, 'rgba(6, 4, 14, 0.96)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Outer double border
    ctx.strokeStyle = chapter.primaryColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 12, 488, 232);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(20, 20, 472, 216);

    // Era tag
    ctx.fillStyle = chapter.primaryColor;
    ctx.font = '700 18px monospace';
    ctx.fillText(chapter.eraTag, 36, 58);

    // Monumental Year Range
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 54px system-ui, -apple-system, sans-serif';
    ctx.fillText(chapter.yearRange, 36, 132);

    // Institution / Subtitle
    const subtitle = chapter.experience ? chapter.experience.company : chapter.chapterTitle;
    ctx.fillStyle = chapter.secondaryColor;
    ctx.font = '600 21px system-ui, -apple-system, sans-serif';
    const clipped = subtitle.length > 36 ? `${subtitle.slice(0, 35)}…` : subtitle;
    ctx.fillText(clipped, 36, 178);

    // Atmosphere / Status badge
    ctx.fillStyle = 'rgba(248, 250, 252, 0.65)';
    ctx.font = '500 16px monospace';
    ctx.fillText(chapter.experience ? chapter.experience.location.toUpperCase() : 'PRESENT HORIZON', 36, 216);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * PHASE 08 — JOURNEY: THE TEMPORAL CONTINUUM
 * Fourth-dimensional scroll-driven WebGL architecture inspired by Interstellar's tesseract,
 * Loki's flowing timeline filaments, and Doctor Strange's fractured geometric vaults.
 * Driven purely by native scroll progress (zero scroll hijacking on mobile or desktop!)
 * with lazy-loaded chapter photographs and adaptive 120 FPS / 60 FPS GPU scaling.
 */
export class TemporalContinuumEngine {
  private container: HTMLElement;
  private callbacks: TemporalContinuumCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private pacer: AdaptiveFramePacer;
  private currentDpr: number;
  private isCoarsePointer: boolean;
  private baseFov = 55;
  private viewportW = 1280;

  private rafId: number | null = null;
  private startTimeMs = performance.now();
  private lastFrameMs = performance.now();
  private disposed = false;
  private isPaused = false;

  // Scroll-driven timeline progress (0.0 = Chapter I -> 1.0 = Present Horizon)
  private progressTarget = 0;
  private progressCurrent = 0;
  private lastReportedChapter = 0;
  private warpSurge = 0;

  // Subtle pointer parallax (desktop only — never interferes with touch scrolling)
  private pointerTarget = new THREE.Vector2(0, 0);
  private pointerSmooth = new THREE.Vector2(0, 0);
  private pointerNdc = new THREE.Vector2(99, 99);
  private raycaster = new THREE.Raycaster();
  private hitMeshes: THREE.Mesh[] = [];
  private activeTapId: number | null = null;
  private tapStartX = 0;
  private tapStartY = 0;
  private tapMoved = false;

  // Dynamic Chapter Atmosphere Lighting
  private fog!: THREE.FogExp2;
  private bgColor = new THREE.Color('#120a12');
  private targetBgColor = new THREE.Color('#120a12');
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private keyLightTargetCol = new THREE.Color('#f59e0b');
  private rimLightTargetCol = new THREE.Color('#8b5cf6');

  // Camera Flight Spline & 4D Architectural Actors
  private cameraSpline!: THREE.CatmullRomCurve3;
  private streamUniforms!: {
    uTime: { value: number };
    uProgress: { value: number };
    uWarpSurge: { value: number };
  };
  private horizonUniforms!: {
    uTime: { value: number };
    uReveal: { value: number };
  };
  private tesseractGroup!: THREE.Group;
  private starfield!: THREE.Points;
  private temporalParticles!: THREE.Points;
  private installations: MilestoneInstallation[] = [];
  private textureLoader = new THREE.TextureLoader();

  // Present Horizon Return Portal
  private returnPortalGroup!: THREE.Group;
  private returnRings: THREE.Object3D[] = [];
  private returnWarp: ReturnWarpState | null = null;

  // Scratch vectors (zero per-frame GC pressure)
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();
  private tmpColorA = new THREE.Color();
  private tmpColorB = new THREE.Color();

  constructor(container: HTMLElement, callbacks: TemporalContinuumCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    const quality = detectGpuQualityProfile();
    this.pacer = new AdaptiveFramePacer('TemporalContinuumEngine', quality);
    this.isCoarsePointer = quality.isCoarsePointer;
    this.currentDpr = this.pacer.currentDpr;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.viewportW = width;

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
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;
    this.fog = new THREE.FogExp2('#120a12', 0.0115);
    this.scene.fog = this.fog;

    this.baseFov = this.computeResponsiveFov(width, height);
    this.camera = new THREE.PerspectiveCamera(this.baseFov, width / height, 0.1, 320);

    if (quality.usePostProcessing) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5))),
        0.54,
        0.58,
        0.32
      );
      this.composer.addPass(this.bloomPass);
    }

    // Precision chronological camera curve winding gently through Chapters I -> II -> III -> Present Horizon
    this.cameraSpline = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.4, 0.7, 2.5),      // Entry into Chapter I (2014–2022)
      new THREE.Vector3(-0.7, 0.55, -7.5),   // Framing Chapter I (-18)
      new THREE.Vector3(0.8, 0.65, -40.5),   // Framing Chapter II (-52)
      new THREE.Vector3(-0.7, 0.85, -74.5),  // Framing Chapter III (-86)
      new THREE.Vector3(0.0, 1.35, -104.5),  // Present Horizon (-118)
    ]);

    this.setupLighting();
    this.buildProceduralStarfield();
    this.buildInstancedTesseractArchitecture();
    this.buildFlowingTemporalPathway();
    this.buildMilestoneInstallations();
    this.buildPresentHorizonAndConstellation();
    this.buildReturnPortal();

    this.updateCameraAlongTimeline(0, 0, 0.016);
    this.renderer.compile(this.scene, this.camera);
    this.bindEvents();
    this.pacer.publishGlobalTelemetry(this.renderer);
    this.start();
  }

  private computeResponsiveFov(w: number, h: number): number {
    const aspect = w / Math.max(1, h);
    if (aspect < 0.72) return 68;
    if (aspect < 1.05) return 61;
    return 54;
  }

  private setupLighting(): void {
    this.scene.add(new THREE.AmbientLight('#a78bfa', 0.48));

    this.keyLight = new THREE.DirectionalLight('#f59e0b', 1.45);
    this.keyLight.position.set(16, 18, 12);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#8b5cf6', 1.25);
    this.rimLight.position.set(-18, -10, -40);
    this.scene.add(this.rimLight);
  }

  private buildProceduralStarfield(): void {
    const starCount = Math.round(4400 * this.pacer.profile.particleScale);
    const pos = new Float32Array(starCount * 3);
    const col = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color('#f8fafc'),
      new THREE.Color('#fde68a'),
      new THREE.Color('#c4b5fd'),
      new THREE.Color('#f59e0b'),
    ];

    for (let i = 0; i < starCount; i++) {
      const r = 18 + Math.random() * 115;
      const theta = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(theta) * r;
      pos[i * 3 + 1] = Math.sin(theta) * r * 0.76;
      pos[i * 3 + 2] = 28 - Math.random() * 235;

      const c = palette[i % palette.length];
      const b = 0.55 + Math.random() * 0.45;
      col[i * 3] = c.r * b;
      col[i * 3 + 1] = c.g * b;
      col[i * 3 + 2] = c.b * b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.starfield = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.34,
        vertexColors: true,
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scene.add(this.starfield);

    // Flowing temporal dust motes drifting along the continuum
    const dustCount = Math.round(1100 * this.pacer.profile.particleScale);
    const dPos = new Float32Array(dustCount * 3);
    const dCol = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const rad = 2.8 + Math.random() * 16;
      const a = Math.random() * Math.PI * 2;
      dPos[i * 3] = Math.cos(a) * rad;
      dPos[i * 3 + 1] = Math.sin(a) * rad * 0.7;
      dPos[i * 3 + 2] = 6 - Math.random() * 136;

      const c = i % 3 === 0 ? palette[1] : i % 3 === 1 ? palette[2] : palette[0];
      dCol[i * 3] = c.r;
      dCol[i * 3 + 1] = c.g;
      dCol[i * 3 + 2] = c.b;
    }
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    dGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 3));
    this.temporalParticles = new THREE.Points(
      dGeo,
      new THREE.PointsMaterial({
        size: 0.14,
        vertexColors: true,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scene.add(this.temporalParticles);
  }

  /**
   * Interstellar-inspired 4D Tesseract Architectural Lattice rendered via GPU InstancedMesh
   * (1 draw call for beams + 1 draw call for luminous time-strings!).
   * Earlier chapters have intimate spacing; later chapters widen into grand monolithic vaults.
   */
  private buildInstancedTesseractArchitecture(): void {
    this.tesseractGroup = new THREE.Group();
    this.scene.add(this.tesseractGroup);

    const isMobile = this.pacer.profile.tier === 'mobile';
    const beamCount = isMobile ? 76 : 168;
    const beamGeo = new THREE.BoxGeometry(0.16, 1, 0.16);
    const beamMat = new THREE.MeshStandardMaterial({
      color: '#1b1429',
      emissive: '#3b1d63',
      emissiveIntensity: 0.42,
      metalness: 0.9,
      roughness: 0.24,
    });
    const beams = new THREE.InstancedMesh(beamGeo, beamMat, beamCount);

    const threadGeo = new THREE.BoxGeometry(0.035, 1, 0.035);
    const threadMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const threads = new THREE.InstancedMesh(threadGeo, threadMat, beamCount);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const cAmber = new THREE.Color('#f59e0b');
    const cViolet = new THREE.Color('#8b5cf6');
    const cWhite = new THREE.Color('#f8fafc');

    for (let i = 0; i < beamCount; i++) {
      const t = i / Math.max(1, beamCount - 1); // 0 = Chapter I (2014) -> 1 = Chapter III (2025)
      const z = 4 - t * 106; // Stops cleanly before open Present Horizon (z = -118)!

      // Corridor expands gracefully from intimate (Chapter I) to monumental (Chapter III)
      const corridorSpread = 6.2 + t * 5.4;
      const side = i % 2 === 0 ? 1 : -1;
      const layer = (i % 4) * 2.1;

      if (i % 3 === 0) {
        // Horizontal 4D cross-girders spanning above and below
        dummy.position.set(0, side * (4.4 + t * 2.6 + (i % 2) * 1.8), z);
        dummy.rotation.set(0, 0, Math.PI / 2 + (i % 5 === 0 ? 0.08 * side : 0));
        dummy.scale.set(1, corridorSpread * 2.6, 1);
      } else {
        // Towering vertical Tesseract monolith ribs receding into infinity
        dummy.position.set(
          side * (corridorSpread + layer),
          ((i * 1.73) % 6) - 3,
          z
        );
        dummy.rotation.set(0, 0, (i % 7 === 0 ? 0.14 : 0) * side);
        dummy.scale.set(1 + t * 0.65, 16 + t * 14, 1 + t * 0.65);
      }

      dummy.updateMatrix();
      beams.setMatrixAt(i, dummy.matrix);

      // Luminous temporal filament running parallel to each architectural rib
      dummy.position.x += side * -0.22;
      dummy.scale.set(1, dummy.scale.y * 0.94, 1);
      dummy.updateMatrix();
      threads.setMatrixAt(i, dummy.matrix);

      if (t < 0.36) {
        color.copy(cAmber).lerp(cViolet, t / 0.36);
      } else if (t < 0.72) {
        color.copy(cViolet).lerp(cWhite, (t - 0.36) / 0.36 * 0.65);
      } else {
        color.copy(cViolet).lerp(cWhite, 0.75);
      }
      threads.setColorAt(i, color);
    }

    beams.instanceMatrix.needsUpdate = true;
    threads.instanceMatrix.needsUpdate = true;
    if (threads.instanceColor) threads.instanceColor.needsUpdate = true;
    this.tesseractGroup.add(beams, threads);
  }

  /**
   * Loki-inspired glowing river of temporal energy linking every milestone to the next chapter.
   */
  private buildFlowingTemporalPathway(): void {
    const pathwayPoints = [
      new THREE.Vector3(0, -1.6, 4),
      new THREE.Vector3(-2.0, -1.25, -18),
      new THREE.Vector3(0.4, -1.35, -35),
      new THREE.Vector3(2.2, -1.1, -52),
      new THREE.Vector3(-0.3, -1.15, -69),
      new THREE.Vector3(-1.8, -0.95, -86),
      new THREE.Vector3(0.0, -0.65, -104),
      new THREE.Vector3(0.0, 0.25, -118),
    ];
    const mainCurve = new THREE.CatmullRomCurve3(pathwayPoints);

    this.streamUniforms = {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uWarpSurge: { value: 0 },
    };

    const streamMat = new THREE.ShaderMaterial({
      vertexShader: STREAM_VERTEX_SHADER,
      fragmentShader: STREAM_FRAGMENT_SHADER,
      uniforms: this.streamUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const segs = this.pacer.profile.tier === 'mobile' ? 96 : 180;
    const mainTube = new THREE.Mesh(new THREE.TubeGeometry(mainCurve, segs, 0.14, 10, false), streamMat);
    this.scene.add(mainTube);

    // Braided harmonic side filaments
    for (let strand = 0; strand < 2; strand++) {
      const sign = strand === 0 ? 1 : -1;
      const braidPts = pathwayPoints.map((pt, idx) => {
        const offset = Math.sin(idx * 1.45) * 0.72 * sign;
        return new THREE.Vector3(pt.x + offset, pt.y + Math.cos(idx * 1.45) * 0.42 * sign, pt.z);
      });
      const braidCurve = new THREE.CatmullRomCurve3(braidPts);
      const braidTube = new THREE.Mesh(
        new THREE.TubeGeometry(braidCurve, Math.floor(segs * 0.75), 0.042, 6, false),
        streamMat
      );
      this.scene.add(braidTube);
    }
  }

  /**
   * Constructs individual 4D spatial milestone installations for each real chronological chapter.
   * Associated photographs are NOT loaded eagerly — they lazy-load upon approaching each chapter!
   */
  private buildMilestoneInstallations(): void {
    const chapters = TEMPORAL_CHAPTERS.filter((c) => !c.isPresent);
    const hitGeo = new THREE.SphereGeometry(3.2, 12, 12);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    chapters.forEach((chapter, idx) => {
      const group = new THREE.Group();
      group.position.set(...chapter.worldPosition);

      const primary = new THREE.Color(chapter.primaryColor);
      const secondary = new THREE.Color(chapter.secondaryColor);

      const coreMat = new THREE.MeshStandardMaterial({
        color: primary,
        emissive: primary,
        emissiveIntensity: 0.9,
        metalness: 0.85,
        roughness: 0.18,
      });
      const secMat = new THREE.MeshStandardMaterial({
        color: secondary,
        emissive: secondary,
        emissiveIntensity: 0.75,
        metalness: 0.9,
        roughness: 0.16,
      });

      const rings: { obj: THREE.Object3D; speed: [number, number, number] }[] = [];

      // Evolving architectural complexity across Chapters I -> II -> III
      const outerSides = idx === 0 ? 48 : idx === 1 ? 6 : 8;
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.65 + idx * 0.28, 0.045, 10, outerSides), coreMat);
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(2.2 + idx * 0.2, 0.028, 10, idx === 2 ? 4 : 48), secMat);
      r2.rotation.x = 0.45;
      group.add(r1, r2);
      rings.push(
        { obj: r1, speed: [0, 0, idx % 2 === 0 ? 0.28 : -0.34] },
        { obj: r2, speed: [0.24, -0.32, 0.18] }
      );

      if (idx >= 1) {
        // Doctor Strange-inspired fractured mirror-dimension geometric cage for later chapters
        const cage = new THREE.Mesh(
          new THREE.OctahedronGeometry(3.15 + idx * 0.32, 0),
          new THREE.MeshBasicMaterial({
            color: secondary,
            wireframe: true,
            transparent: true,
            opacity: 0.24,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        group.add(cage);
        rings.push({ obj: cage, speed: [0.12, 0.2, -0.14] });
      }

      // Gravitational lensing halo ring
      const haloMat = new THREE.MeshBasicMaterial({
        color: primary,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(new THREE.TorusGeometry(3.4 + idx * 0.25, 0.018, 8, 64), haloMat);
      group.add(halo);

      // Floating High-DPI Chronological Monolith Plaque
      const plaqueTex = createMilestonePlaqueTexture(chapter);
      const plaqueMat = new THREE.MeshBasicMaterial({
        map: plaqueTex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      });
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.75), plaqueMat);
      plaque.position.set(0, 0.15, 0.28);
      group.add(plaque);

      // Suspended Memory Photograph Frame (texture lazily loaded only on chapter approach!)
      let photoMesh: THREE.Mesh | null = null;
      let photoMat: THREE.MeshBasicMaterial | null = null;
      if (chapter.memoryPhotoUrl) {
        const photoSide = chapter.worldPosition[0] < 0 ? 1 : -1;
        photoMat = new THREE.MeshBasicMaterial({
          color: '#fef3c7',
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
        });
        photoMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.75), photoMat);
        photoMesh.position.set(photoSide * 3.15, 0.55, -0.5);
        photoMesh.rotation.y = photoSide * -0.26;

        const frameBorder = new THREE.Mesh(
          new THREE.PlaneGeometry(1.88, 1.88),
          new THREE.MeshBasicMaterial({
            color: chapter.secondaryColor,
            transparent: true,
            opacity: 0.42,
            side: THREE.DoubleSide,
          })
        );
        frameBorder.position.z = -0.02;
        photoMesh.add(frameBorder);
        group.add(photoMesh);
      }

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData.chapterIndex = chapter.index;
      group.add(hitMesh);

      // Face slightly toward approaching camera
      group.lookAt(0, chapter.worldPosition[1], chapter.worldPosition[2] + 16);

      this.scene.add(group);
      this.hitMeshes.push(hitMesh);
      this.installations.push({
        chapter,
        group,
        rings,
        haloMat,
        coreMat,
        plaqueMat,
        photoMesh,
        photoMat,
        photoLoaded: false,
        hitMesh,
        illumination: 0,
      });
    });
  }

  /**
   * Builds the Present Moment Horizon at z = -118: an expansive iridescent cosmic portal-horizon
   * plus a luminous milestone constellation connecting every completed chapter behind the visitor.
   */
  private buildPresentHorizonAndConstellation(): void {
    this.horizonUniforms = {
      uTime: { value: 0 },
      uReveal: { value: 0 },
    };

    const horizonMat = new THREE.ShaderMaterial({
      vertexShader: HORIZON_VERTEX_SHADER,
      fragmentShader: HORIZON_FRAGMENT_SHADER,
      uniforms: this.horizonUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const horizonPlane = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), horizonMat);
    horizonPlane.position.set(0, 1.8, -132);
    this.scene.add(horizonPlane);

    // Interconnected Constellation Stars floating overhead along the completed timeline
    const constellationPts = TEMPORAL_CHAPTERS.map(
      (c) => new THREE.Vector3(c.worldPosition[0] * 1.35, c.worldPosition[1] + 4.4, c.worldPosition[2])
    );
    const lineGeo = new THREE.BufferGeometry().setFromPoints(constellationPts);
    const lineMat = new THREE.LineBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.scene.add(new THREE.Line(lineGeo, lineMat));

    const starGeo = new THREE.OctahedronGeometry(0.32, 0);
    constellationPts.forEach((pt, idx) => {
      const node = new THREE.Mesh(
        starGeo,
        new THREE.MeshBasicMaterial({
          color: TEMPORAL_CHAPTERS[idx].primaryColor,
        })
      );
      node.position.copy(pt);
      this.scene.add(node);
    });
  }

  private buildReturnPortal(): void {
    this.returnPortalGroup = new THREE.Group();
    this.returnPortalGroup.position.set(4.8, 2.2, -116);
    this.returnPortalGroup.lookAt(0, 1.35, -104);

    const matA = new THREE.MeshStandardMaterial({
      color: '#8b5cf6',
      emissive: '#8b5cf6',
      emissiveIntensity: 1.5,
      metalness: 0.85,
      roughness: 0.18,
    });
    const matB = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 1.35,
      metalness: 0.85,
      roughness: 0.18,
    });

    const outer = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.044, 10, 48), matA);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.028, 8, 40), matB);
    const core = new THREE.Mesh(
      new THREE.CircleGeometry(0.88, 32),
      new THREE.MeshBasicMaterial({
        color: '#0e041f',
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      })
    );
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(1.45, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.userData.isReturnPortal = true;

    this.returnPortalGroup.add(outer, inner, core, hit);
    this.returnRings.push(outer, inner);
    this.scene.add(this.returnPortalGroup);
    this.hitMeshes.push(hit);
  }

  // ---------------------------------------------------------------------------
  // Public Control API
  // ---------------------------------------------------------------------------

  /** Feeds native scroll container progress (0..1) into the damped 4D camera spline. */
  public setScrollProgress(progress: number): void {
    this.progressTarget = THREE.MathUtils.clamp(progress, 0, 1);
  }

  /** Brief visual time-warp energy & FOV surge when jumping via Temporal Navigator. */
  public triggerTimeWarpPulse(): void {
    this.warpSurge = 1.0;
  }

  public triggerReturnWarp(onMidpoint: () => void, onComplete: () => void): boolean {
    if (this.returnWarp) return false;
    this.returnWarp = {
      elapsed: 0,
      duration: 1.25,
      startPos: this.camera.position.clone(),
      startFov: this.camera.fov,
      midpointFired: false,
      onMidpoint,
      onComplete,
    };
    return true;
  }

  // ---------------------------------------------------------------------------
  // Input & Lifecycle
  // ---------------------------------------------------------------------------

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('orientationchange', this.handleResize, { passive: true });
    window.visualViewport?.addEventListener('resize', this.handleResize, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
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
    const nextProfile = detectGpuQualityProfile();
    this.isCoarsePointer = nextProfile.isCoarsePointer;
    this.currentDpr = Math.min(this.currentDpr, nextProfile.maxDpr);

    this.baseFov = this.computeResponsiveFov(width, height);
    this.camera.aspect = width / height;
    if (!this.returnWarp) {
      this.camera.fov = this.baseFov;
    }
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.currentDpr);
    this.composer?.setSize(width, height);
    if (this.bloomPass) {
      this.bloomPass.setSize(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5)));
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') {
      const nx = THREE.MathUtils.clamp((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
      const ny = THREE.MathUtils.clamp(-(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1, -1, 1);
      this.pointerTarget.set(nx, ny);
    }
    if (e.pointerId === this.activeTapId) {
      if (Math.hypot(e.clientX - this.tapStartX, e.clientY - this.tapStartY) > 12) {
        this.tapMoved = true;
      }
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.activeTapId !== null) return;
    this.activeTapId = e.pointerId;
    this.tapStartX = e.clientX;
    this.tapStartY = e.clientY;
    this.tapMoved = false;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.activeTapId) return;
    const isCleanTap = !this.tapMoved && e.target === this.renderer.domElement;
    this.activeTapId = null;
    if (!isCleanTap || this.returnWarp) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.pointerNdc.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length === 0) return;

    const hit = hits[0].object;
    if (hit.userData.isReturnPortal) {
      this.callbacks.onReturnPortalClick?.();
      return;
    }
    if (typeof hit.userData.chapterIndex === 'number') {
      this.callbacks.onMilestoneSelect?.(hit.userData.chapterIndex);
    }
  };

  private handlePointerCancel = (): void => {
    this.activeTapId = null;
  };

  private updateAtmosphereForProgress(progress: number, dt: number): void {
    // Interpolate fog, background, and lighting smoothly across the 4 chronological chapters
    let idxA = 0;
    let idxB = 1;
    let blend = 0;

    for (let i = 0; i < TEMPORAL_CHAPTERS.length - 1; i++) {
      const a = TEMPORAL_CHAPTERS[i].scrollStop;
      const b = TEMPORAL_CHAPTERS[i + 1].scrollStop;
      if (progress <= b || i === TEMPORAL_CHAPTERS.length - 2) {
        idxA = i;
        idxB = i + 1;
        blend = THREE.MathUtils.clamp((progress - a) / Math.max(0.001, b - a), 0, 1);
        break;
      }
    }

    const chA = TEMPORAL_CHAPTERS[idxA];
    const chB = TEMPORAL_CHAPTERS[idxB];

    this.tmpColorA.set(chA.fogColor);
    this.tmpColorB.set(chB.fogColor);
    this.targetBgColor.copy(this.tmpColorA).lerp(this.tmpColorB, blend);
    this.bgColor.lerp(this.targetBgColor, 1 - Math.exp(-3.8 * dt));
    this.fog.color.copy(this.bgColor);
    this.fog.density = THREE.MathUtils.lerp(0.0115, 0.0062, progress);

    this.tmpColorA.set(chA.primaryColor);
    this.tmpColorB.set(chB.primaryColor);
    this.keyLightTargetCol.copy(this.tmpColorA).lerp(this.tmpColorB, blend);
    this.keyLight.color.lerp(this.keyLightTargetCol, 1 - Math.exp(-4.0 * dt));

    this.tmpColorA.set(chA.secondaryColor);
    this.tmpColorB.set(chB.secondaryColor);
    this.rimLightTargetCol.copy(this.tmpColorA).lerp(this.tmpColorB, blend);
    this.rimLight.color.lerp(this.rimLightTargetCol, 1 - Math.exp(-4.0 * dt));

    // Determine closest chronological chapter & notify UI on crossing
    let nearest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < TEMPORAL_CHAPTERS.length; i++) {
      const d = Math.abs(progress - TEMPORAL_CHAPTERS[i].scrollStop);
      if (d < bestDist) {
        bestDist = d;
        nearest = i;
      }
    }
    if (nearest !== this.lastReportedChapter) {
      this.lastReportedChapter = nearest;
      this.callbacks.onChapterChange?.(nearest);
    }
  }

  private updateCameraAlongTimeline(progress: number, elapsed: number, dt: number): void {
    const t = THREE.MathUtils.clamp(progress, 0.0001, 0.999);
    const lookT = Math.min(0.9999, t + 0.085);

    this.cameraSpline.getPointAt(t, this.tmpPos);
    this.cameraSpline.getPointAt(lookT, this.tmpLook);

    this.pointerSmooth.x = damp(this.pointerSmooth.x, this.isCoarsePointer ? 0 : this.pointerTarget.x, 4.5, dt);
    this.pointerSmooth.y = damp(this.pointerSmooth.y, this.isCoarsePointer ? 0 : this.pointerTarget.y, 4.5, dt);

    // Subtle floating breath + non-intrusive desktop parallax
    const parallaxScale = this.viewportW < 768 ? 0 : 0.72;
    this.camera.position.set(
      this.tmpPos.x + this.pointerSmooth.x * parallaxScale,
      this.tmpPos.y + this.pointerSmooth.y * (parallaxScale * 0.55) + Math.sin(elapsed * 0.6) * 0.09,
      this.tmpPos.z
    );

    // At the Present Horizon (progress > 0.9), open sightline forward toward the cosmic horizon
    if (progress > 0.88) {
      const horizonU = THREE.MathUtils.smoothstep(progress, 0.88, 1.0);
      this.tmpLook.lerp(new THREE.Vector3(0, 1.7, -132), horizonU * 0.85);
    }

    this.camera.lookAt(this.tmpLook);

    // Subtle time-warp FOV surge on direct navigator jump
    const targetFov = this.baseFov + this.warpSurge * 12.5;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = damp(this.camera.fov, targetFov, 7.5, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateInstallationsAndLazyMedia(dt: number, elapsed: number): void {
    const camZ = this.camera.position.z;

    for (let i = 0; i < this.installations.length; i++) {
      const inst = this.installations[i];
      const dist = Math.abs(camZ - inst.chapter.worldPosition[2]);
      const targetIllum = THREE.MathUtils.clamp(1 - (dist - 10) / 26, 0, 1);
      inst.illumination = damp(inst.illumination, targetIllum, 5.5, dt);

      // Lazy-load photograph texture ONLY when approaching this chapter!
      if (!inst.photoLoaded && dist < 34 && inst.photoMat && inst.chapter.memoryPhotoUrl) {
        inst.photoLoaded = true;
        const mat = inst.photoMat;
        this.textureLoader.load(inst.chapter.memoryPhotoUrl, (tex) => {
          if (this.disposed) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          mat.map = tex;
          mat.needsUpdate = true;
        });
      }

      // Illuminate architecture as visitor approaches
      inst.coreMat.emissiveIntensity = 0.45 + inst.illumination * 1.45;
      inst.haloMat.opacity = 0.16 + inst.illumination * 0.62;
      inst.plaqueMat.opacity = 0.35 + inst.illumination * 0.65;
      if (inst.photoMat) {
        inst.photoMat.opacity = inst.photoLoaded ? inst.illumination * 0.94 : 0;
      }

      // Skip spinning distant installations out of proximity to save CPU cycles
      if (dist < 52) {
        const speedMult = 0.65 + inst.illumination * 0.85 + this.warpSurge * 1.6;
        for (let r = 0; r < inst.rings.length; r++) {
          const ring = inst.rings[r];
          ring.obj.rotation.x += ring.speed[0] * dt * speedMult;
          ring.obj.rotation.y += ring.speed[1] * dt * speedMult;
          ring.obj.rotation.z += ring.speed[2] * dt * speedMult;
        }
        inst.group.position.y = inst.chapter.worldPosition[1] + Math.sin(elapsed * 0.85 + i * 1.7) * 0.18;
      }
    }
  }

  private setDynamicDpr(nextDpr: number): void {
    this.currentDpr = nextDpr;
    this.renderer.setPixelRatio(this.currentDpr);
    this.composer?.setPixelRatio(this.currentDpr);
  }

  private start(): void {
    const tick = () => {
      if (this.disposed || this.isPaused) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);

      const nowMs = performance.now();
      const rawMs = nowMs - this.lastFrameMs;
      this.lastFrameMs = nowMs;
      const dt = Math.min(Math.max(rawMs / 1000, 0.001), 0.05);
      const elapsed = (nowMs - this.startTimeMs) / 1000;

      this.pacer.sample(rawMs, (nextDpr) => this.setDynamicDpr(nextDpr));

      this.progressCurrent = damp(this.progressCurrent, this.progressTarget, 6.2, dt);
      this.warpSurge = damp(this.warpSurge, 0, 3.8, dt);

      this.streamUniforms.uTime.value = elapsed;
      this.streamUniforms.uProgress.value = this.progressCurrent;
      this.streamUniforms.uWarpSurge.value = this.warpSurge;

      this.horizonUniforms.uTime.value = elapsed;
      this.horizonUniforms.uReveal.value = THREE.MathUtils.smoothstep(this.progressCurrent, 0.72, 1.0);

      this.temporalParticles.rotation.z = elapsed * 0.025;
      if (this.returnRings.length >= 2) {
        this.returnRings[0].rotation.z += dt * 0.55;
        this.returnRings[1].rotation.z -= dt * 0.82;
      }

      if (this.returnWarp) {
        this.returnWarp.elapsed += dt;
        const u = Math.min(1, this.returnWarp.elapsed / this.returnWarp.duration);
        const ease = u * u * u;
        this.camera.position.lerpVectors(this.returnWarp.startPos, this.returnPortalGroup.position, ease);
        this.camera.lookAt(this.returnPortalGroup.position);
        this.camera.fov = this.returnWarp.startFov + ease * 36;
        this.camera.updateProjectionMatrix();

        if (!this.returnWarp.midpointFired && u >= 0.56) {
          this.returnWarp.midpointFired = true;
          this.returnWarp.onMidpoint();
        }
        if (u >= 1) {
          const done = this.returnWarp.onComplete;
          this.returnWarp = null;
          done();
        }
      } else {
        this.updateAtmosphereForProgress(this.progressCurrent, dt);
        this.updateCameraAlongTimeline(this.progressCurrent, elapsed, dt);
        this.updateInstallationsAndLazyMedia(dt, elapsed);
      }

      if (this.composer && this.pacer.postProcessingEnabled) {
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
    window.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);

    disposeThreeResources(this.scene, this.renderer, this.composer, this.container);
  }
}
