import { useCallback, useEffect, useState } from 'react';
import {
  getBriefingStatusSnapshot,
  playBroadcastBriefingNow,
  stopActiveBriefingAudio,
  subscribeBriefingStatus,
} from './geminiAudioBriefing';

export interface ArabicTtsState {
  activeId: string | null;
  errorMsg: string;
  isSupported: boolean;
  speak: (id: string, text: string) => void;
  stop: () => void;
  clearError: () => void;
}

export function isSpeechSynthesisAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.Audio === 'function';
}

export function stopArabicSpeech(): void {
  stopActiveBriefingAudio();
}

/**
 * Unified real MP3 Arabic Radio Broadcaster hook (zero robotic speechSynthesis).
 * Preserves the exact ArabicTtsState interface so ClimateForecastHeader and
 * DirectMarketSection seamlessly use the Neural MP3 anchor + 1.2s Broadcast Chime
 * without any visual/layout changes.
 */
export function useArabicTts(): ArabicTtsState {
  const [status, setStatus] = useState(() => getBriefingStatusSnapshot());

  useEffect(() => subscribeBriefingStatus(setStatus), []);

  const stop = useCallback(() => {
    stopActiveBriefingAudio();
  }, []);

  const speak = useCallback((id: string, text: string) => {
    const isLongWeatherOrBulletin = id.startsWith('weather-report-') || text.length > 140;
    void playBroadcastBriefingNow(text, id, { playChime: isLongWeatherOrBulletin });
  }, []);

  const clearError = useCallback(() => {
    // Silent zero-error broadcast engine
  }, []);

  return {
    activeId: status.isPlaying || status.isLoading ? status.activeKey : null,
    errorMsg: status.errorMsg,
    isSupported: isSpeechSynthesisAvailable(),
    speak,
    stop,
    clearError,
  };
}
