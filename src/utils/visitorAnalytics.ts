import { User } from 'firebase/auth';
import { SAFE_ID_REGEX, SUPER_ADMIN_EMAIL, sanitizeText } from '../firebase';
import { VisitorActionType, VisitorTrafficSource } from '../types';

export const LIVE_DEPLOYED_HOSTNAME = 'sy-agri-climate-platform.pages.dev';
export const VISITOR_SESSION_ID_KEY = 'syria_agri_visitor_session_id_v2';
export const VISITOR_SESSION_CREATED_KEY = 'syria_agri_visitor_created_v2';
export const VISITOR_TRAFFIC_SOURCE_KEY = 'syria_agri_visitor_source_v2';
export const VISITOR_REFERRER_HOST_KEY = 'syria_agri_visitor_ref_host_v2';

export const ALL_TRAFFIC_SOURCES: VisitorTrafficSource[] = [
  'facebook',
  'whatsapp',
  'telegram',
  'instagram',
  'linkedin',
  'x',
  'google',
  'direct',
  'other',
];

export const TRAFFIC_SOURCE_LABELS: Record<
  VisitorTrafficSource,
  { ar: string; en: string }
> = {
  facebook: { ar: 'فيسبوك', en: 'Facebook' },
  whatsapp: { ar: 'واتساب', en: 'WhatsApp' },
  telegram: { ar: 'تيليغرام', en: 'Telegram' },
  instagram: { ar: 'إنستغرام', en: 'Instagram' },
  linkedin: { ar: 'لينكدإن', en: 'LinkedIn' },
  x: { ar: 'منصة X', en: 'X / Twitter' },
  google: { ar: 'بحث غوغل', en: 'Google' },
  direct: { ar: 'رابط مباشر', en: 'Direct Link' },
  other: { ar: 'مصدر خارجي', en: 'External' },
};

export const VISITOR_ACTION_LABELS: Record<
  VisitorActionType,
  { ar: string; en: string }
> = {
  browsing: { ar: 'تصفح التوقعات', en: 'Browsing Forecast' },
  solar_calc: { ar: 'حساب الطاقة الشمسية', en: 'Solar ELSO Calc' },
  irrigation_calc: { ar: 'تقدير الري والمياه', en: 'Irrigation Calc' },
  feedback: { ar: 'أرسل تقييماً', en: 'Submitted Rating' },
  registration: { ar: 'سجّل مزرعة', en: 'Farm Registered' },
};

export function isAiStudioPreviewIframe(): boolean {
  if (typeof window === 'undefined') return false;

  const refLower = (typeof document !== 'undefined' ? document.referrer : '').toLowerCase();
  if (refLower.includes('aistudio.google.com')) {
    return true;
  }

  try {
    const origins = window.location.ancestorOrigins;
    if (origins && origins.length > 0) {
      for (let i = 0; i < origins.length; i += 1) {
        if (origins[i].toLowerCase().includes('aistudio.google.com')) {
          return true;
        }
      }
    }
  } catch {
    // Ignore cross-origin ancestorOrigins read restriction
  }

  try {
    if (window.self !== window.top) {
      const topHost = window.top?.location?.hostname?.toLowerCase() || '';
      if (topHost.includes('aistudio.google.com')) {
        return true;
      }
    }
  } catch {
    // Cross-origin iframe wrapper (e.g. aistudio.google.com) blocks top.location
    return true;
  }

  return false;
}

export function isGenuineExternalVisitor(
  user: User | null,
  authReady: boolean
): boolean {
  if (!authReady) return false;
  if (typeof window === 'undefined') return false;

  // Exclude the admin account even on production
  if (user?.email && user.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
    return false;
  }

  // Exclude Google AI Studio preview iframe sessions
  if (isAiStudioPreviewIframe()) {
    return false;
  }

  // Record strictly on the live deployed domain
  const currentHost = window.location.hostname.toLowerCase();
  if (currentHost !== LIVE_DEPLOYED_HOSTNAME) {
    return false;
  }

  return true;
}

