import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Play, Pause, Repeat, ChevronDown, ChevronUp } from 'lucide-react';
import { audioEngine, type AudioStateSnapshot } from '../../audio/AudioEngine';
import { AUDIO_TRACKS } from '../../config/audioTracks';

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

export const AudioControls: React.FC = () => {
  const [snap, setSnap] = useState<AudioStateSnapshot>(() => audioEngine.getState());
  const [spotifyPlaying, setSpotifyPlaying] = useState(false);
  const [spotifyReady, setSpotifyReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const spotifyMountRef = useRef<HTMLDivElement | null>(null);
  const spotifyCtrlRef = useRef<SpotifyEmbedController | null>(null);
  const loadedTrackIdRef = useRef<string | null>(null);
  const userPausedSpotifyRef = useRef(false);
  const spotifyPlayingRef = useRef(false);
  const lastLoopSeekMsRef = useRef(0);

  // Resolve active Spotify track for the current page (falls back to Landing track if route has no custom Spotify ID)
  const routeTrack = AUDIO_TRACKS[snap.currentRoute] || AUDIO_TRACKS.landing;
  const activeSpotifyTrack = routeTrack.spotifyTrackId ? routeTrack : AUDIO_TRACKS.landing;
  const desiredTrackId = activeSpotifyTrack.spotifyTrackId || '6pWgRkpqVfxnj3WuIcJ7WP';

  useEffect(() => {
    audioEngine.armSfxUnlock();
    return audioEngine.subscribe(setSnap);
  }, []);

  // Initialize a single persistent Spotify IFrame controller (preserving autoplay activation across pages!)
  useEffect(() => {
    let cancelled = false;

    const tryAutoplaySpotify = () => {
      if (cancelled || userPausedSpotifyRef.current || spotifyPlayingRef.current) return;
      spotifyCtrlRef.current?.play();
    };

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
            const { isPaused, position, duration } = e.data;
            const wasPaused = !spotifyPlayingRef.current;
            spotifyPlayingRef.current = !isPaused;
            setSpotifyPlaying(!isPaused);

            // Auto-collapse drawer on mobile the instant playback starts so screen stays unobstructed
            if (wasPaused && !isPaused && window.innerWidth < 768) {
              setDrawerOpen(false);
            }

            // Auto-loop active Spotify track seamlessly
            if (duration > 0 && !userPausedSpotifyRef.current) {
              const nearEnd = position >= duration - 750;
              const now = performance.now();
              if (nearEnd && now - lastLoopSeekMsRef.current > 1500) {
                lastLoopSeekMsRef.current = now;
                controller.seek(0);
                controller.play();
              }
            }
          });

          controller.addListener('ready', () => {
            tryAutoplaySpotify();
          });
          window.setTimeout(tryAutoplaySpotify, 250);
        }
      );
    };

    const onFirstGesture = () => {
      if (userPausedSpotifyRef.current || spotifyPlayingRef.current) return;
      tryAutoplaySpotify();
      window.setTimeout(() => {
        if (spotifyPlayingRef.current) {
          window.removeEventListener('pointerdown', onFirstGesture);
          window.removeEventListener('keydown', onFirstGesture);
          window.removeEventListener('wheel', onFirstGesture);
          window.removeEventListener('touchstart', onFirstGesture);
        }
      }, 350);
    };

    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
    window.addEventListener('wheel', onFirstGesture, { passive: true });
    window.addEventListener('touchstart', onFirstGesture, { passive: true });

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
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
      window.removeEventListener('wheel', onFirstGesture);
      window.removeEventListener('touchstart', onFirstGesture);
      spotifyCtrlRef.current?.destroy?.();
      spotifyCtrlRef.current = null;
    };
    // Mount Spotify controller once for the lifetime of the app
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Seamlessly switch Spotify track & auto-play when navigating between Landing <-> About Me
  useEffect(() => {
    const controller = spotifyCtrlRef.current;
    if (!controller || !spotifyReady) return;
    if (loadedTrackIdRef.current === desiredTrackId) return;

    loadedTrackIdRef.current = desiredTrackId;
    controller.loadUri(`spotify:track:${desiredTrackId}`);
    if (!userPausedSpotifyRef.current) {
      // Trigger play smoothly after URI load (with secondary check for seamless mobile transitions)
      window.setTimeout(() => {
        if (!userPausedSpotifyRef.current) controller.play();
      }, 160);
      window.setTimeout(() => {
        if (!userPausedSpotifyRef.current && !spotifyPlayingRef.current) controller.play();
      }, 480);
    }
  }, [desiredTrackId, spotifyReady]);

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
      window.setTimeout(() => {
        if (!spotifyPlayingRef.current && !userPausedSpotifyRef.current) {
          setDrawerOpen(true);
        }
      }, 450);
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
              padding: '2px',
            }}
          >
            <ChevronDown size={14} />
          </button>
        </div>
        <div ref={spotifyMountRef} />
      </div>

      <aside className="mv-audio-bar" aria-label="Spotify soundtrack controls">
        <button
          type="button"
          className="mv-audio-btn"
          onClick={handlePlayToggle}
          aria-label={spotifyPlaying ? `Pause ${activeSpotifyTrack.title}` : `Play ${activeSpotifyTrack.title}`}
          title={spotifyPlaying ? 'Pause Soundtrack' : 'Play Soundtrack (Loop)'}
        >
          {spotifyPlaying ? <Pause size={13} /> : <Play size={13} />}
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
                ? `${activeSpotifyTrack.subtitle}`
                : 'Loading Spotify...'}
          </span>
        </div>

        <button
          type="button"
          className="mv-audio-loop-pill"
          onClick={() => setDrawerOpen((o) => !o)}
          aria-expanded={drawerOpen}
          title={`Show or hide Spotify player (${activeSpotifyTrack.title})`}
        >
          <Repeat size={10} />
          <span>Spotify</span>
          {drawerOpen ? <ChevronDown size={10} /> : <ChevronUp size={10} />}
        </button>

        <button
          type="button"
          className="mv-audio-btn"
          onClick={() => audioEngine.toggleMute()}
          aria-label={snap.isMuted ? 'Unmute portal SFX' : 'Mute portal SFX'}
          title={snap.isMuted ? 'Unmute Portal SFX' : 'Mute Portal SFX'}
        >
          {snap.isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </button>
      </aside>
    </>
  );
};
