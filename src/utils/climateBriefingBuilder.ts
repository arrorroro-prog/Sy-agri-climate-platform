import { DailyClimatePoint, GovernorateInfo, PredictiveRecommendation } from '../types';

export type ClimateBriefingPriority =
  | 'frost'
  | 'rain'
  | 'wind'
  | 'humidity'
  | 'stable';

export type DaytimeBriefingKind = 'rain' | 'wind' | 'humidity' | 'stable';
export type NighttimeBriefingKind = 'frost_critical' | 'frost_risk' | 'cool' | 'safe';

export interface ClimateBriefingSegment<K extends string = string> {
  kind: K;
  period: 'daytime' | 'nighttime';
  periodLabelAr: string;
  periodLabelEn: string;
  badgeAr: string;
  badgeEn: string;
  titleAr: string;
  titleEn: string;
  adviceAr: string;
  adviceEn: string;
  keyMetricAr: string;
  keyMetricEn: string;
  spokenClauseAr: string;
  spokenClauseEn: string;
  isAlert: boolean;
}

export interface ClimateBriefingResult {
  /** Highest-severity tag kept for backward compatibility */
  priority: ClimateBriefingPriority;
  /** Result 1: Daytime & general weather (rain, wind, humidity, ventilation/spray delay, or solar window) */
  daytime: ClimateBriefingSegment<DaytimeBriefingKind>;
  /** Result 2: Overnight & temperature drop (frost risk, heating, light pre-sunset irrigation, or mild night) */
  nighttime: ClimateBriefingSegment<NighttimeBriefingKind>;
  /** Convenience summary fields synced with the dual results */
  badgeAr: string;
  badgeEn: string;
  summaryAr: string;
  summaryEn: string;
  keyMetricAr: string;
  keyMetricEn: string;
  /** Unified connected studio broadcast script linking both daytime and nighttime */
  spokenTextAr: string;
  spokenTextEn: string;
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

function formatRainNumber(mm: number): string {
  return mm >= 10 ? String(Math.round(mm)) : mm.toFixed(1);
}

/**
 * Dual-result climate analyzer from Open-Meteo today + tomorrow forecast data.
 * Always produces BOTH separate, complementary assessments without one cancelling the other:
 *  1) daytime: rain / wind / high humidity (≥ 75% aligned with climateService) -> ventilation / postpone spraying / drainage / solar window
 *  2) nighttime: low temperatures & frost (≤ 2°C critical, ≤ 4°C risk, ≤ 10°C cool, > 10°C safe) -> heating & light pre-sunset irrigation
 *
 * Also checks days 3–7 for upcoming frost (≤ 2°C) so recommendations never conflict with the 7-day thermometer.
 */
export function buildGovernorateClimateBriefing(
  gov: GovernorateInfo,
  forecast: DailyClimatePoint[],
  recommendation: PredictiveRecommendation
): ClimateBriefingResult {
  const openingAr = `أهلاً بك في منصة إلسو للزراعة الذكية. في محافظة ${gov.nameAr}، إليكم التقرير المناخي المتكامل لليوم والغد.`;
  const closingAr =
    'ولا تنسَ متابعة فرص البيع والأسعار اليومية المحدّثة في قسم السوق وبورصة المحاصيل على منصة إلسو.';

  const openingEn = `Welcome to Elso Smart Agriculture. In ${gov.nameEn} governorate, here is your complete day and night climate briefing.`;
  const closingEn =
    'Be sure to check live wholesale opportunities and updated daily prices in the Elso Market Exchange.';

  const today = forecast[0];
  const tomorrow = forecast[1];
  const solarWindowCleanAr = cleanForSpeech(
    recommendation.solarWindowAr || 'ساعات الظهيرة'
  );
  const solarWindowCleanEn = cleanForSpeech(
    recommendation.solarWindowEn || 'midday hours'
  );

  if (!today) {
    const daytime: ClimateBriefingSegment<DaytimeBriefingKind> = {
      kind: 'stable',
      period: 'daytime',
      periodLabelAr: 'الجو العام والنهار',
      periodLabelEn: 'Daytime & General',
      badgeAr: 'حالة مستقرة',
      badgeEn: 'Stable Conditions',
      titleAr: 'متابعة الأمطار والرطوبة والسطوع الشمسي',
      titleEn: 'Monitoring Rain, Humidity & Solar Window',
      adviceAr: `تتم متابعة بيانات الطقس المباشرة لمحافظة ${gov.nameAr}. يُنصح بالاستفادة من أفضل ساعات السطوع الشمسي (${solarWindowCleanAr}) لتشغيل مضخات الري.`,
      adviceEn: `Monitoring live weather for ${gov.nameEn}. Run solar irrigation pumps during peak sunlight hours (${solarWindowCleanEn}).`,
      keyMetricAr: `${gov.baseSolarKwh.toFixed(1)} ك.و.س/م²`,
      keyMetricEn: `${gov.baseSolarKwh.toFixed(1)} kWh/m²`,
      spokenClauseAr: `تتم حالياً متابعة بيانات الأمطار والرطوبة مباشرةً، والأجواء مستقرة مع توصية بالاستفادة من ساعات السطوع الشمسي ${solarWindowCleanAr} لتشغيل مضخات الري`,
      spokenClauseEn: `we are monitoring live rain and humidity conditions, with stable weather favoring solar irrigation pumping during ${solarWindowCleanEn}`,
      isAlert: false,
    };

    const nighttime: ClimateBriefingSegment<NighttimeBriefingKind> = {
      kind: 'safe',
      period: 'nighttime',
      periodLabelAr: 'انخفاض الحرارة ليلاً',
      periodLabelEn: 'Overnight & Frost',
      badgeAr: 'نطاق حراري آمن',
      badgeEn: 'Safe Thermal Range',
      titleAr: 'متابعة الصغرى الليلية',
      titleEn: 'Monitoring Overnight Lows',
      adviceAr: 'تُحدّث قراءات الحرارة الصغرى ليلاً فور وصول التوقعات الحية من Open-Meteo.',
      adviceEn: 'Overnight minimum temperature alerts will refresh once live Open-Meteo data loads.',
      keyMetricAr: 'قيد التحديث',
      keyMetricEn: 'Updating',
      spokenClauseAr: 'سيتم تحديث تحذيرات الحرارة الصغرى والصقيع فور اكتمال قراءات Open-Meteo المباشرة',
      spokenClauseEn: 'overnight minimum temperature and frost guidance will update once live Open-Meteo data is received',
      isAlert: false,
    };

    return {
      priority: 'stable',
      daytime,
      nighttime,
      badgeAr: daytime.badgeAr,
      badgeEn: daytime.badgeEn,
      summaryAr: `${daytime.adviceAr} ${nighttime.adviceAr}`,
      summaryEn: `${daytime.adviceEn} ${nighttime.adviceEn}`,
      keyMetricAr: daytime.keyMetricAr,
      keyMetricEn: daytime.keyMetricEn,
      spokenTextAr: `${openingAr} أولاً خلال النهار والجو العام، ${daytime.spokenClauseAr}. وثانياً خلال الليل وانخفاض الحرارة، ${nighttime.spokenClauseAr}. ${closingAr}`,
      spokenTextEn: `${openingEn} First, during the day, ${daytime.spokenClauseEn}. Second, overnight, ${nighttime.spokenClauseEn}. ${closingEn}`,
    };
  }

  // ------------------------------------------------------------------
  // 1) DAYTIME & GENERAL ASSESSMENT (Rain, Wind, Humidity, Solar)
  // ------------------------------------------------------------------
  const rainToday = today.rainMm;
  const rainTomorrow = tomorrow?.rainMm ?? 0;
  const peakRain = Math.max(rainToday, rainTomorrow);
  const heavyRainToday = rainToday > 10;
  const heavyRainTomorrow = Boolean(tomorrow && rainTomorrow > 10);
  const hasHeavyRain = heavyRainToday || heavyRainTomorrow;
  const lightRainToday = rainToday > 0.5;
  const lightRainTomorrow = Boolean(tomorrow && rainTomorrow > 0.5);
  const hasLightRain = !hasHeavyRain && (lightRainToday || lightRainTomorrow);

  const windToday = today.windKmh;
  const windTomorrow = tomorrow?.windKmh ?? 0;
  const peakWind = Math.round(Math.max(windToday, windTomorrow));
  const strongWindToday = windToday > 30;
  const strongWindTomorrow = Boolean(tomorrow && windTomorrow > 30);
  const hasStrongWind = strongWindToday || strongWindTomorrow;

  const humidityToday = today.humidity;
  const humidityTomorrow = tomorrow?.humidity ?? 0;
  const peakHumidity = Math.round(Math.max(humidityToday, humidityTomorrow));
  const highHumidityToday = humidityToday >= 75;
  const highHumidityTomorrow = Boolean(tomorrow && humidityTomorrow >= 75);
  const hasHighHumidity = highHumidityToday || highHumidityTomorrow;
  const hasModerateHumidity = !hasHighHumidity && peakHumidity >= 64;

  let daytime: ClimateBriefingSegment<DaytimeBriefingKind>;

  if (hasHeavyRain) {
    const whenAr = describeTimingAr(heavyRainToday, heavyRainTomorrow);
    const whenEn = describeTimingEn(heavyRainToday, heavyRainTomorrow);
    const rainLabel = formatRainNumber(peakRain);

    const extraArParts: string[] = [];
    const extraEnParts: string[] = [];
    const extraAdviceAr: string[] = [];
    const extraAdviceEn: string[] = [];

    if (hasHighHumidity) {
      extraArParts.push(`ورطوبة مرتفعة تصل إلى ${peakHumidity}%`);
      extraEnParts.push(`with high humidity near ${peakHumidity}%`);
      extraAdviceAr.push('وتهوية البيوت المحمية للوقاية من الأمراض الفطرية');
      extraAdviceEn.push('and ventilate greenhouses to reduce fungal risk');
    }
    if (hasStrongWind) {
      extraArParts.push(`ونشاط للرياح بسرعة ${peakWind} كم/ساعة`);
      extraEnParts.push(`plus strong winds around ${peakWind} km/h`);
      extraAdviceAr.push('وتثبيت الأغطية البلاستيكية');
      extraAdviceEn.push('and secure greenhouse covers');
    }

    const extraTextAr = extraArParts.length ? ` ${extraArParts.join(' ')}` : '';
    const extraTextEn = extraEnParts.length ? ` ${extraEnParts.join(' ')}` : '';
    const extraActAr = extraAdviceAr.length ? ` ${extraAdviceAr.join(' ')}` : '';
    const extraActEn = extraAdviceEn.length ? ` ${extraAdviceEn.join(' ')}` : '';

    daytime = {
      kind: 'rain',
      period: 'daytime',
      periodLabelAr: 'الجو العام والنهار',
      periodLabelEn: 'Daytime & General',
      badgeAr: hasHighHumidity ? 'أمطار ورطوبة مرتفعة' : 'تنبيه أمطار',
      badgeEn: hasHighHumidity ? 'Rain & High Humidity' : 'Rain Alert',
      titleAr: hasHighHumidity ? 'هطول أمطار غزيرة مع رطوبة مرتفعة' : 'هطول أمطار متوقعة نهاراً',
      titleEn: hasHighHumidity ? 'Heavy Rain & High Humidity' : 'Heavy Rainfall Expected',
      adviceAr: `هطول أمطار متوقع ${whenAr} يصل إلى ${rainLabel} ملم${extraTextAr}. يُنصح بتأجيل الرش الورقي وتجهيز المصارف الزراعية${extraActAr}.`,
      adviceEn: `Heavy rain expected ${whenEn} up to ${rainLabel} mm${extraTextEn}. Postpone foliar spraying and clear field drainage${extraActEn}.`,
      keyMetricAr: hasHighHumidity ? `${rainLabel} ملم · ${peakHumidity}%` : `${rainLabel} ملم مطر`,
      keyMetricEn: hasHighHumidity ? `${rainLabel} mm · ${peakHumidity}%` : `${rainLabel} mm rain`,
      spokenClauseAr: `يُتوقع هطول أمطار غزيرة ${whenAr} بكمية تصل إلى نحو ${rainLabel} مليمتر${extraTextAr}، لذا ننصحكم بتأجيل الرش الورقي وتجهيز المصارف الزراعية${extraActAr}`,
      spokenClauseEn: `heavy rainfall is forecast ${whenEn}, reaching around ${rainLabel} millimeters${extraTextEn}. Please postpone foliar spraying and clear drainage channels${extraActEn}`,
      isAlert: true,
    };
  } else if (hasStrongWind) {
    const whenAr = describeTimingAr(strongWindToday, strongWindTomorrow);
    const whenEn = describeTimingEn(strongWindToday, strongWindTomorrow);
    const rainNoteAr = hasLightRain ? ` مع زخات مطر خفيفة (${formatRainNumber(peakRain)} ملم)` : '';
    const rainNoteEn = hasLightRain ? ` with light showers (${formatRainNumber(peakRain)} mm)` : '';
    const humNoteAr = hasHighHumidity ? ` ورطوبة مرتفعة (${peakHumidity}%)` : '';
    const humNoteEn = hasHighHumidity ? ` and high humidity (${peakHumidity}%)` : '';
    const extraActAr = hasLightRain
      ? ' وتأجيل الرش الورقي أثناء الهطول والرياح'
      : hasHighHumidity
        ? ' مع ضبط التهوية لتجنب الأمراض الفطرية'
        : '';
    const extraActEn = hasLightRain
      ? ' and postpone foliar spraying during wind and rain'
      : hasHighHumidity
        ? ' and manage ventilation to prevent fungal issues'
        : '';

    daytime = {
      kind: 'wind',
      period: 'daytime',
      periodLabelAr: 'الجو العام والنهار',
      periodLabelEn: 'Daytime & General',
      badgeAr: 'رياح نشطة',
      badgeEn: 'Strong Wind',
      titleAr: 'نشاط ملحوظ للرياح خلال النهار',
      titleEn: 'Strong Daytime Wind Activity',
      adviceAr: `رياح نشطة ${whenAr} بسرعة تصل إلى ${peakWind} كم/ساعة${rainNoteAr}${humNoteAr}. يُنصح بتثبيت البيوت المحمية والغطاء البلاستيكي${extraActAr}.`,
      adviceEn: `Strong winds expected ${whenEn} reaching ${peakWind} km/h${rainNoteEn}${humNoteEn}. Secure greenhouses and plastic covers${extraActEn}.`,
      keyMetricAr: `${peakWind} كم/س`,
      keyMetricEn: `${peakWind} km/h`,
      spokenClauseAr: `يوجد نشاط ملحوظ للرياح ${whenAr} بسرعة تصل إلى نحو ${peakWind} كيلومتراً في الساعة${rainNoteAr}${humNoteAr}، لذا ننصحكم بتثبيت البيوت المحمية والأسلاك جيداً${extraActAr}`,
      spokenClauseEn: `strong winds are expected ${whenEn}, reaching around ${peakWind} kilometers per hour${rainNoteEn}${humNoteEn}. Secure greenhouses and support lines${extraActEn}`,
      isAlert: true,
    };
  } else if (hasHighHumidity || hasLightRain) {
    const whenAr = hasHighHumidity
      ? describeTimingAr(highHumidityToday, highHumidityTomorrow)
      : describeTimingAr(lightRainToday, lightRainTomorrow);
    const whenEn = hasHighHumidity
      ? describeTimingEn(highHumidityToday, highHumidityTomorrow)
      : describeTimingEn(lightRainToday, lightRainTomorrow);
    const rainLabel = formatRainNumber(peakRain);

    if (hasHighHumidity && hasLightRain) {
      daytime = {
        kind: 'humidity',
        period: 'daytime',
        periodLabelAr: 'الجو العام والنهار',
        periodLabelEn: 'Daytime & General',
        badgeAr: 'أمطار ورطوبة مرتفعة',
        badgeEn: 'Rain & High Humidity',
        titleAr: 'زخات مطر مع رطوبة مرتفعة نهاراً',
        titleEn: 'Light Rain & High Humidity',
        adviceAr: `أمطار متفرقة (${rainLabel} ملم) ورطوبة مرتفعة (${peakHumidity}%) ${whenAr}. يُنصح بتأجيل الرش الورقي وتهوية البيوت المحمية للوقاية من البياض الزغبي والفطريات.`,
        adviceEn: `Light rain (${rainLabel} mm) and high humidity (${peakHumidity}%) ${whenEn}. Postpone foliar spraying and ventilate greenhouses against fungal disease.`,
        keyMetricAr: `${rainLabel} ملم · ${peakHumidity}%`,
        keyMetricEn: `${rainLabel} mm · ${peakHumidity}%`,
        spokenClauseAr: `يُتوقع هطول أمطار متفرقة بحدود ${rainLabel} مليمتر مع ارتفاع نسبة الرطوبة الجوية إلى نحو ${peakHumidity} بالمئة ${whenAr}، لذا يُنصح بتأجيل الرش الورقي وتهوية البيوت المحمية جيداً للوقاية من الأمراض الفطرية`,
        spokenClauseEn: `scattered light rain around ${rainLabel} millimeters combines with high humidity near ${peakHumidity} percent ${whenEn}. Postpone foliar spraying and ventilate greenhouses thoroughly to prevent fungal diseases`,
        isAlert: true,
      };
    } else if (hasHighHumidity) {
      daytime = {
        kind: 'humidity',
        period: 'daytime',
        periodLabelAr: 'الجو العام والنهار',
        periodLabelEn: 'Daytime & General',
        badgeAr: 'رطوبة مرتفعة',
        badgeEn: 'High Humidity',
        titleAr: 'رطوبة جوية مرتفعة وخطر فطريات',
        titleEn: 'High Humidity & Fungal Risk',
        adviceAr: `رطوبة مرتفعة ${whenAr} تصل إلى ${peakHumidity}% دون أمطار غزيرة، مما يرفع خطر البياض الزغبي وتبقع الأوراق. يُنصح بتهوية البيوت المحمية نهاراً وتفادي الرش أو الري الزائد.`,
        adviceEn: `Elevated humidity ${whenEn} reaching ${peakHumidity}% raises downy mildew and leaf-spot risk. Ventilate greenhouses during daytime and avoid excess spraying or late irrigation.`,
        keyMetricAr: `${peakHumidity}% رطوبة`,
        keyMetricEn: `${peakHumidity}% RH`,
        spokenClauseAr: `ترتفع نسبة الرطوبة الجوية ${whenAr} لتصل إلى نحو ${peakHumidity} بالمئة، مما يزيد احتمال الأمراض الفطرية كالبياض الزغبي، لذا ننصحكم بتهوية البيوت المحمية جيداً نهاراً وتأجيل الرش غير الضروري`,
        spokenClauseEn: `humidity levels are elevated ${whenEn}, reaching around ${peakHumidity} percent and raising downy mildew risk. Ventilate greenhouses during the day and avoid unnecessary spraying`,
        isAlert: true,
      };
    } else {
      daytime = {
        kind: 'rain',
        period: 'daytime',
        periodLabelAr: 'الجو العام والنهار',
        periodLabelEn: 'Daytime & General',
        badgeAr: 'زخات مطر',
        badgeEn: 'Light Rain',
        titleAr: 'هطول أمطار خفيفة ومتفرقة نهاراً',
        titleEn: 'Light Scattered Rain',
        adviceAr: `تُتوقع أمطار خفيفة ${whenAr} بمقدار ${rainLabel} ملم مع رطوبة ${peakHumidity}%. يُفضّل تأجيل الرش الورقي حتى تجف الأوراق والانتباه للتهوية.`,
        adviceEn: `Light rain expected ${whenEn} around ${rainLabel} mm with ${peakHumidity}% humidity. Delay foliar spraying until leaves dry and maintain good ventilation.`,
        keyMetricAr: `${rainLabel} ملم مطر`,
        keyMetricEn: `${rainLabel} mm rain`,
        spokenClauseAr: `تُتوقع زخات مطر خفيفة ${whenAr} بنحو ${rainLabel} مليمتر مع رطوبة تقارب ${peakHumidity} بالمئة، لذا يُنصح بتأجيل الرش الورقي حتى جفاف الأوراق`,
        spokenClauseEn: `light scattered showers are expected ${whenEn} around ${rainLabel} millimeters with ${peakHumidity} percent humidity. Delay foliar spraying until foliage dries`,
        isAlert: true,
      };
    }
  } else {
    const peakSolar = today.solarKwh.toFixed(1);
    const moderateHumNoteAr = hasModerateHumidity
      ? ` مع رطوبة معتدلة (${peakHumidity}%) يُنصح معها بتهوية جيدة للبيوت المحمية`
      : '';
    const moderateHumNoteEn = hasModerateHumidity
      ? ` with moderate humidity (${peakHumidity}%), keep greenhouses well ventilated`
      : '';

    daytime = {
      kind: 'stable',
      period: 'daytime',
      periodLabelAr: 'الجو العام والنهار',
      periodLabelEn: 'Daytime & General',
      badgeAr: 'نهار مستقر',
      badgeEn: 'Stable Daytime',
      titleAr: hasModerateHumidity
        ? 'أجواء مستقرة مع متابعة التهوية'
        : 'أجواء مستقرة ومناسبة للضخ الشمسي',
      titleEn: hasModerateHumidity
        ? 'Stable Day with Moderate Humidity'
        : 'Stable Day & Optimal Solar Window',
      adviceAr: `لا توجد أمطار غزيرة أو رياح قوية متوقعة نهاراً${moderateHumNoteAr}. أفضل نافذة لتشغيل مضخات الري الشمسية: ${solarWindowCleanAr}.`,
      adviceEn: `No heavy rain or strong wind expected during daytime${moderateHumNoteEn}. Ideal solar irrigation pumping window: ${solarWindowCleanEn}.`,
      keyMetricAr: `${peakSolar} ك.و.س/م²`,
      keyMetricEn: `${peakSolar} kWh/m²`,
      spokenClauseAr: `الأجواء مستقرة نهاراً دون أمطار غزيرة أو رياح قوية${moderateHumNoteAr}، وأفضل وقت لتشغيل مضخات الري الشمسية هو ${solarWindowCleanAr}`,
      spokenClauseEn: `daytime conditions stay calm with no heavy rain or strong winds${moderateHumNoteEn}. The best solar pumping window is ${solarWindowCleanEn}`,
      isAlert: false,
    };
  }

  // ------------------------------------------------------------------
  // 2) NIGHTTIME & LOW-TEMPERATURE / FROST ASSESSMENT
  // ------------------------------------------------------------------
  const frostCritToday = today.tempMin <= 2;
  const frostCritTomorrow = Boolean(tomorrow && tomorrow.tempMin <= 2);
  const frostRiskToday = today.tempMin <= 4;
  const frostRiskTomorrow = Boolean(tomorrow && tomorrow.tempMin <= 4);
  const minTodayTomorrow = Math.round(
    tomorrow ? Math.min(today.tempMin, tomorrow.tempMin) : today.tempMin
  );

  // Check days 3..7 strictly for consistency with the 7-day thermometer
  const laterFrostDays = forecast.slice(2).filter((d) => d.tempMin <= 2);
  const laterFrostMin =
    laterFrostDays.length > 0
      ? Math.round(Math.min(...laterFrostDays.map((d) => d.tempMin)))
      : null;

  let nighttime: ClimateBriefingSegment<NighttimeBriefingKind>;

  if (frostCritToday || frostCritTomorrow) {
    const whenAr = describeTimingAr(frostCritToday, frostCritTomorrow);
    const whenEn = describeTimingEn(frostCritToday, frostCritTomorrow);
    nighttime = {
      kind: 'frost_critical',
      period: 'nighttime',
      periodLabelAr: 'انخفاض الحرارة ليلاً',
      periodLabelEn: 'Overnight & Frost',
      badgeAr: 'تحذير صقيع مباشر',
      badgeEn: 'Direct Frost Warning',
      titleAr: `خطر صقيع حاد ليلاً (${minTodayTomorrow}°C)`,
      titleEn: `Severe Night Frost Risk (${minTodayTomorrow}°C)`,
      adviceAr: `تنخفض الحرارة الصغرى ${whenAr} إلى نحو ${minTodayTomorrow}°C. يُنصح بتفعيل التدفئة وتنفيذ ري وقائي خفيف قبل الغروب وتغطية المحاصيل الحساسة والبيوت المحمية.`,
      adviceEn: `Overnight lows drop to around ${minTodayTomorrow}°C ${whenEn}. Activate heating, apply light preventive irrigation before sunset, and cover sensitive crops and greenhouses.`,
      keyMetricAr: `${minTodayTomorrow}°C صغرى`,
      keyMetricEn: `${minTodayTomorrow}°C low`,
      spokenClauseAr: `تحذير مباشر من خطر الصقيع الحاد ${whenAr}، حيث تنخفض درجة الحرارة الصغرى إلى نحو ${minTodayTomorrow} درجة مئوية. ننصحكم بتفعيل التدفئة والري الوقائي الخفيف قبل الغروب وتغطية المحاصيل الحساسة لحمايتها`,
      spokenClauseEn: `direct frost warning ${whenEn}, with overnight lows dropping to around ${minTodayTomorrow} degrees Celsius. Activate heating, apply light preventive irrigation before sunset, and protect sensitive crops`,
      isAlert: true,
    };
  } else if (frostRiskToday || frostRiskTomorrow) {
    const whenAr = describeTimingAr(frostRiskToday, frostRiskTomorrow);
    const whenEn = describeTimingEn(frostRiskToday, frostRiskTomorrow);
    const laterNoteAr =
      laterFrostMin !== null
        ? ` كما يُتوقع اشتداد البرودة لاحقاً خلال الأسبوع لتصل إلى ${laterFrostMin}°C.`
        : '';
    const laterNoteEn =
      laterFrostMin !== null
        ? ` Temperatures may dip even further later this week toward ${laterFrostMin}°C.`
        : '';
    const laterSpokenAr =
      laterFrostMin !== null
        ? `، كما يُتوقع اشتداد البرودة لاحقاً خلال الأسبوع لتصل إلى ${laterFrostMin} درجة مئوية`
        : '';
    const laterSpokenEn =
      laterFrostMin !== null
        ? `. Temperatures may dip even further later this week toward ${laterFrostMin} degrees Celsius`
        : '';
    nighttime = {
      kind: 'frost_risk',
      period: 'nighttime',
      periodLabelAr: 'انخفاض الحرارة ليلاً',
      periodLabelEn: 'Overnight & Frost',
      badgeAr: 'تحذير صقيع',
      badgeEn: 'Frost Warning',
      titleAr: `احتمال تشكل صقيع ليلاً (${minTodayTomorrow}°C)`,
      titleEn: `Nighttime Frost Risk (${minTodayTomorrow}°C)`,
      adviceAr: `انخفاض ملموس في الصغرى ${whenAr} إلى ${minTodayTomorrow}°C. يُنصح بالتدفئة الوقائية والري الخفيف قبل الغروب وإغلاق البيوت المحمية مساءً.${laterNoteAr}`,
      adviceEn: `Minimum temperatures dip to ${minTodayTomorrow}°C ${whenEn}. Apply preventive heating and light pre-sunset irrigation, and close greenhouses before dusk.${laterNoteEn}`,
      keyMetricAr: `${minTodayTomorrow}°C صغرى`,
      keyMetricEn: `${minTodayTomorrow}°C low`,
      spokenClauseAr: `تنبيه من احتمال تشكل الصقيع ${whenAr} مع انخفاض الصغرى إلى نحو ${minTodayTomorrow} درجة مئوية، لذا ننصحكم بالتدفئة والري الوقائي الخفيف قبل الغروب وإغلاق البيوت المحمية مساءً${laterSpokenAr}`,
      spokenClauseEn: `there is a frost risk ${whenEn} with lows near ${minTodayTomorrow} degrees Celsius. Apply heating and light preventive irrigation before sunset, and close greenhouses before dusk${laterSpokenEn}`,
      isAlert: true,
    };
  } else if (minTodayTomorrow <= 10) {
    const laterNoteAr =
      laterFrostMin !== null
        ? ` لكن انتبه: تتوقع الأيام اللاحقة هذا الأسبوع انخفاضاً إلى ${laterFrostMin}°C يستدعي الاستعداد للصقيع.`
        : '';
    const laterNoteEn =
      laterFrostMin !== null
        ? ` However, note that later days this week may drop to ${laterFrostMin}°C—stay ready for frost protection.`
        : '';
    const laterSpokenAr =
      laterFrostMin !== null
        ? `، مع الانتباه إلى أن الأيام اللاحقة هذا الأسبوع قد تشهد انخفاضاً إلى ${laterFrostMin} درجة مئوية يستدعي الاستعداد للصقيع`
        : '';
    const laterSpokenEn =
      laterFrostMin !== null
        ? `. However, later days this week may drop to ${laterFrostMin} degrees Celsius, so stay ready for frost protection`
        : '';
    nighttime = {
      kind: 'cool',
      period: 'nighttime',
      periodLabelAr: 'انخفاض الحرارة ليلاً',
      periodLabelEn: 'Overnight & Frost',
      badgeAr: laterFrostMin !== null ? 'صقيع لاحق بالأسبوع' : 'ليلة باردة نسبياً',
      badgeEn: laterFrostMin !== null ? 'Frost Later This Week' : 'Cool Night',
      titleAr: `أجواء باردة ليلاً (${minTodayTomorrow}°C) دون صقيع مباشر`,
      titleEn: `Cool Overnight (${minTodayTomorrow}°C), No Immediate Frost`,
      adviceAr: `الصغرى اليوم وغداً حول ${minTodayTomorrow}°C. يُنصح بإغلاق فتحات التهوية قبل الغروب لحفظ دفء البيوت المحمية.${laterNoteAr}`,
      adviceEn: `Lows today and tomorrow near ${minTodayTomorrow}°C. Close greenhouse vents before sunset to retain daytime warmth.${laterNoteEn}`,
      keyMetricAr: `${minTodayTomorrow}°C صغرى`,
      keyMetricEn: `${minTodayTomorrow}°C low`,
      spokenClauseAr: `تميل الأجواء للبرودة ليلاً لتصل الصغرى إلى نحو ${minTodayTomorrow} درجة مئوية دون صقيع مباشر اليوم وغداً، ويُنصح بإغلاق فتحات التهوية قبل الغروب لحفظ دفء البيوت المحمية${laterSpokenAr}`,
      spokenClauseEn: `overnight temperatures turn cool around ${minTodayTomorrow} degrees Celsius with no immediate frost today or tomorrow. Close greenhouse vents before sunset to retain warmth${laterSpokenEn}`,
      isAlert: laterFrostMin !== null,
    };
  } else {
    const laterNoteAr =
      laterFrostMin !== null
        ? ` مع التنبيه إلى انخفاض مرتقب لاحقاً هذا الأسبوع نحو ${laterFrostMin}°C.`
        : '';
    const laterNoteEn =
      laterFrostMin !== null
        ? ` Note that temperatures later this week may dip toward ${laterFrostMin}°C.`
        : '';
    const laterSpokenAr =
      laterFrostMin !== null
        ? `، مع التنبيه إلى انخفاض مرتقب لاحقاً هذا الأسبوع نحو ${laterFrostMin} درجة مئوية`
        : '';
    const laterSpokenEn =
      laterFrostMin !== null
        ? `. Note that temperatures later this week may dip toward ${laterFrostMin} degrees Celsius`
        : '';
    nighttime = {
      kind: 'safe',
      period: 'nighttime',
      periodLabelAr: 'انخفاض الحرارة ليلاً',
      periodLabelEn: 'Overnight & Frost',
      badgeAr: 'ليل مستقر وآمن',
      badgeEn: 'Safe Mild Night',
      titleAr: `نطاق حراري ليلي آمن (${minTodayTomorrow}°C)`,
      titleEn: `Safe Overnight Temperatures (${minTodayTomorrow}°C)`,
      adviceAr: `لا يوجد خطر صقيع اليوم أو غداً مع حرارة صغرى معتدلة تقارب ${minTodayTomorrow}°C.${laterNoteAr}`,
      adviceEn: `No frost risk today or tomorrow, with mild overnight lows around ${minTodayTomorrow}°C.${laterNoteEn}`,
      keyMetricAr: `${minTodayTomorrow}°C صغرى`,
      keyMetricEn: `${minTodayTomorrow}°C low`,
      spokenClauseAr: `الحرارة الصغرى مستقرة وآمنة اليوم وغداً حول ${minTodayTomorrow} درجة مئوية دون خطر صقيع${laterSpokenAr}`,
      spokenClauseEn: `overnight lows remain mild and safe today and tomorrow near ${minTodayTomorrow} degrees Celsius with no frost risk${laterSpokenEn}`,
      isAlert: laterFrostMin !== null,
    };
  }

  // Backward-compatible priority reflects the highest-severity active warning
  const priority: ClimateBriefingPriority =
    nighttime.kind === 'frost_critical' || nighttime.kind === 'frost_risk'
      ? 'frost'
      : daytime.kind;

  const badgeAr =
    daytime.isAlert && nighttime.isAlert
      ? `${daytime.badgeAr} · ${nighttime.badgeAr}`
      : nighttime.isAlert
        ? nighttime.badgeAr
        : daytime.badgeAr;

  const badgeEn =
    daytime.isAlert && nighttime.isAlert
      ? `${daytime.badgeEn} · ${nighttime.badgeEn}`
      : nighttime.isAlert
        ? nighttime.badgeEn
        : daytime.badgeEn;

  return {
    priority,
    daytime,
    nighttime,
    badgeAr,
    badgeEn,
    summaryAr: `نهاراً: ${daytime.adviceAr} ليلاً: ${nighttime.adviceAr}`,
    summaryEn: `Daytime: ${daytime.adviceEn} Overnight: ${nighttime.adviceEn}`,
    keyMetricAr: `${daytime.keyMetricAr} · ${nighttime.keyMetricAr}`,
    keyMetricEn: `${daytime.keyMetricEn} · ${nighttime.keyMetricEn}`,
    spokenTextAr: `${openingAr} أولاً خلال النهار والجو العام، ${daytime.spokenClauseAr}. وثانياً خلال الليل وانخفاض الحرارة، ${nighttime.spokenClauseAr}. ${closingAr}`,
    spokenTextEn: `${openingEn} First, during the day, ${daytime.spokenClauseEn}. Second, overnight, ${nighttime.spokenClauseEn}. ${closingEn}`,
  };
}
