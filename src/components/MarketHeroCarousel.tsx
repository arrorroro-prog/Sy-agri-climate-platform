import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Headphones,
  Loader2,
  Plus,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { Language } from '../types';
import { playSoftTick } from '../utils/audioAlert';
import {
  MARKET_FEMALE_VOICES,
  useGeminiAudioBriefing,
} from '../utils/geminiAudioBriefing';
import {
  CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG,
  DEFAULT_SORTING_WAXING_SYP_PER_KG,
} from '../utils/orderPricing';

export interface MarketGuidePriceSummary {
  pricePerKg: number;
  cropLabelAr: string;
  cropLabelEn: string;
  govLabelAr: string;
  govLabelEn: string;
  updatedDate: string | null;
}

interface MarketHeroCarouselProps {
  lang: Language;
  liveBriefingText?: string;
  guidePriceSummary?: MarketGuidePriceSummary;
  onQuickAddQuantity: () => void;
  onOpenReportModal: () => void;
  onOrderDirectDeal: () => void;
  onExplorePeakIndex: () => void;
}

const AUTO_ADVANCE_MS = 5500;
const SWIPE_THRESHOLD_PX = 42;

export const MarketHeroCarousel: React.FC<MarketHeroCarouselProps> = ({
  lang,
  guidePriceSummary,
  onQuickAddQuantity,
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
  const femaleVoice = MARKET_FEMALE_VOICES[lang];

  const liveGuidePrice =
    guidePriceSummary && guidePriceSummary.pricePerKg > 0
      ? Math.round(guidePriceSummary.pricePerKg)
      : CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG;
  const guideCropAr = guidePriceSummary?.cropLabelAr || 'برتقال أبو صرة أكسترا';
  const guideCropEn = guidePriceSummary?.cropLabelEn || 'Abu Surra Extra Oranges';
  const guideGovAr = guidePriceSummary?.govLabelAr || 'اللاذقية';
  const guideGovEn = guidePriceSummary?.govLabelEn || 'Latakia';
  const guideDate = guidePriceSummary?.updatedDate || null;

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

  const guideLineSpeechAr = guideDate
    ? `السعر الإرشادي الحالي لمحصول ${guideCropAr} في محافظة ${guideGovAr} هو ${liveGuidePrice} ليرة سورية جديدة للكيلوغرام، آخر تحديث بتاريخ ${guideDate}.`
    : `السعر الإرشادي الحالي لمحصول ${guideCropAr} في محافظة ${guideGovAr} هو ${liveGuidePrice} ليرة سورية جديدة للكيلوغرام.`;

  const guideLineSpeechEn = guideDate
    ? `The current benchmark price for ${guideCropEn} in ${guideGovEn} is ${liveGuidePrice} new Syrian pounds per kilogram, last updated ${guideDate}.`
    : `The current benchmark price for ${guideCropEn} in ${guideGovEn} is ${liveGuidePrice} new Syrian pounds per kilogram.`;

  const slides = [
    {
      id: 'peak_index',
      badgeAr: 'موسم الذروة الحالي · الحمضيات',
      badgeEn: 'Current Peak Season · Citrus',
      titleAr: `ذروة ${guideCropAr} — ${liveGuidePrice} ل.س/كغ شاملة الفرز والتشميع`,
      titleEn: `${guideCropEn} Peak — ${liveGuidePrice} New SYP/kg incl. Sorting & Waxing`,
      spokenExtraAr: `يتضمن كلفة الفرز والتشميع ${DEFAULT_SORTING_WAXING_SYP_PER_KG} ليرة للكيلوغرام. ${guideLineSpeechAr}`,
      spokenExtraEn: `Includes ${DEFAULT_SORTING_WAXING_SYP_PER_KG} SYP per kg for sorting and waxing. ${guideLineSpeechEn}`,
      secondaryCtaAr: 'اطلب من موسم الذروة',
      secondaryCtaEn: 'Order Peak Harvest',
      onSecondaryClick: onExplorePeakIndex,
      bgClass: 'bg-gradient-to-br from-[#052E1C] via-[#0A3A25] to-[#0D4A2F]',
      accentBadgeClass: 'bg-amber-400/20 text-amber-200 border-amber-300/40',
    },
    {
      id: 'direct_supply',
      badgeAr: 'التوريد المباشر من مراكز الفرز',
      badgeEn: 'Direct Sorting Center Supply',
      titleAr: 'ربط مباشر من مراكز فرز اللاذقية إلى دمشق والمحافظات',
      titleEn: 'Direct Supply from Latakia Sorting Centers to Damascus & All Governorates',
      spokenExtraAr: `توريد مباشر موثق بدون وسطاء مع فرز وتوضيب وتنسيق النقل. ${guideLineSpeechAr}`,
      spokenExtraEn: `Verified direct farm-to-warehouse sourcing with sorting and freight coordination. ${guideLineSpeechEn}`,
      secondaryCtaAr: 'اطلب صفقة الآن',
      secondaryCtaEn: 'Order a Deal Now',
      onSecondaryClick: onOrderDirectDeal,
      bgClass: 'bg-gradient-to-br from-[#042316] via-[#063A26] to-[#065F46]',
      accentBadgeClass: 'bg-emerald-400/20 text-emerald-100 border-emerald-300/40',
    },
    {
      id: 'b2b_report',
      badgeAr: 'التقارير التنبؤية B2B',
      badgeEn: 'B2B Predictive Reports',
      titleAr: 'تقرير ELSO التنبؤي لموسم الحمضيات (كانون الثاني – آذار 2027)',
      titleEn: 'ELSO Predictive Citrus Season Report (Jan – Mar 2027)',
      spokenExtraAr: `تحليل ميداني لتوقعات أسعار أبو صرة واليافاوي والفلنسيا وخارطة الشحن. ${guideLineSpeechAr}`,
      spokenExtraEn: `Field forecasts for Abu Surra, Jaffa and Valencia pricing and shipping routes. ${guideLineSpeechEn}`,
      secondaryCtaAr: 'معاينة التقرير الكامل',
      secondaryCtaEn: 'Preview Full Report',
      onSecondaryClick: onOpenReportModal,
      bgClass: 'bg-gradient-to-br from-[#072B1C] via-[#123D24] to-[#2F2A0A]',
      accentBadgeClass: 'bg-amber-300/25 text-amber-100 border-amber-300/45',
    },
  ];

  const activeSlide = slides[activeIndex];
  const FULL_BULLETIN_KEY = `carousel-full-3-${lang}`;
  const activeSlideAudioKey = `slide-${lang}-${activeSlide.id}-${liveGuidePrice}`;
  const isCurrentSlideLoading =
    briefing.isLoading && briefing.activeKey === activeSlideAudioKey;
  const isCurrentSlidePlaying =
    briefing.isPlaying && briefing.activeKey === activeSlideAudioKey;
  const isFullBulletinLoading =
    briefing.isLoading && briefing.activeKey === FULL_BULLETIN_KEY;
  const isFullBulletinPlaying =
    briefing.isPlaying && briefing.activeKey === FULL_BULLETIN_KEY;

  const buildSlideSpokenText = (slide: (typeof slides)[number]) =>
    isAr
      ? `${slide.badgeAr}. ${slide.titleAr}. ${slide.spokenExtraAr}`
      : `${slide.badgeEn}. ${slide.titleEn}. ${slide.spokenExtraEn}`;

  const handleListenCurrentSlide = () => {
    if (isCurrentSlidePlaying || isCurrentSlideLoading) {
      briefing.stopBriefing();
      return;
    }
    void briefing.playBriefing(
      buildSlideSpokenText(activeSlide),
      activeSlideAudioKey,
      lang,
      femaleVoice
    );
  };

  const handleListenFullBulletin = () => {
    if (isFullBulletinPlaying || isFullBulletinLoading) {
      briefing.stopBriefing();
      return;
    }
    const sequence = slides.map((slide, idx) => ({
      text: buildSlideSpokenText(slide),
      lang,
      cacheKey: `slide-${lang}-${slide.id}-${liveGuidePrice}`,
      onStart: () => setActiveIndex(idx),
    }));
    void briefing.playBriefingSequence(
      sequence,
      FULL_BULLETIN_KEY,
      lang,
      femaleVoice
    );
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
      aria-label={isAr ? 'بطاقة الإذاعة وشريط السوق العلوي' : 'Market Radio & Highlights Carousel'}
    >
      {/* Calm Vertical Slide Card */}
      <div
        className={`${activeSlide.bgClass} text-white px-5 pt-7 pb-14 sm:px-10 sm:pt-8 sm:pb-14 transition-all duration-500 relative min-h-[250px] flex flex-col items-center justify-center text-center`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -left-20 w-72 h-72 rounded-full bg-emerald-400/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-12 w-72 h-72 rounded-full bg-amber-400/12 blur-3xl"
        />

        <div className="relative z-10 max-w-3xl mx-auto w-full flex flex-col items-center gap-3.5">
          {/* 1) Top: Peak Season Badge & Calm Title */}
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-extrabold ${activeSlide.accentBadgeClass}`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? activeSlide.badgeAr : activeSlide.badgeEn}</span>
          </div>

          <h2 className="text-xl sm:text-2xl lg:text-[27px] font-extrabold leading-snug text-balance text-white">
            {isAr ? activeSlide.titleAr : activeSlide.titleEn}
          </h2>

          {/* 2) Middle: Quick Quantity Entry Button (+ أدخل كميتك المتوفرة بالطن) & Sleek Listen Button */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onQuickAddQuantity}
              className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>
                {isAr
                  ? 'أدخل كميتك المتوفرة بالطن'
                  : 'Enter Available Quantity (Tons)'}
              </span>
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

            <button
              type="button"
              onClick={activeSlide.onSecondaryClick}
              className="px-3.5 py-2.5 rounded-xl text-xs font-bold text-emerald-100 hover:text-white underline underline-offset-4 cursor-pointer transition-colors"
            >
              {isAr ? activeSlide.secondaryCtaAr : activeSlide.secondaryCtaEn}
            </button>
          </div>

          {/* 3) Bottom: Sleek Guide Price & Update Date pulled automatically from table below */}
          <div className="mt-1 inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 px-4 py-1.5 rounded-full bg-black/25 border border-white/15 text-[11px] sm:text-xs font-semibold text-white/90">
            <span className="text-emerald-200 font-bold">
              {isAr ? 'السعر الإرشادي:' : 'Benchmark:'}
            </span>
            <span className="font-extrabold font-mono-tabular text-amber-300">
              {liveGuidePrice.toLocaleString('en-US')} {isAr ? 'ل.س/كغ' : 'SYP/kg'}
            </span>
            <span className="opacity-45">·</span>
            <span>
              {isAr ? `${guideCropAr} (${guideGovAr})` : `${guideCropEn} (${guideGovEn})`}
            </span>
            <span className="opacity-45">·</span>
            <span className="text-white/75 font-mono-tabular">
              {guideDate
                ? isAr
                  ? `آخر تحديث: ${guideDate}`
                  : `Updated: ${guideDate}`
                : isAr
                  ? 'السعر المرجعي المعتمد'
                  : 'Verified benchmark'}
            </span>
          </div>

          {briefing.errorMsg && (
            <div className="mt-1 max-w-xl rounded-xl bg-red-950/75 border border-red-400/50 px-3 py-2 text-[11px] font-bold text-red-100 flex items-start justify-between gap-2">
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
