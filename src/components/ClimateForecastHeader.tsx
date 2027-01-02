import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sun,
  CloudRain,
  Droplets,
  Compass,
  ArrowUpRight,
  AlertTriangle,
  Database,
  ShieldAlert,
  Snowflake,
  Flame,
  Zap,
  MessageSquare,
  Square,
  Volume2,
  X,
  Moon,
  Wind,
} from 'lucide-react';
import {
  DailyClimatePoint,
  GovernorateInfo,
  Language,
  PlatformRole,
  PredictiveRecommendation,
} from '../types';
import { SYRIA_GOVERNORATES } from '../data/syriaData';
import {
  evaluateRainWaterBalance,
  getFrostPreventiveGuidance,
} from '../services/climateService';
import { SmartFertilizationCard } from './SmartFertilizationCard';
import { SeasonalYieldCard } from './SeasonalYieldCard';
import { SolarCompassCard } from './SolarCompassCard';
import { ShareLinksBundle, ShareSummaryBar } from './ShareSummaryBar';
import {
  extractSupabaseError,
  supabase,
  upsertClimateForecasts,
} from '../supabaseClient';
import { playFrostAlertChime } from '../utils/audioAlert';
import { stopArabicSpeech, useArabicTts } from '../utils/arabicTts';
import {
  DaytimeBriefingKind,
  NighttimeBriefingKind,
  buildGovernorateClimateBriefing,
} from '../utils/climateBriefingBuilder';

interface ClimateForecastHeaderProps {
  lang: Language;
  userRole: PlatformRole;
  selectedGov: GovernorateInfo;
  onSelectGov: (govId: string) => void;
  forecast: DailyClimatePoint[];
  forecastSource: 'live' | 'model';
  recommendation: PredictiveRecommendation;
  loading: boolean;
  onOpenAdvisorySection: () => void;
  onOpenFarmerPortal: () => void;
  onRequestEngineerConsult: () => void;
  shareLinks: ShareLinksBundle;
  onShareLinkedIn: () => void;
  onShareInstagram: () => void;
  soundEnabled?: boolean;
  onForecastSaved?: () => void;
  summaryRefreshTrigger?: number;
  viewScope?: 'overview' | 'climate' | 'none' | 'all';
  onJumpToTab?: (tab: 'overview' | 'climate' | 'agronomy' | 'solar' | 'exchange' | 'market' | 'data_admin') => void;
  onRiskMetricsChange?: (metrics: {
    rainDeviationPct: number | null;
    avg7DayDeficit: number;
    frostDaysCount: number;
  }) => void;
  alertsUnlocked?: boolean;
}

function roundedBarPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  roundTop: boolean = true
): string {
  const r = Math.max(0, Math.min(radius, width / 2, height));
  if (r === 0) {
    return `M ${x} ${y} H ${x + width} V ${y + height} H ${x} Z`;
  }
  if (roundTop) {
    return `M ${x} ${y + height} V ${y + r} Q ${x} ${y} ${x + r} ${y} H ${x + width - r} Q ${x + width} ${y} ${x + width} ${y + r} V ${y + height} Z`;
  }
  return `M ${x} ${y} H ${x + width} V ${y + height - r} Q ${x + width} ${y + height} ${x + width - r} ${y + height} H ${x + r} Q ${x} ${y + height} ${x} ${y + height - r} Z`;
}

