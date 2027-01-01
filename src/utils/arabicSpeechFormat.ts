const ARABIC_INDIC_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

const ONES = [
  '',
  'واحد',
  'اثنان',
  'ثلاثة',
  'أربعة',
  'خمسة',
  'ستة',
  'سبعة',
  'ثمانية',
  'تسعة',
  'عشرة',
  'أحد عشر',
  'اثنا عشر',
  'ثلاثة عشر',
  'أربعة عشر',
  'خمسة عشر',
  'ستة عشر',
  'سبعة عشر',
  'ثمانية عشر',
  'تسعة عشر',
];

const TENS = [
  '',
  '',
  'عشرون',
  'ثلاثون',
  'أربعون',
  'خمسون',
  'ستون',
  'سبعون',
  'ثمانون',
  'تسعون',
];

const HUNDREDS = [
  '',
  'مئة',
  'مئتان',
  'ثلاثمئة',
  'أربعمئة',
  'خمسمئة',
  'ستمئة',
  'سبعمئة',
  'ثمانمئة',
  'تسعمئة',
];

function underThousandToArabic(n: number): string {
  if (n === 0) return '';
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h > 0) parts.push(HUNDREDS[h]);
  if (rest > 0) {
    if (rest < 20) {
      parts.push(ONES[rest]);
    } else {
      const o = rest % 10;
      const t = Math.floor(rest / 10);
      if (o > 0) {
        parts.push(`${ONES[o]} و${TENS[t]}`);
      } else {
        parts.push(TENS[t]);
      }
    }
  }
  return parts.join(' و');
}

export function integerToArabicWords(num: number): string {
  if (!Number.isFinite(num)) return '';
  const rounded = Math.trunc(Math.abs(num));
  if (rounded === 0) return 'صفر';
  if (rounded > 999_999_999) return String(rounded);

  const prefix = num < 0 ? 'سالب ' : '';
  const millions = Math.floor(rounded / 1_000_000);
  const thousands = Math.floor((rounded % 1_000_000) / 1000);
  const remainder = rounded % 1000;

  const parts: string[] = [];

  if (millions > 0) {
    if (millions === 1) parts.push('مليون');
    else if (millions === 2) parts.push('مليونان');
    else if (millions <= 10) parts.push(`${underThousandToArabic(millions)} ملايين`);
    else parts.push(`${underThousandToArabic(millions)} مليون`);
  }

  if (thousands > 0) {
    if (thousands === 1) parts.push('ألف');
    else if (thousands === 2) parts.push('ألفان');
    else if (thousands <= 10) parts.push(`${underThousandToArabic(thousands)} آلاف`);
    else parts.push(`${underThousandToArabic(thousands)} ألف`);
  }

  if (remainder > 0) {
    parts.push(underThousandToArabic(remainder));
  }

  return `${prefix}${parts.join(' و')}`.trim();
}

function numberTokenToArabic(raw: string): string {
  const isNegative = raw.startsWith('-');
  const unsigned = isNegative ? raw.slice(1) : raw;
  const negPrefix = isNegative ? 'سالب ' : '';

  if (unsigned.includes('.')) {
    const [intPart, decPart] = unsigned.split('.');
    const intNum = Number(intPart || '0');
    const cleanDec = (decPart || '').replace(/0+$/, '');
    if (!cleanDec) return `${negPrefix}${integerToArabicWords(intNum)}`;
    if (cleanDec.length <= 2) {
      return `${negPrefix}${integerToArabicWords(intNum)} فاصلة ${integerToArabicWords(Number(cleanDec))}`;
    }
    const digits = cleanDec
      .split('')
      .map((d) => integerToArabicWords(Number(d)))
      .join(' ');
    return `${negPrefix}${integerToArabicWords(intNum)} فاصلة ${digits}`;
  }

  const parsed = Number(unsigned);
  if (!Number.isFinite(parsed) || unsigned.length > 9) return raw;
  return `${negPrefix}${integerToArabicWords(parsed)}`;
}

export interface BroadcastFormatOptions {
  /** Prepends a warm short radio welcome phrase for standalone briefings or sequence opener */
  includeIntro?: boolean;
}

