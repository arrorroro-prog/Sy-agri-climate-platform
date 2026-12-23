import React, { useEffect, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { CheckCircle2, Handshake, Lock, Send, ShieldCheck, UserCheck } from 'lucide-react';
import { CoverageScope, EntityType, Language } from '../types';
import { SYRIA_GOVERNORATES } from '../data/syriaData';
import {
  UNIFIED_PARTNER_CATEGORIES,
  resolveOptionalGpsCoordinates,
} from '../data/partnerCategories';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { PartnerGpsCoverageFields } from './PartnerGpsCoverageFields';

interface PublicPartnerJoinCardProps {
  lang: Language;
  defaultGovernorateId: string;
  defaultRequestedRole?: EntityType;
  preselectSeq?: number;
  onStaffLoginAdmin: () => void;
  onStaffLoginDataEntry: () => void;
  onOpenPrivacyPolicy?: () => void;
  signedInEmail?: string | null;
}

export const PublicPartnerJoinCard: React.FC<PublicPartnerJoinCardProps> = ({
  lang,
  defaultGovernorateId,
  defaultRequestedRole,
  preselectSeq = 0,
  onStaffLoginAdmin,
  onStaffLoginDataEntry,
  onOpenPrivacyPolicy,
  signedInEmail,
}) => {
  const isAr = lang === 'ar';
  const [fullName, setFullName] = useState('');
  const [governorateId, setGovernorateId] = useState(
    SYRIA_GOVERNORATES.some((g) => g.id === defaultGovernorateId)
      ? defaultGovernorateId
      : 'damascus'
  );
  const [requestedRole, setRequestedRole] = useState<EntityType>(
    defaultRequestedRole || 'farmer'
  );
  const [phone, setPhone] = useState('');
  const [coverageScope, setCoverageScope] = useState<CoverageScope>(
    defaultRequestedRole === 'factory' || defaultRequestedRole === 'transport'
      ? 'national'
      : 'governorate'
  );
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (preselectSeq > 0 && defaultRequestedRole) {
      setRequestedRole(defaultRequestedRole);
      setSubmitted(false);
      setCoverageScope(
        defaultRequestedRole === 'factory' || defaultRequestedRole === 'transport'
          ? 'national'
          : defaultRequestedRole === 'farmer'
            ? 'local'
            : 'governorate'
      );
    }
  }, [defaultRequestedRole, preselectSeq]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = sanitizeText(fullName.trim(), 120);
    const cleanPhone = sanitizeText(phone.trim(), 32);

    if (cleanName.length < 2) {
      setErrorMsg(
        isAr ? 'يرجى إدخال الاسم الكامل (حرفان على الأقل).' : 'Please enter your full name.'
      );
      return;
    }

    if (cleanPhone.length < 6) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال رقم هاتف أو واتساب صحيح للتواصل.'
          : 'Please enter a valid phone or WhatsApp number.'
      );
      return;
    }

    const safeGovId = SYRIA_GOVERNORATES.some((g) => g.id === governorateId)
      ? governorateId
      : 'damascus';
    const gpsResult = resolveOptionalGpsCoordinates(latInput, lngInput, safeGovId, isAr);
    if (!gpsResult.ok) {
      setErrorMsg(gpsResult.error || (isAr ? 'تحقق من إحداثيات GPS.' : 'Invalid GPS coordinates.'));
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        fullName: cleanName,
        governorateId: safeGovId,
        requestedRole,
        phone: cleanPhone,
        coverageScope,
        status: 'new',
        createdAt: serverTimestamp(),
      };
      if (gpsResult.hasExplicitCoords && typeof gpsResult.lat === 'number' && typeof gpsResult.lng === 'number') {
        payload.lat = gpsResult.lat;
        payload.lng = gpsResult.lng;
      }

      await addDoc(collection(db, 'partnerJoinRequests'), payload);
      setSubmitted(true);
      setFullName('');
      setPhone('');
      setLatInput('');
      setLngInput('');
    } catch (err) {
      setErrorMsg(
        isAr
          ? 'تعذّر إرسال الطلب حالياً. يرجى المحاولة مرة أخرى بعد قليل.'
          : 'Could not submit your request right now. Please try again.'
      );
      try {
        handleFirestoreError(err, OperationType.CREATE, 'partnerJoinRequests');
      } catch {
        // Keep public error UX friendly
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Public Quick-Join Card */}
      <div className="lg:col-span-8 bg-white border border-[#052E1C]/12 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
        <div className="space-y-2 border-b border-[#052E1C]/10 pb-5">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700">
            <Handshake className="w-4 h-4 shrink-0" />
            <span>
              {isAr ? 'شبكة الشركاء المعتمدين · ELSO' : 'ELSO Verified Partner Network'}
            </span>
          </div>
          <h3 className="text-xl sm:text-2xl font-extrabold text-[#052E1C]">
            {isAr ? 'انضم لشبكة شركاء ELSO المعتمدين' : 'Join the ELSO Verified Partner Network'}
          </h3>
          <p className="text-xs sm:text-sm text-[#052E1C]/70 leading-relaxed max-w-2xl">
            {isAr
              ? 'حفاظاً على موثوقية البيانات وجودة الشبكة، يتم إدخال الملفات التفصيلية وتوثيق الشركاء عبر فريق الإدارة المختص فقط. أرسل طلب تواصل سريع وسيقوم فريقنا بالتواصل معك لاستكمال التوثيق وإصدار رمز الشريك المعتمد.'
              : 'To protect network quality and data accuracy, full partner profiles are verified and entered by our team. Submit a quick contact request and we will follow up to complete verification and issue your official partner code.'}
          </p>
        </div>

        {submitted ? (
          <div
            role="status"
            className="p-6 rounded-2xl bg-emerald-50 border border-emerald-500/35 text-center space-y-3"
          >
            <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h4 className="text-base sm:text-lg font-extrabold text-[#052E1C]">
              {isAr ? 'تم استلام طلب الانضمام بنجاح' : 'Join Request Received'}
            </h4>
            <p className="text-xs sm:text-sm text-emerald-900 max-w-md mx-auto leading-relaxed">
              {isAr
                ? 'شكراً لتواصلك مع شبكة ELSO. وصل طلبك إلى الإدارة وسنتواصل معك عبر الهاتف أو الواتساب لاستكمال خطوات التوثيق والاعتماد.'
                : 'Thank you for reaching out to the ELSO network. Our team has received your request and will contact you shortly via phone or WhatsApp.'}
            </p>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="mt-2 px-5 py-2 rounded-lg bg-[#052E1C] text-white text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              {isAr ? 'إرسال طلب تواصل آخر' : 'Send Another Request'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                  {isAr ? 'الاسم الكامل أو اسم المنشأة' : 'Full Name / Business Name'}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={isAr ? 'مثال: أحمد العلي' : 'e.g. Ahmad Al-Ali'}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                  {isAr ? 'المحافظة' : 'Governorate'}
                </label>
                <select
                  value={governorateId}
                  onChange={(e) => setGovernorateId(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold focus:outline-none focus:border-emerald-600"
                >
                  {SYRIA_GOVERNORATES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {isAr ? g.nameAr : g.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                  {isAr ? 'الدور المطلوب' : 'Requested Role'}
                </label>
                <select
                  value={requestedRole}
                  onChange={(e) => setRequestedRole(e.target.value as EntityType)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold focus:outline-none focus:border-emerald-600"
                >
                  {UNIFIED_PARTNER_CATEGORIES.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {isAr ? opt.labelAr : opt.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                  {isAr ? 'رقم الهاتف / الواتساب' : 'Phone / WhatsApp Number'}
                </label>
                <input
                  type="tel"
                  required
                  minLength={6}
                  maxLength={32}
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+963 9XX XXX XXX"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <PartnerGpsCoverageFields
              lang={lang}
              coverageScope={coverageScope}
              onChangeCoverageScope={setCoverageScope}
              latInput={latInput}
              lngInput={lngInput}
              onChangeLat={setLatInput}
              onChangeLng={setLngInput}
              idPrefix="public-join-geo"
            />

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p className="text-xs text-[#052E1C]/65">
                {isAr
                  ? 'بيانات التواصل سرية ولا تظهر للعامة؛ تصل حصراً لإدارة المنصة.'
                  : 'Contact details are private and visible strictly to platform administration.'}
                {onOpenPrivacyPolicy && (
                  <>
                    {' '}
                    <button
                      type="button"
                      onClick={onOpenPrivacyPolicy}
                      className="font-bold text-emerald-800 hover:underline underline-offset-2 cursor-pointer"
                    >
                      {isAr ? 'سياسة الخصوصية' : 'Privacy Policy'}
                    </button>
                  </>
                )}
              </p>

              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-xl gloss-emerald text-white text-sm font-bold inline-flex items-center gap-2 hover:opacity-95 disabled:opacity-60 cursor-pointer whitespace-nowrap shadow-sm"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>
                  {submitting
                    ? isAr
                      ? 'جاري الإرسال...'
                      : 'Sending...'
                    : isAr
                      ? 'إرسال طلب الانضمام'
                      : 'Submit Join Request'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Sidebar: How Verification Works + Staff Access Portal */}
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-[#052E1C] text-white rounded-2xl p-6 space-y-4">
          <h4 className="text-sm sm:text-base font-extrabold text-emerald-200">
            {isAr ? 'آلية اعتماد الشركاء في ELSO' : 'ELSO Partner Verification Flow'}
          </h4>
          <ol className="space-y-3 text-xs leading-relaxed text-white/85">
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 font-bold flex items-center justify-center shrink-0 mt-0.5 font-mono-tabular">
                1
              </span>
              <span>
                <strong className="text-white">{isAr ? 'التسجيل الأولي:' : 'Registration:'}</strong>{' '}
                {isAr
                  ? 'إرسال طلب التواصل أو إدخال البيانات التفصيلية من فريق المنصة.'
                  : 'Submit a quick request or have our team enter full partner details.'}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 font-bold flex items-center justify-center shrink-0 mt-0.5 font-mono-tabular">
                2
              </span>
              <span>
                <strong className="text-white">{isAr ? 'التوثيق والمراجعة:' : 'Verification:'}</strong>{' '}
                {isAr
                  ? 'تدقيق المعلومات والتواصل المباشر مع الإدارة العليا لتثبيت الاتفاق.'
                  : 'Management verifies the profile and confirms partnership terms.'}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-amber-400/25 border border-amber-300/50 text-amber-200 font-bold flex items-center justify-center shrink-0 mt-0.5 font-mono-tabular">
                3
              </span>
              <span>
                <strong className="text-white">{isAr ? 'الاعتماد النهائي:' : 'Final Approval:'}</strong>{' '}
                {isAr
                  ? 'إصدار رمز شريك رسمي (مثل ELSO-001) ونشر الملف ضمن الشبكة المعتمدة.'
                  : 'Issuing an official partner code (e.g. ELSO-001) and publishing the listing.'}
              </span>
            </li>
          </ol>
        </div>

        <div className="bg-white border border-[#052E1C]/12 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#052E1C]">
            <Lock className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{isAr ? 'بوابة فريق العمل (محصورة)' : 'Restricted Staff Portal'}</span>
          </div>
          <p className="text-xs text-[#052E1C]/70 leading-relaxed">
            {isAr
              ? 'نموذج التسجيل التفصيلي متاح فقط للإدارة العليا أو موظفي إدخال البيانات المعتمدين.'
              : 'The detailed registration form is available only to Super Admin and authorized Data Entry staff.'}
          </p>
          {signedInEmail && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
              {isAr
                ? `الحساب الحالي (${signedInEmail}) غير مخوّل لإدخال البيانات التفصيلية. يمكنك إرسال طلب تواصل سريع من النموذج المجاور.`
                : `Current account (${signedInEmail}) does not have staff data-entry permissions.`}
            </div>
          )}
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={onStaffLoginAdmin}
              className="w-full py-2 px-3 rounded-lg bg-[#052E1C] hover:opacity-95 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>{isAr ? 'دخول الإدارة العليا (Super Admin)' : 'Super Admin Sign In'}</span>
            </button>
            <button
              type="button"
              onClick={onStaffLoginDataEntry}
              className="w-full py-2 px-3 rounded-lg bg-[#FBF9F5] hover:bg-emerald-50 border border-[#052E1C]/20 text-[#052E1C] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>{isAr ? 'دخول موظف إدخال البيانات' : 'Data Entry Staff Sign In'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
