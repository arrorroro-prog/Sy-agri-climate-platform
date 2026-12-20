import React, { useMemo, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  X,
} from 'lucide-react';
import { Language, MarketListingRecord } from '../types';
import { getGovernorateById } from '../data/syriaData';
import { formatSypPrice, getExchangeCropMeta } from '../data/marketCrops';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';

interface ReserveQuantityModalProps {
  lang: Language;
  listing: MarketListingRecord;
  defaultBuyerName?: string;
  onClose: () => void;
}

export const ReserveQuantityModal: React.FC<ReserveQuantityModalProps> = ({
  lang,
  listing,
  defaultBuyerName = '',
  onClose,
}) => {
  const isAr = lang === 'ar';
  const meta = getExchangeCropMeta(listing.crop);
  const gov = getGovernorateById(listing.governorateId);
  const unitPriceKg =
    typeof listing.pricePerKgSyp === 'number' && listing.pricePerKgSyp > 0
      ? Math.round(listing.pricePerKgSyp)
      : 0;

  const [buyerName, setBuyerName] = useState(defaultBuyerName);
  const [buyerPhone, setBuyerPhone] = useState('');
  const [quantityValue, setQuantityValue] = useState('50');
  const [quantityUnit, setQuantityUnit] = useState<'kg' | 'ton'>('kg');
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

  const numericQty = useMemo(() => {
    const val = Number(quantityValue);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }, [quantityValue]);

  const totalKg = useMemo(() => {
    if (numericQty <= 0) return 0;
    return quantityUnit === 'ton' ? numericQty * 1000 : numericQty;
  }, [numericQty, quantityUnit]);

  const estimatedTotal = useMemo(() => {
    if (totalKg <= 0 || unitPriceKg <= 0) return 0;
    return Math.round(totalKg * unitPriceKg);
  }, [totalKg, unitPriceKg]);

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
    const cleanNotes = sanitizeText(notes, 300);
    const qtyLabel =
      quantityUnit === 'ton'
        ? `${numericQty} ${isAr ? 'طن' : 'ton'} (${totalKg.toLocaleString('en-US')} ${isAr ? 'كغ' : 'kg'})`
        : `${numericQty.toLocaleString('en-US')} ${isAr ? 'كغ' : 'kg'}`;

    const totalText =
      estimatedTotal > 0
        ? `${estimatedTotal.toLocaleString('en-US')} ${isAr ? 'ل.س' : 'SYP'}`
        : listing.pricePerTon || (isAr ? 'حسب الاتفاق' : 'Negotiable');

    const locLabel = listing.regionName
      ? `${gov.nameAr} — ${listing.regionName}`
      : gov.nameAr;

    const waMessage = [
      `مرحباً ${listing.sellerName}،`,
      `أرغب بحجز كمية من عرضكم عبر منصة «بورصة المحاصيل والأسعار المباشرة»:`,
      `• المحصول: ${meta.ar}`,
      `• الموقع: ${locLabel}`,
      `• الكمية المطلوبة: ${qtyLabel}`,
      `• إجمالي السعر التقديري: ${totalText}`,
      `• اسم المشتري: ${cleanBuyer}`,
      cleanBuyerPhone ? `• هاتف المشتري: ${cleanBuyerPhone}` : '',
      cleanNotes ? `• ملاحظات: ${cleanNotes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const waUrl = listing.whatsappPhone
      ? buildWhatsAppUrl(listing.whatsappPhone, waMessage)
      : null;

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'marketOrders'), {
        listingId: sanitizeText(listing.id, 128),
        sellerName: sanitizeText(listing.sellerName, 120),
        sellerPhone: sanitizeText(listing.whatsappPhone || '', 32),
        crop: sanitizeText(listing.crop, 80),
        governorateId: sanitizeText(listing.governorateId, 40),
        regionName: sanitizeText(listing.regionName || '', 80),
        buyerName: cleanBuyer,
        buyerPhone: cleanBuyerPhone,
        quantityValue: numericQty,
        quantityUnit,
        quantityKg: totalKg,
        unitPriceSypKg: unitPriceKg,
        estimatedTotalSyp: estimatedTotal,
        notes: cleanNotes,
        status: 'new',
        createdAt: serverTimestamp(),
      });

      setConfirmed({
        waUrl,
        messageText: waMessage,
        totalKg,
        estimatedTotal,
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
        className="w-full max-w-md rounded-2xl bg-[#FBF9F5] border border-emerald-500/30 shadow-2xl overflow-hidden text-[#052E1C]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#052E1C] text-white px-5 py-4 flex items-start justify-between gap-3 border-b border-emerald-500/30">
          <div>
            <p className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5 mb-0.5">
              <Package className="w-3.5 h-3.5" />
              <span>{isAr ? 'حجز كمية مباشرة من المزارع' : 'Direct Quantity Reservation'}</span>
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
        <div className="p-5">
          {confirmed ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center text-center gap-2">
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h4 className="text-base font-extrabold text-[#052E1C]">
                  {isAr
                    ? 'تم تسجيل طلب الحجز في المنصة بنجاح!'
                    : 'Reservation logged successfully!'}
                </h4>
                <p className="text-xs text-[#052E1C]/75 leading-relaxed">
                  {isAr
                    ? 'تم إشعار إدارة البورصة بالطلب لتوثيق حركة الصفقات. اضغط الزر أدناه لفتح واتساب المزارع وإرسال رسالة الحجز الجاهزة.'
                    : 'Admin has been notified of your reservation. Tap below to send the ready-made WhatsApp message to the farmer.'}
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
                        ? 'فتح واتساب وإرسال رسالة الحجز للمزارع'
                        : 'Open WhatsApp & Send Order'}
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
                        <span>{isAr ? 'تم نسخ نص الرسالة' : 'Copied!'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{isAr ? 'نسخ نص الرسالة' : 'Copy Message'}</span>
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
            <form onSubmit={(e) => void handleConfirm(e)} className="space-y-4">
              {/* Quantity + Unit */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2 space-y-1">
                  <label className="block text-xs font-bold text-[#052E1C]">
                    {isAr ? 'الكمية المطلوبة *' : 'Requested Quantity *'}
                  </label>
                  <input
                    required
                    type="number"
                    min={0.5}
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
                    <option value="kg">{isAr ? 'كغ' : 'kg'}</option>
                    <option value="ton">{isAr ? 'طن (1000 كغ)' : 'Ton (1000 kg)'}</option>
                  </select>
                </div>
              </div>

              {/* Live Estimated Total Price */}
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-600/25 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold text-emerald-900">
                    {isAr ? 'إجمالي السعر التقديري' : 'Estimated Total Price'}
                  </p>
                  <p className="text-[10px] text-emerald-800/75 font-mono-tabular mt-0.5">
                    {unitPriceKg > 0 && totalKg > 0
                      ? `${totalKg.toLocaleString('en-US')} ${isAr ? 'كغ' : 'kg'} × ${unitPriceKg.toLocaleString('en-US')} ${isAr ? 'ل.س' : 'SYP'}`
                      : isAr
                        ? 'السعر النهائي حسب الاتفاق مع المزارع'
                        : 'Final price negotiable'}
                  </p>
                </div>
                <p className="text-lg font-extrabold text-[#052E1C] font-mono-tabular">
                  {unitPriceKg > 0 && estimatedTotal > 0
                    ? formatSypPrice(estimatedTotal, isAr)
                    : listing.pricePerTon || '—'}
                </p>
              </div>

              {/* Buyer Name */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#052E1C]">
                  {isAr ? 'اسم المشتري / المؤسسة *' : 'Buyer / Business Name *'}
                </label>
                <input
                  required
                  type="text"
                  minLength={2}
                  maxLength={120}
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder={isAr ? 'مثال: محمد العلي / متجر الخير' : 'e.g. Ahmad Ali'}
                  className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm text-[#052E1C] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              {/* Buyer Phone (optional) */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#052E1C]">
                  {isAr ? 'رقم هاتف / واتساب المشتري (اختياري)' : 'Buyer WhatsApp / Phone (optional)'}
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

              {/* Optional short note */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#052E1C]">
                  {isAr ? 'ملاحظات إضافية (اختياري)' : 'Notes (optional)'}
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={isAr ? 'مثال: الاستلام صباحاً مع الفرز' : 'e.g. Morning pickup'}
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
                        ? 'جاري تسجيل الحجز...'
                        : 'Saving...'
                      : isAr
                        ? 'تأكيد الحجز وإعداد رسالة واتساب'
                        : 'Confirm & Prepare WhatsApp'}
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
