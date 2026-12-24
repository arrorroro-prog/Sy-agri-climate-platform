import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  ShieldCheck,
  ShoppingBag,
  Sprout,
  Truck,
} from 'lucide-react';
import { Language, ReferencePriceRecord } from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import {
  BUYER_SEASON_CROPS,
  BUYER_TYPE_OPTIONS,
  HARVEST_METHOD_OPTIONS,
  MONTH_LABELS_AR,
  MONTH_LABELS_EN,
  PACKAGING_TYPE_OPTIONS,
  QUALITY_GRADE_OPTIONS,
  getCropHarvestConfig,
  getCropSeasonStatus,
  getCurrentDamascusMonth,
  getSeasonStatusMeta,
} from '../data/buyerSeasonsData';
import { formatSypPrice } from '../data/marketCrops';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';
import {
  DEFAULT_SHIPPING_RATES_CSV_URL,
  FALLBACK_SHIPPING_RATES,
  ShippingRateRow,
  fetchShippingRatesCsv,
  matchDefaultShippingRouteId,
} from '../utils/shippingRatesCsv';

interface BuyerPortalSectionProps {
  lang: Language;
  selectedGovId: string;
  referencePrices?: ReferencePriceRecord[];
  shippingRatesCsvUrl?: string;
  exchangeRateSyp?: number;
  adminWhatsappPhone?: string;
}

const PLATFORM_COMMISSION_RATE = 0.02;

