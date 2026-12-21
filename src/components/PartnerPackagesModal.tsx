import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Briefcase,
  Check,
  Gift,
  Handshake,
  MessageCircle,
  MessageSquare,
  Sprout,
  Star,
  Store,
  Sun,
  Truck,
  X,
} from 'lucide-react';
import { Language } from '../types';
import { buildWhatsAppUrl } from '../utils/imageCompress';

interface PartnerPackagesModalProps {
  lang: Language;
  isOpen: boolean;
  exchangeRateSyp?: number;
  adminWhatsappPhone?: string;
  onClose: () => void;
  onContactAdmin: (selectedPackageLabel: string) => void;
}

type PackageId = 'farmer' | 'pharmacy' | 'merchant' | 'solar_irrigation';

interface PackageItem {
  id: PackageId;
  titleAr: string;
  titleEn: string;
  priceUsd: number | null; // null = custom / commission
  isFree?: boolean;
  cadenceAr: string;
  cadenceEn: string;
  summaryAr: string;
  summaryEn: string;
  featuresAr: string[];
  featuresEn: string[];
  popular?: boolean;
  icon: React.ReactNode;
}

const DEFAULT_EXCHANGE_RATE = 145;
const FEATURED_AD_USD = 3;

export const PartnerPackagesModal: React.FC<PartnerPackagesModalProps> = ({
  lang,
  isOpen,
  exchangeRateSyp,
  adminWhatsappPhone = '',
  onClose,
  onContactAdmin,
}) => {
  const isAr = lang === 'ar';
  const [selectedId, setSelectedId] = useState<PackageId>('merchant');

  const safeRate = useMemo(() => {
    const n = Number(exchangeRateSyp);
    return Number.isFinite(n) && n >= 1 && n <= 1_000_000 ? n : DEFAULT_EXCHANGE_RATE;
  }, [exchangeRateSyp]);

  const formatSyp = (usd: number) =>
    Math.round(usd * safeRate).toLocaleString('en-US');

  const packages: PackageItem[] = useMemo(
    () => [
      {
        id: 'farmer',
        titleAr: 'المزارع',
        titleEn: 'Farmer',
        priceUsd: 0,
        isFree: true,
        cadenceAr: 'مجاناً دائماً',
        cadenceEn: 'Always Free',
        summaryAr:
          'الأدوات الأساسية للتخطيط المناخي والمائي ونشر محاصيلك مجاناً.',
        summaryEn:
          'Essential climate, sizing, and harvest listing tools at zero cost.',
        featuresAr: [
          'التنبؤ المناخي لـ 14 محافظة سورية.',
          'حاسبة ELSO الهندسية للطاقة الشمسية والري.',
          'القراءة الصوتية العربية للتقارير والأسعار.',
          'نشر عرضين مجاناً شهرياً في البورصة.',
        ],
        featuresEn: [
          'Climate forecasts across 14 Syrian governorates.',
          'ELSO solar & irrigation engineering calculator.',
          'Arabic voice readout for forecasts & prices.',
          'Publish 2 free harvest listings per month.',
        ],
        icon: <Sprout className="w-5 h-5 text-emerald-700" />,
      },
      {
        id: 'pharmacy',
        titleAr: 'الصيدليات الزراعية والمشاتل',
        titleEn: 'Agri-Pharmacies & Nurseries',
        priceUsd: 15,
        cadenceAr: 'شهرياً',
        cadenceEn: 'per month',
        summaryAr:
          'واجهة موثّقة لعرض الغراس والمستلزمات الزراعية والوصول لمزارعي محافظتك.',
        summaryEn:
          'Verified storefront to showcase seedlings, supplies, and reach local growers.',
        featuresAr: [
          'شارة شريك موثق تبرز موثوقية الصيدلية أو المشتل.',
          'عرض الغراس والمستلزمات الزراعية بالصور.',
          'استقبال طلبات واستشارات المزارعين مباشرة.',
        ],
        featuresEn: [
          'Verified partner badge for your pharmacy or nursery.',
          'Display seedlings and agri-supplies with photos.',
          'Receive direct inquiries and orders from farmers.',
        ],
        icon: <Store className="w-5 h-5 text-emerald-700" />,
      },
      {
        id: 'merchant',
        titleAr: 'التجار والمشترون بالجملة',
        titleEn: 'Wholesale Merchants & Buyers',
        priceUsd: 25,
        cadenceAr: 'شهرياً',
        cadenceEn: 'per month',
        summaryAr:
          'منظومة شراء احترافية تربطك مباشرة بالمزارعين وأسعار 14 محافظة دون وسطاء.',
        summaryEn:
          'Direct wholesale sourcing portal linking you to farmers across 14 governorates.',
        featuresAr: [
          'دخول بوابة التجار المستقلة الموثّقة.',
          'نشر طلبات شراء بالجملة (مطلوب للشراء).',
          'مقارنة أسعار 14 محافظة دون وسطاء.',
        ],
        featuresEn: [
          'Dedicated verified Wholesale Merchant portal.',
          'Publish bulk buy requests (Wanted to Buy).',
          'Compare prices across 14 governorates directly.',
        ],
        popular: true,
        icon: <Briefcase className="w-5 h-5 text-amber-300" />,
      },
      {
        id: 'solar_irrigation',
        titleAr: 'شركات الطاقة الشمسية والري',
        titleEn: 'Solar & Irrigation Companies',
        priceUsd: null,
        cadenceAr: 'بدون اشتراك شهري',
        cadenceEn: 'No monthly fee',
        summaryAr:
          'استلام عملاء جادين جاهزين بدراسات هندسية دقيقة دون أي رسوم ثابتة.',
        summaryEn:
          'Qualified installation leads backed by ELSO engineering calculations.',
        featuresAr: [
          'استلام عملاء جاهزين بحسابات ELSO الهندسية.',
          'الدفع فقط بعد إتمام التعاقد (عمولة 3%).',
          'تغطية كاملة لطلبات المزارع في 14 محافظة.',
        ],
        featuresEn: [
          'Receive ready leads with ELSO engineering sizing.',
          'Pay only after closing the contract (3% commission).',
          'Nationwide lead coverage across 14 governorates.',
        ],
        icon: <Sun className="w-5 h-5 text-amber-700" />,
      },
    ],
    []
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedPkg = packages.find((p) => p.id === selectedId) ?? packages[2];

  const getPriceSummary = (pkg: PackageItem): string => {
    if (pkg.isFree) return isAr ? 'مجاناً (0 ل.س)' : 'Free (0 SYP)';
    if (pkg.priceUsd === null) {
      return isAr ? 'عمولة 3% عند التعاقد | بدون اشتراك' : '3% commission | No fee';
    }
    return isAr
      ? `${formatSyp(pkg.priceUsd)} ل.س جديدة/شهر | $${pkg.priceUsd}`
      : `${formatSyp(pkg.priceUsd)} New SYP/mo | $${pkg.priceUsd}`;
  };

  const activationMessage = isAr
    ? `مرحباً إدارة منصة الزراعة الذكية (ELSO)، أرغب بتفعيل باقة: «${selectedPkg.titleAr}» (${getPriceSummary(selectedPkg)}) — والاستفادة من عرض الانطلاقة إن كان متاحاً.`
    : `Hello ELSO Platform Admin, I would like to activate the "${selectedPkg.titleEn}" plan (${getPriceSummary(selectedPkg)}).`;

  const whatsappActivationUrl =
    (adminWhatsappPhone.trim().replace(/\D/g, '').length >= 8
      ? buildWhatsAppUrl(adminWhatsappPhone, activationMessage)
      : null) ?? `https://wa.me/?text=${encodeURIComponent(activationMessage)}`;

  const featuredAdSyp = formatSyp(FEATURED_AD_USD);
  const featuredAdMessage = isAr
    ? `مرحباً إدارة منصة الزراعة الذكية (ELSO)، أرغب بتفعيل خدمة: تمييز وتثبيت إعلان في صدارة البورصة لمدة أسبوع (${featuredAdSyp} ل.س جديدة | ${FEATURED_AD_USD}$).`
    : `Hello ELSO Admin, I want to feature/pin a listing at the top of the exchange for 1 week (${featuredAdSyp} New SYP | $${FEATURED_AD_USD}).`;
  const featuredAdWaUrl =
    (adminWhatsappPhone.trim().replace(/\D/g, '').length >= 8
      ? buildWhatsAppUrl(adminWhatsappPhone, featuredAdMessage)
      : null) ?? `https://wa.me/?text=${encodeURIComponent(featuredAdMessage)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="partner-packages-modal-title"
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[110] bg-[#052E1C]/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[92vh] flex flex-col rounded-2xl bg-[#FBF9F5] border border-emerald-500/30 shadow-2xl overflow-hidden text-[#052E1C]"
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
                {isAr ? 'باقات الشركاء والخدمات' : 'Partner Packages & Services'}
              </h2>
              <p className="text-[11px] sm:text-xs text-emerald-200/85 truncate font-mono-tabular">
                {isAr
                  ? `الأسعار بالليرة السورية الجديدة والدولار · سعر الصرف المعتمد: 1$ = ${safeRate.toLocaleString('en-US')} ل.س جديدة`
                  : `New SYP & USD pricing · Reference rate: $1 = ${safeRate.toLocaleString('en-US')} New SYP`}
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

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
          {/* Prominent Green Launch Promo Banner */}
          <div className="rounded-2xl bg-gradient-to-l from-emerald-700 via-emerald-600 to-teal-700 text-white px-4 sm:px-5 py-3.5 shadow-sm border border-emerald-400/40 flex flex-wrap items-center justify-center gap-2.5 text-center">
            <Gift className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
            <p className="text-xs sm:text-sm font-extrabold leading-snug">
              {isAr
                ? '🎁 عرض الانطلاقة: شهر تجريبي مجاني بالكامل للصيدليات والمشاتل والتجار الجدد'
                : '🎁 Launch Offer: 1 Full Free Trial Month for New Pharmacies, Nurseries & Merchants'}
            </p>
          </div>

          {/* 4 Responsive Package Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            {packages.map((pkg) => {
              const isSelected = selectedId === pkg.id;
              const isPopular = Boolean(pkg.popular);
              const features = isAr ? pkg.featuresAr : pkg.featuresEn;

              return (
                <article
                  key={pkg.id}
                  onClick={() => setSelectedId(pkg.id)}
                  className={`relative rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-all cursor-pointer border-2 ${
                    isPopular
                      ? 'bg-[#052E1C] text-white border-amber-400 shadow-lg'
                      : 'bg-white text-[#052E1C] border-[#052E1C]/12 hover:border-emerald-600/45'
                  } ${
                    isSelected
                      ? isPopular
                        ? 'ring-2 ring-amber-300/70'
                        : 'ring-2 ring-emerald-600/45 border-emerald-600'
                      : ''
                  }`}
                >
                  {isPopular && (
                    <div className="absolute -top-3 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 px-3 py-0.5 rounded-full bg-amber-400 text-[#052E1C] text-[11px] font-extrabold inline-flex items-center gap-1 shadow-sm whitespace-nowrap">
                      <Star className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
                      <span>{isAr ? 'الأكثر طلباً' : 'Most Popular'}</span>
                    </div>
                  )}

                  <div className="space-y-3.5 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isPopular
                            ? 'bg-amber-400/20 border border-amber-400/40'
                            : pkg.id === 'solar_irrigation'
                              ? 'bg-amber-50 border border-amber-200'
                              : 'bg-emerald-50 border border-emerald-200'
                        }`}
                      >
                        {pkg.icon}
                      </div>
                      {pkg.isFree && (
                        <span className="text-[11px] font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                          {isAr ? '0 ل.س' : '0 SYP'}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      <h3
                        className={`text-sm sm:text-base font-extrabold leading-snug ${
                          isPopular ? 'text-white' : 'text-[#052E1C]'
                        }`}
                      >
                        {isAr ? pkg.titleAr : pkg.titleEn}
                      </h3>

                      {pkg.isFree ? (
                        <div className="text-lg font-extrabold text-emerald-700 font-mono-tabular">
                          {isAr ? 'مجاناً · 0 ل.س' : 'Free · 0 SYP'}
                        </div>
                      ) : pkg.priceUsd === null ? (
                        <div className="space-y-0.5">
                          <div className="text-base font-extrabold text-amber-800 leading-snug">
                            {isAr ? 'عمولة 3% عند التعاقد' : '3% Commission per Deal'}
                          </div>
                          <div className="text-[11px] font-bold text-[#052E1C]/65">
                            {isAr ? 'بدون اشتراك شهري' : 'No monthly subscription'}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          <div
                            className={`text-base sm:text-lg font-extrabold font-mono-tabular leading-tight ${
                              isPopular ? 'text-amber-300' : 'text-emerald-800'
                            }`}
                          >
                            {formatSyp(pkg.priceUsd)}{' '}
                            <span className="text-xs font-bold">
                              {isAr ? 'ل.س جديدة/شهر' : 'New SYP/mo'}
                            </span>
                          </div>
                          <div
                            className={`text-xs font-extrabold font-mono-tabular ${
                              isPopular ? 'text-emerald-200' : 'text-[#052E1C]/70'
                            }`}
                          >
                            {isAr ? `أو ${pkg.priceUsd}$ شهرياً` : `or $${pkg.priceUsd} / month`}
                          </div>
                        </div>
                      )}
                    </div>

                    <p
                      className={`text-xs leading-relaxed pb-3 border-b ${
                        isPopular
                          ? 'text-white/80 border-white/15'
                          : 'text-[#052E1C]/70 border-[#052E1C]/10'
                      }`}
                    >
                      {isAr ? pkg.summaryAr : pkg.summaryEn}
                    </p>

                    <ul className="space-y-2 text-xs leading-relaxed">
                      {features.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <Check
                            className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                              isPopular ? 'text-amber-300' : 'text-emerald-700'
                            }`}
                            aria-hidden="true"
                          />
                          <span className={isPopular ? 'text-white/92' : 'text-[#052E1C]/85'}>
                            {feat}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-4 mt-auto">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(pkg.id);
                      }}
                      className={`w-full min-h-[38px] px-3 py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? isPopular
                            ? 'bg-amber-400 text-[#052E1C] hover:bg-amber-300'
                            : 'gloss-emerald text-white hover:opacity-95'
                          : isPopular
                            ? 'bg-white/10 text-white hover:bg-white/20 border border-amber-400/40'
                            : 'bg-[#F3EFE6] text-[#052E1C] hover:bg-emerald-50 border border-[#052E1C]/10'
                      }`}
                    >
                      {isSelected
                        ? isAr
                          ? 'الباقة المحددة ✓'
                          : 'Selected ✓'
                        : isAr
                          ? 'اختيار الباقة'
                          : 'Select Plan'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Extra Services + Approved Payment Channels & Shipping */}
          <div className="rounded-2xl bg-white border border-[#052E1C]/12 p-4 sm:p-5 space-y-4">
            {/* Featured Ad Add-on Box */}
            <div className="rounded-xl bg-amber-50/90 border border-amber-300/90 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-400/25 border border-amber-400/50 flex items-center justify-center shrink-0">
                  <Star className="w-4 h-4 text-amber-800 fill-amber-500" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-amber-900">
                    {isAr ? 'خدمات إضافية لرفع المبيعات' : 'Optional Visibility Add-on'}
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#052E1C] mt-0.5">
                    {isAr
                      ? `تمييز وتثبيت إعلان في صدارة البورصة لمدة أسبوع: ${featuredAdSyp} ل.س جديدة (${FEATURED_AD_USD}$)`
                      : `Featured & pinned listing at the top of the exchange (1 week): ${featuredAdSyp} New SYP ($${FEATURED_AD_USD})`}
                  </div>
                </div>
              </div>

              <a
                href={featuredAdWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'اطلب تثبيت إعلان' : 'Pin Listing'}</span>
              </a>
            </div>

            {/* Payment Channels & Shipping */}
            <div className="space-y-2.5">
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
                        ? 'متاح عبر الدفع الإلكتروني المحلي (سيريتل كاش، MTN كاش، شام كاش)، شركات الحوالات الداخلية (القدموس، الفؤاد، الهرم)، أو الدفع المباشر نقداً في اللاذقية.'
                        : 'Available via local e-payments (Syriatel Cash, MTN Cash, Sham Cash), domestic transfers (Al-Qadmous, Al-Fouad, Al-Haram), or cash in Latakia.'}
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
        </div>

        {/* Footer CTA: Direct WhatsApp + Internal Chat */}
        <div className="px-4 sm:px-6 py-4 bg-white border-t border-[#052E1C]/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[#052E1C]/75">
            {isAr ? 'الباقة المحددة حالياً: ' : 'Selected plan: '}
            <strong className="text-[#052E1C]">{isAr ? selectedPkg.titleAr : selectedPkg.titleEn}</strong>
            <span className="mx-1.5 text-[#052E1C]/35">·</span>
            <span className="font-mono-tabular font-bold text-emerald-800">
              {getPriceSummary(selectedPkg)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#052E1C]/15 bg-[#FBF9F5] hover:bg-[#F3EFE6] text-[#052E1C] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>

            <button
              type="button"
              onClick={() => onContactAdmin(isAr ? selectedPkg.titleAr : selectedPkg.titleEn)}
              className="min-h-[42px] px-4 py-2 rounded-xl gloss-emerald text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95 whitespace-nowrap"
            >
              <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isAr ? 'محادثة داخلية' : 'Internal Chat'}</span>
            </button>

            <a
              href={whatsappActivationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isAr ? 'تواصل عبر واتساب لتفعيل الباقة' : 'Activate via WhatsApp'}
              </span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
