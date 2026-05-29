import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, Gamepad2, Terminal, Clapperboard, ExternalLink } from 'lucide-react';
import './InformalPage.css';

interface InformalPageProps {
  onBack: () => void;
}

// ----------------------------------------------------
// SUBCOMPONENT: SPACE CANVAS BACKGROUND
// ----------------------------------------------------
const SpaceCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const stars: { x: number; y: number; size: number; speed: number; opacity: number }[] = [];
    const starCount = Math.floor((width * height) / 10000);

    for (let i = 0; i < starCount; i++) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: Math.random() * 1.5 + 0.5,
        speed: Math.random() * 0.04 + 0.01,
        opacity: Math.random() * 0.6 + 0.2
      });
    }

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    window.addEventListener('resize', handleResize);

    const animate = () => {
      ctx.fillStyle = '#04060a';
      ctx.fillRect(0, 0, width, height);

      stars.forEach(star => {
        star.y -= star.speed;
        if (star.y < 0) {
          star.y = height;
          star.x = Math.random() * width;
        }

        ctx.fillStyle = `rgba(255, 255, 255, ${star.opacity})`;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
        ctx.fill();
      });

      animId = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animId);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none z-0" />;
};

// ----------------------------------------------------
// VECTOR BADGES
// ----------------------------------------------------
const AscendantBadge: React.FC = () => (
  <img 
    src="/informal/ascendant.png" 
    alt="Ascendant I Rank" 
    style={{ width: '40px', height: '40px', objectFit: 'contain' }}
    className="filter drop-shadow-[0_0_8px_rgba(16,185,129,0.3)] flex-shrink-0"
  />
);

// ----------------------------------------------------
// CONSOLE NAVIGATION CONFIG
// ----------------------------------------------------
const planets = [
  { 
    id: 'valorant', 
    name: 'Valorant', 
    icon: Gamepad2, 
    color: '#ff4655', 
    topColor: '#ff4655', 
    bottomColor: '#5b21b6', 
    subtitle: 'i am good i guess', 
    desc: 'Avaneesh Gawde is incredibly bad at Valorant. Known for consistent bottom-fragging, missing point-blank shots, flashing teammates, and throwing rounds when victory is in sight.', 
    bgImage: '/informal/valorant.jpg' 
  },
  { 
    id: 'movies', 
    name: 'Cinema & Film', 
    icon: Clapperboard, 
    color: '#a855f7', 
    topColor: '#a855f7', 
    bottomColor: '#1e1b4b', 
    subtitle: 'Director\'s Cut • Creative Editing & Narrative Analysis', 
    desc: 'Deep appreciation for screenplay structure, cinematography, and post-production editing. From classic spy thrillers to mind-bending sci-fi, exploring visual storytelling mechanics.', 
    bgImage: '/informal/movies.png' 
  },
];

