export interface ExchangeCropMeta {
  id: string;
  ar: string;
  en: string;
  accentHex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  isStaple: boolean;
}

/**
 * Comprehensive list of Syrian agricultural crops for the Crop Exchange
 * and Official Reference Price Manager, including manual custom entry ("other").
 */
export const EXCHANGE_CROPS: ExchangeCropMeta[] = [
  {
    id: 'tomatoes_greenhouse',
    ar: 'بندورة (بلاستيكية/بانياسية)',
    en: 'Tomatoes (Greenhouse / Baniyas)',
    accentHex: '#DC2626',
    bgClass: 'bg-red-50',
    textClass: 'text-red-800',
    borderClass: 'border-red-200',
    isStaple: true,
  },
  {
    id: 'tomatoes_field',
    ar: 'بندورة (حقلية/حورانية)',
    en: 'Tomatoes (Open Field / Hauran)',
    accentHex: '#B91C1C',
    bgClass: 'bg-rose-50',
    textClass: 'text-rose-800',
    borderClass: 'border-rose-200',
    isStaple: true,
  },
  {
    id: 'potatoes',
    ar: 'بطاطا',
    en: 'Potatoes',
    accentHex: '#B45309',
    bgClass: 'bg-amber-50',
    textClass: 'text-amber-800',
    borderClass: 'border-amber-200',
    isStaple: true,
  },
  {
    id: 'cucumber_greenhouse',
    ar: 'خيار بلاستيكي',
    en: 'Cucumber (Greenhouse)',
    accentHex: '#15803D',
    bgClass: 'bg-green-50',
    textClass: 'text-green-800',
    borderClass: 'border-green-200',
    isStaple: true,
  },
  {
    id: 'eggplant_zucchini',
    ar: 'باذنجان وكوسا',
    en: 'Eggplant & Zucchini',
    accentHex: '#6D28D9',
    bgClass: 'bg-violet-50',
    textClass: 'text-violet-800',
    borderClass: 'border-violet-200',
    isStaple: true,
  },
  {
    id: 'zucchini',
    ar: 'كوسا',
    en: 'Zucchini',
    accentHex: '#16A34A',
    bgClass: 'bg-green-50',
    textClass: 'text-green-800',
    borderClass: 'border-green-200',
    isStaple: false,
  },
  {
    id: 'eggplant',
    ar: 'باذنجان',
    en: 'Eggplant',
    accentHex: '#6D28D9',
    bgClass: 'bg-violet-50',
    textClass: 'text-violet-800',
    borderClass: 'border-violet-200',
    isStaple: false,
  },
  {
    id: 'peppers',
    ar: 'فليفلة',
    en: 'Bell Peppers',
    accentHex: '#059669',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-800',
    borderClass: 'border-emerald-200',
    isStaple: false,
  },
  {
    id: 'garlic',
    ar: 'ثوم',
    en: 'Garlic',
    accentHex: '#64748B',
    bgClass: 'bg-slate-50',
    textClass: 'text-slate-800',
    borderClass: 'border-slate-200',
    isStaple: false,
  },
  {
    id: 'citrus',
    ar: 'حمضيات (أبو صرة / يافاوي / فلنسيا)',
    en: 'Citrus (Abu Surra / Jaffa / Valencia)',
    accentHex: '#EA580C',
    bgClass: 'bg-orange-50',
    textClass: 'text-orange-800',
    borderClass: 'border-orange-200',
    isStaple: true,
  },
  {
    id: 'citrus_abu_surra',
    ar: 'برتقال أبو صرة (نخب أول أكسترا)',
    en: 'Abu Surra Orange (Extra Grade 1)',
    accentHex: '#EA580C',
    bgClass: 'bg-orange-50',
    textClass: 'text-orange-800',
    borderClass: 'border-orange-200',
    isStaple: true,
  },
  {
    id: 'citrus_jaffa',
    ar: 'برتقال يافاوي (شموطي)',
    en: 'Jaffa (Shamouti) Orange',
    accentHex: '#F97316',
    bgClass: 'bg-orange-50',
    textClass: 'text-orange-800',
    borderClass: 'border-orange-200',
    isStaple: false,
  },
  {
    id: 'citrus_valencia',
    ar: 'برتقال فلنسيا',
    en: 'Valencia Orange',
    accentHex: '#FB923C',
    bgClass: 'bg-amber-50',
    textClass: 'text-amber-800',
    borderClass: 'border-amber-200',
    isStaple: false,
  },
  {
    id: 'citrus_clementine',
    ar: 'يوسفي (كليمنتين)',
    en: 'Mandarin (Clementine)',
    accentHex: '#F59E0B',
    bgClass: 'bg-amber-50',
    textClass: 'text-amber-800',
    borderClass: 'border-amber-200',
    isStaple: false,
  },
  {
    id: 'lemon',
    ar: 'ليمون حامض',
    en: 'Lemon',
    accentHex: '#CA8A04',
    bgClass: 'bg-yellow-50',
    textClass: 'text-yellow-800',
    borderClass: 'border-yellow-200',
    isStaple: false,
  },
  {
    id: 'citrus_grapefruit',
    ar: 'كريفون',
    en: 'Grapefruit',
    accentHex: '#EC4899',
    bgClass: 'bg-pink-50',
    textClass: 'text-pink-800',
    borderClass: 'border-pink-200',
    isStaple: false,
  },
  {
    id: 'apples',
    ar: 'تفاح (ستاركن / غولدن)',
    en: 'Apples (Starking / Golden)',
    accentHex: '#E11D48',
    bgClass: 'bg-rose-50',
    textClass: 'text-rose-800',
    borderClass: 'border-rose-200',
    isStaple: false,
  },
  {
    id: 'grapes',
    ar: 'عنب',
    en: 'Grapes',
    accentHex: '#7C3AED',
    bgClass: 'bg-violet-50',
    textClass: 'text-violet-800',
    borderClass: 'border-violet-200',
    isStaple: false,
  },
  {
    id: 'pomegranate',
    ar: 'رمان',
    en: 'Pomegranate',
    accentHex: '#BE123C',
    bgClass: 'bg-rose-50',
    textClass: 'text-rose-800',
    borderClass: 'border-rose-200',
    isStaple: false,
  },
  {
    id: 'figs',
    ar: 'تين',
    en: 'Figs',
    accentHex: '#7E22CE',
    bgClass: 'bg-purple-50',
    textClass: 'text-purple-800',
    borderClass: 'border-purple-200',
    isStaple: false,
  },
  {
    id: 'olives',
    ar: 'زيتون',
    en: 'Olives',
    accentHex: '#047857',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-800',
    borderClass: 'border-emerald-200',
    isStaple: true,
  },
  {
    id: 'olives_table',
    ar: 'زيتون مائدة',
    en: 'Table Olives',
    accentHex: '#065F46',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-900',
    borderClass: 'border-emerald-200',
    isStaple: false,
  },
  {
    id: 'olive_oil',
    ar: 'زيت زيتون',
    en: 'Olive Oil',
    accentHex: '#4D7C0F',
    bgClass: 'bg-lime-50',
    textClass: 'text-lime-800',
    borderClass: 'border-lime-200',
    isStaple: true,
  },
  {
    id: 'pistachio',
    ar: 'فستق حلبي',
    en: 'Pistachio',
    accentHex: '#4D7C0F',
    bgClass: 'bg-lime-50',
    textClass: 'text-lime-800',
    borderClass: 'border-lime-200',
    isStaple: false,
  },
  {
    id: 'wheat_barley',
    ar: 'قمح وشعير',
    en: 'Wheat & Barley',
    accentHex: '#A16207',
    bgClass: 'bg-amber-50',
    textClass: 'text-amber-900',
    borderClass: 'border-amber-200',
    isStaple: true,
  },
  {
    id: 'legumes',
    ar: 'بقوليات (عدس/حمص)',
    en: 'Legumes (Lentils / Chickpeas)',
    accentHex: '#92400E',
    bgClass: 'bg-orange-50',
    textClass: 'text-orange-900',
    borderClass: 'border-orange-200',
    isStaple: false,
  },
  {
    id: 'cotton',
    ar: 'قطن',
    en: 'Cotton',
    accentHex: '#0284C7',
    bgClass: 'bg-sky-50',
    textClass: 'text-sky-800',
    borderClass: 'border-sky-200',
    isStaple: false,
  },
  {
    id: 'tobacco',
    ar: 'تبغ',
    en: 'Tobacco',
    accentHex: '#78350F',
    bgClass: 'bg-amber-50',
    textClass: 'text-amber-900',
    borderClass: 'border-amber-200',
    isStaple: false,
  },
  {
    id: 'fodder',
    ar: 'أعلاف',
    en: 'Fodder / Forage',
    accentHex: '#3F6212',
    bgClass: 'bg-lime-50',
    textClass: 'text-lime-900',
    borderClass: 'border-lime-200',
    isStaple: false,
  },
  {
    id: 'other',
    ar: 'محصول آخر (كتابة يدوية)',
    en: 'Other Crop (Manual Entry)',
    accentHex: '#052E1C',
    bgClass: 'bg-stone-100',
    textClass: 'text-stone-800',
    borderClass: 'border-stone-300',
    isStaple: false,
  },
];