const ARABIC_GREETING_PREFIX_RE = /^(?:أهلاً|أَهْلاً|مرحباً|مَرْحَباً|السلام|السَّلام|أسعد الله|أَسْعَدَ الله)/u;
const ENGLISH_GREETING_PREFIX_RE = /^(?:welcome|hello|good (?:morning|afternoon|evening)|greetings)/i;

const ARABIC_RADIO_INTRO =
  'أَهْلاً بِكُمْ في النَّشْرَة الزِّراعِيَّة الذَّكِيَّة مِنْ مَنْظومَة إلْسُو... ';
const ENGLISH_RADIO_INTRO =
  'Welcome to the Smart Agricultural Bulletin from ELSO... ';

/**
 * Light, accurate diacritics (تشكيل خفيف) strictly on key agricultural and radio broadcast
 * vocabulary so neural TTS voices articulate them crisply with natural flow.
 */
const ARABIC_DIACRITIC_RULES: Array<[RegExp, string]> = [
  [/(?<![\p{L}])إلسو(?![\p{L}])/gu, 'إلْسُو'],
  [/(?<![\p{L}])منظومة(?![\p{L}])/gu, 'مَنْظومَة'],
  [/(?<![\p{L}])النشرة الزراعية(?![\p{L}])/gu, 'النَّشْرَة الزِّراعِيَّة'],
  [/(?<![\p{L}])النشرة(?![\p{L}])/gu, 'النَّشْرَة'],
  [/(?<![\p{L}])المحاصيل(?![\p{L}])/gu, 'المَحاصيل'],
  [/(?<![\p{L}])الموسم(?![\p{L}])/gu, 'المَوْسِم'],
  [/(?<![\p{L}])موسم الذروة(?![\p{L}])/gu, 'مَوْسِم الذَّرْوَة'],
  [/(?<![\p{L}])مراكز الفرز(?![\p{L}])/gu, 'مَراكِز الفَرْز'],
  [/(?<![\p{L}])المحافظات(?![\p{L}])/gu, 'المُحافَظات'],
  [/(?<![\p{L}])الطقس(?![\p{L}])/gu, 'الطَّقْس'],
  [/(?<![\p{L}])الرطوبة(?![\p{L}])/gu, 'الرُّطوبَة'],
  [/(?<![\p{L}])الصقيع(?![\p{L}])/gu, 'الصَّقيع'],
  [/(?<![\p{L}])الأمطار(?![\p{L}])/gu, 'الأمْطار'],
  [/(?<![\p{L}])الحرارة(?![\p{L}])/gu, 'الحَرارَة'],
  [/(?<![\p{L}])الرياح(?![\p{L}])/gu, 'الرِّياح'],
  [/(?<![\p{L}])الأسعار(?![\p{L}])/gu, 'الأسْعار'],
  [/(?<![\p{L}])تحديث(?![\p{L}])/gu, 'تَحْديث'],
  [/(?<![\p{L}])مباشرة(?![\p{L}])/gu, 'مُباشَرَة'],
  [/(?<![\p{L}])ليرة سورية(?![\p{L}])/gu, 'ليرَة سورِيَّة'],
];