// ----------------------------------------------------
// MAIN COMPONENT
// ----------------------------------------------------
export const InformalPage: React.FC<InformalPageProps> = ({ onBack }) => {
  const [activePlanet, setActivePlanet] = useState<string>('valorant');

  // Keyboard navigation listener (Left/Right Arrows)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        setActivePlanet(prev => prev === 'valorant' ? 'movies' : 'valorant');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  
  const activeData = planets.find(p => p.id === activePlanet) || planets[0];

  return (
    <div className="ps5-container relative w-full h-screen overflow-hidden select-none">
      <SpaceCanvas />

      {/* 1. MASTER ANIMATED GRADIENT BACKGROUND */}
      <div 
        className="ps5-dynamic-gradient-bg"
        style={{
          '--color-primary': activeData.topColor,
          '--color-bottom': activeData.bottomColor
        } as React.CSSProperties}
      >
        <div className="ps5-blob ps5-blob-1" />
        <div className="ps5-blob ps5-blob-2" />
      </div>

      {/* 2. DYNAMIC BACKDROP IMAGE (CROSSFADES PER PAGE) */}
      <div className="ps5-bg-image-container">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeData.bgImage}
            initial={{ opacity: 0, scale: 1.02 }}
            animate={{ opacity: 0.55, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.7, ease: 'easeInOut' }}
            className="ps5-bg-image-overlay"
            style={{
              backgroundImage: `url(${activeData.bgImage})`
            }}
          />
        </AnimatePresence>
        <div className="ps5-bg-mask" />
      </div>

      {/* Supersonic Jet flyby animation */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-10">
        <div className="supersonic-jet-track" />
      </div>

      {/* CONSOLE HEADER NAVIGATION BAR */}
      <header className="ps5-header">
        <div className="ps5-nav-group">
          {/* Return to Professional mode */}
          <button
            onClick={onBack}
            className="btn btn-secondary clickable px-5 py-2.5 flex items-center gap-2 rounded-full text-xs font-bold font-heading border border-white-05 bg-white-02 transition-all hover-border-white-15"
          >
            <RotateCcw size={14} />
            Return to Professional Mode
          </button>
        </div>

        {/* Horizontal Row of game tiles */}
        <div className="ps5-game-row">
          {planets.map(p => {
            const Icon = p.icon;
            const isActive = activePlanet === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setActivePlanet(p.id)}
                className={`ps5-game-card clickable ${isActive ? 'active' : ''}`}
                style={{
                  '--color-primary': p.color
                } as React.CSSProperties}
              >
                <Icon size={24} />
                {isActive && (
                  <motion.div
                    layoutId="activeGameDot"
                    className="ps5-active-dot-shared"
                    style={{
                      position: 'absolute',
                      bottom: '-12px',
                      left: '50%',
                      x: '-50%',
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      backgroundColor: p.color,
                      boxShadow: `0 0 12px ${p.color}, 0 0 4px ${p.color}`,
                    }}
                    transition={{ type: 'spring', stiffness: 350, damping: 25 }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Profile info / system stable */}
        <div className="text-xs font-mono text-text-muted flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          SYSTEM ONLINE
        </div>
      </header>

      {/* HERO SECTION */}
      <div className="ps5-hero">
        <AnimatePresence mode="wait">
          <motion.div
            key={activePlanet}
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 30 }}
            transition={{ duration: 0.35, ease: [0.25, 0.8, 0.25, 1] }}
            className="flex flex-col gap-4"
          >
            {/* Title in Bebas Neue */}
            <h1 
              className="text-7xl md:text-8xl font-heading uppercase text-white tracking-widest leading-none select-none filter drop-shadow-md" 
              style={{ fontFamily: '"Bebas Neue", sans-serif' }}
            >
              {activeData.name}
            </h1>

            {/* Achievement / Trophy Subtitle */}
            <p className="text-lg font-bold font-heading uppercase tracking-wider flex items-center gap-2" style={{ color: activeData.color }}>
              <span className="w-2.5 h-2.5 rounded-full animate-pulse" style={{ backgroundColor: activeData.color, boxShadow: `0 0 8px ${activeData.color}` }} />
              {activeData.subtitle}
            </p>

            {/* Description */}
            <p className="text-sm text-text-secondary leading-relaxed font-sans max-w-lg">
              {activeData.desc}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* BOTTOM SECTION: PS5 ACTIVITY CARDS GRID */}
      <div className="ps5-bottom-section">
        <div className="ps5-cards-header">
          <Terminal size={14} />
          <span>Active Mission Details &amp; Trophy Progress</span>
        </div>

        <div style={{ position: 'relative', width: '100%' }}>
          <AnimatePresence mode="wait">
            <motion.div
              key={activePlanet}
              initial={{ opacity: 0, y: 25 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -25 }}
              transition={{ duration: 0.35, ease: [0.25, 0.8, 0.25, 1] }}
              className="ps5-activity-grid"
            >
              {activePlanet === 'valorant' ? <ValorantActivityCards /> : <MovieActivityCards />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Keyboard hints */}
      <div className="ps5-hints">
        <span>[←] [→] Toggle Tab</span>
      </div>
    </div>
  );
};

// ====================================================
// BOTTOM CARDS: ANIMATION CONFIG
// ====================================================
const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      delay: i * 0.08,
      duration: 0.45,
      ease: [0.25, 0.8, 0.25, 1] as [number, number, number, number]
    }
  })
};

