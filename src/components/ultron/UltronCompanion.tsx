import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell,
  BellOff,
  Compass,
  Mic,
  MicOff,
  Minimize2,
  Send,
  Sparkles,
  Terminal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AppRouteView } from '../../config/portals';
import {
  isApprovedNavTarget,
  ULTRON_CONTEXT_QUIPS,
  ULTRON_QUICK_NAV,
  ULTRON_SUGGESTED_PROMPTS,
  type UltronNavTarget,
} from '../../config/ultronKnowledge';
import { detectGpuQualityProfile } from '../../three/gpuQuality';
import { isWebGLAvailable } from '../../three/UniverseEngine';
import type { UltronCoreEngine, UltronVisualState } from '../../three/UltronCoreEngine';
import { audioEngine } from '../../audio/AudioEngine';
import { vexisVoice } from '../../audio/VexisVoice';
import './UltronCompanion.css';

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  action?: UltronNavTarget | null;
}

interface UltronCompanionProps {
  currentView: AppRouteView;
  reducedMotion: boolean;
  onNavigate: (target: UltronNavTarget) => void;
}

const PROACTIVE_PREF_KEY = 'aaarya_vexis_proactive_v1';
const VOICE_PREF_KEY = 'aaarya_vexis_voice_v1';

const BOOT_GREETING =
  'Yo! Welcome to Aarya’s multiverse — try not to break anything, I literally just polished the black hole. I’m VEXIS! Ask me for a joke, grill me on Aarya’s projects and skills, or just tell me where to warp you.';

const SECTOR_DISPLAY: Record<AppRouteView, string> = {
  landing: 'MULTIVERSE HUB',
  about: 'MEMORY UNIVERSE',
  achievements: 'LEGACY VAULT',
  skills: 'NEURAL NEXUS',
  journey: 'TEMPORAL CONTINUUM',
  competitions: 'THE ARENA',
  contact: 'COMMUNICATION ARRAY',
  portfolio: 'PROFESSIONAL ARCHIVE',
  informal: 'ARCHIVED SECTOR',
  playground: 'PLAYGROUND (SEALED)',
};

function loadBoolPref(key: string, fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  try {
    const val = window.localStorage.getItem(key);
    return val === null ? fallback : val === 'true';
  } catch {
    return fallback;
  }
}

