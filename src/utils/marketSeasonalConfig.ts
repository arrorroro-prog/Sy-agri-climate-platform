import { ReferencePriceRecord } from '../types';
import { getGovernorateById } from '../data/syriaData';
import { getExchangeCropMeta } from '../data/marketCrops';
import {
  SheetMarketPriceRow,
  cropsRoughlyMatch,
  matchSyriaGovernorateId,
  normalizeArabicText,
} from './marketPricesCsv';
import { CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG } from './orderPricing';

export type SeasonalCropGroupId =
  | 'citrus'
  | 'olives'
  | 'potatoes'
  | 'vegetables'
  | 'wheat'
  | 'cotton'
  | 'fruits'
  | 'nuts_dried'
  | 'legumes_oilseeds'
  | 'other_official';

export type PriceTrendRange = 'monthly_2026' | 'seasonal' | 'yearly';

export interface MarketPriceHistoryEntry {
  id: string;
  priceDocId?: string;
  governorateId: string;
  cropId: string;
  cropLabelAr: string;
  priceMin: number;
  priceMax: number;
  priceAvg: number;
  regionName?: string;
  qualityNotes?: string;
  updatedDate: string; // YYYY-MM-DD
  updatedAtMs?: number;
  source: 'admin' | 'sheet' | 'firestore';
}

export interface SeasonalCropGroupDef {
  id: SeasonalCropGroupId;
  defaultCropId: string;
  titleAr: string;
  titleEn: string;
  accentHex: string;
  /** Governorates allowed / shown in the collapsible group */
  producingGovIds: string[];
  /** Months (1..12) when harvest / supply is active */
  harvestMonths: number[];
  /** Opened automatically on first render (only citrus requested) */
  defaultOpen: boolean;
  /** Whether this group represents a major off-season crop outside harvest months */
  seasonLabelAr: string;
  seasonLabelEn: string;
  offSeasonNoticeAr: string;
  offSeasonNoticeEn: string;
  cropMatcher: (cropRawOrId: string) => boolean;
}

const HISTORY_STORAGE_KEY = 'elso_market_price_history_v1';

