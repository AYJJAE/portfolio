import { AUDIO_TRACKS, type PageAudioTrackConfig } from '../config/audioTracks';
import type { AppRouteView } from '../config/portals';

export interface AudioStateSnapshot {
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  hasInteracted: boolean;
  userPaused: boolean;
  currentRoute: AppRouteView;
  trackTitle: string;
  trackSubtitle: string;
  hasLocalAudioFile: boolean;
}

type Listener = (state: AudioStateSnapshot) => void;

/**
 * Clean global AudioEngine:
 *  - Plays real configured local audio files (if present in `public/audio/`) with smooth fading.
 *  - NEVER synthesizes a competing background soundtrack — your Spotify track owns the music!
 *  - Provides refined cinematic SFX (portal hover, hyperspace warp, soft arrival,
 *    photo select/close, and reverse warp) respecting global volume and mute.
 */
class MultiverseAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private audioElement: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private trackAvailability = new Map<string, boolean>();

  private state: AudioStateSnapshot = {
    isPlaying: false,
    isMuted: false,
    volume: 0.65,
    hasInteracted: false,
    userPaused: false,
    currentRoute: 'landing',
    trackTitle: AUDIO_TRACKS.landing.title,
    trackSubtitle: AUDIO_TRACKS.landing.subtitle,
    hasLocalAudioFile: false,
  };

  private listeners = new Set<Listener>();
  private lastHoverSfxTime = 0;
  private sfxArmed = false;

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

  /** Unlocks Web Audio SFX cleanly on first gesture (plays NO synthetic background music). */
  public armSfxUnlock(): void {
    if (this.sfxArmed || typeof window === 'undefined') return;
    this.sfxArmed = true;

    const unlock = () => {
      this.state.hasInteracted = true;
      this.ensureContext();
      this.emit();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.state.isMuted ? 0 : this.state.volume;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.0001;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.7;
      this.sfxGain.connect(this.masterGain);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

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

  public async startLocalTrackIfPresent(route: AppRouteView = this.state.currentRoute): Promise<boolean> {
    const cfg: PageAudioTrackConfig = AUDIO_TRACKS[route] || AUDIO_TRACKS.landing;
    const fileAvailable = await this.checkTrackAvailable(cfg.src);
    this.state.hasLocalAudioFile = fileAvailable;

    if (!fileAvailable || !cfg.src) {
      this.emit();
      return false;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return false;

    if (!this.audioElement) {
      this.audioElement = new Audio();
      this.audioElement.crossOrigin = 'anonymous';
      this.mediaSource = ctx.createMediaElementSource(this.audioElement);
      this.mediaSource.connect(this.musicGain);
    }

    if (this.audioElement.src !== new URL(cfg.src, window.location.origin).href) {
      this.audioElement.src = cfg.src;
    }
    this.audioElement.loop = cfg.loop;

    try {
      await this.audioElement.play();
      const now = ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(0.0001, now);
      this.musicGain.gain.exponentialRampToValueAtTime(Math.max(0.05, cfg.baseGain), now + 1.2);
      this.state.isPlaying = true;
      this.state.userPaused = false;
      this.emit();
      return true;
    } catch {
      return false;
    }
  }

  public pauseLocalTrack(byUser = false): void {
    if (byUser) this.state.userPaused = true;
    const ctx = this.ctx;
    if (ctx && this.musicGain) {
      const now = ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(Math.max(this.musicGain.gain.value, 0.0001), now);
      this.musicGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    }
    if (this.audioElement) {
      window.setTimeout(() => {
        if (!this.state.isPlaying && this.audioElement) {
          this.audioElement.pause();
        }
      }, 480);
    }
    this.state.isPlaying = false;
    this.emit();
  }

  public setVolume(nextVolume: number): void {
    const clamped = Math.max(0, Math.min(1, nextVolume));
    this.state.volume = clamped;
    if (clamped > 0 && this.state.isMuted) {
      this.state.isMuted = false;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.state.isMuted ? 0 : clamped, now, 0.06);
    }
    this.emit();
  }

  public toggleMute(): void {
    this.state.isMuted = !this.state.isMuted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.state.isMuted ? 0 : this.state.volume, now, 0.08);
    }
    this.emit();
  }

  public async setRoute(route: AppRouteView): Promise<void> {
    if (this.state.currentRoute === route) return;
    this.state.currentRoute = route;
    const cfg = AUDIO_TRACKS[route] || AUDIO_TRACKS.landing;
    this.state.trackTitle = cfg.title;
    this.state.trackSubtitle = cfg.subtitle;
    this.emit();

    // Only play a route's local MP3 if the user actually supplied one in public/audio/
    if (!this.state.userPaused && this.state.hasInteracted) {
      const played = await this.startLocalTrackIfPresent(route);
      if (!played && this.state.isPlaying) {
        this.pauseLocalTrack(false);
      }
    }
  }

  /** Subtle crystalline dimensional resonance on portal hover */
  public playPortalHover(harmonicHz = 330): void {
    if (!this.state.hasInteracted || this.state.isMuted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastHoverSfxTime < 140) return;
    this.lastHoverSfxTime = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(harmonicHz, now);
    osc1.frequency.exponentialRampToValueAtTime(harmonicHz * 1.03, now + 0.32);
    osc2.frequency.setValueAtTime(harmonicHz * 1.5, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1500, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.35);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.42);
    osc2.stop(now + 0.42);
  }

  public playPhotoSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.state.isMuted) return;
    this.state.hasInteracted = true;

    const now = ctx.currentTime;
    [440, 554.37, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.032);
      gain.gain.setValueAtTime(0.0001, now + i * 0.032);
      gain.gain.linearRampToValueAtTime(0.05 / (i * 0.35 + 1), now + i * 0.032 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.032 + 0.55);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + i * 0.032);
      osc.stop(now + i * 0.032 + 0.6);
    });
  }

  public playPhotoClose(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.state.isMuted) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.exponentialRampToValueAtTime(329.63, now + 0.28);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playSoftArrival(rootHz = 293.66): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.state.isMuted) return;

    const now = ctx.currentTime;
    [rootHz, rootHz * 1.25, rootHz * 1.5, rootHz * 1.875].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.05);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.05);
      gain.gain.linearRampToValueAtTime(0.042, now + idx * 0.05 + 0.28);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.05 + 1.8);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 1.85);
    });
  }

  public playHyperspaceWarp(harmonicHz = 261.63): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    this.state.hasInteracted = true;
    this.emit();
    if (this.state.isMuted) return;

    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(48, now);
    sub.frequency.exponentialRampToValueAtTime(145, now + 0.65);
    sub.frequency.exponentialRampToValueAtTime(34, now + 1.85);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.28, now + 0.55);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.98);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 2.02);

    const sweep = ctx.createOscillator();
    const sweepFilter = ctx.createBiquadFilter();
    const sweepGain = ctx.createGain();
    sweep.type = 'triangle';
    sweep.frequency.setValueAtTime(harmonicHz * 0.5, now);
    sweep.frequency.exponentialRampToValueAtTime(harmonicHz * 2.4, now + 1.1);
    sweep.frequency.exponentialRampToValueAtTime(harmonicHz, now + 1.85);
    sweepFilter.type = 'bandpass';
    sweepFilter.frequency.setValueAtTime(220, now);
    sweepFilter.frequency.exponentialRampToValueAtTime(2400, now + 0.98);
    sweepFilter.frequency.exponentialRampToValueAtTime(340, now + 1.88);
    sweepFilter.Q.value = 2.6;
    sweepGain.gain.setValueAtTime(0.0001, now);
    sweepGain.gain.linearRampToValueAtTime(0.14, now + 0.6);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.92);
    sweep.connect(sweepFilter);
    sweepFilter.connect(sweepGain);
    sweepGain.connect(this.sfxGain);
    sweep.start(now);
    sweep.stop(now + 1.98);
  }

  public playReverseWarp(harmonicHz = 293.66): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.state.isMuted) return;
    this.state.hasInteracted = true;

    const now = ctx.currentTime;
    const rev = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    rev.type = 'triangle';
    rev.frequency.setValueAtTime(harmonicHz * 2.4, now);
    rev.frequency.exponentialRampToValueAtTime(harmonicHz * 0.55, now + 1.1);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(260, now + 1.15);
    filter.Q.value = 2.4;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);
    rev.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    rev.start(now);
    rev.stop(now + 1.6);
  }

  /** Mechanical Vault Portal unlock: metallic ratchet clicks + deep titanium impact */
  public playVaultUnlock(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.state.isMuted) return;
    this.state.hasInteracted = true;

    const now = ctx.currentTime;

    // 3 rapid precision metallic ring lock-align clicks
    [0, 0.085, 0.175].forEach((offset, idx) => {
      const click = ctx.createOscillator();
      const gain = ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(1180 + idx * 240, now + offset);
      click.frequency.exponentialRampToValueAtTime(340, now + offset + 0.055);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(0.12, now + offset + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.07);
      click.connect(gain);
      gain.connect(this.sfxGain!);
      click.start(now + offset);
      click.stop(now + offset + 0.08);
    });

    // Deep resonant black-titanium vault door impact
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(92, now + 0.24);
    boom.frequency.exponentialRampToValueAtTime(32, now + 0.95);
    boomGain.gain.setValueAtTime(0.0001, now + 0.24);
    boomGain.gain.linearRampToValueAtTime(0.32, now + 0.27);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
    boom.connect(boomGain);
    boomGain.connect(this.sfxGain);
    boom.start(now + 0.24);
    boom.stop(now + 1.1);
  }

  /** Monumental exhibition hall arrival chord */
  public playVaultArrival(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.state.isMuted) return;

    const now = ctx.currentTime;
    const notes = [110, 164.81, 220, 329.63, 440]; // Noble open-fifth metallic resonance
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = i < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.04);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 1.7);
      gain.gain.setValueAtTime(0.0001, now + i * 0.04);
      gain.gain.linearRampToValueAtTime(0.055 / (i * 0.25 + 1), now + i * 0.04 + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + i * 0.04);
      osc.stop(now + 1.95);
    });
  }

  /** Precision holographic exhibit activation chime */
  public playExhibitSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.state.isMuted) return;
    this.state.hasInteracted = true;

    const now = ctx.currentTime;
    [523.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.028);
      gain.gain.setValueAtTime(0.0001, now + i * 0.028);
      gain.gain.linearRampToValueAtTime(0.055 / (i * 0.4 + 1), now + i * 0.028 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.028 + 0.42);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + i * 0.028);
      osc.stop(now + i * 0.028 + 0.46);
    });
  }

  /** Smooth architectural wing transition sweep */
  public playChamberShift(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.state.isMuted) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.26);
    osc.frequency.exponentialRampToValueAtTime(196, now + 0.55);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.64);
  }

  /** Electrical neural portal lock-on & circuit arc ignition */
  public playNeuralPortalActivate(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.state.isMuted) return;
    this.state.hasInteracted = true;

    const now = ctx.currentTime;
    // Rapid digital circuit charge arpeggio
    [587.33, 880, 1174.66, 1760].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + i * 0.045 + 0.09);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq * 1.8, now + i * 0.045);
      filter.Q.value = 4.2;
      gain.gain.setValueAtTime(0.0001, now + i * 0.045);
      gain.gain.linearRampToValueAtTime(0.068 / (i * 0.2 + 1), now + i * 0.045 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.045 + 0.16);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.18);
    });

    // Deep resonant digital sub-lock
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now + 0.16);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.72);
    subGain.gain.setValueAtTime(0.0001, now + 0.16);
    subGain.gain.linearRampToValueAtTime(0.24, now + 0.2);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now + 0.16);
    sub.stop(now + 0.82);
  }

  /** Neural core initialization harmonic pulse on Nexus arrival */
  public playNeuralCoreInit(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.state.isMuted) return;

    const now = ctx.currentTime;
    const chord = [146.83, 220, 329.63, 440, 659.25];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = i < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * 0.96, now + i * 0.035);
      osc.frequency.exponentialRampToValueAtTime(freq, now + i * 0.035 + 0.25);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(620, now + 1.5);
      gain.gain.setValueAtTime(0.0001, now + i * 0.035);
      gain.gain.linearRampToValueAtTime(0.05 / (i * 0.28 + 1), now + i * 0.035 + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + i * 0.035);
      osc.stop(now + 1.65);
    });
  }

  /** Crisp synapse node selection chime */
  public playNeuralNodeSelect(pitchIndex = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.state.isMuted) return;
    this.state.hasInteracted = true;

    const now = ctx.currentTime;
    const scale = [440, 493.88, 587.33, 659.25, 783.99, 880];
    const base = scale[Math.abs(pitchIndex) % scale.length];

    [base, base * 1.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.025);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.02, now + idx * 0.025 + 0.24);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.025);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.068 : 0.034, now + idx * 0.025 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.025 + 0.34);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + idx * 0.025);
      osc.stop(now + idx * 0.025 + 0.38);
    });
  }

  /** Electrical energy surge travelling from neural core to linked nodes */
  public playEnergyPulse(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.state.isMuted) return;
    this.state.hasInteracted = true;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.28);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.52);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(3200, now + 0.28);
    filter.frequency.exponentialRampToValueAtTime(900, now + 0.52);
    filter.Q.value = 3.5;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  /** Holographic Skill Scanner wave sweep across the neural network */
  public playScannerSweep(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.state.isMuted) return;
    this.state.hasInteracted = true;

    const now = ctx.currentTime;
    const carrier = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    carrier.type = 'triangle';
    harmonic.type = 'sine';
    carrier.frequency.setValueAtTime(180, now);
    carrier.frequency.exponentialRampToValueAtTime(760, now + 0.9);
    carrier.frequency.exponentialRampToValueAtTime(293.66, now + 1.8);

    harmonic.frequency.setValueAtTime(360, now);
    harmonic.frequency.exponentialRampToValueAtTime(1520, now + 0.9);
    harmonic.frequency.exponentialRampToValueAtTime(587.33, now + 1.8);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(2800, now + 0.92);
    filter.frequency.exponentialRampToValueAtTime(520, now + 1.85);
    filter.Q.value = 3.0;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);

    carrier.connect(filter);
    harmonic.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    carrier.start(now);
    harmonic.start(now);
    carrier.stop(now + 1.95);
    harmonic.stop(now + 1.95);
  }
}

export const audioEngine = new MultiverseAudioEngine();
