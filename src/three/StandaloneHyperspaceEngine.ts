import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {
  CinematicPostShader,
  WORMHOLE_FRAGMENT_SHADER,
  WORMHOLE_VERTEX_SHADER,
} from './shaders';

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

/**
 * Reusable standalone 120Hz real-time 3D WebGL Hyperspace Transition Engine.
 * Runs in a single synchronized requestAnimationFrame loop (zero GSAP/RAF conflict),
 * precompiles shaders before animating, and uses half-res bloom for buttery pacing
 * across desktop, iPad, and smartphones.
 */
export class StandaloneHyperspaceEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private cinematicPass: ShaderPass;

  private wormholeUniforms: {
    uTime: { value: number };
    uWarpProgress: { value: number };
    uWarpIntensity: { value: number };
    uColorA: { value: THREE.Color };
    uColorB: { value: THREE.Color };
  };
  private tunnelRings: THREE.Mesh[] = [];
  private starStreaks: THREE.LineSegments;
  private starStreakPositions: Float32Array;
  private starStreakSpeeds: Float32Array;
  private starStreakMat: THREE.LineBasicMaterial;

  private rafId: number | null = null;
  private startTimeMs = performance.now();
  private lastFrameMs = performance.now();
  private disposed = false;

  private playing = false;
  private playElapsed = 0;
  private midpointFired = false;
  private onMidpointCb: (() => void) | null = null;
  private onCompleteCb: (() => void) | null = null;

  constructor(container: HTMLElement, primaryColor: string, secondaryColor: string) {
    this.container = container;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, isTouch ? 1.25 : 1.5);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      alpha: true,
      stencil: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(dpr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#02040a');

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 200);
    this.camera.position.set(0, 0, 0);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5))),
      0.7,
      0.6,
      0.22
    );
    this.composer.addPass(this.bloomPass);
    this.cinematicPass = new ShaderPass(CinematicPostShader);
    this.composer.addPass(this.cinematicPass);

    const cA = new THREE.Color(primaryColor);
    const cB = new THREE.Color(secondaryColor);

    this.wormholeUniforms = {
      uTime: { value: 0 },
      uWarpProgress: { value: 0 },
      uWarpIntensity: { value: 0 },
      uColorA: { value: cA },
      uColorB: { value: cB },
    };

    const tunnelGeo = new THREE.CylinderGeometry(4.2, 1.15, 86, 36, 40, true);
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
    this.scene.add(new THREE.Mesh(tunnelGeo, tunnelMat));

    const ringGeo = new THREE.TorusGeometry(3.3, 0.045, 6, 8);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? cA : cB,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.position.z = -4 - i * 5.6;
      ring.rotation.z = i * 0.4;
      this.scene.add(ring);
      this.tunnelRings.push(ring);
    }

    const count = isTouch ? 650 : 1200;
    this.starStreakPositions = new Float32Array(count * 6);
    this.starStreakSpeeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.7 + Math.random() * 4.0;
      const z = -Math.random() * 82;
      const len = 1.8 + Math.random() * 4.5;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      this.starStreakPositions[i * 6] = x;
      this.starStreakPositions[i * 6 + 1] = y;
      this.starStreakPositions[i * 6 + 2] = z;
      this.starStreakPositions[i * 6 + 3] = x;
      this.starStreakPositions[i * 6 + 4] = y;
      this.starStreakPositions[i * 6 + 5] = z + len;
      this.starStreakSpeeds[i] = 48 + Math.random() * 64;
    }

    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(this.starStreakPositions, 3));
    this.starStreakMat = new THREE.LineBasicMaterial({
      color: cA.clone().lerp(new THREE.Color('#ffffff'), 0.65),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starStreaks = new THREE.LineSegments(sGeo, this.starStreakMat);
    this.scene.add(this.starStreaks);

    // Precompile shaders before frame 1
    this.renderer.compile(this.scene, this.camera);

    window.addEventListener('resize', this.handleResize, { passive: true });
    this.animate();
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width < 2 || height < 2) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(
      Math.max(2, Math.floor(width * 0.5)),
      Math.max(2, Math.floor(height * 0.5))
    );
  };

  public play(onMidpoint: () => void, onComplete: () => void): void {
    this.playing = true;
    this.playElapsed = 0;
    this.midpointFired = false;
    this.onMidpointCb = onMidpoint;
    this.onCompleteCb = onComplete;
    this.lastFrameMs = performance.now();
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const nowMs = performance.now();
    const dt = Math.min(Math.max((nowMs - this.lastFrameMs) / 1000, 0.001), 0.05);
    this.lastFrameMs = nowMs;
    const elapsed = (nowMs - this.startTimeMs) / 1000;

    this.wormholeUniforms.uTime.value = elapsed;
    this.cinematicPass.uniforms.uTime.value = elapsed;

    if (this.playing) {
      this.playElapsed += dt;
      const t = this.playElapsed;

      const rampIn = easeInOutQuart(THREE.MathUtils.clamp(t / 0.72, 0, 1));
      const rampOut = 1 - easeOutCubic(THREE.MathUtils.clamp((t - 0.96) / 0.48, 0, 1));
      const intensity = Math.min(rampIn, rampOut);

      let flash = 0;
      if (t >= 0.72 && t <= 0.96) {
        flash = easeInCubic((t - 0.72) / 0.24);
      } else if (t > 0.96) {
        flash = 1 - easeOutCubic(THREE.MathUtils.clamp((t - 0.96) / 0.48, 0, 1));
      }

      if (t >= 0.94 && !this.midpointFired) {
        this.midpointFired = true;
        this.onMidpointCb?.();
      }

      this.wormholeUniforms.uWarpIntensity.value = intensity;
      this.wormholeUniforms.uWarpProgress.value = intensity;
      this.starStreakMat.opacity = intensity * 0.92;
      for (let i = 0; i < this.tunnelRings.length; i++) {
        (this.tunnelRings[i].material as THREE.MeshBasicMaterial).opacity = intensity * 0.55;
      }

      this.camera.fov = 62 + intensity * 28;
      this.camera.rotation.z = intensity * 0.22 + Math.sin(elapsed * 22.0) * intensity * 0.03;
      this.camera.updateProjectionMatrix();

      this.bloomPass.strength = 0.55 + intensity * 0.85;
      this.cinematicPass.uniforms.uChromatic.value = 0.0015 + intensity * 0.0125;
      this.cinematicPass.uniforms.uWarpFlash.value = flash;

      if (t > 0.96) {
        const fadeOut = 1 - easeOutCubic(THREE.MathUtils.clamp((t - 0.96) / 0.46, 0, 1));
        this.container.style.opacity = fadeOut.toFixed(3);
      }

      if (t >= 1.44) {
        this.playing = false;
        this.onCompleteCb?.();
      }
    }

    const speed = 1 + this.wormholeUniforms.uWarpIntensity.value * 2.4;
    for (let i = 0; i < this.tunnelRings.length; i++) {
      const r = this.tunnelRings[i];
      r.position.z += dt * 46 * speed;
      r.rotation.z += dt * (i % 2 === 0 ? 1.8 : -1.8) * speed;
      if (r.position.z > 2) r.position.z -= 14 * 5.6;
    }

    const arr = this.starStreakPositions;
    for (let i = 0; i < this.starStreakSpeeds.length; i++) {
      const step = this.starStreakSpeeds[i] * dt * speed;
      arr[i * 6 + 2] += step;
      arr[i * 6 + 5] += step;
      if (arr[i * 6 + 2] > 4) {
        const len = 2.0 + Math.random() * 5.0;
        const z = -80 - Math.random() * 14;
        arr[i * 6 + 2] = z;
        arr[i * 6 + 5] = z + len;
      }
    }
    this.starStreaks.geometry.attributes.position.needsUpdate = true;

    this.composer.render();
  };

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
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
