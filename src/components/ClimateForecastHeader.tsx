import React, { useState } from 'react';
import { Sun, CloudRain, Droplets, Compass, ArrowUpRight, AlertTriangle } from 'lucide-react';
import {
  DailyClimatePoint,
  GovernorateInfo,
  Language,
  PredictiveRecommendation,
} from '../types';
import { SYRIA_GOVERNORATES } from '../data/syriaData';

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
}) => {
  const isAr = lang === 'ar';
  const [hoveredIdx, setHoveredIdx] = useState<number>(0);

  const activeDay = forecast[hoveredIdx] || forecast[0];
  const maxSolar = Math.max(8.5, ...forecast.map((d) => d.solarKwh));
  const maxRain = Math.max(15, ...forecast.map((d) => d.rainMm));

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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Chart 1: Solar Irradiance (kWh/m2) */}
          <div className="lg:col-span-4 bg-white border border-[#052E1C]/10 rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                  <Sun className="w-4 h-4" />
                  <span>{isAr ? 'التنبؤ اليومي · الشعاع الشمسي' : 'Daily Solar Irradiance'}</span>
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-[#052E1C] font-mono-tabular">
                    {loading ? '—' : activeDay?.solarKwh.toFixed(2)}
                  </span>
                  <span className="text-xs font-semibold text-[#052E1C]/60 font-mono-tabular">
                    kWh/m²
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
      </div>
    </section>
  );
};
