import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  RotateCcw, Gamepad2, Activity, 
  Lock, Globe, Atom, Plane,
  Terminal, ShieldAlert, Award, RefreshCw, Send, CheckCircle
} from 'lucide-react';
import './InformalPage.css';

interface InformalPageProps {
  onBack: () => void;
}

// ----------------------------------------------------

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

const FortniteIsland: React.FC = () => (
  <svg viewBox="0 0 120 120" className="w-20 h-20 filter drop-shadow-[0_0_10px_rgba(34,211,238,0.4)]">
    <polygon points="60,20 100,40 60,60 20,40" fill="#10b981" />
    <polygon points="60,25 90,40 60,55 30,40" fill="#34d399" />
    <polygon points="20,40 60,60 60,100 20,70" fill="#78350f" />
    <polygon points="100,40 60,60 60,100 100,70" fill="#451a03" />
    <path d="M 60,60 Q 55,75 57,95 Q 58,105 55,110" fill="none" stroke="#22d3ee" strokeWidth="2.5" strokeLinecap="round" />
    <rect x="42" y="10" width="6" height="15" fill="#047857" />
    <rect x="72" y="18" width="5" height="10" fill="#065f46" />
  </svg>
);

const SpideySkyline: React.FC = () => (
  <svg viewBox="0 0 300 120" className="w-full h-24 text-red-500 opacity-50">
    <path d="M 10,120 L 10,80 L 25,80 L 25,120 
             M 25,120 L 25,60 L 45,60 L 45,120 
             M 45,120 L 45,40 L 60,40 L 60,30 L 65,30 L 65,40 L 80,40 L 80,120 
             M 80,120 L 80,90 L 95,90 L 95,120 
             M 95,120 L 95,50 L 110,50 L 110,120 
             M 110,120 L 110,70 L 130,70 L 130,120 
             M 130,120 L 130,30 L 140,10 L 150,30 L 150,120 
             M 150,120 L 150,85 L 165,85 L 165,120 
             M 165,120 L 165,55 L 185,55 L 185,120 
             M 185,120 L 185,45 L 205,45 L 205,120" 
          fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// ----------------------------------------------------
// CONSOLE NAVIGATION CONFIG
// ----------------------------------------------------
const planets = [
  { id: 'valorant', name: 'Valorant', icon: Gamepad2, color: '#ff4655', topColor: '#ff4655', bottomColor: '#5b21b6', subtitle: 'Matchmaking Rank: Ascendant I • Team Captain: AYYJAE#9999', desc: 'Active player in high-tier matchmaking, analyzing VCT Pacific and Americas tournament frameworks. Mechanical precision and tactical agent coordination form Aaryas primary gaming arsenal.', bgImage: '/informal/valorant.jpg' },
  { id: 'fortnite', name: 'Fortnite', icon: Award, color: '#00f0ff', topColor: '#00f0ff', bottomColor: '#065f46', subtitle: 'Casual Sandbox • Zero Build & Creative Mode', desc: 'Exploring interactive sandbox map construction, participating in live seasonal cinematic events, and dropping in with squadmates in Zero Build mode.', bgImage: '/informal/fortnite.jpg' },
  { id: 'spiderman', name: 'Spider-Man', icon: Activity, color: '#ef4444', topColor: '#ef4444', bottomColor: '#08080f', subtitle: 'Marvel Trilogy • 100% Completed Archives', desc: 'Full completion dossiers of Insomniac Games Spider-Man, Miles Morales, and Spider-Man 2. Deep appreciation for character scripting and narrative design.', bgImage: '/informal/spiderman.jpg' },
  { id: 'bond', name: 'James Bond', icon: ShieldAlert, color: '#10b981', topColor: '#10b981', bottomColor: '#064e3b', subtitle: 'Active Playthrough: 007 First Light', desc: 'Deploying stealth pathways and double-O tactical operations. Specializing in stealth metrics and Q-branch gadgets analysis.', bgImage: '/informal/bond.jpg' },
  { id: 'gta', name: 'GTA VI', icon: Lock, color: '#ec4899', topColor: '#ec4899', bottomColor: '#f97316', subtitle: 'Leonida Mission: Under Preparation', desc: 'Waiting for the return to the neon-drenched streets of Vice City. Tracking trailers, spec mechanics, map layouts, and counting down to the heist.', bgImage: '/gta_bg.png' },
  { id: 'space', name: 'Space & Sci-Fi', icon: Globe, color: '#8b5cf6', topColor: '#8b5cf6', bottomColor: '#db2777', subtitle: 'Cosmic Index • Kardashev Type II Studies', desc: 'Deeply fascinated by interstellar travel limits, Advanced Warp Propulsion drives, black hole event horizon mechanics, and future space exploration.', bgImage: '/informal/space.jpg' },
  { id: 'antigravity', name: 'Anti-Gravity Lab', icon: Atom, color: '#22d3ee', topColor: '#22d3ee', bottomColor: '#1e1b4b', subtitle: 'Quantum Matrix Grid System Engaged', desc: 'A laboratory setup to simulate local space curvature distortion fields, graviton nets, and particle acceleration.', bgImage: '/informal/antigravity.jpg' },
  { id: 'aviation', name: 'Aviation', icon: Plane, color: '#fbbf24', topColor: '#fbbf24', bottomColor: '#1e3a8a', subtitle: 'Aerospace Engineering • Supersonic Flight Deck', desc: 'Studying attitudinal horizon cockpit instruments, aerodynamic airframes, and technical specifications of historic surveillance and fighter aircraft.', bgImage: '/informal/aviation.jpg' },
];

// ----------------------------------------------------
// MAIN COMPONENT
// ----------------------------------------------------
export const InformalPage: React.FC<InformalPageProps> = ({ onBack }) => {
  const [activePlanet, setActivePlanet] = useState<string>('valorant');

  // Keyboard navigation listener (Left/Right Arrows)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        const idx = planets.findIndex(p => p.id === activePlanet);
        const nextIdx = (idx - 1 + planets.length) % planets.length;
        setActivePlanet(planets[nextIdx].id);
      } else if (e.key === 'ArrowRight') {
        const idx = planets.findIndex(p => p.id === activePlanet);
        const nextIdx = (idx + 1) % planets.length;
        setActivePlanet(planets[nextIdx].id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePlanet]);
  
  const activeData = planets.find(p => p.id === activePlanet) || planets[0];

  return (
    <div className="ps5-container relative w-full h-screen overflow-hidden select-none">
      <SpaceCanvas />

      {/* 1. MASTER ANIMATED GRADIENT BACKGROUND (0% LAGGINESS) */}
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
          {activeData.bgImage && (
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
          )}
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
          {/* Professional mode exit button */}
          <button
            onClick={onBack}
            className="btn btn-secondary clickable px-5 py-2.5 flex items-center gap-2 rounded-full text-xs font-bold font-heading border border-white-05 bg-white-02 transition-all hover-border-white-15"
          >
            <RotateCcw size={14} />
            Return to Professional Mode
          </button>
        </div>

        {/* Horizontal Row of 8 game tiles */}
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
              {activePlanet === 'valorant' && <ValorantActivityCards />}
              {activePlanet === 'fortnite' && <FortniteActivityCards />}
              {activePlanet === 'spiderman' && <SpidermanActivityCards />}
              {activePlanet === 'bond' && <BondActivityCards />}
              {activePlanet === 'gta' && <GtaActivityCards />}
              {activePlanet === 'space' && <SpaceSciFiActivityCards />}
              {activePlanet === 'antigravity' && <AntiGravityActivityCards />}
              {activePlanet === 'aviation' && <AviationActivityCards />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Keyboard hints */}
      <div className="ps5-hints">
        <span>[←] [→] Browse Interests</span>
      </div>
    </div>
  );
};

