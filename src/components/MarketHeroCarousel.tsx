import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FileBarChart2,
  Headphones,
  Loader2,
  Sparkles,
  Square,
  TrendingUp,
  Truck,
  X,
} from 'lucide-react';
import { Language } from '../types';
import { playSoftTick } from '../utils/audioAlert';
import { useGeminiAudioBriefing } from '../utils/geminiAudioBriefing';
import {
  CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG,
  DEFAULT_SORTING_WAXING_SYP_PER_KG,
} from '../utils/orderPricing';

interface MarketHeroCarouselProps {
  lang: Language;
  liveBriefingText?: string;
  onOpenReportModal: () => void;
  onOrderDirectDeal: () => void;
  onExplorePeakIndex: () => void;
}

const AUTO_ADVANCE_MS = 5000;
const SWIPE_THRESHOLD_PX = 42;

export const MarketHeroCarousel: React.FC<MarketHeroCarouselProps> = ({
  lang,
  liveBriefingText,
  onOpenReportModal,
  onOrderDirectDeal,
  onExplorePeakIndex,
}) => {
  const isAr = lang === 'ar';
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const touchDeltaX = useRef<number>(0);
  const didMountRef = useRef(false);
  const briefing = useGeminiAudioBriefing();

  const slideCount = 3;

  const goNext = () => setActiveIndex((prev) => (prev + 1) % slideCount);
  const goPrev = () => setActiveIndex((prev) => (prev - 1 + slideCount) % slideCount);

  useEffect(() => {
    if (isPaused || briefing.isLoading || briefing.isPlaying) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slideCount);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [isPaused, briefing.isLoading, briefing.isPlaying, slideCount]);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    playSoftTick();
  }, [activeIndex]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    setIsPaused(true);
    touchStartX.current = e.touches[0]?.clientX ?? null;
    touchDeltaX.current = 0;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null) return;
    const currentX = e.touches[0]?.clientX ?? touchStartX.current;
    touchDeltaX.current = currentX - touchStartX.current;
  };

  const handleTouchEnd = () => {
    const delta = touchDeltaX.current;
    if (Math.abs(delta) >= SWIPE_THRESHOLD_PX) {
      // Intuitive direction: in RTL, dragging right reveals next slide; dragging left reveals prev
      if (isAr) {
        if (delta > 0) goNext();
        else goPrev();
      } else {
        if (delta < 0) goNext();
        else goPrev();
      }
    }
    touchStartX.current = null;
    touchDeltaX.current = 0;
    setIsPaused(false);
  };

  const slides = [
    {
      id: 'b2b_report',
      badgeAr: 'التقارير التنبؤية B2B',
      badgeEn: 'B2B Predictive Reports',
      titleAr: 'تقرير ELSO التنبؤي لموسم الحمضيات (كانون الثاني – آذار 2027)',
      titleEn: 'ELSO Predictive Citrus Season Report (Jan – Mar 2027)',
      descAr:
        'تحليل ميداني لتوقعات أسعار أبو صرة واليافاوي والفلنسيا، هوامش الفرز والتشميع، وخارطة الطلب والشحن بين المحافظات السورية لدعم قرارات الشراء المبكر.',
      descEn:
        'Field-grounded forecasts for Abu Surra, Jaffa & Valencia prices, sorting costs, and inter-governorate wholesale demand.',
      ctaAr: 'معاينة وطلب التقرير الكامل',
      ctaEn: 'Preview & Order Full Report',
      onClick: onOpenReportModal,
      icon: FileBarChart2,
      bgClass: 'bg-gradient-to-br from-[#052E1C] via-[#0A3A25] to-[#0D4A2F]',
      accentBadgeClass: 'bg-amber-400/20 text-amber-200 border-amber-300/40',
      ctaClass: 'bg-amber-400 hover:bg-amber-300 text-[#052E1C]',
      visualTitleAr: 'توقعات Q1 2027',
      visualLines: [
        { kAr: 'كانون 2', vAr: 'أبو صرة', tone: 'text-amber-300' },
        { kAr: 'شباط', vAr: 'يافاوي', tone: 'text-emerald-300' },
        { kAr: 'آذار', vAr: 'فلنسيا', tone: 'text-sky-300' },
      ],
    },
    {
      id: 'direct_supply',
      badgeAr: 'التوريد المباشر من مراكز الفرز',
      badgeEn: 'Direct Sorting Center Supply',
      titleAr: 'اشترِ مباشرة من مراكز فرز اللاذقية (البصة والبهلولية) إلى دمشق والمحافظات',
      titleEn: 'Buy Directly from Latakia Sorting Centers (Al-Bassa & Al-Bahluliyah)',
      descAr:
        'ربط تجاري مباشر بدون حلقات وساطة تقليدية، مع فرز وتوضيب موثق وتنسيق النقل عبر شركات شحن معتمدة إلى مستودعاتكم في جميع المحافظات.',
      descEn:
        'Direct farm-to-warehouse sourcing with verified sorting, packing, and coordinated freight across all governorates.',
      ctaAr: 'اطلب صفقة الآن',
      ctaEn: 'Order a Deal Now',
      onClick: onOrderDirectDeal,
      icon: Truck,
      bgClass: 'bg-gradient-to-br from-[#042316] via-[#063A26] to-[#065F46]',
      accentBadgeClass: 'bg-emerald-400/20 text-emerald-100 border-emerald-300/40',
      ctaClass: 'bg-emerald-400 hover:bg-emerald-300 text-[#052E1C]',
      visualTitleAr: 'مسار التوريد الموثق',
      visualLines: [
        { kAr: 'المصدر', vAr: 'البصة / البهلولية', tone: 'text-emerald-200' },
        { kAr: 'العبوات', vAr: '5 · 9 · 12 كغ', tone: 'text-white' },
        { kAr: 'الوجهة', vAr: 'دمشق والمحافظات', tone: 'text-amber-300' },
      ],
    },
    {
      id: 'peak_index',
      badgeAr: 'مؤشر الذروة الحالي',
      badgeEn: 'Current Peak Index',
      titleAr: `ذروة برتقال أبو صرة أكسترا — ${CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG} ل.س/كغ شاملة التشميع والتوضيب`,
      titleEn: `Abu Surra Extra Peak — ${CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG} New SYP/kg incl. Waxing & Packing`,
      descAr: `السعر الاسترشادي الحي لموسم كانون الأول – كانون الثاني في ريف اللاذقية (يتضمن كلفة الفرز والتشميع ${DEFAULT_SORTING_WAXING_SYP_PER_KG} ل.س/كغ).`,
      descEn: `Live benchmark price for Dec–Jan peak harvest in Latakia countryside (includes ${DEFAULT_SORTING_WAXING_SYP_PER_KG} SYP/kg sorting & waxing).`,
      ctaAr: 'اطلب من موسم الذروة',
      ctaEn: 'Order Peak Harvest',
      onClick: onExplorePeakIndex,
      icon: TrendingUp,
      bgClass: 'bg-gradient-to-br from-[#072B1C] via-[#123D24] to-[#3B2E08]',
      accentBadgeClass: 'bg-amber-300/25 text-amber-100 border-amber-300/45',
      ctaClass: 'bg-white hover:bg-[#F3EFE6] text-[#052E1C]',
      visualTitleAr: 'مؤشر السعر الحي',
      visualLines: [
        { kAr: 'السعر الاسترشادي', vAr: `${CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG} ل.س/كغ`, tone: 'text-amber-300' },
        { kAr: 'الفرز والتشميع', vAr: `${DEFAULT_SORTING_WAXING_SYP_PER_KG} ل.س/كغ`, tone: 'text-emerald-300' },
        { kAr: 'الحالة', vAr: 'ذروة حالية', tone: 'text-white' },
      ],
    },
  ];

  const activeSlide = slides[activeIndex];
  const SlideIcon = activeSlide.icon;
  const CtaArrow = isAr ? ArrowLeft : ArrowRight;

  const FULL_BULLETIN_KEY = `carousel-full-3-${lang}`;
  const activeSlideAudioKey = `slide-${lang}-${activeSlide.id}`;
  const isCurrentSlideLoading =
    briefing.isLoading && briefing.activeKey === activeSlideAudioKey;
  const isCurrentSlidePlaying =
    briefing.isPlaying && briefing.activeKey === activeSlideAudioKey;
  const isFullBulletinLoading =
    briefing.isLoading && briefing.activeKey === FULL_BULLETIN_KEY;
  const isFullBulletinPlaying =
    briefing.isPlaying && briefing.activeKey === FULL_BULLETIN_KEY;

  const buildSlideSpokenText = (slide: (typeof slides)[number]) =>
    isAr ? `${slide.titleAr}. ${slide.descAr}` : `${slide.titleEn}. ${slide.descEn}`;

  const handleListenCurrentSlide = () => {
    if (isCurrentSlidePlaying || isCurrentSlideLoading) {
      briefing.stopBriefing();
      return;
    }
    void briefing.playBriefing(buildSlideSpokenText(activeSlide), activeSlideAudioKey, lang);
  };

  const handleListenFullBulletin = () => {
    if (isFullBulletinPlaying || isFullBulletinLoading) {
      briefing.stopBriefing();
      return;
    }
    const sequence = slides.map((slide, idx) => ({
      text: buildSlideSpokenText(slide),
      lang,
      cacheKey: `slide-${lang}-${slide.id}`,
      onStart: () => setActiveIndex(idx),
    }));
    void briefing.playBriefingSequence(sequence, FULL_BULLETIN_KEY, lang);
  };

  return (
    <div
      className="relative rounded-2xl overflow-hidden shadow-lg border border-[#052E1C]/20 select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      role="region"
      aria-roledescription="carousel"
      aria-label={isAr ? 'شريط العروض الرئيسية للسوق' : 'Market Featured Highlights Carousel'}
    >
      {/* Active Slide Card */}
      <div
        className={`${activeSlide.bgClass} text-white px-5 pt-6 pb-14 sm:px-8 sm:pt-8 sm:pb-14 lg:px-10 lg:pt-9 lg:pb-14 transition-all duration-500 relative min-h-[250px] sm:min-h-[268px] flex items-center`}
      >
        {/* Subtle decorative glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -left-20 w-72 h-72 rounded-full bg-emerald-400/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-12 w-72 h-72 rounded-full bg-amber-400/15 blur-3xl"
        />

        <div className="relative z-10 w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Text & CTA Column */}
          <div className="lg:col-span-8 space-y-3">
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-extrabold ${activeSlide.accentBadgeClass}`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? activeSlide.badgeAr : activeSlide.badgeEn}</span>
            </div>

            <h2 className="text-xl sm:text-2xl lg:text-[28px] font-extrabold leading-snug text-balance text-white">
              {isAr ? activeSlide.titleAr : activeSlide.titleEn}
            </h2>

            <p className="text-xs sm:text-sm text-white/85 leading-relaxed max-w-2xl">
              {isAr ? activeSlide.descAr : activeSlide.descEn}
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={activeSlide.onClick}
                className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm transition-colors ${activeSlide.ctaClass}`}
              >
                <SlideIcon className="w-4 h-4 shrink-0" />
                <span>{isAr ? activeSlide.ctaAr : activeSlide.ctaEn}</span>
                <CtaArrow className="w-4 h-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={handleListenCurrentSlide}
                className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                  isCurrentSlidePlaying
                    ? 'bg-white/25 border-white/80 text-white hover:bg-white/30'
                    : 'bg-white/10 hover:bg-white/20 border-white/40 text-white'
                }`}
              >
                {isCurrentSlideLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : isCurrentSlidePlaying ? (
                  <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                ) : (
                  <Headphones className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {isCurrentSlideLoading
                    ? isAr ? 'جاري التحضير...' : 'Preparing...'
                    : isCurrentSlidePlaying
                      ? isAr ? 'إيقاف' : 'Stop'
                      : isAr ? 'استمع' : 'Listen'}
                </span>
              </button>
            </div>

            {briefing.errorMsg && (
              <div className="mt-2 max-w-xl rounded-xl bg-red-950/75 border border-red-400/50 px-3 py-2 text-[11px] font-bold text-red-100 flex items-start justify-between gap-2">
                <span>{briefing.errorMsg}</span>
                <button
                  type="button"
                  onClick={briefing.clearError}
                  aria-label={isAr ? 'إخفاء التنبيه' : 'Dismiss error'}
                  className="p-0.5 rounded hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Compact Key Metrics Card (Desktop/Tablet) */}
          <div className="hidden lg:block lg:col-span-4">
            <div className="rounded-2xl bg-black/25 backdrop-blur-xs border border-white/15 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-emerald-200 border-b border-white/10 pb-2">
                <span>{activeSlide.visualTitleAr}</span>
                <SlideIcon className="w-4 h-4 text-amber-300" />
              </div>
              {activeSlide.visualLines.map((row) => (
                <div
                  key={row.kAr}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-white/70 font-bold">{row.kAr}</span>
                  <span className={`font-extrabold font-mono-tabular ${row.tone}`}>
                    {row.vAr}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Desktop Previous / Next Arrows */}
        <button
          type="button"
          onClick={isAr ? goNext : goPrev}
          aria-label={isAr ? 'الشريحة التالية' : 'Previous slide'}
          className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/30 hover:bg-black/50 border border-white/20 items-center justify-center text-white cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={isAr ? goPrev : goNext}
          aria-label={isAr ? 'الشريحة السابقة' : 'Next slide'}
          className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/30 hover:bg-black/50 border border-white/20 items-center justify-center text-white cursor-pointer transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {/* Bottom Indicator Dots & Full Bulletin Trigger */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center gap-3 w-full px-4">
          <div className="flex items-center gap-2">
            {slides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={
                  isAr
                    ? `الانتقال إلى الشريحة ${idx + 1}: ${slide.badgeAr}`
                    : `Go to slide ${idx + 1}: ${slide.badgeEn}`
                }
                aria-current={idx === activeIndex ? 'true' : undefined}
                className={`h-2 rounded-full cursor-pointer transition-all duration-300 ${
                  idx === activeIndex
                    ? 'w-7 bg-amber-400 shadow-xs'
                    : 'w-2 bg-white/45 hover:bg-white/75'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleListenFullBulletin}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer border transition-colors whitespace-nowrap ${
              isFullBulletinPlaying || isFullBulletinLoading
                ? 'bg-amber-400/25 border-amber-300/70 text-amber-100 hover:bg-amber-400/35'
                : 'bg-white/10 hover:bg-white/20 border-white/30 text-white/90'
            }`}
          >
            {isFullBulletinLoading ? (
              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
            ) : isFullBulletinPlaying ? (
              <Square className="w-2.5 h-2.5 fill-current shrink-0" />
            ) : (
              <Headphones className="w-3 h-3 shrink-0" />
            )}
            <span>
              {isFullBulletinLoading
                ? isAr ? 'جاري التحضير...' : 'Preparing...'
                : isFullBulletinPlaying
                  ? isAr ? 'إيقاف النشرة' : 'Stop Bulletin'
                  : isAr ? 'قراءة النشرة الكاملة (3)' : 'Read Full Bulletin (3)'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
