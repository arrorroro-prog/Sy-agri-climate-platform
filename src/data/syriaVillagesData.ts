import { CropType, SeasonType } from '../types';
import rawCropsFull from './syria_crops_full.json';

type RawCropHub = {
  id: string;
  name_ar: string;
  governorate_ar: string;
  lat: number;
  lng: number;
  crops: string[];
  peak_seasons: string[];
  specialty?: string;
};

export type SyriaGovId =
  | 'latakia'
  | 'tartus'
  | 'idlib'
  | 'aleppo'
  | 'hama'
  | 'homs'
  | 'rif_dimashq'
  | 'damascus'
  | 'daraa'
  | 'suwayda'
  | 'quneitra'
  | 'raqqa'
  | 'deir_ez_zor'
  | 'hasakah';

export interface SyrianVillageRecord {
  id: string;
  name_ar: string;
  name_en: string;
  governorate_ar: string;
  governorateId: SyriaGovId;
  district_ar: string;
  lat: number;
  lng: number;
  category: string;
  crops: string[];
  cropTypes: CropType[];
  peak_seasons: string[];
  seasonTypes: SeasonType[];
  specialty?: string;
}

const GOV_AR_TO_ID: Record<string, SyriaGovId> = {
  اللاذقية: 'latakia',
  طرطوس: 'tartus',
  إدلب: 'idlib',
  حلب: 'aleppo',
  حماة: 'hama',
  حمص: 'homs',
  'ريف دمشق': 'rif_dimashq',
  دمشق: 'damascus',
  درعا: 'daraa',
  السويداء: 'suwayda',
  القنيطرة: 'quneitra',
  الرقة: 'raqqa',
  'دير الزور': 'deir_ez_zor',
  الحسكة: 'hasakah',
};

const CROP_AR_TO_TYPE: Record<string, CropType> = {
  حمضيات: 'citrus',
  زيتون: 'olives',
  قمح: 'wheat',
  قطن: 'cotton',
  خضروات: 'vegetables',
};

const SEASON_AR_TO_TYPE: Record<string, SeasonType> = {
  الربيع: 'spring',
  الصيف: 'summer',
  الخريف: 'autumn',
  الشتاء: 'winter',
};

const ID_TO_EN_NAME: Record<string, string> = {
  'lat-01': 'Al-Samiyah',
  'lat-02': 'Al-Amruniyah',
  'tar-01': 'Yahmur (Akkar Plain)',
  'idl-01': 'Ariha',
  'ale-01': 'Afrin',
  'ale-02': 'Manbij',
  'ham-01': 'Al-Suqaylabiyah (Al-Ghab)',
  'hom-01': 'Al-Qusayr',
  'rif-01': 'Douma (East Ghouta)',
  'dam-01': 'Damascus Orchards (Mezzeh/Barzeh)',
  'dar-01': 'Tafas (Hauran Plain)',
  'swe-01': 'Shahba',
  'qun-01': 'Khan Arnabah',
  'raq-01': 'Al-Tabqah (Euphrates Basin)',
  'dei-01': 'Al-Mayadin',
  'has-01': 'Al-Qamishli (Al-Jazira)',
};

export const SYRIA_AGRICULTURAL_VILLAGES: SyrianVillageRecord[] = (
  rawCropsFull as RawCropHub[]
).map((row) => {
  const governorateId = GOV_AR_TO_ID[row.governorate_ar] ?? 'damascus';
  const cropTypes = row.crops
    .map((c) => CROP_AR_TO_TYPE[c])
    .filter((v): v is CropType => Boolean(v));
  const seasonTypes = row.peak_seasons
    .map((s) => SEASON_AR_TO_TYPE[s])
    .filter((v): v is SeasonType => Boolean(v));

  return {
    id: row.id,
    name_ar: row.name_ar,
    name_en: ID_TO_EN_NAME[row.id] || row.name_ar,
    governorate_ar: row.governorate_ar,
    governorateId,
    district_ar: row.governorate_ar,
    lat: row.lat,
    lng: row.lng,
    category: 'مزارع / أرض',
    crops: row.crops,
    cropTypes,
    peak_seasons: row.peak_seasons,
    seasonTypes,
    specialty: row.specialty,
  };
});

export function doesVillageMatchFilters(
  village: SyrianVillageRecord,
  cropFilter: CropType | 'all',
  seasonFilter: SeasonType
): boolean {
  const cropOk = cropFilter === 'all' || village.cropTypes.includes(cropFilter);
  const seasonOk = seasonFilter === 'all' || village.seasonTypes.includes(seasonFilter);
  return cropOk && seasonOk;
}
