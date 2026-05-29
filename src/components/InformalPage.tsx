import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  RotateCcw, Gamepad2, Activity, 
  Lock, Globe, Atom, Plane, X, Sparkles, 
  Terminal, ShieldAlert, Award, RefreshCw, Send, CheckCircle, Play
} from 'lucide-react';
import './InformalPage.css';

interface InformalPageProps {
  onBack: () => void;
}

// ----------------------------------------------------
// STAR FACTS DATABASE
// ----------------------------------------------------
const STAR_FACTS = [
  "The SR-71 Blackbird flew so fast that the friction with the air heated its titanium skin to over 500°F (260°C), causing the airframe to expand by several inches during flight!",
  "A day on Venus is longer than a year. Venus takes 243 Earth days to rotate once on its axis, but only 225 Earth days to travel around the Sun.",
  "The Voyager 1 spacecraft, launched in 1977, is currently over 15 billion miles from Earth, traveling through interstellar space at 38,000 mph.",
  "Black holes don't suck things in like vacuums. If you replaced the Sun with a black hole of the exact same mass, Earth would orbit it normally without falling in!",
  "In Valorant lore, the Kingdom Corporation controls 85% of global power and harvests Radianite, a substance that gives agents their abilities.",
  "The Concorde's nose drooped down by 12.5 degrees during takeoff and landing to give pilots better visibility of the runway.",
  "Fortnite's first live concert featuring Marshmello in 2019 was attended by over 10.7 million concurrent players in-game.",
  "A neutron star is so dense that a single teaspoon of its material would weigh about 6 billion tons on Earth!",
  "James Bond's code name '007' was inspired by the real-world English spy and polymath John Dee, who signed his letters to Queen Elizabeth I with '007' to represent eyes.",
  "According to the Kardashev scale, a Type II civilization can harvest the entire energy output of its host star using structures like a Dyson Sphere."
];