// ====================================================
// BOTTOM CARDS: VALORANT (FIRST / DEFAULT VIEW)
// ====================================================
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
// BOTTOM CARDS: VALORANT (FIRST / DEFAULT VIEW)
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
                className={`px-2 py-0.5 rounded text-[9px] font-heading font-semibold clickable ${activeAgent === a.id ? 'bg-red-500 text-white' : 'bg-white-05 text-text-secondary hover:text-white'}`}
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
                  <span className="text-text-muted text-[9px]">{a.role}</span>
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
            <div className="flex justify-between text-text-muted text-[8px] mt-0.5">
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
// BOTTOM CARDS: FORTNITE
// ====================================================
const FortniteActivityCards: React.FC = () => {
  const [islandHits, setIslandHits] = useState(0);
  const [balloons, setBalloons] = useState<{ id: number; x: number; color: string }[]>([]);

  const handleLaunchPad = () => {
    setIslandHits(prev => prev + 1);
    const colors = ['#06b6d4', '#8b5cf6', '#3b82f6', '#ec4899', '#10b981'];
    const newBalloons = Array.from({ length: 4 }).map((_, i) => ({
      id: Date.now() + i,
      x: 15 + Math.random() * 70,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));

    setBalloons(prev => [...prev, ...newBalloons]);
    setTimeout(() => {
      setBalloons(prev => prev.filter(b => !newBalloons.find(nb => nb.id === b.id)));
    }, 4000);
  };

  return (
    <>
      {/* Spawning supply drops */}
      {balloons.map(b => (
        <motion.div
          key={b.id}
          initial={{ y: 250, opacity: 0.9, scale: 0.8 }}
          animate={{ y: -500, opacity: 0, scale: 1.1 }}
          transition={{ duration: 4, ease: 'easeOut' }}
          className="fixed z-50 pointer-events-none"
          style={{ left: `${b.x}%` }}
        >
          <div 
            className="w-4 h-5 rounded-full flex flex-col items-center relative"
            style={{ backgroundColor: b.color, boxShadow: `0 0 10px ${b.color}` }}
          >
            <div className="w-0.5 h-6 bg-white/35 absolute bottom-[-24px]" />
          </div>
        </motion.div>
      ))}

      {/* CARD 1: SANDBOX INFO */}
      <div className="ps5-activity-card">
        <span className="ps5-card-title text-cyan-400">Casual Gaming Sandbox</span>
        <p className="text-xs text-text-secondary leading-relaxed mt-2">
          Casual squads enthusiast focusing on Zero Build battle royale mechanics, seasonal narrative events, and cosmetic design items.
        </p>
      </div>

      {/* CARD 2: INTERACTIVE LAUNCH PAD */}
      <div className="ps5-activity-card flex flex-col justify-between">
        <span className="ps5-card-title text-cyan-400">Supply Balloon Launcher</span>
        <p className="text-[11px] text-text-secondary leading-snug">
          Trigger the console launch pad to spawn supply drops drifting up the dashboard.
        </p>
        <button
          onClick={handleLaunchPad}
          className="btn btn-primary clickable py-1.5 px-4 text-[10px] rounded-lg mt-2 font-bold flex items-center gap-1 self-start"
        >
          <RefreshCw size={12} className={islandHits > 0 ? "animate-spin" : ""} />
          Trigger Launch Pad ({islandHits})
        </button>
      </div>

      {/* CARD 3: VOXEL ISLAND MAP */}
      <div className="ps5-activity-card items-center justify-center">
        <FortniteIsland />
        <span className="text-[9px] font-mono text-text-muted mt-2">Zone 2-F Holographic Grid</span>
      </div>
    </>
  );
};

// ====================================================
// BOTTOM CARDS: SPIDERMAN
// ====================================================
const SpidermanActivityCards: React.FC = () => {
  const [webFlashed, setWebFlashed] = useState(false);

  const shootWeb = () => {
    setWebFlashed(true);
    setTimeout(() => setWebFlashed(false), 800);
  };

  return (
    <>
      {webFlashed && (
        <div className="fixed inset-0 bg-red-500/5 backdrop-blur-[1px] pointer-events-none z-50 flex items-center justify-center">
          <svg className="w-full h-full text-white/35" viewBox="0 0 200 200">
            <path d="M 0,200 L 100,100 M 200,200 L 100,100 M 0,0 L 100,100 M 200,0 L 100,100" stroke="currentColor" strokeWidth="2" strokeDasharray="5,5" />
            <circle cx="100" cy="100" r="30" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="100" cy="100" r="50" fill="none" stroke="currentColor" strokeWidth="1" />
          </svg>
        </div>
      )}

      {/* CARD 1: ARCHIVE COMPLETIONS */}
      <div className="ps5-activity-card">
        <span className="ps5-card-title text-red-500">Marvel Completed Files</span>
        <div className="flex flex-col gap-1.5 mt-2 text-[10px]">
          <div className="flex justify-between items-center p-1.5 rounded bg-white-02 border border-white-05">
            <span>Marvel's Spider-Man</span>
            <span className="text-red-400 font-bold">100% PLATINUM</span>
          </div>
          <div className="flex justify-between items-center p-1.5 rounded bg-white-02 border border-white-05">
            <span>Miles Morales</span>
            <span className="text-red-400 font-bold">100% COMPLETE</span>
          </div>
          <div className="flex justify-between items-center p-1.5 rounded bg-white-02 border border-white-05">
            <span>Spider-Man 2</span>
            <span className="text-red-400 font-bold">100% PLATINUM</span>
          </div>
        </div>
      </div>

      {/* CARD 2: WEB SHOOTER INTERACTION */}
      <div className="ps5-activity-card flex flex-col justify-between">
        <span className="ps5-card-title text-red-500">Web Shooter Deployer</span>
        <p className="text-[11px] text-text-secondary leading-snug">
          Shoot webs across the cockpit terminal grid boundaries to test structural tensile forces.
        </p>
        <button
          onClick={shootWeb}
          className="btn btn-primary clickable py-1.5 px-4 text-[10px] rounded-lg mt-2 font-bold flex items-center gap-1 self-start"
          style={{ background: 'linear-gradient(135deg, #ef4444, #7f1d1d)' }}
        >
          <Activity size={12} />
          Deploy Web Shooter
        </button>
      </div>

      {/* CARD 3: NY SILHOUETTE */}
      <div className="ps5-activity-card justify-center">
        <span className="ps5-card-title text-red-500 mb-1">NYC Skyline Hologram</span>
        <SpideySkyline />
      </div>
    </>
  );
};

// ====================================================
// BOTTOM CARDS: JAMES BOND
// ====================================================
const BondActivityCards: React.FC = () => {
  const [logs, setLogs] = useState<string[]>([
    "SECURE SHELL INITIATED...",
    "ACCESS LEVEL: DOUBLE-O SPECIAL OPS"
  ]);
  const [command, setCommand] = useState('');

  const runCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim()) return;

    let reply = `CMD: '${command}' not recognized by security core.`;
    const cleanCmd = command.toLowerCase().trim();

    if (cleanCmd === '/decrypt') {
      reply = "DECRYPTING SECURITY NETWORKS... SUCCESS. AGENT DOSSIERS LOADED.";
    } else if (cleanCmd === '/dossier') {
      reply = "SUBJECT: JOSHI, AARYA • CLEARANCE: LEVEL 9 • ACTIVE: 007 FIRST LIGHT.";
    } else if (cleanCmd === '/status') {
      reply = "STATUS: ACTIVE • WEAPONS COMPLIANCE: Q-BRANCH SPECIAL • INFIL: 98%";
    } else if (cleanCmd === '/help') {
      reply = "SUPPORTED PROTOCOLS: /decrypt, /dossier, /status, /help";
    }

    setLogs(prev => [...prev, `> ${command}`, reply]);
    setCommand('');
  };

  return (
    <>
      {/* CARD 1: DOSSIER CONFIG */}
      <div className="ps5-activity-card">
        <span className="ps5-card-title text-emerald-400">Double-O Credentials</span>
        <div className="text-xs mt-2 flex flex-col gap-1 text-emerald-400/90 font-mono">
          <div>Subject: Aarya Joshi</div>
          <div>Clearance: Level 9 Double-O</div>
          <div>Active Task: 007 First Light</div>
          <p className="text-[10px] text-text-muted mt-2 leading-relaxed">
            Performing infiltration path simulations and security systems bypass audits.
          </p>
        </div>
      </div>

      {/* CARD 2: INTERACTIVE green crt terminal prompt */}
      <div className="ps5-activity-card flex-1 font-mono text-emerald-400">
        <span className="ps5-card-title text-emerald-400"> Espionage Terminal prompt</span>
        <div className="ps5-terminal-mini p-2.5 rounded flex flex-col justify-between bond-terminal mt-1">
          <div className="text-[9px] flex flex-col gap-1.5 overflow-y-auto custom-scroll max-h-[100px]">
            {logs.map((log, i) => (
              <div key={i} className={log.startsWith('>') ? 'text-white' : ''}>
                {log}
              </div>
            ))}
          </div>
          <form onSubmit={runCommand} className="flex items-center gap-1.5 border-t border-emerald-500/20 pt-1.5 mt-1.5">
            <span className="text-white text-[10px] font-bold">&gt;</span>
            <input
              type="text"
              value={command}
              onChange={e => setCommand(e.target.value)}
              placeholder="Type /help..."
              className="flex-1 bg-transparent border-none outline-none text-emerald-400 font-mono text-[9px] focus:ring-0 p-0"
              style={{ background: 'transparent !important', border: 'none !important' }}
            />
            <button type="submit" className="text-emerald-400 hover:text-white transition-colors clickable">
              <Send size={10} />
            </button>
          </form>
        </div>
      </div>

      {/* CARD 3: SPY METRICS */}
      <div className="ps5-activity-card font-mono text-[10px] text-emerald-400/80 justify-center">
        <span className="ps5-card-title text-emerald-400 mb-2">Q-Branch Hardware Specs</span>
        <div className="flex flex-col gap-1.5 leading-snug">
          <div>• Stealth Infiltration: <strong className="text-white">98%</strong></div>
          <div>• Network Decryption Speed: <strong className="text-white">12.8 Gb/s</strong></div>
          <div>• Active Gadgets: <strong className="text-white">Active</strong></div>
        </div>
      </div>
    </>
  );
};

