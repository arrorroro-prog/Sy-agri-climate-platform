import React, { useState } from 'react';
import { collection, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Lock,
  MessageCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Language, MarketListingRecord } from '../types';
import { getGovernorateById } from '../data/syriaData';
import { formatSypPrice, getExchangeCropMeta } from '../data/marketCrops';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';
import { getDamascusDateStamp } from '../utils/csvExport';

interface MarketDealTicketModalProps {
  lang: Language;
  listing: MarketListingRecord;
  defaultName?: string;
  adminWhatsappPhone?: string;
  onClose: () => void;
}

export const MarketDealTicketModal: React.FC<MarketDealTicketModalProps> = ({
  lang,
  listing,
  defaultName = '',
  adminWhatsappPhone = '',
  onClose,
}) => {
  const isAr = lang === 'ar';
  const gov = getGovernorateById(listing.governorateId);
  const meta = getExchangeCropMeta(listing.crop);
  const isDemand = listing.listingType === 'factory_demand';
  const displayQty = listing.quantityLabel || `${listing.quantityTons} ${isAr ? 'طن' : 'Tons'}`;
  const displayPrice =
    typeof listing.pricePerKgSyp === 'number' && listing.pricePerKgSyp > 0
      ? `${formatSypPrice(listing.pricePerKgSyp, isAr)} / ${isAr ? 'كغ' : 'kg'}`
      : listing.pricePerTon;

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [ticketCode, setTicketCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = sanitizeText(fullName, 120);
    const cleanPhone = sanitizeText(phone, 32);
    const cleanNotes = sanitizeText(notes, 160);

    if (cleanName.length < 2) {
      setErrorMsg(
        isAr ? 'يرجى إدخال الاسم الكامل (حرفان على الأقل).' : 'Please enter your full name.'
      );
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 6) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال رقم هاتف / واتساب صحيح لتتواصل معك الإدارة.'
          : 'Please enter a valid phone/WhatsApp number.'
      );
      return;
    }

    const requestDate = getDamascusDateStamp();
    const year = requestDate.slice(0, 4);
    const refTag = listing.dealCode ? ` [${listing.dealCode}]` : '';
    const listingKind = isDemand ? 'طلب شراء سوق' : 'عرض بيع سوق';

    setSubmitting(true);
    try {
      const counterRef = doc(db, 'counters', 'elsoLeadSeq');
      const leadRef = doc(collection(db, 'elsoLeads'));

      // Sequential official reference ticket without exposing the seller's phone publicly
      const generatedCode = await runTransaction(db, async (tx) => {
        const snap = await tx.get(counterRef);
        const nextSeq = snap.exists()
          ? Number((snap.data() as { seq?: number }).seq || 0) + 1
          : 1;
        tx.set(counterRef, { seq: nextSeq });

        const padded = String(nextSeq).padStart(3, '0');
        const code = `#ELSO-${year}-${padded}`;

        const combinedNotes = sanitizeText(
          [
            `طلب إتمام ${listingKind}${refTag}: ${meta.ar} (${displayQty} · ${displayPrice})`,
            `صاحب الإعلان: ${listing.sellerName}`,
            cleanNotes ? `ملاحظة مقدم الطلب: ${cleanNotes}` : '',
          ]
            .filter(Boolean)
            .join(' | '),
          300
        );

        tx.set(leadRef, {
          referralCode: code,
          farmerName: cleanName,
          governorateId: listing.governorateId,
          regionName: sanitizeText(listing.regionName || 'سوق المحاصيل المباشر', 80),
          farmerPhone: cleanPhone,
          applicationType: 'irrigation_pumps',
          systemKw: 1,
          batteryKwh: 0,
          inverterKva: 0,
          notes: combinedNotes,
          requestDate,
          status: 'new',
          contractValueUsd: 0,
          commissionUsd: 0,
          commissionSyp: 0,
          exchangeRateSyp: 0,
          postedToFinance: false,
          financialRecordId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return code;
      });

      setTicketCode(generatedCode);
    } catch (error) {
      setErrorMsg(
        isAr
          ? 'تعذّر إصدار تذكرة الصفقة حالياً، يرجى المحاولة مجدداً.'
          : 'Could not create deal ticket right now. Please try again.'
      );
      try {
        handleFirestoreError(error, OperationType.WRITE, 'elsoLeads/counters');
      } catch {
        // Error surfaced inline
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = () => {
    if (!ticketCode) return;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(ticketCode).catch(() => undefined);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const adminWaUrl =
    ticketCode && adminWhatsappPhone
      ? buildWhatsAppUrl(
          adminWhatsappPhone,
          isAr
            ? `مرحباً إدارة ELSO، تم إصدار تذكرة طلب صفقة مرجعية (${ticketCode}) بخصوص ${isDemand ? 'طلب شراء' : 'عرض بيع'} (${meta.ar} — ${displayQty}) في محافظة ${gov.nameAr}${listing.dealCode ? ` [${listing.dealCode}]` : ''}.`
            : `Hello ELSO Admin, I issued deal ticket (${ticketCode}) for ${meta.en} (${displayQty}) in ${gov.nameEn}.`
        )
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="market-deal-ticket-title"
      className="fixed inset-0 z-[95] bg-[#052E1C]/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#FBF9F5] border border-emerald-500/35 shadow-2xl overflow-hidden text-[#052E1C] my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#052E1C] text-white px-5 py-4 flex items-start justify-between gap-3 border-b border-emerald-500/30">
          <div>
            <p className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5 mb-0.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? 'حماية الخصوصية · إصدار تذكرة صفقة مرجعية'
                  : 'Privacy Protected · Official Deal Ticket'}
              </span>
            </p>
            <h3 id="market-deal-ticket-title" className="text-base font-extrabold text-white">
              {isAr ? 'طلب إتمام الصفقة عبر ELSO' : 'Request Deal Completion via ELSO'}
            </h3>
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

        <div className="p-5">
          {ticketCode ? (
            <div className="space-y-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-extrabold text-[#052E1C]">
                  {isAr ? 'تم إصدار تذكرة الصفقة بنجاح!' : 'Deal Ticket Created!'}
                </h4>
                <p className="text-xs text-[#052E1C]/75 leading-relaxed">
                  {isAr
                    ? 'حمايةً لخصوصية الأطراف، يتم تنسيق التواصل وكشف الأرقام حصرياً عبر إدارة ELSO باستخدام الرقم المرجعي أدناه:'
                    : 'To protect privacy, contact coordination is handled exclusively by ELSO Admin using this reference code:'}
                </p>
              </div>

              <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#052E1C] text-emerald-300 border border-emerald-400/40 font-mono-tabular text-base font-extrabold">
                <span dir="ltr">{ticketCode}</span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="p-1 rounded-md hover:bg-white/10 text-white cursor-pointer"
                  aria-label={isAr ? 'نسخ الرقم المرجعي' : 'Copy ticket code'}
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>

              <div className="space-y-2 pt-1">
                {adminWaUrl && (
                  <a
                    href={adminWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-4 rounded-xl bg-[#052E1C] hover:bg-[#0B3B24] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span>
                      {isAr ? 'مراسلة إدارة ELSO عبر واتساب' : 'Message ELSO Admin on WhatsApp'}
                    </span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2.5 px-4 rounded-xl border border-[#052E1C]/20 bg-white hover:bg-stone-100 text-[#052E1C] text-xs font-bold cursor-pointer"
                >
                  {isAr ? 'إغلاق' : 'Done'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-1 text-xs">
                <div className="font-extrabold text-[#052E1C] flex items-center justify-between gap-2">
                  <span>
                    {isDemand ? (isAr ? `مطلوب: ${meta.ar}` : `Wanted: ${meta.en}`) : isAr ? meta.ar : meta.en}
                  </span>
                  {listing.dealCode && (
                    <span
                      dir="ltr"
                      className="px-2 py-0.5 rounded bg-[#052E1C] text-emerald-300 text-[10px] font-mono-tabular font-bold"
                    >
                      {listing.dealCode}
                    </span>
                  )}
                </div>
                <div className="text-[#052E1C]/75">
                  {isAr ? gov.nameAr : gov.nameEn}
                  {listing.regionName ? ` — ${listing.regionName}` : ''} · {displayQty} · {displayPrice}
                </div>
                <div className="text-[11px] font-bold text-emerald-800 flex items-center gap-1 pt-0.5">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>
                    {isAr
                      ? 'رقم هاتف صاحب الإعلان محجوب لحماية الخصوصية ويُنسّق عبر الإدارة.'
                      : 'Seller phone is masked for privacy and coordinated via Admin.'}
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#052E1C]">
                  {isAr ? 'الاسم الكامل / اسم المؤسسة *' : 'Full Name / Company *'}
                </label>
                <input
                  required
                  type="text"
                  autoComplete="off"
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: شركة الساحل للتجارة / مزرعة النور'
                      : 'e.g. Al-Sahel Trading Co. / Al-Nour Farm'
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm text-[#052E1C] focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#052E1C]">
                  {isAr ? 'رقم هاتفك / واتساب للتواصل من الإدارة *' : 'Your Phone / WhatsApp *'}
                </label>
                <input
                  required
                  type="tel"
                  dir="ltr"
                  maxLength={32}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+963 9XX XXX XXX"
                  className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm font-mono-tabular text-[#052E1C] text-start focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#052E1C]">
                  {isAr ? 'ملاحظة أو كمية مطلوبة (اختياري)' : 'Notes or quantity (optional)'}
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={isAr ? 'مثال: أرغب بـ 5 طن مع استلام من الموقع' : 'e.g., 5 tons pickup'}
                  className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm text-[#052E1C] focus:outline-none focus:border-emerald-600"
                />
              </div>

              {errorMsg && (
                <p role="alert" className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-xl gloss-emerald text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <BadgeCheck className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {submitting
                    ? isAr
                      ? 'جاري إصدار التذكرة...'
                      : 'Creating Ticket...'
                    : isAr
                      ? 'إصدار تذكرة صفقة مرجعية الآن'
                      : 'Issue Deal Ticket Now'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
