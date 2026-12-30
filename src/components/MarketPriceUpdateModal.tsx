import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Loader2,
  Lock,
  Pencil,
  Save,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { Language, ReferencePriceRecord } from '../types';
import { db, OperationType, handleFirestoreError, sanitizeText } from '../firebase';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import {
  EXCHANGE_CROPS,
  buildReferencePriceDocId,
  getExchangeCropMeta,
} from '../data/marketCrops';
import {
  MarketPriceHistoryEntry,
  formatCsvRowForSheet,
} from '../utils/marketSeasonalConfig';

interface MarketPriceUpdateModalProps {
  isOpen: boolean;
  lang: Language;
  isSuperAdmin: boolean;
  defaultGovId: string; // specific govId or 'all'
  defaultCropId: string;
  defaultPrice?: number | null;
  referencePrices?: ReferencePriceRecord[];
  localPriceHistory?: MarketPriceHistoryEntry[];
  onClose: () => void;
  onSaved: (
    entry: MarketPriceHistoryEntry,
    meta: { sheetSynced: boolean; csvRow: string; replacedEntryId?: string }
  ) => void;
}

function getTodayIsoDate2026(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Damascus',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback
  }
  return new Date().toISOString().slice(0, 10);
}

interface StrategicCropOption {
  id: string;
  ar: string;
  en: string;
  dropdownAr?: string;
  dropdownEn?: string;
  peakSeasonAr: string;
  peakSeasonEn: string;
  statusAr: string;
  statusEn: string;
  regionPlaceholderAr?: string;
  regionPlaceholderEn?: string;
  regionSuggestionsAr?: string[];
  regionSuggestionsEn?: string[];
  gradingSuggestionsAr?: string[];
  gradingSuggestionsEn?: string[];
}

const HASAKAH_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'قمح قاسي وطري (حوراني / شام)',
    ar: 'قمح قاسي وطري (حوراني / شام)',
    en: 'Durum & Soft Wheat (Haurani / Sham)',
    dropdownAr: 'قمح قاسي وطري (حوراني / شام) - ذروة: أيار وحزيران',
    dropdownEn: 'Durum & Soft Wheat (Haurani / Sham) - Peak: May – Jun',
    peakSeasonAr: 'أيار - حزيران',
    peakSeasonEn: 'May – June',
    statusAr: 'مخزون صوامع ومطاحن متوفر حالياً',
    statusEn: 'Silos & Mills Stock Currently Available',
    regionPlaceholderAr: 'القامشلي / المالكية واليعربية / رأس العين وتل تمر',
    regionPlaceholderEn: 'Qamishli / Al-Malikiyah & Yarubiyah / Ras al-Ayn & Tell Tamer',
    regionSuggestionsAr: [
      'القامشلي - قمح قاسي',
      'المالكية واليعربية - قمح طري',
      'رأس العين وتل تمر - بذار معتمد',
    ],
    regionSuggestionsEn: [
      'Qamishli - Durum Wheat',
      'Al-Malikiyah & Yarubiyah - Soft Wheat',
      'Ras al-Ayn & Tell Tamer - Certified Seed',
    ],
    gradingSuggestionsAr: [
      'نخب أول تخزين صوامع ومطاحن',
      'بذار معتمد ومغربل',
      'درجة ثانية (رطوبة/شوائب متوسطة)',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Silos & Mills Storage',
      'Certified & Sifted Seed',
      'Grade 2 (Medium Moisture / Impurities)',
    ],
  },
  {
    id: 'شعير أبيض وأسود',
    ar: 'شعير أبيض وأسود',
    en: 'White & Black Barley',
    dropdownAr: 'شعير أبيض وأسود - ذروة: أيار وحزيران',
    dropdownEn: 'White & Black Barley - Peak: May – Jun',
    peakSeasonAr: 'أيار - حزيران',
    peakSeasonEn: 'May – June',
    statusAr: 'مخزون أعلاف وتصنيع متوفر طوال العام',
    statusEn: 'Feed & Processing Stock Available Year-Round',
    regionPlaceholderAr: 'الشدادي والهول / القامشلي / الحسكة',
    regionPlaceholderEn: 'Al-Shaddadi & Al-Hawl / Qamishli / Hasakah',
    regionSuggestionsAr: [
      'الشدادي والهول - شعير أسود',
      'القامشلي - شعير أبيض',
      'الحسكة - شعير علفي',
    ],
    regionSuggestionsEn: [
      'Al-Shaddadi & Al-Hawl - Black Barley',
      'Qamishli - White Barley',
      'Hasakah - Feed Barley',
    ],
    gradingSuggestionsAr: [
      'نخب أول مغربل للأعلاف',
      'نخب أول (تصنيع ومواشي)',
      'درجة ثانية (مخزون عادي)',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Sifted for Feed',
      'Grade 1 (Processing & Livestock)',
      'Grade 2 (Standard Stock)',
    ],
  },
  {
    id: 'عدس أحمر وقطن محبوب',
    ar: 'عدس أحمر وقطن محبوب',
    en: 'Red Lentils & Seed Cotton',
    dropdownAr: 'عدس أحمر وقطن محبوب - ذروة: أيار وأيلول',
    dropdownEn: 'Red Lentils & Seed Cotton - Peak: May & Sep',
    peakSeasonAr: 'العدس (أيار) / القطن (أيلول)',
    peakSeasonEn: 'Lentils (May) / Cotton (Sep)',
    statusAr: 'مخزون مفرز ومحلوج متوفر',
    statusEn: 'Sorted & Ginned Stock Available',
    regionPlaceholderAr: 'القامشلي وعامودا / تل تمر والخابور / الدرباسية',
    regionPlaceholderEn: 'Qamishli & Amuda / Tell Tamer & Khabur / Al-Darbasiyah',
    regionSuggestionsAr: [
      'القامشلي وعامودا - عدس أحمر',
      'تل تمر والخابور - قطن محبوب',
      'الدرباسية - بقوليات',
    ],
    regionSuggestionsEn: [
      'Qamishli & Amuda - Red Lentils',
      'Tell Tamer & Khabur - Seed Cotton',
      'Al-Darbasiyah - Legumes',
    ],
    gradingSuggestionsAr: [
      'عدس أحمر نخب أول مفرز للتصدير',
      'قطن نخب أول تيلة نظيفة (محالج)',
      'درجة ثانية (تخزين محلي)',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Sorted Red Lentils for Export',
      'Grade 1 Clean Fiber Cotton (Ginning)',
      'Grade 2 (Local Storage)',
    ],
  },
];

const IDLIB_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'olive_oil_local',
    ar: 'زيت زيتون بلدي (بكر / مائدة)',
    en: 'Local Olive Oil (Virgin / Table)',
    dropdownAr: 'زيت زيتون بلدي (بكر / مائدة) - ذروة: تشرين الأول والثاني',
    dropdownEn: 'Local Olive Oil (Virgin / Table) - Peak: Oct – Nov',
    peakSeasonAr: 'تشرين الأول والثاني',
    peakSeasonEn: 'October – November',
    statusAr: 'متوفر في المخازن والمعاصر',
    statusEn: 'Available in Presses & Storage',
    regionPlaceholderAr: 'سلقين / حارم / كفر تخاريم (صوراني / خلخالي)',
    regionPlaceholderEn: 'Salqin / Harem / Kafr Takharim (Sourani / Khalkhali)',
    regionSuggestionsAr: [
      'سلقين - صوراني',
      'حارم - خلخالي',
      'كفر تخاريم - بكر',
    ],
    regionSuggestionsEn: [
      'Salqin - Sourani',
      'Harem - Khalkhali',
      'Kafr Takharim - Virgin',
    ],
  },
  {
    id: 'pistachio_aleppo',
    ar: 'فستق حلبي (عاشوري / قلب أخضر)',
    en: 'Aleppo Pistachio (Ashouri / Green Kernel)',
    dropdownAr: 'فستق حلبي (عاشوري / قلب أخضر) - ذروة: آب وأيلول',
    dropdownEn: 'Aleppo Pistachio (Ashouri / Green Kernel) - Peak: Aug – Sep',
    peakSeasonAr: 'آب وأيلول',
    peakSeasonEn: 'August – September',
    statusAr: 'متوفر في المخازن المبردة والمجففة',
    statusEn: 'Available in Cold & Dry Storage',
    regionPlaceholderAr: 'معرة النعمان / خان شيخون / سراقب (عاشوري / باتوري)',
    regionPlaceholderEn: 'Maarrat al-Numan / Khan Shaykhun / Saraqib (Ashouri / Batouri)',
    regionSuggestionsAr: [
      'معرة النعمان - عاشوري',
      'خان شيخون - باتوري',
      'سراقب - قلب أخضر',
    ],
    regionSuggestionsEn: [
      'Maarrat al-Numan - Ashouri',
      'Khan Shaykhun - Batouri',
      'Saraqib - Green Kernel',
    ],
  },
  {
    id: 'dried_figs_local',
    ar: 'تين مجفف بلدي (حبة بيضاء / شك)',
    en: 'Local Dried Figs (White / Threaded)',
    dropdownAr: 'تين مجفف بلدي (حبة بيضاء / شك) - ذروة: آب وأيلول',
    dropdownEn: 'Local Dried Figs (White / Threaded) - Peak: Aug – Sep',
    peakSeasonAr: 'آب وأيلول',
    peakSeasonEn: 'August – September',
    statusAr: 'متوفر ضمن المخزون الموسمي',
    statusEn: 'Seasonal Stock Available',
    regionPlaceholderAr: 'جبل الزاوية / أريحا / ريف إدلب الغربي (تين بلدي أبيض)',
    regionPlaceholderEn: 'Jabal al-Zawiya / Ariha / West Idlib (White Local Fig)',
    regionSuggestionsAr: [
      'جبل الزاوية - بلدي',
      'أريحا - شك ممتاز',
      'ريف إدلب الغربي - مجفف',
    ],
    regionSuggestionsEn: [
      'Jabal al-Zawiya - Local',
      'Ariha - Premium Threaded',
      'West Idlib - Dried',
    ],
  },
];

const LATAKIA_REGION_PLACEHOLDER_AR = 'جبلة / القرداحة / البصة والهنادي';
const LATAKIA_REGION_PLACEHOLDER_EN = 'Jableh / Qardaha / Al-Bassa & Al-Hanadi';
const LATAKIA_REGION_SUGGESTIONS_AR = [
  'جبلة - أبو صرة',
  'القرداحة - يافاوي',
  'البصة والهنادي - كليمنتين',
];
const LATAKIA_REGION_SUGGESTIONS_EN = [
  'Jableh - Abu Surra',
  'Qardaha - Jaffa',
  'Al-Bassa & Al-Hanadi - Clementine',
];

const TARTUS_REGION_PLACEHOLDER_AR = 'بانياس / صافيتا / سهل عكار';
const TARTUS_REGION_PLACEHOLDER_EN = 'Baniyas / Safita / Akkar Plain';
const TARTUS_REGION_SUGGESTIONS_AR = [
  'بانياس - ليمون حامض',
  'صافيتا - أبو صرة',
  'سهل عكار - فالنسيا',
];
const TARTUS_REGION_SUGGESTIONS_EN = [
  'Baniyas - Lemon',
  'Safita - Abu Surra',
  'Akkar Plain - Valencia',
];