// ====================================================
// BOTTOM CARDS: GTA VI
// ====================================================
const GtaActivityCards: React.FC = () => {
  const [gtaCharacter, setGtaCharacter] = useState<'jason' | 'lucia'>('jason');
  const [vaultRotation, setVaultRotation] = useState(0);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [countdown, setCountdown] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    const targetDate = new Date('2026-10-01T00:00:00');
    const updateCountdown = () => {
      const now = new Date();
      const difference = targetDate.getTime() - now.getTime();
      if (difference <= 0) {
        setCountdown({ days: 0, hours: 0, minutes: 0, seconds: 0 });
        return;
      }
      const days = Math.floor(difference / (1000 * 60 * 60 * 24));
      const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((difference % (1000 * 60)) / 1000);
      setCountdown({ days, hours, minutes, seconds });
    };
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleDialClick = () => {
    const newRot = vaultRotation + 60;
    setVaultRotation(newRot);
    if (newRot >= 360) {
      setVaultUnlocked(true);
    }
  };

  return (
    <>
      {/* CARD 1: COUNTDOWN TIMER */}
      <div className="ps5-activity-card flex flex-col justify-between">
        <span className="ps5-card-title text-pink-500">Speculative Release Timer</span>
        <div className="grid grid-cols-4 gap-1.5 font-mono text-center my-2">
          <div className="p-1.5 bg-white-03 rounded border border-white-05">
            <div className="text-white text-sm font-bold">{countdown.days}</div>
            <div className="text-[7px] text-text-muted">DAYS</div>
          </div>
          <div className="p-1.5 bg-white-03 rounded border border-white-05">
            <div className="text-white text-sm font-bold">{countdown.hours}</div>
            <div className="text-[7px] text-text-muted">HRS</div>
          </div>
          <div className="p-1.5 bg-white-03 rounded border border-white-05">
            <div className="text-white text-sm font-bold">{countdown.minutes}</div>
            <div className="text-[7px] text-text-muted">MIN</div>
          </div>
          <div className="p-1.5 bg-white-03 rounded border border-white-05">
            <div className="text-white text-sm font-bold">{countdown.seconds}</div>
            <div className="text-[7px] text-text-muted">SEC</div>
          </div>
        </div>
        <span className="text-[9px] text-pink-500 font-mono text-center glow-text-pink animate-pulse">
          STILL WAITING...
        </span>
      </div>

      {/* CARD 2: JASON / LUCIA CHARACTER TOGGLES */}
      <div className="ps5-activity-card flex flex-col justify-between">
        <span className="ps5-card-title text-pink-500">Character Bios</span>
        <div className="flex gap-1.5 rounded-lg border border-pink-500/20 bg-black-60 p-1.5 self-start">
          <button
            onClick={() => setGtaCharacter('jason')}
            className={`px-3 py-1 rounded text-[10px] font-bold uppercase transition-all font-heading clickable ${gtaCharacter === 'jason' ? 'bg-pink-500 text-white font-extrabold shadow-[0_0_8px_rgba(236,72,153,0.4)]' : 'text-text-muted hover:text-white'}`}
          >
            Jason
          </button>
          <button
            onClick={() => setGtaCharacter('lucia')}
            className={`px-3 py-1 rounded text-[10px] font-bold uppercase transition-all font-heading clickable ${gtaCharacter === 'lucia' ? 'bg-pink-500 text-white font-extrabold shadow-[0_0_8px_rgba(236,72,153,0.4)]' : 'text-text-muted hover:text-white'}`}
          >
            Lucia
          </button>
        </div>

        <div className="text-[11px] text-text-secondary leading-snug mt-2 min-h-[55px] font-sans">
          {gtaCharacter === 'jason' 
            ? 'Jason wants an easy life, but things just keep getting harder. Grew up around grifters.' 
            : 'Lucia is a survivor, street-smart and ready for the next heist. Spent time in Leonida facility.'
          }
        </div>
      </div>

      {/* CARD 3: LOCKED VAULT DIAL */}
      <div className="ps5-activity-card gta-vault-glow items-center justify-between">
        <span className="ps5-card-title text-pink-500 self-start">Vault Lock Security</span>
        
        {vaultUnlocked ? (
          <div className="flex-1 flex flex-col justify-center items-center text-center">
            <span className="text-[10px] font-mono text-green-400 font-bold uppercase tracking-wider mb-1 flex items-center gap-1">
              <CheckCircle size={10} /> Vault Unlocked!
            </span>
            <p className="text-[9px] text-emerald-400/80 font-mono leading-tight">
              "Vice City, 2026. Lucia & Jason. Mission ready."
            </p>
          </div>
        ) : (
          <div className="flex-1 flex items-center gap-3">
            <button
              onClick={handleDialClick}
              className="w-12 h-12 rounded-full border-2 border-pink-500 bg-black flex items-center justify-center cursor-pointer shadow-lg animate-pulse"
            >
              <Lock size={14} className="text-pink-500" />
            </button>
            <span className="text-[9px] font-mono text-text-muted">
              Rotation: {vaultRotation}° / 360°
            </span>
          </div>
        )}
      </div>
    </>
  );
};