/**
 * Legacy crop identifiers preserved for backward compatibility with older
 * Firestore records so they still render proper Arabic/English labels and accents.
 */
const LEGACY_CROP_ALIASES: ExchangeCropMeta[] = [
  {
    id: 'tomatoes',
    ar: 'البندورة',
    en: 'Tomatoes',
    accentHex: '#DC2626',
    bgClass: 'bg-red-50',
    textClass: 'text-red-800',
    borderClass: 'border-red-200',
    isStaple: false,
  },
  {
    id: 'cucumber',
    ar: 'الخيار',
    en: 'Cucumber',
    accentHex: '#15803D',
    bgClass: 'bg-green-50',
    textClass: 'text-green-800',
    borderClass: 'border-green-200',
    isStaple: false,
  },
  {
    id: 'wheat',
    ar: 'القمح',
    en: 'Wheat',
    accentHex: '#CA8A04',
    bgClass: 'bg-yellow-50',
    textClass: 'text-yellow-800',
    borderClass: 'border-yellow-200',
    isStaple: false,
  },
  {
    id: 'onions',
    ar: 'البصل',
    en: 'Onions',
    accentHex: '#9333EA',
    bgClass: 'bg-purple-50',
    textClass: 'text-purple-800',
    borderClass: 'border-purple-200',
    isStaple: false,
  },
  {
    id: 'vegetables',
    ar: 'خضروات مشكلة',
    en: 'Mixed Vegetables',
    accentHex: '#059669',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-800',
    borderClass: 'border-emerald-200',
    isStaple: false,
  },
];

