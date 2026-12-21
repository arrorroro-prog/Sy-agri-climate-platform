export type ElsoApplicationType = 'greenhouse_heating' | 'cold_storage' | 'irrigation_pumps';

export interface ElsoGovernorateClimate2021_2025 {
  governorateId: string;
  avgPeakSunHours: number; // 2021-2025 mean daily kWh/m2
  worstCaseSunHours: number; // 2021-2025 winter/storm minimum kWh/m2
  avgDaytimeTempC: number; // 2021-2025 annual daytime mean °C
  peakSummerTempC: number; // 2021-2025 peak summer ambient °C
  soilingLossPct: number; // Regional dust/particulate derating %
  maxCloudyDays: number; // Worst-case consecutive overcast days (2021-2025)
  seasonalSolar: [number, number, number, number]; // [Winter, Spring, Summer, Autumn] kWh/m2
  seasonalTempC: [number, number, number, number]; // [Winter, Spring, Summer, Autumn] °C
}

export interface ElsoApplicationProfile {
  id: ElsoApplicationType;
  labelAr: string;
  labelEn: string;
  defaultLoadKw: number;
  defaultHours: number;
  nightShare: number; // Fraction of load running outside peak sun hours
  safetyMargin: number; // ELSO weather & aging safety multiplier
  surgeMultiplier: number; // Inductive/compressor/pump startup surge for inverter sizing
  criticalModeAr: string;
  criticalModeEn: string;
}

export interface ElsoSizingResult {
  dailyEnergyKwh: number;
  thermalLossPct: number;
  cellOperatingTempC: number;
  bosLossPct: number;
  totalDeratingPct: number;
  nominalPvKwp: number;
  actualPvKwp: number;
  thermalCompensationKwp: number;
  nominalBatteryKwh: number;
  safeBatteryKwh: number;
  safetyDeltaKwh: number;
  recommendedInverterKva: number;
  autonomyDaysUsed: number;
  optimalTiltDeg: number;
  seasonalBreakdown: {
    seasonKey: 'winter' | 'spring' | 'summer' | 'autumn';
    labelAr: string;
    labelEn: string;
    solarKwh: number;
    thermalLossPct: number;
    effectiveYieldPct: number;
  }[];
  recommendationAr: string;
  recommendationEn: string;
}

export const ELSO_APPLICATIONS: Record<ElsoApplicationType, ElsoApplicationProfile> = {
  greenhouse_heating: {
    id: 'greenhouse_heating',
    labelAr: 'تدفئة بيوت بلاستيكية',
    labelEn: 'Greenhouse Heating',
    defaultLoadKw: 12,
    defaultHours: 10,
    nightShare: 0.78,
    safetyMargin: 1.28,
    surgeMultiplier: 1.2,
    criticalModeAr: 'حمل ليلي شتوي حرج لمنع الصقيع',
    criticalModeEn: 'Critical winter night load for frost protection',
  },
  cold_storage: {
    id: 'cold_storage',
    labelAr: 'مخازن تبريد زراعية',
    labelEn: 'Agricultural Cold Storage',
    defaultLoadKw: 18,
    defaultHours: 16,
    nightShare: 0.56,
    safetyMargin: 1.32,
    surgeMultiplier: 1.35,
    criticalModeAr: 'تشغيل مستمر مع معامل إقلاع ضواغط التبريد',
    criticalModeEn: 'Continuous thermal retention with compressor surge margin',
  },
  irrigation_pumps: {
    id: 'irrigation_pumps',
    labelAr: 'مضخات ري بالطاقة الشمسية',
    labelEn: 'Solar Irrigation Pumps',
    defaultLoadKw: 15,
    defaultHours: 7,
    nightShare: 0.25,
    safetyMargin: 1.18,
    surgeMultiplier: 1.25,
    criticalModeAr: 'تزامن نهاري مع دعم بطاريات لتثبيت ضغط التنقيط',
    criticalModeEn: 'Daytime solar sync with buffer storage for drip pressure stability',
  },
};