const LATAKIA_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'حمضيات - أبو صرة ويافاوي',
    ar: 'حمضيات - أبو صرة ويافاوي',
    en: 'Citrus - Abu Surra & Jaffa',
    dropdownAr: 'حمضيات - أبو صرة ويافاوي (ذروة: تشرين الثاني - شباط)',
    dropdownEn: 'Citrus - Abu Surra & Jaffa (Peak: Nov – Feb)',
    peakSeasonAr: 'تشرين الثاني - شباط',
    peakSeasonEn: 'November – February',
    statusAr: 'قطاف طازج وتوريد يومي نشط',
    statusEn: 'Fresh Harvest & Active Daily Supply',
    regionPlaceholderAr: LATAKIA_REGION_PLACEHOLDER_AR,
    regionPlaceholderEn: LATAKIA_REGION_PLACEHOLDER_EN,
    regionSuggestionsAr: LATAKIA_REGION_SUGGESTIONS_AR,
    regionSuggestionsEn: LATAKIA_REGION_SUGGESTIONS_EN,
  },
  {
    id: 'حمضيات - كليمنتين ومندرين',
    ar: 'حمضيات - كليمنتين ومندرين',
    en: 'Citrus - Clementine & Mandarin',
    dropdownAr: 'حمضيات - كليمنتين ومندرين (ذروة: تشرين الثاني - كانون الثاني)',
    dropdownEn: 'Citrus - Clementine & Mandarin (Peak: Nov – Jan)',
    peakSeasonAr: 'تشرين الثاني - شباط',
    peakSeasonEn: 'November – February',
    statusAr: 'قطاف طازج وتوريد يومي نشط',
    statusEn: 'Fresh Harvest & Active Daily Supply',
    regionPlaceholderAr: LATAKIA_REGION_PLACEHOLDER_AR,
    regionPlaceholderEn: LATAKIA_REGION_PLACEHOLDER_EN,
    regionSuggestionsAr: LATAKIA_REGION_SUGGESTIONS_AR,
    regionSuggestionsEn: LATAKIA_REGION_SUGGESTIONS_EN,
  },
  {
    id: 'حمضيات - ليمون حامض وغرافون',
    ar: 'حمضيات - ليمون حامض وغرافون',
    en: 'Citrus - Lemon & Grapefruit',
    dropdownAr: 'حمضيات - ليمون حامض وغرافون (ذروة: تشرين الثاني - آذار)',
    dropdownEn: 'Citrus - Lemon & Grapefruit (Peak: Nov – Mar)',
    peakSeasonAr: 'تشرين الثاني - شباط',
    peakSeasonEn: 'November – February',
    statusAr: 'قطاف طازج وتوريد يومي نشط',
    statusEn: 'Fresh Harvest & Active Daily Supply',
    regionPlaceholderAr: LATAKIA_REGION_PLACEHOLDER_AR,
    regionPlaceholderEn: LATAKIA_REGION_PLACEHOLDER_EN,
    regionSuggestionsAr: LATAKIA_REGION_SUGGESTIONS_AR,
    regionSuggestionsEn: LATAKIA_REGION_SUGGESTIONS_EN,
  },
];

const TARTUS_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'حمضيات - ليمون حامض ماير وشهري',
    ar: 'حمضيات - ليمون حامض ماير وشهري',
    en: 'Citrus - Meyer & Monthly Lemon',
    dropdownAr: 'حمضيات - ليمون حامض ماير وشهري (ذروة: تشرين الثاني - آذار)',
    dropdownEn: 'Citrus - Meyer & Monthly Lemon (Peak: Nov – Mar)',
    peakSeasonAr: 'تشرين الثاني - شباط',
    peakSeasonEn: 'November – February',
    statusAr: 'قطاف طازج وتوريد يومي نشط',
    statusEn: 'Fresh Harvest & Active Daily Supply',
    regionPlaceholderAr: TARTUS_REGION_PLACEHOLDER_AR,
    regionPlaceholderEn: TARTUS_REGION_PLACEHOLDER_EN,
    regionSuggestionsAr: TARTUS_REGION_SUGGESTIONS_AR,
    regionSuggestionsEn: TARTUS_REGION_SUGGESTIONS_EN,
  },
  {
    id: 'حمضيات - أبو صرة وفالنسيا',
    ar: 'حمضيات - أبو صرة وفالنسيا',
    en: 'Citrus - Abu Surra & Valencia',
    dropdownAr: 'حمضيات - أبو صرة وفالنسيا (ذروة: كانون الأول - نيسان)',
    dropdownEn: 'Citrus - Abu Surra & Valencia (Peak: Dec – Apr)',
    peakSeasonAr: 'تشرين الثاني - شباط',
    peakSeasonEn: 'November – February',
    statusAr: 'قطاف طازج وتوريد يومي نشط',
    statusEn: 'Fresh Harvest & Active Daily Supply',
    regionPlaceholderAr: TARTUS_REGION_PLACEHOLDER_AR,
    regionPlaceholderEn: TARTUS_REGION_PLACEHOLDER_EN,
    regionSuggestionsAr: TARTUS_REGION_SUGGESTIONS_AR,
    regionSuggestionsEn: TARTUS_REGION_SUGGESTIONS_EN,
  },
  {
    id: 'خضار محمية - بندورة وخيار',
    ar: 'خضار محمية - بندورة وخيار',
    en: 'Greenhouse Vegetables - Tomatoes & Cucumber',
    dropdownAr: 'خضار محمية - بندورة وخيار (ذروة: كانون الأول - أيار)',
    dropdownEn: 'Greenhouse Vegetables - Tomatoes & Cucumber (Peak: Dec – May)',
    peakSeasonAr: 'تشرين الثاني - شباط',
    peakSeasonEn: 'November – February',
    statusAr: 'قطاف طازج وتوريد يومي نشط',
    statusEn: 'Fresh Harvest & Active Daily Supply',
    regionPlaceholderAr: TARTUS_REGION_PLACEHOLDER_AR,
    regionPlaceholderEn: TARTUS_REGION_PLACEHOLDER_EN,
    regionSuggestionsAr: TARTUS_REGION_SUGGESTIONS_AR,
    regionSuggestionsEn: TARTUS_REGION_SUGGESTIONS_EN,
  },
];

const ALEPPO_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'فستق حلبي (عاشوري / باتوري / قلب أخضر)',
    ar: 'فستق حلبي (عاشوري / باتوري / قلب أخضر)',
    en: 'Aleppo Pistachio (Ashouri / Batouri / Green Kernel)',
    dropdownAr: 'فستق حلبي (عاشوري / باتوري / قلب أخضر) - ذروة: آب وأيلول',
    dropdownEn: 'Aleppo Pistachio (Ashouri / Batouri / Green Kernel) - Peak: Aug – Sep',
    peakSeasonAr: 'آب-أيلول / تشرين الأول',
    peakSeasonEn: 'Aug–Sep / October',
    statusAr: 'مخزون مفرز متوفر للتداول والتصدير',
    statusEn: 'Sorted Stock Available for Trade & Export',
    regionPlaceholderAr: 'حلب / السفيرة / ريف حلب (عاشوري / باتوري / قلب أخضر)',
    regionPlaceholderEn: 'Aleppo / Al-Safira / Aleppo Countryside',
    regionSuggestionsAr: [
      'حلب - عاشوري مفتوح',
      'السفيرة - باتوري',
      'ريف حلب - قلب أخضر للحلويات',
    ],
    regionSuggestionsEn: [
      'Aleppo - Open Ashouri',
      'Al-Safira - Batouri',
      'Aleppo Countryside - Green Kernel',
    ],
  },
  {
    id: 'زيتون وزيت عفرين (بكر / مائدة)',
    ar: 'زيتون وزيت عفرين (بكر / مائدة)',
    en: 'Afrin Olives & Oil (Virgin / Table)',
    dropdownAr: 'زيتون وزيت عفرين (بكر / مائدة) - ذروة: تشرين الأول والثاني',
    dropdownEn: 'Afrin Olives & Oil (Virgin / Table) - Peak: Oct – Nov',
    peakSeasonAr: 'آب-أيلول / تشرين الأول',
    peakSeasonEn: 'Aug–Sep / October',
    statusAr: 'مخزون مفرز متوفر للتداول والتصدير',
    statusEn: 'Sorted Stock Available for Trade & Export',
    regionPlaceholderAr: 'عفرين / جنديرس / راجو (زيت بكر / زيتون مائدة)',
    regionPlaceholderEn: 'Afrin / Jindires / Rajo',
    regionSuggestionsAr: [
      'عفرين - زيت بكر ممتاز',
      'جنديرس - زيتون مائدة',
      'راجو - زيت عفريني',
    ],
    regionSuggestionsEn: [
      'Afrin - Premium Virgin Oil',
      'Jindires - Table Olives',
      'Rajo - Afrin Olive Oil',
    ],
  },
  {
    id: 'بقوليات وكمون (عدس أحمر / كمون بلدي)',
    ar: 'بقوليات وكمون (عدس أحمر / كمون بلدي)',
    en: 'Legumes & Cumin (Red Lentils / Local Cumin)',
    dropdownAr: 'بقوليات وكمون (عدس أحمر / كمون بلدي) - ذروة: أيار وحزيران',
    dropdownEn: 'Legumes & Cumin (Red Lentils / Local Cumin) - Peak: May – Jun',
    peakSeasonAr: 'آب-أيلول / تشرين الأول',
    peakSeasonEn: 'Aug–Sep / October',
    statusAr: 'مخزون مفرز متوفر للتداول والتصدير',
    statusEn: 'Sorted Stock Available for Trade & Export',
    regionPlaceholderAr: 'الباب / منبج / الأتارب (كمون / عدس أحمر / حمص)',
    regionPlaceholderEn: 'Al-Bab / Manbij / Al-Atarib',
    regionSuggestionsAr: [
      'الباب - كمون بلدي مغربل',
      'منبج - عدس أحمر',
      'الأتارب - حمص وبقوليات',
    ],
    regionSuggestionsEn: [
      'Al-Bab - Sifted Local Cumin',
      'Manbij - Red Lentils',
      'Al-Atarib - Chickpeas & Legumes',
    ],
  },
];

const HAMA_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'فستق حلبي حموي (مورك / صوران)',
    ar: 'فستق حلبي حموي (مورك / صوران)',
    en: 'Hama Pistachio (Morek / Suran)',
    dropdownAr: 'فستق حلبي حموي (مورك / صوران) - ذروة: آب وأيلول',
    dropdownEn: 'Hama Pistachio (Morek / Suran) - Peak: Aug – Sep',
    peakSeasonAr: 'آب-أيلول / تشرين الثاني',
    peakSeasonEn: 'Aug–Sep / November',
    statusAr: 'مخزون برادات وصوامع متوفر حالياً',
    statusEn: 'Cold Storage & Silo Stock Currently Available',
    regionPlaceholderAr: 'مورك / صوران / كفر زيتا (عاشوري / ناب الجمل / باتوري)',
    regionPlaceholderEn: 'Morek / Suran / Kafr Zita',
    regionSuggestionsAr: [
      'مورك - عاشوري مفتوح',
      'صوران - ناب الجمل',
      'كفر زيتا - باتوري',
    ],
    regionSuggestionsEn: [
      'Morek - Open Ashouri',
      'Suran - Nab Al-Jamal',
      'Kafr Zita - Batouri',
    ],
  },
  {
    id: 'بطاطا وبصل يابس (عروة خريفية وبرادات)',
    ar: 'بطاطا وبصل يابس (عروة خريفية وبرادات)',
    en: 'Potatoes & Dry Onions (Autumn & Cold Storage)',
    dropdownAr: 'بطاطا وبصل يابس (عروة خريفية وبرادات) - ذروة: أيار وتشرين الثاني',
    dropdownEn: 'Potatoes & Dry Onions (Autumn & Cold Storage) - Peak: May & Nov',
    peakSeasonAr: 'آب-أيلول / تشرين الثاني',
    peakSeasonEn: 'Aug–Sep / November',
    statusAr: 'مخزون برادات وصوامع متوفر حالياً',
    statusEn: 'Cold Storage & Silo Stock Currently Available',
    regionPlaceholderAr: 'سهل الغاب / سلمية / محردة (سبونتا / بصل يابس / برادات)',
    regionPlaceholderEn: 'Al-Ghab Plain / Salamiyah / Mhardeh',
    regionSuggestionsAr: [
      'سهل الغاب - بطاطا سبونتا',
      'سلمية - بصل يابس',
      'محردة - بطاطا برادات',
    ],
    regionSuggestionsEn: [
      'Al-Ghab Plain - Spunta Potatoes',
      'Salamiyah - Dry Onions',
      'Mhardeh - Cold Storage Potatoes',
    ],
  },
  {
    id: 'قمح وشوندر سكري (سهل الغاب)',
    ar: 'قمح وشوندر سكري (سهل الغاب)',
    en: 'Wheat & Sugar Beet (Al-Ghab Plain)',
    dropdownAr: 'قمح وشوندر سكري (سهل الغاب) - ذروة: حزيران',
    dropdownEn: 'Wheat & Sugar Beet (Al-Ghab Plain) - Peak: June',
    peakSeasonAr: 'آب-أيلول / تشرين الثاني',
    peakSeasonEn: 'Aug–Sep / November',
    statusAr: 'مخزون برادات وصوامع متوفر حالياً',
    statusEn: 'Cold Storage & Silo Stock Currently Available',
    regionPlaceholderAr: 'السقيلبية / سهل الغاب / حماة (قمح مروي / شوندر سكري / حبوب)',
    regionPlaceholderEn: 'Al-Suqaylabiyah / Al-Ghab Plain / Hama',
    regionSuggestionsAr: [
      'السقيلبية - قمح مروي',
      'سهل الغاب - شوندر سكري',
      'حماة - حبوب مخزنة',
    ],
    regionSuggestionsEn: [
      'Al-Suqaylabiyah - Irrigated Wheat',
      'Al-Ghab Plain - Sugar Beet',
      'Hama - Stored Grains',
    ],
  },
];