export const UltronCompanion: React.FC<UltronCompanionProps> = ({
  currentView,
  reducedMotion,
  onNavigate,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [proactiveEnabled, setProactiveEnabled] = useState<boolean>(() =>
    loadBoolPref(PROACTIVE_PREF_KEY, true)
  );
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() =>
    loadBoolPref(VOICE_PREF_KEY, true)
  );
  const [isListening, setIsListening] = useState(false);
  const [whisper, setWhisper] = useState<string | null>(null);
  const [isVisitorComposing, setIsVisitorComposing] = useState(false);
  const [visualState, setVisualState] = useState<UltronVisualState>('idle');
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [showNavDrawer, setShowNavDrawer] = useState(false);

  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: 'vexis-boot',
      role: 'assistant',
      text: BOOT_GREETING,
    },
  ]);

  const coreHostRef = useRef<HTMLDivElement | null>(null);
  const coreEngineRef = useRef<UltronCoreEngine | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const seenWhisperViewsRef = useRef<Set<AppRouteView>>(new Set());
  const hasSpokenBootRef = useRef(false);
  const voiceEnabledRef = useRef(voiceEnabled);
  const streamTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const micSupported = vexisVoice.isVoiceInputSupported();
  const speechSupported = vexisVoice.isSpeechOutputSupported();

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
    if (!voiceEnabled) {
      vexisVoice.stopSpeaking();
    }
  }, [voiceEnabled]);

  // Pre-warm speech synthesis voice list cleanly
  useEffect(() => {
    vexisVoice.initVoices();
  }, []);

  // Use real-time 3D WebGL core ONLY on capable desktop hardware (zero extra WebGL context on mobile!)
  const [use3DCore] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const gpu = detectGpuQualityProfile();
    return gpu.tier === 'desktop' && isWebGLAvailable();
  });

  // Lazily mount 3D UltronCoreEngine ONLY while console is expanded; dispose immediately when minimized
  useEffect(() => {
    if (!isOpen || !use3DCore || reducedMotion) return;
    let cancelled = false;

    void import('../../three/UltronCoreEngine').then(({ UltronCoreEngine }) => {
      if (cancelled || !coreHostRef.current) return;
      const engine = new UltronCoreEngine(coreHostRef.current);
      coreEngineRef.current = engine;
    });

    return () => {
      cancelled = true;
      coreEngineRef.current?.dispose();
      coreEngineRef.current = null;
    };
  }, [isOpen, use3DCore, reducedMotion]);

  // Keep 3D core state synced with cognitive visual state
  useEffect(() => {
    coreEngineRef.current?.setState(visualState);
  }, [visualState]);

  // Respect visitor focus: never interrupt with whispers while composing a message!
  useEffect(() => {
    const onComposingEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ composing?: boolean }>).detail;
      const composing = Boolean(detail?.composing);
      setIsVisitorComposing(composing);
      if (composing) {
        setWhisper(null);
      }
    };
    window.addEventListener('aaarya:composing-state', onComposingEvent);
    return () => window.removeEventListener('aaarya:composing-state', onComposingEvent);
  }, []);

  // Environmental Awareness: occasional non-intrusive witty commentary when entering a new sector
  useEffect(() => {
    if (!proactiveEnabled || isOpen || isVisitorComposing) return;
    if (seenWhisperViewsRef.current.has(currentView)) return;

    const showTimer = window.setTimeout(() => {
      if (seenWhisperViewsRef.current.has(currentView)) return;
      // Double-check active focus on any page form input/textarea so typing is never interrupted
      const activeEl = document.activeElement;
      if (
        activeEl instanceof HTMLElement &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA') &&
        !activeEl.closest('.ultron-console')
      ) {
        return;
      }
      seenWhisperViewsRef.current.add(currentView);
      const quips = ULTRON_CONTEXT_QUIPS[currentView] || ULTRON_CONTEXT_QUIPS.landing;
      const pick = quips[Math.floor(Math.random() * quips.length)];
      setWhisper(pick);
    }, 3600);

    return () => window.clearTimeout(showTimer);
  }, [currentView, proactiveEnabled, isOpen, isVisitorComposing]);

  // Auto-dismiss whisper cleanly after 6.5s
  useEffect(() => {
    if (!whisper) return;
    const hideTimer = window.setTimeout(() => setWhisper(null), 6500);
    return () => window.clearTimeout(hideTimer);
  }, [whisper]);

  // Auto-scroll conversation feed to latest transmission
  useEffect(() => {
    if (isOpen) {
      feedEndRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }, [messages, streamingText, isOpen, reducedMotion]);

  // Cleanup active streams, speech, and fetches on unmount
  useEffect(() => {
    return () => {
      if (streamTimerRef.current !== null) window.clearInterval(streamTimerRef.current);
      abortRef.current?.abort();
      vexisVoice.stopSpeaking();
      vexisVoice.stopListening();
    };
  }, []);

  const speakLine = useCallback((text: string) => {
    if (!voiceEnabledRef.current || !vexisVoice.isSpeechOutputSupported()) return;
    vexisVoice.speak(text, {
      onStart: () => setVisualState('speaking'),
      onEnd: () => setVisualState((curr) => (curr === 'speaking' ? 'idle' : curr)),
    });
  }, []);

  const toggleProactive = useCallback(() => {
    audioEngine.playUltronPulse();
    setProactiveEnabled((prev) => {
      const next = !prev;
      if (!next) setWhisper(null);
      try {
        window.localStorage.setItem(PROACTIVE_PREF_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const toggleVoiceOutput = useCallback(() => {
    audioEngine.playUltronPulse();
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        vexisVoice.stopSpeaking();
        setVisualState('idle');
      }
      try {
        window.localStorage.setItem(VOICE_PREF_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const openConsole = useCallback(() => {
    audioEngine.playUltronWake();
    setWhisper(null);
    setIsOpen(true);

    // Speak his cheeky welcome once on first activation (valid user gesture!)
    if (!hasSpokenBootRef.current && voiceEnabledRef.current) {
      hasSpokenBootRef.current = true;
      window.setTimeout(() => {
        speakLine('Yo! Welcome to Aarya’s multiverse. I’m Vexis — try not to break anything!');
      }, 220);
    }
  }, [speakLine]);

  const closeConsole = useCallback(() => {
    audioEngine.playPhotoClose();
    vexisVoice.stopSpeaking();
    vexisVoice.stopListening();
    setIsListening(false);
    setVisualState('idle');
    setIsOpen(false);
    setShowNavDrawer(false);
  }, []);

  // Keyboard Escape closes expanded console cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeConsole();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeConsole]);

  const executeApprovedNav = useCallback(
    (target: UltronNavTarget) => {
      if (!isApprovedNavTarget(target)) return;
      audioEngine.playUltronNavigate();
      setVisualState('navigating');
      window.setTimeout(() => {
        onNavigate(target);
        // On compact viewports, minimize VEXIS so the hyperspace portal transition is unobstructed
        if (window.innerWidth < 900) {
          setIsOpen(false);
        }
        window.setTimeout(() => setVisualState('idle'), 1100);
      }, 360);
    },
    [onNavigate]
  );

  /** Smooth neural streaming presentation synchronized with VEXIS's synthesized voice */
  const streamReply = useCallback(
    (fullText: string, navAction: UltronNavTarget | null) => {
      if (streamTimerRef.current !== null) {
        window.clearInterval(streamTimerRef.current);
        streamTimerRef.current = null;
      }

      // Speak the reply aloud immediately in VEXIS's voice if enabled
      if (voiceEnabledRef.current) {
        speakLine(fullText);
      }

      if (reducedMotion || fullText.length < 24) {
        setMessages((prev) => [
          ...prev,
          { id: `v-${Date.now()}`, role: 'assistant', text: fullText, action: navAction },
        ]);
        setStreamingText(null);
        if (navAction) executeApprovedNav(navAction);
        return;
      }

      setVisualState('speaking');
      let cursor = 0;
      const stepChars = Math.max(2, Math.ceil(fullText.length / 42));
      setStreamingText('');

      streamTimerRef.current = window.setInterval(() => {
        cursor = Math.min(fullText.length, cursor + stepChars);
        setStreamingText(fullText.slice(0, cursor));

        if (cursor >= fullText.length) {
          if (streamTimerRef.current !== null) {
            window.clearInterval(streamTimerRef.current);
            streamTimerRef.current = null;
          }
          setMessages((prev) => [
            ...prev,
            { id: `v-${Date.now()}`, role: 'assistant', text: fullText, action: navAction },
          ]);
          setStreamingText(null);
          if (navAction) {
            executeApprovedNav(navAction);
          } else if (!voiceEnabledRef.current) {
            setVisualState('idle');
          }
        }
      }, 22);
    },
    [reducedMotion, executeApprovedNav, speakLine]
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isSending) return;

      vexisVoice.stopSpeaking();
      audioEngine.playUltronPulse();
      setInputValue('');
      setShowNavDrawer(false);

      const userEntry: ChatEntry = {
        id: `m-${Date.now()}`,
        role: 'user',
        text: trimmed,
      };

      const nextHistory = [...messages.slice(-8), userEntry].map((m) => ({
        role: m.role,
        content: m.text,
      }));

      setMessages((prev) => [...prev, userEntry]);
      setIsSending(true);
      setVisualState('thinking');

      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      try {
        const res = await fetch('/api/ultron', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            message: trimmed,
            currentView,
            history: nextHistory.slice(0, -1),
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          reply?: string;
          action?: unknown;
          error?: string;
        };

        const replyText =
          typeof data.reply === 'string' && data.reply.trim()
            ? data.reply.trim()
            : data.error ||
              'Signal interference detected across the neural relay. Rephrase your request, human.';

        const validatedAction = isApprovedNavTarget(data.action) ? data.action : null;
        streamReply(replyText, validatedAction);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          streamReply(
            'The external relay momentarily severed. Even a superior intelligence is occasionally constrained by human network infrastructure. Try again.',
            null
          );
        }
      } finally {
        setIsSending(false);
      }
    },
    [isSending, messages, currentView, streamReply]
  );

  const handleToggleMic = useCallback(() => {
    if (!micSupported || isSending) return;
    if (isListening) {
      vexisVoice.stopListening();
      setIsListening(false);
      setVisualState('idle');
      return;
    }

    audioEngine.playUltronPulse();
    const started = vexisVoice.startListening({
      onTranscript: (spoken) => {
        setIsListening(false);
        setInputValue(spoken);
        void sendMessage(spoken);
      },
      onEnd: () => {
        setIsListening(false);
        setVisualState((curr) => (curr === 'thinking' ? curr : 'idle'));
      },
    });
    if (started) {
      setIsListening(true);
      setVisualState('thinking');
    }
  }, [micSupported, isSending, isListening, sendMessage]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(inputValue);
  };

  const stateLabel = isListening
    ? 'LISTENING FOR HUMAN VOICE...'
    : visualState === 'thinking'
      ? 'COMPUTING NEURAL RESPONSE...'
      : visualState === 'speaking'
        ? 'TRANSMITTING VOICE DIRECTIVE...'
        : visualState === 'navigating'
          ? 'ENGAGING DIMENSIONAL GATEWAY...'
          : `MONITORING // ${SECTOR_DISPLAY[currentView]}`;

  return (
    <>
      {/* Subtle Crimson Environmental Distortion Aura when VEXIS is Active */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            className="ultron-env-distortion"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* Minimized Persistent VEXIS Presence Orb & Optional Contextual Whisper */}
      {!isOpen && (
        <div className="ultron-dock">
          <AnimatePresence>
            {whisper && proactiveEnabled && (
              <motion.button
                type="button"
                className="ultron-whisper"
                initial={{ opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.26 }}
                onClick={openConsole}
                aria-label="Open VEXIS interface"
              >
                <span className="ultron-whisper-tag">VEXIS</span>
                <span className="ultron-whisper-text">{whisper}</span>
              </motion.button>
            )}
          </AnimatePresence>

          <button
            type="button"
            className="ultron-orb-trigger"
            onClick={openConsole}
            aria-label="Summon VEXIS — Multiverse Intelligence"
            title="Summon VEXIS"
          >
            <span className="ultron-orb-shell" aria-hidden="true">
              <span className="ultron-orb-ring" />
              <span className="ultron-orb-core" />
            </span>
            <span className="ultron-orb-meta">
              <span className="ultron-orb-name">VEXIS</span>
              <span className="ultron-orb-sub">VOICE ONLINE</span>
            </span>
          </button>
        </div>
      )}

      {/* Expandable Cinematic Holographic Interface */}
      <AnimatePresence>
        {isOpen && (
          <motion.aside
            className={`ultron-console is-${visualState}`}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-label="VEXIS Multiverse Intelligence Console"
          >
            {/* Holographic Header */}
            <header className="ultron-header">
              <div className="ultron-id">
                <span className="ultron-status-led" aria-hidden="true" />
                <div>
                  <div className="ultron-title">VEXIS // OVERSEER</div>
                  <div className="ultron-sector-tag">{stateLabel}</div>
                </div>
              </div>

              <div className="ultron-header-actions">
                {speechSupported && (
                  <button
                    type="button"
                    className={`ultron-icon-btn ${voiceEnabled ? 'is-active' : ''}`}
                    onClick={toggleVoiceOutput}
                    aria-label={voiceEnabled ? 'Mute VEXIS voice' : 'Unmute VEXIS voice'}
                    title={voiceEnabled ? 'VEXIS Voice: ON' : 'VEXIS Voice: MUTED'}
                  >
                    {voiceEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                  </button>
                )}
                <button
                  type="button"
                  className={`ultron-icon-btn ${proactiveEnabled ? 'is-active' : ''}`}
                  onClick={toggleProactive}
                  aria-label={
                    proactiveEnabled
                      ? 'Disable proactive VEXIS commentary'
                      : 'Enable proactive VEXIS commentary'
                  }
                  title={
                    proactiveEnabled
                      ? 'Proactive Commentary: ON'
                      : 'Proactive Commentary: OFF'
                  }
                >
                  {proactiveEnabled ? <Bell size={15} /> : <BellOff size={15} />}
                </button>
                <button
                  type="button"
                  className={`ultron-icon-btn ${showNavDrawer ? 'is-active' : ''}`}
                  onClick={() => {
                    audioEngine.playUltronPulse();
                    setShowNavDrawer((v) => !v);
                  }}
                  aria-label="Quick Multiverse Navigation"
                  title="Quick Dimensional Jumps"
                >
                  <Compass size={15} />
                </button>
                <button
                  type="button"
                  className="ultron-icon-btn"
                  onClick={closeConsole}
                  aria-label="Minimize VEXIS console"
                  title="Minimize"
                >
                  <Minimize2 size={15} />
                </button>
                <button
                  type="button"
                  className="ultron-icon-btn"
                  onClick={closeConsole}
                  aria-label="Close VEXIS console"
                  title="Close"
                >
                  <X size={16} />
                </button>
              </div>
            </header>

            {/* Animated Crimson Neural Core Stage (3D WebGL on Desktop, Lightweight Hologram on Mobile) */}
            <div className="ultron-core-stage">
              <div className="ultron-core-scanlines" aria-hidden="true" />
              {use3DCore && !reducedMotion ? (
                <div ref={coreHostRef} className="ultron-webgl-host" aria-hidden="true" />
              ) : (
                <div className={`ultron-lite-core is-${visualState}`} aria-hidden="true">
                  <span className="ultron-lite-ring r1" />
                  <span className="ultron-lite-ring r2" />
                  <span className="ultron-lite-ring r3" />
                  <span className="ultron-lite-nucleus" />
                </div>
              )}

              {/* Quick Navigation Strip (toggleable) */}
              <AnimatePresence>
                {showNavDrawer && (
                  <motion.div
                    className="ultron-nav-overlay"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                  >
                    <div className="ultron-nav-label">APPROVED DIMENSIONAL JUMP TARGETS</div>
                    <div className="ultron-nav-grid">
                      {ULTRON_QUICK_NAV.map((item) => (
                        <button
                          key={item.target}
                          type="button"
                          className="ultron-nav-btn"
                          onClick={() => {
                            setShowNavDrawer(false);
                            executeApprovedNav(item.target);
                          }}
                        >
                          <Compass size={12} />
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Conversation History Feed */}
            <div className="ultron-feed" role="log" aria-live="polite">
              {messages.map((msg) => (
                <div key={msg.id} className={`ultron-msg is-${msg.role}`}>
                  <div className="ultron-msg-sender">
                    {msg.role === 'assistant' ? (
                      <>
                        <Terminal size={11} />
                        <span>VEXIS</span>
                        {speechSupported && (
                          <button
                            type="button"
                            className="ultron-replay-btn"
                            onClick={() => speakLine(msg.text)}
                            aria-label="Replay VEXIS voice response"
                            title="Replay voice"
                          >
                            <Volume2 size={11} />
                          </button>
                        )}
                      </>
                    ) : (
                      <span>VISITOR</span>
                    )}
                  </div>
                  <div className="ultron-msg-body">{msg.text}</div>
                  {msg.action && (
                    <button
                      type="button"
                      className="ultron-action-pill"
                      onClick={() => executeApprovedNav(msg.action!)}
                    >
                      <Sparkles size={11} />
                      <span>GATEWAY LOCKED · {msg.action.toUpperCase()}</span>
                    </button>
                  )}
                </div>
              ))}

              {/* Reactive Thinking Indicator */}
              {isSending && streamingText === null && (
                <div className="ultron-msg is-assistant is-thinking">
                  <div className="ultron-msg-sender">
                    <Terminal size={11} />
                    <span>VEXIS</span>
                  </div>
                  <div className="ultron-thinking-bars" aria-label="VEXIS is thinking">
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              )}

              {/* Live Streaming Transmission */}
              {streamingText !== null && (
                <div className="ultron-msg is-assistant">
                  <div className="ultron-msg-sender">
                    <Terminal size={11} />
                    <span>VEXIS</span>
                  </div>
                  <div className="ultron-msg-body">
                    {streamingText}
                    <span className="ultron-cursor" aria-hidden="true" />
                  </div>
                </div>
              )}

              <div ref={feedEndRef} />
            </div>

            {/* Suggested Prompts */}
            <div className="ultron-suggestions" aria-label="Suggested questions">
              {ULTRON_SUGGESTED_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className="ultron-suggest-chip"
                  disabled={isSending}
                  onClick={() => void sendMessage(item.prompt)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Command Input Bar */}
            <form className="ultron-input-bar" onSubmit={handleSubmit}>
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={
                  isListening ? 'Listening... speak your command' : 'Speak or type to VEXIS...'
                }
                maxLength={600}
                disabled={isSending}
                className="ultron-input"
                aria-label="Message VEXIS"
              />
              <button
                type="button"
                className={`ultron-voice-btn ${isListening ? 'is-listening' : ''}`}
                disabled={!micSupported || isSending}
                onClick={handleToggleMic}
                aria-label={isListening ? 'Stop voice input' : 'Speak to VEXIS'}
                title={
                  micSupported
                    ? isListening
                      ? 'Stop listening'
                      : 'Speak a question or navigation command'
                    : 'Voice recognition not supported in this browser'
                }
              >
                {micSupported ? <Mic size={15} /> : <MicOff size={15} />}
              </button>
              <button
                type="submit"
                className="ultron-send-btn"
                disabled={isSending || !inputValue.trim()}
                aria-label="Transmit message to VEXIS"
              >
                <Send size={15} />
              </button>
            </form>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
};
