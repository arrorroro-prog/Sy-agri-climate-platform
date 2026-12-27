import React, { useEffect, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Droplets,
  Headphones,
  Loader2,
  MapPin,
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
  ClimateBriefingPriority,
  buildGovernorateClimateBriefing,
} from '../utils/climateBriefingBuilder';
import { useGeminiAudioBriefing } from '../utils/geminiAudioBriefing';

interface HomeAudioBriefingCardProps {
  lang: Language;
  selectedGov: GovernorateInfo;
  forecast: DailyClimatePoint[];
  forecastSource: 'live' | 'model';
  forecastLoading: boolean;
  recommendation: PredictiveRecommendation;
  onOpenMarket: () => void;
}

const PRIORITY_STYLE: Record<
  ClimateBriefingPriority,
  {
    badgeClass: string;
    iconBgClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  frost: {
    badgeClass: 'bg-sky-400/20 text-sky-100 border-sky-300/45',
    iconBgClass: 'bg-sky-400/20 text-sky-200 border-sky-300/35',
    Icon: Snowflake,
  },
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
  const audioKey = `home-climate-briefing-${selectedGov.id}`;

  useEffect(() => {
    if (
      briefing.activeKey &&
      briefing.activeKey.startsWith('home-climate-briefing-') &&
      briefing.activeKey !== audioKey
    ) {
      briefing.stopBriefing();
    }
  }, [audioKey, briefing.activeKey, briefing.stopBriefing]);

  const data = useMemo(
    () => buildGovernorateClimateBriefing(selectedGov, forecast, recommendation),
    [selectedGov, forecast, recommendation]
  );

  const style = PRIORITY_STYLE[data.priority];
  const AlertIcon = style.Icon;
  const isLoadingThis = briefing.isLoading && briefing.activeKey === audioKey;
  const isPlayingThis = briefing.isPlaying && briefing.activeKey === audioKey;

  const handleTogglePlay = () => {
    if (isPlayingThis || isLoadingThis) {
      briefing.stopBriefing();
      return;
    }
    void briefing.playBriefing(data.spokenTextAr, audioKey);
  };

  return (
    <section
      aria-label={isAr ? 'الموجز الصوتي' : 'Audio Briefing'}
      className="rounded-2xl bg-gradient-to-br from-[#052E1C] via-[#0A3A25] to-[#0D4A2F] border border-[#052E1C]/20 p-4 sm:p-5 text-white shadow-sm relative overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -left-16 w-52 h-52 rounded-full bg-amber-400/10 blur-3xl"
      />

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Left / Main Text Area */}
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div
            className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${style.iconBgClass}`}
          >
            <AlertIcon className="w-5 h-5" />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-white">
                {isAr ? 'الموجز الصوتي' : 'Audio Briefing'}
              </h2>

              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 border border-white/20 text-[11px] font-bold text-white/90">
                <MapPin className="w-3 h-3 text-amber-300 shrink-0" />
                <span>{isAr ? selectedGov.nameAr : selectedGov.nameEn}</span>
              </span>

              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-extrabold ${style.badgeClass}`}
              >
                {isAr ? data.badgeAr : data.badgeEn}
              </span>

              {forecastSource === 'live' && (
                <span className="text-[10px] font-bold text-emerald-200/80 font-mono-tabular">
                  Open-Meteo
                </span>
              )}
            </div>

            <p className="text-xs sm:text-[13px] text-white/85 leading-relaxed">
              {forecastLoading && forecast.length === 0
                ? isAr
                  ? 'جاري تحديث بيانات الطقس الحية من Open-Meteo...'
                  : 'Loading live Open-Meteo forecast...'
                : isAr
                  ? data.summaryAr
                  : data.summaryEn}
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
              <Square className="w-3.5 h-3.5 fill-current shrink-0" />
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
