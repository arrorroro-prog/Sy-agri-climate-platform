import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

type BroadcastLang = 'ar' | 'en';

interface CachedAudioEntry {
  audioBase64: string;
  mimeType: string;
  voice: string;
  lang: BroadcastLang;
  engine: string;
  expiresAt: number;
}

const AUDIO_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const AUDIO_CACHE_MAX_ITEMS = 160;
const NEURAL_TIMEOUT_MS = 14_000;

const AR_PRIMARY_VOICE = 'ar-SA-ZariyahNeural';
const AR_SYRIAN_FEMALE_VOICE = 'ar-SY-AmanyNeural';
const AR_SECONDARY_VOICE = 'ar-EG-ShakirNeural';
const EN_PRIMARY_VOICE = 'en-GB-RyanNeural';
const EN_FEMALE_PRIMARY_VOICE = 'en-US-AvaMultilingualNeural';
const EN_FEMALE_BACKUP_VOICE = 'en-US-JennyNeural';
const EN_FEMALE_UK_VOICE = 'en-GB-SoniaNeural';
const EN_SECONDARY_VOICE = 'en-US-ChristopherNeural';

const briefingAudioCache = new Map<string, CachedAudioEntry>();
const inFlightTtsRequests = new Map<
  string,
  Promise<{ audioBase64: string; mimeType: string; voice: string; lang: BroadcastLang; engine: string }>
>();

function detectLanguage(text: string, hint?: string): BroadcastLang {
  if (hint === 'ar' || hint === 'en') return hint;
  return /[\u0600-\u06FF]/.test(text) ? 'ar' : 'en';
}

function pruneAudioCache(): void {
  const now = Date.now();
  for (const [key, entry] of briefingAudioCache.entries()) {
    if (entry.expiresAt <= now) {
      briefingAudioCache.delete(key);
    }
  }
  while (briefingAudioCache.size >= AUDIO_CACHE_MAX_ITEMS) {
    const oldestKey = briefingAudioCache.keys().next().value;
    if (oldestKey === undefined) break;
    briefingAudioCache.delete(oldestKey);
  }
}

