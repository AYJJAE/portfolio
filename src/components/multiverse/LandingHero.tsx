import React, { forwardRef, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { ArrowDown, ArrowRight, FileText } from 'lucide-react';
import { portfolioData } from '../../config/portfolio';
import { GithubIcon, LinkedinIcon } from '../BrandIcons';

interface LandingHeroProps {
  /** Static layout flag for reduced-motion / non-WebGL fallback */
  isFallback?: boolean;
  onEnterUniverse: () => void;
  onQuickPortalWarp: (portalId: string) => void;
}

/**
 * Full-screen Cinematic Landing Hero.
 * Scroll dissolution is driven imperatively via `ref` in UniverseEngine's
 * synchronized 120Hz loop, and portrait 3D tilt runs via direct DOM transform
 * damping — resulting in ZERO React re-renders during scroll or mouse movement.
 */
export const LandingHero = forwardRef<HTMLElement, LandingHeroProps>(
  ({ isFallback = false, onEnterUniverse, onQuickPortalWarp }, ref) => {
    const assemblyRef = useRef<HTMLDivElement | null>(null);
    const tiltTargetRef = useRef({ rx: 0, ry: 0 });
    const tiltCurrentRef = useRef({ rx: 0, ry: 0 });
    const tiltRafRef = useRef<number | null>(null);
    const lastTiltMsRef = useRef<number>(0);

    // Frame-rate-independent damped portrait tilt (only runs while moving/settling)
    const scheduleTiltLoop = () => {
      if (tiltRafRef.current !== null) return;
      lastTiltMsRef.current = performance.now();

      const step = () => {
        const now = performance.now();
        const dt = Math.min(Math.max((now - lastTiltMsRef.current) / 1000, 0.001), 0.05);
        lastTiltMsRef.current = now;

        const alpha = 1 - Math.exp(-10 * dt);
        const cur = tiltCurrentRef.current;
        const tgt = tiltTargetRef.current;

        cur.rx += (tgt.rx - cur.rx) * alpha;
        cur.ry += (tgt.ry - cur.ry) * alpha;

        if (assemblyRef.current) {
          assemblyRef.current.style.transform = `rotateX(${cur.rx.toFixed(3)}deg) rotateY(${cur.ry.toFixed(3)}deg)`;
        }

        if (Math.abs(tgt.rx - cur.rx) > 0.02 || Math.abs(tgt.ry - cur.ry) > 0.02) {
          tiltRafRef.current = requestAnimationFrame(step);
        } else {
          cur.rx = tgt.rx;
          cur.ry = tgt.ry;
          if (assemblyRef.current) {
            assemblyRef.current.style.transform = `rotateX(${cur.rx.toFixed(2)}deg) rotateY(${cur.ry.toFixed(2)}deg)`;
          }
          tiltRafRef.current = null;
        }
      };

      tiltRafRef.current = requestAnimationFrame(step);
    };

    useEffect(() => {
      return () => {
        if (tiltRafRef.current !== null) cancelAnimationFrame(tiltRafRef.current);
      };
    }, []);

    const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'mouse') return;
      const rect = e.currentTarget.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
      tiltTargetRef.current.rx = -ny * 9.5;
      tiltTargetRef.current.ry = nx * 11;
      scheduleTiltLoop();
    };

    const handleStagePointerLeave = () => {
      tiltTargetRef.current.rx = 0;
      tiltTargetRef.current.ry = 0;
      scheduleTiltLoop();
    };

    return (
      <section
        ref={ref}
        aria-label="Welcome to Aarya Joshi's Multiverse"
        className={
          isFallback
            ? 'relative min-h-screen flex items-center justify-center px-6 py-24'
            : 'mv-hero-layer'
        }
      >
        <div className="mv-hero-atmosphere" aria-hidden="true" />

        <div className="mv-hero-grid">
          {/* LEFT COLUMN — Monumental Typography & Preserved Welcome Narrative */}
          <motion.div
            className="mv-hero-copy"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mv-hero-eyebrow">
              <span className="mv-hero-eyebrow-line" aria-hidden="true" />
              <span>Welcome to the Multiverse of</span>
            </div>

            <h1 className="mv-hero-name">{portfolioData.personal.name}</h1>

            <p className="mv-hero-tagline">
              {portfolioData.personal.title}{' '}
              <span className="mv-hero-tagline-accent">
                {portfolioData.personal.highlightTitle}
              </span>
            </p>

            <p className="mv-hero-bio">{portfolioData.personal.subTitle}</p>

            <p className="mv-hero-quote">{portfolioData.personal.extraSubTitle}</p>

            <div className="mv-hero-actions">
              <button type="button" onClick={onEnterUniverse} className="mv-btn-enter">
                <span>Enter the Universe</span>
                <ArrowDown size={15} />
              </button>

              <button
                type="button"
                onClick={() => onQuickPortalWarp('projects')}
                className="mv-btn-ghost"
              >
                <span>View Projects</span>
                <ArrowRight size={14} />
              </button>

              <button
                type="button"
                onClick={() => onQuickPortalWarp('contact')}
                className="mv-btn-ghost"
              >
                <span>Get in Touch</span>
              </button>
            </div>

            {/* Preserved direct profile links */}
            <div className="mv-hero-socials">
              <a
                href={portfolioData.personal.resumeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mv-top-link"
              >
                <FileText size={14} />
                <span>Resume / CV</span>
              </a>
              {portfolioData.socials.github && (
                <>
                  <span className="mv-top-divider" aria-hidden="true" />
                  <a
                    href={portfolioData.socials.github}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mv-top-link"
                    aria-label="GitHub Profile"
                  >
                    <GithubIcon size={15} />
                    <span>GitHub</span>
                  </a>
                </>
              )}
              {portfolioData.socials.linkedin && (
                <>
                  <span className="mv-top-divider" aria-hidden="true" />
                  <a
                    href={portfolioData.socials.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mv-top-link"
                    aria-label="LinkedIn Profile"
                  >
                    <LinkedinIcon size={15} />
                    <span>LinkedIn</span>
                  </a>
                </>
              )}
            </div>
          </motion.div>

          {/* RIGHT COLUMN — Sculptural Orbital-Lens Portrait Mask */}
          <motion.div
            className="mv-portrait-stage"
            initial={{ opacity: 0, scale: 0.93 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.95, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            onPointerMove={handleStagePointerMove}
            onPointerLeave={handleStagePointerLeave}
          >
            <div ref={assemblyRef} className="mv-portrait-assembly">
              <div className="mv-portrait-halo" aria-hidden="true" />

              {/* Precision Astrolabe Celestial Rings */}
              <svg
                className="mv-portrait-rings"
                viewBox="0 0 420 420"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="mvAmberCyan" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.85" />
                    <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#fb923c" stopOpacity="0.8" />
                  </linearGradient>
                </defs>

                <g className="mv-ring-slow">
                  <circle
                    cx="210"
                    cy="210"
                    r="196"
                    stroke="url(#mvAmberCyan)"
                    strokeWidth="0.9"
                    strokeDasharray="68 24 8 24"
                    opacity="0.72"
                  />
                  <circle cx="210" cy="14" r="3" fill="#fbbf24" />
                  <circle cx="406" cy="210" r="2.2" fill="#38bdf8" />
                </g>

                <g className="mv-ring-reverse">
                  <circle
                    cx="210"
                    cy="210"
                    r="176"
                    stroke="rgba(255, 255, 255, 0.22)"
                    strokeWidth="0.75"
                    strokeDasharray="2 10"
                  />
                  <path
                    d="M 210 26 A 184 184 0 0 1 368 118"
                    stroke="#fbbf24"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    opacity="0.75"
                  />
                  <path
                    d="M 210 394 A 184 184 0 0 1 52 302"
                    stroke="#38bdf8"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    opacity="0.65"
                  />
                </g>
              </svg>

              {/* Feathered Eclipse Portrait Aperture — Exact existing photograph /pfp.jpeg */}
              <div className="mv-portrait-mask">
                <img
                  src={portfolioData.personal.avatarUrl}
                  alt={portfolioData.personal.name}
                  className="mv-portrait-img"
                  decoding="async"
                  fetchPriority="high"
                />
                <div className="mv-portrait-vignette" aria-hidden="true" />
              </div>

              <span className="mv-portrait-coord" aria-hidden="true">
                19.0760° N · 72.8777° E
              </span>
            </div>
          </motion.div>
        </div>

        {!isFallback && (
          <button
            type="button"
            onClick={onEnterUniverse}
            className="mv-scroll-cue"
            aria-label="Scroll to enter the 3D universe"
          >
            <span className="mv-scroll-cue-text">Scroll to Enter Universe</span>
            <span className="mv-scroll-stem" aria-hidden="true" />
          </button>
        )}
      </section>
    );
  }
);

LandingHero.displayName = 'LandingHero';
