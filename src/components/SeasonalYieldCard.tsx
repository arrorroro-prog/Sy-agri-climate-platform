import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart2,
  CheckCircle2,
  CloudRain,
  Droplets,
  MapPin,
  RotateCcw,
  Snowflake,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { SYRIA_GOVERNORATES } from '../data/syriaData';
import { DailyClimatePoint, GovernorateInfo, Language } from '../types';

type YieldCropKey = 'wheat_barley' | 'potato' | 'olive' | 'citrus' | 'tomato_veg';
type FarmingMode = 'rainfed' | 'irrigated';

const CROP_BACKGROUND_IMAGES: Record<YieldCropKey, { src: string; altAr: string; altEn: string }> = {
  wheat_barley: {
    src: '/src/assets/images/crop_bg_wheat_barley_1798661034680.jpg',
    altAr: 'سنابل قمح وشعير خضراء وذهبية داكنة',
    altEn: 'Dark green and golden wheat and barley ears',
  },
  potato: {
    src: '/src/assets/images/crop_bg_potato_1798661035068.jpg',
    altAr: 'أوراق نبات البطاطا الخضراء الكثيفة',
    altEn: 'Dense lush green potato plant foliage',
  },
  olive: {
    src: '/src/assets/images/crop_bg_olive_1798661036294.jpg',
    altAr: 'أغصان وأوراق زيتون داكنة',
    altEn: 'Dark olive branches and leaves',
  },
  citrus: {
    src: '/src/assets/images/crop_bg_citrus_1798661036218.jpg',
    altAr: 'أوراق شجر حمضيات خضراء داكنة',
    altEn: 'Dark green citrus tree leaves',
  },
  tomato_veg: {
    src: '/src/assets/images/crop_bg_tomato_veg_1798661035539.jpg',
    altAr: 'أوراق نباتات البندورة والخضار الزراعية النضرة',
    altEn: 'Vibrant fresh tomato and vegetable plant leaves',
  },
};

interface CropYieldDefaults {
  id: YieldCropKey;
  nameAr: string;
  nameEn: string;
  rainfedTonPerHa: number;
  irrigatedTonPerHa: number;
  frostSensitivity: 'high' | 'moderate';
}

const CROP_YIELD_DEFAULTS: CropYieldDefaults[] = [
  {
    id: 'wheat_barley',
    nameAr: 'القمح والشعير',
    nameEn: 'Wheat & Barley',
    rainfedTonPerHa: 2.2,
    irrigatedTonPerHa: 4.5,
    frostSensitivity: 'moderate',
  },
  {
    id: 'potato',
    nameAr: 'البطاطا',
    nameEn: 'Potato',
    rainfedTonPerHa: 18.0,
    irrigatedTonPerHa: 28.0,
    frostSensitivity: 'high',
  },
  {
    id: 'olive',
    nameAr: 'الزيتون',
    nameEn: 'Olives',
    rainfedTonPerHa: 3.2,
    irrigatedTonPerHa: 5.5,
    frostSensitivity: 'moderate',
  },
  {
    id: 'citrus',
    nameAr: 'الحمضيات',
    nameEn: 'Citrus',
    rainfedTonPerHa: 16.0,
    irrigatedTonPerHa: 26.0,
    frostSensitivity: 'high',
  },
  {
    id: 'tomato_veg',
    nameAr: 'البندورة والخضار',
    nameEn: 'Tomato & Vegetables',
    rainfedTonPerHa: 22.0,
    irrigatedTonPerHa: 42.0,
    frostSensitivity: 'high',
  },
];

const STORAGE_KEY = 'syria_agri_seasonal_yield_inputs_v1';

interface PersistedYieldInputs {
  cropId: YieldCropKey;
  farmingMode: FarmingMode;
  areaHa: number;
  referenceYieldPerHa: number;
}

function getDefaultYield(cropId: YieldCropKey, mode: FarmingMode): number {
  const profile =
    CROP_YIELD_DEFAULTS.find((c) => c.id === cropId) || CROP_YIELD_DEFAULTS[0];
  return mode === 'rainfed' ? profile.rainfedTonPerHa : profile.irrigatedTonPerHa;
}

