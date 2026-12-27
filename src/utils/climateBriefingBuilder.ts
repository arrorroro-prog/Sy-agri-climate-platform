import { DailyClimatePoint, GovernorateInfo, PredictiveRecommendation } from '../types';

export type ClimateBriefingPriority =
  | 'frost'
  | 'rain'
  | 'wind'
  | 'humidity'
  | 'stable';

export interface ClimateBriefingResult {
  priority: ClimateBriefingPriority;
  badgeAr: string;
  badgeEn: string;
  summaryAr: string;
  summaryEn: string;
  spokenTextAr: string;
  keyMetricAr: string;
  keyMetricEn: string;
}

function cleanForSpeech(raw: string): string {
  return raw
    .replace(/[#—–·•|*_~`<>:()\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function describeTimingAr(todayHits: boolean, tomorrowHits: boolean): string {
  if (todayHits && tomorrowHits) return 'اليوم وغداً';
  if (todayHits) return 'اليوم';
  return 'غداً';
}

function describeTimingEn(todayHits: boolean, tomorrowHits: boolean): string {
  if (todayHits && tomorrowHits) return 'today and tomorrow';
  if (todayHits) return 'today';
  return 'tomorrow';
}

/**
 * Builds the homepage Arabic Audio Briefing strictly prioritized from Open-Meteo
 * today + tomorrow forecast data:
 *  1) Frost: tempMin <= 4°C
 *  2) Heavy rain: rainMm > 10 mm
 *  3) Strong wind: windKmh > 30 km/h
 *  4) High humidity: humidity > 85%
 *  5) Stable weather: solar irradiation window for running irrigation pumps
 */
export function buildGovernorateClimateBriefing(
  gov: GovernorateInfo,
  forecast: DailyClimatePoint[],
  recommendation: PredictiveRecommendation
): ClimateBriefingResult {
  const opening = `أهلاً بك في منصة إلسو للزراعة الذكية. في محافظة ${gov.nameAr}،`;
  const closing =
    'ولا تنسَ متابعة فرص البيع والأسعار اليومية المحدّثة في قسم السوق وبورصة المحاصيل على منصة إلسو.';

  const today = forecast[0];
  const tomorrow = forecast[1];

  if (!today) {
    const solarWindowClean = cleanForSpeech(
      recommendation.solarWindowAr || 'ساعات الظهيرة'
    );
    return {
      priority: 'stable',
      badgeAr: 'حالة مستقرة',
      badgeEn: 'Stable Conditions',
      summaryAr: `تتم متابعة بيانات الطقس المباشرة لمحافظة ${gov.nameAr}. يُنصح بالاستفادة من أفضل ساعات السطوع الشمسي (${solarWindowClean}) لتشغيل مضخات الري.`,
      summaryEn: `Monitoring live weather for ${gov.nameEn}. Run solar irrigation pumps during peak daylight hours.`,
      spokenTextAr: `${opening} نتابع حالياً تحديثات الطقس المباشرة لديكم، والأجواء تبدو مستقرة عموماً. يُنصح بالاستفادة من ساعات السطوع الشمسي ${solarWindowClean} لتشغيل مضخات الري بكفاءة عالية. ${closing}`,
      keyMetricAr: `${gov.baseSolarKwh.toFixed(1)} ك.و.س/م²`,
      keyMetricEn: `${gov.baseSolarKwh.toFixed(1)} kWh/m²`,
    };
  }

  // Priority 1: Frost risk (min temp <= 4°C today or tomorrow)
  const frostToday = today.tempMin <= 4;
  const frostTomorrow = Boolean(tomorrow && tomorrow.tempMin <= 4);
  if (frostToday || frostTomorrow) {
    const minTemp = Math.round(
      tomorrow ? Math.min(today.tempMin, tomorrow.tempMin) : today.tempMin
    );
    const whenAr = describeTimingAr(frostToday, frostTomorrow);
    const whenEn = describeTimingEn(frostToday, frostTomorrow);
    return {
      priority: 'frost',
      badgeAr: 'تحذير صقيع',
      badgeEn: 'Frost Warning',
      summaryAr: `خطر صقيع محتمل ${whenAr} مع انخفاض الصغرى إلى ${minTemp}°م. يُنصح بالتدفئة والري الخفيف قبل الغروب.`,
      summaryEn: `Frost risk ${whenEn} with lows near ${minTemp}°C. Apply heating and light pre-sunset irrigation.`,
      spokenTextAr: `${opening} تنبيه هام من خطر الصقيع ${whenAr}، حيث تنخفض درجة الحرارة الصغرى إلى نحو ${minTemp} درجة مئوية. ننصحكم باتخاذ إجراءات التدفئة والري الخفيف قبل الغروب لحماية المحاصيل والبيوت المحمية. ${closing}`,
      keyMetricAr: `${minTemp}°م صغرى`,
      keyMetricEn: `${minTemp}°C low`,
    };
  }

  // Priority 2: Heavy rain (> 10 mm today or tomorrow)
  const rainToday = today.rainMm > 10;
  const rainTomorrow = Boolean(tomorrow && tomorrow.rainMm > 10);
  if (rainToday || rainTomorrow) {
    const peakRain = Math.round(
      tomorrow ? Math.max(today.rainMm, tomorrow.rainMm) : today.rainMm
    );
    const whenAr = describeTimingAr(rainToday, rainTomorrow);
    const whenEn = describeTimingEn(rainToday, rainTomorrow);
    return {
      priority: 'rain',
      badgeAr: 'تنبيه أمطار',
      badgeEn: 'Rain Alert',
      summaryAr: `هطول أمطار متوقع ${whenAr} يصل إلى ${peakRain} ملم. يُنصح بتأجيل الرش الورقي وتجهيز المصارف.`,
      summaryEn: `Heavy rain expected ${whenEn} up to ${peakRain} mm. Postpone foliar spraying and clear drainage.`,
      spokenTextAr: `${opening} يُتوقع هطول أمطار غزيرة ${whenAr} بكمية تصل إلى نحو ${peakRain} مليمتر. ننصحكم بتأجيل الرش الورقي وتجهيز المصارف الزراعية لتصريف المياه الزائدة وحماية التربة والمحاصيل. ${closing}`,
      keyMetricAr: `${peakRain} ملم مطر`,
      keyMetricEn: `${peakRain} mm rain`,
    };
  }

  // Priority 3: Strong wind (> 30 km/h today or tomorrow)
  const windToday = today.windKmh > 30;
  const windTomorrow = Boolean(tomorrow && tomorrow.windKmh > 30);
  if (windToday || windTomorrow) {
    const peakWind = Math.round(
      tomorrow ? Math.max(today.windKmh, tomorrow.windKmh) : today.windKmh
    );
    const whenAr = describeTimingAr(windToday, windTomorrow);
    const whenEn = describeTimingEn(windToday, windTomorrow);
    return {
      priority: 'wind',
      badgeAr: 'رياح نشطة',
      badgeEn: 'Strong Wind',
      summaryAr: `نشاط ملحوظ للرياح ${whenAr} بسرعة تصل إلى ${peakWind} كم/ساعة. يُنصح بتثبيت البيوت المحمية.`,
      summaryEn: `Strong winds expected ${whenEn} reaching ${peakWind} km/h. Secure greenhouses and covers.`,
      spokenTextAr: `${opening} ننبّهكم إلى نشاط ملحوظ للرياح ${whenAr} بسرعة تصل إلى نحو ${peakWind} كيلومتراً في الساعة. ننصحكم بتثبيت البيوت المحمية والغطاء البلاستيكي والأسلاك جيداً لتفادي أي أضرار. ${closing}`,
      keyMetricAr: `${peakWind} كم/س`,
      keyMetricEn: `${peakWind} km/h`,
    };
  }

  // Priority 4: High humidity (> 85% today or tomorrow)
  const humidityToday = today.humidity > 85;
  const humidityTomorrow = Boolean(tomorrow && tomorrow.humidity > 85);
  if (humidityToday || humidityTomorrow) {
    const peakHumidity = Math.round(
      tomorrow ? Math.max(today.humidity, tomorrow.humidity) : today.humidity
    );
    const whenAr = describeTimingAr(humidityToday, humidityTomorrow);
    const whenEn = describeTimingEn(humidityToday, humidityTomorrow);
    return {
      priority: 'humidity',
      badgeAr: 'رطوبة مرتفعة',
      badgeEn: 'High Humidity',
      summaryAr: `رطوبة مرتفعة ${whenAr} تبلغ ${peakHumidity}%. يُنصح بتهوية البيوت البلاستيكية للوقاية من الأمراض الفطرية.`,
      summaryEn: `High humidity ${whenEn} reaching ${peakHumidity}%. Ventilate greenhouses to prevent fungal disease.`,
      spokenTextAr: `${opening} ترتفع نسبة الرطوبة الجوية ${whenAr} لتصل إلى نحو ${peakHumidity} بالمئة. ننصحكم بتهوية البيوت البلاستيكية بشكل جيد ومنتظم للوقاية من الأمراض الفطرية وحماية جودة الإنتاج. ${closing}`,
      keyMetricAr: `${peakHumidity}% رطوبة`,
      keyMetricEn: `${peakHumidity}% RH`,
    };
  }

  // Priority 5: Stable conditions
  const solarWindowClean = cleanForSpeech(
    recommendation.solarWindowAr || 'من الساعة التاسعة صباحاً حتى الثالثة ظهراً'
  );
  const peakSolar = today.solarKwh.toFixed(1);
  return {
    priority: 'stable',
    badgeAr: 'طقس مستقر',
    badgeEn: 'Stable Weather',
    summaryAr: `الأجواء مستقرة ومطمئنة اليوم وغداً. أفضل وقت لتشغيل مضخات الري الشمسية: ${solarWindowClean}.`,
    summaryEn: `Weather is stable today and tomorrow. Ideal window to run solar irrigation pumps: ${recommendation.solarWindowEn}.`,
    spokenTextAr: `${opening} الطقس مستقر ومطمئن اليوم وغداً دون تقلبات حادة، مع حرارة صغرى معتدلة تقارب ${Math.round(today.tempMin)} درجة مئوية. أفضل ساعات السطوع الشمسي لتشغيل مضخات الري بكفاءة عالية هي ${solarWindowClean}. ${closing}`,
    keyMetricAr: `${peakSolar} ك.و.س/م²`,
    keyMetricEn: `${peakSolar} kWh/m²`,
  };
}
