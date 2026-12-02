import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ClickSpark } from './components/ClickSpark';
import { MultiverseLanding } from './components/multiverse/MultiverseLanding';
import { AudioControls } from './components/multiverse/AudioControls';
import { PhoneViewModal } from './components/multiverse/PhoneViewModal';
import { UltronCompanion } from './components/ultron/UltronCompanion';
import {
  HyperspaceOverlay,
  type HyperspaceRequest,
} from './components/multiverse/HyperspaceOverlay';
import {
  MULTIVERSE_PORTALS,
  type AppRouteView,
  type PortalDefinition,
} from './config/portals';
import {
  pushCleanPath,
  resolveAndMigrateCurrentLocation,
} from './utils/router';
import type { UltronNavTarget } from './config/ultronKnowledge';
import { audioEngine } from './audio/AudioEngine';
import { transitionController } from './controllers/PortalTransitionController';
import './components/multiverse/MultiverseLanding.css';
import './App.css';

// Lazy-load internal dimensions for fast initial load, while preloading mid-hyperspace warp!
const loadAboutMemoryPage = () =>
  import('./pages/AboutMemoryPage').then((m) => ({ default: m.AboutMemoryPage }));
const loadAchievementsVaultPage = () =>
  import('./pages/AchievementsVaultPage').then((m) => ({ default: m.AchievementsVaultPage }));
const loadSkillsNexusPage = () =>
  import('./pages/SkillsNexusPage').then((m) => ({ default: m.SkillsNexusPage }));
const loadJourneyContinuumPage = () =>
  import('./pages/JourneyContinuumPage').then((m) => ({ default: m.JourneyContinuumPage }));
const loadCompetitionsArenaPage = () =>
  import('./pages/CompetitionsArenaPage').then((m) => ({ default: m.CompetitionsArenaPage }));
const loadContactArrayPage = () =>
  import('./pages/ContactArrayPage').then((m) => ({ default: m.ContactArrayPage }));
const loadPortfolioView = () =>
  import('./pages/PortfolioView').then((m) => ({ default: m.PortfolioView }));

const AboutMemoryPage = lazy(loadAboutMemoryPage);
const AchievementsVaultPage = lazy(loadAchievementsVaultPage);
const SkillsNexusPage = lazy(loadSkillsNexusPage);
const JourneyContinuumPage = lazy(loadJourneyContinuumPage);
const CompetitionsArenaPage = lazy(loadCompetitionsArenaPage);
const ContactArrayPage = lazy(loadContactArrayPage);
const PortfolioView = lazy(loadPortfolioView);

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

