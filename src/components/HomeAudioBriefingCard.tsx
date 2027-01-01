import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Droplets,
  Headphones,
  Loader2,
  MapPin,
  Moon,
  Snowflake,
  Square,
  Sun,
  Wind,
  X,
} from 'lucide-react';
import {
  DailyClimatePoint,
  GovernorateInfo,
  Language,
  PredictiveRecommendation,
} from '../types';
import {
  DaytimeBriefingKind,
  NighttimeBriefingKind,
  buildGovernorateClimateBriefing,
} from '../utils/climateBriefingBuilder';
import { useGeminiAudioBriefing } from '../utils/geminiAudioBriefing';
import { RadioSoundwaveBars } from './RadioSoundwaveBars';

interface HomeAudioBriefingCardProps {
  lang: Language;
  selectedGov: GovernorateInfo;
  forecast: DailyClimatePoint[];
  forecastSource: 'live' | 'model';
  forecastLoading: boolean;
  recommendation: PredictiveRecommendation;
  onOpenMarket: () => void;
}

const DAYTIME_STYLE: Record<
  DaytimeBriefingKind,
  {
    badgeClass: string;
    iconBgClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  rain: {
    badgeClass: 'bg-blue-400/20 text-blue-100 border-blue-300/45',
    iconBgClass: 'bg-blue-400/20 text-blue-200 border-blue-300/35',
    Icon: CloudRain,
  },
  wind: {
    badgeClass: 'bg-amber-400/20 text-amber-100 border-amber-300/45',
    iconBgClass: 'bg-amber-400/20 text-amber-200 border-amber-300/35',
    Icon: Wind,
  },
  humidity: {
    badgeClass: 'bg-teal-400/20 text-teal-100 border-teal-300/45',
    iconBgClass: 'bg-teal-400/20 text-teal-200 border-teal-300/35',
    Icon: Droplets,
  },
  stable: {
    badgeClass: 'bg-emerald-400/20 text-emerald-100 border-emerald-300/45',
    iconBgClass: 'bg-emerald-400/20 text-emerald-200 border-emerald-300/35',
    Icon: Sun,
  },
};

const NIGHTTIME_STYLE: Record<
  NighttimeBriefingKind,
  {
    badgeClass: string;
    iconBgClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  frost_critical: {
    badgeClass: 'bg-red-400/25 text-red-100 border-red-300/55',
    iconBgClass: 'bg-red-400/20 text-red-200 border-red-300/45',
    Icon: Snowflake,
  },
  frost_risk: {
    badgeClass: 'bg-sky-400/25 text-sky-100 border-sky-300/50',
    iconBgClass: 'bg-sky-400/20 text-sky-200 border-sky-300/40',
    Icon: Snowflake,
  },
  cool: {
    badgeClass: 'bg-indigo-400/20 text-indigo-100 border-indigo-300/45',
    iconBgClass: 'bg-indigo-400/20 text-indigo-200 border-indigo-300/35',
    Icon: Moon,
  },
  safe: {
    badgeClass: 'bg-emerald-400/20 text-emerald-100 border-emerald-300/45',
    iconBgClass: 'bg-emerald-400/20 text-emerald-200 border-emerald-300/35',
    Icon: Moon,
  },
};

