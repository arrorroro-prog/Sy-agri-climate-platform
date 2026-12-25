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

export const PLATFORM_COMMISSION_RATE = 0.02;
export const ANNUAL_MARKETING_TARGET_TONS = 2000;

export const CROP_OPTIONS: CropType[] = ['citrus', 'olives', 'wheat', 'cotton', 'vegetables'];

export const CROP_TO_SEASON_ID: Partial<Record<CropType, string>> = {
  citrus: 'citrus',
  olives: 'olives',
  wheat: 'wheat_barley',
  vegetables: 'greenhouse_veg',
};

export const CROP_FALLBACK_USD_PER_KG: Record<CropType, number> = {
  citrus: 0.45,
  olives: 0.85,
  wheat: 0.32,
  cotton: 1.1,
  vegetables: 0.5,
};

export const CROP_VARIETY_PRESETS: Record<CropType, string[]> = {
  citrus: ['يافاوي', 'فالنسيا (صيفي)', 'أبو صرة', 'كلامنتينا', 'ليمون حامض'],
  olives: ['صوراني', 'خضيري', 'دعيبلي', 'زيتي', 'أبو شوكة'],
  wheat: ['قمح قاسي', 'قمح طري', 'شعير علفي'],
  cotton: ['قطن محلوج', 'قطن بذور', 'قطن نخب أول'],
  vegetables: ['بندورة بيوت محمية', 'بطاطا مالحة', 'خيار محمي', 'باذنجان', 'فليفلة'],
};

export const PACKAGING_OPTIONS: Array<{ value: string; ar: string; en: string }> = [
  { value: 'صناديق بلاستيكية', ar: 'صناديق بلاستيكية (براد/سوق)', en: 'Plastic Crates' },
  { value: 'كرتون تصدير', ar: 'كرتون تصدير مفرّز', en: 'Export Cartons' },
  { value: 'أكياس خيش / نايلون', ar: 'أكياس خيش / نايلون', en: 'Burlap / Mesh Bags' },
  { value: 'صب / دوكما', ar: 'صب / دوكما (للمصانع)', en: 'Bulk / Loose' },
  { value: 'براميل / عبوات معبأة', ar: 'براميل / عبوات معبأة', en: 'Drums / Packed Units' },
];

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
  exchangeRateSyp: number
): { sypPerKg: number; usdPerKg: number; isLiveRef: boolean } {
  const safeRate =
    Number.isFinite(exchangeRateSyp) && exchangeRateSyp >= 1 ? exchangeRateSyp : 145;
  const seasonId = CROP_TO_SEASON_ID[crop];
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
    matchingRows.find((p) => p.governorateId === governorateId) ||
    matchingRows[0] ||
    null;

  if (matchedRef) {
    const sypPerKg = Math.round(matchedRef.officialPriceSypKg);
    const usdPerKg = Number((sypPerKg / safeRate).toFixed(4));
    return { sypPerKg, usdPerKg, isLiveRef: true };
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
}) {
  const safeRate =
    Number.isFinite(params.exchangeRateSyp) && params.exchangeRateSyp >= 1
      ? params.exchangeRateSyp
      : 145;
  const validQty =
    Number.isFinite(params.quantityValue) && params.quantityValue > 0
      ? params.quantityValue
      : 0;
  const totalKg =
    params.quantityUnit === 'ton'
      ? validQty * 1000
      : params.quantityUnit === 'box'
        ? validQty * 20
        : validQty;
  const totalTons = totalKg / 1000;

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

  const unitShipUsd = params.isSelfPickup ? 0 : Math.max(0, params.costPerTonUsd);
  const shippingCostUsd =
    totalTons > 0 && !params.isSelfPickup
      ? Number((totalTons * unitShipUsd).toFixed(2))
      : 0;
  const shippingCostSyp = Math.round(shippingCostUsd * safeRate);

  const commission2PercentUsd = Number(
    (goodsSubtotalUsd * PLATFORM_COMMISSION_RATE).toFixed(2)
  );
  const commission2PercentSyp = Math.round(
    goodsSubtotalSyp * PLATFORM_COMMISSION_RATE
  );

  const grandTotalUsd = Number(
    (goodsSubtotalUsd + shippingCostUsd + commission2PercentUsd).toFixed(2)
  );
  const grandTotalSyp =
    goodsSubtotalSyp + shippingCostSyp + commission2PercentSyp;

  return {
    validQty,
    totalKg,
    totalTons,
    safeRate,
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
    lines.push(`• التعبئة: ${order.packagingType}`);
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
    lines.push(
      `• رسوم التشغيل والتنسيق (2%): ${formatUsd(order.commission2PercentUsd || 0)}`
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
