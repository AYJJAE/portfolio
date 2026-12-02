import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { COMM_CHANNELS, type CommChannel, type CommChannelKind } from '../config/contactArray';
import {
  AdaptiveFramePacer,
  detectGpuQualityProfile,
  disposeThreeResources,
} from './gpuQuality';

export interface ContactArrayCallbacks {
  onTerminalSelect?: (channel: CommChannel) => void;
  onTerminalHover?: (channel: CommChannel | null, screenX: number, screenY: number) => void;
  onReturnPortalClick?: () => void;
  onArrivalComplete?: () => void;
}

interface Terminal3D {
  channel: CommChannel;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  frameMat: THREE.MeshStandardMaterial;
  screenMat: THREE.MeshBasicMaterial;
  beaconMat: THREE.MeshBasicMaterial;
  basePos: THREE.Vector3;
  focusCurrent: number;
}

interface OrbitingSatellite {
  group: THREE.Group;
  orbitRadius: number;
  orbitHeight: number;
  orbitSpeed: number;
  orbitTilt: number;
  phase: number;
  strobeMat: THREE.MeshBasicMaterial;
}

interface ActiveBeamState {
  targetChannelId: CommChannelKind | 'deep-space';
  elapsed: number;
  duration: number;
  onComplete?: () => void;
  completed: boolean;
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

function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

const PLANET_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vPosWorld = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PLANET_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform float uMobile;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  varying vec3 vLocalPos;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    v += a * noise(p); p *= 2.04; a *= 0.5;
    v += a * noise(p); p *= 2.04; a *= 0.5;
    v += a * noise(p);
    if (uMobile < 0.5) {
      p *= 2.04; a *= 0.5;
      v += a * noise(p);
    }
    return v;
  }

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vPosWorld);
    vec3 L = normalize(uSunDir);

    vec3 p = normalize(vLocalPos) * 3.4;
    float rot = uTime * 0.012;
    mat2 r2 = mat2(cos(rot), -sin(rot), sin(rot), cos(rot));
    p.xz = r2 * p.xz;

    float terrain = fbm(p);
    float clouds = fbm(p * 1.65 + vec3(uTime * 0.022, 0.0, -uTime * 0.014));

    vec3 deepOcean = vec3(0.015, 0.04, 0.048);
    vec3 landDark = vec3(0.055, 0.11, 0.105);
    vec3 silverPeak = vec3(0.32, 0.42, 0.44);
    float landMask = smoothstep(0.47, 0.62, terrain);
    vec3 surface = mix(deepOcean, landDark, landMask);
    surface = mix(surface, silverPeak, smoothstep(0.68, 0.84, terrain));

    float cloudMask = smoothstep(0.56, 0.78, clouds) * 0.55;
    surface = mix(surface, vec3(0.82, 0.9, 0.88), cloudMask);

    float ndl = dot(N, L);
    float diffuse = smoothstep(-0.14, 0.85, ndl);
    float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.2);

    // Subtle warm-white / emerald nocturnal orbital beacon veins on the night hemisphere
    float nightMask = smoothstep(0.08, -0.35, ndl);
    float cityNoise = smoothstep(0.73, 0.84, noise(p * 4.8)) * landMask;
    vec3 nightLights = mix(vec3(0.08, 0.82, 0.56), vec3(1.0, 0.94, 0.78), 0.55) * cityNoise * nightMask * 0.75;

    // Warm sunlit horizon + emerald atmospheric rim scatter
    vec3 sunTint = vec3(1.0, 0.96, 0.88);
    vec3 rimColor = mix(vec3(0.06, 0.78, 0.55), vec3(0.98, 0.94, 0.82), smoothstep(-0.1, 0.75, ndl));
    vec3 col = surface * (0.06 + diffuse * 1.15) * sunTint + nightLights + rimColor * fresnel * (0.35 + diffuse * 0.95);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const ATMO_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vPosWorld = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ATMO_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vPosWorld);
    vec3 L = normalize(uSunDir);
    float rim = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 3.6);
    float sunSide = smoothstep(-0.35, 0.8, dot(N, L));
    vec3 emerald = vec3(0.07, 0.82, 0.56);
    vec3 warmWhite = vec3(1.0, 0.95, 0.82);
    vec3 col = mix(emerald, warmWhite, sunSide * 0.58);
    float alpha = rim * (0.28 + sunSide * 0.72);
    gl_FragColor = vec4(col * 1.25, alpha);
  }
`;

const DECK_FLOOR_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const DECK_FLOOR_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uPulseBoost;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float rings = smoothstep(0.955, 0.995, abs(sin(r * 24.0 - uTime * (1.2 + uPulseBoost * 2.4))));
    float angle = atan(p.y, p.x);
    float spokes = smoothstep(0.985, 0.999, abs(cos(angle * 6.0))) * smoothstep(0.18, 0.95, r);
    float edgeFade = smoothstep(1.0, 0.62, r);
    float rimGlow = smoothstep(0.88, 0.98, r) * smoothstep(1.0, 0.95, r);

    vec3 base = vec3(0.015, 0.028, 0.032);
    vec3 emerald = vec3(0.06, 0.76, 0.52);
    vec3 silver = vec3(0.75, 0.82, 0.88);
    vec3 col = base + emerald * (rings * 0.34 + rimGlow * 0.75) + silver * (spokes * 0.25);
    float alpha = (0.68 * edgeFade + rimGlow * 0.75) * (0.85 + uPulseBoost * 0.2);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
  }
`;