export const ClimateForecastHeader: React.FC<ClimateForecastHeaderProps> = ({
  lang,
  userRole,
  selectedGov,
  onSelectGov,
  forecast,
  forecastSource,
  recommendation,
  loading,
  onOpenAdvisorySection,
  onOpenFarmerPortal,
  onRequestEngineerConsult,
  shareLinks,
  onShareLinkedIn,
  onShareInstagram,
  soundEnabled = true,
  onForecastSaved,
  summaryRefreshTrigger = 0,
  viewScope = 'all',
  onJumpToTab,
  onRiskMetricsChange,
  alertsUnlocked = true,
}) => {
  const isAr = lang === 'ar';
  const [hoveredIdx, setHoveredIdx] = useState<number>(0);
  const [frostAlertPopup, setFrostAlertPopup] = useState<{
    govNameAr: string;
    govNameEn: string;
    minTemp: number;
    dates: string[];
    adviceAr: string;
    adviceEn: string;
    audioPlayed: boolean;
  } | null>(null);
  const lastFrostAlertKeyRef = useRef<string>('');
  const [savingSupabase, setSavingSupabase] = useState(false);
  const [supabaseFeedback, setSupabaseFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
    code?: string;
  } | null>(null);

  const [savedRainRows, setSavedRainRows] = useState<
    { target_date: string; precip_sum: number | null }[]
  >([]);
  const [rainBaselineLoading, setRainBaselineLoading] = useState(false);
  const [rainBaselineError, setRainBaselineError] = useState<{
    code: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    setSupabaseFeedback(null);
  }, [selectedGov.id]);

  useEffect(() => {
    let cancelled = false;
    const loadBaseline = async () => {
      setRainBaselineLoading(true);
      setRainBaselineError(null);
      if (!supabase) {
        if (!cancelled) {
          setRainBaselineError({
            code: 'SUPABASE_NOT_CONFIGURED',
            message: 'Supabase environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are not configured.',
          });
          setSavedRainRows([]);
          setRainBaselineLoading(false);
        }
        return;
      }
      const rollingStartYear = new Date().getFullYear() - 5;
      try {
        const { data, error } = await supabase
          .from('climate_forecasts')
          .select('target_date, precip_sum')
          .eq('governorate', selectedGov.nameEn)
          .gte('target_date', `${rollingStartYear}-01-01`)
          .order('target_date', { ascending: true })
          .limit(4000);
        if (cancelled) return;
        if (error) {
          setRainBaselineError(extractSupabaseError(error));
          setSavedRainRows([]);
          return;
        }
        setSavedRainRows(
          (data as { target_date: string; precip_sum: number | null }[]) || []
        );
      } catch (err) {
        if (!cancelled) {
          setRainBaselineError(extractSupabaseError(err));
          setSavedRainRows([]);
        }
      } finally {
        if (!cancelled) {
          setRainBaselineLoading(false);
        }
      }
    };
    void loadBaseline();
    return () => {
      cancelled = true;
    };
  }, [selectedGov.nameEn, summaryRefreshTrigger]);

  const handleSaveForecastToSupabase = async () => {
    if (userRole !== 'admin' || forecast.length === 0) return;
    setSavingSupabase(true);
    setSupabaseFeedback(null);
    const issuedAt = new Date().toISOString().slice(0, 10);
    const rows = forecast.map((pt) => ({
      governorate: selectedGov.nameEn,
      issued_at: issuedAt,
      target_date: pt.date,
      source: 'open-meteo-forecast' as const,
      temp_max: pt.tempMax,
      temp_min: pt.tempMin,
      precip_sum: pt.rainMm,
      shortwave_radiation_sum: pt.solarMj,
      et0_fao_evapotranspiration: pt.et0Mm,
    }));

    try {
      const { error } = await upsertClimateForecasts(rows);
      if (error) {
        const parsed = extractSupabaseError(error);
        setSupabaseFeedback({
          type: 'err',
          code: parsed.code,
          msg: parsed.message,
        });
        return;
      }
      setSupabaseFeedback({
        type: 'ok',
        msg: isAr
          ? `تم حفظ/تحديث ${rows.length} صفاً من التوقعات اليومية في Supabase (${selectedGov.nameAr}).`
          : `Saved ${rows.length} daily forecast rows to Supabase (${selectedGov.nameEn}).`,
      });
      onForecastSaved?.();
    } catch (err) {
      const parsed = extractSupabaseError(err);
      setSupabaseFeedback({
        type: 'err',
        code: parsed.code,
        msg: parsed.message,
      });
    } finally {
      setSavingSupabase(false);
    }
  };

  const activeDay = forecast[hoveredIdx] || forecast[0];
  const maxSolar = Math.max(8.5, ...forecast.map((d) => d.solarKwh));
  const maxRain = Math.max(15, ...forecast.map((d) => d.rainMm));

  const agriRiskIndicators = useMemo(() => {
    const focusDay = activeDay;
    const dailyWaterDeficit = focusDay
      ? Number((focusDay.et0Mm - focusDay.rainMm).toFixed(2))
      : 0;
    const avg7DayDeficit =
      forecast.length > 0
        ? Number(
            (
              forecast.reduce((s, d) => s + (d.et0Mm - d.rainMm), 0) /
              forecast.length
            ).toFixed(2)
          )
        : 0;

    // 4) Solar energy available for pumping: shortwave_radiation_sum * 0.2778 (kWh/m2)
    const dailyPumpingKwh = focusDay
      ? Number((focusDay.solarMj * 0.2778).toFixed(2))
      : 0;
    const avg7DayPumpingKwh =
      forecast.length > 0
        ? Number(
            (
              forecast.reduce((s, d) => s + d.solarMj * 0.2778, 0) /
              forecast.length
            ).toFixed(2)
          )
        : 0;

    // 3) Automatic Frost (tempMin <= 2C) & Heat Stress (tempMax >= 35C) alerts
    const frostDays = forecast.filter((d) => d.tempMin <= 2);
    const heatDays = forecast.filter((d) => d.tempMax >= 35);
    const minUpcomingTemp =
      forecast.length > 0 ? Math.min(...forecast.map((d) => d.tempMin)) : null;
    const maxUpcomingTemp =
      forecast.length > 0 ? Math.max(...forecast.map((d) => d.tempMax)) : null;

    // 2) Cumulative rainfall & ET0 balance + deviation % vs saved Supabase years
    const cumulativeForecastRain = Number(
      forecast.reduce((s, d) => s + d.rainMm, 0).toFixed(1)
    );
    const cumulativeForecastEt0 = Number(
      forecast.reduce((s, d) => s + d.et0Mm, 0).toFixed(1)
    );
    const rainWaterBalance = evaluateRainWaterBalance(
      cumulativeForecastRain,
      cumulativeForecastEt0
    );
    const forecastMmDdSet = new Set(
      forecast.map((d) => d.date.slice(5, 10)).filter((m) => m.length === 5)
    );
    const forecastYearsSet = new Set(
      forecast.map((d) => Number(d.date.slice(0, 4))).filter((y) => Number.isFinite(y))
    );

    // Group saved Supabase rows by year -> target_date -> precip values (deduping sources per day)
    const byYearDay = new Map<number, Map<string, number[]>>();
    for (const row of savedRainRows) {
      if (!row.target_date || row.target_date.length < 10) continue;
      const val = Number(row.precip_sum);
      if (!Number.isFinite(val)) continue;
      const year = Number(row.target_date.slice(0, 4));
      const mmdd = row.target_date.slice(5, 10);
      if (forecastMmDdSet.size > 0 && !forecastMmDdSet.has(mmdd)) continue;
      let dayMap = byYearDay.get(year);
      if (!dayMap) {
        dayMap = new Map<string, number[]>();
        byYearDay.set(year, dayMap);
      }
      const arr = dayMap.get(mmdd) || [];
      arr.push(val);
      dayMap.set(mmdd, arr);
    }

    const currentYear = new Date().getFullYear();
    const rollingStartYear = currentYear - 5;
    const rollingEndYear = currentYear - 1;

    // Strictly use baseline years within the rolling 5-year window [currentYear-5 .. currentYear-1]
    const matchedYearEntries = Array.from(byYearDay.entries()).filter(
      ([yr]) =>
        yr >= rollingStartYear &&
        yr <= rollingEndYear &&
        !forecastYearsSet.has(yr)
    );

    let baselineCumulativeRain: number | null = null;
    let rainDeviationPct: number | null = null;
    const matchedYearsList = matchedYearEntries
      .map(([yr]) => yr)
      .sort((a, b) => a - b);

    if (matchedYearEntries.length > 0 && forecast.length > 0) {
      const yearSums = matchedYearEntries.map(([, dayMap]) => {
        let sum = 0;
        for (const vals of dayMap.values()) {
          sum += vals.reduce((a, b) => a + b, 0) / vals.length;
        }
        // Normalize if only a partial subset of days in the 7-day window existed
        const coverageRatio = dayMap.size > 0 ? forecast.length / dayMap.size : 1;
        return sum * coverageRatio;
      });
      baselineCumulativeRain = Number(
        (yearSums.reduce((a, b) => a + b, 0) / yearSums.length).toFixed(1)
      );
      if (baselineCumulativeRain > 0) {
        rainDeviationPct = Number(
          (
            ((cumulativeForecastRain - baselineCumulativeRain) /
              baselineCumulativeRain) *
            100
          ).toFixed(1)
        );
      } else {
        rainDeviationPct = cumulativeForecastRain === 0 ? 0 : 100;
      }
    }

    // 5) 7-day Daily Water Deficit vertical bar series (ET0 - Precipitation, mm/day)
    const deficitBars = forecast.map((d, idx) => ({
      idx,
      date: d.date,
      label: isAr ? d.dayLabelAr : d.dayLabelEn,
      deficit: Number((d.et0Mm - d.rainMm).toFixed(2)),
    }));

    // 6) December 12-18 Rainfall totals for dynamic rolling 5-year window [currentYear-5..currentYear-1] vs currentYear
    const decTargetMmDd = new Set([
      '12-12',
      '12-13',
      '12-14',
      '12-15',
      '12-16',
      '12-17',
      '12-18',
    ]);
    const decByYearDay = new Map<number, Map<string, number[]>>();
    for (const row of savedRainRows) {
      if (!row.target_date || row.target_date.length < 10) continue;
      const mmdd = row.target_date.slice(5, 10);
      if (!decTargetMmDd.has(mmdd)) continue;
      const val = Number(row.precip_sum);
      if (!Number.isFinite(val)) continue;
      const year = Number(row.target_date.slice(0, 4));
      if (!Number.isFinite(year) || year < rollingStartYear || year > rollingEndYear) continue;
      let dayMap = decByYearDay.get(year);
      if (!dayMap) {
        dayMap = new Map<string, number[]>();
        decByYearDay.set(year, dayMap);
      }
      const arr = dayMap.get(mmdd) || [];
      arr.push(val);
      dayMap.set(mmdd, arr);
    }

    const decBaselineYears = Array.from(
      { length: 5 },
      (_, idx) => rollingStartYear + idx
    );
    const decBaselineBars = decBaselineYears.map((yr) => {
      const dayMap = decByYearDay.get(yr);
      if (!dayMap || dayMap.size === 0) {
        return { year: yr, rainMm: 0, hasData: false, isCurrent: false };
      }
      let sum = 0;
      for (const vals of dayMap.values()) {
        sum += vals.reduce((a, b) => a + b, 0) / vals.length;
      }
      return {
        year: yr,
        rainMm: Number(sum.toFixed(1)),
        hasData: true,
        isCurrent: false,
      };
    });

    const decCurrentBars = forecast.filter((d) => decTargetMmDd.has(d.date.slice(5, 10)));
    const decCurrentRain =
      decCurrentBars.length > 0
        ? Number(decCurrentBars.reduce((s, d) => s + d.rainMm, 0).toFixed(1))
        : cumulativeForecastRain;

    const decemberPeriodBars = [
      ...decBaselineBars,
      {
        year: currentYear,
        rainMm: decCurrentRain,
        hasData: forecast.length > 0,
        isCurrent: true,
      },
    ];
    const hasSyncedDecBaseline = decBaselineBars.some((b) => b.hasData);

    // 7) 7-day Frost Risk Index bars (temperature_2m_min in C)
    const frostBars = forecast.map((d, idx) => ({
      idx,
      date: d.date,
      label: isAr ? d.dayLabelAr : d.dayLabelEn,
      tempMin: d.tempMin,
    }));

    return {
      dailyWaterDeficit,
      avg7DayDeficit,
      dailyPumpingKwh,
      avg7DayPumpingKwh,
      frostDays,
      heatDays,
      minUpcomingTemp,
      maxUpcomingTemp,
      cumulativeForecastRain,
      cumulativeForecastEt0,
      rainWaterBalance,
      baselineCumulativeRain,
      rainDeviationPct,
      matchedYearsList,
      deficitBars,
      decemberPeriodBars,
      hasSyncedDecBaseline,
      frostBars,
    };
  }, [activeDay, forecast, savedRainRows, isAr]);

  useEffect(() => {
    onRiskMetricsChange?.({
      rainDeviationPct: agriRiskIndicators.rainDeviationPct,
      avg7DayDeficit: agriRiskIndicators.avg7DayDeficit,
      frostDaysCount: agriRiskIndicators.frostDays.length,
    });
  }, [
    onRiskMetricsChange,
    agriRiskIndicators.rainDeviationPct,
    agriRiskIndicators.avg7DayDeficit,
    agriRiskIndicators.frostDays.length,
  ]);

  const isAlertsGated = userRole === 'farmer' && !alertsUnlocked;

  // Automatic Instant Audio + Popup Alert when live Open-Meteo API forecast drops below 2°C
  useEffect(() => {
    if (isAlertsGated) {
      lastFrostAlertKeyRef.current = '';
      setFrostAlertPopup(null);
      return;
    }

    if (loading || forecastSource !== 'live' || forecast.length === 0) {
      if (!loading && forecastSource !== 'live') {
        lastFrostAlertKeyRef.current = '';
        setFrostAlertPopup(null);
      }
      return;
    }

    const subTwoDays = forecast.filter((d) => d.tempMin < 2);
    const minTemp = agriRiskIndicators.minUpcomingTemp;

    if (minTemp === null || minTemp >= 2 || subTwoDays.length === 0) {
      lastFrostAlertKeyRef.current = '';
      setFrostAlertPopup(null);
      return;
    }

    const dates = subTwoDays.map((d) => d.date);
    const alertKey = `${selectedGov.id}:${minTemp}:${dates.join(',')}`;
    if (lastFrostAlertKeyRef.current === alertKey) {
      return;
    }
    lastFrostAlertKeyRef.current = alertKey;

    const guidance = getFrostPreventiveGuidance(forecast);
    const audioPlayed = soundEnabled ? playFrostAlertChime() : false;

    setFrostAlertPopup({
      govNameAr: selectedGov.nameAr,
      govNameEn: selectedGov.nameEn,
      minTemp,
      dates,
      adviceAr: guidance.adviceAr,
      adviceEn: guidance.adviceEn,
      audioPlayed,
    });

    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(
          isAr
            ? `تحذير صقيع عاجل — ${selectedGov.nameAr} (${minTemp}°C)`
            : `Urgent Frost Alert — ${selectedGov.nameEn} (${minTemp}°C)`,
          {
            body: isAr ? guidance.adviceAr : guidance.adviceEn,
          }
        );
      } catch {
        // Ignore browser notification restrictions
      }
    }

    if (soundEnabled && !audioPlayed && typeof window !== 'undefined') {
      const triggerOnFirstGesture = () => {
        const played = playFrostAlertChime();
        if (played) {
          setFrostAlertPopup((prev) => (prev ? { ...prev, audioPlayed: true } : prev));
        }
        window.removeEventListener('pointerdown', triggerOnFirstGesture);
        window.removeEventListener('keydown', triggerOnFirstGesture);
      };
      window.addEventListener('pointerdown', triggerOnFirstGesture, { once: true });
      window.addEventListener('keydown', triggerOnFirstGesture, { once: true });
      return () => {
        window.removeEventListener('pointerdown', triggerOnFirstGesture);
        window.removeEventListener('keydown', triggerOnFirstGesture);
      };
    }
  }, [
    isAlertsGated,
    loading,
    forecastSource,
    forecast,
    agriRiskIndicators.minUpcomingTemp,
    selectedGov.id,
    selectedGov.nameAr,
    selectedGov.nameEn,
    soundEnabled,
    isAr,
  ]);

  const isTabbedMode = viewScope !== 'all';
  const showOverview = viewScope === 'all' || viewScope === 'overview';
  const showClimate = viewScope === 'all' || viewScope === 'climate';

  const tts = useArabicTts();
  const weatherSpeechId = `weather-report-${lang}-${selectedGov.id}`;
  const isSpeakingWeather = tts.activeId === weatherSpeechId;

  useEffect(() => {
    return () => {
      stopArabicSpeech();
    };
  }, [selectedGov.id, lang]);

  const climateBriefing = useMemo(
    () => buildGovernorateClimateBriefing(selectedGov, forecast, recommendation),
    [selectedGov, forecast, recommendation]
  );

  const DaytimeIcon =
    climateBriefing.daytime.kind === 'rain'
      ? CloudRain
      : climateBriefing.daytime.kind === 'wind'
        ? Wind
        : climateBriefing.daytime.kind === 'humidity'
          ? Droplets
          : Sun;

  const NighttimeIcon =
    climateBriefing.nighttime.kind === 'frost_critical' ||
    climateBriefing.nighttime.kind === 'frost_risk'
      ? Snowflake
      : Moon;

  const daytimeToneClass = (kind: DaytimeBriefingKind, lightSurface = false) => {
    if (lightSurface) {
      if (kind === 'rain') return 'bg-blue-50/85 border-blue-200 text-blue-950';
      if (kind === 'wind') return 'bg-amber-50/90 border-amber-200 text-amber-950';
      if (kind === 'humidity') return 'bg-teal-50/90 border-teal-200 text-teal-950';
      return 'bg-emerald-50/80 border-emerald-200 text-emerald-950';
    }
    if (kind === 'rain') return 'bg-blue-400/15 border-blue-300/35 text-blue-50';
    if (kind === 'wind') return 'bg-amber-400/15 border-amber-300/35 text-amber-50';
    if (kind === 'humidity') return 'bg-teal-400/15 border-teal-300/35 text-teal-50';
    return 'bg-emerald-400/15 border-emerald-300/30 text-emerald-50';
  };

  const nighttimeToneClass = (kind: NighttimeBriefingKind, lightSurface = false) => {
    if (lightSurface) {
      if (kind === 'frost_critical') return 'bg-red-50/90 border-red-200 text-red-950';
      if (kind === 'frost_risk') return 'bg-sky-50/90 border-sky-200 text-sky-950';
      if (kind === 'cool') return 'bg-indigo-50/80 border-indigo-200 text-indigo-950';
      return 'bg-emerald-50/80 border-emerald-200 text-emerald-950';
    }
    if (kind === 'frost_critical') return 'bg-red-400/18 border-red-300/40 text-red-50';
    if (kind === 'frost_risk') return 'bg-sky-400/18 border-sky-300/40 text-sky-50';
    if (kind === 'cool') return 'bg-indigo-400/15 border-indigo-300/35 text-indigo-50';
    return 'bg-emerald-400/15 border-emerald-300/30 text-emerald-50';
  };

  const renderDualBriefingBoxes = (opts?: { stacked?: boolean; lightSurface?: boolean }) => {
    const stacked = opts?.stacked ?? false;
    const light = opts?.lightSurface ?? false;
    const dayTone = daytimeToneClass(climateBriefing.daytime.kind, light);
    const nightTone = nighttimeToneClass(climateBriefing.nighttime.kind, light);
    const badgeBase = light
      ? 'bg-white/85 border-[#052E1C]/15 text-[#052E1C]'
      : 'bg-white/15 border-white/25 text-white';
    const metricClass = light ? 'text-[#052E1C]/75' : 'text-amber-200';
    const adviceClass = light ? 'text-[#052E1C]/85' : 'text-white/90';

    return (
      <div className={`grid grid-cols-1 ${stacked ? '' : 'sm:grid-cols-2'} gap-2.5`}>
        {/* Result 1: Daytime & General (Rain / Wind / Humidity) */}
        <div className={`rounded-xl border p-3 ${dayTone}`}>
          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold">
              <DaytimeIcon className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? `1. ${climateBriefing.daytime.periodLabelAr}`
                  : `1. ${climateBriefing.daytime.periodLabelEn}`}
              </span>
            </span>
            <span className={`text-[10px] font-bold font-mono-tabular ${metricClass}`}>
              {isAr
                ? climateBriefing.daytime.keyMetricAr
                : climateBriefing.daytime.keyMetricEn}
            </span>
          </div>
          <div className="mb-1.5">
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${badgeBase}`}>
              {isAr ? climateBriefing.daytime.badgeAr : climateBriefing.daytime.badgeEn}
            </span>
          </div>
          <p className={`text-xs leading-relaxed ${adviceClass}`}>
            {isAr ? climateBriefing.daytime.adviceAr : climateBriefing.daytime.adviceEn}
          </p>
        </div>

        {/* Result 2: Overnight & Frost */}
        <div className={`rounded-xl border p-3 ${nightTone}`}>
          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold">
              <NighttimeIcon className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? `2. ${climateBriefing.nighttime.periodLabelAr}`
                  : `2. ${climateBriefing.nighttime.periodLabelEn}`}
              </span>
            </span>
            <span className={`text-[10px] font-bold font-mono-tabular ${metricClass}`}>
              {isAr
                ? climateBriefing.nighttime.keyMetricAr
                : climateBriefing.nighttime.keyMetricEn}
            </span>
          </div>
          <div className="mb-1.5">
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${badgeBase}`}>
              {isAr ? climateBriefing.nighttime.badgeAr : climateBriefing.nighttime.badgeEn}
            </span>
          </div>
          <p className={`text-xs leading-relaxed ${adviceClass}`}>
            {isAr ? climateBriefing.nighttime.adviceAr : climateBriefing.nighttime.adviceEn}
          </p>
        </div>
      </div>
    );
  };

  const handleToggleWeatherSpeech = () => {
    if (isSpeakingWeather) {
      tts.stop();
      return;
    }
    const script = isAr ? climateBriefing.spokenTextAr : climateBriefing.spokenTextEn;
    tts.speak(weatherSpeechId, script);
  };

  const frostThermometerCard = (
    <div
      className={`p-4 sm:p-5 rounded-2xl border flex flex-col justify-between ${
        agriRiskIndicators.frostDays.length > 0 ||
        agriRiskIndicators.heatDays.length > 0
          ? 'bg-red-50/70 border-red-300'
          : 'bg-white border-[#052E1C]/12'
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#052E1C]">
          <span className="flex items-center gap-1.5">
            {agriRiskIndicators.frostDays.length > 0 ? (
              <Snowflake className="w-4 h-4 text-sky-600" />
            ) : agriRiskIndicators.heatDays.length > 0 ? (
              <Flame className="w-4 h-4 text-red-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-emerald-700" />
            )}
            {isAr ? 'تنبيه الصقيع والإجهاد الحراري' : 'Frost & Heat Stress Alerts'}
          </span>
        </div>

        <div className="mt-2 space-y-1 text-xs font-bold">
          {agriRiskIndicators.frostDays.length > 0 && (
            <div className="text-sky-900 flex items-center gap-1">
              <Snowflake className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span>
                {isAr
                  ? `تنبيه صقيع (${agriRiskIndicators.frostDays.length} يوم ≤ 2°C · أدناها ${agriRiskIndicators.minUpcomingTemp}°C)`
                  : `Frost Alert (${agriRiskIndicators.frostDays.length}d ≤ 2°C · min ${agriRiskIndicators.minUpcomingTemp}°C)`}
              </span>
            </div>
          )}
          {agriRiskIndicators.heatDays.length > 0 && (
            <div className="text-red-800 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-red-600 shrink-0" />
              <span>
                {isAr
                  ? `إجهاد حراري (${agriRiskIndicators.heatDays.length} يوم ≥ 35°C · أعلاها ${agriRiskIndicators.maxUpcomingTemp}°C)`
                  : `Heat Stress (${agriRiskIndicators.heatDays.length}d ≥ 35°C · max ${agriRiskIndicators.maxUpcomingTemp}°C)`}
              </span>
            </div>
          )}
          {agriRiskIndicators.frostDays.length === 0 &&
            agriRiskIndicators.heatDays.length === 0 && (
              <div className="text-emerald-800 text-sm font-extrabold">
                {isAr ? 'نطاق حراري آمن' : 'Thermal Range Safe'}
              </div>
            )}
        </div>

        {/* Responsive 140px SVG Thermometer (-5°C to 45°C, 4°C Frost Threshold, 7-Day Min Indicator) */}
        {(() => {
          const minScale = -5;
          const maxScale = 45;
          const span = maxScale - minScale;
          const svgW = 240;
          const svgH = 140;
          const padT = 12;
          const padB = 14;
          const trackH = svgH - padT - padB;
          const tubeX = 52;
          const tubeW = 14;
          const tubeCenterX = tubeX + tubeW / 2;

          const clampTemp = (t: number) => Math.max(minScale, Math.min(maxScale, t));
          const yForTemp = (t: number) =>
            padT + ((maxScale - clampTemp(t)) / span) * trackH;

          const yFrost4 = yForTemp(4);
          const min7d = agriRiskIndicators.minUpcomingTemp;
          const max7d = agriRiskIndicators.maxUpcomingTemp;
          const yMin = min7d !== null ? yForTemp(min7d) : null;
          const yMax = max7d !== null ? yForTemp(max7d) : null;

          const ticks = [45, 35, 25, 15, 4, -5];
          const minColor =
            min7d === null
              ? '#64748B'
              : min7d <= 2
                ? '#DC2626'
                : min7d <= 4
                  ? '#EA580C'
                  : '#0284C7';

          let calloutY = yMin !== null ? Math.max(22, Math.min(116, yMin)) : 60;
          if (yMin !== null && Math.abs(calloutY - yFrost4) < 24) {
            calloutY = Math.max(22, yFrost4 - 28);
          }
          const frostLabelAbove = calloutY <= yFrost4 - 30;

          return (
            <div dir="ltr" className="mt-2.5 rounded-lg bg-[#FBF9F5] border border-[#052E1C]/10 px-2 py-1">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                preserveAspectRatio="xMidYMid meet"
                role="img"
                aria-label={
                  isAr
                    ? 'مقياس حرارة من -5 إلى 45 درجة مئوية مع عتبة الصقيع عند 4 درجات ومؤشر أدنى صغرى لسبعة أيام'
                    : 'Thermometer gauge from -5°C to 45°C with 4°C frost threshold and 7-day minimum indicator'
                }
                className="w-full h-[140px] block select-none"
              >
                <defs>
                  <linearGradient id={`thermo-range-grad-${viewScope}`} x1="0" y1="1" x2="0" y2="0">
                    <stop offset="0%" stopColor="#0284C7" />
                    <stop offset="22%" stopColor="#10B981" />
                    <stop offset="75%" stopColor="#F59E0B" />
                    <stop offset="100%" stopColor="#DC2626" />
                  </linearGradient>
                </defs>

                {ticks.map((tick) => {
                  const y = yForTemp(tick);
                  const isFrostTick = tick === 4;
                  return (
                    <g key={`thermo-tick-ov-${tick}`}>
                      <line
                        x1={tubeX - 6}
                        x2={tubeX - 1}
                        y1={y}
                        y2={y}
                        stroke={isFrostTick ? '#0284C7' : 'rgba(5, 46, 28, 0.35)'}
                        strokeWidth={isFrostTick ? '1.4' : '1'}
                      />
                      <text
                        x={tubeX - 9}
                        y={y + 3}
                        textAnchor="end"
                        fontSize="8.5"
                        fontWeight={isFrostTick ? '800' : '600'}
                        fill={isFrostTick ? '#0369A1' : 'rgba(5, 46, 28, 0.65)'}
                      >
                        {tick}°
                      </text>
                    </g>
                  );
                })}

                <rect
                  x={tubeX}
                  y={padT}
                  width={tubeW}
                  height={trackH}
                  rx={tubeW / 2}
                  fill="rgba(5, 46, 28, 0.08)"
                  stroke="rgba(5, 46, 28, 0.16)"
                  strokeWidth="1"
                />

                {yMin !== null && yMax !== null && (
                  <rect
                    x={tubeX + 2}
                    y={Math.min(yMax, yMin)}
                    width={tubeW - 4}
                    height={Math.max(4, Math.abs(yMin - yMax))}
                    rx={(tubeW - 4) / 2}
                    fill={`url(#thermo-range-grad-${viewScope})`}
                    opacity="0.88"
                  />
                )}

                <line
                  x1={tubeX - 4}
                  x2={svgW - 6}
                  y1={yFrost4}
                  y2={yFrost4}
                  stroke="#0284C7"
                  strokeWidth="1.4"
                  strokeDasharray="4 3"
                />
                <text
                  x={svgW - 6}
                  y={frostLabelAbove ? yFrost4 - 4 : yFrost4 + 10}
                  textAnchor="end"
                  fontSize="8.5"
                  fontWeight="700"
                  fill="#0369A1"
                >
                  {isAr ? 'عتبة الصقيع 4°C' : 'Frost Threshold 4°C'}
                </text>

                {yMin !== null && min7d !== null && (
                  <g>
                    <line
                      x1={tubeCenterX}
                      x2={tubeX + tubeW + 10}
                      y1={yMin}
                      y2={yMin}
                      stroke={minColor}
                      strokeWidth="1.6"
                    />
                    <line
                      x1={tubeX + tubeW + 10}
                      x2={tubeX + tubeW + 22}
                      y1={yMin}
                      y2={calloutY}
                      stroke={minColor}
                      strokeWidth="1.3"
                    />
                    <circle
                      cx={tubeCenterX}
                      cy={yMin}
                      r="5"
                      fill={minColor}
                      stroke="#FFFFFF"
                      strokeWidth="1.8"
                    />
                    <rect
                      x={tubeX + tubeW + 22}
                      y={calloutY - 14}
                      width={svgW - (tubeX + tubeW + 28)}
                      height="28"
                      rx="6"
                      fill="#FFFFFF"
                      stroke={minColor}
                      strokeWidth="1.2"
                    />
                    <text
                      x={tubeX + tubeW + 28}
                      y={calloutY - 3}
                      textAnchor="start"
                      fontSize="8"
                      fontWeight="700"
                      fill="rgba(5, 46, 28, 0.72)"
                    >
                      {isAr ? 'أدنى صغرى (7 أيام)' : '7-Day Min Temp'}
                    </text>
                    <text
                      x={tubeX + tubeW + 28}
                      y={calloutY + 9}
                      textAnchor="start"
                      fontSize="10.5"
                      fontWeight="800"
                      fill={minColor}
                    >
                      {min7d}°C
                    </text>
                  </g>
                )}
              </svg>
            </div>
          );
        })()}
      </div>
      <p className="mt-2 text-[11px] text-[#052E1C]/70 font-mono-tabular">
        {agriRiskIndicators.frostDays.length > 0
          ? `${isAr ? 'تواريخ الصقيع:' : 'Frost dates:'} ${agriRiskIndicators.frostDays.map((d) => d.date).join(', ')}`
          : agriRiskIndicators.heatDays.length > 0
            ? `${isAr ? 'تواريخ الذروة:' : 'Heat dates:'} ${agriRiskIndicators.heatDays.map((d) => d.date).join(', ')}`
            : isAr
              ? `مدى 7 أيام: ${agriRiskIndicators.minUpcomingTemp ?? '--'}°C إلى ${agriRiskIndicators.maxUpcomingTemp ?? '--'}°C`
              : `7-day span: ${agriRiskIndicators.minUpcomingTemp ?? '--'}°C to ${agriRiskIndicators.maxUpcomingTemp ?? '--'}°C`}
      </p>

      {forecastSource === 'live' &&
        !loading &&
        agriRiskIndicators.minUpcomingTemp !== null &&
        agriRiskIndicators.minUpcomingTemp < 2 && (
          <div className="mt-2.5 pt-2 border-t border-red-200/80 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-red-800">
              {isAr ? 'تنبيه فوري مفعّل (< 2°C)' : 'Instant alert active (< 2°C)'}
            </span>
            <button
              type="button"
              onClick={() => {
                const played = playFrostAlertChime();
                const guidance = getFrostPreventiveGuidance(forecast);
                setFrostAlertPopup({
                  govNameAr: selectedGov.nameAr,
                  govNameEn: selectedGov.nameEn,
                  minTemp: agriRiskIndicators.minUpcomingTemp as number,
                  dates: forecast.filter((d) => d.tempMin < 2).map((d) => d.date),
                  adviceAr: guidance.adviceAr,
                  adviceEn: guidance.adviceEn,
                  audioPlayed: played,
                });
              }}
              className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Volume2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{isAr ? 'تنبيه صوتي' : 'Play Alert'}</span>
            </button>
          </div>
        )}
    </div>
  );

  return (
    <section
      id="top"
      className={
        isTabbedMode
          ? ''
          : 'border-b border-[#052E1C]/10 bg-gradient-to-b from-[#F3EFE6]/60 to-[#FBF9F5]'
      }
    >
      {viewScope !== 'none' && (
      <div
        className={
          isTabbedMode
            ? 'space-y-4 sm:space-y-5'
            : 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8'
        }
      >
        {/* Top Hero Intro & Visual Split */}
        {showOverview && (
        <div
          className={`grid grid-cols-1 ${
            isTabbedMode ? 'xl:grid-cols-12 gap-4 sm:gap-5' : 'lg:grid-cols-12 gap-6 mb-6'
          } items-stretch`}
        >
          <div
            className={`${
              isTabbedMode ? 'xl:col-span-7 p-5 sm:p-6' : 'lg:col-span-7 p-6 sm:p-7'
            } flex flex-col justify-between bg-white border border-[#052E1C]/10 rounded-2xl`}
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#052E1C]/65 mb-3">
                <span className="font-semibold text-emerald-800">
                  {isAr
                    ? 'منظومة التنبؤ المناخي والري الشمسي · 14 محافظة سورية'
                    : 'National Climate Forecast & Solar Irrigation · 14 Syrian Governorates'}
                </span>
                <span className="font-mono-tabular">
                  {forecastSource === 'live'
                    ? isAr
                      ? 'رصد جوي مباشر · Open-Meteo'
                      : 'Live Telemetry · Open-Meteo'
                    : isAr
                      ? 'النموذج المناخي المعاير'
                      : 'Calibrated Climate Model'}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-[2.1rem] font-extrabold text-[#052E1C] leading-tight text-balance">
                {isAr
                  ? 'منظومة الزراعة الذكية والتنبؤ المناخي - سوريا'
                  : 'Syria Smart Agriculture & Climate Forecasting Platform'}
              </h1>

              <p className="mt-3 text-sm sm:text-[15px] text-[#052E1C]/75 leading-relaxed max-w-2xl">
                {isAr
                  ? 'مراقبة يومية للشعاع الشمسي ومعدل الهطول المطري مع توصيات تشغيلية دقيقة لمضخات الطاقة الشمسية والري بالتنقيط، وربط مباشر بين المزارعين والصيدليات الزراعية والمصانع.'
                  : 'Daily solar irradiance and precipitation forecasting paired with predictive solar-pumping and drip irrigation guidance, connecting Syrian farmers, agronomists, and processing factories.'}
              </p>

              <p className="mt-2.5 text-xs sm:text-sm font-semibold text-emerald-800 leading-relaxed max-w-2xl">
                {isAr
                  ? 'منتج أولي تشغيلي (MVP) لدعم قرار الطاقة الشمسية والري في 14 محافظة سورية — جاهز للاختبار الميداني في اللاذقية.'
                  : 'Operational MVP supporting solar energy and irrigation decisions across 14 Syrian governorates — ready for field testing in Latakia.'}
              </p>
            </div>

            <div className="mt-5 pt-4 border-t border-[#052E1C]/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <label
                  htmlFor="climate-gov-select"
                  className="text-xs font-semibold text-[#052E1C]/70 whitespace-nowrap"
                >
                  {isAr ? 'المحافظة المرصودة:' : 'Monitored Governorate:'}
                </label>
                <select
                  id="climate-gov-select"
                  value={selectedGov.id}
                  onChange={(e) => onSelectGov(e.target.value)}
                  className="h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-bold text-[#052E1C] focus:outline-none focus:border-emerald-600 cursor-pointer"
                >
                  {SYRIA_GOVERNORATES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {isAr ? `${g.nameAr} (${g.regionAr})` : `${g.nameEn} (${g.regionEn})`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleWeatherSpeech}
                  className={`h-10 px-4 rounded-lg text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm transition-colors ${
                    isSpeakingWeather
                      ? 'bg-red-600 hover:bg-red-700 text-white'
                      : 'bg-amber-400 hover:bg-amber-300 text-[#052E1C]'
                  }`}
                >
                  {isSpeakingWeather ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-white shrink-0" />
                      <span>{isAr ? 'إيقاف الصوت ⏹️' : 'Stop Audio'}</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 shrink-0" />
                      <span>
                        {isAr ? 'استمع لتقرير الطقس والتنبيهات 🔊' : 'Listen to Weather Report'}
                      </span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onRequestEngineerConsult}
                  className="h-10 px-4 rounded-lg gloss-emerald text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 hover:opacity-95 cursor-pointer whitespace-nowrap shadow-sm"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>
                    {isAr ? 'إرسال طلب استشارة للمهندس' : 'Request Engineer Consultation'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenFarmerPortal}
                  className="h-10 px-3.5 rounded-lg border border-[#052E1C]/20 bg-white text-[#052E1C] hover:border-emerald-600 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <span>{isAr ? 'سجّل مزرعتك' : 'Register Farm'}</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
              {tts.errorMsg && (
                <div className="w-full p-2.5 rounded-lg bg-amber-50 border border-amber-300/70 text-[11px] font-semibold text-amber-900">
                  {tts.errorMsg}
                </div>
              )}
            </div>
          </div>

          {/* Right Hero Photography Card */}
          <div
            className={`${
              isTabbedMode ? 'xl:col-span-5' : 'lg:col-span-5'
            } relative rounded-2xl overflow-hidden border border-[#052E1C]/10 min-h-[240px] bg-[#052E1C]`}
          >
            <img
              src="/src/assets/images/hero_syria_agri_1796989866990.jpg"
              alt={
                isAr
                  ? 'مزارع الزيتون والحمضيات المروية بالطاقة الشمسية في سوريا'
                  : 'Solar-powered drip-irrigated olive and citrus terraces in Syria'
              }
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-90"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#052E1C]/90 via-[#052E1C]/25 to-transparent" />
            <div className="absolute bottom-0 inset-x-0 p-5 text-white">
              <div className="flex items-center justify-between gap-2 text-xs text-emerald-300 font-semibold mb-1">
                <span>{isAr ? selectedGov.nameAr : selectedGov.nameEn}</span>
                <span className="font-mono-tabular">
                  {selectedGov.lat.toFixed(2)}°N · {selectedGov.lng.toFixed(2)}°E
                </span>
              </div>
              <p className="text-sm font-medium text-white/95 leading-snug">
                {isAr ? selectedGov.soilNoteAr : selectedGov.soilNoteEn}
              </p>
            </div>
          </div>
        </div>
        )}

        {/* Overview Bento Row 2: Predictive Solar & Irrigation Recommendation + Frost Thermometer + Share */}
        {viewScope === 'overview' && (
          isAlertsGated ? (
            <div className="bg-white border border-emerald-700/20 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-600/20 flex items-center justify-center shrink-0">
                  <Compass className="w-5 h-5 text-emerald-700" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-bold text-emerald-800 mb-0.5">
                    {isAr
                      ? 'بوابة التوصيات المخصصة والتقدير الذكي (ELSO)'
                      : 'Personalized Guidance & ELSO Smart Estimator'}
                  </div>
                  <p className="text-sm font-bold text-[#052E1C] leading-relaxed">
                    {isAr
                      ? 'سجّل بيانات أرضك ومحصولك أعلاه لحساب احتياجك المائي والشمسي بدقة وتفعيل التنبيهات الذكية'
                      : 'Register your farm details above to calculate your exact water & solar needs and unlock smart alerts'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenFarmerPortal}
                className="min-h-[42px] px-5 py-2 rounded-xl gloss-emerald text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-xs hover:opacity-95 whitespace-nowrap shrink-0"
              >
                <span>{isAr ? 'تسجيل وتفعيل التقدير الذكي' : 'Register & Calculate'}</span>
                <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch">
              <div className="xl:col-span-7 flex flex-col gap-4 sm:gap-5">
                {/* Predictive Solar & Irrigation Operation Card */}
                <div className="deep-forest-surface text-white rounded-2xl p-5 sm:p-6 flex flex-col justify-between flex-1">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                        <Compass className="w-4 h-4" />
                        <span>
                          {isAr
                            ? 'توصية التشغيل التنبؤي للطاقة والري'
                            : 'Predictive Solar & Irrigation Guidance'}
                        </span>
                      </div>
                      <span className="text-xs font-mono-tabular text-emerald-200">
                        {recommendation.solarEfficiencyPct}% {isAr ? 'كفاءة شمسية' : 'Solar Eff.'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                      <div className="bg-white/10 rounded-xl p-3.5">
                        <div className="text-xs text-amber-300 font-semibold mb-1">
                          {isAr ? 'نافذة الضخ الشمسي' : 'Solar Pumping Window'}
                        </div>
                        <p className="text-xs sm:text-[13px] text-white/95 leading-relaxed">
                          {isAr ? recommendation.solarWindowAr : recommendation.solarWindowEn}
                        </p>
                      </div>

                      <div className="bg-white/10 rounded-xl p-3.5">
                        <div className="flex items-center justify-between gap-2 text-xs text-emerald-300 font-semibold mb-1">
                          <span className="flex items-center gap-1">
                            <Droplets className="w-3.5 h-3.5" />
                            {isAr ? 'برنامج الري المقترح' : 'Irrigation Schedule'}
                          </span>
                          <span className="font-mono-tabular">
                            {isAr
                              ? `وفر مياه ${recommendation.waterSavingPct}%`
                              : `${recommendation.waterSavingPct}% water saved`}
                          </span>
                        </div>
                        <p className="text-xs sm:text-[13px] text-white/95 leading-relaxed">
                          {isAr ? recommendation.irrigationActionAr : recommendation.irrigationActionEn}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Dual Complementary Climate Results — synced verbatim with top Audio Briefing */}
                  <div className="mt-4 pt-3.5 border-t border-white/15 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-emerald-200">
                        {isAr
                          ? 'النتائج المناخية المتكاملة لليوم والغد (نهار · ليل)'
                          : 'Dual Today & Tomorrow Results (Day · Night)'}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        {onJumpToTab && (
                          <button
                            type="button"
                            onClick={() => onJumpToTab('climate')}
                            className="text-amber-300 hover:text-white font-semibold whitespace-nowrap cursor-pointer underline underline-offset-2"
                          >
                            {isAr ? 'التفاصيل المناخية' : 'Climate Details'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onOpenAdvisorySection}
                          className="text-emerald-300 hover:text-white font-semibold whitespace-nowrap cursor-pointer underline underline-offset-2"
                        >
                          {isAr ? 'الوقاية' : 'Advisories'}
                        </button>
                      </div>
                    </div>
                    {renderDualBriefingBoxes()}
                  </div>
                </div>

                {/* Share & Consultation Bento Card */}
                <div className="deep-forest-surface text-white rounded-2xl p-5 flex flex-col justify-between gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-emerald-300">
                        {isAr
                          ? `التواصل السريع ومشاركة تحذير الصقيع — ${selectedGov.nameAr}`
                          : `Quick Consultation & Frost Alert Sharing — ${selectedGov.nameEn}`}
                      </div>
                      <h3 className="text-sm sm:text-base font-extrabold text-white mt-0.5">
                        {isAr
                          ? 'استشر المهندس الزراعي أو شارك تحذير الصقيع'
                          : 'Consult an Agronomist or Share Frost Warning'}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={onRequestEngineerConsult}
                      className="py-2 px-3.5 rounded-xl gloss-emerald text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm hover:opacity-95 whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? 'استشارة مهندس' : 'Ask Engineer'}</span>
                    </button>
                  </div>

                  <div className="pt-2.5 border-t border-white/15">
                    <ShareSummaryBar
                      lang={lang}
                      shareLinks={shareLinks}
                      onShareLinkedIn={onShareLinkedIn}
                      onShareInstagram={onShareInstagram}
                      variant="dark"
                    />
                  </div>
                </div>
              </div>

              <div className="xl:col-span-5 flex flex-col">
                {frostThermometerCard}
              </div>
            </div>
          )
        )}

        {/* Interactive Dual Climate Forecast Charts + Predictive Operation Bar */}
        {showClimate && (
        <>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-bold text-[#052E1C]/80">
            {isAr
              ? `التوقعات اليومية (7 أيام · المطر والصقيع والشعاع) — ${selectedGov.nameAr}`
              : `7-Day Daily Forecast (Rain, Frost & Solar) — ${selectedGov.nameEn}`}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleWeatherSpeech}
              className={`px-3.5 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs transition-colors ${
                isSpeakingWeather
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-[#052E1C] hover:bg-[#0B3B24] text-amber-300'
              }`}
            >
              {isSpeakingWeather ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-white shrink-0" />
                  <span>{isAr ? 'إيقاف الصوت ⏹️' : 'Stop Audio'}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>
                    {isAr ? 'استمع لتقرير الطقس والتنبيهات 🔊' : 'Listen to Weather Report'}
                  </span>
                </>
              )}
            </button>
            {userRole === 'admin' && (
              <button
                type="button"
                onClick={() => void handleSaveForecastToSupabase()}
                disabled={loading || forecast.length === 0 || savingSupabase}
                className="px-3.5 py-1.5 rounded-lg gloss-emerald text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" />
                <span>
                  {savingSupabase
                    ? isAr
                      ? 'جاري الحفظ...'
                      : 'Saving...'
                    : isAr
                      ? 'حفظ في Supabase'
                      : 'Save to Supabase'}
                </span>
              </button>
            )}
          </div>
        </div>
        {tts.errorMsg && !showOverview && (
          <div className="mb-3 p-2.5 rounded-lg bg-amber-50 border border-amber-300/70 text-[11px] font-semibold text-amber-900">
            {tts.errorMsg}
          </div>
        )}
        {viewScope === 'climate' && (
          <div className="mb-5 rounded-2xl bg-white/95 backdrop-blur-xs border border-[#1B3B2B]/10 p-4 sm:p-5 shadow-[0_6px_22px_rgba(27,59,43,0.06)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-[#1B3B2B]">
                {isAr
                  ? `ملخص التقرير المناخي المتكامل — ${selectedGov.nameAr} (متطابق مع الموجز الصوتي)`
                  : `Dual Climate Advisory Summary — ${selectedGov.nameEn} (Synced with Audio Briefing)`}
              </span>
              <span className="text-[10px] font-bold text-emerald-700 font-mono-tabular">
                Open-Meteo
              </span>
            </div>
            {renderDualBriefingBoxes({ lightSurface: true })}
          </div>
        )}

        {supabaseFeedback && (
          <div
            className={`mb-4 p-3 rounded-xl text-xs ${
              supabaseFeedback.type === 'ok'
                ? 'bg-emerald-50 border border-emerald-600/25 text-emerald-900 font-semibold'
                : 'bg-red-50 border border-red-200 text-red-900 space-y-1'
            }`}
          >
            {supabaseFeedback.type === 'ok' ? (
              <div>{supabaseFeedback.msg}</div>
            ) : (
              <>
                <div className="font-bold font-mono-tabular">
                  error.code: {supabaseFeedback.code}
                </div>
                <div className="font-semibold break-words">
                  error.message: {supabaseFeedback.msg}
                </div>
              </>
            )}
          </div>
        )}

        <div
          className={`grid grid-cols-1 ${
            isTabbedMode ? 'md:grid-cols-12 gap-4 sm:gap-5' : 'lg:grid-cols-12 gap-5'
          } items-stretch`}
        >
          {/* Chart 1: Solar Irradiance (kWh/m2) */}
          <div
            className={`${
              isTabbedMode ? 'md:col-span-6' : 'lg:col-span-4'
            } bg-white border border-[#1B3B2B]/10 rounded-2xl p-5 sm:p-6 shadow-[0_6px_24px_rgba(27,59,43,0.06)] hover:shadow-[0_10px_30px_rgba(27,59,43,0.09)] transition-shadow flex flex-col justify-between`}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700">
                  <Sun className="w-4 h-4 text-amber-600" />
                  <span>{isAr ? 'التنبؤ اليومي · الشعاع الشمسي' : 'Daily Solar Irradiance'}</span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
                  <span className="text-3xl font-extrabold text-[#1B3B2B] font-mono-tabular leading-none">
                    {loading ? '—' : activeDay?.solarKwh.toFixed(2)}
                  </span>
                  <span className="text-xs font-semibold text-[#1B3B2B]/60 font-mono-tabular">
                    kWh/m²
                  </span>
                  <span className="text-xs font-bold text-amber-700 font-mono-tabular">
                    · {loading ? '—' : activeDay?.solarMj.toFixed(1)} MJ/m²
                  </span>
                </div>
              </div>
              <span className="text-xs text-[#1B3B2B]/65 font-bold whitespace-nowrap">
                {activeDay ? (isAr ? activeDay.dayLabelAr : activeDay.dayLabelEn) : ''}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2.5 items-end h-32 pt-2">
              {forecast.map((pt, idx) => {
                const heightPct = Math.max(14, Math.round((pt.solarKwh / maxSolar) * 100));
                const isActive = idx === hoveredIdx;
                return (
                  <button
                    key={pt.date}
                    type="button"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                    className="flex flex-col items-center justify-end h-full gap-1.5 group cursor-pointer focus:outline-none"
                  >
                    <span className={`text-[10px] font-mono-tabular ${isActive ? 'font-extrabold text-[#1B3B2B]' : 'text-[#1B3B2B]/70 group-hover:text-[#1B3B2B]'}`}>
                      {pt.solarKwh.toFixed(1)}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t-lg transition-all ${
                          isActive
                            ? 'bg-gradient-to-t from-[#B45309] via-[#D97706] to-[#FBBF24] shadow-[0_4px_12px_rgba(217,119,6,0.28)]'
                            : 'bg-gradient-to-t from-amber-600/40 to-amber-400/55 group-hover:from-amber-600/65 group-hover:to-amber-400/80'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] whitespace-nowrap ${
                        isActive ? 'font-extrabold text-[#1B3B2B]' : 'text-[#1B3B2B]/60'
                      }`}
                    >
                      {isAr ? pt.dayLabelAr : pt.dayLabelEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chart 2: Precipitation / Rainfall (mm) */}
          <div
            className={`${
              isTabbedMode ? 'md:col-span-6' : 'lg:col-span-4'
            } bg-white border border-[#1B3B2B]/10 rounded-2xl p-5 sm:p-6 shadow-[0_6px_24px_rgba(27,59,43,0.06)] hover:shadow-[0_10px_30px_rgba(27,59,43,0.09)] transition-shadow flex flex-col justify-between`}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                  <CloudRain className="w-4 h-4 text-emerald-700" />
                  <span>{isAr ? 'التنبؤ اليومي · معدل الهطول المطري' : 'Daily Rainfall Forecast'}</span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
                  <span className="text-3xl font-extrabold text-[#1B3B2B] font-mono-tabular leading-none">
                    {loading ? '—' : activeDay?.rainMm.toFixed(1)}
                  </span>
                  <span className="text-xs font-semibold text-[#1B3B2B]/60 font-mono-tabular">
                    mm
                  </span>
                  <span className="text-xs text-[#1B3B2B]/65 font-semibold font-mono-tabular">
                    · {activeDay?.humidity ?? '--'}% RH
                  </span>
                </div>
              </div>
              <span className="text-xs text-[#1B3B2B]/65 font-bold font-mono-tabular whitespace-nowrap">
                {activeDay ? `${activeDay.tempMin}° / ${activeDay.tempMax}°C` : ''}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2.5 items-end h-32 pt-2">
              {forecast.map((pt, idx) => {
                const heightPct = Math.max(10, Math.round((pt.rainMm / maxRain) * 100));
                const isActive = idx === hoveredIdx;
                return (
                  <button
                    key={pt.date}
                    type="button"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                    className="flex flex-col items-center justify-end h-full gap-1.5 group cursor-pointer focus:outline-none"
                  >
                    <span className={`text-[10px] font-mono-tabular ${isActive ? 'font-extrabold text-[#1B3B2B]' : 'text-[#1B3B2B]/70 group-hover:text-[#1B3B2B]'}`}>
                      {pt.rainMm.toFixed(1)}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t-lg transition-all ${
                          isActive
                            ? 'bg-gradient-to-t from-[#1B3B2B] via-[#047857] to-[#10B981] shadow-[0_4px_12px_rgba(27,59,43,0.28)]'
                            : 'bg-gradient-to-t from-[#1B3B2B]/35 to-emerald-500/45 group-hover:from-[#1B3B2B]/60 group-hover:to-emerald-500/75'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] whitespace-nowrap ${
                        isActive ? 'font-extrabold text-[#1B3B2B]' : 'text-[#1B3B2B]/60'
                      }`}
                    >
                      {isAr ? pt.dayLabelAr : pt.dayLabelEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 3: Predictive Solar & Irrigation Operation Recommendation */}
          {viewScope === 'all' && (
          <div className="lg:col-span-4 deep-forest-surface text-white rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                  <Compass className="w-4 h-4" />
                  <span>
                    {isAr
                      ? 'توصية التشغيل التنبؤي للطاقة والري'
                      : 'Predictive Solar & Irrigation Guidance'}
                  </span>
                </div>
                <span className="text-xs font-mono-tabular text-emerald-200">
                  {recommendation.solarEfficiencyPct}% {isAr ? 'كفاءة شمسية' : 'Solar Eff.'}
                </span>
              </div>

              <div className="space-y-3 text-sm">
                <div className="bg-white/10 rounded-xl p-3">
                  <div className="text-xs text-amber-300 font-semibold mb-0.5">
                    {isAr ? 'نافذة الضخ الشمسي' : 'Solar Pumping Window'}
                  </div>
                  <p className="text-xs sm:text-[13px] text-white/95 leading-relaxed">
                    {isAr ? recommendation.solarWindowAr : recommendation.solarWindowEn}
                  </p>
                </div>

                <div className="bg-white/10 rounded-xl p-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-emerald-300 font-semibold mb-0.5">
                    <span className="flex items-center gap-1">
                      <Droplets className="w-3.5 h-3.5" />
                      {isAr ? 'برنامج الري المقترح' : 'Irrigation Schedule'}
                    </span>
                    <span className="font-mono-tabular">
                      {isAr
                        ? `وفر مياه ${recommendation.waterSavingPct}%`
                        : `${recommendation.waterSavingPct}% water saved`}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-white/95 leading-relaxed">
                    {isAr ? recommendation.irrigationActionAr : recommendation.irrigationActionEn}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-white/15 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-emerald-200">
                  {isAr ? 'التقرير المتكامل (نهار · ليل)' : 'Dual Report (Day · Night)'}
                </span>
                <button
                  type="button"
                  onClick={onOpenAdvisorySection}
                  className="text-emerald-300 hover:text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer underline underline-offset-2"
                >
                  {isAr ? 'الوقاية' : 'Advisories'}
                </button>
              </div>
              {renderDualBriefingBoxes({ stacked: true })}
            </div>
          </div>
          )}
        </div>

        {/* Syria Agricultural Risk Indicators Card */}
        <div className="mt-6 bg-white/85 backdrop-blur-xs border border-[#1B3B2B]/10 rounded-2xl p-5 sm:p-6 shadow-[0_8px_28px_rgba(27,59,43,0.06)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl gloss-emerald text-white flex items-center justify-center shrink-0 shadow-xs">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#1B3B2B]">
                  {isAr
                    ? `مؤشرات المخاطر الزراعية لسوريا — ${selectedGov.nameAr}`
                    : `Syria Agricultural Risk Indicators — ${selectedGov.nameEn}`}
                </h2>
                <p className="text-[11px] text-[#1B3B2B]/65">
                  {isAr
                    ? `حساب تلقائي للعجز المائي (ET₀ - الهطول)، انحراف الأمطار التراكمي، تنبيهات الصقيع/الحرارة، وطاقة الضخ لليوم (${activeDay?.date || '—'})`
                    : `Live computation of water deficit (ET₀ - Precip), cumulative rain anomaly, frost/heat alerts, and solar pumping yield (${activeDay?.date || '—'})`}
                </p>
              </div>
            </div>
            <span className="text-[11px] font-mono-tabular font-bold text-[#1B3B2B]/75">
              {activeDay
                ? `ET₀: ${activeDay.et0Mm.toFixed(2)} mm · Rain: ${activeDay.rainMm.toFixed(1)} mm`
                : ''}
            </span>
          </div>

          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              isTabbedMode ? 'gap-4 sm:gap-5' : 'lg:grid-cols-4 gap-4'
            } items-stretch`}
          >
            {/* 1. Daily Water Deficit = et0_fao_evapotranspiration - precipitation_sum */}
            <div className="p-5 rounded-2xl bg-white border border-[#1B3B2B]/10 shadow-[0_6px_22px_rgba(27,59,43,0.06)] hover:shadow-[0_10px_28px_rgba(27,59,43,0.09)] transition-shadow flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-amber-800">
                  <span className="flex items-center gap-1.5">
                    <Droplets className="w-4 h-4 text-amber-600" />
                    {isAr ? 'العجز المائي اليومي' : 'Daily Water Deficit'}
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold font-mono-tabular text-[#1B3B2B] leading-none">
                    {loading
                      ? '—'
                      : `${agriRiskIndicators.dailyWaterDeficit > 0 ? '+' : ''}${agriRiskIndicators.dailyWaterDeficit.toFixed(2)}`}
                  </span>
                  <span className="text-xs font-semibold text-[#1B3B2B]/65">
                    {isAr ? 'mm/يوم' : 'mm/day'}
                  </span>
                </div>
              </div>
              <p className="mt-3 pt-2.5 border-t border-[#1B3B2B]/8 text-[11px] text-[#1B3B2B]/70 leading-relaxed">
                {agriRiskIndicators.dailyWaterDeficit > 0
                  ? isAr
                    ? `عجز يتطلب تعويض ري · متوسط 7 أيام: ${agriRiskIndicators.avg7DayDeficit} mm/يوم`
                    : `Irrigation needed · 7-day avg: ${agriRiskIndicators.avg7DayDeficit} mm/day`
                  : isAr
                    ? `توازن/فائض مطري اليوم · متوسط 7 أيام: ${agriRiskIndicators.avg7DayDeficit} mm/يوم`
                    : `Rainfall surplus today · 7-day avg: ${agriRiskIndicators.avg7DayDeficit} mm/day`}
              </p>
            </div>

            {/* 2. Cumulative Rainfall Deviation % vs Saved Supabase Years */}
            <div className="p-5 rounded-2xl bg-white border border-[#1B3B2B]/10 shadow-[0_6px_22px_rgba(27,59,43,0.06)] hover:shadow-[0_10px_28px_rgba(27,59,43,0.09)] transition-shadow flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-800">
                  <span className="flex items-center gap-1.5">
                    <CloudRain className="w-4 h-4 text-emerald-700" />
                    {isAr ? 'انحراف الأمطار التراكمية' : 'Cumulative Rain Deviation'}
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold font-mono-tabular text-[#1B3B2B] leading-none">
                    {rainBaselineLoading
                      ? '...'
                      : agriRiskIndicators.rainDeviationPct !== null
                        ? `${agriRiskIndicators.rainDeviationPct > 0 ? '+' : ''}${agriRiskIndicators.rainDeviationPct}%`
                        : '—'}
                  </span>
                </div>
              </div>
              {rainBaselineError ? (
                <p className="mt-3 pt-2.5 border-t border-[#1B3B2B]/8 text-[11px] text-red-700 font-semibold break-words">
                  {rainBaselineError.code}: {rainBaselineError.message}
                </p>
              ) : (
                <p className="mt-3 pt-2.5 border-t border-[#1B3B2B]/8 text-[11px] text-[#1B3B2B]/70 leading-relaxed font-mono-tabular">
                  {agriRiskIndicators.baselineCumulativeRain !== null
                    ? isAr
                      ? `7 أيام: ${agriRiskIndicators.cumulativeForecastRain} mm مقابل متوسط ${agriRiskIndicators.baselineCumulativeRain} mm (${agriRiskIndicators.matchedYearsList.join('، ')})`
                      : `7-day: ${agriRiskIndicators.cumulativeForecastRain} mm vs ${agriRiskIndicators.baselineCumulativeRain} mm avg (${agriRiskIndicators.matchedYearsList.join(', ')})`
                    : isAr
                      ? `التراكمي 7 أيام: ${agriRiskIndicators.cumulativeForecastRain} mm · لا توجد سنوات مطابقة محفوظة في Supabase بعد`
                      : `7-day total: ${agriRiskIndicators.cumulativeForecastRain} mm · No matching years saved in Supabase yet`}
                </p>
              )}
            </div>

            {/* 3. Automatic Frost (<= 2C) & Heat Stress (>= 35C) Alerts */}
            <div
              className={`p-5 rounded-2xl border shadow-[0_6px_22px_rgba(27,59,43,0.06)] hover:shadow-[0_10px_28px_rgba(27,59,43,0.09)] transition-shadow flex flex-col justify-between ${
                agriRiskIndicators.frostDays.length > 0 ||
                agriRiskIndicators.heatDays.length > 0
                  ? 'bg-red-50/60 border-red-200/85'
                  : 'bg-white border-[#1B3B2B]/10'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#052E1C]">
                  <span className="flex items-center gap-1.5">
                    {agriRiskIndicators.frostDays.length > 0 ? (
                      <Snowflake className="w-4 h-4 text-sky-600" />
                    ) : agriRiskIndicators.heatDays.length > 0 ? (
                      <Flame className="w-4 h-4 text-red-600" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-emerald-700" />
                    )}
                    {isAr ? 'تنبيه الصقيع والإجهاد الحراري' : 'Frost & Heat Stress Alerts'}
                  </span>
                </div>

                <div className="mt-2 space-y-1 text-xs font-bold">
                  {agriRiskIndicators.frostDays.length > 0 && (
                    <div className="text-sky-900 flex items-center gap-1">
                      <Snowflake className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>
                        {isAr
                          ? `تنبيه صقيع (${agriRiskIndicators.frostDays.length} يوم ≤ 2°C · أدناها ${agriRiskIndicators.minUpcomingTemp}°C)`
                          : `Frost Alert (${agriRiskIndicators.frostDays.length}d ≤ 2°C · min ${agriRiskIndicators.minUpcomingTemp}°C)`}
                      </span>
                    </div>
                  )}
                  {agriRiskIndicators.heatDays.length > 0 && (
                    <div className="text-red-800 flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      <span>
                        {isAr
                          ? `إجهاد حراري (${agriRiskIndicators.heatDays.length} يوم ≥ 35°C · أعلاها ${agriRiskIndicators.maxUpcomingTemp}°C)`
                          : `Heat Stress (${agriRiskIndicators.heatDays.length}d ≥ 35°C · max ${agriRiskIndicators.maxUpcomingTemp}°C)`}
                      </span>
                    </div>
                  )}
                  {agriRiskIndicators.frostDays.length === 0 &&
                    agriRiskIndicators.heatDays.length === 0 && (
                      <div className="text-emerald-800 text-sm font-extrabold">
                        {isAr ? 'نطاق حراري آمن' : 'Thermal Range Safe'}
                      </div>
                    )}
                </div>

                {/* Responsive 140px SVG Thermometer (-5°C to 45°C, 4°C Frost Threshold, 7-Day Min Indicator) */}
                {(() => {
                  const minScale = -5;
                  const maxScale = 45;
                  const span = maxScale - minScale;
                  const svgW = 240;
                  const svgH = 140;
                  const padT = 12;
                  const padB = 14;
                  const trackH = svgH - padT - padB;
                  const tubeX = 52;
                  const tubeW = 14;
                  const tubeCenterX = tubeX + tubeW / 2;

                  const clampTemp = (t: number) => Math.max(minScale, Math.min(maxScale, t));
                  const yForTemp = (t: number) =>
                    padT + ((maxScale - clampTemp(t)) / span) * trackH;

                  const yFrost4 = yForTemp(4);
                  const min7d = agriRiskIndicators.minUpcomingTemp;
                  const max7d = agriRiskIndicators.maxUpcomingTemp;
                  const yMin = min7d !== null ? yForTemp(min7d) : null;
                  const yMax = max7d !== null ? yForTemp(max7d) : null;

                  const ticks = [45, 35, 25, 15, 4, -5];
                  const minColor =
                    min7d === null
                      ? '#64748B'
                      : min7d <= 2
                        ? '#DC2626'
                        : min7d <= 4
                          ? '#EA580C'
                          : '#0284C7';

                  let calloutY = yMin !== null ? Math.max(22, Math.min(116, yMin)) : 60;
                  if (yMin !== null && Math.abs(calloutY - yFrost4) < 24) {
                    calloutY = Math.max(22, yFrost4 - 28);
                  }
                  const frostLabelAbove = calloutY <= yFrost4 - 30;

                  return (
                    <div dir="ltr" className="mt-2.5 rounded-lg bg-white/80 border border-[#052E1C]/10 px-2 py-1">
                      <svg
                        viewBox={`0 0 ${svgW} ${svgH}`}
                        preserveAspectRatio="xMidYMid meet"
                        role="img"
                        aria-label={
                          isAr
                            ? 'مقياس حرارة من -5 إلى 45 درجة مئوية مع عتبة الصقيع عند 4 درجات ومؤشر أدنى صغرى لسبعة أيام'
                            : 'Thermometer gauge from -5°C to 45°C with 4°C frost threshold and 7-day minimum indicator'
                        }
                        className="w-full h-[140px] block select-none"
                      >
                        <defs>
                          <linearGradient id="thermo-range-grad" x1="0" y1="1" x2="0" y2="0">
                            <stop offset="0%" stopColor="#0284C7" />
                            <stop offset="22%" stopColor="#10B981" />
                            <stop offset="75%" stopColor="#F59E0B" />
                            <stop offset="100%" stopColor="#DC2626" />
                          </linearGradient>
                        </defs>

                        {/* Scale Ticks (-5°C to 45°C) */}
                        {ticks.map((tick) => {
                          const y = yForTemp(tick);
                          const isFrostTick = tick === 4;
                          return (
                            <g key={`thermo-tick-${tick}`}>
                              <line
                                x1={tubeX - 6}
                                x2={tubeX - 1}
                                y1={y}
                                y2={y}
                                stroke={isFrostTick ? '#0284C7' : 'rgba(5, 46, 28, 0.35)'}
                                strokeWidth={isFrostTick ? '1.4' : '1'}
                              />
                              <text
                                x={tubeX - 9}
                                y={y + 3}
                                textAnchor="end"
                                fontSize="8.5"
                                fontWeight={isFrostTick ? '800' : '600'}
                                fill={isFrostTick ? '#0369A1' : 'rgba(5, 46, 28, 0.65)'}
                              >
                                {tick}°
                              </text>
                            </g>
                          );
                        })}

                        {/* Thermometer Outer Track */}
                        <rect
                          x={tubeX}
                          y={padT}
                          width={tubeW}
                          height={trackH}
                          rx={tubeW / 2}
                          fill="rgba(5, 46, 28, 0.08)"
                          stroke="rgba(5, 46, 28, 0.16)"
                          strokeWidth="1"
                        />

                        {/* 7-Day Temperature Span Highlight inside Tube */}
                        {yMin !== null && yMax !== null && (
                          <rect
                            x={tubeX + 2}
                            y={Math.min(yMax, yMin)}
                            width={tubeW - 4}
                            height={Math.max(4, Math.abs(yMin - yMax))}
                            rx={(tubeW - 4) / 2}
                            fill="url(#thermo-range-grad)"
                            opacity="0.88"
                          />
                        )}

                        {/* Dashed 4°C Frost Threshold Line */}
                        <line
                          x1={tubeX - 4}
                          x2={svgW - 6}
                          y1={yFrost4}
                          y2={yFrost4}
                          stroke="#0284C7"
                          strokeWidth="1.4"
                          strokeDasharray="4 3"
                        />
                        <text
                          x={svgW - 6}
                          y={frostLabelAbove ? yFrost4 - 4 : yFrost4 + 10}
                          textAnchor="end"
                          fontSize="8.5"
                          fontWeight="700"
                          fill="#0369A1"
                        >
                          {isAr ? 'عتبة الصقيع 4°C' : 'Frost Threshold 4°C'}
                        </text>

                        {/* 7-Day Minimum Temperature Indicator */}
                        {yMin !== null && min7d !== null && (
                          <g>
                            <line
                              x1={tubeCenterX}
                              x2={tubeX + tubeW + 10}
                              y1={yMin}
                              y2={yMin}
                              stroke={minColor}
                              strokeWidth="1.6"
                            />
                            <line
                              x1={tubeX + tubeW + 10}
                              x2={tubeX + tubeW + 22}
                              y1={yMin}
                              y2={calloutY}
                              stroke={minColor}
                              strokeWidth="1.3"
                            />
                            <circle
                              cx={tubeCenterX}
                              cy={yMin}
                              r="5"
                              fill={minColor}
                              stroke="#FFFFFF"
                              strokeWidth="1.8"
                            />
                            <rect
                              x={tubeX + tubeW + 22}
                              y={calloutY - 14}
                              width={svgW - (tubeX + tubeW + 28)}
                              height="28"
                              rx="6"
                              fill="#FFFFFF"
                              stroke={minColor}
                              strokeWidth="1.2"
                            />
                            <text
                              x={tubeX + tubeW + 28}
                              y={calloutY - 3}
                              textAnchor="start"
                              fontSize="8"
                              fontWeight="700"
                              fill="rgba(5, 46, 28, 0.72)"
                            >
                              {isAr ? 'أدنى صغرى (7 أيام)' : '7-Day Min Temp'}
                            </text>
                            <text
                              x={tubeX + tubeW + 28}
                              y={calloutY + 9}
                              textAnchor="start"
                              fontSize="10.5"
                              fontWeight="800"
                              fill={minColor}
                            >
                              {min7d}°C
                            </text>
                          </g>
                        )}
                      </svg>
                    </div>
                  );
                })()}
              </div>
              <p className="mt-2 text-[11px] text-[#052E1C]/70 font-mono-tabular">
                {agriRiskIndicators.frostDays.length > 0
                  ? `${isAr ? 'تواريخ الصقيع:' : 'Frost dates:'} ${agriRiskIndicators.frostDays.map((d) => d.date).join(', ')}`
                  : agriRiskIndicators.heatDays.length > 0
                    ? `${isAr ? 'تواريخ الذروة:' : 'Heat dates:'} ${agriRiskIndicators.heatDays.map((d) => d.date).join(', ')}`
                    : isAr
                      ? `مدى 7 أيام: ${agriRiskIndicators.minUpcomingTemp ?? '--'}°C إلى ${agriRiskIndicators.maxUpcomingTemp ?? '--'}°C (العتبات ≤2°C / ≥35°C)`
                      : `7-day span: ${agriRiskIndicators.minUpcomingTemp ?? '--'}°C to ${agriRiskIndicators.maxUpcomingTemp ?? '--'}°C (≤2°C / ≥35°C)`}
              </p>

              {forecastSource === 'live' &&
                !loading &&
                agriRiskIndicators.minUpcomingTemp !== null &&
                agriRiskIndicators.minUpcomingTemp < 2 && (
                  <div className="mt-2.5 pt-2 border-t border-red-200/80 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-red-800">
                      {isAr
                        ? 'تنبيه فوري مفعّل (< 2°C)'
                        : 'Instant alert active (< 2°C)'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const played = playFrostAlertChime();
                        const guidance = getFrostPreventiveGuidance(forecast);
                        setFrostAlertPopup({
                          govNameAr: selectedGov.nameAr,
                          govNameEn: selectedGov.nameEn,
                          minTemp: agriRiskIndicators.minUpcomingTemp as number,
                          dates: forecast.filter((d) => d.tempMin < 2).map((d) => d.date),
                          adviceAr: guidance.adviceAr,
                          adviceEn: guidance.adviceEn,
                          audioPlayed: played,
                        });
                      }}
                      className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <Volume2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{isAr ? 'تنبيه صوتي' : 'Play Alert'}</span>
                    </button>
                  </div>
                )}
            </div>

            {/* 4. Solar Energy Available for Pumping = shortwave_radiation_sum * 0.2778 */}
            <div className="p-5 rounded-2xl bg-white border border-[#1B3B2B]/10 shadow-[0_6px_22px_rgba(27,59,43,0.06)] hover:shadow-[0_10px_28px_rgba(27,59,43,0.09)] transition-shadow flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-amber-800">
                  <span className="flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-amber-600" />
                    {isAr ? 'الطاقة الشمسية المتاحة للضخ' : 'Available Solar Pumping'}
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold text-[#1B3B2B] font-mono-tabular leading-none">
                    {loading ? '—' : agriRiskIndicators.dailyPumpingKwh.toFixed(2)}
                  </span>
                  <span className="text-xs font-semibold text-[#1B3B2B]/65 font-mono-tabular">
                    kWh/m²
                  </span>
                </div>
              </div>
              <p className="mt-3 pt-2.5 border-t border-[#1B3B2B]/8 text-[11px] text-[#1B3B2B]/70 leading-relaxed font-mono-tabular">
                {activeDay
                  ? `${activeDay.solarMj.toFixed(1)} MJ/m² × 0.2778 · ${isAr ? 'متوسط 7 أيام' : '7d avg'}: ${agriRiskIndicators.avg7DayPumpingKwh.toFixed(2)} kWh/m²`
                  : ''}
              </p>
            </div>
          </div>

          {/* Dedicated Rain & Water Deficit Balance Card (7-Day Coverage Tiers) */}
          {(() => {
            const bal = agriRiskIndicators.rainWaterBalance;
            const tierCardClass =
              bal.tier === 'full'
                ? 'bg-emerald-50/80 border-emerald-200'
                : bal.tier === 'partial'
                  ? 'bg-amber-50/80 border-amber-200'
                  : 'bg-red-50/80 border-red-200';
            const tierBadgeClass =
              bal.tier === 'full'
                ? 'bg-emerald-700 text-white'
                : bal.tier === 'partial'
                  ? 'bg-amber-600 text-white'
                  : 'bg-red-700 text-white';
            const tierTextClass =
              bal.tier === 'full'
                ? 'text-emerald-900'
                : bal.tier === 'partial'
                  ? 'text-amber-900'
                  : 'text-red-900';
            const tierBarClass =
              bal.tier === 'full'
                ? 'bg-emerald-600'
                : bal.tier === 'partial'
                  ? 'bg-amber-500'
                  : 'bg-red-600';

            return (
              <div className={`mt-5 p-5 rounded-2xl border shadow-[0_6px_22px_rgba(27,59,43,0.06)] ${tierCardClass}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <CloudRain className="w-4 h-4 text-emerald-700 shrink-0" />
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#1B3B2B]">
                        {isAr
                          ? 'توازن المطر والعجز المائي (7 أيام)'
                          : 'Rain & Water Deficit Balance (7 Days)'}
                      </h3>
                      <span
                        className={`text-[11px] font-mono-tabular font-extrabold px-2.5 py-0.5 rounded-lg ${tierBadgeClass}`}
                      >
                        {loading ? '—' : `${bal.coveragePct}%`}
                      </span>
                    </div>
                    <p className={`text-xs sm:text-sm font-extrabold ${tierTextClass}`}>
                      {loading ? '—' : isAr ? bal.statusAr : bal.statusEn}
                    </p>
                  </div>

                  <div className="sm:text-end font-mono-tabular text-xs text-[#1B3B2B]/85 shrink-0">
                    <div className="font-bold">
                      {isAr ? 'الهطول التراكمي:' : '7d Rain:'}{' '}
                      {loading ? '—' : `${agriRiskIndicators.cumulativeForecastRain} mm`}
                    </div>
                    <div className="text-[11px] text-[#1B3B2B]/65">
                      {isAr ? 'الاحتياج التبخري ET₀:' : '7d ET₀:'}{' '}
                      {loading ? '—' : `${agriRiskIndicators.cumulativeForecastEt0} mm`}
                    </div>
                  </div>
                </div>

                <div className="mt-3.5 h-2.5 w-full rounded-full bg-white border border-[#1B3B2B]/10 overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, loading ? 0 : bal.coveragePct)}%` }}
                    className={`h-full rounded-full transition-all ${tierBarClass}`}
                  />
                </div>
              </div>
            );
          })()}

          {/* Always-Visible Vertical Bar Charts inside Syria Agricultural Risk Indicators Card */}
          <div
            className={`mt-5 pt-5 border-t border-[#1B3B2B]/10 grid grid-cols-1 ${
              isTabbedMode ? 'xl:grid-cols-2' : 'lg:grid-cols-3'
            } gap-5`}
          >
            {/* Bar Chart 1: 7-Day Daily Water Deficit (ET0 - Precip, mm/day) */}
            <div className="p-5 rounded-2xl bg-white border border-[#1B3B2B]/10 shadow-[0_6px_22px_rgba(27,59,43,0.06)] hover:shadow-[0_10px_28px_rgba(27,59,43,0.09)] transition-shadow flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#1B3B2B] flex items-center gap-1.5">
                    <Droplets className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      {isAr
                        ? 'العجز المائي اليومي للأيام السبعة القادمة (ET₀ − الهطول)'
                        : '7-Day Daily Water Deficit (ET₀ − Precip)'}
                    </span>
                  </h3>
                  <p className="text-[11px] text-[#052E1C]/65 mt-0.5">
                    {isAr
                      ? 'القيم الموجبة تعني عجزاً مائياً (mm/يوم) والسالبة تعني فائضاً مطرياً'
                      : 'Positive values indicate water deficit (mm/day); negative means rain surplus'}
                  </p>
                </div>
                <span className="text-[11px] font-mono-tabular font-bold text-[#052E1C]/75">
                  {isAr ? 'الوحدة: mm/يوم' : 'Unit: mm/day'}
                </span>
              </div>

              {(() => {
                const bars = agriRiskIndicators.deficitBars;
                const width = 420;
                const height = 188;
                const padL = 34;
                const padR = 12;
                const padT = 22;
                const padB = 46;
                const plotW = width - padL - padR;
                const plotH = height - padT - padB;
                const values = bars.map((b) => b.deficit);
                const maxPos = Math.max(2, ...values, 0);
                const minNeg = Math.min(0, ...values);
                const span = Math.max(1, maxPos - minNeg);
                const yFor = (val: number) =>
                  padT + ((maxPos - val) / span) * plotH;
                const yZero = yFor(0);
                const slotW = bars.length > 0 ? plotW / bars.length : plotW / 7;
                const barW = Math.min(30, Math.max(16, slotW * 0.56));
                const ticks = [
                  ...(yZero - yFor(maxPos) >= 14 ? [maxPos] : []),
                  0,
                  ...(minNeg < 0 && yFor(minNeg) - yZero >= 14 ? [minNeg] : []),
                ];

                return (
                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${width} ${height}`}
                      className="w-full min-w-[320px] h-48 select-none"
                    >
                      {/* Top, Zero, Bottom Gridlines */}
                      {ticks.map((tickVal, tIdx) => {
                        const y = yFor(tickVal);
                        return (
                          <g key={`def-tick-${tIdx}`}>
                            <line
                              x1={padL}
                              x2={width - padR}
                              y1={y}
                              y2={y}
                              stroke={tickVal === 0 ? 'rgba(5, 46, 28, 0.35)' : 'rgba(5, 46, 28, 0.1)'}
                              strokeDasharray={tickVal === 0 ? undefined : '3 3'}
                            />
                            <text
                              x={padL - 6}
                              y={y + 3}
                              textAnchor="end"
                              fontSize="9.5"
                              fill="rgba(5, 46, 28, 0.6)"
                            >
                              {tickVal.toFixed(1)}
                            </text>
                          </g>
                        );
                      })}

                      {bars.map((b, i) => {
                        const cx = padL + slotW * (i + 0.5);
                        const yVal = yFor(b.deficit);
                        const isPos = b.deficit >= 0;
                        const yTop = isPos ? yVal : yZero;
                        const barH = Math.max(3, Math.abs(yVal - yZero));
                        const isActive = i === hoveredIdx;
                        const fill = isPos
                          ? isActive
                            ? '#B45309'
                            : '#D97706'
                          : isActive
                            ? '#1B3B2B'
                            : '#059669';
                        const valueLabelY = isPos
                          ? Math.max(11, yTop - 5)
                          : Math.min(padT + plotH + 12, yZero + barH + 11);

                        return (
                          <g
                            key={b.date || `def-${i}`}
                            onMouseEnter={() => setHoveredIdx(i)}
                            onClick={() => setHoveredIdx(i)}
                            className="cursor-pointer"
                          >
                            <path
                              d={roundedBarPath(cx - barW / 2, yTop, barW, barH, 6, isPos)}
                              fill={fill}
                              fillOpacity={isActive ? 1 : 0.88}
                            />
                            <text
                              x={cx}
                              y={valueLabelY}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill={isPos ? '#92400E' : '#1B3B2B'}
                            >
                              {b.deficit > 0 ? `+${b.deficit.toFixed(1)}` : b.deficit.toFixed(1)}
                            </text>
                            <text
                              x={cx}
                              y={height - 20}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight={isActive ? '700' : '600'}
                              fill={isActive ? '#052E1C' : 'rgba(5, 46, 28, 0.7)'}
                            >
                              {b.label}
                            </text>
                            <text
                              x={cx}
                              y={height - 7}
                              textAnchor="middle"
                              fontSize="8.5"
                              fill="rgba(5, 46, 28, 0.5)"
                            >
                              {b.date ? b.date.slice(5) : ''}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                );
              })()}
            </div>

            {/* Bar Chart 2: Period Rainfall Total (Dec 12-18) rolling 5-year baseline vs current year */}
            <div className="p-5 rounded-2xl bg-white border border-[#1B3B2B]/10 shadow-[0_6px_22px_rgba(27,59,43,0.06)] hover:shadow-[0_10px_28px_rgba(27,59,43,0.09)] transition-shadow flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#1B3B2B] flex items-center gap-1.5">
                    <CloudRain className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      {(() => {
                        const cy = new Date().getFullYear();
                        const sy = cy - 5;
                        const ey = cy - 1;
                        return isAr
                          ? `مجموع أمطار الفترة (12-12 إلى 12-18): ${sy}–${ey} مقابل ${cy}`
                          : `Dec 12–18 Rainfall Total: ${sy}–${ey} vs ${cy} Current`;
                      })()}
                    </span>
                  </h3>
                  <p className="text-[11px] text-[#052E1C]/65 mt-0.5">
                    {(() => {
                      const cy = new Date().getFullYear();
                      return isAr
                        ? `مقارنة مرجع السنوات الخمس (${cy - 5}–${cy - 1}) المحفوظة في Supabase مع التوقع الحالي لعام ${cy}`
                        : `5-year rolling Supabase reference (${cy - 5}–${cy - 1}) vs current ${cy} forecast`;
                    })()}
                  </p>
                </div>
                <span className="text-[11px] font-mono-tabular font-bold text-[#052E1C]/75">
                  {isAr ? 'الوحدة: mm' : 'Unit: mm'}
                </span>
              </div>

              {userRole === 'admin' && !agriRiskIndicators.hasSyncedDecBaseline && !rainBaselineLoading && (
                <div className="mb-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {(() => {
                      const cy = new Date().getFullYear();
                      const sy = cy - 5;
                      const ey = cy - 1;
                      return isAr
                        ? `تنبيه: بيانات ${sy}–${ey} غير مزامنة بعد (تظهر بقيمة 0) — اضغط "مزامنة مرجع ديسمبر (${sy}–${ey})" في قسم الأرشيف التاريخي بالأسفل.`
                        : `Notice: ${sy}–${ey} baseline not synced yet (shown as 0) — click "Sync Dec Baseline (${sy}–${ey})" in Historical Archive below.`;
                    })()}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToTab?.('data_admin');
                      window.setTimeout(() => {
                        const el = document.getElementById('datahub-section');
                        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 80);
                    }}
                    className="px-2 py-0.5 rounded bg-amber-600 text-white font-bold text-[10px] cursor-pointer hover:bg-amber-700 whitespace-nowrap"
                  >
                    {isAr ? 'انتقال للمزامنة' : 'Go to Sync'}
                  </button>
                </div>
              )}

              {(() => {
                const bars = agriRiskIndicators.decemberPeriodBars;
                const width = 420;
                const height = 188;
                const padL = 34;
                const padR = 12;
                const padT = 22;
                const padB = 46;
                const plotW = width - padL - padR;
                const plotH = height - padT - padB;
                const maxVal = Math.max(10, ...bars.map((b) => b.rainMm));
                const yBase = padT + plotH;
                const slotW = plotW / bars.length;
                const barW = Math.min(34, Math.max(18, slotW * 0.56));

                return (
                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${width} ${height}`}
                      className="w-full min-w-[320px] h-48 select-none"
                    >
                      {[1, 0.5, 0].map((ratio, tIdx) => {
                        const y = padT + (1 - ratio) * plotH;
                        const val = (ratio * maxVal).toFixed(0);
                        return (
                          <g key={`rain-tick-${tIdx}`}>
                            <line
                              x1={padL}
                              x2={width - padR}
                              y1={y}
                              y2={y}
                              stroke={ratio === 0 ? 'rgba(5, 46, 28, 0.35)' : 'rgba(5, 46, 28, 0.1)'}
                              strokeDasharray={ratio === 0 ? undefined : '3 3'}
                            />
                            <text
                              x={padL - 6}
                              y={y + 3}
                              textAnchor="end"
                              fontSize="9.5"
                              fill="rgba(5, 46, 28, 0.6)"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}

                      {bars.map((b, i) => {
                        const cx = padL + slotW * (i + 0.5);
                        const barH =
                          b.rainMm > 0
                            ? Math.max(4, (b.rainMm / maxVal) * plotH)
                            : 3;
                        const yTop = yBase - barH;
                        const fill = b.isCurrent
                          ? '#1B3B2B'
                          : b.hasData
                            ? '#D97706'
                            : 'rgba(27, 59, 43, 0.16)';

                        return (
                          <g key={`dec-yr-${b.year}`}>
                            <path
                              d={roundedBarPath(cx - barW / 2, yTop, barW, barH, 6, true)}
                              fill={fill}
                              fillOpacity={b.isCurrent ? 1 : b.hasData ? 0.88 : 1}
                            />
                            <text
                              x={cx}
                              y={Math.max(11, yTop - 5)}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill={
                                b.isCurrent
                                  ? '#1B3B2B'
                                  : b.hasData
                                    ? '#92400E'
                                    : 'rgba(27, 59, 43, 0.55)'
                              }
                            >
                              {b.rainMm.toFixed(1)}
                            </text>
                            <text
                              x={cx}
                              y={height - 20}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="700"
                              fill="#1B3B2B"
                            >
                              {b.year}
                            </text>
                            <text
                              x={cx}
                              y={height - 7}
                              textAnchor="middle"
                              fontSize="8.5"
                              fontWeight={b.isCurrent ? '700' : '500'}
                              fill={
                                b.isCurrent
                                  ? '#059669'
                                  : b.hasData
                                    ? '#B45309'
                                    : 'rgba(27, 59, 43, 0.45)'
                              }
                            >
                              {b.isCurrent
                                ? isAr
                                  ? 'الحالي'
                                  : 'Current'
                                : b.hasData
                                  ? isAr
                                    ? 'مرجع'
                                    : 'Saved'
                                  : isAr
                                    ? 'غير مزامن'
                                    : 'Unsynced'}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                );
              })()}
            </div>

            {/* Bar Chart 3: 7-Day Frost Risk Index (Min Temp C) */}
            <div
              className={`${
                isTabbedMode ? 'xl:col-span-2' : ''
              } p-5 rounded-2xl bg-white border border-[#1B3B2B]/10 shadow-[0_6px_22px_rgba(27,59,43,0.06)] hover:shadow-[0_10px_28px_rgba(27,59,43,0.09)] transition-shadow flex flex-col justify-between`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#1B3B2B] flex items-center gap-1.5">
                    <Snowflake className="w-4 h-4 text-red-600 shrink-0" />
                    <span>
                      {isAr
                        ? 'مؤشر خطر الصقيع للأيام السبعة القادمة (الحرارة الصغرى °C)'
                        : '7-Day Frost Risk Index (Min Temp °C)'}
                    </span>
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 mt-1 text-[10.5px] font-semibold">
                    <span className="flex items-center gap-1 text-red-700">
                      <span className="w-2.5 h-2.5 rounded-sm bg-red-600 inline-block" />
                      {isAr ? '≤ 2°C تحذير صقيع' : '≤ 2°C Frost'}
                    </span>
                    <span className="flex items-center gap-1 text-orange-700">
                      <span className="w-2.5 h-2.5 rounded-sm bg-orange-500 inline-block" />
                      {isAr ? '2–4°C احترازي' : '2–4°C Precaution'}
                    </span>
                    <span className="flex items-center gap-1 text-red-700">
                      <span className="w-3.5 h-0.5 border-t-2 border-dashed border-red-600 inline-block" />
                      {isAr ? 'عتبة 2°C' : '2°C Line'}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-mono-tabular font-bold text-[#052E1C]/75">
                  °C
                </span>
              </div>

              {(() => {
                const bars = agriRiskIndicators.frostBars;
                const width = 420;
                const height = 188;
                const padL = 34;
                const padR = 14;
                const padT = 22;
                const padB = 46;
                const plotW = width - padL - padR;
                const plotH = height - padT - padB;
                const values = bars.map((b) => b.tempMin);
                const minNeg = Math.min(0, ...values);
                const maxVal = Math.max(8, 2, ...values);
                const span = Math.max(4, maxVal - minNeg);
                const yFor = (val: number) =>
                  padT + ((maxVal - val) / span) * plotH;
                const yZero = yFor(0);
                const yFrostLine = yFor(2);
                const slotW = bars.length > 0 ? plotW / bars.length : plotW / 7;
                const barW = Math.min(30, Math.max(16, slotW * 0.56));
                const ticks = [
                  ...(yZero - yFor(maxVal) >= 14 ? [maxVal] : []),
                  0,
                  ...(minNeg < 0 && yFor(minNeg) - yZero >= 14 ? [minNeg] : []),
                ];

                return (
                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${width} ${height}`}
                      className="w-full min-w-[320px] h-48 select-none"
                    >
                      {ticks.map((tickVal, tIdx) => {
                        const y = yFor(tickVal);
                        return (
                          <g key={`frost-tick-${tIdx}`}>
                            <line
                              x1={padL}
                              x2={width - padR}
                              y1={y}
                              y2={y}
                              stroke={tickVal === 0 ? 'rgba(5, 46, 28, 0.35)' : 'rgba(5, 46, 28, 0.1)'}
                              strokeDasharray={tickVal === 0 ? undefined : '3 3'}
                            />
                            <text
                              x={padL - 6}
                              y={y + 3}
                              textAnchor="end"
                              fontSize="9.5"
                              fill="rgba(5, 46, 28, 0.6)"
                            >
                              {tickVal}°
                            </text>
                          </g>
                        );
                      })}

                      {/* Bars */}
                      {bars.map((b, i) => {
                        const cx = padL + slotW * (i + 0.5);
                        const yVal = yFor(b.tempMin);
                        const isPos = b.tempMin >= 0;
                        const yTop = isPos ? yVal : yZero;
                        const barH = Math.max(3, Math.abs(yVal - yZero));
                        const isActive = i === hoveredIdx;
                        const isFrost = b.tempMin <= 2;
                        const isCaution = b.tempMin > 2 && b.tempMin <= 4;
                        const fill = isFrost
                          ? isActive
                            ? '#991B1B'
                            : '#DC2626'
                          : isCaution
                            ? isActive
                              ? '#B45309'
                              : '#D97706'
                            : isActive
                              ? '#1B3B2B'
                              : '#059669';
                        const labelColor = isFrost
                          ? '#991B1B'
                          : isCaution
                            ? '#92400E'
                            : '#1B3B2B';
                        const valueLabelY = isPos
                          ? Math.max(11, yTop - 5)
                          : Math.min(padT + plotH + 12, yZero + barH + 11);

                        return (
                          <g
                            key={b.date || `frost-${i}`}
                            onMouseEnter={() => setHoveredIdx(i)}
                            onClick={() => setHoveredIdx(i)}
                            className="cursor-pointer"
                          >
                            <path
                              d={roundedBarPath(cx - barW / 2, yTop, barW, barH, 6, isPos)}
                              fill={fill}
                              fillOpacity={isActive ? 1 : 0.88}
                            />
                            <text
                              x={cx}
                              y={valueLabelY}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill={labelColor}
                            >
                              {b.tempMin}°
                            </text>
                            <text
                              x={cx}
                              y={height - 20}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight={isActive ? '700' : '600'}
                              fill={isActive ? '#052E1C' : 'rgba(5, 46, 28, 0.7)'}
                            >
                              {b.label}
                            </text>
                            <text
                              x={cx}
                              y={height - 7}
                              textAnchor="middle"
                              fontSize="8.5"
                              fill="rgba(5, 46, 28, 0.5)"
                            >
                              {b.date ? b.date.slice(5) : ''}
                            </text>
                          </g>
                        );
                      })}

                      {/* Horizontal Red Dashed Frost Threshold Line at 2°C */}
                      <line
                        x1={padL}
                        x2={width - padR}
                        y1={yFrostLine}
                        y2={yFrostLine}
                        stroke="#DC2626"
                        strokeWidth="1.6"
                        strokeDasharray="5 4"
                      />
                      <text
                        x={width - padR}
                        y={yFrostLine - 4}
                        textAnchor="end"
                        fontSize="9"
                        fontWeight="700"
                        fill="#DC2626"
                      >
                        2°C
                      </text>
                    </svg>
                  </div>
                );
              })()}

              {/* Automatic Frost Preventive Recommendation Box */}
              {agriRiskIndicators.minUpcomingTemp !== null && (() => {
                const guidance = getFrostPreventiveGuidance(forecast);
                const level = guidance.level;
                const boxStyle =
                  level === 'frost'
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : level === 'caution'
                      ? 'bg-orange-50 border-orange-200 text-orange-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900';
                const titleText = isAr ? guidance.titleAr : guidance.titleEn;
                const adviceText = isAr ? guidance.adviceAr : guidance.adviceEn;

                return (
                  <div className={`mt-3 p-3 rounded-lg border text-[11px] leading-relaxed ${boxStyle}`}>
                    <div className="font-extrabold mb-0.5 flex items-center gap-1.5">
                      {level === 'frost' ? (
                        <Snowflake className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      ) : level === 'caution' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                      ) : (
                        <Droplets className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      )}
                      <span>{titleText}</span>
                    </div>
                    <p className="font-medium">{adviceText}</p>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        </>
        )}

        {/* Legacy Full-Stack Mode Extras (rendered via App tabs when viewScope !== 'all') */}
        {viewScope === 'all' && (
        <>
        {/* Farmer Solar Compass (180°) + Direct Engineer Consultation & WhatsApp/Telegram Alert Share */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7">
            <SolarCompassCard lang={lang} selectedGov={selectedGov} />
          </div>

          <div className="lg:col-span-5 deep-forest-surface text-white rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs font-bold text-emerald-300">
                {isAr
                  ? `التواصل السريع ومشاركة تحذير الصقيع — ${selectedGov.nameAr}`
                  : `Quick Consultation & Frost Alert Sharing — ${selectedGov.nameEn}`}
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                {isAr
                  ? 'استشر المهندس الزراعي أو شارك تحذير الصقيع'
                  : 'Consult an Agronomist or Share Frost Warning'}
              </h3>
              <p className="text-xs text-white/80 leading-relaxed">
                {isAr
                  ? 'شارك تحذير الصقيع عبر واتساب وتلغرام فقط برسالة موجزة من سطرين مع رابط يفتح نفس المحافظة مباشرة.'
                  : 'Share a concise 2-line frost warning exclusively via WhatsApp or Telegram with a direct link back to this governorate.'}
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onRequestEngineerConsult}
                className="w-full py-2.5 px-4 rounded-xl gloss-emerald text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm hover:opacity-95"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>
                  {isAr ? 'إرسال طلب استشارة للمهندس' : 'Send Consultation Request to Engineer'}
                </span>
              </button>

              <div className="pt-2 border-t border-white/15">
                <ShareSummaryBar
                  lang={lang}
                  shareLinks={shareLinks}
                  onShareLinkedIn={onShareLinkedIn}
                  onShareInstagram={onShareInstagram}
                  variant="dark"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Smart Crop & Fertilization Guide Card */}
        <SmartFertilizationCard
          lang={lang}
          selectedGov={selectedGov}
          forecast={forecast}
          activeDay={activeDay}
          loading={loading}
          onOpenAdvisorySection={onOpenAdvisorySection}
        />

        {/* Seasonal Yield Estimator Card */}
        <SeasonalYieldCard
          lang={lang}
          selectedGov={selectedGov}
          onSelectGov={onSelectGov}
          forecast={forecast}
          rainDeviationPct={agriRiskIndicators.rainDeviationPct}
          avg7DayDeficit={agriRiskIndicators.avg7DayDeficit}
          frostDaysCount={agriRiskIndicators.frostDays.length}
          loading={loading}
        />
        </>
        )}
      </div>
      )}

      {/* Instant Popup Notification when Live Open-Meteo API Min Temp < 2°C */}
      {frostAlertPopup && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed bottom-5 end-5 z-50 w-[min(92vw,390px)] rounded-2xl border border-red-300 bg-white shadow-2xl p-4 text-[#052E1C]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-red-700 font-extrabold text-sm">
              <Snowflake className="w-4 h-4 text-sky-600 shrink-0" aria-hidden="true" />
              <span>
                {isAr
                  ? `تحذير صقيع فوري (< 2°C) — ${frostAlertPopup.govNameAr}`
                  : `Instant Frost Alert (< 2°C) — ${frostAlertPopup.govNameEn}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFrostAlertPopup(null)}
              aria-label={isAr ? 'إغلاق الإشعار' : 'Dismiss alert'}
              className="p-1 rounded-lg text-[#052E1C]/60 hover:text-[#052E1C] hover:bg-[#FBF9F5] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-2 space-y-1.5 text-xs">
            <p className="font-bold text-[#052E1C] font-mono-tabular">
              {isAr
                ? `رصد API مباشر: أدنى صغرى متوقعة ${frostAlertPopup.minTemp}°C (${frostAlertPopup.dates.join('، ')})`
                : `Live API Forecast: Min temp ${frostAlertPopup.minTemp}°C (${frostAlertPopup.dates.join(', ')})`}
            </p>
            <p className="text-[#052E1C]/80 leading-relaxed">
              {isAr ? frostAlertPopup.adviceAr : frostAlertPopup.adviceEn}
            </p>
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#052E1C]/10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const played = playFrostAlertChime();
                setFrostAlertPopup((prev) =>
                  prev ? { ...prev, audioPlayed: played } : prev
                );
              }}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {isAr ? 'تشغيل التنبيه الصوتي' : 'Play Sound Alert'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setFrostAlertPopup(null)}
              className="px-3 py-1.5 rounded-lg border border-[#052E1C]/15 bg-[#FBF9F5] hover:bg-[#052E1C]/5 text-[#052E1C] text-xs font-bold cursor-pointer transition-colors"
            >
              {isAr ? 'إغلاق' : 'Dismiss'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
