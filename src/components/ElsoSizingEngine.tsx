import React, { useEffect, useMemo, useState } from 'react';
import {
  BatteryCharging,
  Calculator,
  Flame,
  MessageSquare,
  ShieldCheck,
  Snowflake,
  Sprout,
  Sun,
  ThermometerSun,
  Zap,
} from 'lucide-react';
import { GovernorateInfo, Language, SolarProviderRecord } from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import {
  ELSO_APPLICATIONS,
  ELSO_CLIMATE_2021_2025,
  ElsoApplicationType,
  calculateElsoSizing,
  estimatePumpLoadKwFromArea,
} from '../data/elsoDataset';
import { ElsoLeadModal } from './ElsoLeadModal';
import { SolarApprovedProvidersCard } from './SolarApprovedProvidersCard';
import { ShareLinksBundle, ShareSummaryBar } from './ShareSummaryBar';

interface ElsoSizingEngineProps {
  lang: Language;
  selectedGov: GovernorateInfo;
  onSelectGov: (govId: string) => void;
  onSendSpecsToChat: (summarySubject: string, summaryDetails?: string, targetUid?: string) => void;
  onSolarCalculated?: (application: ElsoApplicationType) => void;
  onNotifyShare?: (platform: 'instagram' | 'linkedin', message: string) => void;
  externalAppPreset?: {
    application: ElsoApplicationType;
    farmAreaDunams?: number;
    nonce: number;
  } | null;
  simplifiedMode?: boolean;
  embedded?: boolean;
  defaultFarmerName?: string;
  defaultFarmerPhone?: string;
  defaultRegionName?: string;
  defaultFarmAreaDunams?: number;
  solarProviders?: SolarProviderRecord[];
}