function createTerminalTexture(channel: CommChannel): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Deep translucent obsidian-emerald terminal panel
    const grad = ctx.createLinearGradient(0, 0, 512, 320);
    grad.addColorStop(0, 'rgba(3, 18, 16, 0.94)');
    grad.addColorStop(1, 'rgba(6, 13, 18, 0.96)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 320);

    // Subtle horizontal holographic scanlines
    ctx.fillStyle = 'rgba(16, 185, 129, 0.045)';
    for (let y = 0; y < 320; y += 6) {
      ctx.fillRect(0, y, 512, 2);
    }

    // Metallic silver inner border + emerald corner brackets
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, 484, 292);

    ctx.strokeStyle = channel.accentColor;
    ctx.lineWidth = 4;
    const b = 28;
    // Top-left
    ctx.beginPath();
    ctx.moveTo(14, 14 + b);
    ctx.lineTo(14, 14);
    ctx.lineTo(14 + b, 14);
    // Top-right
    ctx.moveTo(498 - b, 14);
    ctx.lineTo(498, 14);
    ctx.lineTo(498, 14 + b);
    // Bottom-left
    ctx.moveTo(14, 306 - b);
    ctx.lineTo(14, 306);
    ctx.lineTo(14 + b, 306);
    // Bottom-right
    ctx.moveTo(498 - b, 306);
    ctx.lineTo(498, 306);
    ctx.lineTo(498, 306 - b);
    ctx.stroke();

    // Header code & frequency
    ctx.fillStyle = '#34d399';
    ctx.font = '700 20px monospace';
    ctx.fillText(`${channel.code}  //  ONLINE`, 34, 56);

    ctx.fillStyle = 'rgba(254, 243, 199, 0.85)';
    ctx.font = '600 18px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(channel.frequencyMhz, 478, 56);
    ctx.textAlign = 'left';

    // Divider
    ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.fillRect(34, 72, 444, 2);

    // Channel Name
    ctx.fillStyle = '#fffbeb';
    ctx.font = '700 44px system-ui, -apple-system, sans-serif';
    ctx.fillText(channel.label, 34, 138);

    // Handle / Address
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 23px monospace';
    const trimmedHandle =
      channel.handle.length > 30 ? `${channel.handle.slice(0, 29)}…` : channel.handle;
    ctx.fillText(trimmedHandle, 34, 184);

    // Protocol tag
    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
    ctx.fillRect(34, 224, 315, 42);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(34, 224, 315, 42);

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '600 18px monospace';
    ctx.fillText(channel.protocol, 48, 251);

    // Signal wave glyph
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= 96; x += 4) {
      const sy = 245 + Math.sin(x * 0.22) * (6 + Math.sin(x * 0.06) * 6);
      if (x === 0) ctx.moveTo(378 + x, sy);
      else ctx.lineTo(378 + x, sy);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * PHASE 06 — CONTACT: THE COMMUNICATION ARRAY
 * Isolated, peaceful deep-space communication observatory overlooking a massive planet,
 * distant spiral galaxies, rotating parabolic communication antenna, orbiting satellite array,
 * floating holographic channel terminals, and an interactive relay satellite that rotates
 * toward the selected communication channel and fires an animated transmission beam.
 */
export class ContactArrayEngine {
  private container: HTMLElement;
  private callbacks: ContactArrayCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private pacer: AdaptiveFramePacer;
  private currentDpr: number;
  private isCoarsePointer: boolean;
  private baseFov = 54;
  private viewportW = 1280;
  private viewportH = 720;

  private rafId: number | null = null;
  private startTimeMs = performance.now();
  private lastFrameMs = performance.now();
  private disposed = false;
  private isPaused = false;
  private frameCounter = 0;

  // Arrival glide
  private arrivalElapsed = 0;
  private readonly arrivalDuration = 1.3;
  private arrivalDone = false;

  // Orbit & pointer camera control
  private orbitYawTarget = 0;
  private orbitYawCurrent = 0;
  private orbitPitchTarget = 0.06;
  private orbitPitchCurrent = 0.06;
  private pointerTarget = new THREE.Vector2(0, 0);
  private pointerSmooth = new THREE.Vector2(0, 0);
  private pointerNdc = new THREE.Vector2(99, 99);
  private pointerDirty = false;
  private pointerClientX = 0;
  private pointerClientY = 0;

  private activePointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStartYaw = 0;
  private dragStartPitch = 0;
  private dragMaxDist = 0;

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private hitMeshes: THREE.Mesh[] = [];
  private hoveredId: string | null = null;
  private selectedChannelId: CommChannelKind | null = null;

  // Scene Actors
  private planetUniforms!: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uMobile: { value: number };
  };
  private atmoUniforms!: { uSunDir: { value: THREE.Vector3 } };
  private deckUniforms!: { uTime: { value: number }; uPulseBoost: { value: number } };
  private planetMesh!: THREE.Mesh;
  private galaxyGroups: THREE.Points[] = [];

  // Massive Rotating Communication Antenna
  private antennaAzimuthGroup!: THREE.Group;
  private antennaDishPivot!: THREE.Group;
  private emitterTipLocal = new THREE.Vector3(0, 2.45, 0);
  private emitterWorldPos = new THREE.Vector3(0, 2.0, -8.8);
  private dishPulseRings: { mesh: THREE.Mesh; phase: number }[] = [];

  // Interactive Relay Satellite + Background Orbital Array
  private relaySatellite!: THREE.Group;
  private relayBasePos = new THREE.Vector3(0, 4.95, -6.4);
  private relayTargetQuat = new THREE.Quaternion();
  private relayLookMat = new THREE.Matrix4();
  private orbitingSats: OrbitingSatellite[] = [];

  // Animated Transmission Beams (Observatory -> Relay Sat -> Channel Terminal / Deep Space)
  private beamLeg1!: THREE.Mesh;
  private beamLeg2!: THREE.Mesh;
  private beamLeg1Mat!: THREE.MeshBasicMaterial;
  private beamLeg2Mat!: THREE.MeshBasicMaterial;
  private signalPacket1!: THREE.Mesh;
  private signalPacket2!: THREE.Mesh;
  private activeBeam: ActiveBeamState | null = null;
  private formTransmitting = false;
  private formTransmitIntensity = 0;

  // Floating Holographic Channel Terminals & Return Portal
  private terminals: Terminal3D[] = [];
  private returnPortalGroup!: THREE.Group;
  private returnPortalRings: THREE.Object3D[] = [];
  private returnWarp: ReturnWarpState | null = null;

  // Scratch vectors (zero per-frame allocations)
  private tmpVecA = new THREE.Vector3();
  private tmpVecB = new THREE.Vector3();
  private tmpMid = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private tmpUp = new THREE.Vector3(0, 1, 0);
  private tmpQuat = new THREE.Quaternion();
  private deepSpaceTarget = new THREE.Vector3(0, 18, -36);

  constructor(container: HTMLElement, callbacks: ContactArrayCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    const quality = detectGpuQualityProfile();
    this.pacer = new AdaptiveFramePacer('ContactArrayEngine', quality);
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
    this.scene.background = new THREE.Color('#020507');
    this.scene.fog = new THREE.FogExp2('#020608', 0.0042);

    this.baseFov = this.computeResponsiveFov(width, height);
    this.camera = new THREE.PerspectiveCamera(this.baseFov, width / height, 0.1, 360);
    this.camera.position.set(0, 4.4, 15.5);

    if (quality.usePostProcessing) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5))),
        0.52,
        0.55,
        0.34
      );
      this.composer.addPass(this.bloomPass);
    }

    this.setupLighting();
    this.buildStarfieldAndGalaxies();
    this.buildMassivePlanetHorizon();
    this.buildObservatoryDeckAndAntenna();
    this.buildInteractiveRelaySatellite();
    this.buildOrbitalSatelliteArray();
    this.buildChannelTerminals();
    this.buildTransmissionBeams();
    this.buildReturnPortal();

    this.renderer.compile(this.scene, this.camera);
    this.bindEvents();
    this.pacer.publishGlobalTelemetry(this.renderer);
    this.start();
  }

  private computeResponsiveFov(w: number, h: number): number {
    const aspect = w / Math.max(1, h);
    if (aspect < 0.72) return 68;
    if (aspect < 1.05) return 60;
    return 52;
  }

  private setupLighting(): void {
    this.scene.add(new THREE.AmbientLight('#8fb8b0', 0.52));

    const starSun = new THREE.DirectionalLight('#fff6df', 1.7);
    starSun.position.set(22, 16, 12);
    this.scene.add(starSun);

    const emeraldRim = new THREE.DirectionalLight('#10b981', 1.15);
    emeraldRim.position.set(-18, 6, -20);
    this.scene.add(emeraldRim);

    const dishPoint = new THREE.PointLight('#34d399', 2.4, 24, 1.4);
    dishPoint.position.set(0, 2.2, -8.5);
    this.scene.add(dishPoint);
  }

  private buildStarfieldAndGalaxies(): void {
    const starCount = Math.round(4200 * this.pacer.profile.particleScale);
    const pos = new Float32Array(starCount * 3);
    const col = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color('#fffbeb'),
      new THREE.Color('#e2e8f0'),
      new THREE.Color('#a7f3d0'),
      new THREE.Color('#fef3c7'),
    ];

    for (let i = 0; i < starCount; i++) {
      const r = 45 + Math.random() * 145;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = palette[i % palette.length];
      const b = 0.55 + Math.random() * 0.45;
      col[i * 3] = c.r * b;
      col[i * 3 + 1] = c.g * b;
      col[i * 3 + 2] = c.b * b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.48,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.scene.add(new THREE.Points(starGeo, starMat));

    // Twin Distant Spiral Galaxies overlooking deep space
    const galaxySpecs = [
      { pos: [-34, 24, -76] as [number, number, number], rot: [0.95, 0.3, 0.4] as [number, number, number], radius: 14, inner: '#fef3c7', outer: '#10b981' },
      { pos: [38, 19, -86] as [number, number, number], rot: [0.72, -0.5, -0.32] as [number, number, number], radius: 12, inner: '#e2e8f0', outer: '#34d399' },
    ];
    const perGal = Math.round(900 * this.pacer.profile.particleScale);

    galaxySpecs.forEach((spec) => {
      const gPos = new Float32Array(perGal * 3);
      const gCol = new Float32Array(perGal * 3);
      const cIn = new THREE.Color(spec.inner);
      const cOut = new THREE.Color(spec.outer);
      const mixC = new THREE.Color();

      for (let i = 0; i < perGal; i++) {
        const rad = Math.pow(Math.random(), 1.5) * spec.radius;
        const arm = ((i % 3) / 3) * Math.PI * 2 + rad * 0.45;
        const jitter = (Math.random() - 0.5) * (0.35 + rad * 0.14);
        gPos[i * 3] = Math.cos(arm) * rad + jitter;
        gPos[i * 3 + 1] = (Math.random() - 0.5) * (0.7 / (1 + rad * 0.15));
        gPos[i * 3 + 2] = Math.sin(arm) * rad + jitter;

        mixC.copy(cIn).lerp(cOut, rad / spec.radius);
        gCol[i * 3] = mixC.r;
        gCol[i * 3 + 1] = mixC.g;
        gCol[i * 3 + 2] = mixC.b;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(gCol, 3));
      const pts = new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          size: 0.42,
          vertexColors: true,
          transparent: true,
          opacity: 0.68,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      pts.position.set(...spec.pos);
      pts.rotation.set(...spec.rot);
      this.scene.add(pts);
      this.galaxyGroups.push(pts);
    });
  }

  private buildMassivePlanetHorizon(): void {
    const sunDir = new THREE.Vector3(0.72, 0.46, 0.52).normalize();
    const isMobile = this.pacer.profile.tier === 'mobile' ? 1.0 : 0.0;
    const segs = isMobile > 0.5 ? 40 : 64;

    this.planetUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: sunDir },
      uMobile: { value: isMobile },
    };

    const planetGeo = new THREE.SphereGeometry(28, segs, segs);
    const planetMat = new THREE.ShaderMaterial({
      vertexShader: PLANET_VERTEX_SHADER,
      fragmentShader: PLANET_FRAGMENT_SHADER,
      uniforms: this.planetUniforms,
    });
    this.planetMesh = new THREE.Mesh(planetGeo, planetMat);
    this.planetMesh.position.set(0, -25.4, -40);
    this.scene.add(this.planetMesh);

    // Atmospheric Rayleigh/Fresnel Scattering Shell
    this.atmoUniforms = { uSunDir: { value: sunDir } };
    const atmoGeo = new THREE.SphereGeometry(29.35, segs, segs);
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: ATMO_VERTEX_SHADER,
      fragmentShader: ATMO_FRAGMENT_SHADER,
      uniforms: this.atmoUniforms,
      transparent: true,
      side: THREE.BackSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    atmoMesh.position.copy(this.planetMesh.position);
    this.scene.add(atmoMesh);

    // Delicate silver-emerald planetary ring arc sweeping behind the horizon
    const ringGeo = new THREE.RingGeometry(33.5, 41.5, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#94a3b8',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.copy(this.planetMesh.position);
    ringMesh.rotation.set(Math.PI * 0.44, 0.16, -0.18);
    this.scene.add(ringMesh);
  }

  private buildObservatoryDeckAndAntenna(): void {
    // Circular deep-space observatory floor disc
    this.deckUniforms = { uTime: { value: 0 }, uPulseBoost: { value: 0 } };
    const deckMat = new THREE.ShaderMaterial({
      vertexShader: DECK_FLOOR_VERTEX,
      fragmentShader: DECK_FLOOR_FRAGMENT,
      uniforms: this.deckUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), deckMat);
    deck.rotation.x = -Math.PI / 2;
    deck.position.set(0, -2.55, -5.2);
    this.scene.add(deck);

    // Sleek metallic silver outer balustrade ring
    const silverMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      emissive: '#334155',
      emissiveIntensity: 0.35,
      metalness: 0.92,
      roughness: 0.18,
    });
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: '#0b1214',
      emissive: '#041a14',
      emissiveIntensity: 0.4,
      metalness: 0.9,
      roughness: 0.24,
    });
    const emeraldEmitMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 1.75,
      metalness: 0.7,
      roughness: 0.18,
    });
    const warmBeaconMat = new THREE.MeshBasicMaterial({
      color: '#fffbeb',
    });

    const deckRim = new THREE.Mesh(new THREE.TorusGeometry(11.4, 0.08, 12, 84), silverMat);
    deckRim.rotation.x = Math.PI / 2;
    deckRim.position.set(0, -2.5, -5.2);
    this.scene.add(deckRim);

    // Massive Central Parabolic Communication Antenna
    const antennaBase = new THREE.Group();
    antennaBase.position.set(0, -2.5, -8.8);
    this.scene.add(antennaBase);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.85, 1.45, 12), obsidianMat);
    pedestal.position.y = 0.72;
    antennaBase.add(pedestal);

    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.055, 10, 48), emeraldEmitMat);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.y = 1.42;
    antennaBase.add(collarRing);

    // Rotating Azimuth Turret
    this.antennaAzimuthGroup = new THREE.Group();
    this.antennaAzimuthGroup.position.y = 1.5;
    antennaBase.add(this.antennaAzimuthGroup);

    const yokeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.35, 0.34), silverMat);
    yokeLeft.position.set(-0.78, 0.65, 0);
    const yokeRight = yokeLeft.clone();
    yokeRight.position.x = 0.78;
    this.antennaAzimuthGroup.add(yokeLeft, yokeRight);

    // Pivoting Parabolic Dish Assembly
    this.antennaDishPivot = new THREE.Group();
    this.antennaDishPivot.position.set(0, 1.25, 0);
    this.antennaDishPivot.rotation.x = 0.42; // Tilted skyward toward relay satellite
    this.antennaAzimuthGroup.add(this.antennaDishPivot);

    // Parabolic dish profile via LatheGeometry
    const dishPoints: THREE.Vector2[] = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const r = 0.18 + u * 2.55;
      const y = u * u * 1.05;
      dishPoints.push(new THREE.Vector2(r, y));
    }
    const dishGeo = new THREE.LatheGeometry(dishPoints, 32);
    const dishMesh = new THREE.Mesh(
      dishGeo,
      new THREE.MeshStandardMaterial({
        color: '#111b1e',
        emissive: '#05221a',
        emissiveIntensity: 0.45,
        metalness: 0.9,
        roughness: 0.22,
        side: THREE.DoubleSide,
      })
    );
    const dishWire = new THREE.Mesh(
      dishGeo,
      new THREE.MeshBasicMaterial({
        color: '#94a3b8',
        wireframe: true,
        transparent: true,
        opacity: 0.28,
      })
    );
    const dishOuterRim = new THREE.Mesh(new THREE.TorusGeometry(2.74, 0.055, 10, 56), silverMat);
    dishOuterRim.rotation.x = Math.PI / 2;
    dishOuterRim.position.y = 1.05;

    const dishEmeraldRing = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.032, 8, 48), emeraldEmitMat);
    dishEmeraldRing.rotation.x = Math.PI / 2;
    dishEmeraldRing.position.y = 0.48;

    // 3 Tripod Feed Horn Struts meeting at the central laser emitter
    const strutGeo = new THREE.CylinderGeometry(0.035, 0.045, 2.6, 6);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const strut = new THREE.Mesh(strutGeo, silverMat);
      strut.position.set(Math.cos(a) * 1.1, 1.58, Math.sin(a) * 1.1);
      strut.lookAt(0, 2.45, 0);
      strut.rotateX(Math.PI / 2);
      this.antennaDishPivot.add(strut);
    }

    // Emitter Head + Glowing Warm-White Core
    const emitterBody = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), emeraldEmitMat);
    emitterBody.position.copy(this.emitterTipLocal);
    const emitterCore = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 14), warmBeaconMat);
    emitterCore.position.copy(this.emitterTipLocal);

    this.antennaDishPivot.add(dishMesh, dishWire, dishOuterRim, dishEmeraldRing, emitterBody, emitterCore);

    // 5 Pulsating Transmission Rings radiating outward along the antenna axis
    const waveRingGeo = new THREE.TorusGeometry(0.65, 0.022, 8, 48);
    for (let i = 0; i < 5; i++) {
      const wMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#34d399' : '#fef3c7',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const wRing = new THREE.Mesh(waveRingGeo, wMat);
      wRing.rotation.x = Math.PI / 2;
      this.antennaDishPivot.add(wRing);
      this.dishPulseRings.push({ mesh: wRing, phase: i / 5 });
    }
  }

  private buildInteractiveRelaySatellite(): void {
    this.relaySatellite = new THREE.Group();
    this.relaySatellite.position.copy(this.relayBasePos);

    const silverMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      emissive: '#334155',
      emissiveIntensity: 0.38,
      metalness: 0.94,
      roughness: 0.16,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      color: '#082c24',
      emissive: '#10b981',
      emissiveIntensity: 0.45,
      metalness: 0.8,
      roughness: 0.2,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: '#10b981',
      emissiveIntensity: 1.9,
      metalness: 0.5,
      roughness: 0.2,
    });

    // Octagonal spacecraft core
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.92, 8), silverMat);
    hull.rotation.x = Math.PI / 2;

    // Forward directional relay dish (faces +Z locally so lookAt aims it straight at targets!)
    const forwardRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 10, 32), coreMat);
    forwardRing.position.z = 0.58;
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 14),
      new THREE.MeshBasicMaterial({ color: '#fffbeb' })
    );
    beacon.position.z = 0.62;

    // Twin articulated metallic solar wings
    const wingGeo = new THREE.BoxGeometry(2.1, 0.04, 0.62);
    const wingLeft = new THREE.Mesh(wingGeo, solarMat);
    wingLeft.position.set(-1.55, 0, 0);
    const wingRight = new THREE.Mesh(wingGeo, solarMat);
    wingRight.position.set(1.55, 0, 0);

    const wingEdgeGeo = new THREE.BoxGeometry(2.14, 0.06, 0.04);
    const edgeL = new THREE.Mesh(wingEdgeGeo, silverMat);
    edgeL.position.set(-1.55, 0, 0.31);
    const edgeR = new THREE.Mesh(wingEdgeGeo, silverMat);
    edgeR.position.set(1.55, 0, 0.31);

    // Subtle emerald orbital telemetry halo around satellite
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.014, 8, 48),
      new THREE.MeshBasicMaterial({
        color: '#34d399',
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.rotation.x = Math.PI / 2;

    this.relaySatellite.add(hull, forwardRing, beacon, wingLeft, wingRight, edgeL, edgeR, halo);
    this.scene.add(this.relaySatellite);
  }

  private buildOrbitalSatelliteArray(): void {
    const silverMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.9,
      roughness: 0.22,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: '#064e3b',
      emissive: '#10b981',
      emissiveIntensity: 0.5,
      metalness: 0.75,
      roughness: 0.25,
    });

    const configs = [
      { radius: 15.5, height: 6.2, speed: 0.16, tilt: 0.18, phase: 0.6 },
      { radius: 20.5, height: 3.4, speed: -0.11, tilt: -0.22, phase: 2.5 },
      { radius: 24.0, height: 8.8, speed: 0.09, tilt: 0.12, phase: 4.3 },
    ];

    configs.forEach((cfg) => {
      // Delicate orbital path ring
      const track = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.radius, 0.015, 6, 96),
        new THREE.MeshBasicMaterial({
          color: '#34d399',
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      track.rotation.x = Math.PI / 2 + cfg.tilt;
      track.position.set(0, cfg.height, -12);
      this.scene.add(track);

      const satGroup = new THREE.Group();
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), silverMat);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.03, 0.3), wingMat);
      const strobeMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });
      const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), strobeMat);
      strobe.position.y = 0.24;
      satGroup.add(body, wing, strobe);
      this.scene.add(satGroup);

      this.orbitingSats.push({
        group: satGroup,
        orbitRadius: cfg.radius,
        orbitHeight: cfg.height,
        orbitSpeed: cfg.speed,
        orbitTilt: cfg.tilt,
        phase: cfg.phase,
        strobeMat,
      });
    });
  }

  private buildChannelTerminals(): void {
    const frameGeo = new THREE.BoxGeometry(2.74, 1.78, 0.07);
    const screenGeo = new THREE.PlaneGeometry(2.58, 1.62);
    const hitGeo = new THREE.PlaneGeometry(3.1, 2.2);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const diamondGeo = new THREE.OctahedronGeometry(0.14, 0);

    COMM_CHANNELS.forEach((channel) => {
      const group = new THREE.Group();
      const basePos = new THREE.Vector3(...channel.terminalPos);
      group.position.copy(basePos);
      group.lookAt(0, 1.5, 8.5);

      const frameMat = new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        emissive: channel.accentColor,
        emissiveIntensity: 0.35,
        metalness: 0.9,
        roughness: 0.2,
      });
      const frame = new THREE.Mesh(frameGeo, frameMat);
      frame.position.z = -0.05;

      const screenTex = createTerminalTexture(channel);
      const screenMat = new THREE.MeshBasicMaterial({
        map: screenTex,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
      });
      const screen = new THREE.Mesh(screenGeo, screenMat);
      screen.position.z = 0.01;

      // Floating emerald/warm-white status beacon above terminal
      const beaconMat = new THREE.MeshBasicMaterial({
        color: channel.accentColor,
        transparent: true,
        opacity: 0.88,
      });
      const beacon = new THREE.Mesh(diamondGeo, beaconMat);
      beacon.position.set(0, 1.16, 0.04);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.z = 0.08;
      hitMesh.userData.channelId = channel.id;

      group.add(frame, screen, beacon, hitMesh);
      this.scene.add(group);
      this.hitMeshes.push(hitMesh);

      this.terminals.push({
        channel,
        group,
        hitMesh,
        frameMat,
        screenMat,
        beaconMat,
        basePos,
        focusCurrent: 0,
      });
    });
  }

  private buildTransmissionBeams(): void {
    const cylGeo = new THREE.CylinderGeometry(0.042, 0.042, 1, 10, 1, true);
    this.beamLeg1Mat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.beamLeg2Mat = new THREE.MeshBasicMaterial({
      color: '#fef3c7',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.beamLeg1 = new THREE.Mesh(cylGeo, this.beamLeg1Mat);
    this.beamLeg2 = new THREE.Mesh(cylGeo, this.beamLeg2Mat);
    this.beamLeg1.visible = false;
    this.beamLeg2.visible = false;
    this.scene.add(this.beamLeg1, this.beamLeg2);

    const pktGeo = new THREE.SphereGeometry(0.16, 12, 12);
    this.signalPacket1 = new THREE.Mesh(
      pktGeo,
      new THREE.MeshBasicMaterial({
        color: '#fffbeb',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.signalPacket2 = new THREE.Mesh(
      pktGeo,
      new THREE.MeshBasicMaterial({
        color: '#34d399',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.signalPacket1.visible = false;
    this.signalPacket2.visible = false;
    this.scene.add(this.signalPacket1, this.signalPacket2);
  }

  private positionCylinderBetween(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, radiusScale = 1): void {
    this.tmpDir.subVectors(b, a);
    const len = Math.max(0.001, this.tmpDir.length());
    this.tmpMid.addVectors(a, b).multiplyScalar(0.5);
    mesh.position.copy(this.tmpMid);
    mesh.scale.set(radiusScale, len, radiusScale);
    this.tmpQuat.setFromUnitVectors(this.tmpUp, this.tmpDir.normalize());
    mesh.quaternion.copy(this.tmpQuat);
  }

  private buildReturnPortal(): void {
    this.returnPortalGroup = new THREE.Group();
    this.returnPortalGroup.position.set(8.8, 3.6, -7.8);
    this.returnPortalGroup.lookAt(0, 2.0, 9.0);

    const ringMatA = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 1.5,
      metalness: 0.8,
      roughness: 0.2,
    });
    const ringMatB = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fef3c7',
      emissiveIntensity: 1.1,
      metalness: 0.85,
      roughness: 0.18,
    });

    const outer = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.042, 10, 48), ringMatA);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.026, 8, 40), ringMatB);
    const core = new THREE.Mesh(
      new THREE.CircleGeometry(0.82, 32),
      new THREE.MeshBasicMaterial({
        color: '#042f2e',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(1.38, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.userData.isReturnPortal = true;

    this.returnPortalGroup.add(outer, inner, core, hit);
    this.returnPortalRings.push(outer, inner);
    this.scene.add(this.returnPortalGroup);
    this.hitMeshes.push(hit);
  }

  // ---------------------------------------------------------------------------
  // Public Interactive API
  // ---------------------------------------------------------------------------

  public skipArrival(): void {
    this.arrivalElapsed = this.arrivalDuration;
    if (!this.arrivalDone) {
      this.arrivalDone = true;
      this.callbacks.onArrivalComplete?.();
    }
  }

  /** Smoothly rotates the interactive satellite & dish toward the selected channel. */
  public focusChannel(channelId: CommChannelKind | null): void {
    this.selectedChannelId = channelId;
    if (channelId) {
      const idx = this.terminals.findIndex((t) => t.channel.id === channelId);
      if (idx >= 0) {
        const x = this.terminals[idx].basePos.x;
        this.orbitYawTarget = THREE.MathUtils.clamp(-x * 0.038, -0.34, 0.34);
      }
    } else {
      this.orbitYawTarget = 0;
    }
  }

  /**
   * Fires a short, crisp emerald-to-warm-white transmission beam from the observatory antenna
   * through the interactive relay satellite to the selected channel terminal before executing
   * the external link callback.
   */
  public triggerChannelTransmission(channelId: CommChannelKind, onComplete?: () => void): void {
    this.focusChannel(channelId);
    this.activeBeam = {
      targetChannelId: channelId,
      elapsed: 0,
      duration: 0.62,
      onComplete,
      completed: false,
    };
  }

  /** Engages continuous deep-space uplink beam while the Transmission Console sends a real message. */
  public setFormTransmitting(active: boolean): void {
    this.formTransmitting = active;
    if (active) {
      this.orbitYawTarget = 0;
      this.orbitPitchTarget = 0.14;
    }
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
  // Input & Lifecycle Binding (Canvas-Scoped Touch + Desktop Hover)
  // ---------------------------------------------------------------------------

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('orientationchange', this.handleResize, { passive: true });
    window.visualViewport?.addEventListener('resize', this.handleResize, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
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
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5)));
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.returnWarp || this.activePointerId !== null) return;
    this.activePointerId = e.pointerId;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.dragStartYaw = this.orbitYawTarget;
    this.dragStartPitch = this.orbitPitchTarget;
    this.dragMaxDist = 0;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.returnWarp) return;

    if (e.pointerType === 'mouse') {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      this.pointerTarget.set(THREE.MathUtils.clamp(nx, -1, 1), THREE.MathUtils.clamp(ny, -1, 1));
      this.pointerNdc.set(nx, ny);
      this.pointerClientX = e.clientX;
      this.pointerClientY = e.clientY;
      this.pointerDirty = true;
    }

    if (e.pointerId === this.activePointerId) {
      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;
      const dist = Math.hypot(dx, dy);
      if (dist > this.dragMaxDist) this.dragMaxDist = dist;

      if (dist > 8) {
        this.orbitYawTarget = THREE.MathUtils.clamp(this.dragStartYaw - dx * 0.0022, -0.58, 0.58);
        this.orbitPitchTarget = THREE.MathUtils.clamp(this.dragStartPitch + dy * 0.0014, -0.14, 0.34);
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId) return;
    const wasTap = this.dragMaxDist < 14 && e.target === this.renderer.domElement;
    this.activePointerId = null;

    if (!wasTap || this.returnWarp) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.pointerNdc.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length === 0) return;

    const hitObj = hits[0].object;
    if (hitObj.userData.isReturnPortal) {
      this.callbacks.onReturnPortalClick?.();
      return;
    }
    const chId = hitObj.userData.channelId as CommChannelKind | undefined;
    if (chId) {
      const found = this.terminals.find((t) => t.channel.id === chId);
      if (found) {
        this.callbacks.onTerminalSelect?.(found.channel);
      }
    }
  };

  private handlePointerCancel = (): void => {
    this.activePointerId = null;
  };

  private updateRaycasting(): void {
    if (this.isCoarsePointer || !this.pointerDirty || this.returnWarp) return;
    this.pointerDirty = false;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);

    let nextId: string | null = null;
    let hoveredChannel: CommChannel | null = null;
    if (hits.length > 0) {
      const obj = hits[0].object;
      if (obj.userData.isReturnPortal) {
        nextId = '__return__';
      } else if (obj.userData.channelId) {
        nextId = obj.userData.channelId as string;
        hoveredChannel = this.terminals.find((t) => t.channel.id === nextId)?.channel ?? null;
      }
    }

    if (nextId !== this.hoveredId) {
      this.hoveredId = nextId;
      this.renderer.domElement.style.cursor = nextId ? 'pointer' : 'grab';
      this.callbacks.onTerminalHover?.(hoveredChannel, this.pointerClientX, this.pointerClientY);
    } else if (hoveredChannel) {
      this.callbacks.onTerminalHover?.(hoveredChannel, this.pointerClientX, this.pointerClientY);
    }
  }

  private updateAnimation(dt: number, elapsed: number): void {
    this.planetUniforms.uTime.value = elapsed;
    this.formTransmitIntensity = damp(this.formTransmitIntensity, this.formTransmitting ? 1 : 0, 5.5, dt);
    this.deckUniforms.uTime.value = elapsed;
    this.deckUniforms.uPulseBoost.value = this.formTransmitIntensity;

    // Gentle spiral galaxy drift
    for (let i = 0; i < this.galaxyGroups.length; i++) {
      this.galaxyGroups[i].rotation.y += dt * (i === 0 ? 0.015 : -0.012);
    }

    // Orbiting background satellite array
    for (let i = 0; i < this.orbitingSats.length; i++) {
      const sat = this.orbitingSats[i];
      const ang = sat.phase + elapsed * sat.orbitSpeed;
      sat.group.position.set(
        Math.cos(ang) * sat.orbitRadius,
        sat.orbitHeight + Math.sin(ang) * Math.sin(sat.orbitTilt) * sat.orbitRadius * 0.35,
        -12 + Math.sin(ang) * sat.orbitRadius * 0.72
      );
      sat.group.rotation.y = -ang;
      const blink = Math.sin(elapsed * 4.5 + i * 2.1) > 0.65 ? 1 : 0.25;
      sat.strobeMat.color.setRGB(blink, blink * 0.96, blink * 0.8);
    }

    // Floating holographic terminals hover/focus animation
    let targetTerminalPos: THREE.Vector3 | null = null;
    for (let i = 0; i < this.terminals.length; i++) {
      const term = this.terminals[i];
      const isFocused = term.channel.id === this.selectedChannelId || term.channel.id === this.hoveredId;
      term.focusCurrent = damp(term.focusCurrent, isFocused ? 1 : 0, 7.5, dt);

      const floatY = Math.sin(elapsed * 1.15 + i * 1.4) * 0.14;
      term.group.position.set(
        term.basePos.x,
        term.basePos.y + floatY + term.focusCurrent * 0.22,
        term.basePos.z + term.focusCurrent * 0.42
      );
      term.frameMat.emissiveIntensity = 0.35 + term.focusCurrent * 1.35;
      term.screenMat.opacity = 0.88 + term.focusCurrent * 0.12;
      term.group.scale.setScalar(1 + term.focusCurrent * 0.075);

      if (term.channel.id === this.selectedChannelId) {
        targetTerminalPos = term.group.position;
      }
    }

    // Massive Parabolic Communication Antenna tracking
    let desiredAzimuth = Math.sin(elapsed * 0.24) * 0.48;
    let desiredElev = 0.38 + Math.sin(elapsed * 0.35) * 0.08;
    if (this.formTransmitting) {
      desiredAzimuth = 0;
      desiredElev = 0.14;
    } else if (targetTerminalPos) {
      desiredAzimuth = Math.atan2(targetTerminalPos.x, targetTerminalPos.z + 8.8) * 0.42;
      desiredElev = 0.28;
    }
    this.antennaAzimuthGroup.rotation.y = damp(this.antennaAzimuthGroup.rotation.y, desiredAzimuth, 3.6, dt);
    this.antennaDishPivot.rotation.x = damp(this.antennaDishPivot.rotation.x, desiredElev, 3.6, dt);

    // Pulsating expanding transmission waves propagating along the dish axis
    const waveSpeed = 0.38 + this.formTransmitIntensity * 0.95 + (this.activeBeam ? 0.7 : 0);
    for (let i = 0; i < this.dishPulseRings.length; i++) {
      const r = this.dishPulseRings[i];
      r.phase = (r.phase + dt * waveSpeed) % 1;
      const u = r.phase;
      r.mesh.position.set(0, 2.5 + u * 8.2, 0);
      const scale = 0.45 + u * 4.4;
      r.mesh.scale.setScalar(scale);
      const fade = Math.sin(u * Math.PI) * (0.42 + this.formTransmitIntensity * 0.45);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
    }

    // Interactive Relay Satellite gentle hover + smooth rotation toward selected channel!
    this.relaySatellite.position.set(
      this.relayBasePos.x + Math.sin(elapsed * 0.45) * 0.45,
      this.relayBasePos.y + Math.cos(elapsed * 0.65) * 0.22,
      this.relayBasePos.z
    );

    const lookTarget = this.formTransmitting
      ? this.deepSpaceTarget
      : targetTerminalPos ?? this.tmpVecA.set(Math.sin(elapsed * 0.3) * 4.5, 1.8, -4.5);
    this.relayLookMat.lookAt(lookTarget, this.relaySatellite.position, this.tmpUp);
    this.relayTargetQuat.setFromRotationMatrix(this.relayLookMat);
    this.relaySatellite.quaternion.slerp(this.relayTargetQuat, 1 - Math.exp(-5.2 * dt));

    // Compute world-space emitter tip of the parabolic dish
    this.emitterWorldPos.copy(this.emitterTipLocal);
    this.antennaDishPivot.localToWorld(this.emitterWorldPos);

    // Animated Transmission Beam (Channel Link Lock OR Active Form Transmission)
    if (this.activeBeam) {
      this.activeBeam.elapsed += dt;
      const u = Math.min(1, this.activeBeam.elapsed / this.activeBeam.duration);
      const targetTerm = this.terminals.find((t) => t.channel.id === this.activeBeam?.targetChannelId);
      const endPos = targetTerm ? targetTerm.group.position : this.deepSpaceTarget;

      const beamAlpha = Math.sin(u * Math.PI);
      this.beamLeg1.visible = true;
      this.beamLeg2.visible = true;
      this.signalPacket1.visible = u < 0.55;
      this.signalPacket2.visible = u >= 0.42;

      this.positionCylinderBetween(this.beamLeg1, this.emitterWorldPos, this.relaySatellite.position, 1 + beamAlpha * 0.6);
      this.positionCylinderBetween(this.beamLeg2, this.relaySatellite.position, endPos, 1 + beamAlpha * 0.8);
      this.beamLeg1Mat.opacity = beamAlpha * 0.88;
      this.beamLeg2Mat.opacity = beamAlpha * 0.94;

      const leg1U = Math.min(1, u / 0.52);
      this.signalPacket1.position.lerpVectors(this.emitterWorldPos, this.relaySatellite.position, leg1U);
      (this.signalPacket1.material as THREE.MeshBasicMaterial).opacity = beamAlpha;

      const leg2U = THREE.MathUtils.clamp((u - 0.42) / 0.58, 0, 1);
      this.signalPacket2.position.lerpVectors(this.relaySatellite.position, endPos, leg2U);
      (this.signalPacket2.material as THREE.MeshBasicMaterial).opacity = beamAlpha;

      if (u >= 1 && !this.activeBeam.completed) {
        this.activeBeam.completed = true;
        const cb = this.activeBeam.onComplete;
        this.activeBeam = null;
        cb?.();
      }
    } else if (this.formTransmitIntensity > 0.04) {
      // Continuous uplink beam from Observatory -> Satellite -> Deep Space while sending form
      this.beamLeg1.visible = true;
      this.beamLeg2.visible = true;
      this.signalPacket1.visible = true;
      this.signalPacket2.visible = true;

      const pulse = 0.72 + Math.sin(elapsed * 14) * 0.28;
      this.positionCylinderBetween(this.beamLeg1, this.emitterWorldPos, this.relaySatellite.position, 1.25);
      this.positionCylinderBetween(this.beamLeg2, this.relaySatellite.position, this.deepSpaceTarget, 1.45);
      this.beamLeg1Mat.opacity = this.formTransmitIntensity * pulse * 0.88;
      this.beamLeg2Mat.opacity = this.formTransmitIntensity * pulse * 0.92;

      const pktU = (elapsed * 2.2) % 1;
      this.signalPacket1.position.lerpVectors(this.emitterWorldPos, this.relaySatellite.position, pktU);
      (this.signalPacket1.material as THREE.MeshBasicMaterial).opacity = this.formTransmitIntensity;
      this.signalPacket2.position.lerpVectors(this.relaySatellite.position, this.deepSpaceTarget, pktU);
      (this.signalPacket2.material as THREE.MeshBasicMaterial).opacity = this.formTransmitIntensity;
    } else {
      this.beamLeg1.visible = false;
      this.beamLeg2.visible = false;
      this.signalPacket1.visible = false;
      this.signalPacket2.visible = false;
    }

    // Return Portal spin
    if (this.returnPortalRings.length >= 2) {
      this.returnPortalRings[0].rotation.z += dt * 0.55;
      this.returnPortalRings[1].rotation.z -= dt * 0.82;
    }

    // Camera Flight (Return Warp vs Arrival Sweep vs Peaceful Orbit)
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
      return;
    }

    if (!this.arrivalDone) {
      this.arrivalElapsed += dt;
      const u = Math.min(1, this.arrivalElapsed / this.arrivalDuration);
      const e = easeOutCubic(u);
      const isPortrait = this.viewportW / Math.max(1, this.viewportH) < 0.78;
      const targetZ = isPortrait ? 12.6 : 9.4;
      this.camera.position.set(0, THREE.MathUtils.lerp(5.2, 2.35, e), THREE.MathUtils.lerp(18.5, targetZ, e));
      this.camera.lookAt(0, 1.2, -9.0);
      if (u >= 1) {
        this.arrivalDone = true;
        this.callbacks.onArrivalComplete?.();
      }
      return;
    }

    this.orbitYawCurrent = damp(this.orbitYawCurrent, this.orbitYawTarget, 5.2, dt);
    this.orbitPitchCurrent = damp(this.orbitPitchCurrent, this.orbitPitchTarget, 5.2, dt);
    this.pointerSmooth.x = damp(this.pointerSmooth.x, this.isCoarsePointer ? 0 : this.pointerTarget.x, 4.2, dt);
    this.pointerSmooth.y = damp(this.pointerSmooth.y, this.isCoarsePointer ? 0 : this.pointerTarget.y, 4.2, dt);

    const isPortrait = this.viewportW / Math.max(1, this.viewportH) < 0.78;
    const radius = isPortrait ? 13.0 : 9.8;
    const yaw = this.orbitYawCurrent + this.pointerSmooth.x * 0.08;
    const pitch = this.orbitPitchCurrent + this.pointerSmooth.y * 0.05;

    this.tmpVecB.set(
      Math.sin(yaw) * radius,
      2.35 + pitch * 4.5 + Math.sin(elapsed * 0.4) * 0.08,
      Math.cos(yaw) * radius - 0.5
    );
    this.camera.position.lerp(this.tmpVecB, 1 - Math.exp(-5.5 * dt));
    this.camera.lookAt(0, 1.35, -9.2);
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
      this.frameCounter++;

      const nowMs = performance.now();
      const rawMs = nowMs - this.lastFrameMs;
      this.lastFrameMs = nowMs;
      const dt = Math.min(Math.max(rawMs / 1000, 0.001), 0.05);
      const elapsed = (nowMs - this.startTimeMs) / 1000;

      this.pacer.sample(rawMs, (nextDpr) => this.setDynamicDpr(nextDpr));
      this.updateRaycasting();
      this.updateAnimation(dt, elapsed);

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

    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);

    disposeThreeResources(this.scene, this.renderer, this.composer, this.container);
  }
}