// ====================================================
// BOTTOM CARDS: VALORANT DETAIL WIDGETS
// ====================================================
const ValorantActivityCards: React.FC = () => {
  const [activeAgent, setActiveAgent] = useState<string>('jett');
  
  const agents = [
    { id: 'jett', name: 'Jett', role: 'Duelist', sig: 'Tailwind (Dash)', kd: '0.52', acs: '145.7', map: 'Fracture (100% WR)', matches: 2, wr: '50.0%' },
    { id: 'raze', name: 'Raze', role: 'Duelist', sig: 'Showstopper (Ultimate)', kd: '1.32', acs: '361.5', map: 'Split (0% WR)', matches: 1, wr: '0.0%' },
    { id: 'phoenix', name: 'Phoenix', role: 'Duelist', sig: 'Run It Back (Ultimate)', kd: '1.44', acs: '291.0', map: 'Ascent (0% WR)', matches: 1, wr: '0.0%' }
  ];

  return (
    <>
      {/* CARD 1: MM RANK BADGE & COMPETITIVE RATING */}
      <motion.div 
        className="ps5-activity-card overflow-hidden"
        variants={cardVariants}
        initial="hidden"
        animate="visible"
        custom={0}
      >
        <span className="ps5-card-title text-violet-400">Competitive Rating Overview</span>
        <div className="flex-1 flex flex-col justify-between mt-1">
          {/* Header Row: Rank info on left, Badge on right */}
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-base font-bold font-heading text-white tracking-wide">ASCENDANT I</h4>
              <p className="text-[9px] text-text-muted mt-0.5 font-mono">
                Peak: Ascendant II • Level 811
              </p>
            </div>
            <AscendantBadge />
          </div>

          {/* Stats Row: Full-width grid below */}
          <div className="mt-1 border-t border-white-05 pt-1.5">
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10px] font-mono leading-tight">
              <div className="flex justify-between">
                <span className="text-text-muted">K/D:</span>
                <span className="text-white font-bold">0.93</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">Win %:</span>
                <span className="text-white font-bold">33.3%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">ACS:</span>
                <span className="text-white font-bold">227.3</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-muted">KAST:</span>
                <span className="text-white font-bold">69.6%</span>
              </div>
            </div>
            <div className="text-text-muted mt-1.5 text-[9px] font-mono flex justify-between border-t border-white-05 pt-1">
              <span>Matches: 6</span>
              <span>ADR: 143.6</span>
            </div>
          </div>
        </div>
      </motion.div>

      {/* CARD 2: FAVORITE MAPS */}
      <motion.div 
        className="ps5-activity-card"
        variants={cardVariants}
        initial="hidden"
        animate="visible"
        custom={1}
      >
        <span className="ps5-card-title text-red-400">Favorite Maps & Performance</span>
        <div className="flex-1 flex flex-col justify-center gap-1.5 mt-1 font-mono text-[9px] max-h-[170px] overflow-y-auto">
          {/* Fracture: 100% Win Rate */}
          <div className="flex justify-between items-center p-1.5 rounded bg-emerald-500/05 border border-emerald-500/20">
            <div className="flex flex-col">
              <span className="font-semibold text-white">FRACTURE (Jett)</span>
              <span className="text-[8px] text-emerald-400">Record: 13-2</span>
            </div>
            <span className="bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded font-bold text-[8px]">100% WR (1-0)</span>
          </div>

          {/* Lotus: 100% Win Rate */}
          <div className="flex justify-between items-center p-1.5 rounded bg-emerald-500/05 border border-emerald-500/20">
            <div className="flex flex-col">
              <span className="font-semibold text-white">LOTUS (Jett)</span>
              <span className="text-[8px] text-emerald-400">Record: 13-4</span>
            </div>
            <span className="bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded font-bold text-[8px]">100% WR (1-0)</span>
          </div>

          {/* Ascent: 0% Win Rate */}
          <div className="flex justify-between items-center p-1.5 rounded bg-red-500/05 border border-red-500/20">
            <div className="flex flex-col">
              <span className="font-semibold text-white">ASCENT (Phoenix)</span>
              <span className="text-[8px] text-red-400">Score: 10-13</span>
            </div>
            <span className="bg-red-500/25 text-red-400 border border-red-500/30 px-1.5 py-0.5 rounded font-bold text-[8px]">0% WR (0-1)</span>
          </div>

          {/* Split: 0% Win Rate */}
          <div className="flex justify-between items-center p-1.5 rounded bg-red-500/05 border border-red-500/20">
            <div className="flex flex-col">
              <span className="font-semibold text-white">SPLIT (Raze)</span>
              <span className="text-[8px] text-red-400">Score: 8-13</span>
            </div>
            <span className="bg-red-500/25 text-red-400 border border-red-500/30 px-1.5 py-0.5 rounded font-bold text-[8px]">0% WR (0-1)</span>
          </div>

          {/* Pearl: 0% Win Rate */}
          <div className="flex justify-between items-center p-1.5 rounded bg-red-500/05 border border-red-500/20">
            <div className="flex flex-col">
              <span className="font-semibold text-white">PEARL (Sentinel)</span>
              <span className="text-[8px] text-red-400">Score: 6-13</span>
            </div>
            <span className="bg-red-500/25 text-red-400 border border-red-500/30 px-1.5 py-0.5 rounded font-bold text-[8px]">0% WR (0-1)</span>
          </div>
        </div>
      </motion.div>

      {/* CARD 3: AGENTS SPEC TABS & WEAPONS */}
      <motion.div 
        className="ps5-activity-card"
        variants={cardVariants}
        initial="hidden"
        animate="visible"
        custom={2}
      >
        <span className="ps5-card-title text-red-400">Top Agent & Weapon Accuracy</span>
        <div className="flex-1 flex flex-col justify-between mt-1">
          <div className="flex gap-1 mb-1 border-b border-white-05 pb-1">
            {agents.map(a => (
              <button
                key={a.id}
                onClick={() => setActiveAgent(a.id)}
                className={`agent-tab-btn clickable ${activeAgent === a.id ? 'active' : ''}`}
              >
                {a.name.toUpperCase()}
              </button>
            ))}
          </div>

          {agents.map(a => {
            if (a.id !== activeAgent) return null;
            return (
              <div key={a.id} className="flex flex-col gap-0.5 text-[10px] leading-tight">
                <div className="flex justify-between text-white font-mono">
                  <span className="font-bold">{a.name} ({a.matches}m)</span>
                  <span className="text-text-secondary text-[9px]">{a.role}</span>
                </div>
                <div className="text-text-secondary font-mono text-[9px]">
                  ACS: <strong className="text-white">{a.acs}</strong> • WR: <strong className="text-white">{a.wr}</strong> • K/D: <strong className="text-white">{a.kd}</strong>
                </div>
                <div className="text-text-secondary font-mono text-[9px]">
                  Best Map: <span className="text-white">{a.map}</span>
                </div>
              </div>
            );
          })}

          <div className="border-t border-white-05 pt-1.5 mt-1 text-[9px] font-mono text-text-secondary">
            <div className="flex justify-between">
              <span>HS Accuracy: <strong className="text-emerald-400">23.9%</strong></span>
              <span>Body: 71.7% • Legs: 5.2%</span>
            </div>
            <div className="flex justify-between text-text-secondary text-[8px] mt-0.5 opacity-80">
              <span>Phantom: 47K (22% HS)</span>
              <span>Vandal: 15K (22% HS)</span>
            </div>
          </div>
        </div>
      </motion.div>
    </>
  );
};

