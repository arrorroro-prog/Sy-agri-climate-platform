import React, { useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  CalendarClock,
  CheckCircle2,
  LayoutGrid,
  MapPin,
  Megaphone,
  MessageCircle,
  PauseCircle,
  Pencil,
  Phone,
  PlayCircle,
  Plus,
  Save,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdBookingRequestRecord,
  AdBookingRequestStatus,
  Language,
  SponsoredBannerPlacement,
  SponsoredBannerRecord,
} from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';

interface AdminSponsoredBannersSectionProps {
  lang: Language;
  banners: SponsoredBannerRecord[];
  adBookingRequests?: AdBookingRequestRecord[];
  onStatusMessage: (msg: string) => void;
}

const PLACEMENT_META: Record<
  SponsoredBannerPlacement,
  { ar: string; en: string; badgeClass: string }
> = {
  both: {
    ar: 'كلاهما (الطاقة + السوق)',
    en: 'Both (Solar + Market)',
    badgeClass: 'bg-sky-500/20 border-sky-400/40 text-sky-200',
  },
  solar: {
    ar: 'تحت حاسبة الطاقة الشمسية',
    en: 'Below Solar Sizing',
    badgeClass: 'bg-amber-500/20 border-amber-400/40 text-amber-200',
  },
  market: {
    ar: 'أعلى تبويب السوق',
    en: 'Top of Market Tab',
    badgeClass: 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200',
  },
};

function getDamascusDateIso(offsetDays = 0): string {
  const target = new Date(Date.now() + offsetDays * 86_400_000);
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Damascus',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(target);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to UTC ISO date
  }
  return target.toISOString().slice(0, 10);
}

