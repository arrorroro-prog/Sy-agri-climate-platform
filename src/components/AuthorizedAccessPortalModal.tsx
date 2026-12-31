import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  X,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Award,
  Sparkles,
  LogOut,
} from 'lucide-react';
import { Language } from '../types';

export type PortalCategory =
  | 'admin'
  | 'climate_analyst'
  | 'agronomy_specialist'
  | 'solar_specialist'
  | 'studies_partner';

export type ProtectedTabId = 'climate' | 'agronomy' | 'solar' | 'studies';

export interface PortalAccessGrant {
  category: PortalCategory;
  token: string;
  grantedTabs: ProtectedTabId[];
  expiresAt: number;
}

interface PortalStatusResponse {
  adminConfigured: boolean;
  specialistCodesConfigured: {
    climate_analyst: boolean;
    agronomy_specialist: boolean;
    solar_specialist: boolean;
    studies_partner: boolean;
  };
}

interface CategoryOption {
  value: PortalCategory;
  labelAr: string;
  labelEn: string;
  unlockSummaryAr: string;
  unlockSummaryEn: string;
}

export const PORTAL_CATEGORY_OPTIONS: CategoryOption[] = [
  {
    value: 'admin',
    labelAr: 'الإدارة العليا',
    labelEn: 'Senior Administration',
    unlockSummaryAr: 'تفتح جميع الأقسام المحمية الأربعة تلقائياً',
    unlockSummaryEn: 'Automatically unlocks all 4 protected sections',
  },
  {
    value: 'climate_analyst',
    labelAr: 'محلل أو عالم بيانات',
    labelEn: 'Climate / Data Analyst',
    unlockSummaryAr: 'تفتح قسم التحليل المناخي والأمطار فقط',
    unlockSummaryEn: 'Unlocks Climate & Rainfall Analysis only',
  },
  {
    value: 'agronomy_specialist',
    labelAr: 'مهندس أو صيدلي زراعي',
    labelEn: 'Agronomist / Agri-Pharmacist',
    unlockSummaryAr: 'تفتح قسم الزراعة والتسميد والصيدلية فقط',
    unlockSummaryEn: 'Unlocks Agronomy, Fertilization & Pharmacy only',
  },
  {
    value: 'solar_specialist',
    labelAr: 'شركة طاقة أو مهندس معتمد',
    labelEn: 'Solar Company / Certified Engineer',
    unlockSummaryAr: 'تفتح قسم الطاقة الشمسية ELSO فقط',
    unlockSummaryEn: 'Unlocks Solar ELSO only',
  },
  {
    value: 'studies_partner',
    labelAr: 'الإدارة المالية (Financial Management)',
    labelEn: 'Financial Management',
    unlockSummaryAr:
      'إدارة النموذج المالي، المحاسبة، متابعة العمولات ورسوم الاعتماد — يفتح قسم «الدراسات والنموذج المالي» تلقائياً',
    unlockSummaryEn:
      'Manage financial model, accounting, commission tracking, and accreditation fees — opens Studies & Financial Model',
  },
];

export function getPortalCategoryLabel(category: PortalCategory, lang: Language): string {
  const found = PORTAL_CATEGORY_OPTIONS.find((opt) => opt.value === category);
  if (!found) return category;
  return lang === 'ar' ? found.labelAr : found.labelEn;
}

interface AuthorizedAccessPortalModalProps {
  lang: Language;
  isOpen: boolean;
  defaultCategory?: PortalCategory;
  activeGrant: PortalAccessGrant | null;
  onClose: () => void;
  onAuthenticated: (grant: PortalAccessGrant) => void;
  onClearGrant: () => void;
  onRequestAccreditation: (selectedCategory: PortalCategory) => void;
  onGoogleAdminSignIn: () => void;
}