// ====================================================
// BOTTOM CARDS: SPACE & SCI-FI
// ====================================================
const SpaceSciFiActivityCards: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('propulsion');

  const topics = [
    { id: 'propulsion', title: 'Propulsion', desc: 'Conceptual interstellar drives like the Alcubierre Warp Drive (warping space-time metric space bounds), antimatter thrusters, and laser sails.', metrics: 'Theoretical: 0.1c - 1.0c' },
    { id: 'civilization', title: 'Civilizations', desc: 'Type II Dyson Swarms harvesting host star output, transitioning to Type III galactic empires.', metrics: 'Harnessing: 10^16 - 10^36 W' },
    { id: 'blackholes', title: 'Singularities', desc: 'Studying event horizon dynamics, Schwarzschild metrics, Hawking radiation thermodynamics, and time dilation warping.', metrics: 'Gravity: Infinite center' }
  ];

  return (
    <>
      {/* CARD 1: CATALOG INDEX */}
      <div className="ps5-activity-card">
        <span className="ps5-card-title text-purple-400">Scientific Databases</span>
        <div className="flex flex-col gap-1.5 mt-2">
          {topics.map(t => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-2 text-xs text-left font-heading font-semibold rounded-lg transition-all clickable ${activeTab === t.id ? 'bg-purple-600 text-white shadow-md' : 'bg-white-02 text-text-secondary hover:text-white'}`}
            >
              {t.title}
            </button>
          ))}
        </div>
      </div>

      {/* CARD 2: CONCEPT DEFINITION */}
      <div className="ps5-activity-card flex-1">
        <span className="ps5-card-title text-purple-400">Holographic Theory Logs</span>
        {topics.map(t => {
          if (t.id !== activeTab) return null;
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-[11px] mt-2 flex flex-col justify-between h-full"
            >
              <p className="text-text-secondary leading-relaxed mb-3">
                {t.desc}
              </p>
              <div className="p-1.5 bg-white-03 rounded border border-white-05 font-mono text-[9px] text-text-muted">
                Limit: <span className="text-white font-bold">{t.metrics}</span>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* CARD 3: RING PLANET VISUAL */}
      <div className="ps5-activity-card items-center justify-center">
        <div className="w-16 h-16 rounded-full flex items-center justify-center relative">
          <div className="absolute w-20 h-4 border border-purple-400/40 rounded-full transform -rotate-12 animate-pulse" />
          <Globe size={32} className="text-purple-400" />
        </div>
        <span className="text-[9px] font-mono text-text-muted mt-2">Accretion Disk System</span>
      </div>
    </>
  );
};

// ====================================================
// BOTTOM CARDS: ANTI-GRAVITY LAB
// ====================================================
const AntiGravityActivityCards: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gravityMode, setGravityMode] = useState<'zero' | 'anti' | 'distortion'>('zero');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let width = (canvas.width = canvas.parentElement?.clientWidth || 250);
    let height = (canvas.height = 140);

    interface Shape {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      type: 'circle' | 'square' | 'triangle';
      color: string;
    }

    const shapes: Shape[] = [
      { x: 40, y: 70, vx: 0.9, vy: -0.6, size: 10, type: 'circle', color: '#22d3ee' },
      { x: 100, y: 50, vx: -0.7, vy: 0.8, size: 12, type: 'square', color: '#8b5cf6' },
      { x: 160, y: 90, vx: 0.5, vy: -0.9, size: 10, type: 'triangle', color: '#ec4899' }
    ];

    let mouse = { x: -1000, y: -1000 };
    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    };
    const handleMouseLeave = () => {
      mouse.x = -1000;
      mouse.y = -1000;
    };

    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('mouseleave', handleMouseLeave);

    const animate = () => {
      ctx.fillStyle = '#060913';
      ctx.fillRect(0, 0, width, height);

      // Grid
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.05)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 15) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      shapes.forEach(obj => {
        if (gravityMode === 'anti') {
          obj.vy -= 0.04;
          obj.vy *= 0.98;
        } else if (gravityMode === 'distortion' && mouse.x > 0) {
          const dx = mouse.x - obj.x;
          const dy = mouse.y - obj.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > 5) {
            obj.vx += (dx / dist) * 0.1;
            obj.vy += (dy / dist) * 0.1;
          }
        }

        obj.x += obj.vx;
        obj.y += obj.vy;
        obj.vx *= 0.99;
        obj.vy *= 0.99;

        const r = obj.size;
        if (obj.x - r < 0) { obj.x = r; obj.vx = -obj.vx * 0.9; }
        if (obj.x + r > width) { obj.x = width - r; obj.vx = -obj.vx * 0.9; }
        if (obj.y - r < 0) { obj.y = r; obj.vy = -obj.vy * 0.9; }
        if (obj.y + r > height) { obj.y = height - r; obj.vy = -obj.vy * 0.9; }

        ctx.fillStyle = obj.color;
        ctx.shadowColor = obj.color;
        ctx.shadowBlur = 6;
        ctx.beginPath();
        if (obj.type === 'circle') {
          ctx.arc(obj.x, obj.y, r, 0, Math.PI * 2);
        } else if (obj.type === 'square') {
          ctx.rect(obj.x - r, obj.y - r, r * 2, r * 2);
        } else if (obj.type === 'triangle') {
          ctx.moveTo(obj.x, obj.y - r);
          ctx.lineTo(obj.x + r, obj.y + r);
          ctx.lineTo(obj.x - r, obj.y + r);
          ctx.closePath();
        }
        ctx.fill();
        ctx.shadowBlur = 0;
      });

      animId = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      canvas.removeEventListener('mousemove', handleMouseMove);
      canvas.removeEventListener('mouseleave', handleMouseLeave);
      cancelAnimationFrame(animId);
    };
  }, [gravityMode]);

  return (
    <>
      {/* CARD 1: CONCEPT MAINFRAME */}
      <div className="ps5-activity-card">
        <span className="ps5-card-title text-cyan-400">Gravity distortion logs</span>
        <p className="text-[11px] text-text-secondary leading-relaxed mt-2">
          Holographic matrix calculations mapping local space curvature stability coefficients, graviton net fields, and Alcubierre space-folding drive indices.
        </p>
      </div>

      {/* CARD 2: GRAVITY CONTROLS */}
      <div className="ps5-activity-card flex flex-col justify-between">
        <span className="ps5-card-title text-cyan-400">Simulation Controls</span>
        <div className="flex flex-col gap-1.5 mt-2">
          <button
            onClick={() => setGravityMode('zero')}
            className={`px-3 py-1 rounded text-[10px] font-mono clickable text-left ${gravityMode === 'zero' ? 'bg-cyan-500 text-black font-bold' : 'bg-white-05 text-text-secondary hover:text-white'}`}
          >
            • Zero Gravity
          </button>
          <button
            onClick={() => setGravityMode('anti')}
            className={`px-3 py-1 rounded text-[10px] font-mono clickable text-left ${gravityMode === 'anti' ? 'bg-cyan-500 text-black font-bold' : 'bg-white-05 text-text-secondary hover:text-white'}`}
          >
            • Anti-Gravity Force
          </button>
          <button
            onClick={() => setGravityMode('distortion')}
            className={`px-3 py-1 rounded text-[10px] font-mono clickable text-left ${gravityMode === 'distortion' ? 'bg-cyan-500 text-black font-bold' : 'bg-white-05 text-text-secondary hover:text-white'}`}
          >
            • Attraction Field (Attract)
          </button>
        </div>
      </div>

      {/* CARD 3: PHYSICS SIMULATOR CHAMBER */}
      <div className="ps5-activity-card">
        <span className="ps5-card-title text-cyan-400 mb-1.5">Gravity Particle Chamber</span>
        <canvas ref={canvasRef} className="w-full rounded bg-[#060913] border border-white-05 h-[120px] cursor-crosshair" />
      </div>
    </>
  );
};

// ====================================================
// BOTTOM CARDS: AVIATION
// ====================================================
const AviationActivityCards: React.FC = () => {
  const [activeJet, setActiveJet] = useState<string>('sr71');
  const [tilt, setTilt] = useState({ pitch: 0, roll: 0 });

  const jets = [
    { id: 'sr71', name: 'SR-71', speed: 'Mach 3.2+', alt: '85k ft', desc: 'Titanium surveillance marvel built by Skunk Works to outrun missiles.' },
    { id: 'f22', name: 'F-22', speed: 'Mach 2.25', alt: '65k ft', desc: '5th Gen twin-axis thrust-vectoring stealth air-dominance fighter.' },
    { id: 'concorde', name: 'Concorde', speed: 'Mach 2.04', alt: '60k ft', desc: 'Supersonic passenger transport with legendary droop nose.' }
  ];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    setTilt({ pitch: -y * 0.18, roll: x * 0.22 });
  };

  const handleMouseLeave = () => {
    setTilt({ pitch: 0, roll: 0 });
  };

  return (
    <>
      {/* CARD 1: COCKPIT ATTITUDE HORIZON */}
      <div 
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="ps5-activity-card items-center justify-center cursor-crosshair"
      >
        <span className="ps5-card-title text-amber-500 self-start mb-2">Attitude Indicator horizon</span>
        <div className="ps5-cockpit-widget relative">
          <div className="w-20 h-20 rounded-full border border-amber-500/50 relative overflow-hidden flex items-center justify-center bg-zinc-900 shadow-inner">
            <motion.div
              animate={{ y: tilt.pitch, rotate: tilt.roll }}
              transition={{ type: 'spring', stiffness: 100, damping: 10 }}
              className="absolute inset-[-30px] flex flex-col"
            >
              <div className="flex-1 bg-cyan-700/80 border-b border-white" />
              <div className="flex-1 bg-amber-900/80" />
            </motion.div>
            <div className="absolute w-10 h-0.5 bg-yellow-500 z-10" />
            <div className="absolute w-1.5 h-1.5 rounded-full bg-yellow-500 z-10" />
          </div>
        </div>
        <span className="text-[8px] font-mono text-text-muted mt-1.5">
          Pitch: {tilt.pitch.toFixed(0)}° • Roll: {tilt.roll.toFixed(0)}°
        </span>
      </div>

      {/* CARD 2: Cockpit Radar grid */}
      <div className="ps5-activity-card items-center justify-center">
        <span className="ps5-card-title text-amber-500 self-start mb-2">Supersonic Radar grid</span>
        <div className="w-24 h-24 rounded-full border border-cyan-500/20 relative overflow-hidden flex items-center justify-center">
          <div className="radar-grid-circle w-16 h-16" />
          <div className="radar-grid-circle w-10 h-10" />
          <div className="radar-sweep-line" />
          <div className="absolute top-3 left-5 w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee] animate-pulse" />
          <div className="absolute bottom-6 right-8 w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee] animate-pulse" style={{ animationDelay: '1.5s' }} />
        </div>
      </div>

      {/* CARD 3: JET TECHNICAL SPECS */}
      <div className="ps5-activity-card flex flex-col justify-between">
        <span className="ps5-card-title text-amber-500">Legendary Aircraft specs</span>
        <div className="flex gap-1 mb-2 border-b border-white-05 pb-1">
          {jets.map(j => (
            <button
              key={j.id}
              onClick={() => setActiveJet(j.id)}
              className={`px-2 py-0.5 rounded text-[8px] font-heading font-semibold clickable ${activeJet === j.id ? 'bg-amber-500 text-black font-extrabold' : 'bg-white-05 text-text-secondary hover:text-white'}`}
            >
              {j.name}
            </button>
          ))}
        </div>
        {jets.map(j => {
          if (j.id !== activeJet) return null;
          return (
            <motion.div
              key={j.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-[10px] leading-relaxed text-text-secondary flex-1 flex flex-col justify-between"
            >
              <p>{j.desc}</p>
              <div className="grid grid-cols-2 gap-1.5 mt-2 font-mono text-[9px] text-text-muted">
                <div>Speed: <strong className="text-white">{j.speed}</strong></div>
                <div>Alt: <strong className="text-white">{j.alt}</strong></div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </>
  );
};
