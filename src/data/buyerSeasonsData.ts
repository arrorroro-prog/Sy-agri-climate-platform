export type SeasonAvailabilityStatus = 'peak' | 'available' | 'off_season';

export interface BuyerSeasonCropMeta {
  id: string;
  exchangeCropId: string;
  ar: string;
  en: string;
  subtitleAr: string;
  subtitleEn: string;
  accentHex: string;
  /** Months (1-12) representing peak harvest/production */
  peakMonths: number[];
  /** Months (1-12) representing available/stored supply */
  availableMonths: number[];
  /** Producing governorate IDs (origin loading points) */
  producingGovIds: string[];
  /** Major consuming governorate IDs (demand & shipping destinations) */
  consumingGovIds: string[];
  /** Fallback wholesale guide price per kg in USD if no live reference price exists */
  fallbackPriceUsdPerKg: number;
  defaultUnit: 'ton' | 'kg';
  seasonNoteAr: string;
  seasonNoteEn: string;
}

export const BUYER_SEASON_CROPS: BuyerSeasonCropMeta[] = [
  {
    id: 'citrus',
    exchangeCropId: 'citrus',
    ar: 'حمضيات',
    en: 'Citrus',
    subtitleAr: 'برتقال، يوسفي، وليمون ساحلي',
    subtitleEn: 'Oranges, mandarins & coastal lemons',
    accentHex: '#EA580C',
    peakMonths: [11, 12, 1, 2, 3],
    availableMonths: [10, 4],
    producingGovIds: ['latakia', 'tartus'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'aleppo', 'homs', 'hama', 'deir_ez_zor', 'hasakah'],
    fallbackPriceUsdPerKg: 0.45,
    defaultUnit: 'ton',
    seasonNoteAr: 'ذروة القطف والتصدير من الساحل السوري بين تشرين الثاني وآذار.',
    seasonNoteEn: 'Peak coastal harvest & export window from November to March.',
  },
  {
    id: 'wheat_barley',
    exchangeCropId: 'wheat_barley',
    ar: 'قمح وشعير',
    en: 'Wheat & Barley',
    subtitleAr: 'حبوب استراتيجية ومخزون صوامع',
    subtitleEn: 'Strategic grains & silo stocks',
    accentHex: '#A16207',
    peakMonths: [5, 6, 7],
    availableMonths: [8, 9, 10, 11, 12, 1, 2, 3, 4],
    producingGovIds: ['hasakah', 'raqqa', 'deir_ez_zor', 'aleppo', 'hama', 'homs', 'daraa'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'latakia', 'tartus', 'aleppo', 'homs', 'suwayda'],
    fallbackPriceUsdPerKg: 0.32,
    defaultUnit: 'ton',
    seasonNoteAr: 'ذروة الحصاد في أيار–تموز مع توفر الكميات المخزنة على مدار العام.',
    seasonNoteEn: 'Peak harvest May–July with dry grain stocks available year-round.',
  },
  {
    id: 'olives',
    exchangeCropId: 'olives',
    ar: 'زيتون',
    en: 'Olives',
    subtitleAr: 'زيتون مائدة وعصر للمعاصر',
    subtitleEn: 'Table & pressing olives for mills',
    accentHex: '#047857',
    peakMonths: [10, 11, 12],
    availableMonths: [9, 1, 2],
    producingGovIds: ['idlib', 'aleppo', 'latakia', 'tartus', 'homs', 'daraa'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'aleppo', 'homs', 'hama', 'deir_ez_zor', 'hasakah'],
    fallbackPriceUsdPerKg: 0.85,
    defaultUnit: 'ton',
    seasonNoteAr: 'موسم القطاف والعصر الذهبي من تشرين الأول حتى كانون الأول.',
    seasonNoteEn: 'Main olive picking & milling season from October through December.',
  },
  {
    id: 'greenhouse_veg',
    exchangeCropId: 'tomatoes_greenhouse',
    ar: 'خضار محمية',
    en: 'Greenhouse Vegetables',
    subtitleAr: 'بندورة، خيار، وفليفلة بيوت بلاستيكية',
    subtitleEn: 'Tomatoes, cucumbers & peppers',
    accentHex: '#DC2626',
    peakMonths: [12, 1, 2, 3, 4, 5],
    availableMonths: [6, 10, 11],
    producingGovIds: ['tartus', 'latakia'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'aleppo', 'homs', 'hama', 'idlib', 'deir_ez_zor'],
    fallbackPriceUsdPerKg: 0.5,
    defaultUnit: 'ton',
    seasonNoteAr: 'الإنتاج الساحلي المحمي يغطي الأسواق الداخلية في الشتاء والربيع.',
    seasonNoteEn: 'Coastal greenhouse output supplies inland markets in winter & spring.',
  },
  {
    id: 'potatoes',
    exchangeCropId: 'potatoes',
    ar: 'بطاطا',
    en: 'Potatoes',
    subtitleAr: 'العروة الربيعية والخريفية ومخزون التبريد',
    subtitleEn: 'Spring/autumn harvests & cold storage',
    accentHex: '#B45309',
    peakMonths: [4, 5, 6, 10, 11],
    availableMonths: [7, 8, 9, 12, 1],
    producingGovIds: ['hama', 'homs', 'daraa', 'rif_dimashq', 'aleppo'],
    consumingGovIds: ['damascus', 'latakia', 'tartus', 'aleppo', 'homs', 'deir_ez_zor', 'hasakah'],
    fallbackPriceUsdPerKg: 0.4,
    defaultUnit: 'ton',
    seasonNoteAr: 'ذروتان للإنتاج سنوياً (ربيعية نيسان–حزيران وخريفية تشرين الأول–الثاني).',
    seasonNoteEn: 'Two annual harvest peaks (Apr–Jun spring & Oct–Nov autumn).',
  },
  {
    id: 'legumes',
    exchangeCropId: 'legumes',
    ar: 'بقوليات',
    en: 'Legumes',
    subtitleAr: 'عدس، حمص، وفول جاف',
    subtitleEn: 'Lentils, chickpeas & dried fava beans',
    accentHex: '#92400E',
    peakMonths: [5, 6, 7],
    availableMonths: [8, 9, 10, 11, 12, 1, 2, 3, 4],
    producingGovIds: ['idlib', 'hama', 'aleppo', 'daraa', 'hasakah', 'suwayda'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'latakia', 'tartus', 'homs', 'aleppo', 'deir_ez_zor'],
    fallbackPriceUsdPerKg: 0.95,
    defaultUnit: 'ton',
    seasonNoteAr: 'حصاد طازج في أيار–تموز وتوفر مستمر من المستودعات طوال السنة.',
    seasonNoteEn: 'Fresh harvest May–July with continuous dry-stock supply year-round.',
  },
];

