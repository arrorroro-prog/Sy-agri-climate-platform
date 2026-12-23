import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  DollarSign,
  Fuel,
  Leaf,
  Scale,
  Sun,
  TrendingUp,
} from 'lucide-react';
import { FinancialRecord, Language } from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';

interface AdminFinancialCalculatorsProps {
  lang: Language;
  financialRecords: FinancialRecord[];
  exchangeRateSyp?: number;
}

type CropPresetId =
  | 'wheat_barley'
  | 'cotton'
  | 'citrus'
  | 'olives'
  | 'greenhouse_veg'
  | 'potato'
  | 'legumes'
  | 'pistachio_fruits'
  | 'custom';

type AreaUnitId = 'dunam' | 'hectare' | 'greenhouse';
type EnergySourceId = 'diesel' | 'solar';
type InputCurrency = 'usd' | 'syp';

interface CropPreset {
  id: CropPresetId;
  ar: string;
  en: string;
  defaultUnit: AreaUnitId;
  /** Default estimated costs (USD) & expected yield (kg) per defaultUnit */
  prepUsd: number;
  fertUsd: number;
  energyDieselUsd: number;
  energySolarUsd: number;
  harvestUsd: number;
  yieldKg: number;
  wastePct: number;
}

const CROP_PRESETS: CropPreset[] = [
  {
    id: 'wheat_barley',
    ar: 'قمح وشعير',
    en: 'Wheat & Barley',
    defaultUnit: 'dunam',
    prepUsd: 35,
    fertUsd: 30,
    energyDieselUsd: 40,
    energySolarUsd: 12,
    harvestUsd: 25,
    yieldKg: 350,
    wastePct: 4,
  },
  {
    id: 'cotton',
    ar: 'قطن',
    en: 'Cotton',
    defaultUnit: 'dunam',
    prepUsd: 50,
    fertUsd: 55,
    energyDieselUsd: 95,
    energySolarUsd: 28,
    harvestUsd: 60,
    yieldKg: 320,
    wastePct: 5,
  },
  {
    id: 'citrus',
    ar: 'حمضيات',
    en: 'Citrus',
    defaultUnit: 'dunam',
    prepUsd: 40,
    fertUsd: 75,
    energyDieselUsd: 80,
    energySolarUsd: 22,
    harvestUsd: 65,
    yieldKg: 2500,
    wastePct: 8,
  },
  {
    id: 'olives',
    ar: 'زيتون',
    en: 'Olives',
    defaultUnit: 'dunam',
    prepUsd: 25,
    fertUsd: 45,
    energyDieselUsd: 35,
    energySolarUsd: 10,
    harvestUsd: 55,
    yieldKg: 600,
    wastePct: 5,
  },
  {
    id: 'greenhouse_veg',
    ar: 'خضار بيوت محمية [بندورة/خيار]',
    en: 'Greenhouse Vegetables [Tomato/Cucumber]',
    defaultUnit: 'greenhouse',
    prepUsd: 420,
    fertUsd: 380,
    energyDieselUsd: 320,
    energySolarUsd: 95,
    harvestUsd: 240,
    yieldKg: 5500,
    wastePct: 10,
  },
  {
    id: 'potato',
    ar: 'بطاطا',
    en: 'Potato',
    defaultUnit: 'dunam',
    prepUsd: 180,
    fertUsd: 95,
    energyDieselUsd: 75,
    energySolarUsd: 22,
    harvestUsd: 70,
    yieldKg: 2200,
    wastePct: 7,
  },
  {
    id: 'legumes',
    ar: 'بقوليات',
    en: 'Legumes',
    defaultUnit: 'dunam',
    prepUsd: 40,
    fertUsd: 25,
    energyDieselUsd: 30,
    energySolarUsd: 10,
    harvestUsd: 30,
    yieldKg: 240,
    wastePct: 5,
  },
  {
    id: 'pistachio_fruits',
    ar: 'فستق حلبي وأشجار مثمرة',
    en: 'Pistachio & Fruit Trees',
    defaultUnit: 'dunam',
    prepUsd: 45,
    fertUsd: 65,
    energyDieselUsd: 50,
    energySolarUsd: 16,
    harvestUsd: 70,
    yieldKg: 450,
    wastePct: 6,
  },
  {
    id: 'custom',
    ar: 'محصول مخصص',
    en: 'Custom Crop',
    defaultUnit: 'dunam',
    prepUsd: 60,
    fertUsd: 50,
    energyDieselUsd: 60,
    energySolarUsd: 18,
    harvestUsd: 45,
    yieldKg: 1000,
    wastePct: 6,
  },
];

