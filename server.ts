import dotenv from 'dotenv';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env first, then .env.local (without overriding already injected runtime secrets)
dotenv.config({ path: path.resolve(__dirname, '.env'), override: false });
dotenv.config({ path: path.resolve(__dirname, '.env.local'), override: false });

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

type PortalCategory =
  | 'admin'
  | 'climate_analyst'
  | 'agronomy_specialist'
  | 'solar_specialist'
  | 'studies_partner';

type ProtectedTabId = 'climate' | 'agronomy' | 'solar' | 'studies';

const ALL_PROTECTED_TABS: ProtectedTabId[] = ['climate', 'agronomy', 'solar', 'studies'];

const CATEGORY_TABS_MAP: Record<PortalCategory, ProtectedTabId[]> = {
  admin: ALL_PROTECTED_TABS,
  climate_analyst: ['climate'],
  agronomy_specialist: ['agronomy'],
  solar_specialist: ['solar'],
  studies_partner: ['studies'],
};

const CATEGORY_ENV_MAP: Record<Exclude<PortalCategory, 'admin'>, string> = {
  climate_analyst: 'ELSO_CLAIM_CODE_CLIMATE',
  agronomy_specialist: 'ELSO_CLAIM_CODE_AGRONOMY',
  solar_specialist: 'ELSO_CLAIM_CODE_SOLAR',
  studies_partner: 'ELSO_CLAIM_CODE_STUDIES',
};

const PORTAL_TOKEN_SECRET =
  (process.env.ELSO_PORTAL_TOKEN_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');

const PORTAL_TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
let bootstrappedAdminHash: { salt: string; hashHex: string } | null = null;

// Simple in-memory rate limiter for access code verification (max 10 failed tries / 15 min per IP)
const portalRateLimits = new Map<string, { count: number; resetAt: number }>();
const PORTAL_RATE_MAX_ATTEMPTS = 10;
const PORTAL_RATE_WINDOW_MS = 15 * 60 * 1000;

function isPortalRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = portalRateLimits.get(ip);
  if (!entry) return false;
  if (entry.resetAt <= now) {
    portalRateLimits.delete(ip);
    return false;
  }
  return entry.count >= PORTAL_RATE_MAX_ATTEMPTS;
}