export const ElsoSizingEngine: React.FC<ElsoSizingEngineProps> = ({
  lang,
  selectedGov,
  onSelectGov,
  onSendSpecsToChat,
  onSolarCalculated,
  onNotifyShare,
  externalAppPreset,
  simplifiedMode = false,
  embedded = false,
  defaultFarmerName = '',
  defaultFarmerPhone = '',
  defaultRegionName = '',
  defaultFarmAreaDunams = 0,
  solarProviders = [],
}) => {
  const isAr = lang === 'ar';
  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [application, setApplication] = useState<ElsoApplicationType>(
    externalAppPreset?.application || (defaultFarmAreaDunams > 0 ? 'irrigation_pumps' : 'greenhouse_heating')
  );
  const [farmAreaDunamsInput, setFarmAreaDunamsInput] = useState<string>(() => {
    const initialArea = externalAppPreset?.farmAreaDunams ?? defaultFarmAreaDunams;
    return initialArea && initialArea > 0 ? String(initialArea) : '';
  });
  const [loadKw, setLoadKw] = useState<number>(() => {
    const initialApp =
      externalAppPreset?.application ||
      (defaultFarmAreaDunams > 0 ? 'irrigation_pumps' : 'greenhouse_heating');
    const initialArea = externalAppPreset?.farmAreaDunams ?? defaultFarmAreaDunams;
    if (initialApp === 'irrigation_pumps' && initialArea && initialArea > 0) {
      return estimatePumpLoadKwFromArea(initialArea);
    }
    return ELSO_APPLICATIONS[initialApp].defaultLoadKw;
  });
  const [operatingHours, setOperatingHours] = useState<number>(() => {
    const initialApp =
      externalAppPreset?.application ||
      (defaultFarmAreaDunams > 0 ? 'irrigation_pumps' : 'greenhouse_heating');
    return ELSO_APPLICATIONS[initialApp].defaultHours;
  });
  const [prefillBannerArea, setPrefillBannerArea] = useState<number | null>(() => {
    if (externalAppPreset?.farmAreaDunams && externalAppPreset.farmAreaDunams > 0) {
      return externalAppPreset.farmAreaDunams;
    }
    return null;
  });

  const handleApplicationChange = (nextApp: ElsoApplicationType, areaOverride?: number) => {
    setApplication(nextApp);
    const effectiveArea = areaOverride ?? (Number(farmAreaDunamsInput) || 0);
    if (nextApp === 'irrigation_pumps' && effectiveArea > 0) {
      setLoadKw(estimatePumpLoadKwFromArea(effectiveArea));
    } else {
      setLoadKw(ELSO_APPLICATIONS[nextApp].defaultLoadKw);
    }
    setOperatingHours(ELSO_APPLICATIONS[nextApp].defaultHours);
    onSolarCalculated?.(nextApp);
  };

  useEffect(() => {
    if (!externalAppPreset) return;
    const presetArea = externalAppPreset.farmAreaDunams;
    if (typeof presetArea === 'number' && presetArea > 0) {
      setFarmAreaDunamsInput(String(presetArea));
      setPrefillBannerArea(presetArea);
      handleApplicationChange(externalAppPreset.application, presetArea);
    } else {
      setPrefillBannerArea(null);
      handleApplicationChange(externalAppPreset.application);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalAppPreset]);

  const gov = useMemo(() => getGovernorateById(selectedGov.id), [selectedGov.id]);
  const climate2125 =
    ELSO_CLIMATE_2021_2025[gov.id] || ELSO_CLIMATE_2021_2025.damascus;

  const result = useMemo(
    () =>
      calculateElsoSizing(
        gov.id,
        gov.nameAr,
        gov.nameEn,
        gov.lat,
        application,
        loadKw,
        operatingHours
      ),
    [gov.id, gov.nameAr, gov.nameEn, gov.lat, application, loadKw, operatingHours]
  );

  const appIcon = (appId: ElsoApplicationType) => {
    if (appId === 'greenhouse_heating') return <Flame className="w-4 h-4" />;
    if (appId === 'cold_storage') return <Snowflake className="w-4 h-4" />;
    return <Sprout className="w-4 h-4" />;
  };

  const maxPvBar = Math.max(1, result.actualPvKwp);
  const maxBatBar = Math.max(1, result.safeBatteryKwh);

  const elsoSummary = useMemo(() => {
    const appProfile = ELSO_APPLICATIONS[application];
    const subject = isAr
      ? `مراجعة تحجيم ELSO (${gov.nameAr}): ${result.actualPvKwp} kWp ألواح · ${result.safeBatteryKwh} kWh بطاريات`
      : `ELSO Sizing Review (${gov.nameEn}): ${result.actualPvKwp} kWp PV · ${result.safeBatteryKwh} kWh Battery`;
    const details = isAr
      ? [
          `التطبيق: ${appProfile.labelAr} (${gov.nameAr})`,
          `الألواح: ${result.actualPvKwp} kWp · البطاريات: ${result.safeBatteryKwh} kWh · الإنفرتر: ${result.recommendedInverterKva} kVA`,
          `الحمل اليومي: ${result.dailyEnergyKwh} kWh · زاوية الميل: ${result.optimalTiltDeg}° · الاستقلالية: ${result.autonomyDaysUsed} يوم`,
          `التوصية: ${result.recommendationAr}`,
        ]
          .join('\n')
          .slice(0, 400)
      : [
          `Application: ${appProfile.labelEn} (${gov.nameEn})`,
          `PV: ${result.actualPvKwp} kWp · Battery: ${result.safeBatteryKwh} kWh · Inverter: ${result.recommendedInverterKva} kVA`,
          `Daily Load: ${result.dailyEnergyKwh} kWh · Tilt: ${result.optimalTiltDeg}° · Autonomy: ${result.autonomyDaysUsed}d`,
          `Recommendation: ${result.recommendationEn}`,
        ]
          .join('\n')
          .slice(0, 400);
    return { subject, details, appProfile };
  }, [application, gov.nameAr, gov.nameEn, isAr, result]);

  const { elsoShareLinks, copyFullText, linkedInText, instagramText } = useMemo<{
    elsoShareLinks: ShareLinksBundle;
    copyFullText: string;
    linkedInText: string;
    instagramText: string;
  }>(() => {
    const buildUrl = (source?: string) =>
      `https://sy-agri-climate-platform.pages.dev/?gov=${encodeURIComponent(gov.id)}${source ? `&utm_source=${source}` : ''}`;

    const headerAr = `☀️ توصية الطاقة الشمسية ELSO — ${gov.nameAr} (${elsoSummary.appProfile.labelAr})`;
    const headerEn = `☀️ ELSO Solar Recommendation — ${gov.nameEn} (${elsoSummary.appProfile.labelEn})`;
    const specsAr = `الألواح: ${result.actualPvKwp} kWp · البطاريات: ${result.safeBatteryKwh} kWh · الإنفرتر: ${result.recommendedInverterKva} kVA · زاوية الميل: ${result.optimalTiltDeg}°`;
    const specsEn = `PV: ${result.actualPvKwp} kWp · Battery: ${result.safeBatteryKwh} kWh · Inverter: ${result.recommendedInverterKva} kVA · Tilt: ${result.optimalTiltDeg}°`;

    const buildBody = (url: string) =>
      isAr
        ? `${headerAr}\n${specsAr}\nالحمل اليومي: ${result.dailyEnergyKwh} kWh · الاستقلالية: ${result.autonomyDaysUsed} يوم\n${result.recommendationAr}\n🔗 ${url}`
        : `${headerEn}\n${specsEn}\nDaily Load: ${result.dailyEnergyKwh} kWh · Autonomy: ${result.autonomyDaysUsed}d\n${result.recommendationEn}\n🔗 ${url}`;

    const whatsappUrl = buildUrl('whatsapp');
    const telegramUrl = buildUrl('telegram');
    const facebookUrl = buildUrl('facebook');
    const linkedInUrl = buildUrl('linkedin');
    const xUrl = buildUrl('x');
    const instagramUrl = buildUrl('instagram');
    const plainUrl = buildUrl();

    const xText = isAr
      ? `☀️ ELSO (${gov.nameAr}): ${result.actualPvKwp} kWp ألواح · ${result.safeBatteryKwh} kWh بطاريات · ${result.recommendedInverterKva} kVA إنفرتر 🔗 ${xUrl}`
      : `☀️ ELSO (${gov.nameEn}): ${result.actualPvKwp} kWp PV · ${result.safeBatteryKwh} kWh Battery · ${result.recommendedInverterKva} kVA Inverter 🔗 ${xUrl}`;

    return {
      copyFullText: buildBody(plainUrl),
      linkedInText: buildBody(linkedInUrl),
      instagramText: buildBody(instagramUrl),
      elsoShareLinks: {
        whatsappShareUrl: `https://wa.me/?text=${encodeURIComponent(buildBody(whatsappUrl))}`,
        telegramShareUrl: `https://t.me/share/url?url=${encodeURIComponent(telegramUrl)}&text=${encodeURIComponent(buildBody(telegramUrl))}`,
        facebookShareUrl: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(facebookUrl)}&quote=${encodeURIComponent(buildBody(facebookUrl))}`,
        linkedinShareUrl: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(linkedInUrl)}`,
        xShareUrl: `https://twitter.com/intent/tweet?text=${encodeURIComponent(xText)}`,
        instagramShareUrl: 'https://www.instagram.com/',
      },
    };
  }, [elsoSummary.appProfile.labelAr, elsoSummary.appProfile.labelEn, gov.id, gov.nameAr, gov.nameEn, isAr, result]);

  const copyTextToClipboard = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleCopyElsoSummary = () => {
    void copyTextToClipboard(copyFullText);
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 2500);
  };

  const handleShareElsoLinkedIn = () => {
    void copyTextToClipboard(linkedInText);
    onNotifyShare?.(
      'linkedin',
      isAr
        ? 'تم نسخ ملخص توصية ELSO والرابط للحافظة، جاري فتح لينكدإن لمشاركته.'
        : 'ELSO sizing summary & link copied to clipboard. Opening LinkedIn.'
    );
  };

  const handleShareElsoInstagram = () => {
    void copyTextToClipboard(instagramText);
    onNotifyShare?.(
      'instagram',
      isAr
        ? 'تم نسخ ملخص توصية ELSO والرابط، جاري فتح إنستغرام للصقها في قصتك أو منشورك.'
        : 'ELSO sizing summary & link copied! Opening Instagram.'
    );
  };

  return (
    <section
      id="elso-section"
      className={
        embedded
          ? 'bg-white border border-[#052E1C]/12 rounded-2xl p-5 sm:p-6 shadow-xs'
          : 'py-10 lg:py-14 bg-[#FBF9F5] border-t border-[#052E1C]/10'
      }
    >
      <div
        className={
          embedded
            ? 'space-y-5'
            : 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8'
        }
      >
        {/* Section Heading */}
        <div
          className={`flex flex-col lg:flex-row lg:items-end justify-between gap-4 ${
            embedded ? '' : 'mb-8'
          }`}
        >
          <div>
            <p className="text-xs font-bold text-emerald-700 mb-1">
              {simplifiedMode
                ? isAr
                  ? 'حاسبة المزارع السريعة · التوجيه القياسي 180° جنوباً'
                  : 'Quick Farmer Calculator · 180° True South Alignment'
                : isAr
                  ? 'الهندسة الشمسية والتخزين المستقل · بيانات سوريا 2021–2025'
                  : 'Off-Grid Solar & Storage Engineering · Syria 2021–2025 Dataset'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#052E1C] text-balance flex items-center gap-2">
              {simplifiedMode && (
                <Calculator className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
              )}
              <span>
                {simplifiedMode
                  ? isAr
                    ? 'حاسبة ELSO المبسطة للمزارع'
                    : 'Simplified Farmer ELSO Calculator'
                  : isAr
                    ? 'حاسبة تحجيم أنظمة الطاقة والتخزين المستقلة (ELSO Sizing Engine)'
                    : 'ELSO Off-Grid Solar & Battery Safety Sizing Engine'}
              </span>
            </h2>
          </div>

          {!simplifiedMode && (
            <div className="flex items-center gap-3 text-xs text-[#052E1C]/70 font-mono-tabular">
              <span>
                {isAr ? 'ذروة الشمس:' : 'Peak Sun:'} {climate2125.avgPeakSunHours.toFixed(2)} h/d
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isAr ? 'أسوأ حالة غائمة:' : 'Worst Cloudy:'}{' '}
                {climate2125.worstCaseSunHours.toFixed(2)} h/d
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isAr ? 'أقصى حرارة:' : 'Peak Temp:'} {climate2125.peakSummerTempC}°C
              </span>
            </div>
          )}
        </div>

        {/* Main Split: Inputs (Left 5 cols) & Engineering Results + Charts (Right 7 cols) */}
        <div
          className={`grid grid-cols-1 ${
            embedded ? 'xl:grid-cols-12 gap-5' : 'lg:grid-cols-12 gap-6'
          } items-start`}
        >
          {/* INPUT PANEL */}
          <div
            className={`${
              embedded ? 'xl:col-span-5 bg-[#FBF9F5] p-5' : 'lg:col-span-5 bg-white p-6'
            } border border-[#052E1C]/10 rounded-2xl space-y-5`}
          >
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#052E1C]/10">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#052E1C]">
                <Calculator className="w-4 h-4 text-emerald-700" />
                <span>{isAr ? 'معطيات الحمل والموقع' : 'Site & Load Parameters'}</span>
              </div>
              <span className="text-xs font-mono-tabular text-emerald-800 font-semibold">
                {result.dailyEnergyKwh} kWh/{isAr ? 'يوم' : 'day'}
              </span>
            </div>

            {/* 1. Governorate Selection */}
            <div>
              <label
                htmlFor="elso-gov-select"
                className="block text-xs font-bold text-[#052E1C] mb-1.5"
              >
                {isAr ? 'المحافظة السورية (14 محافظة)' : 'Syrian Governorate (14 Regions)'}
              </label>
              <select
                id="elso-gov-select"
                value={gov.id}
                onChange={(e) => {
                  onSelectGov(e.target.value);
                  onSolarCalculated?.(application);
                }}
                className="w-full h-11 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-bold text-[#052E1C] focus:outline-none focus:border-emerald-600 cursor-pointer"
              >
                {SYRIA_GOVERNORATES.map((g) => {
                  const c = ELSO_CLIMATE_2021_2025[g.id];
                  return (
                    <option key={g.id} value={g.id}>
                      {isAr
                        ? `${g.nameAr} — سطوع ${c.avgPeakSunHours} kWh/m² · حرارة ذروة ${c.peakSummerTempC}°C`
                        : `${g.nameEn} — ${c.avgPeakSunHours} kWh/m² · Peak ${c.peakSummerTempC}°C`}
                    </option>
                  );
                })}
              </select>
            </div>

            {prefillBannerArea !== null && prefillBannerArea > 0 && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl bg-emerald-50 border border-emerald-300/80 px-3.5 py-2.5 text-xs font-bold text-emerald-900 leading-relaxed"
              >
                {isAr
                  ? `✅ تم تعبئة محافظة ${gov.nameAr} ومساحة مزرعتك (${prefillBannerArea} دونم) تلقائياً — استطاعة المضخة المقترحة ${loadKw} kW (يمكنك تعديلها حسب عمق البئر).`
                  : `✅ Auto-filled ${gov.nameEn} and your farm area (${prefillBannerArea} dunams) — suggested pump load ${loadKw} kW (adjustable for well depth).`}
              </div>
            )}

            {/* 1b. Farm Area (Dunams) — optional estimator driving irrigation pump load */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="elso-farm-area"
                  className="block text-xs font-bold text-[#052E1C]"
                >
                  {isAr ? 'مساحة المزرعة (بالدونم)' : 'Farm Area (Dunams)'}
                </label>
                {Number(farmAreaDunamsInput) > 0 && (
                  <span className="text-[11px] font-bold text-emerald-700 font-mono-tabular">
                    {isAr
                      ? `تقدير المضخة: ~${estimatePumpLoadKwFromArea(Number(farmAreaDunamsInput))} kW`
                      : `Est. pump: ~${estimatePumpLoadKwFromArea(Number(farmAreaDunamsInput))} kW`}
                  </span>
                )}
              </div>
              <input
                id="elso-farm-area"
                type="number"
                min={0}
                max={100000}
                step="any"
                value={farmAreaDunamsInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  setFarmAreaDunamsInput(raw);
                  const areaVal = Number(raw);
                  if (Number.isFinite(areaVal) && areaVal > 0) {
                    const estKw = estimatePumpLoadKwFromArea(areaVal);
                    setApplication('irrigation_pumps');
                    setLoadKw(estKw);
                    setOperatingHours(ELSO_APPLICATIONS.irrigation_pumps.defaultHours);
                    setPrefillBannerArea(null);
                    onSolarCalculated?.('irrigation_pumps');
                  }
                }}
                placeholder={isAr ? 'مثال: 15 (يحسب استطاعة المضخة تلقائياً)' : 'e.g. 15 (auto-estimates pump kW)'}
                className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular text-[#052E1C] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            {/* 2. Agricultural Application Type */}
            <div>
              <span className="block text-xs font-bold text-[#052E1C] mb-2">
                {isAr ? 'نوع التطبيق الزراعي' : 'Agricultural Application'}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(Object.keys(ELSO_APPLICATIONS) as ElsoApplicationType[]).map((appKey) => {
                  const profile = ELSO_APPLICATIONS[appKey];
                  const active = application === appKey;
                  return (
                    <button
                      key={appKey}
                      type="button"
                      onClick={() => handleApplicationChange(appKey)}
                      className={`p-3 rounded-xl border text-start transition-colors cursor-pointer flex flex-col gap-1.5 ${
                        active
                          ? 'gloss-emerald text-white border-emerald-600 shadow-sm'
                          : 'bg-[#FBF9F5] text-[#052E1C] border-[#052E1C]/15 hover:border-emerald-600/50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        {appIcon(appKey)}
                        {!simplifiedMode && (
                          <span
                            className={`text-[10px] font-mono-tabular ${
                              active ? 'text-emerald-100' : 'text-[#052E1C]/55'
                            }`}
                          >
                            {Math.round(profile.nightShare * 100)}% {isAr ? 'ليلي' : 'night'}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold leading-snug">
                        {isAr ? profile.labelAr : profile.labelEn}
                      </span>
                    </button>
                  );
                })}
              </div>
              {!simplifiedMode && (
                <p className="mt-2 text-[11px] text-[#052E1C]/65">
                  {isAr
                    ? ELSO_APPLICATIONS[application].criticalModeAr
                    : ELSO_APPLICATIONS[application].criticalModeEn}
                </p>
              )}
            </div>

            {/* 3. Load kW & Operating Hours */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="p-3.5 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label
                    htmlFor="elso-load-kw"
                    className="text-xs font-bold text-[#052E1C]"
                  >
                    {isAr ? 'الحمل الكهربائي (kW)' : 'Electrical Load (kW)'}
                  </label>
                  <span className="text-sm font-extrabold text-emerald-700 font-mono-tabular">
                    {loadKw} kW
                  </span>
                </div>
                <input
                  id="elso-load-kw"
                  type="number"
                  min={0.5}
                  max={500}
                  step={0.5}
                  value={loadKw}
                  onChange={(e) => {
                    setLoadKw(Math.max(0.5, Math.min(500, Number(e.target.value) || 0.5)));
                    onSolarCalculated?.(application);
                  }}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#052E1C]/20 bg-white text-sm font-mono-tabular mb-2.5"
                />
                <input
                  type="range"
                  min={1}
                  max={100}
                  step={0.5}
                  value={Math.min(100, loadKw)}
                  onChange={(e) => {
                    setLoadKw(Number(e.target.value));
                    onSolarCalculated?.(application);
                  }}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label
                    htmlFor="elso-hours"
                    className="text-xs font-bold text-[#052E1C]"
                  >
                    {isAr ? 'ساعات التشغيل اليومية' : 'Daily Operating Hours'}
                  </label>
                  <span className="text-sm font-extrabold text-emerald-700 font-mono-tabular">
                    {operatingHours} {isAr ? 'ساعة' : 'h'}
                  </span>
                </div>
                <input
                  id="elso-hours"
                  type="number"
                  min={1}
                  max={24}
                  step={1}
                  value={operatingHours}
                  onChange={(e) => {
                    setOperatingHours(Math.max(1, Math.min(24, Number(e.target.value) || 1)));
                    onSolarCalculated?.(application);
                  }}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#052E1C]/20 bg-white text-sm font-mono-tabular mb-2.5"
                />
                <input
                  type="range"
                  min={1}
                  max={24}
                  step={1}
                  value={operatingHours}
                  onChange={(e) => {
                    setOperatingHours(Number(e.target.value));
                    onSolarCalculated?.(application);
                  }}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>
            </div>

            {/* 2021-2025 Regional Climatology & Engineering Telemetry Strip (Engineer & Admin only) */}
            {!simplifiedMode && (
              <div className="pt-3 border-t border-[#052E1C]/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div>
                  <div className="text-[11px] text-[#052E1C]/60">
                    {isAr ? 'حرارة الخلية' : 'Cell Temp'}
                  </div>
                  <div className="text-sm font-extrabold text-[#052E1C] font-mono-tabular">
                    {result.cellOperatingTempC}°C
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#052E1C]/60">
                    {isAr ? `فقد الغبار (${gov.nameAr})` : `Soiling Loss`}
                  </div>
                  <div className="text-sm font-extrabold text-amber-800 font-mono-tabular">
                    {climate2125.soilingLossPct}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#052E1C]/60">
                    {isAr ? 'استقلالية الغيوم' : 'Cloudy Autonomy'}
                  </div>
                  <div className="text-sm font-extrabold text-[#052E1C] font-mono-tabular">
                    {result.autonomyDaysUsed} {isAr ? 'يوم' : 'd'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#052E1C]/60">
                    {isAr ? 'زاوية الميل المثلى' : 'Optimal Tilt'}
                  </div>
                  <div className="text-sm font-extrabold text-[#052E1C] font-mono-tabular">
                    {result.optimalTiltDeg}°
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* OUTPUT CARDS + COMPARATIVE CHART + RECOMMENDATION */}
          <div className="lg:col-span-7 space-y-5">
            {/* Numeric Cards (3 concise cards in simplified farmer mode, 4 engineering cards in full mode) */}
            <div
              className={`grid grid-cols-1 ${
                simplifiedMode ? 'sm:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-4'
              } gap-4`}
            >
              {/* Card 1: Thermal & Soiling Loss % (Full engineering mode only) */}
              {!simplifiedMode && (
                <div className="bg-white border border-[#052E1C]/10 rounded-2xl p-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 mb-2">
                    <ThermometerSun className="w-4 h-4 shrink-0" />
                    <span>{isAr ? 'الفقد الحراري والغبار' : 'Thermal & Soiling Loss'}</span>
                  </div>
                  <div className="text-2xl font-extrabold text-[#052E1C] font-mono-tabular">
                    {result.thermalLossPct}%
                  </div>
                  <p className="text-[11px] text-[#052E1C]/65 mt-1 font-mono-tabular">
                    {isAr
                      ? `غبار ${climate2125.soilingLossPct}% · كلي مع BOS: ${result.totalDeratingPct}%`
                      : `Dust ${climate2125.soilingLossPct}% · w/ BOS: ${result.totalDeratingPct}%`}
                  </p>
                </div>
              )}

              {/* Card 2: Required Actual PV Array (kWp) */}
              <div className="bg-white border border-emerald-600/30 rounded-2xl p-4">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 mb-2">
                  <Sun className="w-4 h-4 shrink-0" />
                  <span>{isAr ? 'القدرة الشمسية المطلوبة' : 'Required PV Capacity'}</span>
                </div>
                <div className="text-2xl font-extrabold text-[#052E1C] font-mono-tabular">
                  {result.actualPvKwp}{' '}
                  <span className="text-xs font-bold text-[#052E1C]/60">kWp</span>
                </div>
                <p className="text-[11px] text-emerald-800 font-semibold mt-1 font-mono-tabular">
                  {simplifiedMode
                    ? isAr
                      ? `ميل الألواح: ${result.optimalTiltDeg}° · اتجاه 180°`
                      : `Tilt: ${result.optimalTiltDeg}° · 180° South`
                    : `+${result.thermalCompensationKwp} kWp ${isAr ? 'تعويض حراري' : 'thermal comp.'}`}
                </p>
              </div>

              {/* Card 3: Battery Safety Scaling (kWh) */}
              <div className="deep-forest-surface text-white rounded-2xl p-4">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300 mb-2">
                  <BatteryCharging className="w-4 h-4 shrink-0" />
                  <span>{isAr ? 'سعة البطاريات الآمنة' : 'Safe Battery Bank'}</span>
                </div>
                <div className="text-2xl font-extrabold text-white font-mono-tabular">
                  {result.safeBatteryKwh}{' '}
                  <span className="text-xs font-bold text-emerald-200">kWh</span>
                </div>
                <p className="text-[11px] text-emerald-200/85 mt-1 font-mono-tabular">
                  {simplifiedMode
                    ? isAr
                      ? 'سعة تخزين آمنة للتشغيل'
                      : 'Safe operational storage'
                    : `+${result.safetyDeltaKwh} kWh ${isAr ? 'هامش أمان مناخي' : 'weather buffer'}`}
                </p>
              </div>

              {/* Card 4: Inverter & Daily Demand */}
              <div className="bg-white border border-[#052E1C]/10 rounded-2xl p-4">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#052E1C]/80 mb-2">
                  <Zap className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{isAr ? 'قدرة العاكس المطلوبة' : 'Inverter Sizing'}</span>
                </div>
                <div className="text-2xl font-extrabold text-[#052E1C] font-mono-tabular">
                  {result.recommendedInverterKva}{' '}
                  <span className="text-xs font-bold text-[#052E1C]/60">kVA</span>
                </div>
                <p className="text-[11px] text-[#052E1C]/65 mt-1 font-mono-tabular">
                  {isAr ? 'طاقة يومية:' : 'Daily load:'} {result.dailyEnergyKwh} kWh
                </p>
              </div>
            </div>

            {/* Comparative Chart: Nominal vs ELSO + 2021-2025 Seasonal Profile (Engineer & Admin full mode only) */}
            {!simplifiedMode && (
            <div className="bg-white border border-[#052E1C]/10 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left Chart: Nominal Sizing vs ELSO Compensated Sizing */}
              <div>
                <h3 className="text-sm font-extrabold text-[#052E1C] mb-1">
                  {isAr
                    ? 'مقارنة التحجيم التقليدي مقابل تحجيم ELSO'
                    : 'Nominal vs. ELSO Safety-Compensated Sizing'}
                </h3>
                <p className="text-[11px] text-[#052E1C]/65 mb-4">
                  {isAr
                    ? 'الفارق الإضافي يحمي النظام من الهبوط الحراري والأيام الغائمة'
                    : 'Added capacity prevents thermal output drop and cloudy-day outages'}
                </p>

                <div className="space-y-4">
                  {/* PV Comparison */}
                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1.5">
                      <span>{isAr ? 'قدرة الألواح (kWp)' : 'PV Array (kWp)'}</span>
                      <span className="font-mono-tabular text-emerald-800">
                        {result.nominalPvKwp} → {result.actualPvKwp} kWp
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-full bg-[#F3EFE6] rounded-md overflow-hidden">
                        <div
                          style={{
                            width: `${Math.round((result.nominalPvKwp / maxPvBar) * 100)}%`,
                          }}
                          className="h-full bg-[#052E1C]/45 rounded-md transition-all duration-300"
                        />
                      </div>
                      <div className="h-3.5 w-full bg-[#F3EFE6] rounded-md overflow-hidden">
                        <div
                          style={{ width: '100%' }}
                          className="h-full gloss-emerald rounded-md transition-all duration-300"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Battery Comparison */}
                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1.5">
                      <span>{isAr ? 'سعة التخزين (kWh)' : 'Battery Storage (kWh)'}</span>
                      <span className="font-mono-tabular text-emerald-800">
                        {result.nominalBatteryKwh} → {result.safeBatteryKwh} kWh
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-full bg-[#F3EFE6] rounded-md overflow-hidden">
                        <div
                          style={{
                            width: `${Math.round((result.nominalBatteryKwh / maxBatBar) * 100)}%`,
                          }}
                          className="h-full bg-[#052E1C]/45 rounded-md transition-all duration-300"
                        />
                      </div>
                      <div className="h-3.5 w-full bg-[#F3EFE6] rounded-md overflow-hidden">
                        <div
                          style={{ width: '100%' }}
                          className="h-full bg-[#052E1C] rounded-md transition-all duration-300"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-[11px] text-[#052E1C]/70 pt-1">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#052E1C]/45 inline-block" />
                      {isAr ? 'تحجيم تقليدي' : 'Standard Nominal'}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" />
                      {isAr ? 'تحجيم ELSO الآمن' : 'ELSO Safety-Scaled'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Chart: 2021-2025 Seasonal Solar & Thermal Derating */}
              <div>
                <h3 className="text-sm font-extrabold text-[#052E1C] mb-1">
                  {isAr
                    ? `الأداء الفصلي في ${gov.nameAr} (2021–2025)`
                    : `Seasonal Profile in ${gov.nameEn} (2021–2025)`}
                </h3>
                <p className="text-[11px] text-[#052E1C]/65 mb-4">
                  {isAr
                    ? 'الإشعاع الشمسي (kWh/m²) مقابل نسبة الفقد الحراري (%)'
                    : 'Solar irradiance (kWh/m²) vs. thermal derating loss (%)'}
                </p>

                <div className="grid grid-cols-4 gap-3 items-end h-36 pt-2">
                  {result.seasonalBreakdown.map((s) => {
                    const solarHeight = Math.max(18, Math.round((s.solarKwh / 9.0) * 100));
                    const lossHeight = Math.max(12, Math.round((s.thermalLossPct / 25) * 100));
                    return (
                      <div
                        key={s.seasonKey}
                        className="flex flex-col items-center justify-end h-full gap-1.5"
                      >
                        <div className="text-[10px] font-mono-tabular text-[#052E1C]/75 whitespace-nowrap">
                          {s.solarKwh.toFixed(1)} · -{s.thermalLossPct}%
                        </div>
                        <div className="w-full flex-1 flex items-end justify-center gap-1.5 px-1">
                          <div
                            style={{ height: `${solarHeight}%` }}
                            title={`${s.solarKwh} kWh/m²`}
                            className="w-1/2 rounded-t-md gloss-emerald"
                          />
                          <div
                            style={{ height: `${lossHeight}%` }}
                            title={`-${s.thermalLossPct}%`}
                            className="w-1/2 rounded-t-md bg-amber-500"
                          />
                        </div>
                        <span className="text-[11px] font-bold text-[#052E1C]">
                          {isAr ? s.labelAr : s.labelEn}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            )}

            {/* Operational Recommendation Box */}
            <div className="bg-white border border-[#052E1C]/15 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-emerald-700">
                    {simplifiedMode
                      ? isAr
                        ? 'ملخص التوصية للمزارع'
                        : 'Farmer Sizing Summary'
                      : isAr
                        ? 'التوصية الهندسية والتشغيلية الجاهزة'
                        : 'Ready-to-Deploy Engineering Recommendation'}
                  </div>
                  <p className="text-xs sm:text-sm text-[#052E1C]/85 leading-relaxed">
                    {isAr ? result.recommendationAr : result.recommendationEn}
                  </p>
                </div>
                <div className="flex flex-col sm:items-end gap-2 shrink-0 self-stretch sm:self-center">
                  <button
                    type="button"
                    onClick={() => {
                      onSolarCalculated?.(application);
                      setLeadModalOpen(true);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>
                      {isAr
                        ? 'اطلب تنفيذ المنظومة من شركة معتمدة'
                        : 'Request Certified Solar Partner'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSolarCalculated?.(application);
                      onSendSpecsToChat(
                        elsoSummary.subject,
                        elsoSummary.details,
                        'support_admin'
                      );
                    }}
                    className="px-4 py-2.5 rounded-xl gloss-emerald text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <MessageSquare className="w-4 h-4 shrink-0" />
                    <span>
                      {simplifiedMode
                        ? isAr
                          ? 'إرسال طلب استشارة لمهندس طاقة شمسية'
                          : 'Send Consultation to Solar Engineer'
                        : isAr
                          ? 'مراجعة مع مهندس طاقة شمسية'
                          : 'Consult Solar Engineer'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="pt-3.5 border-t border-[#052E1C]/10">
                <ShareSummaryBar
                  lang={lang}
                  shareLinks={elsoShareLinks}
                  onShareLinkedIn={handleShareElsoLinkedIn}
                  onShareInstagram={handleShareElsoInstagram}
                  onCopyLink={handleCopyElsoSummary}
                  copiedLink={copiedShare}
                  variant="light"
                />
              </div>
            </div>

            <SolarApprovedProvidersCard
              lang={lang}
              selectedGov={gov}
              solarProviders={solarProviders}
              calculatedKw={result.actualPvKwp}
              onSendSpecsToChat={onSendSpecsToChat}
            />
          </div>
        </div>
      </div>

      {leadModalOpen && (
        <ElsoLeadModal
          lang={lang}
          initialGov={gov}
          applicationType={application}
          systemKw={result.actualPvKwp}
          batteryKwh={result.safeBatteryKwh}
          inverterKva={result.recommendedInverterKva}
          defaultFarmerName={defaultFarmerName}
          defaultFarmerPhone={defaultFarmerPhone}
          defaultRegionName={defaultRegionName}
          onClose={() => setLeadModalOpen(false)}
        />
      )}
    </section>
  );
};
