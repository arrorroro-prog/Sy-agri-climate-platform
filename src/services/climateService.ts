import { DailyClimatePoint, GovernorateInfo, PredictiveRecommendation } from '../types';

const AR_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const EN_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function buildFallbackForecast(gov: GovernorateInfo): DailyClimatePoint[] {
  const today = new Date();
  const points: DailyClimatePoint[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const wave = Math.sin((i + gov.lat) * 1.1);
    const rainSpike = i === 2 || i === 5 ? Math.max(0, Number((gov.baseRainMm * (0.6 + Math.abs(wave) * 0.5)).toFixed(1))) : Number((gov.baseRainMm * 0.15).toFixed(1));
    const solar = Number(Math.max(2.6, gov.baseSolarKwh - rainSpike * 0.08 + wave * 0.45).toFixed(2));
    const humidity = Math.min(92, Math.max(24, Math.round(gov.baseHumidity + (rainSpike > 4 ? 12 : wave * 6))));
    points.push({
      date: d.toISOString().slice(0, 10),
      dayLabelAr: i === 0 ? 'اليوم' : AR_DAYS[d.getDay()],
      dayLabelEn: i === 0 ? 'Today' : EN_DAYS[d.getDay()],
      solarKwh: solar,
      solarMj: Number((solar * 3.6).toFixed(1)),
      rainMm: rainSpike,
      et0Mm: Number(Math.max(1.2, 1.5 + (solar - 3.5) * 0.72 + wave * 0.35).toFixed(2)),
      tempMax: Math.round(18 + (gov.baseSolarKwh - 4.5) * 3.5 + wave * 2),
      tempMin: Math.round(8 + (gov.baseSolarKwh - 4.5) * 2.1 + wave * 1.5),
      humidity,
      windKmh: Math.round(11 + Math.abs(wave) * 10),
    });
  }
  return points;
}