function recordPortalFailure(ip: string): void {
  const now = Date.now();
  const entry = portalRateLimits.get(ip);
  if (!entry || entry.resetAt <= now) {
    portalRateLimits.set(ip, { count: 1, resetAt: now + PORTAL_RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearPortalFailures(ip: string): void {
  portalRateLimits.delete(ip);
}

function safeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyBootstrappedAdmin(code: string): boolean {
  if (!bootstrappedAdminHash) return false;
  const derived = crypto.scryptSync(code, bootstrappedAdminHash.salt, 64);
  const stored = Buffer.from(bootstrappedAdminHash.hashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function isValidPortalCategory(val: unknown): val is PortalCategory {
  return (
    val === 'admin' ||
    val === 'climate_analyst' ||
    val === 'agronomy_specialist' ||
    val === 'solar_specialist' ||
    val === 'studies_partner'
  );
}

function signPortalToken(category: PortalCategory): {
  token: string;
  grantedTabs: ProtectedTabId[];
  expiresAt: number;
} {
  const grantedTabs = CATEGORY_TABS_MAP[category];
  const expiresAt = Date.now() + PORTAL_TOKEN_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({ category, grantedTabs, expiresAt }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', PORTAL_TOKEN_SECRET)
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, grantedTabs, expiresAt };
}

function verifyPortalToken(
  token: string
): { category: PortalCategory; grantedTabs: ProtectedTabId[]; expiresAt: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;
  const expectedSig = crypto
    .createHmac('sha256', PORTAL_TOKEN_SECRET)
    .update(payloadB64)
    .digest('base64url');
  if (!safeCompareStrings(sigB64, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      category?: unknown;
      grantedTabs?: unknown;
      expiresAt?: unknown;
    };
    if (
      !isValidPortalCategory(parsed.category) ||
      typeof parsed.expiresAt !== 'number' ||
      parsed.expiresAt <= Date.now()
    ) {
      return null;
    }
    return {
      category: parsed.category,
      grantedTabs: CATEGORY_TABS_MAP[parsed.category],
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

interface FinancialModelEntry {
  id: string;
  recordType: 'income' | 'expense';
  category:
    | 'pharmacy_subscription'
    | 'merchant_subscription'
    | 'solar_commission'
    | 'irrigation_commission'
    | 'accreditation_fee'
    | 'operating_expense'
    | 'marketer_allowance'
    | 'other_income'
    | 'other_expense';
  title: string;
  amount: number;
  currency: 'USD' | 'SYP';
  recordDate: string;
  notes: string;
  createdByCategory: 'admin' | 'studies_partner';
  createdAt: string;
}

interface BaseCommissionRates {
  merchantPct: number;
  solarPct: number;
  irrigationPct: number;
  pharmacyPct: number;
  accreditationFeeUsd: number;
  updatedAt: string;
  updatedByCategory: 'admin' | 'system';
}

interface FinancialModelStore {
  entries: FinancialModelEntry[];
  baseCommissions: BaseCommissionRates;
}

const FINANCIAL_STORE_DIR = path.resolve(__dirname, '.data');
const FINANCIAL_STORE_PATH = path.join(FINANCIAL_STORE_DIR, 'financial-model.json');

const ALLOWED_FINANCIAL_CATEGORIES = new Set<FinancialModelEntry['category']>([
  'pharmacy_subscription',
  'merchant_subscription',
  'solar_commission',
  'irrigation_commission',
  'accreditation_fee',
  'operating_expense',
  'marketer_allowance',
  'other_income',
  'other_expense',
]);

function defaultFinancialStore(): FinancialModelStore {
  return {
    entries: [],
    baseCommissions: {
      merchantPct: 3,
      solarPct: 4,
      irrigationPct: 4,
      pharmacyPct: 5,
      accreditationFeeUsd: 25,
      updatedAt: new Date().toISOString(),
      updatedByCategory: 'system',
    },
  };
}

function readFinancialStore(): FinancialModelStore {
  try {
    if (!fs.existsSync(FINANCIAL_STORE_PATH)) {
      return defaultFinancialStore();
    }
    const raw = fs.readFileSync(FINANCIAL_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<FinancialModelStore>;
    const defaults = defaultFinancialStore();
    return {
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      baseCommissions: {
        ...defaults.baseCommissions,
        ...(parsed.baseCommissions || {}),
      },
    };
  } catch {
    return defaultFinancialStore();
  }
}

function writeFinancialStore(store: FinancialModelStore): void {
  if (!fs.existsSync(FINANCIAL_STORE_DIR)) {
    fs.mkdirSync(FINANCIAL_STORE_DIR, { recursive: true });
  }
  const tmpPath = `${FINANCIAL_STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, FINANCIAL_STORE_PATH);
}

function extractPortalAuth(req: express.Request) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  return verifyPortalToken(token);
}

function cleanEnvValue(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

// Preview/development-only fallback codes (strictly disabled when NODE_ENV === 'production')
const PREVIEW_FALLBACK_CODES: Record<PortalCategory, string> = {
  admin: 'ELSO-ADMIN-2027-SY',
  climate_analyst: 'ELSO-DATA-901',
  agronomy_specialist: 'ELSO-AGRI-902',
  solar_specialist: 'ELSO-SOLAR-903',
  studies_partner: 'ELSO-STUDY-904',
};

function getEnvAdminCode(): string {
  return cleanEnvValue(process.env.ELSO_ADMIN_ACCESS_CODE);
}

function getExpectedAdminCode(): string {
  const envCode = getEnvAdminCode();
  if (envCode) return envCode;
  if (!IS_PROD) return PREVIEW_FALLBACK_CODES.admin;
  return '';
}

function getExpectedSpecialistCode(category: Exclude<PortalCategory, 'admin'>): string {
  const envCode =
    category === 'studies_partner'
      ? cleanEnvValue(process.env.ELSO_FINANCIAL_ACCESS_CODE) ||
        cleanEnvValue(process.env.ELSO_CLAIM_CODE_STUDIES)
      : cleanEnvValue(process.env[CATEGORY_ENV_MAP[category]]);
  if (envCode) return envCode;
  if (!IS_PROD) return PREVIEW_FALLBACK_CODES[category];
  return '';
}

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

  // Authorized Admin & Accredited Specialist Portal API
  app.get('/api/access-portal/status', (_req, res) => {
    const adminConfigured = Boolean(getExpectedAdminCode()) || Boolean(bootstrappedAdminHash);
    res.json({
      adminConfigured,
      specialistCodesConfigured: {
        climate_analyst: Boolean(getExpectedSpecialistCode('climate_analyst')),
        agronomy_specialist: Boolean(getExpectedSpecialistCode('agronomy_specialist')),
        solar_specialist: Boolean(getExpectedSpecialistCode('solar_specialist')),
        studies_partner: Boolean(getExpectedSpecialistCode('studies_partner')),
      },
    });
  });

  // One-time first-run setup for Admin Access Code ONLY when no env/preview code is active
  app.post('/api/access-portal/bootstrap-admin', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (isPortalRateLimited(ip)) {
      res.status(429).json({ ok: false, reason: 'RATE_LIMITED' });
      return;
    }
    if (getExpectedAdminCode() || bootstrappedAdminHash) {
      res.status(409).json({ ok: false, reason: 'ALREADY_CONFIGURED' });
      return;
    }
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (code.length < 8 || code.length > 128) {
      recordPortalFailure(ip);
      res.status(400).json({ ok: false, reason: 'INVALID_CODE_LENGTH' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = crypto.scryptSync(code, salt, 64).toString('hex');
    bootstrappedAdminHash = { salt, hashHex };
    clearPortalFailures(ip);
    const session = signPortalToken('admin');
    res.json({ ok: true, category: 'admin', ...session });
  });

  app.post('/api/access-portal/verify', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (isPortalRateLimited(ip)) {
      res.status(429).json({ ok: false, reason: 'RATE_LIMITED' });
      return;
    }
    const category = req.body?.category;
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!isValidPortalCategory(category) || rawCode.length < 4 || rawCode.length > 128) {
      recordPortalFailure(ip);
      res.status(400).json({ ok: false, reason: 'INVALID_INPUT' });
      return;
    }

    if (category === 'admin') {
      const envAdminCode = getEnvAdminCode();
      const expectedAdminCode = getExpectedAdminCode();
      const matched = envAdminCode
        ? safeCompareStrings(rawCode, envAdminCode)
        : bootstrappedAdminHash
          ? verifyBootstrappedAdmin(rawCode)
          : expectedAdminCode
            ? safeCompareStrings(rawCode, expectedAdminCode)
            : false;
      if (!matched) {
        recordPortalFailure(ip);
        res.status(401).json({
          ok: false,
          reason: expectedAdminCode || bootstrappedAdminHash ? 'INVALID_CODE' : 'NOT_CONFIGURED',
        });
        return;
      }
      clearPortalFailures(ip);
      const session = signPortalToken('admin');
      res.json({ ok: true, category: 'admin', ...session });
      return;
    }

    const expectedCode = getExpectedSpecialistCode(category);
    if (!expectedCode) {
      res.status(503).json({ ok: false, reason: 'CLAIM_CODE_NOT_CONFIGURED' });
      return;
    }
    if (!safeCompareStrings(rawCode, expectedCode)) {
      recordPortalFailure(ip);
      res.status(401).json({ ok: false, reason: 'INVALID_CODE' });
      return;
    }
    clearPortalFailures(ip);
    const session = signPortalToken(category);
    res.json({ ok: true, category, ...session });
  });

  app.get('/api/access-portal/session-check', (req, res) => {
    const verified = extractPortalAuth(req);
    if (!verified) {
      res.status(401).json({ ok: false });
      return;
    }
    res.json({ ok: true, ...verified });
  });

  // Financial Model Operations API (Strictly gated to admin & studies_partner/Financial Management)
  app.get('/api/financial-model/state', (req, res) => {
    const verified = extractPortalAuth(req);
    if (!verified || (verified.category !== 'admin' && verified.category !== 'studies_partner')) {
      res.status(403).json({ ok: false, reason: 'FORBIDDEN' });
      return;
    }
    const store = readFinancialStore();
    res.json({
      ok: true,
      entries: store.entries,
      baseCommissions: store.baseCommissions,
      canEditBaseCommissions: verified.category === 'admin',
    });
  });

  app.post('/api/financial-model/entries', (req, res) => {
    const verified = extractPortalAuth(req);
    if (!verified || (verified.category !== 'admin' && verified.category !== 'studies_partner')) {
      res.status(403).json({ ok: false, reason: 'FORBIDDEN' });
      return;
    }

    const recordType = req.body?.recordType;
    const category = req.body?.category;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 160) : '';
    const amount = Number(req.body?.amount);
    const currency = req.body?.currency;
    const recordDate =
      typeof req.body?.recordDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.recordDate.trim())
        ? req.body.recordDate.trim()
        : new Date().toISOString().slice(0, 10);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : '';

    if (
      (recordType !== 'income' && recordType !== 'expense') ||
      !ALLOWED_FINANCIAL_CATEGORIES.has(category) ||
      title.length < 2 ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 100_000_000 ||
      (currency !== 'USD' && currency !== 'SYP')
    ) {
      res.status(400).json({ ok: false, reason: 'INVALID_ENTRY' });
      return;
    }

    const store = readFinancialStore();
    const newEntry: FinancialModelEntry = {
      id: `fm_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      recordType,
      category,
      title,
      amount: Math.round(amount * 100) / 100,
      currency,
      recordDate,
      notes,
      createdByCategory: verified.category,
      createdAt: new Date().toISOString(),
    };
    store.entries.unshift(newEntry);
    if (store.entries.length > 1000) {
      store.entries = store.entries.slice(0, 1000);
    }
    writeFinancialStore(store);
    res.status(201).json({ ok: true, entry: newEntry });
  });

  app.delete('/api/financial-model/entries/:id', (req, res) => {
    const verified = extractPortalAuth(req);
    if (!verified || (verified.category !== 'admin' && verified.category !== 'studies_partner')) {
      res.status(403).json({ ok: false, reason: 'FORBIDDEN' });
      return;
    }
    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      res.status(400).json({ ok: false, reason: 'INVALID_ID' });
      return;
    }
    const store = readFinancialStore();
    const target = store.entries.find((e) => e.id === targetId);
    if (!target) {
      res.status(404).json({ ok: false, reason: 'NOT_FOUND' });
      return;
    }
    if (verified.category === 'studies_partner' && target.createdByCategory === 'admin') {
      res.status(403).json({ ok: false, reason: 'ADMIN_ENTRY_LOCKED' });
      return;
    }
    store.entries = store.entries.filter((e) => e.id !== targetId);
    writeFinancialStore(store);
    res.json({ ok: true, deletedId: targetId });
  });

  // Base Commission Rates: STRICTLY Senior Admin ONLY
  app.put('/api/financial-model/commissions', (req, res) => {
    const verified = extractPortalAuth(req);
    if (!verified || verified.category !== 'admin') {
      res.status(403).json({ ok: false, reason: 'SUPER_ADMIN_ONLY' });
      return;
    }

    const merchantPct = Number(req.body?.merchantPct);
    const solarPct = Number(req.body?.solarPct);
    const irrigationPct = Number(req.body?.irrigationPct);
    const pharmacyPct = Number(req.body?.pharmacyPct);
    const accreditationFeeUsd = Number(req.body?.accreditationFeeUsd);

    const isValidPct = (n: number) => Number.isFinite(n) && n >= 0 && n <= 50;
    if (
      !isValidPct(merchantPct) ||
      !isValidPct(solarPct) ||
      !isValidPct(irrigationPct) ||
      !isValidPct(pharmacyPct) ||
      !Number.isFinite(accreditationFeeUsd) ||
      accreditationFeeUsd < 0 ||
      accreditationFeeUsd > 50_000
    ) {
      res.status(400).json({ ok: false, reason: 'INVALID_RATES' });
      return;
    }

    const store = readFinancialStore();
    store.baseCommissions = {
      merchantPct: Math.round(merchantPct * 100) / 100,
      solarPct: Math.round(solarPct * 100) / 100,
      irrigationPct: Math.round(irrigationPct * 100) / 100,
      pharmacyPct: Math.round(pharmacyPct * 100) / 100,
      accreditationFeeUsd: Math.round(accreditationFeeUsd * 100) / 100,
      updatedAt: new Date().toISOString(),
      updatedByCategory: 'admin',
    };
    writeFinancialStore(store);
    res.json({ ok: true, baseCommissions: store.baseCommissions });
  });

  // Accreditation Requests API (public rate-limited submission; review & files strictly gated to admin & studies_partner)
  type AccreditationType =
    | 'climate_analyst'
    | 'agronomy_specialist'
    | 'solar_specialist'
    | 'studies_partner';
  type PaymentMethod =
    | 'syriatel_cash'
    | 'mtn_cash'
    | 'sham_cash'
    | 'al_qadmous'
    | 'al_fouad'
    | 'al_haram'
    | 'latakia_cash';

  interface AccreditationRequestRecord {
    id: string;
    referenceCode: string;
    applicantName: string;
    phoneWhatsapp: string;
    email: string;
    accreditationType: AccreditationType;
    credentialNumber: string;
    paymentMethod: PaymentMethod;
    transferReference: string;
    feeUsd: number;
    credentialFileName: string;
    credentialMime: string;
    receiptFileName: string;
    receiptMime: string;
    status: 'pending_review' | 'approved' | 'rejected';
    reviewerNote: string;
    postedToLedger?: boolean;
    createdAt: string;
    updatedAt: string;
  }

  const ACC_TYPES = new Set<AccreditationType>([
    'climate_analyst',
    'agronomy_specialist',
    'solar_specialist',
    'studies_partner',
  ]);
  const ACC_PAYMENT_METHODS = new Set<PaymentMethod>([
    'syriatel_cash',
    'mtn_cash',
    'sham_cash',
    'al_qadmous',
    'al_fouad',
    'al_haram',
    'latakia_cash',
  ]);

  const ACC_STORE_PATH = path.join(FINANCIAL_STORE_DIR, 'accreditation-requests.json');
  const ACC_UPLOADS_DIR = path.join(FINANCIAL_STORE_DIR, 'accreditation-uploads');
  const accSubmitRateLimits = new Map<string, { count: number; resetAt: number }>();

  const isAccRateLimited = (ip: string): boolean => {
    const now = Date.now();
    const entry = accSubmitRateLimits.get(ip);
    if (!entry) return false;
    if (entry.resetAt <= now) {
      accSubmitRateLimits.delete(ip);
      return false;
    }
    return entry.count >= 8;
  };
  const recordAccSubmit = (ip: string): void => {
    const now = Date.now();
    const entry = accSubmitRateLimits.get(ip);
    if (!entry || entry.resetAt <= now) {
      accSubmitRateLimits.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    } else {
      entry.count += 1;
    }
  };

  const readAccStore = (): AccreditationRequestRecord[] => {
    try {
      if (!fs.existsSync(ACC_STORE_PATH)) return [];
      const parsed = JSON.parse(fs.readFileSync(ACC_STORE_PATH, 'utf8'));
      return Array.isArray(parsed) ? (parsed as AccreditationRequestRecord[]) : [];
    } catch {
      return [];
    }
  };

  const writeAccStore = (items: AccreditationRequestRecord[]): void => {
    if (!fs.existsSync(FINANCIAL_STORE_DIR)) {
      fs.mkdirSync(FINANCIAL_STORE_DIR, { recursive: true });
    }
    const tmp = `${ACC_STORE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(items, null, 2), 'utf8');
    fs.renameSync(tmp, ACC_STORE_PATH);
  };

  const parseSafeImageDataUrl = (
    dataUrl: unknown
  ): { buffer: Buffer; mime: string; ext: string } | null => {
    if (typeof dataUrl !== 'string') return null;
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
      dataUrl.trim()
    );
    if (!match) return null;
    const mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length < 16 || buffer.length > 600 * 1024) return null;
    return { buffer, mime, ext };
  };

  app.get('/api/accreditation-requests/fee-info', (_req, res) => {
    const store = readFinancialStore();
    res.json({ ok: true, accreditationFeeUsd: store.baseCommissions.accreditationFeeUsd ?? 25 });
  });

  app.post(
    '/api/accreditation-requests',
    express.json({ limit: '1.8mb' }),
    (req, res) => {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      if (isAccRateLimited(ip)) {
        res.status(429).json({ ok: false, reason: 'RATE_LIMITED' });
        return;
      }

      const applicantName =
        typeof req.body?.applicantName === 'string'
          ? req.body.applicantName.trim().slice(0, 140)
          : '';
      const phoneWhatsapp =
        typeof req.body?.phoneWhatsapp === 'string'
          ? req.body.phoneWhatsapp.trim().slice(0, 32)
          : '';
      const email =
        typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 160) : '';
      const accreditationType = req.body?.accreditationType as AccreditationType;
      const credentialNumber =
        typeof req.body?.credentialNumber === 'string'
          ? req.body.credentialNumber.trim().slice(0, 140)
          : '';
      const paymentMethod = req.body?.paymentMethod as PaymentMethod;
      const transferReference =
        typeof req.body?.transferReference === 'string'
          ? req.body.transferReference.trim().slice(0, 80)
          : '';

      const credImg = parseSafeImageDataUrl(req.body?.credentialImageDataUrl);
      const receiptImg = parseSafeImageDataUrl(req.body?.receiptImageDataUrl);

      if (
        applicantName.length < 3 ||
        phoneWhatsapp.replace(/\D/g, '').length < 8 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !ACC_TYPES.has(accreditationType) ||
        credentialNumber.length < 2 ||
        !ACC_PAYMENT_METHODS.has(paymentMethod) ||
        transferReference.length < 3 ||
        !credImg ||
        !receiptImg
      ) {
        res.status(400).json({ ok: false, reason: 'INVALID_APPLICATION' });
        return;
      }

      recordAccSubmit(ip);
      const id = `acc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const list = readAccStore();
      const seq = String(list.length + 1).padStart(3, '0');
      const year = new Date().getUTCFullYear();
      const referenceCode = `ACC-${year}-${seq}`;

      if (!fs.existsSync(ACC_UPLOADS_DIR)) {
        fs.mkdirSync(ACC_UPLOADS_DIR, { recursive: true });
      }
      const credFile = `${id}_credential.${credImg.ext}`;
      const receiptFile = `${id}_receipt.${receiptImg.ext}`;
      fs.writeFileSync(path.join(ACC_UPLOADS_DIR, credFile), credImg.buffer);
      fs.writeFileSync(path.join(ACC_UPLOADS_DIR, receiptFile), receiptImg.buffer);

      const financialStore = readFinancialStore();
      const nowIso = new Date().toISOString();
      const record: AccreditationRequestRecord = {
        id,
        referenceCode,
        applicantName,
        phoneWhatsapp,
        email,
        accreditationType,
        credentialNumber,
        paymentMethod,
        transferReference,
        feeUsd: financialStore.baseCommissions.accreditationFeeUsd ?? 25,
        credentialFileName: credFile,
        credentialMime: credImg.mime,
        receiptFileName: receiptFile,
        receiptMime: receiptImg.mime,
        status: 'pending_review',
        reviewerNote: '',
        postedToLedger: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      list.unshift(record);
      writeAccStore(list.slice(0, 500));

      res.status(201).json({ ok: true, id, referenceCode });
    }
  );

  app.get('/api/accreditation-requests', (req, res) => {
    const verified = extractPortalAuth(req);
    if (!verified || (verified.category !== 'admin' && verified.category !== 'studies_partner')) {
      res.status(403).json({ ok: false, reason: 'FORBIDDEN' });
      return;
    }
    const items = readAccStore().map((r) => ({
      id: r.id,
      referenceCode: r.referenceCode,
      applicantName: r.applicantName,
      phoneWhatsapp: r.phoneWhatsapp,
      email: r.email,
      accreditationType: r.accreditationType,
      credentialNumber: r.credentialNumber,
      paymentMethod: r.paymentMethod,
      transferReference: r.transferReference,
      feeUsd: r.feeUsd,
      hasCredentialFile: Boolean(r.credentialFileName),
      hasReceiptFile: Boolean(r.receiptFileName),
      status: r.status,
      reviewerNote: r.reviewerNote,
      postedToLedger: Boolean(r.postedToLedger),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));
    res.json({ ok: true, items });
  });

  app.get('/api/accreditation-requests/:id/file/:kind', (req, res) => {
    const verified = extractPortalAuth(req);
    if (!verified || (verified.category !== 'admin' && verified.category !== 'studies_partner')) {
      res.status(403).json({ ok: false, reason: 'FORBIDDEN' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const kind = String(req.params.kind || '').trim();
    if (!/^acc_[a-zA-Z0-9_]+$/.test(id) || (kind !== 'credential' && kind !== 'receipt')) {
      res.status(400).json({ ok: false, reason: 'INVALID_REQUEST' });
      return;
    }
    const rec = readAccStore().find((r) => r.id === id);
    if (!rec) {
      res.status(404).json({ ok: false, reason: 'NOT_FOUND' });
      return;
    }
    const fileName = kind === 'credential' ? rec.credentialFileName : rec.receiptFileName;
    const mime = kind === 'credential' ? rec.credentialMime : rec.receiptMime;
    const safeName = path.basename(fileName);
    const fullPath = path.join(ACC_UPLOADS_DIR, safeName);
    if (!fullPath.startsWith(ACC_UPLOADS_DIR) || !fs.existsSync(fullPath)) {
      res.status(404).json({ ok: false, reason: 'FILE_NOT_FOUND' });
      return;
    }
    res.setHeader('Content-Type', mime || 'image/jpeg');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(fullPath);
  });

  app.patch('/api/accreditation-requests/:id', (req, res) => {
    const verified = extractPortalAuth(req);
    if (!verified || (verified.category !== 'admin' && verified.category !== 'studies_partner')) {
      res.status(403).json({ ok: false, reason: 'FORBIDDEN' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const list = readAccStore();
    const idx = list.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ ok: false, reason: 'NOT_FOUND' });
      return;
    }
    const current = list[idx];
    const nextStatus = req.body?.status;
    if (
      nextStatus !== undefined &&
      nextStatus !== 'pending_review' &&
      nextStatus !== 'approved' &&
      nextStatus !== 'rejected'
    ) {
      res.status(400).json({ ok: false, reason: 'INVALID_STATUS' });
      return;
    }
    const nextNote =
      typeof req.body?.reviewerNote === 'string'
        ? req.body.reviewerNote.trim().slice(0, 240)
        : current.reviewerNote;
    const nextPosted =
      typeof req.body?.postedToLedger === 'boolean'
        ? req.body.postedToLedger
        : current.postedToLedger;

    const updated: AccreditationRequestRecord = {
      ...current,
      status: nextStatus ?? current.status,
      reviewerNote: nextNote,
      postedToLedger: nextPosted,
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    writeAccStore(list);
    res.json({
      ok: true,
      item: {
        id: updated.id,
        referenceCode: updated.referenceCode,
        applicantName: updated.applicantName,
        phoneWhatsapp: updated.phoneWhatsapp,
        email: updated.email,
        accreditationType: updated.accreditationType,
        credentialNumber: updated.credentialNumber,
        paymentMethod: updated.paymentMethod,
        transferReference: updated.transferReference,
        feeUsd: updated.feeUsd,
        hasCredentialFile: Boolean(updated.credentialFileName),
        hasReceiptFile: Boolean(updated.receiptFileName),
        status: updated.status,
        reviewerNote: updated.reviewerNote,
        postedToLedger: Boolean(updated.postedToLedger),
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      },
    });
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
