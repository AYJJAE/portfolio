import * as THREE from 'three';
import { disposeThreeResources } from './gpuQuality';

export type UltronVisualState = 'idle' | 'thinking' | 'speaking' | 'navigating';

const ULTRON_CORE_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vPos;
  uniform float uTime;
  uniform float uIntensity;

  void main() {
    vPos = position;
    float wave = sin(position.x * 6.0 + uTime * 3.2) *
                 cos(position.y * 6.0 - uTime * 2.6) *
                 sin(position.z * 6.0 + uTime * 2.2);
    vec3 displaced = position + normal * (wave * (0.03 + uIntensity * 0.055));
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ULTRON_CORE_FRAG = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vPos;
  uniform float uTime;
  uniform float uIntensity;
  uniform float uSpeaking;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPos);
    float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.1);

    // Pulsating digital circuitry grid etched over the sentient core
    float scan = abs(sin(vPos.y * 16.0 - uTime * (2.6 + uIntensity * 3.8)));
    float circuit = smoothstep(0.76, 0.96, scan);
    float lattice = smoothstep(
      0.55,
      0.92,
      abs(sin(vPos.x * 11.0 + uTime * 1.9) * cos(vPos.z * 11.0 - uTime * 1.7))
    );

    float speakCadence = uSpeaking * (0.5 + 0.5 * sin(uTime * 19.0) * cos(uTime * 11.3));

    vec3 obsidian = vec3(0.06, 0.015, 0.025);
    vec3 deepCrimson = vec3(0.58, 0.04, 0.12);
    vec3 hotCrimson = vec3(1.0, 0.14, 0.24);
    vec3 whiteCore = vec3(1.0, 0.84, 0.86);

    vec3 col = mix(obsidian, deepCrimson, lattice * 0.85 + 0.2);
    col += hotCrimson * (fresnel * 1.15 + circuit * (0.45 + uIntensity * 0.45));
    col += whiteCore * (pow(fresnel, 3.4) * 0.65 + speakCadence * 0.42);

    gl_FragColor = vec4(col, 0.96);
  }
