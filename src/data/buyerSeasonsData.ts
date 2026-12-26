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
  /** Optional field-verified fallback guide price per kg in new SYP */
  fallbackPriceSypPerKg?: number;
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
    subtitleAr: 'برتقال أبو صرة، يافاوي (شموطي)، وفلنسيا — مراكز فرز اللاذقية',
    subtitleEn: 'Abu Surra, Jaffa (Shamouti) & Valencia — Latakia sorting centers',
    accentHex: '#EA580C',
    peakMonths: [12, 1, 2, 3],
    availableMonths: [11, 4],
    producingGovIds: ['latakia', 'tartus'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'aleppo', 'homs', 'hama', 'deir_ez_zor', 'hasakah'],
    fallbackPriceUsdPerKg: 0.34,
    fallbackPriceSypPerKg: 50,
    defaultUnit: 'ton',
    seasonNoteAr:
      'بيانات ميدانية من مراكز الفرز في اللاذقية (البصة/الهنادة والبهلولية): أبو صرة (كانون الأول–الثاني)، يافاوي (شباط)، فلنسيا (آذار). السعر الاسترشادي: 50 ل.س جديد/كغ.',
    seasonNoteEn:
      'Field data from Latakia sorting centers (Al-Bassa/Al-Hanada & Al-Bahluliyah): Abu Surra (Dec–Jan), Jaffa (Feb), Valencia (Mar). Guide price: 50 new SYP/kg.',
  },
  {
    id: 'citrus_abu_surra',
    exchangeCropId: 'citrus_abu_surra',
    ar: 'برتقال أبو صرة (نخب أول أكسترا)',
    en: 'Abu Surra Navel Orange (Extra Grade 1)',
    subtitleAr: 'مراكز فرز البصة/الهنادة والبهلولية — اللاذقية',
    subtitleEn: 'Al-Bassa/Al-Hanada & Al-Bahluliyah sorting centers — Latakia',
    accentHex: '#EA580C',
    peakMonths: [12, 1],
    availableMonths: [11, 2],
    producingGovIds: ['latakia', 'tartus'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'aleppo', 'homs', 'hama', 'deir_ez_zor', 'hasakah'],
    fallbackPriceUsdPerKg: 0.34,
    fallbackPriceSypPerKg: 50,
    defaultUnit: 'ton',
    seasonNoteAr: 'الذروة حالياً (كانون الأول – كانون الثاني). السعر الاسترشادي: 50 ل.س جديد/كغ + 4 ل.س/كغ فرز وتشميع.',
    seasonNoteEn: 'Currently in peak (December–January). Guide price: 50 new SYP/kg + 4 SYP/kg sorting & waxing.',
  },
  {
    id: 'citrus_jaffa',
    exchangeCropId: 'citrus_jaffa',
    ar: 'برتقال يافاوي (شموطي)',
    en: 'Jaffa (Shamouti) Orange',
    subtitleAr: 'مراكز فرز البصة/الهنادة والبهلولية — اللاذقية',
    subtitleEn: 'Al-Bassa/Al-Hanada & Al-Bahluliyah sorting centers — Latakia',
    accentHex: '#F97316',
    peakMonths: [2],
    availableMonths: [1, 3],
    producingGovIds: ['latakia', 'tartus'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'aleppo', 'homs', 'hama', 'deir_ez_zor', 'hasakah'],
    fallbackPriceUsdPerKg: 0.34,
    fallbackPriceSypPerKg: 50,
    defaultUnit: 'ton',
    seasonNoteAr: 'الذروة في شهر شباط (الشهر 2). متاح عبر مراكز الفرز المعتمدة بالعبوات 5 / 9 / 12 كغ.',
    seasonNoteEn: 'Peak harvest in February (Month 2). Available in 5 / 9 / 12 kg approved crates.',
  },
  {
    id: 'citrus_valencia',
    exchangeCropId: 'citrus_valencia',
    ar: 'برتقال فلنسيا',
    en: 'Valencia Orange',
    subtitleAr: 'مراكز فرز البصة/الهنادة والبهلولية — اللاذقية',
    subtitleEn: 'Al-Bassa/Al-Hanada & Al-Bahluliyah sorting centers — Latakia',
    accentHex: '#FB923C',
    peakMonths: [3],
    availableMonths: [2, 4, 5],
    producingGovIds: ['latakia', 'tartus'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'aleppo', 'homs', 'hama', 'deir_ez_zor', 'hasakah'],
    fallbackPriceUsdPerKg: 0.34,
    fallbackPriceSypPerKg: 50,
    defaultUnit: 'ton',
    seasonNoteAr: 'الذروة في شهر آذار (الشهر 3). مناسب للتخزين المبرّد والتوريد الربيعي ومعامل العصائر.',
    seasonNoteEn: 'Peak harvest in March (Month 3). Ideal for cold storage, spring supply & juice plants.',
  },
  {
    id: 'citrus_clementine',
    exchangeCropId: 'citrus_clementine',
    ar: 'يوسفي (كليمنتين)',
    en: 'Mandarin (Clementine)',
    subtitleAr: 'مراكز فرز البصة/الهنادة والبهلولية — اللاذقية',
    subtitleEn: 'Al-Bassa/Al-Hanada & Al-Bahluliyah sorting centers — Latakia',
    accentHex: '#F59E0B',
    peakMonths: [11, 12, 1],
    availableMonths: [10, 2],
    producingGovIds: ['latakia', 'tartus'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'aleppo', 'homs', 'hama', 'deir_ez_zor', 'hasakah'],
    fallbackPriceUsdPerKg: 0.34,
    fallbackPriceSypPerKg: 50,
    defaultUnit: 'ton',
    seasonNoteAr: 'ذروة القطف والتوضيب في تشرين الثاني – كانون الثاني بالعبوات المعتمدة 5 / 9 / 12 كغ.',
    seasonNoteEn: 'Peak harvest Nov–Jan packed in approved 5 / 9 / 12 kg crates.',
  },
  {
    id: 'lemon',
    exchangeCropId: 'lemon',
    ar: 'ليمون حامض',
    en: 'Lemon',
    subtitleAr: 'ساحل اللاذقية وطرطوس',
    subtitleEn: 'Latakia & Tartus coastal belt',
    accentHex: '#CA8A04',
    peakMonths: [11, 12, 1, 2],
    availableMonths: [3, 4, 9, 10],
    producingGovIds: ['latakia', 'tartus'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'aleppo', 'homs', 'hama', 'deir_ez_zor', 'hasakah'],
    fallbackPriceUsdPerKg: 0.4,
    defaultUnit: 'ton',
    seasonNoteAr: 'ذروة الإنتاج الشتوي من تشرين الثاني حتى شباط مع توفره معظم العام.',
    seasonNoteEn: 'Winter peak from Nov to Feb with broad availability across the year.',
  },
  {
    id: 'citrus_grapefruit',
    exchangeCropId: 'citrus_grapefruit',
    ar: 'كريفون',
    en: 'Grapefruit',
    subtitleAr: 'مراكز فرز البصة/الهنادة والبهلولية — اللاذقية',
    subtitleEn: 'Latakia coastal sorting centers',
    accentHex: '#EC4899',
    peakMonths: [12, 1, 2],
    availableMonths: [11, 3],
    producingGovIds: ['latakia', 'tartus'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'aleppo', 'homs', 'hama'],
    fallbackPriceUsdPerKg: 0.34,
    defaultUnit: 'ton',
    seasonNoteAr: 'ذروة القطف في كانون الأول – شباط + خيار الفرز والتشميع (4 ل.س جديد/كغ).',
    seasonNoteEn: 'Peak harvest Dec–Feb with optional sorting & waxing (4 new SYP/kg).',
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
  {
    id: 'apples',
    exchangeCropId: 'apples',
    ar: 'تفاح (ستاركن / غولدن)',
    en: 'Apples (Starking / Golden)',
    subtitleAr: 'السويداء، الزبداني، وجبال حمص واللاذقية',
    subtitleEn: 'Suwayda, Zabadani & coastal mountains',
    accentHex: '#E11D48',
    peakMonths: [9, 10, 11],
    availableMonths: [12, 1, 2, 3, 4],
    producingGovIds: ['suwayda', 'rif_dimashq', 'homs', 'latakia'],
    consumingGovIds: ['damascus', 'aleppo', 'hama', 'homs', 'tartus', 'deir_ez_zor', 'hasakah'],
    fallbackPriceUsdPerKg: 0.6,
    defaultUnit: 'ton',
    seasonNoteAr: 'الذروة الخريفية (أيلول–تشرين الثاني) مع توفر مخزون البرادات شتاءً وربيعاً.',
    seasonNoteEn: 'Autumn peak (Sep–Nov) with cold-storage availability in winter and spring.',
  },
  {
    id: 'grapes',
    exchangeCropId: 'grapes',
    ar: 'عنب',
    en: 'Grapes',
    subtitleAr: 'السويداء، ريف حمص، وحلب',
    subtitleEn: 'Suwayda, Homs & Aleppo highlands',
    accentHex: '#7C3AED',
    peakMonths: [7, 8, 9],
    availableMonths: [6, 10],
    producingGovIds: ['suwayda', 'homs', 'aleppo', 'rif_dimashq', 'daraa'],
    consumingGovIds: ['damascus', 'latakia', 'tartus', 'hama', 'homs', 'aleppo'],
    fallbackPriceUsdPerKg: 0.55,
    defaultUnit: 'ton',
    seasonNoteAr: 'الذروة الصيفية بين تموز وأيلول للمائدة والصناعة الغذائية.',
    seasonNoteEn: 'Summer peak July–September for fresh table and processing.',
  },
  {
    id: 'pomegranate',
    exchangeCropId: 'pomegranate',
    ar: 'رمان',
    en: 'Pomegranate',
    subtitleAr: 'إدلب، اللاذقية، طرطوس، وحمص',
    subtitleEn: 'Idlib, coastal plains & Homs',
    accentHex: '#BE123C',
    peakMonths: [9, 10, 11],
    availableMonths: [12, 1],
    producingGovIds: ['idlib', 'latakia', 'tartus', 'homs', 'daraa'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'aleppo', 'hama', 'homs'],
    fallbackPriceUsdPerKg: 0.55,
    defaultUnit: 'ton',
    seasonNoteAr: 'موسم القطاف الخريفي وتصنيع دبس الرمان (أيلول–تشرين الثاني).',
    seasonNoteEn: 'Autumn harvest for fresh market and molasses processing.',
  },
  {
    id: 'figs',
    exchangeCropId: 'figs',
    ar: 'تين',
    en: 'Figs',
    subtitleAr: 'إدلب، حمص، وحلب واللاذقية',
    subtitleEn: 'Idlib, Homs, Aleppo & Latakia',
    accentHex: '#7E22CE',
    peakMonths: [7, 8, 9],
    availableMonths: [6, 10],
    producingGovIds: ['idlib', 'homs', 'aleppo', 'latakia', 'suwayda'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'aleppo', 'hama', 'tartus'],
    fallbackPriceUsdPerKg: 0.75,
    defaultUnit: 'ton',
    seasonNoteAr: 'ذروة التين الطازج والمجفف في أشهر الصيف (تموز–أيلول).',
    seasonNoteEn: 'Peak fresh and drying fig season during July–September.',
  },
  {
    id: 'pistachio',
    exchangeCropId: 'pistachio',
    ar: 'فستق حلبي',
    en: 'Pistachio',
    subtitleAr: 'حماة، حلب، وإدلب',
    subtitleEn: 'Hama, Aleppo & Idlib groves',
    accentHex: '#4D7C0F',
    peakMonths: [8, 9],
    availableMonths: [10, 11, 12, 1, 2, 3, 4, 5, 6, 7],
    producingGovIds: ['hama', 'aleppo', 'idlib', 'homs'],
    consumingGovIds: ['damascus', 'rif_dimashq', 'aleppo', 'homs', 'latakia', 'tartus'],
    fallbackPriceUsdPerKg: 4.5,
    defaultUnit: 'kg',
    seasonNoteAr: 'ذروة القطاف آب–أيلول مع توفر الفستق الجاف والمقشّر على مدار السنة.',
    seasonNoteEn: 'Harvest peak Aug–Sep with dried kernel stocks year-round.',
  },
  {
    id: 'garlic',
    exchangeCropId: 'garlic',
    ar: 'ثوم',
    en: 'Garlic',
    subtitleAr: 'الغوطة، حماة، حمص، ودرعا',
    subtitleEn: 'Ghouta, Hama, Homs & Daraa',
    accentHex: '#64748B',
    peakMonths: [5, 6],
    availableMonths: [7, 8, 9, 10, 11, 12, 1, 2, 3, 4],
    producingGovIds: ['rif_dimashq', 'hama', 'homs', 'daraa'],
    consumingGovIds: ['damascus', 'aleppo', 'latakia', 'tartus', 'homs', 'deir_ez_zor'],
    fallbackPriceUsdPerKg: 1.2,
    defaultUnit: 'ton',
    seasonNoteAr: 'حصاد أيار–حزيران وتوفر المخزون اليابس طوال العام.',
    seasonNoteEn: 'May–June harvest with dried bulb supply year-round.',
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
  { id: 'crate_5kg', ar: 'عبوة 5 كغ (الوزن الفارغ 300 غ)', en: '5 kg Crate (Tare: 300 g)' },
  { id: 'crate_9kg', ar: 'عبوة 9 كغ (الوزن الفارغ 800 غ)', en: '9 kg Crate (Tare: 800 g)' },
  { id: 'crate_12kg', ar: 'عبوة 12 كغ (الوزن الفارغ 950 غ)', en: '12 kg Crate (Tare: 950 g)' },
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
