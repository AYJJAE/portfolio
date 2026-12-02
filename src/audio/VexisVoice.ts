/**
 * VEXIS Voice Engine (Speech Synthesis + Speech Recognition)
 *  - Selects a deep, composed, authoritative voice tuned for VEXIS's dry sarcastic persona.
 *  - Cleans URLs and symbols before speaking so output sounds natural and theatrical.
 *  - Supports live push-to-talk voice commands via Web SpeechRecognition when available.
 *  - Handles Chrome/Safari voice-list async loading and clean cancellation on close/tab hide.
 */

interface SpeechRecognitionResultLike {
  transcript: string;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<SpeechRecognitionResultLike>>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, 'the live link')
    .replace(/\[NAV:[a-z0-9_-]+\]/gi, '')
    .replace(/[*_`#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const PREFERRED_VOICE_PATTERNS = [
  /google uk english male/i,
  /microsoft ryan/i,
  /microsoft george/i,
  /microsoft guy/i,
  /microsoft david/i,
  /arthur/i,
  /daniel/i,
  /alex/i,
  /oliver/i,
  /male/i,
  /en-gb/i,
  /en-us/i,
];

class VexisVoiceController {
  private selectedVoice: SpeechSynthesisVoice | null = null;
  private recognition: SpeechRecognitionInstance | null = null;
  private listening = false;
  private voicesBound = false;

  public isSpeechOutputSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public isVoiceInputSupported(): boolean {
    return getRecognitionCtor() !== null;
  }

  public initVoices(): void {
    if (!this.isSpeechOutputSupported()) return;
    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return;
      for (const pattern of PREFERRED_VOICE_PATTERNS) {
        const match = voices.find(
          (v) =>
            /^en/i.test(v.lang) &&
            (pattern.test(v.name) || pattern.test(v.lang))
        );
        if (match) {
          this.selectedVoice = match;
          return;
        }
      }
      this.selectedVoice = voices.find((v) => /^en/i.test(v.lang)) || voices[0] || null;
    };

    pickVoice();
    if (!this.voicesBound) {
      this.voicesBound = true;
      window.speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.stopSpeaking();
          this.stopListening();
        }
      });
    }
  }

  public speak(
    rawText: string,
    callbacks: { onStart?: () => void; onEnd?: () => void } = {}
  ): void {
    if (!this.isSpeechOutputSupported() || document.hidden) {
      callbacks.onEnd?.();
      return;
    }

    const text = cleanTextForSpeech(rawText);
    if (!text) {
      callbacks.onEnd?.();
      return;
    }

    this.initVoices();
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      if (this.selectedVoice) utter.voice = this.selectedVoice;
      utter.lang = this.selectedVoice?.lang || 'en-GB';
      // Snappy, witty, informal conversational cadence
      utter.pitch = 0.92;
      utter.rate = 1.03;
      utter.volume = 0.95;

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        callbacks.onEnd?.();
      };

      utter.onstart = () => callbacks.onStart?.();
      utter.onend = finish;
      utter.onerror = finish;

      window.speechSynthesis.speak(utter);
    } catch {
      callbacks.onEnd?.();
    }
  }

  public stopSpeaking(): void {
    if (!this.isSpeechOutputSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser errors
    }
  }

  public startListening(callbacks: {
    onTranscript: (text: string) => void;
    onEnd: () => void;
  }): boolean {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return false;

    this.stopSpeaking();
    this.stopListening();

    try {
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          callbacks.onTranscript(transcript);
        }
      };

      rec.onerror = () => {
        this.listening = false;
        this.recognition = null;
        callbacks.onEnd();
      };

      rec.onend = () => {
        this.listening = false;
        this.recognition = null;
        callbacks.onEnd();
      };

      this.recognition = rec;
      this.listening = true;
      rec.start();
      return true;
    } catch {
      this.listening = false;
      this.recognition = null;
      return false;
    }
  }

  public stopListening(): void {
    if (!this.recognition) return;
    try {
      this.recognition.stop();
    } catch {
      // Ignore already-stopped errors
    }
    this.recognition = null;
    this.listening = false;
  }

  public isListening(): boolean {
    return this.listening;
  }
}

export const vexisVoice = new VexisVoiceController();
