export interface ExchangeCropMeta {
  id: string;
  ar: string;
  en: string;
  accentHex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  isStaple: boolean;
}

export const EXCHANGE_CROPS: ExchangeCropMeta[] = [
  {
    id: 'tomatoes',
    ar: 'البندورة',
    en: 'Tomatoes',
    accentHex: '#DC2626',
    bgClass: 'bg-red-50',
    textClass: 'text-red-800',
    borderClass: 'border-red-200',
    isStaple: true,
  },
  {
    id: 'potatoes',
    ar: 'البطاطا',
    en: 'Potatoes',
    accentHex: '#B45309',
    bgClass: 'bg-amber-50',
    textClass: 'text-amber-800',
    borderClass: 'border-amber-200',
    isStaple: true,
  },
  {
    id: 'citrus',
    ar: 'الحمضيات',
    en: 'Citrus',
    accentHex: '#EA580C',
    bgClass: 'bg-orange-50',
    textClass: 'text-orange-800',
    borderClass: 'border-orange-200',
    isStaple: true,
  },
  {
    id: 'olives',
    ar: 'الزيتون',
    en: 'Olives',
    accentHex: '#047857',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-800',
    borderClass: 'border-emerald-200',
    isStaple: true,
  },
  {
    id: 'wheat',
    ar: 'القمح',
    en: 'Wheat',
    accentHex: '#CA8A04',
    bgClass: 'bg-yellow-50',
    textClass: 'text-yellow-800',
    borderClass: 'border-yellow-200',
    isStaple: true,
  },
  {
    id: 'cotton',
    ar: 'القطن',
    en: 'Cotton',
    accentHex: '#0284C7',
    bgClass: 'bg-sky-50',
    textClass: 'text-sky-800',
    borderClass: 'border-sky-200',
    isStaple: false,
  },
  {
    id: 'onions',
    ar: 'البصل',
    en: 'Onions',
    accentHex: '#9333EA',
    bgClass: 'bg-purple-50',
    textClass: 'text-purple-800',
    borderClass: 'border-purple-200',
    isStaple: false,
  },
  {
    id: 'cucumber',
    ar: 'الخيار',
    en: 'Cucumber',
    accentHex: '#15803D',
    bgClass: 'bg-green-50',
    textClass: 'text-green-800',
    borderClass: 'border-green-200',
    isStaple: false,
  },
  {
    id: 'grapes',
    ar: 'العنب',
    en: 'Grapes',
    accentHex: '#7C3AED',
    bgClass: 'bg-violet-50',
    textClass: 'text-violet-800',
    borderClass: 'border-violet-200',
    isStaple: false,
  },
  {
    id: 'pistachio',
    ar: 'الفستق الحلبي',
    en: 'Pistachio',
    accentHex: '#4D7C0F',
    bgClass: 'bg-lime-50',
    textClass: 'text-lime-800',
    borderClass: 'border-lime-200',
    isStaple: false,
  },
  {
    id: 'vegetables',
    ar: 'خضروات مشكلة',
    en: 'Mixed Vegetables',
    accentHex: '#059669',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-800',
    borderClass: 'border-emerald-200',
    isStaple: false,
  },
];

export const STAPLE_EXCHANGE_CROPS = EXCHANGE_CROPS.filter((c) => c.isStaple);

export function getExchangeCropMeta(cropId: string): ExchangeCropMeta {
  const normalized = (cropId || '').trim().toLowerCase();
  const match = EXCHANGE_CROPS.find(
    (c) => c.id === normalized || c.ar === cropId || c.en.toLowerCase() === normalized
  );
  if (match) return match;
  return {
    id: normalized || 'other',
    ar: cropId || 'محصول زراعي',
    en: cropId || 'Crop',
    accentHex: '#047857',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-800',
    borderClass: 'border-emerald-200',
    isStaple: false,
  };
}

export function formatSypPrice(value: number, isAr: boolean): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return `${safe.toLocaleString(isAr ? 'en-US' : 'en-US')} ${isAr ? 'ل.س' : 'SYP'}`;
}
