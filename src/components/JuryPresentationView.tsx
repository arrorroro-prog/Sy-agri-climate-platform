import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowRight,
  Droplets,
  Flame,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sprout,
  Sun,
  Thermometer,
  Users,
} from 'lucide-react';
import { SYRIA_GOVERNORATES } from '../data/syriaData';
import { fetchGovernorateForecast } from '../services/climateService';
import { fetchMarketListings, isSupabaseConfigured, supabase } from '../supabaseClient';
import { db } from '../firebase';
import { JurySnapshotRecord, Language, MapMarkerRecord } from '../types';

interface JuryPresentationViewProps {
  lang: Language;
  onExitJury: () => void;
}

type DonutMode = 'beneficiaries' | 'interests';
type ClimateMetric = 'temp' | 'solar' | 'et0';

interface RegionalClimateComparison {
  id: string;
  nameAr: string;
  nameEn: string;
  zoneAr: string;
  zoneEn: string;
  avgTempMax: number;
  avgTempMin: number;
  avgSolarMj: number;
  avgEt0Mm: number;
  daysCount: number;
  source: 'supabase' | 'open-meteo';
  color: string;
}

const THREE_REPRESENTATIVE_REGIONS = [
  {
    id: 'latakia',
    supabaseName: 'Latakia',
    nameAr: 'اللاذقية',
    nameEn: 'Latakia',
    zoneAr: 'الإقليم الساحلي',
    zoneEn: 'Coastal Zone',
    color: '#38bdf8',
  },
  {
    id: 'homs',
    supabaseName: 'Homs',
    nameAr: 'حمص',
    nameEn: 'Homs',
    zoneAr: 'الإقليم الأوسط',
    zoneEn: 'Central Zone',
    color: '#34d399',
  },
  {
    id: 'hasakah',
    supabaseName: 'Al-Hasakah',
    nameAr: 'الحسكة',
    nameEn: 'Al-Hasakah',
    zoneAr: 'إقليم الجزيرة',
    zoneEn: 'Al-Jazira Zone',
    color: '#fbbf24',
  },
] as const;

const DONUT_COLORS = ['#34d399', '#38bdf8', '#fbbf24', '#a78bfa'];

function formatDamascusTime(date: Date, isAr: boolean): string {
  return new Intl.DateTimeFormat(isAr ? 'ar-SY-u-nu-latn' : 'en-GB', {
    timeZone: 'Asia/Damascus',
    hour: '2-digit',
    minute: '2-digit',
    day: 'numeric',
    month: 'short',
    hour12: false,
  }).format(date);
}