function escapeXmlForSsml(input: string): string {
  return input
    .replace(/&/g, ' and ')
    .replace(/</g, ' ')
    .replace(/>/g, ' ')
    .replace(/"/g, '')
    .replace(/'/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeBriefingText(raw: string): string {
  return raw
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ')
    .replace(/[#—–·•|*_~`<>^{}\[\]\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function applyBroadcastPacing(input: string, lang: BroadcastLang): string {
  const normalized = input
    .replace(/\.{2,}/g, lang === 'ar' ? '، ' : ', ')
    .replace(/\s*:\s*/g, lang === 'ar' ? '، ' : ', ')
    .replace(/\s*؛\s*/g, '، ')
    .replace(/([،,.؟!])(?=[^\s،,.؟!])/g, '$1 ')
    .replace(/،\s*،+/g, '، ')
    .replace(/,\s*,+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  return normalized;
}

async function synthesizeEdgeNeuralMp3(
  text: string,
  voice: string,
  lang: BroadcastLang,
  prosody: { rate: string; pitch: string; volume: string }
): Promise<Buffer> {
  const xmlSafe = escapeXmlForSsml(
    lang === 'ar' ? text.replace(/&/g, ' و ') : text
  );
  const safeText = applyBroadcastPacing(xmlSafe, lang);
  const tts = new MsEdgeTTS();

  try {
    await Promise.race([
      tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Edge TTS metadata timeout (${voice})`)), NEURAL_TIMEOUT_MS)
      ),
    ]);

    const { audioStream } = tts.toStream(safeText, prosody);
    const chunks: Buffer[] = [];

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        try {
          audioStream.destroy();
        } catch {
          // Ignore destroy errors
        }
        reject(new Error(`Edge TTS stream timeout (${voice})`));
      }, NEURAL_TIMEOUT_MS);

      audioStream.on('data', (chunk: Buffer | Uint8Array) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      audioStream.on('end', () => {
        clearTimeout(timer);
        resolve();
      });
      audioStream.on('error', (err: Error) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    const merged = Buffer.concat(chunks);
    if (merged.length < 512) {
      throw new Error(`Edge TTS returned empty audio (${voice})`);
    }
    return merged;
  } finally {
    try {
      tts.close();
    } catch {
      // Ignore socket close errors
    }
  }
}

function splitTextIntoChunks(text: string, maxLen = 170): string[] {
  const sentences = text
    .split(/(?<=[.،,!؟؛])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const pushLong = (segment: string) => {
    const words = segment.split(/\s+/);
    for (const word of words) {
      if (!word) continue;
      if ((current ? `${current} ${word}` : word).length <= maxLen) {
        current = current ? `${current} ${word}` : word;
      } else {
        if (current) chunks.push(current);
        current = word.slice(0, maxLen);
      }
    }
  };

  for (const s of sentences) {
    if (s.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushLong(s);
    } else if ((current ? `${current} ${s}` : s).length <= maxLen) {
      current = current ? `${current} ${s}` : s;
    } else {
      if (current) chunks.push(current);
      current = s;
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [text.slice(0, maxLen)];
}

async function synthesizeGoogleTranslateMp3(
  text: string,
  lang: BroadcastLang
): Promise<Buffer> {
  const chunks = splitTextIntoChunks(text, 170);
  const audioBuffers: Buffer[] = [];

  for (const chunk of chunks) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
      chunk
    )}&tl=${lang}&client=tw-ob`;
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      throw new Error(`Translate MP3 HTTP ${res.status}`);
    }
    const arr = await res.arrayBuffer();
    if (arr.byteLength > 200) {
      audioBuffers.push(Buffer.from(arr));
    }
  }

  const merged = Buffer.concat(audioBuffers);
  if (merged.length < 512) {
    throw new Error('Translate MP3 returned empty buffer');
  }
  return merged;
}

async function generateBroadcastMp3(
  text: string,
  lang: BroadcastLang,
  preferredVoice?: string
): Promise<{
  audioBase64: string;
  mimeType: string;
  voice: string;
  lang: BroadcastLang;
  engine: string;
}> {
  let voicePair: string[];
  if (lang === 'en') {
    if (
      preferredVoice === EN_FEMALE_PRIMARY_VOICE ||
      preferredVoice === EN_FEMALE_BACKUP_VOICE ||
      preferredVoice === EN_FEMALE_UK_VOICE
    ) {
      voicePair = [
        preferredVoice,
        ...[EN_FEMALE_PRIMARY_VOICE, EN_FEMALE_UK_VOICE, EN_FEMALE_BACKUP_VOICE].filter(
          (v) => v !== preferredVoice
        ),
      ];
    } else if (preferredVoice === EN_SECONDARY_VOICE) {
      voicePair = [EN_SECONDARY_VOICE, EN_PRIMARY_VOICE];
    } else {
      voicePair = [EN_PRIMARY_VOICE, EN_SECONDARY_VOICE];
    }
  } else if (preferredVoice === AR_SYRIAN_FEMALE_VOICE) {
    voicePair = [AR_SYRIAN_FEMALE_VOICE, AR_PRIMARY_VOICE];
  } else if (preferredVoice === AR_PRIMARY_VOICE) {
    // Market & default female Arabic anchor: prioritize ZariyahNeural with Syrian AmanyNeural backup
    voicePair = [AR_PRIMARY_VOICE, AR_SYRIAN_FEMALE_VOICE, AR_SECONDARY_VOICE];
  } else if (preferredVoice === AR_SECONDARY_VOICE) {
    voicePair = [AR_SECONDARY_VOICE, AR_PRIMARY_VOICE];
  } else {
    voicePair = [AR_PRIMARY_VOICE, AR_SYRIAN_FEMALE_VOICE, AR_SECONDARY_VOICE];
  }

  const getProsody = (voice: string) =>
    lang === 'en'
      ? {
          rate: voice === EN_FEMALE_PRIMARY_VOICE ? '-4%' : '-5%',
          pitch:
            voice === EN_FEMALE_PRIMARY_VOICE ||
            voice === EN_FEMALE_BACKUP_VOICE ||
            voice === EN_FEMALE_UK_VOICE
              ? '+0Hz'
              : '-2Hz',
          volume: '+4%',
        }
      : {
          rate: voice === AR_SYRIAN_FEMALE_VOICE ? '-6%' : '-8%',
          pitch:
            voice === AR_SECONDARY_VOICE
              ? '-3Hz'
              : voice === AR_SYRIAN_FEMALE_VOICE
                ? '+0Hz'
                : '-2Hz',
          volume: '+4%',
        };

  for (const voice of voicePair) {
    try {
      const mp3 = await synthesizeEdgeNeuralMp3(text, voice, lang, getProsody(voice));
      return {
        audioBase64: mp3.toString('base64'),
        mimeType: 'audio/mpeg',
        voice,
        lang,
        engine: 'edge-neural-96k',
      };
    } catch (err) {
      console.warn(
        `[api/tts/briefing] Neural voice (${voice}) skipped:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  // Last-resort free MP3 fallback (zero 429 quota, no browser speechSynthesis)
  const fallbackMp3 = await synthesizeGoogleTranslateMp3(text, lang);
  return {
    audioBase64: fallbackMp3.toString('base64'),
    mimeType: 'audio/mpeg',
    voice: `${lang}-broadcast`,
    lang,
    engine: 'google-mp3',
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/tts/briefing', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const langHint = typeof req.body?.lang === 'string' ? req.body.lang.trim().toLowerCase() : '';
    const requestedVoice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : '';
    const text = sanitizeBriefingText(rawText);

    if (!text || text.length < 3) {
      res.status(400).json({
        error: 'يرجى تمرير نص النشرة الصوتية بشكل صحيح.',
        code: 'INVALID_TEXT',
      });
      return;
    }

    if (text.length > 1400) {
      res.status(400).json({
        error: 'نص النشرة أطول من الحد المسموح (1400 حرف).',
        code: 'TEXT_TOO_LONG',
      });
      return;
    }

    const lang = detectLanguage(text, langHint);
    const cacheKey = `${lang}:${requestedVoice || 'auto'}::${text}`;
    const cached = briefingAudioCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({
        audioBase64: cached.audioBase64,
        mimeType: cached.mimeType,
        voice: cached.voice,
        lang: cached.lang,
        engine: cached.engine,
        cached: true,
      });
      return;
    }

    try {
      let requestPromise = inFlightTtsRequests.get(cacheKey);
      if (!requestPromise) {
        requestPromise = generateBroadcastMp3(text, lang, requestedVoice)
          .then((result) => {
            pruneAudioCache();
            briefingAudioCache.set(cacheKey, {
              audioBase64: result.audioBase64,
              mimeType: result.mimeType,
              voice: result.voice,
              lang: result.lang,
              engine: result.engine,
              expiresAt: Date.now() + AUDIO_CACHE_TTL_MS,
            });
            return result;
          })
          .finally(() => {
            inFlightTtsRequests.delete(cacheKey);
          });

        inFlightTtsRequests.set(cacheKey, requestPromise);
      }

      const result = await requestPromise;
      res.json({
        audioBase64: result.audioBase64,
        mimeType: result.mimeType,
        voice: result.voice,
        lang: result.lang,
        engine: result.engine,
        cached: false,
      });
    } catch (err) {
      console.warn(
        '[api/tts/briefing] All MP3 TTS engines unavailable:',
        err instanceof Error ? err.message : err
      );
      res.status(502).json({
        error: 'تعذّر تجهيز البث الصوتي مؤقتاً، يرجى المحاولة بعد لحظات.',
        code: 'TTS_MP3_UNAVAILABLE',
      });
    }
  });

  // Server-side proxy for appending a new 8-column Market Price row to Google Sheets
  // via an optional Google Apps Script Web App URL configured in GOOGLE_SHEETS_WEBHOOK_URL.
  app.post('/api/market/prices/sheet-append', async (req, res) => {
    const cleanStr = (val: unknown, maxLen: number): string =>
      typeof val === 'string'
        ? val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen)
        : '';

    const governorate = cleanStr(req.body?.governorate, 60);
    const regionOrVariety = cleanStr(req.body?.regionOrVariety, 80);
    const crop = cleanStr(req.body?.crop, 80);
    const unit = cleanStr(req.body?.unit, 20) || 'كغ';
    const qualityNotes = cleanStr(req.body?.qualityNotes, 200);
    const updatedDate = cleanStr(req.body?.updatedDate, 10);
    const priceMin = Number(req.body?.priceMin);
    const priceMax = Number(req.body?.priceMax);

    if (
      !governorate ||
      !crop ||
      !Number.isFinite(priceMin) ||
      priceMin <= 0 ||
      priceMin > 100_000_000 ||
      !Number.isFinite(priceMax) ||
      priceMax <= 0 ||
      priceMax > 100_000_000 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(updatedDate)
    ) {
      res.status(400).json({ synced: false, reason: 'INVALID_PAYLOAD' });
      return;
    }

    const webhookUrl = (process.env.GOOGLE_SHEETS_WEBHOOK_URL || '').trim();
    if (!webhookUrl) {
      res.json({ synced: false, reason: 'NOT_CONFIGURED' });
      return;
    }

    try {
      const parsedWebhook = new URL(webhookUrl);
      if (parsedWebhook.protocol !== 'https:') {
        res.json({ synced: false, reason: 'NOT_CONFIGURED' });
        return;
      }

      const upstream = await fetch(parsedWebhook.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          governorate,
          regionOrVariety,
          crop,
          priceMin: Math.round(Math.min(priceMin, priceMax)),
          priceMax: Math.round(Math.max(priceMin, priceMax)),
          unit,
          qualityNotes,
          updatedDate,
          row: [
            governorate,
            regionOrVariety,
            crop,
            Math.round(Math.min(priceMin, priceMax)),
            Math.round(Math.max(priceMin, priceMax)),
            unit,
            qualityNotes,
            updatedDate,
          ],
        }),
        signal: AbortSignal.timeout(10_000),
      });

      if (!upstream.ok) {
        res.json({ synced: false, reason: 'WEBHOOK_ERROR', status: upstream.status });
        return;
      }

      res.json({ synced: true });
    } catch (err) {
      console.warn(
        '[api/market/prices/sheet-append] Webhook error:',
        err instanceof Error ? err.message : err
      );
      res.json({ synced: false, reason: 'WEBHOOK_ERROR' });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[ELSO server] listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'prod' : 'dev'})`);
  });
}

startServer().catch((err) => {
  console.error('[ELSO server] fatal startup error:', err);
  process.exit(1);
});
