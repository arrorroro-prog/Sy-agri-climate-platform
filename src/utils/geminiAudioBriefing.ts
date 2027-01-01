import { useCallback, useEffect, useState } from 'react';
import { detectBroadcastLang, prepareBroadcastText } from './arabicSpeechFormat';
import { playBroadcastIntroChime, stopBroadcastIntroChime } from './audioAlert';

export type BroadcastLang = 'ar' | 'en';

export interface BriefingSequenceItem {
  text: string;
  lang?: BroadcastLang;
  cacheKey?: string;
  onStart?: () => void;
}

export interface GeminiAudioBriefingState {
  isLoading: boolean;
  isPlaying: boolean;
  activeKey: string | null;
  errorMsg: string;
  servedFromCache: boolean;
  playBriefing: (
    text: string,
    key?: string,
    lang?: BroadcastLang,
    preferredVoice?: string
  ) => Promise<void>;
  playBriefingSequence: (
    items: BriefingSequenceItem[],
    key?: string,
    lang?: BroadcastLang,
    preferredVoice?: string
  ) => Promise<void>;
  stopBriefing: () => void;
  clearError: () => void;
}

const SESSION_CACHE_PREFIX = 'elso_radio_audio_v7:';
const RAPID_CLICK_GUARD_MS = 380;

/** Gemini TTS radio anchor defaults (warm female news broadcaster persona) */
export const GEMINI_BROADCAST_VOICE = 'Aoede';
export const GEMINI_BROADCAST_VOICE_BACKUP = 'Kore';

export const GEMINI_BROADCAST_STYLE_INSTRUCTION_AR =
  'مذيعة أخبار اقتصادية وزراعية محترفة: نبرة دافئة، واثقة، هادئة، مع وقفات طبيعية عند الفواصل والنقاط وتوضيح مخارج الحروف والأرقام العربية بدقة.';

export const GEMINI_BROADCAST_STYLE_INSTRUCTION_EN =
  'Professional economic and agricultural radio news anchor: warm, confident, calm tone with natural pauses at commas and periods and crisp pronunciation of numbers and locations.';

const STYLE_BY_LANG: Record<BroadcastLang, string> = {
  ar: GEMINI_BROADCAST_STYLE_INSTRUCTION_AR,
  en: GEMINI_BROADCAST_STYLE_INSTRUCTION_EN,
};

const VOICE_BY_LANG: Record<BroadcastLang, string> = {
  ar: GEMINI_BROADCAST_VOICE,
  en: GEMINI_BROADCAST_VOICE,
};

/** Unified warm female radio anchor voices for the Market Exchange section */
export const MARKET_FEMALE_VOICES: Record<BroadcastLang, string> = {
  ar: GEMINI_BROADCAST_VOICE,
  en: GEMINI_BROADCAST_VOICE,
};

const memoryAudioCache = new Map<string, string>(); // cacheId -> ObjectURL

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
let lastClickKey = '';
let lastClickAt = 0;

