import React, { useEffect, useState } from 'react';
import {
  Banknote,
  Check,
  Handshake,
  MessageSquare,
  Sprout,
  Store,
  Sun,
  Truck,
  X,
} from 'lucide-react';
import { Language } from '../types';

interface PartnerPackagesModalProps {
  lang: Language;
  isOpen: boolean;
  onClose: () => void;
  onContactAdmin: (selectedPackageLabel: string) => void;
}

type PackageId = 'farmer' | 'pharmacy' | 'solar_irrigation';

interface PackageItem {
  id: PackageId;
  titleAr: string;
  titleEn: string;
  priceAr: string;
  priceEn: string;
  cadenceAr: string;
  cadenceEn: string;
  summaryAr: string;
  summaryEn: string;
  featuresAr: string[];
  featuresEn: string[];
  featured?: boolean;
  icon: React.ReactNode;
}

const PACKAGES: PackageItem[] = [
  {
    id: 'farmer',
    titleAr: 'باقة المزارع',
    titleEn: 'Farmer Plan',
    priceAr: 'مجانية دائماً',
    priceEn: 'Always Free',
    cadenceAr: 'لجميع المزارعين في سوريا',
    cadenceEn: 'For all farmers across Syria',
    summaryAr:
      'أدوات التخطيط المناخي والمائي الأساسية متاحة مجاناً دون أي رسوم أو اشتراكات.',
    summaryEn:
      'Essential climate and irrigation tools available free with no fees or subscriptions.',
    featuresAr: [
      'تصفح التوقعات المناخية الحية لـ 14 محافظة سورية.',
      'حاسبة الطاقة الشمسية والري الذكي (ELSO).',
      'تنبيهات الصقيع الوقائية وتوصيات الري مجاناً.',
    ],
    featuresEn: [
      'Live climate forecasts for all 14 Syrian governorates.',
      'ELSO solar energy & smart irrigation calculator.',
      'Free preventive frost alerts & irrigation guidance.',
    ],
    icon: <Sprout className="w-5 h-5 text-emerald-700" />,
  },
  {
    id: 'pharmacy',
    titleAr: 'باقة الصيدلية الزراعية / المتجر المعتمد',
    titleEn: 'Agri-Pharmacy / Verified Store',
    priceAr: '15$ شهرياً',
    priceEn: '$15 / month',
    cadenceAr: 'أو ما يعادلها بالليرة السورية الجديدة',
    cadenceEn: 'Or equivalent in New Syrian Pounds',
    summaryAr:
      'حضور تجاري موثّق يربط منتجاتك واستشاراتك مباشرة بمزارعي محافظتك.',
    summaryEn:
      'Verified storefront connecting your products and advice directly with local farmers.',
    featuresAr: [
      'شارة توثيق رسمية تبرز موثوقية المتجر أو الصيدلية.',
      'عرض المنتجات والمدخلات الزراعية في السوق المباشر.',
      'أولوية في الاستشارات والظهور لمزارعي المحافظة.',
    ],
    featuresEn: [
      'Official verification badge highlighting your trusted store.',
      'List agricultural inputs and products in the Live Market.',
      'Priority placement in consultations and governorate visibility.',
    ],
    featured: true,
    icon: <Store className="w-5 h-5 text-white" />,
  },
  {
    id: 'solar_irrigation',
    titleAr: 'شراكة شركات الطاقة الشمسية وأنظمة الري',
    titleEn: 'Solar & Irrigation Companies Partnership',
    priceAr: 'نظام العمولة على الصفقات',
    priceEn: 'Commission per Deal',
    cadenceAr: 'دون اشتراك شهري ثابت',
    cadenceEn: 'No fixed monthly subscription',
    summaryAr:
      'وصول مباشر إلى طلبات تركيب جاهزة وموثّقة فنياً لتعزيز مبيعات مشاريعك الزراعية.',
    summaryEn:
      'Direct access to qualified installation leads engineered through ELSO sizing.',
    featuresAr: [
      'استقبال طلبات المزارعين الجاهزة بحسابات هندسية من حاسبة ELSO.',
      'دون اشتراك شهري ثابت — عمولة فقط عند إتمام الصفقات.',
      'تواصل منظم مع أصحاب المشاريع الزراعية في المحافظات الـ 14.',
    ],
    featuresEn: [
      'Receive ready farmer leads with ELSO engineering calculations.',
      'Zero fixed monthly fee — commission only on closed deals.',
      'Structured outreach to agricultural projects across 14 governorates.',
    ],
    icon: <Sun className="w-5 h-5 text-amber-700" />,
  },
];