export const SEASONAL_CROP_GROUPS: SeasonalCropGroupDef[] = [
  {
    id: 'citrus',
    defaultCropId: 'citrus',
    titleAr: 'الحمضيات (أبو صرة / يافاوي / فلنسيا)',
    titleEn: 'Citrus (Abu Surra / Jaffa / Valencia)',
    accentHex: '#EA580C',
    // Strictly 2 coastal governorates per specification
    producingGovIds: ['latakia', 'tartus'],
    harvestMonths: [10, 11, 12, 1, 2, 3],
    defaultOpen: true,
    seasonLabelAr: 'موسم الذروة الحالي (تشرين الأول – آذار)',
    seasonLabelEn: 'Active Peak Season (Oct – Mar)',
    offSeasonNoticeAr: 'موسم التوريد الأساسي يُفتتح في تشرين الأول – آذار.',
    offSeasonNoticeEn: 'Main supply season opens October – March.',
    cropMatcher: (raw) => {
      const n = normalizeArabicText(raw);
      return (
        n.includes('citrus') ||
        n.includes('حمضيات') ||
        n.includes('برتقال') ||
        n.includes('ابو صره') ||
        n.includes('ابوصرة') ||
        n.includes('يافاوي') ||
        n.includes('فلنسيا') ||
        n.includes('كليمنتين') ||
        n.includes('يوسفي') ||
        n.includes('ليمون') ||
        n.includes('كريفون') ||
        n.includes('غرافون') ||
        n.includes('مندرين') ||
        n.includes('ماير') ||
        n.includes('شهري') ||
        n.includes('فالنسيا') ||
        n.includes('lemon') ||
        n.includes('orange') ||
        n.includes('mandarin')
      );
    },
  },
  {
    id: 'olives',
    defaultCropId: 'olives',
    titleAr: 'الزيتون وزيت الزيتون',
    titleEn: 'Olives & Olive Oil',
    accentHex: '#047857',
    producingGovIds: ['idlib', 'aleppo', 'latakia', 'tartus', 'homs', 'hama', 'daraa'],
    harvestMonths: [10, 11, 12, 1],
    defaultOpen: false,
    seasonLabelAr: 'موسم القطف والعصر (تشرين الأول – كانون الثاني)',
    seasonLabelEn: 'Harvest & Pressing Season (Oct – Jan)',
    offSeasonNoticeAr: 'يُفتتح موسم القطف والعصر في تشرين الأول – كانون الثاني.',
    offSeasonNoticeEn: 'Harvest & pressing opens October – January.',
    cropMatcher: (raw) => {
      const n = normalizeArabicText(raw);
      return n.includes('olive') || n.includes('زيتون');
    },
  },
  {
    id: 'potatoes',
    defaultCropId: 'potatoes',
    titleAr: 'البطاطا',
    titleEn: 'Potatoes',
    accentHex: '#B45309',
    producingGovIds: ['hama', 'homs', 'aleppo', 'rif_dimashq', 'daraa', 'idlib', 'deir_ez_zor'],
    harvestMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    defaultOpen: false,
    seasonLabelAr: 'عروات ربيعية وخريفية متواصلة',
    seasonLabelEn: 'Spring & Autumn Supply',
    offSeasonNoticeAr: 'تُفتتح العروة الرئيسية في آذار وأيلول.',
    offSeasonNoticeEn: 'Main crops open in March & September.',
    cropMatcher: (raw) => {
      const n = normalizeArabicText(raw);
      return n.includes('potato') || n.includes('بطاطا');
    },
  },
  {
    id: 'vegetables',
    defaultCropId: 'tomatoes_greenhouse',
    titleAr: 'الخضار (بندورة، خيار، باذنجان، كوسا)',
    titleEn: 'Vegetables (Tomatoes, Cucumber, Eggplant, Zucchini)',
    accentHex: '#DC2626',
    producingGovIds: ['tartus', 'latakia', 'daraa', 'rif_dimashq', 'homs', 'hama', 'aleppo', 'deir_ez_zor'],
    harvestMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    defaultOpen: false,
    seasonLabelAr: 'إنتاج محمي وحقلي متواصل',
    seasonLabelEn: 'Continuous Greenhouse & Field Supply',
    offSeasonNoticeAr: 'الإنتاج الشتوي متاح من البيوت المحمية في الساحل.',
    offSeasonNoticeEn: 'Winter supply available from coastal greenhouses.',
    cropMatcher: (raw) => {
      const n = normalizeArabicText(raw);
      return (
        n.includes('tomato') ||
        n.includes('بندور') ||
        n.includes('طماطم') ||
        n.includes('cucumber') ||
        n.includes('خيار') ||
        n.includes('eggplant') ||
        n.includes('باذنجان') ||
        n.includes('zucchini') ||
        n.includes('كوسا') ||
        n.includes('pepper') ||
        n.includes('فليفل') ||
        n.includes('garlic') ||
        n.includes('ثوم') ||
        n.includes('onion') ||
        n.includes('بصل') ||
        n.includes('vegetable') ||
        n.includes('خضار') ||
        n.includes('خضروات') ||
        n.includes('ورقيه') ||
        n.includes('غوطه') ||
        n.includes('محميه')
      );
    },
  },
  {
    id: 'wheat',
    defaultCropId: 'wheat_barley',
    titleAr: 'القمح والشعير والحبوب',
    titleEn: 'Wheat, Barley & Grains',
    accentHex: '#A16207',
    producingGovIds: ['hasakah', 'raqqa', 'deir_ez_zor', 'aleppo', 'hama', 'homs', 'daraa'],
    harvestMonths: [5, 6, 7],
    defaultOpen: false,
    seasonLabelAr: 'موسم الحصاد والتوريد (أيار – تموز)',
    seasonLabelEn: 'Harvest & Delivery (May – Jul)',
    offSeasonNoticeAr: 'خارج موسم الحصاد حالياً — يُفتتح التوريد الرسمي في أيار – تموز.',
    offSeasonNoticeEn: 'Off-season — Official supply opens May – July.',
    cropMatcher: (raw) => {
      const n = normalizeArabicText(raw);
      return (
        n.includes('wheat') ||
        n.includes('barley') ||
        n.includes('corn') ||
        n.includes('maize') ||
        n.includes('beet') ||
        n.includes('قمح') ||
        n.includes('شعير') ||
        n.includes('حبوب') ||
        n.includes('ذره') ||
        n.includes('شوندر')
      );
    },
  },
  {
    id: 'cotton',
    defaultCropId: 'cotton',
    titleAr: 'القطن',
    titleEn: 'Cotton',
    accentHex: '#0284C7',
    producingGovIds: ['hasakah', 'deir_ez_zor', 'raqqa', 'aleppo', 'hama'],
    harvestMonths: [9, 10, 11],
    defaultOpen: false,
    seasonLabelAr: 'موسم الجني والتسويق (أيلول – تشرين الثاني)',
    seasonLabelEn: 'Harvest Season (Sep – Nov)',
    offSeasonNoticeAr: 'خارج موسم الجني حالياً — يُفتتح التوريد في أيلول – تشرين الثاني.',
    offSeasonNoticeEn: 'Off-season — Supply opens September – November.',
    cropMatcher: (raw) => {
      const n = normalizeArabicText(raw);
      return n.includes('cotton') || n.includes('قطن');
    },
  },
  {
    id: 'fruits',
    defaultCropId: 'apples',
    titleAr: 'الفواكه والموسميات (تفاح، عنب، تين، رمان، بطيخ)',
    titleEn: 'Fruits & Seasonal Produce (Apples, Grapes, Figs, Pomegranate)',
    accentHex: '#E11D48',
    producingGovIds: ['suwayda', 'homs', 'rif_dimashq', 'quneitra', 'daraa', 'idlib'],
    harvestMonths: [6, 7, 8, 9, 10, 11],
    defaultOpen: false,
    seasonLabelAr: 'موسم القطاف والتوريد (حزيران – تشرين الثاني)',
    seasonLabelEn: 'Harvest & Supply (Jun – Nov)',
    offSeasonNoticeAr: 'متوفر عبر البرادات والمخزون المبرد خارج موسم القطاف.',
    offSeasonNoticeEn: 'Cold-storage supply available outside harvest months.',
    cropMatcher: (raw) => {
      const n = normalizeArabicText(raw);
      return (
        n.includes('apple') ||
        n.includes('grape') ||
        n.includes('fig') ||
        n.includes('pomegranate') ||
        n.includes('watermelon') ||
        n.includes('melon') ||
        n.includes('cherry') ||
        n.includes('apricot') ||
        n.includes('peach') ||
        n.includes('fruit') ||
        n.includes('تفاح') ||
        n.includes('عنب') ||
        n.includes('تين') ||
        n.includes('رمان') ||
        n.includes('بطيخ') ||
        n.includes('شمام') ||
        n.includes('فواكه') ||
        n.includes('كرز') ||
        n.includes('مشمش') ||
        n.includes('دراق') ||
        n.includes('خوخ') ||
        n.includes('اجاص') ||
        n.includes('زبيب') ||
        n.includes('دبس')
      );
    },
  },
  {
    id: 'nuts_dried',
    defaultCropId: 'pistachio',
    titleAr: 'المكسرات والمجففات والبهارات (فستق حلبي، لوز)',
    titleEn: 'Nuts, Dried Goods & Spices (Pistachio, Almonds)',
    accentHex: '#4D7C0F',
    producingGovIds: ['aleppo', 'idlib', 'hama', 'damascus', 'homs'],
    harvestMonths: [8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7],
    defaultOpen: false,
    seasonLabelAr: 'مخزون وتداول متواصل طوال العام',
    seasonLabelEn: 'Year-Round Trading & Storage',
    offSeasonNoticeAr: 'متاح عبر التداول التجاري والمخزون المعتمد.',
    offSeasonNoticeEn: 'Available through verified trade stock.',
    cropMatcher: (raw) => {
      const n = normalizeArabicText(raw);
      return (
        n.includes('pistachio') ||
        n.includes('almond') ||
        n.includes('nut') ||
        n.includes('dried') ||
        n.includes('spice') ||
        n.includes('فستق') ||
        n.includes('لوز') ||
        n.includes('جوز') ||
        n.includes('مكسرات') ||
        n.includes('مجففات') ||
        n.includes('بهارات') ||
        n.includes('توابل') ||
        n.includes('عاشوري') ||
        n.includes('باتوري')
      );
    },
  },
  {
    id: 'legumes_oilseeds',
    defaultCropId: 'legumes',
    titleAr: 'البقوليات والمحاصيل الزيتية (عدس، حمص، كمون، سمسم)',
    titleEn: 'Legumes & Oilseeds (Lentils, Chickpeas, Cumin, Sesame)',
    accentHex: '#92400E',
    producingGovIds: ['hasakah', 'aleppo', 'suwayda', 'deir_ez_zor', 'idlib'],
    harvestMonths: [5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4],
    defaultOpen: false,
    seasonLabelAr: 'محاصيل جافة متداولة طوال العام',
    seasonLabelEn: 'Dry Crops Available Year-Round',
    offSeasonNoticeAr: 'متوفر من المخزون الجاف المعتمد.',
    offSeasonNoticeEn: 'Available from verified dry storage.',
    cropMatcher: (raw) => {
      const n = normalizeArabicText(raw);
      return (
        n.includes('legume') ||
        n.includes('lentil') ||
        n.includes('chickpea') ||
        n.includes('cumin') ||
        n.includes('sesame') ||
        n.includes('بقوليات') ||
        n.includes('عدس') ||
        n.includes('حمص') ||
        n.includes('كمون') ||
        n.includes('سمسم') ||
        n.includes('فول') ||
        n.includes('يانسون') ||
        n.includes('بازلاء') ||
        n.includes('فاصولياء')
      );
    },
  },
];

