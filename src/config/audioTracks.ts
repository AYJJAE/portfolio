import type { AppRouteView } from './portals';

/**
 * Master toggle for background music & Spotify soundtrack playback.
 * Set to `false` to disable all music playback, autoplay triggers, Spotify iframe loading,
 * and audio preloading with zero CPU/memory/network overhead while keeping all soundtrack
 * configurations preserved for instant re-enabling later.
 */
export const MUSIC_ENABLED = false;

export interface PageAudioTrackConfig {
  id: AppRouteView;
  title: string;
  subtitle: string;
  /**
   * Drop your authorized local audio files into `public/audio/` to override the
   * built-in procedural score with full Web Audio crossfade & volume control.
   */
  src: string | null;
  /** Optional official Spotify track ID for embedded Spotify IFrame playback + auto-loop */
  spotifyTrackId?: string;
  spotifyUrl?: string;
  loop: boolean;
  baseGain: number;
}

export const AUDIO_TRACKS: Record<AppRouteView, PageAudioTrackConfig> = {
  landing: {
    id: 'landing',
    title: 'Cornfield Chase',
    subtitle: 'Hans Zimmer · Interstellar',
    src: '/audio/cornfield-chase.mp3',
    spotifyTrackId: '6pWgRkpqVfxnj3WuIcJ7WP',
    spotifyUrl: 'https://open.spotify.com/track/6pWgRkpqVfxnj3WuIcJ7WP',
    loop: true,
    baseGain: 0.55,
  },
  about: {
    id: 'about',
    title: 'Die For You',
    subtitle: 'About Me · Spotify',
    src: '/audio/about-theme.mp3',
    spotifyTrackId: '0EIiEUREYnDRHbWKP55o4F',
    spotifyUrl: 'https://open.spotify.com/track/0EIiEUREYnDRHbWKP55o4F',
    loop: true,
    baseGain: 0.52,
  },
  achievements: {
    id: 'achievements',
    title: 'Like That',
    subtitle: 'Legacy Vault · Spotify',
    src: '/audio/achievements-theme.mp3',
    spotifyTrackId: '2tudvzsrR56uom6smgOcSf',
    spotifyUrl: 'https://open.spotify.com/track/2tudvzsrR56uom6smgOcSf',
    loop: true,
    baseGain: 0.54,
  },
  skills: {
    id: 'skills',
    title: 'If The Sun Burns Out Tonight',
    subtitle: 'Neural Nexus · Spotify',
    src: '/audio/skills-theme.mp3',
    spotifyTrackId: '6XZ5emkGiXmX3T77PhIKam',
    spotifyUrl: 'https://open.spotify.com/track/6XZ5emkGiXmX3T77PhIKam',
    loop: true,
    baseGain: 0.54,
  },
  journey: {
    id: 'journey',
    title: 'The Temporal Continuum',
    subtitle: 'Fourth-Dimensional Timeline (Reserved)',
    src: null,
    loop: true,
    baseGain: 0.5,
  },
  competitions: {
    id: 'competitions',
    title: 'The Arena',
    subtitle: 'Championship Score (Reserved)',
    src: null,
    loop: true,
    baseGain: 0.52,
  },
  contact: {
    id: 'contact',
    title: 'The Communication Array',
    subtitle: 'Deep-Space Observatory (Reserved)',
    src: null,
    loop: true,
    baseGain: 0.46,
  },
  portfolio: {
    id: 'portfolio',
    title: 'Orbital Focus',
    subtitle: 'Professional Site Score',
    src: '/audio/portfolio-theme.mp3',
    loop: true,
    baseGain: 0.44,
  },
  informal: {
    id: 'informal',
    title: 'Midnight Console',
    subtitle: 'Informal Score',
    src: '/audio/informal-theme.mp3',
    loop: true,
    baseGain: 0.48,
  },
  playground: {
    id: 'playground',
    title: 'Quantum Sandbox',
    subtitle: 'Playground Score (Future)',
    src: '/audio/playground-theme.mp3',
    loop: true,
    baseGain: 0.5,
  },
};

export const PORTAL_SFX_CONFIG = {
  hoverSrc: null as string | null,
  warpSrc: '/audio/portal-warp.mp3' as string | null,
};