const HOMS_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'بطاطا حمصية (سبونتا / أريزونا)',
    ar: 'بطاطا حمصية (سبونتا / أريزونا)',
    en: 'Homs Potatoes (Spunta / Arizona)',
    dropdownAr: 'بطاطا حمصية (سبونتا / أريزونا) - ذروة: حزيران وتشرين الثاني',
    dropdownEn: 'Homs Potatoes (Spunta / Arizona) - Peak: Jun & Nov',
    peakSeasonAr: 'حزيران وتشرين الثاني',
    peakSeasonEn: 'June & November',
    statusAr: 'مخزون برادات وسوق الجملة متوفر',
    statusEn: 'Cold Storage & Wholesale Stock Available',
    regionPlaceholderAr: 'القصير / تلكلخ / ريف حمص (سبونتا / أريزونا / عروة خريفية)',
    regionPlaceholderEn: 'Al-Qusayr / Talkalakh / Homs Countryside',
    regionSuggestionsAr: [
      'القصير - بطاطا سبونتا',
      'تلكلخ - بطاطا أريزونا',
      'ريف حمص - عروة خريفية',
    ],
    regionSuggestionsEn: [
      'Al-Qusayr - Spunta Potatoes',
      'Talkalakh - Arizona Potatoes',
      'Homs Countryside - Autumn Crop',
    ],
  },
  {
    id: 'عنب ومشتقاته (زبيب / دبس / مائدة)',
    ar: 'عنب ومشتقاته (زبيب / دبس / مائدة)',
    en: 'Grapes & Products (Raisins / Molasses / Table)',
    dropdownAr: 'عنب ومشتقاته (زبيب / دبس / مائدة) - ذروة: آب وأيلول',
    dropdownEn: 'Grapes & Products (Raisins / Molasses / Table) - Peak: Aug – Sep',
    peakSeasonAr: 'آب وأيلول',
    peakSeasonEn: 'August – September',
    statusAr: 'متوفر ضمن المخزون الموسمي والمجفف',
    statusEn: 'Seasonal & Dried Stock Available',
    regionPlaceholderAr: 'زيدل وفيروزة / صدد / المخرم (عنب حلواني / زبيب / دبس عنب)',
    regionPlaceholderEn: 'Zaidal & Fairouzeh / Sadad / Al-Mukharram',
    regionSuggestionsAr: [
      'زيدل وفيروزة - عنب حلواني',
      'صدد - زبيب بلدي',
      'المخرم - دبس عنب',
    ],
    regionSuggestionsEn: [
      'Zaidal & Fairouzeh - Halwani Grapes',
      'Sadad - Local Raisins',
      'Al-Mukharram - Grape Molasses',
    ],
  },
  {
    id: 'تفاح ولوز جبلي (شين / القصير)',
    ar: 'تفاح ولوز جبلي (شين / القصير)',
    en: 'Mountain Apples & Almonds (Shin / Al-Qusayr)',
    dropdownAr: 'تفاح ولوز جبلي (شين / القصير) - ذروة: نيسان وأيلول',
    dropdownEn: 'Mountain Apples & Almonds (Shin / Al-Qusayr) - Peak: Apr & Sep',
    peakSeasonAr: 'نيسان وأيلول',
    peakSeasonEn: 'April & September',
    statusAr: 'مخزون برادات ومكسرات جبلية متوفر',
    statusEn: 'Cold Storage & Mountain Nuts Available',
    regionPlaceholderAr: 'شين ومرمريتا / القصير / ريف حمص الغربي (تفاح برادات / لوز يابس)',
    regionPlaceholderEn: 'Shin & Marmarita / Al-Qusayr / West Homs',
    regionSuggestionsAr: [
      'شين ومرمريتا - تفاح برادات',
      'القصير - لوز يابس',
      'ريف حمص الغربي - فاكهة',
    ],
    regionSuggestionsEn: [
      'Shin & Marmarita - Cold Storage Apples',
      'Al-Qusayr - Dry Almonds',
      'West Homs - Fruits',
    ],
  },
];

const RAQQA_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'قطن محبوب (حلب 90 / حلب 118)',
    ar: 'قطن محبوب (حلب 90 / حلب 118)',
    en: 'Seed Cotton (Aleppo 90 / Aleppo 118)',
    dropdownAr: 'قطن محبوب (حلب 90 / حلب 118) - ذروة: أيلول وتشرين الأول',
    dropdownEn: 'Seed Cotton (Aleppo 90 / Aleppo 118) - Peak: Sep – Oct',
    peakSeasonAr: 'أيلول - تشرين الأول',
    peakSeasonEn: 'September – October',
    statusAr: 'مخزون محلوج وصناعي متوفر حالياً',
    statusEn: 'Ginned & Industrial Stock Currently Available',
    regionPlaceholderAr: 'الطبقة / الرقة / ريف الفرات (حلب 90 / حلب 118)',
    regionPlaceholderEn: 'Al-Tabqa / Raqqa / Euphrates Countryside',
    regionSuggestionsAr: [
      'الطبقة - قطن مروي',
      'الرقة - حلب 118',
      'ريف الفرات - قطن محبوب',
    ],
    regionSuggestionsEn: [
      'Al-Tabqa - Irrigated Cotton',
      'Raqqa - Aleppo 118',
      'Euphrates Countryside - Seed Cotton',
    ],
    gradingSuggestionsAr: [
      'نخب أول تيلة نظيفة (توريد محالج)',
      'نخب أول (تخزين صناعي)',
      'درجة ثانية (رطوبة متوسطة)',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Clean Fiber (Ginning Supply)',
      'Grade 1 (Industrial Storage)',
      'Grade 2 (Medium Moisture)',
    ],
  },
  {
    id: 'قمح مروي (قاسي / طري)',
    ar: 'قمح مروي (قاسي / طري)',
    en: 'Irrigated Wheat (Durum / Soft)',
    dropdownAr: 'قمح مروي (قاسي / طري) - ذروة: أيار وحزيران',
    dropdownEn: 'Irrigated Wheat (Durum / Soft) - Peak: May – Jun',
    peakSeasonAr: 'أيار - حزيران',
    peakSeasonEn: 'May – June',
    statusAr: 'مخزون صوامع ومطاحن متوفر حالياً',
    statusEn: 'Silos & Mills Stock Currently Available',
    regionPlaceholderAr: 'مشاريع الفرات / الطبقة / المنصورة (قاسي / طري)',
    regionPlaceholderEn: 'Euphrates Projects / Al-Tabqa / Al-Mansoura',
    regionSuggestionsAr: [
      'مشاريع الفرات - قمح قاسي',
      'الطبقة - قمح طري',
      'المنصورة - بذار معتمد',
    ],
    regionSuggestionsEn: [
      'Euphrates Projects - Durum Wheat',
      'Al-Tabqa - Soft Wheat',
      'Al-Mansoura - Certified Seed',
    ],
    gradingSuggestionsAr: [
      'نخب أول تخزين صوامع ومطاحن',
      'بذار معتمد ومغربل',
      'درجة ثانية (علف وتصنيع)',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Silos & Mills Storage',
      'Certified & Sifted Seed',
      'Grade 2 (Feed & Processing)',
    ],
  },
  {
    id: 'ذرة صفراء علفية وصناعية',
    ar: 'ذرة صفراء علفية وصناعية',
    en: 'Yellow Corn (Feed & Industrial)',
    dropdownAr: 'ذرة صفراء علفية وصناعية - ذروة: تشرين الأول والثاني',
    dropdownEn: 'Yellow Corn (Feed & Industrial) - Peak: Oct – Nov',
    peakSeasonAr: 'تشرين الأول - تشرين الثاني',
    peakSeasonEn: 'October – November',
    statusAr: 'مخزون مجفف متوفر للأعلاف',
    statusEn: 'Dried Stock Available for Feed',
    regionPlaceholderAr: 'ريف الرقة / الكرامة والسبخة / سهل الفرات',
    regionPlaceholderEn: 'Raqqa Countryside / Al-Karamah & Al-Sabkhah / Euphrates Plain',
    regionSuggestionsAr: [
      'ريف الرقة - ذرة صفراء',
      'الكرامة والسبخة - علفية',
      'سهل الفرات - ذرة مجففة',
    ],
    regionSuggestionsEn: [
      'Raqqa Countryside - Yellow Corn',
      'Al-Karamah & Al-Sabkhah - Feed Corn',
      'Euphrates Plain - Dried Corn',
    ],
    gradingSuggestionsAr: [
      'نخب أول مجفف (رطوبة ≤ 14%)',
      'مغربل للأعلاف والدواجن',
      'درجة ثانية (تصنيع)',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Dried (Moisture ≤ 14%)',
      'Sifted for Feed & Poultry',
      'Grade 2 (Processing)',
    ],
  },
];

const DEIR_EZ_ZOR_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'قطن فراتي محبوب (حلب 90 / 118)',
    ar: 'قطن فراتي محبوب (حلب 90 / 118)',
    en: 'Euphrates Seed Cotton (Aleppo 90 / 118)',
    dropdownAr: 'قطن فراتي محبوب (حلب 90 / 118) - ذروة: أيلول وتشرين الأول',
    dropdownEn: 'Euphrates Seed Cotton (Aleppo 90 / 118) - Peak: Sep – Oct',
    peakSeasonAr: 'أيلول - تشرين الأول',
    peakSeasonEn: 'September – October',
    statusAr: 'مخزون محلوج وصناعي متوفر',
    statusEn: 'Ginned & Industrial Stock Available',
    regionPlaceholderAr: 'الميادين / البوكمال / ريف دير الزور',
    regionPlaceholderEn: 'Al-Mayadin / Al-Bukamal / Deir ez-Zor Countryside',
    regionSuggestionsAr: [
      'الميادين - قطن فراتي',
      'البوكمال - قطن محبوب',
      'ريف دير الزور',
    ],
    regionSuggestionsEn: [
      'Al-Mayadin - Euphrates Cotton',
      'Al-Bukamal - Seed Cotton',
      'Deir ez-Zor Countryside',
    ],
    gradingSuggestionsAr: [
      'نخب أول تيلة نظيفة (توريد محالج)',
      'تخزين صناعي',
      'درجة ثانية',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Clean Fiber (Ginning Supply)',
      'Industrial Storage',
      'Grade 2',
    ],
  },
  {
    id: 'قمح وذرة صفراء',
    ar: 'قمح وذرة صفراء',
    en: 'Wheat & Yellow Corn',
    dropdownAr: 'قمح وذرة صفراء - ذروة: أيار وتشرين الأول',
    dropdownEn: 'Wheat & Yellow Corn - Peak: May & Oct',
    peakSeasonAr: 'القمح (أيار) / الذرة (تشرين الأول)',
    peakSeasonEn: 'Wheat (May) / Corn (Oct)',
    statusAr: 'مخزون صوامع وأعلاف',
    statusEn: 'Silos & Feed Stock Available',
    regionPlaceholderAr: 'سهل الفرات / دير الزور / الميادين',
    regionPlaceholderEn: 'Euphrates Plain / Deir ez-Zor / Al-Mayadin',
    regionSuggestionsAr: [
      'سهل الفرات - قمح مروي',
      'دير الزور - ذرة صفراء',
      'الميادين - حبوب',
    ],
    regionSuggestionsEn: [
      'Euphrates Plain - Irrigated Wheat',
      'Deir ez-Zor - Yellow Corn',
      'Al-Mayadin - Grains',
    ],
    gradingSuggestionsAr: [
      'نخب أول تخزين صوامع ومطاحن',
      'مجفف للأعلاف (رطوبة ≤ 14%)',
      'درجة ثانية',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Silos & Mills Storage',
      'Dried for Feed (Moisture ≤ 14%)',
      'Grade 2',
    ],
  },
  {
    id: 'سمسم فراتي بلدي',
    ar: 'سمسم فراتي بلدي',
    en: 'Local Euphrates Sesame',
    dropdownAr: 'سمسم فراتي بلدي - ذروة: أيلول وتشرين الأول',
    dropdownEn: 'Local Euphrates Sesame - Peak: Sep – Oct',
    peakSeasonAr: 'أيلول - تشرين الأول',
    peakSeasonEn: 'September – October',
    statusAr: 'مخزون مفرز للتصنيع والطحينة',
    statusEn: 'Sorted Stock for Processing & Tahini',
    regionPlaceholderAr: 'الميادين / البوكمال / العشارة',
    regionPlaceholderEn: 'Al-Mayadin / Al-Bukamal / Al-Asharah',
    regionSuggestionsAr: [
      'الميادين - سمسم بلدي',
      'البوكمال - سمسم أحمر',
      'العشارة',
    ],
    regionSuggestionsEn: [
      'Al-Mayadin - Local Sesame',
      'Al-Bukamal - Red Sesame',
      'Al-Asharah',
    ],
    gradingSuggestionsAr: [
      'نخب أول مغربل ومنقى للتصدير',
      'مخصص لمعامل الطحينة والحلاوة',
      'درجة ثانية',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Sifted & Cleaned for Export',
      'Tahini & Halawa Manufacturing',
      'Grade 2',
    ],
  },
];

