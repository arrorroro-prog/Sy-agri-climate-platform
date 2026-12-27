import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Audio TTS requires v1beta (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface CachedAudioEntry {
  audioBase64: string;
  mimeType: string;
  expiresAt: number;
}

const AUDIO_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const AUDIO_CACHE_MAX_ITEMS = 40;
const briefingAudioCache = new Map<string, CachedAudioEntry>();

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

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/tts/briefing', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const text = rawText
      .replace(/[#—–·•|*_~`<>]/g, ' ')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!text || text.length < 8) {
      res.status(400).json({
        error: 'يرجى تمرير نص النشرة الصوتية بشكل صحيح.',
        code: 'INVALID_TEXT',
      });
      return;
    }

    if (text.length > 900) {
      res.status(400).json({
        error: 'نص النشرة أطول من الحد المسموح (900 حرف).',
        code: 'TEXT_TOO_LONG',
      });
      return;
    }

    const cacheKey = text;
    const cached = briefingAudioCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({
        audioBase64: cached.audioBase64,
        mimeType: cached.mimeType,
        cached: true,
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'مفتاح خدمة الصوت (GEMINI_API_KEY) غير مفعّل في إعدادات الخادم حالياً.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Clear, calm, authoritative Arabic economic and agricultural news anchor speaking simplified Modern Standard Arabic, pronouncing all numbers and Syrian pound currency naturally without reading symbols',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'ar-XA',
              voice: 'Kore',
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({
          error: 'لم يُرجع نموذج الصوت مقطعاً صوتياً لهذه النشرة. يرجى المحاولة مجدداً.',
          code: 'EMPTY_AUDIO',
        });
        return;
      }

      const mimeType = audio.mime_type || 'audio/wav';
      pruneAudioCache();
      briefingAudioCache.set(cacheKey, {
        audioBase64: audio.data,
        mimeType,
        expiresAt: Date.now() + AUDIO_CACHE_TTL_MS,
      });

      res.json({
        audioBase64: audio.data,
        mimeType,
        cached: false,
      });
    } catch (err) {
      const statusRaw = (err as { status?: number })?.status;
      const status = typeof statusRaw === 'number' && statusRaw >= 400 && statusRaw < 600 ? statusRaw : 500;
      const message = err instanceof Error ? err.message : 'Unknown TTS error';
      console.error('[api/tts/briefing] Gemini TTS error:', status, message);

      if (status === 429) {
        res.status(429).json({
          error: 'تم تجاوز حصة طلبات الصوت مؤقتاً. يرجى المحاولة بعد قليل أو ترقية مفتاح API.',
          code: 'RATE_LIMIT',
        });
        return;
      }

      if (status === 401 || status === 403 || message.toLowerCase().includes('api key')) {
        res.status(status === 401 ? 401 : 403).json({
          error: 'يرجى التحقق من صلاحية مفتاح Gemini API في إعدادات المشروع (Settings > Secrets).',
          code: 'AUTH_ERROR',
        });
        return;
      }

      res.status(502).json({
        error: 'تعذّر توليد النشرة الصوتية حالياً عبر Gemini Audio API.',
        code: 'TTS_UPSTREAM_ERROR',
      });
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