function applyLightArabicDiacritics(text: string): string {
  let result = text;
  for (const [pattern, replacement] of ARABIC_DIACRITIC_RULES) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

/**
 * Formats Arabic news/weather/market text specifically for Neural Radio Broadcaster TTS:
 * - Strips visual symbols (#, —, –, ·, •, |, *, _, emojis, brackets)
 * - Expands currencies, units, and abbreviations into natural spoken Arabic words
 * - Converts numbers (including negative temperatures & decimals) to clear Arabic words
 * - Adds light diacritics on key terms and keeps gentle pauses (`،`, `...`, `.`)
 * - Optionally opens with the ELSO Smart Agricultural Bulletin radio greeting
 */
export function prepareArabicBroadcastText(
  rawText: string,
  options?: BroadcastFormatOptions
): string {
  if (!rawText) return '';

  let text = rawText
    // Normalize Arabic-Indic digits to Western digits for uniform parsing
    .replace(/[٠-٩]/g, (d) => ARABIC_INDIC_MAP[d] ?? d)
    // Remove emojis and decorative symbols
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ')
    // Replace visual dashes / bullets / markdown chars with gentle pauses or spaces
    .replace(/[—–]+/g, '، ')
    .replace(/[·•|]+/g, '، ')
    .replace(/[#*_~`<>^{}\[\]\\]/g, ' ')
    // Replace smart parentheses with soft commas
    .replace(/[()]/g, ' ')
    // Normalize ellipsis into expressive three-dot broadcast breathing pause
    .replace(/\.{2,}/g, ' __ELLIPSIS__ ')
    // Common platform acronyms & brands
    .replace(/\bELSO\b/gi, 'إلسو')
    .replace(/\bB2B\b/gi, 'للشركات والتجار')
    .replace(/\bOpen-Meteo\b/gi, 'الأرصاد المباشرة')
    .replace(/\bQ1\s*2027\b/gi, 'الربع الأول من عام ألفين وسبعة وعشرين')
    .replace(/\bQ2\s*2027\b/gi, 'الربع الثاني من عام ألفين وسبعة وعشرين')
    .replace(/\bQ3\s*2027\b/gi, 'الربع الثالث من عام ألفين وسبعة وعشرين')
    .replace(/\bQ4\s*2027\b/gi, 'الربع الرابع من عام ألفين وسبعة وعشرين')
    // Currency & unit phrases (ordered longest-first!)
    .replace(/ل\.س\.?\s*جديد(?:ة)?\s*\/\s*كغ/g, 'ليرة سورية جديدة للكيلوغرام')
    .replace(/ل\.س\.?\s*\/\s*كغ/g, 'ليرة سورية للكيلوغرام')
    .replace(/ل\.س\.?\s*\/\s*طن/g, 'ليرة سورية للطن')
    .replace(/ل\.س\.?\s*جديد(?:ة)?/g, 'ليرة سورية جديدة')
    .replace(/ل\.س\.?/g, 'ليرة سورية')
    .replace(/ك\.و\.س\s*\/\s*م²|ك\.و\.س\s*\/\s*م2|kWh\/m²|kWh\/m2/gi, 'كيلوواط ساعي لكل متر مربع')
    .replace(/ك\.و\.س|kWh/gi, 'كيلوواط ساعي')
    .replace(/°\s*م|°\s*C/g, ' درجة مئوية')
    .replace(/كم\s*\/\s*ساعة|كم\s*\/\s*س|km\/h/gi, ' كيلومتر في الساعة')
    .replace(/ملم|mm/gi, ' مليمتر')
    .replace(/\bكغ\b|\bkg\b/gi, ' كيلوغرام')
    .replace(/\bUSD\b|\$/gi, ' دولار أمريكي')
    .replace(/%/g, ' بالمئة')
    .replace(/\bSYP\b/gi, ' ليرة سورية')
    .replace(/\s*\/\s*/g, ' على ')
    // Remove thousand commas inside numbers (e.g., 14,500 -> 14500)
    .replace(/(\d),(\d{3})\b/g, '$1$2')
    // Convert standalone numeric tokens (supports negative & decimal)
    .replace(/(?<![\p{L}\d])(-?\d+(?:\.\d+)?)(?![\p{L}\d])/gu, (m) =>
      ` ${numberTokenToArabic(m)} `
    )
    // Smooth punctuation spacing for warm radio cadence
    .replace(/\s*:\s*/g, '، ')
    .replace(/\s*؛\s*/g, '، ')
    .replace(/،\s*،+/g, '، ')
    .replace(/,\s*,+/g, '، ')
    .replace(/\s+([،.!؟])/g, '$1')
    .replace(/([،.!؟])(?=[^\s،.!؟])/g, '$1 ')
    .replace(/\s*__ELLIPSIS__\s*/g, '... ')
    .replace(/(?:\.\.\.\s*){2,}/g, '... ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';

  text = applyLightArabicDiacritics(text);

  const shouldPrependIntro =
    options?.includeIntro === true &&
    text.length >= 25 &&
    !ARABIC_GREETING_PREFIX_RE.test(text);

  if (shouldPrependIntro) {
    text = `${ARABIC_RADIO_INTRO}${text}`;
  }

  // Ensure a clean finishing pause at the end of the broadcast script
  if (!/[.؟!]$/.test(text)) {
    text = `${text}.`;
  }

  // Cap softly at word boundary if very long so server responds rapidly
  if (text.length > 1380) {
    const sliced = text.slice(0, 1380);
    const lastEnd = Math.max(sliced.lastIndexOf('.'), sliced.lastIndexOf('،'), sliced.lastIndexOf(' '));
    text = (lastEnd > 400 ? sliced.slice(0, lastEnd) : sliced).trim();
  }

  return text;
}

export function detectBroadcastLang(text: string, hint?: 'ar' | 'en'): 'ar' | 'en' {
  if (hint === 'ar' || hint === 'en') return hint;
  return /[\u0600-\u06FF]/.test(text) ? 'ar' : 'en';
}

/**
 * Formats English economic/weather/market text for global Neural Radio Broadcaster TTS.
 */
export function prepareEnglishBroadcastText(
  rawText: string,
  options?: BroadcastFormatOptions
): string {
  if (!rawText) return '';

  let text = rawText
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ')
    .replace(/[—–]+/g, ', ')
    .replace(/[·•|]+/g, ', ')
    .replace(/[#*_~`<>^{}\[\]\\]/g, ' ')
    .replace(/[()]/g, ' ')
    .replace(/\.{2,}/g, ' __ELLIPSIS__ ')
    .replace(/\bELSO\b/gi, 'Elso')
    .replace(/\bB2B\b/gi, 'B-to-B')
    .replace(/\bQ1\s*2027\b/gi, 'the first quarter of 2027')
    .replace(/\bNew\s+SYP\s*\/\s*kg\b/gi, 'new Syrian pounds per kilogram')
    .replace(/\bSYP\s*\/\s*kg\b/gi, 'Syrian pounds per kilogram')
    .replace(/\bSYP\s*\/\s*ton\b/gi, 'Syrian pounds per ton')
    .replace(/\bNew\s+SYP\b/gi, 'new Syrian pounds')
    .replace(/\bSYP\b/gi, 'Syrian pounds')
    .replace(/\bkWh\/m²|kWh\/m2\b/gi, 'kilowatt hours per square meter')
    .replace(/\bkWh\b/gi, 'kilowatt hours')
    .replace(/°\s*C/g, ' degrees Celsius')
    .replace(/\bkm\/h\b/gi, ' kilometers per hour')
    .replace(/\bmm\b/gi, ' millimeters')
    .replace(/\bkg\b/gi, ' kilograms')
    .replace(/%/g, ' percent')
    .replace(/\bUSD\b/gi, 'US dollars')
    .replace(/\s*:\s*/g, ', ')
    .replace(/\s*;\s*/g, ', ')
    .replace(/,\s*,+/g, ', ')
    .replace(/\s+([,.!?])/g, '$1')
    .replace(/([,.!?])(?=[^\s,.!?])/g, '$1 ')
    .replace(/\s*__ELLIPSIS__\s*/g, '... ')
    .replace(/(?:\.\.\.\s*){2,}/g, '... ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';

  const shouldPrependIntro =
    options?.includeIntro === true &&
    text.length >= 25 &&
    !ENGLISH_GREETING_PREFIX_RE.test(text);

  if (shouldPrependIntro) {
    text = `${ENGLISH_RADIO_INTRO}${text}`;
  }

  if (!/[.!?]$/.test(text)) {
    text = `${text}.`;
  }

  if (text.length > 1380) {
    const sliced = text.slice(0, 1380);
    const lastEnd = Math.max(sliced.lastIndexOf('.'), sliced.lastIndexOf(','), sliced.lastIndexOf(' '));
    text = (lastEnd > 400 ? sliced.slice(0, lastEnd) : sliced).trim();
  }

  return text;
}

export function prepareBroadcastText(
  rawText: string,
  lang?: 'ar' | 'en',
  options?: BroadcastFormatOptions
): string {
  const resolved = detectBroadcastLang(rawText, lang);
  return resolved === 'en'
    ? prepareEnglishBroadcastText(rawText, options)
    : prepareArabicBroadcastText(rawText, options);
}