export const OTHER_OFFICIAL_GROUP_DEF: SeasonalCropGroupDef = {
  id: 'other_official',
  defaultCropId: 'other',
  titleAr: 'محاصيل أخرى مسجّلة من الإدارة',
  titleEn: 'Other Admin-Published Crops',
  accentHex: '#0F766E',
  producingGovIds: [],
  harvestMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  defaultOpen: false,
  seasonLabelAr: 'أسعار مرجعية محدثة من لوحة الإدارة',
  seasonLabelEn: 'Reference Prices Updated by Admin',
  offSeasonNoticeAr: 'قيد التحديث.',
  offSeasonNoticeEn: 'Pending update.',
  cropMatcher: (raw) => {
    const clean = (raw || '').trim();
    if (!clean) return false;
    return !SEASONAL_CROP_GROUPS.some((g) => g.cropMatcher(clean));
  },
};

export const ALL_SEASONAL_CROP_GROUPS: SeasonalCropGroupDef[] = [
  ...SEASONAL_CROP_GROUPS,
  OTHER_OFFICIAL_GROUP_DEF,
];

export function normalizeMarketGovId(rawGovId: string): string {
  const clean = (rawGovId || '').trim();
  if (!clean) return '';
  return matchSyriaGovernorateId(clean) || clean.toLowerCase();
}

