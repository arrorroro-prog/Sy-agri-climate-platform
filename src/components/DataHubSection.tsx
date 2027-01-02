import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CloudRain,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  Sun,
  Terminal,
  Thermometer,
  TrendingUp,
} from 'lucide-react';
import {
  DataHubConfigRecord,
  HistoricalClimateDay,
  Language,
  MapMarkerRecord,
} from '../types';
import { SYRIA_GOVERNORATES } from '../data/syriaData';
import {
  ARCHIVE_GOVERNORATES,
  fetchHistoricalArchive,
} from '../services/climateService';
import {
  extractSupabaseError,
  supabase,
  upsertClimateForecasts,
} from '../supabaseClient';

interface DataHubSectionProps {
  lang: Language;
  config: DataHubConfigRecord;
  markers: MapMarkerRecord[];
  selectedGovId: string;
  onSelectGov: (govId: string) => void;
  summaryRefreshTrigger?: number;
  onSupabaseSynced?: () => void;
  embedded?: boolean;
  isAdmin?: boolean;
}

function isSafeEmbedUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host.includes('lookerstudio.google.com') ||
      host.includes('datastudio.google.com') ||
      host.includes('tableau.com') ||
      host.includes('colab.research.google.com') ||
      host.includes('docs.google.com')
    );
  } catch {
    return false;
  }
}

function formatDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getRollingFiveYearWindow(referenceDate = new Date()) {
  const currentYear = referenceDate.getFullYear();
  const startYear = currentYear - 5;
  const endYear = currentYear - 1;
  const baselineYears = Array.from({ length: 5 }, (_, idx) => startYear + idx);
  return { currentYear, startYear, endYear, baselineYears };
}