export async function fetchGovernorateForecast(gov: GovernorateInfo): Promise<{
  days: DailyClimatePoint[];
  source: 'live' | 'model';
}> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${gov.lat}&longitude=${gov.lng}&daily=shortwave_radiation_sum,precipitation_sum,temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean,wind_speed_10m_max,et0_fao_evapotranspiration&timezone=Asia%2FDamascus&forecast_days=7`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const daily = data?.daily;
    if (!daily?.time?.length) throw new Error('Invalid Open-Meteo response');

    const days: DailyClimatePoint[] = daily.time.map((dateStr: string, idx: number) => {
      const d = new Date(`${dateStr}T12:00:00`);
      const mjPerM2 = Number(daily.shortwave_radiation_sum?.[idx] ?? gov.baseSolarKwh * 3.6);
      // 1 kWh/m2 = 3.6 MJ/m2
      const solarKwh = Number((mjPerM2 / 3.6).toFixed(2));
      const solarMj = Number(mjPerM2.toFixed(1));
      const rainMm = Number((daily.precipitation_sum?.[idx] ?? 0).toFixed(1));
      const et0Mm = Number((daily.et0_fao_evapotranspiration?.[idx] ?? 3.2).toFixed(2));
      const tempMax = Math.round(daily.temperature_2m_max?.[idx] ?? 22);
      const tempMin = Number(Number(daily.temperature_2m_min?.[idx] ?? 10).toFixed(1));
      const humidity = Math.round(daily.relative_humidity_2m_mean?.[idx] ?? gov.baseHumidity);
      const windKmh = Math.round(daily.wind_speed_10m_max?.[idx] ?? 14);
      return {
        date: dateStr,
        dayLabelAr: idx === 0 ? 'اليوم' : AR_DAYS[d.getDay()],
        dayLabelEn: idx === 0 ? 'Today' : EN_DAYS[d.getDay()],
        solarKwh,
        solarMj,
        rainMm,
        et0Mm,
        tempMax,
        tempMin,
        humidity,
        windKmh,
      };
    });

    return { days, source: 'live' };
  } catch {
    return { days: buildFallbackForecast(gov), source: 'model' };
  }
}

export function buildPredictiveRecommendation(
  today: DailyClimatePoint,
  tomorrow: DailyClimatePoint | undefined,
  gov: GovernorateInfo
): PredictiveRecommendation {
  const solar = today.solarKwh;
  const rain48h = today.rainMm + (tomorrow?.rainMm ?? 0);
  const humidity = today.humidity;

  // Solar Pumping Window
  const solarEfficiencyPct = Math.min(98, Math.max(42, Math.round((solar / 7.2) * 100)));
  const solarWindowAr =
    solar >= 5.5
      ? 'تشغيل مثالي للمضخات الشمسية: 09:00 صباحاً – 03:30 عصراً'
      : solar >= 4.0
        ? 'تشغيل متوسط الذروة الشمسية: 10:30 صباحاً – 02:30 ظهراً'
        : 'سطوع منخفض: الاعتماد على الخزانات الاحتياطية وتقليص الضخ 40%';
  const solarWindowEn =
    solar >= 5.5
      ? 'Optimal Solar Pumping Window: 09:00 AM – 03:30 PM'
      : solar >= 4.0
        ? 'Moderate Solar Peak Window: 10:30 AM – 02:30 PM'
        : 'Low Irradiance: Rely on buffer tanks & reduce pump draw by 40%';

  // Irrigation Decision
  let irrigationDurationMins = 45;
  let waterSavingPct = 18;
  let irrigationActionAr = '';
  let irrigationActionEn = '';

  if (rain48h >= 12) {
    irrigationDurationMins = 0;
    waterSavingPct = 90;
    irrigationActionAr = `تأجيل الري التكميلي خلال 48 ساعة في ${gov.nameAr} نظراً لتوقع هطول مطري (${rain48h.toFixed(1)} مم).`;
    irrigationActionEn = `Pause supplemental irrigation for 48h in ${gov.nameEn} due to forecasted rainfall (${rain48h.toFixed(1)} mm).`;
  } else if (rain48h >= 4) {
    irrigationDurationMins = 25;
    waterSavingPct = 45;
    irrigationActionAr = `تخفيض دورة الري بالتنقيط إلى 25 دقيقة صباحاً للاستفادة من الرطوبة المطرية المتوقعة.`;
    irrigationActionEn = `Reduce drip cycle to 25 mins early morning to leverage incoming rainfall moisture.`;
  } else if (today.tempMax >= 30 || solar >= 6.2) {
    irrigationDurationMins = 60;
    waterSavingPct = 24;
    irrigationActionAr = `تشغيل الري بالتنقيط صباحاً قبل 08:00 أو بعد 05:30 مساءً لتفادي التبخر الحراري العالي.`;
    irrigationActionEn = `Run precision drip before 08:00 AM or after 05:30 PM to prevent thermal evaporation loss.`;
  } else {
    irrigationDurationMins = 40;
    waterSavingPct = 30;
    irrigationActionAr = `دورة ري متوازنة (40 دقيقة) متزامنة مع ذروة الشحن الشمسي لخزانات المزرعة.`;
    irrigationActionEn = `Balanced 40-min drip irrigation synchronized with mid-day solar reservoir charging.`;
  }

  // Humidity & Preventive Agronomy Alert
  let humidityAlertLevel: 'normal' | 'caution' | 'high' = 'normal';
  let humidityAdviceAr = `الرطوبة النسبية (${humidity}%) ضمن النطاق الآمن؛ استمر بالمراقبة الدورية.`;
  let humidityAdviceEn = `Relative humidity (${humidity}%) is nominal; continue standard canopy inspection.`;

  if (humidity >= 75) {
    humidityAlertLevel = 'high';
    humidityAdviceAr = `تنبيه وقائي: رطوبة مرتفعة (${humidity}%) ترفع خطر البياض الزغبي وتبقع الأوراق. راجع الصيدلية الزراعية للرش الوقائي.`;
    humidityAdviceEn = `Preventive Alert: High humidity (${humidity}%) elevates downy mildew & leaf-spot risk. Consult Agricultural Pharmacy.`;
  } else if (humidity >= 64) {
    humidityAlertLevel = 'caution';
    humidityAdviceAr = `تنبيه معتدل: رطوبة (${humidity}%)؛ يُنصح بتحسين التهوية وتفادي الري الليلي في البيوت المحمية.`;
    humidityAdviceEn = `Moderate Caution: Humidity at ${humidity}%; improve ventilation and avoid late-night greenhouse irrigation.`;
  }

  return {
    solarWindowAr,
    solarWindowEn,
    solarEfficiencyPct,
    irrigationActionAr,
    irrigationActionEn,
    irrigationDurationMins,
    waterSavingPct,
    humidityAlertLevel,
    humidityAdviceAr,
    humidityAdviceEn,
  };
}

export interface FrostPreventiveGuidance {
  minTemp: number | null;
  level: 'frost' | 'caution' | 'safe';
  titleAr: string;
  titleEn: string;
  adviceAr: string;
  adviceEn: string;
}

export function getFrostPreventiveGuidance(
  forecast: DailyClimatePoint[]
): FrostPreventiveGuidance {
  if (forecast.length === 0) {
    return {
      minTemp: null,
      level: 'safe',
      titleAr: 'نطاق آمن',
      titleEn: 'Safe Thermal Range',
      adviceAr:
        'لا يتوقع صقيع خلال الأيام السبعة القادمة؛ استمر في برنامج الري والمتابعة المعتاد.',
      adviceEn:
        'No frost is expected over the next 7 days; continue standard irrigation and crop monitoring.',
    };
  }

  const minTemp = Math.min(...forecast.map((d) => d.tempMin));
  if (minTemp <= 2) {
    return {
      minTemp,
      level: 'frost',
      titleAr: `تحذير صقيع مباشر (أدنى صغرى ${minTemp}°C)`,
      titleEn: `Direct Frost Warning (Min ${minTemp}°C)`,
      adviceAr:
        'إجراء عاجل قبل الغروب: نفّذ رياً وقائياً خفيفاً للتربة الجافة، وغطِّ شتلات الخضار والبطاطا بالبلاستيك أو القماش الزراعي، وأجّل التقليم والتسميد الآزوتي.',
      adviceEn:
        'Urgent pre-sunset action: apply light preventive irrigation on dry soil, cover vegetable & potato seedlings with plastic or agro-fleece, and postpone pruning & nitrogen fertilization.',
    };
  }

  if (minTemp <= 4) {
    return {
      minTemp,
      level: 'caution',
      titleAr: `تنبيه احترازي (أدنى صغرى ${minTemp}°C)`,
      titleEn: `Precautionary Alert (Min ${minTemp}°C)`,
      adviceAr:
        'استعداد مبكر: راقب الحرارة الليلية في المنخفضات، وجهّز أغطية الحماية للشتلات الحساسة، وتجنّب رش المبيدات في ساعات المساء المتأخرة.',
      adviceEn:
        'Early preparation: monitor night temperatures in low-lying fields, ready protective covers for sensitive seedlings, and avoid late-evening pesticide spraying.',
    };
  }

  return {
    minTemp,
    level: 'safe',
    titleAr: `نطاق آمن (أدنى صغرى ${minTemp}°C)`,
    titleEn: `Safe Thermal Range (Min ${minTemp}°C)`,
    adviceAr:
      'لا يتوقع صقيع خلال الأيام السبعة القادمة؛ استمر في برنامج الري والمتابعة المعتاد.',
    adviceEn:
      'No frost is expected over the next 7 days; continue standard irrigation and crop monitoring.',
  };
}

export interface RainWaterBalanceStatus {
  coveragePct: number;
  deficitMm: number;
  tier: 'full' | 'partial' | 'insufficient';
  statusAr: string;
  statusEn: string;
}

export function evaluateRainWaterBalance(
  totalRainMm: number,
  totalEt0Mm: number
): RainWaterBalanceStatus {
  const rain = Math.max(0, Number(totalRainMm) || 0);
  const et0 = Math.max(0, Number(totalEt0Mm) || 0);
  const deficitMm = Math.max(0, Number((et0 - rain).toFixed(1)));

  let coveragePct = 100;
  if (et0 > 0) {
    const rawPct = (rain / et0) * 100;
    coveragePct =
      rain >= et0
        ? Math.round(rawPct)
        : Math.min(99, Math.round(rawPct));
  }

  if (coveragePct >= 100) {
    return {
      coveragePct,
      deficitMm: 0,
      tier: 'full',
      statusAr: 'يغطي العجز المائي بالكامل',
      statusEn: 'Fully covers the water deficit',
    };
  }

  if (coveragePct >= 70) {
    return {
      coveragePct,
      deficitMm,
      tier: 'partial',
      statusAr: `يغطي معظم العجز المائي (يتبقى فرق ${deficitMm} مم)`,
      statusEn: `Covers most of the water deficit (${deficitMm} mm remaining)`,
    };
  }

  return {
    coveragePct,
    deficitMm,
    tier: 'insufficient',
    statusAr: 'لا يغطي العجز المائي ويُوصى بالري التكميلي',
    statusEn: 'Does not cover the water deficit; supplemental irrigation recommended',
  };
}

export interface ArchiveGovernorateOption {
  id: string;
  nameAr: string;
  nameEn: string;
  lat: number;
  lon: number;
}

export const ARCHIVE_GOVERNORATES: ArchiveGovernorateOption[] = [
  { id: 'damascus', nameAr: 'دمشق', nameEn: 'Damascus', lat: 33.5138, lon: 36.2765 },
  { id: 'rif_dimashq', nameAr: 'ريف دمشق', nameEn: 'Rif Dimashq', lat: 33.5167, lon: 36.4 },
  { id: 'aleppo', nameAr: 'حلب', nameEn: 'Aleppo', lat: 36.2021, lon: 37.1343 },
  { id: 'homs', nameAr: 'حمص', nameEn: 'Homs', lat: 34.7324, lon: 36.7137 },
  { id: 'hama', nameAr: 'حماة', nameEn: 'Hama', lat: 35.1318, lon: 36.7578 },
  { id: 'latakia', nameAr: 'اللاذقية', nameEn: 'Latakia', lat: 35.5317, lon: 35.7918 },
  { id: 'tartus', nameAr: 'طرطوس', nameEn: 'Tartus', lat: 34.889, lon: 35.8866 },
  { id: 'idlib', nameAr: 'إدلب', nameEn: 'Idlib', lat: 35.9306, lon: 36.6339 },
  { id: 'raqqa', nameAr: 'الرقة', nameEn: 'Raqqa', lat: 35.95, lon: 39.0079 },
  { id: 'deir_ez_zor', nameAr: 'دير الزور', nameEn: 'Deir ez-Zor', lat: 35.3359, lon: 40.1408 },
  { id: 'hasakah', nameAr: 'الحسكة', nameEn: 'Al-Hasakah', lat: 36.5072, lon: 40.7489 },
  { id: 'daraa', nameAr: 'درعا', nameEn: 'Daraa', lat: 32.6189, lon: 36.1021 },
  { id: 'suwayda', nameAr: 'السويداء', nameEn: 'As-Suwayda', lat: 32.709, lon: 36.5695 },
  { id: 'quneitra', nameAr: 'القنيطرة', nameEn: 'Quneitra', lat: 33.1256, lon: 35.8246 },
];

export async function fetchHistoricalArchive(params: {
  lat: number;
  lon: number;
  startDate: string;
  endDate: string;
  timeoutMs?: number;
}): Promise<{
  days: {
    date: string;
    tempMax: number;
    tempMin: number;
    precipitationSum: number;
    shortwaveRadiationSum: number;
    et0Mm: number;
  }[];
}> {
  const { lat, lon, startDate, endDate, timeoutMs = 8000 } = params;
  const url =
    'https://archive-api.open-meteo.com/v1/archive' +
    `?latitude=${lat}&longitude=${lon}` +
    `&start_date=${startDate}&end_date=${endDate}` +
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,shortwave_radiation_sum,et0_fao_evapotranspiration&timezone=auto';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    const data = await res.json();
    if (!res.ok || data?.error) {
      throw new Error(data?.reason || `HTTP ${res.status}`);
    }
    const daily = data?.daily;
    if (!daily?.time?.length) {
      throw new Error('No historical records returned');
    }

    const days = daily.time.map((dateStr: string, idx: number) => ({
      date: dateStr,
      tempMax: Number((daily.temperature_2m_max?.[idx] ?? 0).toFixed(1)),
      tempMin: Number((daily.temperature_2m_min?.[idx] ?? 0).toFixed(1)),
      precipitationSum: Number((daily.precipitation_sum?.[idx] ?? 0).toFixed(1)),
      shortwaveRadiationSum: Number((daily.shortwave_radiation_sum?.[idx] ?? 0).toFixed(1)),
      et0Mm: Number((daily.et0_fao_evapotranspiration?.[idx] ?? 0).toFixed(2)),
    }));

    return { days };
  } finally {
    clearTimeout(timer);
  }
}