// ====================================================
// BOTTOM CARDS: MOVIE DETAIL WIDGETS
// ====================================================
const MovieActivityCards: React.FC = () => {
  return (
    <>
      {/* CARD 1: FAV STUFF HOLLYWOOD EDITION */}
      <motion.a 
        href="https://www.moctale.in/explore/collection/X6YKFA1H?returnTo=%2Fu%2Fayyjae_03%3Ftab%3Dcollections&sort_by=NEWEST"
        target="_blank"
        rel="noopener noreferrer"
        className="ps5-activity-card overflow-hidden hover:no-underline"
        variants={cardVariants}
        initial="hidden"
        animate="visible"
        custom={0}
        style={{ textDecoration: 'none', color: 'inherit' }}
      >
        <div className="flex justify-between items-start">
          <span className="ps5-card-title text-violet-400">Moctale Playlist • Movies</span>
          <ExternalLink size={12} className="text-violet-400 opacity-60 hover:opacity-100 transition-opacity" />
        </div>
        <div className="flex-1 flex flex-col justify-between mt-1">
          <div>
            <h4 className="text-sm font-bold font-heading text-white tracking-wide uppercase">Fav Stuff Hollywood Edition</h4>
            <p className="text-[9px] text-text-secondary mt-0.5 leading-normal">
              This is My list of the best movies i have watched in hollywood.
            </p>
          </div>

          <div className="mt-1 border-t border-white-05 pt-1.5 font-mono text-[9px] leading-relaxed text-text-secondary">
            <div className="flex justify-between items-center py-0.5">
              <span className="text-white font-semibold">Interstellar</span>
              <span className="text-text-muted text-[8px]">Nolan</span>
            </div>
            <div className="flex justify-between items-center py-0.5 border-t border-white-02">
              <span className="text-white font-semibold">The Martian</span>
              <span className="text-text-muted text-[8px]">Scott</span>
            </div>
            <div className="flex justify-between items-center py-0.5 border-t border-white-02">
              <span className="text-white font-semibold">The Matrix</span>
              <span className="text-text-muted text-[8px]">Wachowskis</span>
            </div>
            <div className="flex justify-between items-center py-0.5 border-t border-white-02">
              <span className="text-white font-semibold">Harry Potter Series</span>
              <span className="text-text-muted text-[8px]">Columbus / Yates</span>
            </div>
          </div>

          <div className="text-text-muted text-[8px] flex justify-between border-t border-white-05 pt-1 mt-1">
            <span>36 Films Tracked</span>
            <span className="text-violet-400 font-bold">Open Playlist →</span>
          </div>
        </div>
      </motion.a>

      {/* CARD 2: FAV STUFF BOLLYWOOD EDITION */}
      <motion.a 
        href="https://www.moctale.in/explore/collection/N7WVXYRU?returnTo=%2Fu%2Fayyjae_03%3Ftab%3Dcollections&sort_by=NEWEST"
        target="_blank"
        rel="noopener noreferrer"
        className="ps5-activity-card overflow-hidden"
        variants={cardVariants}
        initial="hidden"
        animate="visible"
        custom={1}
        style={{ textDecoration: 'none', color: 'inherit' }}
      >
        <div className="flex justify-between items-start">
          <span className="ps5-card-title text-purple-400">Moctale Playlist • Bollywood</span>
          <ExternalLink size={12} className="text-purple-400 opacity-60 hover:opacity-100 transition-opacity" />
        </div>
        <div className="flex-1 flex flex-col justify-between mt-1">
          <div>
            <h4 className="text-sm font-bold font-heading text-white tracking-wide uppercase">Fav Stuff Bollywood Edition</h4>
            <p className="text-[9px] text-text-secondary mt-0.5 leading-normal">
              for the vibes!
            </p>
          </div>

          <div className="mt-1 border-t border-white-05 pt-1.5 font-mono text-[9px] leading-relaxed text-text-secondary">
            <div className="flex justify-between items-center py-0.5">
              <span className="text-white font-semibold">Dhurandhar / The Revenge</span>
              <span className="text-text-muted text-[8px]">2025 / 2026</span>
            </div>
            <div className="flex justify-between items-center py-0.5 border-t border-white-02">
              <span className="text-white font-semibold">Jab We Met</span>
              <span className="text-text-muted text-[8px]">2007</span>
            </div>
            <div className="flex justify-between items-center py-0.5 border-t border-white-02">
              <span className="text-white font-semibold">Singham / Dabangg</span>
              <span className="text-text-muted text-[8px]">2011 / 2010</span>
            </div>
            <div className="flex justify-between items-center py-0.5 border-t border-white-02">
              <span className="text-white font-semibold">Stree / Stree 2</span>
              <span className="text-text-muted text-[8px]">2018 / 2024</span>
            </div>
          </div>

          <div className="text-text-muted text-[8px] flex justify-between border-t border-white-05 pt-1 mt-1">
            <span>14 Films Tracked</span>
            <span className="text-purple-400 font-bold">Open Playlist →</span>
          </div>
        </div>
      </motion.a>

      {/* CARD 3: PUBLISHED CRITICAL REVIEWS */}
      <motion.a 
        href="https://www.moctale.in/u/ayyjae_03"
        target="_blank"
        rel="noopener noreferrer"
        className="ps5-activity-card overflow-hidden"
        variants={cardVariants}
        initial="hidden"
        animate="visible"
        custom={2}
        style={{ textDecoration: 'none', color: 'inherit' }}
      >
        <div className="flex justify-between items-start">
          <span className="ps5-card-title text-violet-400">Published Film Reviews</span>
          <ExternalLink size={12} className="text-violet-400 opacity-60 hover:opacity-100 transition-opacity" />
        </div>
        <div className="flex-1 flex flex-col justify-between mt-1">
          <div>
            <h4 className="text-sm font-bold font-heading text-white tracking-wide uppercase">Critical Reviews</h4>
            <p className="text-[9px] text-text-secondary mt-0.5 leading-normal">
              In-depth analyses, performance reviews, and technical cinematic scoring published on my Moctale profile.
            </p>
          </div>

          <div className="mt-1 border-t border-white-05 pt-1 font-mono text-[9px] max-h-[125px] overflow-y-auto">
            {/* Spider-Noir */}
            <div className="py-1 border-b border-white-02">
              <div className="flex justify-between items-center font-bold text-white text-[8.5px]">
                <span>SPIDER-NOIR (2028)</span>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1 py-0.5 rounded font-bold text-[7px]">GO FOR IT</span>
              </div>
              <p className="text-[8px] text-text-secondary mt-0.5">
                Spiderman without Spiderman, IFYKWIM
              </p>
            </div>
            {/* Dhurandhar: The Revenge */}
            <div className="py-1 border-b border-white-02">
              <div className="flex justify-between items-center font-bold text-white text-[8.5px]">
                <span>DHURANDHAR: THE REVENGE (2026)</span>
                <span className="bg-purple-500/20 text-purple-300 border border-purple-500/30 px-1 py-0.5 rounded font-bold text-[7px]">PERFECTION</span>
              </div>
              <p className="text-[8px] text-text-secondary mt-0.5">
                Aaj Sablog Side Me hatenge , Witnessed PEAK CINEMA , What a beautiful way to wrap up the story 😭🔥
              </p>
            </div>
            {/* Happy Patel */}
            <div className="py-1">
              <div className="flex justify-between items-center font-bold text-white text-[8.5px]">
                <span>HAPPY PATEL: KHATARNAK JASOOS (2026)</span>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1 py-0.5 rounded font-bold text-[7px]">GO FOR IT</span>
              </div>
              <p className="text-[8px] text-text-secondary mt-0.5">
                Random bullshit Go summarised in a movie , humour is subjective but there is something for everyone
              </p>
            </div>
          </div>

          <div className="text-text-muted text-[8px] flex justify-between border-t border-white-05 pt-1 mt-1">
            <span>3 Reviews Published</span>
            <span className="text-violet-400 font-bold">View Profile →</span>
          </div>
        </div>
      </motion.a>
    </>
  );
};
