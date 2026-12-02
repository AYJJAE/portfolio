import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Eye,
  EyeOff,
  Layers,
  MapPin,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  PRESENT_HORIZON_MESSAGE,
  TEMPORAL_CHAPTERS,
  type TemporalChapter,
} from '../config/temporalContinuum';
import { TemporalContinuumEngine } from '../three/TemporalContinuumEngine';
import { isWebGLAvailable } from '../three/UniverseEngine';
import { transitionController } from '../controllers/PortalTransitionController';
import { audioEngine } from '../audio/AudioEngine';
import './JourneyContinuumPage.css';

interface JourneyContinuumPageProps {
  reducedMotion: boolean;
  onReturnMidpoint: () => void;
  onFallbackReturn: () => void;
}

export const JourneyContinuumPage: React.FC<JourneyContinuumPageProps> = ({
  reducedMotion,
  onReturnMidpoint,
  onFallbackReturn,
}) => {
  const [webglSupported] = useState<boolean>(() => isWebGLAvailable());
  const use3D = webglSupported && !reducedMotion;

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const scrollTrackRef = useRef<HTMLDivElement | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TemporalContinuumEngine | null>(null);

  const [viewMode, setViewMode] = useState<'3d' | 'accessible'>(use3D ? '3d' : 'accessible');
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [warpFlash, setWarpFlash] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; caption: string } | null>(null);
  const [isReturning, setIsReturning] = useState(false);

  const isReturningRef = useRef(false);
  const warpTimerRef = useRef<number | null>(null);
  const onReturnMidpointRef = useRef(onReturnMidpoint);
  const onFallbackReturnRef = useRef(onFallbackReturn);

  useEffect(() => {
    onReturnMidpointRef.current = onReturnMidpoint;
    onFallbackReturnRef.current = onFallbackReturn;
  }, [onReturnMidpoint, onFallbackReturn]);

  // Brief Temporal Continuum arrival harmonic (zero background music)
  useEffect(() => {
    const t = window.setTimeout(() => {
      audioEngine.playTemporalArrival();
    }, 140);
    return () => {
      window.clearTimeout(t);
      if (warpTimerRef.current) window.clearTimeout(warpTimerRef.current);
    };
  }, []);

  const jumpToChapter = useCallback(
    (index: number, withWarp = true) => {
      const clamped = Math.max(0, Math.min(TEMPORAL_CHAPTERS.length - 1, index));
      const target = TEMPORAL_CHAPTERS[clamped];
      if (!target) return;

      if (withWarp) {
        audioEngine.playTemporalWarpJump();
        engineRef.current?.triggerTimeWarpPulse();
        setWarpFlash(true);
        if (warpTimerRef.current) window.clearTimeout(warpTimerRef.current);
        warpTimerRef.current = window.setTimeout(() => setWarpFlash(false), 480);
      } else {
        audioEngine.playTemporalMilestoneLock();
      }

      setActiveChapterIdx(clamped);
      setPanelCollapsed(false);

      if (viewMode === '3d' && scrollTrackRef.current) {
        const track = scrollTrackRef.current;
        const maxScroll = Math.max(1, track.scrollHeight - track.clientHeight);
        track.scrollTo({
          top: target.scrollStop * maxScroll,
          behavior: reducedMotion ? 'auto' : 'smooth',
        });
      } else {
        const el = document.getElementById(`accessible-${target.id}`);
        el?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
      }
    },
    [viewMode, reducedMotion]
  );

  const triggerReturnToMultiverse = useCallback(() => {
    if (isReturningRef.current || transitionController.isTransitioning()) return;

    if (!use3D || !engineRef.current || viewMode !== '3d') {
      onFallbackReturnRef.current();
      return;
    }

    const tid = transitionController.begin({
      targetView: 'landing',
      label: 'Multiverse Hub',
      warpSfx: () => audioEngine.playReverseWarp(349.23),
    });
    if (tid === null) return;

    const started = engineRef.current.triggerReturnWarp(
      () => {
        transitionController.commitMidpoint(tid, 'landing', () => {
          onReturnMidpointRef.current();
        });
      },
      () => {
        transitionController.finish(tid);
        isReturningRef.current = false;
        setIsReturning(false);
      }
    );

    if (started) {
      isReturningRef.current = true;
      setIsReturning(true);
    } else {
      transitionController.finish(tid);
      onFallbackReturnRef.current();
    }
  }, [use3D, viewMode]);

  const jumpToChapterRef = useRef(jumpToChapter);
  const triggerReturnRef = useRef(triggerReturnToMultiverse);
  useEffect(() => {
    jumpToChapterRef.current = jumpToChapter;
    triggerReturnRef.current = triggerReturnToMultiverse;
  }, [jumpToChapter, triggerReturnToMultiverse]);

  // Mount 4D TemporalContinuumEngine cleanly when in 3D mode
  useEffect(() => {
    if (!use3D || viewMode !== '3d') return;
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new TemporalContinuumEngine(host, {
      onChapterChange: (idx) => {
        setActiveChapterIdx(idx);
        audioEngine.playTemporalChapterShift(idx);
      },
      onMilestoneSelect: (idx) => {
        jumpToChapterRef.current(idx, true);
      },
      onReturnPortalClick: () => {
        triggerReturnRef.current();
      },
    });
    engineRef.current = engine;

    // Sync initial scroll progress cleanly
    if (scrollTrackRef.current) {
      const track = scrollTrackRef.current;
      const maxScroll = Math.max(1, track.scrollHeight - track.clientHeight);
      engine.setScrollProgress(track.scrollTop / maxScroll);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [use3D, viewMode]);

  // Native passive scroll listener -> feeds 3D engine & progress bar with ZERO React re-renders per pixel!
  const handleNativeScroll = useCallback(() => {
    const track = scrollTrackRef.current;
    if (!track) return;
    const maxScroll = Math.max(1, track.scrollHeight - track.clientHeight);
    const progress = Math.max(0, Math.min(1, track.scrollTop / maxScroll));
    engineRef.current?.setScrollProgress(progress);
    if (progressFillRef.current) {
      progressFillRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
    }
  }, []);

  // Keyboard navigation (Left/Right arrows jump chapters cleanly)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape' && lightboxPhoto) {
        setLightboxPhoto(null);
        return;
      }
      if (e.key === 'ArrowRight') {
        jumpToChapter(activeChapterIdx + 1, true);
      } else if (e.key === 'ArrowLeft') {
        jumpToChapter(activeChapterIdx - 1, true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeChapterIdx, jumpToChapter, lightboxPhoto]);

  const activeChapter: TemporalChapter =
    TEMPORAL_CHAPTERS[activeChapterIdx] ?? TEMPORAL_CHAPTERS[0];

  return (
    <div
      className={`temporal-root ${viewMode === 'accessible' ? 'is-accessible' : ''}`}
      style={
        {
          '--ch-primary': activeChapter.primaryColor,
          '--ch-secondary': activeChapter.secondaryColor,
          '--ch-glow': activeChapter.accentGlow,
        } as React.CSSProperties
      }
    >
      {/* Full-Viewport 4D WebGL Temporal Continuum Canvas */}
      {use3D && viewMode === '3d' && (
        <div ref={canvasHostRef} className="temporal-canvas-host" aria-hidden="true" />
      )}

      {/* Brief Iridescent Time-Warp Flash Veil on Direct Year Jump */}
      <div
        className={`temporal-warp-veil ${warpFlash ? 'is-active' : ''}`}
        aria-hidden="true"
      />

      {/* Top Architectural Header */}
      <header className="temporal-topbar">
        <div className="temporal-brand">
          <span className="temporal-brand-dot" aria-hidden="true" />
          <div>
            <div className="temporal-brand-kicker">SECTOR 05 · THE TEMPORAL CONTINUUM</div>
            <div className="temporal-brand-title">
              {activeChapter.eraTag} · {activeChapter.yearRange}
            </div>
          </div>
        </div>

        <div className="temporal-topbar-actions">
          {use3D && viewMode === '3d' && (
            <button
              type="button"
              className="temporal-hud-btn"
              onClick={() => setPanelCollapsed((v) => !v)}
              aria-label={panelCollapsed ? 'Show milestone details' : 'Hide milestone details'}
            >
              {panelCollapsed ? <Eye size={14} /> : <EyeOff size={14} />}
              <span className="temporal-hide-xs">
                {panelCollapsed ? 'Show Details' : 'View Space'}
              </span>
            </button>
          )}

          {use3D && (
            <button
              type="button"
              className={`temporal-hud-btn ${viewMode === 'accessible' ? 'is-active' : ''}`}
              onClick={() => {
                audioEngine.playTemporalMilestoneLock();
                setViewMode((m) => (m === '3d' ? 'accessible' : '3d'));
              }}
            >
              <Layers size={14} />
              <span>{viewMode === '3d' ? 'Accessible Timeline' : '3D Continuum'}</span>
            </button>
          )}

          <button
            type="button"
            className="temporal-hud-btn temporal-return-btn"
            onClick={triggerReturnToMultiverse}
            disabled={isReturning}
            aria-label="Return to Multiverse Hub"
          >
            <RotateCcw size={14} />
            <span>Multiverse</span>
          </button>
        </div>
      </header>

      {/* ================================================================= */}
      {/* 3D TEMPORAL CONTINUUM (NATIVE SCROLL RUNWAY + SPATIAL HUD)        */}
      {/* ================================================================= */}
      {viewMode === '3d' && (
        <>
          {/* Native Hardware-Accelerated Scroll Runway (Zero Touch/Wheel Hijacking!) */}
          <div
            ref={scrollTrackRef}
            className="temporal-scroll-track"
            onScroll={handleNativeScroll}
            aria-label="Scroll to travel through time"
          >
            <div className="temporal-scroll-runway" aria-hidden="true" />
          </div>

          {/* Floating Spatial Milestone Overlay (Instant Access, Zero Forced Wait) */}
          <AnimatePresence mode="wait">
            {!panelCollapsed && (
              <motion.section
                key={activeChapter.id}
                className={`temporal-chapter-stage ${
                  activeChapter.isPresent ? 'is-present-stage' : ''
                }`}
                initial={{ opacity: 0, y: 18, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -14, scale: 0.98 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                aria-live="polite"
              >
                {activeChapter.isPresent ? (
                  /* CHAPTER IV — THE PRESENT MOMENT HORIZON */
                  <div className="temporal-present-card">
                    <span className="temporal-era-pill">
                      <Sparkles size={12} />
                      <span>{activeChapter.eraTag}</span>
                    </span>
                    <h1 className="temporal-present-quote">{PRESENT_HORIZON_MESSAGE}</h1>
                    <p className="temporal-present-sub">
                      Behind this horizon shines the completed constellation of every school,
                      polytechnic stage, leadership role, and engineering chapter from 2014 to
                      today.
                    </p>

                    <div className="temporal-constellation-trail" aria-label="Completed Timeline">
                      {TEMPORAL_CHAPTERS.filter((c) => !c.isPresent).map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          className="temporal-star-chip"
                          onClick={() => jumpToChapter(ch.index, true)}
                        >
                          <span
                            className="temporal-star-dot"
                            style={{ background: ch.primaryColor }}
                          />
                          <span>{ch.yearRange}</span>
                        </button>
                      ))}
                    </div>

                    <div className="temporal-present-actions">
                      <button
                        type="button"
                        className="temporal-btn-secondary"
                        onClick={() => jumpToChapter(0, true)}
                      >
                        <Clock size={14} />
                        <span>Rewind to 2014</span>
                      </button>
                      <button
                        type="button"
                        className="temporal-btn-primary"
                        onClick={triggerReturnToMultiverse}
                      >
                        <Compass size={14} />
                        <span>Return to Multiverse</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* CHRONOLOGICAL MILESTONE INSTALLATION CARD (100% VERBATIM DATA) */
                  activeChapter.experience && (
                    <article className="temporal-milestone-card">
                      <div className="temporal-card-header">
                        <div className="temporal-era-row">
                          <span className="temporal-era-pill">
                            <span>{activeChapter.eraTag}</span>
                          </span>
                          <span className="temporal-atmo-tag">
                            {activeChapter.atmosphereLabel}
                          </span>
                        </div>

                        <div className="temporal-date-hero">
                          {activeChapter.experience.period}
                        </div>

                        <h1
                          className={`temporal-role-title ${
                            activeChapter.isCurrentPursuit ? 'is-gold-pursuit' : ''
                          }`}
                        >
                          {activeChapter.experience.role}
                        </h1>

                        <div className="temporal-institution-row">
                          <span className="temporal-company">
                            {activeChapter.experience.company}
                          </span>
                          <span className="temporal-loc">
                            <MapPin size={13} />
                            <span>{activeChapter.experience.location}</span>
                          </span>
                        </div>
                      </div>

                      <div className="temporal-card-scroll">
                        {activeChapter.memoryPhotoUrl && (
                          <button
                            type="button"
                            className="temporal-memory-thumb"
                            onClick={() =>
                              setLightboxPhoto({
                                url: activeChapter.memoryPhotoUrl!,
                                caption:
                                  activeChapter.memoryPhotoCaption ||
                                  activeChapter.experience!.company,
                              })
                            }
                            aria-label={`Inspect photograph from ${activeChapter.yearRange}`}
                          >
                            <img
                              src={activeChapter.memoryPhotoUrl}
                              alt={activeChapter.memoryPhotoCaption || activeChapter.chapterTitle}
                              loading="lazy"
                            />
                            <span className="temporal-thumb-caption">
                              {activeChapter.memoryPhotoCaption}
                            </span>
                          </button>
                        )}

                        <ul className="temporal-bullets">
                          {activeChapter.experience.description.map((bullet, bIdx) => (
                            <li key={bIdx}>
                              <span className="temporal-bullet-node" aria-hidden="true" />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </article>
                  )
                )}
              </motion.section>
            )}
          </AnimatePresence>

          {/* Floating Interactive Temporal Navigator */}
          <nav className="temporal-nav" aria-label="Temporal Timeline Navigator">
            <div className="temporal-nav-progress-track" aria-hidden="true">
              <div ref={progressFillRef} className="temporal-nav-progress-fill" />
            </div>

            <div className="temporal-nav-inner">
              <button
                type="button"
                className="temporal-nav-step"
                disabled={activeChapterIdx <= 0}
                onClick={() => jumpToChapter(activeChapterIdx - 1, true)}
                aria-label="Previous chapter"
              >
                <ChevronLeft size={16} />
              </button>

              <div className="temporal-nav-years">
                {TEMPORAL_CHAPTERS.map((ch) => {
                  const isActive = ch.index === activeChapterIdx;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      className={`temporal-year-btn ${isActive ? 'is-active' : ''}`}
                      onClick={() => jumpToChapter(ch.index, true)}
                      aria-current={isActive ? 'step' : undefined}
                    >
                      <span className="temporal-year-roman">{ch.roman}</span>
                      <span className="temporal-year-text">{ch.shortYear}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                className="temporal-nav-step"
                disabled={activeChapterIdx >= TEMPORAL_CHAPTERS.length - 1}
                onClick={() => jumpToChapter(activeChapterIdx + 1, true)}
                aria-label="Next chapter"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="temporal-nav-hint">
              Scroll smoothly to travel forward or backward in time · Tap any year to time-warp
            </div>
          </nav>
        </>
      )}

      {/* ================================================================= */}
      {/* ACCESSIBLE TIMELINE VIEW (ZERO 3D REQUIRED · FULL READABILITY)    */}
      {/* ================================================================= */}
      {viewMode === 'accessible' && (
        <main className="temporal-accessible-scroll">
          <div className="temporal-accessible-container">
            <section className="temporal-accessible-hero">
              <span className="temporal-era-pill">
                <Clock size={12} />
                <span>CHRONOLOGICAL ARCHIVE · 2014 → PRESENT</span>
              </span>
              <h1>The Temporal Continuum</h1>
              <p>
                Every academic chapter, leadership appointment, stage role, and engineering
                milestone — presented in full chronological order.
              </p>
            </section>

            <div className="temporal-accessible-list">
              {TEMPORAL_CHAPTERS.map((ch) => (
                <article
                  key={ch.id}
                  id={`accessible-${ch.id}`}
                  className={`temporal-accessible-card ${ch.isPresent ? 'is-present' : ''}`}
                  style={{ '--card-accent': ch.primaryColor } as React.CSSProperties}
                >
                  <div className="temporal-era-row">
                    <span className="temporal-era-pill">{ch.eraTag}</span>
                    <span className="temporal-accessible-year">
                      {ch.experience ? ch.experience.period : 'PRESENT'}
                    </span>
                  </div>

                  {ch.isPresent ? (
                    <>
                      <h2 className="temporal-present-quote">{PRESENT_HORIZON_MESSAGE}</h2>
                      <p className="temporal-present-sub">
                        Every milestone above forms the foundation for what comes next.
                      </p>
                    </>
                  ) : (
                    ch.experience && (
                      <>
                        <h2
                          className={`temporal-role-title ${
                            ch.isCurrentPursuit ? 'is-gold-pursuit' : ''
                          }`}
                        >
                          {ch.experience.role}
                        </h2>
                        <div className="temporal-institution-row">
                          <span className="temporal-company">{ch.experience.company}</span>
                          <span className="temporal-loc">
                            <MapPin size={13} />
                            <span>{ch.experience.location}</span>
                          </span>
                        </div>

                        {ch.memoryPhotoUrl && (
                          <button
                            type="button"
                            className="temporal-memory-thumb"
                            onClick={() =>
                              setLightboxPhoto({
                                url: ch.memoryPhotoUrl!,
                                caption: ch.memoryPhotoCaption || ch.experience!.company,
                              })
                            }
                          >
                            <img
                              src={ch.memoryPhotoUrl}
                              alt={ch.memoryPhotoCaption || ch.chapterTitle}
                              loading="lazy"
                            />
                            <span className="temporal-thumb-caption">{ch.memoryPhotoCaption}</span>
                          </button>
                        )}

                        <ul className="temporal-bullets">
                          {ch.experience.description.map((bullet, bIdx) => (
                            <li key={bIdx}>
                              <span className="temporal-bullet-node" aria-hidden="true" />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )
                  )}
                </article>
              ))}
            </div>
          </div>
        </main>
      )}

      {/* Full-Resolution Memory Photograph Lightbox */}
      <AnimatePresence>
        {lightboxPhoto && (
          <motion.div
            className="temporal-lightbox"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxPhoto(null)}
            role="dialog"
            aria-label={lightboxPhoto.caption}
          >
            <div className="temporal-lightbox-frame" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="temporal-lightbox-close"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Close photograph"
              >
                <X size={18} />
              </button>
              <img src={lightboxPhoto.url} alt={lightboxPhoto.caption} />
              <div className="temporal-lightbox-caption">{lightboxPhoto.caption}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
