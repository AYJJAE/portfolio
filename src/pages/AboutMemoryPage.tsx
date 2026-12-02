import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ChevronLeft,
  ChevronRight,
  Expand,
  FileText,
  Mail,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  MEMORY_CHAPTERS,
  MEMORY_PHOTOGRAPHS,
  YEAR_MEMORY_SLIDES,
  type MemoryPhotograph,
  type YearMemorySlide,
} from '../config/aboutMemories';
import { portfolioData } from '../config/portfolio';
import { GithubIcon, LinkedinIcon } from '../components/BrandIcons';
import { MemoryUniverseEngine } from '../three/MemoryUniverseEngine';
import { isWebGLAvailable } from '../three/UniverseEngine';
import { isTargetInsideInteractiveOrScrollable } from '../three/gpuQuality';
import { transitionController } from '../controllers/PortalTransitionController';
import { audioEngine } from '../audio/AudioEngine';
import './AboutMemoryPage.css';

interface AboutMemoryPageProps {
  reducedMotion: boolean;
  onReturnMidpoint: () => void;
  onFallbackReturn: () => void;
}

const TOTAL_CHAPTERS = MEMORY_CHAPTERS.length;

export const AboutMemoryPage: React.FC<AboutMemoryPageProps> = ({
  reducedMotion,
  onReturnMidpoint,
  onFallbackReturn,
}) => {
  const [webglSupported] = useState<boolean>(() => isWebGLAvailable());
  const use3D = webglSupported && !reducedMotion;

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MemoryUniverseEngine | null>(null);
  const returnAnchorRef = useRef<HTMLButtonElement | null>(null);

  const [chapterIdx, setChapterIdx] = useState(0);
  const chapterIdxRef = useRef(0);
  const [missingImages, setMissingImages] = useState<Record<string, boolean>>({});
  const [selectedPhoto, setSelectedPhoto] = useState<MemoryPhotograph | null>(null);
  const selectedPhotoRef = useRef<MemoryPhotograph | null>(null);
  const [isReturning, setIsReturning] = useState(false);

  const isReturningRef = useRef(false);
  const stepCooldownUntilRef = useRef(0);
  const wheelAccumRef = useRef(0);
  const lastWheelTsRef = useRef(0);

  const onReturnMidpointRef = useRef(onReturnMidpoint);
  const onFallbackReturnRef = useRef(onFallbackReturn);
  useEffect(() => {
    onReturnMidpointRef.current = onReturnMidpoint;
    onFallbackReturnRef.current = onFallbackReturn;
  }, [onReturnMidpoint, onFallbackReturn]);

  useEffect(() => {
    selectedPhotoRef.current = selectedPhoto;
  }, [selectedPhoto]);

  // Play soft atmospheric arrival chord on mount
  useEffect(() => {
    const timer = window.setTimeout(() => {
      audioEngine.playSoftArrival(293.66);
    }, 120);
    return () => window.clearTimeout(timer);
  }, []);

  const openPhoto = useCallback((photo: MemoryPhotograph) => {
    audioEngine.playPhotoSelect();
    setSelectedPhoto(photo);
  }, []);

  const closePhoto = useCallback(() => {
    audioEngine.playPhotoClose();
    setSelectedPhoto(null);
  }, []);

  const cycleLightboxPhoto = useCallback((dir: 1 | -1) => {
    setSelectedPhoto((curr) => {
      if (!curr) return null;
      const idx = MEMORY_PHOTOGRAPHS.findIndex((p) => p.id === curr.id);
      const next = (idx + dir + MEMORY_PHOTOGRAPHS.length) % MEMORY_PHOTOGRAPHS.length;
      audioEngine.playPhotoSelect();
      return MEMORY_PHOTOGRAPHS[next];
    });
  }, []);

  const goToChapter = useCallback((nextIdx: number) => {
    if (isReturningRef.current) return;
    const clamped = Math.max(0, Math.min(TOTAL_CHAPTERS - 1, nextIdx));
    chapterIdxRef.current = clamped;
    setChapterIdx(clamped);
    engineRef.current?.setProgress(MEMORY_CHAPTERS[clamped].splineStop);
  }, []);

  const stepChapter = useCallback(
    (dir: 1 | -1) => {
      if (isReturningRef.current || selectedPhotoRef.current) return;
      const now = performance.now();
      if (now < stepCooldownUntilRef.current) return;
      const next = chapterIdxRef.current + dir;
      if (next < 0 || next >= TOTAL_CHAPTERS) return;
      stepCooldownUntilRef.current = now + 640;
      wheelAccumRef.current = 0;
      goToChapter(next);
    },
    [goToChapter]
  );

  const openYearSlideLightbox = useCallback(
    (slide: YearMemorySlide) => {
      openPhoto({
        id: slide.id,
        imageUrl: slide.imageUrl,
        title: slide.yearLabel,
        subtitle: slide.organization,
        associatedText: slide.title,
        worldPosition: [0, 0, 0],
        worldRotation: [0, 0, 0],
        aspect: 1.33,
        chapterIndex: 3,
      });
    },
    [openPhoto]
  );

  const stepChapterRef = useRef(stepChapter);
  useEffect(() => {
    stepChapterRef.current = stepChapter;
  }, [stepChapter]);

  // Reverse Hyperspace Return to Multiverse Hub (coordinated by PortalTransitionController)
  const triggerReturnToMultiverse = useCallback(() => {
    if (isReturningRef.current || transitionController.isTransitioning()) return;

    if (!use3D || !engineRef.current) {
      onFallbackReturnRef.current();
      return;
    }

    const tid = transitionController.begin({
      targetView: 'landing',
      label: 'Multiverse Hub',
      warpSfx: () => audioEngine.playReverseWarp(293.66),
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
    }
  }, [use3D]);

  const triggerReturnRef = useRef(triggerReturnToMultiverse);
  useEffect(() => {
    triggerReturnRef.current = triggerReturnToMultiverse;
  }, [triggerReturnToMultiverse]);

  // Mount 120Hz MemoryUniverseEngine once
  useEffect(() => {
    if (!use3D) return;
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new MemoryUniverseEngine(host, {
      onPhotoHoverChange: (photo) => {
        if (photo) audioEngine.playPortalHover(392);
      },
      onPhotoSelect: (photo) => {
        audioEngine.playPhotoSelect();
        setSelectedPhoto(photo);
      },
      onReturnPortalHoverChange: (hovered) => {
        if (hovered) audioEngine.playPortalHover(440);
      },
      onReturnPortalClick: () => {
        triggerReturnRef.current();
      },
      onReturnPortalProjected: (x, y, visible) => {
        const el = returnAnchorRef.current;
        if (!el) return;
        if (!visible || isReturningRef.current) {
          if (el.style.opacity !== '0') {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          }
          return;
        }
        const cx = Math.max(130, Math.min(window.innerWidth - 130, x));
        const cy = Math.max(120, Math.min(window.innerHeight - 155, y));
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
      },
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [use3D]);

  // One-by-one step scroll, touch swipe, and keyboard controls (including lightbox keys)
  useEffect(() => {
    if (!use3D) return;

    const onWheel = (e: WheelEvent) => {
      if (selectedPhotoRef.current) return;
      e.preventDefault();
      if (isReturningRef.current) return;

      const now = performance.now();
      if (now < stepCooldownUntilRef.current) {
        wheelAccumRef.current = 0;
        return;
      }
      if (now - lastWheelTsRef.current > 180) wheelAccumRef.current = 0;
      lastWheelTsRef.current = now;
      wheelAccumRef.current += e.deltaY;

      if (wheelAccumRef.current >= 26) stepChapterRef.current(1);
      else if (wheelAccumRef.current <= -26) stepChapterRef.current(-1);
    };

    let tStartX = 0;
    let tStartY = 0;
    let tTarget: EventTarget | null = null;
    let tConsumed = false;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      tStartX = e.touches[0].clientX;
      tStartY = e.touches[0].clientY;
      tTarget = e.target;
      tConsumed = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (tConsumed || selectedPhotoRef.current || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - tStartX;
      const dy = e.touches[0].clientY - tStartY;
      if (Math.abs(dy) < 42 || Math.abs(dy) < Math.abs(dx) * 1.25) return;
      // Never hijack finger scrolling inside story cards, photo reels, or audio drawer!
      if (isTargetInsideInteractiveOrScrollable(tTarget, dy)) return;
      tConsumed = true;
      stepChapterRef.current(dy < 0 ? 1 : -1);
    };

    const onTouchCancel = () => {
      tConsumed = true;
      tTarget = null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (selectedPhotoRef.current) {
        if (e.key === 'Escape') closePhoto();
        else if (e.key === 'ArrowRight') cycleLightboxPhoto(1);
        else if (e.key === 'ArrowLeft') cycleLightboxPhoto(-1);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        stepChapterRef.current(1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        stepChapterRef.current(-1);
      } else if (e.key === 'Enter' && chapterIdxRef.current === TOTAL_CHAPTERS - 1) {
        e.preventDefault();
        triggerReturnRef.current();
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
  }, [use3D, closePhoto, cycleLightboxPhoto]);

  const currentChapter = MEMORY_CHAPTERS[chapterIdx];
  const reelSlides = [...YEAR_MEMORY_SLIDES, ...YEAR_MEMORY_SLIDES];

  // ============================================================================
  // ACCESSIBLE REDUCED-MOTION / NON-WEBGL FALLBACK
  // ============================================================================
  if (!use3D) {
    return (
      <div className="mem-fallback-root">
        <header className="mem-topbar">
          <div className="mem-topbar-group">
            <button type="button" className="mem-return-pill" onClick={triggerReturnToMultiverse}>
              <RotateCcw size={13} />
              <span>Return to Multiverse</span>
            </button>
          </div>
          <span className="mem-chapter-badge">THE MEMORY UNIVERSE</span>
        </header>

        <main className="mem-fallback-container">
          <section className="mem-intro-wrap">
            <div>
              <div className="mem-kicker">
                <span className="mem-kicker-bar" />
                <span>The Person Behind the Universe</span>
              </div>
              <h1 className="mem-display-title">{portfolioData.personal.name}</h1>
              <p className="mem-persona-line">Socially Awkward or Awkwardly Social ?</p>
              <p className="mem-intro-quote">{portfolioData.personal.extraSubTitle}</p>
            </div>
            <button
              type="button"
              className="mem-intro-photo-btn"
              onClick={() => openPhoto(MEMORY_PHOTOGRAPHS[0])}
            >
              <div className="mem-intro-photo-frame">
                <img
                  src={portfolioData.personal.avatarUrl}
                  alt={portfolioData.personal.name}
                  className="mem-intro-photo-img"
                />
              </div>
            </button>
          </section>

          <section className="mem-story-column" style={{ maxWidth: 'none' }}>
            <div className="mem-kicker">
              <span className="mem-kicker-bar" />
              <span>Introduction</span>
            </div>
            <h2 className="mem-chapter-heading">About Me</h2>
            {portfolioData.personal.aboutParagraphs.map((para, idx) => (
              <p key={idx} className="mem-prose">
                {para}
              </p>
            ))}
            <div className="mem-action-row">
              <a
                href={portfolioData.personal.resumeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mem-btn-warm"
              >
                <FileText size={15} />
                <span>View My Resume / CV</span>
              </a>
              <button
                type="button"
                className="mem-photo-chip"
                onClick={() => openPhoto(MEMORY_PHOTOGRAPHS[1])}
              >
                <img
                  src={MEMORY_PHOTOGRAPHS[1].imageUrl}
                  alt={MEMORY_PHOTOGRAPHS[1].title}
                  className="mem-photo-chip-thumb"
                />
                <span>Inspect Portrait</span>
              </button>
            </div>
          </section>

          <section className="mem-reel-shell" style={{ width: '100%' }}>
            <div className="mem-reel-heading-wrap">
              <div className="mem-kicker">
                <span className="mem-kicker-bar" />
                <span>Through the Years</span>
              </div>
            </div>
            <div className="mem-reel-viewport">
              <div className="mem-reel-track">
                {YEAR_MEMORY_SLIDES.map((slide) => {
                  const isPlaceholder =
                    Boolean(missingImages[slide.id]) ||
                    (slide.isPlaceholder && missingImages[slide.id] !== false);
                  return (
                    <div key={slide.id} className="mem-reel-card">
                      <span className="mem-slide-year-badge">{slide.yearLabel}</span>
                      {!isPlaceholder ? (
                        <button
                          type="button"
                          className="mem-slide-photo-btn"
                          onClick={() => openYearSlideLightbox(slide)}
                        >
                          <img src={slide.imageUrl} alt={slide.yearLabel} className="mem-slide-img" />
                        </button>
                      ) : (
                        <div className="mem-slide-placeholder">
                          <Camera size={24} color="#fbbf24" />
                          <span className="mem-placeholder-year">{slide.yearLabel}</span>
                          <span className="mem-placeholder-path">{slide.placeholderPath}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </main>

        {selectedPhoto && (
          <div className="mem-lightbox-backdrop" onClick={closePhoto}>
            <div className="mem-lightbox-card" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="mem-lightbox-close" onClick={closePhoto} aria-label="Close photograph">
                <X size={18} />
              </button>
              <div className="mem-lightbox-media">
                <img src={selectedPhoto.imageUrl} alt={selectedPhoto.title} className="mem-lightbox-img" />
              </div>
              <div>
                <h3 className="mem-chapter-heading">{selectedPhoto.title}</h3>
                <p className="mem-persona-line" style={{ fontSize: '1.05rem' }}>{selectedPhoto.subtitle}</p>
                <p className="mem-prose">{selectedPhoto.associatedText}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // FULL 120HZ 3D MEMORY UNIVERSE EXPERIENCE
  // ============================================================================
  return (
    <div className="mem-root">
      {/* Real-Time 3D Memory Universe WebGL Canvas */}
      <div ref={canvasHostRef} className="mem-canvas-host" aria-hidden="true" />
      <div className="mem-atmosphere-veil" aria-hidden="true" />

      {/* Top Navigation */}
      <header className="mem-topbar">
        <div className="mem-topbar-group">
          <button
            type="button"
            className="mem-return-pill"
            onClick={triggerReturnToMultiverse}
            disabled={isReturning}
          >
            <RotateCcw size={13} />
            <span>Multiverse Hub</span>
          </button>
        </div>

        <span className="mem-chapter-badge">
          MEMORY UNIVERSE · CHAPTER {currentChapter.code}
        </span>
      </header>

      {/* Active Chapter Foreground Storytelling */}
      <div className="mem-stage">
        <AnimatePresence mode="wait">
          {!isReturning && currentChapter.kind === 'intro' && (
            <motion.div
              key="ch-intro"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -24 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="mem-intro-wrap"
            >
              <div>
                <div className="mem-kicker">
                  <span className="mem-kicker-bar" />
                  <span>{currentChapter.kicker}</span>
                </div>
                <h1 className="mem-display-title">{portfolioData.personal.name}</h1>
                <p className="mem-persona-line">Socially Awkward or Awkwardly Social ?</p>
                <p className="mem-intro-quote">{portfolioData.personal.extraSubTitle}</p>

                <div className="mem-action-row">
                  <button type="button" className="mem-btn-warm" onClick={() => goToChapter(1)}>
                    <span>Explore Memories</span>
                    <ArrowRight size={15} />
                  </button>
                  <a
                    href={portfolioData.personal.resumeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mem-btn-subtle"
                  >
                    <FileText size={14} />
                    <span>Resume / CV</span>
                  </a>
                </div>
              </div>

              <button
                type="button"
                className="mem-intro-photo-btn"
                onClick={() => openPhoto(MEMORY_PHOTOGRAPHS[0])}
                aria-label="Inspect full-screen photograph of Aarya Joshi"
              >
                <div className="mem-intro-photo-frame">
                  <img
                    src={portfolioData.personal.avatarUrl}
                    alt={portfolioData.personal.name}
                    className="mem-intro-photo-img"
                    decoding="async"
                  />
                  <span className="mem-intro-photo-hint">
                    <Expand size={11} />
                    <span>Expand Portrait</span>
                  </span>
                </div>
              </button>
            </motion.div>
          )}

          {!isReturning && currentChapter.kind === 'story' && (
            <motion.div
              key={`ch-story-${currentChapter.index}`}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -24 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className={`mem-story-shell ${currentChapter.index === 1 ? 'align-left' : 'align-right'}`}
            >
              <div className="mem-story-column">
                <div className="mem-kicker">
                  <span className="mem-kicker-bar" />
                  <span>{currentChapter.kicker}</span>
                </div>
                <h2 className="mem-chapter-heading">{currentChapter.title}</h2>
                <p className="mem-prose">{currentChapter.paragraph}</p>

                <div className="mem-action-row">
                  {currentChapter.photoId && (() => {
                    const photo = MEMORY_PHOTOGRAPHS.find((p) => p.id === currentChapter.photoId);
                    if (!photo) return null;
                    return (
                      <button
                        type="button"
                        className="mem-photo-chip"
                        onClick={() => openPhoto(photo)}
                      >
                        <img
                          src={photo.imageUrl}
                          alt={photo.title}
                          className="mem-photo-chip-thumb"
                          loading="lazy"
                        />
                        <span>Inspect Floating Photo</span>
                        <Expand size={12} />
                      </button>
                    );
                  })()}

                  {currentChapter.index === 2 && (
                    <>
                      <a
                        href={portfolioData.personal.resumeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mem-btn-subtle"
                      >
                        <FileText size={13} />
                        <span>View My Resume / CV</span>
                      </a>
                      <a
                        href={`https://mail.google.com/mail/?view=cm&fs=1&to=${portfolioData.personal.email}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mem-btn-subtle"
                        aria-label="Email Aarya"
                      >
                        <Mail size={13} />
                        <span>Email</span>
                      </a>
                      {portfolioData.socials.github && (
                        <a
                          href={portfolioData.socials.github}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mem-btn-subtle"
                          aria-label="GitHub Profile"
                        >
                          <GithubIcon size={14} />
                        </a>
                      )}
                      {portfolioData.socials.linkedin && (
                        <a
                          href={portfolioData.socials.linkedin}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mem-btn-subtle"
                          aria-label="LinkedIn Profile"
                        >
                          <LinkedinIcon size={14} />
                        </a>
                      )}
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {!isReturning && currentChapter.kind === 'timeline' && (
            <motion.div
              key="ch-years-reel"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="mem-reel-shell"
            >
              <div className="mem-reel-heading-wrap">
                <div className="mem-kicker" style={{ marginBottom: '0.35rem' }}>
                  <span className="mem-kicker-bar" />
                  <span>{currentChapter.kicker}</span>
                </div>
                <h2 className="mem-chapter-heading" style={{ marginBottom: 0 }}>
                  {currentChapter.title}
                </h2>
              </div>

              {/* Seamless Infinite Sliding Photo Reel (Pauses gently on hover) */}
              <div className="mem-reel-viewport" aria-label="Sliding photographs through the years">
                <div className="mem-reel-track">
                  {reelSlides.map((slide, idx) => {
                    const isPlaceholder =
                      Boolean(missingImages[slide.id]) ||
                      (slide.isPlaceholder && missingImages[slide.id] !== false);
                    return (
                      <div key={`${slide.id}-${idx}`} className="mem-reel-card">
                        <span className="mem-slide-year-badge">{slide.yearLabel}</span>

                        {!isPlaceholder ? (
                          <button
                            type="button"
                            className="mem-slide-photo-btn"
                            onClick={() => openYearSlideLightbox(slide)}
                            aria-label={`Expand ${slide.yearLabel} photograph`}
                          >
                            <img
                              src={slide.imageUrl}
                              alt={slide.yearLabel}
                              className="mem-slide-img"
                              loading="lazy"
                              onError={() =>
                                setMissingImages((prev) => ({ ...prev, [slide.id]: true }))
                              }
                            />
                            <span className="mem-intro-photo-hint">
                              <Expand size={11} />
                              <span>Expand</span>
                            </span>
                          </button>
                        ) : (
                          <>
                            {/* Auto-detect if real image file was placed into public/memories/ */}
                            {idx < YEAR_MEMORY_SLIDES.length && (
                              <img
                                src={slide.imageUrl}
                                alt=""
                                style={{ display: 'none' }}
                                onLoad={() =>
                                  setMissingImages((prev) => ({ ...prev, [slide.id]: false }))
                                }
                                onError={() =>
                                  setMissingImages((prev) => ({ ...prev, [slide.id]: true }))
                                }
                              />
                            )}
                            <div className="mem-slide-placeholder">
                              <Camera size={24} color="#fbbf24" />
                              <span className="mem-placeholder-year">{slide.yearLabel}</span>
                              <span className="mem-placeholder-path">{slide.placeholderPath}</span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Visually Integrated 3D Return Portal Under-Portal Label (Chapter V) */}
      <button
        ref={returnAnchorRef}
        type="button"
        className="mem-return-anchor"
        style={{ opacity: 0, pointerEvents: 'none' }}
        onClick={triggerReturnToMultiverse}
        aria-label="Enter Return Portal back to the Multiverse Hub"
      >
        <div className="mem-return-cluster">
          <span className="mv-portal-sector" style={{ color: '#fbbf24' }}>
            REVERSE GATEWAY
          </span>
          <span className="mv-portal-title" style={{ fontSize: 'clamp(1.15rem, 2.2vw, 1.85rem)' }}>
            Return to Multiverse
          </span>
          <span className="mv-portal-sub">
            Click or tap gateway to resume your multiverse journey
          </span>
        </div>
      </button>

      {/* Right-Side Roman Numeral Chapter Rail */}
      <nav className="mem-chapter-rail" aria-label="Memory Chapters">
        {MEMORY_CHAPTERS.map((ch) => (
          <button
            key={ch.code}
            type="button"
            className={`mem-rail-btn ${chapterIdx === ch.index ? 'is-active' : ''}`}
            onClick={() => goToChapter(ch.index)}
            aria-label={`Chapter ${ch.code}: ${ch.title}`}
          >
            <span>{ch.code}</span>
            <span className="mem-rail-dot" />
          </button>
        ))}
      </nav>

      {/* Bottom Step Controls */}
      {!isReturning && (
        <div className="mem-bottom-nav" aria-label="Chapter Navigation">
          <button
            type="button"
            className="mem-step-btn"
            disabled={chapterIdx === 0}
            onClick={() => stepChapter(-1)}
            aria-label="Previous Memory Chapter"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="mem-step-label">
            {currentChapter.code} · {currentChapter.title}
          </span>
          <button
            type="button"
            className="mem-step-btn"
            disabled={chapterIdx === TOTAL_CHAPTERS - 1}
            onClick={() => stepChapter(1)}
            aria-label="Next Memory Chapter"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      {/* Reverse Warp Status Label */}
      {isReturning && (
        <div className="mv-hyperspace-label" role="status" aria-live="polite">
          <div className="mv-hyperspace-kicker">Reverse Hyperspace Engaged</div>
          <div className="mv-hyperspace-dest">Multiverse Hub</div>
        </div>
      )}

      {/* Immersive Full-Screen Interactive Photograph Lightbox */}
      <AnimatePresence>
        {selectedPhoto && (
          <motion.div
            key="mem-lightbox"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
            className="mem-lightbox-backdrop"
            onClick={closePhoto}
            role="dialog"
            aria-modal="true"
            aria-label={`Inspect photograph: ${selectedPhoto.title}`}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              className="mem-lightbox-card"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="mem-lightbox-close"
                onClick={closePhoto}
                aria-label="Close full-screen view"
              >
                <X size={18} />
              </button>

              <div className="mem-lightbox-media">
                <img
                  src={selectedPhoto.imageUrl}
                  alt={selectedPhoto.title}
                  className="mem-lightbox-img"
                />
              </div>

              <div>
                <div className="mem-kicker">
                  <span className="mem-kicker-bar" />
                  <span>Memory Frame</span>
                </div>
                <h3 className="mem-chapter-heading" style={{ marginBottom: '0.5rem' }}>
                  {selectedPhoto.title}
                </h3>
                <p className="mem-persona-line" style={{ fontSize: '1.05rem', marginBottom: '1rem' }}>
                  {selectedPhoto.subtitle}
                </p>
                <p className="mem-prose">{selectedPhoto.associatedText}</p>

                <div className="mem-action-row">
                  <button
                    type="button"
                    className="mem-btn-subtle"
                    onClick={() => cycleLightboxPhoto(-1)}
                  >
                    <ArrowLeft size={14} />
                    <span>Previous Photo</span>
                  </button>
                  <button
                    type="button"
                    className="mem-btn-subtle"
                    onClick={() => cycleLightboxPhoto(1)}
                  >
                    <span>Next Photo</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