`;

function damp(cur: number, target: number, lambda: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

/**
 * Lightweight, ultra-responsive 3D WebGL Entity for ULTRON.
 * Features:
 *  - Custom GLSL crimson plasma neural core with pulsating digital circuitry
 *  - 12 reactive gunmetal/titanium mechanical armored fragments
 *  - Counter-rotating metallic gyroscopic rings & wireframe neural containment shell
 *  - Reactive crimson energy spark halo
 *  - Pauses automatically when hidden or minimized and disposes cleanly with zero VRAM leaks.
 */
export class UltronCoreEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private rootGroup: THREE.Group;
  private coreUniforms: {
    uTime: { value: number };
    uIntensity: { value: number };
    uSpeaking: { value: number };
  };
  private fragments: {
    mesh: THREE.Mesh;
    angle: number;
    radius: number;
    yOffset: number;
    speed: number;
    shell: number;
  }[] = [];
  private rings: { obj: THREE.Object3D; speed: [number, number, number] }[] = [];
  private sparks: THREE.Points;

  private visualState: UltronVisualState = 'idle';
  private intensityCurrent = 0.25;
  private speakingCurrent = 0;

  private rafId: number | null = null;
  private startMs = performance.now();
  private lastMs = performance.now();
  private disposed = false;
  private paused = false;

  constructor(container: HTMLElement) {
    this.container = container;
    const width = Math.max(80, container.clientWidth || 160);
    const height = Math.max(80, container.clientHeight || 160);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 40);
    this.camera.position.set(0, 0.15, 5.4);
    this.camera.lookAt(0, 0, 0);

    // Dramatic crimson & gunmetal lighting
    this.scene.add(new THREE.AmbientLight('#4a1220', 0.9));
    const crimsonLight = new THREE.PointLight('#ff1e3c', 4.5, 16);
    crimsonLight.position.set(0, 0, 1.5);
    this.scene.add(crimsonLight);

    const rimSilver = new THREE.DirectionalLight('#e2e8f0', 1.6);
    rimSilver.position.set(4, 5, 5);
    this.scene.add(rimSilver);

    const rimRed = new THREE.DirectionalLight('#ff1e3c', 1.4);
    rimRed.position.set(-4, -3, -3);
    this.scene.add(rimRed);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    // 1. Central GLSL Crimson Neural Core
    this.coreUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 0.25 },
      uSpeaking: { value: 0 },
    };
    const coreMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.92, 3),
      new THREE.ShaderMaterial({
        vertexShader: ULTRON_CORE_VERT,
        fragmentShader: ULTRON_CORE_FRAG,
        uniforms: this.coreUniforms,
        transparent: true,
      })
    );
    this.rootGroup.add(coreMesh);

    // 2. Wireframe Neural Lattice Cage
    const cage = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.16, 1),
      new THREE.MeshBasicMaterial({
        color: '#ff2a47',
        wireframe: true,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
      })
    );
    this.rootGroup.add(cage);

    // 3. Machined Titanium & Crimson Gyroscopic Circuit Rings
    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: '#1e2430',
      emissive: '#3b0712',
      emissiveIntensity: 0.55,
      metalness: 0.94,
      roughness: 0.2,
    });
    const crimsonMetalMat = new THREE.MeshStandardMaterial({
      color: '#ff1e3c',
      emissive: '#ff1e3c',
      emissiveIntensity: 1.75,
      metalness: 0.82,
      roughness: 0.16,
    });
    const silverEdgeMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      emissive: '#ff4d6d',
      emissiveIntensity: 0.45,
      metalness: 0.92,
      roughness: 0.18,
    });

    const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.045, 10, 8), gunmetalMat);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.024, 10, 64), crimsonMetalMat);
    ringB.rotation.x = Math.PI * 0.34;
    const ringC = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.018, 8, 64), silverEdgeMat);
    ringC.rotation.y = Math.PI * 0.28;

    this.rootGroup.add(ringA, ringB, ringC);
    this.rings.push(
      { obj: cage, speed: [0.22, 0.38, 0.12] },
      { obj: ringA, speed: [0.18, -0.35, 0.48] },
      { obj: ringB, speed: [-0.42, 0.24, -0.32] },
      { obj: ringC, speed: [0.28, 0.45, 0.18] }
    );

    // 4. 12 Reactive Mechanical Armored Fragments
    const shardGeo = new THREE.OctahedronGeometry(0.18, 0);
    shardGeo.scale(0.65, 1.45, 0.55);
    for (let i = 0; i < 12; i++) {
      const shell = i % 2;
      const mesh = new THREE.Mesh(shardGeo, i % 3 === 0 ? crimsonMetalMat : gunmetalMat);
      const angle = (i / 12) * Math.PI * 2;
      const radius = shell === 0 ? 1.52 : 1.98;
      const yOffset = (shell === 0 ? 0.36 : -0.36) * Math.sin(angle * 2);
      mesh.position.set(Math.cos(angle) * radius, yOffset, Math.sin(angle) * radius);
      this.rootGroup.add(mesh);
      this.fragments.push({
        mesh,
        angle,
        radius,
        yOffset,
        speed: (shell === 0 ? 0.65 : -0.48) * (0.9 + (i % 3) * 0.12),
        shell,
      });
    }

    // 5. Reactive Crimson Energy Particles
    const pCount = 90;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.25 + Math.random() * 1.1;
      pPos[i * 3] = Math.cos(a) * r;
      pPos[i * 3 + 1] = (Math.random() - 0.5) * 2.2;
      pPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    this.sparks = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: '#ff2a47',
        size: 0.065,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.rootGroup.add(this.sparks);

    window.addEventListener('resize', this.handleResize, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibility);

    this.renderer.compile(this.scene, this.camera);
    this.start();
  }

  public setState(next: UltronVisualState): void {
    this.visualState = next;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused && !this.disposed && this.rafId === null) {
      this.lastMs = performance.now();
      this.start();
    }
  }

  private handleVisibility = (): void => {
    this.setPaused(document.hidden);
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(80, this.container.clientWidth);
    const height = Math.max(80, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private start(): void {
    const tick = (nowMs: number) => {
      if (this.disposed || this.paused) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastMs) * 0.001));
      this.lastMs = nowMs;
      const elapsed = (nowMs - this.startMs) * 0.001;

      const targetIntensity =
        this.visualState === 'navigating'
          ? 1.0
          : this.visualState === 'thinking'
            ? 0.85
            : this.visualState === 'speaking'
              ? 0.65
              : 0.22;
      const targetSpeaking = this.visualState === 'speaking' ? 1.0 : 0.0;

      this.intensityCurrent = damp(this.intensityCurrent, targetIntensity, 6.5, dt);
      this.speakingCurrent = damp(this.speakingCurrent, targetSpeaking, 8.0, dt);

      this.coreUniforms.uTime.value = elapsed;
      this.coreUniforms.uIntensity.value = this.intensityCurrent;
      this.coreUniforms.uSpeaking.value = this.speakingCurrent;

      const speedMult = 1 + this.intensityCurrent * 2.1;
      for (let i = 0; i < this.rings.length; i++) {
        const r = this.rings[i];
        r.obj.rotation.x += r.speed[0] * dt * speedMult;
        r.obj.rotation.y += r.speed[1] * dt * speedMult;
        r.obj.rotation.z += r.speed[2] * dt * speedMult;
      }

      // Reactive mechanical armor shards expand/tighten based on Ultron's cognitive state
      const radiusMod =
        this.visualState === 'thinking'
          ? 0.86
          : this.visualState === 'navigating'
            ? 1.18
            : this.visualState === 'speaking'
              ? 1.04 + Math.sin(elapsed * 14) * 0.06
              : 1.0;

      for (let i = 0; i < this.fragments.length; i++) {
        const f = this.fragments[i];
        f.angle += f.speed * dt * speedMult;
        const r = f.radius * radiusMod;
        f.mesh.position.set(
          Math.cos(f.angle) * r,
          f.yOffset + Math.sin(elapsed * 2.2 + i) * 0.14,
          Math.sin(f.angle) * r
        );
        f.mesh.lookAt(0, 0, 0);
      }

      this.sparks.rotation.y -= dt * (0.28 + this.intensityCurrent * 0.9);
      this.rootGroup.position.y = Math.sin(elapsed * 1.4) * 0.08;

      this.renderer.render(this.scene, this.camera);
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
    document.removeEventListener('visibilitychange', this.handleVisibility);
    disposeThreeResources(this.scene, this.renderer, null, this.container);
  }
}
