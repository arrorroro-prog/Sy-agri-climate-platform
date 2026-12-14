import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  CloudRain,
  Cpu,
  Droplets,
  Flame,
  Gauge,
  Radio,
  RotateCcw,
  Snowflake,
  Sprout,
  Sun,
  Waves,
  Wind,
} from 'lucide-react';
import { DailyClimatePoint, GovernorateInfo, Language } from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import { ElsoApplicationType } from '../data/elsoDataset';
import { evaluateRainWaterBalance } from '../services/climateService';

export type SyriaRegionId = 'coastal' | 'jazira' | 'central_north' | 'southern';

interface RegionDefinition {
  id: SyriaRegionId;
  nameAr: string;
  nameEn: string;
  govIds: string[];
  primaryIndicatorAr: string;
  primaryIndicatorEn: string;
  sensorsAr: string[];
  sensorsEn: string[];
  summaryAr: string;
  summaryEn: string;
  accentGradient: string;
}

export const SYRIA_FOUR_REGIONS: RegionDefinition[] = [
  {
    id: 'coastal',
    nameAr: 'الإقليم الساحلي',
    nameEn: 'Coastal Region',
    govIds: ['latakia', 'tartus'],
    primaryIndicatorAr: 'حرارة + رطوبة جوية وتربة + رياح',
    primaryIndicatorEn: 'Temperature + Air & Soil Humidity + Wind',
    sensorsAr: [
      'حساس الحرارة والرطوبة الجوية (SHT31 / DHT22)',
      'حساس رطوبة التربة داخل البيوت المحمية (%)',
      'حساس سرعة الرياح واتجاهها (Anemometer)',
    ],
    sensorsEn: [
      'Air Temperature & Humidity Sensor (SHT31 / DHT22)',
      'Greenhouse Soil Moisture Probe (%)',
      'Wind Speed & Direction Sensor (Anemometer)',
    ],
    summaryAr:
      'مراقبة ارتفاع الرطوبة الجوية فوق 80% لفتح التهوية الوقائية، وربط هبوط الحرارة الليلية نحو 2–4°C بتشغيل تدفئة البيوت المحمية عبر ELSO.',
    summaryEn:
      'Monitor air humidity above 80% for preventive ventilation and trigger ELSO greenhouse heating when night temperatures drop toward 2–4°C.',
    accentGradient: 'from-teal-700 to-emerald-700',
  },
  {
    id: 'jazira',
    nameAr: 'إقليم الجزيرة',
    nameEn: 'Al-Jazira Region',
    govIds: ['hasakah', 'raqqa', 'deir_ez_zor'],
    primaryIndicatorAr: 'رطوبة تربة + ملوحة التربة EC (dS/m)',
    primaryIndicatorEn: 'Soil Moisture + Soil Salinity EC (dS/m)',
    sensorsAr: [
      'حساس رطوبة التربة العمقي (Soil Moisture %)',
      'حساس الموصلية الكهربائية للملوحة (Soil EC dS/m)',
      'حساس الإشعاع الشمسي لضبط نافذة الضخ الشمسي',
    ],
    sensorsEn: [
      'Root-Zone Soil Moisture Probe (%)',
      'Soil Electrical Conductivity Sensor (EC dS/m)',
      'Solar Irradiance Sensor for PV Pumping Peak',
    ],
    summaryAr:
      'جدولة الري الشمسي في ساعات ذروة الإشعاع وإصدار تنبيه غسيل التربة (Leaching) عند تجاوز EC عتبة المحصول مع مراعاة الصرف وشح المياه.',
    summaryEn:
      'Schedule solar pumping during peak irradiance hours and trigger soil leaching alerts when EC exceeds crop tolerance while accounting for drainage and water scarcity.',
    accentGradient: 'from-amber-700 to-emerald-800',
  },
  {
    id: 'central_north',
    nameAr: 'الإقليم الوسطى والشمالي',
    nameEn: 'Central & Northern Region',
    govIds: ['aleppo', 'idlib', 'hama', 'homs'],
    primaryIndicatorAr: 'مطر + حرارة + رطوبة تربة',
    primaryIndicatorEn: 'Rainfall + Temperature + Soil Moisture',
    sensorsAr: [
      'مقياس الهطول المطري الآلي (Rain Gauge mm)',
      'حساس الحرارة الصغرى لحماية الإزهار من الصقيع الربيعي',
      'حساس رطوبة التربة لجدولة الري التكميلي (%)',
    ],
    sensorsEn: [
      'Automated Tipping-Bucket Rain Gauge (mm)',
      'Min-Temperature Sensor for Spring Bloom Frost Protection',
      'Soil Moisture Sensor for Supplemental Irrigation (%)',
    ],
    summaryAr:
      'حماية مرحلة الإزهار في اللوزيات والزيتون والخضار من موجات الصقيع الربيعي، وجدولة الري التكميلي بناءً على توازن المطر والعجز المائي.',
    summaryEn:
      'Protect orchard & field blossoms from spring frost waves and schedule supplemental irrigation using rainfall and water-deficit balance.',
    accentGradient: 'from-emerald-700 to-[#052E1C]',
  },
  {
    id: 'southern',
    nameAr: 'الإقليم الجنوبي',
    nameEn: 'Southern Region',
    govIds: ['damascus', 'rif_dimashq', 'daraa', 'suwayda', 'quneitra'],
    primaryIndicatorAr: 'إشعاع شمسي + حرارة + رطوبة تربة',
    primaryIndicatorEn: 'Solar Irradiance + Temperature + Soil Moisture',
    sensorsAr: [
      'حساس الإشعاع الشمسي (Pyranometer kWh/m²)',
      'حساس حرارة الجو وسطح التربة',
      'حساس رطوبة التربة لشبكات التنقيط (%)',
    ],
    sensorsEn: [
      'Solar Irradiance Pyranometer (kWh/m²)',
      'Ambient & Root-Zone Temperature Probe',
      'Drip-Line Soil Moisture Sensor (%)',
    ],
    summaryAr:
      'ترشيد الري بالتنقيط في أوقات انخفاض التبخر، وربط تحجيم منظومة الضخ والتخزين الشمسي مباشرة بحاسبة ELSO.',
    summaryEn:
      'Optimize precision drip irrigation to minimize evaporation losses and link solar pumping & storage sizing directly to the ELSO engine.',
    accentGradient: 'from-emerald-800 to-teal-800',
  },
];

export function getRegionForGovernorate(govId: string): RegionDefinition {
  return (
    SYRIA_FOUR_REGIONS.find((r) => r.govIds.includes(govId)) || SYRIA_FOUR_REGIONS[3]
  );
}

