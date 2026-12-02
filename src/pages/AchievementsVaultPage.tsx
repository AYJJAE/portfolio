import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Layers,
  List,
  Maximize2,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  FIRST_PROJECT_STOP,
  RETURN_PORTAL_STOP,
  VAULT_EXHIBITS,
  type VaultExhibitStop,
} from '../config/legacyVault';
import { portfolioData } from '../config/portfolio';
import { GithubIcon } from '../components/BrandIcons';
import { LegacyVaultEngine } from '../three/LegacyVaultEngine';
import { isWebGLAvailable } from '../three/UniverseEngine';
import { isTargetInsideInteractiveOrScrollable } from '../three/gpuQuality';
import { transitionController } from '../controllers/PortalTransitionController';
import { audioEngine } from '../audio/AudioEngine';
import './AchievementsVaultPage.css';

interface AchievementsVaultPageProps {
  reducedMotion: boolean;
  onReturnMidpoint: () => void;
  onFallbackReturn: () => void;
}

const TOTAL_STOPS = VAULT_EXHIBITS.length;

export const AchievementsVaultPage: React.FC<AchievementsVaultPageProps> = ({
  reducedMotion,
  onReturnMidpoint,
  onFallbackReturn,
}) => {
  const [webglSupported] = useState<boolean>(() => isWebGLAvailable());
  const use3D = webglSupported && !reducedMotion;

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<LegacyVaultEngine | null>(null);
  const returnAnchorRef = useRef<HTMLButtonElement | null>(null);

  const [stopIndex, setStopIndex] = useState(0);
  const stopIndexRef = useRef(0);
  const [introPlaying, setIntroPlaying] = useState(use3D);
  const [indexOpen, setIndexOpen] = useState(false);
  const [inspectedExhibit, setInspectedExhibit] = useState<VaultExhibitStop | null>(null);
  const [isReturning, setIsReturning] = useState(false);

  const inspectedRef = useRef<VaultExhibitStop | null>(null);
  const indexOpenRef = useRef(false);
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
    inspectedRef.current = inspectedExhibit;
  }, [inspectedExhibit]);

  useEffect(() => {
    indexOpenRef.current = indexOpen;
  }, [indexOpen]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      audioEngine.playVaultArrival();
    }, 140);
    return () => window.clearTimeout(t);
  }, []);

  const skipGrandArrival = useCallback(() => {
    engineRef.current?.skipIntro();
    setIntroPlaying(false);
  }, []);

  const openInspector = useCallback((exhibit: VaultExhibitStop) => {
    if (exhibit.wing !== 'projects') return;
    audioEngine.playExhibitSelect();
    setInspectedExhibit(exhibit);
  }, []);

  const closeInspector = useCallback(() => {
    audioEngine.playPhotoClose();
    setInspectedExhibit(null);
  }, []);

  const goToStop = useCallback((nextIdx: number) => {
    if (isReturningRef.current) return;
    const clamped = Math.max(0, Math.min(TOTAL_STOPS - 1, nextIdx));
    const prevWing = VAULT_EXHIBITS[stopIndexRef.current]?.wing;
    const nextWing = VAULT_EXHIBITS[clamped]?.wing;

    if (prevWing !== nextWing) {
      audioEngine.playChamberShift();
    } else {
      audioEngine.playPortalHover(293.66 + (clamped % 5) * 32);
    }

    stopIndexRef.current = clamped;
    setStopIndex(clamped);
    setIntroPlaying(false);
    setIndexOpen(false);
    engineRef.current?.setProgress(VAULT_EXHIBITS[clamped].splineStop);
  }, []);

  const stepStop = useCallback(
    (dir: 1 | -1) => {
      if (isReturningRef.current || inspectedRef.current || indexOpenRef.current) return;
      const now = performance.now();
      if (now < stepCooldownUntilRef.current) return;
      const next = stopIndexRef.current + dir;
      if (next < 0 || next >= TOTAL_STOPS) return;
      stepCooldownUntilRef.current = now + 560;
      wheelAccumRef.current = 0;
      goToStop(next);
    },
    [goToStop]
  );

  const stepStopRef = useRef(stepStop);
  useEffect(() => {
    stepStopRef.current = stepStop;
  }, [stepStop]);

  const cycleInspector = useCallback((dir: 1 | -1) => {
    setInspectedExhibit((curr) => {
      if (!curr) return null;
      const inspectables = VAULT_EXHIBITS.filter((v) => v.wing === 'projects');
      const pos = inspectables.findIndex((v) => v.id === curr.id);
      if (pos === -1) return curr;
      const next = inspectables[(pos + dir + inspectables.length) % inspectables.length];
      stopIndexRef.current = next.stopIndex;
      setStopIndex(next.stopIndex);
      engineRef.current?.setProgress(next.splineStop);
      audioEngine.playExhibitSelect();
      return next;
    });
  }, []);

  const triggerReturnToMultiverse = useCallback(() => {
    if (isReturningRef.current || transitionController.isTransitioning()) return;

    if (!use3D || !engineRef.current) {
      onFallbackReturnRef.current();
      return;
    }

    const tid = transitionController.begin({
      targetView: 'landing',
      label: 'Multiverse Hub',
      warpSfx: () => audioEngine.playReverseWarp(246.94),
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
      setInspectedExhibit(null);
      setIndexOpen(false);
    } else {
      transitionController.finish(tid);
    }
  }, [use3D]);

  const triggerReturnRef = useRef(triggerReturnToMultiverse);
  useEffect(() => {
    triggerReturnRef.current = triggerReturnToMultiverse;
  }, [triggerReturnToMultiverse]);

  // Mount 120Hz LegacyVaultEngine once
  useEffect(() => {
    if (!use3D) return;
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new LegacyVaultEngine(host, 0, false, {
      onIntroComplete: () => {
        setIntroPlaying(false);
      },
      onExhibitHoverChange: (exhibit) => {
        if (exhibit) audioEngine.playPortalHover(329.63);
      },
      onExhibitSelect: (exhibit) => {
        stopIndexRef.current = exhibit.stopIndex;
        setStopIndex(exhibit.stopIndex);
        engine.setProgress(exhibit.splineStop);
        audioEngine.playExhibitSelect();
        setInspectedExhibit(exhibit);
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

  // One-by-one step-scroll, touch swipe, and keyboard controls
  useEffect(() => {
    if (!use3D) return;

    const onWheel = (e: WheelEvent) => {
      if (inspectedRef.current || indexOpenRef.current) return;

      const target = e.target as HTMLElement | null;
      const scrollPlaque = target?.closest('.vault-plaque') as HTMLElement | null;
      if (scrollPlaque && scrollPlaque.scrollHeight > scrollPlaque.clientHeight + 4) {
        const atTop = scrollPlaque.scrollTop <= 2;
        const atBottom =
          scrollPlaque.scrollTop + scrollPlaque.clientHeight >= scrollPlaque.scrollHeight - 2;
        if ((e.deltaY > 0 && !atBottom) || (e.deltaY < 0 && !atTop)) return;
      }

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

      if (wheelAccumRef.current >= 26) stepStopRef.current(1);
      else if (wheelAccumRef.current <= -26) stepStopRef.current(-1);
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
      if (tConsumed || inspectedRef.current || indexOpenRef.current || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - tStartX;
      const dy = e.touches[0].clientY - tStartY;
      if (Math.abs(dy) < 42 || Math.abs(dy) < Math.abs(dx) * 1.25) return;
      // Never hijack finger scrolling inside project plaques, drawers, or audio controls!
      if (isTargetInsideInteractiveOrScrollable(tTarget, dy)) return;
      tConsumed = true;
      stepStopRef.current(dy < 0 ? 1 : -1);
    };

    const onTouchCancel = () => {
      tConsumed = true;
      tTarget = null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (inspectedRef.current) {
        if (e.key === 'Escape') closeInspector();
        else if (e.key === 'ArrowRight') cycleInspector(1);
        else if (e.key === 'ArrowLeft') cycleInspector(-1);
        return;
      }
      if (indexOpenRef.current) {
        if (e.key === 'Escape') setIndexOpen(false);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        stepStopRef.current(1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        stepStopRef.current(-1);
      } else if (e.key === 'Enter') {
        const cur = VAULT_EXHIBITS[stopIndexRef.current];
        if (cur?.wing === 'return') {
          e.preventDefault();
          triggerReturnRef.current();
        } else if (cur?.wing === 'projects') {
          e.preventDefault();
          openInspector(cur);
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
  }, [use3D, closeInspector, cycleInspector, openInspector]);

  const activeExhibit = VAULT_EXHIBITS[stopIndex] ?? VAULT_EXHIBITS[0];
  const projectExhibits = VAULT_EXHIBITS.filter((v) => v.wing === 'projects');

  // ============================================================================
  // ACCESSIBLE REDUCED-MOTION / NON-WEBGL FALLBACK
  // ============================================================================
  if (!use3D) {
    return (
      <div className="vault-fallback-root">
        <header className="vault-topbar">
          <div className="vault-topbar-left">
            <button type="button" className="vault-pill-btn" onClick={triggerReturnToMultiverse}>
              <RotateCcw size={13} />
              <span>Multiverse Hub</span>
            </button>
          </div>
          <span className="vault-plaque-code">THE LEGACY VAULT</span>
        </header>

        <main className="vault-fallback-container">
          <section className="vault-atrium-wrap" style={{ margin: '0 auto' }}>
            <div className="vault-kicker">
              <span className="vault-kicker-line" />
              <span>The Legacy Vault</span>
            </div>
            <h1 className="vault-monument-title">Previous Projects</h1>
            <p className="vault-atrium-sub">
              A curated collection of live production applications and platforms I have built.
            </p>
          </section>

          <section>
            <div className="vault-kicker">
              <span className="vault-kicker-line" />
              <span>The Engineering Archive ({portfolioData.projects.length})</span>
            </div>
            <div className="vault-fallback-grid">
              {projectExhibits.map((ex) => {
                const p = ex.project!;
                return (
                  <article key={ex.id} className={`vault-plaque ${p.isPeak ? 'is-gold' : ''}`}>
                    <div className="vault-plaque-meta">
                      <span className="vault-plaque-code">
                        {ex.code} · {p.category}
                      </span>
                      {p.isPeak && <span className="vault-flagship-tag">★ Flagship</span>}
                    </div>
                    <h2 className="vault-plaque-title">{p.title}</h2>
                    <p className="vault-plaque-desc">{p.description}</p>
                    <div className="vault-tags">
                      {p.tags.map((t) => (
                        <span key={t} className="vault-tag">
                          {t}
                        </span>
                      ))}
                    </div>
                    <div className="vault-plaque-actions">
                      {p.demoUrl && (
                        <a
                          href={p.demoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="vault-btn-gold"
                        >
                          <span>Live Demo</span>
                          <ExternalLink size={13} />
                        </a>
                      )}
                      {p.githubUrl && (
                        <a
                          href={p.githubUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="vault-btn-silver"
                        >
                          <GithubIcon size={14} />
                          <span>Repository</span>
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </main>
      </div>
    );
  }

  // ============================================================================
  // FULL 120HZ 3D LEGACY VAULT — PREVIOUS PROJECTS
  // ============================================================================
  return (
    <div className="vault-root">
      <div ref={canvasHostRef} className="vault-canvas-host" aria-hidden="true" />
      <div className="vault-vignette" aria-hidden="true" />

      {/* Top Museum Bar + Navigation Switcher + Index Trigger */}
      <header className="vault-topbar">
        <div className="vault-topbar-left">
          <button
            type="button"
            className="vault-pill-btn"
            onClick={triggerReturnToMultiverse}
            disabled={isReturning}
          >
            <RotateCcw size={13} />
            <span>Multiverse</span>
          </button>
        </div>

        <nav className="vault-wing-switcher" aria-label="Legacy Vault Sections">
          <button
            type="button"
            className={`vault-wing-tab ${activeExhibit.wing === 'atrium' ? 'is-active' : ''}`}
            onClick={() => goToStop(0)}
          >
            Atrium
          </button>
          <button
            type="button"
            className={`vault-wing-tab ${activeExhibit.wing === 'projects' ? 'is-active' : ''}`}
            onClick={() => goToStop(FIRST_PROJECT_STOP)}
          >
            Engineering Archive ({portfolioData.projects.length})
          </button>
          <button
            type="button"
            className={`vault-wing-tab ${activeExhibit.wing === 'return' ? 'is-active' : ''}`}
            onClick={() => goToStop(RETURN_PORTAL_STOP)}
          >
            Return Gate
          </button>
        </nav>

        <div className="vault-topbar-right">
          {introPlaying && (
            <button type="button" className="vault-pill-btn" onClick={skipGrandArrival}>
              <span>Skip Intro</span>
            </button>
          )}
          <button
            type="button"
            className="vault-pill-btn"
            onClick={() => {
              audioEngine.playPortalHover(440);
              setIndexOpen(true);
            }}
            aria-label="Open Project Archive Index"
          >
            <List size={13} />
            <span>Index</span>
          </button>
        </div>
      </header>

      {/* Active Exhibition Stage */}
      <div className="vault-stage">
        <AnimatePresence mode="wait">
          {/* GRAND ARRIVAL ATRIUM */}
          {!isReturning && activeExhibit.wing === 'atrium' && (
            <motion.div
              key="vault-atrium"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -24 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="vault-atrium-wrap"
            >
              <div className="vault-kicker">
                <span className="vault-kicker-line" />
                <span>The Legacy Vault · Engineering Archive</span>
              </div>
              <h1 className="vault-monument-title">Previous Projects</h1>
              <p className="vault-atrium-sub">
                A curated collection of live production applications and platforms I have built.
              </p>

              <div className="vault-action-row">
                <button
                  type="button"
                  className="vault-btn-gold"
                  onClick={() => goToStop(FIRST_PROJECT_STOP)}
                >
                  <Layers size={15} />
                  <span>Enter Engineering Archive</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </motion.div>
          )}

          {/* THE ENGINEERING ARCHIVE (ALL 9 PROJECTS) */}
          {!isReturning && activeExhibit.wing === 'projects' && activeExhibit.project && (
            <motion.div
              key={activeExhibit.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className={`vault-exhibit-shell ${
                activeExhibit.worldPosition[0] < 0 ? 'align-right' : 'align-left'
              }`}
            >
              <article className={`vault-plaque ${activeExhibit.project.isPeak ? 'is-gold' : ''}`}>
                <div className="vault-plaque-meta">
                  <span className="vault-plaque-code">
                    {activeExhibit.code} · {activeExhibit.project.category}
                  </span>
                  {activeExhibit.project.isPeak && (
                    <span className="vault-flagship-tag">
                      <Sparkles size={10} />
                      <span>Flagship</span>
                    </span>
                  )}
                </div>

                <h2 className="vault-plaque-title">{activeExhibit.project.title}</h2>
                <p className="vault-plaque-desc">{activeExhibit.project.description}</p>

                <div className="vault-tags">
                  {activeExhibit.project.tags.map((tag) => (
                    <span key={tag} className="vault-tag">
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="vault-plaque-actions">
                  {activeExhibit.project.demoUrl && (
                    <a
                      href={activeExhibit.project.demoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="vault-btn-gold"
                    >
                      <span>Live Deployment</span>
                      <ExternalLink size={13} />
                    </a>
                  )}
                  {activeExhibit.project.githubUrl && (
                    <a
                      href={activeExhibit.project.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="vault-btn-silver"
                    >
                      <GithubIcon size={14} />
                      <span>Source</span>
                    </a>
                  )}
                  <button
                    type="button"
                    className="vault-btn-silver"
                    onClick={() => openInspector(activeExhibit)}
                  >
                    <Maximize2 size={13} />
                    <span>Inspect Artifact</span>
                  </button>
                </div>
              </article>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Return Portal Under-Portal Label */}
      <button
        ref={returnAnchorRef}
        type="button"
        className="vault-return-anchor"
        style={{ opacity: 0, pointerEvents: 'none' }}
        onClick={triggerReturnToMultiverse}
        aria-label="Enter Return Portal back to the Multiverse Hub"
      >
        <div className="mem-return-cluster">
          <span className="mv-portal-sector" style={{ color: '#e5c158' }}>
            VAULT EXIT · REVERSE GATEWAY
          </span>
          <span className="mv-portal-title" style={{ fontSize: 'clamp(1.15rem, 2.2vw, 1.85rem)' }}>
            Return to Multiverse
          </span>
          <span className="mv-portal-sub">
            Click or tap gateway to resume your multiverse journey
          </span>
        </div>
      </button>

      {/* Bottom Exhibit Stepper */}
      {!isReturning && (
        <div className="vault-bottom-nav" aria-label="Vault Exhibit Stepper">
          <button
            type="button"
            className="vault-step-btn"
            disabled={stopIndex === 0}
            onClick={() => stepStop(-1)}
            aria-label="Previous Project Exhibit"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="vault-step-label">
            {activeExhibit.code} · {activeExhibit.title}
          </span>
          <button
            type="button"
            className="vault-step-btn"
            disabled={stopIndex === TOTAL_STOPS - 1}
            onClick={() => stepStop(1)}
            aria-label="Next Project Exhibit"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      {/* Reverse Warp Status Label */}
      {isReturning && (
        <div className="mv-hyperspace-label" role="status" aria-live="polite">
          <div className="mv-hyperspace-kicker">Vault Exit Engaged</div>
          <div className="mv-hyperspace-dest">Multiverse Hub</div>
        </div>
      )}

      {/* Accessible Slide-Over Archive Index Drawer */}
      <AnimatePresence>
        {indexOpen && (
          <motion.div
            key="vault-index"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="vault-index-backdrop"
            onClick={() => setIndexOpen(false)}
          >
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="vault-index-drawer"
              onClick={(e) => e.stopPropagation()}
              aria-label="Previous Projects Directory"
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="vault-plaque-code">PREVIOUS PROJECTS DIRECTORY</span>
                <button
                  type="button"
                  className="vault-step-btn"
                  onClick={() => setIndexOpen(false)}
                  aria-label="Close directory"
                >
                  <X size={16} />
                </button>
              </div>

              <button
                type="button"
                className={`vault-index-item ${stopIndex === 0 ? 'is-active' : ''}`}
                onClick={() => goToStop(0)}
              >
                <span>Grand Arrival Atrium</span>
                <span className="vault-plaque-code">00</span>
              </button>

              <div className="vault-index-section-label">
                Engineering Archive ({projectExhibits.length})
              </div>
              {projectExhibits.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  className={`vault-index-item ${stopIndex === ex.stopIndex ? 'is-active' : ''}`}
                  onClick={() => goToStop(ex.stopIndex)}
                >
                  <span>
                    {ex.title}
                    {ex.project?.isPeak ? ' ★' : ''}
                  </span>
                  <span className="vault-plaque-code">{ex.code}</span>
                </button>
              ))}

              <div className="vault-index-section-label">Multiverse Exit</div>
              <button
                type="button"
                className={`vault-index-item ${stopIndex === RETURN_PORTAL_STOP ? 'is-active' : ''}`}
                onClick={() => goToStop(RETURN_PORTAL_STOP)}
              >
                <span>Return Portal to Multiverse</span>
                <span className="vault-plaque-code">EXIT</span>
              </button>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-Screen Cinematic Project Artifact Inspector */}
      <AnimatePresence>
        {inspectedExhibit?.project && (
          <motion.div
            key="vault-inspector"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="vault-modal-backdrop"
            onClick={closeInspector}
            role="dialog"
            aria-modal="true"
            aria-label={`Inspect ${inspectedExhibit.title}`}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.93, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="vault-modal-card"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="vault-modal-close"
                onClick={closeInspector}
                aria-label="Close inspector"
              >
                <X size={18} />
              </button>

              <div className="vault-kicker" style={{ marginBottom: '0.6rem' }}>
                <span className="vault-kicker-line" />
                <span>
                  ENGINEERING ARCHIVE · {inspectedExhibit.code} · {inspectedExhibit.project.category}
                </span>
              </div>
              <h2
                className="vault-plaque-title"
                style={{ fontSize: 'clamp(1.8rem, 3.6vw, 2.8rem)' }}
              >
                {inspectedExhibit.project.title}
                {inspectedExhibit.project.isPeak ? ' ★' : ''}
              </h2>
              <p className="vault-plaque-desc" style={{ fontSize: '0.98rem' }}>
                {inspectedExhibit.project.description}
              </p>

              <div className="vault-tags">
                {inspectedExhibit.project.tags.map((tag) => (
                  <span key={tag} className="vault-tag">
                    {tag}
                  </span>
                ))}
              </div>

              <div className="vault-plaque-actions">
                {inspectedExhibit.project.demoUrl && (
                  <a
                    href={inspectedExhibit.project.demoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="vault-btn-gold"
                  >
                    <span>Open Live Production Site</span>
                    <ExternalLink size={14} />
                  </a>
                )}
                {inspectedExhibit.project.githubUrl && (
                  <a
                    href={inspectedExhibit.project.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="vault-btn-silver"
                  >
                    <GithubIcon size={15} />
                    <span>View Repository</span>
                  </a>
                )}
                <button
                  type="button"
                  className="vault-btn-silver"
                  onClick={() => cycleInspector(-1)}
                >
                  <ChevronLeft size={14} />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  className="vault-btn-silver"
                  onClick={() => cycleInspector(1)}
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
