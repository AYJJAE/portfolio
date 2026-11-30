import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ClickSpark } from './components/ClickSpark';
import { MultiverseLanding } from './components/multiverse/MultiverseLanding';
import { AudioControls } from './components/multiverse/AudioControls';
import { PhoneViewModal } from './components/multiverse/PhoneViewModal';
import {
  HyperspaceOverlay,
  type HyperspaceRequest,
} from './components/multiverse/HyperspaceOverlay';
import {
  findPortalByHash,
  type AppRouteView,
  type PortalDefinition,
} from './config/portals';
import { audioEngine } from './audio/AudioEngine';
import './components/multiverse/MultiverseLanding.css';
import './App.css';

// Lazy-load internal dimensions for fast initial load, while preloading mid-hyperspace warp!
const loadAboutMemoryPage = () =>
  import('./pages/AboutMemoryPage').then((m) => ({ default: m.AboutMemoryPage }));
const loadAchievementsVaultPage = () =>
  import('./pages/AchievementsVaultPage').then((m) => ({ default: m.AchievementsVaultPage }));
const loadSkillsNexusPage = () =>
  import('./pages/SkillsNexusPage').then((m) => ({ default: m.SkillsNexusPage }));
const loadPortfolioView = () =>
  import('./pages/PortfolioView').then((m) => ({ default: m.PortfolioView }));
const loadInformalPage = () =>
  import('./components/InformalPage').then((m) => ({ default: m.InformalPage }));

const AboutMemoryPage = lazy(loadAboutMemoryPage);
const AchievementsVaultPage = lazy(loadAchievementsVaultPage);
const SkillsNexusPage = lazy(loadSkillsNexusPage);
const PortfolioView = lazy(loadPortfolioView);
const InformalPage = lazy(loadInformalPage);