export const DataHubSection: React.FC<DataHubSectionProps> = ({
  lang,
  config,
  markers,
  selectedGovId,
  onSelectGov,
  summaryRefreshTrigger = 0,
  onSupabaseSynced,
  embedded = false,
  isAdmin = false,
}) => {
  const isAr = lang === 'ar';
  const [activeEmbed, setActiveEmbed] = useState<
    'archive' | 'matrix' | 'looker' | 'tableau'
  >('archive');

  // Historical Archive Query State (archive-api.open-meteo.com/v1/archive)
  const archiveGovId = selectedGovId;
  const [startDate, setStartDate] = useState<string>(() => formatDateOffset(-35));
  const [endDate, setEndDate] = useState<string>(() => formatDateOffset(-5));
  const [archiveDays, setArchiveDays] = useState<HistoricalClimateDay[]>([]);
  const [archiveLoading, setArchiveLoading] = useState<boolean>(false);
  const [archiveError, setArchiveError] = useState<string>('');
  const [hoveredArchiveIdx, setHoveredArchiveIdx] = useState<number | null>(null);

  // Google Sheets State
  const [sheetUrlInput, setSheetUrlInput] = useState(config.googleSheetsCsvUrl || '');
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');

  // Supabase Climate Forecasts Upsert & Yearly Summary State
  const [savingSupabase, setSavingSupabase] = useState(false);
  const [syncingDecBaseline, setSyncingDecBaseline] = useState(false);
  const [syncingDecYear, setSyncingDecYear] = useState<number | null>(null);
  const [supabaseFeedback, setSupabaseFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
    code?: string;
  } | null>(null);
  const [yearlySummaries, setYearlySummaries] = useState<Record<string, unknown>[]>([]);
  const [yearlyLoading, setYearlyLoading] = useState(false);
  const [yearlyError, setYearlyError] = useState<{ code: string; message: string } | null>(null);

  // 5-Year Same-Period Baseline Comparison State from Supabase (public.climate_forecasts)
  const [baselineRows, setBaselineRows] = useState<Record<string, unknown>[]>([]);
  const [baselineLoading, setBaselineLoading] = useState(false);
  const [baselineError, setBaselineError] = useState<{ code: string; message: string } | null>(null);
  const [comparisonMetric, setComparisonMetric] = useState<
    'tempMax' | 'tempMin' | 'precipSum' | 'solarMj' | 'et0Mm'
  >('tempMax');
  const [hoveredCompIdx, setHoveredCompIdx] = useState<number | null>(null);

  const [yearlySourceMode, setYearlySourceMode] = useState<'summary' | 'merged' | 'forecasts'>('summary');
  const rollingWindow = getRollingFiveYearWindow();

  const fetchYearlySummaries = async () => {
    setYearlyLoading(true);
    setYearlyError(null);
    if (!supabase) {
      setYearlyError({
        code: 'SUPABASE_NOT_CONFIGURED',
        message: 'Supabase environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are not configured.',
      });
      setYearlyLoading(false);
      return;
    }
    const { currentYear, startYear } = getRollingFiveYearWindow();
    const minDate = `${startYear}-01-01`;
    const maxDate = `${currentYear}-12-31`;
    try {
      const [summaryRes, forecastRes] = await Promise.all([
        supabase
          .from('climate_yearly_summary')
          .select('*')
          .gte('year', startYear)
          .lte('year', currentYear)
          .order('year', { ascending: false })
          .limit(100),
        supabase
          .from('climate_forecasts')
          .select('governorate,target_date,temp_max,temp_min,precip_sum')
          .gte('target_date', minDate)
          .lte('target_date', maxDate)
          .order('target_date', { ascending: false })
          .limit(5000),
      ]);

      const mergedByKey = new Map<string, Record<string, unknown>>();
      const summaryRows = (!summaryRes.error && Array.isArray(summaryRes.data)
        ? (summaryRes.data as Record<string, unknown>[])
        : []);
      const forecastRows = (!forecastRes.error && Array.isArray(forecastRes.data)
        ? (forecastRes.data as Record<string, unknown>[])
        : []);

      // 1) Seed with rows from public.climate_yearly_summary within the dynamic rolling window [startYear..currentYear]
      summaryRows.forEach((row) => {
        const gov = String(row.governorate ?? '').trim();
        const year = Number(row.year);
        if (!gov || !Number.isFinite(year) || year < startYear || year > currentYear) return;
        mergedByKey.set(`${gov}::${year}`, {
          governorate: gov,
          year,
          days_count: row.days_count ?? null,
          avg_temp_max:
            row.avg_temp_max !== null && row.avg_temp_max !== undefined
              ? Number(row.avg_temp_max)
              : null,
          avg_temp_min:
            row.avg_temp_min !== null && row.avg_temp_min !== undefined
              ? Number(row.avg_temp_min)
              : null,
          total_precip_sum:
            row.total_precip_sum !== null && row.total_precip_sum !== undefined
              ? Number(row.total_precip_sum)
              : null,
        });
      });

      // 2) Compute live annual summaries directly from public.climate_forecasts within [startYear..currentYear]
      const aggMap = new Map<
        string,
        {
          governorate: string;
          year: number;
          count: number;
          sumMax: number;
          countMax: number;
          sumMin: number;
          countMin: number;
          sumPrecip: number;
        }
      >();
      forecastRows.forEach((row) => {
        const gov = String(row.governorate ?? '').trim();
        const dateStr = String(row.target_date ?? '').trim();
        const year = Number(dateStr.slice(0, 4));
        if (!gov || !Number.isFinite(year) || year < startYear || year > currentYear) return;
        const key = `${gov}::${year}`;
        const acc = aggMap.get(key) || {
          governorate: gov,
          year,
          count: 0,
          sumMax: 0,
          countMax: 0,
          sumMin: 0,
          countMin: 0,
          sumPrecip: 0,
        };
        acc.count += 1;
        const tMax = row.temp_max !== null && row.temp_max !== undefined ? Number(row.temp_max) : NaN;
        const tMin = row.temp_min !== null && row.temp_min !== undefined ? Number(row.temp_min) : NaN;
        const precip =
          row.precip_sum !== null && row.precip_sum !== undefined ? Number(row.precip_sum) : NaN;
        if (Number.isFinite(tMax)) {
          acc.sumMax += tMax;
          acc.countMax += 1;
        }
        if (Number.isFinite(tMin)) {
          acc.sumMin += tMin;
          acc.countMin += 1;
        }
        if (Number.isFinite(precip)) {
          acc.sumPrecip += precip;
        }
        aggMap.set(key, acc);
      });

      aggMap.forEach((acc, key) => {
        mergedByKey.set(key, {
          governorate: acc.governorate,
          year: acc.year,
          days_count: acc.count,
          avg_temp_max: acc.countMax > 0 ? acc.sumMax / acc.countMax : null,
          avg_temp_min: acc.countMin > 0 ? acc.sumMin / acc.countMin : null,
          total_precip_sum: acc.sumPrecip,
        });
      });

      if (summaryRes.error && forecastRes.error) {
        setYearlyError(extractSupabaseError(summaryRes.error));
        setYearlySummaries([]);
        return;
      }

      if (summaryRes.error && aggMap.size > 0) {
        setYearlySourceMode('forecasts');
      } else if (aggMap.size > 0 && summaryRows.length > 0) {
        setYearlySourceMode('merged');
      } else if (aggMap.size > 0) {
        setYearlySourceMode('forecasts');
      } else {
        setYearlySourceMode('summary');
      }

      const sorted = Array.from(mergedByKey.values()).sort((a, b) => {
        const yearDiff = Number(b.year) - Number(a.year);
        if (yearDiff !== 0) return yearDiff;
        return String(a.governorate).localeCompare(String(b.governorate));
      });
      setYearlySummaries(sorted);
    } catch (err) {
      setYearlyError(extractSupabaseError(err));
    } finally {
      setYearlyLoading(false);
    }
  };

  const fetchFiveYearBaseline = async (govNameEn: string) => {
    setBaselineLoading(true);
    setBaselineError(null);
    if (!supabase) {
      setBaselineError({
        code: 'SUPABASE_NOT_CONFIGURED',
        message: 'Supabase environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are not configured.',
      });
      setBaselineRows([]);
      setBaselineLoading(false);
      return;
    }
    const { startYear, endYear } = getRollingFiveYearWindow();
    try {
      const { data, error } = await supabase
        .from('climate_forecasts')
        .select('*')
        .eq('governorate', govNameEn)
        .gte('target_date', `${startYear}-01-01`)
        .lte('target_date', `${endYear}-12-31`)
        .order('target_date', { ascending: true })
        .limit(4000);
      if (error) {
        setBaselineError(extractSupabaseError(error));
        setBaselineRows([]);
        return;
      }
      setBaselineRows((data as Record<string, unknown>[]) || []);
    } catch (err) {
      setBaselineError(extractSupabaseError(err));
      setBaselineRows([]);
    } finally {
      setBaselineLoading(false);
    }
  };

  const selectedArchiveGov = useMemo(
    () =>
      ARCHIVE_GOVERNORATES.find((g) => g.id === archiveGovId) ||
      ARCHIVE_GOVERNORATES[0],
    [archiveGovId]
  );

  const loadArchiveData = async (
    govId: string,
    start: string,
    end: string
  ) => {
    const targetGov =
      ARCHIVE_GOVERNORATES.find((g) => g.id === govId) || ARCHIVE_GOVERNORATES[0];
    if (!start || !end) {
      setArchiveError(
        isAr ? 'يرجى تحديد تاريخ البداية والنهاية.' : 'Please choose start and end dates.'
      );
      return;
    }
    if (start > end) {
      setArchiveError(
        isAr
          ? 'يجب أن يكون تاريخ البداية أقدم من أو يساوي تاريخ النهاية.'
          : 'Start date must be on or before end date.'
      );
      return;
    }

    setArchiveError('');
    setArchiveLoading(true);
    setHoveredArchiveIdx(null);
    try {
      const res = await fetchHistoricalArchive({
        lat: targetGov.lat,
        lon: targetGov.lon,
        startDate: start,
        endDate: end,
      });
      setArchiveDays(res.days);
    } catch (err) {
      setArchiveDays([]);
      setArchiveError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر جلب البيانات التاريخية من Open-Meteo Archive.'
            : 'Failed to fetch historical archive from Open-Meteo.'
      );
    } finally {
      setArchiveLoading(false);
    }
  };

  useEffect(() => {
    void fetchYearlySummaries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void loadArchiveData(selectedGovId, startDate, endDate);
    void fetchFiveYearBaseline(selectedArchiveGov.nameEn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGovId, selectedArchiveGov.nameEn]);

  useEffect(() => {
    if (summaryRefreshTrigger > 0) {
      void fetchYearlySummaries();
      void fetchFiveYearBaseline(selectedArchiveGov.nameEn);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summaryRefreshTrigger]);

  const handleSaveToSupabase = async () => {
    if (!isAdmin || archiveDays.length === 0) return;
    setSavingSupabase(true);
    setSupabaseFeedback(null);
    const issuedAt = new Date().toISOString().slice(0, 10);
    const rows = archiveDays.map((d) => ({
      governorate: selectedArchiveGov.nameEn,
      issued_at: issuedAt,
      target_date: d.date,
      source: 'open-meteo-archive' as const,
      temp_max: d.tempMax,
      temp_min: d.tempMin,
      precip_sum: d.precipitationSum,
      shortwave_radiation_sum: d.shortwaveRadiationSum,
      et0_fao_evapotranspiration: d.et0Mm,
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
          ? `تم حفظ/تحديث ${rows.length} صفاً في Supabase (${selectedArchiveGov.nameAr}).`
          : `Saved ${rows.length} rows to Supabase (${selectedArchiveGov.nameEn}).`,
      });
      void fetchYearlySummaries();
      void fetchFiveYearBaseline(selectedArchiveGov.nameEn);
      onSupabaseSynced?.();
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

  const handleSyncDecemberBaseline = async () => {
    if (!isAdmin) return;
    const { startYear, endYear, baselineYears: years } = getRollingFiveYearWindow();
    const targetGov = selectedArchiveGov;
    setSyncingDecBaseline(true);
    setSyncingDecYear(null);
    setSupabaseFeedback(null);
    const issuedAt = new Date().toISOString().slice(0, 10);

    try {
      const allDays: {
        date: string;
        tempMax: number;
        tempMin: number;
        precipitationSum: number;
        shortwaveRadiationSum: number;
        et0Mm: number;
      }[] = [];

      for (const year of years) {
        setSyncingDecYear(year);
        const res = await fetchHistoricalArchive({
          lat: targetGov.lat,
          lon: targetGov.lon,
          startDate: `${year}-12-12`,
          endDate: `${year}-12-18`,
          timeoutMs: 30000,
        });
        allDays.push(...res.days);
      }

      const rows = allDays.map((d) => ({
        governorate: targetGov.nameEn,
        issued_at: issuedAt,
        target_date: d.date,
        source: 'open-meteo-archive' as const,
        temp_max: d.tempMax,
        temp_min: d.tempMin,
        precip_sum: d.precipitationSum,
        shortwave_radiation_sum: d.shortwaveRadiationSum,
        et0_fao_evapotranspiration: d.et0Mm,
      }));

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
          ? `تمت مزامنة ${rows.length} صفاً لمرجع ديسمبر (${startYear}–${endYear}، من 12-12 إلى 12-18) لمحافظة ${targetGov.nameAr} في Supabase وتحديث مؤشرات المخاطر الزراعية.`
          : `Synced ${rows.length} rows for Dec baseline (${startYear}–${endYear}, 12-12 to 12-18) for ${targetGov.nameEn} to Supabase and refreshed Risk Indicators.`,
      });
      void fetchYearlySummaries();
      void fetchFiveYearBaseline(targetGov.nameEn);
      onSupabaseSynced?.();
    } catch (err) {
      const parsed = extractSupabaseError(err);
      setSupabaseFeedback({
        type: 'err',
        code: parsed.code,
        msg: parsed.message,
      });
    } finally {
      setSyncingDecYear(null);
      setSyncingDecBaseline(false);
    }
  };

  const archiveSummary = useMemo(() => {
    if (archiveDays.length === 0) {
      return { avgMax: 0, avgMin: 0, totalRain: 0, avgSolarMj: 0, avgEt0: 0 };
    }
    const sumMax = archiveDays.reduce((acc, d) => acc + d.tempMax, 0);
    const sumMin = archiveDays.reduce((acc, d) => acc + d.tempMin, 0);
    const totalRain = archiveDays.reduce((acc, d) => acc + d.precipitationSum, 0);
    const sumSolar = archiveDays.reduce((acc, d) => acc + d.shortwaveRadiationSum, 0);
    const sumEt0 = archiveDays.reduce((acc, d) => acc + d.et0Mm, 0);
    return {
      avgMax: Number((sumMax / archiveDays.length).toFixed(1)),
      avgMin: Number((sumMin / archiveDays.length).toFixed(1)),
      totalRain: Number(totalRain.toFixed(1)),
      avgSolarMj: Number((sumSolar / archiveDays.length).toFixed(1)),
      avgEt0: Number((sumEt0 / archiveDays.length).toFixed(2)),
    };
  }, [archiveDays]);

  const handleExportArchiveCsv = () => {
    if (archiveDays.length === 0) return;
    const headers = [
      'governorate',
      'latitude',
      'longitude',
      'date',
      'temperature_2m_max_c',
      'temperature_2m_min_c',
      'precipitation_sum_mm',
      'shortwave_radiation_sum_mj_m2',
      'et0_fao_evapotranspiration_mm',
    ];
    const rows = archiveDays.map((d) =>
      [
        selectedArchiveGov.nameEn,
        selectedArchiveGov.lat,
        selectedArchiveGov.lon,
        d.date,
        d.tempMax,
        d.tempMin,
        d.precipitationSum,
        d.shortwaveRadiationSum,
        d.et0Mm,
      ].join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `syria_archive_${selectedArchiveGov.id}_${startDate}_${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeUrl =
    activeEmbed === 'looker'
      ? config.lookerStudioUrl
      : activeEmbed === 'tableau'
        ? config.tableauUrl
        : '';

  const canRenderIframe =
    (activeEmbed === 'looker' || activeEmbed === 'tableau') &&
    isSafeEmbedUrl(activeUrl);

  const handleSyncSheets = async () => {
    const targetUrl = (sheetUrlInput || config.googleSheetsCsvUrl || '').trim();
    if (!targetUrl) {
      setSyncError(
        isAr
          ? 'يرجى إدخال رابط CSV منشور من Google Sheets.'
          : 'Please enter a published Google Sheets CSV URL.'
      );
      return;
    }
    setSyncError('');
    setSyncing(true);
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol !== 'https:') {
        throw new Error('HTTPS required');
      }
      const res = await fetch(targetUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const rows = text
        .split(/\r?\n/)
        .filter((line) => line.trim().length > 0)
        .slice(0, 15)
        .map((line) => line.split(',').map((cell) => cell.replace(/^"|"$/g, '').trim()));
      setSheetRows(rows);
    } catch {
      setSyncError(
        isAr
          ? 'تعذر الجلب المباشر (تأكد أن رابط Google Sheets منشور بصيغة CSV عامة مع تفعيل CORS).'
          : 'Could not fetch sheet directly. Ensure the Google Sheet is published as public CSV.'
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleExportGovernorateCsv = () => {
    const headers = [
      'governorate_id',
      'name_ar',
      'name_en',
      'lat',
      'lng',
      'base_solar_kwh_m2',
      'base_rain_mm',
      'base_humidity_pct',
      'crops',
      'approved_pins',
    ];
    const rows = SYRIA_GOVERNORATES.map((g) => {
      const pinCount = markers.filter((m) => m.governorateId === g.id).length;
      return [
        g.id,
        g.nameAr,
        g.nameEn,
        g.lat,
        g.lng,
        g.baseSolarKwh,
        g.baseRainMm,
        g.baseHumidity,
        g.crops.join('|'),
        pinCount,
      ].join(',');
    });
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'syria_agriclimate_14_governorates.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Chart Geometry Helpers for Historical Archive SVG
  const chartModel = useMemo(() => {
    if (archiveDays.length === 0) return null;
    const width = 760;
    const height = 240;
    const padL = 42;
    const padR = 42;
    const padT = 20;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const allTemps = archiveDays.flatMap((d) => [d.tempMax, d.tempMin]);
    const minT = Math.floor(Math.min(...allTemps, 0) - 2);
    const maxT = Math.ceil(Math.max(...allTemps, 20) + 2);
    const maxRain = Math.max(10, ...archiveDays.map((d) => d.precipitationSum));

    const xFor = (idx: number) =>
      archiveDays.length === 1
        ? padL + plotW / 2
        : padL + (idx / (archiveDays.length - 1)) * plotW;

    const yTemp = (t: number) =>
      padT + plotH - ((t - minT) / Math.max(1, maxT - minT)) * plotH;

    const barH = (rain: number) => (rain / maxRain) * (plotH * 0.45);

    const maxPath = archiveDays
      .map((d, i) => `${i === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yTemp(d.tempMax).toFixed(1)}`)
      .join(' ');

    const minPath = archiveDays
      .map((d, i) => `${i === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yTemp(d.tempMin).toFixed(1)}`)
      .join(' ');

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      minT,
      maxT,
      maxRain,
      xFor,
      yTemp,
      barH,
      maxPath,
      minPath,
    };
  }, [archiveDays]);

  // 5-Year Same-Period Comparison Model
  const comparisonData = useMemo(() => {
    if (archiveDays.length === 0) {
      return {
        points: [] as {
          date: string;
          current: number;
          avg5y: number | null;
          yearsUsed: number;
        }[],
        matchedYears: [] as number[],
        currentMean: 0,
        baselineMean: null as number | null,
      };
    }

    const fieldMap: Record<
      'tempMax' | 'tempMin' | 'precipSum' | 'solarMj' | 'et0Mm',
      string
    > = {
      tempMax: 'temp_max',
      tempMin: 'temp_min',
      precipSum: 'precip_sum',
      solarMj: 'shortwave_radiation_sum',
      et0Mm: 'et0_fao_evapotranspiration',
    };
    const colName = fieldMap[comparisonMetric];

    const { startYear, endYear } = getRollingFiveYearWindow();

    // Index baseline rows strictly within the dynamic 5-year rolling window [currentYear-5 .. currentYear-1]
    const byMmDd = new Map<string, Map<number, number[]>>();
    for (const r of baselineRows) {
      const tDate = typeof r.target_date === 'string' ? r.target_date.slice(0, 10) : '';
      if (tDate.length < 10) continue;
      const year = Number(tDate.slice(0, 4));
      if (!Number.isFinite(year) || year < startYear || year > endYear) continue;
      const rawVal = r[colName];
      const numVal = typeof rawVal === 'number' ? rawVal : Number(rawVal);
      if (!Number.isFinite(numVal)) continue;

      const mmdd = tDate.slice(5, 10);
      let yearMap = byMmDd.get(mmdd);
      if (!yearMap) {
        yearMap = new Map<number, number[]>();
        byMmDd.set(mmdd, yearMap);
      }
      const arr = yearMap.get(year) || [];
      arr.push(numVal);
      yearMap.set(year, arr);
    }

    const matchedYearSet = new Set<number>();
    const points = archiveDays.map((d) => {
      const current =
        comparisonMetric === 'tempMax'
          ? d.tempMax
          : comparisonMetric === 'tempMin'
            ? d.tempMin
            : comparisonMetric === 'precipSum'
              ? d.precipitationSum
              : comparisonMetric === 'solarMj'
                ? d.shortwaveRadiationSum
                : d.et0Mm;

      const curYear = Number(d.date.slice(0, 4));
      const mmdd = d.date.slice(5, 10);
      const yearMap = byMmDd.get(mmdd);

      if (!yearMap || yearMap.size === 0) {
        return { date: d.date, current, avg5y: null, yearsUsed: 0 };
      }

      // Strictly use the rolling 5-year baseline [currentYear-5 .. currentYear-1], excluding self-year
      const candidateYears = Array.from(yearMap.keys())
        .filter((y) => y >= startYear && y <= endYear && y !== curYear)
        .sort((a, b) => b - a);

      if (candidateYears.length === 0) {
        return { date: d.date, current, avg5y: null, yearsUsed: 0 };
      }

      const yearMeans = candidateYears.map((y) => {
        matchedYearSet.add(y);
        const vals = yearMap.get(y) || [];
        return vals.reduce((s, v) => s + v, 0) / vals.length;
      });
      const avg5y = Number(
        (yearMeans.reduce((s, v) => s + v, 0) / yearMeans.length).toFixed(1)
      );
      return {
        date: d.date,
        current,
        avg5y,
        yearsUsed: candidateYears.length,
      };
    });

    const currentMean = Number(
      (points.reduce((s, p) => s + p.current, 0) / points.length).toFixed(1)
    );
    const validBaseline = points.filter((p) => p.avg5y !== null) as {
      avg5y: number;
    }[];
    const baselineMean =
      validBaseline.length > 0
        ? Number(
            (
              validBaseline.reduce((s, p) => s + p.avg5y, 0) /
              validBaseline.length
            ).toFixed(1)
          )
        : null;

    return {
      points,
      matchedYears: Array.from(matchedYearSet).sort((a, b) => a - b),
      currentMean,
      baselineMean,
    };
  }, [archiveDays, baselineRows, comparisonMetric]);

  const comparisonChartModel = useMemo(() => {
    const pts = comparisonData.points;
    if (pts.length === 0) return null;
    const width = 760;
    const height = 220;
    const padL = 46;
    const padR = 24;
    const padT = 20;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const values = pts.flatMap((p) =>
      p.avg5y !== null ? [p.current, p.avg5y] : [p.current]
    );
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const minVal =
      comparisonMetric === 'precipSum' ||
      comparisonMetric === 'solarMj' ||
      comparisonMetric === 'et0Mm'
        ? Math.max(0, Math.floor(rawMin - 1))
        : Math.floor(rawMin - 2);
    const maxVal = Math.ceil(rawMax + (comparisonMetric === 'precipSum' ? 2 : 2));

    const xFor = (idx: number) =>
      pts.length === 1
        ? padL + plotW / 2
        : padL + (idx / (pts.length - 1)) * plotW;

    const yFor = (val: number) =>
      padT + plotH - ((val - minVal) / Math.max(1, maxVal - minVal)) * plotH;

    const currentPath = pts
      .map(
        (p, i) =>
          `${i === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yFor(p.current).toFixed(1)}`
      )
      .join(' ');

    // Build contiguous segments for 5-year baseline
    const avgSegments: string[] = [];
    let currentSegment: string[] = [];
    pts.forEach((p, i) => {
      if (p.avg5y !== null) {
        currentSegment.push(
          `${currentSegment.length === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yFor(p.avg5y).toFixed(1)}`
        );
      } else if (currentSegment.length > 0) {
        if (currentSegment.length > 1) avgSegments.push(currentSegment.join(' '));
        currentSegment = [];
      }
    });
    if (currentSegment.length > 1) avgSegments.push(currentSegment.join(' '));

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      minVal,
      maxVal,
      xFor,
      yFor,
      currentPath,
      avgSegments,
    };
  }, [comparisonData.points, comparisonMetric]);

  const activeArchiveDay =
    hoveredArchiveIdx !== null ? archiveDays[hoveredArchiveIdx] : null;
  const activeCompPoint =
    hoveredCompIdx !== null ? comparisonData.points[hoveredCompIdx] : null;

  return (
    <section
      id="datahub-section"
      className={
        embedded
          ? 'bg-[#F3EFE6]/60 border border-[#052E1C]/12 rounded-2xl p-5 sm:p-6 shadow-xs'
          : 'py-10 lg:py-14 bg-[#F3EFE6]/60 border-t border-[#052E1C]/10'
      }
    >
      <div
        className={
          embedded
            ? 'space-y-5'
            : 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8'
        }
      >
        {/* Heading */}
        <div
          className={`flex flex-col md:flex-row md:items-end justify-between gap-4 ${
            embedded ? '' : 'mb-8'
          }`}
        >
          <div>
            <p className="text-xs font-bold text-emerald-700 mb-1">
              {isAr
                ? 'مركز البيانات والتكامل التحليلي والأرشيف المناخي'
                : 'Analytics Data Hub, Historical Archive & External Pipelines'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#052E1C] text-balance">
              {isAr
                ? 'الأرشيف التاريخي ولوحات Tableau و Looker Studio وتكامل Google Sheets'
                : 'Historical Climate Archive, Tableau, Looker Studio & Google Sheets'}
            </h2>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleExportGovernorateCsv}
              className="px-4 py-2 rounded-lg bg-white border border-[#052E1C]/15 hover:border-emerald-600 text-xs font-bold text-[#052E1C] flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>{isAr ? 'تصدير CSV لـ Colab' : 'Export CSV for Colab'}</span>
            </button>
          </div>
        </div>

        <div
          className={`grid grid-cols-1 ${
            embedded ? 'xl:grid-cols-12 gap-5' : 'lg:grid-cols-12 gap-6'
          } items-start`}
        >
          {/* Left 8 cols: Interactive BI & Historical Archive Viewport */}
          <div
            className={`${
              embedded ? 'xl:col-span-8 p-5' : 'lg:col-span-8 p-6'
            } bg-white border border-[#052E1C]/10 rounded-2xl`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-1 p-1 bg-[#FBF9F5] rounded-xl border border-[#052E1C]/10 flex-wrap">
                <button
                  type="button"
                  onClick={() => setActiveEmbed('archive')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    activeEmbed === 'archive' ? 'gloss-emerald text-white' : 'text-[#052E1C]/75'
                  }`}
                >
                  {isAr ? 'الأرشيف التاريخي (Archive)' : 'Historical Archive'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveEmbed('matrix')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    activeEmbed === 'matrix' ? 'gloss-emerald text-white' : 'text-[#052E1C]/75'
                  }`}
                >
                  {isAr ? 'مصفوفة المحافظات (14)' : '14-Gov Matrix'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveEmbed('looker')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    activeEmbed === 'looker' ? 'gloss-emerald text-white' : 'text-[#052E1C]/75'
                  }`}
                >
                  Google Looker Studio
                </button>
                <button
                  type="button"
                  onClick={() => setActiveEmbed('tableau')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    activeEmbed === 'tableau' ? 'gloss-emerald text-white' : 'text-[#052E1C]/75'
                  }`}
                >
                  Tableau Dashboard
                </button>
              </div>

              {(activeEmbed === 'looker' || activeEmbed === 'tableau') &&
                activeUrl &&
                isSafeEmbedUrl(activeUrl) && (
                  <a
                    href={activeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1"
                  >
                    <span>{isAr ? 'فتح في نافذة مستقلة' : 'Open External'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
            </div>

            {activeEmbed === 'archive' ? (
              <div className="space-y-5">
                {/* Query Controls: 14 Governorates + start_date + end_date */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadArchiveData(archiveGovId, startDate, endDate);
                  }}
                  className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="archive-gov-select"
                      className="block text-xs font-bold text-[#052E1C] mb-1"
                    >
                      {isAr ? 'المحافظة السورية (14)' : 'Governorate (14)'}
                    </label>
                    <select
                      id="archive-gov-select"
                      value={archiveGovId}
                      onChange={(e) => onSelectGov(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-xs sm:text-sm font-bold text-[#052E1C]"
                    >
                      {ARCHIVE_GOVERNORATES.map((g) => (
                        <option key={g.id} value={g.id}>
                          {isAr
                            ? `${g.nameAr} (${g.lat.toFixed(4)}, ${g.lon.toFixed(4)})`
                            : `${g.nameEn} (${g.lat.toFixed(4)}, ${g.lon.toFixed(4)})`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="archive-start-date"
                      className="block text-xs font-bold text-[#052E1C] mb-1"
                    >
                      {isAr ? 'من تاريخ (start_date)' : 'Start Date'}
                    </label>
                    <input
                      id="archive-start-date"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full h-10 px-2.5 rounded-lg border border-[#052E1C]/20 bg-white text-xs font-mono-tabular"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="archive-end-date"
                      className="block text-xs font-bold text-[#052E1C] mb-1"
                    >
                      {isAr ? 'إلى تاريخ (end_date)' : 'End Date'}
                    </label>
                    <input
                      id="archive-end-date"
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full h-10 px-2.5 rounded-lg border border-[#052E1C]/20 bg-white text-xs font-mono-tabular"
                    />
                  </div>

                  <div className="sm:col-span-1">
                    <button
                      type="submit"
                      disabled={archiveLoading}
                      title={isAr ? 'استعلام الأرشيف' : 'Query Archive'}
                      className="w-full h-10 rounded-lg gloss-emerald text-white text-xs font-bold flex items-center justify-center cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${archiveLoading ? 'animate-spin' : ''}`}
                      />
                    </button>
                  </div>
                </form>

                {archiveError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
                    {archiveError}
                  </div>
                )}

                {/* Archive Summary Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <div className="p-3 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10">
                    <div className="text-[11px] text-[#052E1C]/65 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{isAr ? 'عدد الأيام' : 'Days'}</span>
                    </div>
                    <div className="text-lg font-extrabold text-[#052E1C] font-mono-tabular mt-0.5">
                      {archiveDays.length}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10">
                    <div className="text-[11px] text-[#052E1C]/65 flex items-center gap-1">
                      <Thermometer className="w-3.5 h-3.5 text-amber-600" />
                      <span>{isAr ? 'متوسط العظمى' : 'Mean Max'}</span>
                    </div>
                    <div className="text-lg font-extrabold text-amber-700 font-mono-tabular mt-0.5">
                      {archiveSummary.avgMax}°C
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10">
                    <div className="text-[11px] text-[#052E1C]/65 flex items-center gap-1">
                      <Thermometer className="w-3.5 h-3.5 text-sky-600" />
                      <span>{isAr ? 'متوسط الصغرى' : 'Mean Min'}</span>
                    </div>
                    <div className="text-lg font-extrabold text-sky-700 font-mono-tabular mt-0.5">
                      {archiveSummary.avgMin}°C
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10">
                    <div className="text-[11px] text-[#052E1C]/65 flex items-center gap-1">
                      <CloudRain className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{isAr ? 'إجمالي الهطول' : 'Total Rain'}</span>
                    </div>
                    <div className="text-lg font-extrabold text-emerald-700 font-mono-tabular mt-0.5">
                      {archiveSummary.totalRain} mm
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10">
                    <div className="text-[11px] text-[#052E1C]/65 flex items-center gap-1">
                      <Sun className="w-3.5 h-3.5 text-orange-600" />
                      <span>{isAr ? 'متوسط الإشعاع' : 'Mean Solar'}</span>
                    </div>
                    <div className="text-lg font-extrabold text-orange-700 font-mono-tabular mt-0.5">
                      {archiveSummary.avgSolarMj} <span className="text-xs font-semibold">MJ/m²</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10">
                    <div className="text-[11px] text-[#052E1C]/65 flex items-center gap-1">
                      <TrendingUp className="w-3.5 h-3.5 text-teal-700" />
                      <span>{isAr ? 'متوسط ET₀' : 'Mean ET₀'}</span>
                    </div>
                    <div className="text-lg font-extrabold text-teal-800 font-mono-tabular mt-0.5">
                      {archiveSummary.avgEt0} <span className="text-xs font-semibold">mm</span>
                    </div>
                  </div>
                </div>

                {/* Historical Chart: Max Temp, Min Temp & Daily Precipitation */}
                {chartModel && archiveDays.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
                      <div className="flex items-center gap-4 flex-wrap font-semibold">
                        <span className="flex items-center gap-1.5 text-amber-700">
                          <span className="w-3 h-0.5 bg-amber-600 inline-block" />
                          {isAr ? 'العظمى (°C)' : 'Max Temp (°C)'}
                        </span>
                        <span className="flex items-center gap-1.5 text-sky-700">
                          <span className="w-3 h-0.5 bg-sky-600 inline-block" />
                          {isAr ? 'الصغرى (°C)' : 'Min Temp (°C)'}
                        </span>
                        <span className="flex items-center gap-1.5 text-emerald-700">
                          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/70 inline-block" />
                          {isAr ? 'الهطول اليومي (mm)' : 'Daily Rain (mm)'}
                        </span>
                      </div>
                      <span className="font-mono-tabular text-[#052E1C]">
                        {activeArchiveDay
                          ? `${activeArchiveDay.date} · ${activeArchiveDay.tempMax}°/${activeArchiveDay.tempMin}°C · ${activeArchiveDay.precipitationSum} mm · ${activeArchiveDay.shortwaveRadiationSum.toFixed(1)} MJ/m²`
                          : isAr
                            ? `${selectedArchiveGov.nameAr} (${selectedArchiveGov.lat}, ${selectedArchiveGov.lon})`
                            : `${selectedArchiveGov.nameEn} (${selectedArchiveGov.lat}, ${selectedArchiveGov.lon})`}
                      </span>
                    </div>

                    <div className="w-full overflow-x-auto">
                      <svg
                        viewBox={`0 0 ${chartModel.width} ${chartModel.height}`}
                        className="w-full min-w-[540px] h-56 select-none"
                      >
                        {/* Horizontal Gridlines */}
                        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                          const y = chartModel.padT + ratio * chartModel.plotH;
                          const tVal = Math.round(
                            chartModel.maxT - ratio * (chartModel.maxT - chartModel.minT)
                          );
                          return (
                            <g key={ratio}>
                              <line
                                x1={chartModel.padL}
                                x2={chartModel.width - chartModel.padR}
                                y1={y}
                                y2={y}
                                stroke="rgba(5, 46, 28, 0.09)"
                                strokeDasharray="3 3"
                              />
                              <text
                                x={chartModel.padL - 8}
                                y={y + 3}
                                textAnchor="end"
                                fontSize="10"
                                fill="rgba(5, 46, 28, 0.55)"
                              >
                                {tVal}°
                              </text>
                            </g>
                          );
                        })}

                        {/* Precipitation Bars */}
                        {archiveDays.map((d, i) => {
                          const x = chartModel.xFor(i);
                          const h = chartModel.barH(d.precipitationSum);
                          const barW = Math.max(
                            3,
                            Math.min(14, chartModel.plotW / Math.max(1, archiveDays.length) - 2)
                          );
                          return (
                            <rect
                              key={`bar-${d.date}`}
                              x={x - barW / 2}
                              y={chartModel.padT + chartModel.plotH - h}
                              width={barW}
                              height={Math.max(0, h)}
                              rx={2}
                              fill="#10B981"
                              fillOpacity={hoveredArchiveIdx === i ? 0.95 : 0.45}
                            />
                          );
                        })}

                        {/* Temperature Lines */}
                        <path
                          d={chartModel.maxPath}
                          fill="none"
                          stroke="#D97706"
                          strokeWidth="2.4"
                          strokeLinejoin="round"
                        />
                        <path
                          d={chartModel.minPath}
                          fill="none"
                          stroke="#0284C7"
                          strokeWidth="2.4"
                          strokeLinejoin="round"
                        />

                        {/* Interactive Hover Columns */}
                        {archiveDays.map((d, i) => {
                          const x = chartModel.xFor(i);
                          const colW = Math.max(
                            8,
                            chartModel.plotW / Math.max(1, archiveDays.length)
                          );
                          return (
                            <g
                              key={`hit-${d.date}`}
                              onMouseEnter={() => setHoveredArchiveIdx(i)}
                              onClick={() => setHoveredArchiveIdx(i)}
                              className="cursor-pointer"
                            >
                              <rect
                                x={x - colW / 2}
                                y={chartModel.padT}
                                width={colW}
                                height={chartModel.plotH}
                                fill="transparent"
                              />
                              {hoveredArchiveIdx === i && (
                                <>
                                  <line
                                    x1={x}
                                    x2={x}
                                    y1={chartModel.padT}
                                    y2={chartModel.padT + chartModel.plotH}
                                    stroke="#052E1C"
                                    strokeOpacity={0.25}
                                  />
                                  <circle
                                    cx={x}
                                    cy={chartModel.yTemp(d.tempMax)}
                                    r={4}
                                    fill="#D97706"
                                  />
                                  <circle
                                    cx={x}
                                    cy={chartModel.yTemp(d.tempMin)}
                                    r={4}
                                    fill="#0284C7"
                                  />
                                </>
                              )}
                            </g>
                          );
                        })}

                        {/* Start / Mid / End X-Axis Dates */}
                        <text
                          x={chartModel.padL}
                          y={chartModel.height - 8}
                          fontSize="10"
                          fill="rgba(5, 46, 28, 0.65)"
                          textAnchor="start"
                        >
                          {archiveDays[0]?.date}
                        </text>
                        {archiveDays.length > 2 && (
                          <text
                            x={chartModel.padL + chartModel.plotW / 2}
                            y={chartModel.height - 8}
                            fontSize="10"
                            fill="rgba(5, 46, 28, 0.65)"
                            textAnchor="middle"
                          >
                            {archiveDays[Math.floor(archiveDays.length / 2)]?.date}
                          </text>
                        )}
                        <text
                          x={chartModel.width - chartModel.padR}
                          y={chartModel.height - 8}
                          fontSize="10"
                          fill="rgba(5, 46, 28, 0.65)"
                          textAnchor="end"
                        >
                          {archiveDays[archiveDays.length - 1]?.date}
                        </text>
                      </svg>
                    </div>
                  </div>
                )}

                {/* 5-Year Same-Period Comparison Curve (Current Daily vs Supabase 5-Year Average) */}
                {comparisonChartModel && comparisonData.points.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                          <TrendingUp className="w-4 h-4" />
                          <span>
                            {isAr
                              ? `منحنى المقارنة: المؤشر اليومي الحالي (${rollingWindow.currentYear}) مقابل متوسط 5 سنوات (${rollingWindow.startYear}–${rollingWindow.endYear})`
                              : `Comparison Curve: Current Daily (${rollingWindow.currentYear}) vs 5-Year Average (${rollingWindow.startYear}–${rollingWindow.endYear})`}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#052E1C]/65 mt-0.5">
                          {baselineLoading
                            ? isAr
                              ? `جاري حساب متوسط نفس الفترة من النافذة المتحركة (${rollingWindow.startYear}–${rollingWindow.endYear}) في Supabase...`
                              : `Computing 5-year rolling baseline (${rollingWindow.startYear}–${rollingWindow.endYear}) from Supabase...`
                            : comparisonData.matchedYears.length > 0
                              ? isAr
                                ? `السنوات المطابقة ضمن المرجع (${rollingWindow.startYear}–${rollingWindow.endYear}): ${comparisonData.matchedYears.join('، ')}`
                                : `Matched years within rolling window (${rollingWindow.startYear}–${rollingWindow.endYear}): ${comparisonData.matchedYears.join(', ')}`
                              : isAr
                                ? `لا توجد سجلات محفوظة لنفس الفترة ضمن (${rollingWindow.startYear}–${rollingWindow.endYear}) لـ ${selectedArchiveGov.nameAr} بعد.`
                                : `No same-period records within (${rollingWindow.startYear}–${rollingWindow.endYear}) saved in Supabase for ${selectedArchiveGov.nameEn} yet.`}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 p-1 bg-white rounded-lg border border-[#052E1C]/10 flex-wrap">
                        {(
                          [
                            { id: 'tempMax', ar: 'العظمى °C', en: 'Max °C' },
                            { id: 'tempMin', ar: 'الصغرى °C', en: 'Min °C' },
                            { id: 'precipSum', ar: 'الهطول mm', en: 'Rain mm' },
                            { id: 'solarMj', ar: 'الإشعاع MJ/m²', en: 'Solar MJ/m²' },
                            { id: 'et0Mm', ar: 'ET₀ mm', en: 'ET₀ mm' },
                          ] as const
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setComparisonMetric(m.id);
                              setHoveredCompIdx(null);
                            }}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                              comparisonMetric === m.id
                                ? 'gloss-emerald text-white'
                                : 'text-[#052E1C]/70 hover:text-[#052E1C]'
                            }`}
                          >
                            {isAr ? m.ar : m.en}
                          </button>
                        ))}
                      </div>
                    </div>

                    {baselineError && (
                      <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 space-y-0.5">
                        <div className="font-bold font-mono-tabular">
                          error.code: {baselineError.code}
                        </div>
                        <div className="font-semibold break-words">
                          error.message: {baselineError.message}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-4 flex-wrap font-semibold">
                        <span className="flex items-center gap-1.5 text-emerald-700">
                          <span className="w-3.5 h-0.5 bg-emerald-600 inline-block" />
                          {isAr
                            ? `الحالي (المتوسط: ${comparisonData.currentMean})`
                            : `Current (Mean: ${comparisonData.currentMean})`}
                        </span>
                        <span className="flex items-center gap-1.5 text-[#052E1C]">
                          <span className="w-3.5 h-0.5 border-t-2 border-dashed border-[#052E1C] inline-block" />
                          {isAr
                            ? `متوسط 5 سنوات (${comparisonData.baselineMean !== null ? comparisonData.baselineMean : '—'})`
                            : `5-Yr Avg (${comparisonData.baselineMean !== null ? comparisonData.baselineMean : '—'})`}
                        </span>
                      </div>
                      <span className="font-mono-tabular text-[#052E1C]">
                        {activeCompPoint
                          ? `${activeCompPoint.date} · ${isAr ? 'حالي' : 'Cur'}: ${activeCompPoint.current} · ${isAr ? 'متوسط 5س' : '5Y'}: ${activeCompPoint.avg5y !== null ? activeCompPoint.avg5y : '—'}`
                          : comparisonData.baselineMean !== null
                            ? `Δ ${(comparisonData.currentMean - comparisonData.baselineMean) >= 0 ? '+' : ''}${(comparisonData.currentMean - comparisonData.baselineMean).toFixed(1)}`
                            : ''}
                      </span>
                    </div>

                    <div className="w-full overflow-x-auto">
                      <svg
                        viewBox={`0 0 ${comparisonChartModel.width} ${comparisonChartModel.height}`}
                        className="w-full min-w-[540px] h-52 select-none"
                      >
                        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                          const y =
                            comparisonChartModel.padT +
                            ratio * comparisonChartModel.plotH;
                          const val = (
                            comparisonChartModel.maxVal -
                            ratio *
                              (comparisonChartModel.maxVal -
                                comparisonChartModel.minVal)
                          ).toFixed(1);
                          return (
                            <g key={ratio}>
                              <line
                                x1={comparisonChartModel.padL}
                                x2={
                                  comparisonChartModel.width -
                                  comparisonChartModel.padR
                                }
                                y1={y}
                                y2={y}
                                stroke="rgba(5, 46, 28, 0.09)"
                                strokeDasharray="3 3"
                              />
                              <text
                                x={comparisonChartModel.padL - 8}
                                y={y + 3}
                                textAnchor="end"
                                fontSize="10"
                                fill="rgba(5, 46, 28, 0.55)"
                              >
                                {val}
                              </text>
                            </g>
                          );
                        })}

                        {/* 5-Year Average Dashed Baseline Curve */}
                        {comparisonChartModel.avgSegments.map((seg, idx) => (
                          <path
                            key={idx}
                            d={seg}
                            fill="none"
                            stroke="#052E1C"
                            strokeWidth="2"
                            strokeDasharray="6 4"
                            strokeLinejoin="round"
                            strokeOpacity={0.78}
                          />
                        ))}

                        {comparisonData.points.map((p, i) =>
                          p.avg5y !== null ? (
                            <circle
                              key={`avg-dot-${p.date}`}
                              cx={comparisonChartModel.xFor(i)}
                              cy={comparisonChartModel.yFor(p.avg5y)}
                              r={hoveredCompIdx === i ? 4.5 : 2.2}
                              fill="#052E1C"
                              fillOpacity={0.85}
                            />
                          ) : null
                        )}

                        {/* Current Daily Curve */}
                        <path
                          d={comparisonChartModel.currentPath}
                          fill="none"
                          stroke="#10B981"
                          strokeWidth="2.6"
                          strokeLinejoin="round"
                        />

                        {/* Hover Targets */}
                        {comparisonData.points.map((p, i) => {
                          const x = comparisonChartModel.xFor(i);
                          const colW = Math.max(
                            8,
                            comparisonChartModel.plotW /
                              Math.max(1, comparisonData.points.length)
                          );
                          return (
                            <g
                              key={`comp-hit-${p.date}`}
                              onMouseEnter={() => setHoveredCompIdx(i)}
                              onClick={() => setHoveredCompIdx(i)}
                              className="cursor-pointer"
                            >
                              <rect
                                x={x - colW / 2}
                                y={comparisonChartModel.padT}
                                width={colW}
                                height={comparisonChartModel.plotH}
                                fill="transparent"
                              />
                              {hoveredCompIdx === i && (
                                <>
                                  <line
                                    x1={x}
                                    x2={x}
                                    y1={comparisonChartModel.padT}
                                    y2={
                                      comparisonChartModel.padT +
                                      comparisonChartModel.plotH
                                    }
                                    stroke="#052E1C"
                                    strokeOpacity={0.25}
                                  />
                                  <circle
                                    cx={x}
                                    cy={comparisonChartModel.yFor(p.current)}
                                    r={4.5}
                                    fill="#10B981"
                                  />
                                </>
                              )}
                            </g>
                          );
                        })}

                        <text
                          x={comparisonChartModel.padL}
                          y={comparisonChartModel.height - 8}
                          fontSize="10"
                          fill="rgba(5, 46, 28, 0.65)"
                          textAnchor="start"
                        >
                          {comparisonData.points[0]?.date}
                        </text>
                        {comparisonData.points.length > 2 && (
                          <text
                            x={
                              comparisonChartModel.padL +
                              comparisonChartModel.plotW / 2
                            }
                            y={comparisonChartModel.height - 8}
                            fontSize="10"
                            fill="rgba(5, 46, 28, 0.65)"
                            textAnchor="middle"
                          >
                            {
                              comparisonData.points[
                                Math.floor(comparisonData.points.length / 2)
                              ]?.date
                            }
                          </text>
                        )}
                        <text
                          x={
                            comparisonChartModel.width -
                            comparisonChartModel.padR
                          }
                          y={comparisonChartModel.height - 8}
                          fontSize="10"
                          fill="rgba(5, 46, 28, 0.65)"
                          textAnchor="end"
                        >
                          {
                            comparisonData.points[
                              comparisonData.points.length - 1
                            ]?.date
                          }
                        </text>
                      </svg>
                    </div>
                  </div>
                )}

                {/* Historical Data Table */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#052E1C]">
                    {isAr
                      ? `الجدول اليومي التاريخي — ${selectedArchiveGov.nameAr}`
                      : `Historical Daily Records — ${selectedArchiveGov.nameEn}`}
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleSaveToSupabase()}
                          disabled={archiveDays.length === 0 || savingSupabase || syncingDecBaseline}
                          className="px-3 py-1.5 rounded-lg gloss-emerald text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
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
                        <button
                          type="button"
                          onClick={() => void handleSyncDecemberBaseline()}
                          disabled={syncingDecBaseline || savingSupabase}
                          className="px-3 py-1.5 rounded-lg bg-[#052E1C] hover:bg-[#052E1C]/90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 text-emerald-300 ${syncingDecBaseline ? 'animate-spin' : ''}`}
                          />
                          <span>
                            {syncingDecBaseline
                              ? isAr
                                ? syncingDecYear
                                  ? `جاري المزامنة (${syncingDecYear})...`
                                  : `جاري المزامنة (${rollingWindow.startYear}–${rollingWindow.endYear})...`
                                : syncingDecYear
                                  ? `Syncing (${syncingDecYear})...`
                                  : `Sync Dec Baseline (${rollingWindow.startYear}–${rollingWindow.endYear})`
                              : isAr
                                ? `مزامنة مرجع ديسمبر (${rollingWindow.startYear}–${rollingWindow.endYear})`
                                : `Sync Dec Baseline (${rollingWindow.startYear}–${rollingWindow.endYear})`}
                          </span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={handleExportArchiveCsv}
                      disabled={archiveDays.length === 0}
                      className="px-3 py-1.5 rounded-lg border border-[#052E1C]/15 hover:border-emerald-600 text-xs font-bold text-[#052E1C] flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{isAr ? 'تصدير CSV' : 'Export CSV'}</span>
                    </button>
                  </div>
                </div>

                {supabaseFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs ${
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

                <div className="max-h-64 overflow-y-auto border border-[#052E1C]/10 rounded-xl">
                  <table className="w-full text-start border-collapse text-xs sm:text-sm">
                    <thead className="sticky top-0 bg-[#FBF9F5] border-b border-[#052E1C]/15 text-[#052E1C]/75">
                      <tr>
                        <th className="py-2.5 px-3 text-start font-bold">
                          {isAr ? 'التاريخ' : 'Date'}
                        </th>
                        <th className="py-2.5 px-3 text-end font-bold">
                          {isAr ? 'العظمى (°C)' : 'Max Temp (°C)'}
                        </th>
                        <th className="py-2.5 px-3 text-end font-bold">
                          {isAr ? 'الصغرى (°C)' : 'Min Temp (°C)'}
                        </th>
                        <th className="py-2.5 px-3 text-end font-bold">
                          {isAr ? 'مجموع الهطول (mm)' : 'Precipitation (mm)'}
                        </th>
                        <th className="py-2.5 px-3 text-end font-bold">
                          {isAr ? 'الإشعاع الشمسي (MJ/m²)' : 'Solar Radiation (MJ/m²)'}
                        </th>
                        <th className="py-2.5 px-3 text-end font-bold">
                          {isAr ? 'ET₀ (mm)' : 'ET₀ (mm)'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#052E1C]/10">
                      {archiveLoading ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-xs text-[#052E1C]/60">
                            {isAr
                              ? 'جاري جلب السجلات التاريخية من archive-api.open-meteo.com...'
                              : 'Fetching archive records from archive-api.open-meteo.com...'}
                          </td>
                        </tr>
                      ) : archiveDays.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-xs text-[#052E1C]/60">
                            {isAr
                              ? 'لا توجد بيانات معروضة حالياً. اختر المحافظة والتواريخ واضغط تحديث.'
                              : 'No records loaded yet. Select governorate and dates to query.'}
                          </td>
                        </tr>
                      ) : (
                        archiveDays.map((row) => (
                          <tr key={row.date} className="hover:bg-[#FBF9F5]">
                            <td className="py-2 px-3 font-mono-tabular font-semibold text-[#052E1C]">
                              {row.date}
                            </td>
                            <td className="py-2 px-3 text-end font-mono-tabular text-amber-700 font-bold">
                              {row.tempMax.toFixed(1)}
                            </td>
                            <td className="py-2 px-3 text-end font-mono-tabular text-sky-700 font-bold">
                              {row.tempMin.toFixed(1)}
                            </td>
                            <td className="py-2 px-3 text-end font-mono-tabular text-emerald-700 font-bold">
                              {row.precipitationSum.toFixed(1)}
                            </td>
                            <td className="py-2 px-3 text-end font-mono-tabular text-orange-700 font-bold">
                              {row.shortwaveRadiationSum.toFixed(1)}
                            </td>
                            <td className="py-2 px-3 text-end font-mono-tabular text-teal-800 font-bold">
                              {row.et0Mm.toFixed(2)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : activeEmbed === 'matrix' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[#052E1C]/15 text-[#052E1C]/70">
                      <th className="py-2.5 px-3 text-start font-bold">
                        {isAr ? 'المحافظة' : 'Governorate'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-bold">
                        {isAr ? 'الإشعاع (kWh/m²)' : 'Solar (kWh/m²)'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-bold">
                        {isAr ? 'الهطول (mm)' : 'Rain (mm)'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-bold">
                        {isAr ? 'الرطوبة (%)' : 'Humidity (%)'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-bold">
                        {isAr ? 'نقاط معتمدة' : 'Approved Pins'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#052E1C]/10">
                    {SYRIA_GOVERNORATES.map((g) => {
                      const count = markers.filter((m) => m.governorateId === g.id).length;
                      return (
                        <tr key={g.id} className="hover:bg-[#FBF9F5]">
                          <td className="py-2.5 px-3 font-bold text-[#052E1C]">
                            {isAr ? g.nameAr : g.nameEn}
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono-tabular">
                            {g.baseSolarKwh.toFixed(1)}
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono-tabular">
                            {g.baseRainMm.toFixed(1)}
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono-tabular">
                            {g.baseHumidity}%
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono-tabular font-bold text-emerald-700">
                            {count}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : canRenderIframe ? (
              <div className="w-full h-[460px] rounded-xl overflow-hidden border border-[#052E1C]/15 bg-[#FBF9F5]">
                <iframe
                  src={activeUrl}
                  title={activeEmbed === 'looker' ? 'Google Looker Studio' : 'Tableau Dashboard'}
                  sandbox="allow-scripts allow-same-origin allow-popups"
                  className="w-full h-full border-0"
                />
              </div>
            ) : (
              <div className="h-[340px] rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 flex flex-col items-center justify-center p-6 text-center">
                <BarChart3 className="w-10 h-10 text-emerald-700 mb-3" />
                <h4 className="text-base font-extrabold text-[#052E1C]">
                  {activeEmbed === 'looker'
                    ? isAr
                      ? 'تضمين لوحة Google Looker Studio'
                      : 'Google Looker Studio Embed Ready'
                    : isAr
                      ? 'تضمين لوحة Tableau التفاعلية'
                      : 'Tableau Interactive Dashboard Ready'}
                </h4>
                <p className="text-xs text-[#052E1C]/70 max-w-md mt-1.5 leading-relaxed">
                  {isAr
                    ? 'لم يتم ربط رابط لوحة خارجي بعد من إدارة المنصة. يتم عرض البيانات الحية حالياً في الأرشيف التاريخي ومصفوفة المحافظات وتحديثات Google Sheets.'
                    : 'No external BI embed URL has been configured by the Super Admin yet. Live metrics remain accessible in the Historical Archive, 14-Gov Matrix, and Google Sheets sync.'}
                </p>
              </div>
            )}
          </div>

          {/* Right 4 cols: Google Colab & Google Sheets Live Data Pipeline */}
          <div className={`${embedded ? 'xl:col-span-4' : 'lg:col-span-4'} space-y-5`}>
            <div className="bg-white border border-[#052E1C]/10 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <FileSpreadsheet className="w-4 h-4" />
                <span>
                  {isAr ? 'ربط تحديثات Google Sheets' : 'Google Sheets Live Sync'}
                </span>
              </div>

              <p className="text-xs text-[#052E1C]/75 leading-relaxed">
                {isAr
                  ? 'اربط رابط جدول Google Sheets المنشور بصيغة CSV لقراءة بيانات الإنتاج والمحاصيل الفورية.'
                  : 'Connect a published Google Sheets CSV URL to pull live agricultural telemetry rows.'}
              </p>

              <input
                type="url"
                value={sheetUrlInput}
                onChange={(e) => setSheetUrlInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/.../pub?output=csv"
                className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-xs font-mono-tabular"
              />

              <button
                type="button"
                onClick={handleSyncSheets}
                disabled={syncing}
                className="w-full py-2.5 px-4 rounded-lg gloss-emerald text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{isAr ? 'جلب وتحديث البيانات الآن' : 'Fetch & Sync Sheet Now'}</span>
              </button>

              {syncError && <p className="text-xs text-red-700 font-semibold">{syncError}</p>}

              {sheetRows.length > 0 && (
                <div className="max-h-44 overflow-auto border border-[#052E1C]/10 rounded-lg p-2 bg-[#FBF9F5] text-[11px] font-mono-tabular">
                  {sheetRows.map((row, idx) => (
                    <div
                      key={idx}
                      className={`py-1 px-1.5 truncate ${
                        idx === 0 ? 'font-bold text-emerald-800 border-b border-[#052E1C]/10' : ''
                      }`}
                    >
                      {row.join(' | ')}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="deep-forest-surface text-white rounded-2xl p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                <Terminal className="w-4 h-4" />
                <span>{isAr ? 'مفكرة النمذجة · Google Colab' : 'Forecasting Pipeline · Google Colab'}</span>
              </div>
              <p className="text-xs text-white/85 leading-relaxed">
                {isAr
                  ? config.notesAr ||
                    'تُستخدم دفاتر Google Colab لتدريب نماذج التنبؤ بالإشعاع الشمسي ومعدل الهطول وتصدير النتائج مباشرة إلى Google Sheets و Looker Studio.'
                  : config.notesEn ||
                    'Google Colab notebooks train solar & rainfall forecasting models and push predictions straight to Google Sheets and Looker Studio.'}
              </p>
              {config.colabNotebookUrl && isSafeEmbedUrl(config.colabNotebookUrl) ? (
                <a
                  href={config.colabNotebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-[#052E1C] text-xs font-bold"
                >
                  <span>{isAr ? 'فتح دفتر Google Colab' : 'Open Colab Notebook'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="inline-block text-[11px] text-emerald-200/80">
                  {isAr
                    ? 'يمكن للمشرفة العليا إضافة رابط Colab المعتمد من لوحة الإدارة.'
                    : 'Super Admin can attach the active Colab notebook URL from the admin console.'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Saved Yearly Summaries from Supabase (climate_yearly_summary + live climate_forecasts) */}
        <div className="mt-6 bg-white border border-[#052E1C]/10 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 mb-0.5">
                <Database className="w-4 h-4" />
                <span>
                  {yearlySourceMode === 'merged'
                    ? 'Supabase · climate_yearly_summary + climate_forecasts'
                    : yearlySourceMode === 'forecasts'
                      ? 'Supabase · climate_forecasts (Live Aggregate)'
                      : 'Supabase · public.climate_yearly_summary'}
                </span>
              </div>
              <h3 className="text-lg font-extrabold text-[#052E1C]">
                {isAr
                  ? 'الملخصات السنوية المناخية المحفوظة'
                  : 'Saved Yearly Climate Summaries'}
              </h3>
              <p className="text-[11px] text-[#052E1C]/65 mt-0.5">
                {isAr
                  ? `النافذة الزمنية المتحركة لآخر 5 سنوات: ${rollingWindow.startYear}–${rollingWindow.endYear} + سنة المقارنة الحالية ${rollingWindow.currentYear} (السنوات الأقدم محفوظة في الأرشيف فقط).`
                  : `5-Year Rolling Window: ${rollingWindow.startYear}–${rollingWindow.endYear} + current comparison year ${rollingWindow.currentYear} (older years remain archived in Supabase).`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void fetchYearlySummaries()}
              disabled={yearlyLoading}
              className="px-3.5 py-2 rounded-lg border border-[#052E1C]/15 hover:border-emerald-600 text-xs font-bold text-[#052E1C] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-700 ${yearlyLoading ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'تحديث الملخصات' : 'Refresh Summaries'}</span>
            </button>
          </div>

          {yearlyError && (
            <div className="mb-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
              <div className="font-bold font-mono-tabular">
                error.code: {yearlyError.code}
              </div>
              <div className="font-semibold break-words">
                error.message: {yearlyError.message}
              </div>
            </div>
          )}

          {yearlyLoading ? (
            <p className="text-xs text-[#052E1C]/65 py-4">
              {isAr
                ? 'جاري تحميل الملخصات السنوية من Supabase...'
                : 'Loading yearly summaries from Supabase...'}
            </p>
          ) : yearlySummaries.length === 0 ? (
            <div className="p-5 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 text-xs text-[#052E1C]/70">
              {isAr
                ? 'لا توجد ملخصات سنوية معروضة حالياً. استخدم زر "حفظ في Supabase" لإرسال بيانات المحافظة أعلاه.'
                : 'No yearly summaries found yet. Use "Save to Supabase" above to insert forecast/archive records.'}
            </div>
          ) : (
            <div className="overflow-x-auto border border-[#052E1C]/10 rounded-xl">
              <table className="w-full text-start border-collapse text-xs sm:text-sm">
                <thead className="bg-[#FBF9F5] border-b border-[#052E1C]/15 text-[#052E1C]/75">
                  <tr>
                    {[
                      { key: 'governorate', ar: 'المحافظة', en: 'Governorate' },
                      { key: 'year', ar: 'السنة', en: 'Year' },
                      { key: 'days_count', ar: 'عدد الأيام المسجلة', en: 'Recorded Days' },
                      { key: 'avg_temp_max', ar: 'متوسط العظمى (°م)', en: 'Avg Max (°C)' },
                      { key: 'avg_temp_min', ar: 'متوسط الصغرى (°م)', en: 'Avg Min (°C)' },
                      { key: 'total_precip_sum', ar: 'إجمالي الأمطار (ملم)', en: 'Total Rain (mm)' },
                    ].map((col) => (
                      <th key={col.key} className="py-2.5 px-3 text-start font-bold whitespace-nowrap">
                        {isAr ? col.ar : col.en}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#052E1C]/10">
                  {yearlySummaries.map((row, idx) => {
                    const govEn = String(row.governorate ?? '');
                    const matchedGov = ARCHIVE_GOVERNORATES.find(
                      (g) => g.nameEn.toLowerCase() === govEn.toLowerCase()
                    );
                    const govLabel = isAr && matchedGov ? matchedGov.nameAr : govEn || '—';
                    const formatNum = (val: unknown, decimals = 1) =>
                      typeof val === 'number' && Number.isFinite(val)
                        ? Number.isInteger(val)
                          ? String(val)
                          : val.toFixed(decimals)
                        : '—';
                    return (
                      <tr key={`${govEn}-${String(row.year)}-${idx}`} className="hover:bg-[#FBF9F5]">
                        <td className="py-2 px-3 font-bold text-[#052E1C] whitespace-nowrap">
                          {govLabel}
                        </td>
                        <td className="py-2 px-3 font-mono-tabular font-bold text-[#052E1C] whitespace-nowrap">
                          <span>
                            {row.year !== null && row.year !== undefined ? String(row.year) : '—'}
                          </span>
                          {Number(row.year) === rollingWindow.currentYear && (
                            <span className="ms-1.5 text-[10px] font-bold text-emerald-700">
                              {isAr ? '(الحالية)' : '(Current)'}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono-tabular text-[#052E1C]/80 whitespace-nowrap">
                          {formatNum(row.days_count, 0)}
                        </td>
                        <td className="py-2 px-3 font-mono-tabular text-[#052E1C] whitespace-nowrap">
                          {formatNum(row.avg_temp_max, 1)}
                        </td>
                        <td className="py-2 px-3 font-mono-tabular text-[#052E1C] whitespace-nowrap">
                          {formatNum(row.avg_temp_min, 1)}
                        </td>
                        <td className="py-2 px-3 font-mono-tabular text-sky-800 font-semibold whitespace-nowrap">
                          {formatNum(row.total_precip_sum, 1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
