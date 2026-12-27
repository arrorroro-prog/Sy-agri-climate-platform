import { useCallback, useEffect, useState } from 'react';

export interface BriefingSequenceItem {
  text: string;
  onStart?: () => void;
}

export interface GeminiAudioBriefingState {
  isLoading: boolean;
  isPlaying: boolean;
  activeKey: string | null;
  errorMsg: string;
  servedFromCache: boolean;
  playBriefing: (text: string, key?: string) => Promise<void>;
  playBriefingSequence: (items: BriefingSequenceItem[], key?: string) => Promise<void>;
  stopBriefing: () => void;
  clearError: () => void;
}

const SESSION_CACHE_PREFIX = 'elso_tts_briefing_v1:';
const memoryAudioCache = new Map<string, string>(); // text -> ObjectURL

interface SharedStatus {
  isLoading: boolean;
  isPlaying: boolean;
  activeKey: string | null;
  errorMsg: string;
  servedFromCache: boolean;
}

let sharedStatus: SharedStatus = {
  isLoading: false,
  isPlaying: false,
  activeKey: null,
  errorMsg: '',
  servedFromCache: false,
};

const statusListeners = new Set<(next: SharedStatus) => void>();

function updateSharedStatus(patch: Partial<SharedStatus>): void {
  sharedStatus = { ...sharedStatus, ...patch };
  statusListeners.forEach((cb) => cb(sharedStatus));
}

let activeAudioEl: HTMLAudioElement | null = null;
let activePlayId = 0;

