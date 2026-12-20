import { useCallback, useEffect, useState } from 'react';

export interface ArabicTtsState {
  activeId: string | null;
  errorMsg: string;
  isSupported: boolean;
  speak: (id: string, text: string) => void;
  stop: () => void;
  clearError: () => void;
}

const UNSUPPORTED_MESSAGE =
  'عذراً، متصفح هاتفك لا يدعم القراءة الصوتية العربية حالياً. جرّب فتح المنصة عبر متصفح Chrome أو Safari المحدّث وتفعيل حزمة الصوت العربي من إعدادات الجهاز.';

const NO_ARABIC_VOICE_HINT =
  'ملاحظة: لم يتم العثور على صوت عربي مثبّت على جهازك. سيتم التشغيل بصوت المتصفح الافتراضي، ولأفضل جودة يُنصح بتفعيل صوت العربية (ar-SA) في إعدادات الجهاز.';

let globalActiveId: string | null = null;
const listeners = new Set<(id: string | null) => void>();

function notifyListeners(id: string | null) {
  globalActiveId = id;
  listeners.forEach((cb) => cb(id));
}

export function isSpeechSynthesisAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

function scoreArabicVoice(voice: SpeechSynthesisVoice): number {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  let score = 0;

  if (name.includes('natural') || name.includes('neural')) score += 100;
  if (name.includes('salma') || name.includes('zariyah') || name.includes('laila')) score += 60;
  if (name.includes('google')) score += 50;
  if (name.includes('enhanced') || name.includes('premium')) score += 25;
  if (name.includes('online')) score += 20;

  if (lang.includes('ar-xa')) score += 35;
  else if (lang.includes('ar-sa')) score += 30;
  else if (
    lang.includes('ar-sy') ||
    lang.includes('ar-jo') ||
    lang.includes('ar-lb') ||
    lang.includes('ar-eg') ||
    lang.includes('ar-ae')
  ) {
    score += 15;
  }

  if (!voice.localService) score += 5;
  if (name.includes('espeak') || name.includes('compact')) score -= 30;

  return score;
}

function isArabicVoice(voice: SpeechSynthesisVoice): boolean {
  const lang = voice.lang.toLowerCase();
  const name = voice.name.toLowerCase();
  return (
    lang.startsWith('ar') ||
    name.includes('arabic') ||
    name.includes('العربية') ||
    name.includes('salma') ||
    name.includes('zariyah') ||
    name.includes('laila')
  );
}

function pickArabicVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;
  const arabicVoices = voices.filter(isArabicVoice);
  if (arabicVoices.length === 0) return null;

  return [...arabicVoices].sort((a, b) => scoreArabicVoice(b) - scoreArabicVoice(a))[0];
}

/**
 * Inserts gentle breathing pauses ("... ") between Arabic clauses so
 * speechSynthesis voices sound calm and human rather than rushing through data.
 * Decimal numbers (e.g., 12.5) are preserved intact.
 */
function formatNaturalArabicPauses(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\.{2,}/g, '...')
    .replace(/:\s+/g, '... ')
    .replace(/؛\s*/g, '... ')
    .replace(/(?<!\d)\.(?!\d|\.)\s*/g, '... ')
    .replace(/(\.\.\.\s*){2,}/g, '... ')
    .replace(/\s*\.\.\.\s*$/g, '.')
    .trim();
}

export function stopArabicSpeech(): void {
  if (isSpeechSynthesisAvailable()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser speech cancel errors
    }
  }
  notifyListeners(null);
}

/**
 * Shared React hook for free zero-dependency Arabic Text-to-Speech using
 * window.speechSynthesis. Ensures only one utterance speaks at a time across
 * the entire platform, selects the most natural Arabic voice available, and
 * uses warm, calm prosody (pitch 1.08, rate 0.92) with natural pauses.
 */
export function useArabicTts(): ArabicTtsState {
  const [activeId, setActiveId] = useState<string | null>(globalActiveId);
  const [errorMsg, setErrorMsg] = useState('');
  const isSupported = isSpeechSynthesisAvailable();

  useEffect(() => {
    const handleUpdate = (nextId: string | null) => setActiveId(nextId);
    listeners.add(handleUpdate);
    return () => {
      listeners.delete(handleUpdate);
    };
  }, []);

  // Preload voice list when browser initializes voices asynchronously
  useEffect(() => {
    if (!isSupported) return;
    try {
      window.speechSynthesis.getVoices();
      const onVoicesChanged = () => {
        window.speechSynthesis.getVoices();
      };
      if (typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', onVoicesChanged);
        return () => {
          window.speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged);
        };
      }
    } catch {
      // Ignore restricted environments
    }
  }, [isSupported]);

  const stop = useCallback(() => {
    setErrorMsg('');
    stopArabicSpeech();
  }, []);

  const speak = useCallback(
    (id: string, text: string) => {
      if (globalActiveId === id) {
        stop();
        return;
      }

      if (!isSpeechSynthesisAvailable()) {
        setErrorMsg(UNSUPPORTED_MESSAGE);
        notifyListeners(null);
        return;
      }

      const cleanText = formatNaturalArabicPauses(text);
      if (!cleanText) return;

      try {
        window.speechSynthesis.cancel();
        const utterance = new window.SpeechSynthesisUtterance(cleanText);
        const voices = window.speechSynthesis.getVoices();
        const arabicVoice = pickArabicVoice(voices);

        utterance.lang = arabicVoice?.lang || 'ar-SA';
        if (arabicVoice) {
          utterance.voice = arabicVoice;
          setErrorMsg('');
        } else if (voices.length > 0) {
          // Voices loaded on device, but none explicitly tagged Arabic
          setErrorMsg(NO_ARABIC_VOICE_HINT);
        } else {
          setErrorMsg('');
        }

        utterance.pitch = 1.08;
        utterance.rate = 0.92;

        utterance.onstart = () => {
          notifyListeners(id);
        };
        utterance.onend = () => {
          if (globalActiveId === id) {
            notifyListeners(null);
          }
        };
        utterance.onerror = () => {
          if (globalActiveId === id) {
            notifyListeners(null);
          }
          setErrorMsg(UNSUPPORTED_MESSAGE);
        };

        notifyListeners(id);
        window.speechSynthesis.speak(utterance);
      } catch {
        notifyListeners(null);
        setErrorMsg(UNSUPPORTED_MESSAGE);
      }
    },
    [stop]
  );

  const clearError = useCallback(() => setErrorMsg(''), []);

  return {
    activeId,
    errorMsg,
    isSupported,
    speak,
    stop,
    clearError,
  };
}
