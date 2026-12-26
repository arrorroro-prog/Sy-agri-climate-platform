import {
  CropType,
  MarketOrderRecord,
  MarketPriceCurrency,
  MarketPriceValidity,
  MarketPricingMode,
  MarketQualityGrade,
  MarketRecurringContract,
  ReferencePriceRecord,
} from '../types';
import { BUYER_SEASON_CROPS } from '../data/buyerSeasonsData';
import { CROP_LABELS, getGovernorateById } from '../data/syriaData';
import { formatSypPrice } from '../data/marketCrops';

/** Fallback base rate (>100 tons tier). Use getTieredCommissionRate(totalTons) for order calculations. */
export const PLATFORM_COMMISSION_RATE = 0.02;

/**
 * Automatic tiered ELSO platform commission by order weight in metric tons:
 * - Less than 20 tons: 5%
 * - 20 to 100 tons (inclusive): 3%
 * - More than 100 tons: 2%
 */
export function getTieredCommissionPct(totalTons: number): number {
  const tons = Number.isFinite(totalTons) && totalTons > 0 ? totalTons : 0;
  if (tons > 100) return 2;
  if (tons >= 20) return 3;
  return 5;
}

export function getTieredCommissionRate(totalTons: number): number {
  return getTieredCommissionPct(totalTons) / 100;
}

export function inferCommissionPctFromOrder(order: {
  quantityKg?: number;
  goodsSubtotalUsd?: number;
  commission2PercentUsd?: number;
}): number {
  const goods = Number(order.goodsSubtotalUsd) || 0;
  const comm = Number(order.commission2PercentUsd) || 0;
  if (goods > 0 && comm > 0) {
    const rawPct = (comm / goods) * 100;
    const rounded = Math.round(rawPct * 100) / 100;
    if (Number.isFinite(rounded) && rounded > 0 && rounded <= 100) {
      return Number.isInteger(rounded) ? rounded : Number(rounded.toFixed(1));
    }
  }
  const tons = (Number(order.quantityKg) || 0) / 1000;
  return getTieredCommissionPct(tons);
}

export const ANNUAL_MARKETING_TARGET_TONS = 2000;
/** Field-verified sorting, packing & waxing service fee from Latakia sorting centers */
export const DEFAULT_SORTING_WAXING_SYP_PER_KG = 4;
export const DEFAULT_SORTING_WAXING_SYP_PER_TON = 4000;
/** Field-verified reference price for Abu Surra Extra Grade 1 (new SYP/kg) */
export const CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG = 50;

export const CROP_OPTIONS: CropType[] = ['citrus', 'olives', 'wheat', 'cotton', 'vegetables'];

export const CROP_TO_SEASON_ID: Partial<Record<CropType, string>> = {
  citrus: 'citrus',
  olives: 'olives',
  wheat: 'wheat_barley',
  vegetables: 'greenhouse_veg',
};

export const CROP_FALLBACK_USD_PER_KG: Record<CropType, number> = {
  citrus: 0.34,
  olives: 0.85,
  wheat: 0.32,
  cotton: 1.1,
  vegetables: 0.5,
};

export interface CitrusVarietyGuide {
  id: string;
  labelAr: string;
  labelEn: string;
  peakMonths: number[];
  peakLabelAr: string;
  peakLabelEn: string;
  guidePriceSypKg?: number;
  centersAr: string;
}