export const STAPLE_EXCHANGE_CROPS = EXCHANGE_CROPS.filter((c) => c.isStaple);

export const SYRIA_AGRI_REGIONS: Record<string, string[]> = {
  tartus: ['بانياس', 'طرطوس', 'صافيتا', 'الشيخ بدر', 'الدريكيش', 'القدموس', 'سهل عكار'],
  latakia: ['جبلة', 'القرداحة', 'اللاذقية', 'الحفة', 'كسب', 'رأس البسيط', 'سلمى'],
  hama: ['سهل الغاب', 'مصياف', 'السلمية', 'محردة', 'سقيلبية', 'صوران', 'حماة'],
  daraa: ['حوران', 'نوى', 'إزرع', 'بصرى الشام', 'طفس', 'جاسم', 'درعا'],
  aleppo: ['عفرين', 'أعزاز', 'الباب', 'منبج', 'جرابلس', 'السفيرة', 'الأتارب', 'دير حافر'],
  hasakah: ['القامشلي', 'المالكية', 'رأس العين', 'عامودا', 'الحسكة', 'الشدادي', 'القحطانية'],
  damascus: ['دمشق', 'المزة', 'برزة', 'القابون', 'كفرسوسة'],
  rif_dimashq: ['الغوطة الشرقية', 'الغوطة الغربية', 'دوما', 'الزبداني', 'مضايا', 'النبك', 'يبرود', 'التل', 'داريا', 'الكسوة'],
  homs: ['تلكلخ', 'القصير', 'الرستن', 'تلبيسة', 'وادي النضارى', 'تدمر', 'المخرم', 'حمص'],
  idlib: ['أريحا', 'سهل الروج', 'معرة النعمان', 'جسر الشغور', 'سراقب', 'حارم', 'إدلب'],
  deir_ez_zor: ['الميادين', 'البوكمال', 'دير الزور', 'العشارة', 'هجين', 'التبني'],
  raqqa: ['الطبقة', 'تل أبيض', 'الرقة', 'المنصورة', 'معدان', 'سلوك'],
  suwayda: ['شهبا', 'صلخد', 'السويداء', 'قنوات', 'شقا', 'عرى'],
  quneitra: ['خان أرنبة', 'القنيطرة', 'مدينة البعث', 'سعسع', 'الرفيد', 'فيق'],
};

export function getSuggestedRegions(governorateId: string): string[] {
  return SYRIA_AGRI_REGIONS[governorateId] || [];
}

/**
 * Generates a Firestore-safe ASCII document ID for referencePrices so custom
 * Arabic crop names and optional agricultural regions never violate isValidId().
 */
export function buildReferencePriceDocId(
  governorateId: string,
  crop: string,
  regionName?: string
): string {
  const safeGov = (governorateId || 'general').replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase() || 'gov';
  const normalizedCrop = (crop || '').trim().toLowerCase();
  const normalizedRegion = (regionName || '').trim().toLowerCase();

  const cropSlug = /^[a-z0-9_-]{2,40}$/.test(normalizedCrop)
    ? normalizedCrop
    : `c${hashToBase36(normalizedCrop)}`;

  if (!normalizedRegion) {
    return `${safeGov}_${cropSlug}`.slice(0, 120);
  }
  const regionSlug = `r${hashToBase36(normalizedRegion)}`;
  return `${safeGov}_${cropSlug}_${regionSlug}`.slice(0, 120);
}

function hashToBase36(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function getExchangeCropMeta(cropId: string): ExchangeCropMeta {
  const normalized = (cropId || '').trim().toLowerCase();
  const allKnown = [...EXCHANGE_CROPS, ...LEGACY_CROP_ALIASES];
  const match = allKnown.find(
    (c) => c.id === normalized || c.ar === cropId || c.en.toLowerCase() === normalized
  );
  if (match && match.id !== 'other') return match;
  return {
    id: normalized || 'other',
    ar: cropId || 'محصول زراعي',
    en: cropId || 'Crop',
    accentHex: '#047857',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-800',
    borderClass: 'border-emerald-200',
    isStaple: false,
  };
}

export function formatSypPrice(value: number, isAr: boolean): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return `${safe.toLocaleString(isAr ? 'en-US' : 'en-US')} ${isAr ? 'ل.س' : 'SYP'}`;
}