export function getOrCreateVisitorSessionId(): string | null {
  try {
    const existingId = sessionStorage.getItem(VISITOR_SESSION_ID_KEY);
    if (
      existingId &&
      SAFE_ID_REGEX.test(existingId) &&
      existingId.length >= 12 &&
      existingId.length <= 128
    ) {
      return existingId;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
    const freshId = `vs_${Date.now().toString(36)}_${randomPart.slice(0, 16)}`;
    sessionStorage.setItem(VISITOR_SESSION_ID_KEY, freshId);
    sessionStorage.removeItem(VISITOR_SESSION_CREATED_KEY);
    return freshId;
  } catch {
    return null;
  }
}

function classifySourceToken(token: string): VisitorTrafficSource | null {
  const v = token.trim().toLowerCase();
  if (!v) return null;
  if (v.includes('facebook') || v === 'fb' || v.includes('fb.') || v.includes('meta')) {
    return 'facebook';
  }
  if (v.includes('whatsapp') || v === 'wa' || v.includes('wa.me')) {
    return 'whatsapp';
  }
  if (v.includes('telegram') || v === 'tg' || v.includes('t.me')) {
    return 'telegram';
  }
  if (v.includes('instagram') || v === 'ig' || v.includes('instagr.am')) {
    return 'instagram';
  }
  if (v.includes('linkedin') || v.includes('lnkd.in')) {
    return 'linkedin';
  }
  if (v === 'x' || v.includes('twitter') || v.includes('t.co') || v.includes('x.com')) {
    return 'x';
  }
  if (v.includes('google')) {
    return 'google';
  }
  return null;
}

export function detectTrafficSource(): {
  trafficSource: VisitorTrafficSource;
  referrerHost: string;
} {
  try {
    const cachedSource = sessionStorage.getItem(VISITOR_TRAFFIC_SOURCE_KEY) as VisitorTrafficSource | null;
    const cachedHost = sessionStorage.getItem(VISITOR_REFERRER_HOST_KEY);
    if (
      cachedSource &&
      ALL_TRAFFIC_SOURCES.includes(cachedSource) &&
      cachedHost !== null
    ) {
      return {
        trafficSource: cachedSource,
        referrerHost: sanitizeText(cachedHost, 100),
      };
    }
  } catch {
    // Ignore storage read errors
  }

  let trafficSource: VisitorTrafficSource = 'direct';
  let referrerHost = '';

  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const utmSource =
      params.get('utm_source') || params.get('source') || params.get('ref') || '';

    if (params.has('fbclid')) {
      trafficSource = 'facebook';
      referrerHost = 'fbclid';
    } else if (params.has('gclid')) {
      trafficSource = 'google';
      referrerHost = 'gclid';
    } else if (utmSource.trim()) {
      const mapped = classifySourceToken(utmSource);
      trafficSource = mapped || 'other';
      referrerHost = sanitizeText(`utm:${utmSource.toLowerCase()}`, 100);
    } else if (typeof document !== 'undefined' && document.referrer) {
      try {
        const refUrl = new URL(document.referrer);
        const host = refUrl.hostname.toLowerCase();
        if (host && host !== LIVE_DEPLOYED_HOSTNAME && !host.endsWith(`.${LIVE_DEPLOYED_HOSTNAME}`)) {
          const mapped = classifySourceToken(host);
          trafficSource = mapped || 'other';
          referrerHost = sanitizeText(host, 100);
        }
      } catch {
        // Malformed referrer string
      }
    }
  }

  try {
    sessionStorage.setItem(VISITOR_TRAFFIC_SOURCE_KEY, trafficSource);
    sessionStorage.setItem(VISITOR_REFERRER_HOST_KEY, referrerHost);
  } catch {
    // Ignore storage write errors
  }

  return { trafficSource, referrerHost };
}
