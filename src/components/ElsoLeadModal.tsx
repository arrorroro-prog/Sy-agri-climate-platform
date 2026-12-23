import React, { useEffect, useState } from 'react';
import { collection, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import {
  BatteryCharging,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MapPin,
  ShieldCheck,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { GovernorateInfo, Language } from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import { ELSO_APPLICATIONS, ElsoApplicationType } from '../data/elsoDataset';
import { getSuggestedRegions } from '../data/marketCrops';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';

interface ElsoLeadModalProps {
  lang: Language;
  initialGov: GovernorateInfo;
  applicationType: ElsoApplicationType;
  systemKw: number;
  batteryKwh: number;
  inverterKva: number;
  defaultFarmerName?: string;
  defaultFarmerPhone?: string;
  defaultRegionName?: string;
  onClose: () => void;
}

function getDamascusDateParts(): { year: string; dateIso: string } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Damascus',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return { year: y, dateIso: `${y}-${m}-${d}` };
}

export const ElsoLeadModal: React.FC<ElsoLeadModalProps> = ({
  lang,
  initialGov,
  applicationType,
  systemKw,
  batteryKwh,
  inverterKva,
  defaultFarmerName = '',
  defaultFarmerPhone = '',
  defaultRegionName = '',
  onClose,
}) => {
  const isAr = lang === 'ar';
  const appMeta = ELSO_APPLICATIONS[applicationType];

  const [farmerName, setFarmerName] = useState('');
  const [governorateId, setGovernorateId] = useState(initialGov.id);
  const [regionName, setRegionName] = useState(defaultRegionName);
  const [farmerPhone, setFarmerPhone] = useState(defaultFarmerPhone);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmed, setConfirmed] = useState<{
    referralCode: string;
    farmerName: string;
    govName: string;
    regionName: string;
    phone: string;
    requestDate: string;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const suggestedRegions = getSuggestedRegions(governorateId);
  const selectedGovInfo = getGovernorateById(governorateId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = sanitizeText(farmerName, 120);
    if (cleanName.length < 2) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال اسم المزارع أو المزرعة (حرفان على الأقل).'
          : 'Please enter the farmer or farm name (at least 2 characters).'
      );
      return;
    }

    const cleanPhone = sanitizeText(farmerPhone, 32);
    if (cleanPhone.length < 6) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال رقم هاتف / واتساب صحيح للتواصل (6 أرقام على الأقل).'
          : 'Please enter a valid phone / WhatsApp number (at least 6 characters).'
      );
      return;
    }

    const cleanRegion = sanitizeText(regionName, 80);
    const cleanNotes = sanitizeText(notes, 300);
    const { year, dateIso } = getDamascusDateParts();

    const safeKw = Math.max(0.1, Math.min(50000, Number(systemKw.toFixed(2))));
    const safeBattery = Math.max(0, Math.min(100000, Number(batteryKwh.toFixed(2))));
    const safeInverter = Math.max(0, Math.min(50000, Number(inverterKva.toFixed(2))));

    setSubmitting(true);
    try {
      const counterRef = doc(db, 'counters', 'elsoLeadSeq');
      const leadRef = doc(collection(db, 'elsoLeads'));

      const generatedCode = await runTransaction(db, async (tx) => {
        const counterSnap = await tx.get(counterRef);
        const currentSeq = counterSnap.exists()
          ? Math.max(0, Math.floor(Number(counterSnap.data().seq) || 0))
          : 0;
        const nextSeq = Math.min(999999, currentSeq + 1);
        const code = `#ELSO-${year}-${String(nextSeq).padStart(3, '0')}`;

        tx.set(counterRef, { seq: nextSeq });
        tx.set(leadRef, {
          referralCode: code,
          farmerName: cleanName,
          governorateId: selectedGovInfo.id,
          regionName: cleanRegion,
          farmerPhone: cleanPhone,
          applicationType,
          systemKw: safeKw,
          batteryKwh: safeBattery,
          inverterKva: safeInverter,
          notes: cleanNotes,
          requestDate: dateIso,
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

      setConfirmed({
        referralCode: generatedCode,
        farmerName: cleanName,
        govName: isAr ? selectedGovInfo.nameAr : selectedGovInfo.nameEn,
        regionName: cleanRegion,
        phone: cleanPhone,
        requestDate: dateIso,
      });
    } catch (error) {
      setErrorMsg(
        isAr
          ? 'تعذّر تسجيل طلب التنفيذ حالياً، يرجى المحاولة مرة أخرى.'
          : 'Could not submit your request right now. Please try again.'
      );
      try {
        handleFirestoreError(error, OperationType.CREATE, 'elsoLeads');
      } catch {
        // Error surfaced inline inside modal
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async () => {
    if (!confirmed) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(confirmed.referralCode);
      } else {
        const ta = document.createElement('textarea');
        ta.value = confirmed.referralCode;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2600);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="elso-lead-modal-title"
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[95] bg-[#041D12]/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#FBF9F5] border border-emerald-500/35 shadow-2xl overflow-hidden text-[#052E1C]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#052E1C] text-white px-5 py-4 flex items-start justify-between gap-3 border-b border-emerald-500/30">
          <div>
            <p className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5 mb-0.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? 'ربط مباشر مع شركات الطاقة الشمسية المعتمدة'
                  : 'Direct Accredited Solar Partner Dispatch'}
              </span>
            </p>
            <h3 id="elso-lead-modal-title" className="text-base font-extrabold text-white">
              {isAr
                ? 'طلب تنفيذ منظومة الطاقة الشمسية (ELSO)'
                : 'Request Certified Solar Installation'}
            </h3>
            <p className="text-[11px] text-white/75 mt-0.5">
              {isAr
                ? 'يُنشئ النظام رقم إحالة مرجعي رسمي لحفظ مواصفاتك ومتابعة التنفيذ'
                : 'Generates an official referral ID to lock your sizing specs & track delivery'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 cursor-pointer shrink-0"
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
                <h4 className="text-base sm:text-lg font-extrabold text-[#052E1C]">
                  {isAr
                    ? 'تم تسجيل طلبك وتوليد رقم الإحالة الرسمي!'
                    : 'Request Submitted & Referral Code Generated!'}
                </h4>
                <p className="text-xs text-[#052E1C]/75 leading-relaxed max-w-sm">
                  {isAr
                    ? 'تم إرسال مواصفات منظومتك إلى إدارة المنصة لإحالتها لشركة طاقة شمسية معتمدة في محافظتك. يرجى الاحتفاظ بالرقم المرجعي أدناه عند التواصل.'
                    : 'Your ELSO specs have been sent to platform governance for referral to an accredited partner in your governorate. Please keep this reference code.'}
                </p>
              </div>

              {/* Reference Code Box */}
              <div className="rounded-xl bg-[#052E1C] text-white p-4 text-center space-y-2 border border-emerald-400/35">
                <div className="text-[11px] font-bold text-amber-300">
                  {isAr ? 'رقم الإحالة المرجعي' : 'Official Referral Code'}
                </div>
                <div
                  dir="ltr"
                  className="text-2xl font-extrabold font-mono-tabular tracking-wide text-emerald-300 select-all"
                >
                  {confirmed.referralCode}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer transition-colors"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                      <span>{isAr ? 'تم نسخ الرقم المرجعي' : 'Code Copied!'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-amber-300" />
                      <span>{isAr ? 'نسخ رقم الإحالة' : 'Copy Referral Code'}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Saved Summary */}
              <div className="rounded-xl bg-white border border-[#052E1C]/12 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-[#052E1C]/65">{isAr ? 'المزارع:' : 'Farmer:'}</span>
                  <span className="font-bold text-[#052E1C]">{confirmed.farmerName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#052E1C]/65">{isAr ? 'الموقع:' : 'Location:'}</span>
                  <span className="font-bold text-[#052E1C]">
                    {confirmed.govName}
                    {confirmed.regionName ? ` — ${confirmed.regionName}` : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#052E1C]/65">{isAr ? 'الهاتف:' : 'Phone:'}</span>
                  <span dir="ltr" className="font-mono-tabular font-bold text-[#052E1C]">
                    {confirmed.phone}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#052E1C]/65">
                    {isAr ? 'استطاعة المنظومة:' : 'System Capacity:'}
                  </span>
                  <span className="font-mono-tabular font-extrabold text-emerald-800">
                    {systemKw} kWp · {batteryKwh} kWh · {inverterKva} kVA
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#052E1C]/65">{isAr ? 'تاريخ الطلب:' : 'Date:'}</span>
                  <span className="font-mono-tabular font-semibold text-[#052E1C]">
                    {confirmed.requestDate}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl gloss-emerald text-white text-sm font-bold cursor-pointer hover:opacity-95"
              >
                {isAr ? 'حسناً، إغلاق النافذة' : 'Done'}
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
              {/* Auto-Captured System Sizing Summary */}
              <div className="rounded-xl bg-emerald-50 border border-emerald-600/25 p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-emerald-900">
                  <span>{isAr ? 'مواصفات المنظومة المحسوبة تلقائياً' : 'Calculated ELSO Specs'}</span>
                  <span>{isAr ? appMeta.labelAr : appMeta.labelEn}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-white border border-emerald-600/15 py-2 px-1">
                    <div className="text-[10px] text-[#052E1C]/60 flex items-center justify-center gap-1">
                      <Sun className="w-3 h-3 text-emerald-700" />
                      <span>{isAr ? 'الألواح' : 'PV Array'}</span>
                    </div>
                    <div className="text-sm font-extrabold font-mono-tabular text-[#052E1C]">
                      {systemKw} <span className="text-[10px]">kWp</span>
                    </div>
                  </div>
                  <div className="rounded-lg bg-white border border-emerald-600/15 py-2 px-1">
                    <div className="text-[10px] text-[#052E1C]/60 flex items-center justify-center gap-1">
                      <BatteryCharging className="w-3 h-3 text-emerald-700" />
                      <span>{isAr ? 'البطاريات' : 'Battery'}</span>
                    </div>
                    <div className="text-sm font-extrabold font-mono-tabular text-[#052E1C]">
                      {batteryKwh} <span className="text-[10px]">kWh</span>
                    </div>
                  </div>
                  <div className="rounded-lg bg-white border border-emerald-600/15 py-2 px-1">
                    <div className="text-[10px] text-[#052E1C]/60 flex items-center justify-center gap-1">
                      <Zap className="w-3 h-3 text-emerald-700" />
                      <span>{isAr ? 'العاكس' : 'Inverter'}</span>
                    </div>
                    <div className="text-sm font-extrabold font-mono-tabular text-[#052E1C]">
                      {inverterKva} <span className="text-[10px]">kVA</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Farmer Name */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#052E1C]">
                  {isAr ? 'اسم المزارع / المزرعة *' : 'Farmer / Farm Name *'}
                </label>
                <input
                  required
                  type="text"
                  autoComplete="off"
                  minLength={2}
                  maxLength={120}
                  value={farmerName}
                  onChange={(e) => setFarmerName(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: شركة الساحل للتجارة / مزرعة النور'
                      : 'e.g. Al-Sahel Trading Co. / Al-Nour Farm'
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm text-[#052E1C] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              {/* Governorate + Region */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#052E1C]">
                    {isAr ? 'المحافظة *' : 'Governorate *'}
                  </label>
                  <select
                    value={governorateId}
                    onChange={(e) => setGovernorateId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm font-bold text-[#052E1C] focus:outline-none focus:border-emerald-600"
                  >
                    {SYRIA_GOVERNORATES.map((g) => (
                      <option key={g.id} value={g.id}>
                        {isAr ? g.nameAr : g.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-[#052E1C] flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>{isAr ? 'المنطقة / الريف' : 'District / Rural Area'}</span>
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    list="elso-lead-regions-datalist"
                    value={regionName}
                    onChange={(e) => setRegionName(e.target.value)}
                    placeholder={
                      suggestedRegions[0]
                        ? isAr
                          ? `مثال: ${suggestedRegions[0]}`
                          : 'e.g. District'
                        : isAr
                          ? 'القرية أو المنطقة'
                          : 'Village or area'
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm text-[#052E1C] focus:outline-none focus:border-emerald-600"
                  />
                  <datalist id="elso-lead-regions-datalist">
                    {suggestedRegions.map((reg) => (
                      <option key={reg} value={reg} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Farmer Phone / WhatsApp */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#052E1C]">
                  {isAr ? 'رقم الهاتف / واتساب للتواصل *' : 'Phone / WhatsApp Number *'}
                </label>
                <input
                  required
                  type="tel"
                  minLength={6}
                  maxLength={32}
                  dir="ltr"
                  value={farmerPhone}
                  onChange={(e) => setFarmerPhone(e.target.value)}
                  placeholder="+963 9XX XXX XXX"
                  className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm font-mono-tabular text-[#052E1C] text-start focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                />
              </div>

              {/* Notes */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#052E1C]">
                  {isAr ? 'ملاحظات إضافية للمهندس أو الشركة (اختياري)' : 'Notes (optional)'}
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: سطح معدني جاهز أو أحتاج معاينة موقعية'
                      : 'e.g. Ready roof mount or site inspection needed'
                  }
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
                  className="flex-1 py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-xs transition-colors"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Sun className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {submitting
                      ? isAr
                        ? 'جاري توليد رقم الإحالة...'
                        : 'Submitting...'
                      : isAr
                        ? 'تأكيد الطلب وتوليد رقم إحالة #ELSO'
                        : 'Confirm & Generate #ELSO Referral'}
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
