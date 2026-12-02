import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Grid,
  Layers,
  Medal,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  ARENA_CHRONICLE_ERAS,
  ARENA_STATIONS,
  type ArenaStation,
} from '../config/competitionsArena';
import { CompetitionsArenaEngine } from '../three/CompetitionsArenaEngine';
import { isWebGLAvailable } from '../three/UniverseEngine';
import { transitionController } from '../controllers/PortalTransitionController';
import { audioEngine } from '../audio/AudioEngine';
import './CompetitionsArenaPage.css';

interface CompetitionsArenaPageProps {
  reducedMotion: boolean;
  onReturnMidpoint: () => void;
  onFallbackReturn: () => void;
}

type IndexFilter = 'all' | 'winners' | 'national-state' | 'hackathons';

function PlacementIcon({ tier }: { tier: ArenaStation['tier'] }) {
  if (tier === 'champion') return <Trophy size={14} />;
  if (tier === 'podium') return <Award size={14} />;
  return <Medal size={14} />;
}

export const CompetitionsArenaPage: React.FC<CompetitionsArenaPageProps> = ({
  reducedMotion,
  onReturnMidpoint,
  onFallbackReturn,
}) => {
  const [webglSupported] = useState<boolean>(() => isWebGLAvailable());
  const use3D = webglSupported && !reducedMotion;

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CompetitionsArenaEngine | null>(null);
  const hoverPillRef = useRef<HTMLDivElement | null>(null);

  const [viewMode, setViewMode] = useState<'3d' | 'index'>(use3D ? '3d' : 'index');
  const [introPlaying, setIntroPlaying] = useState(use3D);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [indexFilter, setIndexFilter] = useState<IndexFilter>('all');
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; caption?: string } | null>(null);
  const [isReturning, setIsReturning] = useState(false);

  const isReturningRef = useRef(false);
  const onReturnMidpointRef = useRef(onReturnMidpoint);
  const onFallbackReturnRef = useRef(onFallbackReturn);

  useEffect(() => {
    onReturnMidpointRef.current = onReturnMidpoint;
    onFallbackReturnRef.current = onFallbackReturn;
  }, [onReturnMidpoint, onFallbackReturn]);

  // Brief Arena arrival sound effect (zero background music)
  useEffect(() => {
    const t = window.setTimeout(() => {
      audioEngine.playArenaArrival();
    }, 130);
    return () => window.clearTimeout(t);
  }, []);

  const selectStation = useCallback((index: number | null) => {
    if (index !== null) {
      audioEngine.playStationRise();
      setIntroPlaying(false);
      setViewMode('3d');
    } else {
      audioEngine.playPhotoClose();
    }
    setSelectedIndex(index);
    engineRef.current?.focusStation(index);
  }, []);

  const stepStation = useCallback(
    (dir: 1 | -1) => {
      const total = ARENA_STATIONS.length;
      const next =
        selectedIndex === null
          ? dir === 1
            ? 0
            : total - 1
          : (selectedIndex + dir + total) % total;
      selectStation(next);
    },
    [selectedIndex, selectStation]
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
      warpSfx: () => audioEngine.playReverseWarp(392.0),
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
      setSelectedIndex(null);
      setLightboxPhoto(null);
    } else {
      transitionController.finish(tid);
    }
  }, [use3D, viewMode]);

  // Mount 120Hz CompetitionsArenaEngine once
  useEffect(() => {
    if (!use3D) return;
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new CompetitionsArenaEngine(host, {
      onIntroComplete: () => setIntroPlaying(false),
      onStationHover: (st) => {
        if (st) audioEngine.playPortalHover(392);
      },
      onStationSelect: (st) => {
        audioEngine.playStationRise();
        setIntroPlaying(false);
        setSelectedIndex(st.index);
      },
      onHoverProjected: (label, x, y, visible) => {
        const el = hoverPillRef.current;
        if (!el) return;
        if (!visible || !label || isReturningRef.current) {
          if (el.style.opacity !== '0') el.style.opacity = '0';
          return;
        }
        const cx = Math.max(130, Math.min(window.innerWidth - 130, x));
        const cy = Math.max(92, Math.min(window.innerHeight - 92, y));
        el.textContent = label;
        el.style.opacity = '1';
        el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
      },
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [use3D]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (lightboxPhoto) setLightboxPhoto(null);
        else if (selectedIndex !== null) selectStation(null);
      } else if (viewMode === '3d' && !lightboxPhoto) {
        if (e.key === 'ArrowRight') stepStation(1);
        else if (e.key === 'ArrowLeft') stepStation(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhoto, selectedIndex, viewMode, selectStation, stepStation]);

  const selectedStation = selectedIndex !== null ? ARENA_STATIONS[selectedIndex] : null;

  const filteredIndexStations = useMemo(() => {
    if (indexFilter === 'winners') {
      return ARENA_STATIONS.filter((s) => s.tier === 'champion');
    }
    if (indexFilter === 'national-state') {
      return ARENA_STATIONS.filter((s) => {
        const l = s.competition.level.toLowerCase();
        return l === 'national' || l === 'state';
      });
    }
    if (indexFilter === 'hackathons') {
      return ARENA_STATIONS.filter((s) =>
        s.competition.event.toLowerCase().includes('hackathon')
      );
    }
    return ARENA_STATIONS;
  }, [indexFilter]);

  return (
    <div className="arena-root">
      {/* 120Hz Three.js Futuristic Tournament Arena WebGL Canvas */}
      {use3D && (
        <div
          ref={canvasHostRef}
          className={`arena-canvas-host ${viewMode === 'index' ? 'is-dimmed' : ''}`}
          aria-hidden="true"
        />
      )}

      {/* Imperative Hover Anchor Tooltip */}
      <div ref={hoverPillRef} className="arena-hover-pill" aria-hidden="true" />

      {/* Top Navigation HUD */}
      <header className="arena-topbar">
        <div className="arena-brand">
          <span className="arena-brand-dot" />
          <span className="arena-brand-code">06</span>
          <span className="arena-brand-title">THE ARENA</span>
        </div>

        <nav className="arena-mode-pills" aria-label="Arena views">
          {use3D && (
            <button
              type="button"
              className={`arena-pill ${viewMode === '3d' ? 'is-active' : ''}`}
              onClick={() => {
                audioEngine.playPortalHover(440);
                setViewMode('3d');
              }}
            >
              <Layers size={13} />
              <span>3D Arena</span>
            </button>
          )}
          <button
            type="button"
            className={`arena-pill ${viewMode === 'index' ? 'is-active' : ''}`}
            onClick={() => {
              audioEngine.playPortalHover(493.88);
              setViewMode((m) => (m === 'index' && use3D ? '3d' : 'index'));
            }}
          >
            <Grid size={13} />
            <span>Competition Index ({ARENA_STATIONS.length})</span>
          </button>
        </nav>

        <div className="arena-actions">
          {use3D && introPlaying && viewMode === '3d' && (
            <button
              type="button"
              className="arena-action-btn"
              onClick={() => {
                engineRef.current?.skipIntro();
                setIntroPlaying(false);
              }}
            >
              <span>Skip Intro</span>
            </button>
          )}
          <button
            type="button"
            className="arena-action-btn is-return"
            onClick={triggerReturnToMultiverse}
            disabled={isReturning}
          >
            <RotateCcw size={13} />
            <span>Multiverse</span>
          </button>
        </div>
      </header>

      {/* 3D Interactive Mode Overlays */}
      {use3D && viewMode === '3d' && !isReturning && (
        <>
          {/* Competition Chronicle Chronological Era Strip */}
          <div className="arena-chronicle" role="region" aria-label="Competition Chronicle by Year">
            <button
              type="button"
              className={`arena-era-chip ${selectedIndex === null ? 'is-active' : ''}`}
              onClick={() => selectStation(null)}
            >
              Overview
            </button>
            {ARENA_CHRONICLE_ERAS.map((era) => {
              const isEraActive = selectedStation?.competition.year === era.year;
              return (
                <button
                  key={era.year}
                  type="button"
                  className={`arena-era-chip ${isEraActive ? 'is-active' : ''}`}
                  onClick={() => selectStation(era.firstStationIndex)}
                >
                  <Calendar size={11} />
                  <span>{era.year}</span>
                  <span className="arena-era-count">{era.count}</span>
                </button>
              );
            })}
          </div>

          {/* Overview Hero Prompt (when no station selected) */}
          {selectedStation === null && !introPlaying && (
            <div className="arena-overview-hud">
              <div className="arena-kicker">COMPETITIVE CHRONICLE · 17 RECORDED EVENTS</div>
              <h1 className="arena-title">THE ARENA</h1>
              <p className="arena-sub">
                Drag to orbit the colosseum or tap any hexagonal station to raise its platform.
              </p>
              <button
                type="button"
                className="arena-launch-btn"
                onClick={() => selectStation(0)}
              >
                <Trophy size={14} />
                <span>Inspect Competition 01</span>
              </button>
            </div>
          )}

          {/* Selected Competition Station Holographic Detail Panel */}
          <AnimatePresence mode="wait">
            {selectedStation && (
              <motion.aside
                key={selectedStation.id}
                className="arena-station-panel"
                initial={{ opacity: 0, x: 24, y: 12 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                exit={{ opacity: 0, x: 24, y: 12 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                aria-label={selectedStation.competition.event}
              >
                <div className="arena-panel-head">
                  <span className="arena-panel-code">
                    STATION {selectedStation.code} / {ARENA_STATIONS.length}
                  </span>
                  <button
                    type="button"
                    className="arena-close-btn"
                    onClick={() => selectStation(null)}
                    aria-label="Return to arena overview"
                  >
                    <X size={16} />
                  </button>
                </div>

                <h2 className="arena-panel-title">{selectedStation.competition.event}</h2>

                <div className="arena-panel-badges">
                  <span className={`arena-badge is-${selectedStation.tier}`}>
                    <PlacementIcon tier={selectedStation.tier} />
                    <span>{selectedStation.competition.placement}</span>
                  </span>
                  <span className="arena-badge is-level">
                    {selectedStation.competition.level}
                  </span>
                  <span className="arena-badge is-year">
                    <Calendar size={12} />
                    <span>{selectedStation.competition.year}</span>
                  </span>
                  {selectedStation.competition.prize && (
                    <span className="arena-badge is-prize">
                      <Sparkles size={12} />
                      <span>{selectedStation.competition.prize}</span>
                    </span>
                  )}
                </div>

                {/* Conditionally render extended fields ONLY when genuine data exists */}
                {selectedStation.team && (
                  <div className="arena-panel-block">
                    <div className="arena-block-label">Team</div>
                    <p>{selectedStation.team}</p>
                  </div>
                )}
                {selectedStation.challenge && (
                  <div className="arena-panel-block">
                    <div className="arena-block-label">Challenge</div>
                    <p>{selectedStation.challenge}</p>
                  </div>
                )}
                {selectedStation.solution && (
                  <div className="arena-panel-block">
                    <div className="arena-block-label">Solution</div>
                    <p>{selectedStation.solution}</p>
                  </div>
                )}
                {selectedStation.photos && selectedStation.photos.length > 0 && (
                  <div className="arena-panel-block">
                    <div className="arena-block-label">Event Photographs</div>
                    <div className="arena-photo-grid">
                      {selectedStation.photos.map((ph, pIdx) => (
                        <button
                          key={pIdx}
                          type="button"
                          className="arena-photo-thumb"
                          onClick={() => setLightboxPhoto(ph)}
                        >
                          <img src={ph.url} alt={ph.caption || selectedStation.competition.event} loading="lazy" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {(selectedStation.demoUrl ||
                  selectedStation.repoUrl ||
                  selectedStation.presentationUrl) && (
                  <div className="arena-panel-links">
                    {selectedStation.demoUrl && (
                      <a href={selectedStation.demoUrl} target="_blank" rel="noopener noreferrer" className="arena-ext-link">
                        <span>Live Demo</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                    {selectedStation.repoUrl && (
                      <a href={selectedStation.repoUrl} target="_blank" rel="noopener noreferrer" className="arena-ext-link">
                        <span>Repository</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                    {selectedStation.presentationUrl && (
                      <a href={selectedStation.presentationUrl} target="_blank" rel="noopener noreferrer" className="arena-ext-link">
                        <span>Presentation</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                )}

                <div className="arena-panel-nav">
                  <button
                    type="button"
                    className="arena-step-btn"
                    onClick={() => stepStation(-1)}
                    aria-label="Previous competition station"
                  >
                    <ChevronLeft size={16} />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    className="arena-step-btn"
                    onClick={() => stepStation(1)}
                    aria-label="Next competition station"
                  >
                    <span>Next</span>
                    <ChevronRight size={16} />
                  </button>
                </div>
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Compact Bottom-Right Spatial Stepper */}
          <div className="arena-bottom-stepper" aria-label="Arena station navigation">
            <button
              type="button"
              className="arena-circle-btn"
              onClick={() => stepStation(-1)}
              aria-label="Previous competition"
            >
              <ChevronLeft size={18} />
            </button>
            <span className="arena-stepper-readout">
              {selectedStation ? `${selectedStation.code} / ${ARENA_STATIONS.length}` : 'ARENA'}
            </span>
            <button
              type="button"
              className="arena-circle-btn"
              onClick={() => stepStation(1)}
              aria-label="Next competition"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </>
      )}

      {/* Accessible Competition Index & Reduced-Motion Fallback */}
      {viewMode === 'index' && (
        <main className="arena-index-scroll" aria-label="Accessible Competition Chronicle Index">
          <div className="arena-index-inner">
            <div className="arena-index-hero">
              <div className="arena-kicker">THE ARENA · ACCESSIBLE CHRONICLE</div>
              <h1>Competitions &amp; Hackathons</h1>
              <p>
                Every documented competition, hackathon, debate, and technical challenge — preserved verbatim. Select any event{use3D ? ' to raise its hexagonal platform inside the 3D Arena.' : '.'}
              </p>

              <div className="arena-filter-row" role="tablist" aria-label="Filter competitions">
                {(
                  [
                    { id: 'all', label: `All (${ARENA_STATIONS.length})` },
                    { id: 'winners', label: 'Winners & Best Speaker' },
                    { id: 'national-state', label: 'National & State' },
                    { id: 'hackathons', label: 'Hackathons' },
                  ] as { id: IndexFilter; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={indexFilter === f.id}
                    className={`arena-filter-btn ${indexFilter === f.id ? 'is-active' : ''}`}
                    onClick={() => setIndexFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="arena-index-grid">
              {filteredIndexStations.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  className={`arena-index-card is-${st.tier}`}
                  onClick={() => {
                    if (use3D) selectStation(st.index);
                    else setSelectedIndex(st.index);
                  }}
                >
                  <div className="arena-index-card-top">
                    <span className="arena-index-code">
                      {st.code} · {st.competition.year}
                    </span>
                    <span className="arena-badge is-level">{st.competition.level}</span>
                  </div>
                  <h3>{st.competition.event}</h3>
                  <div className="arena-index-card-foot">
                    <span className={`arena-badge is-${st.tier}`}>
                      <PlacementIcon tier={st.tier} />
                      <span>{st.competition.placement}</span>
                    </span>
                    {st.competition.prize && (
                      <span className="arena-badge is-prize">{st.competition.prize}</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </main>
      )}

      {/* Full-Resolution Photo Lightbox (ready whenever original competition photos exist) */}
      <AnimatePresence>
        {lightboxPhoto && (
          <motion.div
            className="arena-lightbox"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxPhoto(null)}
            role="dialog"
            aria-modal="true"
          >
            <div className="arena-lightbox-inner" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="arena-close-btn"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Close photograph"
              >
                <X size={18} />
              </button>
              <img src={lightboxPhoto.url} alt={lightboxPhoto.caption || 'Competition photograph'} />
              {lightboxPhoto.caption && <p>{lightboxPhoto.caption}</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
