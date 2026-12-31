import React from 'react';
import { ArrowLeft, ArrowRight, Handshake, Lock, LogIn, ShieldCheck, X } from 'lucide-react';
import { Language } from '../types';

interface AgronomyProtectedModalProps {
  lang: Language;
  isOpen: boolean;
  isSignedIn: boolean;
  onClose: () => void;
  onSignIn: () => void;
  onRequestAccess: () => void;
}

export const AgronomyProtectedModal: React.FC<AgronomyProtectedModalProps> = ({
  lang,
  isOpen,
  isSignedIn,
  onClose,
  onSignIn,
  onRequestAccess,
}) => {
  if (!isOpen) return null;
  const isAr = lang === 'ar';
  const BackArrow = isAr ? ArrowRight : ArrowLeft;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-[#052E1C]/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="agronomy-protected-title"
      onClick={onClose}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="relative w-full max-w-md rounded-2xl bg-[#FBF9F5] border border-[#052E1C]/15 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top dark emerald accent bar matching StudiesProtectedModal */}
        <div className="bg-gradient-to-br from-[#052E1C] via-[#0A3A25] to-[#0D4A2F] px-6 py-5 text-white relative">
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className={`absolute top-4 ${
              isAr ? 'left-4' : 'right-4'
            } p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors`}
          >
            <X className="w-4 h-4" />
          </button>

          <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center mb-3">
            <Lock className="w-6 h-6 text-amber-300" />
          </div>

          <h2
            id="agronomy-protected-title"
            className="text-lg sm:text-xl font-extrabold leading-snug text-white inline-flex items-center gap-2"
          >
            <span>
              {isAr
                ? 'قسم محمي ومخصص للإدارة والمهندسين الزراعيين والصيادلة الزراعيين'
                : 'Protected Section for Admin, Agricultural Engineers & Agricultural Pharmacists'}
            </span>
          </h2>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <div className="rounded-xl bg-amber-50 border border-amber-200/80 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-[#052E1C]/85 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p>
              {isAr
                ? 'برامج التسميد وتوصيات الصيدلية الزراعية وتقدير الإنتاج مخصصة حصرياً للإدارة العليا والمختصين الزراعيين المعتمدين (المهندسين والصيادلة الزراعيين) لضمان سلامة ودقة التوصيات الفنية. لا يتم تحميل بيانات هذا القسم للمستخدمين غير المخولين.'
                : 'Fertilization programs, agricultural pharmacy recommendations, and seasonal yield estimation are reserved exclusively for Super Admin and approved agricultural engineers & pharmacists to ensure technical safety and accuracy. No data from this section is loaded for unauthorized users.'}
            </p>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="sm:w-auto min-h-[42px] px-5 py-2.5 rounded-xl border border-[#052E1C]/20 bg-white hover:bg-[#F3EFE6] text-[#052E1C] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <BackArrow className="w-4 h-4 shrink-0" />
              <span>{isAr ? 'العودة' : 'Go Back'}</span>
            </button>

            <button
              type="button"
              onClick={isSignedIn ? onRequestAccess : onSignIn}
              className="flex-1 min-h-[42px] px-4 py-2.5 rounded-xl gloss-emerald text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-opacity hover:opacity-95"
            >
              {isSignedIn ? (
                <Handshake className="w-4 h-4 shrink-0" />
              ) : (
                <LogIn className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isSignedIn
                  ? isAr
                    ? 'طلب اعتماد مختص'
                    : 'Request Accreditation'
                  : isAr
                    ? 'تسجيل دخول المختصين / طلب اعتماد'
                    : 'Specialist Sign In / Request Accreditation'}
              </span>
            </button>
          </div>

          {!isSignedIn && (
            <div className="pt-2 border-t border-[#052E1C]/10 text-center">
              <button
                type="button"
                onClick={onRequestAccess}
                className="text-xs font-bold text-emerald-800 hover:text-emerald-700 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Handshake className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isAr
                    ? 'مهندس زراعي أو صيدلية زراعية؟ اطلب اعتماد حسابك'
                    : 'Agricultural engineer or pharmacy? Request account accreditation'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
