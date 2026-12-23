import { CoverageScope, EntityType } from '../types';
import { clampSyriaLatLng } from '../firebase';
import { getGovernorateById } from './syriaData';

export type UnifiedPartnerCategoryId =
  | 'farmer'
  | 'pharmacy'
  | 'engineer'
  | 'solar_provider'
  | 'merchant'
  | 'factory'
  | 'transport'
  | 'sorting_center';

export interface PartnerCategoryMeta {
  id: UnifiedPartnerCategoryId;
  labelAr: string;
  labelEn: string;
  shortAr: string;
  shortEn: string;
  hintAr: string;
  hintEn: string;
  /** Pin fill hex color on SyriaCropMap */
  color: string;
  /** Subtle glow/ring hex color */
  ringColor: string;
  /** Tailwind badge classes for light surfaces */
  lightBadgeClass: string;
  /** Tailwind badge classes for dark Admin surfaces */
  darkBadgeClass: string;
  /** SVG shape glyph key rendered inside map pins */
  glyph:
    | 'sprout'
    | 'cross'
    | 'compass'
    | 'sun'
    | 'store'
    | 'factory'
    | 'truck'
    | 'package_check';
}

export const UNIFIED_PARTNER_CATEGORIES: PartnerCategoryMeta[] = [
  {
    id: 'farmer',
    labelAr: 'مزارع / أرض زراعية',
    labelEn: 'Farmer / Agricultural Land',
    shortAr: 'مزارع / أرض',
    shortEn: 'Farm / Land',
    hintAr: 'إدارة المزرعة والأرض الزراعية والري والطاقة',
    hintEn: 'Farm, land, irrigation & solar sizing',
    color: '#10B981',
    ringColor: '#34D399',
    lightBadgeClass: 'bg-emerald-50 border-emerald-300 text-emerald-900',
    darkBadgeClass: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200',
    glyph: 'sprout',
  },
  {
    id: 'pharmacy',
    labelAr: 'صيدلية زراعية / بيطرية',
    labelEn: 'Agri / Veterinary Pharmacy',
    shortAr: 'صيدلية زراعية/بيطرية',
    shortEn: 'Agri/Vet Pharmacy',
    hintAr: 'المستلزمات والوقاية النباتية والبيطرية',
    hintEn: 'Plant protection, supplies & vet care',
    color: '#06B6D4',
    ringColor: '#22D3EE',
    lightBadgeClass: 'bg-cyan-50 border-cyan-300 text-cyan-900',
    darkBadgeClass: 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200',
    glyph: 'cross',
  },
  {
    id: 'engineer',
    labelAr: 'مهندس زراعي استشاري',
    labelEn: 'Consulting Agri Engineer',
    shortAr: 'مهندس استشاري',
    shortEn: 'Agri Engineer',
    hintAr: 'الاستشارات الحقلية والإشراف الزراعي الفني',
    hintEn: 'Field advisory & technical supervision',
    color: '#3B82F6',
    ringColor: '#60A5FA',
    lightBadgeClass: 'bg-blue-50 border-blue-300 text-blue-900',
    darkBadgeClass: 'bg-blue-500/20 border-blue-400/45 text-blue-200',
    glyph: 'compass',
  },
  {
    id: 'solar_provider',
    labelAr: 'شركة طاقة شمسية',
    labelEn: 'Solar Energy Company',
    shortAr: 'طاقة شمسية',
    shortEn: 'Solar Co.',
    hintAr: 'تنفيذ منظومات الطاقة الشمسية والضخ (ELSO)',
    hintEn: 'Solar EPC & pumping systems (ELSO)',
    color: '#F59E0B',
    ringColor: '#FBBF24',
    lightBadgeClass: 'bg-amber-50 border-amber-300 text-amber-900',
    darkBadgeClass: 'bg-amber-400/20 border-amber-300/45 text-amber-200',
    glyph: 'sun',
  },
  {
    id: 'merchant',
    labelAr: 'تاجر / مورد',
    labelEn: 'Merchant / Supplier',
    shortAr: 'تاجر / مورد',
    shortEn: 'Merchant',
    hintAr: 'تجارة المحاصيل بالجملة والتوريد الزراعي',
    hintEn: 'Wholesale crops & supply trading',
    color: '#F97316',
    ringColor: '#FB923C',
    lightBadgeClass: 'bg-orange-50 border-orange-300 text-orange-900',
    darkBadgeClass: 'bg-orange-500/20 border-orange-400/45 text-orange-200',
    glyph: 'store',
  },
  {
    id: 'factory',
    labelAr: 'مصنع تغذية وتصنيع غذائي',
    labelEn: 'Feed & Food Processing Factory',
    shortAr: 'مصنع غذائي/تغذية',
    shortEn: 'Food/Feed Factory',
    hintAr: 'شراء المواد الأولية والتصنيع الغذائي والأعلاف',
    hintEn: 'Raw crop procurement & food/feed processing',
    color: '#A855F7',
    ringColor: '#C084FC',
    lightBadgeClass: 'bg-purple-50 border-purple-300 text-purple-900',
    darkBadgeClass: 'bg-purple-500/20 border-purple-400/45 text-purple-200',
    glyph: 'factory',
  },
  {
    id: 'transport',
    labelAr: 'شركة نقل وبرادات',
    labelEn: 'Transport & Cold Chain Co.',
    shortAr: 'نقل وبرادات',
    shortEn: 'Cold Transport',
    hintAr: 'الشحن الزراعي والنقل المبرد بين المحافظات',
    hintEn: 'Agri freight & refrigerated transport',
    color: '#F43F5E',
    ringColor: '#FB7185',
    lightBadgeClass: 'bg-rose-50 border-rose-300 text-rose-900',
    darkBadgeClass: 'bg-rose-500/20 border-rose-400/45 text-rose-200',
    glyph: 'truck',
  },
  {
    id: 'sorting_center',
    labelAr: 'مركز فرز وتوضيب',
    labelEn: 'Sorting & Packing Center',
    shortAr: 'فرز وتوضيب',
    shortEn: 'Sorting Center',
    hintAr: 'فرز وتشميع وتوضيب وتبريد المحاصيل للتصدير والسوق المحلي',
    hintEn: 'Sorting, waxing, packing & cold storage for crops',
    color: '#6366F1',
    ringColor: '#818CF8',
    lightBadgeClass: 'bg-indigo-50 border-indigo-300 text-indigo-900',
    darkBadgeClass: 'bg-indigo-500/20 border-indigo-400/45 text-indigo-200',
    glyph: 'package_check',
  },
];

