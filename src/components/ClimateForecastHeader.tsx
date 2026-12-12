import React, { useEffect, useMemo, useState } from 'react';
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
} from 'lucide-react';
import {
  DailyClimatePoint,
  GovernorateInfo,
  Language,
  PredictiveRecommendation,
} from '../types';
import { SYRIA_GOVERNORATES } from '../data/syriaData';
import {
  extractSupabaseError,
  supabase,
  upsertClimateForecasts,
} from '../supabaseClient';

interface ClimateForecastHeaderProps {
  lang: Language;
  selectedGov: GovernorateInfo;
  onSelectGov: (govId: string) => void;
  forecast: DailyClimatePoint[];
  forecastSource: 'live' | 'model';
  recommendation: PredictiveRecommendation;
  loading: boolean;
  onOpenAdvisorySection: () => void;
  onOpenFarmerPortal: () => void;
  onForecastSaved?: () => void;
  summaryRefreshTrigger?: number;
}

export const ClimateForecastHeader: React.FC<ClimateForecastHeaderProps> = ({
  lang,
  selectedGov,
  onSelectGov,
  forecast,
  forecastSource,
  recommendation,
  loading,
  onOpenAdvisorySection,
  onOpenFarmerPortal,
  onForecastSaved,
  summaryRefreshTrigger = 0,
}) => {
  const isAr = lang === 'ar';
  const [hoveredIdx, setHoveredIdx] = useState<number>(0);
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
      try {
        const { data, error } = await supabase
          .from('climate_forecasts')
          .select('target_date, precip_sum')
          .eq('governorate', selectedGov.nameEn)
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
    if (forecast.length === 0) return;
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

    // 2) Cumulative rainfall deviation % vs saved Supabase years
    const cumulativeForecastRain = Number(
      forecast.reduce((s, d) => s + d.rainMm, 0).toFixed(1)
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

    // Prefer prior years, else include any saved years matching the window
    let matchedYearEntries = Array.from(byYearDay.entries()).filter(
      ([yr]) => !forecastYearsSet.has(yr)
    );
    if (matchedYearEntries.length === 0) {
      matchedYearEntries = Array.from(byYearDay.entries());
    }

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

    // 6) December 12-18 Rainfall totals for 2021..2025 (from Supabase) + 2026 Current (from Forecast)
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
      let dayMap = decByYearDay.get(year);
      if (!dayMap) {
        dayMap = new Map<string, number[]>();
        decByYearDay.set(year, dayMap);
      }
      const arr = dayMap.get(mmdd) || [];
      arr.push(val);
      dayMap.set(mmdd, arr);
    }

    const decBaselineYears = [2021, 2022, 2023, 2024, 2025];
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

    const dec2026Bars = forecast.filter((d) => decTargetMmDd.has(d.date.slice(5, 10)));
    const dec2026Rain =
      dec2026Bars.length > 0
        ? Number(dec2026Bars.reduce((s, d) => s + d.rainMm, 0).toFixed(1))
        : cumulativeForecastRain;

    const decemberPeriodBars = [
      ...decBaselineBars,
      {
        year: 2026,
        rainMm: dec2026Rain,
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
      baselineCumulativeRain,
      rainDeviationPct,
      matchedYearsList,
      deficitBars,
      decemberPeriodBars,
      hasSyncedDecBaseline,
      frostBars,
    };
  }, [activeDay, forecast, savedRainRows, isAr]);

  return (
    <section
      id="top"
      className="border-b border-[#052E1C]/10 bg-gradient-to-b from-[#F3EFE6]/60 to-[#FBF9F5]"
    >
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
        {/* Top Hero Intro & Visual Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch mb-6">
          <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-[#052E1C]/10 rounded-2xl p-6 sm:p-7">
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
            </div>

            <div className="mt-6 pt-5 border-t border-[#052E1C]/10 flex flex-wrap items-center justify-between gap-4">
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

              <button
                type="button"
                onClick={onOpenFarmerPortal}
                className="h-10 px-4 rounded-lg gloss-emerald text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 hover:opacity-95 cursor-pointer whitespace-nowrap"
              >
                <span>{isAr ? 'سجّل مزرعتك أو صيدليتك' : 'Register Farm or Pharmacy'}</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Right Hero Photography Card */}
          <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#052E1C]/10 min-h-[240px] bg-[#052E1C]">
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

        {/* Interactive Dual Climate Forecast Charts + Predictive Operation Bar */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-bold text-[#052E1C]/80">
            {isAr
              ? `التوقعات اليومية (7 أيام · v1/forecast) — ${selectedGov.nameAr}`
              : `7-Day Daily Forecast (v1/forecast) — ${selectedGov.nameEn}`}
          </div>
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
        </div>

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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Chart 1: Solar Irradiance (kWh/m2) */}
          <div className="lg:col-span-4 bg-white border border-[#052E1C]/10 rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                  <Sun className="w-4 h-4" />
                  <span>{isAr ? 'التنبؤ اليومي · الشعاع الشمسي' : 'Daily Solar Irradiance'}</span>
                </div>
                <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                  <span className="text-2xl font-extrabold text-[#052E1C] font-mono-tabular">
                    {loading ? '—' : activeDay?.solarKwh.toFixed(2)}
                  </span>
                  <span className="text-xs font-semibold text-[#052E1C]/60 font-mono-tabular">
                    kWh/m²
                  </span>
                  <span className="text-xs font-bold text-amber-700 font-mono-tabular">
                    · {loading ? '—' : activeDay?.solarMj.toFixed(1)} MJ/m²
                  </span>
                </div>
              </div>
              <span className="text-xs text-[#052E1C]/60 font-semibold whitespace-nowrap">
                {activeDay ? (isAr ? activeDay.dayLabelAr : activeDay.dayLabelEn) : ''}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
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
                    <span className="text-[10px] font-mono-tabular text-[#052E1C]/70 group-hover:text-[#052E1C]">
                      {pt.solarKwh.toFixed(1)}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t-md transition-all ${
                          isActive
                            ? 'bg-gradient-to-t from-amber-600 to-amber-400 shadow-sm'
                            : 'bg-amber-500/35 group-hover:bg-amber-500/60'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] whitespace-nowrap ${
                        isActive ? 'font-bold text-[#052E1C]' : 'text-[#052E1C]/60'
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
          <div className="lg:col-span-4 bg-white border border-[#052E1C]/10 rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CloudRain className="w-4 h-4" />
                  <span>{isAr ? 'التنبؤ اليومي · معدل الهطول المطري' : 'Daily Rainfall Forecast'}</span>
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-[#052E1C] font-mono-tabular">
                    {loading ? '—' : activeDay?.rainMm.toFixed(1)}
                  </span>
                  <span className="text-xs font-semibold text-[#052E1C]/60 font-mono-tabular">
                    mm
                  </span>
                  <span className="text-xs text-[#052E1C]/60 font-mono-tabular">
                    · {activeDay?.humidity ?? '--'}% RH
                  </span>
                </div>
              </div>
              <span className="text-xs text-[#052E1C]/60 font-semibold font-mono-tabular whitespace-nowrap">
                {activeDay ? `${activeDay.tempMin}° / ${activeDay.tempMax}°C` : ''}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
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
                    <span className="text-[10px] font-mono-tabular text-[#052E1C]/70 group-hover:text-[#052E1C]">
                      {pt.rainMm.toFixed(1)}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t-md transition-all ${
                          isActive
                            ? 'gloss-emerald shadow-sm'
                            : 'bg-emerald-600/35 group-hover:bg-emerald-600/60'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] whitespace-nowrap ${
                        isActive ? 'font-bold text-[#052E1C]' : 'text-[#052E1C]/60'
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

            <div className="mt-3 pt-3 border-t border-white/15 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-white/90 min-w-0">
                <AlertTriangle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    recommendation.humidityAlertLevel === 'high'
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                  }`}
                />
                <span className="truncate">
                  {isAr ? recommendation.humidityAdviceAr : recommendation.humidityAdviceEn}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenAdvisorySection}
                className="text-emerald-300 hover:text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer underline underline-offset-2"
              >
                {isAr ? 'الوقاية' : 'Advisories'}
              </button>
            </div>
          </div>
        </div>

        {/* Syria Agricultural Risk Indicators Card */}
        <div className="mt-5 bg-white border border-[#052E1C]/12 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg gloss-emerald text-white flex items-center justify-center shrink-0">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#052E1C]">
                  {isAr
                    ? `مؤشرات المخاطر الزراعية لسوريا — ${selectedGov.nameAr}`
                    : `Syria Agricultural Risk Indicators — ${selectedGov.nameEn}`}
                </h2>
                <p className="text-[11px] text-[#052E1C]/65">
                  {isAr
                    ? `حساب تلقائي للعجز المائي (ET₀ - الهطول)، انحراف الأمطار التراكمي، تنبيهات الصقيع/الحرارة، وطاقة الضخ لليوم (${activeDay?.date || '—'})`
                    : `Live computation of water deficit (ET₀ - Precip), cumulative rain anomaly, frost/heat alerts, and solar pumping yield (${activeDay?.date || '—'})`}
                </p>
              </div>
            </div>
            <span className="text-[11px] font-mono-tabular font-semibold text-[#052E1C]/70">
              {activeDay
                ? `ET₀: ${activeDay.et0Mm.toFixed(2)} mm · Rain: ${activeDay.rainMm.toFixed(1)} mm`
                : ''}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Daily Water Deficit = et0_fao_evapotranspiration - precipitation_sum */}
            <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-sky-800">
                  <span className="flex items-center gap-1.5">
                    <Droplets className="w-4 h-4 text-sky-600" />
                    {isAr ? 'العجز المائي اليومي' : 'Daily Water Deficit'}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span
                    className={`text-2xl font-extrabold font-mono-tabular ${
                      agriRiskIndicators.dailyWaterDeficit > 0
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {loading
                      ? '—'
                      : `${agriRiskIndicators.dailyWaterDeficit > 0 ? '+' : ''}${agriRiskIndicators.dailyWaterDeficit.toFixed(2)}`}
                  </span>
                  <span className="text-xs font-semibold text-[#052E1C]/65">
                    {isAr ? 'mm/يوم' : 'mm/day'}
                  </span>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-[#052E1C]/70 leading-relaxed">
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
            <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-800">
                  <span className="flex items-center gap-1.5">
                    <CloudRain className="w-4 h-4 text-emerald-700" />
                    {isAr ? 'انحراف الأمطار التراكمية' : 'Cumulative Rain Deviation'}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span
                    className={`text-2xl font-extrabold font-mono-tabular ${
                      agriRiskIndicators.rainDeviationPct === null
                        ? 'text-[#052E1C]/50'
                        : agriRiskIndicators.rainDeviationPct >= 0
                          ? 'text-emerald-700'
                          : 'text-red-700'
                    }`}
                  >
                    {rainBaselineLoading
                      ? '...'
                      : agriRiskIndicators.rainDeviationPct !== null
                        ? `${agriRiskIndicators.rainDeviationPct > 0 ? '+' : ''}${agriRiskIndicators.rainDeviationPct}%`
                        : '—'}
                  </span>
                </div>
              </div>
              {rainBaselineError ? (
                <p className="mt-2 text-[11px] text-red-700 font-semibold break-words">
                  {rainBaselineError.code}: {rainBaselineError.message}
                </p>
              ) : (
                <p className="mt-2 text-[11px] text-[#052E1C]/70 leading-relaxed font-mono-tabular">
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
              className={`p-4 rounded-xl border flex flex-col justify-between ${
                agriRiskIndicators.frostDays.length > 0 ||
                agriRiskIndicators.heatDays.length > 0
                  ? 'bg-red-50/70 border-red-300'
                  : 'bg-[#FBF9F5] border-[#052E1C]/10'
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
            </div>

            {/* 4. Solar Energy Available for Pumping = shortwave_radiation_sum * 0.2778 */}
            <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-amber-800">
                  <span className="flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-amber-600" />
                    {isAr ? 'الطاقة الشمسية المتاحة للضخ' : 'Available Solar Pumping'}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold text-amber-700 font-mono-tabular">
                    {loading ? '—' : agriRiskIndicators.dailyPumpingKwh.toFixed(2)}
                  </span>
                  <span className="text-xs font-semibold text-[#052E1C]/65 font-mono-tabular">
                    kWh/m²
                  </span>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-[#052E1C]/70 leading-relaxed font-mono-tabular">
                {activeDay
                  ? `${activeDay.solarMj.toFixed(1)} MJ/m² × 0.2778 · ${isAr ? 'متوسط 7 أيام' : '7d avg'}: ${agriRiskIndicators.avg7DayPumpingKwh.toFixed(2)} kWh/m²`
                  : ''}
              </p>
            </div>
          </div>

          {/* Always-Visible Vertical Bar Charts inside Syria Agricultural Risk Indicators Card */}
          <div className="mt-5 pt-5 border-t border-[#052E1C]/10 grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Bar Chart 1: 7-Day Daily Water Deficit (ET0 - Precip, mm/day) */}
            <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#052E1C] flex items-center gap-1.5">
                    <Droplets className="w-4 h-4 text-sky-600 shrink-0" />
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
                            ? '#047857'
                            : '#10B981';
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
                            <rect
                              x={cx - barW / 2}
                              y={yTop}
                              width={barW}
                              height={barH}
                              rx={3}
                              fill={fill}
                              fillOpacity={isActive ? 1 : 0.8}
                            />
                            <text
                              x={cx}
                              y={valueLabelY}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill={isPos ? '#92400E' : '#065F46'}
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

            {/* Bar Chart 2: Period Rainfall Total (Dec 12-18) 2021..2025 vs 2026 Current */}
            <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#052E1C] flex items-center gap-1.5">
                    <CloudRain className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      {isAr
                        ? 'مجموع أمطار الفترة (12-12 إلى 12-18): 2021–2025 مقابل 2026'
                        : 'Dec 12–18 Rainfall Total: 2021–2025 vs 2026 Current'}
                    </span>
                  </h3>
                  <p className="text-[11px] text-[#052E1C]/65 mt-0.5">
                    {isAr
                      ? 'مقارنة مرجع السنوات الخمس المحفوظة في Supabase مع التوقع الحالي لعام 2026'
                      : '5-year Supabase historical reference vs current 2026 forecast'}
                  </p>
                </div>
                <span className="text-[11px] font-mono-tabular font-bold text-[#052E1C]/75">
                  {isAr ? 'الوحدة: mm' : 'Unit: mm'}
                </span>
              </div>

              {!agriRiskIndicators.hasSyncedDecBaseline && !rainBaselineLoading && (
                <div className="mb-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {isAr
                      ? 'تنبيه: بيانات 2021–2025 غير مزامنة بعد (تظهر بقيمة 0) — اضغط "مزامنة مرجع ديسمبر (5 سنوات)" في قسم الأرشيف التاريخي بالأسفل.'
                      : 'Notice: 2021–2025 baseline not synced yet (shown as 0) — click "Sync Dec Baseline (5Y)" in Historical Archive below.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('datahub-section');
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
                          ? '#059669'
                          : b.hasData
                            ? '#0284C7'
                            : 'rgba(5, 46, 28, 0.22)';

                        return (
                          <g key={`dec-yr-${b.year}`}>
                            <rect
                              x={cx - barW / 2}
                              y={yTop}
                              width={barW}
                              height={barH}
                              rx={3}
                              fill={fill}
                            />
                            <text
                              x={cx}
                              y={Math.max(11, yTop - 5)}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill={
                                b.isCurrent
                                  ? '#065F46'
                                  : b.hasData
                                    ? '#0369A1'
                                    : 'rgba(5, 46, 28, 0.55)'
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
                              fill={b.isCurrent ? '#065F46' : '#052E1C'}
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
                                    ? '#0284C7'
                                    : 'rgba(5, 46, 28, 0.45)'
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
            <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#052E1C] flex items-center gap-1.5">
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
                              ? '#C2410C'
                              : '#F97316'
                            : isActive
                              ? '#047857'
                              : '#10B981';
                        const labelColor = isFrost
                          ? '#991B1B'
                          : isCaution
                            ? '#C2410C'
                            : '#065F46';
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
                            <rect
                              x={cx - barW / 2}
                              y={yTop}
                              width={barW}
                              height={barH}
                              rx={3}
                              fill={fill}
                              fillOpacity={isActive ? 1 : 0.85}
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
                const minT = agriRiskIndicators.minUpcomingTemp;
                const level = minT <= 2 ? 'frost' : minT <= 4 ? 'caution' : 'safe';
                const boxStyle =
                  level === 'frost'
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : level === 'caution'
                      ? 'bg-orange-50 border-orange-200 text-orange-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900';
                const titleText =
                  level === 'frost'
                    ? isAr
                      ? `تحذير صقيع مباشر (أدنى صغرى ${minT}°C)`
                      : `Direct Frost Warning (Min ${minT}°C)`
                    : level === 'caution'
                      ? isAr
                        ? `تنبيه احترازي (أدنى صغرى ${minT}°C)`
                        : `Precautionary Alert (Min ${minT}°C)`
                      : isAr
                        ? `نطاق آمن (أدنى صغرى ${minT}°C)`
                        : `Safe Thermal Range (Min ${minT}°C)`;
                const adviceText =
                  level === 'frost'
                    ? isAr
                      ? 'إجراء عاجل قبل الغروب: نفّذ رياً وقائياً خفيفاً للتربة الجافة، وغطِّ شتلات الخضار والبطاطا بالبلاستيك أو القماش الزراعي، وأجّل التقليم والتسميد الآزوتي.'
                      : 'Urgent pre-sunset action: apply light preventive irrigation on dry soil, cover vegetable & potato seedlings with plastic or agro-fleece, and postpone pruning & nitrogen fertilization.'
                    : level === 'caution'
                      ? isAr
                        ? 'استعداد مبكر: راقب الحرارة الليلية في المنخفضات، وجهّز أغطية الحماية للشتلات الحساسة، وتجنّب رش المبيدات في ساعات المساء المتأخرة.'
                        : 'Early preparation: monitor night temperatures in low-lying fields, ready protective covers for sensitive seedlings, and avoid late-evening pesticide spraying.'
                      : isAr
                        ? 'لا يتوقع صقيع خلال الأيام السبعة القادمة؛ استمر في برنامج الري والمتابعة المعتاد.'
                        : 'No frost is expected over the next 7 days; continue standard irrigation and crop monitoring.';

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
      </div>
    </section>
  );
};
