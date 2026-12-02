import { AUDIO_TRACKS, MUSIC_ENABLED, type PageAudioTrackConfig } from '../config/audioTracks';
import type { AppRouteView } from '../config/portals';

export interface AudioStateSnapshot {
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  hasInteracted: boolean;
  userPaused: boolean;
  currentRoute: AppRouteView;
  pendingRoute: AppRouteView | null;
  trackTitle: string;
  trackSubtitle: string;
  hasLocalAudioFile: boolean;
  contextState: AudioContextState | 'interrupted' | 'uninitialized';
}

type Listener = (state: AudioStateSnapshot) => void;
type SfxBusName = 'portal' | 'hyperspace' | 'ui' | 'arrival';
type SfxBufferKey =
  | 'hover'
  | 'photoSelect'
  | 'photoClose'
  | 'softArrival'
  | 'hyperspaceWarp'
  | 'reverseWarp'
  | 'vaultUnlock'
  | 'vaultArrival'
  | 'exhibitSelect'
  | 'chamberShift'
  | 'neuralActivate'
  | 'neuralCoreInit'
  | 'neuralNodeSelect'
  | 'energyPulse'
  | 'scannerSweep'
  | 'ultronWake'
  | 'ultronPulse'
  | 'ultronNavigate'
  | 'arenaPortalLock'
  | 'arenaArrival'
  | 'stationRise'
  | 'commPortalLock'
  | 'commArrival'
  | 'satelliteLock'
  | 'transmissionPulse'
  | 'temporalPortalActivate'
  | 'temporalArrival'
  | 'temporalChapterShift'
  | 'temporalMilestoneLock'
  | 'temporalWarpJump';

interface MusicDeck {
  id: 'A' | 'B';
  el: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  route: AppRouteView | null;
  src: string | null;
  ready: boolean;
}

const PREFS_KEY = 'aaarya_audio_prefs_v1';
const CROSSFADE_CURVE_SAMPLES = 64;

function buildEqualPowerFadeIn(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(CROSSFADE_CURVE_SAMPLES * 4));
  for (let i = 0; i < CROSSFADE_CURVE_SAMPLES; i++) {
    const t = i / (CROSSFADE_CURVE_SAMPLES - 1);
    curve[i] = Math.sin(t * Math.PI * 0.5);
  }
  return curve;
}

function buildEqualPowerFadeOut(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(CROSSFADE_CURVE_SAMPLES * 4));
  for (let i = 0; i < CROSSFADE_CURVE_SAMPLES; i++) {
    const t = i / (CROSSFADE_CURVE_SAMPLES - 1);
    curve[i] = Math.cos(t * Math.PI * 0.5);
  }
  return curve;
}

const FADE_IN_CURVE = buildEqualPowerFadeIn();
const FADE_OUT_CURVE = buildEqualPowerFadeOut();

function loadSavedPrefs(): { volume: number; isMuted: boolean } {
  if (typeof window === 'undefined') return { volume: 0.68, isMuted: false };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { volume: 0.68, isMuted: false };
    const parsed = JSON.parse(raw) as { volume?: number; isMuted?: boolean };
    return {
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : 0.68,
      isMuted: Boolean(parsed.isMuted),
    };
  } catch {
    return { volume: 0.68, isMuted: false };
  }
}

function savePrefs(volume: number, isMuted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify({ volume, isMuted }));
  } catch {
    // Ignore private-browsing quota errors
  }
}

/**
 * Persistent Global Audio Architecture (AAA-Game Topology):
 *  - Single permanent AudioContext that NEVER recreates across routes or React lifecycles.
 *  - Dual-Deck (A/B) HTMLAudioElement + Web Audio GainNode equal-power crossfade engine
 *    using audio-clock `setValueCurveAtTime` (zero JS interval fades, zero silence cuts).
 *  - Dedicated mixing buses: Music (with auto-ducking), Ambience, Portal Activation,
 *    Hyperspace Travel, UI Interactions, Arrival/Departure -> Master Limiter Compressor.
 *  - Pre-baked low-latency AudioBuffer SFX pool with polyphony throttling (prevents clipping/stacking).
 *  - Graceful mobile recovery for iOS Safari `interrupted` / `suspended` states & tab visibility changes.
 *  - NEVER synthesizes fake background music over the user's selected Spotify songs.
 */
class MultiverseAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;

  // Dedicated Mixing Buses
  private musicBusGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private ambienceBusGain: GainNode | null = null;
  private busGains: Record<SfxBusName, GainNode | null> = {
    portal: null,
    hyperspace: null,
    ui: null,
    arrival: null,
  };

  // Dual-Channel Crossfade Decks (for authorized local audio files in public/audio/)
  private decks: [MusicDeck, MusicDeck] | null = null;
  private activeDeckIdx: 0 | 1 = 0;
  private trackAvailability = new Map<string, boolean>();
  private transitionToken = 0;

  // Pre-rendered Low-Latency AudioBuffer SFX Pool
  private sfxBuffers = new Map<SfxBufferKey, AudioBuffer>();
  private sfxBuffersBuilt = false;
  private activeSfxByBus: Record<SfxBusName, number> = {
    portal: 0,
    hyperspace: 0,
    ui: 0,
    arrival: 0,
  };
  private lastSfxTimestamp = new Map<string, number>();

  private state: AudioStateSnapshot;
  private listeners = new Set<Listener>();
  private lifecycleBound = false;
  private unlockBound = false;
  private wasPlayingBeforeHide = false;

  constructor() {
    const saved = loadSavedPrefs();
    this.state = {
      isPlaying: false,
      isMuted: saved.isMuted,
      volume: saved.volume,
      hasInteracted: false,
      userPaused: false,
      currentRoute: 'landing',
      pendingRoute: null,
      trackTitle: AUDIO_TRACKS.landing.title,
      trackSubtitle: AUDIO_TRACKS.landing.subtitle,
      hasLocalAudioFile: false,
      contextState: 'uninitialized',
    };
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener({ ...this.state });
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): AudioStateSnapshot {
    return { ...this.state };
  }

  private emit(): void {
    const snap = { ...this.state };
    this.listeners.forEach((fn) => fn(snap));
  }

  /**
   * Registers ONE-SHOT valid user-gesture unlock and mobile visibility/interruption recovery.
   * Never attaches permanent pointer/touch replay handlers.
   */
  public armSfxUnlock(): void {
    if (typeof window === 'undefined') return;

    if (!this.lifecycleBound) {
      this.lifecycleBound = true;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      window.addEventListener('pageshow', this.handlePageShow);
    }

    if (this.unlockBound) return;
    this.unlockBound = true;

    const unlockOnce = () => {
      this.state.hasInteracted = true;
      const ctx = this.ensureContext();
      if (ctx) {
        void this.resumeContextSafe();
        this.ensureSfxBuffers(ctx);
      }
      this.emit();
      // Strictly one-shot: detach immediately so touch interactions never re-trigger unlock
      window.removeEventListener('pointerdown', unlockOnce, true);
      window.removeEventListener('keydown', unlockOnce, true);
    };

    window.addEventListener('pointerdown', unlockOnce, { capture: true, passive: true });
    window.addEventListener('keydown', unlockOnce, { capture: true, passive: true });
  }

  private handleVisibilityChange = (): void => {
    if (!this.ctx) return;
    if (document.hidden) {
      this.wasPlayingBeforeHide = this.state.isPlaying;
      // Smoothly ramp master gain down to avoid pops on iOS/Android backgrounding
      if (this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.04);
      }
      if (this.decks) {
        this.decks.forEach((d) => {
          if (!d.el.paused) d.el.pause();
        });
      }
    } else {
      void this.recoverFromInterruption();
    }
  };

  private handlePageShow = (): void => {
    if (!document.hidden && this.ctx) {
      void this.recoverFromInterruption();
    }
  };

  private async recoverFromInterruption(): Promise<void> {
    if (!this.ctx) return;
    await this.resumeContextSafe();

    if (this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(
        this.state.isMuted ? 0 : this.state.volume,
        now,
        0.08
      );
    }

    if (this.wasPlayingBeforeHide && !this.state.userPaused && this.decks) {
      const activeDeck = this.decks[this.activeDeckIdx];
      if (activeDeck.src && activeDeck.el.paused) {
        try {
          await activeDeck.el.play();
          this.state.isPlaying = true;
        } catch {
          this.state.isPlaying = false;
        }
      }
    }
    this.wasPlayingBeforeHide = false;
    this.emit();
  }

  private async resumeContextSafe(): Promise<void> {
    if (!this.ctx) return;
    const rawState = this.ctx.state as AudioContextState | 'interrupted';
    if (rawState === 'suspended' || rawState === 'interrupted') {
      try {
        await this.ctx.resume();
      } catch {
        // Mobile Safari may require another direct user gesture if locked long enough
      }
    }
    this.state.contextState = this.ctx.state;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.ctx = ctx;

      ctx.onstatechange = () => {
        if (!this.ctx) return;
        this.state.contextState = this.ctx.state as AudioContextState | 'interrupted';
        this.emit();
      };

      // Master Limiter prevents any clipping across simultaneous cinematic SFX + music
      this.limiter = ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -6;
      this.limiter.knee.value = 12;
      this.limiter.ratio.value = 8;
      this.limiter.attack.value = 0.004;
      this.limiter.release.value = 0.14;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.state.isMuted ? 0 : this.state.volume;

      this.limiter.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      // Music Bus + Automatic Ducking Stage
      this.musicDuckGain = ctx.createGain();
      this.musicDuckGain.gain.value = 1.0;

      this.musicBusGain = ctx.createGain();
      this.musicBusGain.gain.value = 1.0;

      this.musicDuckGain.connect(this.musicBusGain);
      this.musicBusGain.connect(this.limiter);

      // Ambience Bus
      this.ambienceBusGain = ctx.createGain();
      this.ambienceBusGain.gain.value = 0.4;
      this.ambienceBusGain.connect(this.limiter);

      // Dedicated SFX Mixing Buses
      const busLevels: Record<SfxBusName, number> = {
        portal: 0.72,
        hyperspace: 0.78,
        ui: 0.56,
        arrival: 0.65,
      };
      (Object.keys(busLevels) as SfxBusName[]).forEach((bus) => {
        const g = ctx.createGain();
        g.gain.value = busLevels[bus];
        g.connect(this.limiter!);
        this.busGains[bus] = g;
      });

      // Dual Persistent Music Decks (A & B) — ONLY allocated when background music is enabled!
      if (MUSIC_ENABLED) {
        const createDeck = (id: 'A' | 'B'): MusicDeck => {
          const el = new Audio();
          el.crossOrigin = 'anonymous';
          el.preload = 'auto';
          el.loop = true;
          const source = ctx.createMediaElementSource(el);
          const gain = ctx.createGain();
          gain.gain.value = 0;
          source.connect(gain);
          gain.connect(this.musicDuckGain!);
          return { id, el, source, gain, route: null, src: null, ready: false };
        };
        this.decks = [createDeck('A'), createDeck('B')];
      }
      this.state.contextState = ctx.state;
    }

    return this.ctx;
  }

  // ---------------------------------------------------------------------------
  // Pre-Rendered AudioBuffer SFX Synthesis (Zero-Latency, Zero-GC Playback)
  // ---------------------------------------------------------------------------

  private ensureSfxBuffers(ctx: AudioContext): void {
    if (this.sfxBuffersBuilt) return;
    this.sfxBuffersBuilt = true;
    const sr = ctx.sampleRate;

    const makeBuffer = (durationSec: number, render: (t: number, dur: number) => number): AudioBuffer => {
      const length = Math.max(1, Math.floor(sr * durationSec));
      const buf = ctx.createBuffer(1, length, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.max(-0.98, Math.min(0.98, render(i / sr, durationSec)));
      }
      return buf;
    };

    const env = (t: number, a: number, d: number) => {
      if (t < a) return t / Math.max(0.001, a);
      return Math.exp(-(t - a) / Math.max(0.001, d));
    };

    this.sfxBuffers.set(
      'hover',
      makeBuffer(0.32, (t) => {
        const f = 330 * Math.pow(1.03, t / 0.32);
        return (Math.sin(2 * Math.PI * f * t) * 0.65 + Math.sin(2 * Math.PI * f * 1.5 * t) * 0.25) * env(t, 0.025, 0.09) * 0.18;
      })
    );

    this.sfxBuffers.set(
      'photoSelect',
      makeBuffer(0.55, (t) => {
        let s = 0;
        const notes = [440, 554.37, 659.25];
        for (let i = 0; i < notes.length; i++) {
          const lt = t - i * 0.032;
          if (lt >= 0) s += Math.sin(2 * Math.PI * notes[i] * lt) * env(lt, 0.02, 0.14) * (0.14 / (i * 0.35 + 1));
        }
        return s;
      })
    );

    this.sfxBuffers.set(
      'photoClose',
      makeBuffer(0.28, (t) => {
        const f = 523.25 * Math.pow(329.63 / 523.25, t / 0.28);
        return Math.sin(2 * Math.PI * f * t) * env(t, 0.015, 0.08) * 0.14;
      })
    );

    this.sfxBuffers.set(
      'softArrival',
      makeBuffer(1.6, (t) => {
        let s = 0;
        const notes = [293.66, 367.08, 440.49, 550.61];
        for (let i = 0; i < notes.length; i++) {
          const lt = t - i * 0.048;
          if (lt >= 0) s += Math.sin(2 * Math.PI * notes[i] * lt) * env(lt, 0.24, 0.45) * 0.11;
        }
        return s;
      })
    );

    this.sfxBuffers.set(
      'hyperspaceWarp',
      makeBuffer(1.85, (t, dur) => {
        const u = t / dur;
        const subF = u < 0.35 ? 48 + (u / 0.35) * 92 : 140 - ((u - 0.35) / 0.65) * 102;
        const sub = Math.sin(2 * Math.PI * subF * t) * Math.sin(u * Math.PI) * 0.36;
        const sweepF = 180 + Math.sin(u * Math.PI) * 520;
        const sweep = Math.sin(2 * Math.PI * sweepF * t) * Math.sin(u * Math.PI) * 0.16;
        return sub + sweep;
      })
    );

    this.sfxBuffers.set(
      'reverseWarp',
      makeBuffer(1.48, (t, dur) => {
        const u = t / dur;
        const f = 680 * Math.pow(0.24, u);
        const sub = Math.sin(2 * Math.PI * (96 * Math.pow(0.45, u)) * t) * Math.sin(u * Math.PI) * 0.26;
        return (Math.sin(2 * Math.PI * f * t) * 0.18 + sub) * Math.sin(u * Math.PI);
      })
    );

    this.sfxBuffers.set(
      'vaultUnlock',
      makeBuffer(0.95, (t) => {
        let s = 0;
        const clicks = [0, 0.085, 0.175];
        for (let i = 0; i < clicks.length; i++) {
          const lt = t - clicks[i];
          if (lt >= 0 && lt < 0.08) {
            const f = (1180 + i * 240) * Math.pow(0.32, lt / 0.06);
            s += Math.sin(2 * Math.PI * f * lt) * env(lt, 0.005, 0.02) * 0.22;
          }
        }
        const bt = t - 0.24;
        if (bt >= 0) {
          const bf = 92 * Math.pow(0.36, Math.min(1, bt / 0.65));
          s += Math.sin(2 * Math.PI * bf * bt) * env(bt, 0.02, 0.24) * 0.42;
        }
        return s;
      })
    );

    this.sfxBuffers.set(
      'vaultArrival',
      makeBuffer(1.75, (t) => {
        let s = 0;
        const notes = [110, 164.81, 220, 329.63, 440];
        for (let i = 0; i < notes.length; i++) {
          const lt = t - i * 0.04;
          if (lt >= 0) s += Math.sin(2 * Math.PI * notes[i] * lt) * env(lt, 0.2, 0.5) * (0.12 / (i * 0.22 + 1));
        }
        return s;
      })
    );

    this.sfxBuffers.set(
      'exhibitSelect',
      makeBuffer(0.42, (t) => {
        let s = 0;
        const notes = [523.25, 783.99, 1046.5];
        for (let i = 0; i < notes.length; i++) {
          const lt = t - i * 0.028;
          if (lt >= 0) s += Math.sin(2 * Math.PI * notes[i] * lt) * env(lt, 0.014, 0.11) * (0.14 / (i * 0.38 + 1));
        }
        return s;
      })
    );

    this.sfxBuffers.set(
      'chamberShift',
      makeBuffer(0.55, (t, dur) => {
        const u = t / dur;
        const f = 175 + Math.sin(u * Math.PI) * 165;
        return Math.sin(2 * Math.PI * f * t) * Math.sin(u * Math.PI) * 0.16;
      })
    );

    this.sfxBuffers.set(
      'neuralActivate',
      makeBuffer(0.75, (t) => {
        let s = 0;
        const freqs = [587.33, 880, 1174.66, 1760];
        for (let i = 0; i < freqs.length; i++) {
          const lt = t - i * 0.045;
          if (lt >= 0 && lt < 0.18) {
            s += Math.sin(2 * Math.PI * freqs[i] * lt) * env(lt, 0.008, 0.045) * (0.15 / (i * 0.18 + 1));
          }
        }
        const st = t - 0.16;
        if (st >= 0) {
          s += Math.sin(2 * Math.PI * (105 * Math.pow(0.42, st / 0.55)) * st) * env(st, 0.02, 0.18) * 0.32;
        }
        return s;
      })
    );

    this.sfxBuffers.set(
      'neuralCoreInit',
      makeBuffer(1.5, (t) => {
        let s = 0;
        const notes = [146.83, 220, 329.63, 440, 659.25];
        for (let i = 0; i < notes.length; i++) {
          const lt = t - i * 0.035;
          if (lt >= 0) s += Math.sin(2 * Math.PI * notes[i] * lt) * env(lt, 0.16, 0.42) * (0.11 / (i * 0.25 + 1));
        }
        return s;
      })
    );

    this.sfxBuffers.set(
      'neuralNodeSelect',
      makeBuffer(0.35, (t) => {
        const a = Math.sin(2 * Math.PI * 587.33 * t) * env(t, 0.01, 0.09) * 0.16;
        const b = t > 0.025 ? Math.sin(2 * Math.PI * 880 * (t - 0.025)) * env(t - 0.025, 0.01, 0.1) * 0.1 : 0;
        return a + b;
      })
    );

    this.sfxBuffers.set(
      'energyPulse',
      makeBuffer(0.54, (t, dur) => {
        const u = t / dur;
        const f = 240 + Math.sin(u * Math.PI) * 920;
        return (Math.sin(2 * Math.PI * f * t) * 0.6 + Math.sin(2 * Math.PI * f * 2 * t) * 0.25) * env(t, 0.03, 0.16) * 0.18;
      })
    );

    this.sfxBuffers.set(
      'scannerSweep',
      makeBuffer(1.85, (t, dur) => {
        const u = t / dur;
        const f = 190 + Math.sin(u * Math.PI) * 580;
        return (Math.sin(2 * Math.PI * f * t) * 0.6 + Math.sin(2 * Math.PI * f * 2 * t) * 0.3) * Math.sin(u * Math.PI) * 0.17;
      })
    );

    this.sfxBuffers.set(
      'ultronWake',
      makeBuffer(0.62, (t, dur) => {
        const u = t / dur;
        const sub = Math.sin(2 * Math.PI * (64 + u * 34) * t) * env(t, 0.04, 0.22) * 0.28;
        const crimsonHarmonic =
          Math.sin(2 * Math.PI * 220 * t) * 0.14 +
          Math.sin(2 * Math.PI * 311.13 * t) * 0.11; // Minor-third ominous synthetic chord
        return (sub + crimsonHarmonic * env(t, 0.06, 0.24)) * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.5);
      })
    );

    this.sfxBuffers.set(
      'ultronPulse',
      makeBuffer(0.24, (t) => {
        const f = 415.3 * Math.pow(0.75, t / 0.24);
        return (Math.sin(2 * Math.PI * f * t) * 0.7 + Math.sin(2 * Math.PI * f * 2.02 * t) * 0.25) * env(t, 0.012, 0.07) * 0.15;
      })
    );

    this.sfxBuffers.set(
      'ultronNavigate',
      makeBuffer(0.46, (t, dur) => {
        const u = t / dur;
        const f = 185 * Math.pow(3.2, u);
        return (Math.sin(2 * Math.PI * f * t) * 0.6 + Math.sin(2 * Math.PI * (92.5) * t) * 0.35) * env(t, 0.02, 0.16) * 0.2;
      })
    );

    this.sfxBuffers.set(
      'arenaPortalLock',
      makeBuffer(0.72, (t) => {
        let s = 0;
        const hits = [0, 0.075, 0.15];
        for (let i = 0; i < hits.length; i++) {
          const lt = t - hits[i];
          if (lt >= 0 && lt < 0.09) {
            const f = (920 + i * 260) * Math.pow(0.45, lt / 0.08);
            s += Math.sin(2 * Math.PI * f * lt) * env(lt, 0.005, 0.024) * 0.2;
          }
        }
        const bt = t - 0.19;
        if (bt >= 0) {
          const bf = 115 * Math.pow(0.38, Math.min(1, bt / 0.48));
          s += Math.sin(2 * Math.PI * bf * bt) * env(bt, 0.015, 0.18) * 0.36;
        }
        return s;
      })
    );

    this.sfxBuffers.set(
      'arenaArrival',
      makeBuffer(1.35, (t) => {
        let s = 0;
        const chord = [98.0, 146.83, 196.0, 293.66, 392.0];
        for (let i = 0; i < chord.length; i++) {
          const lt = t - i * 0.032;
          if (lt >= 0) {
            s += Math.sin(2 * Math.PI * chord[i] * lt) * env(lt, 0.12, 0.38) * (0.12 / (i * 0.22 + 1));
          }
        }
        return s;
      })
    );

    this.sfxBuffers.set(
      'stationRise',
      makeBuffer(0.52, (t, dur) => {
        const u = t / dur;
        const f = 140 + u * 340;
        const chime = t > 0.14 ? Math.sin(2 * Math.PI * 587.33 * (t - 0.14)) * env(t - 0.14, 0.012, 0.12) * 0.14 : 0;
        return Math.sin(2 * Math.PI * f * t) * Math.sin(u * Math.PI) * 0.15 + chime;
      })
    );

    this.sfxBuffers.set(
      'commPortalLock',
      makeBuffer(0.76, (t) => {
        let s = 0;
        const pings = [0, 0.09, 0.18];
        const freqs = [493.88, 659.25, 987.77];
        for (let i = 0; i < pings.length; i++) {
          const lt = t - pings[i];
          if (lt >= 0 && lt < 0.24) {
            s += Math.sin(2 * Math.PI * freqs[i] * lt) * env(lt, 0.01, 0.07) * (0.16 / (i * 0.2 + 1));
          }
        }
        const carrier = t > 0.16 ? Math.sin(2 * Math.PI * (123.47 + (t - 0.16) * 42) * (t - 0.16)) * env(t - 0.16, 0.04, 0.22) * 0.22 : 0;
        return s + carrier;
      })
    );

    this.sfxBuffers.set(
      'commArrival',
      makeBuffer(1.45, (t) => {
        let s = 0;
        // Peaceful deep-space emerald observatory harmonic resonance
        const chord = [123.47, 185.0, 246.94, 369.99, 493.88];
        for (let i = 0; i < chord.length; i++) {
          const lt = t - i * 0.045;
          if (lt >= 0) {
            s += Math.sin(2 * Math.PI * chord[i] * lt) * env(lt, 0.2, 0.44) * (0.11 / (i * 0.24 + 1));
          }
        }
        return s;
      })
    );

    this.sfxBuffers.set(
      'satelliteLock',
      makeBuffer(0.42, (t, dur) => {
        const u = t / dur;
        const sweep = Math.sin(2 * Math.PI * (280 + u * 540) * t) * env(t, 0.018, 0.11) * 0.14;
        const lockPing =
          t > 0.16
            ? Math.sin(2 * Math.PI * 1174.66 * (t - 0.16)) * env(t - 0.16, 0.008, 0.08) * 0.15
            : 0;
        return sweep + lockPing;
      })
    );

    this.sfxBuffers.set(
      'transmissionPulse',
      makeBuffer(0.68, (t, dur) => {
        const u = t / dur;
        const f = 329.63 * Math.pow(3.0, u);
        const harmonic = Math.sin(2 * Math.PI * (f * 1.5) * t) * 0.1;
        return (Math.sin(2 * Math.PI * f * t) * 0.18 + harmonic) * Math.sin(u * Math.PI);
      })
    );

    this.sfxBuffers.set(
      'temporalPortalActivate',
      makeBuffer(0.9, (t, dur) => {
        const u = t / dur;
        // Gravitational space-fold drop + crystalline chronometer harmonic
        const fold = Math.sin(2 * Math.PI * (128 * Math.pow(0.42, u)) * t) * env(t, 0.03, 0.34) * 0.32;
        const chimeA = Math.sin(2 * Math.PI * 349.23 * t) * env(t, 0.02, 0.24) * 0.14;
        const chimeB = t > 0.08 ? Math.sin(2 * Math.PI * 523.25 * (t - 0.08)) * env(t - 0.08, 0.02, 0.26) * 0.13 : 0;
        const chimeC = t > 0.16 ? Math.sin(2 * Math.PI * 698.46 * (t - 0.16)) * env(t - 0.16, 0.02, 0.24) * 0.11 : 0;
        return fold + chimeA + chimeB + chimeC;
      })
    );

    this.sfxBuffers.set(
      'temporalArrival',
      makeBuffer(1.65, (t) => {
        let s = 0;
        // Deep violet-amber interstellar organ/bell harmonic resonance
        const chord = [87.31, 174.61, 261.63, 349.23, 440.0, 523.25];
        for (let i = 0; i < chord.length; i++) {
          const lt = t - i * 0.042;
          if (lt >= 0) {
            s += Math.sin(2 * Math.PI * chord[i] * lt) * env(lt, 0.22, 0.48) * (0.11 / (i * 0.24 + 1));
          }
        }
        return s;
      })
    );

    this.sfxBuffers.set(
      'temporalChapterShift',
      makeBuffer(0.46, (t, dur) => {
        const u = t / dur;
        const f = 220 * Math.pow(1.65, Math.sin(u * Math.PI));
        return (Math.sin(2 * Math.PI * f * t) * 0.14 + Math.sin(2 * Math.PI * (f * 1.5) * t) * 0.07) * Math.sin(u * Math.PI);
      })
    );

    this.sfxBuffers.set(
      'temporalMilestoneLock',
      makeBuffer(0.38, (t) => {
        const a = Math.sin(2 * Math.PI * 523.25 * t) * env(t, 0.012, 0.1) * 0.15;
        const b = t > 0.03 ? Math.sin(2 * Math.PI * 783.99 * (t - 0.03)) * env(t - 0.03, 0.012, 0.12) * 0.12 : 0;
        return a + b;
      })
    );

    this.sfxBuffers.set(
      'temporalWarpJump',
      makeBuffer(0.62, (t, dur) => {
        const u = t / dur;
        const sweep = Math.sin(2 * Math.PI * (160 + Math.sin(u * Math.PI) * 580) * t) * Math.sin(u * Math.PI) * 0.18;
        const sub = Math.sin(2 * Math.PI * (78 + u * 44) * t) * Math.sin(u * Math.PI) * 0.22;
        return sweep + sub;
      })
    );
  }

  /** Controlled audio-clock ducking so cinematic SFX stay clear without interrupting music. */
  private duckMusic(duckTo = 0.56, holdSec = 0.55, releaseSec = 0.45): void {
    if (!this.ctx || !this.musicDuckGain) return;
    const now = this.ctx.currentTime;
    const g = this.musicDuckGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(duckTo, now + 0.08);
    g.setValueAtTime(duckTo, now + 0.08 + holdSec);
    g.linearRampToValueAtTime(1.0, now + 0.08 + holdSec + releaseSec);
  }

  private playBufferedSfx(
    key: SfxBufferKey,
    bus: SfxBusName,
    options: { playbackRate?: number; gain?: number; minIntervalMs?: number; duck?: boolean } = {}
  ): void {
    if (!this.state.hasInteracted || this.state.isMuted || document.hidden) return;

    const minGap = options.minIntervalMs ?? 60;
    const nowMs = performance.now();
    const lastMs = this.lastSfxTimestamp.get(key) ?? 0;
    if (nowMs - lastMs < minGap) return;
    this.lastSfxTimestamp.set(key, nowMs);

    // Strict polyphony ceiling prevents stacking & distortion during rapid taps
    const maxPoly = bus === 'ui' ? 3 : 2;
    if (this.activeSfxByBus[bus] >= maxPoly) return;

    const ctx = this.ensureContext();
    const busNode = this.busGains[bus];
    if (!ctx || !busNode) return;
    void this.resumeContextSafe();
    this.ensureSfxBuffers(ctx);

    const buffer = this.sfxBuffers.get(key);
    if (!buffer) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    if (options.playbackRate) {
      src.playbackRate.value = Math.max(0.5, Math.min(2.0, options.playbackRate));
    }

    const gain = ctx.createGain();
    gain.gain.value = options.gain ?? 1.0;

    src.connect(gain);
    gain.connect(busNode);

    this.activeSfxByBus[bus]++;
    src.onended = () => {
      this.activeSfxByBus[bus] = Math.max(0, this.activeSfxByBus[bus] - 1);
      src.disconnect();
      gain.disconnect();
    };

    if (options.duck) {
      this.duckMusic(0.58, Math.min(0.9, buffer.duration * 0.55), 0.5);
    }

    src.start(ctx.currentTime);
  }

  // ---------------------------------------------------------------------------
  // Dual-Channel Equal-Power Local Audio Crossfade Engine
  // ---------------------------------------------------------------------------

  private async checkTrackAvailable(src: string | null): Promise<boolean> {
    if (!src) return false;
    if (this.trackAvailability.has(src)) {
      return this.trackAvailability.get(src)!;
    }
    try {
      const res = await fetch(src, { method: 'HEAD' });
      const contentType = res.headers.get('content-type') || '';
      const isAudio =
        res.ok && (contentType.startsWith('audio/') || contentType.includes('octet-stream'));
      this.trackAvailability.set(src, isAudio);
      return isAudio;
    } catch {
      this.trackAvailability.set(src, false);
      return false;
    }
  }

  /**
   * Preloads & buffers an upcoming destination soundtrack on the standby deck BEFORE
   * a portal transition begins so the equal-power crossfade never hits silence or stutters.
   */
  public async prepareRouteTrack(route: AppRouteView): Promise<boolean> {
    if (!MUSIC_ENABLED) return false;
    const cfg: PageAudioTrackConfig = AUDIO_TRACKS[route] || AUDIO_TRACKS.landing;
    const available = await this.checkTrackAvailable(cfg.src);
    if (!available || !cfg.src) return false;

    const ctx = this.ensureContext();
    if (!ctx || !this.decks) return false;

    const activeDeck = this.decks[this.activeDeckIdx];
    const resolvedUrl = new URL(cfg.src, window.location.origin).href;
    if (activeDeck.src === resolvedUrl) return true; // Already playing this exact track

    const standbyDeck = this.decks[this.activeDeckIdx === 0 ? 1 : 0];
    if (standbyDeck.src !== resolvedUrl) {
      standbyDeck.ready = false;
      standbyDeck.route = route;
      standbyDeck.src = resolvedUrl;
      standbyDeck.el.src = resolvedUrl;
      standbyDeck.el.loop = cfg.loop;
      standbyDeck.el.load();
    }

    if (standbyDeck.el.readyState >= 2) {
      standbyDeck.ready = true;
      return true;
    }

    return new Promise<boolean>((resolve) => {
      const done = (ok: boolean) => {
        standbyDeck.ready = ok;
        standbyDeck.el.removeEventListener('canplay', onReady);
        standbyDeck.el.removeEventListener('error', onErr);
        window.clearTimeout(timeout);
        resolve(ok);
      };
      const onReady = () => done(true);
      const onErr = () => done(false);
      const timeout = window.setTimeout(() => done(standbyDeck.el.readyState >= 2), 2500);
      standbyDeck.el.addEventListener('canplay', onReady, { once: true });
      standbyDeck.el.addEventListener('error', onErr, { once: true });
    });
  }

  /**
   * Executes a smooth, audio-clock-scheduled equal-power crossfade (default 2.4s)
   * between Deck A and Deck B. If the destination local track isn't available,
   * keeps the active soundtrack playing smoothly instead of fading into silence.
   */
  public async crossfadeToRoute(route: AppRouteView, fadeDurationSec = 2.4): Promise<void> {
    const token = ++this.transitionToken;
    const cfg: PageAudioTrackConfig = AUDIO_TRACKS[route] || AUDIO_TRACKS.landing;

    // Update route metadata cleanly; skip all music network checks & playback while MUSIC_ENABLED is false
    this.state.currentRoute = route;
    this.state.pendingRoute = null;
    this.state.trackTitle = cfg.title;
    this.state.trackSubtitle = cfg.subtitle;
    if (!MUSIC_ENABLED) {
      this.state.isPlaying = false;
      this.state.hasLocalAudioFile = false;
      this.emit();
      return;
    }
    this.emit();

    const available = await this.checkTrackAvailable(cfg.src);
    if (token !== this.transitionToken) return;
    this.state.hasLocalAudioFile = available;

    if (!available || !cfg.src || this.state.userPaused || !this.state.hasInteracted) {
      this.emit();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.decks) return;
    await this.resumeContextSafe();
    if (token !== this.transitionToken) return;

    const resolvedUrl = new URL(cfg.src, window.location.origin).href;
    const activeDeck = this.decks[this.activeDeckIdx];
    const standbyIdx: 0 | 1 = this.activeDeckIdx === 0 ? 1 : 0;
    const standbyDeck = this.decks[standbyIdx];

    // Already playing this exact track — never reset or restart it!
    if (activeDeck.src === resolvedUrl && !activeDeck.el.paused) {
      this.state.isPlaying = true;
      this.emit();
      return;
    }

    const ready = await this.prepareRouteTrack(route);
    if (!ready || token !== this.transitionToken) {
      // Keep existing deck running rather than dropping into silence!
      this.emit();
      return;
    }

    const targetGain = Math.max(0.08, cfg.baseGain);
    const dur = Math.max(0.8, Math.min(4.0, fadeDurationSec));

    try {
      standbyDeck.el.currentTime = 0;
      await standbyDeck.el.play();
    } catch {
      return;
    }

    if (token !== this.transitionToken) {
      standbyDeck.el.pause();
      return;
    }

    const now = ctx.currentTime;
    // Scale curves by target gain using Web Audio clock (immune to visual frame drops!)
    const inCurve = new Float32Array(CROSSFADE_CURVE_SAMPLES);
    const outCurve = new Float32Array(CROSSFADE_CURVE_SAMPLES);
    const currentActiveGain = activeDeck.gain.gain.value;
    for (let i = 0; i < CROSSFADE_CURVE_SAMPLES; i++) {
      inCurve[i] = FADE_IN_CURVE[i] * targetGain;
      outCurve[i] = FADE_OUT_CURVE[i] * currentActiveGain;
    }

    standbyDeck.gain.gain.cancelScheduledValues(now);
    standbyDeck.gain.gain.setValueAtTime(0.0001, now);
    standbyDeck.gain.gain.setValueCurveAtTime(inCurve, now, dur);

    if (!activeDeck.el.paused && currentActiveGain > 0.001) {
      activeDeck.gain.gain.cancelScheduledValues(now);
      activeDeck.gain.gain.setValueAtTime(currentActiveGain, now);
      activeDeck.gain.gain.setValueCurveAtTime(outCurve, now, dur);
      const outgoing = activeDeck;
      window.setTimeout(() => {
        if (this.decks && this.decks[this.activeDeckIdx] !== outgoing) {
          outgoing.el.pause();
          outgoing.gain.gain.value = 0;
        }
      }, Math.ceil(dur * 1000) + 120);
    }

    this.activeDeckIdx = standbyIdx;
    this.state.isPlaying = true;
    this.emit();
  }

  public async setRoute(route: AppRouteView): Promise<void> {
    if (this.state.currentRoute === route) return;
    await this.crossfadeToRoute(route, 2.2);
  }

  public setPendingRoute(route: AppRouteView | null): void {
    if (this.state.pendingRoute === route) return;
    this.state.pendingRoute = route;
    if (MUSIC_ENABLED && route) {
      void this.prepareRouteTrack(route);
    }
    this.emit();
  }

  public setVolume(nextVolume: number): void {
    const clamped = Math.max(0, Math.min(1, nextVolume));
    this.state.volume = clamped;
    if (clamped > 0 && this.state.isMuted) {
      this.state.isMuted = false;
    }
    savePrefs(this.state.volume, this.state.isMuted);
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.state.isMuted ? 0 : clamped, now, 0.05);
    }
    this.emit();
  }

  public toggleMute(): void {
    this.state.isMuted = !this.state.isMuted;
    savePrefs(this.state.volume, this.state.isMuted);
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.state.isMuted ? 0 : this.state.volume, now, 0.06);
    }
    this.emit();
  }

  // ---------------------------------------------------------------------------
  // Channel-Mixed, Buffer-Backed Cinematic SFX API
  // ---------------------------------------------------------------------------

  public playPortalHover(harmonicHz = 330): void {
    this.playBufferedSfx('hover', 'ui', {
      playbackRate: harmonicHz / 330,
      minIntervalMs: 140,
    });
  }

  public playPhotoSelect(): void {
    this.playBufferedSfx('photoSelect', 'ui', { minIntervalMs: 90 });
  }

  public playPhotoClose(): void {
    this.playBufferedSfx('photoClose', 'ui', { minIntervalMs: 90 });
  }

  public playSoftArrival(rootHz = 293.66): void {
    this.playBufferedSfx('softArrival', 'arrival', {
      playbackRate: rootHz / 293.66,
      minIntervalMs: 400,
      duck: true,
    });
  }

  public playHyperspaceWarp(harmonicHz = 261.63): void {
    this.playBufferedSfx('hyperspaceWarp', 'hyperspace', {
      playbackRate: Math.max(0.8, Math.min(1.3, harmonicHz / 261.63)),
      minIntervalMs: 450,
      duck: true,
    });
  }

  public playReverseWarp(harmonicHz = 293.66): void {
    this.playBufferedSfx('reverseWarp', 'hyperspace', {
      playbackRate: Math.max(0.8, Math.min(1.3, harmonicHz / 293.66)),
      minIntervalMs: 450,
      duck: true,
    });
  }

  public playVaultUnlock(): void {
    this.playBufferedSfx('vaultUnlock', 'portal', { minIntervalMs: 350, duck: true });
  }

  public playVaultArrival(): void {
    this.playBufferedSfx('vaultArrival', 'arrival', { minIntervalMs: 450, duck: true });
  }

  public playExhibitSelect(): void {
    this.playBufferedSfx('exhibitSelect', 'ui', { minIntervalMs: 90 });
  }

  public playChamberShift(): void {
    this.playBufferedSfx('chamberShift', 'ui', { minIntervalMs: 160 });
  }

  public playNeuralPortalActivate(): void {
    this.playBufferedSfx('neuralActivate', 'portal', { minIntervalMs: 350, duck: true });
  }

  public playNeuralCoreInit(): void {
    this.playBufferedSfx('neuralCoreInit', 'arrival', { minIntervalMs: 450, duck: true });
  }

  public playNeuralNodeSelect(pitchIndex = 0): void {
    const ratios = [0.88, 0.96, 1.0, 1.12, 1.25, 1.34];
    this.playBufferedSfx('neuralNodeSelect', 'ui', {
      playbackRate: ratios[Math.abs(pitchIndex) % ratios.length],
      minIntervalMs: 75,
    });
  }

  public playEnergyPulse(): void {
    this.playBufferedSfx('energyPulse', 'portal', { minIntervalMs: 180 });
  }

  public playScannerSweep(): void {
    this.playBufferedSfx('scannerSweep', 'portal', { minIntervalMs: 800, duck: true });
  }

  public playUltronWake(): void {
    this.playBufferedSfx('ultronWake', 'portal', { minIntervalMs: 280 });
  }

  public playUltronPulse(): void {
    this.playBufferedSfx('ultronPulse', 'ui', { minIntervalMs: 120 });
  }

  public playUltronNavigate(): void {
    this.playBufferedSfx('ultronNavigate', 'portal', { minIntervalMs: 320 });
  }

  public playArenaPortalLock(): void {
    this.playBufferedSfx('arenaPortalLock', 'portal', { minIntervalMs: 350 });
  }

  public playArenaArrival(): void {
    this.playBufferedSfx('arenaArrival', 'arrival', { minIntervalMs: 450 });
  }

  public playStationRise(): void {
    this.playBufferedSfx('stationRise', 'ui', { minIntervalMs: 120 });
  }

  public playCommPortalLock(): void {
    this.playBufferedSfx('commPortalLock', 'portal', { minIntervalMs: 350 });
  }

  public playCommArrival(): void {
    this.playBufferedSfx('commArrival', 'arrival', { minIntervalMs: 450 });
  }

  public playSatelliteLock(): void {
    this.playBufferedSfx('satelliteLock', 'ui', { minIntervalMs: 140 });
  }

  public playTransmissionPulse(): void {
    this.playBufferedSfx('transmissionPulse', 'portal', { minIntervalMs: 300 });
  }

  public playTemporalPortalActivate(): void {
    this.playBufferedSfx('temporalPortalActivate', 'portal', { minIntervalMs: 350 });
  }

  public playTemporalArrival(): void {
    this.playBufferedSfx('temporalArrival', 'arrival', { minIntervalMs: 450 });
  }

  public playTemporalChapterShift(chapterIndex = 0): void {
    const rates = [0.92, 1.02, 1.14, 1.26];
    this.playBufferedSfx('temporalChapterShift', 'ui', {
      playbackRate: rates[Math.abs(chapterIndex) % rates.length],
      minIntervalMs: 320,
    });
  }

  public playTemporalMilestoneLock(): void {
    this.playBufferedSfx('temporalMilestoneLock', 'ui', { minIntervalMs: 140 });
  }

  public playTemporalWarpJump(): void {
    this.playBufferedSfx('temporalWarpJump', 'portal', { minIntervalMs: 280 });
  }
}

export const audioEngine = new MultiverseAudioEngine();