export const CITRUS_VARIETY_GUIDE: CitrusVarietyGuide[] = [
  {
    id: 'citrus_abu_surra',
    labelAr: 'برتقال أبو صرة (نخب أول أكسترا)',
    labelEn: 'Abu Surra Orange (Extra Grade 1)',
    peakMonths: [12, 1],
    peakLabelAr: 'الذروة حالياً (كانون الأول – كانون الثاني)',
    peakLabelEn: 'Peak now (Dec – Jan)',
    guidePriceSypKg: 50,
    centersAr: 'البصة/الهنادة والبهلولية (اللاذقية)',
  },
  {
    id: 'citrus_jaffa',
    labelAr: 'برتقال يافاوي (شموطي)',
    labelEn: 'Jaffa (Shamouti) Orange',
    peakMonths: [2],
    peakLabelAr: 'الذروة في شباط (الشهر 2)',
    peakLabelEn: 'Peak in Feb (Month 2)',
    centersAr: 'البصة/الهنادة والبهلولية (اللاذقية)',
  },
  {
    id: 'citrus_valencia',
    labelAr: 'برتقال فلنسيا',
    labelEn: 'Valencia Orange',
    peakMonths: [3],
    peakLabelAr: 'الذروة في آذار (الشهر 3)',
    peakLabelEn: 'Peak in Mar (Month 3)',
    centersAr: 'البصة/الهنادة والبهلولية (اللاذقية)',
  },
  {
    id: 'citrus_clementine',
    labelAr: 'يوسفي (كليمنتين)',
    labelEn: 'Mandarin (Clementine)',
    peakMonths: [11, 12, 1],
    peakLabelAr: 'الذروة في تشرين الثاني – كانون الثاني',
    peakLabelEn: 'Peak Nov – Jan',
    centersAr: 'البصة/الهنادة والبهلولية (اللاذقية)',
  },
  {
    id: 'lemon',
    labelAr: 'ليمون حامض',
    labelEn: 'Lemon',
    peakMonths: [11, 12, 1, 2],
    peakLabelAr: 'الذروة الشتوية (تشرين الثاني – شباط)',
    peakLabelEn: 'Winter peak (Nov – Feb)',
    centersAr: 'البصة/الهنادة والبهلولية (اللاذقية)',
  },
  {
    id: 'citrus_grapefruit',
    labelAr: 'كريفون',
    labelEn: 'Grapefruit',
    peakMonths: [12, 1, 2],
    peakLabelAr: 'الذروة الشتوية (كانون الأول – شباط)',
    peakLabelEn: 'Winter peak (Dec – Feb)',
    centersAr: 'البصة/الهنادة والبهلولية (اللاذقية)',
  },
];

export const CROP_VARIETY_PRESETS: Record<CropType, string[]> = {
  citrus: [
    'برتقال أبو صرة (نخب أول أكسترا)',
    'برتقال يافاوي (شموطي)',
    'برتقال فلنسيا',
    'يوسفي (كليمنتين)',
    'ليمون حامض',
    'كريفون',
  ],
  olives: ['زيتون مائدة', 'زيت زيتون', 'صوراني', 'خضيري', 'دعيبلي', 'زيتي', 'أبو شوكة'],
  wheat: ['قمح قاسي', 'قمح طري', 'شعير علفي'],
  cotton: ['قطن محلوج', 'قطن بذور', 'قطن نخب أول'],
  vegetables: [
    'بندورة بيوت محمية',
    'بطاطا مالحة',
    'خيار محمي',
    'كوسا',
    'باذنجان',
    'فليفلة',
    'ثوم',
    'تفاح (ستاركن / غولدن)',
    'عنب',
    'رمان',
    'تين',
    'فستق حلبي',
  ],
};

export interface PackagingOption {
  value: string;
  ar: string;
  en: string;
  /** Net produce weight inside one crate/box (kg) */
  netWeightKg?: number;
  /** Empty crate/packaging tare weight (kg) */
  tareWeightKg?: number;
}

export const PACKAGING_OPTIONS: PackagingOption[] = [
  {
    value: 'عبوة 5 كغ (فارغ 0.3 كغ)',
    ar: 'عبوة 5 كغ (الوزن الفارغ 0.3 كغ / 300 غ)',
    en: '5 kg Crate (Tare: 0.3 kg / 300 g)',
    netWeightKg: 5,
    tareWeightKg: 0.3,
  },
  {
    value: 'عبوة 9 كغ (فارغ 0.8 كغ)',
    ar: 'عبوة 9 كغ (الوزن الفارغ 0.8 كغ / 800 غ)',
    en: '9 kg Crate (Tare: 0.8 kg / 800 g)',
    netWeightKg: 9,
    tareWeightKg: 0.8,
  },
  {
    value: 'عبوة 12 كغ (فارغ 0.95 كغ)',
    ar: 'عبوة 12 كغ (الوزن الفارغ 0.95 كغ / 950 غ)',
    en: '12 kg Crate (Tare: 0.95 kg / 950 g)',
    netWeightKg: 12,
    tareWeightKg: 0.95,
  },
  { value: 'صناديق بلاستيكية', ar: 'صناديق بلاستيكية (براد/سوق)', en: 'Plastic Crates' },
  { value: 'كرتون تصدير', ar: 'كرتون تصدير مفرّز', en: 'Export Cartons' },
  { value: 'أكياس خيش / نايلون', ar: 'أكياس خيش / نايلون', en: 'Burlap / Mesh Bags' },
  { value: 'صب / دوكما', ar: 'صب / دوكما (للمصانع)', en: 'Bulk / Loose' },
  { value: 'براميل / عبوات معبأة', ar: 'براميل / عبوات معبأة', en: 'Drums / Packed Units' },
];

