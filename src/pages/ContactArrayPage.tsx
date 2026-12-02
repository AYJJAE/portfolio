import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Layers,
  Mail,
  Radio,
  RotateCcw,
  Satellite,
  Send,
  Signal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  COMM_CHANNELS,
  COMM_TRANSMISSION_CONFIG,
  type CommChannel,
  type CommChannelKind,
} from '../config/contactArray';
import { GithubIcon, LinkedinIcon } from '../components/BrandIcons';
import { ContactArrayEngine } from '../three/ContactArrayEngine';
import { isWebGLAvailable } from '../three/UniverseEngine';
import { transitionController } from '../controllers/PortalTransitionController';
import { audioEngine } from '../audio/AudioEngine';
import './ContactArrayPage.css';

interface ContactArrayPageProps {
  reducedMotion: boolean;
  onReturnMidpoint: () => void;
  onFallbackReturn: () => void;
}

type TransmitStatus = 'idle' | 'sending' | 'success' | 'error';

const TRANSMIT_STAGES = [
  'Encoding Signal Packet',
  'Locking Orbital Relay Satellite',
  'Awaiting Verified Delivery Ack',
];

function ChannelIcon({ id, size = 16 }: { id: CommChannelKind; size?: number }) {
  if (id === 'email') return <Mail size={size} />;
  if (id === 'github') return <GithubIcon size={size} />;
  if (id === 'linkedin') return <LinkedinIcon size={size} />;
  return <FileText size={size} />;
}

function broadcastComposingState(composing: boolean): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('aaarya:composing-state', { detail: { composing } })
  );
}