function App() {
  const [initial] = useState(() => resolveAndMigrateCurrentLocation());
  const [currentView, setCurrentView] = useState<AppRouteView>(initial.view);
  const [targetSectionId, setTargetSectionId] = useState<string | undefined>(
    initial.sectionId
  );
  // Preserves visitor's exact multiverse landing stop across portal round-trips
  const [savedLandingStop, setSavedLandingStop] = useState<number>(
    initial.view === 'about'
      ? 1
      : initial.view === 'achievements'
        ? 3
        : initial.view === 'skills'
          ? 4
          : initial.view === 'journey'
            ? 5
            : initial.view === 'competitions'
              ? 6
              : initial.view === 'contact'
                ? 7
                : 0
  );
  const [hyperspaceReq, setHyperspaceReq] = useState<HyperspaceRequest | null>(null);
  const [emergenceKey, setEmergenceKey] = useState<number>(0);
  const reducedMotion = usePrefersReducedMotion();

  // Keep global audio controller synced with active page (never restarts if same song!)
  useEffect(() => {
    void audioEngine.setRoute(currentView);
  }, [currentView]);

  // Honor browser Back / Forward & auto-migrate any legacy hash navigation cleanly
  useEffect(() => {
    const syncRouteFromLocation = () => {
      transitionController.cancelAll();
      setHyperspaceReq(null);
      const resolved = resolveAndMigrateCurrentLocation();
      setCurrentView(resolved.view);
      setTargetSectionId(resolved.sectionId);
      if (
        resolved.view === 'landing' ||
        resolved.view === 'about' ||
        resolved.view === 'achievements' ||
        resolved.view === 'skills' ||
        resolved.view === 'journey' ||
        resolved.view === 'competitions' ||
        resolved.view === 'contact'
      ) {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    };
    window.addEventListener('popstate', syncRouteFromLocation);
    window.addEventListener('hashchange', syncRouteFromLocation);
    return () => {
      window.removeEventListener('popstate', syncRouteFromLocation);
      window.removeEventListener('hashchange', syncRouteFromLocation);
    };
  }, []);

  const preloadDestination = useCallback((portal: PortalDefinition) => {
    if (portal.targetView === 'about') {
      void loadAboutMemoryPage();
    } else if (portal.targetView === 'achievements') {
      void loadAchievementsVaultPage();
    } else if (portal.targetView === 'skills') {
      void loadSkillsNexusPage();
    } else if (portal.targetView === 'journey') {
      void loadJourneyContinuumPage();
    } else if (portal.targetView === 'competitions') {
      void loadCompetitionsArenaPage();
    } else if (portal.targetView === 'contact') {
      void loadContactArrayPage();
    } else if (portal.targetView === 'portfolio') {
      void loadPortfolioView();
    }
  }, []);

      const commitDestination = useCallback((view: AppRouteView, sectionId?: string, path?: string) => {
        if (path !== undefined) {
          pushCleanPath(path);
        }
        setTargetSectionId(sectionId);
        setCurrentView(view);
        if (
          view === 'landing' ||
          view === 'about' ||
          view === 'achievements' ||
          view === 'skills' ||
          view === 'journey' ||
          view === 'competitions' ||
          view === 'contact'
        ) {
          window.scrollTo({ top: 0, behavior: 'instant' });
        }
      }, []);

      // Centralized real-time 3D WebGL hyperspace jump between any two views (overlap-protected)
      const triggerStandaloneWarp = useCallback(
        (opts: {
          label: string;
          primaryColor: string;
          secondaryColor: string;
          harmonicHz?: number;
          reverse?: boolean;
          view: AppRouteView;
          sectionId?: string;
          path: string;
        }) => {
          const tid = transitionController.begin({
            targetView: opts.view,
            label: opts.label,
            preload: () => {
              if (opts.view === 'about') void loadAboutMemoryPage();
              if (opts.view === 'achievements') void loadAchievementsVaultPage();
              if (opts.view === 'skills') void loadSkillsNexusPage();
              if (opts.view === 'journey') void loadJourneyContinuumPage();
              if (opts.view === 'competitions') void loadCompetitionsArenaPage();
              if (opts.view === 'contact') void loadContactArrayPage();
              if (opts.view === 'portfolio') void loadPortfolioView();
            },
            warpSfx: () => {
              if (opts.reverse) {
                audioEngine.playReverseWarp(opts.harmonicHz ?? 293.66);
              } else {
                audioEngine.playHyperspaceWarp(opts.harmonicHz ?? 261.63);
              }
            },
          });
          if (tid === null) return;

          setHyperspaceReq({
            label: opts.label,
            primaryColor: opts.primaryColor,
            secondaryColor: opts.secondaryColor,
            onMidpoint: () => {
              transitionController.commitMidpoint(tid, opts.view, () => {
                commitDestination(opts.view, opts.sectionId, opts.path);
              });
            },
            onComplete: () => {
              transitionController.finish(tid);
              setHyperspaceReq(null);
            },
          });
        },
        [commitDestination]
      );

      const handlePortalDestinationReady = useCallback(
        (portal: PortalDefinition) => {
          setEmergenceKey((k) => k + 1);
          commitDestination(portal.targetView, portal.sectionId, portal.path);
        },
        [commitDestination]
      );

      const handleFallbackNavigate = useCallback(
        (portal: PortalDefinition) => {
          triggerStandaloneWarp({
            label: portal.label,
            primaryColor: portal.primaryColor,
            secondaryColor: portal.secondaryColor,
            harmonicHz: portal.harmonicHz,
            view: portal.targetView,
            sectionId: portal.sectionId,
            path: portal.path,
          });
        },
        [triggerStandaloneWarp]
      );

      // Strict allowlisted navigation handler for ULTRON natural-language & quick-jump commands
      const handleUltronNavigate = useCallback(
        (target: UltronNavTarget) => {
          if (target === 'landing') {
            if (currentView === 'landing') return;
            triggerStandaloneWarp({
              label: 'Multiverse Hub',
              primaryColor: '#ff1e3c',
              secondaryColor: '#fbbf24',
              harmonicHz: 293.66,
              reverse: true,
              view: 'landing',
              path: '/',
            });
            return;
          }

          if (target === 'professional') {
            if (currentView === 'portfolio' && !targetSectionId) return;
            triggerStandaloneWarp({
              label: 'Professional Site',
              primaryColor: '#06b6d4',
              secondaryColor: '#ff1e3c',
              harmonicHz: 261.63,
              view: 'portfolio',
              sectionId: undefined,
              path: '/professional',
            });
            return;
          }

          const matchedPortal = MULTIVERSE_PORTALS.find((p) => p.id === target);
          if (!matchedPortal || matchedPortal.status !== 'active') return;

          if (
            currentView === matchedPortal.targetView &&
            (!matchedPortal.sectionId || targetSectionId === matchedPortal.sectionId)
          ) {
            return;
          }

          const portalIdx = MULTIVERSE_PORTALS.indexOf(matchedPortal);
          if (portalIdx >= 0) {
            setSavedLandingStop(portalIdx + 1);
          }

          triggerStandaloneWarp({
            label: matchedPortal.label,
            primaryColor: matchedPortal.primaryColor,
            secondaryColor: matchedPortal.secondaryColor,
            harmonicHz: matchedPortal.harmonicHz,
            view: matchedPortal.targetView,
            sectionId: matchedPortal.sectionId,
            path: matchedPortal.path,
          });
        },
        [currentView, targetSectionId, triggerStandaloneWarp]
      );

      return (
        <>
          {currentView === 'landing' && (
            <MultiverseLanding
              reducedMotion={reducedMotion}
              initialStopIndex={savedLandingStop}
              onStopIndexChange={setSavedLandingStop}
              onPreloadDestination={preloadDestination}
              onPortalDestinationReady={handlePortalDestinationReady}
              onFallbackNavigate={handleFallbackNavigate}
              onOpenProfessionalSite={() =>
                triggerStandaloneWarp({
                  label: 'Professional Site',
                  primaryColor: '#06b6d4',
                  secondaryColor: '#3b82f6',
                  harmonicHz: 261.63,
                  view: 'portfolio',
                  sectionId: undefined,
                  path: '/professional',
                })
              }
            />
          )}

          {currentView === 'about' && (
            <Suspense
              fallback={
                <div className="min-h-screen bg-main flex items-center justify-center text-xs font-mono uppercase tracking-widest text-gold">
                  Entering Memory Universe...
                </div>
              }
            >
              <AboutMemoryPage
                reducedMotion={reducedMotion}
                onReturnMidpoint={() => {
                  setEmergenceKey((k) => k + 1);
                  commitDestination('landing', undefined, '/');
                }}
                onFallbackReturn={() =>
                  triggerStandaloneWarp({
                    label: 'Multiverse Hub',
                    primaryColor: '#fbbf24',
                    secondaryColor: '#22d3ee',
                    harmonicHz: 293.66,
                    reverse: true,
                    view: 'landing',
                    path: '/',
                  })
                }
              />
            </Suspense>
          )}

          {currentView === 'achievements' && (
            <Suspense
              fallback={
                <div className="min-h-screen bg-main flex items-center justify-center text-xs font-mono uppercase tracking-widest text-gold">
                  Unlocking Legacy Vault...
                </div>
              }
            >
              <AchievementsVaultPage
                reducedMotion={reducedMotion}
                onReturnMidpoint={() => {
                  setEmergenceKey((k) => k + 1);
                  commitDestination('landing', undefined, '/');
                }}
                onFallbackReturn={() =>
                  triggerStandaloneWarp({
                    label: 'Multiverse Hub',
                    primaryColor: '#e5c158',
                    secondaryColor: '#22d3ee',
                    harmonicHz: 246.94,
                    reverse: true,
                    view: 'landing',
                    path: '/',
                  })
                }
              />
            </Suspense>
          )}

          {currentView === 'skills' && (
            <Suspense
              fallback={
                <div className="min-h-screen bg-main flex items-center justify-center text-xs font-mono uppercase tracking-widest text-cyan-400">
                  Initializing Neural Nexus...
                </div>
              }
            >
              <SkillsNexusPage
                reducedMotion={reducedMotion}
                onReturnMidpoint={() => {
                  setEmergenceKey((k) => k + 1);
                  commitDestination('landing', undefined, '/');
                }}
                onFallbackReturn={() =>
                  triggerStandaloneWarp({
                    label: 'Multiverse Hub',
                    primaryColor: '#00e5ff',
                    secondaryColor: '#3b82f6',
                    harmonicHz: 329.63,
                    reverse: true,
                    view: 'landing',
                    path: '/',
                  })
                }
              />
            </Suspense>
          )}

          {currentView === 'journey' && (
            <Suspense
              fallback={
                <div className="min-h-screen bg-main flex items-center justify-center text-xs font-mono uppercase tracking-widest text-violet-300">
                  Entering Temporal Continuum...
                </div>
              }
            >
              <JourneyContinuumPage
                reducedMotion={reducedMotion}
                onReturnMidpoint={() => {
                  setEmergenceKey((k) => k + 1);
                  commitDestination('landing', undefined, '/');
                }}
                onFallbackReturn={() =>
                  triggerStandaloneWarp({
                    label: 'Multiverse Hub',
                    primaryColor: '#8b5cf6',
                    secondaryColor: '#f59e0b',
                    harmonicHz: 349.23,
                    reverse: true,
                    view: 'landing',
                    path: '/',
                  })
                }
              />
            </Suspense>
          )}

          {currentView === 'competitions' && (
            <Suspense
              fallback={
                <div className="min-h-screen bg-main flex items-center justify-center text-xs font-mono uppercase tracking-widest text-white">
                  Entering The Arena...
                </div>
              }
            >
              <CompetitionsArenaPage
                reducedMotion={reducedMotion}
                onReturnMidpoint={() => {
                  setEmergenceKey((k) => k + 1);
                  commitDestination('landing', undefined, '/');
                }}
                onFallbackReturn={() =>
                  triggerStandaloneWarp({
                    label: 'Multiverse Hub',
                    primaryColor: '#ff1e3c',
                    secondaryColor: '#e2e8f0',
                    harmonicHz: 392.0,
                    reverse: true,
                    view: 'landing',
                    path: '/',
                  })
                }
              />
            </Suspense>
          )}

          {currentView === 'contact' && (
            <Suspense
              fallback={
                <div className="min-h-screen bg-main flex items-center justify-center text-xs font-mono uppercase tracking-widest text-emerald-400">
                  Calibrating Communication Array...
                </div>
              }
            >
              <ContactArrayPage
                reducedMotion={reducedMotion}
                onReturnMidpoint={() => {
                  setEmergenceKey((k) => k + 1);
                  commitDestination('landing', undefined, '/');
                }}
                onFallbackReturn={() =>
                  triggerStandaloneWarp({
                    label: 'Multiverse Hub',
                    primaryColor: '#10b981',
                    secondaryColor: '#fef3c7',
                    harmonicHz: 493.88,
                    reverse: true,
                    view: 'landing',
                    path: '/',
                  })
                }
              />
            </Suspense>
          )}

          {currentView === 'portfolio' && (
            <ClickSpark
              sparkColor="#06b6d4"
              sparkSize={20}
              sparkRadius={25}
              sparkCount={10}
              duration={400}
            >
              <Suspense
                fallback={
                  <div className="min-h-screen bg-main flex items-center justify-center text-xs font-mono uppercase tracking-widest text-cyan-400">
                    Synchronizing Dimension...
                  </div>
                }
              >
                <PortfolioView
                  initialSectionId={targetSectionId}
                  onReturnToUniverse={() =>
                    triggerStandaloneWarp({
                      label: 'Multiverse Origin',
                      primaryColor: '#fbbf24',
                      secondaryColor: '#22d3ee',
                      harmonicHz: 220,
                      reverse: true,
                      view: 'landing',
                      path: '/',
                    })
                  }
                />
              </Suspense>
            </ClickSpark>
          )}

          {/* Reusable Real-Time 3D WebGL Hyperspace Transition Overlay */}
          <HyperspaceOverlay request={hyperspaceReq} reducedMotion={reducedMotion} />

          {/* Seamless Starlight Emergence Veil when exiting a 3D Portal */}
          {emergenceKey > 0 && (
            <div
              key={emergenceKey}
              className="mv-emergence-veil"
              aria-hidden="true"
              onAnimationEnd={() => setEmergenceKey(0)}
            />
          )}

          {/* Persistent Global Audio Controls (hidden cleanly while MUSIC_ENABLED === false) */}
          <AudioControls />

          {/* Persistent ULTRON Multiverse Intelligence Companion (retains context across every route) */}
          <UltronCompanion
            currentView={currentView}
            reducedMotion={reducedMotion}
            onNavigate={handleUltronNavigate}
          />

          {/* Temporary Dev-Only Phone View Emulator & Scannable LAN QR */}
          <PhoneViewModal />
        </>
      );
    }

    export default App;