const CATEGORY_MAP = new Map<UnifiedPartnerCategoryId, PartnerCategoryMeta>(
  UNIFIED_PARTNER_CATEGORIES.map((c) => [c.id, c])
);

export function normalizeCategoryId(
  entityType: EntityType | string | undefined
): UnifiedPartnerCategoryId {
  if (entityType === 'farmland' || entityType === 'farmer') return 'farmer';
  if (
    entityType === 'pharmacy' ||
    entityType === 'engineer' ||
    entityType === 'solar_provider' ||
    entityType === 'merchant' ||
    entityType === 'factory' ||
    entityType === 'transport' ||
    entityType === 'sorting_center'
  ) {
    return entityType;
  }
  return 'farmer';
}

export function getPartnerCategoryMeta(
  entityType: EntityType | string | undefined
): PartnerCategoryMeta {
  return CATEGORY_MAP.get(normalizeCategoryId(entityType)) || UNIFIED_PARTNER_CATEGORIES[0];
}

export interface CoverageScopeOption {
  id: CoverageScope;
  labelAr: string;
  labelEn: string;
  shortAr: string;
  shortEn: string;
}

export const COVERAGE_SCOPE_OPTIONS: CoverageScopeOption[] = [
  {
    id: 'local',
    labelAr: 'محلي ضمن القرية / المدينة',
    labelEn: 'Local (Village / City)',
    shortAr: 'محلي',
    shortEn: 'Local',
  },
  {
    id: 'governorate',
    labelAr: 'على مستوى المحافظة',
    labelEn: 'Governorate-wide',
    shortAr: 'المحافظة',
    shortEn: 'Governorate',
  },
  {
    id: 'national',
    labelAr: 'وطني بين المحافظات',
    labelEn: 'National (Inter-Governorate)',
    shortAr: 'وطني',
    shortEn: 'National',
  },
];

