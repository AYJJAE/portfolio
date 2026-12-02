import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  ArrowUpRight,
  Calendar,
  Cpu,
  ExternalLink,
  Grid,
  Network,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  NEXUS_CERT_MAP,
  NEXUS_CERT_NODES,
  NEXUS_CLUSTERS,
  NEXUS_PROJECT_MAP,
  NEXUS_SKILL_MAP,
  NEXUS_SKILL_NODES,
  type NeuralCertNode,
  type NeuralSkillNode,
} from '../config/neuralNexus';
import { NeuralNexusEngine, type NexusChamber } from '../three/NeuralNexusEngine';
import { isWebGLAvailable } from '../three/UniverseEngine';
import { transitionController } from '../controllers/PortalTransitionController';
import { audioEngine } from '../audio/AudioEngine';
import './SkillsNexusPage.css';

interface SkillsNexusPageProps {
  reducedMotion: boolean;
  onReturnMidpoint: () => void;
  onFallbackReturn: () => void;
}

export const SkillsNexusPage: React.FC<SkillsNexusPageProps> = ({
  reducedMotion,
  onReturnMidpoint,
  onFallbackReturn,
}) => {
  const [webglSupported] = useState<boolean>(() => isWebGLAvailable());
  const use3D = webglSupported && !reducedMotion;

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NeuralNexusEngine | null>(null);
  const hoverPillRef = useRef<HTMLDivElement | null>(null);

  const [chamber, setChamber] = useState<NexusChamber>('network');
  const [viewMode, setViewMode] = useState<'3d' | 'index'>(use3D ? '3d' : 'index');
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [selectedSkill, setSelectedSkill] = useState<NeuralSkillNode | null>(null);
  const [inspectedCert, setInspectedCert] = useState<NeuralCertNode | null>(null);
  const [scannerState, setScannerState] = useState<{
    active: boolean;
    clusterIndex: number;
  }>({ active: false, clusterIndex: -1 });
  const [isReturning, setIsReturning] = useState(false);

  const isReturningRef = useRef(false);
  const onReturnMidpointRef = useRef(onReturnMidpoint);
  const onFallbackReturnRef = useRef(onFallbackReturn);

  useEffect(() => {
    onReturnMidpointRef.current = onReturnMidpoint;
    onFallbackReturnRef.current = onFallbackReturn;
  }, [onReturnMidpoint, onFallbackReturn]);

  // Play neural core initialization sound on arrival
  useEffect(() => {
    const timer = window.setTimeout(() => {
      audioEngine.playNeuralCoreInit();
    }, 140);
    return () => window.clearTimeout(timer);
  }, []);

  const triggerReturnToMultiverse = useCallback(() => {
    if (isReturningRef.current || transitionController.isTransitioning()) return;

    if (!use3D || !engineRef.current || viewMode !== '3d') {
      onFallbackReturnRef.current();
      return;
    }

    const tid = transitionController.begin({
      targetView: 'landing',
      label: 'Multiverse Hub',
      warpSfx: () => audioEngine.playReverseWarp(329.63),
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
      setSelectedSkill(null);
      setInspectedCert(null);
    } else {
      transitionController.finish(tid);
    }
  }, [use3D, viewMode]);

  const triggerReturnRef = useRef(triggerReturnToMultiverse);
  useEffect(() => {
    triggerReturnRef.current = triggerReturnToMultiverse;
  }, [triggerReturnToMultiverse]);

  // Initialize 120Hz Three.js NeuralNexusEngine once
  useEffect(() => {
    if (!use3D) return;
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new NeuralNexusEngine(host, {
      onSkillHover: (skill) => {
        if (skill) audioEngine.playPortalHover(392);
      },
      onSkillSelect: (skill) => {
        const idx = NEXUS_SKILL_NODES.findIndex((s) => s.id === skill.id);
        audioEngine.playNeuralNodeSelect(idx);
        setSelectedSkill(skill);
        setInspectedCert(null);
        setChamber('network');
      },
      onCertHover: (cert) => {
        if (cert) audioEngine.playPortalHover(523.25);
      },
      onCertSelect: (cert) => {
        audioEngine.playEnergyPulse();
        setInspectedCert(cert);
        setSelectedSkill(null);
      },
      onScannerStep: (clusterIndex) => {
        setScannerState({ active: true, clusterIndex });
      },
      onScannerComplete: () => {
        setScannerState({ active: false, clusterIndex: -1 });
      },
      onReturnPortalClick: () => {
        triggerReturnRef.current();
      },
      onHoverAnchorProjected: (label, x, y, visible) => {
        const el = hoverPillRef.current;
        if (!el) return;
        if (!visible || !label || isReturningRef.current) {
          if (el.style.opacity !== '0') el.style.opacity = '0';
          return;
        }
        const cx = Math.max(120, Math.min(window.innerWidth - 120, x));
        const cy = Math.max(90, Math.min(window.innerHeight - 90, y));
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

  // Keyboard shortcuts (Escape closes modals/panels)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspectedCert) {
          audioEngine.playPhotoClose();
          setInspectedCert(null);
          engineRef.current?.setSelectedCert(null);
        } else if (selectedSkill) {
          audioEngine.playPhotoClose();
          setSelectedSkill(null);
          engineRef.current?.setSelectedSkill(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedCert, selectedSkill]);

  const switchChamber = useCallback((next: NexusChamber) => {
    audioEngine.playChamberShift();
    setViewMode('3d');
    setChamber(next);
    setSelectedSkill(null);
    setInspectedCert(null);
    engineRef.current?.setChamber(next);
    engineRef.current?.setSelectedSkill(null);
    engineRef.current?.setSelectedCert(null);
  }, []);

  const handleSelectSkill = useCallback((skill: NeuralSkillNode) => {
    const idx = NEXUS_SKILL_NODES.findIndex((s) => s.id === skill.id);
    audioEngine.playNeuralNodeSelect(idx);
    setViewMode('3d');
    setChamber('network');
    setInspectedCert(null);
    setSelectedSkill(skill);
    engineRef.current?.setSelectedSkill(skill.id);
  }, []);

  const handleCloseSkill = useCallback(() => {
    audioEngine.playPhotoClose();
    setSelectedSkill(null);
    engineRef.current?.setSelectedSkill(null);
  }, []);

  const handleInspectCert = useCallback((cert: NeuralCertNode) => {
    audioEngine.playEnergyPulse();
    setSelectedSkill(null);
    setInspectedCert(cert);
    engineRef.current?.setSelectedCert(cert.id);
  }, []);

  const handleCloseCert = useCallback(() => {
    audioEngine.playPhotoClose();
    setInspectedCert(null);
    engineRef.current?.setSelectedCert(null);
  }, []);

  const handleCategoryFilter = useCallback((catId: string | null) => {
    audioEngine.playPortalHover(440);
    setActiveCategory(catId);
    engineRef.current?.setCategoryFilter(catId);
  }, []);

  const handleRunScanner = useCallback(() => {
    if (scannerState.active) return;
    if (viewMode !== '3d' && use3D) {
      setViewMode('3d');
    }
    setChamber('network');
    setSelectedSkill(null);
    setInspectedCert(null);
    engineRef.current?.setChamber('network');
    engineRef.current?.setSelectedSkill(null);
    engineRef.current?.setSelectedCert(null);

    const started = engineRef.current?.triggerSkillScanner();
    if (started) {
      audioEngine.playScannerSweep();
      setScannerState({ active: true, clusterIndex: 0 });
    }
  }, [scannerState.active, viewMode, use3D]);

  const activeScanCluster =
    scannerState.active && scannerState.clusterIndex >= 0
      ? NEXUS_CLUSTERS[scannerState.clusterIndex]
      : null;

  return (
    <div className="nexus-root">
      {/* 120Hz Three.js Neural Nexus WebGL Canvas */}
      {use3D && (
        <div
          ref={canvasHostRef}
          className={`nexus-canvas-host ${viewMode === 'index' ? 'is-dimmed' : ''}`}
          aria-hidden="true"
        />
      )}

      {/* Imperative 120Hz Hover Tooltip Anchor (zero React re-renders) */}
      <div ref={hoverPillRef} className="nexus-hover-pill" aria-hidden="true" />

      {/* Top Navigation HUD */}
      <header className="nexus-topbar">
        <div className="nexus-brand">
          <span className="nexus-brand-dot" />
          <span className="nexus-brand-code">04</span>
          <span className="nexus-brand-title">THE NEURAL NEXUS</span>
        </div>

        <nav className="nexus-nav-pills" aria-label="Neural Nexus chambers">
          {use3D && (
            <button
              type="button"
              className={`nexus-pill ${viewMode === '3d' && chamber === 'network' ? 'is-active' : ''}`}
              onClick={() => switchChamber('network')}
            >
              <Network size={13} />
              <span>Network</span>
            </button>
          )}
          {use3D && (
            <button
              type="button"
              className={`nexus-pill ${viewMode === '3d' && chamber === 'verified' ? 'is-active' : ''}`}
              onClick={() => switchChamber('verified')}
            >
              <ShieldCheck size={13} />
              <span>Verified Knowledge</span>
            </button>
          )}
          <button
            type="button"
            className={`nexus-pill ${viewMode === 'index' ? 'is-active' : ''}`}
            onClick={() => {
              audioEngine.playPortalHover(493.88);
              setViewMode((v) => (v === 'index' && use3D ? '3d' : 'index'));
            }}
          >
            <Grid size={13} />
            <span>Skills Index</span>
          </button>
        </nav>

        <div className="nexus-actions">
          {use3D && (
            <button
              type="button"
              className={`nexus-action-btn is-scanner ${scannerState.active ? 'is-scanning' : ''}`}
              onClick={handleRunScanner}
              disabled={scannerState.active}
              title="Run holographic Skill Scanner across all skill clusters"
            >
              <Activity size={13} />
              <span>{scannerState.active ? 'Scanning...' : 'Skill Scanner'}</span>
            </button>
          )}
          <button
            type="button"
            className="nexus-action-btn is-return"
            onClick={triggerReturnToMultiverse}
            disabled={isReturning}
            title="Return to Multiverse Landing"
          >
            <RotateCcw size={13} />
            <span>Multiverse</span>
          </button>
        </div>
      </header>

      {/* 3D Interactive Mode Overlays */}
      {use3D && viewMode === '3d' && !isReturning && (
        <>
          {/* Category Cluster Filter Strip (Network Chamber) */}
          {chamber === 'network' && (
            <div className="nexus-cluster-strip" role="region" aria-label="Skill categories">
              <button
                type="button"
                className={`nexus-cluster-chip ${activeCategory === null ? 'is-active' : ''}`}
                onClick={() => handleCategoryFilter(null)}
              >
                All ({NEXUS_SKILL_NODES.length})
              </button>
              {NEXUS_CLUSTERS.map((cl) => (
                <button
                  key={cl.id}
                  type="button"
                  className={`nexus-cluster-chip ${activeCategory === cl.id ? 'is-active' : ''}`}
                  onClick={() => handleCategoryFilter(activeCategory === cl.id ? null : cl.id)}
                >
                  <span className="nexus-cluster-dot" style={{ backgroundColor: cl.color }} />
                  <span>{cl.title}</span>
                </button>
              ))}
            </div>
          )}

          {/* Verified Knowledge Chamber Floating Header & Direct Cert Selector */}
          {chamber === 'verified' && !inspectedCert && (
            <div className="nexus-chamber-banner">
              <div className="nexus-chamber-kicker">VERIFIED KNOWLEDGE CHAMBER</div>
              <h1 className="nexus-chamber-heading">Certified Credentials</h1>
              <p className="nexus-chamber-sub">
                Tap a holographic credential monolith or select below to fire an energy pulse to its linked skills and inspect full details.
              </p>
              <div className="nexus-cert-quickrow">
                {NEXUS_CERT_NODES.map((cNode) => (
                  <button
                    key={cNode.id}
                    type="button"
                    className="nexus-cert-quickbtn"
                    onClick={() => handleInspectCert(cNode)}
                  >
                    <ShieldCheck size={14} />
                    <span>{cNode.cert.title}</span>
                    <ArrowUpRight size={13} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Subtle Interaction Hint + Authentic Gold Learning Legend (when no modal/drawer open) */}
          {chamber === 'network' && !selectedSkill && !scannerState.active && (
            <div className="nexus-bottom-hint">
              <div className="nexus-legend-pill">
                <span className="nexus-gold-pulse" aria-hidden="true" />
                <span>
                  Nodes pulsing in <strong>gold</strong> indicate skills currently I am actively learning.
                </span>
              </div>
              <div className="nexus-drag-hint">
                Drag to orbit · Tap any 3D node to inspect connected skills, credentials &amp; projects
              </div>
            </div>
          )}

          {/* Holographic Skill Scanner Real-Time Readout */}
          <AnimatePresence>
            {scannerState.active && activeScanCluster && (
              <motion.div
                className="nexus-scanner-hud"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 14 }}
                transition={{ duration: 0.25 }}
                role="status"
                aria-live="polite"
              >
                <div className="nexus-scanner-line" aria-hidden="true" />
                <div className="nexus-scanner-kicker">
                  <Activity size={13} />
                  <span>SKILL SCANNER ACTIVE · {activeScanCluster.code}</span>
                </div>
                <div className="nexus-scanner-title">{activeScanCluster.title}</div>
                <div className="nexus-scanner-list">
                  {activeScanCluster.skillIds.map((id) => {
                    const sk = NEXUS_SKILL_MAP.get(id);
                    if (!sk) return null;
                    return (
                      <span
                        key={id}
                        className={`nexus-scanner-tag ${sk.inProgress ? 'is-gold' : ''}`}
                      >
                        {sk.name}
                      </span>
                    );
                  })}
                </div>
                <div className="nexus-scanner-meta">
                  {activeScanCluster.skillIds.length} Skills · {NEXUS_CERT_NODES.length} Verified Credentials Indexed
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Interactive Skill Node Detail Panel */}
          <AnimatePresence>
            {selectedSkill && (
              <motion.aside
                key={selectedSkill.id}
                className="nexus-detail-panel"
                initial={{ opacity: 0, x: 24, y: 12 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                exit={{ opacity: 0, x: 24, y: 12 }}
                transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                aria-label={`Details for ${selectedSkill.name}`}
              >
                <div className="nexus-detail-head">
                  <div className="nexus-detail-kicker-row">
                    <span className="nexus-symbol-chip">{selectedSkill.symbol}</span>
                    <span className="nexus-detail-cat">{selectedSkill.categoryTitle}</span>
                  </div>
                  <button
                    type="button"
                    className="nexus-close-btn"
                    onClick={handleCloseSkill}
                    aria-label="Close skill details"
                  >
                    <X size={15} />
                  </button>
                </div>

                <h2 className="nexus-detail-title">{selectedSkill.name}</h2>

                {selectedSkill.inProgress && (
                  <div className="nexus-learning-badge">
                    <Sparkles size={12} />
                    <span>Actively Learning</span>
                  </div>
                )}

                {/* Connected Neural Skill Pathways */}
                {selectedSkill.connectedSkillIds.length > 0 && (
                  <div className="nexus-detail-section">
                    <div className="nexus-section-label">Connected Pathways</div>
                    <div className="nexus-chip-wrap">
                      {selectedSkill.connectedSkillIds.map((cid) => {
                        const neighbor = NEXUS_SKILL_MAP.get(cid);
                        if (!neighbor) return null;
                        return (
                          <button
                            key={cid}
                            type="button"
                            className={`nexus-link-chip ${neighbor.inProgress ? 'is-gold' : ''}`}
                            onClick={() => handleSelectSkill(neighbor)}
                          >
                            <Cpu size={11} />
                            <span>{neighbor.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Associated Certifications */}
                {selectedSkill.relatedCertIds.length > 0 && (
                  <div className="nexus-detail-section">
                    <div className="nexus-section-label">Verified Knowledge</div>
                    <div className="nexus-stack-list">
                      {selectedSkill.relatedCertIds.map((certId) => {
                        const cNode = NEXUS_CERT_MAP.get(certId);
                        if (!cNode) return null;
                        return (
                          <button
                            key={certId}
                            type="button"
                            className="nexus-cert-mini"
                            onClick={() => handleInspectCert(cNode)}
                          >
                            <ShieldCheck size={14} className="nexus-cyan-icon" />
                            <div className="nexus-cert-mini-text">
                              <strong>{cNode.cert.title}</strong>
                              <span>
                                {cNode.cert.issuer} · Issued {cNode.cert.date}
                              </span>
                            </div>
                            <ArrowUpRight size={13} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Relevant Projects (strictly from portfolioData.projects) */}
                {selectedSkill.relatedProjectIds.length > 0 && (
                  <div className="nexus-detail-section">
                    <div className="nexus-section-label">
                      Applied in Projects ({selectedSkill.relatedProjectIds.length})
                    </div>
                    <div className="nexus-proj-list">
                      {selectedSkill.relatedProjectIds.map((pid) => {
                        const proj = NEXUS_PROJECT_MAP.get(pid);
                        if (!proj) return null;
                        return (
                          <a
                            key={pid}
                            href={proj.demoUrl || '/projects'}
                            target={proj.demoUrl ? '_blank' : undefined}
                            rel={proj.demoUrl ? 'noopener noreferrer' : undefined}
                            className="nexus-proj-row"
                          >
                            <div>
                              <strong>{proj.title}</strong>
                              <span>{proj.tags.slice(0, 3).join(' · ')}</span>
                            </div>
                            <ExternalLink size={12} />
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}
              </motion.aside>
            )}
          </AnimatePresence>
        </>
      )}

      {/* Clean Accessible Skills & Verified Knowledge Index Mode (also Reduced-Motion fallback) */}
      {viewMode === 'index' && (
        <main className="nexus-index-scroll" aria-label="Accessible Skills and Certifications Index">
          <div className="nexus-index-inner">
            <div className="nexus-index-hero">
              <div className="nexus-chamber-kicker">NEURAL ARCHITECTURE · ACCESSIBLE INDEX</div>
              <h1>Skills &amp; Verified Knowledge</h1>
              <p>
                Every technical discipline and verified credential organized by domain. Select any skill or certificate to inspect connections{use3D ? ' or jump straight into the 3D Neural Nexus.' : '.'}
              </p>
              <div className="nexus-legend-pill is-inline">
                <span className="nexus-gold-pulse" aria-hidden="true" />
                <span>
                  Skills pulsing in <strong>gold</strong> indicate skills currently I am actively learning.
                </span>
              </div>
            </div>

            {/* Skill Categories Grid */}
            <section className="nexus-index-grid" aria-label="Technical Skills">
              {NEXUS_CLUSTERS.map((cluster) => (
                <div key={cluster.id} className="nexus-index-card">
                  <div className="nexus-index-card-head">
                    <span className="nexus-index-code">{cluster.code}</span>
                    <h2>{cluster.title}</h2>
                  </div>
                  <div className="nexus-index-skills">
                    {cluster.skillIds.map((id) => {
                      const sk = NEXUS_SKILL_MAP.get(id);
                      if (!sk) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          className={`nexus-index-skill-row ${sk.inProgress ? 'is-gold' : ''}`}
                          onClick={() => {
                            if (use3D) {
                              handleSelectSkill(sk);
                            } else {
                              setSelectedSkill(sk);
                            }
                          }}
                        >
                          <span className="nexus-symbol-chip is-sm">{sk.symbol}</span>
                          <span className="nexus-index-skill-name">{sk.name}</span>
                          {sk.inProgress && (
                            <span className="nexus-index-gold-tag">Actively Learning</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>

            {/* Verified Knowledge Certifications Section */}
            <section className="nexus-index-certs" aria-label="Verified Knowledge Certifications">
              <div className="nexus-index-certs-head">
                <ShieldCheck size={18} className="nexus-cyan-icon" />
                <h2>Verified Knowledge</h2>
              </div>
              <div className="nexus-index-cert-grid">
                {NEXUS_CERT_NODES.map((cNode) => (
                  <article key={cNode.id} className="nexus-index-cert-card">
                    <div className="nexus-cert-issuer">{cNode.cert.issuer}</div>
                    <h3>{cNode.cert.title}</h3>
                    <div className="nexus-cert-date">
                      <Calendar size={12} />
                      <span>Issued {cNode.cert.date}</span>
                    </div>
                    <div className="nexus-cert-tags">
                      {cNode.cert.tags.map((tag) => (
                        <span key={tag} className="nexus-cert-tag">
                          {tag}
                        </span>
                      ))}
                    </div>
                    <div className="nexus-cert-card-actions">
                      <button
                        type="button"
                        className="nexus-cert-btn is-secondary"
                        onClick={() => handleInspectCert(cNode)}
                      >
                        Inspect Panel
                      </button>
                      <a
                        href={cNode.cert.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="nexus-cert-btn is-primary"
                      >
                        <span>Verify Credential</span>
                        <ExternalLink size={12} />
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </main>
      )}

      {/* Full-Resolution Holographic Certificate Inspector Modal */}
      <AnimatePresence>
        {inspectedCert && (
          <motion.div
            className="nexus-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleCloseCert}
            role="dialog"
            aria-modal="true"
            aria-label={inspectedCert.cert.title}
          >
            <motion.div
              className="nexus-cert-modal"
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="nexus-modal-head">
                <div className="nexus-modal-badge">
                  <ShieldCheck size={15} />
                  <span>VERIFIED KNOWLEDGE · CREDENTIAL RECORD</span>
                </div>
                <button
                  type="button"
                  className="nexus-close-btn"
                  onClick={handleCloseCert}
                  aria-label="Close credential inspector"
                >
                  <X size={16} />
                </button>
              </div>

              {/* High-Resolution Credential Holographic Plaque */}
              <div className="nexus-cert-plaque">
                <div className="nexus-cert-plaque-glow" aria-hidden="true" />
                <div className="nexus-cert-issuer">{inspectedCert.cert.issuer}</div>
                <h2 className="nexus-cert-modal-title">{inspectedCert.cert.title}</h2>
                <div className="nexus-cert-date">
                  <Calendar size={13} />
                  <span>Issued {inspectedCert.cert.date}</span>
                </div>
                <div className="nexus-cert-tags">
                  {inspectedCert.cert.tags.map((tag) => (
                    <span key={tag} className="nexus-cert-tag">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* Linked Skills Illuminated by Energy Pulse */}
              {inspectedCert.relatedSkillIds.length > 0 && (
                <div className="nexus-detail-section">
                  <div className="nexus-section-label">Connected Skills in Neural Nexus</div>
                  <div className="nexus-chip-wrap">
                    {inspectedCert.relatedSkillIds.map((skId) => {
                      const sk = NEXUS_SKILL_MAP.get(skId);
                      if (!sk) return null;
                      return (
                        <button
                          key={skId}
                          type="button"
                          className="nexus-link-chip"
                          onClick={() => handleSelectSkill(sk)}
                        >
                          <Cpu size={11} />
                          <span>{sk.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="nexus-modal-footer">
                <a
                  href={inspectedCert.cert.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nexus-cert-btn is-primary is-lg"
                >
                  <span>Verify Official Credential</span>
                  <ExternalLink size={14} />
                </a>
                {use3D && (
                  <button
                    type="button"
                    className="nexus-cert-btn is-secondary is-lg"
                    onClick={() => {
                      audioEngine.playEnergyPulse();
                      engineRef.current?.triggerCertEnergyWave(inspectedCert.id);
                    }}
                  >
                    <Activity size={14} />
                    <span>Pulse Neural Pathways</span>
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