function formatUsd(amount: number): string {
  if (!Number.isFinite(amount)) return '$0';
  return Number.isInteger(amount)
    ? `$${amount.toLocaleString('en-US')}`
    : `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const BuyerPortalSection: React.FC<BuyerPortalSectionProps> = ({
  lang,
  selectedGovId,
  referencePrices = [],
  shippingRatesCsvUrl = DEFAULT_SHIPPING_RATES_CSV_URL,
  exchangeRateSyp = 145,
  adminWhatsappPhone = '',
}) => {
  const isAr = lang === 'ar';
  const currentMonth = useMemo(() => getCurrentDamascusMonth(), []);
  const safeExchangeRate =
    Number.isFinite(exchangeRateSyp) && exchangeRateSyp >= 1 ? exchangeRateSyp : 145;

  // Interactive Season Guide Selection (synced with the order form crop)
  const [selectedCropId, setSelectedCropId] = useState<string>(BUYER_SEASON_CROPS[0].id);

  // Buyer Order Form State
  const [buyerName, setBuyerName] = useState('');
  const [buyerTypeId, setBuyerTypeId] = useState<string>(BUYER_TYPE_OPTIONS[0].id);
  const [buyerPhone, setBuyerPhone] = useState('');
  const [quantityValue, setQuantityValue] = useState('5');
  const [quantityUnit, setQuantityUnit] = useState<'ton' | 'kg'>('ton');
  const [qualityGradeId, setQualityGradeId] = useState<string>(QUALITY_GRADE_OPTIONS[0].id);
  const [harvestMethodId, setHarvestMethodId] = useState<string>(HARVEST_METHOD_OPTIONS[0].id);
  const [packagingTypeId, setPackagingTypeId] = useState<string>(PACKAGING_TYPE_OPTIONS[0].id);
  const [destinationGovId, setDestinationGovId] = useState<string>(
    SYRIA_GOVERNORATES.some((g) => g.id === selectedGovId) ? selectedGovId : 'damascus'
  );
  const [deliveryAddress, setDeliveryAddress] = useState('');

  // Shipping rates CSV state
  const [shippingRates, setShippingRates] = useState<ShippingRateRow[]>(
    FALLBACK_SHIPPING_RATES
  );
  const [ratesSource, setRatesSource] = useState<'live' | 'fallback'>('fallback');

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmed, setConfirmed] = useState<{
    dealCode: string;
    cropAr: string;
    qtyLabel: string;
    destGovAr: string;
    grandTotalUsd: number;
    grandTotalSyp: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchShippingRatesCsv(shippingRatesCsvUrl).then((res) => {
      if (cancelled) return;
      setShippingRates(res.rows);
      setRatesSource(res.source);
    });
    return () => {
      cancelled = true;
    };
  }, [shippingRatesCsvUrl]);

  const activeCrop = useMemo(
    () => BUYER_SEASON_CROPS.find((c) => c.id === selectedCropId) || BUYER_SEASON_CROPS[0],
    [selectedCropId]
  );

  const harvestConfig = useMemo(
    () => getCropHarvestConfig(activeCrop.id),
    [activeCrop.id]
  );

  // Sync harvest/digging/sorting method & default packaging automatically whenever crop changes
  useEffect(() => {
    const nextConfig = getCropHarvestConfig(selectedCropId);
    setHarvestMethodId((prev) =>
      nextConfig.options.some((opt) => opt.id === prev) ? prev : nextConfig.options[0].id
    );
    setPackagingTypeId(nextConfig.defaultPackagingId);
  }, [selectedCropId]);

  const seasonStatus = getCropSeasonStatus(activeCrop, currentMonth);
  const seasonMeta = getSeasonStatusMeta(seasonStatus, isAr);

  const producingGovs = useMemo(
    () => activeCrop.producingGovIds.map((id) => getGovernorateById(id)),
    [activeCrop]
  );
  const consumingGovs = useMemo(
    () => activeCrop.consumingGovIds.map((id) => getGovernorateById(id)),
    [activeCrop]
  );

  // Resolve guide unit price per kg from live Firestore referencePrices (if matching) or fallback
  const resolvedUnitPrice = useMemo(() => {
    const matchedRef = referencePrices.find(
      (p) => p.crop === activeCrop.exchangeCropId && p.officialPriceSypKg > 0
    );
    if (matchedRef) {
      const sypPerKg = Math.round(matchedRef.officialPriceSypKg);
      const usdPerKg = sypPerKg / safeExchangeRate;
      return {
        sypPerKg,
        usdPerKg,
        isLiveRef: true,
      };
    }
    const usdPerKg = activeCrop.fallbackPriceUsdPerKg;
    const sypPerKg = Math.round(usdPerKg * safeExchangeRate);
    return {
      sypPerKg,
      usdPerKg,
      isLiveRef: false,
    };
  }, [activeCrop, referencePrices, safeExchangeRate]);

  // Match shipping route rate for selected consuming governorate
  const matchedRoute = useMemo(() => {
    const routeId = matchDefaultShippingRouteId(shippingRates, destinationGovId);
    return shippingRates.find((r) => r.routeId === routeId) || shippingRates[0] || null;
  }, [shippingRates, destinationGovId]);

  const parsedQty = Number(quantityValue);
  const validQty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;
  const totalKg = quantityUnit === 'ton' ? validQty * 1000 : validQty;
  const totalTons = totalKg / 1000;

  const goodsSubtotalUsd = totalKg * resolvedUnitPrice.usdPerKg;
  const goodsSubtotalSyp = Math.round(totalKg * resolvedUnitPrice.sypPerKg);

  // Inter-governorate shipping estimate (proportional per ton; zero if same origin coastal belt & small load? always show fair route estimate)
  const costPerTonUsd = matchedRoute?.costPerTonAvgUsd ?? 35;
  const estimatedShippingUsd =
    totalTons > 0 ? Number((totalTons * costPerTonUsd).toFixed(2)) : 0;
  const estimatedShippingSyp = Math.round(estimatedShippingUsd * safeExchangeRate);

  const commissionUsd = Number((goodsSubtotalUsd * PLATFORM_COMMISSION_RATE).toFixed(2));
  const commissionSyp = Math.round(goodsSubtotalSyp * PLATFORM_COMMISSION_RATE);

  const grandTotalUsd = Number(
    (goodsSubtotalUsd + estimatedShippingUsd + commissionUsd).toFixed(2)
  );
  const grandTotalSyp = goodsSubtotalSyp + estimatedShippingSyp + commissionSyp;

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = sanitizeText(buyerName, 120);
    const cleanPhone = sanitizeText(buyerPhone, 32);
    const cleanAddress = sanitizeText(deliveryAddress, 80);

    if (cleanName.length < 2) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال اسم المشتري أو الجهة (حرفان على الأقل).'
          : 'Please enter the buyer or organization name.'
      );
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 6) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال رقم هاتف / واتساب صحيح للتواصل السري من الإدارة.'
          : 'Please enter a valid phone/WhatsApp number.'
      );
      return;
    }
    if (validQty <= 0 || validQty > 10000000) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال كمية صالحة أكبر من صفر.'
          : 'Please enter a valid quantity greater than zero.'
      );
      return;
    }

    const buyerTypeMeta =
      BUYER_TYPE_OPTIONS.find((b) => b.id === buyerTypeId) || BUYER_TYPE_OPTIONS[0];
    const gradeMeta =
      QUALITY_GRADE_OPTIONS.find((g) => g.id === qualityGradeId) || QUALITY_GRADE_OPTIONS[0];
    const harvestMeta =
      harvestConfig.options.find((h) => h.id === harvestMethodId) || harvestConfig.options[0];
    const packMeta =
      PACKAGING_TYPE_OPTIONS.find((p) => p.id === packagingTypeId) || PACKAGING_TYPE_OPTIONS[0];
    const destGov = getGovernorateById(destinationGovId);
    const qtyLabel = `${Number(validQty.toFixed(2))} ${
      quantityUnit === 'ton' ? (isAr ? 'طن' : 'tons') : isAr ? 'كغ' : 'kg'
    }`;

    const itemSpecs = sanitizeText(
      `${activeCrop.ar} · ${gradeMeta.ar} · ${harvestMeta.ar} · ${packMeta.ar}`,
      160
    );
    const regionName = sanitizeText(
      cleanAddress || `مركز محافظة ${destGov.nameAr}`,
      80
    );
    const guidePrice = sanitizeText(
      `${formatUsd(grandTotalUsd)} (${isAr ? 'شامل النقل وعمولة 2%' : 'incl. ship & 2%'})`,
      60
    );
    const notes = sanitizeText(
      [
        `طلب بوابة المشتري`,
        `الصفة: ${buyerTypeMeta.ar}`,
        `المحاصيل: ${formatUsd(goodsSubtotalUsd)}`,
        `النقل: ${formatUsd(estimatedShippingUsd)}`,
        `عمولة 2%: ${formatUsd(commissionUsd)}`,
        `الإجمالي: ${formatUsd(grandTotalUsd)}`,
        cleanAddress ? `العنوان: ${cleanAddress}` : '',
      ]
        .filter(Boolean)
        .join(' | '),
      400
    );

    setSubmitting(true);
    try {
      const counterRef = doc(db, 'counters', 'dealTicketSeq');
      const ticketRef = doc(collection(db, 'dealTickets'));

      const generatedCode = await runTransaction(db, async (tx) => {
        const snap = await tx.get(counterRef);
        const currentSeq = snap.exists()
          ? Math.max(0, Math.floor(Number((snap.data() as { seq?: number }).seq) || 0))
          : 104;
        const nextSeq = currentSeq < 105 ? 105 : currentSeq + 1;
        const code = `ELSO-DEAL-${String(nextSeq).padStart(3, '0')}`;

        tx.set(counterRef, { seq: nextSeq });
        tx.set(ticketRef, {
          dealCode: code,
          dealType: 'crop_demand',
          governorateId: destGov.id,
          regionName,
          itemSpecs,
          quantityValue: Number(validQty.toFixed(2)),
          quantityUnit,
          guidePrice,
          ownerName: cleanName,
          ownerPhone: cleanPhone,
          notes,
          status: 'pending_confirmation',
          publishedToMarket: false,
          marketListingId: '',
          contractValueUsd: Number(goodsSubtotalUsd.toFixed(2)),
          commissionPct: 2,
          commissionUsd,
          commissionSyp,
          exchangeRateSyp: safeExchangeRate,
          commissionStatus: 'pending',
          postedToFinance: false,
          financialRecordId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return code;
      });

      setConfirmed({
        dealCode: generatedCode,
        cropAr: activeCrop.ar,
        qtyLabel,
        destGovAr: destGov.nameAr,
        grandTotalUsd,
        grandTotalSyp,
      });
      setBuyerName('');
      setBuyerPhone('');
      setDeliveryAddress('');
    } catch (error) {
      setErrorMsg(
        isAr
          ? 'تعذّر إرسال طلب الشراء حالياً، يرجى التحقق من الاتصال والمحاولة مجدداً.'
          : 'Could not submit your purchase request right now. Please try again.'
      );
      try {
        handleFirestoreError(error, OperationType.WRITE, 'dealTickets/counters');
      } catch {
        // Error surfaced inline
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = () => {
    if (!confirmed) return;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(confirmed.dealCode).catch(() => undefined);
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2200);
  };

  const adminWaUrl =
    confirmed && adminWhatsappPhone
      ? buildWhatsAppUrl(
          adminWhatsappPhone,
          isAr
            ? `مرحباً إدارة ELSO، تم إرسال طلب شراء جديد عبر بوابة المشتري برقم (${confirmed.dealCode}) — المحصول: ${confirmed.cropAr} (${confirmed.qtyLabel}) — الوجهة: ${confirmed.destGovAr} — الإجمالي التقديري: ${formatUsd(confirmed.grandTotalUsd)}.`
            : `Hello ELSO Admin, I submitted buyer order (${confirmed.dealCode}) for ${confirmed.qtyLabel} to ${confirmed.destGovAr}.`
        )
      : null;

  return (
    <section
      id="buyer-portal-section"
      aria-labelledby="buyer-portal-title"
      className="rounded-3xl bg-white border border-[#052E1C]/12 shadow-sm overflow-hidden"
    >
      {/* Header Banner */}
      <div className="bg-gradient-to-l from-[#052E1C] via-[#0B3B24] to-[#052E1C] text-white px-5 py-6 sm:px-8 sm:py-7 border-b border-emerald-500/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/40 text-amber-300 text-[11px] font-extrabold">
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? 'دليل التوريد الموسمي والطلب المباشر'
                  : 'Seasonal Supply Guide & Direct Ordering'}
              </span>
            </span>
            <h2
              id="buyer-portal-title"
              className="text-xl sm:text-2xl font-extrabold text-white leading-snug"
            >
              {isAr
                ? 'بوابة المشتري ودليل المواسم الزراعية السورية'
                : 'Buyer Portal & Syrian Agricultural Seasons Guide'}
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100/85 leading-relaxed">
              {isAr
                ? 'تعرّف على حالة المواسم والمحافظات المنتجة والمستهلكة لحظياً، احسب تكلفة طلبك شاملةً النقل وعمولة المنصة 2%، وثبّت حجزك مباشرة لدى إدارة ELSO.'
                : 'Check live seasonal availability, origin & destination governorates, calculate total landed cost with shipping + 2% fee, and submit your order directly to ELSO Admin.'}
            </p>
          </div>

          <div className="shrink-0 flex items-center gap-2.5 bg-white/10 border border-white/15 rounded-2xl px-4 py-3 text-xs">
            <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0" />
            <div>
              <div className="font-extrabold text-white">
                {isAr ? 'بياناتك سرية ومحمية' : 'Confidential & Verified'}
              </div>
              <div className="text-[11px] text-emerald-100/80">
                {isAr ? 'التنسيق عبر الإدارة برقم مرجعي' : 'Admin-coordinated reference ticket'}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-8 space-y-8">
        {/* 1. Interactive Syrian Crop Seasons & Governorates Guide */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-extrabold text-[#052E1C] flex items-center gap-2">
              <Sprout className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {isAr
                  ? '1. دليل المواسم والمحافظات التفاعلي'
                  : '1. Interactive Crop Seasons & Governorates Guide'}
              </span>
            </h3>
            <span className="text-[11px] font-bold text-[#052E1C]/65">
              {isAr
                ? `الشهر الحالي (دمشق): ${MONTH_LABELS_AR[currentMonth - 1]}`
                : `Current Month (Damascus): ${MONTH_LABELS_EN[currentMonth - 1]}`}
            </span>
          </div>

          {/* Crop Selector Buttons */}
          <div className="flex flex-wrap gap-2">
            {BUYER_SEASON_CROPS.map((crop) => {
              const isSelected = crop.id === activeCrop.id;
              const status = getCropSeasonStatus(crop, currentMonth);
              const meta = getSeasonStatusMeta(status, isAr);
              return (
                <button
                  key={crop.id}
                  type="button"
                  onClick={() => {
                    setSelectedCropId(crop.id);
                    setConfirmed(null);
                  }}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold inline-flex items-center gap-2 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#052E1C] text-white border-[#052E1C] shadow-sm'
                      : 'bg-[#FBF9F5] text-[#052E1C] border-[#052E1C]/15 hover:border-emerald-600/50'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`}
                    aria-hidden="true"
                  />
                  <span>{isAr ? crop.ar : crop.en}</span>
                </button>
              );
            })}
          </div>

          {/* Selected Crop Season Details Card */}
          <div className="rounded-2xl bg-[#FBF9F5] border border-[#052E1C]/12 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h4 className="text-base sm:text-lg font-extrabold text-[#052E1C]">
                    {isAr ? activeCrop.ar : activeCrop.en}
                  </h4>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${seasonMeta.badgeClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${seasonMeta.dotClass}`} />
                    {seasonMeta.label}
                  </span>
                </div>
                <p className="text-xs text-[#052E1C]/70 mt-1">
                  {isAr ? activeCrop.seasonNoteAr : activeCrop.seasonNoteEn}
                </p>
              </div>

              <div className="text-end bg-white border border-[#052E1C]/12 rounded-xl px-3.5 py-2">
                <div className="text-[10px] font-bold text-[#052E1C]/60">
                  {resolvedUnitPrice.isLiveRef
                    ? isAr
                      ? 'السعر المرجعي الرسمي'
                      : 'Official Reference Price'
                    : isAr
                      ? 'سعر الجملة الاسترشادي'
                      : 'Wholesale Guide Price'}
                </div>
                <div className="text-sm font-extrabold font-mono-tabular text-emerald-800">
                  {formatUsd(resolvedUnitPrice.usdPerKg)} / {isAr ? 'كغ' : 'kg'}{' '}
                  <span className="text-[11px] text-[#052E1C]/65">
                    ({formatSypPrice(resolvedUnitPrice.sypPerKg, isAr)})
                  </span>
                </div>
              </div>
            </div>

            {/* 12-Month Availability Strip */}
            <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
              {Array.from({ length: 12 }, (_, idx) => {
                const m = idx + 1;
                const isPeak = activeCrop.peakMonths.includes(m);
                const isAvail = activeCrop.availableMonths.includes(m);
                const isNow = m === currentMonth;
                return (
                  <div
                    key={m}
                    className={`rounded-lg py-1.5 px-1 text-center text-[10px] font-bold border ${
                      isPeak
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : isAvail
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : 'bg-stone-100 text-stone-400 border-stone-200'
                    } ${isNow ? 'ring-2 ring-[#052E1C] ring-offset-1' : ''}`}
                  >
                    {isAr ? MONTH_LABELS_AR[idx] : MONTH_LABELS_EN[idx]}
                  </div>
                );
              })}
            </div>

            {/* Producing vs Consuming Governorates */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl bg-white border border-emerald-600/20 p-3.5 space-y-2">
                <div className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    {isAr
                      ? 'المحافظات المنتجة (منبع التحميل)'
                      : 'Producing Governorates (Loading Origin)'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {producingGovs.map((g) => (
                    <span
                      key={g.id}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-bold"
                    >
                      {isAr ? g.nameAr : g.nameEn}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-white border border-sky-600/20 p-3.5 space-y-2">
                <div className="text-xs font-extrabold text-sky-900 flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>
                    {isAr
                      ? 'المحافظات المستهلكة الرئيسية (وجهات الشحن)'
                      : 'Main Consuming Governorates (Shipping Destinations)'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {consumingGovs.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setDestinationGovId(g.id)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                        destinationGovId === g.id
                          ? 'bg-sky-700 text-white border-sky-700'
                          : 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100'
                      }`}
                    >
                      {isAr ? g.nameAr : g.nameEn}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Integrated Buyer Order Form + Live Total Price Estimator */}
        <div className="border-t border-[#052E1C]/10 pt-6 space-y-4">
          <h3 className="text-sm sm:text-base font-extrabold text-[#052E1C] flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              {isAr
                ? '2. نموذج طلب المشتري المتكامل وحاسبة التكلفة التقديرية'
                : '2. Integrated Buyer Order Form & Cost Estimator'}
            </span>
          </h3>

          {confirmed ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-300 p-6 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-600 text-white flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base sm:text-lg font-extrabold text-[#052E1C]">
                  {isAr
                    ? 'تم إرسال طلب الشراء وتثبيت الحجز بنجاح!'
                    : 'Purchase Request Submitted Successfully!'}
                </h4>
                <p className="text-xs sm:text-sm text-[#052E1C]/75">
                  {isAr
                    ? `تم تسجيل طلبك بحالة «بانتظار التأكيد» في لوحة الإدارة العليا (${confirmed.cropAr} · ${confirmed.qtyLabel} إلى ${confirmed.destGovAr}).`
                    : `Your order has been logged as Pending Confirmation (${confirmed.qtyLabel} to ${confirmed.destGovAr}).`}
                </p>
              </div>

              <div className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl bg-[#052E1C] text-emerald-300 border border-emerald-400/40 font-mono-tabular text-lg font-extrabold">
                <span dir="ltr">{confirmed.dealCode}</span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="p-1 rounded hover:bg-white/10 text-white cursor-pointer"
                  aria-label={isAr ? 'نسخ رقم الطلب' : 'Copy reference code'}
                >
                  {copiedCode ? (
                    <Check className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>

              <div className="text-xs font-bold text-emerald-900 font-mono-tabular">
                {isAr ? 'الإجمالي التقديري: ' : 'Estimated Total: '}
                {formatUsd(confirmed.grandTotalUsd)} ({formatSypPrice(confirmed.grandTotalSyp, isAr)})
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                {adminWaUrl && (
                  <a
                    href={adminWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-2.5 rounded-xl bg-[#052E1C] hover:bg-[#0B3B24] text-white text-xs font-extrabold inline-flex items-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span>
                      {isAr ? 'تأكيد الطلب مع الإدارة عبر واتساب' : 'Confirm with Admin on WhatsApp'}
                    </span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmed(null)}
                  className="px-5 py-2.5 rounded-xl border border-[#052E1C]/20 bg-white hover:bg-stone-50 text-[#052E1C] text-xs font-bold cursor-pointer"
                >
                  {isAr ? 'إرسال طلب شراء جديد' : 'Submit Another Order'}
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleSubmitOrder(e)}
              className="grid grid-cols-1 lg:grid-cols-12 gap-5"
            >
              {/* Form Inputs */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'اسم المشتري / الجهة *' : 'Buyer / Organization Name *'}
                  </label>
                  <input
                    required
                    type="text"
                    autoComplete="off"
                    minLength={2}
                    maxLength={120}
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder={
                      isAr
                        ? 'مثال: شركة الساحل للتجارة / مزرعة النور'
                        : 'e.g. Al-Sahel Trading Co. / Al-Nour Farm'
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm text-[#052E1C] focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'صفة المشتري *' : 'Buyer Type *'}
                  </label>
                  <select
                    value={buyerTypeId}
                    onChange={(e) => setBuyerTypeId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold text-[#052E1C] focus:outline-none focus:border-emerald-600"
                  >
                    {BUYER_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {isAr ? opt.ar : opt.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'رقم الهاتف / واتساب (سري للإدارة) *' : 'Phone / WhatsApp (Confidential) *'}
                  </label>
                  <input
                    required
                    type="tel"
                    dir="ltr"
                    maxLength={32}
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    placeholder="+963 9XX XXX XXX"
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular text-[#052E1C] text-start focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'المحصول المطلوب *' : 'Required Crop *'}
                  </label>
                  <select
                    value={selectedCropId}
                    onChange={(e) => setSelectedCropId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold text-[#052E1C] focus:outline-none focus:border-emerald-600"
                  >
                    {BUYER_SEASON_CROPS.map((crop) => (
                      <option key={crop.id} value={crop.id}>
                        {isAr ? crop.ar : crop.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'الكمية المطلوبة *' : 'Required Quantity *'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      required
                      type="number"
                      min={0.1}
                      max={10000000}
                      step="any"
                      value={quantityValue}
                      onChange={(e) => setQuantityValue(e.target.value)}
                      className="flex-1 h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular text-[#052E1C] focus:outline-none focus:border-emerald-600"
                    />
                    <select
                      value={quantityUnit}
                      onChange={(e) => setQuantityUnit(e.target.value as 'ton' | 'kg')}
                      className="w-24 h-10 px-2 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-xs font-bold text-[#052E1C]"
                    >
                      <option value="ton">{isAr ? 'طن' : 'Tons'}</option>
                      <option value="kg">{isAr ? 'كيلو' : 'kg'}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'درجة الفرز والجودة *' : 'Quality Grade *'}
                  </label>
                  <select
                    value={qualityGradeId}
                    onChange={(e) => setQualityGradeId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold text-[#052E1C] focus:outline-none focus:border-emerald-600"
                  >
                    {QUALITY_GRADE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {isAr ? opt.ar : opt.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? `${harvestConfig.labelAr} *` : `${harvestConfig.labelEn} *`}
                  </label>
                  <select
                    value={harvestMethodId}
                    onChange={(e) => setHarvestMethodId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold text-[#052E1C] focus:outline-none focus:border-emerald-600"
                  >
                    {harvestConfig.options.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {isAr ? opt.ar : opt.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'نوع التعبئة *' : 'Packaging Type *'}
                  </label>
                  <select
                    value={packagingTypeId}
                    onChange={(e) => setPackagingTypeId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold text-[#052E1C] focus:outline-none focus:border-emerald-600"
                  >
                    {PACKAGING_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {isAr ? opt.ar : opt.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'وجهة التوصيل (المحافظة المستهلكة) *' : 'Destination Governorate *'}
                  </label>
                  <select
                    value={destinationGovId}
                    onChange={(e) => setDestinationGovId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold text-[#052E1C] focus:outline-none focus:border-emerald-600"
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
                    {isAr ? 'العنوان التفصيلي لتقدير النقل' : 'Detailed Delivery Address'}
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder={
                      isAr
                        ? 'مثال: سوق الهال الرئيسي / المنطقة الصناعية'
                        : 'e.g. Wholesale market / Industrial zone'
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm text-[#052E1C] focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              {/* Live Total Price Estimator Sidebar */}
              <div className="lg:col-span-5 rounded-2xl bg-[#052E1C] text-white p-5 flex flex-col justify-between gap-4 border border-emerald-500/35">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/15">
                    <h4 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-amber-300 shrink-0" />
                      <span>
                        {isAr ? 'حاسبة السعر الإجمالي التقديري' : 'Estimated Total Calculator'}
                      </span>
                    </h4>
                    <span className="text-[10px] font-bold text-emerald-200">
                      {ratesSource === 'live'
                        ? isAr
                          ? 'أجور شحن حيّة'
                          : 'Live Freight'
                        : isAr
                          ? 'أجور استرشادية'
                          : 'Guide Freight'}
                    </span>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-emerald-100/80">
                        {isAr
                          ? `السعر الاسترشادي للكمية (${activeCrop.ar})`
                          : `Guide Crop Subtotal (${activeCrop.en})`}
                      </span>
                      <div className="text-end font-mono-tabular">
                        <div className="font-bold text-white">{formatUsd(goodsSubtotalUsd)}</div>
                        <div className="text-[10px] text-emerald-200/75">
                          {formatSypPrice(goodsSubtotalSyp, isAr)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <span className="text-emerald-100/80">
                        {isAr
                          ? `النقل التقديري إلى ${getGovernorateById(destinationGovId).nameAr}`
                          : `Est. Shipping to ${getGovernorateById(destinationGovId).nameEn}`}
                        <span className="block text-[10px] text-emerald-200/65">
                          {matchedRoute ? `(~${matchedRoute.costPerTonAvgUsd} $/طن)` : ''}
                        </span>
                      </span>
                      <div className="text-end font-mono-tabular">
                        <div className="font-bold text-white">{formatUsd(estimatedShippingUsd)}</div>
                        <div className="text-[10px] text-emerald-200/75">
                          {formatSypPrice(estimatedShippingSyp, isAr)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <span className="text-amber-200 font-bold">
                        {isAr
                          ? 'رسوم التوثيق وضمان الجودة (2%)'
                          : 'Documentation & Quality Assurance Fee (2%)'}
                      </span>
                      <div className="text-end font-mono-tabular">
                        <div className="font-bold text-amber-300">{formatUsd(commissionUsd)}</div>
                        <div className="text-[10px] text-amber-200/80">
                          {formatSypPrice(commissionSyp, isAr)}
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-white/15 flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-white">
                        {isAr ? 'الإجمالي التقديري' : 'Estimated Total'}
                      </span>
                      <div className="text-end font-mono-tabular">
                        <div className="text-xl font-extrabold text-emerald-300">
                          {formatUsd(grandTotalUsd)}
                        </div>
                        <div className="text-[11px] text-emerald-100/80">
                          {formatSypPrice(grandTotalSyp, isAr)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {errorMsg && (
                    <p
                      role="alert"
                      className="text-xs font-bold text-rose-100 bg-rose-600/30 border border-rose-400/50 rounded-xl p-2.5"
                    >
                      {errorMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {submitting
                        ? isAr
                          ? 'جاري تثبيت طلب الحجز...'
                          : 'Submitting Order...'
                        : isAr
                          ? 'إرسال طلب الشراء وتثبيت الحجز'
                          : 'Submit Purchase Order & Lock Reservation'}
                    </span>
                  </button>

                  <p className="text-[10px] text-emerald-100/70 text-center leading-relaxed">
                    {isAr
                      ? 'يُحفظ الطلب فوراً في سجل الإدارة بحالة «بانتظار التأكيد» دون كشف رقم هاتفك للعامة.'
                      : 'Saved immediately as Pending Confirmation in Admin; your phone stays private.'}
                  </p>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};
