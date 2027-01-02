import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Award,
  BadgeCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileSignature,
  FileSpreadsheet,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Pencil,
  PhoneCall,
  Plus,
  Printer,
  Repeat,
  Scale,
  Sprout,
  Star,
  Store,
  Target,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  BrokerageContractTarget,
  CropType,
  Language,
  MarketListingRecord,
  MarketOfferStatus,
  MarketOrderRecord,
  MarketOrderStatus,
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
import {
  EXCHANGE_CROPS,
  buildReferencePriceDocId,
  formatSypPrice,
  getExchangeCropMeta,
  getSuggestedRegions,
} from '../data/marketCrops';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';
import {
  DEFAULT_SHIPPING_RATES_CSV_URL,
  FALLBACK_SHIPPING_RATES,
  ShippingRateRow,
  fetchShippingRatesCsv,
  matchDefaultShippingRouteId,
} from '../utils/shippingRatesCsv';
import {
  ANNUAL_MARKETING_TARGET_TONS,
  CROP_OPTIONS,
  CROP_VARIETY_PRESETS,
  DEFAULT_SORTING_WAXING_SYP_PER_KG,
  PACKAGING_OPTIONS,
  PRICE_VALIDITY_META,
  PRICING_MODE_META,
  QUALITY_GRADE_META,
  RECURRING_META,
  buildOrderWhatsAppSummary,
  computeFlexibleOrderFinancials,
  formatUsd,
  inferCommissionPctFromOrder,
  resolveReferenceUnitPrice,
} from '../utils/orderPricing';
import { BrokerageContractModal } from './BrokerageContractModal';
import {
  PrintableBrokerageContractModal,
  PrintableBrokerageDealData,
  extractDealDateIso,
} from './PrintableBrokerageContractModal';

import {
  MarketPriceHistoryEntry,
  appendLocalPriceHistory,
  buildMergedMarketPrices,
  removeLocalPriceHistoryEntry,
} from '../utils/marketSeasonalConfig';
import {
  deleteMarketListing,
  extractSupabaseError,
  updateMarketListing,
} from '../supabaseClient';

interface AdminMarketTabProps {
  lang: Language;
  marketListings: MarketListingRecord[];
  referencePrices: ReferencePriceRecord[];
  localPriceHistory?: MarketPriceHistoryEntry[];
  onSaveManualMarketPrice?: (entry: MarketPriceHistoryEntry, replaceEntryId?: string) => void;
  onDeleteManualMarketPrice?: (match: {
    docId?: string;
    historyId?: string;
    governorateId?: string;
    cropId?: string;
  }) => void;
  marketOrders?: MarketOrderRecord[];
  marketPricesCsvUrl?: string;
  shippingRatesCsvUrl?: string;
  exchangeRateSyp?: number;
  transportPartners?: TransportPartnerOption[];
  onSaveMarketPricesCsvUrl?: (url: string) => Promise<void>;
  onListingsChanged?: () => void;
  onStatusMessage: (msg: string) => void;
}

function getSafeImageSrc(dataUrl?: string): string | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(dataUrl)) {
    return dataUrl;
  }
  return null;
}

function getEffectiveOfferStatus(item: MarketListingRecord): MarketOfferStatus {
  if (
    item.offerStatus === 'available' ||
    item.offerStatus === 'negotiating' ||
    item.offerStatus === 'closed'
  ) {
    return item.offerStatus;
  }
  if (item.dealStatus === 'closed') return 'closed';
  if (item.dealStatus === 'in_progress') return 'negotiating';
  return 'available';
}

