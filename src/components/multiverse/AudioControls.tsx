import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Play, Pause, Repeat, ChevronDown, ChevronUp } from 'lucide-react';
import { audioEngine, type AudioStateSnapshot } from '../../audio/AudioEngine';
import { AUDIO_TRACKS, MUSIC_ENABLED } from '../../config/audioTracks';

interface SpotifyPlaybackUpdateEvent {
  data: {
    isPaused: boolean;
    position: number;
    duration: number;
  };
}

interface SpotifyEmbedController {
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  loadUri: (uri: string) => void;
  addListener: (event: string, cb: (e: SpotifyPlaybackUpdateEvent) => void) => void;
  destroy?: () => void;
}

interface SpotifyIFrameAPI {
  createController: (
    element: HTMLElement,
    options: { uri: string; width: string | number; height: number; theme?: string },
    callback: (controller: SpotifyEmbedController) => void
  ) => void;
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyIFrameAPI) => void;
    __SPOTIFY_IFRAME_API__?: SpotifyIFrameAPI;
  }
}

/**
 * Persistent Global Audio & Spotify Controller:
 *  - Mounted ONCE for the entire application lifecycle (independent of page transitions).
 *  - Eliminates stutter caused by repeated touch/pointer `play()` calls and duplicate timers.
 *  - Never reloads the active Spotify track when re-rendering or navigating within the same song.
 *  - Cleanly handles mobile backgrounding / visibility changes without overlapping playback.
 *  - Respects 44px minimum touch targets on smartphones and tablets.
 */
export const AudioControls: React.FC = () => {
  // Keep SFX one-shot unlock armed while music player & Spotify IFrame are disabled
  useEffect(() => {
    audioEngine.armSfxUnlock();
  }, []);

  // When background music is temporarily disabled, mount ZERO Spotify iframes, scripts,
  // timers, or visible music UI so disabled music consumes zero CPU, memory, or network.
  if (!MUSIC_ENABLED) {
    return null;
  }

  return <AudioControlsInner />;
};

