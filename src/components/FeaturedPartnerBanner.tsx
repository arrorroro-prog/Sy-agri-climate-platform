import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  MapPin,
  Megaphone,
  MessageCircle,
  Send,
  Star,
  X,
} from 'lucide-react';
import { Language, SponsoredBannerRecord } from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';

function getDamascusTodayIso(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Damascus',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to UTC
  }
  return new Date().toISOString().slice(0, 10);
}

interface FeaturedPartnerBannerProps {
  lang: Language;
  banners: SponsoredBannerRecord[];
  placement: 'solar' | 'market';
  selectedGovId?: string;
  adminWhatsappPhone?: string;
}

export const FeaturedPartnerBanner: React.FC<FeaturedPartnerBannerProps> = ({
  lang,
  banners,
  placement,
  selectedGovId = 'damascus',
  adminWhatsappPhone = '',
}) => {
  const isAr = lang === 'ar';
  const todayIso = useMemo(() => getDamascusTodayIso(), []);

  // Show ONLY active, non-expired banners matching this placement; prioritize selected governorate
  const activeBanners = useMemo(() => {
    const valid = banners.filter((b) => {
      const targetPlacement = b.placement || 'both';
      const matchesSlot = targetPlacement === 'both' || targetPlacement === placement;
      return (
        b.isActive === true &&
        typeof b.expiresAtDate === 'string' &&
        b.expiresAtDate >= todayIso &&
        matchesSlot
      );
    });
    return valid.sort((a, b) => {
      const aMatch = a.governorateId === selectedGovId ? 0 : a.governorateId === 'all' ? 1 : 2;
      const bMatch = b.governorateId === selectedGovId ? 0 : b.governorateId === 'all' ? 1 : 2;
      return aMatch - bMatch;
    });
  }, [banners, placement, selectedGovId, todayIso]);

  const [index, setIndex] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [ticketCode, setTicketCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Ad-space booking request state (for fallback default promo banner)
  const [bookingCompany, setBookingCompany] = useState('');
  const [bookingActivity, setBookingActivity] = useState('منظومات طاقة شمسية');
  const [bookingGovId, setBookingGovId] = useState(
    SYRIA_GOVERNORATES.some((g) => g.id === selectedGovId) ? selectedGovId : 'damascus'
  );
  const [bookingPhone, setBookingPhone] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [bookingSuccess, setBookingSuccess] = useState(false);

  useEffect(() => {
    if (!modalOpen && !bookingModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
        setBookingModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, bookingModalOpen]);

  const handleOpenBookingModal = () => {
    setBookingError('');
    setBookingSuccess(false);
    if (SYRIA_GOVERNORATES.some((g) => g.id === selectedGovId)) {
      setBookingGovId(selectedGovId);
    }
    setBookingModalOpen(true);
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError('');

    const cleanCompany = sanitizeText(bookingCompany, 120);
    const cleanActivity = sanitizeText(bookingActivity, 120);
    const cleanPhone = sanitizeText(bookingPhone, 32);

    if (cleanCompany.length < 2) {
      setBookingError(isAr ? 'يرجى إدخال اسم الشركة أو الجهة.' : 'Enter company name.');
      return;
    }
    if (cleanActivity.length < 2) {
      setBookingError(isAr ? 'يرجى تحديد أو إدخال النشاط.' : 'Enter business activity.');
      return;
    }
    if (cleanPhone.length < 6) {
      setBookingError(isAr ? 'يرجى إدخال رقم هاتف / واتساب صحيح.' : 'Enter valid phone number.');
      return;
    }

    setBookingSubmitting(true);
    try {
      await addDoc(collection(db, 'adBookingRequests'), {
        companyName: cleanCompany,
        businessActivity: cleanActivity,
        governorateId: bookingGovId,
        phone: cleanPhone,
        placement,
        status: 'new',
        createdAt: serverTimestamp(),
      });
      setBookingSuccess(true);
      setBookingCompany('');
      setBookingPhone('');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'adBookingRequests');
      setBookingError(
        isAr ? 'تعذّر إرسال طلب الحجز حالياً، يرجى المحاولة مجدداً.' : 'Failed to submit booking request.'
      );
    } finally {
      setBookingSubmitting(false);
    }
  };

  // Fallback smart promo banner when no paid banner is active for this placement
  if (activeBanners.length === 0) {
    return (
      <>
        <aside
          aria-label={isAr ? 'مساحة إعلانية متاحة للحجز' : 'Available Sponsored Ad Space'}
          className="relative rounded-2xl bg-gradient-to-l from-[#052E1C] via-[#073B25] to-[#052E1C] border-2 border-amber-400/55 ring-1 ring-emerald-400/20 text-white shadow-sm overflow-hidden"
        >
          {/* Corner Badge */}
          <div className="absolute top-0 start-0 px-3 py-1 rounded-be-xl bg-amber-400 text-[#052E1C] text-[10px] font-extrabold inline-flex items-center gap-1 shadow-2xs">
            <Megaphone className="w-3 h-3 shrink-0" />
            <span>{isAr ? 'مساحة متاحة للحجز' : 'Ad Space Available'}</span>
          </div>

          <div className="px-4 sm:px-5 pt-8 pb-3.5 md:pt-7 md:pb-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-amber-200 leading-snug">
                {isAr
                  ? 'مساحة إعلانية مميزة لشركتك الزراعية أو منظومات الطاقة الشمسية 📢'
                  : 'Featured ad space for your agri-business or solar company 📢'}
              </h3>
              <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                {isAr
                  ? 'وصّل عروضك مباشرة إلى آلاف المزارعين المهتمين في محافظتك — احجز مقعدك الإعلاني الآن.'
                  : 'Reach thousands of farmers directly in your governorate — book your ad slot now.'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenBookingModal}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Megaphone className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'احجز إعلانك الآن' : 'Book Your Ad Now'}</span>
            </button>
          </div>
        </aside>

        {/* Click-Only Ad-Space Booking Modal (NEVER shown automatically!) */}
        {bookingModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isAr ? 'طلب حجز مساحة إعلانية' : 'Book Ad Space Request'}
            dir={isAr ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[105] bg-[#052E1C]/75 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setBookingModalOpen(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-[#FBF9F5] border-2 border-amber-400/75 shadow-2xl overflow-hidden text-[#052E1C]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="deep-forest-surface text-white px-5 py-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                    <Megaphone className="w-3 h-3" />
                    <span>{isAr ? 'حجز مساحة إعلانية للشركاء' : 'Partner Ad Booking'}</span>
                  </div>
                  <h4 className="text-sm sm:text-base font-extrabold truncate">
                    {isAr ? 'طلب حجز إعلان مميز في ELSO' : 'Reserve Featured Ad Space'}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setBookingModalOpen(false)}
                  aria-label={isAr ? 'إغلاق' : 'Close'}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {bookingSuccess ? (
                  <div className="space-y-3 text-center py-2">
                    <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                    <h5 className="text-base font-extrabold text-[#052E1C]">
                      {isAr
                        ? 'تم استلام طلب حجز المساحة الإعلانية بنجاح!'
                        : 'Ad Space Request Received!'}
                    </h5>
                    <p className="text-xs text-[#052E1C]/75 leading-relaxed">
                      {isAr
                        ? 'وصل طلبك مباشرةً إلى إدارة ELSO، وسيتواصل فريقنا معك قريباً لتأكيد باقة الإعلان وتفعيله في محافظتك.'
                        : 'Your request has been sent to ELSO Admin. Our team will reach out shortly to activate your banner.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setBookingModalOpen(false)}
                      className="px-5 py-2 rounded-xl gloss-emerald text-white text-xs font-extrabold cursor-pointer"
                    >
                      {isAr ? 'إغلاق' : 'Close'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleSubmitBooking(e)} className="space-y-3">
                    <p className="text-xs text-[#052E1C]/80 leading-relaxed bg-amber-50/85 border border-amber-200 rounded-xl p-3">
                      {isAr
                        ? 'أدخل بيانات شركتك وسيتواصل معك فريق ELSO لحجز المساحة الإعلانية وإطلاق عرضك أمام المزارعين.'
                        : 'Leave your company details and ELSO will follow up to activate your sponsored banner.'}
                    </p>

                    <div>
                      <label className="block text-xs font-bold text-[#052E1C] mb-1">
                        {isAr ? 'اسم الشركة / الجهة' : 'Company Name'}
                      </label>
                      <input
                        required
                        type="text"
                        maxLength={120}
                        value={bookingCompany}
                        onChange={(e) => setBookingCompany(e.target.value)}
                        placeholder={isAr ? 'مثال: شركة النور للطاقة الشمسية' : 'e.g., Al-Nour Solar Co.'}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-[#052E1C]/20 text-sm text-[#052E1C] focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#052E1C] mb-1">
                        {isAr ? 'النشاط' : 'Business Activity'}
                      </label>
                      <select
                        value={bookingActivity}
                        onChange={(e) => setBookingActivity(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-[#052E1C]/20 text-sm font-bold text-[#052E1C] focus:outline-none focus:border-emerald-600"
                      >
                        <option value="منظومات طاقة شمسية">
                          {isAr ? 'منظومات طاقة شمسية' : 'Solar Systems'}
                        </option>
                        <option value="صيدلية ومستلزمات زراعية">
                          {isAr ? 'صيدلية ومستلزمات زراعية' : 'Agri Pharmacy & Inputs'}
                        </option>
                        <option value="تجارة محاصيل وتصدير">
                          {isAr ? 'تجارة محاصيل وتصدير' : 'Crop Trading & Export'}
                        </option>
                        <option value="أنظمة ري ومضخات">
                          {isAr ? 'أنظمة ري ومضخات' : 'Irrigation & Pumps'}
                        </option>
                        <option value="نشاط زراعي آخر">
                          {isAr ? 'نشاط زراعي آخر' : 'Other Agri Business'}
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#052E1C] mb-1">
                        {isAr ? 'المحافظة' : 'Governorate'}
                      </label>
                      <select
                        value={bookingGovId}
                        onChange={(e) => setBookingGovId(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-[#052E1C]/20 text-sm font-bold text-[#052E1C] focus:outline-none focus:border-emerald-600"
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
                        {isAr ? 'رقم الهاتف / الواتساب' : 'Phone / WhatsApp'}
                      </label>
                      <input
                        required
                        type="tel"
                        dir="ltr"
                        maxLength={32}
                        value={bookingPhone}
                        onChange={(e) => setBookingPhone(e.target.value)}
                        placeholder="+963 9XX XXX XXX"
                        className="w-full h-10 px-3 rounded-xl bg-white border border-[#052E1C]/20 text-sm font-mono-tabular text-[#052E1C] focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    {bookingError && (
                      <p className="text-xs font-bold text-rose-700">{bookingError}</p>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setBookingModalOpen(false)}
                        className="px-4 py-2 rounded-xl border border-[#052E1C]/15 bg-white hover:bg-[#F3EFE6] text-[#052E1C] text-xs font-bold cursor-pointer"
                      >
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={bookingSubmitting}
                        className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
                      >
                        <Megaphone className="w-3.5 h-3.5" />
                        <span>
                          {bookingSubmitting
                            ? isAr
                              ? 'جارٍ الإرسال...'
                              : 'Sending...'
                            : isAr
                              ? 'إرسال طلب الحجز'
                              : 'Submit Booking Request'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  const safeIndex = index % activeBanners.length;
  const banner = activeBanners[safeIndex];
  const govLabel =
    banner.governorateId === 'all'
      ? isAr
        ? 'كافة المحافظات (14)'
        : 'All 14 Governorates'
      : isAr
        ? getGovernorateById(banner.governorateId).nameAr
        : getGovernorateById(banner.governorateId).nameEn;

  const targetGovIdForTicket =
    banner.governorateId !== 'all' &&
    SYRIA_GOVERNORATES.some((g) => g.id === banner.governorateId)
      ? banner.governorateId
      : SYRIA_GOVERNORATES.some((g) => g.id === selectedGovId)
        ? selectedGovId
        : 'damascus';

  const handleOpenConfirmModal = () => {
    setErrorMsg('');
    setTicketCode(null);
    setModalOpen(true);
  };

  const handleCopyCode = async () => {
    if (!ticketCode) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(ticketCode);
      }
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = sanitizeText(fullName, 120);
    const cleanPhone = sanitizeText(phone, 32);

    if (cleanName.length < 2) {
      setErrorMsg(isAr ? 'يرجى إدخال الاسم الكامل.' : 'Please enter your name.');
      return;
    }
    if (cleanPhone.length < 6) {
      setErrorMsg(isAr ? 'يرجى إدخال رقم هاتف / واتساب صحيح.' : 'Please enter a valid phone number.');
      return;
    }

    const requestDate = getDamascusTodayIso();
    const year = requestDate.slice(0, 4);

    setSubmitting(true);
    try {
      const counterRef = doc(db, 'counters', 'elsoLeadSeq');
      const leadRef = doc(collection(db, 'elsoLeads'));

      // Generate official sequential Deal Ticket reference (#ELSO-YYYY-XXX) without exposing partner phone
      const generatedCode = await runTransaction(db, async (tx) => {
        const snap = await tx.get(counterRef);
        const nextSeq = snap.exists()
          ? Number((snap.data() as { seq?: number }).seq || 0) + 1
          : 1;
        tx.set(counterRef, { seq: nextSeq });

        const padded = String(nextSeq).padStart(3, '0');
        const code = `#ELSO-${year}-${padded}`;

        const combinedNotes = sanitizeText(
          `طلب عرض شريك ممول (${placement === 'solar' ? 'الطاقة الشمسية' : 'السوق'}): ${banner.advertiserName}`,
          300
        );

        tx.set(leadRef, {
          referralCode: code,
          farmerName: cleanName,
          governorateId: targetGovIdForTicket,
          regionName: 'إعلان ممول — ELSO',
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
      setFullName('');
      setPhone('');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'elsoLeads/counters');
      setErrorMsg(
        isAr ? 'تعذّر إرسال الطلب حالياً، يرجى المحاولة مجدداً.' : 'Could not submit request. Try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const adminWaUrl =
    ticketCode && adminWhatsappPhone
      ? buildWhatsAppUrl(
          adminWhatsappPhone,
          `مرحباً إدارة ELSO، أرغب بالاستفادة من عرض الشريك الممول «${banner.advertiserName}» برقم التذكرة المرجعي (${ticketCode}).`
        )
      : null;

  return (
    <>
      <aside
        aria-label={isAr ? 'مساحة إعلانية لشريك ممول معتمد' : 'Featured Sponsored Partner'}
        className="relative rounded-2xl bg-gradient-to-l from-amber-50/90 via-[#FBF9F5] to-emerald-50/60 border-2 border-amber-400/75 ring-1 ring-emerald-700/15 shadow-sm overflow-hidden"
      >
        {/* Corner Sponsored Badge */}
        <div className="absolute top-0 start-0 px-3 py-1 rounded-be-xl bg-gradient-to-l from-amber-400 to-yellow-300 text-[#052E1C] text-[10px] font-extrabold inline-flex items-center gap-1 shadow-2xs">
          <Star className="w-3 h-3 fill-[#052E1C]" />
          <span>{isAr ? 'شريك ممول ⭐' : 'Sponsored Partner ⭐'}</span>
        </div>

        {/* Slim Non-Intrusive Horizontal Banner Row */}
        <div className="px-4 sm:px-5 pt-8 pb-3.5 md:pt-7 md:pb-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm sm:text-base font-extrabold text-[#052E1C]">
                {banner.advertiserName}
              </span>

              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-700/10 border border-emerald-700/20 text-[11px] font-bold text-emerald-900">
                <MapPin className="w-3 h-3 text-emerald-700 shrink-0" />
                <span>{govLabel}</span>
              </span>
            </div>

            <p className="text-xs sm:text-sm text-[#052E1C]/85 leading-relaxed">
              {banner.promoText}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeBanners.length > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIndex((prev) => (prev - 1 + activeBanners.length) % activeBanners.length)}
                  aria-label={isAr ? 'الإعلان السابق' : 'Previous sponsor'}
                  className="p-1.5 rounded-lg border border-[#052E1C]/15 bg-white hover:bg-[#F3EFE6] text-[#052E1C] cursor-pointer"
                >
                  {isAr ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIndex((prev) => (prev + 1) % activeBanners.length)}
                  aria-label={isAr ? 'الإعلان التالي' : 'Next sponsor'}
                  className="p-1.5 rounded-lg border border-[#052E1C]/15 bg-white hover:bg-[#F3EFE6] text-[#052E1C] cursor-pointer"
                >
                  {isAr ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleOpenConfirmModal}
              className="min-h-[40px] px-4 py-2 rounded-xl gloss-emerald text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs hover:opacity-95 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'استفد من العرض عبر ELSO' : 'Claim Offer via ELSO'}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Quick User-Triggered Confirmation Modal (NEVER shown automatically!) */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isAr ? 'تأكيد طلب العرض الممول' : 'Confirm Sponsored Offer Request'}
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-[105] bg-[#052E1C]/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#FBF9F5] border-2 border-amber-400/70 shadow-2xl overflow-hidden text-[#052E1C]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="deep-forest-surface text-white px-5 py-3.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                  <Star className="w-3 h-3 fill-amber-300" />
                  <span>{isAr ? 'شريك ممول معتمد' : 'Verified Sponsored Partner'}</span>
                </div>
                <h4 className="text-sm sm:text-base font-extrabold truncate">
                  {banner.advertiserName}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {ticketCode ? (
                <div className="space-y-3 text-center">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <h5 className="text-base font-extrabold text-[#052E1C]">
                    {isAr
                      ? 'تم إصدار تذكرة الصفقة المرجعية بنجاح!'
                      : 'Deal Ticket Generated!'}
                  </h5>
                  <div
                    dir="ltr"
                    className="inline-block px-4 py-2 rounded-xl bg-[#052E1C] text-amber-300 text-base font-mono-tabular font-extrabold tracking-wide"
                  >
                    {ticketCode}
                  </div>
                  <p className="text-xs text-[#052E1C]/75 leading-relaxed">
                    {isAr
                      ? 'حمايةً لخصوصية الأطراف، لا يُكشف رقم هاتف المعلن مباشرة. ستتواصل معك إدارة ELSO لتأمين العرض ضمن هذه التذكرة المرجعية.'
                      : 'Partner phone stays private. ELSO Admin will contact you to fulfill this offer using your reference ticket.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      className="px-4 py-2 rounded-xl border border-[#052E1C]/20 bg-white hover:bg-[#F3EFE6] text-[#052E1C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>{isAr ? 'تم النسخ' : 'Copied'}</span>
                        </>
                      ) : (
                        <>
                          <ClipboardCopy className="w-3.5 h-3.5" />
                          <span>{isAr ? 'نسخ رقم التذكرة' : 'Copy Ticket'}</span>
                        </>
                      )}
                    </button>
                    {adminWaUrl && (
                      <a
                        href={adminWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 rounded-xl gloss-emerald text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{isAr ? 'واتساب الإدارة' : 'WhatsApp Admin'}</span>
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmitRequest(e)} className="space-y-3">
                  <p className="text-xs text-[#052E1C]/80 leading-relaxed bg-amber-50/80 border border-amber-200 rounded-xl p-3">
                    {isAr
                      ? 'أدخل اسمك ورقم هاتفك لإصدار تذكرة صفقة مرجعية (Deal Ticket) في الإدارة دون كشف رقم المعلن مباشرة في الواجهة.'
                      : 'Enter your name and phone to generate a Deal Ticket in Admin without exposing the advertiser phone publicly.'}
                  </p>

                  <div>
                    <label className="block text-xs font-bold text-[#052E1C] mb-1">
                      {isAr ? 'اسم العميل' : 'Your Name'}
                    </label>
                    <input
                      required
                      type="text"
                      autoComplete="off"
                      maxLength={120}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={
                        isAr
                          ? 'مثال: شركة الساحل للتجارة / مزرعة النور'
                          : 'e.g. Al-Sahel Trading Co. / Al-Nour Farm'
                      }
                      className="w-full h-10 px-3 rounded-xl bg-white border border-[#052E1C]/20 text-sm text-[#052E1C] focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#052E1C] mb-1">
                      {isAr ? 'رقم الهاتف / الواتساب' : 'Phone / WhatsApp'}
                    </label>
                    <input
                      required
                      type="tel"
                      dir="ltr"
                      maxLength={32}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+963 9XX XXX XXX"
                      className="w-full h-10 px-3 rounded-xl bg-white border border-[#052E1C]/20 text-sm font-mono-tabular text-[#052E1C] focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  {errorMsg && <p className="text-xs font-bold text-rose-700">{errorMsg}</p>}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-[#052E1C]/15 bg-white hover:bg-[#F3EFE6] text-[#052E1C] text-xs font-bold cursor-pointer"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2 rounded-xl gloss-emerald text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {submitting
                          ? isAr
                            ? 'جارٍ الإصدار...'
                            : 'Submitting...'
                          : isAr
                            ? 'تأكيد وإصدار التذكرة'
                            : 'Confirm & Issue Ticket'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