function resolveInitialRoute(): { view: AppRouteView; sectionId?: string } {
  if (typeof window === 'undefined') return { view: 'landing' };
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const hash = window.location.hash.toLowerCase();

  // Dedicated route for the complete preserved original site (/professional or #professional)
  if (path === '/professional' || hash === '#professional') {
    return { view: 'portfolio', sectionId: undefined };
  }

  if (path === '/about' || hash === '#about') {
    return { view: 'about' };
  }

  if (
    path === '/achievements' ||
    path === '/projects' ||
    hash === '#achievements' ||
    hash === '#projects'
  ) {
    return { view: 'achievements', sectionId: 'projects' };
  }

  if (path === '/skills' || hash === '#skills') {
    return { view: 'skills', sectionId: 'skills' };
  }

  if (path === '/certifications' || hash === '#certifications') {
    return { view: 'portfolio', sectionId: 'certifications' };
  }

  if (!hash || hash === '#' || hash === '#universe' || hash === '#home') {
    return { view: 'landing' };
  }
  const match = findPortalByHash(hash);
  if (match && match.status === 'active') {
    return { view: match.targetView, sectionId: match.sectionId };
  }
  return { view: 'landing' };
}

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
  const initial = resolveInitialRoute();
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
          : 0
  );
  const [hyperspaceReq, setHyperspaceReq] = useState<HyperspaceRequest | null>(null);
  const hyperspaceActiveRef = useRef(false);
  const [emergenceKey, setEmergenceKey] = useState<number>(0);
  const reducedMotion = usePrefersReducedMotion();

  // Keep global audio controller synced with active page (switches Spotify track automatically!)
  useEffect(() => {
    void audioEngine.setRoute(currentView);
  }, [currentView]);

  // Honor browser Back / Forward & direct hash navigation
  useEffect(() => {
    const syncRouteFromLocation = () => {
      const resolved = resolveInitialRoute();
      setCurrentView(resolved.view);
      setTargetSectionId(resolved.sectionId);
      if (
        resolved.view === 'landing' ||
        resolved.view === 'informal' ||
        resolved.view === 'about' ||
        resolved.view === 'achievements' ||
          resolved.view === 'skills'
      ) {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
};
window.addEventListener('hashchange', syncRouteFromLocation);
window.addEventListener('popstate', syncRouteFromLocation);
return () => {
  window.removeEventListener('hashchange', syncRouteFromLocation);
  window.removeEventListener('popstate', syncRouteFromLocation);
};
  }, []);

const preloadDestination = useCallback((portal: PortalDefinition) => {
  if (portal.targetView === 'about') {
    void loadAboutMemoryPage();
  } else if (portal.targetView === 'achievements') {
    void loadAchievementsVaultPage();
  } else if (portal.targetView === 'skills') {
    void loadSkillsNexusPage();
  } else if (portal.targetView === 'portfolio') {
    void loadPortfolioView();
  } else if (portal.targetView === 'informal') {
    void loadInformalPage();
  }
}, []);

const commitDestination = useCallback((view: AppRouteView, sectionId?: string, hash?: string) => {
  if (hash !== undefined) {
    const nextUrl = hash ? `${window.location.pathname}${hash}` : window.location.pathname;
    if (window.location.hash !== hash) {
      window.history.pushState(null, '', nextUrl);
    }
  }
  setTargetSectionId(sectionId);
  setCurrentView(view);
  if (
    view === 'landing' ||
    view === 'informal' ||
    view === 'about' ||
      view === 'achievements' ||
      view === 'skills'
    ) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, []);

// Reusable real-time 3D WebGL hyperspace jump between any two views (overlap-protected)
const triggerStandaloneWarp = useCallback(
  (opts: {
    label: string;
    primaryColor: string;
    secondaryColor: string;
    harmonicHz?: number;
    reverse?: boolean;
    view: AppRouteView;
    sectionId?: string;
    hash: string;
  }) => {
    if (hyperspaceActiveRef.current) return;
    hyperspaceActiveRef.current = true;

    if (opts.view === 'about') void loadAboutMemoryPage();
    if (opts.view === 'achievements') void loadAchievementsVaultPage();
    if (opts.view === 'skills') void loadSkillsNexusPage();
    if (opts.view === 'portfolio') void loadPortfolioView();
    if (opts.view === 'informal') void loadInformalPage();

    if (opts.reverse) {
      audioEngine.playReverseWarp(opts.harmonicHz ?? 293.66);
    } else {
      audioEngine.playHyperspaceWarp(opts.harmonicHz ?? 261.63);
    }

    setHyperspaceReq({
      label: opts.label,
      primaryColor: opts.primaryColor,
      secondaryColor: opts.secondaryColor,
      onMidpoint: () => {
        commitDestination(opts.view, opts.sectionId, opts.hash);
      },
      onComplete: () => {
        hyperspaceActiveRef.current = false;
        setHyperspaceReq(null);
      },
    });
  },
  [commitDestination]
);

const handlePortalDestinationReady = useCallback(
  (portal: PortalDefinition) => {
    setEmergenceKey((k) => k + 1);
    commitDestination(portal.targetView, portal.sectionId, portal.hash);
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
      hash: portal.hash,
    });
  },
  [triggerStandaloneWarp]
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
            hash: '#professional',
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
            commitDestination('landing', undefined, '');
          }}
          onFallbackReturn={() =>
            triggerStandaloneWarp({
              label: 'Multiverse Hub',
              primaryColor: '#fbbf24',
              secondaryColor: '#22d3ee',
              harmonicHz: 293.66,
              reverse: true,
              view: 'landing',
              hash: '',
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
            commitDestination('landing', undefined, '');
          }}
          onFallbackReturn={() =>
            triggerStandaloneWarp({
              label: 'Multiverse Hub',
              primaryColor: '#e5c158',
              secondaryColor: '#22d3ee',
              harmonicHz: 246.94,
              reverse: true,
              view: 'landing',
              hash: '',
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
            commitDestination('landing', undefined, '');
          }}
          onFallbackReturn={() =>
            triggerStandaloneWarp({
              label: 'Multiverse Hub',
              primaryColor: '#00e5ff',
              secondaryColor: '#3b82f6',
              harmonicHz: 329.63,
              reverse: true,
              view: 'landing',
              hash: '',
            })
          }
        />
      </Suspense>
    )}

    {(currentView === 'portfolio' || currentView === 'informal') && (
      <ClickSpark
        sparkColor="#06b6d4"
        sparkSize={20}
        sparkRadius={25}
        sparkCount={10}
        duration={400}
      >
        {currentView === 'portfolio' && (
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
                  hash: '',
                })
              }
            />
          </Suspense>
        )}

        {currentView === 'informal' && (
          <Suspense
            fallback={
              <div className="min-h-screen bg-main flex items-center justify-center text-xs font-mono uppercase tracking-widest text-cyan-400">
                Loading Console...
              </div>
            }
          >
            <div className="w-full h-full">
              <InformalPage
                onBack={() =>
                  triggerStandaloneWarp({
                    label: 'Multiverse Hub',
                    primaryColor: '#22d3ee',
                    secondaryColor: '#3b82f6',
                    harmonicHz: 261.63,
                    reverse: true,
                    view: 'landing',
                    hash: '',
                  })
                }
              />
            </div>
          </Suspense>
        )}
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

    {/* Persistent Global Spotify & SFX Controller */}
    <AudioControls />

    {/* Temporary Dev-Only Phone View Emulator & Scannable LAN QR */}
    <PhoneViewModal />
  </>
);
}

export default App;