const AudioControlsInner: React.FC = () => {
  const [snap, setSnap] = useState<AudioStateSnapshot>(() => audioEngine.getState());
  const [spotifyPlaying, setSpotifyPlaying] = useState(false);
  const [spotifyReady, setSpotifyReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const spotifyMountRef = useRef<HTMLDivElement | null>(null);
  const spotifyCtrlRef = useRef<SpotifyEmbedController | null>(null);
  const loadedTrackIdRef = useRef<string | null>(null);
  const userPausedSpotifyRef = useRef(false);
  const spotifyPlayingRef = useRef(false);
  const pendingAutoPlayRef = useRef(false);
  const lastLoopSeekMsRef = useRef(0);
  const resumeTimerRef = useRef<number | null>(null);

  // Resolve the active Spotify track (never switches during idle re-renders)
  const routeTrack = AUDIO_TRACKS[snap.currentRoute] || AUDIO_TRACKS.landing;
  const activeSpotifyTrack = routeTrack.spotifyTrackId ? routeTrack : AUDIO_TRACKS.landing;
  const desiredTrackId = activeSpotifyTrack.spotifyTrackId || '6pWgRkpqVfxnj3WuIcJ7WP';

  useEffect(() => {
    audioEngine.armSfxUnlock();
    return audioEngine.subscribe(setSnap);
  }, []);

  // Mount ONE persistent Spotify IFrame controller for the entire app lifetime
  useEffect(() => {
    let cancelled = false;
    let firstGestureUnlocked = false;

    const mountController = (api: SpotifyIFrameAPI) => {
      if (cancelled || !spotifyMountRef.current || spotifyCtrlRef.current) return;
      const initialId = loadedTrackIdRef.current || desiredTrackId;
      loadedTrackIdRef.current = initialId;

      const isCompact = window.innerWidth < 768;
      api.createController(
        spotifyMountRef.current,
        {
          uri: `spotify:track:${initialId}`,
          width: '100%',
          height: isCompact ? 80 : 152,
          theme: '0',
        },
        (controller) => {
          if (cancelled) {
            controller.destroy?.();
            return;
          }
          spotifyCtrlRef.current = controller;
          setSpotifyReady(true);

          const iframe = spotifyMountRef.current?.querySelector('iframe');
          if (iframe && !iframe.getAttribute('allow')?.includes('autoplay')) {
            iframe.setAttribute(
              'allow',
              'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture'
            );
          }

          controller.addListener('playback_update', (e) => {
            if (cancelled) return;
            const { isPaused, position, duration } = e.data;
            const wasPaused = !spotifyPlayingRef.current;
            spotifyPlayingRef.current = !isPaused;
            setSpotifyPlaying(!isPaused);

            // Auto-collapse drawer on mobile the instant playback begins so UI stays clear
            if (wasPaused && !isPaused && window.innerWidth < 768) {
              setDrawerOpen(false);
            }

            // Clean seamless loop ONLY while foregrounded and not user-paused
            if (!document.hidden && duration > 0 && !userPausedSpotifyRef.current && !isPaused) {
              const nearEnd = position >= duration - 650;
              const now = performance.now();
              if (nearEnd && now - lastLoopSeekMsRef.current > 2000) {
                lastLoopSeekMsRef.current = now;
                controller.seek(0);
                controller.play();
              }
            }
          });

          controller.addListener('ready', () => {
            if (cancelled) return;
            if (pendingAutoPlayRef.current && !userPausedSpotifyRef.current && !spotifyPlayingRef.current) {
              pendingAutoPlayRef.current = false;
              controller.play();
            }
          });
        }
      );
    };

    // STRICTLY ONE-SHOT first-gesture unlock (never fires repeatedly on subsequent taps/scrolls!)
    const onSingleUnlockGesture = () => {
      if (firstGestureUnlocked) return;
      firstGestureUnlocked = true;
      window.removeEventListener('pointerdown', onSingleUnlockGesture, true);
      window.removeEventListener('keydown', onSingleUnlockGesture, true);

      if (userPausedSpotifyRef.current || spotifyPlayingRef.current) return;
      if (spotifyCtrlRef.current) {
        spotifyCtrlRef.current.play();
      } else {
        pendingAutoPlayRef.current = true;
      }
    };

    window.addEventListener('pointerdown', onSingleUnlockGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onSingleUnlockGesture, { capture: true, passive: true });

    // Handle mobile backgrounding & foreground return without restarting duplicate streams
    const onVisibilityChange = () => {
      if (!document.hidden && !userPausedSpotifyRef.current && spotifyPlayingRef.current) {
        // Already playing; do nothing to avoid interrupting audio!
        return;
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (window.__SPOTIFY_IFRAME_API__) {
      mountController(window.__SPOTIFY_IFRAME_API__);
    } else {
      const prevCallback = window.onSpotifyIframeApiReady;
      window.onSpotifyIframeApiReady = (api) => {
        window.__SPOTIFY_IFRAME_API__ = api;
        prevCallback?.(api);
        mountController(api);
      };

      if (!document.querySelector('script[src="https://open.spotify.com/embed/iframe-api/v1"]')) {
        const script = document.createElement('script');
        script.src = 'https://open.spotify.com/embed/iframe-api/v1';
        script.async = true;
        document.body.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
      window.removeEventListener('pointerdown', onSingleUnlockGesture, true);
      window.removeEventListener('keydown', onSingleUnlockGesture, true);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      spotifyCtrlRef.current?.destroy?.();
      spotifyCtrlRef.current = null;
    };
    // Strictly mount once for the entire app lifetime
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Clean single-shot track switch ONLY when desiredTrackId genuinely changes across pages
  useEffect(() => {
    const controller = spotifyCtrlRef.current;
    if (!controller || !spotifyReady) return;
    if (loadedTrackIdRef.current === desiredTrackId) return;

    const shouldResume = !userPausedSpotifyRef.current && (spotifyPlayingRef.current || snap.hasInteracted);
    loadedTrackIdRef.current = desiredTrackId;

    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }

    controller.loadUri(`spotify:track:${desiredTrackId}`);

    if (shouldResume) {
      // Single clean play call after URI handoff — eliminates double-play stutter!
      resumeTimerRef.current = window.setTimeout(() => {
        resumeTimerRef.current = null;
        if (!userPausedSpotifyRef.current && !spotifyPlayingRef.current && loadedTrackIdRef.current === desiredTrackId) {
          controller.play();
        }
      }, 260);
    }
  }, [desiredTrackId, spotifyReady, snap.hasInteracted]);

  const handlePlayToggle = () => {
    if (!spotifyCtrlRef.current) {
      setDrawerOpen(true);
      return;
    }

    if (spotifyPlaying) {
      userPausedSpotifyRef.current = true;
      spotifyCtrlRef.current.pause();
    } else {
      userPausedSpotifyRef.current = false;
      spotifyCtrlRef.current.play();
      // If mobile Safari/Chrome requires a direct tap inside the Spotify iframe to unlock,
      // gently open the mini-bar after 550ms ONLY if playback did not start.
      if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = window.setTimeout(() => {
        resumeTimerRef.current = null;
        if (!spotifyPlayingRef.current && !userPausedSpotifyRef.current) {
          setDrawerOpen(true);
        }
      }, 550);
    }
  };

  return (
    <>
      <div
        className={`mv-spotify-drawer ${drawerOpen ? '' : 'is-collapsed'}`}
        aria-hidden={!drawerOpen}
      >
        <div className="mv-spotify-drawer-head">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <Repeat size={11} color="#86efac" />
            <span>{activeSpotifyTrack.title} · Loop On</span>
          </span>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Minimize Spotify player"
            style={{
              background: 'none',
              border: 'none',
              color: '#cbd5e1',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              minWidth: '36px',
              minHeight: '36px',
              padding: '4px',
            }}
          >
            <ChevronDown size={15} />
          </button>
        </div>
        <div ref={spotifyMountRef} />
      </div>

      <aside className="mv-audio-bar" aria-label="Global soundtrack and sound effects controls">
        <button
          type="button"
          className="mv-audio-btn"
          onClick={handlePlayToggle}
          aria-label={
            spotifyPlaying ? `Pause ${activeSpotifyTrack.title}` : `Play ${activeSpotifyTrack.title}`
          }
          title={spotifyPlaying ? 'Pause Soundtrack' : 'Play Soundtrack (Loop)'}
        >
          {spotifyPlaying ? <Pause size={14} /> : <Play size={14} />}
        </button>

        <div
          className={`mv-audio-bars ${spotifyPlaying ? 'is-playing' : ''}`}
          aria-hidden="true"
        >
          <span />
          <span />
          <span />
        </div>

        <div className="mv-audio-meta">
          <span className="mv-audio-title">{activeSpotifyTrack.title}</span>
          <span className="mv-audio-state">
            {spotifyPlaying
              ? 'Looping · Spotify'
              : spotifyReady
                ? activeSpotifyTrack.subtitle
                : 'Loading Spotify...'}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={snap.isMuted ? 0 : snap.volume}
          onChange={(e) => audioEngine.setVolume(parseFloat(e.target.value))}
          className="mv-audio-slider"
          aria-label="Sound effects volume"
          title="Adjust SFX & Audio Volume"
        />

        <button
          type="button"
          className="mv-audio-loop-pill"
          onClick={() => setDrawerOpen((o) => !o)}
          aria-expanded={drawerOpen}
          title={`Show or hide Spotify player (${activeSpotifyTrack.title})`}
        >
          <Repeat size={11} />
          <span>Spotify</span>
          {drawerOpen ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
        </button>

        <button
          type="button"
          className="mv-audio-btn"
          onClick={() => audioEngine.toggleMute()}
          aria-label={snap.isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
          title={snap.isMuted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
        >
          {snap.isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
        </button>
      </aside>
    </>
  );
};