export function getRefPriceTimestampMs(rp: ReferencePriceRecord): number {
  const raw = rp.updatedAt;
  if (!raw || typeof raw !== 'object') return 0;
  const maybeTs = raw as { toMillis?: () => number; seconds?: number };
  if (typeof maybeTs.toMillis === 'function') return maybeTs.toMillis();
  if (typeof maybeTs.seconds === 'number') return maybeTs.seconds * 1000;
  return 0;
}

export function isGroupInHarvestSeason(
  group: SeasonalCropGroupDef,
  date: Date = new Date()
): boolean {
  const month = date.getMonth() + 1; // 1..12
  return group.harvestMonths.includes(month);
}

export function matchSeasonalGroup(cropRawOrId: string): SeasonalCropGroupDef | null {
  for (const g of SEASONAL_CROP_GROUPS) {
    if (g.cropMatcher(cropRawOrId)) return g;
  }
  return null;
}

export function matchesCropGroupWithMeta(
  group: SeasonalCropGroupDef,
  cropRaw: string,
  cropLabelAr?: string
): boolean {
  if (group.id === 'other_official') {
    const matchesNamed = SEASONAL_CROP_GROUPS.some(
      (g) =>
        g.cropMatcher(cropRaw) ||
        (cropLabelAr ? g.cropMatcher(cropLabelAr) : false)
    );
    return !matchesNamed && Boolean((cropRaw || '').trim());
  }
  return (
    group.cropMatcher(cropRaw) ||
    (cropLabelAr ? group.cropMatcher(cropLabelAr) : false)
  );
}

