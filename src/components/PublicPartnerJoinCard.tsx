import React, { useEffect, useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CheckCircle2, Handshake, Lock, RefreshCw, Send, ShieldCheck, UserCheck } from 'lucide-react';
import { CoverageScope, EntityType, Language, PhoneRegistryRecord } from '../types';
import { SYRIA_GOVERNORATES } from '../data/syriaData';
import {
  UNIFIED_PARTNER_CATEGORIES,
  resolveOptionalGpsCoordinates,
} from '../data/partnerCategories';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import {
  buildPhoneRegistryPayload,
  buildProfileUpdateRequestPayload,
  computePhoneHash,
  formatAreaDunams,
  lookupPhoneRegistry,
  normalizeSyrianPhone,
} from '../utils/phoneRegistry';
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
  const [areaDunams, setAreaDunams] = useState('');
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
  const [submittedAsUpdate, setSubmittedAsUpdate] = useState(false);
  const [matchedRecord, setMatchedRecord] = useState<PhoneRegistryRecord | null>(null);
  const [checkingPhone, setCheckingPhone] = useState(false);
  const [updateMode, setUpdateMode] = useState(false);

  useEffect(() => {
    const normalized = normalizeSyrianPhone(phone);
    if (normalized.length < 8) {
      setMatchedRecord(null);
      setUpdateMode(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setCheckingPhone(true);
      void lookupPhoneRegistry(phone)
        .then((record) => {
          if (cancelled) return;
          setMatchedRecord(record);
          if (!record) setUpdateMode(false);
        })
        .finally(() => {
          if (!cancelled) setCheckingPhone(false);
        });
    }, 500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [phone]);

  const handleEnterUpdateMode = () => {
    if (!matchedRecord) return;
    setFullName(matchedRecord.displayName || fullName);
    if (SYRIA_GOVERNORATES.some((g) => g.id === matchedRecord.governorateId)) {
      setGovernorateId(matchedRecord.governorateId);
    }
    setRequestedRole(matchedRecord.entityType);
    setAreaDunams(String(matchedRecord.areaDunams ?? 0));
    setUpdateMode(true);
    setErrorMsg('');
  };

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

    const parsedArea = areaDunams.trim() === '' ? 0 : Number(areaDunams);
    const safeAreaDunams = Number.isFinite(parsedArea)
      ? Math.max(0, Math.min(100000, parsedArea))
      : 0;

    setSubmitting(true);
    try {
      const phoneHash = await computePhoneHash(cleanPhone);

      if (updateMode && matchedRecord && phoneHash) {
        const updatePayload = buildProfileUpdateRequestPayload({
          phoneHash,
          fullName: cleanName,
          phone: cleanPhone,
          governorateId: safeGovId,
          requestedRole,
          areaDunams: safeAreaDunams,
          coverageScope,
          ...(gpsResult.hasExplicitCoords &&
          typeof gpsResult.lat === 'number' &&
          typeof gpsResult.lng === 'number'
            ? { lat: gpsResult.lat, lng: gpsResult.lng }
            : {}),
        });
        await setDoc(doc(db, 'profileUpdateRequests', phoneHash), updatePayload);
        setSubmittedAsUpdate(true);
        setSubmitted(true);
        setUpdateMode(false);
        setMatchedRecord(null);
        setFullName('');
        setPhone('');
        setAreaDunams('');
        setLatInput('');
        setLngInput('');
        return;
      }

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

      const docRef = await addDoc(collection(db, 'partnerJoinRequests'), payload);

      if (phoneHash) {
        await setDoc(
          doc(db, 'phoneRegistry', phoneHash),
          buildPhoneRegistryPayload({
            phoneHash,
            displayName: cleanName,
            areaDunams: safeAreaDunams,
            entityType: requestedRole,
            governorateId: safeGovId,
            sourceType: 'join_request',
            sourceId: docRef.id,
          })
        ).catch(() => undefined);
      }

      setSubmittedAsUpdate(false);
      setSubmitted(true);
      setFullName('');
      setPhone('');
      setAreaDunams('');
      setLatInput('');
      setLngInput('');
    } catch (err) {
      setErrorMsg(
        isAr
          ? 'تعذّر إرسال الطلب حالياً. يرجى المحاولة مرة أخرى بعد قليل.'
          : 'Could not submit your request right now. Please try again.'
      );
      try {
        handleFirestoreError(
          err,
          OperationType.WRITE,
          updateMode ? 'profileUpdateRequests' : 'partnerJoinRequests'
        );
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
              {submittedAsUpdate
                ? isAr
                  ? 'تم حفظ تحديث بياناتك في نفس السجل بنجاح'
                  : 'Profile Update Saved to Same Record'
                : isAr
                  ? 'تم استلام طلب الانضمام بنجاح'
                  : 'Join Request Received'}
            </h4>
            <p className="text-xs sm:text-sm text-emerald-900 max-w-md mx-auto leading-relaxed">
              {submittedAsUpdate
                ? isAr
                  ? 'تم تحديث بياناتك ومساحتك الحالية دون إنشاء أي سجل مكرر، وأُرسلت التعديلات مباشرة لإدارة المنصة لاعتمادها على الخريطة.'
                  : 'Your updated details and area have been saved without creating a duplicate and sent to administration.'
                : isAr
                  ? 'شكراً لتواصلك مع شبكة ELSO. وصل طلبك إلى الإدارة وسنتواصل معك عبر الهاتف أو الواتساب لاستكمال خطوات التوثيق والاعتماد.'
                  : 'Thank you for reaching out to the ELSO network. Our team has received your request and will contact you shortly via phone or WhatsApp.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setSubmittedAsUpdate(false);
              }}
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
                  autoComplete="off"
                  required
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: شركة الساحل للتجارة / مزرعة النور'
                      : 'e.g. Al-Sahel Trading Co. / Al-Nour Farm'
                  }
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
                {checkingPhone && (
                  <p className="mt-1 text-[11px] text-[#052E1C]/60">
                    {isAr ? 'جاري التحقق من الرقم...' : 'Checking phone number...'}
                  </p>
                )}
              </div>

              {(requestedRole === 'farmer' || requestedRole === 'farmland' || updateMode) && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                    {isAr ? 'المساحة الزراعية (بالدونم — اختياري)' : 'Cultivated Area (Dunams — optional)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    step="0.5"
                    dir="ltr"
                    value={areaDunams}
                    onChange={(e) => setAreaDunams(e.target.value)}
                    placeholder={isAr ? 'مثال: 15' : 'e.g. 15'}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular focus:outline-none focus:border-emerald-600"
                  />
                </div>
              )}
            </div>

            {matchedRecord && (
              <div
                role="status"
                className="rounded-xl border border-amber-400/60 bg-amber-50 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-extrabold leading-relaxed">
                    {isAr
                      ? `رقم الهاتف مسجل مسبقاً باسم ${matchedRecord.displayName} بمساحة ${formatAreaDunams(matchedRecord.areaDunams)} دونم — هل تود تحديث بياناتك ومساحتك الحالية؟`
                      : `This phone number is already registered under ${matchedRecord.displayName} with ${formatAreaDunams(matchedRecord.areaDunams)} dunams — would you like to update your existing record?`}
                  </p>
                  {updateMode && (
                    <p className="text-[11px] font-semibold text-emerald-800">
                      {isAr
                        ? 'أنت الآن في وضع التحديث: عدّل المساحة أو البيانات ثم اضغط «حفظ التحديث في نفس السجل».'
                        : 'Update mode active: edit your area/details and save into the same record.'}
                    </p>
                  )}
                </div>
                {!updateMode && (
                  <button
                    type="button"
                    onClick={handleEnterUpdateMode}
                    className="px-3.5 py-2 rounded-lg bg-[#052E1C] hover:opacity-95 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    <span>{isAr ? 'تحديث بياناتي ومساحتي الحالية' : 'Update My Existing Data'}</span>
                  </button>
                )}
              </div>
            )}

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
                      ? 'جاري الحفظ...'
                      : 'Saving...'
                    : updateMode
                      ? isAr
                        ? 'حفظ التحديث في نفس السجل'
                        : 'Save Update to Same Record'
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
