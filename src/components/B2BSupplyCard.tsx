import React from 'react';
import { ArrowLeft, ArrowRight, Factory } from 'lucide-react';
import { Language } from '../types';

interface B2BSupplyCardProps {
  lang: Language;
  onRegisterFactory: () => void;
}

export const B2BSupplyCard: React.FC<B2BSupplyCardProps> = ({
  lang,
  onRegisterFactory,
}) => {
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <section
      id="b2b-supply-gate"
      aria-label={
        isAr
          ? 'بوابة التوريد الصناعي والتصدير للمصانع والمعاصر'
          : 'Industrial Supply and Export Gate for Factories and Mills'
      }
      className="relative overflow-hidden rounded-2xl border border-[#C89B3C]/45 bg-gradient-to-br from-[#FBF9F5] via-[#F1F7F3] to-[#FBF5E6] shadow-xs"
    >
      {/* Subtle decorative gold/emerald corner glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -end-16 h-44 w-44 rounded-full bg-amber-300/15 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -start-16 h-48 w-48 rounded-full bg-emerald-500/10 blur-2xl"
      />

      {/* Thin top gold-emerald accent rule */}
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-r from-[#052E1C] via-[#0F6A43] to-[#C89B3C]"
      />

      <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 p-5 sm:p-6">
        <div className="flex items-start gap-4 min-w-0 max-w-4xl">
          <div className="shrink-0 w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#052E1C] border border-[#C89B3C]/50 text-amber-300 flex items-center justify-center shadow-xs">
            <Factory className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>

          <div className="min-w-0 space-y-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100/90 border border-[#C89B3C]/45 text-[#7A5610] text-[11px] font-extrabold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C89B3C]" />
              <span>
                {isAr ? 'بوابة التوريد بالجملة (B2B)' : 'Wholesale Supply Gate (B2B)'}
              </span>
            </div>

            <h2 className="text-base sm:text-lg lg:text-xl font-extrabold text-[#052E1C] leading-snug text-balance">
              {isAr
                ? 'بوابة التوريد الصناعي والتصدير للمصانع والمعاصر 🏭'
                : 'Industrial Supply & Export Gate for Factories & Mills 🏭'}
            </h2>

            <p className="text-xs sm:text-sm text-[#052E1C]/80 leading-relaxed max-w-3xl">
              {isAr
                ? 'هل تملك مصنع تغذية محلي، معصرة زيتون، مركز فرز، أو شركة استيراد وتصدير؟ أمِّن احتياجاتك من المحاصيل السورية بالأطنان والمواصفات القياسية مباشرة من المزارعين المعتمدين وبضمان التسوية عند القبان.'
                : 'Own a local feed factory, olive mill, sorting center, or import/export company? Secure standardized Syrian crops by the ton directly from verified farmers with weighbridge-backed settlement.'}
            </p>
          </div>
        </div>

        <div className="shrink-0 flex lg:items-center">
          <button
            type="button"
            onClick={onRegisterFactory}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#052E1C] hover:bg-[#0B452B] text-amber-100 border border-[#C89B3C]/50 text-xs sm:text-sm font-extrabold shadow-xs hover:shadow-sm transition-all cursor-pointer whitespace-nowrap"
          >
            <span>
              {isAr
                ? 'سجّل مصنعك أو اطرح طلب توريد الآن'
                : 'Register your factory or post a supply request now'}
            </span>
            <ArrowIcon className="w-4 h-4 text-amber-300 shrink-0" />
          </button>
        </div>
      </div>
    </section>
  );
};