export const ContactArrayPage: React.FC<ContactArrayPageProps> = ({
  reducedMotion,
  onReturnMidpoint,
  onFallbackReturn,
}) => {
  const [webglSupported] = useState<boolean>(() => isWebGLAvailable());
  const use3D = webglSupported && !reducedMotion;

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ContactArrayEngine | null>(null);
  const hoverPillRef = useRef<HTMLDivElement | null>(null);

  const [viewMode, setViewMode] = useState<'3d' | 'console'>(use3D ? '3d' : 'console');
  const [introPlaying, setIntroPlaying] = useState(use3D);
  const [selectedChannel, setSelectedChannel] = useState<CommChannel | null>(null);
  const [beamingChannelId, setBeamingChannelId] = useState<CommChannelKind | null>(null);
  const [beamStatusText, setBeamStatusText] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(!use3D);
  const [isReturning, setIsReturning] = useState(false);

  // Transmission Console state (real Web3Forms backend — zero fake confirmations)
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [isFieldFocused, setIsFieldFocused] = useState(false);
  const [txStatus, setTxStatus] = useState<TransmitStatus>('idle');
  const [txStageIndex, setTxStageIndex] = useState(0);
  const [txProgress, setTxProgress] = useState(0);
  const [txFeedback, setTxFeedback] = useState('');
  const [txTimestamp, setTxTimestamp] = useState('');

  const isReturningRef = useRef(false);
  const onReturnMidpointRef = useRef(onReturnMidpoint);
  const onFallbackReturnRef = useRef(onFallbackReturn);

  useEffect(() => {
    onReturnMidpointRef.current = onReturnMidpoint;
    onFallbackReturnRef.current = onFallbackReturn;
  }, [onReturnMidpoint, onFallbackReturn]);

  // Peaceful deep-space observatory arrival resonance (zero background music)
  useEffect(() => {
    const t = window.setTimeout(() => {
      audioEngine.playCommArrival();
    }, 150);
    return () => window.clearTimeout(t);
  }, []);

  // Notify VEXIS whenever visitor is actively composing a message so he NEVER interrupts!
  const isActivelyComposing =
    isFieldFocused ||
    txStatus === 'sending' ||
    (consoleOpen &&
      Boolean(
        formData.name.trim() ||
          formData.email.trim() ||
          formData.subject.trim() ||
          formData.message.trim()
      ));

  useEffect(() => {
    broadcastComposingState(isActivelyComposing);
    return () => broadcastComposingState(false);
  }, [isActivelyComposing]);

  const selectChannel = useCallback((channel: CommChannel, autoLaunchExternal = false) => {
    audioEngine.playSatelliteLock();
    setIntroPlaying(false);
    setSelectedChannel(channel);
    setBeamStatusText(null);

    if (engineRef.current && use3D) {
      if (autoLaunchExternal) {
        setBeamingChannelId(channel.id);
        setBeamStatusText(`Transmitting carrier beam via Relay Satellite → ${channel.label}...`);
        engineRef.current.triggerChannelTransmission(channel.id, () => {
          setBeamingChannelId(null);
          const popup = window.open(channel.url, '_blank', 'noopener,noreferrer');
          if (!popup) {
            setBeamStatusText(
              `Beam locked on ${channel.label}. Tap "Open Directly" below if your browser blocked a new tab.`
            );
          } else {
            setBeamStatusText(`Uplink established with ${channel.label}.`);
          }
        });
      } else {
        engineRef.current.focusChannel(channel.id);
      }
    } else if (autoLaunchExternal) {
      window.open(channel.url, '_blank', 'noopener,noreferrer');
    }
  }, [use3D]);

  const handleCopyEmail = useCallback(async (email: string) => {
    audioEngine.playPortalHover(493.88);
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2200);
    } catch {
      // Fallback copy unavailable in restricted context
    }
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
      warpSfx: () => audioEngine.playReverseWarp(493.88),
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
      onFallbackReturnRef.current();
    }
  }, [use3D, viewMode]);

  const triggerReturnRef = useRef(triggerReturnToMultiverse);
  const selectChannelRef = useRef(selectChannel);
  useEffect(() => {
    triggerReturnRef.current = triggerReturnToMultiverse;
    selectChannelRef.current = selectChannel;
  }, [triggerReturnToMultiverse, selectChannel]);

  // Mount 3D ContactArrayEngine cleanly when in 3D mode
  useEffect(() => {
    if (!use3D || viewMode !== '3d') return;
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new ContactArrayEngine(host, {
      onTerminalSelect: (channel) => {
        selectChannelRef.current(channel, false);
      },
      onTerminalHover: (channel, sx, sy) => {
        const pill = hoverPillRef.current;
        if (!pill) return;
        if (!channel) {
          pill.style.opacity = '0';
          return;
        }
        pill.textContent = `${channel.code} · ${channel.label} (${channel.frequencyMhz})`;
        pill.style.opacity = '1';
        pill.style.transform = `translate3d(${Math.min(window.innerWidth - 260, sx + 16)}px, ${Math.max(70, sy - 22)}px, 0)`;
      },
      onReturnPortalClick: () => {
        triggerReturnRef.current();
      },
      onArrivalComplete: () => {
        setIntroPlaying(false);
      },
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [use3D, viewMode]);

  // Animate transmission progress telemetry ONLY while genuine request is in flight
  useEffect(() => {
    if (txStatus !== 'sending') return;
    const t1 = window.setInterval(() => {
      setTxProgress((prev) => (prev < 88 ? Math.min(88, prev + 9) : prev));
      setTxStageIndex((prev) => (prev < TRANSMIT_STAGES.length - 1 ? prev + 1 : prev));
    }, 420);
    return () => window.clearInterval(t1);
  }, [txStatus]);

  const handleFieldChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (txStatus === 'error') {
      setTxStatus('idle');
      setTxFeedback('');
    }
  };

  const validateForm = (): string | null => {
    if (!formData.name.trim()) return 'Sender identification is required.';
    if (!formData.email.trim()) return 'Communication address (email) is required.';
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email.trim())) {
      return 'Please enter a valid communication email address.';
    }
    if (!formData.subject.trim()) return 'Transmission subject is required.';
    if (!formData.message.trim()) return 'Message payload cannot be empty.';
    if (!COMM_TRANSMISSION_CONFIG.accessKey) {
      return 'Transmission relay key is not configured. Use direct email below.';
    }
    return null;
  };

  const handleTransmitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateForm();
    if (validationErr) {
      setTxStatus('error');
      setTxFeedback(validationErr);
      return;
    }

    audioEngine.playTransmissionPulse();
    setTxStageIndex(0);
    setTxProgress(18);
    setTxStatus('sending');
    setTxFeedback('');
    engineRef.current?.setFormTransmitting(true);

    try {
      const response = await fetch(COMM_TRANSMISSION_CONFIG.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          access_key: COMM_TRANSMISSION_CONFIG.accessKey,
          name: formData.name.trim(),
          email: formData.email.trim(),
          subject: `[Communication Array] ${formData.subject.trim()}`,
          message: formData.message.trim(),
          from_name: "Aarya's Multiverse — Communication Array",
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
      };

      if (response.ok && data.success === true) {
        setTxProgress(100);
        setTxStatus('success');
        setTxFeedback(
          data.message ||
            `Transmission confirmed and delivered to ${COMM_TRANSMISSION_CONFIG.recipientName}.`
        );
        setTxTimestamp(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );
        setFormData({ name: '', email: '', subject: '', message: '' });
      } else {
        setTxProgress(0);
        setTxStatus('error');
        setTxFeedback(
          data.message ||
            `Relay rejected transmission (HTTP ${response.status}). Please retry or use direct email.`
        );
      }
    } catch {
      setTxProgress(0);
      setTxStatus('error');
      setTxFeedback(
        'Network uplink interrupted — message was NOT delivered. Check your connection or transmit via direct email.'
      );
    } finally {
      engineRef.current?.setFormTransmitting(false);
    }
  };

  const renderTransmissionConsoleForm = (idPrefix: string) => (
    <div className="comm-console-body">
      <AnimatePresence mode="wait">
        {txStatus === 'success' ? (
          <motion.div
            key="tx-success"
            className="comm-tx-success"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="comm-tx-success-icon">
              <CheckCircle2 size={46} strokeWidth={1.5} />
            </div>
            <span className="comm-kicker">SIGNAL ACKNOWLEDGED // {txTimestamp}</span>
            <h3 className="comm-tx-title">Transmission Delivered</h3>
            <p className="comm-tx-desc">{txFeedback}</p>
            <button
              type="button"
              className="comm-btn-primary"
              onClick={() => {
                setTxStatus('idle');
                setTxProgress(0);
              }}
            >
              <Radio size={14} />
              <span>Open New Transmission</span>
            </button>
          </motion.div>
        ) : (
          <motion.form
            key="tx-form"
            className="comm-tx-form"
            onSubmit={handleTransmitSubmit}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            noValidate
          >
            <div className="comm-console-intro">
              <span className="comm-kicker">DIRECT UPLINK // {COMM_TRANSMISSION_CONFIG.recipientEmail}</span>
              <h3 className="comm-console-heading">Transmission Console</h3>
              <p className="comm-console-sub">
                Compose a direct subspace dispatch to {COMM_TRANSMISSION_CONFIG.recipientName}.
              </p>
            </div>

            {txStatus === 'error' && txFeedback && (
              <div className="comm-tx-error" role="alert">
                <AlertCircle size={16} />
                <div>
                  <p>{txFeedback}</p>
                  <a
                    href={`mailto:${COMM_TRANSMISSION_CONFIG.recipientEmail}`}
                    className="comm-tx-fallback-link"
                  >
                    Open Direct Email ({COMM_TRANSMISSION_CONFIG.recipientEmail})
                  </a>
                </div>
              </div>
            )}

            <div className="comm-field-row">
              <div className="comm-field">
                <label htmlFor={`${idPrefix}-name`}>Sender Identification</label>
                <input
                  id={`${idPrefix}-name`}
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Your name or callsign"
                  value={formData.name}
                  onChange={handleFieldChange}
                  onFocus={() => setIsFieldFocused(true)}
                  onBlur={() => setIsFieldFocused(false)}
                  disabled={txStatus === 'sending'}
                  required
                />
              </div>

              <div className="comm-field">
                <label htmlFor={`${idPrefix}-email`}>Communication Address</label>
                <input
                  id={`${idPrefix}-email`}
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@domain.com"
                  value={formData.email}
                  onChange={handleFieldChange}
                  onFocus={() => setIsFieldFocused(true)}
                  onBlur={() => setIsFieldFocused(false)}
                  disabled={txStatus === 'sending'}
                  required
                />
              </div>
            </div>

            <div className="comm-field">
              <label htmlFor={`${idPrefix}-subject`}>Subject</label>
              <input
                id={`${idPrefix}-subject`}
                name="subject"
                type="text"
                placeholder="Project collaboration, opportunity, or inquiry"
                value={formData.subject}
                onChange={handleFieldChange}
                onFocus={() => setIsFieldFocused(true)}
                onBlur={() => setIsFieldFocused(false)}
                disabled={txStatus === 'sending'}
                required
              />
            </div>

            <div className="comm-field">
              <label htmlFor={`${idPrefix}-message`}>Message</label>
              <textarea
                id={`${idPrefix}-message`}
                name="message"
                rows={4}
                placeholder="Write your transmission..."
                value={formData.message}
                onChange={handleFieldChange}
                onFocus={() => setIsFieldFocused(true)}
                onBlur={() => setIsFieldFocused(false)}
                disabled={txStatus === 'sending'}
                required
              />
            </div>

            {txStatus === 'sending' && (
              <div className="comm-tx-progress" aria-live="polite">
                <div className="comm-tx-progress-head">
                  <span className="comm-tx-stage">
                    <Signal size={13} />
                    <span>{TRANSMIT_STAGES[txStageIndex]}</span>
                  </span>
                  <span className="comm-tx-pct">{txProgress}%</span>
                </div>
                <div className="comm-tx-bar">
                  <div className="comm-tx-bar-fill" style={{ width: `${txProgress}%` }} />
                </div>
              </div>
            )}

            <button
              type="submit"
              className="comm-btn-primary comm-submit-btn"
              disabled={txStatus === 'sending'}
            >
              {txStatus === 'sending' ? (
                <>
                  <span className="comm-spinner" aria-hidden="true" />
                  <span>Transmitting Across Array...</span>
                </>
              ) : (
                <>
                  <span>Initiate Transmission</span>
                  <Send size={15} />
                </>
              )}
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <div className={`comm-root ${viewMode === 'console' ? 'is-console-view' : ''}`}>
      {/* Full-Viewport 3D Deep-Space Observatory Canvas */}
      {use3D && viewMode === '3d' && (
        <div ref={canvasHostRef} className="comm-canvas-host" aria-hidden="true" />
      )}

      {/* Desktop 3D Hover Readout Pill */}
      <div ref={hoverPillRef} className="comm-hover-pill" aria-hidden="true" />

      {/* Top Architectural Observatory Header */}
      <header className="comm-topbar">
        <div className="comm-brand">
          <span className="comm-brand-dot" aria-hidden="true" />
          <div>
            <div className="comm-brand-kicker">SECTOR 07 · THE COMMUNICATION ARRAY</div>
            <div className="comm-brand-title">Deep-Space Observatory</div>
          </div>
        </div>

        <div className="comm-topbar-actions">
          {use3D && (
            <button
              type="button"
              className={`comm-hud-btn ${viewMode === '3d' ? 'is-active' : ''}`}
              onClick={() => {
                audioEngine.playPortalHover(493.88);
                setViewMode((m) => (m === '3d' ? 'console' : '3d'));
              }}
            >
              <Layers size={14} />
              <span>{viewMode === '3d' ? 'Direct Console' : '3D Observatory'}</span>
            </button>
          )}

          {viewMode === '3d' && (
            <button
              type="button"
              className={`comm-hud-btn is-emerald ${consoleOpen ? 'is-active' : ''}`}
              onClick={() => {
                audioEngine.playPortalHover(523.25);
                setConsoleOpen((v) => !v);
              }}
            >
              <Radio size={14} />
              <span>{consoleOpen ? 'Hide Console' : 'Transmit Message'}</span>
            </button>
          )}

          {introPlaying && viewMode === '3d' && (
            <button
              type="button"
              className="comm-hud-btn"
              onClick={() => {
                engineRef.current?.skipArrival();
                setIntroPlaying(false);
              }}
            >
              <Sparkles size={14} />
              <span>Skip Arrival</span>
            </button>
          )}

          <button
            type="button"
            className="comm-hud-btn comm-return-btn"
            onClick={triggerReturnToMultiverse}
            disabled={isReturning}
            aria-label="Return to Multiverse Hub"
          >
            <RotateCcw size={14} />
            <span>Multiverse</span>
          </button>
        </div>
      </header>

      {/* ================================================================ */}
      {/* 3D OBSERVATORY OVERLAY (CHANNELS + SATELLITE RELAY + CONSOLE)    */}
      {/* ================================================================ */}
      {viewMode === '3d' && (
        <>
          {/* Selected Channel Holographic Relay Card */}
          <AnimatePresence>
            {selectedChannel && (
              <motion.aside
                key={selectedChannel.id}
                className="comm-channel-detail"
                initial={{ opacity: 0, y: 18, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.97 }}
                transition={{ duration: 0.24 }}
                aria-label={`${selectedChannel.label} communication terminal`}
              >
                <div className="comm-channel-detail-head">
                  <div className="comm-channel-badge">
                    <Satellite size={13} />
                    <span>
                      {selectedChannel.code} · {selectedChannel.frequencyMhz}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="comm-icon-close"
                    onClick={() => {
                      setSelectedChannel(null);
                      setBeamStatusText(null);
                      engineRef.current?.focusChannel(null);
                    }}
                    aria-label="Close channel relay"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="comm-channel-detail-title-row">
                  <span className="comm-channel-icon-box">
                    <ChannelIcon id={selectedChannel.id} size={18} />
                  </span>
                  <div>
                    <h3>{selectedChannel.label}</h3>
                    <p className="comm-channel-handle">{selectedChannel.handle}</p>
                  </div>
                </div>

                <p className="comm-channel-desc">{selectedChannel.description}</p>

                {beamStatusText && (
                  <div className="comm-beam-status" role="status">
                    <Signal size={13} />
                    <span>{beamStatusText}</span>
                  </div>
                )}

                <div className="comm-channel-actions">
                  <button
                    type="button"
                    className="comm-btn-primary"
                    disabled={beamingChannelId === selectedChannel.id}
                    onClick={() => selectChannel(selectedChannel, true)}
                  >
                    <Satellite size={14} />
                    <span>
                      {beamingChannelId === selectedChannel.id
                        ? 'Beaming via Satellite...'
                        : `Beam & Open ${selectedChannel.label}`}
                    </span>
                  </button>

                  <a
                    href={selectedChannel.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="comm-btn-secondary"
                  >
                    <span>Open Directly</span>
                    <ExternalLink size={13} />
                  </a>

                  {selectedChannel.copyValue && (
                    <button
                      type="button"
                      className="comm-btn-secondary"
                      onClick={() => void handleCopyEmail(selectedChannel.copyValue!)}
                    >
                      {copiedEmail ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedEmail ? 'Copied' : 'Copy'}</span>
                    </button>
                  )}

                  {selectedChannel.secondaryUrl && (
                    <a
                      href={selectedChannel.secondaryUrl}
                      className="comm-btn-secondary"
                    >
                      <Mail size={13} />
                      <span>{selectedChannel.secondaryLabel}</span>
                    </a>
                  )}
                </div>
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Toggleable Holographic Transmission Console Panel */}
          <AnimatePresence>
            {consoleOpen && (
              <motion.aside
                className="comm-console-panel"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 24 }}
                transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                aria-label="Transmission Console"
              >
                <div className="comm-console-bar">
                  <div className="comm-console-status">
                    <span className="comm-led" aria-hidden="true" />
                    <span>SUBSPACE TRANSMITTER · READY</span>
                  </div>
                  <button
                    type="button"
                    className="comm-icon-close"
                    onClick={() => setConsoleOpen(false)}
                    aria-label="Minimize Transmission Console"
                  >
                    <X size={16} />
                  </button>
                </div>

                {renderTransmissionConsoleForm('hud')}
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Bottom Interactive Communication Channels Dock */}
          <nav className="comm-channels-bar" aria-label="Communication Channels">
            <div className="comm-channels-hint">
              <span>Tap any channel to align the relay satellite · Drag space to orbit</span>
            </div>
            <div className="comm-channels-row">
              {COMM_CHANNELS.map((ch) => {
                const isSelected = selectedChannel?.id === ch.id;
                const isBeaming = beamingChannelId === ch.id;
                return (
                  <div
                    key={ch.id}
                    className={`comm-channel-chip-wrap ${isSelected ? 'is-selected' : ''} ${
                      isBeaming ? 'is-beaming' : ''
                    }`}
                  >
                    <button
                      type="button"
                      className="comm-channel-chip"
                      onClick={() => selectChannel(ch, false)}
                      aria-pressed={isSelected}
                    >
                      <span className="comm-chip-icon">
                        <ChannelIcon id={ch.id} size={15} />
                      </span>
                      <span className="comm-chip-text">
                        <span className="comm-chip-code">{ch.code}</span>
                        <span className="comm-chip-label">{ch.label}</span>
                      </span>
                    </button>
                    <a
                      href={ch.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="comm-chip-direct"
                      aria-label={`Open ${ch.label} directly`}
                      title={`Open ${ch.label} immediately`}
                    >
                      <ExternalLink size={13} />
                    </a>
                  </div>
                );
              })}
            </div>
          </nav>
        </>
      )}

      {/* ================================================================ */}
      {/* ACCESSIBLE DIRECT CONSOLE VIEW (REDUCED MOTION / QUICK MOBILE)   */}
      {/* ================================================================ */}
      {viewMode === 'console' && (
        <main className="comm-index-scroll">
          <div className="comm-index-container">
            <section className="comm-index-hero">
              <span className="comm-kicker">INTERDIMENSIONAL OBSERVATORY // ALL CHANNELS ONLINE</span>
              <h1 className="comm-index-title">Establish Connection</h1>
              <p className="comm-index-lead">
                Reach {COMM_TRANSMISSION_CONFIG.recipientName} directly through verified communication
                channels or dispatch a message via the live Transmission Console.
              </p>
            </section>

            <div className="comm-index-grid">
              {/* Individual Communication Channel Terminals */}
              <div className="comm-index-channels">
                {COMM_CHANNELS.map((ch) => (
                  <article key={ch.id} className="comm-terminal-card">
                    <div className="comm-terminal-card-top">
                      <span className="comm-chip-code">
                        {ch.code} · {ch.frequencyMhz}
                      </span>
                      <span className="comm-terminal-proto">{ch.protocol}</span>
                    </div>
                    <div className="comm-channel-detail-title-row">
                      <span className="comm-channel-icon-box">
                        <ChannelIcon id={ch.id} size={18} />
                      </span>
                      <div>
                        <h3>{ch.label}</h3>
                        <p className="comm-channel-handle">{ch.handle}</p>
                      </div>
                    </div>
                    <p className="comm-channel-desc">{ch.description}</p>
                    <div className="comm-channel-actions">
                      <a
                        href={ch.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="comm-btn-primary"
                      >
                        <span>Open {ch.label}</span>
                        <ExternalLink size={14} />
                      </a>
                      {ch.copyValue && (
                        <button
                          type="button"
                          className="comm-btn-secondary"
                          onClick={() => void handleCopyEmail(ch.copyValue!)}
                        >
                          {copiedEmail ? <Check size={13} /> : <Copy size={13} />}
                          <span>{copiedEmail ? 'Copied' : 'Copy Email'}</span>
                        </button>
                      )}
                      {ch.secondaryUrl && (
                        <a href={ch.secondaryUrl} className="comm-btn-secondary">
                          <Mail size={13} />
                          <span>{ch.secondaryLabel}</span>
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>

              {/* Direct Transmission Console */}
              <div className="comm-index-console-card">
                {renderTransmissionConsoleForm('direct')}
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
};
