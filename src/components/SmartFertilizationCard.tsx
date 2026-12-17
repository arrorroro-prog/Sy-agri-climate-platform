import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  Droplets,
  Leaf,
  Snowflake,
  Sprout,
} from 'lucide-react';
import { DailyClimatePoint, GovernorateInfo, Language } from '../types';

type CropKey = 'wheat_barley' | 'potato' | 'olive' | 'citrus' | 'tomato_veg';

interface CropFertilizationProfile {
  id: CropKey;
  nameAr: string;
  nameEn: string;
  stages: {
    stageAr: string;
    stageEn: string;
    fertilizerAr: string;
    fertilizerEn: string;
    badgeColor: string;
  }[];
  waterNoteAr: string;
  waterNoteEn: string;
}

const CROP_FERTILIZATION_PROFILES: CropFertilizationProfile[] = [
  {
    id: 'wheat_barley',
    nameAr: 'القمح والشعير',
    nameEn: 'Wheat & Barley',
    waterNoteAr:
      'يُنصح بربط الدفعة الآزوتية برطوبة مطرية متوازنة أو رية تكميلية خفيفة عند ارتفاع العجز المائي في مرحلة التفريع.',
    waterNoteEn:
      'Pair nitrogen top-dressing with balanced soil moisture or light supplemental irrigation when water deficit rises during tillering.',
    stages: [
      {
        stageAr: 'تأسيس / فوسفور',
        stageEn: 'Establishment / Phosphorus',
        fertilizerAr: 'سوبر فوسفات ثلاثي (TSP 46%) أو DAP (18-46-0) عند البذار لتقوية الجذور.',
        fertilizerEn: 'Triple Superphosphate (TSP 46%) or DAP (18-46-0) at sowing for root establishment.',
        badgeColor: 'bg-amber-100 text-amber-900 border-amber-200',
      },
      {
        stageAr: 'نمو خضري / آزوت',
        stageEn: 'Vegetative / Nitrogen',
        fertilizerAr: 'يوريا 46% أو نترات الأمونيوم على دفعتين (التفريع والاستطالة).',
        fertilizerEn: 'Urea 46% or Ammonium Nitrate split across tillering and stem elongation.',
        badgeColor: 'bg-emerald-100 text-emerald-900 border-emerald-200',
      },
      {
        stageAr: 'عقد وإثمار / بوتاسيوم',
        stageEn: 'Grain Fill / Potassium',
        fertilizerAr: 'سلفات البوتاسيوم (0-0-50) عند طرد السنابل لرفع وزن الحبوب ومقاومة الرقاد.',
        fertilizerEn: 'Potassium Sulfate (0-0-50) at heading to improve grain weight and lodging resistance.',
        badgeColor: 'bg-purple-100 text-purple-900 border-purple-200',
      },
      {
        stageAr: 'عضوي شتوي',
        stageEn: 'Winter Organic',
        fertilizerAr: 'سماد بلدي متخمر ومعامل حرارياً قبل الحراثة لتحسين احتفاظ التربة بالرطوبة.',
        fertilizerEn: 'Well-composted organic manure incorporated pre-tillage to improve water retention.',
        badgeColor: 'bg-stone-100 text-stone-900 border-stone-200',
      },
      {
        stageAr: 'عناصر صغرى',
        stageEn: 'Micronutrients',
        fertilizerAr: 'رش ورقي بالزنك والحديد والمنغنيز المخلبي صباحاً في حال اصفرار الأوراق.',
        fertilizerEn: 'Morning foliar chelated Zn, Fe, and Mn if interveinal chlorosis appears.',
        badgeColor: 'bg-sky-100 text-sky-900 border-sky-200',
      },
    ],
  },
  {
    id: 'potato',
    nameAr: 'البطاطا',
    nameEn: 'Potato',
    waterNoteAr:
      'البطاطا حساسة للإجهاد المائي أثناء التحجيم؛ يُفضّل التسميد عبر شبكة التنقيط (Fertigation) لتعويض العجز المائي بدقة.',
    waterNoteEn:
      'Potatoes are sensitive to moisture stress during tuber bulking; prefer drip fertigation to match daily water deficit.',
    stages: [
      {
        stageAr: 'تأسيس / فوسفور',
        stageEn: 'Establishment / Phosphorus',
        fertilizerAr: 'فوسفات أحادي الأمونيوم (MAP 12-61-0) أو سوبر فوسفات لتنشيط التجذير والدرنات المبكرة.',
        fertilizerEn: 'MAP (12-61-0) or superphosphate at planting for early rooting and tuber initiation.',
        badgeColor: 'bg-amber-100 text-amber-900 border-amber-200',
      },
      {
        stageAr: 'نمو خضري / آزوت',
        stageEn: 'Vegetative / Nitrogen',
        fertilizerAr: 'نترات الكالسيوم ونترات الأمونيوم بجرعات متدرجة حتى بداية الإزهار دون إفراط.',
        fertilizerEn: 'Calcium Nitrate and Ammonium Nitrate in balanced doses up to early flowering.',
        badgeColor: 'bg-emerald-100 text-emerald-900 border-emerald-200',
      },
      {
        stageAr: 'عقد وإثمار / بوتاسيوم',
        stageEn: 'Tuber Bulking / Potassium',
        fertilizerAr: 'سلفات البوتاسيوم (0-0-50) أو NPK عالي البوتاسيوم (12-12-36) لرفع المادة الجافة.',
        fertilizerEn: 'Potassium Sulfate (0-0-50) or high-K NPK (12-12-36) for tuber density and dry matter.',
        badgeColor: 'bg-purple-100 text-purple-900 border-purple-200',
      },
      {
        stageAr: 'عضوي شتوي',
        stageEn: 'Winter Organic',
        fertilizerAr: 'سماد عضوي متحلل مع كبريت زراعي خالٍ من الكلور قبل تخطيط الخطوط.',
        fertilizerEn: 'Composted chloride-free organic manure with elemental sulfur prior to ridging.',
        badgeColor: 'bg-stone-100 text-stone-900 border-stone-200',
      },
      {
        stageAr: 'عناصر صغرى',
        stageEn: 'Micronutrients',
        fertilizerAr: 'بورون + زنك + مغنيسيوم رشاًّ ورقياً لدعم انتقال السكريات إلى الدرنات.',
        fertilizerEn: 'Foliar Boron, Zinc, and Magnesium to boost carbohydrate translocation to tubers.',
        badgeColor: 'bg-sky-100 text-sky-900 border-sky-200',
      },
    ],
  },
  {
    id: 'olive',
    nameAr: 'الزيتون',
    nameEn: 'Olives',
    waterNoteAr:
      'في بساتين الزيتون البعلية، يُضاف السماد الشتوي مع الرطوبة الأرضية، وفي المروية يُقسّم عبر الري التكميلي عند ارتفاع ET₀.',
    waterNoteEn:
      'In rainfed olive groves apply winter nutrients with soil moisture; in irrigated orchards split doses when ET₀ climbs.',
    stages: [
      {
        stageAr: 'تأسيس / فوسفور',
        stageEn: 'Establishment / Phosphorus',
        fertilizerAr: 'فوسفات ثلاثي أو MAP (12-61-0) في خنادق حول مسقط التاج لدعم التزهير.',
        fertilizerEn: 'TSP or MAP (12-61-0) placed around the drip-line canopy to support floral induction.',
        badgeColor: 'bg-amber-100 text-amber-900 border-amber-200',
      },
      {
        stageAr: 'نمو خضري / آزوت',
        stageEn: 'Vegetative / Nitrogen',
        fertilizerAr: 'سلفات الأمونيوم (21% N) أو يوريا مغلفة في نهاية الشتاء وبداية النشاط الربيعي.',
        fertilizerEn: 'Ammonium Sulfate (21% N) or slow-release urea at late-winter bud break.',
        badgeColor: 'bg-emerald-100 text-emerald-900 border-emerald-200',
      },
      {
        stageAr: 'عقد وإثمار / بوتاسيوم',
        stageEn: 'Fruit Set / Potassium',
        fertilizerAr: 'سلفات البوتاسيوم (0-0-50) بعد العقد لزيادة نسبة الزيت وتحسين مقاومة الجفاف.',
        fertilizerEn: 'Potassium Sulfate (0-0-50) post-fruit set to raise oil yield and drought resilience.',
        badgeColor: 'bg-purple-100 text-purple-900 border-purple-200',
      },
      {
        stageAr: 'عضوي شتوي',
        stageEn: 'Winter Organic',
        fertilizerAr: 'سماد عضوي متخمر + هيوميك أسيد شتاءً لتنشيط الكائنات الدقيقة في التربة الكلسية.',
        fertilizerEn: 'Composted manure + humic acid in winter to activate calcareous orchard soils.',
        badgeColor: 'bg-stone-100 text-stone-900 border-stone-200',
      },
      {
        stageAr: 'عناصر صغرى',
        stageEn: 'Micronutrients',
        fertilizerAr: 'بورون + زنك قبل تفتح الأزهار لتحسين التلقيح وتثبيت العقد.',
        fertilizerEn: 'Pre-bloom foliar Boron and Zinc to strengthen pollination and reduce fruit drop.',
        badgeColor: 'bg-sky-100 text-sky-900 border-sky-200',
      },
    ],
  },
  {
    id: 'citrus',
    nameAr: 'الحمضيات',
    nameEn: 'Citrus',
    waterNoteAr:
      'الحمضيات دائمة الخضرة وتتطلب موازنة التسميد مع العجز المائي؛ تجنب تعطيش الأشجار قبل أو بعد التسميد المعدني.',
    waterNoteEn:
      'Evergreen citrus requires balanced moisture with mineral feeding; avoid water stress immediately before or after application.',
    stages: [
      {
        stageAr: 'تأسيس / فوسفور',
        stageEn: 'Establishment / Phosphorus',
        fertilizerAr: 'حامض الفوسفوريك أو MAP لتحفيز الجذور السطحية النشطة وتجديد البراعم.',
        fertilizerEn: 'Phosphoric acid or MAP to stimulate active feeder roots and spring flush.',
        badgeColor: 'bg-amber-100 text-amber-900 border-amber-200',
      },
      {
        stageAr: 'نمو خضري / آزوت',
        stageEn: 'Vegetative / Nitrogen',
        fertilizerAr: 'نترات الأمونيوم أو سلفات الأمونيوم على دفعات شهرية من نهاية الشتاء للصيف.',
        fertilizerEn: 'Ammonium Nitrate or Sulfate in monthly split doses from late winter through summer.',
        badgeColor: 'bg-emerald-100 text-emerald-900 border-emerald-200',
      },
      {
        stageAr: 'عقد وإثمار / بوتاسيوم',
        stageEn: 'Fruit Set / Potassium',
        fertilizerAr: 'نترات البوتاسيوم (13-0-46) أو سلفات البوتاسيوم لتحجيم الثمار وتلوين القشرة.',
        fertilizerEn: 'Potassium Nitrate (13-0-46) or Sulfate for fruit sizing and rind quality.',
        badgeColor: 'bg-purple-100 text-purple-900 border-purple-200',
      },
      {
        stageAr: 'عضوي شتوي',
        stageEn: 'Winter Organic',
        fertilizerAr: 'كمبوست نباتي/حيواني ناضج في أواخر الخريف وبداية الشتاء لتدفئة منطقة الجذور.',
        fertilizerEn: 'Mature compost applied in late autumn/winter to insulate and enrich the root zone.',
        badgeColor: 'bg-stone-100 text-stone-900 border-stone-200',
      },
      {
        stageAr: 'عناصر صغرى',
        stageEn: 'Micronutrients',
        fertilizerAr: 'حديد مخلبي (EDDHA) أرضياً + زنك ومنغنيز ورقياً لعلاج اصفرار التربة الكلسية.',
        fertilizerEn: 'Soil-applied EDDHA Iron + foliar Zinc and Manganese for calcareous chlorosis.',
        badgeColor: 'bg-sky-100 text-sky-900 border-sky-200',
      },
    ],
  },
  {
    id: 'tomato_veg',
    nameAr: 'البندورة والخضار',
    nameEn: 'Tomato & Vegetables',
    waterNoteAr:
      'يُضخ السماد الذواب عبر نقاطات الري بالتنقيط صباحاً وفق العجز المائي اليومي لتفادي ملوحة منطقة الجذور وعفن الطرف الزهري.',
    waterNoteEn:
      'Inject water-soluble fertilizers via morning drip lines calibrated to daily water deficit to prevent blossom-end rot.',
    stages: [
      {
        stageAr: 'تأسيس / فوسفور',
        stageEn: 'Establishment / Phosphorus',
        fertilizerAr: 'سماد عالي الفوسفور (NPK 13-40-13 أو MAP) خلال أول أسبوعين بعد الشتل.',
        fertilizerEn: 'High-phosphorus starter (NPK 13-40-13 or MAP) during the first 2 weeks post-transplant.',
        badgeColor: 'bg-amber-100 text-amber-900 border-amber-200',
      },
      {
        stageAr: 'نمو خضري / آزوت',
        stageEn: 'Vegetative / Nitrogen',
        fertilizerAr: 'متوازن (20-20-20) مع نترات الكالسيوم لتقوية الساق والأوراق قبل التزهير.',
        fertilizerEn: 'Balanced 20-20-20 paired with Calcium Nitrate for vigorous stem and canopy growth.',
        badgeColor: 'bg-emerald-100 text-emerald-900 border-emerald-200',
      },
      {
        stageAr: 'عقد وإثمار / بوتاسيوم',
        stageEn: 'Fruit Set / Potassium',
        fertilizerAr: 'عالي البوتاسيوم (12-12-36 أو 0-0-50) بالتناوب مع الكالسيوم لزيادة الصلابة واللون.',
        fertilizerEn: 'High-potassium formulas (12-12-36 or 0-0-50) alternated with Calcium for fruit firmness.',
        badgeColor: 'bg-purple-100 text-purple-900 border-purple-200',
      },
      {
        stageAr: 'عضوي شتوي',
        stageEn: 'Winter Organic',
        fertilizerAr: 'سماد عضوي معقّم ومكمّر مع أحماض هيوميك وفولفيك عند تحضير المصاطب المحمية والمكشوفة.',
        fertilizerEn: 'Sterilized mature compost with humic/fulvic acids during bed preparation.',
        badgeColor: 'bg-stone-100 text-stone-900 border-stone-200',
      },
      {
        stageAr: 'عناصر صغرى',
        stageEn: 'Micronutrients',
        fertilizerAr: 'كالسيوم + بورون لمنع عفن الطرف الزهري، مع حديد ومغنيسيوم مخلبي أسبوعياً.',
        fertilizerEn: 'Calcium + Boron to prevent blossom-end rot, plus weekly chelated Iron & Magnesium.',
        badgeColor: 'bg-sky-100 text-sky-900 border-sky-200',
      },
    ],
  },
];

