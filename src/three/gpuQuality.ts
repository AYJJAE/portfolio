import * as THREE from 'three';
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';

export type GpuQualityTier = 'mobile' | 'tablet' | 'desktop';

export interface GpuQualityProfile {
  tier: GpuQualityTier;
  isCoarsePointer: boolean;
  usePostProcessing: boolean;
  initialDpr: number;
  minDpr: number;
  maxDpr: number;
  particleScale: number;
  targetFrameMs: number;
  highFrameThresholdMs: number;
  lowFrameThresholdMs: number;
}

export interface LivePerfSnapshot {
  engine: string;
  tier: GpuQualityTier;
  fps: number;
  frameTimeMs: number;
  dpr: number;
  postProcessing: boolean;
  drawCalls: number;
  geometries: number;
  textures: number;
  droppedFrames: number;
}

/**
 * Classifies the host GPU & viewport so mobile phones never inherit desktop
 * multi-pass post-processing (5-pass UnrealBloomPass), locking stable 60 FPS
 * on mobile GPUs and 120 FPS on capable desktop hardware.
 */
export function detectGpuQualityProfile(): GpuQualityProfile {
  if (typeof window === 'undefined') {
    return {
      tier: 'desktop',
      isCoarsePointer: false,
      usePostProcessing: true,
      initialDpr: 1.5,
      minDpr: 0.85,
      maxDpr: 1.75,
      particleScale: 1.0,
      targetFrameMs: 8.33,
      highFrameThresholdMs: 13.5,
      lowFrameThresholdMs: 7.8,
    };
  }

  const isCoarsePointer =
    window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const minDim = Math.min(window.innerWidth, window.innerHeight);
  const deviceDpr = window.devicePixelRatio || 1;
  const hwCores = navigator.hardwareConcurrency || 4;
  const devMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
  const ua = navigator.userAgent || '';
  const isPhoneUa = /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua);
  const isTabletUa = /iPad|Android(?!.*Mobile)/i.test(ua) || (isCoarsePointer && minDim >= 680);

  if (isPhoneUa || (isCoarsePointer && minDim < 680)) {
    return {
      tier: 'mobile',
      isCoarsePointer: true,
      // Critical mobile fix: skip multi-pass EffectComposer bloom on tile-based mobile GPUs!
      usePostProcessing: false,
      initialDpr: Math.min(deviceDpr, 1.15),
      minDpr: 0.75,
      maxDpr: Math.min(deviceDpr, 1.25),
      particleScale: 0.36,
      targetFrameMs: 16.67,
      highFrameThresholdMs: 19.5,
      lowFrameThresholdMs: 13.0,
    };
  }

  if (isTabletUa || hwCores <= 4 || devMem <= 4) {
    return {
      tier: 'tablet',
      isCoarsePointer,
      usePostProcessing: hwCores >= 4 && devMem >= 4,
      initialDpr: Math.min(deviceDpr, 1.25),
      minDpr: 0.75,
      maxDpr: Math.min(deviceDpr, 1.5),
      particleScale: 0.58,
      targetFrameMs: 16.67,
      highFrameThresholdMs: 18.5,
      lowFrameThresholdMs: 11.5,
    };
  }

  return {
    tier: 'desktop',
    isCoarsePointer: false,
    usePostProcessing: true,
    initialDpr: Math.min(deviceDpr, 1.5),
    minDpr: 0.85,
    maxDpr: Math.min(deviceDpr, 1.75),
    particleScale: 1.0,
    targetFrameMs: 8.33,
    highFrameThresholdMs: 13.5,
    lowFrameThresholdMs: 7.5,
  };
}

/**
 * Adaptive frame-time controller shared across every WebGL engine.
 * Monitors EMA frame pacing, steps DPR cleanly, dynamically disables heavy
 * post-processing if a GPU falls behind, and publishes live metrics for profiling.
 */
export class AdaptiveFramePacer {
  public profile: GpuQualityProfile;
  public currentDpr: number;
  public postProcessingEnabled: boolean;
  public emaFrameMs: number;
  public droppedFrames = 0;

  private engineName: string;
  private frameCounter = 0;
  private highLoadStreak = 0;
  private lowLoadStreak = 0;

  constructor(engineName: string, profile?: GpuQualityProfile) {
    this.engineName = engineName;
    this.profile = profile ?? detectGpuQualityProfile();
    this.currentDpr = this.profile.initialDpr;
    this.postProcessingEnabled = this.profile.usePostProcessing;
    this.emaFrameMs = this.profile.targetFrameMs;
  }

  public sample(
    rawDtMs: number,
    onDprChange: (nextDpr: number) => void,
    onPostProcessingChange?: (enabled: boolean) => void
  ): void {
    this.frameCounter++;
    if (rawDtMs > this.profile.targetFrameMs * 1.95 && rawDtMs < 150) {
      this.droppedFrames++;
    }
    if (this.frameCounter < 20) return;

    this.emaFrameMs = this.emaFrameMs * 0.92 + Math.min(rawDtMs, 60) * 0.08;

    if (this.emaFrameMs > this.profile.highFrameThresholdMs) {
      this.highLoadStreak++;
      this.lowLoadStreak = 0;
      if (this.highLoadStreak >= 40) {
        this.highLoadStreak = 0;
        if (this.currentDpr > this.profile.minDpr + 0.04) {
          this.currentDpr = Math.max(
            this.profile.minDpr,
            Number((this.currentDpr - 0.15).toFixed(2))
          );
          onDprChange(this.currentDpr);
        } else if (this.postProcessingEnabled) {
          // Graceful quality step-down: bypass multi-pass post-processing before dropping FPS!
          this.postProcessingEnabled = false;
          onPostProcessingChange?.(false);
        }
      }
    } else if (this.emaFrameMs < this.profile.lowFrameThresholdMs) {
      this.lowLoadStreak++;
      this.highLoadStreak = 0;
      if (this.lowLoadStreak >= 140) {
        this.lowLoadStreak = 0;
        if (this.currentDpr < this.profile.maxDpr - 0.04) {
          this.currentDpr = Math.min(
            this.profile.maxDpr,
            Number((this.currentDpr + 0.1).toFixed(2))
          );
          onDprChange(this.currentDpr);
        }
      }
    }
  }