export function getCoverageScopeLabel(
  scope: CoverageScope | undefined,
  isAr: boolean,
  short = false
): string {
  const found =
    COVERAGE_SCOPE_OPTIONS.find((opt) => opt.id === scope) || COVERAGE_SCOPE_OPTIONS[1];
  if (short) return isAr ? found.shortAr : found.shortEn;
  return isAr ? found.labelAr : found.labelEn;
}

export interface GpsCaptureResult {
  ok: boolean;
  lat?: number;
  lng?: number;
  error?: string;
}

export function captureCurrentGpsInSyria(isAr: boolean): Promise<GpsCaptureResult> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({
        ok: false,
        error: isAr
          ? 'المتصفح الحالي لا يدعم خدمة تحديد الموقع (GPS).'
          : 'Geolocation (GPS) is not supported by this browser.',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const rawLat = position.coords.latitude;
        const rawLng = position.coords.longitude;
        if (!Number.isFinite(rawLat) || !Number.isFinite(rawLng)) {
          resolve({
            ok: false,
            error: isAr ? 'تعذّر قراءة إحداثيات صالحة.' : 'Could not read valid coordinates.',
          });
          return;
        }
        const insideSyria =
          rawLat >= 32.0 && rawLat <= 37.6 && rawLng >= 35.5 && rawLng <= 42.6;
        if (!insideSyria) {
          resolve({
            ok: false,
            error: isAr
              ? `الموقع المُلتقط (${rawLat.toFixed(4)}, ${rawLng.toFixed(4)}) خارج نطاق سوريا. يمكنك إدخال الإحداثيات يدوياً أو تركها فارغة لاعتماد مركز المحافظة.`
              : `Captured location (${rawLat.toFixed(4)}, ${rawLng.toFixed(4)}) is outside Syria bounds. Enter coordinates manually or leave empty.`,
          });
          return;
        }
        const clamped = clampSyriaLatLng(rawLat, rawLng);
        resolve({
          ok: true,
          lat: Number(clamped.lat.toFixed(5)),
          lng: Number(clamped.lng.toFixed(5)),
        });
      },
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? isAr
              ? 'تم رفض إذن الوصول للموقع. يمكنك إدخال الإحداثيات يدوياً.'
              : 'Location permission denied. You can enter coordinates manually.'
            : isAr
              ? 'تعذّر التقاط إشارة GPS حالياً. حاول مرة أخرى أو أدخل الإحداثيات يدوياً.'
              : 'Unable to acquire GPS signal right now. Try again or enter manually.';
        resolve({ ok: false, error: msg });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  });
}

export function resolveOptionalGpsCoordinates(
  latInput: string,
  lngInput: string,
  governorateId: string,
  isAr: boolean
): {
  ok: boolean;
  lat?: number;
  lng?: number;
  hasExplicitCoords: boolean;
  error?: string;
} {
  const latStr = latInput.trim();
  const lngStr = lngInput.trim();
  if (!latStr && !lngStr) {
    const gov = getGovernorateById(governorateId);
    const safe = clampSyriaLatLng(gov.lat, gov.lng);
    return {
      ok: true,
      lat: Number(safe.lat.toFixed(5)),
      lng: Number(safe.lng.toFixed(5)),
      hasExplicitCoords: false,
    };
  }
  if (!latStr || !lngStr) {
    return {
      ok: false,
      hasExplicitCoords: false,
      error: isAr
        ? 'يرجى إدخال خط العرض (Latitude) وخط الطول (Longitude) معاً أو ترك الحقلين فارغين.'
        : 'Please provide both Latitude and Longitude, or leave both empty.',
    };
  }
  const parsedLat = Number(latStr);
  const parsedLng = Number(lngStr);
  if (
    !Number.isFinite(parsedLat) ||
    !Number.isFinite(parsedLng) ||
    parsedLat < 32.0 ||
    parsedLat > 37.6 ||
    parsedLng < 35.5 ||
    parsedLng > 42.6
  ) {
    return {
      ok: false,
      hasExplicitCoords: false,
      error: isAr
        ? 'الإحداثيات يجب أن تكون داخل النطاق الجغرافي لسوريا (العرض 32.0–37.6، الطول 35.5–42.6).'
        : 'Coordinates must be inside Syria bounds (Lat 32.0–37.6, Lng 35.5–42.6).',
    };
  }
  return {
    ok: true,
    lat: Number(parsedLat.toFixed(5)),
    lng: Number(parsedLng.toFixed(5)),
    hasExplicitCoords: true,
  };
}