export const BUYER_TYPE_OPTIONS = [
  { id: 'wholesaler', ar: 'تاجر جملة', en: 'Wholesale Merchant' },
  { id: 'sorting_center', ar: 'مركز فرز وتوضيب', en: 'Sorting & Packing Center' },
  { id: 'factory', ar: 'مصنع / معصرة', en: 'Factory / Mill' },
  { id: 'consumer', ar: 'مستهلك / طلب مباشر', en: 'Consumer / Direct Buyer' },
] as const;

export const QUALITY_GRADE_OPTIONS = [
  { id: 'first_sorted', ar: 'نخب أول مفروز', en: 'Grade A Sorted' },
  { id: 'export_premium', ar: 'نخب أول ممتاز (تصدير)', en: 'Premium Export Grade' },
  { id: 'second_commercial', ar: 'نخب ثاني تجاري', en: 'Grade B Commercial' },
] as const;

export interface CropHarvestOption {
  id: string;
  ar: string;
  en: string;
}

export interface CropHarvestConfig {
  labelAr: string;
  labelEn: string;
  options: readonly CropHarvestOption[];
  defaultPackagingId: (typeof PACKAGING_TYPE_OPTIONS)[number]['id'];
}

export const HARVEST_METHOD_OPTIONS = [
  { id: 'scissor_cut', ar: 'قطاف مقص', en: 'Scissor-Cut Harvest' },
  { id: 'standard_hand', ar: 'قطاف يدوي قياسي', en: 'Standard Hand Pick' },
  { id: 'mechanical', ar: 'قطاف آلي / ميداني', en: 'Mechanical / Field Harvest' },
] as const;