export function loadLocalPriceHistory(): MarketPriceHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is MarketPriceHistoryEntry =>
        item &&
        typeof item === 'object' &&
        typeof item.governorateId === 'string' &&
        typeof item.cropId === 'string' &&
        typeof item.priceAvg === 'number' &&
        item.priceAvg > 0 &&
        typeof item.updatedDate === 'string'
    );
  } catch {
    return [];
  }
}

export function appendLocalPriceHistory(
  entry: MarketPriceHistoryEntry,
  replaceEntryId?: string
): MarketPriceHistoryEntry[] {
  const existing = loadLocalPriceHistory();
  // Deduplicate by explicit replaced entry id, entry id, or same date + gov + cropId
  const filtered = existing.filter(
    (item) =>
      !(
        (replaceEntryId && item.id === replaceEntryId) ||
        item.id === entry.id ||
        (item.updatedDate === entry.updatedDate &&
          item.governorateId === entry.governorateId &&
          item.cropId === entry.cropId)
      )
  );
  const next = [...filtered, entry]
    .sort((a, b) => a.updatedDate.localeCompare(b.updatedDate))
    .slice(-240);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function formatCsvRowForSheet(row: {
  governorate: string;
  regionOrVariety: string;
  crop: string;
  priceMin: number;
  priceMax: number;
  unit: string;
  qualityNotes: string;
  updatedDate: string;
}): string {
  const escapeCell = (val: string | number) => {
    const s = String(val ?? '').replace(/\r?\n/g, ' ').trim();
    return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    row.governorate,
    row.regionOrVariety,
    row.crop,
    Math.round(row.priceMin),
    Math.round(row.priceMax),
    row.unit,
    row.qualityNotes,
    row.updatedDate,
  ]
    .map(escapeCell)
    .join(',');
}

export interface PriceTrendPoint {
  label: string;
  fullDate: string;
  price: number;
  isLivePoint: boolean;
}

export interface PriceTrendResult {
  points: PriceTrendPoint[];
  changePct: number;
  currentPrice: number;
  minPrice: number;
  maxPrice: number;
  isRealHistory: boolean;
  dataPointsCount: number;
}

const MONTH_LABELS_AR = [
  'ك2',
  'شباط',
  'آذار',
  'نيسان',
  'أيار',
  'حزيران',
  'تموز',
  'آب',
  'أيلول',
  'ت1',
  'ت2',
  'ك1',
];

const MONTH_LABELS_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function getRefPriceDate(rp: ReferencePriceRecord): string {
  if (rp.priceDate && /^\d{4}-\d{2}-\d{2}$/.test(rp.priceDate)) return rp.priceDate;
  const raw = rp.updatedAt;
  if (
    raw &&
    typeof raw === 'object' &&
    'toDate' in raw &&
    typeof (raw as { toDate: () => Date }).toDate === 'function'
  ) {
    return (raw as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

/**
 * Computes the Area Line Chart series for a chosen crop category + governorate.
 * Combines real dated rows from Google Sheets CSV, Firestore referencePrices,
 * and Admin quick-update history entries. When fewer than 3 historical points exist,
 * derives an honest clearly-labeled index trajectory anchored strictly on the live price.
 */
export function buildMarketPriceTrendSeries(params: {
  groupId: SeasonalCropGroupId;
  govFilter: string; // 'all' or governorateId
  range: PriceTrendRange;
  isAr: boolean;
  referencePrices: ReferencePriceRecord[];
  sheetRows: SheetMarketPriceRow[];
  localHistory: MarketPriceHistoryEntry[];
  anchorPriceOverride?: number | null;
}): PriceTrendResult {
  const {
    groupId,
    govFilter,
    range,
    isAr,
    referencePrices,
    sheetRows,
    localHistory,
    anchorPriceOverride,
  } = params;

  const group =
    ALL_SEASONAL_CROP_GROUPS.find((g) => g.id === groupId) || SEASONAL_CROP_GROUPS[0];
  const normalizedFilterGov = govFilter === 'all' ? 'all' : normalizeMarketGovId(govFilter);

  const collected: { date: string; price: number; tsMs: number }[] = [];

  // 1) Dated rows from Google Sheets CSV
  sheetRows.forEach((row) => {
    if (!matchesCropGroupWithMeta(group, row.cropRaw)) return;
    const rowGov = row.governorateId ? normalizeMarketGovId(row.governorateId) : '';
    if (normalizedFilterGov !== 'all' && rowGov !== normalizedFilterGov) return;
    const avg =
      row.priceMin !== null && row.priceMax !== null
        ? (row.priceMin + row.priceMax) / 2
        : row.priceMin ?? row.priceMax ?? 0;
    if (avg > 0 && /^\d{4}-\d{2}-\d{2}$/.test(row.updatedDate)) {
      collected.push({ date: row.updatedDate, price: Math.round(avg), tsMs: 0 });
    }
  });

  // 2) Live Firestore referencePrices (authoritative shared source)
  referencePrices.forEach((rp) => {
    const labelAr = getExchangeCropMeta(rp.crop).ar;
    if (!matchesCropGroupWithMeta(group, rp.crop, labelAr)) return;
    const rpGov = normalizeMarketGovId(rp.governorateId);
    if (normalizedFilterGov !== 'all' && rpGov !== normalizedFilterGov) return;
    if (rp.officialPriceSypKg > 0) {
      collected.push({
        date: getRefPriceDate(rp),
        price: Math.round(rp.officialPriceSypKg),
        tsMs: getRefPriceTimestampMs(rp),
      });
    }
  });

  // 3) Admin quick-update local history snapshots
  localHistory.forEach((entry) => {
    const matchesCrop =
      matchesCropGroupWithMeta(group, entry.cropId, entry.cropLabelAr) ||
      (group.id !== 'other_official' && cropsRoughlyMatch(group.defaultCropId, entry.cropLabelAr));
    if (!matchesCrop) return;
    const entryGov = normalizeMarketGovId(entry.governorateId);
    if (normalizedFilterGov !== 'all' && entryGov !== normalizedFilterGov) return;
    if (entry.priceAvg > 0 && /^\d{4}-\d{2}-\d{2}$/.test(entry.updatedDate)) {
      collected.push({
        date: entry.updatedDate,
        price: Math.round(entry.priceAvg),
        tsMs: typeof entry.updatedAtMs === 'number' ? entry.updatedAtMs : 1,
      });
    }
  });

  // Group by date: prefer the latest saved record on the same day instead of hiding updates in an average
  const byDate = new Map<string, { price: number; tsMs: number }>();
  collected.forEach((pt) => {
    const prev = byDate.get(pt.date);
    if (!prev || pt.tsMs >= prev.tsMs) {
      byDate.set(pt.date, { price: pt.price, tsMs: pt.tsMs });
    }
  });

  const sortedReal = Array.from(byDate.entries())
    .map(([date, info]) => ({
      date,
      price: info.price,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const fallbackAnchor =
    group.id === 'citrus'
      ? CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG
      : group.id === 'olives'
        ? 95
        : group.id === 'potatoes'
          ? 28
          : group.id === 'vegetables'
            ? 32
            : group.id === 'wheat'
              ? 42
              : group.id === 'fruits'
                ? 55
                : group.id === 'nuts_dried'
                  ? 180
                  : group.id === 'legumes_oilseeds'
                    ? 60
                    : 65;

  const anchorPrice =
    anchorPriceOverride && anchorPriceOverride > 0
      ? Math.round(anchorPriceOverride)
      : sortedReal.length > 0
        ? sortedReal[sortedReal.length - 1].price
        : fallbackAnchor;

  const hasEnoughReal = sortedReal.length >= 3;
  let points: PriceTrendPoint[] = [];

  if (hasEnoughReal) {
    const filteredReal =
      range === 'monthly_2026'
        ? sortedReal.filter((p) => p.date.startsWith('2026'))
        : sortedReal;
    const baseList = filteredReal.length >= 2 ? filteredReal : sortedReal;
    points = baseList.slice(-12).map((pt, idx, arr) => {
      const m = Number(pt.date.slice(5, 7)) - 1;
      const monthLbl = isAr ? MONTH_LABELS_AR[m] || pt.date.slice(5) : MONTH_LABELS_EN[m] || pt.date.slice(5);
      const day = pt.date.slice(8, 10);
      return {
        label: range === 'yearly' ? pt.date.slice(0, 7) : `${day} ${monthLbl}`,
        fullDate: pt.date,
        price: pt.price,
        isLivePoint: idx === arr.length - 1,
      };
    });
  } else {
    // Transparently anchored index trajectory ending on the exact latest live price
    const govHash =
      govFilter === 'all'
        ? 0
        : (govFilter.charCodeAt(0) + govFilter.charCodeAt(govFilter.length - 1)) % 7;
    const jitter = (idx: number) => ((idx * 3 + govHash) % 5) * 0.015 - 0.025;

    if (range === 'monthly_2026') {
      const baseCurve = [0.92, 0.95, 0.98, 1.03, 1.08, 1.12, 1.1, 1.06, 1.02, 0.96, 0.94, 1.0];
      points = baseCurve.map((factor, i) => {
        const isLast = i === baseCurve.length - 1;
        const val = isLast
          ? anchorPrice
          : Math.max(1, Math.round(anchorPrice * (factor + jitter(i))));
        return {
          label: isAr ? MONTH_LABELS_AR[i] : MONTH_LABELS_EN[i],
          fullDate: `2026-${String(i + 1).padStart(2, '0')}`,
          price: val,
          isLivePoint: isLast,
        };
      });
    } else if (range === 'seasonal') {
      const labelsAr = ['بداية الموسم', 'مبكّر', 'منتصف الذروة', 'ذروة العرض', 'متأخر', 'نهاية الموسم'];
      const labelsEn = ['Open', 'Early', 'Peak Mid', 'High Supply', 'Late', 'Close'];
      const curve = [1.14, 1.06, 0.94, 0.91, 0.97, 1.0];
      points = curve.map((factor, i) => {
        const isLast = i === curve.length - 1;
        const val = isLast
          ? anchorPrice
          : Math.max(1, Math.round(anchorPrice * (factor + jitter(i) * 0.6)));
        return {
          label: isAr ? labelsAr[i] : labelsEn[i],
          fullDate: isAr ? labelsAr[i] : labelsEn[i],
          price: val,
          isLivePoint: isLast,
        };
      });
    } else {
      const years = ['2022', '2023', '2024', '2025', '2026'];
      const curve = [0.76, 0.84, 0.91, 0.95, 1.0];
      points = years.map((yr, i) => {
        const isLast = i === years.length - 1;
        const val = isLast ? anchorPrice : Math.max(1, Math.round(anchorPrice * curve[i]));
        return {
          label: yr,
          fullDate: yr,
          price: val,
          isLivePoint: isLast,
        };
      });
    }

    // If Admin saved a real recent point today, reflect it cleanly on the final node
    if (sortedReal.length > 0 && points.length > 0) {
      points[points.length - 1] = {
        ...points[points.length - 1],
        fullDate: sortedReal[sortedReal.length - 1].date,
        price: sortedReal[sortedReal.length - 1].price,
        isLivePoint: true,
      };
    }
  }

  const prices = points.map((p) => p.price);
  const firstPrice = prices[0] || anchorPrice;
  const currentPrice = prices[prices.length - 1] || anchorPrice;
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const changePct =
    firstPrice > 0 ? Number((((currentPrice - firstPrice) / firstPrice) * 100).toFixed(1)) : 0;

  return {
    points,
    changePct,
    currentPrice,
    minPrice,
    maxPrice,
    isRealHistory: hasEnoughReal,
    dataPointsCount: sortedReal.length,
  };
}

export function getGovDisplayName(govId: string, isAr: boolean): string {
  if (govId === 'all') return isAr ? 'كافة المحافظات' : 'All Governorates';
  const g = getGovernorateById(govId);
  return isAr ? g.nameAr : g.nameEn;
}