export const AuthorizedAccessPortalModal: React.FC<AuthorizedAccessPortalModalProps> = ({
  lang,
  isOpen,
  defaultCategory = 'admin',
  activeGrant,
  onClose,
  onAuthenticated,
  onClearGrant,
  onRequestAccreditation,
  onGoogleAdminSignIn,
}) => {
  const isAr = lang === 'ar';
  const [category, setCategory] = useState<PortalCategory>(defaultCategory);
  const [code, setCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [portalStatus, setPortalStatus] = useState<PortalStatusResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setCategory(defaultCategory);
    setCode('');
    setConfirmCode('');
    setShowCode(false);
    setErrorMsg('');

    let cancelled = false;
    setStatusLoading(true);
    fetch('/api/access-portal/status')
      .then(async (res) => {
        if (!res.ok) throw new Error('STATUS_FAILED');
        return (await res.json()) as PortalStatusResponse;
      })
      .then((data) => {
        if (!cancelled) setPortalStatus(data);
      })
      .catch(() => {
        if (!cancelled) setPortalStatus(null);
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, defaultCategory]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isAdminCategory = category === 'admin';
  const isFinancialCategory = category === 'studies_partner';
  const usesAccessCodeLabel = isAdminCategory || isFinancialCategory;
  const needsAdminBootstrap = isAdminCategory && portalStatus !== null && !portalStatus.adminConfigured;
  const selectedOption =
    PORTAL_CATEGORY_OPTIONS.find((opt) => opt.value === category) || PORTAL_CATEGORY_OPTIONS[0];

  const specialistCodeMissing =
    !isAdminCategory &&
    portalStatus !== null &&
    !portalStatus.specialistCodesConfigured[category];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmed = code.trim();
    if (needsAdminBootstrap) {
      if (trimmed.length < 8) {
        setErrorMsg(
          isAr
            ? 'يجب أن يتكون رمز الصلاحية التأسيسي من 8 أحرف على الأقل.'
            : 'Initial admin access code must be at least 8 characters.'
        );
        return;
      }
      if (trimmed !== confirmCode.trim()) {
        setErrorMsg(
          isAr ? 'رمز الصلاحية وتأكيده غير متطابقين.' : 'Access code confirmation does not match.'
        );
        return;
      }

      setSubmitting(true);
      try {
        const res = await fetch('/api/access-portal/bootstrap-admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: trimmed }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          reason?: string;
          category?: PortalCategory;
          token?: string;
          grantedTabs?: ProtectedTabId[];
          expiresAt?: number;
        };
        if (!res.ok || !data.ok || !data.token || !data.grantedTabs || !data.expiresAt) {
          if (data.reason === 'RATE_LIMITED') {
            setErrorMsg(
              isAr
                ? 'تم تجاوز عدد المحاولات المسموح بها. يرجى الانتظار 15 دقيقة.'
                : 'Too many attempts. Please wait 15 minutes.'
            );
          } else if (data.reason === 'ALREADY_CONFIGURED') {
            setPortalStatus((prev) => (prev ? { ...prev, adminConfigured: true } : prev));
            setErrorMsg(
              isAr
                ? 'تم إعداد رمز الإدارة مسبقاً. يرجى إدخال رمز الصلاحية الحالي.'
                : 'Admin code is already configured. Please enter it now.'
            );
          } else {
            setErrorMsg(
              isAr ? 'تعذر حفظ رمز الصلاحية الأولي. حاول مرة أخرى.' : 'Unable to save initial code.'
            );
          }
          return;
        }
        onAuthenticated({
          category: 'admin',
          token: data.token,
          grantedTabs: data.grantedTabs,
          expiresAt: data.expiresAt,
        });
      } catch {
        setErrorMsg(
          isAr
            ? 'تعذر الاتصال بخادم التحقق. يرجى المحاولة مجدداً.'
            : 'Unable to reach verification server. Please try again.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (trimmed.length < 4) {
      setErrorMsg(
        usesAccessCodeLabel
          ? isAr
            ? 'يرجى إدخال رمز الصلاحية بشكل صحيح.'
            : 'Please enter a valid access code.'
          : isAr
            ? 'يرجى إدخال رمز اعتماد المطالبة بشكل صحيح.'
            : 'Please enter a valid claim code.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/access-portal/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, code: trimmed }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        reason?: string;
        category?: PortalCategory;
        token?: string;
        grantedTabs?: ProtectedTabId[];
        expiresAt?: number;
      };
      if (!res.ok || !data.ok || !data.token || !data.grantedTabs || !data.expiresAt || !data.category) {
        if (data.reason === 'RATE_LIMITED') {
          setErrorMsg(
            isAr
              ? 'تم تجاوز عدد المحاولات المسموح بها. يرجى الانتظار 15 دقيقة.'
              : 'Too many failed attempts. Please wait 15 minutes.'
          );
        } else if (data.reason === 'CLAIM_CODE_NOT_CONFIGURED') {
          setErrorMsg(
            isAr
              ? 'لم يتم تفعيل رمز اعتماد المطالبة لهذه الفئة من قِبل الإدارة بعد. يمكنك تقديم طلب اعتماد وسداد الرسوم أدناه.'
              : 'The claim code for this specialist tier has not been configured by administration yet. Submit an accreditation request below.'
          );
        } else if (data.reason === 'NOT_CONFIGURED') {
          setPortalStatus((prev) => (prev ? { ...prev, adminConfigured: false } : prev));
          setErrorMsg(
            isAr
              ? 'لم يتم تعيين رمز صلاحية الإدارة العليا بعد. أعد المحاولة لإعداده.'
              : 'Senior admin access code is not configured yet.'
          );
        } else {
          setErrorMsg(
            isAdminCategory
              ? isAr
                ? 'رمز الصلاحية غير صحيح. يرجى التحقق والمحاولة مجدداً.'
                : 'Invalid admin access code. Please try again.'
              : isFinancialCategory
                ? isAr
                  ? 'رمز صلاحية الإدارة المالية غير صحيح. يرجى التحقق والمحاولة مجدداً.'
                  : 'Invalid Financial Management access code.'
                : isAr
                  ? 'رمز اعتماد المطالبة غير صحيح أو لا يطابق الفئة المختارة.'
                  : 'Invalid claim code for the selected category.'
          );
        }
        return;
      }

      onAuthenticated({
        category: data.category,
        token: data.token,
        grantedTabs: data.grantedTabs,
        expiresAt: data.expiresAt,
      });
    } catch {
      setErrorMsg(
        isAr
          ? 'تعذر الاتصال بخادم التحقق. يرجى المحاولة مجدداً.'
          : 'Unable to reach verification server. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#03170E]/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="authorized-portal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl overflow-hidden bg-white shadow-2xl border border-amber-400/35"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Luxury Dark Emerald Header */}
        <div className="relative bg-gradient-to-br from-[#052E1C] via-[#0B2217] to-[#041D12] px-6 py-5 text-white border-b border-amber-400/30">
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="absolute top-4 end-4 w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-start gap-3.5 pe-8">
            <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-300/40 flex items-center justify-center shrink-0 shadow-inner">
              <ShieldCheck className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h2
                id="authorized-portal-title"
                className="text-base sm:text-lg font-extrabold text-white leading-snug"
              >
                {isAr
                  ? 'بوابة الإدارة والمختصين المعتمدين'
                  : 'Admin & Accredited Specialist Portal'}
              </h2>
              <p className="text-xs text-emerald-200/85 mt-1 leading-relaxed">
                {isAr
                  ? 'وصول منفصل ومؤمّن بالكامل عن تسجيل دخول المزارعين والزوار العام.'
                  : 'Strictly separated from public farmer and visitor sign-in.'}
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* Active Grant Banner (if already unlocked in this session) */}
          {activeGrant && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-emerald-950">
                    {isAr
                      ? `صلاحية مفعّلة حالياً: ${getPortalCategoryLabel(activeGrant.category, lang)}`
                      : `Active access: ${getPortalCategoryLabel(activeGrant.category, lang)}`}
                  </div>
                  <div className="text-[11px] text-emerald-800/80 mt-0.5">
                    {activeGrant.category === 'admin'
                      ? isAr
                        ? 'جميع الأقسام المحمية الأربعة مفتوحة في هذه الجلسة.'
                        : 'All 4 protected sections are unlocked for this session.'
                      : isAr
                        ? 'القسم المرتبط بتخصصك مفتوح في هذه الجلسة.'
                        : 'Your accredited specialist section is unlocked for this session.'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClearGrant();
                  setErrorMsg('');
                }}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-900 hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-[11px] font-bold cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isAr ? 'إنهاء' : 'Lock'}</span>
              </button>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {/* Category Selector */}
            <div className="space-y-1.5">
              <label
                htmlFor="portal-category-select"
                className="block text-xs font-extrabold text-[#052E1C]"
              >
                {isAr ? 'اختيار الفئة' : 'Select Category'}
              </label>
              <select
                id="portal-category-select"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as PortalCategory);
                  setCode('');
                  setConfirmCode('');
                  setErrorMsg('');
                }}
                className="w-full h-11 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] px-3.5 text-sm font-bold text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 cursor-pointer"
              >
                {PORTAL_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {isAr ? opt.labelAr : opt.labelEn}
                  </option>
                ))}
              </select>
              <p className="text-[11px] font-medium text-emerald-800/80 flex items-center gap-1.5">
                <Lock className="w-3 h-3 shrink-0" />
                <span>
                  {isAr ? selectedOption.unlockSummaryAr : selectedOption.unlockSummaryEn}
                </span>
              </p>
            </div>

            {/* First-run Admin Bootstrap Notice */}
            {needsAdminBootstrap && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] leading-relaxed text-amber-950 flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  {isAr
                    ? 'إعداد لمرة واحدة: لم يُعيَّن رمز صلاحية للإدارة العليا بعد. عيّن رمزاً قوياً (8 أحرف فأكثر) لتفعيل البوابة وتشفيره على الخادم.'
                    : 'One-time setup: No senior admin access code is set yet. Create a strong code (8+ chars) to enable and hash it on the server.'}
                </span>
              </div>
            )}

            {/* Code Input */}
            <div className="space-y-1.5">
              <label
                htmlFor="portal-access-code"
                className="block text-xs font-extrabold text-[#052E1C]"
              >
                {usesAccessCodeLabel
                  ? needsAdminBootstrap
                    ? isAr
                      ? 'تعيين رمز الصلاحية الأولي'
                      : 'Set Initial Access Code'
                    : isAr
                      ? 'رمز الصلاحية'
                      : 'Access Code'
                  : isAr
                    ? 'رمز اعتماد المطالبة'
                    : 'Accreditation Claim Code'}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#052E1C]/45 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                <input
                  id="portal-access-code"
                  type={showCode ? 'text' : 'password'}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  autoComplete="off"
                  placeholder={
                    isAdminCategory
                      ? isAr
                        ? 'أدخل رمز صلاحية الإدارة العليا'
                        : 'Enter senior admin access code'
                      : isFinancialCategory
                        ? isAr
                          ? 'أدخل رمز صلاحية الإدارة المالية'
                          : 'Enter Financial Management access code'
                        : isAr
                          ? 'أدخل رمز اعتماد المطالبة المعتمد'
                          : 'Enter your accredited claim code'
                  }
                  className="w-full h-11 rounded-xl border border-[#052E1C]/20 bg-white ps-10 pe-10 text-sm font-semibold text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => setShowCode((v) => !v)}
                  aria-label={showCode ? (isAr ? 'إخفاء الرمز' : 'Hide code') : (isAr ? 'إظهار الرمز' : 'Show code')}
                  className="absolute top-1/2 -translate-y-1/2 end-3 text-[#052E1C]/50 hover:text-[#052E1C] cursor-pointer"
                >
                  {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Exact Required Helper Note for Specialist Claim Code */}
              {!usesAccessCodeLabel && (
                <p className="text-[11px] font-semibold text-[#052E1C]/75 leading-relaxed pt-0.5">
                  يُصدر رمز اعتماد المطالبة تلقائياً بعد إتمام رسوم الاعتماد وتوثيق الملف
                </p>
              )}
            </div>

            {/* Confirm Password Field for One-Time Admin Setup */}
            {needsAdminBootstrap && (
              <div className="space-y-1.5">
                <label
                  htmlFor="portal-access-code-confirm"
                  className="block text-xs font-extrabold text-[#052E1C]"
                >
                  {isAr ? 'تأكيد رمز الصلاحية' : 'Confirm Access Code'}
                </label>
                <input
                  id="portal-access-code-confirm"
                  type={showCode ? 'text' : 'password'}
                  value={confirmCode}
                  onChange={(e) => {
                    setConfirmCode(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  autoComplete="off"
                  placeholder={isAr ? 'أعد إدخال رمز الصلاحية' : 'Re-enter access code'}
                  className="w-full h-11 rounded-xl border border-[#052E1C]/20 bg-white px-3.5 text-sm font-semibold text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                />
              </div>
            )}

            {/* Info banner if specialist claim code env var isn't set yet */}
            {specialistCodeMissing && !errorMsg && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] leading-relaxed text-amber-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  {isAr
                    ? 'رموز اعتماد المطالبة لهذه الفئة قيد التفعيل الإداري حالياً. يمكنك تقديم طلب اعتماد وسداد الرسوم للحصول على رمزك.'
                    : 'Claim codes for this tier are pending admin activation. Submit an accreditation request to obtain your code.'}
                </span>
              </div>
            )}

            {/* Error Alert */}
            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-bold text-red-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Primary Button */}
            <button
              type="submit"
              disabled={submitting || statusLoading}
              className="w-full h-11 rounded-xl gloss-emerald text-white text-sm font-extrabold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60 cursor-pointer shadow-sm transition-opacity"
            >
              {submitting || statusLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-amber-300" />
              )}
              <span>{isAr ? 'تفعيل الدخول' : 'Activate Access'}</span>
            </button>
          </form>

          {/* Alternative Button */}
          <div className="pt-2 border-t border-[#052E1C]/10 space-y-2.5">
            <button
              type="button"
              onClick={() => onRequestAccreditation(category)}
              className="w-full h-11 rounded-xl border border-amber-500/45 bg-amber-50/70 hover:bg-amber-100/80 text-[#052E1C] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Award className="w-4 h-4 text-amber-700" />
              <span>
                {isAr
                  ? 'تقديم طلب اعتماد وسداد الرسوم'
                  : 'Apply for Accreditation & Pay Fees'}
              </span>
            </button>

            {/* Optional Subtle Super Admin Gmail Link */}
            {isAdminCategory && (
              <button
                type="button"
                onClick={onGoogleAdminSignIn}
                className="w-full text-center text-[11px] font-semibold text-[#052E1C]/60 hover:text-emerald-800 underline underline-offset-2 cursor-pointer py-1 transition-colors"
              >
                {isAr
                  ? 'أو الدخول عبر حساب الإدارة العليا الموثّق (Gmail) للوصول الكامل لقاعدة البيانات'
                  : 'Or sign in via verified Super Admin Gmail for full database console'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
