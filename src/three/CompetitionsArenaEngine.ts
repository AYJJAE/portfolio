import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { ARENA_STATIONS, type ArenaStation } from '../config/competitionsArena';
import { CinematicPostShader, WORMHOLE_FRAGMENT_SHADER, WORMHOLE_VERTEX_SHADER } from './shaders';
import {
  AdaptiveFramePacer,
  detectGpuQualityProfile,
  disposeThreeResources,
} from './gpuQuality';

export interface ArenaEngineCallbacks {
  onStationHover?: (station: ArenaStation | null) => void;
  onStationSelect?: (station: ArenaStation) => void;
  onIntroComplete?: () => void;
  onHoverProjected?: (label: string, x: number, y: number, visible: boolean) => void;
}

interface StationRuntime {
  def: ArenaStation;
  group: THREE.Group;
  liftGroup: THREE.Group;
  rimMat: THREE.MeshStandardMaterial;
  emblem: THREE.Object3D;
  beamMat: THREE.MeshBasicMaterial;
  bannerMat: THREE.SpriteMaterial;
  hitMesh: THREE.Mesh;
  baseY: number;
  liftCurrent: number;
  highlight: number;
}

interface ReturnWarpState {
  elapsed: number;
  duration: number;
  startFov: number;
  midpointFired: boolean;
  onMidpoint: () => void;
  onComplete: () => void;
}