function getTimestampMs(val: unknown): number {
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export const AdminSponsoredBannersSection: React.FC<AdminSponsoredBannersSectionProps> = ({
  lang,
  banners,
  adBookingRequests = [],
  onStatusMessage,
}) => {
  const isAr = lang === 'ar';
  const todayIso = useMemo(() => getDamascusDateIso(0), []);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [advertiserName, setAdvertiserName] = useState('');
  const [promoText, setPromoText] = useState('');
  const [governorateId, setGovernorateId] = useState('all');
  const [placement, setPlacement] = useState<SponsoredBannerPlacement>('both');
  const [adValueAmount, setAdValueAmount] = useState('');
  const [adCurrency, setAdCurrency] = useState<'usd' | 'syp'>('usd');
  const [expiresAtDate, setExpiresAtDate] = useState(() => getDamascusDateIso(30));

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sortedBanners = useMemo(() => {
    return [...banners].sort(
      (a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt)
    );
  }, [banners]);

  const resetForm = () => {
    setEditingId(null);
    setAdvertiserName('');
    setPromoText('');
    setGovernorateId('all');
    setPlacement('both');
    setAdValueAmount('');
    setAdCurrency('usd');
    setExpiresAtDate(getDamascusDateIso(30));
    setFormError('');
  };

  const handleStartEdit = (banner: SponsoredBannerRecord) => {
    setEditingId(banner.id);
    setAdvertiserName(banner.advertiserName);
    setPromoText(banner.promoText);
    setGovernorateId(banner.governorateId);
    setPlacement(banner.placement || 'both');
    setExpiresAtDate(banner.expiresAtDate);
    setAdValueAmount('');
    setFormError('');
  };

  const handleSubmitBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = sanitizeText(advertiserName, 100);
    const cleanPromo = sanitizeText(promoText, 220);
    const rawValue = Number(adValueAmount || 0);

    if (cleanName.length < 2) {
      setFormError(isAr ? 'يرجى إدخال اسم الجهة المعلنة.' : 'Enter advertiser name.');
      return;
    }
    if (cleanPromo.length < 4) {
      setFormError(isAr ? 'يرجى إدخال نص عرض ترويجي واضح (4 أحرف على الأقل).' : 'Enter promo text.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAtDate)) {
      setFormError(isAr ? 'يرجى اختيار تاريخ انتهاء صالح.' : 'Pick a valid expiry date.');
      return;
    }
    if (!editingId && adValueAmount.trim() !== '' && (!Number.isFinite(rawValue) || rawValue < 0)) {
      setFormError(isAr ? 'قيمة عقد الإعلان غير صالحة.' : 'Invalid ad contract value.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        await updateDoc(doc(db, 'sponsoredBanners', editingId), {
          advertiserName: cleanName,
          promoText: cleanPromo,
          governorateId,
          placement,
          expiresAtDate,
          updatedAt: serverTimestamp(),
        });
        onStatusMessage(
          isAr
            ? `تم تحديث بيانات الإعلان الممول لـ «${cleanName}» بنجاح.`
            : `Updated banner "${cleanName}".`
        );
        resetForm();
        return;
      }

      const amountUsd =
        adCurrency === 'usd' && rawValue > 0 ? Math.min(10_000_000, Number(rawValue.toFixed(2))) : 0;
      const amountSyp =
        adCurrency === 'syp' && rawValue > 0 ? Math.min(10_000_000_000, Math.round(rawValue)) : 0;
      const hasRevenue = amountUsd > 0 || amountSyp > 0;

      const batch = writeBatch(db);
      const bannerRef = doc(collection(db, 'sponsoredBanners'));

      // Strictly public display fields ONLY (zero ad revenue amounts or private phone numbers)
      batch.set(bannerRef, {
        advertiserName: cleanName,
        promoText: cleanPromo,
        governorateId,
        placement,
        isActive: true,
        expiresAtDate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Automatically record confidential ad revenue in Super Admin Financial Ledger
      if (hasRevenue) {
        const recordDate = getDamascusDateIso(0);
        const monthKey = recordDate.slice(0, 7);
        const govLabel =
          governorateId === 'all'
            ? 'كافة المحافظات (14)'
            : getGovernorateById(governorateId).nameAr;
        const finRef = doc(collection(db, 'financialRecords'));

        batch.set(finRef, {
          recordType: 'income',
          category: 'other_income',
          title: sanitizeText(`إعلان ممول — ${cleanName}`, 160),
          amountUsd,
          amountSyp,
          monthKey,
          recordDate,
          currencyNote: adCurrency === 'usd' ? 'USD' : 'ل.س جديدة',
          notes: sanitizeText(
            `مساحة إعلانية (${PLACEMENT_META[placement].ar}) · المحافظة: ${govLabel} · حتى تاريخ ${expiresAtDate}`,
            400
          ),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      resetForm();

      onStatusMessage(
        hasRevenue
          ? isAr
            ? `تم نشر الإعلان الممول لشركة «${cleanName}» وترحيل قيمة العقد تلقائياً إلى إيرادات المحاسبة السرية.`
            : `Published banner for "${cleanName}" and recorded ad revenue.`
          : isAr
            ? `تم نشر الإعلان الممول لشركة «${cleanName}» بنجاح.`
            : `Published banner for "${cleanName}".`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'sponsoredBanners/financialRecords');
      setFormError(
        isAr ? 'تعذّر حفظ الإعلان — تحققي من الصلاحيات.' : 'Failed to save sponsored banner.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleBanner = async (banner: SponsoredBannerRecord) => {
    setBusyId(banner.id);
    try {
      const nextActive = !banner.isActive;
      await updateDoc(doc(db, 'sponsoredBanners', banner.id), {
        isActive: nextActive,
        updatedAt: serverTimestamp(),
      });
      onStatusMessage(
        nextActive
          ? isAr
            ? `تم تفعيل الإعلان الممول لـ «${banner.advertiserName}».`
            : `Activated banner "${banner.advertiserName}".`
          : isAr
            ? `تم إيقاف الإعلان الممول لـ «${banner.advertiserName}» مؤقتاً.`
            : `Paused banner "${banner.advertiserName}".`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `sponsoredBanners/${banner.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteBanner = async (banner: SponsoredBannerRecord) => {
    setBusyId(banner.id);
    try {
      await deleteDoc(doc(db, 'sponsoredBanners', banner.id));
      setConfirmDeleteId(null);
      if (editingId === banner.id) resetForm();
      onStatusMessage(
        isAr
          ? `تم حذف الإعلان الممول لـ «${banner.advertiserName}».`
          : `Deleted banner "${banner.advertiserName}".`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `sponsoredBanners/${banner.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateBookingStatus = async (
    req: AdBookingRequestRecord,
    nextStatus: AdBookingRequestStatus
  ) => {
    setBusyId(req.id);
    try {
      await updateDoc(doc(db, 'adBookingRequests', req.id), {
        status: nextStatus,
      });
      onStatusMessage(
        isAr
          ? `تم تحديث حالة طلب حجز الإعلان لشركة «${req.companyName}».`
          : `Updated booking status for "${req.companyName}".`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `adBookingRequests/${req.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteBookingRequest = async (req: AdBookingRequestRecord) => {
    setBusyId(req.id);
    try {
      await deleteDoc(doc(db, 'adBookingRequests', req.id));
      onStatusMessage(
        isAr
          ? `تم حذف طلب حجز الإعلان لشركة «${req.companyName}».`
          : `Deleted booking request for "${req.companyName}".`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `adBookingRequests/${req.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const sortedBookingRequests = useMemo(() => {
    return [...adBookingRequests].sort(
      (a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt)
    );
  }, [adBookingRequests]);

  const newBookingsCount = sortedBookingRequests.filter((r) => r.status === 'new').length;

  return (
    <section className="mt-6 rounded-2xl bg-[#042316]/90 border border-amber-400/35 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
            <Megaphone className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isAr
                ? 'محفوظ في Firestore · بدون نوافذ منبثقة مفاجئة · مرتبط بإيرادات المحاسبة السرية'
                : 'Synced with Firestore · Non-intrusive · Linked to Private Finance'}
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-white mt-0.5 flex flex-wrap items-center gap-2">
            <span>
              {isAr
                ? 'إدارة المساحات الإعلانية الممولة'
                : 'Sponsored Banner Spaces Manager'}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/35 text-amber-200 text-[11px] font-mono-tabular">
              {sortedBanners.filter((b) => b.isActive && b.expiresAtDate >= todayIso).length}{' '}
              {isAr ? 'نشط' : 'active'}
            </span>
          </h3>
        </div>
        {editingId && (
          <button
            type="button"
            onClick={resetForm}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>{isAr ? 'إلغاء التعديل' : 'Cancel Edit'}</span>
          </button>
        )}
      </div>

      {/* Add / Edit Banner Form */}
      <form
        onSubmit={(e) => void handleSubmitBanner(e)}
        className="rounded-xl bg-[#052E1C] border border-white/12 p-4 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'اسم الجهة المعلنة / الشركة' : 'Advertiser Name'}
            </label>
            <input
              required
              type="text"
              maxLength={100}
              value={advertiserName}
              onChange={(e) => setAdvertiserName(e.target.value)}
              placeholder={isAr ? 'مثال: شركة الشمس السورية للطاقة' : 'e.g., Syria Solar Co.'}
              className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-amber-300"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'المحافظة' : 'Governorate'}
            </label>
            <select
              value={governorateId}
              onChange={(e) => setGovernorateId(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs font-bold text-white focus:outline-none focus:border-amber-300"
            >
              <option value="all">
                {isAr ? 'كافة المحافظات (14)' : 'All 14 Governorates'}
              </option>
              {SYRIA_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {isAr ? g.nameAr : g.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'مكان الظهور' : 'Display Placement'}
            </label>
            <select
              value={placement}
              onChange={(e) => setPlacement(e.target.value as SponsoredBannerPlacement)}
              className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs font-bold text-white focus:outline-none focus:border-amber-300"
            >
              <option value="both">{PLACEMENT_META.both.ar}</option>
              <option value="solar">{PLACEMENT_META.solar.ar}</option>
              <option value="market">{PLACEMENT_META.market.ar}</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'نص العرض الترويجي القصير' : 'Short Promo Text'}
            </label>
            <input
              required
              type="text"
              maxLength={220}
              value={promoText}
              onChange={(e) => setPromoText(e.target.value)}
              placeholder={
                isAr
                  ? 'مثال: خصم 10% على منظومات الري بالطاقة الشمسية مع كفالة 5 سنوات وتركيب فوري'
                  : 'e.g., 10% off solar irrigation kits with 5-year warranty'
              }
              className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-amber-300"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr
                ? 'قيمة عقد الإعلان (تُرحّل لإيرادات المحاسبة)'
                : 'Ad Contract Value (Posted to Finance)'}
            </label>
            {editingId ? (
              <div className="h-9 px-3 rounded-lg bg-white/5 border border-white/10 text-[11px] text-white/65 flex items-center">
                {isAr
                  ? 'تم تسجيل قيمة العقد عند الإنشاء لمنع التكرار.'
                  : 'Revenue logged on initial creation.'}
              </div>
            ) : (
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={adValueAmount}
                  onChange={(e) => setAdValueAmount(e.target.value)}
                  placeholder={adCurrency === 'usd' ? '150' : '20000'}
                  className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs font-mono-tabular text-white focus:outline-none focus:border-amber-300"
                />
                <select
                  value={adCurrency}
                  onChange={(e) => setAdCurrency(e.target.value as 'usd' | 'syp')}
                  className="w-24 h-9 px-1.5 rounded-lg bg-[#042316] border border-white/20 text-[11px] font-bold text-white"
                >
                  <option value="usd">USD ($)</option>
                  <option value="syp">{isAr ? 'ل.س جديدة' : 'New SYP'}</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'تاريخ انتهاء الإعلان' : 'Expiry Date'}
            </label>
            <input
              required
              type="date"
              dir="ltr"
              value={expiresAtDate}
              onChange={(e) => setExpiresAtDate(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs font-mono-tabular text-white focus:outline-none focus:border-amber-300"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className={`w-full h-9 px-4 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55 transition-colors ${
                editingId
                  ? 'gloss-emerald text-white'
                  : 'bg-amber-400 hover:bg-amber-300 text-[#052E1C]'
              }`}
            >
              {editingId ? (
                <>
                  <Save className="w-4 h-4 shrink-0" />
                  <span>{submitting ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : isAr ? 'حفظ التعديلات' : 'Save Changes'}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>{submitting ? (isAr ? 'جارٍ النشر...' : 'Saving...') : isAr ? 'إضافة ونشر الإعلان' : 'Publish Banner'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {formError && <p className="text-xs font-bold text-rose-300">{formError}</p>}
      </form>

      {/* Existing Banners List */}
      {sortedBanners.length === 0 ? (
        <p className="text-xs text-white/60 text-center py-3">
          {isAr
            ? 'لا توجد إعلانات ممولة حالياً — المساحة الإعلانية مخفية تلقائياً دون ترك فراغ في الواجهة العامة.'
            : 'No sponsored banners yet — public banner slot is automatically hidden.'}
        </p>
      ) : (
        <div className="space-y-2">
          {sortedBanners.map((banner) => {
            const isExpired = banner.expiresAtDate < todayIso;
            const isLive = banner.isActive && !isExpired;
            const isBusy = busyId === banner.id;
            const placeMeta = PLACEMENT_META[banner.placement || 'both'];
            const govLabel =
              banner.governorateId === 'all'
                ? isAr
                  ? 'كافة المحافظات (14)'
                  : 'All 14 Governorates'
                : isAr
                  ? getGovernorateById(banner.governorateId).nameAr
                  : getGovernorateById(banner.governorateId).nameEn;

            return (
              <div
                key={banner.id}
                className="rounded-xl bg-[#052E1C] border border-white/12 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-extrabold">
                      <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                      {banner.advertiserName}
                    </span>

                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${placeMeta.badgeClass}`}>
                      <LayoutGrid className="w-3 h-3" />
                      {isAr ? placeMeta.ar : placeMeta.en}
                    </span>

                    {isLive ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        {isAr ? 'نشط ومعروض' : 'Live'}
                      </span>
                    ) : isExpired ? (
                      <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[10px] font-bold">
                        {isAr ? 'منتهي الصلاحية' : 'Expired'}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-white/10 border border-white/20 text-white/75 text-[10px] font-bold">
                        {isAr ? 'متوقف مؤقتاً' : 'Paused'}
                      </span>
                    )}

                    <span className="inline-flex items-center gap-1 text-[11px] text-white/70">
                      <MapPin className="w-3 h-3 text-emerald-300" />
                      {govLabel}
                    </span>

                    <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular text-white/70">
                      <CalendarClock className="w-3 h-3 text-amber-300" />
                      {isAr ? `ينتهي: ${banner.expiresAtDate}` : `Ends: ${banner.expiresAtDate}`}
                    </span>
                  </div>

                  <p className="text-xs text-white/85 leading-relaxed">{banner.promoText}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleStartEdit(banner)}
                    className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3 shrink-0" />
                    <span>{isAr ? 'تعديل' : 'Edit'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleBanner(banner)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55 transition-colors ${
                      banner.isActive
                        ? 'bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/45 text-amber-200'
                        : 'bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/45 text-emerald-100'
                    }`}
                  >
                    {banner.isActive ? (
                      <>
                        <PauseCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{isAr ? 'إيقاف مؤقت' : 'Pause'}</span>
                      </>
                    ) : (
                      <>
                        <PlayCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{isAr ? 'تفعيل' : 'Activate'}</span>
                      </>
                    )}
                  </button>

                  {confirmDeleteId === banner.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteBanner(banner)}
                        className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                      >
                        {isAr ? 'تأكيد' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded bg-white/10 text-white/80 text-[10px] font-bold cursor-pointer"
                      >
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(banner.id)}
                      aria-label={isAr ? 'حذف الإعلان' : 'Delete banner'}
                      className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Incoming Ad-Space Booking Requests Sub-Panel */}
      <div className="pt-4 border-t border-white/12 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-extrabold text-amber-200 flex items-center gap-2">
            <Megaphone className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? 'طلبات حجز المساحات الإعلانية الواردة'
                : 'Incoming Ad-Space Booking Requests'}
            </span>
            {newBookingsCount > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-amber-400 text-[#052E1C] text-[10px] font-extrabold font-mono-tabular">
                {newBookingsCount} {isAr ? 'جديد' : 'new'}
              </span>
            )}
          </h4>
          <span className="text-[11px] text-white/60 font-mono-tabular">
            {isAr
              ? `الإجمالي: ${sortedBookingRequests.length}`
              : `Total: ${sortedBookingRequests.length}`}
          </span>
        </div>

        {sortedBookingRequests.length === 0 ? (
          <p className="text-xs text-white/60 py-2">
            {isAr
              ? 'لا توجد طلبات حجز مساحة إعلانية جديدة بعد (تصل هنا تلقائياً عند ضغط الزوار على «احجز إعلانك الآن»).'
              : 'No ad booking requests yet.'}
          </p>
        ) : (
          <div className="space-y-2">
            {sortedBookingRequests.map((req) => {
              const gov = getGovernorateById(req.governorateId);
              const waUrl = buildWhatsAppUrl(
                req.phone,
                `مرحباً ${req.companyName}، نتواصل معكم من إدارة منصة ELSO بخصوص طلب حجز المساحة الإعلانية المميزة لنشاط (${req.businessActivity}) في محافظة ${gov.nameAr}.`
              );
              const isBusy = busyId === req.id;

              return (
                <div
                  key={req.id}
                  className="rounded-xl bg-[#052E1C] border border-amber-400/25 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-white">{req.companyName}</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-[10px] font-bold">
                        {req.businessActivity}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white/10 text-white/80 text-[10px] font-bold">
                        {req.placement === 'solar'
                          ? isAr
                            ? 'من الطاقة الشمسية'
                            : 'From Solar'
                          : isAr
                            ? 'من السوق'
                            : 'From Market'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-white/75">
                        <MapPin className="w-3 h-3 text-emerald-300" />
                        {isAr ? gov.nameAr : gov.nameEn}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`tel:${req.phone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[11px] font-mono-tabular text-white"
                      >
                        <Phone className="w-3 h-3 text-emerald-300" />
                        <span dir="ltr">{req.phone}</span>
                      </a>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#25D366]/20 hover:bg-[#25D366]/35 border border-[#25D366]/40 text-[10px] font-bold text-emerald-100"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>{isAr ? 'واتساب' : 'WhatsApp'}</span>
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      value={req.status}
                      disabled={isBusy}
                      onChange={(e) =>
                        void handleUpdateBookingStatus(
                          req,
                          e.target.value as AdBookingRequestStatus
                        )
                      }
                      className="h-8 px-2 rounded-lg bg-[#042316] border border-white/20 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <option value="new">{isAr ? 'جديد' : 'New'}</option>
                      <option value="contacted">{isAr ? 'تم التواصل' : 'Contacted'}</option>
                      <option value="booked">{isAr ? 'تم الحجز' : 'Booked'}</option>
                    </select>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteBookingRequest(req)}
                      aria-label={isAr ? 'حذف الطلب' : 'Delete request'}
                      className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 cursor-pointer"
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
    </section>
  );
};