function hashKey(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i += 1) {
    hash = ((hash << 5) + hash) ^ input.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

function getCacheIds(
  spokenText: string,
  lang: BroadcastLang,
  voice: string,
  styleInstruction: string,
  scopeKey?: string
): string[] {
  const voiceTag = voice || VOICE_BY_LANG[lang];
  const styleTag = hashKey(styleInstruction || STYLE_BY_LANG[lang]);
  const textId = `t:${lang}:${voiceTag}:${styleTag}:${hashKey(spokenText)}`;
  if (scopeKey && scopeKey !== 'default' && scopeKey !== 'sequence') {
    return [
      `k:${lang}:${voiceTag}:${styleTag}:${hashKey(`${scopeKey}::${spokenText}`)}`,
      textId,
    ];
  }
  return [textId];
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/mpeg' });
  return URL.createObjectURL(blob);
}

function readCachedAudioUrl(
  spokenText: string,
  lang: BroadcastLang,
  voice: string,
  styleInstruction: string,
  scopeKey?: string
): string | null {
  const ids = getCacheIds(spokenText, lang, voice, styleInstruction, scopeKey);

  for (const id of ids) {
    const memHit = memoryAudioCache.get(id);
    if (memHit) return memHit;
  }

  if (typeof window === 'undefined') return null;
  for (const id of ids) {
    try {
      const raw = window.sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${id}`);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { audioBase64?: string; mimeType?: string };
      if (typeof parsed.audioBase64 === 'string' && parsed.audioBase64.length > 100) {
        const objUrl = base64ToBlobUrl(parsed.audioBase64, parsed.mimeType || 'audio/wav');
        ids.forEach((cid) => memoryAudioCache.set(cid, objUrl));
        return objUrl;
      }
    } catch {
      // Ignore storage read errors
    }
  }
  return null;
}

function saveCachedAudio(
  spokenText: string,
  lang: BroadcastLang,
  voice: string,
  styleInstruction: string,
  audioBase64: string,
  mimeType: string,
  scopeKey?: string
): string {
  const ids = getCacheIds(spokenText, lang, voice, styleInstruction, scopeKey);
  const objUrl = base64ToBlobUrl(audioBase64, mimeType || 'audio/wav');
  ids.forEach((id) => memoryAudioCache.set(id, objUrl));

  // Persist in sessionStorage when reasonably sized (< ~1.8 MB base64)
  if (typeof window !== 'undefined' && audioBase64.length < 1_800_000) {
    const payload = JSON.stringify({ audioBase64, mimeType: mimeType || 'audio/wav' });
    for (const id of ids) {
      try {
        window.sessionStorage.setItem(`${SESSION_CACHE_PREFIX}${id}`, payload);
      } catch {
        // Quota full — in-memory cache still serves instantaneously
        break;
      }
    }
  }
  return objUrl;
}

interface ResolvedAudio {
  url: string;
  fromCache: boolean;
}

const inFlightFetches = new Map<string, Promise<ResolvedAudio | null>>();

async function resolveBroadcastMp3(
  spokenText: string,
  lang: BroadcastLang,
  scopeKey?: string,
  preferredVoice?: string,
  styleInstruction?: string
): Promise<ResolvedAudio | null> {
  const resolvedVoice = preferredVoice || VOICE_BY_LANG[lang];
  const resolvedStyle = (styleInstruction || STYLE_BY_LANG[lang]).trim();
  const cachedUrl = readCachedAudioUrl(
    spokenText,
    lang,
    resolvedVoice,
    resolvedStyle,
    scopeKey
  );
  if (cachedUrl) return { url: cachedUrl, fromCache: true };

  const dedupeKey = `${lang}:${resolvedVoice}:${hashKey(resolvedStyle)}:${hashKey(spokenText)}`;
  const existing = inFlightFetches.get(dedupeKey);
  if (existing) return existing;

  const fetchPromise = (async (): Promise<ResolvedAudio | null> => {
    try {
      const res = await fetch('/api/tts/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: spokenText,
          lang,
          voice: resolvedVoice,
          styleInstruction: resolvedStyle,
        }),
      });

      if (!res.ok) return null;

      const payload = (await res.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
        cached?: boolean;
      };

      if (!payload.audioBase64) return null;

      const url = saveCachedAudio(
        spokenText,
        lang,
        resolvedVoice,
        resolvedStyle,
        payload.audioBase64,
        payload.mimeType || 'audio/wav',
        scopeKey
      );
      return { url, fromCache: Boolean(payload.cached) };
    } catch {
      return null;
    } finally {
      inFlightFetches.delete(dedupeKey);
    }
  })();

  inFlightFetches.set(dedupeKey, fetchPromise);
  return fetchPromise;
}

export function stopActiveBriefingAudio(): void {
  activePlayId += 1;
  stopBroadcastIntroChime();
  if (activeAudioEl) {
    try {
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.onplay = null;
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // Ignore pause errors
    }
    activeAudioEl = null;
  }
  updateSharedStatus({ isLoading: false, isPlaying: false, activeKey: null, errorMsg: '' });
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
    updateSharedStatus({
      servedFromCache: fromCache,
      isLoading: false,
      activeKey: key,
      errorMsg: '',
    });

    let settled = false;
    const finish = (outcome: 'ended' | 'cancelled' | 'error') => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };

    audio.onplay = () => {
      if (myPlayId === activePlayId) {
        updateSharedStatus({ isPlaying: true, activeKey: key, errorMsg: '' });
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
        finish('error');
      } else {
        finish('cancelled');
      }
    };

    audio.play().catch(() => {
      if (myPlayId !== activePlayId) {
        finish('cancelled');
        return;
      }
      activeAudioEl = null;
      finish('error');
    });
  });
}

function isRapidDuplicateClick(key: string): boolean {
  const now = Date.now();
  if (lastClickKey === key && now - lastClickAt < RAPID_CLICK_GUARD_MS) {
    return true;
  }
  lastClickKey = key;
  lastClickAt = now;
  return false;
}

/**
 * Shared direct bilingual broadcast API so all Listen buttons across the platform
 * play warm radio anchor audio (Gemini TTS with Edge Neural fallback) + 1.2s Broadcast Chime.
 */
export async function playBroadcastBriefingNow(
  rawText: string,
  key = 'default',
  options?: {
    playChime?: boolean;
    lang?: BroadcastLang;
    preferredVoice?: string;
    styleInstruction?: string;
    includeIntro?: boolean;
  }
): Promise<void> {
  const resolvedLang = detectBroadcastLang(rawText, options?.lang);
  const shouldIncludeIntro =
    options?.includeIntro !== undefined ? options.includeIntro : rawText.trim().length >= 55;
  const spokenText = prepareBroadcastText(rawText, resolvedLang, {
    includeIntro: shouldIncludeIntro,
  });
  if (!spokenText) return;

  if (isRapidDuplicateClick(key)) return;

  if ((sharedStatus.isPlaying || sharedStatus.isLoading) && sharedStatus.activeKey === key) {
    stopActiveBriefingAudio();
    return;
  }

  stopActiveBriefingAudio();
  const myPlayId = activePlayId;
  updateSharedStatus({ errorMsg: '', isLoading: true, isPlaying: false, activeKey: key });

  const shouldPlayChime = options?.playChime !== false;

  // Run the 1.2s broadcast opening chime IN PARALLEL with fetching the studio audio
  const chimePromise = shouldPlayChime ? playBroadcastIntroChime() : Promise.resolve();
  const fetchPromise = resolveBroadcastMp3(
    spokenText,
    resolvedLang,
    key,
    options?.preferredVoice,
    options?.styleInstruction
  );

  const [resolved] = await Promise.all([fetchPromise, chimePromise]);
  if (myPlayId !== activePlayId) return;

  if (!resolved) {
    updateSharedStatus({
      isLoading: false,
      isPlaying: false,
      activeKey: null,
      errorMsg: '',
    });
    return;
  }

  const outcome = await playUrlUntilEnd(resolved.url, myPlayId, resolved.fromCache, key);
  if (myPlayId === activePlayId && outcome !== 'cancelled') {
    updateSharedStatus({ isLoading: false, isPlaying: false, activeKey: null, errorMsg: '' });
  }
}

export function subscribeBriefingStatus(
  listener: (next: SharedStatus) => void
): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

export function getBriefingStatusSnapshot(): SharedStatus {
  return sharedStatus;
}

export function useGeminiAudioBriefing(): GeminiAudioBriefingState {
  const [status, setStatus] = useState<SharedStatus>(sharedStatus);

  useEffect(() => subscribeBriefingStatus(setStatus), []);

  const stopBriefing = useCallback(() => {
    stopActiveBriefingAudio();
  }, []);

  const playBriefing = useCallback(
    async (
      rawText: string,
      key = 'default',
      lang?: BroadcastLang,
      preferredVoice?: string
    ) => {
      await playBroadcastBriefingNow(rawText, key, {
        playChime: true,
        lang,
        preferredVoice,
      });
    },
    []
  );

  const playBriefingSequence = useCallback(
    async (
      items: BriefingSequenceItem[],
      key = 'sequence',
      defaultLang?: BroadcastLang,
      preferredVoice?: string
    ) => {
      const cleaned = items
        .map((item, idx) => {
          const itemLang = detectBroadcastLang(item.text, item.lang || defaultLang);
          return {
            ...item,
            lang: itemLang,
            text: prepareBroadcastText(item.text, itemLang, {
              includeIntro: idx === 0,
            }),
          };
        })
        .filter((item) => item.text.length > 0);
      if (cleaned.length === 0) return;

      if (isRapidDuplicateClick(key)) return;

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
        updateSharedStatus({ isLoading: true, activeKey: key, errorMsg: '' });

        const chimePromise = i === 0 ? playBroadcastIntroChime() : Promise.resolve();
        const fetchPromise = resolveBroadcastMp3(
          current.text,
          current.lang,
          current.cacheKey || key,
          preferredVoice
        );

        const [resolved] = await Promise.all([fetchPromise, chimePromise]);
        if (myPlayId !== activePlayId) return;

        if (!resolved) {
          continue;
        }

        if (i + 1 < cleaned.length) {
          void resolveBroadcastMp3(
            cleaned[i + 1].text,
            cleaned[i + 1].lang,
            cleaned[i + 1].cacheKey || key,
            preferredVoice
          );
        }

        const outcome = await playUrlUntilEnd(resolved.url, myPlayId, resolved.fromCache, key);
        if (myPlayId !== activePlayId || outcome === 'cancelled') return;
      }

      if (myPlayId === activePlayId) {
        updateSharedStatus({ isLoading: false, isPlaying: false, activeKey: null, errorMsg: '' });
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