export const HomeAudioBriefingCard: React.FC<HomeAudioBriefingCardProps> = ({
  lang,
  selectedGov,
  forecast,
  forecastSource,
  forecastLoading,
  recommendation,
  onOpenMarket,
}) => {
  const isAr = lang === 'ar';
  const briefing = useGeminiAudioBriefing();
  const audioKey = `home-climate-briefing-${lang}-${selectedGov.id}`;
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    if (
      briefing.activeKey &&
      briefing.activeKey.startsWith('home-climate-briefing-') &&
      briefing.activeKey !== audioKey
    ) {
      briefing.stopBriefing();
    }
  }, [audioKey, briefing.activeKey, briefing.stopBriefing]);

  // Reset to Daytime slide when switching governorates
  useEffect(() => {
    setActiveSlide(0);
  }, [selectedGov.id]);

  const data = useMemo(
    () => buildGovernorateClimateBriefing(selectedGov, forecast, recommendation),
    [selectedGov, forecast, recommendation]
  );

  const isLoadingThis = briefing.isLoading && briefing.activeKey === audioKey;
  const isPlayingThis = briefing.isPlaying && briefing.activeKey === audioKey;

  // Auto-advance between the 2 complementary slides (Daytime <-> Overnight) when idle
  useEffect(() => {
    if (isHovered || isPlayingThis || isLoadingThis) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev === 0 ? 1 : 0));
    }, 5500);
    return () => window.clearInterval(timer);
  }, [isHovered, isPlayingThis, isLoadingThis]);

  // While the connected broadcast plays, start on Daytime then transition smoothly to Overnight
  useEffect(() => {
    if (!isPlayingThis) return;
    setActiveSlide(0);
    const switchTimer = window.setTimeout(() => {
      setActiveSlide(1);
    }, 10500);
    return () => window.clearTimeout(switchTimer);
  }, [isPlayingThis]);

  const activeSegment = activeSlide === 0 ? data.daytime : data.nighttime;
  const activeStyle =
    activeSlide === 0
      ? DAYTIME_STYLE[data.daytime.kind]
      : NIGHTTIME_STYLE[data.nighttime.kind];
  const SlideIcon = activeStyle.Icon;

  const handleTogglePlay = () => {
    if (isPlayingThis || isLoadingThis) {
      briefing.stopBriefing();
      return;
    }
    setActiveSlide(0);
    const script = isAr ? data.spokenTextAr : data.spokenTextEn;
    void briefing.playBriefing(script, audioKey, lang);
  };

  const slidesMeta = [
    {
      idx: 0 as const,
      labelAr: '1. النهار والأمطار',
      labelEn: '1. Daytime & Rain',
      isAlert: data.daytime.isAlert,
    },
    {
      idx: 1 as const,
      labelAr: '2. الليل والصقيع',
      labelEn: '2. Night & Frost',
      isAlert: data.nighttime.isAlert,
    },
  ];

  return (
    <section
      aria-label={isAr ? 'الموجز الصوتي' : 'Audio Briefing'}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="rounded-2xl bg-gradient-to-br from-[#052E1C] via-[#0A3A25] to-[#0D4A2F] border border-[#052E1C]/20 p-4 sm:p-5 text-white shadow-sm relative overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -left-16 w-52 h-52 rounded-full bg-amber-400/10 blur-3xl"
      />

      <div className="relative z-10 flex flex-col gap-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Left / Main Rotating Slide Area */}
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 transition-colors duration-300 ${activeStyle.iconBgClass}`}
            >
              <SlideIcon className="w-5 h-5" />
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold text-white">
                  {isAr ? 'الموجز الصوتي' : 'Audio Briefing'}
                </h2>

                {isPlayingThis && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/60 text-[11px] font-extrabold text-amber-200">
                    <RadioSoundwaveBars bars={4} size="xs" tone="amber" />
                    <span>{isAr ? 'بث حي' : 'ON AIR'}</span>
                  </span>
                )}

                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 border border-white/20 text-[11px] font-bold text-white/90">
                  <MapPin className="w-3 h-3 text-amber-300 shrink-0" />
                  <span>{isAr ? selectedGov.nameAr : selectedGov.nameEn}</span>
                </span>

                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-extrabold transition-colors duration-300 ${activeStyle.badgeClass}`}
                >
                  <span>{isAr ? activeSegment.periodLabelAr : activeSegment.periodLabelEn}</span>
                  <span className="opacity-60">·</span>
                  <span>{isAr ? activeSegment.badgeAr : activeSegment.badgeEn}</span>
                </span>

                <span className="text-[11px] font-bold text-amber-200 font-mono-tabular">
                  {isAr ? activeSegment.keyMetricAr : activeSegment.keyMetricEn}
                </span>

                {forecastSource === 'live' && (
                  <span className="text-[10px] font-bold text-emerald-200/80 font-mono-tabular">
                    Open-Meteo
                  </span>
                )}
              </div>

              <p
                key={`${selectedGov.id}-${activeSlide}`}
                className="text-xs sm:text-[13px] text-white/90 leading-relaxed min-h-[2.6em]"
              >
                {forecastLoading && forecast.length === 0
                  ? isAr
                    ? 'جاري تحديث بيانات الطقس الحية من Open-Meteo...'
                    : 'Loading live Open-Meteo forecast...'
                  : isAr
                    ? activeSegment.adviceAr
                    : activeSegment.adviceEn}
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
            <button
              type="button"
              disabled={forecastLoading && forecast.length === 0}
              onClick={handleTogglePlay}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs whitespace-nowrap disabled:opacity-60 ${
                isPlayingThis
                  ? 'bg-amber-300 hover:bg-amber-200 text-[#052E1C]'
                  : 'bg-amber-400 hover:bg-amber-300 text-[#052E1C]'
              }`}
            >
              {isLoadingThis ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : isPlayingThis ? (
                <>
                  <RadioSoundwaveBars bars={4} size="sm" tone="dark" />
                  <Square className="w-3 h-3 fill-current shrink-0" />
                </>
              ) : (
                <Headphones className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isLoadingThis
                  ? isAr
                    ? 'جاري التحضير...'
                    : 'Preparing...'
                  : isPlayingThis
                    ? isAr
                      ? 'إيقاف'
                      : 'Stop'
                    : isAr
                      ? 'استمع للموجز'
                      : 'Listen'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenMarket}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/30 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
            >
              <span>{isAr ? 'السوق' : 'Market'}</span>
              {isAr ? (
                <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
          </div>
        </div>

        {/* Sequential Dual-Result Controls (Daytime <-> Overnight) */}
        <div className="pt-2.5 border-t border-white/12 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {slidesMeta.map((s) => {
              const isSelected = activeSlide === s.idx;
              return (
                <button
                  key={s.idx}
                  type="button"
                  onClick={() => setActiveSlide(s.idx)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                    isSelected
                      ? 'bg-amber-400/20 border-amber-300/60 text-amber-100'
                      : 'bg-white/5 border-white/15 text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      s.isAlert
                        ? s.idx === 1
                          ? 'bg-sky-300'
                          : 'bg-amber-300'
                        : 'bg-emerald-300'
                    }`}
                  />
                  <span>{isAr ? s.labelAr : s.labelEn}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold text-white/60">
              {isAr ? 'تحديث متكامل (نهار · ليل)' : 'Dual report (Day · Night)'}
            </span>
            <div className="flex items-center gap-1.5" role="tablist" aria-label={isAr ? 'شرائح التقرير المناخي' : 'Climate briefing slides'}>
              {([0, 1] as const).map((idx) => (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={activeSlide === idx}
                  aria-label={
                    idx === 0
                      ? isAr
                        ? 'شريحة الجو العام والنهار'
                        : 'Daytime & general slide'
                      : isAr
                        ? 'شريحة انخفاض الحرارة ليلاً'
                        : 'Overnight & frost slide'
                  }
                  onClick={() => setActiveSlide(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    activeSlide === idx
                      ? 'w-5 bg-amber-400'
                      : 'w-2 bg-white/30 hover:bg-white/55'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {briefing.errorMsg && briefing.activeKey === null && (
        <div className="relative z-10 mt-3 rounded-xl bg-red-950/75 border border-red-400/50 px-3 py-2 text-[11px] font-bold text-red-100 flex items-start justify-between gap-2">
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
    </section>
  );
};