const RIF_DIMASHQ_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'خضار ورقية وشتوية (غوطة دمشق)',
    ar: 'خضار ورقية وشتوية (غوطة دمشق)',
    en: 'Leafy & Winter Vegetables (Damascus Ghouta)',
    dropdownAr: 'خضار ورقية وشتوية (غوطة دمشق) - ذروة: تشرين الثاني - آذار',
    dropdownEn: 'Leafy & Winter Vegetables (Ghouta) - Peak: Nov – Mar',
    peakSeasonAr: 'تشرين الثاني - آذار',
    peakSeasonEn: 'November – March',
    statusAr: 'ذروة الإنتاج الحالي - قطاف يومي طازج',
    statusEn: 'Active Peak Season - Fresh Daily Harvest',
    regionPlaceholderAr: 'الغوطة الشرقية / دوما والكسوة / داريا',
    regionPlaceholderEn: 'Eastern Ghouta / Douma & Al-Kiswah / Darayya',
    regionSuggestionsAr: [
      'الغوطة الشرقية - ورقية',
      'دوما والكسوة - ملفوف وزهرة',
      'داريا',
    ],
    regionSuggestionsEn: [
      'Eastern Ghouta - Leafy Greens',
      'Douma & Al-Kiswah - Cabbage & Cauliflower',
      'Darayya',
    ],
    gradingSuggestionsAr: [
      'نخب أول - سقاية نظيفة (قطاف اليوم)',
      'توضيب ربطات قياسية (سوق الهال)',
      'فرز ممتاز (تصدير ومطاعم)',
      'فرز ثانٍ (استهلاك محلي)',
    ],
    gradingSuggestionsEn: [
      'Grade 1 - Clean Irrigation (Fresh Today)',
      'Standard Bundle Packing (Wholesale Market)',
      'Premium Sort (Export & Restaurants)',
      'Grade 2 (Local Consumption)',
    ],
  },
  {
    id: 'تفاح الزبداني وسرغايا',
    ar: 'تفاح الزبداني وسرغايا',
    en: 'Zabadani & Serghaya Apples',
    dropdownAr: 'تفاح الزبداني وسرغايا - ذروة: أيلول وتشرين الأول',
    dropdownEn: 'Zabadani & Serghaya Apples - Peak: Sep – Oct',
    peakSeasonAr: 'أيلول - تشرين الأول',
    peakSeasonEn: 'September – October',
    statusAr: 'متوفر في البرادات حالياً',
    statusEn: 'Currently Available in Cold Storage',
    regionPlaceholderAr: 'الزبداني / سرغايا / بلودان ومضايا',
    regionPlaceholderEn: 'Zabadani / Serghaya / Bloudan & Madaya',
    regionSuggestionsAr: [
      'الزبداني - ستاركن',
      'سرغايا - غولدن',
      'بلودان ومضايا',
    ],
    regionSuggestionsEn: [
      'Zabadani - Starking',
      'Serghaya - Golden',
      'Bloudan & Madaya',
    ],
    gradingSuggestionsAr: [
      'نخب أول أكسترا (تخزين برادات وتصدير)',
      'نخب أول مائدة',
      'درجة ثانية للعصير',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Extra (Cold Storage & Export)',
      'Grade 1 Table',
      'Grade 2 for Juice',
    ],
  },
  {
    id: 'فواكه صيفية (كرز / مشمش / دراق)',
    ar: 'فواكه صيفية (كرز / مشمش / دراق)',
    en: 'Summer Fruits (Cherries / Apricots / Peaches)',
    dropdownAr: 'فواكه صيفية (كرز / مشمش / دراق) - ذروة: أيار - تموز',
    dropdownEn: 'Summer Fruits (Cherries / Apricots / Peaches) - Peak: May – Jul',
    peakSeasonAr: 'أيار - تموز',
    peakSeasonEn: 'May – July',
    statusAr: 'خارج الموسم الحالي - مجففات/مربيات متوفرة',
    statusEn: 'Off-Season - Dried Fruits & Jams Available',
    regionPlaceholderAr: 'وادي بردى / الغوطة / الزبداني',
    regionPlaceholderEn: 'Barada Valley / Ghouta / Zabadani',
    regionSuggestionsAr: [
      'وادي بردى - كرز',
      'الغوطة - مشمش بلدي',
      'الزبداني - دراق',
    ],
    regionSuggestionsEn: [
      'Barada Valley - Cherries',
      'Ghouta - Local Apricots',
      'Zabadani - Peaches',
    ],
    gradingSuggestionsAr: [
      'نخب أول أكسترا للتصدير',
      'مخصص للتجفيف والمربيات (قمر الدين)',
      'درجة ثانية',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Extra for Export',
      'Drying & Jams (Qamar al-Din)',
      'Grade 2',
    ],
  },
];

const DAMASCUS_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'بورصة الخضار المركزية',
    ar: 'بورصة الخضار المركزية',
    en: 'Central Vegetables Exchange',
    dropdownAr: 'بورصة الخضار المركزية - تداول يومي على مدار العام',
    dropdownEn: 'Central Vegetables Exchange - Daily Year-Round',
    peakSeasonAr: 'تداول يومي نشط على مدار العام',
    peakSeasonEn: 'Active Daily Trading Year-Round',
    statusAr: 'مركز تجميع وتوزيع',
    statusEn: 'Aggregation & Distribution Hub',
    regionPlaceholderAr: 'سوق الهال - الزبلطاني / جملة الخضار / توريد المحافظات',
    regionPlaceholderEn: 'Zabaltani Wholesale Market / Damascus / Governorates',
    regionSuggestionsAr: [
      'سوق الهال - الزبلطاني',
      'دمشق - جملة الخضار',
      'توريد المحافظات',
    ],
    regionSuggestionsEn: [
      'Zabaltani Wholesale Market',
      'Damascus - Wholesale Vegetables',
      'Governorate Supply',
    ],
    gradingSuggestionsAr: [
      'نخب أول اكسترا (فنادق وتصدير)',
      'نخب أول (أسواق دمشق)',
      'فرزة ثانية للمطاعم',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Extra (Hotels & Export)',
      'Grade 1 (Damascus Markets)',
      'Grade 2 for Restaurants',
    ],
  },
  {
    id: 'بورصة الفواكه والحمضيات',
    ar: 'بورصة الفواكه والحمضيات',
    en: 'Fruits & Citrus Exchange',
    dropdownAr: 'بورصة الفواكه والحمضيات - تداول يومي على مدار العام',
    dropdownEn: 'Fruits & Citrus Exchange - Daily Year-Round',
    peakSeasonAr: 'تداول يومي نشط على مدار العام',
    peakSeasonEn: 'Active Daily Trading Year-Round',
    statusAr: 'مركز تجميع وتوزيع',
    statusEn: 'Aggregation & Distribution Hub',
    regionPlaceholderAr: 'سوق الهال المركزي / جملة الفواكه / برادات دمشق',
    regionPlaceholderEn: 'Central Wholesale Market / Damascus Cold Storage',
    regionSuggestionsAr: [
      'سوق الهال المركزي',
      'دمشق - جملة الفواكه',
      'برادات دمشق',
    ],
    regionSuggestionsEn: [
      'Central Wholesale Market',
      'Damascus - Wholesale Fruits',
      'Damascus Cold Storage',
    ],
    gradingSuggestionsAr: [
      'نخب أول مفرز ومشمع',
      'نخب أول مائدة',
      'فرزة ثانية للعصائر',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Sorted & Waxed',
      'Grade 1 Table',
      'Grade 2 for Juice',
    ],
  },
  {
    id: 'المجففات والمكسرات والبهارات',
    ar: 'المجففات والمكسرات والبهارات',
    en: 'Dried Fruits, Nuts & Spices',
    dropdownAr: 'المجففات والمكسرات والبهارات - تداول نشط طوال العام',
    dropdownEn: 'Dried Fruits, Nuts & Spices - Active Year-Round',
    peakSeasonAr: 'تداول نشط طوال العام',
    peakSeasonEn: 'Active Trading Year-Round',
    statusAr: 'تصدير وتجارة جملة',
    statusEn: 'Export & Wholesale Trade',
    regionPlaceholderAr: 'سوق البزورية / مكسرات ومجففات / تصدير',
    regionPlaceholderEn: 'Al-Buzuriyah Souq / Nuts & Dried / Export',
    regionSuggestionsAr: [
      'سوق البزورية - جملة',
      'دمشق - مكسرات ومجففات',
      'تصدير',
    ],
    regionSuggestionsEn: [
      'Al-Buzuriyah Souq - Wholesale',
      'Damascus - Nuts & Dried',
      'Export',
    ],
    gradingSuggestionsAr: [
      'نخب أول اكسترا للتصدير',
      'نخب أول محامص',
      'درجة ثانية للحلويات',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Extra for Export',
      'Grade 1 Roasteries',
      'Grade 2 for Confectionery',
    ],
  },
];

const QUNEITRA_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'تفاح الجولان',
    ar: 'تفاح الجولان',
    en: 'Golan Apples',
    dropdownAr: 'تفاح الجولان - ذروة: أيلول وتشرين الأول',
    dropdownEn: 'Golan Apples - Peak: Sep – Oct',
    peakSeasonAr: 'أيلول - تشرين الأول',
    peakSeasonEn: 'September – October',
    statusAr: 'متوفر في البرادات حالياً',
    statusEn: 'Currently Available in Cold Storage',
    regionPlaceholderAr: 'خان أرنبة / حضر / جباثا الخشب',
    regionPlaceholderEn: 'Khan Arnabah / Hader / Jubata al-Khashab',
    regionSuggestionsAr: [
      'خان أرنبة - تفاح',
      'حضر - ستاركن وغولدن',
      'جباثا الخشب',
    ],
    regionSuggestionsEn: [
      'Khan Arnabah - Apples',
      'Hader - Starking & Golden',
      'Jubata al-Khashab',
    ],
    gradingSuggestionsAr: [
      'نخب أول أكسترا (برادات وتصدير)',
      'نخب أول مائدة',
      'درجة ثانية',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Extra (Cold Storage & Export)',
      'Grade 1 Table',
      'Grade 2',
    ],
  },
  {
    id: 'زيتون وزيت بلدي',
    ar: 'زيتون وزيت بلدي',
    en: 'Local Olives & Olive Oil',
    dropdownAr: 'زيتون وزيت بلدي - ذروة: تشرين الأول وتشرين الثاني',
    dropdownEn: 'Local Olives & Olive Oil - Peak: Oct – Nov',
    peakSeasonAr: 'تشرين الأول - تشرين الثاني',
    peakSeasonEn: 'October – November',
    statusAr: 'مخزون بكر متوفر للتداول',
    statusEn: 'Virgin Stock Available for Trade',
    regionPlaceholderAr: 'ريف القنيطرة الشمالي / القطاع الأوسط',
    regionPlaceholderEn: 'North Quneitra / Central Sector',
    regionSuggestionsAr: [
      'ريف القنيطرة الشمالي - زيت بكر',
      'القطاع الأوسط - زيتون',
    ],
    regionSuggestionsEn: [
      'North Quneitra - Virgin Oil',
      'Central Sector - Olives',
    ],
    gradingSuggestionsAr: [
      'زيت بكر ممتاز (أسيد 0.4)',
      'زيت زيتون بكر (درجة أولى)',
      'زيتون مائدة نخب أول',
      'زيتون درجة ثانية',
    ],
    gradingSuggestionsEn: [
      'Extra Virgin Olive Oil (0.4 acidity)',
      'Virgin Olive Oil (Grade 1)',
      'Grade 1 Table Olives',
      'Grade 2 Olives',
    ],
  },
  {
    id: 'رمان بلدي',
    ar: 'رمان بلدي',
    en: 'Local Pomegranate',
    dropdownAr: 'رمان بلدي - ذروة: أيلول وتشرين الأول',
    dropdownEn: 'Local Pomegranate - Peak: Sep – Oct',
    peakSeasonAr: 'أيلول - تشرين الأول',
    peakSeasonEn: 'September – October',
    statusAr: 'نهاية الموسم - مخزون محدود',
    statusEn: 'End of Season - Limited Stock',
    regionPlaceholderAr: 'ريف القنيطرة الجنوبي / حضر',
    regionPlaceholderEn: 'South Quneitra / Hader',
    regionSuggestionsAr: [
      'ريف القنيطرة الجنوبي - رمان لفاني',
      'حضر',
    ],
    regionSuggestionsEn: [
      'South Quneitra - Laffani Pomegranate',
      'Hader',
    ],
    gradingSuggestionsAr: [
      'نخب أول حبة كبيرة',
      'نخب أول مائدة',
      'فرزة ثانية للدبس والعصير',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Large Size',
      'Grade 1 Table',
      'Grade 2 for Molasses & Juice',
    ],
  },
];