interface EcCropPreset {
  id: string;
  nameAr: string;
  nameEn: string;
  thresholdDsM: number;
}

const JAZIRA_EC_PRESETS: EcCropPreset[] = [
  { id: 'barley', nameAr: 'الشعير (متحمل)', nameEn: 'Barley (Tolerant)', thresholdDsM: 8.0 },
  { id: 'cotton', nameAr: 'القطن (متحمل)', nameEn: 'Cotton (Tolerant)', thresholdDsM: 7.7 },
  { id: 'wheat', nameAr: 'القمح (متوسط التحمل)', nameEn: 'Wheat (Moderate)', thresholdDsM: 6.0 },
  { id: 'olive', nameAr: 'الزيتون', nameEn: 'Olives', thresholdDsM: 4.0 },
  { id: 'vegetables', nameAr: 'البندورة والخضار (حساس)', nameEn: 'Tomato & Vegetables (Sensitive)', thresholdDsM: 2.5 },
];

const SIM_STORAGE_KEY = 'syria_agri_region_sensor_sim_v1';

interface SavedSensorSim {
  soilMoistureInput: string;
  soilEcInput: string;
  ecThresholdInput: string;
  selectedEcCropId: string;
}

function loadSavedSensorSim(): SavedSensorSim {
  try {
    const raw = localStorage.getItem(SIM_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedSensorSim>;
      return {
        soilMoistureInput: typeof parsed.soilMoistureInput === 'string' ? parsed.soilMoistureInput : '',
        soilEcInput: typeof parsed.soilEcInput === 'string' ? parsed.soilEcInput : '',
        ecThresholdInput: typeof parsed.ecThresholdInput === 'string' ? parsed.ecThresholdInput : '6.0',
        selectedEcCropId: typeof parsed.selectedEcCropId === 'string' ? parsed.selectedEcCropId : 'wheat',
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    soilMoistureInput: '',
    soilEcInput: '',
    ecThresholdInput: '6.0',
    selectedEcCropId: 'wheat',
  };
}

interface RegionalProfileSectionProps {
  lang: Language;
  selectedGov: GovernorateInfo;
  onSelectGov: (govId: string) => void;
  forecast: DailyClimatePoint[];
  onTriggerElsoSizing: (govId: string, application: ElsoApplicationType) => void;
  embedded?: boolean;
}

export const RegionalProfileSection: React.FC<RegionalProfileSectionProps> = ({
  lang,
  selectedGov,
  onSelectGov,
  forecast,
  onTriggerElsoSizing,
  embedded = false,
}) => {
  const isAr = lang === 'ar';
  const activeRegion = useMemo(
    () => getRegionForGovernorate(selectedGov.id),
    [selectedGov.id]
  );

  const [simState, setSimState] = useState<SavedSensorSim>(loadSavedSensorSim);

  useEffect(() => {
    try {
      localStorage.setItem(SIM_STORAGE_KEY, JSON.stringify(simState));
    } catch {
      // Ignore storage write errors
    }
  }, [simState]);

  const parsedSoilMoisture = useMemo(() => {
    if (simState.soilMoistureInput.trim() === '') return null;
    const n = Number(simState.soilMoistureInput);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null;
  }, [simState.soilMoistureInput]);

  const parsedSoilEc = useMemo(() => {
    if (simState.soilEcInput.trim() === '') return null;
    const n = Number(simState.soilEcInput);
    return Number.isFinite(n) ? Math.max(0, Math.min(25, n)) : null;
  }, [simState.soilEcInput]);

  const parsedEcThreshold = useMemo(() => {
    const n = Number(simState.ecThresholdInput);
    return Number.isFinite(n) && n > 0 ? Math.max(0.5, Math.min(20, n)) : 6.0;
  }, [simState.ecThresholdInput]);

  // Climate metrics from 7-day forecast (with governorate base fallbacks)
  const climateSnapshot = useMemo(() => {
    const today = forecast[0];
    const maxHumidity7d =
      forecast.length > 0
        ? Math.round(Math.max(...forecast.map((d) => d.humidity)))
        : selectedGov.baseHumidity;
    const todayHumidity = today ? Math.round(today.humidity) : selectedGov.baseHumidity;
    const minTemp7d =
      forecast.length > 0
        ? Number(Math.min(...forecast.map((d) => d.tempMin)).toFixed(1))
        : 8.5;
    const todayMinTemp = today ? Number(today.tempMin.toFixed(1)) : 8.5;
    const todayMaxTemp = today ? Number(today.tempMax.toFixed(1)) : 20.0;
    const totalRain7d =
      forecast.length > 0
        ? Number(forecast.reduce((sum, d) => sum + d.rainMm, 0).toFixed(1))
        : selectedGov.baseRainMm;
    const totalEt07d =
      forecast.length > 0
        ? Number(forecast.reduce((sum, d) => sum + d.et0Mm, 0).toFixed(1))
        : 22.0;
    const waterDeficit7d = Number((totalEt07d - totalRain7d).toFixed(1));
    const avgSolarKwh =
      forecast.length > 0
        ? Number(
            (forecast.reduce((sum, d) => sum + d.solarKwh, 0) / forecast.length).toFixed(2)
          )
        : selectedGov.baseSolarKwh;
    const maxWind7d =
      forecast.length > 0
        ? Math.round(Math.max(...forecast.map((d) => d.windKmh)))
        : 18;
    const todayWind = today ? Math.round(today.windKmh) : 14;

    return {
      todayHumidity,
      maxHumidity7d,
      todayMinTemp,
      minTemp7d,
      todayMaxTemp,
      totalRain7d,
      totalEt07d,
      waterDeficit7d,
      avgSolarKwh,
      todayWind,
      maxWind7d,
    };
  }, [forecast, selectedGov]);

  const rainWaterBalance = useMemo(
    () => evaluateRainWaterBalance(climateSnapshot.totalRain7d, climateSnapshot.totalEt07d),
    [climateSnapshot.totalRain7d, climateSnapshot.totalEt07d]
  );

  // Region-specific Smart Decisions
  const smartDecision = useMemo(() => {
    const soilTextAr =
      parsedSoilMoisture !== null
        ? `قراءة رطوبة التربة المدخلة ${parsedSoilMoisture}%`
        : 'دون قراءة تربة مدخلة بعد (يُعتمد التوازن المناخي)';
    const soilTextEn =
      parsedSoilMoisture !== null
        ? `Entered soil moisture ${parsedSoilMoisture}%`
        : 'No soil moisture entered yet (using climate balance)';

    if (activeRegion.id === 'coastal') {
      const highHumidityAlert = climateSnapshot.maxHumidity7d > 80 || climateSnapshot.todayHumidity > 80;
      const nightHeatingAlert = climateSnapshot.minTemp7d <= 4.0;
      const lowSoilNeed = parsedSoilMoisture !== null && parsedSoilMoisture < 35;

      let level: 'alert' | 'warning' | 'normal' = 'normal';
      if (nightHeatingAlert && climateSnapshot.minTemp7d <= 2.0) {
        level = 'alert';
      } else if (highHumidityAlert || nightHeatingAlert || lowSoilNeed) {
        level = 'warning';
      }

      const actionsAr: string[] = [];
      const actionsEn: string[] = [];

      if (highHumidityAlert) {
        actionsAr.push(
          `تنبيه التهوية الفوري: الرطوبة الجوية تصل إلى ${climateSnapshot.maxHumidity7d}% (> 80%)؛ افتح فتحات التهوية الجانبية والعلوية للبيوت المحمية صباحاً مع متابعة الرياح (${climateSnapshot.todayWind} كم/س) لمنع اللفحة والبياض.`
        );
        actionsEn.push(
          `Ventilation Alert: Air humidity reaches ${climateSnapshot.maxHumidity7d}% (> 80%). Open greenhouse side/roof vents in the morning while watching wind (${climateSnapshot.todayWind} km/h) to prevent fungal blight.`
        );
      } else {
        actionsAr.push(
          `رطوبة الهواء ضمن النطاق الساحلي المعتدل (${climateSnapshot.todayHumidity}% حالياً وذروة ${climateSnapshot.maxHumidity7d}%). حافظ على التهوية المنتظمة ظهراً.`
        );
        actionsEn.push(
          `Air humidity is within moderate coastal range (${climateSnapshot.todayHumidity}% now, ${climateSnapshot.maxHumidity7d}% 7-day peak). Maintain routine midday ventilation.`
        );
      }

      if (nightHeatingAlert) {
        actionsAr.push(
          `تنبيه التدفئة عبر ELSO: الحرارة الصغرى تنخفض إلى ${climateSnapshot.minTemp7d}°C (نحو 2–4°C)؛ شغّل منظومة تدفئة البيوت المحمية عبر حاسبة ELSO قبل الفجر.`
        );
        actionsEn.push(
          `ELSO Heating Trigger: Night minimum drops to ${climateSnapshot.minTemp7d}°C (2–4°C band). Activate off-grid greenhouse heating sized via ELSO before dawn.`
        );
      } else {
        actionsAr.push(
          `أدنى حرارة صغرى متوقعة ${climateSnapshot.minTemp7d}°C (فوق عتبة 2–4°C)؛ وضع التدفئة في حالة استعداد.`
        );
        actionsEn.push(
          `7-day minimum stays at ${climateSnapshot.minTemp7d}°C (above 2–4°C heating trigger); keep ELSO heating on standby.`
        );
      }

      if (parsedSoilMoisture !== null) {
        actionsAr.push(
          parsedSoilMoisture < 35
            ? `رطوبة التربة (${parsedSoilMoisture}%) منخفضة: يُنصح بريّة خفيفة صباحاً قبل ارتفاع الرطوبة المسائية.`
            : parsedSoilMoisture > 75
              ? `رطوبة التربة (${parsedSoilMoisture}%) مشبعة: أوقف الري مؤقتاً لتفادي اختناق الجذور مع ارتفاع الرطوبة.`
              : `رطوبة التربة (${parsedSoilMoisture}%) متوازنة للبيوت المحمية والحمضيات.`
        );
        actionsEn.push(
          parsedSoilMoisture < 35
            ? `Soil moisture (${parsedSoilMoisture}%) is low: schedule a light morning irrigation before evening humidity rises.`
            : parsedSoilMoisture > 75
              ? `Soil moisture (${parsedSoilMoisture}%) is saturated: pause irrigation to prevent root hypoxia.`
              : `Soil moisture (${parsedSoilMoisture}%) is balanced for coastal greenhouses and citrus.`
        );
      }

      return {
        level,
        headlineAr: nightHeatingAlert
          ? 'تفعيل التدفئة عبر ELSO + مراقبة التهوية الساحلية'
          : highHumidityAlert
            ? 'تنبيه التهوية الوقائية (رطوبة > 80%)'
            : 'استقرار مناخي ساحلي · متابعة دورية',
        headlineEn: nightHeatingAlert
          ? 'ELSO Night Heating + Coastal Ventilation Watch'
          : highHumidityAlert
            ? 'Preventive Ventilation Alert (Humidity > 80%)'
            : 'Stable Coastal Climate · Routine Monitoring',
        actionsAr,
        actionsEn,
        elsoApp: 'greenhouse_heating' as ElsoApplicationType,
        elsoCtaAr: 'تشغيل وحساب تدفئة ELSO الساحلية',
        elsoCtaEn: 'Size Coastal Heating in ELSO',
        badgeSummaryAr: `${soilTextAr} · ذروة رطوبة ${climateSnapshot.maxHumidity7d}% · صغرى ${climateSnapshot.minTemp7d}°C`,
        badgeSummaryEn: `${soilTextEn} · Peak RH ${climateSnapshot.maxHumidity7d}% · Min ${climateSnapshot.minTemp7d}°C`,
      };
    }

    if (activeRegion.id === 'jazira') {
      const ecExceeded = parsedSoilEc !== null && parsedSoilEc > parsedEcThreshold;
      const ecNearThreshold =
        parsedSoilEc !== null && !ecExceeded && parsedSoilEc >= parsedEcThreshold * 0.85;
      const drySoil = parsedSoilMoisture !== null && parsedSoilMoisture < 35;

      const level: 'alert' | 'warning' | 'normal' = ecExceeded
        ? 'alert'
        : ecNearThreshold || drySoil || climateSnapshot.waterDeficit7d > 18
          ? 'warning'
          : 'normal';

      const actionsAr: string[] = [
        `جدولة الري الشمسي: ذروة الإشعاع في ${selectedGov.nameAr} (${climateSnapshot.avgSolarKwh} kWh/m²/يوم) تتركز بين 09:30 و15:00 لتشغيل المضخات الشمسية، مع تفضيل الضخ إلى خزان وتنفيذه مساءً لتقليل التبخر.`,
      ];
      const actionsEn: string[] = [
        `Solar Irrigation Schedule: Peak irradiance in ${selectedGov.nameEn} (${climateSnapshot.avgSolarKwh} kWh/m²/day) runs 09:30–15:00 for solar pumping; buffer to reservoir for late-afternoon drip/furrow delivery.`,
      ];

      if (ecExceeded && parsedSoilEc !== null) {
        const excessRatio = Number((parsedSoilEc - parsedEcThreshold).toFixed(2));
        actionsAr.push(
          `تنبيه غسيل التربة (Leaching): ملوحة التربة (${parsedSoilEc} dS/m) تتجاوز عتبة المحصول (${parsedEcThreshold} dS/m) بمقدار +${excessRatio} dS/m. نفّذ دفعة غسيل محسوبة فقط بعد التأكد من فاعلية المصارف الحقلية وتجنّب الغمر العشوائي نظراً لشح المياه والعجز المائي (${climateSnapshot.waterDeficit7d} مم).`
        );
        actionsEn.push(
          `Soil Leaching Alert: Measured EC (${parsedSoilEc} dS/m) exceeds crop threshold (${parsedEcThreshold} dS/m) by +${excessRatio} dS/m. Apply controlled leaching fraction ONLY with verified field drainage to prevent waterlogging under water scarcity (7d deficit ${climateSnapshot.waterDeficit7d} mm).`
        );
      } else if (parsedSoilEc !== null) {
        actionsAr.push(
          `ملوحة التربة (${parsedSoilEc} dS/m) ضمن حد المحصول (${parsedEcThreshold} dS/m)${
            ecNearThreshold
              ? ' — قريبة من الحد الحرج: حافظ على رطوبة منطقة الجذور لتجنب تركّز الأملاح.'
              : ' — لا يلزم غسيل إضافي حالياً توفيراً للمياه.'
          }`
        );
        actionsEn.push(
          `Soil EC (${parsedSoilEc} dS/m) is within crop tolerance (${parsedEcThreshold} dS/m)${
            ecNearThreshold
              ? ' — approaching threshold: keep root-zone moisture steady to prevent salt concentration.'
              : ' — no extra leaching water needed now, conserving scarce water.'
          }`
        );
      } else {
        actionsAr.push(
          `أدخل قراءة ملوحة التربة EC (dS/m) أو قراءة رطوبة التربة (%) في صندوق المحاكاة لتقييم الحاجة لريّة الغسيل (Leaching) بما يتوافق مع الصرف وشح المياه.`
        );
        actionsEn.push(
          `Enter Soil EC (dS/m) or Soil Moisture (%) in the simulator box to evaluate leaching requirement while respecting drainage and water scarcity.`
        );
      }

      if (parsedSoilMoisture !== null) {
        actionsAr.push(
          drySoil
            ? `رطوبة التربة (${parsedSoilMoisture}%) منخفضة وتضاعف الإجهاد الملحي: قدّم موعد الرية الشمسية في أقرب نافذة إشعاع.`
            : `رطوبة التربة (${parsedSoilMoisture}%) تساعد على تخفيف الضغط الأسموزي حول الجذور.`
        );
        actionsEn.push(
          drySoil
            ? `Low soil moisture (${parsedSoilMoisture}%) amplifies salt stress: prioritize the next solar pumping window.`
            : `Current soil moisture (${parsedSoilMoisture}%) helps buffer osmotic stress around roots.`
        );
      }

      return {
        level,
        headlineAr: ecExceeded
          ? `تنبيه غسيل التربة (Leaching) · EC = ${parsedSoilEc} > ${parsedEcThreshold} dS/m`
          : 'جدولة الري الشمسي في ذروة الإشعاع ومراقبة الملوحة',
        headlineEn: ecExceeded
          ? `Soil Leaching Alert · EC ${parsedSoilEc} > ${parsedEcThreshold} dS/m`
          : 'Peak Solar Irrigation Scheduling & Salinity Watch',
        actionsAr,
        actionsEn,
        elsoApp: 'solar_pumping' as ElsoApplicationType,
        elsoCtaAr: 'تحجيم مضخة الري الشمسية عبر ELSO',
        elsoCtaEn: 'Size Solar Pumping in ELSO',
        badgeSummaryAr: `${soilTextAr} · EC: ${parsedSoilEc !== null ? `${parsedSoilEc} dS/m` : '—'} (عتبة ${parsedEcThreshold})`,
        badgeSummaryEn: `${soilTextEn} · EC: ${parsedSoilEc !== null ? `${parsedSoilEc} dS/m` : '—'} (limit ${parsedEcThreshold})`,
      };
    }

    if (activeRegion.id === 'central_north') {
      const springFrostRisk = climateSnapshot.minTemp7d <= 2.5;
      const springFrostCaution = !springFrostRisk && climateSnapshot.minTemp7d <= 4.5;
      const needsSupplemental =
        (parsedSoilMoisture !== null && parsedSoilMoisture < 40) ||
        rainWaterBalance.tier !== 'full';

      const level: 'alert' | 'warning' | 'normal' = springFrostRisk
        ? 'alert'
        : springFrostCaution || rainWaterBalance.tier === 'insufficient' || (parsedSoilMoisture !== null && parsedSoilMoisture < 40)
          ? 'warning'
          : 'normal';

      const actionsAr: string[] = [];
      const actionsEn: string[] = [];

      if (springFrostRisk) {
        actionsAr.push(
          `تنبيه حماية الإزهار من الصقيع الربيعي: أدنى صغرى متوقعة ${climateSnapshot.minTemp7d}°C؛ نفّذ رياً وقائياً خفيفاً قبل الغروب وشغّل الرذاذ أو أغطية الشتلات لحماية أزهار الزيتون واللوزيات.`
        );
        actionsEn.push(
          `Spring Bloom Frost Alert: 7-day min reaches ${climateSnapshot.minTemp7d}°C. Run pre-sunset protective soil wetting or covers to shield olive and stone-fruit blossoms.`
        );
      } else if (springFrostCaution) {
        actionsAr.push(
          `استعداد احترازي للإزهار: الصغرى الليلية تهبط نحو ${climateSnapshot.minTemp7d}°C؛ راقب المنخفضات الزراعية وتجنب تعطيش التربة ليلاً.`
        );
        actionsEn.push(
          `Bloom Frost Watch: Night minimum dips to ${climateSnapshot.minTemp7d}°C; monitor low-lying pockets and avoid dry soil overnight.`
        );
      } else {
        actionsAr.push(
          `نطاق آمن للإزهار خلال 7 أيام (أدنى صغرى ${climateSnapshot.minTemp7d}°C)؛ لا يوجد خطر صقيع ربعي حرج حالياً.`
        );
        actionsEn.push(
          `Bloom temperatures remain safe over 7 days (min ${climateSnapshot.minTemp7d}°C) with no critical spring frost risk.`
        );
      }

      actionsAr.push(
        `توازن المطر والعجز المائي (${rainWaterBalance.coveragePct}%): ${rainWaterBalance.statusAr}${
          parsedSoilMoisture !== null ? ` · رطوبة التربة ${parsedSoilMoisture}%` : ''
        }.`
      );
      actionsEn.push(
        `Rain & Water Deficit Balance (${rainWaterBalance.coveragePct}%): ${rainWaterBalance.statusEn}${
          parsedSoilMoisture !== null ? ` · Soil moisture ${parsedSoilMoisture}%` : ''
        }.`
      );

      return {
        level,
        headlineAr: springFrostRisk
          ? 'حماية الإزهار من الصقيع الربيعي + تخطيط الري التكميلي'
          : needsSupplemental
            ? 'جدولة الري التكميلي بناءً على المطر ورطوبة التربة'
            : 'توازن مطري وحراري مستقر لحماية الإزهار',
        headlineEn: springFrostRisk
          ? 'Spring Bloom Frost Protection + Supplemental Irrigation'
          : needsSupplemental
            ? 'Supplemental Irrigation Scheduling Recommended'
            : 'Balanced Rain & Thermal Window for Bloom',
        actionsAr,
        actionsEn,
        elsoApp: (springFrostRisk ? 'greenhouse_heating' : 'solar_pumping') as ElsoApplicationType,
        elsoCtaAr: 'ربط التحجيم الشمسي عبر حاسبة ELSO',
        elsoCtaEn: 'Open Sizing in ELSO Engine',
        badgeSummaryAr: `${soilTextAr} · مطر 7 أيام ${climateSnapshot.totalRain7d} مم · صغرى ${climateSnapshot.minTemp7d}°C`,
        badgeSummaryEn: `${soilTextEn} · 7d Rain ${climateSnapshot.totalRain7d} mm · Min ${climateSnapshot.minTemp7d}°C`,
      };
    }

    // 4. Southern Region (Damascus, Rif Dimashq, Daraa, As-Suwayda, Quneitra)
    const highSolarEvap = climateSnapshot.avgSolarKwh >= 5.5 || climateSnapshot.waterDeficit7d > 14;
    const lowDripMoisture = parsedSoilMoisture !== null && parsedSoilMoisture < 42;
    const frostNight = climateSnapshot.minTemp7d <= 2.5;
    const level: 'alert' | 'warning' | 'normal' = frostNight
      ? 'alert'
      : highSolarEvap || lowDripMoisture
        ? 'warning'
        : 'normal';

    const dripWindowAr =
      climateSnapshot.avgSolarKwh >= 5.5
        ? 'قبل 08:30 صباحاً أو بعد 17:30 مساءً'
        : 'في ساعات الصباح الباكر';
    const dripWindowEn =
      climateSnapshot.avgSolarKwh >= 5.5
        ? 'before 08:30 AM or after 05:30 PM'
        : 'in early morning hours';

    const actionsAr: string[] = [
      `ترشيد الري بالتنقيط: بمتوسط إشعاع شمسي ${climateSnapshot.avgSolarKwh} kWh/m² وعجز مائي ${climateSnapshot.waterDeficit7d} مم، نفّذ نبضات تنقيط قصيرة (${dripWindowAr}) لخفض الفاقد بالتبخر بنسبة تصل إلى 28%.`,
      parsedSoilMoisture !== null
        ? parsedSoilMoisture < 42
          ? `رطوبة التربة (${parsedSoilMoisture}%) تستدعي تشغيل دورة تنقيط فورية وتغطية التربة (Mulching) للحفاظ على الرطوبة.`
          : parsedSoilMoisture > 72
            ? `رطوبة التربة (${parsedSoilMoisture}%) كافية: خفّض زمن نبضة التنقيط بنسبة 30% لمنع الرشح العميق.`
            : `رطوبة التربة (${parsedSoilMoisture}%) ضمن المدى المثالي للري بالتنقيط.`
        : `يمكنك إدخال رطوبة التربة (%) لضبط زمن نبضة التنقيط بدقة، أو ربط مضخات التنقيط والتبريد مباشرة بحاسبة ELSO.`,
    ];
    const actionsEn: string[] = [
      `Precision Drip Rationalization: With ${climateSnapshot.avgSolarKwh} kWh/m² solar irradiance and ${climateSnapshot.waterDeficit7d} mm water deficit, pulse drip irrigation ${dripWindowEn} to cut evaporation loss up to 28%.`,
      parsedSoilMoisture !== null
        ? parsedSoilMoisture < 42
          ? `Soil moisture (${parsedSoilMoisture}%) requires an immediate drip pulse plus organic mulching to retain moisture.`
          : parsedSoilMoisture > 72
            ? `Soil moisture (${parsedSoilMoisture}%) is ample: trim drip pulse duration by 30% to prevent deep percolation.`
            : `Soil moisture (${parsedSoilMoisture}%) is right in the optimal drip irrigation band.`
        : `Enter soil moisture (%) to fine-tune drip pulse duration, or link drip pumping & storage directly to the ELSO Sizing Engine.`,
    ];

    if (frostNight) {
      actionsAr.push(
        `تنبيه صقيع ليلي (${climateSnapshot.minTemp7d}°C): قدّم رية تنقيط خفيفة عصراً وغطِّ الشتلات الحساسة.`
      );
      actionsEn.push(
        `Night Frost Alert (${climateSnapshot.minTemp7d}°C): Run a light late-afternoon drip pulse and cover sensitive seedlings.`
      );
    }

    return {
      level,
      headlineAr: 'ترشيد الري بالتنقيط + ربط التحجيم الشمسي مباشرة بـ ELSO',
      headlineEn: 'Precision Drip Irrigation + Direct ELSO Solar Sizing Link',
      actionsAr,
      actionsEn,
      elsoApp: 'solar_pumping' as ElsoApplicationType,
      elsoCtaAr: 'ربط التحجيم مباشرة بحاسبة ELSO',
      elsoCtaEn: 'Link Sizing Directly to ELSO',
      badgeSummaryAr: `${soilTextAr} · إشعاع ${climateSnapshot.avgSolarKwh} kWh/m² · عجز ${climateSnapshot.waterDeficit7d} مم`,
      badgeSummaryEn: `${soilTextEn} · Solar ${climateSnapshot.avgSolarKwh} kWh/m² · Deficit ${climateSnapshot.waterDeficit7d} mm`,
    };
  }, [activeRegion.id, climateSnapshot, parsedEcThreshold, parsedSoilEc, parsedSoilMoisture, rainWaterBalance, selectedGov.nameAr, selectedGov.nameEn]);

  const statusBarStyles =
    smartDecision.level === 'alert'
      ? 'bg-red-50 border-red-200 text-red-900'
      : smartDecision.level === 'warning'
        ? 'bg-amber-50 border-amber-200 text-amber-900'
        : 'bg-emerald-50 border-emerald-200 text-emerald-900';

  const statusIcon =
    smartDecision.level === 'alert' ? (
      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
    ) : smartDecision.level === 'warning' ? (
      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
    ) : (
      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
    );

  return (
    <section
      id="regional-profile-section"
      className={
        embedded
          ? 'bg-white border border-[#052E1C]/12 rounded-2xl p-5 sm:p-6 shadow-xs'
          : 'py-10 lg:py-14 bg-white border-t border-[#052E1C]/10'
      }
    >
      <div
        className={
          embedded
            ? 'space-y-5'
            : 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8'
        }
      >
        {/* Unified Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-bold text-emerald-700 mb-1 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              <span>
                {isAr
                  ? 'الربط الجغرافي المناخي للأقاليم الزراعية الأربعة (14 محافظة)'
                  : 'Agro-Climatic Mapping Across 4 Syrian Regions (14 Governorates)'}
              </span>
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#052E1C] text-balance">
              {isAr
                ? 'ملف الإقليم والمؤشرات الذكية'
                : 'Regional Profile & Smart Indicators'}
            </h2>
          </div>

          <div className="text-xs text-[#052E1C]/75 font-semibold">
            {isAr
              ? `المحافظة النشطة: ${selectedGov.nameAr} ← ${activeRegion.nameAr}`
              : `Active Governorate: ${selectedGov.nameEn} → ${activeRegion.nameEn}`}
          </div>
        </div>

        {/* 4-Region Switcher Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          {SYRIA_FOUR_REGIONS.map((region) => {
            const isActive = region.id === activeRegion.id;
            const govsInRegion = region.govIds.map((id) => getGovernorateById(id));
            return (
              <div
                key={region.id}
                onClick={() => {
                  if (!region.govIds.includes(selectedGov.id)) {
                    onSelectGov(region.govIds[0]);
                  }
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !region.govIds.includes(selectedGov.id)) {
                    e.preventDefault();
                    onSelectGov(region.govIds[0]);
                  }
                }}
                className={`rounded-2xl border p-4 transition-all cursor-pointer text-start ${
                  isActive
                    ? 'deep-forest-surface text-white border-emerald-500 shadow-sm'
                    : 'bg-[#FBF9F5] text-[#052E1C] border-[#052E1C]/10 hover:border-emerald-600/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-sm font-extrabold">
                    {isAr ? region.nameAr : region.nameEn}
                  </span>
                  <span
                    className={`text-[11px] font-mono-tabular px-2 py-0.5 rounded-md ${
                      isActive ? 'bg-white/15 text-emerald-200' : 'bg-[#052E1C]/5 text-[#052E1C]/70'
                    }`}
                  >
                    {region.govIds.length} {isAr ? 'محافظات' : 'govs'}
                  </span>
                </div>
                <p
                  className={`text-[11px] leading-snug mb-3 ${
                    isActive ? 'text-emerald-100/85' : 'text-[#052E1C]/70'
                  }`}
                >
                  {isAr ? region.primaryIndicatorAr : region.primaryIndicatorEn}
                </p>
                <div className="flex flex-wrap gap-1">
                  {govsInRegion.map((g) => {
                    const isGovSelected = g.id === selectedGov.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectGov(g.id);
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                          isGovSelected
                            ? 'bg-emerald-400 text-[#052E1C]'
                            : isActive
                              ? 'bg-white/10 text-white hover:bg-white/20'
                              : 'bg-white border border-[#052E1C]/15 text-[#052E1C]/80 hover:border-emerald-600'
                        }`}
                      >
                        {isAr ? g.nameAr : g.nameEn}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Main Split Card: Sensors & IoT Simulation (5 cols) + Smart Decision & Metrics (7 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT PANEL: Primary Indicator, Suggested Sensors & Manual IoT Simulation Inputs */}
          <div className="lg:col-span-5 bg-[#FBF9F5] border border-[#052E1C]/10 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#052E1C]/10">
              <div>
                <span className="text-[11px] font-bold text-emerald-700">
                  {isAr ? activeRegion.nameAr : activeRegion.nameEn} ·{' '}
                  {isAr ? selectedGov.nameAr : selectedGov.nameEn}
                </span>
                <h3 className="text-base sm:text-lg font-extrabold text-[#052E1C]">
                  {isAr
                    ? 'المؤشر الأساسي والحساسات المقترحة'
                    : 'Primary Indicator & Suggested Sensors'}
                </h3>
              </div>
              <Gauge className="w-5 h-5 text-emerald-700 shrink-0" />
            </div>

            {/* Primary Indicator Highlight */}
            <div className="p-4 rounded-xl bg-white border border-emerald-600/25">
              <div className="text-[11px] font-bold text-emerald-700 mb-1">
                {isAr ? 'المؤشر الأساسي المعتمد للإقليم' : 'Active Regional Primary Indicator'}
              </div>
              <div className="text-sm sm:text-base font-extrabold text-[#052E1C]">
                {isAr ? activeRegion.primaryIndicatorAr : activeRegion.primaryIndicatorEn}
              </div>
              <p className="mt-1.5 text-xs text-[#052E1C]/75 leading-relaxed">
                {isAr ? activeRegion.summaryAr : activeRegion.summaryEn}
              </p>
            </div>

            {/* Suggested Sensors List */}
            <div>
              <div className="text-xs font-bold text-[#052E1C] mb-2 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-emerald-700" />
                <span>
                  {isAr ? 'حزمة الحساسات المقترحة للمحافظة' : 'Recommended Field Sensor Stack'}
                </span>
              </div>
              <ul className="space-y-2">
                {(isAr ? activeRegion.sensorsAr : activeRegion.sensorsEn).map((sensor, idx) => (
                  <li
                    key={idx}
                    className="p-2.5 rounded-xl bg-white border border-[#052E1C]/10 text-xs font-semibold text-[#052E1C]/85 flex items-center gap-2"
                  >
                    <span className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-mono-tabular font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span>{sensor}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Optional Manual / IoT Pre-Link Simulation Inputs */}
            <div className="pt-4 border-t border-[#052E1C]/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 text-[11px] font-extrabold">
                  <Activity className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>
                    {isAr
                      ? 'إدخال يدوي / محاكاة قبل ربط حساسات IoT'
                      : 'Manual Input / Simulation prior to IoT Sensor Link'}
                  </span>
                </span>
                {(simState.soilMoistureInput !== '' || simState.soilEcInput !== '') && (
                  <button
                    type="button"
                    onClick={() =>
                      setSimState((prev) => ({
                        ...prev,
                        soilMoistureInput: '',
                        soilEcInput: '',
                      }))
                    }
                    className="text-[11px] font-bold text-[#052E1C]/65 hover:text-[#052E1C] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isAr ? 'مسح القراءات' : 'Clear'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="region-soil-moisture"
                    className="block text-xs font-bold text-[#052E1C] mb-1"
                  >
                    {isAr ? 'رطوبة التربة (%)' : 'Soil Moisture (%)'}
                  </label>
                  <input
                    id="region-soil-moisture"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={simState.soilMoistureInput}
                    onChange={(e) =>
                      setSimState((prev) => ({ ...prev, soilMoistureInput: e.target.value }))
                    }
                    placeholder={isAr ? 'اختياري (مثال: 38)' : 'Optional (e.g. 38)'}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm font-mono-tabular text-[#052E1C]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="region-soil-ec"
                    className="block text-xs font-bold text-[#052E1C] mb-1"
                  >
                    {isAr ? 'ملوحة التربة EC (dS/m)' : 'Soil Salinity EC (dS/m)'}
                  </label>
                  <input
                    id="region-soil-ec"
                    type="number"
                    min={0}
                    max={25}
                    step={0.1}
                    value={simState.soilEcInput}
                    onChange={(e) =>
                      setSimState((prev) => ({ ...prev, soilEcInput: e.target.value }))
                    }
                    placeholder={isAr ? 'اختياري (مثال: 6.8)' : 'Optional (e.g. 6.8)'}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm font-mono-tabular text-[#052E1C]"
                  />
                </div>
              </div>

              {/* Crop Salinity Threshold Selector (always visible, highlighted for Jazira / any EC test) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label
                    htmlFor="region-ec-crop"
                    className="block text-[11px] font-bold text-[#052E1C]/75 mb-1"
                  >
                    {isAr ? 'محصول مرجع عتبة الملوحة EC' : 'Crop EC Threshold Preset'}
                  </label>
                  <select
                    id="region-ec-crop"
                    value={simState.selectedEcCropId}
                    onChange={(e) => {
                      const preset = JAZIRA_EC_PRESETS.find((p) => p.id === e.target.value);
                      setSimState((prev) => ({
                        ...prev,
                        selectedEcCropId: e.target.value,
                        ecThresholdInput: preset
                          ? String(preset.thresholdDsM)
                          : prev.ecThresholdInput,
                      }));
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#052E1C]/20 bg-white text-xs font-bold text-[#052E1C]"
                  >
                    {JAZIRA_EC_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {isAr ? p.nameAr : p.nameEn} ({p.thresholdDsM} dS/m)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="region-ec-threshold"
                    className="block text-[11px] font-bold text-[#052E1C]/75 mb-1"
                  >
                    {isAr ? 'عتبة EC للمحصول (dS/m)' : 'Crop EC Threshold (dS/m)'}
                  </label>
                  <input
                    id="region-ec-threshold"
                    type="number"
                    min={0.5}
                    max={20}
                    step={0.1}
                    value={simState.ecThresholdInput}
                    onChange={(e) =>
                      setSimState((prev) => ({ ...prev, ecThresholdInput: e.target.value }))
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#052E1C]/20 bg-white text-xs font-mono-tabular font-bold text-[#052E1C]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: Colored Smart Decision Card + Grid-Cols-2 Telemetry + Direct ELSO Integration */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-white border border-[#052E1C]/10 rounded-2xl p-5 sm:p-6 space-y-5">
              {/* Unified Card Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#052E1C]/10">
                <div>
                  <span className="text-xs font-bold text-emerald-700">
                    {isAr
                      ? `القرار الذكي التلقائي · ${selectedGov.nameAr}`
                      : `Automated Smart Decision · ${selectedGov.nameEn}`}
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold text-[#052E1C]">
                    {isAr ? smartDecision.headlineAr : smartDecision.headlineEn}
                  </h3>
                </div>
                <span className="text-[11px] font-mono-tabular px-2.5 py-1 rounded-lg bg-[#FBF9F5] border border-[#052E1C]/15 text-[#052E1C]/75">
                  {isAr ? smartDecision.badgeSummaryAr : smartDecision.badgeSummaryEn}
                </span>
              </div>

              {/* Colored Status Bar */}
              <div
                className={`rounded-xl border p-4 flex items-start gap-3 ${statusBarStyles}`}
              >
                <div className="mt-0.5">{statusIcon}</div>
                <div className="space-y-2 text-xs sm:text-sm leading-relaxed font-semibold">
                  {(isAr ? smartDecision.actionsAr : smartDecision.actionsEn).map((line, idx) => (
                    <p key={idx}>{line}</p>
                  ))}
                </div>
              </div>

              {/* Grid-Cols-2 Key Regional Readings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#052E1C]/70">
                    <span className="flex items-center gap-1.5">
                      {activeRegion.id === 'coastal' ? (
                        <Droplets className="w-4 h-4 text-teal-700" />
                      ) : activeRegion.id === 'jazira' ? (
                        <Waves className="w-4 h-4 text-amber-700" />
                      ) : activeRegion.id === 'central_north' ? (
                        <CloudRain className="w-4 h-4 text-emerald-700" />
                      ) : (
                        <Sun className="w-4 h-4 text-amber-600" />
                      )}
                      <span>
                        {activeRegion.id === 'coastal'
                          ? isAr
                            ? 'الرطوبة الجوية والرياح'
                            : 'Air Humidity & Wind'
                          : activeRegion.id === 'jazira'
                            ? isAr
                              ? 'حالة الملوحة EC ورطوبة التربة'
                              : 'Salinity EC & Soil Moisture'
                            : activeRegion.id === 'central_north'
                              ? isAr
                                ? 'توازن المطر والعجز المائي (7 أيام)'
                                : '7d Rain & Water Deficit Balance'
                              : isAr
                                ? 'الإشعاع الشمسي والعجز المائي'
                                : 'Solar Irradiance & Deficit'}
                      </span>
                    </span>
                    {activeRegion.id === 'central_north' && (
                      <span
                        className={`text-[11px] font-mono-tabular font-extrabold px-2 py-0.5 rounded-md ${
                          rainWaterBalance.tier === 'full'
                            ? 'bg-emerald-100 text-emerald-800'
                            : rainWaterBalance.tier === 'partial'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {rainWaterBalance.coveragePct}%
                      </span>
                    )}
                  </div>
                  <div className="text-xl font-extrabold text-[#052E1C] font-mono-tabular">
                    {activeRegion.id === 'coastal'
                      ? `${climateSnapshot.todayHumidity}% · ${climateSnapshot.todayWind} km/h`
                      : activeRegion.id === 'jazira'
                        ? `${parsedSoilEc !== null ? `${parsedSoilEc} dS/m` : '-- dS/m'} · ${
                            parsedSoilMoisture !== null ? `${parsedSoilMoisture}%` : '--%'
                          }`
                        : activeRegion.id === 'central_north'
                          ? `${climateSnapshot.totalRain7d} mm / ${climateSnapshot.totalEt07d} mm`
                          : `${climateSnapshot.avgSolarKwh} kWh/m² · ${climateSnapshot.waterDeficit7d} mm`}
                  </div>
                  {activeRegion.id === 'central_north' ? (
                    <div className="space-y-1.5">
                      <p
                        className={`text-xs font-extrabold leading-snug ${
                          rainWaterBalance.tier === 'full'
                            ? 'text-emerald-800'
                            : rainWaterBalance.tier === 'partial'
                              ? 'text-amber-800'
                              : 'text-red-800'
                        }`}
                      >
                        {isAr ? rainWaterBalance.statusAr : rainWaterBalance.statusEn}
                      </p>
                      <p className="text-[11px] text-[#052E1C]/65 font-mono-tabular">
                        {isAr
                          ? `مطر 7 أيام: ${climateSnapshot.totalRain7d} مم · التبخر ET₀: ${climateSnapshot.totalEt07d} مم`
                          : `7d Rain: ${climateSnapshot.totalRain7d} mm · ET₀: ${climateSnapshot.totalEt07d} mm`}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#052E1C]/65">
                      {activeRegion.id === 'coastal'
                        ? isAr
                          ? `ذروة الرطوبة 7 أيام: ${climateSnapshot.maxHumidity7d}% (تنبيه التهوية > 80%)`
                          : `7-day RH peak: ${climateSnapshot.maxHumidity7d}% (>80% ventilation trigger)`
                        : activeRegion.id === 'jazira'
                          ? isAr
                            ? `عتبة المحصول المحددة: ${parsedEcThreshold} dS/m`
                            : `Selected crop tolerance: ${parsedEcThreshold} dS/m`
                          : isAr
                            ? `أفضل نافذة للتنقيط: صباحاً مبكراً أو بعد الغروب`
                            : `Best drip window: early morning or after sunset`}
                    </p>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#052E1C]/70">
                    <span className="flex items-center gap-1.5">
                      {activeRegion.id === 'coastal' ? (
                        <Flame className="w-4 h-4 text-orange-600" />
                      ) : activeRegion.id === 'central_north' ? (
                        <Snowflake className="w-4 h-4 text-sky-700" />
                      ) : (
                        <Sprout className="w-4 h-4 text-emerald-700" />
                      )}
                      <span>
                        {isAr ? 'النطاق الحراري ورطوبة التربة' : 'Thermal Range & Soil Probe'}
                      </span>
                    </span>
                  </div>
                  <div className="text-xl font-extrabold text-[#052E1C] font-mono-tabular">
                    {climateSnapshot.minTemp7d}°C / {climateSnapshot.todayMaxTemp}°C
                  </div>
                  <p className="text-[11px] text-[#052E1C]/65">
                    {isAr
                      ? `رطوبة التربة المدخلة: ${
                          parsedSoilMoisture !== null ? `${parsedSoilMoisture}%` : 'غير مدخلة (اختياري)'
                        } · رياح قصوى ${climateSnapshot.maxWind7d} كم/س`
                      : `Soil moisture probe: ${
                          parsedSoilMoisture !== null ? `${parsedSoilMoisture}%` : 'Not entered (optional)'
                        } · Peak wind ${climateSnapshot.maxWind7d} km/h`}
                  </p>
                </div>
              </div>

              {activeRegion.id !== 'central_north' && (
                <div
                  className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                    rainWaterBalance.tier === 'full'
                      ? 'bg-emerald-50 border-emerald-200'
                      : rainWaterBalance.tier === 'partial'
                        ? 'bg-amber-50 border-amber-200'
                        : 'bg-red-50 border-red-200'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-[#052E1C] flex items-center gap-1.5">
                      <CloudRain className="w-4 h-4 text-emerald-700" />
                      <span>
                        {isAr ? 'توازن المطر والعجز المائي (7 أيام)' : '7-Day Rain & Water Deficit Balance'}
                      </span>
                    </div>
                    <p
                      className={`text-xs sm:text-sm font-extrabold ${
                        rainWaterBalance.tier === 'full'
                          ? 'text-emerald-900'
                          : rainWaterBalance.tier === 'partial'
                            ? 'text-amber-900'
                            : 'text-red-900'
                      }`}
                    >
                      {isAr ? rainWaterBalance.statusAr : rainWaterBalance.statusEn}
                    </p>
                  </div>
                  <div className="text-end font-mono-tabular">
                    <div className="text-base font-extrabold text-[#052E1C]">
                      {rainWaterBalance.coveragePct}%
                    </div>
                    <div className="text-[11px] text-[#052E1C]/70">
                      {climateSnapshot.totalRain7d} / {climateSnapshot.totalEt07d} mm
                    </div>
                  </div>
                </div>
              )}

              {/* Direct Action Strip Linking to ELSO Sizing Engine */}
              <div className="deep-forest-surface text-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <Wind className="w-3.5 h-3.5" />
                    <span>
                      {isAr
                        ? 'الربط المباشر مع حاسبة الطاقة الشمسية والتخزين (ELSO)'
                        : 'Direct Integration with ELSO Off-Grid Solar & Storage Engine'}
                    </span>
                  </div>
                  <p className="text-xs text-emerald-100/85 leading-relaxed">
                    {activeRegion.id === 'coastal'
                      ? isAr
                        ? 'اضبط أحمال تدفئة البيوت المحمية الساحلية لليالي 2–4°C مع هامش أمان البطاريات في ELSO.'
                        : 'Configure coastal greenhouse heating loads for 2–4°C nights with ELSO battery safety margins.'
                      : activeRegion.id === 'southern'
                        ? isAr
                          ? 'مرّر بيانات محافظة الإقليم الجنوبي مباشرة إلى حاسبة ELSO لتحجيم الضخ والتنقيط الشمسي.'
                          : 'Send your Southern governorate parameters directly into ELSO for drip & solar pump sizing.'
                        : isAr
                          ? `افتح حاسبة ELSO على معطيات ${selectedGov.nameAr} لتحديد قدرة الألواح الشمسية والبطاريات الآمنة.`
                          : `Open ELSO Sizing Engine preloaded with ${selectedGov.nameEn} solar & thermal telemetry.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTriggerElsoSizing(selectedGov.id, smartDecision.elsoApp)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <span>{isAr ? smartDecision.elsoCtaAr : smartDecision.elsoCtaEn}</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