export const PartnerPackagesModal: React.FC<PartnerPackagesModalProps> = ({
  lang,
  isOpen,
  onClose,
  onContactAdmin,
}) => {
  const isAr = lang === 'ar';
  const [selectedId, setSelectedId] = useState<PackageId>('pharmacy');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedPkg = PACKAGES.find((p) => p.id === selectedId) ?? PACKAGES[1];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="partner-packages-modal-title"
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[110] bg-[#052E1C]/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl bg-[#FBF9F5] border border-emerald-500/30 shadow-2xl overflow-hidden text-[#052E1C]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="deep-forest-surface text-white px-5 sm:px-6 py-4 border-b border-emerald-500/30 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
              <Handshake className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h2
                id="partner-packages-modal-title"
                className="text-base sm:text-lg font-extrabold text-white truncate"
              >
                {isAr ? 'باقات الشركاء والصيدليات' : 'Partner & Pharmacy Packages'}
              </h2>
              <p className="text-[11px] sm:text-xs text-emerald-200/85 truncate">
                {isAr
                  ? 'اختر الباقة المناسبة لنشاطك الزراعي وتواصل معنا لتفعيل الشراكة'
                  : 'Choose the right tier for your agri-business and contact us to activate'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق النافذة' : 'Close dialog'}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: 3 Tier Cards */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {PACKAGES.map((pkg) => {
              const isSelected = selectedId === pkg.id;
              const isFeatured = Boolean(pkg.featured);
              const features = isAr ? pkg.featuresAr : pkg.featuresEn;

              return (
                <article
                  key={pkg.id}
                  onClick={() => setSelectedId(pkg.id)}
                  className={`relative rounded-2xl p-5 flex flex-col justify-between transition-all cursor-pointer border ${
                    isFeatured
                      ? 'bg-[#052E1C] text-white border-emerald-400/60 shadow-md'
                      : 'bg-white text-[#052E1C] border-[#052E1C]/12 hover:border-emerald-600/45'
                  } ${
                    isSelected
                      ? isFeatured
                        ? 'ring-2 ring-amber-400/80'
                        : 'ring-2 ring-emerald-600/50 border-emerald-600/50'
                      : ''
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isFeatured
                            ? 'bg-emerald-500/25 border border-emerald-400/40'
                            : pkg.id === 'solar_irrigation'
                              ? 'bg-amber-50 border border-amber-200'
                              : 'bg-emerald-50 border border-emerald-200'
                        }`}
                      >
                        {pkg.icon}
                      </div>
                      {isFeatured && (
                        <span
                          className={`text-[11px] font-bold ${
                            isFeatured ? 'text-amber-300' : 'text-emerald-800'
                          }`}
                        >
                          {isAr ? 'الأكثر طلباً للمتاجر' : 'Most Popular'}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <h3
                        className={`text-base font-extrabold leading-snug ${
                          isFeatured ? 'text-white' : 'text-[#052E1C]'
                        }`}
                      >
                        {isAr ? pkg.titleAr : pkg.titleEn}
                      </h3>
                      <div
                        className={`text-lg sm:text-xl font-extrabold tabular-nums ${
                          isFeatured ? 'text-amber-300' : 'text-emerald-800'
                        }`}
                      >
                        {isAr ? pkg.priceAr : pkg.priceEn}
                      </div>
                      <p
                        className={`text-xs font-semibold ${
                          isFeatured ? 'text-emerald-200/85' : 'text-[#052E1C]/65'
                        }`}
                      >
                        {isAr ? pkg.cadenceAr : pkg.cadenceEn}
                      </p>
                    </div>

                    <p
                      className={`text-xs leading-relaxed pb-3 border-b ${
                        isFeatured
                          ? 'text-white/80 border-white/15'
                          : 'text-[#052E1C]/75 border-[#052E1C]/10'
                      }`}
                    >
                      {isAr ? pkg.summaryAr : pkg.summaryEn}
                    </p>

                    <ul className="space-y-2.5 text-xs sm:text-[13px] leading-relaxed">
                      {features.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <Check
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isFeatured ? 'text-emerald-300' : 'text-emerald-700'
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={isFeatured ? 'text-white/90' : 'text-[#052E1C]/85'}
                          >
                            {feat}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-5 mt-auto">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(pkg.id);
                      }}
                      className={`w-full min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? isFeatured
                            ? 'bg-amber-400 text-[#052E1C] hover:bg-amber-300'
                            : 'gloss-emerald text-white hover:opacity-95'
                          : isFeatured
                            ? 'bg-white/10 text-white hover:bg-white/20 border border-white/20'
                            : 'bg-[#F3EFE6] text-[#052E1C] hover:bg-emerald-50 border border-[#052E1C]/10'
                      }`}
                    >
                      {isSelected
                        ? isAr
                          ? 'تم اختيار هذه الباقة'
                          : 'Selected Plan'
                        : isAr
                          ? 'اختيار الباقة'
                          : 'Select Plan'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Approved Payment Channels & Inter-Governorate Shipping */}
          <div className="rounded-2xl bg-white border border-[#052E1C]/12 p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#052E1C] flex items-center gap-2">
              <Banknote className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {isAr
                  ? 'قنوات الدفع المعتمدة وخدمات الشحن'
                  : 'Approved Payment Channels & Shipping Services'}
              </span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed">
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-3 flex items-start gap-2.5">
                <Banknote className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold text-[#052E1C] mb-0.5">
                    {isAr ? 'الدفع للمنصة والشركاء' : 'Platform & Partner Payments'}
                  </div>
                  <p className="text-[#052E1C]/80">
                    {isAr
                      ? 'متاح عبر الدفع الإلكتروني المحلي (سيريتل كاش، MTN كاش، شام كاش)، شركات الحوالات الداخلية (القدموس، الفؤاد، الهرم)، أو نقداً في اللاذقية.'
                      : 'Local e-payments (Syriatel Cash, MTN Cash, Sham Cash), domestic transfers (Al-Qadmous, Al-Fouad, Al-Haram), or cash in Latakia.'}
                  </p>
                </div>
              </div>
              <div className="rounded-xl bg-sky-50/70 border border-sky-200/80 p-3 flex items-start gap-2.5">
                <Truck className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold text-[#052E1C] mb-0.5">
                    {isAr ? 'الشحن بين المحافظات' : 'Inter-Governorate Shipping'}
                  </div>
                  <p className="text-[#052E1C]/80">
                    {isAr
                      ? 'شحن الحمولات الكبيرة يتم بالاتفاق المباشر أو عبر أسطول التاجر، وشحن الطرود والغراس والمستلزمات الزراعية متاح عبر شركات الشحن الداخلي إلى كافة المحافظات.'
                      : 'Bulk loads are arranged directly or via merchant fleets; parcels, seedlings, and agri-supplies ship nationwide via domestic freight carriers.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-5 sm:px-7 py-4 bg-white border-t border-[#052E1C]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-[#052E1C]/70">
            {isAr ? (
              <>
                الباقة المحددة حالياً:{' '}
                <strong className="text-[#052E1C]">{selectedPkg.titleAr}</strong>
              </>
            ) : (
              <>
                Selected plan:{' '}
                <strong className="text-[#052E1C]">{selectedPkg.titleEn}</strong>
              </>
            )}
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-5 py-2 rounded-xl border border-[#052E1C]/15 bg-[#FBF9F5] hover:bg-[#F3EFE6] text-[#052E1C] text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>
            <button
              type="button"
              onClick={() => onContactAdmin(isAr ? selectedPkg.titleAr : selectedPkg.titleEn)}
              className="min-h-[42px] px-6 py-2.5 rounded-xl gloss-emerald text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm hover:opacity-95 whitespace-nowrap"
            >
              <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isAr ? 'تواصل معنا لتفعيل الشراكة' : 'Contact Us to Activate Partnership'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
