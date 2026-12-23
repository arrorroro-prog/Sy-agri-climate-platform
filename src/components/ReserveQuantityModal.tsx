import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Truck,
  X,
} from 'lucide-react';
import { Language, MarketListingRecord } from '../types';
import { getGovernorateById } from '../data/syriaData';
import { formatSypPrice, getExchangeCropMeta } from '../data/marketCrops';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';
import {
  DEFAULT_SHIPPING_RATES_CSV_URL,
  FALLBACK_SHIPPING_RATES,
  ShippingRateRow,
  fetchShippingRatesCsv,
  matchDefaultShippingRouteId,
} from '../utils/shippingRatesCsv';

interface ReserveQuantityModalProps {
  lang: Language;
  listing: MarketListingRecord;
  defaultBuyerName?: string;
  shippingRatesCsvUrl?: string;
  exchangeRateSyp?: number;
  adminWhatsappPhone?: string;
  onClose: () => void;
}

function formatUsd(amount: number): string {
  if (!Number.isFinite(amount)) return '$0';
  return Number.isInteger(amount)
    ? `$${amount.toLocaleString('en-US')}`
    : `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const ReserveQuantityModal: React.FC<ReserveQuantityModalProps> = ({
  lang,
  listing,
  defaultBuyerName = '',
  shippingRatesCsvUrl = DEFAULT_SHIPPING_RATES_CSV_URL,
  exchangeRateSyp = 145,
  adminWhatsappPhone = '',
  onClose,
}) => {
  const isAr = lang === 'ar';
  const meta = getExchangeCropMeta(listing.crop);
  const gov = getGovernorateById(listing.governorateId);
  const safeExchangeRate =
    Number.isFinite(exchangeRateSyp) && exchangeRateSyp >= 1 ? exchangeRateSyp : 145;
  const unitPriceKg =
    typeof listing.pricePerKgSyp === 'number' && listing.pricePerKgSyp > 0
      ? Math.round(listing.pricePerKgSyp)
      : 0;

  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [quantityValue, setQuantityValue] = useState('1');
  const [quantityUnit, setQuantityUnit] = useState<'kg' | 'ton'>('ton');
  const [shippingRates, setShippingRates] = useState<ShippingRateRow[]>(
    FALLBACK_SHIPPING_RATES
  );
  const [ratesSource, setRatesSource] = useState<'live' | 'fallback'>('fallback');
  const [ratesLoading, setRatesLoading] = useState<boolean>(false);
  const [selectedRouteId, setSelectedRouteId] = useState<string>(() =>
    matchDefaultShippingRouteId(FALLBACK_SHIPPING_RATES, listing.governorateId)
  );
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmed, setConfirmed] = useState<{
    waUrl: string | null;
    messageText: string;
    totalKg: number;
    estimatedTotal: number;
    qtyLabel: string;
    savedBuyerName: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setRatesLoading(true);
    void fetchShippingRatesCsv(shippingRatesCsvUrl)
      .then((res) => {
        if (cancelled) return;
        setShippingRates(res.rows);
        setRatesSource(res.source);
        setSelectedRouteId((prev) => {
          if (prev === 'none') return 'none';
          if (prev && res.rows.some((r) => r.routeId === prev)) return prev;
          return matchDefaultShippingRouteId(res.rows, listing.governorateId);
        });
      })
      .finally(() => {
        if (!cancelled) setRatesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shippingRatesCsvUrl, listing.governorateId]);

  const numericQty = useMemo(() => {
    const val = Number(quantityValue);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }, [quantityValue]);

  const totalKg = useMemo(() => {
    if (numericQty <= 0) return 0;
    return quantityUnit === 'ton' ? numericQty * 1000 : numericQty;
  }, [numericQty, quantityUnit]);

  const quantityTons = useMemo(() => totalKg / 1000, [totalKg]);

  const selectedRoute = useMemo(() => {
    if (selectedRouteId === 'none') return null;
    return shippingRates.find((r) => r.routeId === selectedRouteId) || null;
  }, [shippingRates, selectedRouteId]);

  // Pro-forma invoice calculations
  const goodsTotalSyp = useMemo(() => {
    if (totalKg <= 0 || unitPriceKg <= 0) return 0;
    return Math.round(totalKg * unitPriceKg);
  }, [totalKg, unitPriceKg]);

  const goodsTotalUsd = useMemo(
    () => (goodsTotalSyp > 0 ? Number((goodsTotalSyp / safeExchangeRate).toFixed(2)) : 0),
    [goodsTotalSyp, safeExchangeRate]
  );

  const suggestedTruckLabel = useMemo(() => {
    if (!selectedRoute) return '';
    if (quantityTons <= 5) {
      return isAr
        ? `شاحنة متوسطة (5 طن): ${selectedRoute.truck5tRange} $`
        : `Medium Truck (5T): $${selectedRoute.truck5tRange}`;
    }
    return isAr
      ? `براد / شاحنة كبيرة (10-12 طن): ${selectedRoute.truckLargeRange} $`
      : `Reefer / Heavy Truck (10-12T): $${selectedRoute.truckLargeRange}`;
  }, [selectedRoute, quantityTons, isAr]);

  const shippingTotalUsd = useMemo(() => {
    if (!selectedRoute || quantityTons <= 0) return 0;
    return Number((quantityTons * selectedRoute.costPerTonAvgUsd).toFixed(2));
  }, [selectedRoute, quantityTons]);

  const shippingTotalSyp = useMemo(
    () => Math.round(shippingTotalUsd * safeExchangeRate),
    [shippingTotalUsd, safeExchangeRate]
  );

  // Platform 3% verification & brokerage fee (applied on goods value)
  const platformFeeSyp = useMemo(
    () => (goodsTotalSyp > 0 ? Math.round(goodsTotalSyp * 0.03) : 0),
    [goodsTotalSyp]
  );

  const platformFeeUsd = useMemo(
    () => Number((goodsTotalUsd * 0.03).toFixed(2)),
    [goodsTotalUsd]
  );

  const grandTotalSyp = goodsTotalSyp + shippingTotalSyp + platformFeeSyp;
  const grandTotalUsd = Number((goodsTotalUsd + shippingTotalUsd + platformFeeUsd).toFixed(2));

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanBuyer = sanitizeText(buyerName, 120);
    if (cleanBuyer.length < 2) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال اسم المشتري أو المؤسسة (حرفان على الأقل).'
          : 'Please enter the buyer name (at least 2 characters).'
      );
      return;
    }

    if (numericQty <= 0 || numericQty > 1000000) {
      setErrorMsg(
        isAr ? 'يرجى إدخال كمية صحيحة أكبر من صفر.' : 'Please enter a valid positive quantity.'
      );
      return;
    }

    const cleanBuyerPhone = sanitizeText(buyerPhone, 32);
    const cleanUserNotes = sanitizeText(notes, 200);
    const shippingOrderTag = selectedRoute
      ? `شحن مبرد: ${selectedRoute.destinationGov} (${formatUsd(shippingTotalUsd)} / ${selectedRoute.estHours})`
      : 'استلام من أرض المزرعة (بدون شحن)';
    const cleanNotes = sanitizeText(
      [shippingOrderTag, cleanUserNotes].filter(Boolean).join(' | '),
      300
    );

    const qtyLabel =
      quantityUnit === 'ton'
        ? `${numericQty} ${isAr ? 'طن' : 'ton'} (${totalKg.toLocaleString('en-US')} ${isAr ? 'كغ' : 'kg'})`
        : `${numericQty.toLocaleString('en-US')} ${isAr ? 'كغ' : 'kg'} (${quantityTons.toLocaleString('en-US', { maximumFractionDigits: 3 })} ${isAr ? 'طن' : 'ton'})`;

    const goodsText =
      goodsTotalSyp > 0
        ? `${goodsTotalSyp.toLocaleString('en-US')} ل.س جديدة (~${formatUsd(goodsTotalUsd)})`
        : listing.pricePerTon || 'حسب الاتفاق';

    const feeText =
      goodsTotalSyp > 0
        ? `${platformFeeSyp.toLocaleString('en-US')} ل.س جديدة (~${formatUsd(platformFeeUsd)})`
        : 'تُحتسب 3% من قيمة البضاعة المتفق عليها';

    const locLabel = listing.regionName
      ? `${gov.nameAr} — ${listing.regionName}`
      : gov.nameAr;

    const waMessage = [
      `مرحباً ${listing.sellerName}،`,
      `🧾 فاتورة مبدئية — طلب حجز كمية عبر منصة «بورصة المحاصيل والأسعار المباشرة»:`,
      `• المحصول: ${meta.ar}`,
      `• موقع التحميل: ${locLabel}`,
      `• الكمية المطلوبة: ${qtyLabel}`,
      `• اسم المشتري: ${cleanBuyer}`,
      cleanBuyerPhone ? `• هاتف المشتري: ${cleanBuyerPhone}` : '',
      ``,
      `📊 تفصيل الفاتورة المبدئية التقديرية (بسعر صرف ${safeExchangeRate} ل.س جديدة/$):`,
      `1) قيمة البضاعة من أرض المركز/المزرعة: ${goodsText}`,
      selectedRoute
        ? `2) تكلفة النقل والشحن المبرد التقديرية إلى (${selectedRoute.destinationGov}): ${formatUsd(shippingTotalUsd)} (~${shippingTotalSyp.toLocaleString('en-US')} ل.س جديدة)`
        : `2) الشحن: استلام مباشر من أرض المزرعة (0$)`,
      selectedRoute
        ? `   • متوسط تكلفة الطن: ${selectedRoute.costPerTonAvgUsd}$ (النطاق: ${selectedRoute.costPerTonRange}$)`
        : '',
      selectedRoute ? `   • مدة الوصول المتوقعة: ${selectedRoute.estHours}` : '',
      selectedRoute ? `   • أجرة الشاحنة/البراد المقترحة: ${suggestedTruckLabel}` : '',
      `3) عمولة المنصة وخدمة التوثيق (3%): ${feeText}`,
      goodsTotalSyp > 0
        ? `✅ الإجمالي النهائي التقديري: ${grandTotalSyp.toLocaleString('en-US')} ل.س جديدة (~${formatUsd(grandTotalUsd)})`
        : selectedRoute
          ? `✅ إجمالي الشحن التقديري: ${formatUsd(shippingTotalUsd)} (~${shippingTotalSyp.toLocaleString('en-US')} ل.س جديدة) + قيمة البضاعة وعمولة 3%`
          : '',
      cleanUserNotes ? `• ملاحظات المشتري: ${cleanUserNotes}` : '',
    ]
      .filter((line) => line !== undefined && line !== '')
      .join('\n');

    // Route WhatsApp invoice strictly to ELSO Admin — never expose seller's phone publicly!
    const waUrl = adminWhatsappPhone
      ? buildWhatsAppUrl(adminWhatsappPhone, waMessage)
      : null;

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'marketOrders'), {
        listingId: sanitizeText(listing.id, 128),
        sellerName: sanitizeText(listing.sellerName, 120),
        sellerPhone: '', // Masked in public client; Admin resolves via listingId
        crop: sanitizeText(listing.crop, 80),
        governorateId: sanitizeText(listing.governorateId, 40),
        regionName: sanitizeText(listing.regionName || '', 80),
        buyerName: cleanBuyer,
        buyerPhone: cleanBuyerPhone,
        quantityValue: numericQty,
        quantityUnit,
        quantityKg: totalKg,
        unitPriceSypKg: unitPriceKg,
        estimatedTotalSyp: grandTotalSyp > 0 ? grandTotalSyp : goodsTotalSyp,
        notes: cleanNotes,
        status: 'new',
        createdAt: serverTimestamp(),
      });

      setConfirmed({
        waUrl,
        messageText: waMessage,
        totalKg,
        estimatedTotal: grandTotalSyp > 0 ? grandTotalSyp : goodsTotalSyp,
        qtyLabel,
        savedBuyerName: cleanBuyer,
      });
    } catch (error) {
      setErrorMsg(
        isAr
          ? 'تعذّر تسجيل إشعار الحجز حالياً، يرجى المحاولة مرة أخرى.'
          : 'Could not log your reservation right now. Please try again.'
      );
      try {
        handleFirestoreError(error, OperationType.CREATE, 'marketOrders');
      } catch {
        // Error surfaced inline inside modal
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMessage = () => {
    if (!confirmed) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(confirmed.messageText).catch(() => undefined);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reserve-qty-modal-title"
      className="fixed inset-0 z-[90] bg-[#052E1C]/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#FBF9F5] border border-emerald-500/30 shadow-2xl overflow-hidden text-[#052E1C] my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#052E1C] text-white px-5 py-4 flex items-start justify-between gap-3 border-b border-emerald-500/30">
          <div>
            <p className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5 mb-0.5">
              <Package className="w-3.5 h-3.5" />
              <span>
                {isAr
                  ? 'حجز كمية + حاسبة الشحن المبرد والفاتورة المبدئية'
                  : 'Quantity Reservation + Cold Shipping Invoice'}
              </span>
            </p>
            <h3 id="reserve-qty-modal-title" className="text-base font-extrabold text-white">
              {isAr ? `حجز محصول: ${meta.ar}` : `Reserve: ${meta.en}`}
            </h3>
            <p className="text-[11px] text-white/75 mt-0.5 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-emerald-300 shrink-0" />
              <span>
                {listing.sellerName} · {isAr ? gov.nameAr : gov.nameEn}
                {listing.regionName ? ` — ${listing.regionName}` : ''}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 cursor-pointer"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 max-h-[82vh] overflow-y-auto">
          {confirmed ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center text-center gap-2">
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h4 className="text-base font-extrabold text-[#052E1C]">
                  {isAr
                    ? 'تم تسجيل طلب الحجز وإعداد الفاتورة المبدئية!'
                    : 'Reservation & pro-forma invoice ready!'}
                </h4>
                <p className="text-xs text-[#052E1C]/75 leading-relaxed">
                  {isAr
                    ? 'تم تسجيل طلب الحجز في إدارة البورصة حمايةً لخصوصية الأطراف. يمكنك إرسال الفاتورة المبدئية مباشرة إلى إدارة ELSO لاستكمال التنسيق.'
                    : 'Your reservation is logged with ELSO Admin to protect privacy. Send the pro-forma invoice to ELSO Admin to coordinate completion.'}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-white border border-[#052E1C]/12 text-xs whitespace-pre-line leading-relaxed text-[#052E1C]/90">
                {confirmed.messageText}
              </div>

              <div className="space-y-2">
                {confirmed.waUrl && (
                  <a
                    href={confirmed.waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3 px-4 rounded-xl bg-[#052E1C] hover:bg-[#0B3B24] text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-colors shadow-sm"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span>
                      {isAr
                        ? 'إرسال الفاتورة المبدئية لإدارة ELSO عبر واتساب'
                        : 'Send Invoice to ELSO Admin via WhatsApp'}
                    </span>
                  </a>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="flex-1 py-2.5 px-3 rounded-xl border border-[#052E1C]/20 bg-white hover:bg-emerald-50 text-[#052E1C] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>{isAr ? 'تم نسخ نص الفاتورة' : 'Copied!'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{isAr ? 'نسخ نص الفاتورة' : 'Copy Invoice'}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-xl border border-[#052E1C]/20 bg-white hover:bg-stone-100 text-[#052E1C] text-xs font-bold cursor-pointer"
                  >
                    {isAr ? 'إغلاق' : 'Done'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleConfirm(e)} className="space-y-3.5">
              {/* Quantity + Unit */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2 space-y-1">
                  <label className="block text-xs font-bold text-[#052E1C]">
                    {isAr ? 'الكمية المطلوبة *' : 'Requested Quantity *'}
                  </label>
                  <input
                    required
                    type="number"
                    min={0.1}
                    max={1000000}
                    step="any"
                    value={quantityValue}
                    onChange={(e) => setQuantityValue(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm font-mono-tabular font-bold text-[#052E1C] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#052E1C]">
                    {isAr ? 'الوحدة' : 'Unit'}
                  </label>
                  <select
                    value={quantityUnit}
                    onChange={(e) => setQuantityUnit(e.target.value as 'kg' | 'ton')}
                    className="w-full h-10 px-2.5 rounded-xl border border-[#052E1C]/20 bg-white text-xs font-extrabold text-[#052E1C]"
                  >
                    <option value="ton">{isAr ? 'طن (1000 كغ)' : 'Ton (1000 kg)'}</option>
                    <option value="kg">{isAr ? 'كغ' : 'kg'}</option>
                  </select>
                </div>
              </div>

              {/* Refrigerated Shipping Destination Selector */}
              <div className="p-3.5 rounded-xl bg-sky-50/80 border border-sky-300/70 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label
                    htmlFor="shipping-dest-select"
                    className="text-xs font-extrabold text-sky-950 flex items-center gap-1.5"
                  >
                    <Truck className="w-4 h-4 text-sky-700 shrink-0" />
                    <span>
                      {isAr
                        ? 'محافظة الوصول (حاسبة الشحن المبرد)'
                        : 'Destination Governorate (Cold Shipping)'}
                    </span>
                  </label>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-sky-200 text-sky-800">
                    {ratesLoading
                      ? isAr
                        ? 'جاري المزامنة...'
                        : 'Syncing...'
                      : ratesSource === 'live'
                        ? isAr
                          ? 'مباشر من Google Sheets'
                          : 'Live Sheet'
                        : isAr
                          ? 'تسعيرة احتياطية مدمجة'
                          : 'Built-in Fallback'}
                  </span>
                </div>

                <select
                  id="shipping-dest-select"
                  value={selectedRouteId}
                  onChange={(e) => setSelectedRouteId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-sky-300 bg-white text-xs sm:text-sm font-bold text-[#052E1C] focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-500/20"
                >
                  {shippingRates.map((row) => (
                    <option key={row.routeId} value={row.routeId}>
                      {row.destinationGov} — {row.costPerTonAvgUsd}$/{isAr ? 'طن' : 't'} ({row.estHours})
                    </option>
                  ))}
                  <option value="none">
                    {isAr
                      ? 'بدون شحن (استلام مباشر من أرض المزرعة / البراد)'
                      : 'No shipping (Farm/Cold-store pickup)'}
                  </option>
                </select>

                {selectedRoute && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-sky-950/85 pt-0.5">
                    <span className="inline-flex items-center gap-1 font-bold">
                      <Clock className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      {isAr ? `مدة الوصول المتوقعة: ${selectedRoute.estHours}` : `ETA: ${selectedRoute.estHours}`}
                    </span>
                    <span className="font-mono-tabular font-semibold">
                      {isAr
                        ? `متوسط الطن: ${selectedRoute.costPerTonAvgUsd}$ (نطاق ${selectedRoute.costPerTonRange}$)`
                        : `Avg/ton: $${selectedRoute.costPerTonAvgUsd} (${selectedRoute.costPerTonRange})`}
                    </span>
                    <span className="w-full text-[11px] font-bold text-sky-900 bg-white/80 rounded-lg px-2.5 py-1.5 border border-sky-200">
                      🚛 {isAr ? 'الأجرة المقترحة للرحلة:' : 'Suggested truck:'}{' '}
                      <span className="font-mono-tabular">{suggestedTruckLabel}</span>
                    </span>
                  </div>
                )}
              </div>

              {/* Pro-Forma Invoice Breakdown */}
              <div className="rounded-xl bg-emerald-50 border border-emerald-600/25 p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between border-b border-emerald-600/15 pb-1.5">
                  <span className="font-extrabold text-[#052E1C]">
                    {isAr ? '🧾 الفاتورة المبدئية التقديرية' : '🧾 Estimated Pro-Forma Invoice'}
                  </span>
                  <span className="text-[10px] font-mono-tabular font-bold text-emerald-800">
                    1$ = {safeExchangeRate.toLocaleString('en-US')} {isAr ? 'ل.س جديدة' : 'New SYP'}
                  </span>
                </div>

                {/* 1. Goods Value */}
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[#052E1C]/85">
                    <span className="font-bold">
                      {isAr ? '1. قيمة البضاعة من أرض المركز/المزرعة' : '1. Goods value (farm gate)'}
                    </span>
                    <div className="text-[10px] text-[#052E1C]/65 font-mono-tabular">
                      {unitPriceKg > 0 && totalKg > 0
                        ? `${totalKg.toLocaleString('en-US')} ${isAr ? 'كغ' : 'kg'} × ${unitPriceKg.toLocaleString('en-US')} ${isAr ? 'ل.س' : 'SYP'}`
                        : isAr
                          ? 'حسب الاتفاق مع المزارع'
                          : 'Negotiable with farmer'}
                    </div>
                  </div>
                  <div className="text-end font-mono-tabular shrink-0">
                    <div className="font-extrabold text-[#052E1C]">
                      {goodsTotalSyp > 0
                        ? formatSypPrice(goodsTotalSyp, isAr)
                        : listing.pricePerTon || '—'}
                    </div>
                    {goodsTotalSyp > 0 && (
                      <div className="text-[10px] text-[#052E1C]/65">~{formatUsd(goodsTotalUsd)}</div>
                    )}
                  </div>
                </div>

                {/* 2. Shipping Cost */}
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[#052E1C]/85">
                    <span className="font-bold">
                      {isAr ? '2. تكلفة النقل والشحن التقديرية' : '2. Estimated shipping cost'}
                    </span>
                    <div className="text-[10px] text-[#052E1C]/65 font-mono-tabular">
                      {selectedRoute
                        ? `${quantityTons.toLocaleString('en-US', { maximumFractionDigits: 3 })} ${isAr ? 'طن' : 't'} × ${selectedRoute.costPerTonAvgUsd}$ · ${selectedRoute.estHours}`
                        : isAr
                          ? 'استلام مباشر من المزرعة (0$)'
                          : 'Direct pickup ($0)'}
                    </div>
                  </div>
                  <div className="text-end font-mono-tabular shrink-0">
                    <div className="font-extrabold text-sky-900">
                      {selectedRoute ? formatUsd(shippingTotalUsd) : '$0'}
                    </div>
                    {selectedRoute && (
                      <div className="text-[10px] text-[#052E1C]/65">
                        ~{formatSypPrice(shippingTotalSyp, isAr)}
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Platform 3% Fee */}
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[#052E1C]/85">
                    <span className="font-bold">
                      {isAr
                        ? '3. عمولة المنصة وخدمة التوثيق (3%)'
                        : '3. Platform & verification fee (3%)'}
                    </span>
                  </div>
                  <div className="text-end font-mono-tabular shrink-0">
                    <div className="font-extrabold text-amber-800">
                      {goodsTotalSyp > 0 ? formatSypPrice(platformFeeSyp, isAr) : '3%'}
                    </div>
                    {goodsTotalSyp > 0 && (
                      <div className="text-[10px] text-[#052E1C]/65">~{formatUsd(platformFeeUsd)}</div>
                    )}
                  </div>
                </div>

                {/* Grand Total */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-emerald-600/25">
                  <span className="text-xs sm:text-sm font-extrabold text-[#052E1C]">
                    {isAr ? 'الإجمالي النهائي التقديري' : 'Estimated Grand Total'}
                  </span>
                  <div className="text-end font-mono-tabular">
                    <div className="text-base sm:text-lg font-extrabold text-emerald-900">
                      {goodsTotalSyp > 0
                        ? formatSypPrice(grandTotalSyp, isAr)
                        : selectedRoute
                          ? `${formatUsd(shippingTotalUsd)} + ${isAr ? 'قيمة البضاعة' : 'goods'}`
                          : '—'}
                    </div>
                    {goodsTotalSyp > 0 && (
                      <div className="text-[11px] font-bold text-emerald-800">
                        ~{formatUsd(grandTotalUsd)}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Buyer Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#052E1C]">
                    {isAr ? 'اسم المشتري / المؤسسة *' : 'Buyer / Business Name *'}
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
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm text-[#052E1C] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>

                {/* Buyer Phone (optional) */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#052E1C]">
                    {isAr ? 'هاتف / واتساب المشتري' : 'Buyer WhatsApp / Phone'}
                  </label>
                  <input
                    type="tel"
                    maxLength={32}
                    dir="ltr"
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    placeholder="+963 9XX XXX XXX"
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm font-mono-tabular text-[#052E1C] text-start focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>
              </div>

              {/* Optional short note */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#052E1C]">
                  {isAr ? 'ملاحظات إضافية (اختياري)' : 'Notes (optional)'}
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={isAr ? 'مثال: الاستلام صباحاً مع الفرز والتبريد' : 'e.g. Morning refrigerated pickup'}
                  className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm text-[#052E1C]"
                />
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-bold text-red-800"
                >
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-xs"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Package className="w-4 h-4" />
                  )}
                  <span>
                    {submitting
                      ? isAr
                        ? 'جاري إعداد الفاتورة...'
                        : 'Preparing...'
                      : isAr
                        ? 'تأكيد الطلب وإرسال الفاتورة عبر واتساب'
                        : 'Confirm & Send Invoice on WhatsApp'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="px-4 py-3 rounded-xl border border-[#052E1C]/20 bg-white text-xs font-bold text-[#052E1C] cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