  public getSnapshot(renderer: THREE.WebGLRenderer): LivePerfSnapshot {
    return {
      engine: this.engineName,
      tier: this.profile.tier,
      fps: Math.round(1000 / Math.max(1, this.emaFrameMs)),
      frameTimeMs: Number(this.emaFrameMs.toFixed(2)),
      dpr: Number(this.currentDpr.toFixed(2)),
      postProcessing: this.postProcessingEnabled,
      drawCalls: renderer.info.render.calls,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      droppedFrames: this.droppedFrames,
    };
  }

  public publishGlobalTelemetry(renderer: THREE.WebGLRenderer): void {
    if (typeof window === 'undefined') return;
    (window as unknown as { __AAARYA_PERF__?: () => LivePerfSnapshot }).__AAARYA_PERF__ = () =>
      this.getSnapshot(renderer);
  }
}

const TEXTURE_MATERIAL_SLOTS = [
  'map',
  'emissiveMap',
  'alphaMap',
  'roughnessMap',
  'metalnessMap',
  'normalMap',
  'aoMap',
  'bumpMap',
  'lightMap',
  'envMap',
] as const;

function disposeMaterialAndTextures(mat: THREE.Material, disposedTex: Set<THREE.Texture>): void {
  const record = mat as unknown as Record<string, unknown>;
  for (let i = 0; i < TEXTURE_MATERIAL_SLOTS.length; i++) {
    const tex = record[TEXTURE_MATERIAL_SLOTS[i]];
    if (tex instanceof THREE.Texture && !disposedTex.has(tex)) {
      disposedTex.add(tex);
      tex.dispose();
    }
  }
  if (mat instanceof THREE.ShaderMaterial && mat.uniforms) {
    Object.values(mat.uniforms).forEach((u) => {
      if (u && u.value instanceof THREE.Texture && !disposedTex.has(u.value)) {
        disposedTex.add(u.value);
        u.value.dispose();
      }
    });
  }
  mat.dispose();
}

/**
 * Exhaustive, leak-free WebGL cleanup utility.
 * Disposes every geometry, material, CanvasTexture / ImageTexture, ShaderMaterial texture uniform,
 * EffectComposer render targets, and renderer render lists so repeated portal navigation
 * never leaks GPU VRAM or crashes iOS Safari.
 */
export function disposeThreeResources(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  composer: EffectComposer | null,
  container: HTMLElement
): void {
  const disposedGeo = new Set<THREE.BufferGeometry>();
  const disposedMat = new Set<THREE.Material>();
  const disposedTex = new Set<THREE.Texture>();

  scene.traverse((obj) => {
    const anyObj = obj as unknown as {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (anyObj.geometry && !disposedGeo.has(anyObj.geometry)) {
      disposedGeo.add(anyObj.geometry);
      anyObj.geometry.dispose();
    }
    if (anyObj.material) {
      if (Array.isArray(anyObj.material)) {
        anyObj.material.forEach((m) => {
          if (m && !disposedMat.has(m)) {
            disposedMat.add(m);
            disposeMaterialAndTextures(m, disposedTex);
          }
        });
      } else if (!disposedMat.has(anyObj.material)) {
        disposedMat.add(anyObj.material);
        disposeMaterialAndTextures(anyObj.material, disposedTex);
      }
    }
  });

  if (composer) {
    composer.renderTarget1?.dispose();
    composer.renderTarget2?.dispose();
    composer.dispose();
  }

  renderer.renderLists.dispose();
  renderer.dispose();

  if (renderer.domElement.parentNode === container) {
    container.removeChild(renderer.domElement);
  }
}

/**
 * Checks whether a touch/pointer event originated inside a vertically scrollable DOM container
 * (story cards, project plaques, drawers, modals, or horizontal photo reels) so page-level
 * swipe-step navigation NEVER hijacks natural finger scrolling!
 */
export function isTargetInsideInteractiveOrScrollable(
  target: EventTarget | null,
  swipeDy: number
): boolean {
  if (!(target instanceof HTMLElement)) return false;

  // Never hijack swipes starting on controls, audio drawers, modals, Ultron console, or horizontal reels
  if (
    target.closest(
      '.mv-audio-bar, .mv-spotify-drawer, .ultron-console, .ultron-dock, .arena-station-panel, .arena-chronicle, .arena-index-scroll, .comm-console-panel, .comm-channels-bar, .comm-index-scroll, .temporal-nav, .temporal-card-scroll, .temporal-accessible-scroll, .mem-reel-viewport, .mem-lightbox-backdrop, .vault-modal-backdrop, .vault-drawer, .nexus-detail-panel, .nexus-cert-modal, .nexus-cluster-strip, input, textarea, select'
    )
  ) {
    return true;
  }

  // Walk ancestors to see if a scrollable card can consume this vertical swipe
  let el: HTMLElement | null = target;
  while (el && el !== document.body) {
    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    const canScrollY =
      (overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 4;
    if (canScrollY) {
      const atTop = el.scrollTop <= 2;
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
      // swipeDy < 0 means finger moved UP (scrolling content DOWN)
      if ((swipeDy < 0 && !atBottom) || (swipeDy > 0 && !atTop)) {
        return true;
      }
    }
    el = el.parentElement;
  }

  return false;
}