const DARAA_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'بطاطا حورانية (عروة خريفية وربيعية)',
    ar: 'بطاطا حورانية (عروة خريفية وربيعية)',
    en: 'Hauran Potatoes (Autumn & Spring Crops)',
    dropdownAr: 'بطاطا حورانية (عروة خريفية وربيعية) - ذروة: أيار وتشرين الثاني',
    dropdownEn: 'Hauran Potatoes (Autumn & Spring) - Peak: May & Nov',
    peakSeasonAr: 'أيار وتشرين الثاني',
    peakSeasonEn: 'May & November',
    statusAr: 'متوفر طازج ومخزن حالياً',
    statusEn: 'Fresh & Stored Stock Currently Available',
    regionPlaceholderAr: 'الشيخ مسكين / إزرع / الصنمين',
    regionPlaceholderEn: 'Al-Shaykh Maskin / Izra / Al-Sanamayn',
    regionSuggestionsAr: [
      'الشيخ مسكين - بطاطا',
      'إزرع - سبونتا',
      'الصنمين',
    ],
    regionSuggestionsEn: [
      'Al-Shaykh Maskin - Potatoes',
      'Izra - Spunta',
      'Al-Sanamayn',
    ],
    gradingSuggestionsAr: [
      'نخب أول أكسترا (مفرز ومعبأ للتصدير)',
      'نخب أول سوق الهال',
      'درجة ثانية',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Extra (Sorted & Packed for Export)',
      'Grade 1 Wholesale Market',
      'Grade 2',
    ],
  },
  {
    id: 'بندورة حقلية (حوران)',
    ar: 'بندورة حقلية (حوران)',
    en: 'Open-Field Tomatoes (Hauran)',
    dropdownAr: 'بندورة حقلية (حوران) - ذروة: حزيران - أيلول',
    dropdownEn: 'Open-Field Tomatoes (Hauran) - Peak: Jun – Sep',
    peakSeasonAr: 'حزيران - أيلول',
    peakSeasonEn: 'June – September',
    statusAr: 'خارج الموسم الحقلي - وارد محمي حالياً',
    statusEn: 'Off Open-Field Season - Greenhouse Supply',
    regionPlaceholderAr: 'نوى / طفس / المزيريب',
    regionPlaceholderEn: 'Nawa / Tafas / Al-Muzayrib',
    regionSuggestionsAr: [
      'نوى - بندورة',
      'طفس - بندورة حقلية',
      'المزيريب',
    ],
    regionSuggestionsEn: [
      'Nawa - Tomatoes',
      'Tafas - Field Tomatoes',
      'Al-Muzayrib',
    ],
    gradingSuggestionsAr: [
      'نخب أول للتصدير (عبوات كرتون)',
      'نخب أول مائدة',
      'فرزة ثالثة للتصنيع والرب',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Export (Carton Boxes)',
      'Grade 1 Table',
      'Grade 3 Processing & Paste',
    ],
  },
  {
    id: 'بطيخ أحمر وشمام',
    ar: 'بطيخ أحمر وشمام',
    en: 'Watermelon & Cantaloupe',
    dropdownAr: 'بطيخ أحمر وشمام - ذروة: حزيران - آب',
    dropdownEn: 'Watermelon & Cantaloupe - Peak: Jun – Aug',
    peakSeasonAr: 'حزيران - آب',
    peakSeasonEn: 'June – August',
    statusAr: 'خارج الموسم الحالي',
    statusEn: 'Currently Off-Season',
    regionPlaceholderAr: 'حوران / بصرى الشام / داعل',
    regionPlaceholderEn: 'Hauran / Bosra al-Sham / Dael',
    regionSuggestionsAr: [
      'حوران - بطيخ أحمر',
      'بصرى الشام - شمام',
      'داعل',
    ],
    regionSuggestionsEn: [
      'Hauran - Watermelon',
      'Bosra al-Sham - Cantaloupe',
      'Dael',
    ],
    gradingSuggestionsAr: [
      'نخب أول حقل (حبة كبيرة)',
      'نخب أول أسواق محلية',
      'درجة ثانية',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Field (Large Size)',
      'Grade 1 Local Markets',
      'Grade 2',
    ],
  },
];

const SUWAYDA_STRATEGIC_CROPS: StrategicCropOption[] = [
  {
    id: 'تفاح جبلي (ستاركن / غولدن)',
    ar: 'تفاح جبلي (ستاركن / غولدن)',
    en: 'Mountain Apples (Starking / Golden)',
    dropdownAr: 'تفاح جبلي (ستاركن / غولدن) - ذروة: أيلول وتشرين الأول',
    dropdownEn: 'Mountain Apples (Starking / Golden) - Peak: Sep – Oct',
    peakSeasonAr: 'أيلول - تشرين الأول',
    peakSeasonEn: 'September – October',
    statusAr: 'متوفر بكثرة في البرادات حالياً',
    statusEn: 'Abundantly Available in Cold Storage',
    regionPlaceholderAr: 'ظهر الجبل / قنوات / الكفر',
    regionPlaceholderEn: 'Dahr al-Jabal / Qanawat / Al-Kafr',
    regionSuggestionsAr: [
      'ظهر الجبل - ستاركن',
      'قنوات - غولدن',
      'الكفر',
    ],
    regionSuggestionsEn: [
      'Dahr al-Jabal - Starking',
      'Qanawat - Golden',
      'Al-Kafr',
    ],
    gradingSuggestionsAr: [
      'نخب أول أكسترا (برادات وتصدير)',
      'نخب أول مائدة',
      'درجة ثانية للعصير',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Extra (Cold Storage & Export)',
      'Grade 1 Table',
      'Grade 2 for Juice',
    ],
  },
  {
    id: 'عنب جبلي ومشتقاته (زبيب / دبس)',
    ar: 'عنب جبلي ومشتقاته (زبيب / دبس)',
    en: 'Mountain Grapes & Products (Raisins / Molasses)',
    dropdownAr: 'عنب جبلي ومشتقاته (زبيب / دبس) - ذروة: آب - تشرين الأول',
    dropdownEn: 'Mountain Grapes & Products - Peak: Aug – Oct',
    peakSeasonAr: 'آب - تشرين الأول',
    peakSeasonEn: 'August – October',
    statusAr: 'زبيب ودبس جبلي متوفر حالياً',
    statusEn: 'Mountain Raisins & Molasses Available',
    regionPlaceholderAr: 'الكفر / صلخد / شهبا',
    regionPlaceholderEn: 'Al-Kafr / Salkhad / Shahba',
    regionSuggestionsAr: [
      'الكفر - عنب جبلي',
      'صلخد - زبيب أسود وأشقر',
      'شهبا - دبس',
    ],
    regionSuggestionsEn: [
      'Al-Kafr - Mountain Grapes',
      'Salkhad - Black & Golden Raisins',
      'Shahba - Molasses',
    ],
    gradingSuggestionsAr: [
      'نخب أول أكسترا (زبيب/عنب للتصدير)',
      'نخب أول بلدي',
      'درجة ثانية للتصنيع',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Extra (Raisins / Grapes for Export)',
      'Grade 1 Local',
      'Grade 2 for Processing',
    ],
  },
  {
    id: 'حمص بعلي',
    ar: 'حمص بعلي',
    en: 'Rainfed Chickpeas',
    dropdownAr: 'حمص بعلي - ذروة: حزيران وتموز',
    dropdownEn: 'Rainfed Chickpeas - Peak: Jun – Jul',
    peakSeasonAr: 'حزيران وتموز',
    peakSeasonEn: 'June – July',
    statusAr: 'مخزون بلدي مغربل متوفر حالياً',
    statusEn: 'Sifted Local Stock Currently Available',
    regionPlaceholderAr: 'ريف السويداء الغربي / شهبا / السويداء',
    regionPlaceholderEn: 'West Suwayda / Shahba / Suwayda',
    regionSuggestionsAr: [
      'ريف السويداء الغربي - حمص بعلي',
      'شهبا',
      'السويداء',
    ],
    regionSuggestionsEn: [
      'West Suwayda - Rainfed Chickpeas',
      'Shahba',
      'Suwayda',
    ],
    gradingSuggestionsAr: [
      'نخب أول مغربل ومنقى (حبة كبيرة)',
      'نخب أول سوق الجملة',
      'درجة ثانية',
    ],
    gradingSuggestionsEn: [
      'Grade 1 Sifted & Cleaned (Large Size)',
      'Grade 1 Wholesale Market',
      'Grade 2',
    ],
  },
];

function getStrategicCropsForGov(targetGovId: string): StrategicCropOption[] | null {
  if (targetGovId === 'hasakah') return HASAKAH_STRATEGIC_CROPS;
  if (targetGovId === 'idlib') return IDLIB_STRATEGIC_CROPS;
  if (targetGovId === 'latakia') return LATAKIA_STRATEGIC_CROPS;
  if (targetGovId === 'tartus') return TARTUS_STRATEGIC_CROPS;
  if (targetGovId === 'aleppo') return ALEPPO_STRATEGIC_CROPS;
  if (targetGovId === 'hama') return HAMA_STRATEGIC_CROPS;
  if (targetGovId === 'homs') return HOMS_STRATEGIC_CROPS;
  if (targetGovId === 'raqqa') return RAQQA_STRATEGIC_CROPS;
  if (targetGovId === 'deir_ez_zor') return DEIR_EZ_ZOR_STRATEGIC_CROPS;
  if (targetGovId === 'rif_dimashq') return RIF_DIMASHQ_STRATEGIC_CROPS;
  if (targetGovId === 'damascus') return DAMASCUS_STRATEGIC_CROPS;
  if (targetGovId === 'quneitra') return QUNEITRA_STRATEGIC_CROPS;
  if (targetGovId === 'daraa') return DARAA_STRATEGIC_CROPS;
  if (targetGovId === 'suwayda') return SUWAYDA_STRATEGIC_CROPS;
  return null;
}

const ALL_STRATEGIC_CROP_IDS = new Set([
  ...HASAKAH_STRATEGIC_CROPS.map((c) => c.id),
  ...IDLIB_STRATEGIC_CROPS.map((c) => c.id),
  ...LATAKIA_STRATEGIC_CROPS.map((c) => c.id),
  ...TARTUS_STRATEGIC_CROPS.map((c) => c.id),
  ...ALEPPO_STRATEGIC_CROPS.map((c) => c.id),
  ...HAMA_STRATEGIC_CROPS.map((c) => c.id),
  ...HOMS_STRATEGIC_CROPS.map((c) => c.id),
  ...RAQQA_STRATEGIC_CROPS.map((c) => c.id),
  ...DEIR_EZ_ZOR_STRATEGIC_CROPS.map((c) => c.id),
  ...RIF_DIMASHQ_STRATEGIC_CROPS.map((c) => c.id),
  ...DAMASCUS_STRATEGIC_CROPS.map((c) => c.id),
  ...QUNEITRA_STRATEGIC_CROPS.map((c) => c.id),
  ...DARAA_STRATEGIC_CROPS.map((c) => c.id),
  ...SUWAYDA_STRATEGIC_CROPS.map((c) => c.id),
]);