// ----------------------------------------------------
// SECRETS FOR THE VAULT
// ----------------------------------------------------
const SECRET_PROJECTS = [
  {
    id: 'chronos',
    title: 'Project Chronos',
    desc: 'Quantum-state temporal simulator designed to map causality loops and gravity distortions around singularities.',
    status: 'CLASSIFIED',
    clearance: 'LEVEL 9',
    color: '#a78bfa'
  },
  {
    id: 'icarus',
    title: 'Project Icarus',
    desc: 'Solar-sail navigation matrix capable of laser-accelerated interstellar propulsion up to 0.2c.',
    status: 'THEORETICAL',
    clearance: 'LEVEL 8',
    color: '#fbbf24'
  },
  {
    id: 'singularity',
    title: 'Project Singularity',
    desc: 'Autonomous neuro-symbolic cognitive fabric orchestrating code structures in real-time.',
    status: 'ACTIVE EXPERIMENT',
    clearance: 'OVER-RIDE',
    color: '#22d3ee'
  }
];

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
  <svg viewBox="0 0 100 120" className="w-20 h-24 filter drop-shadow-[0_0_12px_rgba(16,185,129,0.5)]">
    <polygon points="50,10 90,40 90,80 50,110 10,80 10,40" fill="none" stroke="#10b981" strokeWidth="2.5" />
    <polygon points="50,20 80,45 80,75 50,100 20,75 20,45" fill="rgba(16,185,129,0.1)" stroke="#34d399" strokeWidth="1" />
    <polygon points="50,35 70,50 70,70 50,85 30,70 30,50" fill="url(#asc-gradient)" />
    <defs>
      <linearGradient id="asc-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#059669" />
        <stop offset="50%" stopColor="#10b981" />
        <stop offset="100%" stopColor="#34d399" />
      </linearGradient>
    </defs>
  </svg>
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
// MAIN COMPONENT
// ----------------------------------------------------
export const InformalPage: React.FC<InformalPageProps> = ({ onBack }) => {
  const [activePlanet, setActivePlanet] = useState<string>('valorant');
  
  // Konami Vault
  const [keyHistory, setKeyHistory] = useState<string[]>([]);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);

  // Active Fact Star
  const [factToast, setFactToast] = useState<{ visible: boolean; text: string }>({ visible: false, text: '' });
  const [activeStarId, setActiveStarId] = useState<number | null>(null);

  const activeStars = [
    { id: 1, top: '24%', left: '80%' },
    { id: 2, top: '48%', left: '92%' },
    { id: 3, top: '15%', left: '5%' },
    { id: 4, top: '80%', left: '2%' },
    { id: 5, top: '92%', left: '94%' },
  ];

  // ----------------------------------------------------
  // CONSOLE NAVIGATION CONFIG
  // ----------------------------------------------------
  const planets = [
    { id: 'valorant', name: 'Valorant', icon: Gamepad2, color: '#ff4655', topColor: '#ff4655', bottomColor: '#5b21b6', subtitle: 'Matchmaking Rank: Ascendant • E-Sports Enthusiast', desc: 'Active player in high-tier matchmaking, analyzing VCT Pacific and Americas tournament frameworks. Mechanical precision and tactical agent coordination form Aaryas primary gaming arsenal.', bgImage: '/informal/valorant.jpg' },
    { id: 'fortnite', name: 'Fortnite', icon: Award, color: '#00f0ff', topColor: '#00f0ff', bottomColor: '#065f46', subtitle: 'Casual Sandbox • Zero Build & Creative Mode', desc: 'Exploring interactive sandbox map construction, participating in live seasonal cinematic events, and dropping in with squadmates in Zero Build mode.', bgImage: '/informal/fortnite.jpg' },
    { id: 'spiderman', name: 'Spider-Man', icon: Activity, color: '#ef4444', topColor: '#ef4444', bottomColor: '#08080f', subtitle: 'Marvel Trilogy • 100% Completed Archives', desc: 'Full completion dossiers of Insomniac Games Spider-Man, Miles Morales, and Spider-Man 2. Deep appreciation for character scripting and narrative design.', bgImage: '/informal/spiderman.jpg' },
    { id: 'bond', name: 'James Bond', icon: ShieldAlert, color: '#10b981', topColor: '#10b981', bottomColor: '#064e3b', subtitle: 'Active Playthrough: 007 First Light', desc: 'Deploying stealth pathways and double-O tactical operations. Specializing in stealth metrics and Q-branch gadgets analysis.', bgImage: '/informal/bond.jpg' },
    { id: 'gta', name: 'GTA VI', icon: Lock, color: '#ec4899', topColor: '#ec4899', bottomColor: '#f97316', subtitle: 'Leonida Mission: Under Preparation', desc: 'Waiting for the return to the neon-drenched streets of Vice City. Tracking trailers, spec mechanics, map layouts, and counting down to the heist.', bgImage: '/gta_bg.png' },
    { id: 'space', name: 'Space & Sci-Fi', icon: Globe, color: '#8b5cf6', topColor: '#8b5cf6', bottomColor: '#db2777', subtitle: 'Cosmic Index • Kardashev Type II Studies', desc: 'Deeply fascinated by interstellar travel limits, Advanced Warp Propulsion drives, black hole event horizon mechanics, and future space exploration.', bgImage: '/informal/space.jpg' },
    { id: 'antigravity', name: 'Anti-Gravity Lab', icon: Atom, color: '#22d3ee', topColor: '#22d3ee', bottomColor: '#1e1b4b', subtitle: 'Quantum Matrix Grid System Engaged', desc: 'A laboratory setup to simulate local space curvature distortion fields, graviton nets, and particle acceleration.', bgImage: '/informal/antigravity.jpg' },
    { id: 'aviation', name: 'Aviation', icon: Plane, color: '#fbbf24', topColor: '#fbbf24', bottomColor: '#1e3a8a', subtitle: 'Aerospace Engineering • Supersonic Flight Deck', desc: 'Studying attitudinal horizon cockpit instruments, aerodynamic airframes, and technical specifications of historic surveillance and fighter aircraft.', bgImage: '/informal/aviation.jpg' },
  ];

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

  // Konami Code listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const history = [...keyHistory, e.key];
      if (history.length > 10) history.shift();
      setKeyHistory(history);

      const konami = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
      const checkCode = () => {
        if (history.length !== 10) return false;
        return konami.every((val, i) => val.toLowerCase() === history[i].toLowerCase());
      };

      if (checkCode()) {
        setVaultUnlocked(true);
        setKeyHistory([]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [keyHistory]);

  const handleStarClick = (id: number) => {
    setActiveStarId(id);
    const fact = STAR_FACTS[Math.floor(Math.random() * STAR_FACTS.length)];
    setFactToast({ visible: true, text: fact });
    setTimeout(() => {
      setFactToast(prev => prev.text === fact ? { visible: false, text: '' } : prev);
      setActiveStarId(prev => prev === id ? null : prev);
    }, 7000);
  };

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

      {/* STAR FACTS CLICKS */}
      {activeStars.map(star => {
        const isActive = activeStarId === star.id;
        return (
          <button
            key={star.id}
            onClick={() => handleStarClick(star.id)}
            className="absolute group clickable p-2 transition-all duration-300 z-10 outline-none"
            style={{ top: star.top, left: star.left }}
          >
            <motion.div
              animate={isActive ? { scale: [1, 2.5, 1.5], rotate: 180 } : { scale: [1, 1.3, 1] }}
              transition={isActive ? { duration: 0.5 } : { duration: 3 + Math.random() * 2, repeat: Infinity }}
              className={`w-2.5 h-2.5 rounded-full flex items-center justify-center ${isActive ? 'bg-cyan-400' : 'bg-white opacity-20 group-hover:opacity-100'}`}
              style={{
                boxShadow: isActive ? '0 0 10px #22d3ee' : '0 0 4px rgba(255,255,255,0.4)'
              }}
            >
              {isActive && <Sparkles size={5} className="text-white" />}
            </motion.div>
          </button>
        );
      })}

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
          SYSTEM STABLE • TRY KONAMI CODE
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

            {/* Pill shaped Play Button */}
            <div className="mt-2">
              <button 
                className="btn ps5-play-btn flex items-center gap-2.5 px-8 py-3.5 clickable"
                style={{
                  '--btn-glow-color': activeData.color,
                } as React.CSSProperties}
              >
                <Play size={15} fill="currentColor" />
                PLAY GAME
              </button>
            </div>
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
        <span>[B] [A] Secret Code</span>
      </div>

      {/* EASTER EGG: DEEP MIND ARCHIVE */}
      <AnimatePresence>
        {vaultUnlocked && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.4 }}
            className="absolute inset-0 flex items-center justify-center p-6 z-[100] bg-black/90 backdrop-blur-md"
          >
            <div className="w-full max-w-2xl secret-vault-bg p-8 rounded-2xl border border-purple-500/30 flex flex-col relative">
              <button 
                onClick={() => setVaultUnlocked(false)}
                className="absolute top-4 right-4 text-purple-400 hover:text-white transition-colors p-2 clickable"
              >
                <X size={20} />
              </button>

              <div className="flex items-center gap-3 border-b border-purple-500/30 pb-4 mb-6">
                <Terminal className="text-purple-400 animate-pulse" size={24} />
                <div>
                  <h2 className="text-2xl font-bold font-heading text-white tracking-wide">
                    DEEP MIND ARCHIVE
                  </h2>
                  <p className="text-[10px] font-mono text-purple-400/80 uppercase">
                    SYSTEM INFILTRATION LEVEL 9: ACCESS GRANTED
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-5 my-2">
                {SECRET_PROJECTS.map(proj => (
                  <div key={proj.id} className="p-5 rounded-xl border border-white-05 bg-white-02 relative overflow-hidden group">
                    <div 
                      className="absolute left-0 top-0 bottom-0 w-1" 
                      style={{ backgroundColor: proj.color }}
                    />
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="font-bold text-lg text-white">
                        {proj.title}
                      </h3>
                      <span className="px-2 py-0.5 rounded text-[9px] font-mono uppercase bg-white-05 border border-white-08 text-text-secondary">
                        {proj.status}
                      </span>
                    </div>
                    <p className="text-xs text-text-secondary leading-relaxed">
                      {proj.desc}
                    </p>
                    <div className="flex justify-between items-center mt-3 text-[10px] font-mono text-text-muted">
                      <span>Clearance: {proj.clearance}</span>
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: proj.color }}>
                        // SYNC COMPLETE
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={() => setVaultUnlocked(false)}
                className="btn btn-secondary clickable w-full py-3 mt-6 text-sm font-bold font-heading rounded-xl border border-purple-500/30 bg-purple-950/20 hover:bg-purple-900/30 text-purple-300"
              >
                Secure and Close Archive
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* STAR FACT TOAST NOTIFICATION */}
      <AnimatePresence>
        {factToast.visible && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="ps5-fact-alert pointer-events-auto"
          >
            <div className="text-cyan-600 mt-0.5">
              <Sparkles size={18} className="animate-pulse" />
            </div>
            <div>
              <h4 className="text-xs font-heading font-black uppercase tracking-wider text-cyan-600 mb-1">
                Cosmic Fact Found
              </h4>
              <p className="text-[11px] leading-relaxed text-zinc-800">
                {factToast.text}
              </p>
            </div>
            <button
              onClick={() => setFactToast({ visible: false, text: '' })}
              className="text-zinc-400 hover:text-zinc-800 transition-colors self-start clickable"
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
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
        className="ps5-activity-card"
        variants={cardVariants}
        initial="hidden"
        animate="visible"
        custom={0}
      >
        <span className="ps5-card-title text-violet-400">Competitive Rating Overview</span>
        <div className="flex-1 flex items-center justify-between mt-1">
          <div>
            <h4 className="text-lg font-bold font-heading text-white">ASCENDANT I</h4>
            <p className="text-[10px] text-text-muted mt-0.5 font-mono">
              Peak: Ascendant II • Level 811
            </p>
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] font-mono leading-tight">
              <div>K/D: <span className="text-white font-bold">0.93</span></div>
              <div>Win %: <span className="text-white font-bold">33.3%</span></div>
              <div>ACS: <span className="text-white font-bold">227.3</span></div>
              <div>KAST: <span className="text-white font-bold">69.6%</span></div>
              <div className="col-span-2 text-text-muted mt-1 text-[9px]">
                Matches: 6 • ADR: 143.6
              </div>
            </div>
          </div>
          <AscendantBadge />
        </div>
      </motion.div>

      {/* CARD 2: PREMIER TEAM ROSTER */}
      <motion.div 
        className="ps5-activity-card"
        variants={cardVariants}
        initial="hidden"
        animate="visible"
        custom={1}
      >
        <span className="ps5-card-title text-red-400">Premier: PINKPUCCHIESP</span>
        <div className="flex-1 flex flex-col justify-center gap-1.5 mt-1 font-mono text-[9px] max-h-[170px] overflow-y-auto">
          <div className="flex justify-between items-center p-1.5 rounded bg-white-02 border border-white-05">
            <span className="font-semibold text-white">AYYJAE #9999</span>
            <span className="bg-red-500/10 text-red-400 border border-red-500/20 px-1 py-0.2 rounded font-bold text-[8px]">CAPTAIN</span>
          </div>
          <div className="flex justify-between items-center p-1.5 rounded bg-white-02 border border-white-05 text-text-secondary">
            <span>SAJEED TANDOORI #DRILL</span>
            <span>MEMBER</span>
          </div>
          <div className="flex justify-between items-center p-1.5 rounded bg-white-02 border border-white-05 text-text-secondary">
            <span>Danzarblade #777</span>
            <span>MEMBER</span>
          </div>
          <div className="flex justify-between items-center p-1.5 rounded bg-white-02 border border-white-05 text-text-secondary">
            <span>RIYAZ WAITER #DRILL</span>
            <span>MEMBER</span>
          </div>
          <div className="flex justify-between items-center p-1.5 rounded bg-white-02 border border-white-05 text-text-secondary">
            <span>TAHIR CHAIWALA #DRILL</span>
            <span>MEMBER</span>
          </div>
          <div className="flex justify-between items-center p-1.5 rounded bg-white-02 border border-white-05 text-text-secondary">
            <span>quandaladingle #6969</span>
            <span>MEMBER</span>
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
