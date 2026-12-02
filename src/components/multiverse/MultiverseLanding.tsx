import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Compass, ExternalLink, Sparkles } from 'lucide-react';
import { MULTIVERSE_PORTALS, type PortalDefinition } from '../../config/portals';
import { portfolioData } from '../../config/portfolio';
import {
  UniverseEngine,
  isWebGLAvailable,
  type ProjectedPortal,
} from '../../three/UniverseEngine';
import { isTargetInsideInteractiveOrScrollable } from '../../three/gpuQuality';
import { transitionController } from '../../controllers/PortalTransitionController';
import { audioEngine } from '../../audio/AudioEngine';
import { LandingHero } from './LandingHero';
import './MultiverseLanding.css';

interface MultiverseLandingProps {
  reducedMotion: boolean;
  initialStopIndex?: number;
  onStopIndexChange?: (index: number) => void;
  onPreloadDestination: (portal: PortalDefinition) => void;
  onPortalDestinationReady: (portal: PortalDefinition) => void;
  onFallbackNavigate: (portal: PortalDefinition) => void;
  onOpenProfessionalSite: () => void;
}

const TOTAL_PORTALS = MULTIVERSE_PORTALS.length; // 10 portals (stops 1..10), stop 0 = Origin Hero

export const MultiverseLanding: React.FC<MultiverseLandingProps> = ({
  reducedMotion,
  initialStopIndex = 0,
  onStopIndexChange,
  onPreloadDestination,
  onPortalDestinationReady,
  onFallbackNavigate,
  onOpenProfessionalSite,
}) => {
  const [webglSupported] = useState<boolean>(() => isWebGLAvailable());
  const use3D = webglSupported && !reducedMotion;

  // Imperative DOM refs updated inside UniverseEngine's single 120Hz RAF loop
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<UniverseEngine | null>(null);
  const heroLayerRef = useRef<HTMLElement | null>(null);
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const bannerKickerRef = useRef<HTMLDivElement | null>(null);
  const bannerHintRef = useRef<HTMLDivElement | null>(null);
  const wayfinderRef = useRef<HTMLElement | null>(null);
  const anchorRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Discrete one-by-one stop state: 0 = Origin Hero, 1..10 = Portals 01..10
  const clampedInitial = Math.max(0, Math.min(TOTAL_PORTALS, initialStopIndex));
  const [stopIndex, setStopIndex] = useState(clampedInitial);
  const stopIndexRef = useRef(clampedInitial);
  const [loopCycle, setLoopCycle] = useState(1);
  const loopCycleRef = useRef(1);
  const [hoveredPortal, setHoveredPortal] = useState<PortalDefinition | null>(null);
  const [isWarping, setIsWarping] = useState(false);
  const [warpingDestination, setWarpingDestination] = useState<string | null>(null);
  const [futureNotice, setFutureNotice] = useState<string | null>(null);

  // Gesture / step locks preventing multi-stop skipping on fast wheel/trackpad/touch flings
  const isWarpingRef = useRef(false);
  const isLoopFoldingRef = useRef(false);
  const stepCooldownUntilRef = useRef(0);
  const wheelAccumRef = useRef(0);
  const lastWheelTsRef = useRef(0);
  const futureTimerRef = useRef<number | null>(null);
  const loopWrapTimerRef = useRef<number | null>(null);

  const onPreloadRef = useRef(onPreloadDestination);
  const onReadyRef = useRef(onPortalDestinationReady);
  const onFallbackRef = useRef(onFallbackNavigate);
  const onStopChangeRef = useRef(onStopIndexChange);

  useEffect(() => {
    onPreloadRef.current = onPreloadDestination;
    onReadyRef.current = onPortalDestinationReady;
    onFallbackRef.current = onFallbackNavigate;
    onStopChangeRef.current = onStopIndexChange;
  }, [onPreloadDestination, onPortalDestinationReady, onFallbackNavigate, onStopIndexChange]);

  const showFutureNotice = useCallback((portal: PortalDefinition) => {
    audioEngine.playPortalHover(portal.harmonicHz);
    setFutureNotice(
      `${portal.label} Gateway — Dimension calibrating for Phase II. Route reserved.`
    );
    if (futureTimerRef.current) window.clearTimeout(futureTimerRef.current);
    futureTimerRef.current = window.setTimeout(() => {
      setFutureNotice(null);
    }, 3600);
  }, []);

  // Trigger 120Hz deterministic 3D portal warp via centralized PortalTransitionController
  const enterPortal = useCallback(
    (portal: PortalDefinition) => {
      if (isWarpingRef.current || transitionController.isTransitioning()) return;

      if (portal.status === 'future') {
        showFutureNotice(portal);
        return;
      }

      if (!use3D || !engineRef.current) {
        onFallbackRef.current(portal);
        return;
      }

      const tid = transitionController.begin({
        targetView: portal.targetView,
        label: portal.label,
        preload: () => onPreloadRef.current(portal),
        activationSfx: () => {
          if (portal.targetView === 'achievements') {
            audioEngine.playVaultUnlock();
          } else if (portal.targetView === 'skills') {
            audioEngine.playNeuralPortalActivate();
          } else if (portal.targetView === 'journey') {
            audioEngine.playTemporalPortalActivate();
          } else if (portal.targetView === 'competitions') {
            audioEngine.playArenaPortalLock();
          } else if (portal.targetView === 'contact') {
            audioEngine.playCommPortalLock();
          }
        },
        warpSfx: () => audioEngine.playHyperspaceWarp(portal.harmonicHz),
      });
      if (tid === null) return;

      const started = engineRef.current.triggerPortalHyperspace(
        portal.id,
        () => {
          transitionController.commitMidpoint(tid, portal.targetView, () => {
            onReadyRef.current(portal);
          });
        },
        () => {
          transitionController.finish(tid);
          isWarpingRef.current = false;
          setIsWarping(false);
          setWarpingDestination(null);
        }
      );

      if (started) {
        isWarpingRef.current = true;
        setIsWarping(true);
        setWarpingDestination(portal.label);
      } else {
        transitionController.finish(tid);
      }
    },
    [showFutureNotice, use3D]
  );

  const enterPortalRef = useRef(enterPortal);
  useEffect(() => {
    enterPortalRef.current = enterPortal;
  }, [enterPortal]);

  // Navigate cleanly to an exact discrete stop (0 = Origin, 1..10 = Portals 01..10)
  const goToStop = useCallback((nextIndex: number) => {
    if (isWarpingRef.current || isLoopFoldingRef.current) return;

    // Seamless infinite cosmic loop when stepping past the last portal (10 -> Infinity Fold -> 0)
    if (nextIndex > TOTAL_PORTALS) {
      isLoopFoldingRef.current = true;
      engineRef.current?.setScrollProgress(1.0);
      audioEngine.playPortalHover(440);

      if (bannerKickerRef.current) {
        bannerKickerRef.current.textContent = 'SPACE-TIME FOLD · LOOPING TO ORIGIN';
      }
      if (bannerHintRef.current) {
        bannerHintRef.current.textContent = 'Folding back to the beginning of the multiverse...';
      }

      if (loopWrapTimerRef.current) window.clearTimeout(loopWrapTimerRef.current);
      loopWrapTimerRef.current = window.setTimeout(() => {
        engineRef.current?.wrapToOrigin();
        stopIndexRef.current = 0;
        setStopIndex(0);
        loopCycleRef.current += 1;
        setLoopCycle(loopCycleRef.current);
        stepCooldownUntilRef.current = performance.now() + 520;
        isLoopFoldingRef.current = false;
      }, 640);
      return;
    }

    const clamped = Math.max(0, Math.min(TOTAL_PORTALS, nextIndex));
    stopIndexRef.current = clamped;
    setStopIndex(clamped);
    onStopChangeRef.current?.(clamped);

    const targetProgress =
      clamped === 0 ? 0 : MULTIVERSE_PORTALS[clamped - 1].scrollStop;
    engineRef.current?.setScrollProgress(targetProgress);
  }, []);

  const stepByOne = useCallback(
    (direction: 1 | -1) => {
      if (isWarpingRef.current || isLoopFoldingRef.current) return;
      const now = performance.now();
      if (now < stepCooldownUntilRef.current) return;

      const next = stopIndexRef.current + direction;
      if (next < 0) return;

      stepCooldownUntilRef.current = now + 680;
      wheelAccumRef.current = 0;
      goToStop(next);
    },
    [goToStop]
  );

  const stepByOneRef = useRef(stepByOne);
  useEffect(() => {
    stepByOneRef.current = stepByOne;
  }, [stepByOne]);

  // "Enter the Universe" ALWAYS lands precisely on Gate 01 — About Me (stop 1)
  const handleEnterUniverse = useCallback(() => {
    stepCooldownUntilRef.current = performance.now() + 500;
    goToStop(1);
  }, [goToStop]);

  const handleQuickPortalWarp = useCallback((portalId: string) => {
    const target = MULTIVERSE_PORTALS.find((p) => p.id === portalId);
    if (target) {
      enterPortalRef.current(target);
    }
  }, []);

  const handleProfessionalLinkClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
      }
      e.preventDefault();
      onOpenProfessionalSite();
    },
    [onOpenProfessionalSite]
  );

  // Initialize UniverseEngine ONCE per WebGL session
  useEffect(() => {
    if (!use3D) return;
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new UniverseEngine(host, {
      onPortalHoverChange: (portal) => {
        setHoveredPortal((prev) => (prev?.id === portal?.id ? prev : portal));
        if (portal) {
          audioEngine.playPortalHover(portal.harmonicHz);
        }
      },
      onPortalClick: (portal) => {
        enterPortalRef.current(portal);
      },
      onFrame: (scrollCurrent: number, projected: ProjectedPortal[]) => {
        // 1. GPU-only Hero dissolution cleanly between stop 0 (0.0) and stop 1 (0.091)
        const heroEl = heroLayerRef.current;
        if (heroEl) {
          const fade = Math.min(1, scrollCurrent / 0.072);
          const opacity = Math.max(0, 1 - fade * 1.15);
          if (opacity <= 0.008 || isWarpingRef.current) {
            if (heroEl.style.visibility !== 'hidden') {
              heroEl.style.visibility = 'hidden';
              heroEl.style.opacity = '0';
              heroEl.style.pointerEvents = 'none';
            }
          } else {
            if (heroEl.style.visibility !== 'visible') {
              heroEl.style.visibility = 'visible';
            }
            const scale = 1 + fade * 0.09;
            const translateY = -fade * 36;
            heroEl.style.opacity = opacity.toFixed(3);
            heroEl.style.transform = `translate3d(0, ${translateY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
            heroEl.style.pointerEvents = fade > 0.55 ? 'none' : 'auto';
          }
        }

        // 2. Corridor banner visibility & sector readout
        const inSpace = stopIndexRef.current > 0 && !isWarpingRef.current;
        const bannerEl = bannerRef.current;
        if (bannerEl) {
          bannerEl.style.opacity = inSpace ? '1' : '0';
          bannerEl.style.transform = `translate3d(-50%, ${inSpace ? '0px' : '-12px'}, 0)`;
        }

        if (wayfinderRef.current) {
          wayfinderRef.current.style.opacity = isWarpingRef.current
            ? '0'
            : stopIndexRef.current > 0
              ? '1'
              : '0.52';
        }

        // 3. Render ONLY the active focused portal's typography strictly underneath its 3D bottom rim
        //    (uses visualViewport height so iOS Safari navigation bars never clip text!)
        const width = window.visualViewport?.width || window.innerWidth;
        const height = window.visualViewport?.height || window.innerHeight;
        const activeStopPortal =
          stopIndexRef.current >= 1 && stopIndexRef.current <= TOTAL_PORTALS
            ? MULTIVERSE_PORTALS[stopIndexRef.current - 1]
            : null;

        for (let i = 0; i < projected.length; i++) {
          const item = projected[i];
          const el = anchorRefs.current[item.id];
          if (!el) continue;

          const isCurrentStopPortal = activeStopPortal?.id === item.id;
          const shouldShow =
            item.visible &&
            !isLoopFoldingRef.current &&
            (isCurrentStopPortal || item.isHovered);

          if (!shouldShow) {
            if (el.style.opacity !== '0') {
              el.style.opacity = '0';
              el.style.pointerEvents = 'none';
            }
            continue;
          }

          const isMobile = width < 820;
          const clampedX = isMobile
            ? width * 0.5
            : Math.max(120, Math.min(width - 120, item.x));
          const minY = isMobile ? Math.min(height * 0.52, 190) : 120;
          const maxY = isMobile ? Math.max(minY, height - 188) : height - 155;
          const clampedY = Math.max(minY, Math.min(maxY, item.y));
          const alpha = Math.min(1, item.proximity * 1.45 + (item.isHovered ? 0.4 : 0));

          el.style.opacity = alpha.toFixed(3);
          el.style.pointerEvents = alpha > 0.2 ? 'auto' : 'none';
          el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;
          el.classList.toggle('is-hovered', item.isHovered);
        }
      },
    });

    engineRef.current = engine;

    // Restore visitor's exact previous Multiverse position when returning via Return Portal!
    if (stopIndexRef.current > 0 && stopIndexRef.current <= TOTAL_PORTALS) {
      const savedStop = MULTIVERSE_PORTALS[stopIndexRef.current - 1].scrollStop;
      engine.restoreScrollInstant(savedStop);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [use3D]);

  // Keep banner text synced whenever discrete stopIndex or loopCycle changes
  useEffect(() => {
    if (!use3D || isLoopFoldingRef.current) return;
    if (stopIndex === 0) return;
    const portal = MULTIVERSE_PORTALS[stopIndex - 1];
    if (!portal) return;

    if (bannerKickerRef.current) {
      const cycleSuffix =
        loopCycle > 1 ? ` · CYCLE ${String(loopCycle).padStart(2, '0')}` : '';
      bannerKickerRef.current.textContent = `SECTOR ${portal.sectorCode} / ${TOTAL_PORTALS}${cycleSuffix}`;
    }
    if (bannerHintRef.current) {
      bannerHintRef.current.textContent =
        stopIndex === TOTAL_PORTALS
          ? 'Scroll down once more to fold back to Origin · Click portal to inspect'
          : 'Scroll to move one portal at a time · Click gateway to jump';
    }
  }, [use3D, stopIndex, loopCycle]);

  // Locked ONE-BY-ONE Step-Scroll Controller (Wheel + Trackpad Inertia + Touch Swipe + Keyboard)
  useEffect(() => {
    if (!use3D) return;

    // 1. Mouse Wheel & Trackpad (strictly 1 stop per gesture regardless of fling intensity)
    const onWheel = (e: WheelEvent) => {
      // Allow scrolling inside Hero on short mobile viewports if hero overflows internally
      if (stopIndexRef.current === 0 && heroLayerRef.current) {
        const hero = heroLayerRef.current;
        const canScrollInternally = hero.scrollHeight > hero.clientHeight + 4;
        if (canScrollInternally) {
          const atBottom = hero.scrollTop + hero.clientHeight >= hero.scrollHeight - 4;
          if (e.deltaY < 0 || !atBottom) {
            return;
          }
        }
      }

      e.preventDefault();
      if (isWarpingRef.current || isLoopFoldingRef.current) return;

      const now = performance.now();
      // Ignore residual inertial wheel events during cooldown
      if (now < stepCooldownUntilRef.current) {
        wheelAccumRef.current = 0;
        return;
      }

      // Reset accumulator if user paused between gestures
      if (now - lastWheelTsRef.current > 180) {
        wheelAccumRef.current = 0;
      }
      lastWheelTsRef.current = now;
      wheelAccumRef.current += e.deltaY;

      if (wheelAccumRef.current >= 26) {
        stepByOneRef.current(1);
      } else if (wheelAccumRef.current <= -26) {
        stepByOneRef.current(-1);
      }
    };

    // 2. Touchscreen Vertical Swipe (strictly 1 stop per swipe; respects Hero scroll & UI controls)
    let touchStartX = 0;
    let touchStartY = 0;
    let touchTarget: EventTarget | null = null;
    let touchConsumed = false;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchTarget = e.target;
      touchConsumed = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchConsumed || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - touchStartX;
      const dy = e.touches[0].clientY - touchStartY;

      // Only handle dominant vertical swipes; horizontal drags remain free for subtle cosmic look
      if (Math.abs(dy) < 42 || Math.abs(dy) < Math.abs(dx) * 1.25) return;

      // Never hijack finger scrolling inside Hero or interactive overlays (e.g. Spotify drawer)
      if (isTargetInsideInteractiveOrScrollable(touchTarget, dy)) return;

      touchConsumed = true;
      if (dy < 0) {
        stepByOneRef.current(1); // Swipe up -> next portal
      } else {
        stepByOneRef.current(-1); // Swipe down -> previous portal
      }
    };

    const onTouchCancel = () => {
      touchConsumed = true;
      touchTarget = null;
    };

    // 3. Keyboard Navigation (ArrowDown/Up, PageDown/Up, Space, Enter)
    const onKeyDown = (e: KeyboardEvent) => {
      if (isWarpingRef.current || isLoopFoldingRef.current) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        stepByOneRef.current(1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        stepByOneRef.current(-1);
      } else if (e.key === 'Enter' && stopIndexRef.current >= 1) {
        const current = MULTIVERSE_PORTALS[stopIndexRef.current - 1];
        if (current) {
          e.preventDefault();
          enterPortalRef.current(current);
        }
      }
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchcancel', onTouchCancel, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchcancel', onTouchCancel);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [use3D]);

  useEffect(() => {
    return () => {
      if (futureTimerRef.current) window.clearTimeout(futureTimerRef.current);
      if (loopWrapTimerRef.current) window.clearTimeout(loopWrapTimerRef.current);
    };
  }, []);

  const currentStopPortal =
    stopIndex >= 1 && stopIndex <= TOTAL_PORTALS
      ? MULTIVERSE_PORTALS[stopIndex - 1]
      : null;
  const activePortal = hoveredPortal || currentStopPortal;
  const inUniverseZone = stopIndex > 0 && !isWarping;

  // ============================================================================
  // ACCESSIBLE FALLBACK (NO WEBGL OR REDUCED MOTION)
  // ============================================================================
  if (!use3D) {
    return (
      <div className="mv-fallback-root">
        <header className="mv-topbar">
          <button
            type="button"
            className="mv-brand-mark"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <span className="mv-brand-dot" aria-hidden="true" />
            <span className="mv-brand-text">AAARYA.COM</span>
          </button>

          <nav className="mv-topbar-links" aria-label="Primary Navigation">
            <a
              href="/professional"
              className="mv-prof-link"
              onClick={handleProfessionalLinkClick}
            >
              <span>Professional Site</span>
              <ExternalLink size={12} />
            </a>
          </nav>
        </header>

        <LandingHero
          isFallback
          onEnterUniverse={() => {
            document
              .getElementById('mv-fallback-gateways')
              ?.scrollIntoView({ behavior: 'smooth' });
          }}
          onQuickPortalWarp={handleQuickPortalWarp}
        />

        <section id="mv-fallback-gateways" className="mv-fallback-portals">
          <div className="mv-hero-eyebrow">
            <span className="mv-hero-eyebrow-line" aria-hidden="true" />
            <span>Multiverse Gateways</span>
          </div>
          <h2 className="mv-hero-tagline" style={{ maxWidth: 'none' }}>
            Choose a dimensional portal to explore {portfolioData.personal.name}&apos;s universe.
          </h2>

          <div className="mv-fallback-grid">
            {MULTIVERSE_PORTALS.map((portal) => (
              <button
                key={portal.id}
                type="button"
                className="mv-fallback-portal-btn"
                style={
                  {
                    '--portal-primary': portal.primaryColor,
                    '--portal-glow': `${portal.primaryColor}33`,
                  } as React.CSSProperties
                }
                onClick={() => enterPortal(portal)}
              >
                <span className="mv-portal-sector">
                  SECTOR {portal.sectorCode} {portal.status === 'future' ? '· FUTURE' : ''}
                </span>
                <span className="mv-portal-title" style={{ fontSize: '1.35rem' }}>
                  {portal.label}
                </span>
                <span className="mv-portal-sub">{portal.subtitle}</span>
              </button>
            ))}
          </div>
        </section>

        {futureNotice && (
          <div className="mv-future-toast" role="status">
            <Sparkles size={14} />
            <span>{futureNotice}</span>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // FULL REAL-TIME 120HZ ONE-BY-ONE 3D MULTIVERSE EXPERIENCE
  // ============================================================================
  return (
    <div className="mv-root mv-locked-viewport">
      {/* Persistent Real-Time WebGL 3D Universe Canvas */}
      <div ref={canvasHostRef} className="mv-canvas-host" aria-hidden="true" />

      {/* Minimal Architectural Header */}
      <header className="mv-topbar">
        <button
          type="button"
          className="mv-brand-mark"
          onClick={() => goToStop(0)}
          aria-label="Return to Landing Hero"
        >
          <span className="mv-brand-dot" aria-hidden="true" />
          <span className="mv-brand-text">
            AAARYA.COM // MULTIVERSE{loopCycle > 1 ? ` · C${loopCycle}` : ''}
          </span>
        </button>

        <nav className="mv-topbar-links" aria-label="Quick Universe Navigation">
          <a
            href="/professional"
            className="mv-prof-link"
            onClick={handleProfessionalLinkClick}
            title="Open the complete classic Professional Portfolio site"
          >
            <span>Professional Site</span>
            <ExternalLink size={12} />
          </a>
          <span className="mv-top-divider mv-hide-mobile" aria-hidden="true" />
          <button
            type="button"
            className="mv-top-link mv-top-btn mv-hide-mobile"
            onClick={handleEnterUniverse}
          >
            <Compass size={14} />
            <span>Portals</span>
          </button>
        </nav>
      </header>

      {/* 1. FULL-SCREEN CINEMATIC LANDING HERO */}
      <LandingHero
        ref={heroLayerRef}
        onEnterUniverse={handleEnterUniverse}
        onQuickPortalWarp={handleQuickPortalWarp}
      />

      {/* 2. SPACE NAVIGATION AMBIENT HEADER */}
      <div
        ref={bannerRef}
        className="mv-universe-banner"
        style={{ opacity: 0, transform: 'translate3d(-50%, -12px, 0)' }}
        aria-hidden={!inUniverseZone}
      >
        <div ref={bannerKickerRef} className="mv-universe-banner-kicker">
          SECTOR 01 / {TOTAL_PORTALS}
        </div>
        <div ref={bannerHintRef} className="mv-universe-banner-hint">
          Scroll to move one portal at a time · Click gateway to jump
        </div>
      </div>

      {/* 3. UNDER-PORTAL TYPOGRAPHY (Only active portal visible — zero overlap!) */}
      <div className="mv-portal-hud-layer" aria-label="Interactive Multiverse Portals">
        {MULTIVERSE_PORTALS.map((portal) => (
          <button
            key={portal.id}
            ref={(el) => {
              anchorRefs.current[portal.id] = el;
            }}
            type="button"
            className="mv-portal-anchor"
            style={
              {
                opacity: 0,
                pointerEvents: 'none',
                '--portal-primary': portal.primaryColor,
                '--portal-secondary': portal.secondaryColor,
                '--portal-glow': `${portal.primaryColor}88`,
              } as React.CSSProperties
            }
            onPointerEnter={(e) => {
              if (e.pointerType !== 'mouse') return;
              engineRef.current?.setFocusedPortal(portal.id);
              setHoveredPortal(portal);
              audioEngine.playPortalHover(portal.harmonicHz);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType !== 'mouse') return;
              engineRef.current?.setFocusedPortal(null);
              setHoveredPortal(null);
            }}
            onFocus={() => {
              engineRef.current?.setFocusedPortal(portal.id);
              setHoveredPortal(portal);
            }}
            onBlur={() => {
              engineRef.current?.setFocusedPortal(null);
              setHoveredPortal(null);
            }}
            onClick={() => enterPortal(portal)}
            aria-label={`Enter ${portal.label} portal — ${portal.subtitle}`}
          >
            <div className="mv-portal-tag-cluster">
              <span className="mv-portal-sector">
                GATE {portal.sectorCode}
                {portal.status === 'future' ? ' · PHASE II' : ''}
              </span>
              <span className="mv-portal-title">{portal.label}</span>
              <span className="mv-portal-sub">{portal.subtitle}</span>
              <span className="mv-portal-cta">
                <span>{portal.status === 'future' ? 'Calibrating' : 'Enter Portal'}</span>
                <ArrowRight size={11} />
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* 4. RIGHT-SIDE CELESTIAL WAYFINDER STAR-MAP RAIL */}
      <nav
        ref={wayfinderRef}
        className="mv-wayfinder"
        aria-label="Universe Sector Wayfinder"
        style={{
          opacity: 0.52,
          pointerEvents: isWarping ? 'none' : 'auto',
        }}
      >
        <button
          type="button"
          className={`mv-wayfinder-btn ${stopIndex === 0 ? 'is-active' : ''}`}
          style={{ '--node-color': '#fbbf24' } as React.CSSProperties}
          onClick={() => goToStop(0)}
          aria-label="Return to Origin Hero"
        >
          <span className="mv-wayfinder-label">00 · Origin</span>
          <span className="mv-wayfinder-node" />
        </button>

        {MULTIVERSE_PORTALS.map((portal, idx) => {
          const isActive = stopIndex === idx + 1;
          return (
            <button
              key={portal.id}
              type="button"
              className={`mv-wayfinder-btn ${isActive ? 'is-active' : ''}`}
              style={{ '--node-color': portal.primaryColor } as React.CSSProperties}
              onClick={() => goToStop(idx + 1)}
              onDoubleClick={() => enterPortal(portal)}
              aria-label={`Fly to ${portal.label} gateway`}
            >
              <span className="mv-wayfinder-label">
                {portal.sectorCode} · {portal.label}
              </span>
              <span className="mv-wayfinder-node" />
            </button>
          );
        })}
      </nav>

      {/* 5. BOTTOM FOCUS DOCK (Prev / Enter / Next Step Controls + Keyboard Assist) */}
      <div
        className="mv-focus-dock"
        style={{
          opacity: inUniverseZone && activePortal ? 1 : 0,
          transform: `translate3d(-50%, ${inUniverseZone && activePortal ? '0px' : '18px'}, 0)`,
          pointerEvents: inUniverseZone && activePortal ? 'auto' : 'none',
        }}
      >
        {activePortal && (
          <>
            <span
              className="mv-focus-dock-dot"
              style={{
                background: activePortal.primaryColor,
                boxShadow: `0 0 12px ${activePortal.primaryColor}`,
              }}
            />
            <span className="mv-focus-dock-name">{activePortal.label}</span>
            <button
              type="button"
              className="mv-focus-dock-enter"
              onClick={() => enterPortal(activePortal)}
            >
              {activePortal.status === 'future' ? 'Calibrating' : 'Enter Portal'}
            </button>
          </>
        )}
      </div>

      {/* 5b. MOBILE TOUCH STEPPER (44px Prev/Next buttons in bottom-right during portal exploration) */}
      {inUniverseZone && (
        <div className="mv-mobile-stepper" aria-label="Portal navigation">
          <button
            type="button"
            className="mv-mobile-step-btn"
            onClick={() => stepByOne(-1)}
            aria-label="Previous portal"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className="mv-mobile-step-btn"
            onClick={() => stepByOne(1)}
            aria-label="Next portal"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      )}

      {/* Future Playground Calibration Notice */}
      {futureNotice && (
        <div className="mv-future-toast" role="status" aria-live="polite">
          <Sparkles size={14} />
          <span>{futureNotice}</span>
        </div>
      )}

      {/* Active Hyperspace Destination Telemetry Label */}
      {isWarping && warpingDestination && (
        <div className="mv-hyperspace-label" role="status" aria-live="polite">
          <div className="mv-hyperspace-kicker">Hyperspace Breach Engaged</div>
          <div className="mv-hyperspace-dest">{warpingDestination}</div>
        </div>
      )}
    </div>
  );
};