const GRAIN_LEGUME_CROP_IDS = new Set([
  'wheat_durum_soft',
  'barley',
  'red_lentils_cotton',
  'wheat_barley',
  'legumes',
  'cotton',
]);

const GRAIN_GRADING_OPTIONS_AR = [
  'نخب أول خالٍ من الشوائب',
  'درجة ثانية',
  'بذار معتمد',
];

const GRAIN_GRADING_OPTIONS_EN = [
  'Grade 1 Impurity-Free',
  'Grade 2 Standard',
  'Certified Seed Grade',
];

const IDLIB_GRADING_OPTIONS_AR = [
  'نخب أول بكر (أسيد 4-6 شخوط)',
  'نخب أول فرز ممتاز (معبأ)',
  'درجة ثانية (للتخزين والتصنيع)',
];

const IDLIB_GRADING_OPTIONS_EN = [
  'Grade 1 Extra Virgin (4-6 acid lines)',
  'Grade 1 Premium Sorted (Packed)',
  'Grade 2 (Storage & Processing)',
];

const COASTAL_CITRUS_GRADING_OPTIONS_AR = [
  'نخب أول أكسترا (مفرز ومشمع للتصدير)',
  'نخب أول مائدة (سوق الهال / معبأ)',
  'فرزة ثانية / ثالثة (للعصير والتصنيع)',
];

const COASTAL_CITRUS_GRADING_OPTIONS_EN = [
  'Grade 1 Extra (Sorted & Waxed for Export)',
  'Grade 1 Table (Wholesale Market / Packed)',
  'Grade 2 / 3 (Juice & Processing)',
];

const ALEPPO_GRADING_OPTIONS_AR = [
  'نخب أول أكسترا (مفرز ومغربل للتصدير)',
  'نخب أول (سوق الجملة والتصنيع الغذائي)',
  'درجة ثانية (مخزون عادي)',
];

const ALEPPO_GRADING_OPTIONS_EN = [
  'Grade 1 Extra (Sorted & Sifted for Export)',
  'Grade 1 (Wholesale & Food Processing)',
  'Grade 2 (Standard Stock)',
];

const CENTRAL_GRADING_OPTIONS_AR = [
  'نخب أول أكسترا (مفرز وموضب للتصدير والأسواق)',
  'نخب أول (تخزين برادات وسوق الجملة)',
  'درجة ثانية (للتصنيع الغذائي والاستهلاك المحلي)',
];

const CENTRAL_GRADING_OPTIONS_EN = [
  'Grade 1 Extra (Sorted & Packed for Export & Markets)',
  'Grade 1 (Cold Storage & Wholesale Market)',
  'Grade 2 (Food Processing & Local Consumption)',
];

const HAMA_WHEAT_BEET_CROP_ID = 'قمح وشوندر سكري (سهل الغاب)';

const HAMA_WHEAT_BEET_GRADING_OPTIONS_AR = [
  'نخب أول تخزين صوامع ومطاحن',
  'بذار معتمد ومغربل',
  'درجة ثانية للتصنيع والعلف',
];

const HAMA_WHEAT_BEET_GRADING_OPTIONS_EN = [
  'Grade 1 Silos & Mills Storage',
  'Certified & Sifted Seed',
  'Grade 2 Processing & Feed',
];

const FRUIT_GRADING_OPTIONS_AR = [
  'نخب أول أكسترا شامل الفرز والتشميع',
  'نخب أول مفرز وموضّب',
  'نخب ثانٍ للتصنيع والعصير',
];

const FRUIT_GRADING_OPTIONS_EN = [
  'Grade 1 Extra incl. Sorting & Waxing',
  'Grade 1 Sorted & Packed',
  'Grade 2 Processing / Juice',
];

const MODAL_CROPS = EXCHANGE_CROPS.filter((c) => c.id !== 'other');

