import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  ArrowLeftRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Leaf,
  Loader2,
  Lock,
  MessageCircle,
  Package,
  PhoneCall,
  Receipt,
  Repeat,
  ShieldCheck,
  ShoppingBag,
  Snowflake,
  Sun,
  Truck,
  X,
} from 'lucide-react';
import {
  CropType,
  Language,
  MarketOrderTrack,
  MarketPriceCurrency,
  MarketPriceValidity,
  MarketPricingMode,
  MarketQualityGrade,
  MarketRecurringContract,
  MarketTransportChoice,
  ReferencePriceRecord,
  TransportPartnerOption,
} from '../types';
import { CROP_LABELS, SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import { formatSypPrice } from '../data/marketCrops';
import {
  DEFAULT_SHIPPING_RATES_CSV_URL,
  FALLBACK_SHIPPING_RATES,
  ShippingRateRow,
  fetchShippingRatesCsv,
  matchDefaultShippingRouteId,
} from '../utils/shippingRatesCsv';
import {
  CROP_OPTIONS,
  CROP_VARIETY_PRESETS,
  DEFAULT_SORTING_WAXING_SYP_PER_KG,
  DEFAULT_SORTING_WAXING_SYP_PER_TON,
  PACKAGING_OPTIONS,
  PRICE_VALIDITY_META,
  PRICING_MODE_META,
  QUALITY_GRADE_META,
  RECURRING_META,
  buildOrderWhatsAppSummary,
  computeFlexibleOrderFinancials,
  formatUsd,
  normalizeCropOption,
  resolveReferenceUnitPrice,
} from '../utils/orderPricing';
import { buildWhatsAppUrl } from '../utils/imageCompress';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';

export { PLATFORM_COMMISSION_RATE } from '../utils/orderPricing';

export interface PeakSeasonOrderInitialContext {
  crop?: string;
  governorateId?: string;
  destinationGovId?: string;
  regionName?: string;
  listingId?: string;
  sellerName?: string;
}

interface PeakSeasonOrderModalProps {
  lang: Language;
  isOpen: boolean;
  initialContext?: PeakSeasonOrderInitialContext | null;
  referencePrices?: ReferencePriceRecord[];
  shippingRatesCsvUrl?: string;
  exchangeRateSyp?: number;
  transportPartners?: TransportPartnerOption[];
  canAccessDetailedOrder?: boolean;
  onClose: () => void;
}

export const PeakSeasonOrderModal: React.FC<PeakSeasonOrderModalProps> = ({
  lang,
  isOpen,
  initialContext,
  referencePrices = [],
  shippingRatesCsvUrl = DEFAULT_SHIPPING_RATES_CSV_URL,
  exchangeRateSyp = 145,
  transportPartners = [],
  canAccessDetailedOrder = false,
  onClose,
}) => {
  const isAr = lang === 'ar';
  const safeExchangeRate =
    Number.isFinite(exchangeRateSyp) && exchangeRateSyp >= 1 ? exchangeRateSyp : 145;

  // Dual-Track Selector (unauthorized visitors are locked to quick_direct)
  const [orderTrack, setOrderTrack] = useState<Exclude<MarketOrderTrack, 'admin_quick'>>(
    canAccessDetailedOrder ? 'self_service' : 'quick_direct'
  );
  const activeTrack: Exclude<MarketOrderTrack, 'admin_quick'> = canAccessDetailedOrder
    ? orderTrack
    : 'quick_direct';

  // Track 1: Core Goods & Quantity
  const [crop, setCrop] = useState<CropType>(() => normalizeCropOption(initialContext?.crop));
  const [cropVariety, setCropVariety] = useState<string>('');
  const [quantityValue, setQuantityValue] = useState<string>('5');
  const [quantityUnit, setQuantityUnit] = useState<'ton' | 'kg'>('ton');

  // Flexible Currency-Resilient Pricing Cell
  const [priceCurrency, setPriceCurrency] = useState<MarketPriceCurrency>('USD');
  const [pricingMode, setPricingMode] = useState<MarketPricingMode>('market_day');
  const [priceInputMin, setPriceInputMin] = useState<string>('');
  const [priceInputMax, setPriceInputMax] = useState<string>('');
  const [priceValidity, setPriceValidity] = useState<MarketPriceValidity>('48h');

  // Specs & Schedule
  const [qualityGrade, setQualityGrade] = useState<MarketQualityGrade>('grade_1');
  const [packagingType, setPackagingType] = useState<string>(PACKAGING_OPTIONS[0].value);
  const [includeSortingWaxing, setIncludeSortingWaxing] = useState<boolean>(true);
  const [pickupDateTime, setPickupDateTime] = useState<string>('');

  // Shipping & Recurring Contract
  const [governorateId, setGovernorateId] = useState<string>('latakia');
  const [destinationGovId, setDestinationGovId] = useState<string>('damascus');
  const [transportChoice, setTransportChoice] = useState<MarketTransportChoice>('elso_assigned');
  const [selectedTransportId, setSelectedTransportId] = useState<string>('');
  const [recurringEnabled, setRecurringEnabled] = useState<boolean>(false);
  const [recurringPeriod, setRecurringPeriod] = useState<'weekly' | 'monthly'>('weekly');

  // Buyer Contact (shared between both tracks)
  const [buyerName, setBuyerName] = useState<string>('');
  const [buyerPhone, setBuyerPhone] = useState<string>('');

  // Quick Direct Track Crop & Approx Quantity
  const [quickCrop, setQuickCrop] = useState<CropType>('citrus');
  const [quickQtyValue, setQuickQtyValue] = useState<string>('5');
  const [quickQtyUnit, setQuickQtyUnit] = useState<'ton' | 'kg'>('ton');

  // Shipping Rates CSV
  const [shippingRates, setShippingRates] = useState<ShippingRateRow[]>(
    FALLBACK_SHIPPING_RATES
  );
  const [ratesSource, setRatesSource] = useState<'live' | 'fallback'>('fallback');

  // Submit & Confirmation State
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [summaryCopied, setSummaryCopied] = useState<boolean>(false);
  const [confirmation, setConfirmation] = useState<{
    orderRef: string;
    track: 'self_service' | 'quick_direct';
    cropLabel: string;
    originLabel: string;
    destLabel: string;
    qtyLabel: string;
    buyerName: string;
    buyerPhone: string;
    grandTotalUsd: number;
    grandTotalSyp: number;
    rateSnapshot: number;
    whatsappSummary: string;
  } | null>(null);

  // Top 3 approved transport partners (STRICT PRIVACY: NO phone numbers exposed!)
  const approvedTopTransports = useMemo(() => {
    const matchedFirst = [...transportPartners].sort((a, b) => {
      const aScore =
        a.governorateId === governorateId
          ? 0
          : a.coverageScope === 'national'
            ? 1
            : 2;
      const bScore =
        b.governorateId === governorateId
          ? 0
          : b.coverageScope === 'national'
            ? 1
            : 2;
      return aScore - bScore;
    });
    return matchedFirst.slice(0, 3);
  }, [transportPartners, governorateId]);

  useEffect(() => {
    if (!isOpen) return;
    const nextCrop = normalizeCropOption(initialContext?.crop);
    setCrop(nextCrop);
    setQuickCrop(nextCrop);
    setCropVariety('');
    const nextOrigin =
      initialContext?.governorateId &&
      SYRIA_GOVERNORATES.some((g) => g.id === initialContext.governorateId)
        ? initialContext.governorateId
        : 'latakia';
    setGovernorateId(nextOrigin);
    setDestinationGovId(
      initialContext?.destinationGovId &&
        SYRIA_GOVERNORATES.some((g) => g.id === initialContext.destinationGovId)
        ? initialContext.destinationGovId
        : nextOrigin === 'damascus'
          ? 'aleppo'
          : 'damascus'
    );
    setQuantityValue('5');
    setQuantityUnit('ton');
    setQuickQtyValue('5');
    setQuickQtyUnit('ton');
    setOrderTrack(canAccessDetailedOrder ? 'self_service' : 'quick_direct');
    setPricingMode('market_day');
    setPriceCurrency('USD');
    setPriceInputMin('');
    setPriceInputMax('');
    setPriceValidity('48h');
    setQualityGrade('grade_1');
    setPackagingType(PACKAGING_OPTIONS[0].value);
    setPickupDateTime('');
    setRecurringEnabled(false);
    setRecurringPeriod('weekly');
    setTransportChoice('elso_assigned');
    setSelectedTransportId('');
    setErrorMsg('');
    setSummaryCopied(false);
    setConfirmation(null);
  }, [isOpen, initialContext, canAccessDetailedOrder]);

  useEffect(() => {
    if (!isOpen || !canAccessDetailedOrder) return;
    let cancelled = false;
    void fetchShippingRatesCsv(shippingRatesCsvUrl).then((res) => {
      if (cancelled) return;
      setShippingRates(res.rows);
      setRatesSource(res.source);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, shippingRatesCsvUrl, canAccessDetailedOrder]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Resolve reference price per kg from live Firestore referencePrices or field-verified fallback (50 SYP/kg citrus)
  const resolvedRefPrice = useMemo(
    () =>
      resolveReferenceUnitPrice(
        crop,
        governorateId,
        referencePrices,
        safeExchangeRate,
        cropVariety
      ),
    [crop, governorateId, referencePrices, safeExchangeRate, cropVariety]
  );

  // Pre-seed editable inputs when switching into fixed/range mode
  const handleSelectPricingMode = (mode: MarketPricingMode) => {
    setPricingMode(mode);
    if (mode !== 'market_day' && !priceInputMin) {
      if (priceCurrency === 'USD') {
        setPriceInputMin(resolvedRefPrice.usdPerKg.toFixed(2));
        setPriceInputMax((resolvedRefPrice.usdPerKg * 1.1).toFixed(2));
      } else {
        setPriceInputMin(String(resolvedRefPrice.sypPerKg));
        setPriceInputMax(String(Math.round(resolvedRefPrice.sypPerKg * 1.1)));
      }
    }
  };

  // Seamless USD <-> SYP conversion using live admin exchangeRateSyp
  const handleToggleCurrency = (nextCurrency: MarketPriceCurrency) => {
    if (nextCurrency === priceCurrency) return;
    const convertStr = (val: string): string => {
      const num = Number(val);
      if (!Number.isFinite(num) || num <= 0) return '';
      if (nextCurrency === 'SYP') {
        return String(Math.round(num * safeExchangeRate));
      }
      return (num / safeExchangeRate).toFixed(2);
    };
    setPriceInputMin((prev) => convertStr(prev));
    setPriceInputMax((prev) => convertStr(prev));
    setPriceCurrency(nextCurrency);
  };

  const matchedRoute = useMemo(() => {
    const routeId = matchDefaultShippingRouteId(shippingRates, destinationGovId);
    return shippingRates.find((r) => r.routeId === routeId) || shippingRates[0] || null;
  }, [shippingRates, destinationGovId]);

  const estimate = useMemo(
    () =>
      computeFlexibleOrderFinancials({
        quantityValue: Number(quantityValue),
        quantityUnit,
        pricingMode,
        priceCurrency,
        priceInputMin,
        priceInputMax,
        refSypPerKg: resolvedRefPrice.sypPerKg,
        refUsdPerKg: resolvedRefPrice.usdPerKg,
        exchangeRateSyp: safeExchangeRate,
        costPerTonUsd: matchedRoute?.costPerTonAvgUsd ?? 35,
        isSelfPickup: transportChoice === 'self_pickup',
        sortingWaxingSypPerKg: includeSortingWaxing ? DEFAULT_SORTING_WAXING_SYP_PER_KG : 0,
        packagingType,
      }),
    [
      quantityValue,
      quantityUnit,
      pricingMode,
      priceCurrency,
      priceInputMin,
      priceInputMax,
      resolvedRefPrice,
      safeExchangeRate,
      matchedRoute,
      transportChoice,
      includeSortingWaxing,
      packagingType,
    ]
  );

  if (!isOpen) return null;

  const selectedTransportPartner =
    transportChoice === 'partner'
      ? approvedTopTransports.find((p) => p.id === selectedTransportId) || null
      : null;

  const handleSubmitQuickDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = sanitizeText(buyerName, 120);
    const cleanPhone = sanitizeText(buyerPhone, 32);

    if (cleanName.length < 2) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال الاسم الكامل أو اسم الجهة (حرفان على الأقل).'
          : 'Please enter your name (at least 2 characters).'
      );
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 6) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال رقم هاتف / واتساب صحيح ليتواصل معك مكتب التوريد.'
          : 'Please enter a valid phone/WhatsApp number.'
      );
      return;
    }

    const originGov = getGovernorateById(governorateId);
    const parsedQuickQty = Number(quickQtyValue);
    const validQuickQty =
      Number.isFinite(parsedQuickQty) && parsedQuickQty > 0 && parsedQuickQty <= 1000000
        ? Number(parsedQuickQty.toFixed(2))
        : 0;
    if (validQuickQty <= 0) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال الكمية التقريبية المطلوبة (أكبر من صفر).'
          : 'Please enter an approximate quantity greater than zero.'
      );
      return;
    }
    const quickQtyKg = Number(
      (quickQtyUnit === 'ton' ? validQuickQty * 1000 : validQuickQty).toFixed(2)
    );
    const quickQtyLabel = `${validQuickQty} ${
      quickQtyUnit === 'ton' ? (isAr ? 'طن' : 'Tons') : isAr ? 'كغ' : 'kg'
    }`;

    const refForQuick = resolveReferenceUnitPrice(
      quickCrop,
      originGov.id,
      referencePrices,
      safeExchangeRate
    );
    const cropMeta = CROP_LABELS[quickCrop];
    const cleanRegion = sanitizeText(initialContext?.regionName || '', 80);

    setSubmitting(true);
    try {
      const docRef = await addDoc(collection(db, 'marketOrders'), {
        listingId: sanitizeText(initialContext?.listingId || 'quick_direct_desk', 128),
        sellerName: 'مكتب التوريد المباشر — ELSO',
        sellerPhone: '',
        crop: quickCrop,
        governorateId: originGov.id,
        regionName: cleanRegion,
        buyerName: cleanName,
        buyerPhone: cleanPhone,
        quantityValue: validQuickQty,
        quantityUnit: quickQtyUnit,
        quantityKg: quickQtyKg,
        unitPriceSypKg: refForQuick.sypPerKg,
        estimatedTotalSyp: 0,
        orderTrack: 'quick_direct',
        exchangeRateAtOrder: safeExchangeRate,
        notes: sanitizeText(
          `طلب تواصل مباشر سريع مع مكتب التوريد · المحصول: ${cropMeta.ar} · الكمية التقريبية: ${validQuickQty} ${quickQtyUnit === 'ton' ? 'طن' : 'كغ'}`,
          300
        ),
        status: 'new',
        createdAt: serverTimestamp(),
      });

      setConfirmation({
        orderRef: `ORD-${docRef.id.slice(0, 6).toUpperCase()}`,
        track: 'quick_direct',
        cropLabel: isAr ? cropMeta.ar : cropMeta.en,
        originLabel: isAr ? originGov.nameAr : originGov.nameEn,
        destLabel: '',
        qtyLabel: quickQtyLabel,
        buyerName: cleanName,
        buyerPhone: cleanPhone,
        grandTotalUsd: 0,
        grandTotalSyp: 0,
        rateSnapshot: safeExchangeRate,
        whatsappSummary: '',
      });
      setBuyerName('');
      setBuyerPhone('');
    } catch (error) {
      setErrorMsg(
        isAr
          ? 'تعذّر إرسال طلب التواصل حالياً. يرجى المحاولة مجدداً.'
          : 'Could not submit your request right now. Please try again.'
      );
      try {
        handleFirestoreError(error, OperationType.CREATE, 'marketOrders');
      } catch {
        // Inline feedback shown above
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitSelfService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAccessDetailedOrder) return;
    setErrorMsg('');

    const cleanBuyerName = sanitizeText(buyerName, 120);
    const cleanBuyerPhone = sanitizeText(buyerPhone, 32);
    const cleanVariety = sanitizeText(cropVariety, 80);
    const cleanPackaging = sanitizeText(packagingType, 80);
    const cleanPickup = sanitizeText(pickupDateTime, 40);

    if (estimate.validQty <= 0 || estimate.validQty > 1000000) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال كمية صالحة أكبر من صفر.'
          : 'Please enter a valid quantity greater than zero.'
      );
      return;
    }
    if (pricingMode === 'range') {
      const pMin = Number(priceInputMin);
      const pMax = Number(priceInputMax);
      if (!Number.isFinite(pMin) || pMin <= 0 || !Number.isFinite(pMax) || pMax < pMin) {
        setErrorMsg(
          isAr
            ? 'يرجى إدخال نطاق سعري صحيح (الحد الأقصى ≥ الحد الأدنى).'
            : 'Enter a valid price range (max ≥ min).'
        );
        return;
      }
    }
    if (pricingMode === 'fixed') {
      const pVal = Number(priceInputMin);
      if (!Number.isFinite(pVal) || pVal <= 0) {
        setErrorMsg(
          isAr
            ? 'يرجى إدخال السعر المستهدف لكل كغ.'
            : 'Enter your target price per kg.'
        );
        return;
      }
    }
    if (cleanBuyerName.length < 2) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال اسم المشتري أو الشركة (حرفان على الأقل).'
          : 'Please enter buyer name (at least 2 characters).'
      );
      return;
    }
    if (cleanBuyerPhone.replace(/\D/g, '').length < 6) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال رقم هاتف / واتساب صحيح لتأكيد الطلب.'
          : 'Please enter a valid phone/WhatsApp number.'
      );
      return;
    }

    const originGov = getGovernorateById(governorateId);
    const destGov = getGovernorateById(destinationGovId);
    const cropMeta = CROP_LABELS[crop];
    const cleanRegion = sanitizeText(initialContext?.regionName || '', 80);
    const cleanListingId = sanitizeText(initialContext?.listingId || 'self_service_b2b', 128);
    // Keep farmer & transport phone numbers strictly hidden until admin review
    const safeSellerName = sanitizeText(
      initialContext?.sellerName || 'مزارع معتمد (تنسيق الإدارة)',
      120
    );
    const recurringVal: MarketRecurringContract = recurringEnabled
      ? recurringPeriod
      : 'none';
    const notesText = sanitizeText(
      [
        `طلب ذاتي (${originGov.nameAr} ← ${destGov.nameAr})`,
        cleanVariety ? `الصنف: ${cleanVariety}` : '',
        `الفرز: ${QUALITY_GRADE_META[qualityGrade].ar}`,
        estimate.sortingWaxingCostSyp > 0
          ? `فرز وتشميع: ${DEFAULT_SORTING_WAXING_SYP_PER_KG} ل.س/كغ (${formatSypPrice(estimate.sortingWaxingCostSyp, true)})`
          : '',
        estimate.estimatedCrates > 0
          ? `${estimate.estimatedCrates} عبوة · فارغ ${estimate.tareWeightKg} كغ`
          : '',
        `النقل: ${
          transportChoice === 'self_pickup'
            ? 'استلام ذاتي'
            : selectedTransportPartner?.displayName || 'تنسيق ELSO'
        }`,
        `عمولة المنصة: ${estimate.commissionPct}%`,
        recurringVal !== 'none' ? RECURRING_META[recurringVal].ar : '',
      ]
        .filter(Boolean)
        .join(' · '),
      300
    );

    const orderPayload = {
      listingId: cleanListingId,
      sellerName: safeSellerName,
      sellerPhone: '',
      crop,
      governorateId: originGov.id,
      destinationGovId: destGov.id,
      shippingRouteId:
        transportChoice === 'self_pickup' ? 'SELF_PICKUP' : matchedRoute?.routeId || '',
      regionName: cleanRegion,
      buyerName: cleanBuyerName,
      buyerPhone: cleanBuyerPhone,
      quantityValue: Number(estimate.validQty.toFixed(2)),
      quantityUnit,
      quantityKg: Number(estimate.totalKg.toFixed(2)),
      unitPriceSypKg: estimate.effectiveSypPerKg,
      estimatedTotalSyp: estimate.grandTotalSyp,
      goodsSubtotalUsd: estimate.goodsSubtotalUsd,
      goodsSubtotalSyp: estimate.goodsSubtotalSyp,
      shippingCostUsd: estimate.shippingCostUsd,
      shippingCostSyp: estimate.shippingCostSyp,
      commission2PercentUsd: estimate.commission2PercentUsd,
      commission2PercentSyp: estimate.commission2PercentSyp,
      grandTotalUsd: estimate.grandTotalUsd,
      grandTotalSyp: estimate.grandTotalSyp,
      orderTrack: 'self_service' as const,
      cropVariety: cleanVariety,
      pricingMode,
      priceCurrency,
      targetPriceMinUsd: estimate.minUsdPerKg,
      targetPriceMaxUsd: estimate.maxUsdPerKg,
      targetPriceMinSyp: estimate.minSypPerKg,
      targetPriceMaxSyp: estimate.maxSypPerKg,
      priceValidity,
      exchangeRateAtOrder: estimate.safeRate,
      qualityGrade,
      packagingType: cleanPackaging,
      pickupDateTime: cleanPickup,
      transportChoice,
      transportPartnerId: selectedTransportPartner?.id || '',
      transportPartnerName: selectedTransportPartner
        ? sanitizeText(selectedTransportPartner.displayName, 120)
        : transportChoice === 'self_pickup'
          ? 'استلام ذاتي'
          : 'تنسيق شركة نقل معتمدة (ELSO)',
      recurringContract: recurringVal,
      notes: notesText,
      status: 'new' as const,
    };

    setSubmitting(true);
    try {
      const docRef = await addDoc(collection(db, 'marketOrders'), {
        ...orderPayload,
        createdAt: serverTimestamp(),
      });

      const waSummary = buildOrderWhatsAppSummary({
        ...orderPayload,
        id: docRef.id,
      });

      setConfirmation({
        orderRef: `ORD-${docRef.id.slice(0, 6).toUpperCase()}`,
        track: 'self_service',
        cropLabel: cleanVariety
          ? `${isAr ? cropMeta.ar : cropMeta.en} (${cleanVariety})`
          : isAr
            ? cropMeta.ar
            : cropMeta.en,
        originLabel: cleanRegion
          ? `${isAr ? originGov.nameAr : originGov.nameEn} (${cleanRegion})`
          : isAr
            ? originGov.nameAr
            : originGov.nameEn,
        destLabel: isAr ? destGov.nameAr : destGov.nameEn,
        qtyLabel: `${Number(estimate.validQty.toFixed(2))} ${
          quantityUnit === 'ton' ? (isAr ? 'طن' : 'Tons') : isAr ? 'كغ' : 'kg'
        }`,
        buyerName: cleanBuyerName,
        buyerPhone: cleanBuyerPhone,
        grandTotalUsd: estimate.grandTotalUsd,
        grandTotalSyp: estimate.grandTotalSyp,
        rateSnapshot: estimate.safeRate,
        whatsappSummary: waSummary,
      });
      setBuyerName('');
      setBuyerPhone('');
    } catch (error) {
      setErrorMsg(
        isAr
          ? 'تعذّر حفظ الطلب حالياً. يرجى المحاولة مرة أخرى.'
          : 'Could not save your request right now. Please try again.'
      );
      try {
        handleFirestoreError(error, OperationType.CREATE, 'marketOrders');
      } catch {
        // Inline error shown
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="peak-season-order-modal-title"
      className="fixed inset-0 z-[115] bg-[#031B10]/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl bg-[#052E1C] border border-emerald-400/35 shadow-2xl overflow-hidden text-[#FBF9F5] my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#042316] border-b border-emerald-400/25 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] font-bold text-amber-300 inline-flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              <span>
                {canAccessDetailedOrder
                  ? isAr
                    ? `بوابة طلبات المستهلكين والتجار · سعر الصرف المعتمد 1$ = ${safeExchangeRate} ل.س`
                    : `Buyer & Trader Order Gate · Active FX $1 = ${safeExchangeRate} SYP`
                  : isAr
                    ? 'مكتب التوريد المباشر — ELSO'
                    : 'ELSO Direct Supply Desk'}
              </span>
            </p>
            <h2
              id="peak-season-order-modal-title"
              className="text-lg sm:text-xl font-extrabold text-white"
            >
              {isAr ? 'مواسم الذروة وطلب الكميات' : 'Peak Seasons & Quantity Orders'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[84vh] overflow-y-auto">
          {/* Peak Seasons Quick Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="rounded-xl bg-[#0B3B24]/75 border border-sky-400/25 px-3 py-2 flex items-center gap-2">
              <Snowflake className="w-4 h-4 text-sky-300 shrink-0" />
              <div className="text-[11px] leading-tight">
                <span className="font-extrabold text-sky-300">{isAr ? 'الشتاء: ' : 'Winter: '}</span>
                <span className="text-white/90">{isAr ? 'حمضيات الساحل' : 'Coastal Citrus'}</span>
              </div>
            </div>
            <div className="rounded-xl bg-[#0B3B24]/75 border border-emerald-400/25 px-3 py-2 flex items-center gap-2">
              <Leaf className="w-4 h-4 text-emerald-300 shrink-0" />
              <div className="text-[11px] leading-tight">
                <span className="font-extrabold text-emerald-300">{isAr ? 'الربيع: ' : 'Spring: '}</span>
                <span className="text-white/90">{isAr ? 'خضروات حوران والغوطة' : 'Hauran & Ghouta Veg'}</span>
              </div>
            </div>
            <div className="rounded-xl bg-[#0B3B24]/75 border border-amber-400/25 px-3 py-2 flex items-center gap-2">
              <Sun className="w-4 h-4 text-amber-300 shrink-0" />
              <div className="text-[11px] leading-tight">
                <span className="font-extrabold text-amber-300">{isAr ? 'صيف/خريف: ' : 'Sum/Aut: '}</span>
                <span className="text-white/90">{isAr ? 'قطن وقمح الجزيرة وزيتون الشمال' : 'Cotton, Wheat & Olives'}</span>
              </div>
            </div>
          </div>

          {confirmation ? (
            <div className="rounded-2xl bg-[#0B3B24] border border-emerald-400/40 p-6 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-400/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-extrabold text-white">
                  {confirmation.track === 'quick_direct'
                    ? isAr
                      ? 'تم استلام طلب التواصل المباشر بنجاح!'
                      : 'Direct Callback Request Received!'
                    : isAr
                      ? 'تم حفظ طلبك بلقطة مالية موثّقة!'
                      : 'Order Saved with Historical Price Snapshot!'}
                </h3>
                <p className="text-xs sm:text-sm text-emerald-100/85 leading-relaxed">
                  {confirmation.track === 'quick_direct'
                    ? isAr
                      ? `شكراً ${confirmation.buyerName}، سيتواصل معك مكتب التوريد في ELSO قريباً لترتيب توريد (${confirmation.cropLabel}).`
                      : `Thank you ${confirmation.buyerName}, ELSO supply desk will contact you shortly regarding (${confirmation.cropLabel}).`
                    : isAr
                      ? `شكراً ${confirmation.buyerName}، تم تسجيل طلب (${confirmation.qtyLabel} — ${confirmation.cropLabel}) من ${confirmation.originLabel} إلى ${confirmation.destLabel} مع تثبيت سعر الصرف لحظة الإنشاء (1$ = ${confirmation.rateSnapshot} ل.س).`
                      : `Thank you ${confirmation.buyerName}, your order (${confirmation.qtyLabel} — ${confirmation.cropLabel}) has been saved with locked FX rate ($1 = ${confirmation.rateSnapshot} SYP).`}
                </p>
              </div>
              <div className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#042316] border border-emerald-400/35 text-xs font-mono-tabular font-extrabold">
                <span dir="ltr" className="text-amber-300">{confirmation.orderRef}</span>
                {confirmation.grandTotalUsd > 0 && (
                  <>
                    <span className="text-white/40">|</span>
                    <span className="text-emerald-300">{formatUsd(confirmation.grandTotalUsd)}</span>
                    <span className="text-white/75">({formatSypPrice(confirmation.grandTotalSyp, isAr)})</span>
                  </>
                )}
              </div>
              <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-200/80">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isAr
                    ? 'أرقام هواتف المزارعين وشركات النقل محمية ولا تظهر إلا بعد المراجعة الإدارية.'
                    : 'Farmer & transport partner phones remain strictly hidden until admin coordination.'}
                </span>
              </div>
              {confirmation.track === 'self_service' && confirmation.whatsappSummary && (
                <div className="text-start rounded-xl bg-[#042316] border border-emerald-400/35 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-emerald-300">
                      {isAr ? 'ملخص واتساب جاهز للنسخ والإرسال' : 'Ready-to-Copy WhatsApp Summary'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard
                            .writeText(confirmation.whatsappSummary)
                            .then(() => {
                              setSummaryCopied(true);
                              window.setTimeout(() => setSummaryCopied(false), 2200);
                            })
                            .catch(() => undefined);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#052E1C] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {summaryCopied ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {summaryCopied
                            ? isAr
                              ? 'تم النسخ'
                              : 'Copied'
                            : isAr
                              ? 'نسخ الملخص'
                              : 'Copy Summary'}
                        </span>
                      </button>
                      {(() => {
                        const waUrl = confirmation.buyerPhone
                          ? buildWhatsAppUrl(confirmation.buyerPhone, confirmation.whatsappSummary)
                          : null;
                        if (!waUrl) return null;
                        return (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5 text-emerald-300" />
                            <span>{isAr ? 'إرسال واتساب' : 'Send WhatsApp'}</span>
                          </a>
                        );
                      })()}
                    </div>
                  </div>
                  <pre
                    dir={isAr ? 'rtl' : 'ltr'}
                    className="text-[11px] leading-relaxed text-white/90 whitespace-pre-wrap font-sans bg-black/25 rounded-lg p-2.5 border border-white/10 max-h-44 overflow-y-auto"
                  >
                    {confirmation.whatsappSummary}
                  </pre>
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#052E1C] text-sm font-extrabold transition-colors cursor-pointer"
              >
                {isAr ? 'حسناً، إغلاق النافذة' : 'Done'}
              </button>
            </div>
          ) : (
            <>
              {/* Dual-Track Switcher: strictly visible only to Super Admin & approved buyers */}
              {canAccessDetailedOrder && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[#042316] border border-emerald-400/25">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderTrack('self_service');
                      setErrorMsg('');
                    }}
                    className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      activeTrack === 'self_service'
                        ? 'bg-emerald-400 text-[#052E1C] shadow-sm'
                        : 'text-white/80 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Receipt className="w-4 h-4 shrink-0" />
                    <span>
                      {isAr
                        ? 'المسار 1: الطلب الإلكتروني الذاتي (شركات/مشترون)'
                        : 'Track 1: Self-Service B2B Order'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderTrack('quick_direct');
                      setErrorMsg('');
                    }}
                    className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      activeTrack === 'quick_direct'
                        ? 'bg-amber-400 text-[#052E1C] shadow-sm'
                        : 'text-white/80 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <PhoneCall className="w-4 h-4 shrink-0" />
                    <span>
                      {isAr
                        ? 'المسار 2: طلب تواصل مباشر مع مكتب التوريد'
                        : 'Track 2: Quick Direct Supply Callback'}
                    </span>
                  </button>
                </div>
              )}

              {!canAccessDetailedOrder || activeTrack === 'quick_direct' ? (
                /* SIMPLIFIED DIRECT SUPPLY DESK CALLBACK (4 FIELDS: NAME, PHONE, CROP, APPROX QTY) */
                <form
                  onSubmit={(e) => void handleSubmitQuickDirect(e)}
                  className="rounded-2xl bg-[#042316] border border-amber-400/35 p-5 space-y-4"
                >
                  <div className="space-y-1">
                    <h3 className="text-sm sm:text-base font-extrabold text-amber-300 flex items-center gap-2">
                      <PhoneCall className="w-4 h-4 shrink-0" />
                      <span>
                        {isAr
                          ? 'طلب تواصل مباشر مع مكتب التوريد'
                          : 'Direct Contact Request — Supply Desk'}
                      </span>
                    </h3>
                    <p className="text-xs text-white/75 leading-relaxed">
                      {isAr
                        ? 'أدخل بياناتك الأساسية وسيتواصل معك فريق ELSO مباشرة لتنسيق السعر والشحن والتسليم مع حماية خصوصية المزارعين وشركات النقل.'
                        : 'Share your basic request details and our supply desk will contact you privately to coordinate pricing and transport.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="qd-name" className="block text-xs font-bold text-emerald-100 mb-1.5">
                        {isAr ? 'الاسم *' : 'Name *'}
                      </label>
                      <input
                        id="qd-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={120}
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder={isAr ? 'الاسم أو اسم الشركة' : 'Your name / company'}
                        className="w-full h-11 px-3 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-amber-300"
                      />
                    </div>
                    <div>
                      <label htmlFor="qd-phone" className="block text-xs font-bold text-emerald-100 mb-1.5">
                        {isAr ? 'رقم الهاتف / واتساب *' : 'Phone / WhatsApp *'}
                      </label>
                      <input
                        id="qd-phone"
                        type="tel"
                        dir="ltr"
                        required
                        maxLength={32}
                        value={buyerPhone}
                        onChange={(e) => setBuyerPhone(e.target.value)}
                        placeholder="+963 9XX XXX XXX"
                        className="w-full h-11 px-3 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-sm font-mono-tabular text-white placeholder:text-white/45 text-start focus:outline-none focus:border-amber-300"
                      />
                    </div>
                    <div>
                      <label htmlFor="qd-crop" className="block text-xs font-bold text-emerald-100 mb-1.5">
                        {isAr ? 'المحصول المطلوب *' : 'Requested Crop *'}
                      </label>
                      <select
                        id="qd-crop"
                        value={quickCrop}
                        onChange={(e) => setQuickCrop(e.target.value as CropType)}
                        className="w-full h-11 px-3 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-sm font-semibold text-white focus:outline-none focus:border-amber-300"
                      >
                        {CROP_OPTIONS.map((c) => (
                          <option key={c} value={c} className="bg-[#052E1C]">
                            {isAr ? CROP_LABELS[c].ar : CROP_LABELS[c].en}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="qd-qty" className="block text-xs font-bold text-emerald-100 mb-1.5">
                        {isAr ? 'الكمية التقريبية *' : 'Approximate Quantity *'}
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          id="qd-qty"
                          type="number"
                          required
                          min="0.1"
                          max="1000000"
                          step="any"
                          value={quickQtyValue}
                          onChange={(e) => setQuickQtyValue(e.target.value)}
                          placeholder={isAr ? 'مثال: 5' : 'e.g. 5'}
                          className="w-full h-11 px-3 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-sm font-mono-tabular font-bold text-white placeholder:text-white/45 focus:outline-none focus:border-amber-300"
                        />
                        <select
                          aria-label={isAr ? 'وحدة الكمية' : 'Quantity unit'}
                          value={quickQtyUnit}
                          onChange={(e) => setQuickQtyUnit(e.target.value as 'ton' | 'kg')}
                          className="h-11 px-2.5 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-xs font-bold text-white shrink-0"
                        >
                          <option value="ton" className="bg-[#052E1C]">{isAr ? 'طن' : 'Ton'}</option>
                          <option value="kg" className="bg-[#052E1C]">{isAr ? 'كغ' : 'kg'}</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Guarantee & Shipping Liability Notice */}
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/35 p-3 space-y-1">
                    <div className="text-[11px] font-extrabold text-emerald-300 inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isAr ? 'ميثاق الضمان ومسؤولية الشحن' : 'Guarantee & Shipping Liability'}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-50/90 leading-relaxed">
                      {isAr
                        ? 'أجور الشحن تُحتسب على المشتري ($0 عند الاستلام الذاتي)، وتقتصر مسؤولية المنصة على التنسيق مع شركات النقل المعتمدة وتوثيق البضاعة عند التحميل، بينما تتحمل شركة النقل الناقلة مسؤولية سلامة الشحنة أثناء الطريق.'
                        : 'Shipping fees are borne by the buyer ($0 for self-pickup). The platform’s responsibility is limited to coordinating with approved carriers and documenting goods at loading, while the carrier bears responsibility for cargo safety during transit.'}
                    </p>
                  </div>

                  {errorMsg && (
                    <p
                      role="alert"
                      className="text-xs font-bold text-amber-100 bg-red-900/50 border border-red-400/50 rounded-xl p-2.5"
                    >
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <PhoneCall className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {submitting
                        ? isAr
                          ? 'جارٍ إرسال الطلب...'
                          : 'Sending...'
                        : isAr
                          ? 'إرسال طلب التواصل السريع'
                          : 'Submit Callback Request'}
                    </span>
                  </button>
                </form>
              ) : (
                /* TRACK 1: FULL SELF-SERVICE B2B ORDER */
                <form onSubmit={(e) => void handleSubmitSelfService(e)} className="space-y-4">
                  {/* Section 1: Crop, Variety & Quantity */}
                  <div className="rounded-xl bg-[#042316]/80 border border-emerald-400/20 p-3.5 space-y-3">
                    <div className="text-xs font-extrabold text-emerald-300">
                      {isAr ? '1. البيانات الأساسية للمحصول والكمية' : '1. Crop, Variety & Quantity'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="pso-crop" className="block text-[11px] font-bold text-emerald-100 mb-1">
                          {isAr ? 'نوع المحصول' : 'Crop Type'}
                        </label>
                        <select
                          id="pso-crop"
                          value={crop}
                          onChange={(e) => {
                            setCrop(e.target.value as CropType);
                            setCropVariety('');
                          }}
                          className="w-full h-10 px-3 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-xs sm:text-sm font-semibold text-white focus:outline-none focus:border-emerald-300"
                        >
                          {CROP_OPTIONS.map((c) => (
                            <option key={c} value={c} className="bg-[#052E1C]">
                              {isAr ? CROP_LABELS[c].ar : CROP_LABELS[c].en}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="pso-variety" className="block text-[11px] font-bold text-emerald-100 mb-1">
                          {isAr ? 'الصنف (اختياري)' : 'Variety (optional)'}
                        </label>
                        <input
                          id="pso-variety"
                          list="pso-variety-list"
                          type="text"
                          maxLength={80}
                          value={cropVariety}
                          onChange={(e) => setCropVariety(e.target.value)}
                          placeholder={CROP_VARIETY_PRESETS[crop][0]}
                          className="w-full h-10 px-3 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-xs sm:text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-emerald-300"
                        />
                        <datalist id="pso-variety-list">
                          {CROP_VARIETY_PRESETS[crop].map((v) => (
                            <option key={v} value={v} />
                          ))}
                        </datalist>
                      </div>

                      <div>
                        <label htmlFor="pso-qty" className="block text-[11px] font-bold text-emerald-100 mb-1">
                          {isAr ? 'الكمية المطلوبة' : 'Quantity'}
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            id="pso-qty"
                            type="number"
                            min="0.1"
                            max="1000000"
                            step="any"
                            required
                            value={quantityValue}
                            onChange={(e) => setQuantityValue(e.target.value)}
                            className="flex-1 min-w-0 h-10 px-2.5 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-xs sm:text-sm font-mono-tabular font-bold text-white focus:outline-none focus:border-emerald-300"
                          />
                          <div className="inline-flex p-0.5 rounded-xl bg-[#052E1C] border border-emerald-400/30 shrink-0">
                            <button
                              type="button"
                              onClick={() => setQuantityUnit('ton')}
                              className={`px-2 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                                quantityUnit === 'ton'
                                  ? 'bg-emerald-400 text-[#052E1C]'
                                  : 'text-white/75 hover:text-white'
                              }`}
                            >
                              {isAr ? 'طن' : 'Ton'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setQuantityUnit('kg')}
                              className={`px-2 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                                quantityUnit === 'kg'
                                  ? 'bg-emerald-400 text-[#052E1C]'
                                  : 'text-white/75 hover:text-white'
                              }`}
                            >
                              {isAr ? 'كغ' : 'kg'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Flexible Currency-Resilient Pricing Cell */}
                  <div className="rounded-xl bg-[#042316]/90 border border-amber-400/35 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-amber-300 inline-flex items-center gap-1.5">
                        <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isAr
                            ? '2. خلية السعر المستهدف المرنة (في أرض المنتج)'
                            : '2. Flexible Farm-Gate Pricing Cell'}
                        </span>
                      </span>

                      <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#052E1C] border border-amber-400/35">
                        <button
                          type="button"
                          onClick={() => handleToggleCurrency('USD')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold cursor-pointer ${
                            priceCurrency === 'USD'
                              ? 'bg-amber-400 text-[#052E1C]'
                              : 'text-white/75 hover:text-white'
                          }`}
                        >
                          USD ($)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleCurrency('SYP')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold cursor-pointer ${
                            priceCurrency === 'SYP'
                              ? 'bg-amber-400 text-[#052E1C]'
                              : 'text-white/75 hover:text-white'
                          }`}
                        >
                          SYP (ل.س)
                        </button>
                      </div>
                    </div>

                    {/* Live Reference Price Bar */}
                    <div className="rounded-lg bg-[#052E1C] border border-emerald-400/25 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-emerald-200 font-bold">
                        {resolvedRefPrice.isLiveRef
                          ? isAr
                            ? 'السعر الاسترشادي الحي (referencePrices):'
                            : 'Live Reference Price:'
                          : isAr
                            ? 'السعر الاسترشادي المرجعي:'
                            : 'Guide Reference Price:'}
                      </span>
                      <span className="font-mono-tabular font-extrabold text-white">
                        {formatUsd(Number(resolvedRefPrice.usdPerKg.toFixed(2)))}/{isAr ? 'كغ' : 'kg'}{' '}
                        <span className="text-emerald-300">
                          ≈ {formatSypPrice(resolvedRefPrice.sypPerKg, isAr)}/{isAr ? 'كغ' : 'kg'}
                        </span>
                      </span>
                    </div>

                    {/* 3 Pricing Mode Options */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(['fixed', 'range', 'market_day'] as MarketPricingMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => handleSelectPricingMode(mode)}
                          className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold text-center transition-colors cursor-pointer ${
                            pricingMode === mode
                              ? 'bg-amber-400/20 border-amber-300 text-amber-200'
                              : 'bg-[#052E1C] border-white/15 text-white/75 hover:text-white'
                          }`}
                        >
                          {isAr ? PRICING_MODE_META[mode].ar : PRICING_MODE_META[mode].en}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                      {pricingMode === 'fixed' && (
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-bold text-emerald-100 mb-1">
                            {isAr
                              ? `السعر المحدد لكل كغ (${priceCurrency})`
                              : `Fixed price per kg (${priceCurrency})`}
                          </label>
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={priceInputMin}
                            onChange={(e) => setPriceInputMin(e.target.value)}
                            placeholder={
                              priceCurrency === 'USD'
                                ? resolvedRefPrice.usdPerKg.toFixed(2)
                                : String(resolvedRefPrice.sypPerKg)
                            }
                            className="w-full h-10 px-3 rounded-xl bg-[#052E1C] border border-amber-400/35 text-sm font-mono-tabular font-bold text-white focus:outline-none focus:border-amber-300"
                          />
                          <p className="text-[10px] text-emerald-200/80 mt-1 font-mono-tabular">
                            {isAr ? 'المعادل اللحظي: ' : 'Live equivalent: '}
                            {priceCurrency === 'USD'
                              ? `${formatSypPrice(estimate.minSypPerKg, isAr)} / كغ`
                              : `${formatUsd(Number(estimate.minUsdPerKg.toFixed(2)))} / كغ`}
                          </p>
                        </div>
                      )}

                      {pricingMode === 'range' && (
                        <>
                          <div>
                            <label className="block text-[11px] font-bold text-emerald-100 mb-1">
                              {isAr ? `من (${priceCurrency}/كغ)` : `Min (${priceCurrency}/kg)`}
                            </label>
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={priceInputMin}
                              onChange={(e) => setPriceInputMin(e.target.value)}
                              className="w-full h-10 px-3 rounded-xl bg-[#052E1C] border border-amber-400/35 text-sm font-mono-tabular font-bold text-white focus:outline-none focus:border-amber-300"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-emerald-100 mb-1">
                              {isAr ? `إلى (${priceCurrency}/كغ)` : `Max (${priceCurrency}/kg)`}
                            </label>
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={priceInputMax}
                              onChange={(e) => setPriceInputMax(e.target.value)}
                              className="w-full h-10 px-3 rounded-xl bg-[#052E1C] border border-amber-400/35 text-sm font-mono-tabular font-bold text-white focus:outline-none focus:border-amber-300"
                            />
                          </div>
                        </>
                      )}

                      {pricingMode === 'market_day' && (
                        <div className="sm:col-span-2 rounded-xl bg-[#052E1C] border border-emerald-400/25 px-3 py-2 text-[11px] text-emerald-100">
                          {isAr
                            ? `سيُحتسب الطلب مبدئياً على سعر البورصة المرجعي (${formatUsd(Number(resolvedRefPrice.usdPerKg.toFixed(2)))} / ${formatSypPrice(resolvedRefPrice.sypPerKg, true)} للكغ) ويُثبّت يوم التحميل الفعلي.`
                            : `Estimated at current reference price (${formatUsd(Number(resolvedRefPrice.usdPerKg.toFixed(2)))} / kg) and settled at pickup-day rate.`}
                        </div>
                      )}

                      <div>
                        <label htmlFor="pso-validity" className="block text-[11px] font-bold text-emerald-100 mb-1 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-amber-300 shrink-0" />
                          <span>{isAr ? 'صلاحية السعر' : 'Price Validity'}</span>
                        </label>
                        <select
                          id="pso-validity"
                          value={priceValidity}
                          onChange={(e) => setPriceValidity(e.target.value as MarketPriceValidity)}
                          className="w-full h-10 px-2.5 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-xs font-bold text-white focus:outline-none focus:border-amber-300"
                        >
                          {(['24h', '48h', '7d'] as MarketPriceValidity[]).map((v) => (
                            <option key={v} value={v} className="bg-[#052E1C]">
                              {isAr ? PRICE_VALIDITY_META[v].ar : PRICE_VALIDITY_META[v].en}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Specs & Pickup Schedule */}
                  <div className="rounded-xl bg-[#042316]/80 border border-emerald-400/20 p-3.5 space-y-3">
                    <div className="text-xs font-extrabold text-emerald-300 inline-flex items-center gap-1.5">
                      <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? '3. المواصفات وموعد الاستلام' : '3. Specifications & Pickup Schedule'}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="pso-grade" className="block text-[11px] font-bold text-emerald-100 mb-1">
                          {isAr ? 'درجة الفرز' : 'Quality Grade'}
                        </label>
                        <select
                          id="pso-grade"
                          value={qualityGrade}
                          onChange={(e) => setQualityGrade(e.target.value as MarketQualityGrade)}
                          className="w-full h-10 px-2.5 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-xs font-bold text-white"
                        >
                          {(['grade_1', 'grade_2', 'processing'] as MarketQualityGrade[]).map((g) => (
                            <option key={g} value={g} className="bg-[#052E1C]">
                              {isAr ? QUALITY_GRADE_META[g].ar : QUALITY_GRADE_META[g].en}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="pso-pack" className="block text-[11px] font-bold text-emerald-100 mb-1">
                          {isAr ? 'نوع التعبئة' : 'Packaging Type'}
                        </label>
                        <select
                          id="pso-pack"
                          value={packagingType}
                          onChange={(e) => setPackagingType(e.target.value)}
                          className="w-full h-10 px-2.5 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-xs font-bold text-white"
                        >
                          {PACKAGING_OPTIONS.map((p) => (
                            <option key={p.value} value={p.value} className="bg-[#052E1C]">
                              {isAr ? p.ar : p.en}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="pso-pickup" className="block text-[11px] font-bold text-emerald-100 mb-1">
                          {isAr ? 'تاريخ وساعة الاستلام' : 'Pickup Date & Time'}
                        </label>
                        <input
                          id="pso-pickup"
                          type="datetime-local"
                          dir="ltr"
                          value={pickupDateTime}
                          onChange={(e) => setPickupDateTime(e.target.value)}
                          className="w-full h-10 px-2.5 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-[11px] font-mono-tabular text-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px]">
                      <label className="inline-flex items-center gap-2 font-bold text-emerald-100 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeSortingWaxing}
                          onChange={(e) => setIncludeSortingWaxing(e.target.checked)}
                          className="w-3.5 h-3.5 accent-emerald-400 rounded"
                        />
                        <span>
                          {isAr
                            ? `إضافة خدمة الفرز والتوضيب والتشميع (${DEFAULT_SORTING_WAXING_SYP_PER_KG} ل.س/كغ · ${DEFAULT_SORTING_WAXING_SYP_PER_TON.toLocaleString('en-US')} ل.س/طن)`
                            : `Include sorting, packing & waxing (${DEFAULT_SORTING_WAXING_SYP_PER_KG} SYP/kg)`}
                        </span>
                      </label>
                      {estimate.estimatedCrates > 0 && (
                        <span className="font-mono-tabular font-bold text-amber-200">
                          {isAr
                            ? `~${estimate.estimatedCrates.toLocaleString('en-US')} عبوة · فارغ: ${estimate.tareWeightKg} كغ · إجمالي قائم: ${estimate.grossWeightKg.toLocaleString('en-US')} كغ`
                            : `~${estimate.estimatedCrates} crates · Tare: ${estimate.tareWeightKg} kg · Gross: ${estimate.grossWeightKg} kg`}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Section 4: Shipping, Transport Partner & Recurring Contract */}
                  <div className="rounded-xl bg-[#042316]/80 border border-emerald-400/20 p-3.5 space-y-3">
                    <div className="text-xs font-extrabold text-emerald-300 inline-flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? '4. الشحن والتعاقد الدوري' : '4. Shipping & Recurring Supply'}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="pso-gov" className="block text-[11px] font-bold text-emerald-100 mb-1">
                          {isAr ? 'المحافظة المصدرة (التحميل)' : 'Origin Governorate'}
                        </label>
                        <select
                          id="pso-gov"
                          value={governorateId}
                          onChange={(e) => setGovernorateId(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-xs sm:text-sm font-semibold text-white"
                        >
                          {SYRIA_GOVERNORATES.map((g) => (
                            <option key={g.id} value={g.id} className="bg-[#052E1C]">
                              {isAr ? g.nameAr : g.nameEn}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="pso-dest-gov" className="block text-[11px] font-bold text-emerald-100 mb-1">
                          {isAr ? 'المحافظة الوجهة / المستهلكة' : 'Destination Governorate'}
                        </label>
                        <select
                          id="pso-dest-gov"
                          value={destinationGovId}
                          onChange={(e) => setDestinationGovId(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl bg-[#052E1C] border border-emerald-400/30 text-xs sm:text-sm font-semibold text-white"
                        >
                          {SYRIA_GOVERNORATES.map((g) => (
                            <option key={g.id} value={g.id} className="bg-[#052E1C]">
                              {isAr ? g.nameAr : g.nameEn}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Transport Partner Selection (Zero phone exposure!) */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-emerald-100">
                        {isAr
                          ? 'شركة النقل المعتمدة (أرقام الشركات مخفية لحين التنسيق الإداري)'
                          : 'Approved Transport Partner (Phones hidden until admin review)'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {approvedTopTransports.map((partner) => {
                          const active =
                            transportChoice === 'partner' &&
                            selectedTransportId === partner.id;
                          return (
                            <button
                              key={partner.id}
                              type="button"
                              onClick={() => {
                                setTransportChoice('partner');
                                setSelectedTransportId(partner.id);
                              }}
                              className={`px-3 py-2 rounded-xl border text-start text-[11px] font-bold transition-colors cursor-pointer ${
                                active
                                  ? 'bg-emerald-400/20 border-emerald-300 text-emerald-100'
                                  : 'bg-[#052E1C] border-white/15 text-white/80 hover:border-emerald-400/40'
                              }`}
                            >
                              <div className="truncate">{partner.displayName}</div>
                              <div className="text-[10px] text-white/55">
                                {isAr
                                  ? getGovernorateById(partner.governorateId).nameAr
                                  : getGovernorateById(partner.governorateId).nameEn}
                              </div>
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() => {
                            setTransportChoice('elso_assigned');
                            setSelectedTransportId('');
                          }}
                          className={`px-3 py-2 rounded-xl border text-start text-[11px] font-bold transition-colors cursor-pointer ${
                            transportChoice === 'elso_assigned'
                              ? 'bg-emerald-400/20 border-emerald-300 text-emerald-100'
                              : 'bg-[#052E1C] border-white/15 text-white/80 hover:border-emerald-400/40'
                          }`}
                        >
                          <div>
                            {isAr ? 'تنسيق نقل معتمد (ELSO)' : 'ELSO Assigned Transport'}
                          </div>
                          <div className="text-[10px] text-white/55 font-mono-tabular">
                            {formatUsd(matchedRoute?.costPerTonAvgUsd ?? 35)}/{isAr ? 'طن' : 't'}
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setTransportChoice('self_pickup');
                            setSelectedTransportId('');
                          }}
                          className={`px-3 py-2 rounded-xl border text-start text-[11px] font-bold transition-colors cursor-pointer ${
                            transportChoice === 'self_pickup'
                              ? 'bg-amber-400/20 border-amber-300 text-amber-200'
                              : 'bg-[#052E1C] border-white/15 text-white/80 hover:border-amber-400/40'
                          }`}
                        >
                          <div>{isAr ? 'استلام ذاتي' : 'Self Pickup'}</div>
                          <div className="text-[10px] text-white/55">
                            {isAr ? 'أجرة النقل: $0' : 'Shipping: $0'}
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* Recurring Supply Contract Toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={recurringEnabled}
                          onChange={(e) => setRecurringEnabled(e.target.checked)}
                          className="w-4 h-4 accent-emerald-400 rounded"
                        />
                        <Repeat className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        <span>
                          {isAr ? 'تفعيل عقد توريد دوري' : 'Enable recurring supply contract'}
                        </span>
                      </label>

                      {recurringEnabled && (
                        <div className="inline-flex p-0.5 rounded-lg bg-[#052E1C] border border-emerald-400/35">
                          <button
                            type="button"
                            onClick={() => setRecurringPeriod('weekly')}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold cursor-pointer ${
                              recurringPeriod === 'weekly'
                                ? 'bg-emerald-400 text-[#052E1C]'
                                : 'text-white/75'
                            }`}
                          >
                            {isAr ? 'أسبوعي' : 'Weekly'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRecurringPeriod('monthly')}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold cursor-pointer ${
                              recurringPeriod === 'monthly'
                                ? 'bg-emerald-400 text-[#052E1C]'
                                : 'text-white/75'
                            }`}
                          >
                            {isAr ? 'شهري' : 'Monthly'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Buyer Contact */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="pso-buyer-name" className="block text-[11px] font-bold text-emerald-100 mb-1">
                        {isAr ? 'اسم المشتري أو الشركة *' : 'Buyer / Company Name *'}
                      </label>
                      <input
                        id="pso-buyer-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={120}
                        autoComplete="name"
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder={isAr ? 'مثال: شركة الشام لتجارة المحاصيل' : 'Company or buyer name'}
                        className="w-full h-10 px-3 rounded-xl bg-[#042316] border border-emerald-400/30 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-emerald-300"
                      />
                    </div>
                    <div>
                      <label htmlFor="pso-buyer-phone" className="block text-[11px] font-bold text-emerald-100 mb-1">
                        {isAr ? 'رقم الهاتف / واتساب *' : 'Phone / WhatsApp *'}
                      </label>
                      <input
                        id="pso-buyer-phone"
                        type="tel"
                        dir="ltr"
                        required
                        maxLength={32}
                        autoComplete="tel"
                        value={buyerPhone}
                        onChange={(e) => setBuyerPhone(e.target.value)}
                        placeholder="+963 9XX XXX XXX"
                        className="w-full h-10 px-3 rounded-xl bg-[#042316] border border-emerald-400/30 text-sm font-mono-tabular text-white placeholder:text-white/45 text-start focus:outline-none focus:border-emerald-300"
                      />
                    </div>
                  </div>

                  {/* Invoice Summary */}
                  <div className="rounded-xl bg-[#042316] border border-emerald-400/30 p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                      <span className="text-xs font-extrabold text-amber-300 inline-flex items-center gap-1.5">
                        <Receipt className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isAr ? 'ملخص التكلفة التقديرية (لقطة مالية موثّقة)' : 'Estimated Cost Summary'}
                        </span>
                      </span>
                      <span className="text-[10px] font-mono-tabular text-emerald-200/80">
                        {isAr
                          ? `1$ = ${estimate.safeRate} ل.س · ${PRICE_VALIDITY_META[priceValidity].ar}`
                          : `FX $1 = ${estimate.safeRate} · ${PRICE_VALIDITY_META[priceValidity].en}`}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-white/80">
                          {isAr
                            ? `قيمة البضاعة (${estimate.totalKg.toLocaleString('en-US')} كغ)`
                            : `Goods Subtotal (${estimate.totalKg.toLocaleString('en-US')} kg)`}
                        </span>
                        <span className="font-mono-tabular font-bold text-white">
                          {formatUsd(estimate.goodsSubtotalUsd)}{' '}
                          <span className="text-white/60 text-[11px]">
                            ({formatSypPrice(estimate.goodsSubtotalSyp, isAr)})
                          </span>
                        </span>
                      </div>

                      {estimate.sortingWaxingCostSyp > 0 && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-white/80">
                            {isAr
                              ? `الفرز والتوضيب والتشميع (${DEFAULT_SORTING_WAXING_SYP_PER_KG} ل.س/كغ)`
                              : `Sorting, Packing & Waxing (${DEFAULT_SORTING_WAXING_SYP_PER_KG} SYP/kg)`}
                          </span>
                          <span className="font-mono-tabular font-bold text-white">
                            {formatUsd(estimate.sortingWaxingCostUsd)}{' '}
                            <span className="text-white/60 text-[11px]">
                              ({formatSypPrice(estimate.sortingWaxingCostSyp, isAr)})
                            </span>
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-white/80">
                          {transportChoice === 'self_pickup'
                            ? isAr
                              ? 'أجرة النقل المعتمد (استلام ذاتي)'
                              : 'Approved Transport (Self Pickup)'
                            : isAr
                              ? `أجرة النقل المعتمد (${formatUsd(estimate.unitShipUsd)}/طن${
                                  ratesSource === 'live' ? ' · مباشر' : ''
                                })`
                              : `Approved Transport (${formatUsd(estimate.unitShipUsd)}/t)`}
                        </span>
                        <span className="font-mono-tabular font-bold text-white">
                          {formatUsd(estimate.shippingCostUsd)}{' '}
                          <span className="text-white/60 text-[11px]">
                            ({formatSypPrice(estimate.shippingCostSyp, isAr)})
                          </span>
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-col">
                          <span className="text-white/80">
                            {isAr
                              ? `عمولة منصة ELSO والتنسيق التجاري (${estimate.commissionPct}%)`
                              : `ELSO Platform & Coordination Fee (${estimate.commissionPct}%)`}
                          </span>
                          <span className="text-[10px] text-emerald-200/70">
                            {isAr
                              ? 'شرائح العمولة حسب الكمية: أقل من 20 طن (5%) · 20–100 طن (3%) · أكثر من 100 طن (2%)'
                              : 'Tiered by volume: <20t (5%) · 20–100t (3%) · >100t (2%)'}
                          </span>
                        </div>
                        <span className="font-mono-tabular font-bold text-emerald-300 shrink-0">
                          {formatUsd(estimate.commission2PercentUsd)}{' '}
                          <span className="text-emerald-200/70 text-[11px]">
                            ({formatSypPrice(estimate.commission2PercentSyp, isAr)})
                          </span>
                        </span>
                      </div>

                      <div className="pt-2 mt-1 border-t border-emerald-400/25 flex items-center justify-between gap-2">
                        <span className="font-extrabold text-white text-xs sm:text-sm">
                          {isAr ? 'الإجمالي الكلي التقديري' : 'Estimated Grand Total'}
                        </span>
                        <span className="font-mono-tabular font-extrabold text-amber-300 text-sm sm:text-base">
                          {formatUsd(estimate.grandTotalUsd)}{' '}
                          <span className="text-white/80 text-xs font-bold">
                            ({formatSypPrice(estimate.grandTotalSyp, isAr)})
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* ELSO Buyer Guarantee Charter */}
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/35 p-3.5 space-y-1.5">
                    <div className="text-xs font-extrabold text-emerald-300 inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>
                        {isAr ? 'ميثاق ضمانات ELSO للمشتري' : 'ELSO Buyer Guarantee Charter'}
                      </span>
                    </div>
                    <ul className="text-[11px] text-emerald-50/90 space-y-1 leading-relaxed list-disc list-inside">
                      <li>
                        {isAr
                          ? 'التوثيق البصري والفحص الميداني للكمية ودرجة الفرز والتعبئة قبل التحميل.'
                          : 'Visual documentation & pre-loading inspection of quantity, grade, and packaging.'}
                      </li>
                      <li>
                        {isAr
                          ? 'حماية الدفع وتنسيق التسليم عبر الإدارة مع إبقاء أرقام المزارعين وشركات النقل سرية لحين التعاقد.'
                          : 'Protected payment coordination with farmer & transport phone privacy until approval.'}
                      </li>
                      <li className="text-amber-100/95 font-semibold">
                        {isAr
                          ? 'أجور الشحن تُحتسب على المشتري ($0 عند الاستلام الذاتي)، وتقتصر مسؤولية المنصة على التنسيق مع شركات النقل المعتمدة وتوثيق البضاعة عند التحميل، بينما تتحمل شركة النقل الناقلة مسؤولية سلامة الشحنة أثناء الطريق.'
                          : 'Shipping fees are borne by the buyer ($0 for self-pickup). The platform’s responsibility is limited to coordinating with approved carriers and documenting goods at loading, while the carrier bears responsibility for cargo safety during transit.'}
                      </li>
                    </ul>
                  </div>

                  {errorMsg && (
                    <p
                      role="alert"
                      className="text-xs font-bold text-amber-100 bg-red-900/50 border border-red-400/50 rounded-xl p-2.5"
                    >
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Package className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {submitting
                        ? isAr
                          ? 'جارٍ حفظ الطلب واللقطة المالية...'
                          : 'Saving order...'
                        : isAr
                          ? `تأكيد الطلب الإلكتروني (${formatUsd(estimate.grandTotalUsd)})`
                          : `Submit B2B Order (${formatUsd(estimate.grandTotalUsd)})`}
                    </span>
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