export function getPackagingOptionMeta(value?: string): PackagingOption | null {
  if (!value) return null;
  return PACKAGING_OPTIONS.find((p) => p.value === value) || null;
}

export const QUALITY_GRADE_META: Record<MarketQualityGrade, { ar: string; en: string }> = {
  grade_1: { ar: 'نخب أول', en: 'Grade 1' },
  grade_2: { ar: 'نخب ثاني', en: 'Grade 2' },
  processing: { ar: 'للتصنيع', en: 'Processing Grade' },
};

export const PRICE_VALIDITY_META: Record<MarketPriceValidity, { ar: string; en: string }> = {
  '24h': { ar: '24 ساعة', en: '24 Hours' },
  '48h': { ar: '48 ساعة', en: '48 Hours' },
  '7d': { ar: 'أسبوع (7 أيام)', en: '1 Week (7 Days)' },
};

export const RECURRING_META: Record<MarketRecurringContract, { ar: string; en: string }> = {
  none: { ar: 'طلب لمرة واحدة', en: 'One-time order' },
  weekly: { ar: 'عقد توريد أسبوعي', en: 'Weekly contract' },
  monthly: { ar: 'عقد توريد شهري', en: 'Monthly contract' },
};

export const PRICING_MODE_META: Record<MarketPricingMode, { ar: string; en: string }> = {
  fixed: { ar: 'سعر محدد في أرض المنتج', en: 'Fixed farm-gate price' },
  range: { ar: 'نطاق سعري مرن (من – إلى)', en: 'Flexible range (Min – Max)' },
  market_day: { ar: 'حسب سعر البورصة يوم التحميل', en: 'Market price on pickup day' },
};

export function normalizeCropOption(raw?: string): CropType {
  if (!raw) return 'citrus';
  const lower = raw.toLowerCase();
  if (lower === 'citrus' || raw.includes('حمضيات')) return 'citrus';
  if (lower === 'olives' || raw.includes('زيتون')) return 'olives';
  if (lower === 'wheat' || lower === 'wheat_barley' || raw.includes('قمح')) return 'wheat';
  if (lower === 'cotton' || raw.includes('قطن')) return 'cotton';
  if (
    lower === 'vegetables' ||
    lower === 'tomatoes_greenhouse' ||
    lower === 'greenhouse_veg' ||
    raw.includes('خضروات') ||
    raw.includes('بندورة') ||
    raw.includes('بطاطا')
  ) {
    return 'vegetables';
  }
  return 'citrus';
}