export const GRAIN_HARVEST_OPTIONS = [
  { id: 'mechanical_threshing', ar: 'حصاد آلي / دراسة', en: 'Mechanical Harvest / Threshing' },
  { id: 'automated_sieving', ar: 'غربلة وتنظيف آلي', en: 'Automated Sieving & Cleaning' },
  { id: 'manual_harvest', ar: 'حصاد يدوي', en: 'Manual Harvest' },
] as const;

export const POTATO_DIGGING_OPTIONS = [
  { id: 'mechanical_digging', ar: 'قلع آلي', en: 'Mechanical Digging' },
  { id: 'manual_digging', ar: 'قلع يدوي', en: 'Manual Digging' },
] as const;

export const PACKAGING_TYPE_OPTIONS = [
  { id: 'plastic_crates', ar: 'صناديق بلاستيك (18–20 كغ)', en: 'Plastic Crates (18–20 kg)' },
  { id: 'export_cartons', ar: 'كراتين تصدير (10–15 كغ)', en: 'Export Cartons (10–15 kg)' },
  { id: 'mesh_sacks', ar: 'أكياس راشيل/خيش (25–50 كغ)', en: 'Mesh/Burlap Sacks (25–50 kg)' },
  { id: 'bulk_loose', ar: 'صب / دكّار مباشر', en: 'Bulk Loose Load' },
] as const;

export function getCropHarvestConfig(cropId: string): CropHarvestConfig {
  if (cropId === 'wheat_barley' || cropId === 'legumes') {
    return {
      labelAr: 'طريقة الحصاد والفرز',
      labelEn: 'Harvest & Sorting Method',
      options: GRAIN_HARVEST_OPTIONS,
      defaultPackagingId: 'mesh_sacks',
    };
  }
  if (cropId === 'potatoes') {
    return {
      labelAr: 'طريقة القلع',
      labelEn: 'Digging Method',
      options: POTATO_DIGGING_OPTIONS,
      defaultPackagingId: 'mesh_sacks',
    };
  }
  return {
    labelAr: 'طريقة القطاف',
    labelEn: 'Harvest Method',
    options: HARVEST_METHOD_OPTIONS,
    defaultPackagingId: 'plastic_crates',
  };
}

export const MONTH_LABELS_AR = [
  'ك٢',
  'شباط',
  'آذار',
  'نيسان',
  'أيار',
  'حزيران',
  'تموز',
  'آب',
  'أيلول',
  'ت١',
  'ت٢',
  'ك١',
];

export const MONTH_LABELS_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function getCurrentDamascusMonth(): number {
  try {
    const raw = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Damascus',
      month: 'numeric',
    }).format(new Date());
    const m = Number(raw);
    if (Number.isFinite(m) && m >= 1 && m <= 12) return m;
  } catch {
    // Fallback below
  }
  return new Date().getMonth() + 1;
}

export function getCropSeasonStatus(
  crop: BuyerSeasonCropMeta,
  month: number = getCurrentDamascusMonth()
): SeasonAvailabilityStatus {
  if (crop.peakMonths.includes(month)) return 'peak';
  if (crop.availableMonths.includes(month)) return 'available';
  return 'off_season';
}

export function getSeasonStatusMeta(status: SeasonAvailabilityStatus, isAr: boolean) {
  switch (status) {
    case 'peak':
      return {
        label: isAr ? 'ذروة الإنتاج' : 'Peak Season',
        badgeClass: 'bg-emerald-100 border-emerald-400 text-emerald-900',
        dotClass: 'bg-emerald-600',
      };
    case 'available':
      return {
        label: isAr ? 'متوفر' : 'Available',
        badgeClass: 'bg-amber-100 border-amber-400 text-amber-900',
        dotClass: 'bg-amber-500',
      };
    case 'off_season':
    default:
      return {
        label: isAr ? 'خارج الموسم' : 'Off Season',
        badgeClass: 'bg-rose-100 border-rose-300 text-rose-900',
        dotClass: 'bg-rose-500',
      };
  }
}