function loadSavedInputs(): PersistedYieldInputs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedYieldInputs>;
      const validCrop = CROP_YIELD_DEFAULTS.some((c) => c.id === parsed.cropId)
        ? (parsed.cropId as YieldCropKey)
        : 'wheat_barley';
      const validMode: FarmingMode =
        parsed.farmingMode === 'rainfed' || parsed.farmingMode === 'irrigated'
          ? parsed.farmingMode
          : 'irrigated';
      const areaHa =
        typeof parsed.areaHa === 'number' && Number.isFinite(parsed.areaHa) && parsed.areaHa >= 0
          ? parsed.areaHa
          : 10;
      const refYield =
        typeof parsed.referenceYieldPerHa === 'number' &&
        Number.isFinite(parsed.referenceYieldPerHa) &&
        parsed.referenceYieldPerHa >= 0
          ? parsed.referenceYieldPerHa
          : getDefaultYield(validCrop, validMode);
      return {
        cropId: validCrop,
        farmingMode: validMode,
        areaHa,
        referenceYieldPerHa: refYield,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    cropId: 'wheat_barley',
    farmingMode: 'irrigated',
    areaHa: 10,
    referenceYieldPerHa: getDefaultYield('wheat_barley', 'irrigated'),
  };
}

function computeWeatherYieldImpact(params: {
  crop: CropYieldDefaults;
  farmingMode: FarmingMode;
  areaHa: number;
  referenceYieldPerHa: number;
  rainDeviationPct: number;
  avgWaterDeficit: number;
  frostDaysCount: number;
}) {
  const {
    crop,
    farmingMode,
    areaHa,
    referenceYieldPerHa,
    rainDeviationPct,
    avgWaterDeficit,
    frostDaysCount,
  } = params;

  const clampedRainDev = Math.max(-65, Math.min(65, rainDeviationPct));

  // 1) Rainfall deviation impact
  const rainWeight = farmingMode === 'rainfed' ? 0.0042 : 0.0014;
  const rainDelta = Math.max(
    farmingMode === 'rainfed' ? -0.28 : -0.1,
    Math.min(farmingMode === 'rainfed' ? 0.14 : 0.08, clampedRainDev * rainWeight)
  );

  // 2) Water deficit impact (ET0 - Precip, mm/day)
  let deficitDelta = 0;
  if (avgWaterDeficit <= 1.2) {
    deficitDelta = 0.03;
  } else if (avgWaterDeficit > 2.2) {
    const slope = farmingMode === 'rainfed' ? 0.05 : 0.025;
    deficitDelta = Math.max(-0.26, -((avgWaterDeficit - 2.2) * slope));
  }

  // 3) Frost impact (temperature_2m_min <= 2°C days)
  const frostPenaltyPerDay = crop.frostSensitivity === 'high' ? 0.08 : 0.035;
  const maxFrostPenalty = crop.frostSensitivity === 'high' ? 0.35 : 0.18;
  const frostDelta = -Math.min(maxFrostPenalty, frostDaysCount * frostPenaltyPerDay);

  const rawFactor = 1.0 + rainDelta + deficitDelta + frostDelta;
  const weatherFactor = Number(Math.min(1.15, Math.max(0.4, rawFactor)).toFixed(3));

  const baseProductionTons = areaHa * referenceYieldPerHa;
  const estimatedProductionTons = Number((baseProductionTons * weatherFactor).toFixed(2));
  const changePct = Number(((weatherFactor - 1) * 100).toFixed(1));

  // Determine primary impact reason (Rain / Water Deficit / Frost)
  const impacts = [
    {
      key: 'frost' as const,
      mag: Math.abs(frostDelta),
      val: frostDelta,
    },
    {
      key: 'rain' as const,
      mag: Math.abs(rainDelta),
      val: rainDelta,
    },
    {
      key: 'deficit' as const,
      mag: Math.abs(deficitDelta),
      val: deficitDelta,
    },
  ].sort((a, b) => b.mag - a.mag);

  const primary = impacts[0];

  return {
    weatherFactor,
    estimatedProductionTons,
    baseProductionTons: Number(baseProductionTons.toFixed(2)),
    changePct,
    rainDelta,
    deficitDelta,
    frostDelta,
    primaryReason: primary.key,
  };
}

interface SeasonalYieldCardProps {
  lang: Language;
  selectedGov: GovernorateInfo;
  onSelectGov: (govId: string) => void;
  forecast: DailyClimatePoint[];
  rainDeviationPct: number | null;
  avg7DayDeficit: number;
  frostDaysCount: number;
  loading: boolean;
  embedded?: boolean;
}