export const MarketPriceUpdateModal: React.FC<MarketPriceUpdateModalProps> = ({
  isOpen,
  lang,
  isSuperAdmin,
  defaultGovId,
  defaultCropId,
  defaultPrice,
  referencePrices = [],
  localPriceHistory = [],
  onClose,
  onSaved,
}) => {
  const isAr = lang === 'ar';
  const resolvedDefaultGov =
    defaultGovId && defaultGovId !== 'all' ? defaultGovId : 'latakia';

  const priceInputRef = useRef<HTMLInputElement>(null);
  const [govId, setGovId] = useState(resolvedDefaultGov);
  const [cropId, setCropId] = useState(defaultCropId || 'citrus');
  const [regionName, setRegionName] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [minInput, setMinInput] = useState('');
  const [maxInput, setMaxInput] = useState('');
  const [qualityNotes, setQualityNotes] = useState('');
  const [priceDate, setPriceDate] = useState(getTodayIsoDate2026());
  const [saving, setSaving] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [editingHistoryId, setEditingHistoryId] = useState<string | null>(null);
  const [editNotice, setEditNotice] = useState<'loaded' | 'empty' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [resultInfo, setResultInfo] = useState<{
    sheetSynced: boolean;
    csvRow: string;
    message: string;
  } | null>(null);
  const [copiedCsv, setCopiedCsv] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const nextGov = defaultGovId && defaultGovId !== 'all' ? defaultGovId : 'latakia';
    setGovId(nextGov);
    const govCrops = getStrategicCropsForGov(nextGov);
    if (govCrops) {
      const matched = govCrops.find((c) => c.id === defaultCropId);
      setCropId(matched ? matched.id : govCrops[0].id);
    } else {
      setCropId(defaultCropId || 'citrus');
    }
    setPriceInput(defaultPrice && defaultPrice > 0 ? String(Math.round(defaultPrice)) : '');
    setMinInput('');
    setMaxInput('');
    setRegionName('');
    setQualityNotes('');
    setPriceDate(getTodayIsoDate2026());
    setLoadingEdit(false);
    setEditingDocId(null);
    setEditingHistoryId(null);
    setEditNotice(null);
    setErrorMsg('');
    setResultInfo(null);
    setCopiedCsv(false);
  }, [isOpen, defaultGovId, defaultCropId, defaultPrice]);

  const handleGovernorateChange = (nextGov: string) => {
    setGovId(nextGov);
    setEditingDocId(null);
    setEditingHistoryId(null);
    setEditNotice(null);
    setErrorMsg('');
    const nextCrops = getStrategicCropsForGov(nextGov);
    if (nextCrops) {
      if (!nextCrops.some((c) => c.id === cropId)) {
        setCropId(nextCrops[0].id);
      }
      setRegionName('');
      setQualityNotes('');
    } else if (ALL_STRATEGIC_CROP_IDS.has(cropId)) {
      const fallback = MODAL_CROPS.some((c) => c.id === defaultCropId)
        ? defaultCropId
        : 'citrus';
      setCropId(fallback);
      setRegionName('');
      setQualityNotes('');
    }
  };

  if (!isOpen) return null;

  // Protected notice modal for non-Super Admin visitors
  if (!isSuperAdmin) {
    return (
      <div
        className="fixed inset-0 z-50 bg-[#052E1C]/70 backdrop-blur-xs flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label={isAr ? 'قسم محمي للإدارة العليا' : 'Protected Super Admin Action'}
        onClick={onClose}
      >
        <div
          className="w-full max-w-md rounded-2xl bg-white border border-[#052E1C]/15 shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-[#052E1C] text-white px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4 text-amber-300" />
              </div>
              <h3 className="text-sm sm:text-base font-extrabold">
                {isAr ? 'تحديث الأسعار محصور بالإدارة العليا 🔒' : 'Price Updates Restricted 🔒'}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق' : 'Close'}
              className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-5 space-y-4">
            <div className="flex items-start gap-3 rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 leading-relaxed">
              <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <p>
                {isAr
                  ? 'نشرة الأسعار الإرشادية اليومية لمنظومة ELSO محمية ولا يمكن تعديلها إلا من حساب الإدارة العليا (Super Admin) لضمان موثوقية التسعير لجميع المزارعين والتجار.'
                  : 'Official daily ELSO benchmark prices are locked and can only be updated by the Super Admin account to preserve market integrity.'}
              </p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-[#052E1C] hover:bg-[#0B3B24] text-white text-xs font-extrabold cursor-pointer"
              >
                {isAr ? 'العودة إلى النشرة' : 'Back to Price Board'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isHasakah = govId === 'hasakah';
  const isIdlib = govId === 'idlib';
  const isLatakia = govId === 'latakia';
  const isTartus = govId === 'tartus';
  const isAleppo = govId === 'aleppo';
  const isHama = govId === 'hama';
  const isHoms = govId === 'homs';
  const isRaqqa = govId === 'raqqa';
  const isCentral = isHama || isHoms;
  const isCoastalCitrus = isLatakia || isTartus;
  const govMeta = getGovernorateById(govId);
  const activeStrategicCrops = getStrategicCropsForGov(govId);
  const selectedStrategicCrop = activeStrategicCrops
    ? activeStrategicCrops.find((c) => c.id === cropId) || activeStrategicCrops[0]
    : null;
  const cropMeta = selectedStrategicCrop
    ? { ar: selectedStrategicCrop.ar, en: selectedStrategicCrop.en }
    : getExchangeCropMeta(cropId);
  const isGrainOrLegume = isHasakah || GRAIN_LEGUME_CROP_IDS.has(cropId);
  const dynamicRegionPlaceholder = selectedStrategicCrop
    ? isAr
      ? selectedStrategicCrop.regionPlaceholderAr || 'البصة / أبو صرة'
      : selectedStrategicCrop.regionPlaceholderEn || 'Al-Bassa'
    : isAr
      ? 'البصة / أبو صرة'
      : 'Al-Bassa';
  const dynamicRegionSuggestions = selectedStrategicCrop
    ? isAr
      ? selectedStrategicCrop.regionSuggestionsAr || []
      : selectedStrategicCrop.regionSuggestionsEn || []
    : [];
  const cropSpecificGradingSuggestions = selectedStrategicCrop
    ? isAr
      ? selectedStrategicCrop.gradingSuggestionsAr
      : selectedStrategicCrop.gradingSuggestionsEn
    : undefined;
  const isHamaWheatBeet = isHama && cropId === HAMA_WHEAT_BEET_CROP_ID;
  const gradingSuggestions = cropSpecificGradingSuggestions?.length
    ? cropSpecificGradingSuggestions
    : isHamaWheatBeet
      ? isAr
        ? HAMA_WHEAT_BEET_GRADING_OPTIONS_AR
        : HAMA_WHEAT_BEET_GRADING_OPTIONS_EN
      : isCentral
      ? isAr
        ? CENTRAL_GRADING_OPTIONS_AR
        : CENTRAL_GRADING_OPTIONS_EN
      : isAleppo
      ? isAr
        ? ALEPPO_GRADING_OPTIONS_AR
        : ALEPPO_GRADING_OPTIONS_EN
      : isCoastalCitrus
        ? isAr
          ? COASTAL_CITRUS_GRADING_OPTIONS_AR
          : COASTAL_CITRUS_GRADING_OPTIONS_EN
        : isIdlib
          ? isAr
            ? IDLIB_GRADING_OPTIONS_AR
            : IDLIB_GRADING_OPTIONS_EN
          : isGrainOrLegume
            ? isAr
              ? GRAIN_GRADING_OPTIONS_AR
              : GRAIN_GRADING_OPTIONS_EN
            : isAr
              ? FRUIT_GRADING_OPTIONS_AR
              : FRUIT_GRADING_OPTIONS_EN;

  const getRefTimestampMs = (val: unknown): number => {
    if (!val || typeof val !== 'object') return 0;
    const maybeTs = val as { toMillis?: () => number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') return maybeTs.toMillis();
    if (typeof maybeTs.seconds === 'number') return maybeTs.seconds * 1000;
    return 0;
  };

  const handleLoadForEdit = async () => {
    setErrorMsg('');
    setEditNotice(null);
    setLoadingEdit(true);
    try {
      const targetNames = new Set([
        cropId.trim().toLowerCase(),
        cropMeta.ar.trim().toLowerCase(),
        cropMeta.en.trim().toLowerCase(),
      ]);

      const matchesCrop = (raw: string) => targetNames.has((raw || '').trim().toLowerCase());

      // 1) Fetch latest matching records live from Firestore referencePrices
      let officialMatches: ReferencePriceRecord[] = [];
      try {
        const snap = await getDocs(
          query(collection(db, 'referencePrices'), where('governorateId', '==', govId))
        );
        officialMatches = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ReferencePriceRecord, 'id'>),
          }))
          .filter((rp) => matchesCrop(rp.crop));
      } catch {
        // Fallback silently to in-memory prop if offline/unavailable
        officialMatches = [];
      }

      if (officialMatches.length === 0 && referencePrices.length > 0) {
        officialMatches = referencePrices.filter(
          (rp) => rp.governorateId === govId && matchesCrop(rp.crop)
        );
      }

      officialMatches.sort((a, b) => {
        const dateCmp = (b.priceDate || '').localeCompare(a.priceDate || '');
        if (dateCmp !== 0) return dateCmp;
        return getRefTimestampMs(b.updatedAt) - getRefTimestampMs(a.updatedAt);
      });

      // 2) Also look up latest matching local price history entry for min/max/qualityNotes
      const historyMatches = [...localPriceHistory]
        .filter(
          (h) =>
            h.governorateId === govId &&
            (matchesCrop(h.cropId) || matchesCrop(h.cropLabelAr))
        )
        .sort((a, b) => b.updatedDate.localeCompare(a.updatedDate));

      const latestOfficial = officialMatches[0] || null;
      const latestHistory = historyMatches[0] || null;

      if (!latestOfficial && !latestHistory) {
        setEditingDocId(null);
        setEditingHistoryId(null);
        setEditNotice('empty');
        return;
      }

      const resolvedAvg =
        latestOfficial && latestOfficial.officialPriceSypKg > 0
          ? latestOfficial.officialPriceSypKg
          : latestHistory?.priceAvg || 0;

      const resolvedDate =
        latestOfficial?.priceDate ||
        latestHistory?.updatedDate ||
        getTodayIsoDate2026();

      const resolvedRegion =
        latestOfficial?.regionName || latestHistory?.regionName || '';

      const resolvedNotes =
        latestOfficial?.qualityNotes || latestHistory?.qualityNotes || '';

      const useHistoryBounds =
        latestHistory &&
        (!latestOfficial ||
          !latestOfficial.priceDate ||
          latestHistory.updatedDate >= latestOfficial.priceDate);

      setEditingDocId(latestOfficial ? latestOfficial.id : null);
      setEditingHistoryId(latestHistory ? latestHistory.id : null);
      setPriceInput(resolvedAvg > 0 ? String(Math.round(resolvedAvg)) : '');
      setMinInput(
        useHistoryBounds && latestHistory.priceMin > 0
          ? String(Math.round(latestHistory.priceMin))
          : ''
      );
      setMaxInput(
        useHistoryBounds && latestHistory.priceMax > 0
          ? String(Math.round(latestHistory.priceMax))
          : ''
      );
      setRegionName(resolvedRegion);
      setQualityNotes(resolvedNotes);
      setPriceDate(
        /^\d{4}-\d{2}-\d{2}$/.test(resolvedDate) ? resolvedDate : getTodayIsoDate2026()
      );
      setEditNotice('loaded');
      window.setTimeout(() => priceInputRef.current?.focus(), 0);
    } finally {
      setLoadingEdit(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const numPrice = Number(priceInput);
    if (!Number.isFinite(numPrice) || numPrice <= 0 || numPrice > 100_000_000) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال سعر إرشادي صحيح (أكبر من صفر) بالليرة السورية الجديدة للكيلوغرام.'
          : 'Please enter a valid positive benchmark price in SYP/kg.'
      );
      return;
    }

    const parsedMin = minInput ? Number(minInput) : numPrice;
    const parsedMax = maxInput ? Number(maxInput) : numPrice;
    const safeMin =
      Number.isFinite(parsedMin) && parsedMin > 0 ? Math.min(parsedMin, parsedMax) : numPrice;
    const safeMax =
      Number.isFinite(parsedMax) && parsedMax > 0 ? Math.max(parsedMin, parsedMax) : numPrice;
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(priceDate)
      ? priceDate
      : getTodayIsoDate2026();
    const cleanRegion = sanitizeText(regionName, 80);
    const cleanNotes = sanitizeText(qualityNotes, 180);

    // When editing a loaded record, overwrite the exact same Firestore doc ID in place (no duplicate row)
    const isEditingExisting = Boolean(editingDocId || editingHistoryId);
    const priceDocId = editingDocId || buildReferencePriceDocId(govId, cropId, cleanRegion);
    const replacedEntryId = editingHistoryId || undefined;
    setSaving(true);

    try {
      // 1) Write or update live official benchmark price in Firestore referencePrices
      await setDoc(doc(db, 'referencePrices', priceDocId), {
        governorateId: govId,
        crop: cropId,
        officialPriceSypKg: Math.round(numPrice),
        priceDate: cleanDate,
        regionName: cleanRegion,
        qualityNotes: cleanNotes,
        updatedAt: serverTimestamp(),
      });

      // 2) Prepare 8-column Google Sheets row & attempt real server-side webhook append
      const sheetPayload = {
        governorate: govMeta.nameAr,
        regionOrVariety: cleanRegion,
        crop: cropMeta.ar,
        priceMin: Math.round(safeMin),
        priceMax: Math.round(safeMax),
        unit: 'كغ',
        qualityNotes: cleanNotes,
        updatedDate: cleanDate,
      };
      const csvRow = formatCsvRowForSheet(sheetPayload);

      let sheetSynced = false;
      try {
        const res = await fetch('/api/market/prices/sheet-append', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sheetPayload),
        });
        if (res.ok) {
          const json = (await res.json().catch(() => ({}))) as { synced?: boolean };
          sheetSynced = Boolean(json.synced);
        }
      } catch {
        sheetSynced = false;
      }

      const historyEntry: MarketPriceHistoryEntry = {
        id: replacedEntryId || `${priceDocId}-${cleanDate}`,
        priceDocId,
        governorateId: govId,
        cropId,
        cropLabelAr: cropMeta.ar,
        priceMin: Math.round(safeMin),
        priceMax: Math.round(safeMax),
        priceAvg: Math.round(numPrice),
        regionName: cleanRegion || undefined,
        qualityNotes: cleanNotes || undefined,
        updatedDate: cleanDate,
        updatedAtMs: Date.now(),
        source: 'admin',
      };

      onSaved(historyEntry, { sheetSynced, csvRow, replacedEntryId });
      setEditingDocId(null);
      setEditingHistoryId(null);
      setEditNotice(null);

      setResultInfo({
        sheetSynced,
        csvRow,
        message: sheetSynced
          ? isAr
            ? isEditingExisting
              ? `تم تعديل السجل الحالي بنجاح (${Math.round(numPrice).toLocaleString('en-US')} ل.س/كغ) دون تكرار الصف، ومزامنته مع Google Sheets.`
              : `تم تحديث السعر في المنصة (${Math.round(numPrice).toLocaleString('en-US')} ل.س/كغ) وإرسال السجل الجديد تلقائياً إلى Google Sheets.`
            : isEditingExisting
              ? `Updated existing price record in place (${Math.round(numPrice).toLocaleString('en-US')} SYP/kg) and synced with Google Sheets.`
              : `Updated live price (${Math.round(numPrice).toLocaleString('en-US')} SYP/kg) and appended the new row to Google Sheets.`
          : isAr
            ? isEditingExisting
              ? `تم تعديل وتحديث السجل الحالي فوراً في الجدول وقاعدة البيانات (${Math.round(numPrice).toLocaleString('en-US')} ل.س/كغ) دون تكرار الصف.`
              : `تم حفظ السعر فوراً في المنصة والجدول وبطاقة الإذاعة والرسم البياني (${Math.round(numPrice).toLocaleString('en-US')} ل.س/كغ). لتمكين الإرسال الآلي إلى Google Sheets أضف GOOGLE_SHEETS_WEBHOOK_URL في إعدادات الخادم، أو انسخ السجل أدناه.`
            : isEditingExisting
              ? `Updated the existing record in place in the table and database (${Math.round(numPrice).toLocaleString('en-US')} SYP/kg) with no duplicate row.`
              : `Saved immediately to the table, hero briefing, and trend chart (${Math.round(numPrice).toLocaleString('en-US')} SYP/kg). Configure GOOGLE_SHEETS_WEBHOOK_URL on the server for automatic Sheet appends, or copy the row below.`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `referencePrices/${priceDocId}`);
      setErrorMsg(
        isAr
          ? 'تعذّر حفظ السعر في قاعدة البيانات. تأكد من صلاحية الإدارة العليا.'
          : 'Could not save price to Firestore. Verify Super Admin permissions.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCsv = async (csvRow: string) => {
    try {
      await navigator.clipboard.writeText(csvRow);
      setCopiedCsv(true);
      window.setTimeout(() => setCopiedCsv(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#052E1C]/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'تحديث السعر الإرشادي الرسمي' : 'Update Official Price'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white border border-[#052E1C]/15 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#052E1C] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold">
                {isAr
                  ? `تحديث أسعار ${govMeta.nameAr}`
                  : `Update ${govMeta.nameEn} Prices`}
              </h3>
              <p className="text-[11px] text-emerald-200">
                {isAr
                  ? 'صلاحية الإدارة العليا · يظهر فوراً في الجدول والإذاعة والرسم البياني'
                  : 'Super Admin · Updates table, radio bar & trend chart immediately'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {resultInfo ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-950 flex items-start gap-2.5 leading-relaxed">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <span>{resultInfo.message}</span>
              </div>

              {!resultInfo.sheetSynced && (
                <div className="rounded-xl bg-[#FBF9F5] border border-[#052E1C]/15 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-[#052E1C]">
                    {isAr ? 'سجل Google Sheets الجاهز (8 أعمدة):' : 'Ready Google Sheets Row (8 cols):'}
                  </div>
                  <code className="block text-[11px] font-mono-tabular bg-white border border-[#052E1C]/10 rounded-lg p-2 break-all text-[#052E1C]">
                    {resultInfo.csvRow}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyCsv(resultInfo.csvRow)}
                    className="px-3 py-1.5 rounded-lg bg-[#052E1C] hover:bg-[#0B3B24] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>
                      {copiedCsv
                        ? isAr ? 'تم النسخ!' : 'Copied!'
                        : isAr ? 'نسخ السطر للجدول' : 'Copy CSV Row'}
                    </span>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setResultInfo(null);
                    setPriceInput('');
                  }}
                  className="px-4 py-2 rounded-xl border border-[#052E1C]/20 text-xs font-bold text-[#052E1C] hover:bg-[#F3EFE6] cursor-pointer"
                >
                  {isAr ? 'إضافة سعر آخر' : 'Update Another'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 rounded-xl bg-[#052E1C] hover:bg-[#0B3B24] text-white text-xs font-extrabold cursor-pointer"
                >
                  {isAr ? 'إغلاق' : 'Done'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'المحافظة' : 'Governorate'}
                  </label>
                  <select
                    value={govId}
                    onChange={(e) => handleGovernorateChange(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-xs font-bold text-[#052E1C]"
                  >
                    {SYRIA_GOVERNORATES.map((g) => (
                      <option key={g.id} value={g.id}>
                        {isAr ? g.nameAr : g.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isHasakah
                      ? isAr
                        ? 'المحصول (الأصناف الاستراتيجية للحسكة)'
                        : 'Crop (Hasakah Strategic Varieties)'
                      : isIdlib
                        ? isAr
                          ? 'المحصول (الأصناف الأساسية لإدلب)'
                          : 'Crop (Idlib Signature Varieties)'
                        : isLatakia
                          ? isAr
                            ? 'المحصول (أصناف الحمضيات في اللاذقية)'
                            : 'Crop (Latakia Citrus Varieties)'
                          : isTartus
                            ? isAr
                              ? 'المحصول (الحمضيات والخضار المحمية - طرطوس)'
                              : 'Crop (Tartus Citrus & Greenhouse)'
                            : isAleppo
                              ? isAr
                                ? 'المحصول (الأصناف الأساسية لحلب)'
                                : 'Crop (Aleppo Signature Varieties)'
                              : isHama
                                ? isAr
                                  ? 'المحصول (الأصناف الأساسية لحماة)'
                                  : 'Crop (Hama Signature Varieties)'
                                : isHoms
                                  ? isAr
                                    ? 'المحصول (الأصناف الأساسية لحمص)'
                                    : 'Crop (Homs Signature Varieties)'
                                  : isRaqqa
                                    ? isAr
                                      ? 'المحصول (الأصناف الأساسية للرقة)'
                                      : 'Crop (Raqqa Signature Varieties)'
                                    : govId === 'damascus'
                                      ? isAr
                                        ? 'المحصول (سوق الهال المركزي - دمشق)'
                                        : 'Crop (Damascus Central Market)'
                                      : selectedStrategicCrop
                                        ? isAr
                                          ? `المحصول (الأصناف الأساسية - ${govMeta.nameAr})`
                                          : `Crop (${govMeta.nameEn} Signature Varieties)`
                                        : isAr
                                          ? 'المحصول'
                                          : 'Crop'}
                  </label>
                  <select
                    value={cropId}
                    onChange={(e) => {
                      const nextCropId = e.target.value;
                      setCropId(nextCropId);
                      setEditingDocId(null);
                      setEditingHistoryId(null);
                      setEditNotice(null);
                      setErrorMsg('');
                      if (activeStrategicCrops) {
                        const prevCrop = activeStrategicCrops.find((c) => c.id === cropId);
                        const prevPresets = [
                          ...(prevCrop?.regionSuggestionsAr || []),
                          ...(prevCrop?.regionSuggestionsEn || []),
                        ];
                        if (prevPresets.includes(regionName)) {
                          setRegionName('');
                        }
                        const prevGradePresets = [
                          ...(prevCrop?.gradingSuggestionsAr || []),
                          ...(prevCrop?.gradingSuggestionsEn || []),
                        ];
                        if (prevGradePresets.includes(qualityNotes)) {
                          setQualityNotes('');
                        }
                        if (
                          isHama &&
                          (cropId === HAMA_WHEAT_BEET_CROP_ID ||
                            nextCropId === HAMA_WHEAT_BEET_CROP_ID)
                        ) {
                          const allHamaGradePresets = [
                            ...CENTRAL_GRADING_OPTIONS_AR,
                            ...CENTRAL_GRADING_OPTIONS_EN,
                            ...HAMA_WHEAT_BEET_GRADING_OPTIONS_AR,
                            ...HAMA_WHEAT_BEET_GRADING_OPTIONS_EN,
                          ];
                          if (allHamaGradePresets.includes(qualityNotes)) {
                            setQualityNotes('');
                          }
                        }
                      }
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-xs font-bold text-[#052E1C]"
                  >
                    {activeStrategicCrops
                      ? activeStrategicCrops.map((c) => (
                          <option key={c.id} value={c.id}>
                            {isAr ? c.dropdownAr || c.ar : c.dropdownEn || c.en}
                          </option>
                        ))
                      : MODAL_CROPS.map((c) => (
                          <option key={c.id} value={c.id}>
                            {isAr ? c.ar : c.en}
                          </option>
                        ))}
                  </select>
                </div>
              </div>

              {/* Auto Peak Season & Availability Info Badge (Hasakah, Idlib, Latakia, Tartus, Aleppo, Hama & Homs) */}
              {selectedStrategicCrop && (
                <div
                  role="status"
                  className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs ${
                    isAleppo
                      ? 'bg-amber-50 border-amber-300/80 text-amber-950'
                      : 'bg-emerald-50 border-emerald-300/80 text-emerald-950'
                  }`}
                >
                  <CalendarCheck
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      isAleppo ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  />
                  <div className="leading-relaxed font-semibold">
                    {isAr ? (
                      <>
                        <span
                          className={`font-extrabold ${
                            isAleppo ? 'text-amber-900' : 'text-emerald-900'
                          }`}
                        >
                          {isAleppo
                            ? 'موسم الذروة للحصاد'
                            : isCoastalCitrus
                              ? 'موسم الذروة الحالي'
                              : 'موسم الذروة'}
                          : {selectedStrategicCrop.peakSeasonAr}
                        </span>
                        <span
                          className={`mx-1.5 ${
                            isAleppo ? 'text-amber-600/70' : 'text-emerald-600/70'
                          }`}
                        >
                          |
                        </span>
                        <span>الحالة: {selectedStrategicCrop.statusAr}</span>
                      </>
                    ) : (
                      <>
                        <span
                          className={`font-extrabold ${
                            isAleppo ? 'text-amber-900' : 'text-emerald-900'
                          }`}
                        >
                          {isAleppo
                            ? 'Harvest Peak Season'
                            : isCoastalCitrus
                              ? 'Current Peak Season'
                              : 'Peak Season'}
                          : {selectedStrategicCrop.peakSeasonEn}
                        </span>
                        <span
                          className={`mx-1.5 ${
                            isAleppo ? 'text-amber-600/70' : 'text-emerald-600/70'
                          }`}
                        >
                          |
                        </span>
                        <span>Status: {selectedStrategicCrop.statusEn}</span>
                      </>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'السعر الإرشادي (ل.س جديدة / كغ) *' : 'Guide Price (New SYP/kg) *'}
                  </label>
                  <input
                    ref={priceInputRef}
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    placeholder="50"
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/25 bg-white text-sm font-extrabold font-mono-tabular text-[#052E1C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'تاريخ التحديث (2026) *' : 'Update Date (2026) *'}
                  </label>
                  <input
                    type="date"
                    required
                    value={priceDate}
                    onChange={(e) => setPriceDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-xs font-bold font-mono-tabular text-[#052E1C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#052E1C]/80 mb-1">
                    {isAr ? 'أدنى سعر (اختياري)' : 'Min (Optional)'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={minInput}
                    onChange={(e) => setMinInput(e.target.value)}
                    placeholder={priceInput || '45'}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#052E1C]/15 bg-[#FBF9F5] text-xs font-mono-tabular text-[#052E1C]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#052E1C]/80 mb-1">
                    {isAr ? 'أعلى سعر (اختياري)' : 'Max (Optional)'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={maxInput}
                    onChange={(e) => setMaxInput(e.target.value)}
                    placeholder={priceInput || '55'}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#052E1C]/15 bg-[#FBF9F5] text-xs font-mono-tabular text-[#052E1C]"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[11px] font-bold text-[#052E1C]/80 mb-1">
                    {isAr ? 'المنطقة / الصنف' : 'Region / Variety'}
                  </label>
                  <input
                    type="text"
                    value={regionName}
                    onChange={(e) => setRegionName(e.target.value)}
                    placeholder={dynamicRegionPlaceholder}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#052E1C]/15 bg-[#FBF9F5] text-xs text-[#052E1C]"
                  />
                </div>
              </div>

              {dynamicRegionSuggestions.length > 0 && (
                <div className="-mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold text-[#052E1C]/55">
                    {isAr ? 'مناطق وأصناف مقترحة:' : 'Suggested regions & varieties:'}
                  </span>
                  {dynamicRegionSuggestions.map((region) => {
                    const isSelected = regionName === region;
                    return (
                      <button
                        key={region}
                        type="button"
                        onClick={() => setRegionName(region)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#052E1C] text-amber-300 border-[#052E1C]'
                            : 'bg-white hover:bg-emerald-50 text-[#052E1C]/85 border-[#052E1C]/15'
                        }`}
                      >
                        {region}
                      </button>
                    );
                  })}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-[#052E1C]/80 mb-1">
                  {isAr
                    ? selectedStrategicCrop && !isHasakah
                      ? 'ملاحظات الجودة والطن / التفريز (اختياري)'
                      : isGrainOrLegume
                        ? 'ملاحظات الجودة والطن / التفريز (حبوب وبقوليات)'
                        : 'ملاحظات الجودة والطن / التفريز (اختياري)'
                    : selectedStrategicCrop && !isHasakah
                      ? 'Quality & Ton Notes / Grading (Optional)'
                      : isGrainOrLegume
                        ? 'Quality & Ton Notes / Grading (Grains & Legumes)'
                        : 'Quality & Ton Notes / Grading (Optional)'}
                </label>
                <input
                  type="text"
                  value={qualityNotes}
                  onChange={(e) => setQualityNotes(e.target.value)}
                  placeholder={
                    cropSpecificGradingSuggestions?.[0]
                      ? cropSpecificGradingSuggestions[0]
                      : isHamaWheatBeet
                        ? isAr
                          ? 'نخب أول تخزين صوامع ومطاحن'
                          : 'Grade 1 Silos & Mills Storage'
                        : isCentral
                        ? isAr
                          ? 'نخب أول أكسترا (مفرز وموضب للتصدير والأسواق)'
                          : 'Grade 1 Extra (Sorted & Packed for Export & Markets)'
                        : isAleppo
                        ? isAr
                          ? 'نخب أول أكسترا (مفرز ومغربل للتصدير)'
                          : 'Grade 1 Extra (Sorted & Sifted for Export)'
                        : isCoastalCitrus
                          ? isAr
                            ? 'نخب أول أكسترا (مفرز ومشمع للتصدير)'
                            : 'Grade 1 Extra (Sorted & Waxed for Export)'
                          : isIdlib
                            ? isAr
                              ? 'نخب أول بكر (أسيد 4-6 شخوط)'
                              : 'Grade 1 Extra Virgin (4-6 acid lines)'
                            : isGrainOrLegume
                              ? isAr
                              ? 'نخب أول خالٍ من الشوائب'
                              : 'Grade 1 Impurity-Free'
                            : isAr
                              ? 'نخب أول أكسترا شامل الفرز والتشميع'
                              : 'Grade 1 incl. sorting & waxing'
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#052E1C]/15 bg-[#FBF9F5] text-xs text-[#052E1C]"
                />
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold text-[#052E1C]/55">
                    {isAr ? 'درجات الفرز المقترحة:' : 'Suggested grades:'}
                  </span>
                  {gradingSuggestions.map((grade) => {
                    const isSelected = qualityNotes === grade;
                    return (
                      <button
                        key={grade}
                        type="button"
                        onClick={() => setQualityNotes(grade)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#052E1C] text-amber-300 border-[#052E1C]'
                            : 'bg-white hover:bg-emerald-50 text-[#052E1C]/85 border-[#052E1C]/15'
                        }`}
                      >
                        {grade}
                      </button>
                    );
                  })}
                </div>
              </div>

              {editNotice === 'loaded' && (
                <div
                  role="status"
                  className="rounded-xl bg-amber-50 border border-amber-300/90 px-3 py-2 text-xs font-bold text-amber-950 flex items-center gap-2"
                >
                  <Pencil className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>
                    {isAr
                      ? 'تم جلب آخر بيانات محفوظة وتفعيل وضع التعديل — سيُحدَّث السجل الحالي دون تكرار الصف.'
                      : 'Loaded the latest saved record for editing — saving updates the existing row in place.'}
                  </span>
                </div>
              )}

              {editNotice === 'empty' && (
                <div
                  role="status"
                  className="rounded-xl bg-stone-50 border border-[#052E1C]/15 px-3 py-2 text-xs font-bold text-[#052E1C]/80"
                >
                  {isAr
                    ? 'لا يوجد سجل محفوظ مسبقاً لهذه المحافظة والمحصول بعد. يمكنك إدخال السعر الجديد وحفظه.'
                    : 'No saved record found yet for this governorate and crop. Enter a new price and save.'}
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-800">
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#052E1C]/10">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-[#052E1C]/20 text-xs font-bold text-[#052E1C] hover:bg-[#F3EFE6] cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleLoadForEdit()}
                  disabled={loadingEdit || saving}
                  className={`px-4 py-2 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors ${
                    editingDocId || editingHistoryId
                      ? 'bg-amber-400/25 border-amber-500 text-amber-950 hover:bg-amber-400/35'
                      : 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100'
                  }`}
                >
                  {loadingEdit ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Pencil className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {loadingEdit
                      ? isAr ? 'جاري الجلب...' : 'Loading...'
                      : isAr ? 'تعديل ✏️' : 'Edit ✏️'}
                  </span>
                </button>
                <button
                  type="submit"
                  disabled={saving || loadingEdit}
                  className="px-5 py-2.5 rounded-xl bg-[#052E1C] hover:bg-[#0B3B24] text-amber-300 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>
                    {saving
                      ? isAr ? 'جاري الحفظ والمزامنة...' : 'Saving & syncing...'
                      : isAr ? 'حفظ السعر وتحديث النشرة' : 'Save & Publish Price'}
                  </span>
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