interface SmartFertilizationCardProps {
  lang: Language;
  selectedGov: GovernorateInfo;
  forecast: DailyClimatePoint[];
  activeDay?: DailyClimatePoint;
  loading: boolean;
  onOpenAdvisorySection: () => void;
  onIrrigationEngaged?: () => void;
  embedded?: boolean;
}

export const SmartFertilizationCard: React.FC<SmartFertilizationCardProps> = ({
  lang,
  selectedGov,
  forecast,
  activeDay,
  loading,
  onOpenAdvisorySection,
  onIrrigationEngaged,
  embedded = false,
}) => {
  const isAr = lang === 'ar';
  const [selectedCropId, setSelectedCropId] = useState<CropKey>('wheat_barley');

  const activeCrop = useMemo(
    () =>
      CROP_FERTILIZATION_PROFILES.find((c) => c.id === selectedCropId) ||
      CROP_FERTILIZATION_PROFILES[0],
    [selectedCropId]
  );

  const decision = useMemo(() => {
    const minTemp7d =
      forecast.length > 0 ? Math.min(...forecast.map((d) => d.tempMin)) : null;
    const rain48h =
      forecast.length > 0
        ? Number(
            ((forecast[0]?.rainMm ?? 0) + (forecast[1]?.rainMm ?? 0)).toFixed(1)
          )
        : 0;
    const dailyWaterDeficit = activeDay
      ? Number((activeDay.et0Mm - activeDay.rainMm).toFixed(2))
      : 0;
    const avg7DayDeficit =
      forecast.length > 0
        ? Number(
            (
              forecast.reduce((s, d) => s + (d.et0Mm - d.rainMm), 0) /
              forecast.length
            ).toFixed(2)
          )
        : 0;

    if (minTemp7d !== null && minTemp7d <= 2) {
      return {
        minTemp7d,
        rain48h,
        dailyWaterDeficit,
        avg7DayDeficit,
        status: 'frost_delay' as const,
        messageAr: 'أجّل التسميد الآزوتي بسبب خطر الصقيع',
        messageEn: 'Delay nitrogen fertilization due to frost risk',
        subNoteAr: `أدنى حرارة صغرى متوقعة خلال 7 أيام هي ${minTemp7d}°C (≤ 2°C)؛ التسميد الآزوتي يحفز نموات غضة حساسة للتجمد.`,
        subNoteEn: `7-day minimum temperature is ${minTemp7d}°C (≤ 2°C); nitrogen stimulates tender shoots vulnerable to freeze damage.`,
      };
    }

    if (rain48h >= 15) {
      return {
        minTemp7d,
        rain48h,
        dailyWaterDeficit,
        avg7DayDeficit,
        status: 'leach_delay' as const,
        messageAr: 'أجّل نثر اليوريا لتجنّب غسل السماد',
        messageEn: 'Delay urea broadcasting to prevent fertilizer leaching',
        subNoteAr: `مجموع المطر المتوقع خلال 48 ساعة هو ${rain48h} mm (≥ 15 mm)؛ الهطول الغزير يغسل الآزوت خارج منطقة الجذور.`,
        subNoteEn: `48-hour expected rainfall is ${rain48h} mm (≥ 15 mm); heavy rain leaches nitrogen past the root zone.`,
      };
    }

    return {
      minTemp7d,
      rain48h,
      dailyWaterDeficit,
      avg7DayDeficit,
      status: 'suitable' as const,
      messageAr:
        'نافذة مناسبة للتسميد حسب مرحلة المحصول مع الالتزام بتوصية المهندس في الصيدلية الزراعية',
      messageEn:
        'Suitable fertilization window per crop stage — follow your Agricultural Pharmacy agronomist recommendation',
      subNoteAr:
        dailyWaterDeficit > 2
          ? `العجز المائي اليومي (${dailyWaterDeficit > 0 ? '+' : ''}${dailyWaterDeficit} mm/يوم) يستدعي دمج التسميد مع رية صباحية خفيفة لتعزيز الامتصاص.`
          : `الظروف الحرارية والمطرية في ${selectedGov.nameAr} متوازنة للتطبيق وفق مرحلة النمو.`,
      subNoteEn:
        dailyWaterDeficit > 2
          ? `Daily water deficit (${dailyWaterDeficit > 0 ? '+' : ''}${dailyWaterDeficit} mm/day) favors pairing application with light morning irrigation.`
          : `Thermal and rainfall conditions in ${selectedGov.nameEn} support stage-appropriate feeding.`,
    };
  }, [forecast, activeDay, selectedGov.nameAr, selectedGov.nameEn]);

  const statusStyles =
    decision.status === 'frost_delay'
      ? 'bg-red-50 border-red-300 text-red-950'
      : decision.status === 'leach_delay'
        ? 'bg-amber-50 border-amber-300 text-amber-950'
        : 'bg-emerald-50 border-emerald-300 text-emerald-950';

  return (
    <div className={`${embedded ? '' : 'mt-5 '}bg-white border border-[#052E1C]/12 rounded-2xl p-5 sm:p-6`}>
      {/* Header + Crop Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-lg gloss-emerald text-white flex items-center justify-center shrink-0">
            <Sprout className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#052E1C]">
              {isAr
                ? `دليل المحاصيل والتسميد الذكي — ${selectedGov.nameAr}`
                : `Smart Crop & Fertilization Guide — ${selectedGov.nameEn}`}
            </h2>
            <p className="text-[11px] text-[#052E1C]/65 mt-0.5">
              {isAr
                ? 'توصيات الأسمدة حسب مرحلة النمو مرتبطة بالحرارة الصغرى، أمطار 48 ساعة، والعجز المائي اليومي'
                : 'Stage-by-stage fertilizer program synced with 7-day min temp, 48h rainfall, and daily water deficit'}
            </p>
          </div>
        </div>

        {/* 5 Crops Selector */}
        <div className="flex items-center gap-1.5 flex-wrap bg-[#FBF9F5] p-1.5 rounded-xl border border-[#052E1C]/10">
          {CROP_FERTILIZATION_PROFILES.map((crop) => {
            const isSelected = crop.id === activeCrop.id;
            return (
              <button
                key={crop.id}
                type="button"
                onClick={() => {
                  setSelectedCropId(crop.id);
                  onIrrigationEngaged?.();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'gloss-emerald text-white shadow-xs'
                    : 'text-[#052E1C]/75 hover:bg-white hover:text-[#052E1C]'
                }`}
              >
                {isAr ? crop.nameAr : crop.nameEn}
              </button>
            );
          })}
        </div>
      </div>

      {/* Automatic "Is Today Suitable for Fertilization?" Status Banner */}
      <div className={`p-4 rounded-xl border mb-5 ${statusStyles}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wide opacity-75">
              {isAr ? 'هل الوقت مناسب للتسميد اليوم؟' : 'Is Today Suitable for Fertilization?'}
            </div>
            <div className="flex items-start sm:items-center gap-2 text-sm sm:text-base font-extrabold">
              {decision.status === 'frost_delay' ? (
                <Snowflake className="w-5 h-5 text-red-600 shrink-0 mt-0.5 sm:mt-0" />
              ) : decision.status === 'leach_delay' ? (
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" />
              )}
              <span>{isAr ? decision.messageAr : decision.messageEn}</span>
            </div>
            <p className="text-xs opacity-85 leading-relaxed">
              {isAr ? decision.subNoteAr : decision.subNoteEn}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="px-3 py-2 rounded-lg bg-white/85 border border-black/10 text-xs font-mono-tabular">
              <div className="text-[10px] opacity-65">
                {isAr ? 'أدنى صغرى (7 أيام)' : '7d Min Temp'}
              </div>
              <div className="font-extrabold text-[#052E1C]">
                {loading || decision.minTemp7d === null ? '—' : `${decision.minTemp7d}°C`}
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-white/85 border border-black/10 text-xs font-mono-tabular">
              <div className="text-[10px] opacity-65 flex items-center gap-1">
                <CloudRain className="w-3 h-3 text-emerald-700" />
                <span>{isAr ? 'مطر 48 ساعة' : '48h Rain'}</span>
              </div>
              <div className="font-extrabold text-[#052E1C]">
                {loading ? '—' : `${decision.rain48h.toFixed(1)} mm`}
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg bg-white/85 border border-black/10 text-xs font-mono-tabular">
              <div className="text-[10px] opacity-65 flex items-center gap-1">
                <Droplets className="w-3 h-3 text-sky-700" />
                <span>{isAr ? 'العجز المائي' : 'Water Deficit'}</span>
              </div>
              <div className="font-extrabold text-[#052E1C]">
                {loading
                  ? '—'
                  : `${decision.dailyWaterDeficit > 0 ? '+' : ''}${decision.dailyWaterDeficit.toFixed(2)} mm`}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenAdvisorySection}
              className="px-3.5 py-2 rounded-lg bg-[#052E1C] hover:bg-[#052E1C]/90 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {isAr ? 'استشارة الصيدلية الزراعية' : 'Consult Pharmacy'}
            </button>
          </div>
        </div>
      </div>

      {/* 5 Fertilization Stages Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {activeCrop.stages.map((st) => (
          <div
            key={st.stageEn}
            className="p-3.5 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 flex flex-col justify-between gap-2"
          >
            <div>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-extrabold ${st.badgeColor}`}
              >
                <Leaf className="w-3 h-3 shrink-0" />
                <span>{isAr ? st.stageAr : st.stageEn}</span>
              </span>
              <p className="mt-2.5 text-xs text-[#052E1C]/85 leading-relaxed font-medium">
                {isAr ? st.fertilizerAr : st.fertilizerEn}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Crop-specific Water Deficit & Governorate Pairing Note */}
      <div className="mt-3 pt-3 border-t border-[#052E1C]/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#052E1C]/70">
        <span>
          {isAr
            ? `${activeCrop.nameAr} (${selectedGov.nameAr}): ${activeCrop.waterNoteAr}`
            : `${activeCrop.nameEn} (${selectedGov.nameEn}): ${activeCrop.waterNoteEn}`}
        </span>
        <span className="font-mono-tabular font-semibold">
          {isAr
            ? `متوسط العجز المائي 7 أيام: ${decision.avg7DayDeficit} mm/يوم`
            : `7d Avg Water Deficit: ${decision.avg7DayDeficit} mm/day`}
        </span>
      </div>
    </div>
  );
};