function hashKey(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i += 1) {
    hash = ((hash << 5) + hash) ^ input.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

function cleanSpokenText(rawText: string): string {
  return rawText
    .replace(/[#—–·•|*_~`<>]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

function readCachedAudioUrl(text: string): string | null {
  const memHit = memoryAudioCache.get(text);
  if (memHit) return memHit;

  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${hashKey(text)}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { audioBase64?: string; mimeType?: string };
    if (typeof parsed.audioBase64 === 'string' && parsed.audioBase64.length > 50) {
      const objUrl = base64ToBlobUrl(parsed.audioBase64, parsed.mimeType || 'audio/wav');
      memoryAudioCache.set(text, objUrl);
      return objUrl;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function saveCachedAudio(text: string, audioBase64: string, mimeType: string): string {
  const objUrl = base64ToBlobUrl(audioBase64, mimeType);
  memoryAudioCache.set(text, objUrl);

  // Also persist in sessionStorage when reasonably sized (< ~1.8 MB base64)
  if (typeof window !== 'undefined' && audioBase64.length < 1_800_000) {
    try {
      window.sessionStorage.setItem(
        `${SESSION_CACHE_PREFIX}${hashKey(text)}`,
        JSON.stringify({ audioBase64, mimeType })
      );
    } catch {
      // Quota full — in-memory cache still works for this tab session
    }
  }
  return objUrl;
}

interface ResolvedAudio {
  url: string;
  fromCache: boolean;
}

const inFlightFetches = new Map<string, Promise<ResolvedAudio | { error: string }>>();

async function resolveBriefingAudio(text: string): Promise<ResolvedAudio | { error: string }> {
  const cachedUrl = readCachedAudioUrl(text);
  if (cachedUrl) return { url: cachedUrl, fromCache: true };

  const existing = inFlightFetches.get(text);
  if (existing) return existing;

  const fetchPromise = (async (): Promise<ResolvedAudio | { error: string }> => {
    try {
      const res = await fetch('/api/tts/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
        cached?: boolean;
        error?: string;
      };

      if (!res.ok || !payload.audioBase64) {
        return {
          error:
            payload.error ||
            'تعذّر تشغيل النشرة الصوتية حالياً. يرجى المحاولة بعد قليل.',
        };
      }

      const url = saveCachedAudio(text, payload.audioBase64, payload.mimeType || 'audio/wav');
      return { url, fromCache: Boolean(payload.cached) };
    } catch {
      return { error: 'تعذّر الاتصال بخدمة الصوت المباشر حالياً.' };
    } finally {
      inFlightFetches.delete(text);
    }
  })();

  inFlightFetches.set(text, fetchPromise);
  return fetchPromise;
}

export function stopActiveBriefingAudio(): void {
  activePlayId += 1;
  if (activeAudioEl) {
    try {
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.onplay = null;
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // Ignore audio pause errors
    }
    activeAudioEl = null;
  }
  updateSharedStatus({ isLoading: false, isPlaying: false, activeKey: null });
}

function playUrlUntilEnd(
  audioUrl: string,
  myPlayId: number,
  fromCache: boolean,
  key: string
): Promise<'ended' | 'cancelled' | 'error'> {
  return new Promise((resolve) => {
    if (myPlayId !== activePlayId) {
      resolve('cancelled');
      return;
    }

    const audio = new Audio(audioUrl);
    activeAudioEl = audio;
    updateSharedStatus({ servedFromCache: fromCache, isLoading: false, activeKey: key });

    let settled = false;
    const finish = (outcome: 'ended' | 'cancelled' | 'error') => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };

    audio.onplay = () => {
      if (myPlayId === activePlayId) {
        updateSharedStatus({ isPlaying: true, activeKey: key });
      }
    };
    audio.onended = () => {
      if (myPlayId === activePlayId) {
        activeAudioEl = null;
        finish('ended');
      } else {
        finish('cancelled');
      }
    };
    audio.onerror = () => {
      if (myPlayId === activePlayId) {
        activeAudioEl = null;
        updateSharedStatus({
          isPlaying: false,
          isLoading: false,
          activeKey: null,
          errorMsg: 'تعذّر تشغيل الملف الصوتي على هذا المتصفح.',
        });
        finish('error');
      } else {
        finish('cancelled');
      }
    };

    audio.play().catch((err) => {
      if (myPlayId !== activePlayId) {
        finish('cancelled');
        return;
      }
      activeAudioEl = null;
      const msg = err instanceof Error ? err.message : '';
      updateSharedStatus({
        isLoading: false,
        isPlaying: false,
        activeKey: null,
        errorMsg: msg.toLowerCase().includes('notallowed')
          ? 'يرجى الضغط مجدداً للسماح للمتصفح بتشغيل الصوت.'
          : 'تعذّر الاتصال بخدمة الصوت المباشر حالياً.',
      });
      finish('error');
    });
  });
}

export function useGeminiAudioBriefing(): GeminiAudioBriefingState {
  const [status, setStatus] = useState<SharedStatus>(sharedStatus);

  useEffect(() => {
    const listener = (next: SharedStatus) => setStatus(next);
    statusListeners.add(listener);
    return () => {
      statusListeners.delete(listener);
    };
  }, []);

  const stopBriefing = useCallback(() => {
    updateSharedStatus({ errorMsg: '' });
    stopActiveBriefingAudio();
  }, []);

  const playBriefing = useCallback(async (rawText: string, key = 'default') => {
    const text = cleanSpokenText(rawText);
    if (!text) return;

    // Toggle off if the same source is already playing or loading
    if ((sharedStatus.isPlaying || sharedStatus.isLoading) && sharedStatus.activeKey === key) {
      stopActiveBriefingAudio();
      return;
    }

    stopActiveBriefingAudio();
    const myPlayId = activePlayId;
    updateSharedStatus({ errorMsg: '', isLoading: true, isPlaying: false, activeKey: key });

    const resolved = await resolveBriefingAudio(text);
    if (myPlayId !== activePlayId) return;

    if ('error' in resolved) {
      updateSharedStatus({
        isLoading: false,
        isPlaying: false,
        activeKey: null,
        errorMsg: resolved.error,
      });
      return;
    }

    const outcome = await playUrlUntilEnd(resolved.url, myPlayId, resolved.fromCache, key);
    if (myPlayId === activePlayId && outcome === 'ended') {
      updateSharedStatus({ isLoading: false, isPlaying: false, activeKey: null });
    }
  }, []);

  const playBriefingSequence = useCallback(
    async (items: BriefingSequenceItem[], key = 'sequence') => {
      const cleaned = items
        .map((item) => ({ ...item, text: cleanSpokenText(item.text) }))
        .filter((item) => item.text.length > 0);
      if (cleaned.length === 0) return;

      // Toggle off if this same sequence is already active
      if ((sharedStatus.isPlaying || sharedStatus.isLoading) && sharedStatus.activeKey === key) {
        stopActiveBriefingAudio();
        return;
      }

      stopActiveBriefingAudio();
      const myPlayId = activePlayId;
      updateSharedStatus({ errorMsg: '', isLoading: true, isPlaying: false, activeKey: key });

      for (let i = 0; i < cleaned.length; i += 1) {
        if (myPlayId !== activePlayId) return;

        const current = cleaned[i];
        current.onStart?.();
        updateSharedStatus({ isLoading: true, activeKey: key });

        const resolved = await resolveBriefingAudio(current.text);
        if (myPlayId !== activePlayId) return;

        if ('error' in resolved) {
          updateSharedStatus({
            isLoading: false,
            isPlaying: false,
            activeKey: null,
            errorMsg: resolved.error,
          });
          return;
        }

        // Prefetch the next slide in background while current slide plays
        if (i + 1 < cleaned.length) {
          void resolveBriefingAudio(cleaned[i + 1].text);
        }

        const outcome = await playUrlUntilEnd(resolved.url, myPlayId, resolved.fromCache, key);
        if (outcome !== 'ended' || myPlayId !== activePlayId) return;
      }

      if (myPlayId === activePlayId) {
        updateSharedStatus({ isLoading: false, isPlaying: false, activeKey: null });
      }
    },
    []
  );

  const clearError = useCallback(() => updateSharedStatus({ errorMsg: '' }), []);

  return {
    isLoading: status.isLoading,
    isPlaying: status.isPlaying,
    activeKey: status.activeKey,
    errorMsg: status.errorMsg,
    servedFromCache: status.servedFromCache,
    playBriefing,
    playBriefingSequence,
    stopBriefing,
    clearError,
  };
}