export const SeasonalYieldCard: React.FC<SeasonalYieldCardProps> = ({
  lang,
  selectedGov,
  onSelectGov,
  forecast,
  rainDeviationPct,
  avg7DayDeficit,
  frostDaysCount,
  loading,
  embedded = false,
}) => {
  const isAr = lang === 'ar';
  const [inputs, setInputs] = useState<PersistedYieldInputs>(loadSavedInputs);
  const [viewMode, setViewMode] = useState<'single' | 'compare14'>('single');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(inputs));
    } catch {
      // Ignore storage errors
    }
  }, [inputs]);

  const activeCrop = useMemo(
    () =>
      CROP_YIELD_DEFAULTS.find((c) => c.id === inputs.cropId) ||
      CROP_YIELD_DEFAULTS[0],
    [inputs.cropId]
  );

  const effectiveRainDeviation = useMemo(() => {
    if (rainDeviationPct !== null) return rainDeviationPct;
    const sum7dRain = forecast.reduce((s, d) => s + d.rainMm, 0);
    const baseline7d = Math.max(5, selectedGov.baseRainMm * 0.7);
    return Number((((sum7dRain - baseline7d) / baseline7d) * 100).toFixed(1));
  }, [rainDeviationPct, forecast, selectedGov.baseRainMm]);

  const singleResult = useMemo(
    () =>
      computeWeatherYieldImpact({
        crop: activeCrop,
        farmingMode: inputs.farmingMode,
        areaHa: inputs.areaHa,
        referenceYieldPerHa: inputs.referenceYieldPerHa,
        rainDeviationPct: effectiveRainDeviation,
        avgWaterDeficit: avg7DayDeficit,
        frostDaysCount,
      }),
    [
      activeCrop,
      inputs.farmingMode,
      inputs.areaHa,
      inputs.referenceYieldPerHa,
      effectiveRainDeviation,
      avg7DayDeficit,
      frostDaysCount,
    ]
  );

  const allGovComparison = useMemo(() => {
    return SYRIA_GOVERNORATES.map((gov) => {
      if (gov.id === selectedGov.id) {
        return {
          gov,
          isLiveSelected: true,
          rainDev: effectiveRainDeviation,
          avgDeficit: avg7DayDeficit,
          frostDays: frostDaysCount,
          ...singleResult,
        };
      }
      // Calibrated regional climate approximation for quick comparison across all 14 governorates
      const approx7dEt0 = Math.max(1.2, 1.5 + (gov.baseSolarKwh - 3.5) * 0.72);
      const approxDailyRain = gov.baseRainMm / 7;
      const approxDeficit = Number((approx7dEt0 - approxDailyRain).toFixed(2));
      const approxRainDev = Number((((gov.baseRainMm - 9.5) / 9.5) * 28).toFixed(1));
      const approxMinTemp = Math.round(8 + (gov.baseSolarKwh - 4.5) * 2.1);
      const approxFrostDays = approxMinTemp <= 2 ? 2 : approxMinTemp <= 4 ? 1 : 0;

      const calc = computeWeatherYieldImpact({
        crop: activeCrop,
        farmingMode: inputs.farmingMode,
        areaHa: inputs.areaHa,
        referenceYieldPerHa: inputs.referenceYieldPerHa,
        rainDeviationPct: approxRainDev,
        avgWaterDeficit: approxDeficit,
        frostDaysCount: approxFrostDays,
      });

      return {
        gov,
        isLiveSelected: false,
        rainDev: approxRainDev,
        avgDeficit: approxDeficit,
        frostDays: approxFrostDays,
        ...calc,
      };
    });
  }, [
    selectedGov.id,
    effectiveRainDeviation,
    avg7DayDeficit,
    frostDaysCount,
    singleResult,
    activeCrop,
    inputs.farmingMode,
    inputs.areaHa,
    inputs.referenceYieldPerHa,
  ]);

  const reasonLabel = (
    primaryReason: 'frost' | 'rain' | 'deficit',
    fDays: number,
    rDev: number,
    wDef: number
  ) => {
    if (primaryReason === 'frost' && fDays > 0) {
      return isAr
        ? `صقيع (${fDays} يوم ≤ 2°C)`
        : `Frost (${fDays}d ≤ 2°C)`;
    }
    if (primaryReason === 'rain') {
      return isAr
        ? `مطر (انحراف ${rDev > 0 ? '+' : ''}${rDev}%)`
        : `Rain (${rDev > 0 ? '+' : ''}${rDev}% dev)`;
    }
    return isAr
      ? `عجز مائي (${wDef > 0 ? '+' : ''}${wDef} mm/يوم)`
      : `Water deficit (${wDef > 0 ? '+' : ''}${wDef} mm/d)`;
  };

  const statusGlassBorder =
    singleResult.weatherFactor < 0.85
      ? 'border-red-300/55 shadow-[0_8px_28px_rgba(220,38,38,0.18)]'
      : singleResult.weatherFactor < 0.98
        ? 'border-amber-300/55 shadow-[0_8px_28px_rgba(245,158,11,0.18)]'
        : 'border-white/20 shadow-[0_8px_28px_rgba(0,0,0,0.2)]';

  const handleCropChange = (newCropId: YieldCropKey) => {
    setInputs((prev) => ({
      ...prev,
      cropId: newCropId,
      referenceYieldPerHa: getDefaultYield(newCropId, prev.farmingMode),
    }));
  };

  const handleModeChange = (newMode: FarmingMode) => {
    setInputs((prev) => ({
      ...prev,
      farmingMode: newMode,
      referenceYieldPerHa: getDefaultYield(prev.cropId, newMode),
    }));
  };

  return (
    <div
      className={`${
        embedded ? '' : 'mt-5 '
      }relative overflow-hidden rounded-2xl border border-white/15 bg-[#0B2217] p-5 sm:p-6 shadow-[0_14px_40px_rgba(5,46,28,0.24)]`}
    >
      {/* Dynamic Botanical Crop Background Layer with Smooth Cross-Fade */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 overflow-hidden"
      >
        {(Object.keys(CROP_BACKGROUND_IMAGES) as YieldCropKey[]).map((key) => {
          const bg = CROP_BACKGROUND_IMAGES[key];
          const isCurrent = key === inputs.cropId;
          return (
            <img
              key={key}
              src={bg.src}
              alt={isAr ? bg.altAr : bg.altEn}
              referrerPolicy="no-referrer"
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ease-out ${
                isCurrent ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
              }`}
              style={{ transitionProperty: 'opacity, transform' }}
            />
          );
        })}
        <div className="absolute inset-0 bg-[#0B2217]/80" />
      </div>

      {/* Foreground Glass Content */}
      <div className="relative z-10">
        {/* Unified Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-300 flex items-center justify-center shrink-0 backdrop-blur-sm">
              <BarChart2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-amber-300">
                {isAr
                  ? `تقدير الإنتاج الموسمي — ${selectedGov.nameAr}`
                  : `Seasonal Yield Estimator — ${selectedGov.nameEn}`}
              </h2>
              <p className="text-[11px] text-white/80 mt-0.5">
                {isAr
                  ? 'حساب الإنتاج المتوقع بالطن = المساحة × الغلة المرجعية × معامل الطقس (0.40 – 1.15)'
                  : 'Estimated yield (tons) = Area × Reference Yield × Weather Coefficient (0.40 – 1.15)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setViewMode((prev) => (prev === 'single' ? 'compare14' : 'single'))
            }
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap shrink-0 backdrop-blur-md ${
              viewMode === 'compare14'
                ? 'bg-gradient-to-l from-amber-300 via-amber-400 to-yellow-300 text-[#0B2217] shadow-sm'
                : 'bg-white/10 border border-white/25 text-white hover:bg-white/20'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>{isAr ? 'الإنتاج حسب المحافظة' : 'Yield by Governorate'}</span>
          </button>
        </div>

        {/* Frosted Glass Status Strip */}
        <div
          className={`p-4 bg-white/10 backdrop-blur-md border rounded-2xl mb-5 flex flex-wrap items-center justify-between gap-3 ${statusGlassBorder}`}
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-white">
            {singleResult.weatherFactor < 0.85 ? (
              <AlertTriangle className="w-4 h-4 text-red-300 shrink-0" />
            ) : singleResult.weatherFactor < 0.98 ? (
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            )}
            <span>
              {isAr
                ? `معامل الطقس الحالي لمحافظة ${selectedGov.nameAr}: ${singleResult.weatherFactor.toFixed(2)}× (${reasonLabel(singleResult.primaryReason, frostDaysCount, effectiveRainDeviation, avg7DayDeficit)})`
                : `Weather Coefficient for ${selectedGov.nameEn}: ${singleResult.weatherFactor.toFixed(2)}× (${reasonLabel(singleResult.primaryReason, frostDaysCount, effectiveRainDeviation, avg7DayDeficit)})`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-tabular font-semibold text-amber-200">
            <span className="flex items-center gap-1">
              <CloudRain className="w-3.5 h-3.5 text-emerald-300" />
              {isAr ? 'انحراف المطر:' : 'Rain dev:'}{' '}
              <span className="text-white">
                {effectiveRainDeviation > 0 ? `+${effectiveRainDeviation}%` : `${effectiveRainDeviation}%`}
              </span>
            </span>
            <span className="flex items-center gap-1">
              <Droplets className="w-3.5 h-3.5 text-amber-300" />
              {isAr ? 'متوسط العجز:' : 'Avg deficit:'}{' '}
              <span className="text-white">{avg7DayDeficit} mm/d</span>
            </span>
            <span className="flex items-center gap-1">
              <Snowflake className="w-3.5 h-3.5 text-sky-300" />
              {isAr ? 'أيام الصقيع:' : 'Frost days:'}{' '}
              <span className="text-white">{frostDaysCount}</span>
            </span>
          </div>
        </div>

        {/* Editable Persisted Inputs — Frosted Glass Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-5 p-4 sm:p-5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20">
          {/* 1. Crop */}
          <div>
            <label
              htmlFor="yield-crop-select"
              className="block text-xs font-extrabold text-amber-200 mb-1.5"
            >
              {isAr ? 'المحصول' : 'Crop'}
            </label>
            <select
              id="yield-crop-select"
              value={inputs.cropId}
              onChange={(e) => handleCropChange(e.target.value as YieldCropKey)}
              className="w-full h-10 px-3 rounded-xl border border-white/25 bg-white/10 hover:bg-white/15 focus:border-amber-300 focus:outline-none text-xs sm:text-sm font-bold text-white backdrop-blur-sm cursor-pointer transition-colors"
            >
              {CROP_YIELD_DEFAULTS.map((c) => (
                <option key={c.id} value={c.id} className="bg-[#0B2217] text-white">
                  {isAr ? c.nameAr : c.nameEn}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Farming Mode (Rainfed / Irrigated) */}
          <div>
            <span className="block text-xs font-extrabold text-amber-200 mb-1.5">
              {isAr ? 'نمط الزراعة' : 'Farming System'}
            </span>
            <div className="grid grid-cols-2 gap-1.5 h-10 p-1 rounded-xl bg-white/10 border border-white/25 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => handleModeChange('rainfed')}
                className={`rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  inputs.farmingMode === 'rainfed'
                    ? 'bg-gradient-to-l from-amber-300 via-amber-400 to-yellow-300 text-[#0B2217] font-extrabold shadow-xs'
                    : 'text-white/85 hover:bg-white/15 hover:text-white'
                }`}
              >
                {isAr ? 'بعلي' : 'Rainfed'}
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('irrigated')}
                className={`rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  inputs.farmingMode === 'irrigated'
                    ? 'bg-gradient-to-l from-amber-300 via-amber-400 to-yellow-300 text-[#0B2217] font-extrabold shadow-xs'
                    : 'text-white/85 hover:bg-white/15 hover:text-white'
                }`}
              >
                {isAr ? 'مروي' : 'Irrigated'}
              </button>
            </div>
          </div>

          {/* 3. Area (Hectares, default 10) */}
          <div>
            <label
              htmlFor="yield-area-input"
              className="block text-xs font-extrabold text-amber-200 mb-1.5"
            >
              {isAr ? 'المساحة (هكتار)' : 'Area (Hectares)'}
            </label>
            <input
              id="yield-area-input"
              type="number"
              min={0}
              step="0.5"
              value={inputs.areaHa}
              onChange={(e) => {
                const val = Math.max(0, Number(e.target.value) || 0);
                setInputs((prev) => ({ ...prev, areaHa: val }));
              }}
              className="w-full h-10 px-3 rounded-xl border border-white/25 bg-white/10 hover:bg-white/15 focus:border-amber-300 focus:outline-none text-xs sm:text-sm font-mono-tabular font-bold text-white backdrop-blur-sm transition-colors"
            />
          </div>

          {/* 4. Reference Yield (ton/ha) with "تقديرية" tag */}
          <div>
            <div className="flex items-center justify-between gap-1 mb-1.5">
              <label
                htmlFor="yield-ref-input"
                className="text-xs font-extrabold text-amber-200 flex items-center gap-1.5"
              >
                <span>{isAr ? 'الغلة المرجعية (طن/هـ)' : 'Ref. Yield (t/ha)'}</span>
                <span className="px-1.5 py-0.5 rounded-md bg-amber-300/20 text-amber-200 border border-amber-300/40 text-[10px] font-extrabold">
                  {isAr ? 'تقديرية' : 'Estimated'}
                </span>
              </label>
              <button
                type="button"
                title={isAr ? 'استعادة القيمة التقديرية الافتراضية' : 'Reset estimated default'}
                onClick={() =>
                  setInputs((prev) => ({
                    ...prev,
                    referenceYieldPerHa: getDefaultYield(prev.cropId, prev.farmingMode),
                  }))
                }
                className="text-[10px] font-bold text-emerald-300 hover:text-amber-300 hover:underline flex items-center gap-0.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isAr ? 'افتراضي' : 'Reset'}</span>
              </button>
            </div>
            <input
              id="yield-ref-input"
              type="number"
              min={0}
              step="0.1"
              value={inputs.referenceYieldPerHa}
              onChange={(e) => {
                const val = Math.max(0, Number(e.target.value) || 0);
                setInputs((prev) => ({ ...prev, referenceYieldPerHa: val }));
              }}
              className="w-full h-10 px-3 rounded-xl border border-white/25 bg-white/10 hover:bg-white/15 focus:border-amber-300 focus:outline-none text-xs sm:text-sm font-mono-tabular font-bold text-white backdrop-blur-sm transition-colors"
            />
          </div>
        </div>

        {/* Mode 1: Single Selected Governorate (grid-cols-2 Frosted Glass Results) */}
        {viewMode === 'single' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Box 1: Estimated Production in Tons */}
            <div className="p-5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 hover:bg-white/15 transition-colors flex flex-col justify-between">
              <div>
                <div className="text-xs font-extrabold text-white/90">
                  {isAr ? 'الإنتاج التقديري المتوقع' : 'Estimated Seasonal Output'}
                </div>
                <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
                  <span className="text-3xl sm:text-4xl font-extrabold text-amber-300 font-mono-tabular leading-none">
                    {loading ? '—' : singleResult.estimatedProductionTons.toLocaleString('en-US')}
                  </span>
                  <span className="text-sm font-bold text-white/85">
                    {isAr ? 'طن' : 'tons'}
                  </span>
                </div>
              </div>
              <p className="mt-3 pt-2.5 border-t border-white/15 text-[11px] text-white/80 font-mono-tabular leading-relaxed">
                {isAr
                  ? `${inputs.areaHa} هـ × ${inputs.referenceYieldPerHa} طن/هـ × ${singleResult.weatherFactor.toFixed(2)} (المرجع: ${singleResult.baseProductionTons} طن)`
                  : `${inputs.areaHa} ha × ${inputs.referenceYieldPerHa} t/ha × ${singleResult.weatherFactor.toFixed(2)} (Base: ${singleResult.baseProductionTons} t)`}
              </p>
            </div>

            {/* Box 2: % Change vs Reference Yield + Weather Reason */}
            <div className="p-5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 hover:bg-white/15 transition-colors flex flex-col justify-between">
              <div>
                <div className="text-xs font-extrabold text-white/90 flex items-center gap-1.5">
                  {singleResult.changePct >= 0 ? (
                    <TrendingUp className="w-4 h-4 text-amber-300" />
                  ) : (
                    <TrendingDown className="w-4 h-4 text-red-300" />
                  )}
                  <span>
                    {isAr ? 'التغيّر عن الغلة المرجعية' : 'Change vs Reference Yield'}
                  </span>
                </div>
                <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
                  <span
                    className={`text-3xl sm:text-4xl font-extrabold font-mono-tabular leading-none ${
                      singleResult.changePct < 0 ? 'text-red-300' : 'text-amber-300'
                    }`}
                  >
                    {loading
                      ? '—'
                      : `${singleResult.changePct > 0 ? '+' : ''}${singleResult.changePct}%`}
                  </span>
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-white/15 text-[11px] text-white/85 leading-relaxed">
                <span className="font-bold text-amber-200">
                  {isAr ? 'سبب التأثير الرئيسي:' : 'Primary driver:'}
                </span>{' '}
                <span className="font-semibold text-white">
                  {reasonLabel(
                    singleResult.primaryReason,
                    frostDaysCount,
                    effectiveRainDeviation,
                    avg7DayDeficit
                  )}
                </span>
              </div>
            </div>
          </div>
        ) : (
          /* Mode 2: Quick 14-Governorate Comparison — Frosted Glass Table */
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20">
                <div className="text-xs font-extrabold text-white/90">
                  {isAr
                    ? `المحافظة المختارة (${selectedGov.nameAr})`
                    : `Active Governorate (${selectedGov.nameEn})`}
                </div>
                <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-amber-300 font-mono-tabular leading-none">
                  {singleResult.estimatedProductionTons.toLocaleString('en-US')}{' '}
                  <span className="text-xs font-bold text-white/85">{isAr ? 'طن' : 'tons'}</span>
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20">
                <div className="text-xs font-extrabold text-white/90">
                  {isAr ? 'متوسط المحافظات الـ 14 (نفس المساحة)' : '14-Gov Average (Same Area)'}
                </div>
                <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-amber-300 font-mono-tabular leading-none">
                  {(
                    allGovComparison.reduce((s, r) => s + r.estimatedProductionTons, 0) /
                    allGovComparison.length
                  ).toFixed(1)}{' '}
                  <span className="text-xs font-bold text-white/85">{isAr ? 'طن' : 'tons'}</span>
                </div>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl">
              <table className="w-full text-start border-collapse text-xs sm:text-sm">
                <thead className="sticky top-0 bg-[#0B2217]/95 border-b border-white/15 text-amber-200">
                  <tr>
                    <th className="py-2.5 px-3 text-start font-bold">
                      {isAr ? 'المحافظة' : 'Governorate'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-bold">
                      {isAr ? 'معامل الطقس' : 'Weather Factor'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-bold">
                      {isAr ? 'الإنتاج المتوقع (طن)' : 'Est. Yield (t)'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-bold">
                      {isAr ? 'التغيّر %' : 'Change %'}
                    </th>
                    <th className="py-2.5 px-3 text-start font-bold">
                      {isAr ? 'سبب التأثير' : 'Primary Driver'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-white">
                  {allGovComparison.map((row) => (
                    <tr
                      key={row.gov.id}
                      onClick={() => onSelectGov(row.gov.id)}
                      className={`cursor-pointer transition-colors ${
                        row.isLiveSelected
                          ? 'bg-amber-300/15 font-semibold'
                          : 'hover:bg-white/10'
                      }`}
                    >
                      <td className="py-2 px-3 font-bold text-white whitespace-nowrap">
                        <span>{isAr ? row.gov.nameAr : row.gov.nameEn}</span>
                        {row.isLiveSelected && (
                          <span className="ms-1.5 text-[10px] font-bold text-amber-300">
                            ● {isAr ? 'حالية' : 'Active'}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-end font-mono-tabular text-white/90">
                        {row.weatherFactor.toFixed(2)}×
                      </td>
                      <td className="py-2 px-3 text-end font-mono-tabular font-extrabold text-amber-300">
                        {row.estimatedProductionTons.toLocaleString('en-US')}
                      </td>
                      <td
                        className={`py-2 px-3 text-end font-mono-tabular font-bold ${
                          row.changePct > 0
                            ? 'text-emerald-300'
                            : row.changePct < 0
                              ? 'text-red-300'
                              : 'text-white'
                        }`}
                      >
                        {row.changePct > 0 ? `+${row.changePct}%` : `${row.changePct}%`}
                      </td>
                      <td className="py-2 px-3 text-[11px] text-white/80 whitespace-nowrap">
                        {reasonLabel(
                          row.primaryReason,
                          row.frostDays,
                          row.rainDev,
                          row.avgDeficit
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
