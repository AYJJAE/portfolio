import type { AppRouteView } from '../config/portals';
import { audioEngine } from '../audio/AudioEngine';

export type TransitionPhase = 'idle' | 'warping';

export interface TransitionSnapshot {
  phase: TransitionPhase;
  targetView: AppRouteView | null;
  label: string | null;
  transitionId: number;
}

type TransitionListener = (snap: TransitionSnapshot) => void;

/**
 * Centralized Global Portal Transition Controller.
 * Guarantees:
 *  - Strictly ONE active dimensional transition at any time (eliminates double-tap / rapid-tap race bugs).
 *  - Coordinates route chunk preloading, audio track buffering, equal-power crossfades,
 *    and hyperspace SFX without interrupting playback.
 *  - Marks document transitioning state to prevent stray touch/pointer ghosts mid-warp.
 *  - Self-healing watchdog ensures navigation can never get permanently locked.
 */
class PortalTransitionController {
  private state: TransitionSnapshot = {
    phase: 'idle',
    targetView: null,
    label: null,
    transitionId: 0,
  };
  private listeners = new Set<TransitionListener>();
  private watchdogTimer: number | null = null;
  private lastTapGuardMs = 0;

  public subscribe(listener: TransitionListener): () => void {
    this.listeners.add(listener);
    listener({ ...this.state });
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): TransitionSnapshot {
    return { ...this.state };
  }

  public isTransitioning(): boolean {
    return this.state.phase !== 'idle';
  }

  private emit(): void {
    const snap = { ...this.state };
    this.listeners.forEach((fn) => fn(snap));
  }

  private clearWatchdog(): void {
    if (this.watchdogTimer !== null) {
      window.clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  /**
   * Attempts to acquire the global transition lock.
   * Returns a unique `transitionId` if granted, or `null` if blocked by an active warp or rapid double-tap.
   */
  public begin(opts: {
    targetView: AppRouteView;
    label: string;
    preload?: () => void;
    activationSfx?: () => void;
    warpSfx?: () => void;
    timeoutMs?: number;
  }): number | null {
    const now = performance.now();
    // Strict overlap + ghost-tap protection (minimum 380ms between transition starts)
    if (this.state.phase !== 'idle' || now - this.lastTapGuardMs < 380) {
      return null;
    }

    this.lastTapGuardMs = now;
    const id = this.state.transitionId + 1;
    this.state = {
      phase: 'warping',
      targetView: opts.targetView,
      label: opts.label,
      transitionId: id,
    };

    if (typeof document !== 'undefined') {
      document.documentElement.dataset.transitioning = 'true';
    }

    // 1. Preload destination route bundle & buffer destination audio asynchronously
    opts.preload?.();
    audioEngine.setPendingRoute(opts.targetView);

    // 2. Fire synchronized portal activation & hyperspace warp SFX
    opts.activationSfx?.();
    opts.warpSfx?.();

    this.emit();

    // 3. Safety watchdog prevents permanent lock if a component unmounts mid-transition
    this.clearWatchdog();
    this.watchdogTimer = window.setTimeout(() => {
      if (this.state.transitionId === id && this.state.phase !== 'idle') {
        this.finish(id);
      }
    }, opts.timeoutMs ?? 3400);

    return id;
  }

  /**
   * Called at hyperspace peak radiance: initiates smooth equal-power music crossfade
   * and commits the destination view.
   */
  public commitMidpoint(transitionId: number, targetView: AppRouteView, commitRoute: () => void): void {
    if (transitionId !== this.state.transitionId) return;
    void audioEngine.crossfadeToRoute(targetView, 2.4);
    commitRoute();
  }

  /** Releases the transition lock cleanly once emergence completes (or on browser popstate reset). */
  public finish(transitionId?: number): void {
    if (transitionId !== undefined && transitionId !== this.state.transitionId) return;
    this.clearWatchdog();
    this.state = {
      ...this.state,
      phase: 'idle',
      targetView: null,
      label: null,
    };
    audioEngine.setPendingRoute(null);
    if (typeof document !== 'undefined') {
      delete document.documentElement.dataset.transitioning;
    }
    this.emit();
  }

  /** Force-cancels any pending transition state (used on browser Back/Forward popstate). */
  public cancelAll(): void {
    this.clearWatchdog();
    this.state = {
      phase: 'idle',
      targetView: null,
      label: null,
      transitionId: this.state.transitionId + 1,
    };
    audioEngine.setPendingRoute(null);
    if (typeof document !== 'undefined') {
      delete document.documentElement.dataset.transitioning;
    }
    this.emit();
  }
}

export const transitionController = new PortalTransitionController();