export const JuryPresentationView: React.FC<JuryPresentationViewProps> = ({
  lang,
  onExitJury,
}) => {
  const isAr = lang === 'ar';

  const [snapshot, setSnapshot] = useState<JurySnapshotRecord | null>(null);
  const [publicMarkers, setPublicMarkers] = useState<MapMarkerRecord[]>([]);
  const [publicMarketCount, setPublicMarketCount] = useState<number>(0);
  const [climateRegions, setClimateRegions] = useState<RegionalClimateComparison[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date>(() => new Date());

  // Interactive UI controls (strictly read-only presentation controls)
  const [showAllGovs, setShowAllGovs] = useState<boolean>(false);
  const [hoveredGovId, setHoveredGovId] = useState<string | null>(null);
  const [donutMode, setDonutMode] = useState<DonutMode>('beneficiaries');
  const [hoveredSliceIdx, setHoveredSliceIdx] = useState<number | null>(null);
  const [climateMetric, setClimateMetric] = useState<ClimateMetric>('temp');

  const loadLiveJuryData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Strictly zero-PII public reads from Firestore + market listings count from Supabase
      const [snapshotRes, markersRes, marketRes] = await Promise.allSettled([
        getDoc(doc(db, 'publicStats', 'jurySnapshot')),
        getDocs(query(collection(db, 'mapMarkers'), where('isActive', '==', true), limit(300))),
        isSupabaseConfigured
          ? fetchMarketListings({ onlyApproved: true, limitCount: 300 })
          : Promise.resolve([]),
      ]);

      if (snapshotRes.status === 'fulfilled' && snapshotRes.value.exists()) {
        setSnapshot(snapshotRes.value.data() as JurySnapshotRecord);
      } else {
        setSnapshot(null);
      }

      if (markersRes.status === 'fulfilled') {
        setPublicMarkers(
          markersRes.value.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MapMarkerRecord, 'id'>),
          }))
        );
      }

      if (marketRes.status === 'fulfilled') {
        setPublicMarketCount(marketRes.value.length);
      }

      // 2. Live climate comparison across 3 representative Syrian regions from Supabase (fallback to Open-Meteo if empty)
      const regionalResults = await Promise.all(
        THREE_REPRESENTATIVE_REGIONS.map(async (region) => {
          try {
            if (!supabase) {
              throw new Error('SUPABASE_NOT_CONFIGURED');
            }
            const { data, error } = await supabase
              .from('climate_forecasts')
              .select('temp_max, temp_min, shortwave_radiation_sum, et0_fao_evapotranspiration, target_date')
              .eq('governorate', region.supabaseName)
              .order('target_date', { ascending: false })
              .limit(7);

            if (!error && Array.isArray(data) && data.length > 0) {
              const valid = data.filter(
                (r) =>
                  typeof r.temp_max === 'number' &&
                  typeof r.temp_min === 'number'
              );
              if (valid.length > 0) {
                const count = valid.length;
                const avgTempMax =
                  valid.reduce((acc, r) => acc + Number(r.temp_max || 0), 0) / count;
                const avgTempMin =
                  valid.reduce((acc, r) => acc + Number(r.temp_min || 0), 0) / count;
                const avgSolarMj =
                  valid.reduce((acc, r) => acc + Number(r.shortwave_radiation_sum || 0), 0) / count;
                const avgEt0Mm =
                  valid.reduce((acc, r) => acc + Number(r.et0_fao_evapotranspiration || 0), 0) / count;

                return {
                  id: region.id,
                  nameAr: region.nameAr,
                  nameEn: region.nameEn,
                  zoneAr: region.zoneAr,
                  zoneEn: region.zoneEn,
                  avgTempMax: Number(avgTempMax.toFixed(1)),
                  avgTempMin: Number(avgTempMin.toFixed(1)),
                  avgSolarMj: Number(avgSolarMj.toFixed(1)),
                  avgEt0Mm: Number(avgEt0Mm.toFixed(2)),
                  daysCount: count,
                  source: 'supabase' as const,
                  color: region.color,
                };
              }
            }
          } catch {
            // Fall through to live Open-Meteo API
          }

          const govInfo = SYRIA_GOVERNORATES.find((g) => g.id === region.id);
          if (govInfo) {
            const live = await fetchGovernorateForecast(govInfo);
            const days = live.days.slice(0, 7);
            const count = Math.max(1, days.length);
            return {
              id: region.id,
              nameAr: region.nameAr,
              nameEn: region.nameEn,
              zoneAr: region.zoneAr,
              zoneEn: region.zoneEn,
              avgTempMax: Number(
                (days.reduce((acc, d) => acc + d.tempMax, 0) / count).toFixed(1)
              ),
              avgTempMin: Number(
                (days.reduce((acc, d) => acc + d.tempMin, 0) / count).toFixed(1)
              ),
              avgSolarMj: Number(
                (days.reduce((acc, d) => acc + d.solarMj, 0) / count).toFixed(1)
              ),
              avgEt0Mm: Number(
                (days.reduce((acc, d) => acc + d.et0Mm, 0) / count).toFixed(2)
              ),
              daysCount: days.length,
              source: 'open-meteo' as const,
              color: region.color,
            };
          }

          return {
            id: region.id,
            nameAr: region.nameAr,
            nameEn: region.nameEn,
            zoneAr: region.zoneAr,
            zoneEn: region.zoneEn,
            avgTempMax: 0,
            avgTempMin: 0,
            avgSolarMj: 0,
            avgEt0Mm: 0,
            daysCount: 0,
            source: 'open-meteo' as const,
            color: region.color,
          };
        })
      );

      setClimateRegions(regionalResults);
      setLastUpdatedAt(new Date());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLiveJuryData();
  }, [loadLiveJuryData]);

  // Aggregate strictly anonymized metrics combining snapshot + public approved markers
  const agg = useMemo(() => {
    const markerGovCounts = new Map<string, number>();
    let markerFarmers = 0;
    let markerEngineers = 0;
    let markerPharmacies = 0;
    let markerDunams = 0;

    for (const m of publicMarkers) {
      markerGovCounts.set(m.governorateId, (markerGovCounts.get(m.governorateId) || 0) + 1);
      if (m.entityType === 'farmer') markerFarmers += 1;
      else if (m.entityType === 'engineer') markerEngineers += 1;
      else if (m.entityType === 'pharmacy') markerPharmacies += 1;
      markerDunams += Number(m.areaDunams) || 0;
    }

    const totalVisitors = snapshot?.totalVisitors ?? 0;
    const totalUsers = snapshot?.totalUsers ?? 0;
    const totalRegistrations = Math.max(
      snapshot?.totalRegistrations ?? 0,
      publicMarkers.length
    );
    const totalSolarCalcs = snapshot?.totalSolarCalcs ?? 0;
    const totalIrrigationCalcs = snapshot?.totalIrrigationCalcs ?? 0;
    const totalFeedbackCount = snapshot?.totalFeedbackCount ?? 0;
    const totalMarketCount = Math.max(snapshot?.totalMarketCount ?? 0, publicMarketCount);

    const roleFarmers = Math.max(snapshot?.roleFarmers ?? 0, markerFarmers);
    const roleEngineers = Math.max(snapshot?.roleEngineers ?? 0, markerEngineers);
    const rolePharmacies = Math.max(snapshot?.rolePharmacies ?? 0, markerPharmacies);

    const estimatedDunams = Math.max(snapshot?.estimatedDunams ?? 0, Math.round(markerDunams));
    const estimatedSolarKw =
      snapshot?.estimatedSolarKw && snapshot.estimatedSolarKw > 0
        ? snapshot.estimatedSolarKw
        : Number((estimatedDunams * 0.45 + totalSolarCalcs * 7.5).toFixed(1));
    const estimatedWaterSavingPct =
      snapshot?.estimatedWaterSavingPct && snapshot.estimatedWaterSavingPct > 0
        ? snapshot.estimatedWaterSavingPct
        : 38;
    const estimatedFuelSavingPct =
      snapshot?.estimatedFuelSavingPct && snapshot.estimatedFuelSavingPct > 0
        ? snapshot.estimatedFuelSavingPct
        : 76;

    // 14-Governorate distribution sorted descending
    const govRows = SYRIA_GOVERNORATES.map((gov) => {
      const fromSnap = snapshot?.govCounts?.[gov.id] ?? 0;
      const fromMarkers = markerGovCounts.get(gov.id) ?? 0;
      const count = Math.max(fromSnap, fromMarkers);
      return {
        id: gov.id,
        nameAr: gov.nameAr,
        nameEn: gov.nameEn,
        regionAr: gov.regionAr,
        count,
      };
    }).sort((a, b) => b.count - a.count || a.nameAr.localeCompare(b.nameAr, 'ar'));

    const govTotal = govRows.reduce((acc, g) => acc + g.count, 0);
    const govMax = Math.max(1, ...govRows.map((g) => g.count));

    return {
      totalVisitors,
      totalUsers,
      totalRegistrations,
      totalSolarCalcs,
      totalIrrigationCalcs,
      totalFeedbackCount,
      totalMarketCount,
      roleFarmers,
      roleEngineers,
      rolePharmacies,
      estimatedDunams,
      estimatedSolarKw,
      estimatedWaterSavingPct,
      estimatedFuelSavingPct,
      govRows,
      govTotal,
      govMax,
      activeGovCount: govRows.filter((g) => g.count > 0).length,
    };
  }, [snapshot, publicMarkers, publicMarketCount]);

  // Donut Chart slices
  const donutSlices = useMemo(() => {
    const raw =
      donutMode === 'beneficiaries'
        ? [
            {
              key: 'farmers',
              labelAr: 'مزارعون',
              labelEn: 'Farmers',
              value: agg.roleFarmers,
              color: DONUT_COLORS[0],
            },
            {
              key: 'engineers',
              labelAr: 'مهندسون زراعيون',
              labelEn: 'Agronomists',
              value: agg.roleEngineers,
              color: DONUT_COLORS[1],
            },
            {
              key: 'pharmacies',
              labelAr: 'صيدليات زراعية',
              labelEn: 'Agri-Pharmacies',
              value: agg.rolePharmacies,
              color: DONUT_COLORS[2],
            },
          ]
        : [
            {
              key: 'climate',
              labelAr: 'توقعات مناخية',
              labelEn: 'Climate Forecasts',
              value: Math.max(
                0,
                agg.totalVisitors - agg.totalSolarCalcs - agg.totalIrrigationCalcs
              ),
              color: DONUT_COLORS[1],
            },
            {
              key: 'solar',
              labelAr: 'حسابات طاقة شمسية',
              labelEn: 'Solar Calculations',
              value: agg.totalSolarCalcs,
              color: DONUT_COLORS[2],
            },
            {
              key: 'irrigation',
              labelAr: 'أنظمة ري ذكية',
              labelEn: 'Smart Irrigation',
              value: agg.totalIrrigationCalcs,
              color: DONUT_COLORS[0],
            },
            {
              key: 'market',
              labelAr: 'السوق المباشر',
              labelEn: 'Direct Market',
              value: agg.totalMarketCount,
              color: DONUT_COLORS[3],
            },
          ];

    const total = raw.reduce((acc, s) => acc + s.value, 0);
    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    let offsetAcc = 0;

    const segments = raw.map((item) => {
      const pct = total > 0 ? (item.value / total) * 100 : 0;
      const dashLen = total > 0 ? (item.value / total) * circumference : 0;
      const seg = {
        ...item,
        pct,
        dashLen,
        dashOffset: -offsetAcc,
      };
      offsetAcc += dashLen;
      return seg;
    });

    return { segments, total, radius, circumference };
  }, [donutMode, agg]);

  const visibleGovRows = showAllGovs ? agg.govRows : agg.govRows.slice(0, 8);
  const climateSourcesSupabaseCount = climateRegions.filter((r) => r.source === 'supabase').length;

  // Climate comparison scale bounds
  const climateScale = useMemo(() => {
    if (climateRegions.length === 0) return { minTemp: 0, maxTemp: 40, maxSolar: 25, maxEt0: 8 };
    const minT = Math.min(0, ...climateRegions.map((r) => r.avgTempMin));
    const maxT = Math.max(25, ...climateRegions.map((r) => r.avgTempMax)) * 1.12;
    const maxSolar = Math.max(10, ...climateRegions.map((r) => r.avgSolarMj)) * 1.18;
    const maxEt0 = Math.max(2, ...climateRegions.map((r) => r.avgEt0Mm)) * 1.2;
    return { minTemp: minT, maxTemp: maxT, maxSolar, maxEt0 };
  }, [climateRegions]);

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#041D12] text-white"
    >
      {/* Presentation Top Bar (Strictly Read-Only, Zero Admin Controls, Zero PII) */}
      <header className="border-b border-emerald-400/20 bg-[#052E1C]/95 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-amber-300">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>
                {isAr
                  ? 'بيانات حية مُفلترة آلياً — نسخة العرض للجنة التحكيم'
                  : 'Live Auto-Filtered Data — Jury Presentation Mode'}
              </span>
            </div>
            <h1 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight truncate">
              {isAr
                ? 'منصة الزراعة الذكية والتنبؤ المناخي (ELSO) — سوريا'
                : 'Syria Smart Agriculture & Climate Platform (ELSO)'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span className="text-[11px] font-mono-tabular text-emerald-200/80 whitespace-nowrap">
              {isAr
                ? `آخر تحديث: ${formatDamascusTime(lastUpdatedAt, isAr)}`
                : `Updated: ${formatDamascusTime(lastUpdatedAt, isAr)}`}
            </span>

            <button
              type="button"
              onClick={() => void loadLiveJuryData()}
              disabled={loading}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'تحديث البيانات الحية' : 'Refresh Live Data'}</span>
            </button>

            <button
              type="button"
              onClick={onExitJury}
              className="min-h-[40px] px-4 py-2 rounded-xl gloss-emerald text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95 whitespace-nowrap"
            >
              <ArrowRight className={`w-3.5 h-3.5 ${isAr ? '' : 'rotate-180'}`} />
              <span>{isAr ? 'العودة للمنصة' : 'Back to Platform'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Executive KPI Summary Strip */}
        <section
          aria-label={isAr ? 'ملخص المؤشرات الوطنية' : 'National Summary KPIs'}
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
        >
          <div className="rounded-2xl bg-[#052E1C]/90 border border-emerald-400/20 p-4 sm:p-5 space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-200/85">
              <Users className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>{isAr ? 'جلسات الزوار الحقيقية' : 'Genuine Visitor Sessions'}</span>
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono-tabular">
              {agg.totalVisitors}
            </div>
            <p className="text-[11px] text-white/60">
              {isAr ? 'مُستثنى منها جلسات الإدارة والمعاينة' : 'Excludes admin & preview sessions'}
            </p>
          </div>

          <div className="rounded-2xl bg-[#052E1C]/90 border border-emerald-400/20 p-4 sm:p-5 space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-sky-200/90">
              <Sprout className="w-4 h-4 text-sky-300 shrink-0" />
              <span>{isAr ? 'الجهات والمستخدمون المسجلون' : 'Registered Beneficiaries'}</span>
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-sky-300 font-mono-tabular">
              {Math.max(agg.totalRegistrations, agg.totalUsers)}
            </div>
            <p className="text-[11px] text-white/60">
              {isAr
                ? `${agg.totalRegistrations} استمارة مكتملة · بدون بيانات شخصية`
                : `${agg.totalRegistrations} completed forms · anonymized`}
            </p>
          </div>

          <div className="rounded-2xl bg-[#052E1C]/90 border border-emerald-400/20 p-4 sm:p-5 space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-200/90">
              <Sun className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{isAr ? 'المساحة الزراعية المخدومة' : 'Agricultural Area Served'}</span>
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-300 font-mono-tabular">
              {agg.estimatedDunams.toLocaleString('en-US')}
            </div>
            <p className="text-[11px] text-white/60">
              {isAr ? 'دونم زراعي موثّق عبر المنصة' : 'Documented dunams across platform'}
            </p>
          </div>

          <div className="rounded-2xl bg-[#052E1C]/90 border border-emerald-400/20 p-4 sm:p-5 space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-200/85">
              <MapPin className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>{isAr ? 'التغطية الجغرافية الوطنية' : 'National Coverage'}</span>
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-300 font-mono-tabular">
              14
            </div>
            <p className="text-[11px] text-white/60">
              {isAr
                ? `محافظة سورية (${agg.activeGovCount} نشطة حالياً)`
                : `Syrian governorates (${agg.activeGovCount} active)`}
            </p>
          </div>
        </section>

        {/* Main 2x2 Interactive Analytics Grid */}
        <section className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
          {/* CHART 1: Horizontal Bar Chart — 14 Syrian Governorates */}
          <article className="rounded-2xl bg-[#052E1C]/90 border border-emerald-400/25 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
                <div className="space-y-1">
                  <h2 className="text-base sm:text-lg font-extrabold text-white">
                    {isAr
                      ? 'التوزيع الجغرافي للمزارعين والاهتمام (14 محافظة)'
                      : 'Geographic Distribution & Demand (14 Governorates)'}
                  </h2>
                  <p className="text-xs text-white/65">
                    {isAr
                      ? 'ترتيب المحافظات الأكثر تفاعلاً وطلباً للخدمة بناءً على الجلسات والطلبات المسجلة'
                      : 'Top Syrian governorates ranked by live sessions and registered demand'}
                  </p>
                </div>

                <div className="inline-flex rounded-xl bg-white/5 border border-white/10 p-1 gap-0.5 text-[11px] font-bold shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowAllGovs(false)}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                      !showAllGovs ? 'gloss-emerald text-white' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {isAr ? 'أعلى 8' : 'Top 8'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAllGovs(true)}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                      showAllGovs ? 'gloss-emerald text-white' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {isAr ? 'الـ 14 محافظة' : 'All 14'}
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {visibleGovRows.map((row, idx) => {
                  const widthPct =
                    row.count > 0 ? Math.max(4, (row.count / agg.govMax) * 100) : 0;
                  const sharePct =
                    agg.govTotal > 0 ? Math.round((row.count / agg.govTotal) * 100) : 0;
                  const isHovered = hoveredGovId === row.id;

                  return (
                    <div
                      key={row.id}
                      onMouseEnter={() => setHoveredGovId(row.id)}
                      onMouseLeave={() => setHoveredGovId(null)}
                      className={`rounded-xl px-3 py-2 transition-colors ${
                        isHovered ? 'bg-white/10' : 'bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[10px] font-mono-tabular text-white/50 w-4 text-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-white truncate">
                            {isAr ? row.nameAr : row.nameEn}
                          </span>
                          <span className="text-[10px] text-white/50 hidden sm:inline truncate">
                            {row.regionAr}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 font-mono-tabular shrink-0">
                          <span className="font-extrabold text-emerald-300">{row.count}</span>
                          <span className="text-[10px] text-white/60 w-9 text-end">
                            {sharePct}%
                          </span>
                        </div>
                      </div>

                      <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${widthPct}%`,
                            background:
                              idx === 0
                                ? 'linear-gradient(90deg, #10b981, #34d399)'
                                : idx <= 2
                                  ? 'linear-gradient(90deg, #059669, #38bdf8)'
                                  : 'linear-gradient(90deg, #047857, #10b981)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {agg.govTotal === 0 && (
              <p className="text-xs text-white/60 text-center pt-2 border-t border-white/10">
                {isAr
                  ? 'يتحدث هذا المخطط تلقائياً فور مزامنة البيانات المجمّعة من لوحة الإدارة أو اعتماد مواقع جديدة على الخريطة.'
                  : 'Updates automatically as anonymized snapshot metrics or approved map markers populate.'}
              </p>
            )}
          </article>

          {/* CHART 2: Donut Chart — Beneficiaries & Agricultural Activities */}
          <article className="rounded-2xl bg-[#052E1C]/90 border border-emerald-400/25 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
                <div className="space-y-1">
                  <h2 className="text-base sm:text-lg font-extrabold text-white">
                    {isAr
                      ? 'توزيع أنواع المستفيدين والأنشطة الزراعية'
                      : 'Beneficiary Types & Activity Breakdown'}
                  </h2>
                  <p className="text-xs text-white/65">
                    {isAr
                      ? 'النسب والأرقام المجمّعة للمستخدمين المسجلين وتوزيع الاهتمامات دون أي معلومات شخصية'
                      : 'Anonymized ratios across registered user roles and platform interests'}
                  </p>
                </div>

                <div className="inline-flex rounded-xl bg-white/5 border border-white/10 p-1 gap-0.5 text-[11px] font-bold shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setDonutMode('beneficiaries');
                      setHoveredSliceIdx(null);
                    }}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                      donutMode === 'beneficiaries'
                        ? 'gloss-emerald text-white'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {isAr ? 'فئات المسجلين' : 'User Roles'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDonutMode('interests');
                      setHoveredSliceIdx(null);
                    }}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                      donutMode === 'interests'
                        ? 'gloss-emerald text-white'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {isAr ? 'الاهتمامات' : 'Interests'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center py-2">
                {/* SVG Donut Ring */}
                <div className="sm:col-span-5 flex items-center justify-center">
                  <div className="relative w-48 h-48">
                    <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90">
                      <circle
                        cx={90}
                        cy={90}
                        r={donutSlices.radius}
                        fill="none"
                        stroke="rgba(255,255,255,0.1)"
                        strokeWidth={22}
                      />
                      {donutSlices.total > 0 &&
                        donutSlices.segments.map((seg, idx) => (
                          <circle
                            key={seg.key}
                            cx={90}
                            cy={90}
                            r={donutSlices.radius}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth={hoveredSliceIdx === idx ? 26 : 22}
                            strokeDasharray={`${seg.dashLen} ${donutSlices.circumference}`}
                            strokeDashoffset={seg.dashOffset}
                            className="transition-all duration-200 cursor-pointer"
                            onMouseEnter={() => setHoveredSliceIdx(idx)}
                            onMouseLeave={() => setHoveredSliceIdx(null)}
                          />
                        ))}
                    </svg>

                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
                      <span className="text-2xl font-extrabold text-white font-mono-tabular">
                        {hoveredSliceIdx !== null
                          ? donutSlices.segments[hoveredSliceIdx]?.value ?? donutSlices.total
                          : donutSlices.total}
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-200/85 truncate max-w-[110px]">
                        {hoveredSliceIdx !== null
                          ? isAr
                            ? donutSlices.segments[hoveredSliceIdx]?.labelAr
                            : donutSlices.segments[hoveredSliceIdx]?.labelEn
                          : donutMode === 'beneficiaries'
                            ? isAr
                              ? 'إجمالي المسجلين'
                              : 'Total Roles'
                            : isAr
                              ? 'إجمالي التفاعلات'
                              : 'Total Signals'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Clickable Legend Breakdown */}
                <div className="sm:col-span-7 space-y-2.5">
                  {donutSlices.segments.map((seg, idx) => {
                    const isHovered = hoveredSliceIdx === idx;
                    return (
                      <div
                        key={seg.key}
                        onMouseEnter={() => setHoveredSliceIdx(idx)}
                        onMouseLeave={() => setHoveredSliceIdx(null)}
                        className={`rounded-xl px-3.5 py-2.5 border transition-colors cursor-default flex items-center justify-between gap-3 ${
                          isHovered
                            ? 'bg-white/10 border-emerald-400/40'
                            : 'bg-white/[0.04] border-white/10'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3 h-3 rounded-xs shrink-0"
                            style={{ backgroundColor: seg.color }}
                            aria-hidden="true"
                          />
                          <span className="text-xs sm:text-sm font-bold text-white truncate">
                            {isAr ? seg.labelAr : seg.labelEn}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 font-mono-tabular shrink-0">
                          <span className="text-sm font-extrabold text-white">{seg.value}</span>
                          <span className="text-xs font-bold text-emerald-300 w-12 text-end">
                            {seg.pct.toFixed(0)}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/60">
              <span>
                {isAr
                  ? `السوق المباشر المعتمد: ${agg.totalMarketCount} عرض`
                  : `Approved market listings: ${agg.totalMarketCount}`}
              </span>
              <span>
                {isAr
                  ? `تقييمات الجودة الواردة: ${agg.totalFeedbackCount}`
                  : `Visitor ratings logged: ${agg.totalFeedbackCount}`}
              </span>
            </div>
          </article>

          {/* CARD 3: ELSO Environmental & Engineering Impact KPIs */}
          <article className="rounded-2xl bg-[#052E1C]/90 border border-emerald-400/25 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="space-y-1 border-b border-white/10 pb-3">
                <h2 className="text-base sm:text-lg font-extrabold text-white">
                  {isAr
                    ? 'مؤشرات الأثر البيئي والهندسي لحاسبة ELSO'
                    : 'ELSO Environmental & Engineering Impact KPIs'}
                </h2>
                <p className="text-xs text-white/65">
                  {isAr
                    ? 'الأثر التراكمي التقديري للطاقة الشمسية المستقلة وتوفير الوقود والمياه مقارنة بالضخ التقليدي'
                    : 'Cumulative estimated solar sizing and fuel/water savings vs conventional diesel pumping'}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-[#042316] border border-amber-400/25 p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-200">
                    <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>{isAr ? 'القدرة الشمسية' : 'Solar Capacity'}</span>
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-amber-300 font-mono-tabular">
                    {agg.estimatedSolarKw.toLocaleString('en-US')}
                    <span className="text-xs font-bold text-amber-100/80 ms-1">kW</span>
                  </div>
                </div>

                <div className="rounded-xl bg-[#042316] border border-emerald-400/25 p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-200">
                    <Flame className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span>{isAr ? 'توفير الوقود' : 'Fuel Saving'}</span>
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-emerald-300 font-mono-tabular">
                    {agg.estimatedFuelSavingPct}%
                  </div>
                </div>

                <div className="rounded-xl bg-[#042316] border border-sky-400/25 p-3.5 space-y-1 col-span-2 sm:col-span-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-200">
                    <Droplets className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                    <span>{isAr ? 'توفير المياه' : 'Water Saving'}</span>
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-sky-300 font-mono-tabular">
                    {agg.estimatedWaterSavingPct}%
                  </div>
                </div>
              </div>

              {/* Visual Impact Comparison Bars: Traditional vs ELSO */}
              <div className="rounded-xl bg-[#042316]/85 border border-white/10 p-4 space-y-4">
                {/* Diesel / Fuel */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-white/90">
                      {isAr ? 'استهلاك الوقود (مقارنة بالديزل التقليدي)' : 'Fuel Consumption (vs Diesel Baseline)'}
                    </span>
                    <span className="font-mono-tabular text-emerald-300">
                      {isAr ? `توفير ${agg.estimatedFuelSavingPct}%` : `${agg.estimatedFuelSavingPct}% saved`}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-[10px]">
                    <div className="flex items-center gap-2">
                      <span className="w-20 text-white/60 shrink-0">{isAr ? 'ضخ تقليدي' : 'Traditional'}</span>
                      <div className="flex-1 h-2.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full w-full rounded-full bg-rose-400/75" />
                      </div>
                      <span className="w-9 text-end font-mono-tabular text-white/70">100%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-20 text-emerald-200 shrink-0">{isAr ? 'منظومة ELSO' : 'ELSO System'}</span>
                      <div className="flex-1 h-2.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-400"
                          style={{ width: `${Math.max(4, 100 - agg.estimatedFuelSavingPct)}%` }}
                        />
                      </div>
                      <span className="w-9 text-end font-mono-tabular text-emerald-300">
                        {Math.max(0, 100 - agg.estimatedFuelSavingPct)}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Irrigation Water */}
                <div className="space-y-1.5 pt-3 border-t border-white/10">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-white/90">
                      {isAr ? 'استهلاك مياه الري (السطحي مقابل الذكي ET₀)' : 'Irrigation Water (Flood vs ET₀ Drip)'}
                    </span>
                    <span className="font-mono-tabular text-sky-300">
                      {isAr ? `توفير ${agg.estimatedWaterSavingPct}%` : `${agg.estimatedWaterSavingPct}% saved`}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-[10px]">
                    <div className="flex items-center gap-2">
                      <span className="w-20 text-white/60 shrink-0">{isAr ? 'ري تقليدي' : 'Traditional'}</span>
                      <div className="flex-1 h-2.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full w-full rounded-full bg-amber-400/75" />
                      </div>
                      <span className="w-9 text-end font-mono-tabular text-white/70">100%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-20 text-sky-200 shrink-0">{isAr ? 'ري ذكي ELSO' : 'Smart Drip'}</span>
                      <div className="flex-1 h-2.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-sky-400"
                          style={{ width: `${Math.max(10, 100 - agg.estimatedWaterSavingPct)}%` }}
                        />
                      </div>
                      <span className="w-9 text-end font-mono-tabular text-sky-300">
                        {Math.max(0, 100 - agg.estimatedWaterSavingPct)}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="text-[11px] text-white/60 pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
              <span>
                {isAr
                  ? `عمليات حساب الطاقة الشمسية المسجّلة: ${agg.totalSolarCalcs}`
                  : `Solar calc sessions: ${agg.totalSolarCalcs}`}
              </span>
              <span>
                {isAr
                  ? `عمليات حساب الري الذكي: ${agg.totalIrrigationCalcs}`
                  : `Irrigation calc sessions: ${agg.totalIrrigationCalcs}`}
              </span>
            </div>
          </article>

          {/* CHART 4: Live Climate Comparison across 3 Syrian Climate Zones (Supabase Live) */}
          <article className="rounded-2xl bg-[#052E1C]/90 border border-emerald-400/25 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
                <div className="space-y-1">
                  <h2 className="text-base sm:text-lg font-extrabold text-white">
                    {isAr
                      ? 'مقارنة المؤشرات المناخية الحية (3 أقاليم رئيسية)'
                      : 'Live Climate Comparison (3 Representative Zones)'}
                  </h2>
                  <p className="text-xs text-white/65">
                    {isAr
                      ? 'اللاذقية (الساحل) · حمص (الوسط) · الحسكة (الجزيرة)'
                      : 'Latakia (Coast) · Homs (Central) · Al-Hasakah (Al-Jazira)'}
                  </p>
                </div>

                <div className="inline-flex rounded-xl bg-white/5 border border-white/10 p-1 gap-0.5 text-[11px] font-bold shrink-0">
                  <button
                    type="button"
                    onClick={() => setClimateMetric('temp')}
                    className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      climateMetric === 'temp'
                        ? 'gloss-emerald text-white'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    <Thermometer className="w-3.5 h-3.5" />
                    <span>{isAr ? 'الحرارة' : 'Temp'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setClimateMetric('solar')}
                    className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      climateMetric === 'solar'
                        ? 'gloss-emerald text-white'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    <span>{isAr ? 'الإشعاع' : 'Solar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setClimateMetric('et0')}
                    className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      climateMetric === 'et0'
                        ? 'gloss-emerald text-white'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    <Droplets className="w-3.5 h-3.5" />
                    <span>ET₀</span>
                  </button>
                </div>
              </div>

              {loading && climateRegions.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-white/65">
                  {isAr
                    ? 'جاري جلب البيانات المناخية الحية من Supabase...'
                    : 'Loading live climate comparison from Supabase...'}
                </div>
              ) : (
                <div className="rounded-xl bg-[#042316]/85 border border-white/10 p-4 space-y-5">
                  {climateRegions.map((reg) => {
                    if (climateMetric === 'temp') {
                      const span = Math.max(1, climateScale.maxTemp - climateScale.minTemp);
                      const leftPct = ((reg.avgTempMin - climateScale.minTemp) / span) * 100;
                      const widthPct = Math.max(
                        6,
                        ((reg.avgTempMax - reg.avgTempMin) / span) * 100
                      );

                      return (
                        <div key={reg.id} className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: reg.color }}
                              />
                              <span className="font-extrabold text-white">
                                {isAr ? reg.nameAr : reg.nameEn}
                              </span>
                              <span className="text-[11px] text-white/55">
                                {isAr ? reg.zoneAr : reg.zoneEn}
                              </span>
                            </div>
                            <div className="font-mono-tabular font-bold text-white/90">
                              <span className="text-sky-300">{reg.avgTempMin}°C</span>
                              <span className="text-white/40 mx-1.5">→</span>
                              <span className="text-amber-300">{reg.avgTempMax}°C</span>
                            </div>
                          </div>

                          <div className="relative h-4 w-full rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="absolute top-0 bottom-0 rounded-full transition-all duration-300"
                              style={{
                                left: `${Math.max(0, leftPct)}%`,
                                width: `${Math.min(100 - leftPct, widthPct)}%`,
                                background: `linear-gradient(90deg, #38bdf8, ${reg.color}, #fbbf24)`,
                              }}
                            />
                          </div>

                          <div className="flex items-center justify-between text-[10px] text-white/50 font-mono-tabular">
                            <span>{Math.round(climateScale.minTemp)}°C</span>
                            <span>
                              {reg.source === 'supabase'
                                ? 'Supabase · public.climate_forecasts'
                                : 'Open-Meteo Live'}
                            </span>
                            <span>{Math.round(climateScale.maxTemp)}°C</span>
                          </div>
                        </div>
                      );
                    }

                    const val = climateMetric === 'solar' ? reg.avgSolarMj : reg.avgEt0Mm;
                    const maxVal =
                      climateMetric === 'solar' ? climateScale.maxSolar : climateScale.maxEt0;
                    const unit = climateMetric === 'solar' ? 'MJ/m²' : 'mm/day';
                    const pct = Math.max(4, Math.min(100, (val / maxVal) * 100));

                    return (
                      <div key={reg.id} className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: reg.color }}
                            />
                            <span className="font-extrabold text-white">
                              {isAr ? reg.nameAr : reg.nameEn}
                            </span>
                            <span className="text-[11px] text-white/55">
                              {isAr ? reg.zoneAr : reg.zoneEn}
                            </span>
                          </div>
                          <span className="font-mono-tabular font-extrabold text-white">
                            {val} <span className="text-[11px] text-white/65">{unit}</span>
                          </span>
                        </div>

                        <div className="h-4 w-full rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${pct}%`, backgroundColor: reg.color }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-white/50 font-mono-tabular">
                          <span>
                            {reg.source === 'supabase'
                              ? 'Supabase · public.climate_forecasts'
                              : 'Open-Meteo Live'}
                          </span>
                          <span>
                            {isAr ? `متوسط آخر ${reg.daysCount} أيام` : `${reg.daysCount}-day avg`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-white/10 text-[11px] text-white/60 flex flex-wrap items-center justify-between gap-2">
              <span>
                {isAr
                  ? `المصدر الحي: ${climateSourcesSupabaseCount}/3 أقاليم من Supabase`
                  : `Live source: ${climateSourcesSupabaseCount}/3 regions from Supabase`}
              </span>
              <span>
                {isAr
                  ? 'وضع القراءة فقط — لا تُعرض أي إيميلات أو بيانات مالية'
                  : 'Read-only view — no personal emails or financial records shown'}
              </span>
            </div>
          </article>
        </section>

        {/* Quiet Presentation Footer */}
        <footer className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-[11px] text-white/55">
          <span>
            {isAr
              ? 'منصة الزراعة الذكية والتنبؤ المناخي (ELSO) · نسخة العرض الرسمية للجنة التحكيم'
              : 'Syria Smart Agriculture & Climate Forecasting (ELSO) · Official Jury View'}
          </span>
          <span className="font-mono-tabular">sy-agri-climate-platform.pages.dev?view=jury</span>
        </footer>
      </main>
    </div>
  );
};