function damp(cur: number, target: number, lambda: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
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
// Custom GLSL Shaders for THE ARENA
// ---------------------------------------------------------------------------

const ARENA_FLOOR_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ARENA_FLOOR_FRAG = /* glsl */ `
  varying vec3 vWorldPos;
  uniform float uTime;
  uniform float uIllumination;

  void main() {
    vec2 p = vWorldPos.xz;
    float r = length(p);
    float fade = 1.0 - smoothstep(14.0, 42.0, r);

    // Titanium grid slabs
    vec2 g = abs(fract(p * 0.32 - 0.5) - 0.5) / fwidth(p * 0.32);
    float seam = 1.0 - min(min(g.x, g.y), 1.0);

    // Concentric arena championship rings (dais ring + station ring + outer stadium track)
    float ringInner = exp(-pow((r - 4.8) * 5.2, 2.0));
    float ringStations = exp(-pow((r - 12.6) * 3.8, 2.0));
    float ringOuter = exp(-pow((r - 20.5) * 4.2, 2.0));

    // Animated radial championship light sweep
    float angle = atan(p.y, p.x);
    float radialSpokes = pow(max(0.0, cos(angle * 6.0)), 18.0) * smoothstep(3.5, 13.0, r) * (1.0 - smoothstep(13.0, 22.0, r));
    float wave = exp(-pow(fract(r * 0.08 - uTime * 0.14) - 0.5, 2.0) * 90.0) * 0.45;

    vec3 obsidian = vec3(0.015, 0.016, 0.022);
    vec3 silver = vec3(0.68, 0.74, 0.82);
    vec3 crimson = vec3(1.0, 0.12, 0.24);

    vec3 col = obsidian;
    col += silver * seam * 0.14 * fade;
    col += crimson * (ringInner * 0.95 + ringStations * 0.65 + wave * 0.7) * fade;
    col += silver * (ringOuter * 0.42 + radialSpokes * 0.45) * fade;

    gl_FragColor = vec4(col * (0.2 + 0.8 * uIllumination), fade * 0.96);
  }
`;

const STADIUM_BEAM_VERT = /* glsl */ `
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

const STADIUM_BEAM_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIllumination;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float edge = pow(abs(dot(vNormal, vViewDir)), 1.5);
    float vert = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.1, vUv.y);
    gl_FragColor = vec4(uColor, edge * vert * uIllumination * 0.14);
  }
`;

export class CompetitionsArenaEngine {
  private container: HTMLElement;
  private callbacks: ArenaEngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private cinematicPass: ShaderPass;

  private pacer: AdaptiveFramePacer;
  private currentDpr: number;
  private isCoarsePointer: boolean;
  private baseFov = 54;
  private viewportW = 1280;
  private viewportH = 720;

  private rafId: number | null = null;
  private startMs = performance.now();
  private lastMs = performance.now();
  private disposed = false;
  private isPaused = false;

  // Brief dramatic arrival sequence (1.35s, instantly skippable)
  private introActive = true;
  private introElapsed = 0;
  private readonly introDuration = 1.35;
  private illumination = 0.12;

  // Camera & selection state
  private selectedIndex: number | null = null;
  private hoveredId: string | null = null;
  private orbitYawTarget = 0;
  private orbitYaw = 0;
  private pointerTarget = new THREE.Vector2(0, 0);
  private pointerSmooth = new THREE.Vector2(0, 0);
  private pointerNdc = new THREE.Vector2(99, 99);
  private pointerDirty = false;

  private dragActive = false;
  private dragPointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragLastX = 0;
  private dragMaxDist = 0;

  private camPosCurrent = new THREE.Vector3(0, 14, 29);
  private camLookCurrent = new THREE.Vector3(0, 0.5, 0);

  // Scene objects
  private raycaster = new THREE.Raycaster();
  private hitMeshes: THREE.Object3D[] = [];
  private floorUniforms!: { uTime: { value: number }; uIllumination: { value: number } };
  private beamUniformsList: { uIllumination: { value: number } }[] = [];
  private stadiumBeams: THREE.Mesh[] = [];
  private centralObelisk!: THREE.Group;
  private tickerBanner!: THREE.Mesh;
  private arenaSparks!: THREE.Points;
  private stations: StationRuntime[] = [];

  // Reverse Hyperspace Rig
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

  // Scratch math
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();
  private tmpProj = new THREE.Vector3();
  private tmpMat4 = new THREE.Matrix4();
  private tmpQuat = new THREE.Quaternion();

  constructor(container: HTMLElement, callbacks: ArenaEngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    const quality = detectGpuQualityProfile();
    this.pacer = new AdaptiveFramePacer('CompetitionsArenaEngine', quality);
    this.isCoarsePointer = quality.isCoarsePointer;
    this.currentDpr = this.pacer.currentDpr;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.viewportW = width;
    this.viewportH = height;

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

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#06070c');
    this.scene.fog = new THREE.FogExp2('#06070c', 0.015);

    this.baseFov = this.computeResponsiveFov(width, height);
    this.camera = new THREE.PerspectiveCamera(this.baseFov, width / height, 0.1, 200);
    this.camera.position.copy(this.camPosCurrent);
    this.scene.add(this.camera);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5))),
      quality.isCoarsePointer ? 0.34 : 0.54,
      0.52,
      0.3
    );
    this.composer.addPass(this.bloomPass);
    this.cinematicPass = new ShaderPass(CinematicPostShader);
    this.cinematicPass.uniforms.uChromatic.value = 0.0007;
    this.composer.addPass(this.cinematicPass);

    this.setupLighting();
    this.buildArenaFloor();
    this.buildCentralPlatform();
    this.buildColosseumArchitecture();
    this.buildOverheadHolographicBanner();
    this.buildCompetitionStations();
    this.buildArenaSparks();
    this.buildReverseHyperspaceRig();

    // Precompile all shaders (including hidden reverse warp rig)
    this.wormholeRig.visible = true;
    this.renderer.compile(this.scene, this.camera);
    this.wormholeRig.visible = false;

    this.bindEvents();
    this.pacer.publishGlobalTelemetry(this.renderer);
    this.start();
  }

  private computeResponsiveFov(width: number, height: number): number {
    const aspect = width / Math.max(1, height);
    if (aspect < 0.72) return 68;
    if (aspect < 1.05) return 60;
    return 52;
  }

  private setupLighting(): void {
    this.scene.add(new THREE.AmbientLight('#cbd5e1', 0.5));

    const centerLight = new THREE.PointLight('#ff1e3c', 4.0, 38, 1.3);
    centerLight.position.set(0, 4.5, 0);
    this.scene.add(centerLight);

    const stadiumTop = new THREE.DirectionalLight('#f8fafc', 1.45);
    stadiumTop.position.set(12, 24, 16);
    this.scene.add(stadiumTop);

    const crimsonRim = new THREE.DirectionalLight('#ff1e3c', 1.15);
    crimsonRim.position.set(-16, 10, -18);
    this.scene.add(crimsonRim);
  }

  private buildArenaFloor(): void {
    this.floorUniforms = {
      uTime: { value: 0 },
      uIllumination: { value: 0.12 },
    };
    const floorMat = new THREE.ShaderMaterial({
      vertexShader: ARENA_FLOOR_VERT,
      fragmentShader: ARENA_FLOOR_FRAG,
      uniforms: this.floorUniforms,
      transparent: true,
      depthWrite: false,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(96, 96), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.9;
    this.scene.add(floor);
  }

  private buildCentralPlatform(): void {
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: '#11141d',
      emissive: '#140509',
      emissiveIntensity: 0.35,
      metalness: 0.94,
      roughness: 0.22,
    });
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: '#ff1e3c',
      emissive: '#ff1e3c',
      emissiveIntensity: 1.75,
      metalness: 0.8,
      roughness: 0.16,
    });
    const silverMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      emissive: '#94a3b8',
      emissiveIntensity: 0.55,
      metalness: 0.92,
      roughness: 0.16,
    });

    // Multi-tiered hexagonal championship dais
    const baseTier = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.1, 0.55, 6), titaniumMat);
    baseTier.position.y = -0.6;
    const midTier = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.35, 6), titaniumMat);
    midTier.position.y = -0.18;
    const crimsonTrim = new THREE.Mesh(new THREE.TorusGeometry(4.52, 0.06, 8, 6), crimsonMat);
    crimsonTrim.rotation.x = Math.PI / 2;
    crimsonTrim.position.y = -0.32;
    const silverTrim = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.036, 8, 6), silverMat);
    silverTrim.rotation.x = Math.PI / 2;
    silverTrim.position.y = 0.02;

    this.scene.add(baseTier, midTier, crimsonTrim, silverTrim);

    // Floating holographic championship core & rotating rings above central dais
    this.centralObelisk = new THREE.Group();
    this.centralObelisk.position.set(0, 2.5, 0);

    const prism = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshStandardMaterial({
        color: '#ff1e3c',
        emissive: '#ff1e3c',
        emissiveIntensity: 1.6,
        metalness: 0.85,
        roughness: 0.14,
        wireframe: false,
      })
    );
    prism.scale.set(0.85, 1.55, 0.85);

    const cage = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.42, 1),
      new THREE.MeshBasicMaterial({
        color: '#f8fafc',
        wireframe: true,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
      })
    );

    const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.035, 10, 64), crimsonMat);
    r1.rotation.x = Math.PI * 0.35;
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.024, 10, 6), silverMat);
    r2.rotation.y = Math.PI * 0.25;

    this.centralObelisk.add(prism, cage, r1, r2);
    this.scene.add(this.centralObelisk);
  }

  private buildColosseumArchitecture(): void {
    // 24 GPU-Instanced towering titanium stadium pylons
    const pylonCount = 24;
    const pylonGeo = new THREE.BoxGeometry(0.75, 14.5, 0.75);
    const pylonMat = new THREE.MeshStandardMaterial({
      color: '#0e1118',
      emissive: '#22050c',
      emissiveIntensity: 0.5,
      metalness: 0.92,
      roughness: 0.24,
    });
    const instPylons = new THREE.InstancedMesh(pylonGeo, pylonMat, pylonCount);

    const stripGeo = new THREE.BoxGeometry(0.14, 12.2, 0.14);
    const stripMat = new THREE.MeshBasicMaterial({
      color: '#ff1e3c',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
    });
    const instStrips = new THREE.InstancedMesh(stripGeo, stripMat, pylonCount);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < pylonCount; i++) {
      const a = (i / pylonCount) * Math.PI * 2;
      const r = 22.8;
      dummy.position.set(Math.cos(a) * r, 6.2, Math.sin(a) * r);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      instPylons.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * (r - 0.45), 6.2, Math.sin(a) * (r - 0.45));
      dummy.updateMatrix();
      instStrips.setMatrixAt(i, dummy.matrix);
    }
    instPylons.instanceMatrix.needsUpdate = true;
    instStrips.instanceMatrix.needsUpdate = true;
    this.scene.add(instPylons, instStrips);

    // 6 Animated Volumetric Stadium Spotlight Cones sweeping across the arena
    const beamGeo = new THREE.ConeGeometry(3.4, 22, 20, 1, true);
    beamGeo.translate(0, -11, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const u = {
        uColor: { value: new THREE.Color(i % 2 === 0 ? '#ff1e3c' : '#e2e8f0') },
        uIllumination: { value: 0.12 },
      };
      this.beamUniformsList.push(u);

      const mat = new THREE.ShaderMaterial({
        vertexShader: STADIUM_BEAM_VERT,
        fragmentShader: STADIUM_BEAM_FRAG,
        uniforms: u,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const beam = new THREE.Mesh(beamGeo, mat);
      beam.position.set(Math.cos(a) * 20.5, 13.5, Math.sin(a) * 20.5);
      beam.lookAt(0, 0, 0);
      beam.rotateX(Math.PI / 2);
      this.scene.add(beam);
      this.stadiumBeams.push(beam);
    }
  }

  private buildOverheadHolographicBanner(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(10, 4, 8, 0.72)';
      ctx.fillRect(0, 0, 2048, 160);
      ctx.fillStyle = '#ff1e3c';
      ctx.fillRect(0, 0, 2048, 6);
      ctx.fillRect(0, 154, 2048, 6);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 54px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        'THE ARENA   //   17 COMPETITIONS   //   STATE · NATIONAL · HACKATHONS   //   THE ARENA   //   ',
        32,
        82
      );
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);

    const cylGeo = new THREE.CylinderGeometry(19.6, 19.6, 1.9, 64, 1, true);
    const cylMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.tickerBanner = new THREE.Mesh(cylGeo, cylMat);
    this.tickerBanner.position.y = 8.4;
    this.scene.add(this.tickerBanner);
  }

  private createStationBannerTexture(station: ArenaStation): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 220;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 512, 220);
      ctx.fillStyle = 'rgba(10, 12, 18, 0.86)';
      ctx.beginPath();
      ctx.roundRect(10, 10, 492, 200, 18);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = station.accentColor;
      ctx.stroke();

      // Top metadata line: Year + Level
      ctx.fillStyle = station.accentColor;
      ctx.font = '700 24px ui-monospace, monospace';
      ctx.fillText(
        `${station.code} · ${station.competition.year} · ${station.competition.level.toUpperCase()}`,
        32,
        52
      );

      // Event Title (wrapped cleanly)
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 30px system-ui, -apple-system, sans-serif';
      const words = station.competition.event.split(' ');
      let line = '';
      let y = 98;
      let lineCount = 0;
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > 445 && line) {
          ctx.fillText(line, 32, y);
          line = word;
          y += 36;
          lineCount++;
          if (lineCount >= 2) break;
        } else {
          line = test;
        }
      }
      if (line && lineCount < 2) ctx.fillText(line, 32, y);

      // Authentic Placement + Prize (only if prize exists!)
      ctx.fillStyle = station.tier === 'champion' ? '#fbbf24' : '#e2e8f0';
      ctx.font = '700 24px ui-monospace, monospace';
      const footer = station.competition.prize
        ? `${station.competition.placement.toUpperCase()} · ${station.competition.prize}`
        : station.competition.placement.toUpperCase();
      ctx.fillText(footer, 32, 184);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private buildCompetitionStations(): void {
    const hexBaseGeo = new THREE.CylinderGeometry(1.45, 1.68, 0.42, 6);
    const hexRimGeo = new THREE.TorusGeometry(1.52, 0.045, 8, 6);
    const champGemGeo = new THREE.OctahedronGeometry(0.42, 0);
    const podiumTorusGeo = new THREE.TorusGeometry(0.38, 0.07, 10, 24);
    const contenderBoxGeo = new THREE.BoxGeometry(0.46, 0.46, 0.46);
    const beamGeo = new THREE.CylinderGeometry(0.42, 0.95, 3.6, 6, 1, true);
    const hitGeo = new THREE.SphereGeometry(1.9, 12, 12);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    const baseTitaniumMat = new THREE.MeshStandardMaterial({
      color: '#12151f',
      emissive: '#090b10',
      emissiveIntensity: 0.35,
      metalness: 0.92,
      roughness: 0.22,
    });

    ARENA_STATIONS.forEach((def) => {
      const group = new THREE.Group();
      group.position.set(def.worldPosition[0], -0.7, def.worldPosition[2]);

      const liftGroup = new THREE.Group();
      liftGroup.position.y = def.worldPosition[1];
      group.add(liftGroup);

      const accent = new THREE.Color(def.accentColor);
      const rimMat = new THREE.MeshStandardMaterial({
        color: accent,
        emissive: accent,
        emissiveIntensity: def.tier === 'champion' ? 1.55 : 0.9,
        metalness: 0.85,
        roughness: 0.16,
      });

      const platform = new THREE.Mesh(hexBaseGeo, baseTitaniumMat);
      const rim = new THREE.Mesh(hexRimGeo, rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.21;

      const emblemGeo =
        def.tier === 'champion'
          ? champGemGeo
          : def.tier === 'podium'
            ? podiumTorusGeo
            : contenderBoxGeo;
      const emblem = new THREE.Mesh(emblemGeo, rimMat);
      emblem.position.y = 1.15;

      // Hydraulic rising energy column underneath the hex station
      const beamMat = new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = -1.75;

      // Floating holographic banner sprite
      const bannerTex = this.createStationBannerTexture(def);
      const bannerMat = new THREE.SpriteMaterial({
        map: bannerTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const banner = new THREE.Sprite(bannerMat);
      banner.position.set(0, 2.38, 0);
      banner.scale.set(2.95, 1.28, 1);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.y = 1.2;
      hitMesh.userData = { stationIndex: def.index, stationId: def.id };

      liftGroup.add(platform, rim, emblem, beam, banner, hitMesh);
      this.scene.add(group);
      this.hitMeshes.push(hitMesh);

      this.stations.push({
        def,
        group,
        liftGroup,
        rimMat,
        emblem,
        beamMat,
        bannerMat,
        hitMesh,
        baseY: def.worldPosition[1],
        liftCurrent: 0,
        highlight: 0,
      });
    });
  }

  private buildArenaSparks(): void {
    const count = Math.round(900 * this.pacer.profile.particleScale);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const cRed = new THREE.Color('#ff1e3c');
    const cWhite = new THREE.Color('#f8fafc');

    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 3 + Math.random() * 21;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = Math.random() * 11.5;
      pos[i * 3 + 2] = Math.sin(a) * r;

      const c = i % 3 === 0 ? cWhite : cRed;
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

    this.arenaSparks = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.085,
        vertexColors: true,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scene.add(this.arenaSparks);
  }

  private buildReverseHyperspaceRig(): void {
    this.wormholeRig = new THREE.Group();
    this.wormholeRig.visible = false;

    this.wormholeUniforms = {
      uTime: { value: 0 },
      uWarpProgress: { value: 0 },
      uWarpIntensity: { value: 0 },
      uColorA: { value: new THREE.Color('#ff1e3c') },
      uColorB: { value: new THREE.Color('#e2e8f0') },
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

    const ringGeo = new THREE.TorusGeometry(3.1, 0.045, 6, 6);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#ff1e3c' : '#f1f5f9',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const r = new THREE.Mesh(ringGeo, mat);
      r.position.z = -5 - i * 5.4;
      r.rotation.z = (i * Math.PI) / 6;
      this.wormholeRig.add(r);
      this.tunnelRings.push(r);
    }

    this.camera.add(this.wormholeRig);
  }

  // ---------------------------------------------------------------------------
  // Public Control API
  // ---------------------------------------------------------------------------

  public skipIntro(): void {
    if (!this.introActive) return;
    this.introActive = false;
    this.illumination = 1.0;
    this.callbacks.onIntroComplete?.();
  }

  public focusStation(index: number | null): void {
    if (this.introActive) this.skipIntro();
    this.selectedIndex = index;
    if (index !== null && ARENA_STATIONS[index]) {
      this.orbitYawTarget = ARENA_STATIONS[index].angle;
    }
  }

  public triggerReturnWarp(onMidpoint: () => void, onComplete: () => void): boolean {
    if (this.returnWarp) return false;
    this.skipIntro();
    this.wormholeRig.visible = true;
    this.returnWarp = {
      elapsed: 0,
      duration: 1.68,
      startFov: this.camera.fov,
      midpointFired: false,
      onMidpoint,
      onComplete,
    };
    return true;
  }

  // ---------------------------------------------------------------------------
  // Canvas-Scoped Pointer + Touch Interaction
  // ---------------------------------------------------------------------------

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('orientationchange', this.handleResize, { passive: true });
    window.visualViewport?.addEventListener('resize', this.handleResize, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibility);

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', this.handlePointerCancel, { passive: true });
  }

  private handleVisibility = (): void => {
    this.isPaused = document.hidden;
    if (!this.isPaused && !this.rafId && !this.disposed) {
      this.lastMs = performance.now();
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
    const nextProfile = detectGpuQualityProfile();
    this.isCoarsePointer = nextProfile.isCoarsePointer;
    this.currentDpr = Math.min(this.currentDpr, nextProfile.maxDpr);

    this.baseFov = this.computeResponsiveFov(width, height);
    this.camera.aspect = width / height;
    if (!this.returnWarp) this.camera.fov = this.baseFov;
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
    if (this.returnWarp || this.dragPointerId !== null) return;
    this.dragActive = true;
    this.dragPointerId = e.pointerId;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.dragLastX = e.clientX;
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
      this.dragLastX = e.clientX;
      const dist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
      if (dist > this.dragMaxDist) this.dragMaxDist = dist;

      if (dist > 6 && this.selectedIndex === null) {
        this.orbitYawTarget -= dx * 0.0052;
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.returnWarp || e.pointerId !== this.dragPointerId) return;
    const wasTap = this.dragMaxDist < 16 && e.target === this.renderer.domElement;
    this.dragActive = false;
    this.dragPointerId = null;

    if (!wasTap) return;

    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;
    this.pointerNdc.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);

    if (hits.length > 0) {
      const idx = hits[0].object.userData.stationIndex as number;
      const found = ARENA_STATIONS[idx];
      if (found) {
        this.focusStation(idx);
        this.callbacks.onStationSelect?.(found);
      }
    }
  };

  private handlePointerCancel = (): void => {
    this.dragActive = false;
    this.dragPointerId = null;
  };

  // ---------------------------------------------------------------------------
  // Main 120Hz Loop
  // ---------------------------------------------------------------------------

  private start(): void {
    const tick = (nowMs: number) => {
      if (this.disposed || this.isPaused) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);

      const rawMs = nowMs - this.lastMs;
      this.lastMs = nowMs;
      const dt = Math.min(0.05, Math.max(0.001, rawMs * 0.001));
      const elapsed = (nowMs - this.startMs) * 0.001;

      this.pacer.sample(rawMs, (nextDpr) => {
        this.currentDpr = nextDpr;
        this.renderer.setPixelRatio(this.currentDpr);
        this.composer.setPixelRatio(this.currentDpr);
      });

      if (this.returnWarp) {
        this.updateReturnWarp(dt, elapsed);
      } else {
        this.updateCamera(dt, elapsed);
        this.updateRaycasting();
        this.updateArenaEntities(dt, elapsed);
      }

      if (this.pacer.postProcessingEnabled) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private updateCamera(dt: number, elapsed: number): void {
    if (this.introActive) {
      this.introElapsed += dt;
      const u = THREE.MathUtils.clamp(this.introElapsed / this.introDuration, 0, 1);
      const eased = easeOutCubic(u);
      this.illumination = 0.12 + eased * 0.88;

      const aspect = this.viewportW / Math.max(1, this.viewportH);
      const targetDist = aspect < 0.78 ? 25.5 : 21.5;
      this.camPosCurrent.set(0, 14 - eased * 8.2, 31 - eased * (31 - targetDist));
      this.camLookCurrent.set(0, 0.9, 0);
      this.camera.position.copy(this.camPosCurrent);
      this.camera.lookAt(this.camLookCurrent);

      if (u >= 1) {
        this.introActive = false;
        this.illumination = 1.0;
        this.callbacks.onIntroComplete?.();
      }
      return;
    }

    this.pointerSmooth.x = damp(this.pointerSmooth.x, this.pointerTarget.x, 5.2, dt);
    this.pointerSmooth.y = damp(this.pointerSmooth.y, this.pointerTarget.y, 5.2, dt);
    this.orbitYaw = damp(this.orbitYaw, this.orbitYawTarget, 5.8, dt);

    const aspect = this.viewportW / Math.max(1, this.viewportH);
    const isPortrait = aspect < 0.78;

    if (this.selectedIndex !== null && this.stations[this.selectedIndex]) {
      const st = this.stations[this.selectedIndex];
      const ang = st.def.angle;
      const camDist = isPortrait ? 20.6 : 19.2;
      this.tmpPos.set(
        Math.sin(ang) * camDist + this.pointerSmooth.x * 0.55,
        (isPortrait ? 4.2 : 3.6) + this.pointerSmooth.y * 0.35,
        Math.cos(ang) * camDist
      );
      this.tmpLook.set(
        st.def.worldPosition[0],
        (isPortrait ? 0.5 : 1.75),
        st.def.worldPosition[2]
      );
    } else {
      const dist = isPortrait ? 25.5 : 21.5;
      const yaw = this.orbitYaw + Math.sin(elapsed * 0.12) * 0.06 + this.pointerSmooth.x * 0.14;
      this.tmpPos.set(
        Math.sin(yaw) * dist,
        (isPortrait ? 6.8 : 5.6) + this.pointerSmooth.y * 0.5,
        Math.cos(yaw) * dist
      );
      this.tmpLook.set(0, isPortrait ? 0.35 : 1.1, 0);
    }

    const alpha = 1 - Math.exp(-5.4 * dt);
    this.camPosCurrent.lerp(this.tmpPos, alpha);
    this.camLookCurrent.lerp(this.tmpLook, alpha);

    this.camera.position.copy(this.camPosCurrent);
    this.tmpMat4.lookAt(this.camera.position, this.camLookCurrent, WORLD_UP);
    this.tmpQuat.setFromRotationMatrix(this.tmpMat4);
    this.camera.quaternion.slerp(this.tmpQuat, 1 - Math.exp(-9.0 * dt));
  }

  private updateRaycasting(): void {
    if (this.isCoarsePointer || this.dragActive || !this.pointerDirty || this.introActive) return;
    this.pointerDirty = false;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);

    let nextId: string | null = null;
    if (hits.length > 0 && hits[0].distance < 48) {
      nextId = (hits[0].object.userData.stationId as string) || null;
    }

    if (nextId !== this.hoveredId) {
      this.hoveredId = nextId;
      this.renderer.domElement.style.cursor = nextId ? 'pointer' : 'grab';
      const found = nextId ? ARENA_STATIONS.find((s) => s.id === nextId) || null : null;
      this.callbacks.onStationHover?.(found);
    }
  }

  private updateArenaEntities(dt: number, elapsed: number): void {
    this.floorUniforms.uTime.value = elapsed;
    this.floorUniforms.uIllumination.value = this.illumination;

    for (let i = 0; i < this.beamUniformsList.length; i++) {
      this.beamUniformsList[i].uIllumination.value = this.illumination;
      const beam = this.stadiumBeams[i];
      if (beam) {
        beam.rotation.z = Math.sin(elapsed * 0.45 + i * 1.1) * 0.16;
      }
    }

    // Animate central championship obelisk & overhead holographic ticker
    if (this.centralObelisk) {
      this.centralObelisk.children[0].rotation.y = elapsed * 0.55;
      this.centralObelisk.children[1].rotation.y = -elapsed * 0.35;
      this.centralObelisk.children[2].rotation.z = elapsed * 0.72;
      this.centralObelisk.children[3].rotation.z = -elapsed * 0.48;
      this.centralObelisk.position.y = 2.5 + Math.sin(elapsed * 1.3) * 0.14;
    }

    if (this.tickerBanner) {
      this.tickerBanner.rotation.y = elapsed * 0.085;
    }

    this.arenaSparks.rotation.y = elapsed * 0.03;

    // Update all 17 Hexagonal Competition Stations (physical rise animation when selected!)
    let hoverLabel = '';
    let hoverX = 0;
    let hoverY = 0;
    let hoverVis = false;

    for (let i = 0; i < this.stations.length; i++) {
      const st = this.stations[i];
      const isSelected = this.selectedIndex === i;
      const isHovered = this.hoveredId === st.def.id;

      const targetLift = isSelected ? 1.65 : isHovered ? 0.42 : 0;
      const targetHi = isSelected ? 1.0 : isHovered ? 0.6 : 0;

      st.liftCurrent = damp(st.liftCurrent, targetLift, 6.4, dt);
      st.highlight = damp(st.highlight, targetHi, 7.5, dt);

      st.liftGroup.position.y =
        st.baseY + st.liftCurrent + Math.sin(elapsed * 1.2 + i * 0.65) * 0.06;
      st.emblem.rotation.y += dt * (0.65 + st.highlight * 1.8);
      st.emblem.rotation.x = Math.sin(elapsed * 0.8 + i) * 0.18;

      st.rimMat.emissiveIntensity =
        (st.def.tier === 'champion' ? 1.45 : 0.85) + st.highlight * 1.35;
      st.beamMat.opacity = 0.08 + st.highlight * 0.48;
      st.bannerMat.opacity =
        this.selectedIndex === null || isSelected ? 0.94 : 0.42;

      if (isHovered && !isSelected) {
        this.tmpProj.copy(st.group.position);
        this.tmpProj.y += st.liftGroup.position.y + 3.2;
        this.tmpProj.project(this.camera);
        if (this.tmpProj.z < 1) {
          hoverLabel = `${st.def.competition.event} · ${st.def.competition.placement}`;
          hoverX = (this.tmpProj.x * 0.5 + 0.5) * this.viewportW;
          hoverY = (-this.tmpProj.y * 0.5 + 0.5) * this.viewportH;
          hoverVis = true;
        }
      }
    }

    this.callbacks.onHoverProjected?.(hoverLabel, hoverX, hoverY, hoverVis);
  }

  private updateReturnWarp(dt: number, elapsed: number): void {
    const warp = this.returnWarp;
    if (!warp) return;

    warp.elapsed += dt;
    const t = warp.elapsed;
    const u = THREE.MathUtils.clamp(t / warp.duration, 0, 1);

    const warpIn = easeInOutQuart(THREE.MathUtils.clamp((t - 0.1) / 0.42, 0, 1));
    const warpOut = 1 - easeOutCubic(THREE.MathUtils.clamp((t - 1.26) / 0.42, 0, 1));
    const intensity = Math.min(warpIn, warpOut);

    this.camera.fov = THREE.MathUtils.lerp(warp.startFov, this.baseFov + 30, intensity);
    this.camera.updateProjectionMatrix();

    this.wormholeUniforms.uTime.value = elapsed;
    this.wormholeUniforms.uWarpIntensity.value = intensity;
    this.wormholeUniforms.uWarpProgress.value = intensity;

    for (let i = 0; i < this.tunnelRings.length; i++) {
      const r = this.tunnelRings[i];
      (r.material as THREE.MeshBasicMaterial).opacity = intensity * 0.7;
      r.position.z += dt * 48 * (0.9 + intensity * 2.2);
      r.rotation.z += dt * (i % 2 === 0 ? 1.8 : -1.8);
      if (r.position.z > 2) r.position.z -= 14 * 5.4;
    }

    let flash = 0;
    if (t >= 1.02 && t <= 1.28) flash = easeInOutQuart((t - 1.02) / 0.26);
    else if (t > 1.28) flash = 1 - easeOutCubic(THREE.MathUtils.clamp((t - 1.28) / 0.4, 0, 1));

    this.bloomPass.strength = (this.isCoarsePointer ? 0.34 : 0.54) + intensity * 0.85;
    this.cinematicPass.uniforms.uChromatic.value = 0.0007 + intensity * 0.012;
    this.cinematicPass.uniforms.uWarpFlash.value = flash;

    if (t >= 1.22 && !warp.midpointFired) {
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
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibility);

    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);

    disposeThreeResources(this.scene, this.renderer, this.composer, this.container);
  }
}