const AREA_UNITS: Record<AreaUnitId, { ar: string; en: string; factorFromDunam: number }> = {
  dunam: { ar: 'دونم (1000 م²)', en: 'Dunam (1,000 m²)', factorFromDunam: 1 },
  hectare: { ar: 'هكتار (10 دونم)', en: 'Hectare (10 Dunams)', factorFromDunam: 10 },
  greenhouse: { ar: 'بيت بلاستيكي', en: 'Greenhouse', factorFromDunam: 1 },
};

function formatUsd(val: number, decimals = 2): string {
  if (!Number.isFinite(val)) return '$0';
  return `$${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: Math.abs(val) < 1 && val !== 0 ? 3 : val % 1 === 0 ? 0 : decimals,
    maximumFractionDigits: Math.abs(val) < 1 && val !== 0 ? 3 : decimals,
  }).format(val)}`;
}

function formatSyp(val: number, isAr: boolean): string {
  if (!Number.isFinite(val)) return isAr ? '0 ل.س جديدة' : '0 New SYP';
  const rounded = Math.abs(val) < 10 && val !== 0 ? Number(val.toFixed(2)) : Math.round(val);
  return `${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: Math.abs(val) < 10 && val !== 0 ? 2 : 0,
  }).format(rounded)} ${isAr ? 'ل.س جديدة' : 'New SYP'}`;
}