// 2021-2025 Syrian Governorates Climatological Dataset for ELSO Sizing
export const ELSO_CLIMATE_2021_2025: Record<string, ElsoGovernorateClimate2021_2025> = {
  latakia: {
    governorateId: 'latakia',
    avgPeakSunHours: 5.15,
    worstCaseSunHours: 2.35,
    avgDaytimeTempC: 22.8,
    peakSummerTempC: 33.5,
    soilingLossPct: 2.2,
    maxConsecutiveCloudyDays: 3.0,
    maxCloudyDays: 3.0,
    seasonalSolar: [2.75, 5.55, 7.25, 4.95],
    seasonalTempC: [13.5, 20.5, 31.0, 23.0],
  } as ElsoGovernorateClimate2021_2025 & { maxConsecutiveCloudyDays?: number },
  tartus: {
    governorateId: 'tartus',
    avgPeakSunHours: 5.2,
    worstCaseSunHours: 2.4,
    avgDaytimeTempC: 23.1,
    peakSummerTempC: 33.8,
    soilingLossPct: 2.2,
    maxCloudyDays: 3.0,
    seasonalSolar: [2.8, 5.6, 7.3, 5.05],
    seasonalTempC: [14.0, 21.0, 31.2, 23.5],
  },
  idlib: {
    governorateId: 'idlib',
    avgPeakSunHours: 5.38,
    worstCaseSunHours: 2.45,
    avgDaytimeTempC: 22.5,
    peakSummerTempC: 38.2,
    soilingLossPct: 3.4,
    maxCloudyDays: 2.6,
    seasonalSolar: [2.65, 5.75, 7.65, 5.15],
    seasonalTempC: [10.0, 20.2, 34.5, 22.5],
  },
  aleppo: {
    governorateId: 'aleppo',
    avgPeakSunHours: 5.58,
    worstCaseSunHours: 2.6,
    avgDaytimeTempC: 23.4,
    peakSummerTempC: 41.2,
    soilingLossPct: 4.2,
    maxCloudyDays: 2.3,
    seasonalSolar: [2.75, 5.95, 7.9, 5.35],
    seasonalTempC: [9.5, 21.0, 37.0, 23.0],
  },
  hama: {
    governorateId: 'hama',
    avgPeakSunHours: 5.68,
    worstCaseSunHours: 2.7,
    avgDaytimeTempC: 24.0,
    peakSummerTempC: 41.5,
    soilingLossPct: 3.8,
    maxCloudyDays: 2.2,
    seasonalSolar: [2.9, 6.05, 8.0, 5.45],
    seasonalTempC: [10.5, 21.8, 37.5, 23.8],
  },
  homs: {
    governorateId: 'homs',
    avgPeakSunHours: 5.92,
    worstCaseSunHours: 2.95,
    avgDaytimeTempC: 23.2,
    peakSummerTempC: 39.4,
    soilingLossPct: 3.9,
    maxCloudyDays: 2.0,
    seasonalSolar: [3.2, 6.3, 8.2, 5.65],
    seasonalTempC: [10.0, 20.8, 35.5, 23.0],
  },
  raqqa: {
    governorateId: 'raqqa',
    avgPeakSunHours: 6.12,
    worstCaseSunHours: 3.15,
    avgDaytimeTempC: 25.8,
    peakSummerTempC: 44.5,
    soilingLossPct: 5.4,
    maxCloudyDays: 1.75,
    seasonalSolar: [3.25, 6.45, 8.45, 5.85],
    seasonalTempC: [11.2, 23.5, 40.8, 25.2],
  },
  hasakah: {
    governorateId: 'hasakah',
    avgPeakSunHours: 5.98,
    worstCaseSunHours: 2.95,
    avgDaytimeTempC: 25.1,
    peakSummerTempC: 44.8,
    soilingLossPct: 5.2,
    maxCloudyDays: 1.9,
    seasonalSolar: [3.05, 6.25, 8.35, 5.75],
    seasonalTempC: [9.8, 22.8, 41.2, 24.5],
  },
  deir_ez_zor: {
    governorateId: 'deir_ez_zor',
    avgPeakSunHours: 6.28,
    worstCaseSunHours: 3.35,
    avgDaytimeTempC: 26.8,
    peakSummerTempC: 45.6,
    soilingLossPct: 5.8,
    maxCloudyDays: 1.6,
    seasonalSolar: [3.45, 6.65, 8.65, 6.05],
    seasonalTempC: [12.5, 24.8, 42.2, 26.4],
  },
  rif_dimashq: {
    governorateId: 'rif_dimashq',
    avgPeakSunHours: 5.88,
    worstCaseSunHours: 3.05,
    avgDaytimeTempC: 22.4,
    peakSummerTempC: 39.2,
    soilingLossPct: 3.5,
    maxCloudyDays: 2.0,
    seasonalSolar: [3.3, 6.25, 8.1, 5.55],
    seasonalTempC: [9.2, 20.5, 35.4, 22.2],
  },
  damascus: {
    governorateId: 'damascus',
    avgPeakSunHours: 5.85,
    worstCaseSunHours: 3.05,
    avgDaytimeTempC: 23.0,
    peakSummerTempC: 39.8,
    soilingLossPct: 3.7,
    maxCloudyDays: 2.0,
    seasonalSolar: [3.25, 6.2, 8.05, 5.55],
    seasonalTempC: [10.0, 21.2, 36.2, 23.0],
  },
  quneitra: {
    governorateId: 'quneitra',
    avgPeakSunHours: 5.45,
    worstCaseSunHours: 2.55,
    avgDaytimeTempC: 20.2,
    peakSummerTempC: 34.8,
    soilingLossPct: 2.4,
    maxCloudyDays: 2.8,
    seasonalSolar: [2.85, 5.85, 7.65, 5.15],
    seasonalTempC: [8.0, 17.8, 30.8, 20.4],
  },
  daraa: {
    governorateId: 'daraa',
    avgPeakSunHours: 5.95,
    worstCaseSunHours: 3.1,
    avgDaytimeTempC: 23.8,
    peakSummerTempC: 39.6,
    soilingLossPct: 3.6,
    maxCloudyDays: 1.9,
    seasonalSolar: [3.35, 6.35, 8.2, 5.65],
    seasonalTempC: [11.4, 21.8, 35.8, 23.6],
  },
  suwayda: {
    governorateId: 'suwayda',
    avgPeakSunHours: 5.98,
    worstCaseSunHours: 3.05,
    avgDaytimeTempC: 21.4,
    peakSummerTempC: 35.8,
    soilingLossPct: 3.1,
    maxCloudyDays: 2.1,
    seasonalSolar: [3.3, 6.35, 8.25, 5.7],
    seasonalTempC: [8.8, 19.2, 32.0, 21.6],
  },
};