export const AdminMarketTab: React.FC<AdminMarketTabProps> = ({
  lang,
  marketListings,
  referencePrices,
  localPriceHistory = [],
  onSaveManualMarketPrice,
  onDeleteManualMarketPrice,
  marketOrders = [],
  marketPricesCsvUrl = '',
  shippingRatesCsvUrl = DEFAULT_SHIPPING_RATES_CSV_URL,
  exchangeRateSyp = 145,
  transportPartners = [],
  onSaveMarketPricesCsvUrl,
  onListingsChanged,
  onStatusMessage,
}) => {
  const isAr = lang === 'ar';
  const safeExchangeRate =
    Number.isFinite(exchangeRateSyp) && exchangeRateSyp >= 1 ? exchangeRateSyp : 145;
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);

  // Quick Consumer Phone-Order Entry State
  const [quickOpen, setQuickOpen] = useState(false);
  const [shippingRates, setShippingRates] = useState<ShippingRateRow[]>(FALLBACK_SHIPPING_RATES);
  const [qBuyerName, setQBuyerName] = useState('');
  const [qBuyerPhone, setQBuyerPhone] = useState('');
  const [qCrop, setQCrop] = useState<CropType>('citrus');
  const [qVariety, setQVariety] = useState('');
  const [qQtyVal, setQQtyVal] = useState('10');
  const [qQtyUnit, setQQtyUnit] = useState<'ton' | 'kg'>('ton');
  const [qOriginGov, setQOriginGov] = useState('latakia');
  const [qDestGov, setQDestGov] = useState('damascus');
  const [qPricingMode, setQPricingMode] = useState<MarketPricingMode>('market_day');
  const [qCurrency, setQCurrency] = useState<MarketPriceCurrency>('USD');
  const [qPriceMin, setQPriceMin] = useState('');
  const [qPriceMax, setQPriceMax] = useState('');
  const [qValidity, setQValidity] = useState<MarketPriceValidity>('48h');
  const [qGrade, setQGrade] = useState<MarketQualityGrade>('grade_1');
  const [qPackaging, setQPackaging] = useState(PACKAGING_OPTIONS[0].value);
  const [qIncludeSortingWaxing, setQIncludeSortingWaxing] = useState(true);
  const [qPickupDateTime, setQPickupDateTime] = useState('');
  const [qTransportChoice, setQTransportChoice] = useState<MarketTransportChoice>('elso_assigned');
  const [qTransportId, setQTransportId] = useState('');
  const [qRecurring, setQRecurring] = useState<MarketRecurringContract>('none');
  const [qManualCommissionPct, setQManualCommissionPct] = useState<string>('');
  const [qNotes, setQNotes] = useState('');
  const [qSaving, setQSaving] = useState(false);
  const [qError, setQError] = useState('');
  const [lastQuickSummary, setLastQuickSummary] = useState<{
    orderId: string;
    buyerPhone: string;
    buyerName: string;
    cropLabel: string;
    quantityTons: number;
    quantityText: string;
    priceText: string;
    commissionPct: number;
    commissionText: string;
    text: string;
  } | null>(null);
  const [lastSummaryCopied, setLastSummaryCopied] = useState(false);
  const [contractTarget, setContractTarget] = useState<BrokerageContractTarget | null>(null);
  const [signedSourceIds, setSignedSourceIds] = useState<Record<string, string>>({});
  const [printableDeal, setPrintableDeal] = useState<PrintableBrokerageDealData | null>(null);

  useEffect(() => {
    if (!quickOpen) return;
    let cancelled = false;
    void fetchShippingRatesCsv(shippingRatesCsvUrl).then((res) => {
      if (!cancelled) setShippingRates(res.rows);
    });
    return () => {
      cancelled = true;
    };
  }, [quickOpen, shippingRatesCsvUrl]);

  const approvedTransportOptions = useMemo(
    () => transportPartners.slice(0, 3),
    [transportPartners]
  );

  const qResolvedRef = useMemo(
    () =>
      resolveReferenceUnitPrice(
        qCrop,
        qOriginGov,
        referencePrices,
        safeExchangeRate,
        qVariety
      ),
    [qCrop, qOriginGov, referencePrices, safeExchangeRate, qVariety]
  );

  const qMatchedRoute = useMemo(() => {
    const routeId = matchDefaultShippingRouteId(shippingRates, qDestGov);
    return shippingRates.find((r) => r.routeId === routeId) || shippingRates[0] || null;
  }, [shippingRates, qDestGov]);

  const parsedManualPct = useMemo(() => {
    const trimmed = qManualCommissionPct.trim();
    if (trimmed === '') return undefined;
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0 && n <= 100 ? n : undefined;
  }, [qManualCommissionPct]);

  const qEstimate = useMemo(
    () =>
      computeFlexibleOrderFinancials({
        quantityValue: Number(qQtyVal),
        quantityUnit: qQtyUnit,
        pricingMode: qPricingMode,
        priceCurrency: qCurrency,
        priceInputMin: qPriceMin,
        priceInputMax: qPriceMax,
        refSypPerKg: qResolvedRef.sypPerKg,
        refUsdPerKg: qResolvedRef.usdPerKg,
        exchangeRateSyp: safeExchangeRate,
        costPerTonUsd: qMatchedRoute?.costPerTonAvgUsd || 0,
        isSelfPickup: qTransportChoice === 'self_pickup',
        sortingWaxingSypPerKg: qIncludeSortingWaxing ? DEFAULT_SORTING_WAXING_SYP_PER_KG : 0,
        packagingType: qPackaging,
        manualCommissionPct: parsedManualPct,
      }),
    [
      qQtyVal,
      qQtyUnit,
      qPricingMode,
      qCurrency,
      qPriceMin,
      qPriceMax,
      qResolvedRef.sypPerKg,
      qResolvedRef.usdPerKg,
      safeExchangeRate,
      qMatchedRoute,
      qTransportChoice,
      qIncludeSortingWaxing,
      qPackaging,
      parsedManualPct,
    ]
  );

  const handleQuickCurrencyToggle = (nextCurrency: MarketPriceCurrency) => {
    if (nextCurrency === qCurrency) return;
    const convertStr = (val: string) => {
      const n = Number(val);
      if (!Number.isFinite(n) || n <= 0) return '';
      return nextCurrency === 'SYP'
        ? String(Math.round(n * safeExchangeRate))
        : (n / safeExchangeRate).toFixed(2);
    };
    setQPriceMin((prev) => convertStr(prev));
    setQPriceMax((prev) => convertStr(prev));
    setQCurrency(nextCurrency);
  };

  const handleQuickPricingMode = (mode: MarketPricingMode) => {
    setQPricingMode(mode);
    if (mode !== 'market_day' && !qPriceMin) {
      if (qCurrency === 'USD') {
        setQPriceMin(qResolvedRef.usdPerKg.toFixed(2));
        setQPriceMax((qResolvedRef.usdPerKg * 1.1).toFixed(2));
      } else {
        setQPriceMin(String(qResolvedRef.sypPerKg));
        setQPriceMax(String(Math.round(qResolvedRef.sypPerKg * 1.1)));
      }
    }
  };

  const handleCopyText = async (text: string, markerId?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (markerId) {
        setCopiedOrderId(markerId);
        window.setTimeout(() => setCopiedOrderId((prev) => (prev === markerId ? null : prev)), 2200);
      } else {
        setLastSummaryCopied(true);
        window.setTimeout(() => setLastSummaryCopied(false), 2200);
      }
      onStatusMessage(isAr ? 'تم نسخ ملخص الطلب الجاهز لواتساب.' : 'WhatsApp summary copied.');
    } catch {
      onStatusMessage(
        isAr ? 'تعذّر النسخ التلقائي — يرجى نسخ النص يدوياً.' : 'Clipboard copy unavailable.'
      );
    }
  };

  const handleSubmitQuickOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setQError('');
    const cleanBuyer = sanitizeText(qBuyerName, 120);
    const cleanPhone = sanitizeText(qBuyerPhone, 32);
    const qtyNum = Number(qQtyVal);

    if (cleanBuyer.length < 2) {
      setQError(isAr ? 'يرجى إدخال اسم المشتري أو الشركة.' : 'Enter buyer name.');
      return;
    }
    if (cleanPhone.length < 6) {
      setQError(isAr ? 'يرجى إدخال رقم هاتف المشتري.' : 'Enter a valid buyer phone.');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0 || qtyNum > 1000000) {
      setQError(isAr ? 'يرجى إدخال كمية صالحة.' : 'Enter a valid quantity.');
      return;
    }
    if (qPricingMode === 'fixed' && !(Number(qPriceMin) > 0)) {
      setQError(isAr ? 'أدخل السعر المستهدف المحدد.' : 'Enter target price.');
      return;
    }
    if (qPricingMode === 'range' && (!(Number(qPriceMin) > 0) || !(Number(qPriceMax) > 0))) {
      setQError(isAr ? 'أدخل الحدين الأدنى والأعلى للنطاق السعري.' : 'Enter min and max prices.');
      return;
    }

    const chosenPartner =
      qTransportChoice === 'partner'
        ? approvedTransportOptions.find((p) => p.id === qTransportId) || null
        : null;
    const effectiveTransportChoice: MarketTransportChoice =
      qTransportChoice === 'partner' && !chosenPartner ? 'elso_assigned' : qTransportChoice;
    const transportPartnerName =
      effectiveTransportChoice === 'self_pickup'
        ? 'استلام ذاتي'
        : chosenPartner
          ? sanitizeText(chosenPartner.displayName, 120)
          : 'تنسيق نقل معتمد (ELSO)';
    const cleanVariety = sanitizeText(qVariety, 80);
    const sortingNote =
      qEstimate.sortingWaxingCostSyp > 0
        ? `فرز وتشميع: ${DEFAULT_SORTING_WAXING_SYP_PER_KG} ل.س/كغ (${formatSypPrice(qEstimate.sortingWaxingCostSyp, true)})`
        : '';
    const tareNote =
      qEstimate.estimatedCrates > 0
        ? `${qEstimate.estimatedCrates} عبوة · فارغ ${qEstimate.tareWeightKg} كغ`
        : '';
    const commNote = `عمولة المنصة: ${qEstimate.commissionPct}%${qEstimate.isManualCommission ? ' (تعديل يدوي)' : ''}`;
    const cleanNotes = sanitizeText(
      [qNotes, sortingNote, tareNote, commNote].filter(Boolean).join(' · '),
      300
    );

    const payload = {
      listingId: 'admin_quick_phone_order',
      sellerName: 'مكتب التوريد المباشر',
      sellerPhone: '',
      crop: qCrop,
      cropVariety: cleanVariety,
      governorateId: qOriginGov,
      destinationGovId: qDestGov,
      shippingRouteId: sanitizeText(qMatchedRoute?.routeId || '', 40),
      regionName: '',
      buyerName: cleanBuyer,
      buyerPhone: cleanPhone,
      quantityValue: qtyNum,
      quantityUnit: qQtyUnit,
      quantityKg: Math.min(100000000, Math.round(qEstimate.totalKg)),
      unitPriceSypKg: Math.min(100000000, Math.round(qEstimate.effectiveSypPerKg)),
      estimatedTotalSyp: Math.min(100000000000, Math.round(qEstimate.grandTotalSyp)),
      goodsSubtotalUsd: Math.min(1000000000, qEstimate.goodsSubtotalUsd),
      goodsSubtotalSyp: Math.min(100000000000, qEstimate.goodsSubtotalSyp),
      shippingCostUsd: Math.min(100000000, qEstimate.shippingCostUsd),
      shippingCostSyp: Math.min(100000000000, qEstimate.shippingCostSyp),
      commission2PercentUsd: Math.min(100000000, qEstimate.commission2PercentUsd),
      commission2PercentSyp: Math.min(100000000000, qEstimate.commission2PercentSyp),
      grandTotalUsd: Math.min(1000000000, qEstimate.grandTotalUsd),
      grandTotalSyp: Math.min(100000000000, qEstimate.grandTotalSyp),
      orderTrack: 'admin_quick' as const,
      pricingMode: qPricingMode,
      priceCurrency: qCurrency,
      targetPriceMinUsd: Math.min(1000000, qEstimate.minUsdPerKg),
      targetPriceMaxUsd: Math.min(1000000, qEstimate.maxUsdPerKg),
      targetPriceMinSyp: Math.min(100000000, qEstimate.minSypPerKg),
      targetPriceMaxSyp: Math.min(100000000, qEstimate.maxSypPerKg),
      priceValidity: qValidity,
      exchangeRateAtOrder: safeExchangeRate,
      qualityGrade: qGrade,
      packagingType: sanitizeText(qPackaging, 80),
      pickupDateTime: sanitizeText(qPickupDateTime, 40),
      transportChoice: effectiveTransportChoice,
      transportPartnerId: chosenPartner ? sanitizeText(chosenPartner.id, 128) : '',
      transportPartnerName,
      recurringContract: qRecurring,
      notes: cleanNotes,
      status: 'new' as const,
      createdAt: serverTimestamp(),
    };

    setQSaving(true);
    try {
      const ref = await addDoc(collection(db, 'marketOrders'), payload);
      const summaryText = buildOrderWhatsAppSummary({
        ...payload,
        id: ref.id,
      });
      const cropLabel = isAr
        ? `${getExchangeCropMeta(qCrop).ar}${cleanVariety ? ` (${cleanVariety})` : ''}`
        : `${getExchangeCropMeta(qCrop).en}${cleanVariety ? ` (${cleanVariety})` : ''}`;
      const qtyLabel = `${qtyNum} ${qQtyUnit === 'ton' ? (isAr ? 'طن' : 'Ton') : (isAr ? 'كغ' : 'kg')}`;
      const priceLabel = `${formatUsd(qEstimate.grandTotalUsd)} (${formatSypPrice(qEstimate.grandTotalSyp, isAr)})`;
      const commLabel = `${formatUsd(qEstimate.commission2PercentUsd)} (${formatSypPrice(qEstimate.commission2PercentSyp, isAr)})`;
      setLastQuickSummary({
        orderId: ref.id,
        buyerPhone: cleanPhone,
        buyerName: cleanBuyer,
        cropLabel,
        quantityTons: qEstimate.totalTons,
        quantityText: qtyLabel,
        priceText: priceLabel,
        commissionPct: qEstimate.commissionPct,
        commissionText: commLabel,
        text: summaryText,
      });
      setQBuyerName('');
      setQBuyerPhone('');
      setQVariety('');
      setQNotes('');
      setQPriceMin('');
      setQPriceMax('');
      setQPickupDateTime('');
      setQManualCommissionPct('');
      onStatusMessage(
        isAr
          ? `تم تسجيل الطلب الهاتفي للمشتري "${cleanBuyer}" وتحديث مؤشر هدف الـ 2,000 طن.`
          : `Saved quick phone order for "${cleanBuyer}".`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'marketOrders');
      setQError(
        isAr
          ? 'تعذّر حفظ الطلب حالياً. تحقق من الصلاحيات وحاول مجدداً.'
          : 'Could not save order. Check permissions and try again.'
      );
    } finally {
      setQSaving(false);
    }
  };

  const sortedOrders = useMemo(() => {
    const toMs = (val: unknown): number => {
      if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
        return (val as { toMillis: () => number }).toMillis();
      }
      return 0;
    };
    return [...marketOrders].sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
  }, [marketOrders]);

  const newOrdersCount = useMemo(
    () => marketOrders.filter((o) => o.status === 'new').length,
    [marketOrders]
  );

  const completedOrdersCount = useMemo(
    () => marketOrders.filter((o) => o.status === 'completed').length,
    [marketOrders]
  );

  const totalOrderedTons = useMemo(
    () =>
      Number(
        marketOrders
          .reduce((sum, o) => sum + (Number(o.quantityKg) || 0) / 1000, 0)
          .toFixed(2)
      ),
    [marketOrders]
  );

  const targetProgressPct = Math.min(
    100,
    Math.round((totalOrderedTons / ANNUAL_MARKETING_TARGET_TONS) * 1000) / 10
  );
  const remainingTons = Math.max(
    0,
    Number((ANNUAL_MARKETING_TARGET_TONS - totalOrderedTons).toFixed(2))
  );

  const totalEstimatedDealsSyp = useMemo(
    () => marketOrders.reduce((sum, o) => sum + (Number(o.estimatedTotalSyp) || 0), 0),
    [marketOrders]
  );

  const handleUpdateOrderStatus = async (order: MarketOrderRecord, nextStatus: MarketOrderStatus) => {
    setBusyOrderId(order.id);
    try {
      await updateDoc(doc(db, 'marketOrders', order.id), {
        status: nextStatus,
      });
      const label =
        nextStatus === 'new'
          ? isAr ? 'جديد' : 'New'
          : nextStatus === 'contacted'
            ? isAr ? 'تم التواصل' : 'Contacted'
            : isAr ? 'مكتمل' : 'Completed';
      onStatusMessage(
        isAr
          ? `تم تحديث حالة حجز "${order.buyerName}" إلى: ${label}.`
          : `Updated order from "${order.buyerName}" to ${label}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `marketOrders/${order.id}`);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDeleteOrder = async (order: MarketOrderRecord) => {
    setBusyOrderId(order.id);
    try {
      await deleteDoc(doc(db, 'marketOrders', order.id));
      onStatusMessage(
        isAr ? `تم حذف سجل حجز "${order.buyerName}".` : `Deleted order from "${order.buyerName}".`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `marketOrders/${order.id}`);
    } finally {
      setBusyOrderId(null);
    }
  };
  const [csvUrlDraft, setCsvUrlDraft] = useState(marketPricesCsvUrl);
  const [savingCsvUrl, setSavingCsvUrl] = useState(false);
  const [csvUrlError, setCsvUrlError] = useState('');

  React.useEffect(() => {
    setCsvUrlDraft(marketPricesCsvUrl);
  }, [marketPricesCsvUrl]);

  const handleSaveCsvLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveMarketPricesCsvUrl) return;
    setCsvUrlError('');
    const trimmed = csvUrlDraft.trim();
    if (trimmed && !/^https:\/\//i.test(trimmed)) {
      setCsvUrlError(
        isAr
          ? 'يرجى إدخال رابط HTTPS صالح (مثال: رابط النشر على الويب CSV من Google Sheets).'
          : 'Please enter a valid HTTPS Google Sheets CSV URL.'
      );
      return;
    }
    setSavingCsvUrl(true);
    try {
      await onSaveMarketPricesCsvUrl(trimmed);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appSettings/dataHub');
    } finally {
      setSavingCsvUrl(false);
    }
  };
  const [priceGov, setPriceGov] = useState('latakia');
  const [priceRegion, setPriceRegion] = useState('');
  const [priceCrop, setPriceCrop] = useState('tomatoes_greenhouse');
  const [customCropName, setCustomCropName] = useState('');
  const [officialPrice, setOfficialPrice] = useState('');
  const [priceDate, setPriceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingPrice, setSavingPrice] = useState(false);
  const [priceError, setPriceError] = useState('');
  const [previewImg, setPreviewImg] = useState<{ src: string; title: string } | null>(null);
  const [busyListingId, setBusyListingId] = useState<string | null>(null);
  const [editingListing, setEditingListing] = useState<MarketListingRecord | null>(null);
  const [editPriceSyp, setEditPriceSyp] = useState('');
  const [editQtyTons, setEditQtyTons] = useState('');
  const [editGovId, setEditGovId] = useState('damascus');
  const [editOfferStatus, setEditOfferStatus] = useState<MarketOfferStatus>('available');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const [deletingListing, setDeletingListing] = useState<MarketListingRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const suggestedRegions = useMemo(() => getSuggestedRegions(priceGov), [priceGov]);

  const sortedListings = useMemo(() => {
    return [...marketListings].sort((a, b) => {
      if (a.isApproved !== b.isApproved) return a.isApproved ? 1 : -1;
      const af = a.isFeatured ? 1 : 0;
      const bf = b.isFeatured ? 1 : 0;
      return bf - af;
    });
  }, [marketListings]);

  const pendingCount = useMemo(
    () => marketListings.filter((m) => !m.isApproved).length,
    [marketListings]
  );
  const approvedCount = marketListings.length - pendingCount;

  const mergedAdminPrices = useMemo(() => {
    return buildMergedMarketPrices({
      sheetRows: [],
      referencePrices,
      localHistory: localPriceHistory,
    }).sort((a, b) => {
      if (a.governorateId !== b.governorateId) {
        return a.governorateId.localeCompare(b.governorateId);
      }
      return a.cropLabelAr.localeCompare(b.cropLabelAr);
    });
  }, [referencePrices, localPriceHistory]);

  const handleSaveOfficialPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    setPriceError('');
    const num = Number(officialPrice);
    if (!Number.isFinite(num) || num <= 0 || num > 100000000) {
      setPriceError(
        isAr ? 'يرجى إدخال سعر استرشادي صحيح بالليرة السورية.' : 'Enter a valid official SYP/kg price.'
      );
      return;
    }
    const finalCrop =
      priceCrop === 'other' ? sanitizeText(customCropName, 80) : sanitizeText(priceCrop, 80);
    if (finalCrop.length < 2) {
      setPriceError(
        isAr
          ? 'يرجى كتابة اسم المحصول يدوياً (حرفان على الأقل).'
          : 'Please enter a crop name (at least 2 characters).'
      );
      return;
    }
    const cleanRegion = sanitizeText(priceRegion, 80);
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(priceDate)
      ? priceDate
      : new Date().toISOString().slice(0, 10);
    const priceId = buildReferencePriceDocId(priceGov, finalCrop, cleanRegion);
    const roundedPrice = Math.round(num);
    const cropMeta = getExchangeCropMeta(finalCrop);
    const historyEntry: MarketPriceHistoryEntry = {
      id: `${priceId}-${cleanDate}`,
      priceDocId: priceId,
      governorateId: priceGov,
      cropId: finalCrop,
      cropLabelAr: cropMeta.ar,
      priceMin: roundedPrice,
      priceMax: roundedPrice,
      priceAvg: roundedPrice,
      regionName: cleanRegion || undefined,
      updatedDate: cleanDate,
      updatedAtMs: Date.now(),
      source: 'admin',
    };

    setSavingPrice(true);
    try {
      // Persist immediately in localStorage + shared state so Market table, chart, and Admin stay unified
      if (onSaveManualMarketPrice) {
        onSaveManualMarketPrice(historyEntry);
      } else {
        appendLocalPriceHistory(historyEntry);
      }

      await setDoc(doc(db, 'referencePrices', priceId), {
        governorateId: priceGov,
        crop: finalCrop,
        officialPriceSypKg: roundedPrice,
        priceDate: cleanDate,
        regionName: cleanRegion,
        updatedAt: serverTimestamp(),
      });
      setOfficialPrice('');
      if (priceCrop === 'other') setCustomCropName('');
      const govName = isAr ? getGovernorateById(priceGov).nameAr : getGovernorateById(priceGov).nameEn;
      const cropName = isAr ? cropMeta.ar : cropMeta.en;
      const locLabel = cleanRegion ? `${govName} — ${cleanRegion}` : govName;
      onStatusMessage(
        isAr
          ? `تم حفظ السعر الاسترشادي الرسمي لـ ${cropName} في ${locLabel}: ${roundedPrice.toLocaleString('en-US')} ل.س/كغ وتحديث نشرة السوق والرسم البياني فوراً.`
          : `Saved official price for ${cropName} in ${locLabel}: ${roundedPrice.toLocaleString('en-US')} SYP/kg and synced the Market board and chart.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `referencePrices/${priceId}`);
      setOfficialPrice('');
      if (priceCrop === 'other') setCustomCropName('');
      onStatusMessage(
        isAr
          ? 'تم حفظ السعر محلياً وتحديث نشرة السوق، لكن تعذرت المزامنة مع قاعدة البيانات السحابية.'
          : 'Saved locally and updated the Market board, but cloud database sync failed.'
      );
    } finally {
      setSavingPrice(false);
    }
  };

  const handleDeleteRefPrice = async (item: {
    docId?: string;
    historyId?: string;
    governorateId: string;
    cropId: string;
  }) => {
    try {
      if (onDeleteManualMarketPrice) {
        onDeleteManualMarketPrice(item);
      } else {
        removeLocalPriceHistoryEntry({
          id: item.historyId,
          priceDocId: item.docId,
          governorateId: item.governorateId,
          cropId: item.cropId,
        });
      }
      if (item.docId) {
        await deleteDoc(doc(db, 'referencePrices', item.docId));
      }
      onStatusMessage(isAr ? 'تم حذف السعر الاسترشادي الرسمي.' : 'Deleted official reference price.');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `referencePrices/${item.docId || item.historyId || 'unknown'}`
      );
    }
  };

  const handleToggleApproval = async (item: MarketListingRecord) => {
    setBusyListingId(item.id);
    const nextApproved = !item.isApproved;
    try {
      await updateMarketListing(item.id, {
        isApproved: nextApproved,
      });
      onListingsChanged?.();
      onStatusMessage(
        nextApproved
          ? isAr
            ? `تم اعتماد ونشر عرض "${item.sellerName}" في Supabase.`
            : `Approved and published "${item.sellerName}" in Supabase.`
          : isAr
            ? `تم إخفاء عرض "${item.sellerName}" وإعادته لقيد المراجعة.`
            : `Unpublished "${item.sellerName}".`
      );
    } catch (error) {
      const parsed = extractSupabaseError(error);
      onStatusMessage(
        isAr
          ? `فشل تحديث حالة العرض (${parsed.code}): ${parsed.message}`
          : `Failed to update listing (${parsed.code}): ${parsed.message}`
      );
    } finally {
      setBusyListingId(null);
    }
  };

  const handleToggleFeatured = async (item: MarketListingRecord) => {
    setBusyListingId(item.id);
    const nextFeatured = !item.isFeatured;
    try {
      await updateMarketListing(item.id, {
        isFeatured: nextFeatured,
      });
      onListingsChanged?.();
      onStatusMessage(
        nextFeatured
          ? isAr
            ? `تم تمييز "${item.sellerName}" في صدارة القائمة بإطار ذهبي ⭐.`
            : `Featured "${item.sellerName}" at the top of the exchange.`
          : isAr
            ? `تم إلغاء تمييز "${item.sellerName}".`
            : `Removed featured status from "${item.sellerName}".`
      );
    } catch (error) {
      const parsed = extractSupabaseError(error);
      onStatusMessage(
        isAr
          ? `فشل تمييز العرض (${parsed.code}): ${parsed.message}`
          : `Failed to update featured flag (${parsed.code}): ${parsed.message}`
      );
    } finally {
      setBusyListingId(null);
    }
  };

  const openEditListingModal = (item: MarketListingRecord) => {
    setEditError('');
    setEditingListing(item);
    setEditPriceSyp(
      typeof item.pricePerKgSyp === 'number' && item.pricePerKgSyp > 0
        ? String(item.pricePerKgSyp)
        : ''
    );
    setEditQtyTons(String(item.quantityTons || 1));
    setEditGovId(item.governorateId || 'damascus');
    setEditOfferStatus(getEffectiveOfferStatus(item));
  };

  const handleSaveListingEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingListing) return;
    setEditError('');
    const parsedPrice = editPriceSyp.trim() ? Number(editPriceSyp.replace(/,/g, '')) : 0;
    const parsedQty = Number(editQtyTons);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setEditError(isAr ? 'يرجى إدخال كمية صالحة بالطن.' : 'Enter a valid quantity in tons.');
      return;
    }
    if (editPriceSyp.trim() && (!Number.isFinite(parsedPrice) || parsedPrice <= 0)) {
      setEditError(isAr ? 'يرجى إدخال سعر صالح أكبر من صفر.' : 'Enter a valid price greater than zero.');
      return;
    }
    setEditSaving(true);
    try {
      await updateMarketListing(editingListing.id, {
        pricePerKgSyp: parsedPrice > 0 ? Math.round(parsedPrice) : undefined,
        quantityTons: Number(parsedQty.toFixed(2)),
        quantityLabel: `${Number(parsedQty.toFixed(2))} ${isAr ? 'طن' : 'Tons'}`,
        governorateId: editGovId,
        offerStatus: editOfferStatus,
      });
      const seller = editingListing.sellerName;
      setEditingListing(null);
      onListingsChanged?.();
      onStatusMessage(
        isAr
          ? `تم تعديل عرض "${seller}" وحفظه في Supabase.`
          : `Updated "${seller}" in Supabase.`
      );
    } catch (error) {
      const parsed = extractSupabaseError(error);
      setEditError(
        isAr
          ? `فشل التحديث (${parsed.code}): ${parsed.message}`
          : `Update failed (${parsed.code}): ${parsed.message}`
      );
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmDeleteListing = async () => {
    if (!deletingListing) return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await deleteMarketListing(deletingListing.id);
      const seller = deletingListing.sellerName;
      setDeletingListing(null);
      onListingsChanged?.();
      onStatusMessage(
        isAr ? `تم حذف عرض "${seller}" من Supabase.` : `Deleted "${seller}" from Supabase.`
      );
    } catch (error) {
      const parsed = extractSupabaseError(error);
      setDeleteError(
        isAr
          ? `فشل حذف العرض (${parsed.code}): ${parsed.message}`
          : `Failed to delete listing (${parsed.code}): ${parsed.message}`
      );
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 2,000-Ton Marketing Target Tracker + Quick Consumer Phone-Order Entry */}
      <div className="bg-emerald-950/80 border border-emerald-400/35 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>
                {isAr
                  ? 'مؤشر إنجاز هدف التصريف التسويقي (2,000 طن)'
                  : 'Marketing Dispatch Target Tracker (2,000 Tons)'}
              </span>
            </h3>
            <p className="text-xs text-emerald-100/75 mt-0.5">
              {isAr
                ? `يُحدّث تلقائياً من جميع الطلبات المسجلة (ذاتية، سريعة، وهاتفية) · سعر الصرف المعتمد: 1$ = ${safeExchangeRate} ل.س`
                : `Live sum of all recorded orders · Active FX: 1 USD = ${safeExchangeRate} SYP`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setQuickOpen((v) => !v)}
            className="h-9 px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            {quickOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>
              {isAr ? 'الإدخال السريع لطلبات المستهلكين' : 'Quick Consumer Order Entry'}
            </span>
          </button>
        </div>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs font-mono-tabular">
            <span className="text-white font-extrabold text-sm">
              {totalOrderedTons.toLocaleString('en-US')}{' '}
              <span className="text-emerald-200 font-semibold">
                / {ANNUAL_MARKETING_TARGET_TONS.toLocaleString('en-US')} {isAr ? 'طن' : 'T'}
              </span>
            </span>
            <span className="text-amber-200 font-extrabold">
              {targetProgressPct}% {isAr ? 'من الهدف' : 'achieved'} ·{' '}
              {isAr
                ? `المتبقي ${remainingTons.toLocaleString('en-US')} طن`
                : `${remainingTons.toLocaleString('en-US')}T remaining`}
            </span>
          </div>
          <div className="h-3 w-full rounded-full bg-white/10 overflow-hidden border border-white/15">
            <div
              className="h-full bg-emerald-400 transition-all duration-500"
              style={{ width: `${Math.max(targetProgressPct > 0 ? 2 : 0, targetProgressPct)}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-emerald-100/80 font-mono-tabular">
            <span>
              {isAr ? `إجمالي الطلبات: ${sortedOrders.length}` : `Total Orders: ${sortedOrders.length}`}
            </span>
            <span className="text-amber-200">
              {isAr ? `جديدة: ${newOrdersCount}` : `New: ${newOrdersCount}`}
            </span>
            <span className="text-emerald-300">
              {isAr ? `مكتملة: ${completedOrdersCount}` : `Completed: ${completedOrdersCount}`}
            </span>
          </div>
        </div>

        {/* Collapsible Quick Phone-Order Form */}
        {quickOpen && (
          <form
            onSubmit={(e) => void handleSubmitQuickOrder(e)}
            className="pt-4 border-t border-white/15 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-amber-200 flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5" />
                <span>
                  {isAr
                    ? 'تسجيل طلب هاتفي جديد (مع تثبيت سعر الصرف وتوليد ملخص واتساب)'
                    : 'Log Phone Order (Snapshots FX & Generates WhatsApp Summary)'}
                </span>
              </div>
              <span className="text-[11px] font-mono-tabular text-emerald-200/90">
                {isAr
                  ? `السعر الاسترشادي: ${formatUsd(Number(qResolvedRef.usdPerKg.toFixed(2)))}/كغ (${formatSypPrice(qResolvedRef.sypPerKg, true)})`
                  : `Ref: ${formatUsd(Number(qResolvedRef.usdPerKg.toFixed(2)))}/kg`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                required
                type="text"
                maxLength={120}
                value={qBuyerName}
                onChange={(e) => setQBuyerName(e.target.value)}
                placeholder={isAr ? 'اسم المشتري / الشركة *' : 'Buyer / Company *'}
                className="h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white placeholder:text-white/45"
              />
              <input
                required
                type="tel"
                dir="ltr"
                maxLength={32}
                value={qBuyerPhone}
                onChange={(e) => setQBuyerPhone(e.target.value)}
                placeholder="09xxxxxxxx"
                className="h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white font-mono-tabular placeholder:text-white/45"
              />
              <select
                value={qCrop}
                onChange={(e) => {
                  setQCrop(e.target.value as CropType);
                  setQVariety('');
                }}
                aria-label={isAr ? 'المحصول' : 'Crop'}
                className="h-9 px-2.5 rounded-lg bg-[#042316] border border-white/20 text-xs text-white font-semibold"
              >
                {CROP_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {isAr ? CROP_LABELS[c].ar : CROP_LABELS[c].en}
                  </option>
                ))}
              </select>
              <div>
                <input
                  type="text"
                  list="admin-quick-variety-list"
                  maxLength={80}
                  value={qVariety}
                  onChange={(e) => setQVariety(e.target.value)}
                  placeholder={isAr ? 'الصنف (اختياري)' : 'Variety (optional)'}
                  className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white placeholder:text-white/45"
                />
                <datalist id="admin-quick-variety-list">
                  {(CROP_VARIETY_PRESETS[qCrop] || []).map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
              <input
                required
                type="number"
                min={0.1}
                step="any"
                max={1000000}
                value={qQtyVal}
                onChange={(e) => setQQtyVal(e.target.value)}
                placeholder={isAr ? 'الكمية *' : 'Qty *'}
                className="h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white font-mono-tabular"
              />
              <select
                value={qQtyUnit}
                onChange={(e) => setQQtyUnit(e.target.value as 'ton' | 'kg')}
                aria-label={isAr ? 'وحدة الكمية' : 'Quantity unit'}
                className="h-9 px-2.5 rounded-lg bg-[#042316] border border-white/20 text-xs text-white font-semibold"
              >
                <option value="ton">{isAr ? 'طن' : 'Ton'}</option>
                <option value="kg">{isAr ? 'كغ' : 'kg'}</option>
              </select>
              <select
                value={qOriginGov}
                onChange={(e) => setQOriginGov(e.target.value)}
                aria-label={isAr ? 'المحافظة المصدرة' : 'Origin governorate'}
                className="h-9 px-2.5 rounded-lg bg-[#042316] border border-white/20 text-xs text-white"
              >
                {SYRIA_GOVERNORATES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {isAr ? `من: ${g.nameAr}` : `From: ${g.nameEn}`}
                  </option>
                ))}
              </select>
              <select
                value={qDestGov}
                onChange={(e) => setQDestGov(e.target.value)}
                aria-label={isAr ? 'المحافظة الوجهة' : 'Destination governorate'}
                className="h-9 px-2.5 rounded-lg bg-[#042316] border border-white/20 text-xs text-white"
              >
                {SYRIA_GOVERNORATES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {isAr ? `إلى: ${g.nameAr}` : `To: ${g.nameEn}`}
                  </option>
                ))}
              </select>
              <select
                value={qGrade}
                onChange={(e) => setQGrade(e.target.value as MarketQualityGrade)}
                aria-label={isAr ? 'درجة الفرز' : 'Quality grade'}
                className="h-9 px-2.5 rounded-lg bg-[#042316] border border-white/20 text-xs text-white"
              >
                {(Object.keys(QUALITY_GRADE_META) as MarketQualityGrade[]).map((g) => (
                  <option key={g} value={g}>
                    {isAr ? QUALITY_GRADE_META[g].ar : QUALITY_GRADE_META[g].en}
                  </option>
                ))}
              </select>
              <select
                value={qPackaging}
                onChange={(e) => setQPackaging(e.target.value)}
                aria-label={isAr ? 'نوع التعبئة' : 'Packaging type'}
                className="h-9 px-2.5 rounded-lg bg-[#042316] border border-white/20 text-xs text-white"
              >
                {PACKAGING_OPTIONS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {isAr ? p.ar : p.en}
                  </option>
                ))}
              </select>
            </div>

            {/* Pricing Mode & Currency Cell */}
            <div className="p-3 rounded-xl bg-black/20 border border-white/10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['market_day', 'fixed', 'range'] as MarketPricingMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleQuickPricingMode(mode)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                        qPricingMode === mode
                          ? 'bg-emerald-400 text-[#052E1C]'
                          : 'bg-white/10 text-white/80 hover:bg-white/20'
                      }`}
                    >
                      {isAr ? PRICING_MODE_META[mode].ar : PRICING_MODE_META[mode].en}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1 bg-[#042316] border border-white/15 rounded-lg p-0.5">
                  {(['USD', 'SYP'] as MarketPriceCurrency[]).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => handleQuickCurrencyToggle(cur)}
                      className={`px-2.5 py-1 rounded text-[11px] font-extrabold font-mono-tabular cursor-pointer ${
                        qCurrency === cur
                          ? 'bg-amber-400 text-[#052E1C]'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {qPricingMode !== 'market_day' && (
                  <input
                    required
                    type="number"
                    min={0.01}
                    step="any"
                    value={qPriceMin}
                    onChange={(e) => setQPriceMin(e.target.value)}
                    placeholder={
                      qPricingMode === 'range'
                        ? isAr ? `من (${qCurrency}/كغ)` : `Min (${qCurrency}/kg)`
                        : isAr ? `السعر (${qCurrency}/كغ)` : `Price (${qCurrency}/kg)`
                    }
                    className="h-9 px-3 rounded-lg bg-[#042316] border border-amber-400/40 text-xs text-white font-mono-tabular"
                  />
                )}
                {qPricingMode === 'range' && (
                  <input
                    required
                    type="number"
                    min={0.01}
                    step="any"
                    value={qPriceMax}
                    onChange={(e) => setQPriceMax(e.target.value)}
                    placeholder={isAr ? `إلى (${qCurrency}/كغ)` : `Max (${qCurrency}/kg)`}
                    className="h-9 px-3 rounded-lg bg-[#042316] border border-amber-400/40 text-xs text-white font-mono-tabular"
                  />
                )}
                <select
                  value={qValidity}
                  onChange={(e) => setQValidity(e.target.value as MarketPriceValidity)}
                  aria-label={isAr ? 'صلاحية السعر' : 'Price validity'}
                  className="h-9 px-2.5 rounded-lg bg-[#042316] border border-white/20 text-xs text-white"
                >
                  {(Object.keys(PRICE_VALIDITY_META) as MarketPriceValidity[]).map((v) => (
                    <option key={v} value={v}>
                      {isAr ? `صلاحية: ${PRICE_VALIDITY_META[v].ar}` : PRICE_VALIDITY_META[v].en}
                    </option>
                  ))}
                </select>
                <input
                  type="datetime-local"
                  value={qPickupDateTime}
                  onChange={(e) => setQPickupDateTime(e.target.value)}
                  aria-label={isAr ? 'موعد الاستلام' : 'Pickup date/time'}
                  className="h-9 px-2.5 rounded-lg bg-[#042316] border border-white/20 text-xs text-white font-mono-tabular"
                />
                <select
                  value={qRecurring}
                  onChange={(e) => setQRecurring(e.target.value as MarketRecurringContract)}
                  aria-label={isAr ? 'التعاقد الدوري' : 'Recurring contract'}
                  className="h-9 px-2.5 rounded-lg bg-[#042316] border border-white/20 text-xs text-white"
                >
                  {(Object.keys(RECURRING_META) as MarketRecurringContract[]).map((r) => (
                    <option key={r} value={r}>
                      {isAr ? RECURRING_META[r].ar : RECURRING_META[r].en}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={qTransportChoice === 'partner' ? `partner:${qTransportId}` : qTransportChoice}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v.startsWith('partner:')) {
                    setQTransportChoice('partner');
                    setQTransportId(v.slice('partner:'.length));
                  } else {
                    setQTransportChoice(v as MarketTransportChoice);
                    setQTransportId('');
                  }
                }}
                aria-label={isAr ? 'خيار النقل' : 'Transport option'}
                className="h-9 px-2.5 rounded-lg bg-[#042316] border border-white/20 text-xs text-white"
              >
                <option value="elso_assigned">
                  {isAr ? 'تنسيق نقل معتمد عبر ELSO' : 'ELSO Assigned Transport'}
                </option>
                {approvedTransportOptions.map((tp) => (
                  <option key={tp.id} value={`partner:${tp.id}`}>
                    {tp.displayName} ({isAr ? getGovernorateById(tp.governorateId).nameAr : getGovernorateById(tp.governorateId).nameEn})
                  </option>
                ))}
                <option value="self_pickup">
                  {isAr ? 'استلام ذاتي ($0 شحن)' : 'Self Pickup ($0 shipping)'}
                </option>
              </select>

              <input
                type="text"
                maxLength={300}
                value={qNotes}
                onChange={(e) => setQNotes(e.target.value)}
                placeholder={isAr ? 'ملاحظات الطلب الهاتفي (اختياري)' : 'Phone order notes (optional)'}
                className="h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white placeholder:text-white/45 sm:col-span-2"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-100">
              <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={qIncludeSortingWaxing}
                  onChange={(e) => setQIncludeSortingWaxing(e.target.checked)}
                  className="w-3.5 h-3.5 accent-emerald-400 rounded"
                />
                <span>
                  {isAr
                    ? `فرز وتوضيب وتشميع (${DEFAULT_SORTING_WAXING_SYP_PER_KG} ل.س/كغ · 4,000 ل.س/طن)`
                    : `Sorting & waxing (${DEFAULT_SORTING_WAXING_SYP_PER_KG} SYP/kg)`}
                </span>
              </label>
              {qEstimate.estimatedCrates > 0 && (
                <span className="font-mono-tabular text-amber-200 font-bold">
                  {isAr
                    ? `~${qEstimate.estimatedCrates} عبوة · فارغ ${qEstimate.tareWeightKg} كغ · قائم ${qEstimate.grossWeightKg} كغ`
                    : `~${qEstimate.estimatedCrates} crates · Tare ${qEstimate.tareWeightKg} kg`}
                </span>
              )}
            </div>

            {/* Manual Commission Override Control (Optional for Admin) */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/20 border border-amber-400/25 px-3 py-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2 text-amber-100">
                <span className="font-bold">
                  {isAr
                    ? `نسبة عمولة منصة ELSO (تلقائي حسب الكمية: ${qEstimate.autoCommissionPct}%)`
                    : `ELSO Commission % (auto by volume: ${qEstimate.autoCommissionPct}%)`}
                </span>
                <span className="text-[10px] text-white/60">
                  {isAr ? '<20 طن: 5% · 20–100 طن: 3% · >100 طن: 2%' : '<20t: 5% · 20–100t: 3% · >100t: 2%'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <label htmlFor="admin-quick-comm-pct" className="text-[10px] text-white/75 font-semibold">
                  {isAr ? 'تعديل يدوي (%):' : 'Override (%):'}
                </label>
                <input
                  id="admin-quick-comm-pct"
                  type="number"
                  min={0}
                  max={100}
                  step="0.25"
                  dir="ltr"
                  value={qManualCommissionPct}
                  onChange={(e) => setQManualCommissionPct(e.target.value)}
                  placeholder={String(qEstimate.autoCommissionPct)}
                  className="w-20 h-7 px-2 rounded-lg bg-[#042316] border border-amber-400/40 text-xs font-mono-tabular font-bold text-amber-200 placeholder:text-amber-200/50"
                />
                {qManualCommissionPct.trim() !== '' && (
                  <button
                    type="button"
                    onClick={() => setQManualCommissionPct('')}
                    className="h-7 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white cursor-pointer"
                  >
                    {isAr ? 'تلقائي' : 'Auto'}
                  </button>
                )}
              </div>
            </div>

            {/* Live Invoice Strip & Submit */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-tabular text-emerald-100">
                <span>
                  {isAr ? 'البضاعة:' : 'Goods:'} <strong>{formatUsd(qEstimate.goodsSubtotalUsd)}</strong>
                </span>
                {qEstimate.sortingWaxingCostSyp > 0 && (
                  <span>
                    {isAr ? 'فرز وتشميع:' : 'Sort/Wax:'}{' '}
                    <strong>{formatSypPrice(qEstimate.sortingWaxingCostSyp, isAr)}</strong>
                  </span>
                )}
                <span>
                  {isAr ? 'النقل:' : 'Ship:'} <strong>{formatUsd(qEstimate.shippingCostUsd)}</strong>
                </span>
                <span className="text-amber-200">
                  {isAr
                    ? `عمولة ${qEstimate.commissionPct}%${qEstimate.isManualCommission ? ' (يدوي)' : ''}:`
                    : `Fee ${qEstimate.commissionPct}%:`}{' '}
                  <strong>{formatUsd(qEstimate.commission2PercentUsd)}</strong>
                </span>
                <span className="text-emerald-300 font-extrabold text-xs">
                  {isAr ? 'الإجمالي:' : 'Total:'} {formatUsd(qEstimate.grandTotalUsd)} ({formatSypPrice(qEstimate.grandTotalSyp, isAr)})
                </span>
              </div>
              <button
                type="submit"
                disabled={qSaving}
                className="h-9 px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#052E1C] text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {qSaving
                  ? isAr ? 'جاري الحفظ والتوليد...' : 'Saving...'
                  : isAr ? 'حفظ الطلب وتوليد رسالة واتساب' : 'Save & Generate WhatsApp'}
              </button>
            </div>

            {qError && <p className="text-xs font-bold text-red-300">{qError}</p>}
          </form>
        )}

        {/* Generated WhatsApp Summary Box */}
        {lastQuickSummary && (
          <div className="p-4 rounded-xl bg-[#042316] border border-emerald-400/50 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isAr
                    ? `رسالة ملخص جاهزة للمشتري "${lastQuickSummary.buyerName}"`
                    : `Ready WhatsApp summary for "${lastQuickSummary.buyerName}"`}
                </span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyText(lastQuickSummary.text)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#052E1C] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  {lastSummaryCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{lastSummaryCopied ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ الرسالة' : 'Copy Message')}</span>
                </button>
                {(() => {
                  const quickWaUrl = lastQuickSummary.buyerPhone
                    ? buildWhatsAppUrl(lastQuickSummary.buyerPhone, lastQuickSummary.text)
                    : null;
                  if (!quickWaUrl) return null;
                  return (
                    <a
                      href={quickWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-300" />
                      <span>{isAr ? 'إرسال عبر واتساب' : 'Send WhatsApp'}</span>
                    </a>
                  );
                })()}
                <button
                  type="button"
                  onClick={() =>
                    setContractTarget({
                      sourceType: 'market_order',
                      sourceId: lastQuickSummary.orderId,
                      referenceLabel: lastQuickSummary.orderId.slice(0, 10),
                      partyName: lastQuickSummary.buyerName,
                      partyPhone: lastQuickSummary.buyerPhone,
                      cropOrItem: lastQuickSummary.cropLabel,
                      quantityTons: lastQuickSummary.quantityTons,
                      quantityText: lastQuickSummary.quantityText,
                      priceText: lastQuickSummary.priceText,
                      commissionPct: lastQuickSummary.commissionPct,
                      commissionAmountText: lastQuickSummary.commissionText,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileSignature className="w-3.5 h-3.5" />
                  <span>
                    {signedSourceIds[lastQuickSummary.orderId]
                      ? isAr ? 'عرض العقد الموقّع' : 'View Contract'
                      : isAr ? 'عقد وتوقيع باللمس' : 'Sign Contract'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setLastQuickSummary(null)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-white/60 cursor-pointer"
                  aria-label={isAr ? 'إغلاق الملخص' : 'Close summary'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <pre
              dir="rtl"
              className="text-[11px] leading-relaxed text-white/90 whitespace-pre-wrap font-sans bg-black/25 rounded-lg p-3 border border-white/10 max-h-52 overflow-y-auto"
            >
              {lastQuickSummary.text}
            </pre>
          </div>
        )}
      </div>

      {/* Live Quantity Reservation Notifications (Deal Flow Proof) */}
      <div className="bg-amber-500/10 border border-amber-400/35 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {isAr
                  ? 'إشعارات طلبات التوريد وحجوزات الكميات'
                  : 'Supply Orders & Quantity Reservations'}
              </span>
              {newOrdersCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-400 text-[#052E1C] text-[11px] font-extrabold font-mono-tabular">
                  {isAr ? `${newOrdersCount} جديد` : `${newOrdersCount} new`}
                </span>
              )}
            </h3>
            <p className="text-xs text-white/70 mt-0.5">
              {isAr
                ? 'سجل فوري محمي للمشرفة العليا يوثّق اللقطة المالية وسعر الصرف لحظة إنشاء كل طلب (مع إخفاء أرقام المزارعين والنقل عن الزوار).'
                : 'Super Admin-only ledger with historical FX snapshot and privacy-protected phone numbers.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular font-bold">
            <span className="text-white/85">
              {isAr ? `${sortedOrders.length} طلب` : `${sortedOrders.length} orders`}
            </span>
            {totalEstimatedDealsSyp > 0 && (
              <span className="text-amber-200">
                {isAr
                  ? `قيمة تقديرية: ${formatSypPrice(totalEstimatedDealsSyp, true)}`
                  : `Est. Volume: ${formatSypPrice(totalEstimatedDealsSyp, false)}`}
              </span>
            )}
          </div>
        </div>

        {sortedOrders.length === 0 ? (
          <div className="p-6 text-center rounded-xl bg-white/5 border border-white/10 text-xs text-white/65">
            {isAr
              ? 'لا توجد طلبات مسجلة بعد. ستظهر هنا فوراً من الواجهة أو من أداة الإدخال الهاتفي السريع أعلاه.'
              : 'No orders recorded yet.'}
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[520px] overflow-y-auto pe-1">
            {sortedOrders.map((order) => {
              const cropMeta = getExchangeCropMeta(order.crop);
              const gov = getGovernorateById(order.governorateId);
              const qtyText =
                order.quantityUnit === 'ton'
                  ? `${order.quantityValue} ${isAr ? 'طن' : 'T'}`
                  : order.quantityUnit === 'box'
                    ? `${order.quantityValue.toLocaleString('en-US')} ${isAr ? 'صندوق' : 'boxes'}`
                    : `${order.quantityValue.toLocaleString('en-US')} ${isAr ? 'كغ' : 'kg'}`;
              const isBusyOrder = busyOrderId === order.id;
              const orderSummaryText = buildOrderWhatsAppSummary(order);
              const sellerWa = order.sellerPhone
                ? buildWhatsAppUrl(
                    order.sellerPhone,
                    `مرحباً ${order.sellerName}، متابعة من إدارة المنصة بخصوص طلب الحجز من المشتري ${order.buyerName} (${qtyText} ${cropMeta.ar}).`
                  )
                : null;
              const buyerWa = order.buyerPhone
                ? buildWhatsAppUrl(order.buyerPhone, orderSummaryText)
                : null;

              const trackLabel =
                order.orderTrack === 'quick_direct'
                  ? isAr ? 'تواصل سريع' : 'Quick Direct'
                  : order.orderTrack === 'admin_quick'
                    ? isAr ? 'إدخال هاتفي' : 'Admin Phone'
                    : order.orderTrack === 'self_service'
                      ? isAr ? 'طلب ذاتي' : 'Self Service'
                      : null;

              return (
                <div
                  key={order.id}
                  className={`p-3.5 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                    order.status === 'new'
                      ? 'bg-amber-400/15 border-amber-300/50'
                      : 'bg-white/5 border-white/12'
                  }`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-extrabold text-white text-sm">
                        {order.buyerName}
                      </span>
                      <span className="text-white/60">←</span>
                      <span className="font-bold text-emerald-200">{order.sellerName}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          order.status === 'new'
                            ? 'bg-amber-400 text-[#052E1C]'
                            : order.status === 'contacted'
                              ? 'bg-sky-500/25 text-sky-200 border border-sky-400/35'
                              : 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/35'
                        }`}
                      >
                        {order.status === 'new'
                          ? isAr ? 'جديد' : 'New'
                          : order.status === 'contacted'
                            ? isAr ? 'تم التواصل' : 'Contacted'
                            : isAr ? 'مكتمل' : 'Completed'}
                      </span>
                      {trackLabel && (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            order.orderTrack === 'quick_direct'
                              ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                              : order.orderTrack === 'admin_quick'
                                ? 'bg-purple-500/20 text-purple-200 border border-purple-400/35'
                                : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                          }`}
                        >
                          {trackLabel}
                        </span>
                      )}
                      {order.recurringContract && order.recurringContract !== 'none' && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-200 border border-amber-400/35 inline-flex items-center gap-1">
                          <Repeat className="w-2.5 h-2.5" />
                          <span>{isAr ? RECURRING_META[order.recurringContract].ar : RECURRING_META[order.recurringContract].en}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/80">
                      <span className="font-bold text-amber-200">
                        {isAr ? cropMeta.ar : cropMeta.en}
                        {order.cropVariety ? ` (${order.cropVariety})` : ''} — {qtyText}
                      </span>
                      <span className="font-mono-tabular font-bold text-emerald-300">
                        {order.estimatedTotalSyp > 0
                          ? formatSypPrice(order.estimatedTotalSyp, isAr)
                          : isAr ? 'حسب الاتفاق' : 'Negotiable'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-white/65">
                        <MapPin className="w-3 h-3" />
                        {isAr ? gov.nameAr : gov.nameEn}
                        {order.destinationGovId
                          ? ` ← ${isAr ? getGovernorateById(order.destinationGovId).nameAr : getGovernorateById(order.destinationGovId).nameEn}`
                          : ''}
                        {order.regionName ? ` — ${order.regionName}` : ''}
                      </span>
                    </div>

                    {/* Specs, Pricing Mode, Transport & FX Historical Snapshot */}
                    {(order.qualityGrade ||
                      order.packagingType ||
                      order.pickupDateTime ||
                      order.pricingMode ||
                      order.transportPartnerName ||
                      typeof order.exchangeRateAtOrder === 'number') && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/75">
                        {order.qualityGrade && (
                          <span>
                            {isAr ? QUALITY_GRADE_META[order.qualityGrade].ar : QUALITY_GRADE_META[order.qualityGrade].en}
                          </span>
                        )}
                        {order.packagingType && <span>{order.packagingType}</span>}
                        {order.pickupDateTime && (
                          <span className="font-mono-tabular text-sky-200">
                            {isAr ? 'استلام:' : 'Pickup:'} {order.pickupDateTime.replace('T', ' ')}
                          </span>
                        )}
                        {order.pricingMode && (
                          <span className="text-amber-100/90">
                            {isAr ? PRICING_MODE_META[order.pricingMode].ar : PRICING_MODE_META[order.pricingMode].en}
                            {order.pricingMode === 'range' &&
                            typeof order.targetPriceMinUsd === 'number' &&
                            typeof order.targetPriceMaxUsd === 'number'
                              ? ` ($${order.targetPriceMinUsd.toFixed(2)}–$${order.targetPriceMaxUsd.toFixed(2)})`
                              : typeof order.targetPriceMinUsd === 'number' && order.pricingMode === 'fixed'
                                ? ` ($${order.targetPriceMinUsd.toFixed(2)}/كغ)`
                                : ''}
                            {order.priceValidity
                              ? ` · ${isAr ? PRICE_VALIDITY_META[order.priceValidity].ar : PRICE_VALIDITY_META[order.priceValidity].en}`
                              : ''}
                          </span>
                        )}
                        {order.transportPartnerName && (
                          <span className="inline-flex items-center gap-1 text-emerald-200/90">
                            <Truck className="w-3 h-3" />
                            <span>{order.transportPartnerName}</span>
                          </span>
                        )}
                        {typeof order.exchangeRateAtOrder === 'number' && (
                          <span className="font-mono-tabular text-white/60">
                            {isAr
                              ? `صرف اللقطة: 1$=${order.exchangeRateAtOrder}`
                              : `FX: 1$=${order.exchangeRateAtOrder}`}
                          </span>
                        )}
                      </div>
                    )}

                    {(typeof order.goodsSubtotalUsd === 'number' ||
                      typeof order.shippingCostUsd === 'number' ||
                      typeof order.commission2PercentUsd === 'number') && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono-tabular text-emerald-100/80">
                        {typeof order.goodsSubtotalUsd === 'number' && (
                          <span>
                            {isAr ? 'البضاعة:' : 'Goods:'} {formatUsd(order.goodsSubtotalUsd)}
                          </span>
                        )}
                        {typeof order.shippingCostUsd === 'number' && (
                          <span>
                            {isAr ? 'الشحن:' : 'Ship:'} {formatUsd(order.shippingCostUsd)}
                          </span>
                        )}
                        {typeof order.commission2PercentUsd === 'number' && (() => {
                          const ordPct = inferCommissionPctFromOrder(order);
                          return (
                            <span className="text-amber-200 font-bold">
                              {isAr ? `عمولة ${ordPct}%:` : `${ordPct}% Fee:`} {formatUsd(order.commission2PercentUsd)}
                            </span>
                          );
                        })()}
                        {typeof order.grandTotalUsd === 'number' && (
                          <span className="text-emerald-300 font-extrabold">
                            {isAr ? 'الإجمالي:' : 'Total:'} {formatUsd(order.grandTotalUsd)}
                          </span>
                        )}
                      </div>
                    )}

                    {(order.buyerPhone || order.notes) && (
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-white/65">
                        {order.buyerPhone && <span dir="ltr" className="font-mono-tabular">{order.buyerPhone}</span>}
                        {order.notes && <span>{order.notes}</span>}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const ordPct = inferCommissionPctFromOrder(order);
                        setContractTarget({
                          sourceType: 'market_order',
                          sourceId: order.id,
                          referenceLabel: order.id.slice(0, 10),
                          partyName: order.buyerName,
                          partyPhone: order.buyerPhone,
                          cropOrItem: `${isAr ? cropMeta.ar : cropMeta.en}${order.cropVariety ? ` (${order.cropVariety})` : ''}`,
                          quantityTons: order.quantityKg > 0 ? order.quantityKg / 1000 : 0,
                          quantityText: qtyText,
                          priceText:
                            typeof order.grandTotalUsd === 'number' && order.grandTotalUsd > 0
                              ? `${formatUsd(order.grandTotalUsd)} (${formatSypPrice(order.grandTotalSyp || order.estimatedTotalSyp, isAr)})`
                              : order.estimatedTotalSyp > 0
                                ? formatSypPrice(order.estimatedTotalSyp, isAr)
                                : isAr ? 'حسب الاتفاق' : 'Negotiable',
                          commissionPct: ordPct,
                          commissionAmountText:
                            typeof order.commission2PercentUsd === 'number' && order.commission2PercentUsd > 0
                              ? `${formatUsd(order.commission2PercentUsd)}`
                              : '',
                        });
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer border transition-colors ${
                        signedSourceIds[order.id]
                          ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/35'
                          : 'bg-amber-400/20 border-amber-400/50 text-amber-200 hover:bg-amber-400/35'
                      }`}
                      title={isAr ? 'عقد وساطة وتوقيع باللمس' : 'Brokerage Contract & Signature'}
                    >
                      <FileSignature className="w-3 h-3" />
                      <span>
                        {signedSourceIds[order.id]
                          ? isAr ? 'موقّع' : 'Signed'
                          : isAr ? 'عقد وتوقيع' : 'Contract'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const tons = order.quantityKg > 0 ? order.quantityKg / 1000 : 0;
                        const govName = isAr ? getGovernorateById(order.governorateId).nameAr : getGovernorateById(order.governorateId).nameEn;
                        const cropFull = `${isAr ? cropMeta.ar : cropMeta.en}${order.cropVariety ? ` (${order.cropVariety})` : ''}`;
                        const goodsUsd = Number(order.goodsSubtotalUsd) || 0;
                        const unitSypKg = Number(order.unitPriceSypKg) || 0;
                        const useUsd = goodsUsd > 0 && tons > 0;
                        const pricePerTon = useUsd
                          ? goodsUsd / tons
                          : unitSypKg > 0
                            ? unitSypKg * 1000
                            : tons > 0 && Number(order.estimatedTotalSyp) > 0
                              ? Number(order.estimatedTotalSyp) / tons
                              : 0;
                        const ordPct = inferCommissionPctFromOrder(order);
                        setPrintableDeal({
                          referenceLabel: `ELSO-ORD-${order.id.slice(0, 6).toUpperCase()}`,
                          contractDate: extractDealDateIso(order.createdAt),
                          governorateName: `${govName}${order.regionName ? ` — ${order.regionName}` : ''}`,
                          cropAndVariety: cropFull,
                          quantityTons: tons,
                          priceCurrency: useUsd ? 'USD' : 'SYP',
                          pricePerTon,
                          totalValueOverride: useUsd ? goodsUsd : Number(order.estimatedTotalSyp) || 0,
                          commissionPctOverride: ordPct,
                          secondPartyName: order.buyerName || order.sellerName || '',
                          secondPartyRole: 'merchant',
                          secondPartyAddress: `${govName}${order.regionName ? ` — ${order.regionName}` : ''}`,
                        });
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-400/20 hover:bg-emerald-400/35 border border-emerald-300/50 text-emerald-100 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      title={isAr ? 'إنشاء وطباعة عقد وساطة' : 'Create & Print Brokerage Contract'}
                    >
                      <Printer className="w-3 h-3 shrink-0" />
                      <span>{isAr ? 'إنشاء وطباعة عقد وساطة' : 'Print Contract'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(orderSummaryText, order.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      title={isAr ? 'نسخ ملخص واتساب' : 'Copy WhatsApp summary'}
                    >
                      {copiedOrderId === order.id ? (
                        <Check className="w-3 h-3 text-emerald-300" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedOrderId === order.id ? (isAr ? 'تم' : 'Copied') : (isAr ? 'ملخص' : 'Summary')}</span>
                    </button>
                    {buyerWa && (
                      <a
                        href={buyerWa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>{isAr ? 'مشتري' : 'Buyer'}</span>
                      </a>
                    )}
                    {sellerWa && (
                      <a
                        href={sellerWa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>{isAr ? 'مزارع' : 'Seller'}</span>
                      </a>
                    )}
                    <select
                      disabled={isBusyOrder}
                      value={order.status}
                      onChange={(e) =>
                        void handleUpdateOrderStatus(order, e.target.value as MarketOrderStatus)
                      }
                      aria-label={isAr ? 'تحديث حالة الطلب' : 'Order status'}
                      className="h-7 px-2 rounded-lg bg-[#042316] border border-white/20 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <option value="new">{isAr ? 'جديد' : 'New'}</option>
                      <option value="contacted">{isAr ? 'تم التواصل' : 'Contacted'}</option>
                      <option value="completed">{isAr ? 'مكتمل' : 'Completed'}</option>
                    </select>
                    <button
                      type="button"
                      disabled={isBusyOrder}
                      onClick={() => void handleDeleteOrder(order)}
                      className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200 cursor-pointer disabled:opacity-60"
                      aria-label={isAr ? 'حذف الحجز' : 'Delete order'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Google Sheets CSV Auto-Sync Settings Card */}
      {onSaveMarketPricesCsvUrl && (
        <div className="bg-emerald-500/10 border border-emerald-400/35 rounded-2xl p-5 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>
                  {isAr
                    ? 'ربط جدول أسعار المحاصيل (Google Sheets CSV)'
                    : 'Link Crop Prices Sheet (Google Sheets CSV)'}
                </span>
              </h3>
              <p className="text-xs text-white/75 mt-0.5 leading-relaxed">
                {isAr
                  ? 'انشر جدولك في Google Sheets عبر: ملف ← مشاركة ← النشر على الويب ← CSV، ثم الصق الرابط هنا لتتحدّث نشرة الأسعار اليومية في البورصة تلقائياً.'
                  : 'Publish your Google Sheet as CSV (File → Share → Publish to web → CSV) and paste the link here for automatic live updates.'}
              </p>
            </div>
            {marketPricesCsvUrl && (
              <a
                href={marketPricesCsvUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-emerald-200"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{isAr ? 'فتح رابط CSV' : 'Open CSV'}</span>
              </a>
            )}
          </div>

          <form onSubmit={(e) => void handleSaveCsvLink(e)} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="url"
              dir="ltr"
              maxLength={500}
              value={csvUrlDraft}
              onChange={(e) => setCsvUrlDraft(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv"
              aria-label={isAr ? 'رابط جدول أسعار المحاصيل (Google Sheets CSV)' : 'Google Sheets CSV URL'}
              className="flex-1 h-10 px-3 rounded-lg bg-[#042316] border border-emerald-400/40 text-xs font-mono-tabular text-white placeholder:text-white/40"
            />
            <button
              type="submit"
              disabled={savingCsvUrl}
              className="h-10 px-5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#052E1C] text-xs font-extrabold cursor-pointer disabled:opacity-60 shrink-0"
            >
              {savingCsvUrl
                ? isAr
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : isAr
                  ? 'حفظ الرابط وتفعيله'
                  : 'Save & Sync URL'}
            </button>
          </form>

          {csvUrlError && (
            <p className="text-xs font-bold text-red-300">{csvUrlError}</p>
          )}

          <p className="text-[11px] text-emerald-100/80 leading-relaxed">
            {isAr
              ? 'ترتيب الأعمدة الثمانية المدعوم تلقائياً: (1) المحافظة · (2) المنطقة / الصنف · (3) المحصول · (4) السعر الأدنى (ل.س جديدة) · (5) السعر الأعلى (ل.س جديدة) · (6) وحدة القياس · (7) ملاحظات الجودة والطن · (8) تاريخ التحديث.'
              : 'Expected 8 columns: Governorate, Region/Variety, Crop, Min Price, Max Price, Unit, Quality Notes, Updated Date.'}
          </p>
        </div>
      )}

      {/* Official Reference Prices Manager */}
      <div className="bg-white/5 border border-white/15 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Scale className="w-4 h-4 text-amber-300" />
              <span>
                {isAr
                  ? 'إدارة البورصة والأسعار · تحديث السعر الاسترشادي الرسمي (ل.س / كغ)'
                  : 'Exchange & Prices · Official Reference Price Manager (SYP / kg)'}
              </span>
            </h3>
            <p className="text-xs text-white/65 mt-0.5">
              {isAr
                ? 'تظهر هذه الأسعار فوراً في لوحة الأسعار المرجعية الهجينة أعلى قسم البورصة وتُقارن بمتوسط عروض المزارعين.'
                : 'These benchmark prices appear immediately in the Hybrid Reference Price Board.'}
            </p>
          </div>
          <span className="text-xs font-mono-tabular text-amber-200 font-bold">
            {isAr ? `${mergedAdminPrices.length} سعر رسمي مُسجّل` : `${mergedAdminPrices.length} saved`}
          </span>
        </div>

        <form
          onSubmit={handleSaveOfficialPrice}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          <select
            value={priceGov}
            onChange={(e) => {
              setPriceGov(e.target.value);
              setPriceRegion('');
            }}
            aria-label={isAr ? 'المحافظة' : 'Governorate'}
            className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-semibold"
          >
            {SYRIA_GOVERNORATES.map((g) => (
              <option key={g.id} value={g.id}>
                {isAr ? g.nameAr : g.nameEn}
              </option>
            ))}
          </select>

          <div>
            <input
              type="text"
              list="admin-region-suggestions"
              maxLength={80}
              value={priceRegion}
              onChange={(e) => setPriceRegion(e.target.value)}
              placeholder={
                isAr
                  ? 'المنطقة / الريف (مثال: بانياس، جبلة، سهل الغاب)'
                  : 'District / Area (optional)'
              }
              aria-label={isAr ? 'المنطقة / الريف' : 'District / Area'}
              className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white placeholder:text-white/40"
            />
            <datalist id="admin-region-suggestions">
              {suggestedRegions.map((reg) => (
                <option key={reg} value={reg} />
              ))}
            </datalist>
          </div>

          <select
            value={priceCrop}
            onChange={(e) => setPriceCrop(e.target.value)}
            aria-label={isAr ? 'المحصول' : 'Crop'}
            className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-semibold"
          >
            {EXCHANGE_CROPS.map((c) => (
              <option key={c.id} value={c.id}>
                {isAr ? c.ar : c.en}
              </option>
            ))}
          </select>

          {priceCrop === 'other' && (
            <input
              required
              type="text"
              minLength={2}
              maxLength={80}
              value={customCropName}
              onChange={(e) => setCustomCropName(e.target.value)}
              placeholder={isAr ? 'اكتب اسم المحصول يدوياً *' : 'Enter custom crop name *'}
              aria-label={isAr ? 'اسم المحصول المخصص' : 'Custom crop name'}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-amber-400/50 text-sm text-white placeholder:text-white/45"
            />
          )}

          <input
            required
            type="number"
            min={1}
            max={100000000}
            step="any"
            value={officialPrice}
            onChange={(e) => setOfficialPrice(e.target.value)}
            placeholder={isAr ? 'السعر الرسمي (ل.س / كغ)' : 'Official price (SYP/kg)'}
            aria-label={isAr ? 'السعر الرسمي بالجملة' : 'Official wholesale price'}
            className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-mono-tabular placeholder:text-white/40"
          />

          <input
            required
            type="date"
            value={priceDate}
            onChange={(e) => setPriceDate(e.target.value)}
            aria-label={isAr ? 'تاريخ النشرة' : 'Bulletin date'}
            className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-mono-tabular"
          />

          <button
            type="submit"
            disabled={savingPrice}
            className="h-10 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold cursor-pointer disabled:opacity-60"
          >
            {savingPrice
              ? isAr
                ? 'جاري الحفظ...'
                : 'Saving...'
              : isAr
                ? 'حفظ السعر الرسمي'
                : 'Save Official Price'}
          </button>
        </form>

        {priceError && (
          <p className="text-xs font-bold text-red-300">{priceError}</p>
        )}

        {mergedAdminPrices.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full text-xs">
              <thead className="bg-white/5 text-white/70">
                <tr>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'المحافظة / المنطقة' : 'Gov / District'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'المحصول' : 'Crop'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'السعر الرسمي (ل.س/كغ)' : 'Official (SYP/kg)'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'تاريخ التحديث' : 'Updated'}</th>
                  <th className="py-2.5 px-3 text-end">{isAr ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {mergedAdminPrices.map((rp) => {
                  return (
                    <tr key={rp.rowKey} className="hover:bg-white/5">
                      <td className="py-2.5 px-3 font-bold text-white">
                        {isAr ? rp.governorateNameAr : rp.governorateNameEn}
                        {rp.regionOrVariety ? (
                          <span className="text-emerald-200/85 font-semibold"> — {rp.regionOrVariety}</span>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3 text-emerald-200 font-semibold">
                        <div>{isAr ? rp.cropLabelAr : rp.cropLabelEn}</div>
                        {rp.qualityNotes && (
                          <div className="text-[10px] text-white/55 font-normal">{rp.qualityNotes}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular font-extrabold text-amber-200">
                        <div>
                          {formatSypPrice(rp.priceAvg, isAr)} / {isAr ? 'كغ' : 'kg'}
                        </div>
                        {rp.priceMin !== null && rp.priceMax !== null && rp.priceMin !== rp.priceMax && (
                          <div className="text-[10px] text-white/60 font-normal">
                            {rp.priceMin.toLocaleString('en-US')} – {rp.priceMax.toLocaleString('en-US')}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular text-white/75">
                        {rp.updatedDate || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-end">
                        <button
                          type="button"
                          onClick={() =>
                            void handleDeleteRefPrice({
                              docId: rp.docId,
                              historyId: rp.historyId,
                              governorateId: rp.governorateId,
                              cropId: rp.cropId,
                            })
                          }
                          className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200 cursor-pointer"
                          aria-label={isAr ? 'حذف السعر' : 'Delete price'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Market Listings Moderation List with Thumbnails */}
      <div className="bg-white/5 border border-white/15 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-white">
            {isAr
              ? 'مراجعة واعتماد عروض بورصة المحاصيل'
              : 'Crop Exchange Listings Moderation'}
          </h3>
          <div className="flex items-center gap-3 text-xs font-bold font-mono-tabular">
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Clock className="w-3.5 h-3.5" />
              {isAr ? `بانتظار الاعتماد: ${pendingCount}` : `Pending: ${pendingCount}`}
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isAr ? `منشور: ${approvedCount}` : `Approved: ${approvedCount}`}
            </span>
          </div>
        </div>

        {sortedListings.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-white/5 border border-white/10 text-xs text-white/65">
            {isAr ? 'لا توجد عروض سوقية مسجلة حالياً.' : 'No market listings submitted yet.'}
          </div>
        ) : (
          <div className="space-y-3">
            {sortedListings.map((item) => {
              const gov = getGovernorateById(item.governorateId);
              const meta = getExchangeCropMeta(item.crop);
              const safeImg = getSafeImageSrc(item.imageDataUrl);
              const gradeText =
                item.qualityGrade === 'grade_2'
                  ? isAr
                    ? 'نخب ثاني'
                    : 'Grade 2'
                  : item.qualityGrade === 'grade_1'
                    ? isAr
                      ? 'نخب أول'
                      : 'Grade 1'
                    : null;
              const qtyText =
                item.quantityLabel || `${item.quantityTons} ${isAr ? 'طن' : 'T'}`;
              const priceText =
                typeof item.pricePerKgSyp === 'number' && item.pricePerKgSyp > 0
                  ? `${formatSypPrice(item.pricePerKgSyp, isAr)} / ${isAr ? 'كغ' : 'kg'}`
                  : item.pricePerTon;
              const waUrl = item.whatsappPhone
                ? buildWhatsAppUrl(
                    item.whatsappPhone,
                    `مرحباً ${item.sellerName}، بخصوص عرضك (${meta.ar}) في بورصة المحاصيل السورية.`
                  )
                : null;
              const isBusy = busyListingId === item.id;

              const isDemand = item.listingType === 'factory_demand';
              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    item.isFeatured
                      ? 'bg-amber-500/15 border-2 border-amber-400 shadow-sm shadow-amber-500/10'
                      : item.isApproved
                        ? 'bg-white/5 border-white/10'
                        : 'bg-amber-500/10 border-amber-400/35'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {/* Thumbnail */}
                    {safeImg ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImg({
                            src: safeImg,
                            title: `${item.sellerName} · ${meta.ar}`,
                          })
                        }
                        className="w-20 h-20 rounded-xl overflow-hidden border border-white/20 shrink-0 cursor-pointer hover:opacity-90"
                        title={isAr ? 'اضغط لتكبير الصورة' : 'Click to enlarge'}
                      >
                        <img
                          src={safeImg}
                          alt={meta.ar}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ) : (
                      <div className="w-20 h-20 rounded-xl bg-white/10 border border-white/15 flex flex-col items-center justify-center shrink-0 text-emerald-200">
                        {isDemand ? (
                          <Store className="w-6 h-6 text-amber-300 opacity-90" />
                        ) : (
                          <Sprout className="w-6 h-6 opacity-80" />
                        )}
                        <span className="text-[10px] font-bold mt-1">{meta.ar}</span>
                      </div>
                    )}

                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-sm text-white">
                          {item.sellerName}
                        </span>
                        {isDemand && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-sky-500/20 text-sky-200 border border-sky-400/35 inline-flex items-center gap-1">
                            {item.isMerchantVerified && (
                              <BadgeCheck className="w-3.5 h-3.5 text-emerald-300" />
                            )}
                            <span>{isAr ? 'طلب تاجر' : 'Buyer Request'}</span>
                          </span>
                        )}
                        {item.isFeatured && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-extrabold bg-amber-400 text-[#052E1C] inline-flex items-center gap-1">
                            <Star className="w-3 h-3 fill-[#052E1C]" />
                            <span>{isAr ? 'مميز في الأعلى' : 'Featured'}</span>
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            item.isApproved
                              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                              : 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                          }`}
                        >
                          {item.isApproved
                            ? isAr
                              ? 'منشور ومعتمد'
                              : 'Published'
                            : isAr
                              ? 'بانتظار الاعتماد'
                              : 'Pending Review'}
                        </span>
                        {(() => {
                          const eff = getEffectiveOfferStatus(item);
                          return (
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                                eff === 'closed'
                                  ? 'bg-slate-500/25 text-slate-200 border-slate-400/40'
                                  : eff === 'negotiating'
                                    ? 'bg-orange-500/20 text-orange-200 border-orange-400/40'
                                    : 'bg-sky-500/20 text-sky-200 border-sky-400/35'
                              }`}
                            >
                              {eff === 'closed'
                                ? isAr
                                  ? 'مغلقة'
                                  : 'Closed'
                                : eff === 'negotiating'
                                  ? isAr
                                    ? 'قيد التفاوض'
                                    : 'Negotiating'
                                  : isAr
                                    ? 'متاحة'
                                    : 'Available'}
                            </span>
                          );
                        })()}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/80">
                        <span className="font-bold text-emerald-200">
                          {isAr ? meta.ar : meta.en} ({qtyText})
                        </span>
                        <span className="font-mono-tabular font-bold text-amber-200">
                          {priceText}
                        </span>
                        <span className="inline-flex items-center gap-1 text-white/70">
                          <MapPin className="w-3 h-3" />
                          {isAr ? gov.nameAr : gov.nameEn}
                          {item.regionName ? ` — ${item.regionName}` : ''}
                        </span>
                        {gradeText && (
                          <span className="inline-flex items-center gap-1 text-white/80">
                            <Award className="w-3 h-3 text-amber-300" />
                            {gradeText}
                          </span>
                        )}
                      </div>

                      {item.whatsappPhone && (
                        <div className="text-[11px] text-white/65 flex items-center gap-2 font-mono-tabular">
                          <span dir="ltr">{item.whatsappPhone}</span>
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-300 hover:underline font-sans font-bold"
                            >
                              <MessageCircle className="w-3 h-3" />
                              {isAr ? 'واتساب' : 'WhatsApp'}
                            </a>
                          )}
                        </div>
                      )}

                      {item.notesAr && item.notesAr !== '-' && (
                        <p className="text-[11px] text-white/60 line-clamp-2">
                          {isAr ? item.notesAr : item.notesEn}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Admin Action Buttons */}
                  <div className="relative z-20 flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditListingModal(item)}
                      className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shadow-sm border border-blue-400 transition-colors"
                      aria-label={isAr ? 'تعديل العرض' : 'Edit listing'}
                    >
                      <Pencil className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? 'تعديل' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const tons = Number(item.quantityTons) || 0;
                        const govName = isAr ? gov.nameAr : gov.nameEn;
                        const priceKgSyp = Number(item.pricePerKgSyp) || 0;
                        const rawNumeric = Number(String(item.pricePerTon || '').replace(/[^\d.]/g, ''));
                        const looksUsd = /\$|USD/i.test(String(item.pricePerTon || ''));
                        const useUsd = looksUsd && Number.isFinite(rawNumeric) && rawNumeric > 0;
                        const pricePerTon = useUsd
                          ? rawNumeric
                          : priceKgSyp > 0
                            ? priceKgSyp * 1000
                            : Number.isFinite(rawNumeric) && rawNumeric > 0
                              ? rawNumeric
                              : 0;
                        setPrintableDeal({
                          referenceLabel: item.dealCode || `ELSO-MKT-${item.id.slice(0, 6).toUpperCase()}`,
                          contractDate: extractDealDateIso(item.createdAt),
                          governorateName: `${govName}${item.regionName ? ` — ${item.regionName}` : ''}`,
                          cropAndVariety: isAr ? meta.ar : meta.en,
                          quantityTons: tons,
                          priceCurrency: useUsd ? 'USD' : 'SYP',
                          pricePerTon,
                          pricePerTonText: item.pricePerTon || '',
                          secondPartyName: item.isAdminVerifiedDeal ? '' : item.sellerName || '',
                          secondPartyRole: isDemand ? 'merchant' : 'sorting_center',
                          secondPartyAddress: `${govName}${item.regionName ? ` — ${item.regionName}` : ''}`,
                        });
                      }}
                      className="px-3 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap border bg-emerald-400/20 hover:bg-emerald-400/35 text-emerald-100 border-emerald-300/50 transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? 'إنشاء وطباعة عقد وساطة' : 'Print Contract'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleFeatured(item)}
                      className={`px-3 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 whitespace-nowrap border transition-colors ${
                        item.isFeatured
                          ? 'bg-amber-400 hover:bg-amber-300 text-[#052E1C] border-amber-300'
                          : 'bg-amber-500/15 hover:bg-amber-500/30 text-amber-200 border-amber-400/40'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${item.isFeatured ? 'fill-[#052E1C]' : ''}`} />
                      <span>
                        {item.isFeatured
                          ? isAr
                            ? 'إلغاء التمييز'
                            : 'Unfeature'
                          : isAr
                            ? 'تمييز في الأعلى ⭐'
                            : 'Feature Top ⭐'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleApproval(item)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-extrabold cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                        item.isApproved
                          ? 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
                          : 'gloss-emerald text-white'
                      }`}
                    >
                      {item.isApproved
                        ? isAr
                          ? 'إخفاء'
                          : 'Unpublish'
                        : isAr
                          ? 'اعتماد ونشر'
                          : 'Approve & Publish'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setDeleteError('');
                        setDeletingListing(item);
                      }}
                      className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-700 active:bg-red-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shadow-sm border border-red-400 transition-colors"
                      aria-label={isAr ? 'حذف العرض' : 'Delete listing'}
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? 'حذف' : 'Delete'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inline Image Lightbox Modal */}
      {previewImg && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewImg(null)}
        >
          <div
            className="bg-[#052E1C] border border-white/20 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-white truncate">{previewImg.title}</span>
              <button
                type="button"
                onClick={() => setPreviewImg(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 cursor-pointer"
                aria-label={isAr ? 'إغلاق' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewImg.src}
              alt={previewImg.title}
              className="w-full max-h-[70vh] object-contain bg-black"
            />
          </div>
        </div>
      )}

      <BrokerageContractModal
        isOpen={Boolean(contractTarget)}
        lang={lang}
        target={contractTarget}
        onClose={() => setContractTarget(null)}
        onSaved={(contract) =>
          setSignedSourceIds((prev) => ({
            ...prev,
            [contract.sourceId]: contract.contractRef,
          }))
        }
        onStatusMessage={onStatusMessage}
      />

      <PrintableBrokerageContractModal
        isOpen={Boolean(printableDeal)}
        lang={lang}
        deal={printableDeal}
        onClose={() => setPrintableDeal(null)}
      />

      {/* Edit Market Listing Modal (Supabase market_listings) */}
      {editingListing && (
        <div className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#052E1C]/15 max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-[#052E1C]">
                  {isAr ? 'تعديل بيانات العرض' : 'Edit Market Listing'}
                </h3>
                <p className="text-xs text-[#052E1C]/65 mt-0.5">
                  {editingListing.sellerName} · {getExchangeCropMeta(editingListing.crop)[isAr ? 'ar' : 'en']}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingListing(null)}
                className="p-1 rounded-lg hover:bg-[#F3EFE6] text-[#052E1C]/70 cursor-pointer"
                aria-label={isAr ? 'إغلاق' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveListingEdit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1">
                  {isAr ? 'السعر (ل.س جديدة / كغ)' : 'Price (New SYP / kg)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={editPriceSyp}
                  onChange={(e) => setEditPriceSyp(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular text-[#052E1C]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1">
                  {isAr ? 'الكمية (طن)' : 'Quantity (Tons)'}
                </label>
                <input
                  type="number"
                  min={0.01}
                  step={0.01}
                  required
                  value={editQtyTons}
                  onChange={(e) => setEditQtyTons(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular text-[#052E1C]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1">
                  {isAr ? 'المحافظة' : 'Governorate'}
                </label>
                <select
                  value={editGovId}
                  onChange={(e) => setEditGovId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-bold text-[#052E1C]"
                >
                  {SYRIA_GOVERNORATES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {isAr ? g.nameAr : g.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1">
                  {isAr ? 'حالة العرض' : 'Offer Status'}
                </label>
                <select
                  value={editOfferStatus}
                  onChange={(e) => setEditOfferStatus(e.target.value as MarketOfferStatus)}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-bold text-[#052E1C]"
                >
                  <option value="available">{isAr ? '🟢 متاحة (available)' : '🟢 Available'}</option>
                  <option value="negotiating">{isAr ? '🟠 قيد التفاوض (negotiating)' : '🟠 Negotiating'}</option>
                  <option value="closed">{isAr ? '🔒 مغلقة (closed)' : '🔒 Closed'}</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingListing(null)}
                  className="px-4 py-2 rounded-lg border border-[#052E1C]/20 text-xs font-bold text-[#052E1C] cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {editSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isAr ? 'حفظ التعديلات في Supabase' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Listing Confirmation Modal */}
      {deletingListing && (
        <div className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-red-200 max-w-sm w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-extrabold text-red-900">
              {isAr ? 'تأكيد حذف العرض' : 'Confirm Delete Listing'}
            </h3>
            <p className="text-xs text-[#052E1C]/80 leading-relaxed">
              {isAr
                ? `هل أنت متأكد من حذف عرض "${deletingListing.sellerName}" (${getExchangeCropMeta(deletingListing.crop).ar}) نهائياً من جدول market_listings في Supabase؟`
                : `Are you sure you want to permanently delete "${deletingListing.sellerName}" (${getExchangeCropMeta(deletingListing.crop).en}) from Supabase market_listings?`}
            </p>
            {deleteError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
                {deleteError}
              </div>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingListing(null)}
                className="px-4 py-2 rounded-lg border border-[#052E1C]/20 text-xs font-bold text-[#052E1C] cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteListing()}
                disabled={deleteBusy}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deleteBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isAr ? 'تأكيد الحذف' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