export function formatUsd(amount: number): string {
  if (!Number.isFinite(amount)) return '$0';
  return Number.isInteger(amount)
    ? `$${amount.toLocaleString('en-US')}`
    : `$${amount.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
}

export function resolveReferenceUnitPrice(
  crop: CropType,
  governorateId: string,
  referencePrices: ReferencePriceRecord[],
  exchangeRateSyp: number,
  variety?: string
): { sypPerKg: number; usdPerKg: number; isLiveRef: boolean } {
  const safeRate =
    Number.isFinite(exchangeRateSyp) && exchangeRateSyp >= 1 ? exchangeRateSyp : 145;
  const varietyId =
    crop === 'citrus' && variety
      ? variety.includes('أبو صرة')
        ? 'citrus_abu_surra'
        : variety.includes('يافاوي') || variety.includes('شموطي')
          ? 'citrus_jaffa'
          : variety.includes('فلنسيا')
            ? 'citrus_valencia'
            : variety.includes('يوسفي') || variety.includes('كليمنتين')
              ? 'citrus_clementine'
              : variety.includes('ليمون')
                ? 'lemon'
                : variety.includes('كريفون')
                  ? 'citrus_grapefruit'
                  : null
      : null;
  const seasonId = varietyId || CROP_TO_SEASON_ID[crop];
  const seasonMeta = seasonId
    ? BUYER_SEASON_CROPS.find((c) => c.id === seasonId) || null
    : null;
  const targetExchangeId = seasonMeta?.exchangeCropId || crop;

  const matchingRows = referencePrices.filter(
    (p) =>
      p.officialPriceSypKg > 0 &&
      (p.crop === targetExchangeId || p.crop === crop)
  );
  const matchedRef =
    (varietyId
      ? matchingRows.find((p) => p.crop === varietyId && p.governorateId === governorateId) ||
        matchingRows.find((p) => p.crop === varietyId)
      : null) ||
    matchingRows.find((p) => p.governorateId === governorateId) ||
    matchingRows[0] ||
    null;

  if (matchedRef) {
    const sypPerKg = Math.round(matchedRef.officialPriceSypKg);
    const usdPerKg = Number((sypPerKg / safeRate).toFixed(4));
    return { sypPerKg, usdPerKg, isLiveRef: true };
  }
  if (typeof seasonMeta?.fallbackPriceSypPerKg === 'number' && seasonMeta.fallbackPriceSypPerKg > 0) {
    const sypPerKg = Math.round(seasonMeta.fallbackPriceSypPerKg);
    const usdPerKg = Number((sypPerKg / safeRate).toFixed(4));
    return { sypPerKg, usdPerKg, isLiveRef: false };
  }
  const usdPerKg =
    seasonMeta?.fallbackPriceUsdPerKg ?? CROP_FALLBACK_USD_PER_KG[crop];
  const sypPerKg = Math.round(usdPerKg * safeRate);
  return { sypPerKg, usdPerKg, isLiveRef: false };
}

export function computeFlexibleOrderFinancials(params: {
  quantityValue: number;
  quantityUnit: 'kg' | 'ton' | 'box';
  pricingMode: MarketPricingMode;
  priceCurrency: MarketPriceCurrency;
  priceInputMin: string;
  priceInputMax: string;
  refSypPerKg: number;
  refUsdPerKg: number;
  exchangeRateSyp: number;
  costPerTonUsd: number;
  isSelfPickup: boolean;
  /** Optional sorting, packing & waxing service fee (default 0 if omitted; 4 SYP/kg for citrus) */
  sortingWaxingSypPerKg?: number;
  /** Optional selected packaging option value to compute crate count, tare & gross weight */
  packagingType?: string;
  /** Optional manual commission percentage override (0-100) for Super Admin */
  manualCommissionPct?: number;
}) {
  const safeRate =
    Number.isFinite(params.exchangeRateSyp) && params.exchangeRateSyp >= 1
      ? params.exchangeRateSyp
      : 145;
  const validQty =
    Number.isFinite(params.quantityValue) && params.quantityValue > 0
      ? params.quantityValue
      : 0;
  const packMeta = getPackagingOptionMeta(params.packagingType);
  const boxNetKg = packMeta?.netWeightKg ?? 20;
  const totalKg =
    params.quantityUnit === 'ton'
      ? validQty * 1000
      : params.quantityUnit === 'box'
        ? validQty * boxNetKg
        : validQty;
  const totalTons = totalKg / 1000;

  const estimatedCrates =
    packMeta?.netWeightKg && totalKg > 0
      ? Math.ceil(totalKg / packMeta.netWeightKg)
      : 0;
  const tareWeightKg =
    packMeta?.tareWeightKg && estimatedCrates > 0
      ? Number((estimatedCrates * packMeta.tareWeightKg).toFixed(2))
      : 0;
  const grossWeightKg = Number((totalKg + tareWeightKg).toFixed(2));

  let minUsdPerKg = params.refUsdPerKg;
  let maxUsdPerKg = params.refUsdPerKg;
  let minSypPerKg = params.refSypPerKg;
  let maxSypPerKg = params.refSypPerKg;

  if (params.pricingMode === 'fixed' || params.pricingMode === 'range') {
    const rawMin = Number(params.priceInputMin);
    const rawMax =
      params.pricingMode === 'range' ? Number(params.priceInputMax) : rawMin;
    const validMin = Number.isFinite(rawMin) && rawMin > 0 ? rawMin : 0;
    const validMax =
      params.pricingMode === 'range' && Number.isFinite(rawMax) && rawMax > 0
        ? Math.max(validMin, rawMax)
        : validMin;

    if (params.priceCurrency === 'USD') {
      minUsdPerKg = validMin > 0 ? validMin : params.refUsdPerKg;
      maxUsdPerKg = validMax > 0 ? validMax : minUsdPerKg;
      minSypPerKg = Math.round(minUsdPerKg * safeRate);
      maxSypPerKg = Math.round(maxUsdPerKg * safeRate);
    } else {
      minSypPerKg = validMin > 0 ? Math.round(validMin) : params.refSypPerKg;
      maxSypPerKg = validMax > 0 ? Math.round(validMax) : minSypPerKg;
      minUsdPerKg = Number((minSypPerKg / safeRate).toFixed(4));
      maxUsdPerKg = Number((maxSypPerKg / safeRate).toFixed(4));
    }
  }

  const effectiveUsdPerKg = (minUsdPerKg + maxUsdPerKg) / 2;
  const effectiveSypPerKg = Math.round((minSypPerKg + maxSypPerKg) / 2);

  const goodsSubtotalUsd = Number((totalKg * effectiveUsdPerKg).toFixed(2));
  const goodsSubtotalSyp = Math.round(totalKg * effectiveSypPerKg);

  const safeSortingSypPerKg =
    typeof params.sortingWaxingSypPerKg === 'number' &&
    Number.isFinite(params.sortingWaxingSypPerKg) &&
    params.sortingWaxingSypPerKg > 0
      ? params.sortingWaxingSypPerKg
      : 0;
  const sortingWaxingCostSyp = Math.round(totalKg * safeSortingSypPerKg);
  const sortingWaxingCostUsd = Number((sortingWaxingCostSyp / safeRate).toFixed(2));

  const unitShipUsd = params.isSelfPickup ? 0 : Math.max(0, params.costPerTonUsd);
  const shippingCostUsd =
    totalTons > 0 && !params.isSelfPickup
      ? Number((totalTons * unitShipUsd).toFixed(2))
      : 0;
  const shippingCostSyp = Math.round(shippingCostUsd * safeRate);

  const autoCommissionPct = getTieredCommissionPct(totalTons);
  const hasValidManualPct =
    typeof params.manualCommissionPct === 'number' &&
    Number.isFinite(params.manualCommissionPct) &&
    params.manualCommissionPct >= 0 &&
    params.manualCommissionPct <= 100;
  const commissionPct = hasValidManualPct
    ? Math.round((params.manualCommissionPct as number) * 100) / 100
    : autoCommissionPct;
  const commissionRate = commissionPct / 100;
  const isManualCommission = hasValidManualPct;

  const commission2PercentUsd = Number(
    (goodsSubtotalUsd * commissionRate).toFixed(2)
  );
  const commission2PercentSyp = Math.round(goodsSubtotalSyp * commissionRate);

  const grandTotalUsd = Number(
    (
      goodsSubtotalUsd +
      sortingWaxingCostUsd +
      shippingCostUsd +
      commission2PercentUsd
    ).toFixed(2)
  );
  const grandTotalSyp =
    goodsSubtotalSyp +
    sortingWaxingCostSyp +
    shippingCostSyp +
    commission2PercentSyp;

  return {
    validQty,
    totalKg,
    totalTons,
    safeRate,
    estimatedCrates,
    tareWeightKg,
    grossWeightKg,
    sortingWaxingSypPerKg: safeSortingSypPerKg,
    sortingWaxingCostSyp,
    sortingWaxingCostUsd,
    minUsdPerKg: Number(minUsdPerKg.toFixed(4)),
    maxUsdPerKg: Number(maxUsdPerKg.toFixed(4)),
    minSypPerKg,
    maxSypPerKg,
    effectiveUsdPerKg: Number(effectiveUsdPerKg.toFixed(4)),
    effectiveSypPerKg,
    unitShipUsd,
    goodsSubtotalUsd,
    goodsSubtotalSyp,
    shippingCostUsd,
    shippingCostSyp,
    commissionPct,
    autoCommissionPct,
    commissionRate,
    isManualCommission,
    commission2PercentUsd,
    commission2PercentSyp,
    grandTotalUsd,
    grandTotalSyp,
  };
}

export function buildOrderWhatsAppSummary(
  order: Partial<MarketOrderRecord> & {
    id?: string;
    buyerName: string;
    crop: string;
    governorateId: string;
    quantityValue: number;
    quantityUnit: 'kg' | 'ton' | 'box';
  }
): string {
  const ref = order.id ? `ORD-${order.id.slice(0, 6).toUpperCase()}` : 'طلب جديد';
  const cropKey = normalizeCropOption(order.crop);
  const cropAr = CROP_LABELS[cropKey]?.ar || order.crop;
  const originAr = getGovernorateById(order.governorateId).nameAr;
  const destAr = order.destinationGovId
    ? getGovernorateById(order.destinationGovId).nameAr
    : 'غير محدد';
  const qtyLabel =
    order.quantityUnit === 'ton'
      ? `${order.quantityValue} طن`
      : order.quantityUnit === 'box'
        ? `${order.quantityValue} صندوق`
        : `${order.quantityValue.toLocaleString('en-US')} كغ`;

  const lines: string[] = [
    `✅ *ملخص طلب توريد — منصة ELSO* (${ref})`,
    `• المشتري: ${order.buyerName}`,
    `• المحصول: ${cropAr}${order.cropVariety ? ` (${order.cropVariety})` : ''}`,
    `• الكمية: ${qtyLabel}`,
    `• المسار: من ${originAr} إلى ${destAr}`,
  ];

  if (order.qualityGrade) {
    lines.push(`• درجة الفرز: ${QUALITY_GRADE_META[order.qualityGrade].ar}`);
  }
  if (order.packagingType) {
    const packMeta = getPackagingOptionMeta(order.packagingType);
    const totalKg = Number(order.quantityKg) || 0;
    if (packMeta?.netWeightKg && packMeta?.tareWeightKg && totalKg > 0) {
      const crates = Math.ceil(totalKg / packMeta.netWeightKg);
      const tareKg = Number((crates * packMeta.tareWeightKg).toFixed(2));
      const grossKg = Number((totalKg + tareKg).toFixed(2));
      lines.push(
        `• التعبئة: ${packMeta.ar} (~${crates} عبوة · وزن فارغ ${tareKg} كغ · قائم ${grossKg} كغ)`
      );
    } else {
      lines.push(`• التعبئة: ${order.packagingType}`);
    }
  }
  if (order.pickupDateTime) {
    lines.push(`• موعد الاستلام: ${order.pickupDateTime.replace('T', ' ')}`);
  }
  if (order.pricingMode) {
    const modeLabel = PRICING_MODE_META[order.pricingMode].ar;
    if (
      order.pricingMode === 'range' &&
      typeof order.targetPriceMinUsd === 'number' &&
      typeof order.targetPriceMaxUsd === 'number'
    ) {
      lines.push(
        `• السعر المستهدف: ${modeLabel} ($${order.targetPriceMinUsd.toFixed(2)} – $${order.targetPriceMaxUsd.toFixed(2)}/كغ)`
      );
    } else if (typeof order.targetPriceMinUsd === 'number') {
      lines.push(
        `• التسعير: ${modeLabel} (${formatUsd(Number(order.targetPriceMinUsd.toFixed(2)))}/كغ)`
      );
    } else {
      lines.push(`• التسعير: ${modeLabel}`);
    }
  }
  if (order.priceValidity) {
    lines.push(`• صلاحية السعر: ${PRICE_VALIDITY_META[order.priceValidity].ar}`);
  }
  if (order.transportChoice === 'self_pickup') {
    lines.push(`• النقل: استلام ذاتي من أرض المنتج ($0)`);
  } else if (order.transportPartnerName) {
    lines.push(`• النقل: شركة معتمدة — ${order.transportPartnerName}`);
  }
  if (order.recurringContract && order.recurringContract !== 'none') {
    lines.push(`• التعاقد الدوري: ${RECURRING_META[order.recurringContract].ar}`);
  }
  if (typeof order.goodsSubtotalUsd === 'number') {
    lines.push(`──────────`);
    lines.push(
      `• قيمة البضاعة: ${formatUsd(order.goodsSubtotalUsd)} (${formatSypPrice(order.goodsSubtotalSyp || 0, true)})`
    );
    lines.push(
      `• أجرة النقل: ${formatUsd(order.shippingCostUsd || 0)} (${formatSypPrice(order.shippingCostSyp || 0, true)})`
    );
    const appliedPct = inferCommissionPctFromOrder(order);
    lines.push(
      `• عمولة منصة ELSO والتنسيق (${appliedPct}%): ${formatUsd(order.commission2PercentUsd || 0)} (${formatSypPrice(order.commission2PercentSyp || 0, true)})`
    );
    lines.push(
      `• *الإجمالي التقديري: ${formatUsd(order.grandTotalUsd || 0)}* (${formatSypPrice(order.grandTotalSyp || 0, true)})`
    );
  }
  if (typeof order.exchangeRateAtOrder === 'number') {
    lines.push(`• سعر الصرف المثبّت لحظة الطلب: 1$ = ${order.exchangeRateAtOrder} ل.س`);
  }
  lines.push(`🛡️ مضمون عبر ميثاق ELSO: فحص وتوثيق بصري قبل التحميل وحماية الدفع.`);
  return lines.join('\n');
}
