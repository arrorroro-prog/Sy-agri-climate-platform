import React, { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Language } from '../types';

interface RegistrationCtaBannerProps {
  lang: Language;
  onStartRegistration: () => Promise<void>;
}

export const RegistrationCtaBanner: React.FC<RegistrationCtaBannerProps> = ({
  lang,
  onStartRegistration,
}) => {
  const isAr = lang === 'ar';
  const [submitting, setSubmitting] = useState(false);

  const handleClick = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onStartRegistration();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label={isAr ? 'دعوة للتسجيل المجاني' : 'Free registration banner'}
      className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-1"
    >
      <div className="relative overflow-hidden rounded-2xl border border-emerald-400/35 bg-gradient-to-l from-[#052E1C]/95 via-[#0B3B24]/92 to-[#063521]/95 backdrop-blur-md shadow-md">
        {/* Subtle translucent glass sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.22),transparent_58%),radial-gradient(ellipse_at_bottom_left,rgba(251,191,36,0.12),transparent_52%)]"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5 px-5 py-4 sm:px-6 sm:py-5">
          <div className="space-y-1.5 min-w-0 max-w-3xl">
            <h2 className="text-base sm:text-lg lg:text-xl font-extrabold text-white leading-snug text-balance">
              {isAr
                ? '🌱 سجّل مزرعتك أو نشاطك الزراعي مجاناً الآن!'
                : '🌱 Register Your Farm or Agri-Business for Free Now!'}
            </h2>
            <p className="text-xs sm:text-sm text-emerald-50/90 leading-relaxed">
              {isAr
                ? 'احصل على تنبيهات الصقيع المخصصة لمحصولك، احفظ حسابات الطاقة والري، وتواصل مباشرة مع المهندسين الزراعيين والسوق المباشر.'
                : 'Get crop-specific frost alerts, save your solar & irrigation calculations, and connect directly with agronomists and the live market.'}
            </p>
          </div>

          <div className="shrink-0 flex items-center lg:justify-end">
            <button
              type="button"
              onClick={() => void handleClick()}
              disabled={submitting}
              className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-amber-300 to-amber-400 hover:from-amber-300 hover:to-yellow-300 text-[#052E1C] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#052E1C] whitespace-nowrap shrink-0"
            >
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#052E1C"
                  d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.24-.92 2.29-1.96 2.99v2.48h3.17c1.85-1.71 2.92-4.23 2.92-7.21 0-.42-.04-.83-.22-1.24Z"
                />
                <path
                  fill="#052E1C"
                  d="M12.17 22c2.65 0 4.88-.88 6.5-2.38l-3.17-2.48c-.88.59-2.01.94-3.33.94-2.56 0-4.73-1.73-5.5-4.05H3.39v2.55A9.99 9.99 0 0 0 12.17 22Z"
                />
                <path
                  fill="#052E1C"
                  d="M6.67 14.03a5.98 5.98 0 0 1 0-3.82V7.66H3.39a9.99 9.99 0 0 0 0 8.92l3.28-2.55Z"
                />
                <path
                  fill="#052E1C"
                  d="M12.17 6.16c1.44 0 2.74.5 3.76 1.47l2.82-2.82C17.04 3.21 14.82 2.24 12.17 2.24a9.99 9.99 0 0 0-8.78 5.42l3.28 2.55c.77-2.32 2.94-4.05 5.5-4.05Z"
                />
              </svg>
              <span>
                {submitting
                  ? isAr
                    ? 'جاري تسجيل الدخول...'
                    : 'Signing in...'
                  : isAr
                    ? 'تسجيل الدخول وإكمال البيانات مجاناً'
                    : 'Sign In & Complete Profile for Free'}
              </span>
              {isAr ? (
                <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