export const AdminFinancialCalculators: React.FC<AdminFinancialCalculatorsProps> = ({
  lang,
  financialRecords,
  exchangeRateSyp = 145,
}) => {
  const isAr = lang === 'ar';
  const [rateInput, setRateInput] = useState<string>(
    String(exchangeRateSyp > 0 ? exchangeRateSyp : 145)
  );

  React.useEffect(() => {
    if (exchangeRateSyp > 0) {
      setRateInput(String(exchangeRateSyp));
    }
  }, [exchangeRateSyp]);

  const fxRate = useMemo(() => {
    const parsed = Number(rateInput);
    return Number.isFinite(parsed) && parsed > 0 && parsed <= 1_000_000 ? parsed : 145;
  }, [rateInput]);

  // --- Calculator 1: Universal Syrian Crop Pricing ---
  const [govId, setGovId] = useState<string>('latakia');
  const [cropId, setCropId] = useState<CropPresetId>('citrus');
  const [customCropName, setCustomCropName] = useState<string>('');
  const [areaUnit, setAreaUnit] = useState<AreaUnitId>('dunam');
  const [energySource, setEnergySource] = useState<EnergySourceId>('solar');
  const [cropCurrency, setCropCurrency] = useState<InputCurrency>('usd');

  const initialPreset = CROP_PRESETS.find((c) => c.id === 'citrus')!;
  const [prepCost, setPrepCost] = useState<string>(String(initialPreset.prepUsd));
  const [fertCost, setFertCost] = useState<string>(String(initialPreset.fertUsd));
  const [energyCost, setEnergyCost] = useState<string>(String(initialPreset.energySolarUsd));
  const [harvestCost, setHarvestCost] = useState<string>(String(initialPreset.harvestUsd));
  const [expectedYieldKg, setExpectedYieldKg] = useState<string>(String(initialPreset.yieldKg));
  const [wastePct, setWastePct] = useState<string>(String(initialPreset.wastePct));
  const [commissionPct, setCommissionPct] = useState<string>('3');
  const [profitMarginPct, setProfitMarginPct] = useState<string>('20');

  const applyPresetValues = (
    nextCropId: CropPresetId,
    nextUnit: AreaUnitId,
    nextEnergy: EnergySourceId,
    curr: InputCurrency
  ) => {
    const preset = CROP_PRESETS.find((c) => c.id === nextCropId) || CROP_PRESETS[0];
    const mult =
      nextUnit === 'hectare' && preset.defaultUnit !== 'greenhouse'
        ? 10
        : nextUnit === 'dunam' && preset.defaultUnit === 'hectare'
          ? 0.1
          : 1;
    const toCurr = (usd: number) => {
      const scaled = usd * mult;
      return curr === 'syp' ? String(Math.round(scaled * fxRate)) : String(Number(scaled.toFixed(2)));
    };
    setPrepCost(toCurr(preset.prepUsd));
    setFertCost(toCurr(preset.fertUsd));
    setEnergyCost(
      toCurr(nextEnergy === 'solar' ? preset.energySolarUsd : preset.energyDieselUsd)
    );
    setHarvestCost(toCurr(preset.harvestUsd));
    setExpectedYieldKg(String(Math.round(preset.yieldKg * mult)));
    setWastePct(String(preset.wastePct));
  };

  const handleCropChange = (nextCropId: CropPresetId) => {
    setCropId(nextCropId);
    const preset = CROP_PRESETS.find((c) => c.id === nextCropId) || CROP_PRESETS[0];
    setAreaUnit(preset.defaultUnit);
    applyPresetValues(nextCropId, preset.defaultUnit, energySource, cropCurrency);
  };

  const handleUnitChange = (nextUnit: AreaUnitId) => {
    setAreaUnit(nextUnit);
    applyPresetValues(cropId, nextUnit, energySource, cropCurrency);
  };

  const handleEnergyChange = (nextEnergy: EnergySourceId) => {
    setEnergySource(nextEnergy);
    const preset = CROP_PRESETS.find((c) => c.id === cropId) || CROP_PRESETS[0];
    const mult =
      areaUnit === 'hectare' && preset.defaultUnit !== 'greenhouse' ? 10 : 1;
    const baseUsd =
      (nextEnergy === 'solar' ? preset.energySolarUsd : preset.energyDieselUsd) * mult;
    setEnergyCost(
      cropCurrency === 'syp'
        ? String(Math.round(baseUsd * fxRate))
        : String(Number(baseUsd.toFixed(2)))
    );
  };

  const handleCropCurrencySwitch = (nextCurr: InputCurrency) => {
    if (nextCurr === cropCurrency) return;
    const conv = (raw: string) => {
      const num = Number(raw);
      if (!Number.isFinite(num) || num <= 0) return raw;
      return nextCurr === 'syp'
        ? String(Math.round(num * fxRate))
        : String(Number((num / fxRate).toFixed(2)));
    };
    setPrepCost(conv(prepCost));
    setFertCost(conv(fertCost));
    setEnergyCost(conv(energyCost));
    setHarvestCost(conv(harvestCost));
    setCropCurrency(nextCurr);
  };

  const cropCalc = useMemo(() => {
    const toUsd = (raw: string) => {
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) return 0;
      return cropCurrency === 'syp' ? n / fxRate : n;
    };

    const prepUsd = toUsd(prepCost);
    const fertUsd = toUsd(fertCost);
    const energyUsd = toUsd(energyCost);
    const harvestUsd = toUsd(harvestCost);
    const totalCostUsd = prepUsd + fertUsd + energyUsd + harvestUsd;

    const rawYield = Math.max(0, Number(expectedYieldKg) || 0);
    const waste = Math.min(99, Math.max(0, Number(wastePct) || 0));
    const marketableYieldKg = rawYield * (1 - waste / 100);

    const comm = Math.max(0, Number(commissionPct) || 0);
    const margin = Math.max(0, Number(profitMarginPct) || 0);
    const totalDeductionPct = comm + margin;
    const validDivisor = totalDeductionPct < 100;
    const divisor = validDivisor ? 1 - totalDeductionPct / 100 : 0;

    // Exact reverse-division pricing equation: Total Cost ÷ (1 - (Commission% + ProfitMargin%))
    const fairTotalRevenueUsd = validDivisor && divisor > 0 ? totalCostUsd / divisor : 0;
    const costPerKgUsd = marketableYieldKg > 0 ? totalCostUsd / marketableYieldKg : 0;
    const fairPricePerKgUsd =
      marketableYieldKg > 0 && validDivisor ? fairTotalRevenueUsd / marketableYieldKg : 0;
    const commissionUsd = validDivisor ? fairTotalRevenueUsd * (comm / 100) : 0;
    const netProfitUsd = validDivisor ? fairTotalRevenueUsd * (margin / 100) : 0;
    const netProfitPerKgUsd =
      marketableYieldKg > 0 && validDivisor ? netProfitUsd / marketableYieldKg : 0;

    return {
      prepUsd,
      fertUsd,
      energyUsd,
      harvestUsd,
      totalCostUsd,
      rawYield,
      waste,
      marketableYieldKg,
      comm,
      margin,
      totalDeductionPct,
      validDivisor,
      fairTotalRevenueUsd,
      costPerKgUsd,
      fairPricePerKgUsd,
      commissionUsd,
      netProfitUsd,
      netProfitPerKgUsd,
    };
  }, [
    prepCost,
    fertCost,
    energyCost,
    harvestCost,
    expectedYieldKg,
    wastePct,
    commissionPct,
    profitMarginPct,
    cropCurrency,
    fxRate,
  ]);

  // --- Calculator 2: Break-Even Point Calculator ---
  const [beCurrency, setBeCurrency] = useState<InputCurrency>('usd');
  const [fixedCostsInput, setFixedCostsInput] = useState<string>('1200');
  const [unitPriceInput, setUnitPriceInput] = useState<string>('0.65');
  const [variableCostInput, setVariableCostInput] = useState<string>('0.40');

  const handleLoadCurrentMonthExpenses = () => {
    const nowMonth = new Date().toISOString().slice(0, 7);
    let totalUsd = 0;
    let totalSyp = 0;
    for (const r of financialRecords) {
      if (r.recordType === 'expense' && r.monthKey === nowMonth) {
        totalUsd += Number(r.amountUsd) || 0;
        totalSyp += Number(r.amountSyp) || 0;
      }
    }
    const combinedUsd = totalUsd > 0 ? totalUsd : totalSyp / fxRate;
    if (combinedUsd > 0) {
      setFixedCostsInput(
        beCurrency === 'syp'
          ? String(Math.round(combinedUsd * fxRate))
          : String(Number(combinedUsd.toFixed(2)))
      );
    }
  };

  const handleBeCurrencySwitch = (nextCurr: InputCurrency) => {
    if (nextCurr === beCurrency) return;
    const conv = (raw: string, precision: number) => {
      const n = Number(raw);
      if (!Number.isFinite(n) || n <= 0) return raw;
      return nextCurr === 'syp'
        ? String(Number((n * fxRate).toFixed(precision === 3 ? 2 : 0)))
        : String(Number((n / fxRate).toFixed(precision)));
    };
    setFixedCostsInput(conv(fixedCostsInput, 2));
    setUnitPriceInput(conv(unitPriceInput, 3));
    setVariableCostInput(conv(variableCostInput, 3));
    setBeCurrency(nextCurr);
  };

  const breakEven = useMemo(() => {
    const toUsd = (raw: string) => {
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) return 0;
      return beCurrency === 'syp' ? n / fxRate : n;
    };
    const fixedUsd = toUsd(fixedCostsInput);
    const priceUsd = toUsd(unitPriceInput);
    const varUsd = toUsd(variableCostInput);
    const contributionMarginUsd = priceUsd - varUsd;
    const valid = fixedUsd > 0 && contributionMarginUsd > 0;
    const units = valid ? Math.ceil(fixedUsd / contributionMarginUsd) : 0;
    const revenueUsd = valid ? units * priceUsd : 0;
    const marginRatioPct = priceUsd > 0 ? (contributionMarginUsd / priceUsd) * 100 : 0;
    return {
      fixedUsd,
      priceUsd,
      varUsd,
      contributionMarginUsd,
      valid,
      units,
      revenueUsd,
      marginRatioPct,
    };
  }, [fixedCostsInput, unitPriceInput, variableCostInput, beCurrency, fxRate]);

  const selectedGov = getGovernorateById(govId);
  const activeCropMeta = CROP_PRESETS.find((c) => c.id === cropId) || CROP_PRESETS[0];
  const displayCropName =
    cropId === 'custom' && customCropName.trim()
      ? customCropName.trim()
      : isAr
        ? activeCropMeta.ar
        : activeCropMeta.en;

  const costParts = [
    { key: 'prep', label: isAr ? 'التجهيز والبذار' : 'Prep & Seeds', usd: cropCalc.prepUsd, color: 'bg-emerald-400' },
    { key: 'fert', label: isAr ? 'الأسمدة والمبيدات' : 'Fertilizers', usd: cropCalc.fertUsd, color: 'bg-cyan-400' },
    { key: 'energy', label: isAr ? 'الري والطاقة' : 'Irrigation & Energy', usd: cropCalc.energyUsd, color: 'bg-amber-400' },
    { key: 'harvest', label: isAr ? 'القطاف والنقل' : 'Harvest & Transport', usd: cropCalc.harvestUsd, color: 'bg-purple-400' },
  ];

  const inputCls =
    'w-full h-9 px-3 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-mono-tabular font-bold text-white focus:outline-none focus:border-amber-300';
  const selectCls =
    'w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-bold text-white focus:outline-none focus:border-amber-300';
  const labelCls = 'block text-[11px] font-bold text-emerald-200 mb-1';

  return (
    <section className="rounded-2xl bg-[#042316]/90 border border-amber-400/35 p-4 sm:p-5 space-y-5">
      {/* Section Header + Shared Exchange Rate */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
            <Calculator className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isAr
                ? 'أدوات الدراسة الاقتصادية التطبيقية · حسابات فورية بالعملتين'
                : 'Applied Managerial Economics · Dual-Currency Live Calculators'}
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-white">
            {isAr
              ? 'الحاسبات المالية والتسعير الديناميكي'
              : 'Financial Calculators & Dynamic Pricing'}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 border border-white/15 px-3 py-2 shrink-0">
          <DollarSign className="w-4 h-4 text-amber-300 shrink-0" />
          <label htmlFor="finance-calc-fx" className="text-[11px] font-bold text-emerald-100 whitespace-nowrap">
            {isAr ? 'سعر الصرف (ل.س جديدة / 1$):' : 'Rate (New SYP / $1):'}
          </label>
          <input
            id="finance-calc-fx"
            type="number"
            min="1"
            step="0.5"
            dir="ltr"
            value={rateInput}
            onChange={(e) => setRateInput(e.target.value)}
            className="w-24 h-8 px-2 rounded-lg bg-[#052E1C] border border-amber-400/40 text-xs font-mono-tabular font-bold text-amber-200 focus:outline-none focus:border-amber-300"
          />
        </div>
      </div>

      {/* 1. Universal Syrian Crop Pricing Calculator */}
      <div className="rounded-2xl bg-[#052E1C]/85 border border-emerald-400/25 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
              <Leaf className="w-4 h-4" />
            </span>
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-white">
                {isAr
                  ? '1. حاسبة تكاليف وتسعير المحاصيل السورية الشاملة'
                  : '1. Universal Syrian Crop Pricing Calculator'}
              </h4>
              <p className="text-[11px] text-white/65">
                {isAr
                  ? 'معادلة القسمة العكسية الدقيقة: التكلفة الكلية ÷ (1 − (العمولات% + هامش الربح%))'
                  : 'Exact reverse-division formula: Total Cost ÷ (1 − (Commission% + Profit Margin%))'}
              </p>
            </div>
          </div>

          {/* Input Currency Switch */}
          <div className="inline-flex rounded-lg bg-[#042316] border border-white/15 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => handleCropCurrencySwitch('usd')}
              className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                cropCurrency === 'usd' ? 'bg-amber-400 text-[#052E1C]' : 'text-white/75 hover:text-white'
              }`}
            >
              USD ($)
            </button>
            <button
              type="button"
              onClick={() => handleCropCurrencySwitch('syp')}
              className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                cropCurrency === 'syp' ? 'bg-amber-400 text-[#052E1C]' : 'text-white/75 hover:text-white'
              }`}
            >
              {isAr ? 'ل.س جديدة' : 'New SYP'}
            </button>
          </div>
        </div>

        {/* Row 1: Governorate, Crop, Unit, Energy */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className={labelCls}>{isAr ? 'المحافظة (14)' : 'Governorate (14)'}</label>
            <select value={govId} onChange={(e) => setGovId(e.target.value)} className={selectCls}>
              {SYRIA_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {isAr ? g.nameAr : g.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>{isAr ? 'نوع المحصول' : 'Crop Type'}</label>
            <select
              value={cropId}
              onChange={(e) => handleCropChange(e.target.value as CropPresetId)}
              className={selectCls}
            >
              {CROP_PRESETS.map((c) => (
                <option key={c.id} value={c.id}>
                  {isAr ? c.ar : c.en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>{isAr ? 'وحدة القياس' : 'Measurement Unit'}</label>
            <select
              value={areaUnit}
              onChange={(e) => handleUnitChange(e.target.value as AreaUnitId)}
              className={selectCls}
            >
              {(Object.keys(AREA_UNITS) as AreaUnitId[]).map((u) => (
                <option key={u} value={u}>
                  {isAr ? AREA_UNITS[u].ar : AREA_UNITS[u].en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>{isAr ? 'مصدر طاقة الري' : 'Irrigation Energy Source'}</label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleEnergyChange('diesel')}
                className={`h-9 rounded-lg border text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  energySource === 'diesel'
                    ? 'bg-amber-500/25 border-amber-300 text-amber-100'
                    : 'bg-[#042316] border-white/15 text-white/70 hover:text-white'
                }`}
              >
                <Fuel className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'مازوت' : 'Diesel'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleEnergyChange('solar')}
                className={`h-9 rounded-lg border text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  energySource === 'solar'
                    ? 'bg-emerald-500/25 border-emerald-300 text-emerald-100'
                    : 'bg-[#042316] border-white/15 text-white/70 hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'طاقة شمسية' : 'Solar'}</span>
              </button>
            </div>
          </div>

          {cropId === 'custom' && (
            <div className="sm:col-span-2 lg:col-span-4">
              <label className={labelCls}>{isAr ? 'اسم المحصول المخصص' : 'Custom Crop Name'}</label>
              <input
                type="text"
                maxLength={80}
                value={customCropName}
                onChange={(e) => setCustomCropName(e.target.value)}
                placeholder={isAr ? 'مثال: رمان / فراولة / زعفران...' : 'e.g. Pomegranate / Strawberry'}
                className="w-full h-9 px-3 rounded-lg bg-[#052E1C] border border-white/20 text-xs text-white focus:outline-none focus:border-amber-300"
              />
            </div>
          )}
        </div>

        {/* Row 2: Costs & Ratios */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className={labelCls}>
              {isAr
                ? `التجهيز والبذار / الشتول (${cropCurrency === 'usd' ? '$' : 'ل.س جديدة'})`
                : `Prep & Seeds (${cropCurrency.toUpperCase()})`}
            </label>
            <input
              type="number"
              min="0"
              step="any"
              dir="ltr"
              value={prepCost}
              onChange={(e) => setPrepCost(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>
              {isAr
                ? `الأسمدة والمبيدات (${cropCurrency === 'usd' ? '$' : 'ل.س جديدة'})`
                : `Fertilizers & Pesticides (${cropCurrency.toUpperCase()})`}
            </label>
            <input
              type="number"
              min="0"
              step="any"
              dir="ltr"
              value={fertCost}
              onChange={(e) => setFertCost(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>
              {isAr
                ? `الري والطاقة - ${energySource === 'solar' ? 'شمسية' : 'مازوت'} (${cropCurrency === 'usd' ? '$' : 'ل.س جديدة'})`
                : `Irrigation & Energy (${cropCurrency.toUpperCase()})`}
            </label>
            <input
              type="number"
              min="0"
              step="any"
              dir="ltr"
              value={energyCost}
              onChange={(e) => setEnergyCost(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>
              {isAr
                ? `القطاف / الحصاد والنقل (${cropCurrency === 'usd' ? '$' : 'ل.س جديدة'})`
                : `Harvest & Transport (${cropCurrency.toUpperCase()})`}
            </label>
            <input
              type="number"
              min="0"
              step="any"
              dir="ltr"
              value={harvestCost}
              onChange={(e) => setHarvestCost(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>
              {isAr ? 'الإنتاجية المتوقعة للوحدة (كغ)' : 'Expected Yield (kg / unit)'}
            </label>
            <input
              type="number"
              min="1"
              step="any"
              dir="ltr"
              value={expectedYieldKg}
              onChange={(e) => setExpectedYieldKg(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>
              {isAr ? 'نسبة الهدر والفاقد (%)' : 'Post-Harvest Waste (%)'}
            </label>
            <input
              type="number"
              min="0"
              max="95"
              step="0.5"
              dir="ltr"
              value={wastePct}
              onChange={(e) => setWastePct(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>
              {isAr ? 'نسبة العمولات (%)' : 'Commissions (%)'}
            </label>
            <input
              type="number"
              min="0"
              max="99"
              step="0.5"
              dir="ltr"
              value={commissionPct}
              onChange={(e) => setCommissionPct(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>
              {isAr ? 'هامش الربح المستهدف (%)' : 'Target Profit Margin (%)'}
            </label>
            <input
              type="number"
              min="0"
              max="99"
              step="0.5"
              dir="ltr"
              value={profitMarginPct}
              onChange={(e) => setProfitMarginPct(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        {/* Warning if commission + margin >= 100% */}
        {!cropCalc.validDivisor && (
          <div className="rounded-xl bg-rose-500/20 border border-rose-400/50 px-3.5 py-2.5 text-xs font-bold text-rose-100 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? 'مجموع نسبة العمولات وهامش الربح يجب أن يكون أقل من 100% لتطبيق معادلة القسمة العكسية.'
                : 'Commission% + Profit Margin% must be strictly below 100%.'}
            </span>
          </div>
        )}

        {/* Instant Results Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="rounded-xl bg-[#042316] border border-white/15 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-white/70">
              {isAr ? 'التكلفة الكلية / الصافي القابل للبيع' : 'Total Cost / Net Yield'}
            </div>
            <div className="text-lg font-extrabold font-mono-tabular text-white">
              {formatUsd(cropCalc.totalCostUsd)}
            </div>
            <div className="text-[11px] font-mono-tabular text-emerald-200/85">
              {formatSyp(cropCalc.totalCostUsd * fxRate, isAr)}
            </div>
            <div className="text-[10px] text-white/60 pt-0.5 font-mono-tabular">
              {isAr
                ? `الصافي بعد الهدر (${cropCalc.waste}%): ${Math.round(cropCalc.marketableYieldKg).toLocaleString('en-US')} كغ`
                : `Net yield: ${Math.round(cropCalc.marketableYieldKg).toLocaleString('en-US')} kg`}
            </div>
          </div>

          <div className="rounded-xl bg-[#042316] border border-cyan-400/35 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-cyan-200">
              {isAr ? 'التكلفة الحقيقية للكيلوغرام الواحد' : 'True Cost per kg'}
            </div>
            <div className="text-lg font-extrabold font-mono-tabular text-cyan-300">
              {formatUsd(cropCalc.costPerKgUsd)}
            </div>
            <div className="text-[11px] font-mono-tabular text-cyan-100">
              {formatSyp(cropCalc.costPerKgUsd * fxRate, isAr)}
            </div>
            <div className="text-[10px] text-white/60 pt-0.5">
              {isAr ? `${displayCropName} · ${selectedGov.nameAr}` : `${displayCropName} · ${selectedGov.nameEn}`}
            </div>
          </div>

          <div className="rounded-xl bg-[#042316] border border-amber-400/45 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-amber-200">
              {isAr ? 'سعر البيع العادل (قسمة عكسية)' : 'Fair Selling Price / kg'}
            </div>
            <div className="text-lg font-extrabold font-mono-tabular text-amber-300">
              {formatUsd(cropCalc.fairPricePerKgUsd)} / {isAr ? 'كغ' : 'kg'}
            </div>
            <div className="text-[11px] font-mono-tabular text-amber-100">
              {formatSyp(cropCalc.fairPricePerKgUsd * fxRate, isAr)}
            </div>
            <div className="text-[10px] text-white/65 pt-0.5 font-mono-tabular">
              {isAr
                ? `إجمالي البيع العادل: ${formatUsd(cropCalc.fairTotalRevenueUsd)}`
                : `Fair revenue: ${formatUsd(cropCalc.fairTotalRevenueUsd)}`}
            </div>
          </div>

          <div className="rounded-xl bg-emerald-950/80 border border-emerald-400/45 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-emerald-200 inline-flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'صافي الربح المستهدف' : 'Net Profit'}</span>
            </div>
            <div className="text-lg font-extrabold font-mono-tabular text-emerald-300">
              {formatUsd(cropCalc.netProfitUsd)}
            </div>
            <div className="text-[11px] font-mono-tabular text-emerald-100">
              {formatSyp(cropCalc.netProfitUsd * fxRate, isAr)}
            </div>
            <div className="text-[10px] text-emerald-200/80 pt-0.5 font-mono-tabular">
              {isAr
                ? `العمولات (${cropCalc.comm}%): ${formatUsd(cropCalc.commissionUsd)}`
                : `Comm (${cropCalc.comm}%): ${formatUsd(cropCalc.commissionUsd)}`}
            </div>
          </div>
        </div>

        {/* Visual Cost Breakdown Strip */}
        {cropCalc.totalCostUsd > 0 && (
          <div className="space-y-1.5">
            <div className="h-2.5 w-full rounded-full overflow-hidden bg-white/10 flex">
              {costParts.map((p) => {
                const pct = (p.usd / cropCalc.totalCostUsd) * 100;
                return (
                  <div
                    key={p.key}
                    className={p.color}
                    style={{ width: `${pct}%` }}
                    title={`${p.label}: ${pct.toFixed(1)}%`}
                  />
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-white/75">
              {costParts.map((p) => {
                const pct = (p.usd / cropCalc.totalCostUsd) * 100;
                return (
                  <span key={p.key} className="inline-flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${p.color}`} />
                    <span>{p.label}:</span>
                    <span className="font-mono-tabular font-bold text-white">{pct.toFixed(1)}%</span>
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 2. Break-Even Point Calculator */}
      <div className="rounded-2xl bg-[#052E1C]/85 border border-amber-400/25 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-amber-400/20 border border-amber-300/45 flex items-center justify-center text-amber-300 shrink-0">
              <Scale className="w-4 h-4" />
            </span>
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-white">
                {isAr ? '2. حاسبة نقطة التعادل (Break-Even Point)' : '2. Break-Even Point Calculator'}
              </h4>
              <p className="text-[11px] text-white/65">
                {isAr
                  ? 'نقطة التعادل = إجمالي المصاريف الثابتة الشهرية ÷ (سعر بيع الوحدة − التكلفة المباشرة للوحدة)'
                  : 'BEP = Monthly Fixed Costs ÷ (Unit Selling Price − Unit Variable Cost)'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadCurrentMonthExpenses}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold text-emerald-100 cursor-pointer transition-colors"
            >
              {isAr ? 'جلب مصاريف الشهر الحالي' : 'Load Month Expenses'}
            </button>
            <div className="inline-flex rounded-lg bg-[#042316] border border-white/15 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => handleBeCurrencySwitch('usd')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  beCurrency === 'usd' ? 'bg-amber-400 text-[#052E1C]' : 'text-white/75 hover:text-white'
                }`}
              >
                USD ($)
              </button>
              <button
                type="button"
                onClick={() => handleBeCurrencySwitch('syp')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  beCurrency === 'syp' ? 'bg-amber-400 text-[#052E1C]' : 'text-white/75 hover:text-white'
                }`}
              >
                {isAr ? 'ل.س جديدة' : 'New SYP'}
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>
              {isAr
                ? `إجمالي المصاريف الثابتة الشهرية (${beCurrency === 'usd' ? '$' : 'ل.س جديدة'})`
                : `Monthly Fixed Costs (${beCurrency.toUpperCase()})`}
            </label>
            <input
              type="number"
              min="0"
              step="any"
              dir="ltr"
              value={fixedCostsInput}
              onChange={(e) => setFixedCostsInput(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>
              {isAr
                ? `متوسط سعر بيع الوحدة / الكيلو (${beCurrency === 'usd' ? '$' : 'ل.س جديدة'})`
                : `Avg Unit Selling Price (${beCurrency.toUpperCase()})`}
            </label>
            <input
              type="number"
              min="0"
              step="any"
              dir="ltr"
              value={unitPriceInput}
              onChange={(e) => setUnitPriceInput(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>
              {isAr
                ? `متوسط التكلفة المباشرة للوحدة (${beCurrency === 'usd' ? '$' : 'ل.س جديدة'})`
                : `Avg Unit Variable Cost (${beCurrency.toUpperCase()})`}
            </label>
            <input
              type="number"
              min="0"
              step="any"
              dir="ltr"
              value={variableCostInput}
              onChange={(e) => setVariableCostInput(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        {!breakEven.valid && breakEven.priceUsd > 0 && breakEven.contributionMarginUsd <= 0 && (
          <div className="rounded-xl bg-rose-500/20 border border-rose-400/50 px-3.5 py-2.5 text-xs font-bold text-rose-100 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? 'سعر البيع يجب أن يكون أعلى من التكلفة المباشرة للوحدة لتغطية المصاريف الثابتة.'
                : 'Selling price must exceed unit variable cost to reach break-even.'}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#042316] border border-emerald-400/35 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-emerald-200">
              {isAr ? 'هامش المساهمة للوحدة / الكيلو' : 'Contribution Margin / Unit'}
            </div>
            <div className="text-lg font-extrabold font-mono-tabular text-emerald-300">
              {formatUsd(breakEven.contributionMarginUsd)}
            </div>
            <div className="text-[11px] font-mono-tabular text-emerald-100">
              {formatSyp(breakEven.contributionMarginUsd * fxRate, isAr)}
            </div>
            <div className="text-[10px] text-white/60 font-mono-tabular">
              {isAr
                ? `نسبة المساهمة: ${breakEven.marginRatioPct.toFixed(1)}%`
                : `Margin ratio: ${breakEven.marginRatioPct.toFixed(1)}%`}
            </div>
          </div>

          <div className="rounded-xl bg-[#042316] border border-amber-400/45 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-amber-200">
              {isAr ? 'عدد الوحدات / الكيلوغرامات المطلوب بيعها' : 'Break-Even Units / kg'}
            </div>
            <div className="text-2xl font-extrabold font-mono-tabular text-amber-300">
              {breakEven.valid ? breakEven.units.toLocaleString('en-US') : '—'}
            </div>
            <div className="text-[11px] text-white/70">
              {isAr ? 'كغ / وحدة شهرياً لتغطية المصاريف الثابتة' : 'kg / units monthly to break even'}
            </div>
          </div>

          <div className="rounded-xl bg-[#042316] border border-white/15 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-white/80">
              {isAr ? 'مبيعات نقطة التعادل (الإيراد المطلوب)' : 'Break-Even Revenue'}
            </div>
            <div className="text-lg font-extrabold font-mono-tabular text-white">
              {breakEven.valid ? formatUsd(breakEven.revenueUsd) : '—'}
            </div>
            <div className="text-[11px] font-mono-tabular text-emerald-200">
              {breakEven.valid ? formatSyp(breakEven.revenueUsd * fxRate, isAr) : '—'}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