export function estimatePumpLoadKwFromArea(areaDunams: number): number {
  if (!Number.isFinite(areaDunams) || areaDunams <= 0) {
    return ELSO_APPLICATIONS.irrigation_pumps.defaultLoadKw;
  }
  const rawKw = areaDunams * 0.45;
  const roundedHalf = Math.round(rawKw * 2) / 2;
  return Math.max(1, Math.min(500, roundedHalf));
}

export function calculateElsoSizing(
  governorateId: string,
  govNameAr: string,
  govNameEn: string,
  govLat: number,
  applicationId: ElsoApplicationType,
  loadKw: number,
  operatingHours: number
): ElsoSizingResult {
  const climate = ELSO_CLIMATE_2021_2025[governorateId] || ELSO_CLIMATE_2021_2025.damascus;
  const app = ELSO_APPLICATIONS[applicationId];

  const safeLoad = Math.max(0.5, Math.min(500, loadKw));
  const safeHours = Math.max(1, Math.min(24, operatingHours));
  const dailyEnergyKwh = Number((safeLoad * safeHours).toFixed(2));

  // Effective PV cell temperature under Syrian daytime irradiance (NOCT thermal rise +24.5°C)
  // For summer-heavy loads (cold storage / irrigation) we weight peak summer temperature more heavily
  const effectiveAmbientTempC =
    applicationId === 'cold_storage'
      ? climate.avgDaytimeTempC * 0.45 + climate.peakSummerTempC * 0.55
      : applicationId === 'irrigation_pumps'
        ? climate.avgDaytimeTempC * 0.55 + climate.peakSummerTempC * 0.45
        : climate.avgDaytimeTempC * 0.75 + climate.peakSummerTempC * 0.25;

  const cellOperatingTempC = Number((effectiveAmbientTempC + 24.5).toFixed(1));

  // Monocrystalline silicon thermal power coefficient: -0.38% per °C above 25°C STC + regional dust/soiling loss
  const thermalOnlyLossPct = Math.max(2.5, (cellOperatingTempC - 25) * 0.38);
  const thermalLossPct = Number((thermalOnlyLossPct + climate.soilingLossPct).toFixed(1));
  const bosLossPct = 8.0; // Inverter, MPPT & DC cable losses
  const totalDeratingPct = Number(
    (100 - (1 - thermalLossPct / 100) * (1 - bosLossPct / 100) * 100).toFixed(1)
  );

  // PV Sizing: Nominal vs ELSO Thermal-Compensated Capacity
  const effectiveEfficiency = (1 - thermalLossPct / 100) * (1 - bosLossPct / 100);
  const designSolarHours =
    applicationId === 'greenhouse_heating'
      ? climate.avgPeakSunHours * 0.72 + climate.worstCaseSunHours * 0.28
      : climate.avgPeakSunHours;

  const nominalPvKwp = Number((dailyEnergyKwh / (designSolarHours * 0.92)).toFixed(2));
  const actualPvKwp = Number((dailyEnergyKwh / (designSolarHours * effectiveEfficiency)).toFixed(2));
  const thermalCompensationKwp = Number(Math.max(0.1, actualPvKwp - nominalPvKwp).toFixed(2));

  // Battery Safety Scaling (LiFePO4 DoD = 80%, Round-trip eff = 92%)
  const batteryFactor = 0.8 * 0.92;
  const nominalBatteryKwh = Number(((dailyEnergyKwh * app.nightShare) / batteryFactor).toFixed(1));

  const autonomyDaysUsed =
    applicationId === 'irrigation_pumps'
      ? Number(Math.max(1.2, climate.maxCloudyDays * 0.65).toFixed(2))
      : climate.maxCloudyDays;

  // Worst-case energy deficit factor based on 2021-2025 lowest solar streak
  const worstCaseGapRatio = Math.max(
    0.35,
    1 - climate.worstCaseSunHours / climate.avgPeakSunHours
  );
  const safeBatteryKwh = Number(
    (
      (dailyEnergyKwh *
        (app.nightShare + (autonomyDaysUsed - 1) * worstCaseGapRatio) *
        app.safetyMargin) /
      batteryFactor
    ).toFixed(1)
  );
  const safetyDeltaKwh = Number(Math.max(0, safeBatteryKwh - nominalBatteryKwh).toFixed(1));

  const recommendedInverterKva = Number((safeLoad * app.surgeMultiplier * 1.15).toFixed(1));
  const optimalTiltDeg =
    applicationId === 'greenhouse_heating'
      ? Math.round(govLat + 8)
      : Math.round(govLat - 2);

  const seasons: Array<{
    seasonKey: 'winter' | 'spring' | 'summer' | 'autumn';
    labelAr: string;
    labelEn: string;
    idx: number;
  }> = [
    { seasonKey: 'winter', labelAr: 'الشتاء', labelEn: 'Winter', idx: 0 },
    { seasonKey: 'spring', labelAr: 'الربيع', labelEn: 'Spring', idx: 1 },
    { seasonKey: 'summer', labelAr: 'الصيف', labelEn: 'Summer', idx: 2 },
    { seasonKey: 'autumn', labelAr: 'الخريف', labelEn: 'Autumn', idx: 3 },
  ];

  const seasonalBreakdown = seasons.map((s) => {
    const sSolar = climate.seasonalSolar[s.idx];
    const sCellTemp = climate.seasonalTempC[s.idx] + 24.5;
    const sLoss = Number(
      (Math.max(1.5, (sCellTemp - 25) * 0.38) + climate.soilingLossPct).toFixed(1)
    );
    return {
      seasonKey: s.seasonKey,
      labelAr: s.labelAr,
      labelEn: s.labelEn,
      solarKwh: sSolar,
      thermalLossPct: sLoss,
      effectiveYieldPct: Number((100 - sLoss).toFixed(1)),
    };
  });

  const recommendationAr =
    `في محافظة ${govNameAr} ولتشغيل "${app.labelAr}" بحمل ${safeLoad} kW لمدة ${safeHours} ساعات يومياً (${dailyEnergyKwh} kWh/يوم)، يُوصى بتركيب مصفوفة شمسية بقدرة فعلية ${actualPvKwp} kWp بزاوية ميل ${optimalTiltDeg}° لتعويض الفقد الحراري البالغ ${thermalLossPct}%، مع بنك بطاريات LiFePO4 بسعة آمنة ${safeBatteryKwh} kWh ومغيّر طاقة ${recommendedInverterKva} kVA لضمان استمرارية التشغيل خلال ${autonomyDaysUsed} أيام غائمة متتالية حسب سجل 2021–2025.`;

  const recommendationEn =
    `In ${govNameEn} for "${app.labelEn}" (${safeLoad} kW × ${safeHours} h/day = ${dailyEnergyKwh} kWh/day), install an actual PV array of ${actualPvKwp} kWp tilted at ${optimalTiltDeg}° to offset the ${thermalLossPct}% thermal & soiling derating, paired with a ${safeBatteryKwh} kWh LiFePO4 safety-scaled battery bank and ${recommendedInverterKva} kVA inverter for uninterrupted operation across ${autonomyDaysUsed} consecutive cloudy days (2021–2025 baseline).`;

  return {
    dailyEnergyKwh,
    thermalLossPct,
    cellOperatingTempC,
    bosLossPct,
    totalDeratingPct,
    nominalPvKwp,
    actualPvKwp,
    thermalCompensationKwp,
    nominalBatteryKwh,
    safeBatteryKwh,
    safetyDeltaKwh,
    recommendedInverterKva,
    autonomyDaysUsed,
    optimalTiltDeg,
    seasonalBreakdown,
    recommendationAr,
    recommendationEn,
  };
}
