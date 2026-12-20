import { SYRIA_GOVERNORATES } from '../data/syriaData';
import { getExchangeCropMeta } from '../data/marketCrops';

export interface SheetMarketPriceRow {
  rowKey: string;
  governorateRaw: string;
  governorateId: string | null;
  regionOrVariety: string;
  cropRaw: string;
  priceMin: number | null;
  priceMax: number | null;
  unit: string;
  qualityNotes: string;
  updatedDate: string;
}

const ARABIC_DIGITS_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

export function normalizeArabicText(input: string): string {
  return (input || '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function stripAlPrefix(norm: string): string {
  return norm.startsWith('ال') && norm.length > 3 ? norm.slice(2) : norm;
}

export function normalizePriceNumber(raw: string): number | null {
  if (!raw) return null;
  const converted = raw
    .replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGITS_MAP[ch] || ch)
    .replace(/[،,\s]/g, '')
    .replace(/[^\d.-]/g, '');
  if (!converted) return null;
  const num = Number(converted);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

/**
 * Validates and normalizes a Google Sheets CSV URL.
 * Accepts direct pub?output=csv, gviz/tq?tqx=out:csv, or export?format=csv HTTPS URLs.
 * Automatically converts standard Google Sheets /edit URLs to direct CSV export URLs.
 */
export function normalizeGoogleSheetsCsvUrl(rawUrl: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;

    if (
      parsed.hostname.includes('docs.google.com') &&
      parsed.pathname.includes('/spreadsheets/d/') &&
      !parsed.pathname.includes('/d/e/') &&
      !parsed.searchParams.has('output') &&
      !parsed.searchParams.has('tqx') &&
      parsed.searchParams.get('format') !== 'csv'
    ) {
      const match = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      if (match && match[1]) {
        const gid =
          parsed.searchParams.get('gid') ||
          (parsed.hash.match(/gid=(\d+)/)?.[1] ?? '');
        const base = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv`;
        return gid ? `${base}&gid=${gid}` : base;
      }
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * RFC-4180 CSV parser supporting UTF-8 BOM, quoted fields, escaped quotes,
 * embedded commas/newlines, and CRLF/LF line endings.
 */
export function parseCsvMatrix(csvText: string): string[][] {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((value) => value.trim().length > 0));
}

export function matchSyriaGovernorateId(rawGov: string): string | null {
  const norm = normalizeArabicText(rawGov);
  if (!norm) return null;
  const bare = stripAlPrefix(norm);

  for (const g of SYRIA_GOVERNORATES) {
    const arNorm = normalizeArabicText(g.nameAr);
    const arBare = stripAlPrefix(arNorm);
    const enNorm = g.nameEn.toLowerCase();
    const idNorm = g.id.toLowerCase();

    if (
      norm === arNorm ||
      bare === arBare ||
      norm === enNorm ||
      norm === idNorm
    ) {
      return g.id;
    }
  }

  // Secondary check for common substrings like "ريف دمشق" vs "دمشق"
  if (norm.includes('ريف') && norm.includes('دمشق')) return 'rif_dimashq';
  if (norm.includes('دير') && norm.includes('زور')) return 'deir_ez_zor';
  if (norm.includes('لاذق')) return 'latakia';
  if (norm.includes('طرطوس')) return 'tartus';
  if (norm.includes('سويد')) return 'suwayda';
  if (norm.includes('قنيطر')) return 'quneitra';
  if (norm.includes('حسك')) return 'hasakah';
  if (norm.includes('رق')) return 'raqqa';
  if (norm.includes('ادلب')) return 'idlib';
  if (norm.includes('درع')) return 'daraa';
  if (norm.includes('حلب')) return 'aleppo';
  if (norm.includes('حمص')) return 'homs';
  if (norm.includes('حما')) return 'hama';
  if (norm.includes('دمشق')) return 'damascus';
  return null;
}

/**
 * Checks whether a farmer listing's crop identifier matches a Google Sheets crop label.
 */
export function cropsRoughlyMatch(listingCropId: string, sheetCropRaw: string): boolean {
  const sheetNorm = normalizeArabicText(sheetCropRaw);
  const sheetBare = stripAlPrefix(sheetNorm);
  if (!sheetNorm) return false;

  const listingNorm = normalizeArabicText(listingCropId);
  if (listingNorm === sheetNorm) return true;

  const meta = getExchangeCropMeta(listingCropId);
  const metaArNorm = normalizeArabicText(meta.ar);
  const metaEnNorm = meta.en.toLowerCase();

  if (
    metaArNorm === sheetNorm ||
    stripAlPrefix(metaArNorm) === sheetBare ||
    metaEnNorm === sheetNorm
  ) {
    return true;
  }

  // Handle parenthetical or multi-word Arabic names e.g. "بندورة (بلاستيكية/بانياسية)" vs "بندورة"
  const metaMain = stripAlPrefix(metaArNorm.split('(')[0].trim());
  const sheetMain = stripAlPrefix(sheetNorm.split('(')[0].trim());

  if (metaMain && sheetMain) {
    if (metaMain === sheetMain) return true;
    const metaFirstWord = metaMain.split(/[\s/،]+/)[0];
    const sheetFirstWord = sheetMain.split(/[\s/،]+/)[0];
    if (metaFirstWord.length >= 3 && metaFirstWord === sheetFirstWord) {
      // Avoid confusing "زيت" (olive oil) with "زيتون" (olives)
      if (
        (metaMain.includes('زيت زيتون') && !sheetMain.includes('زيت زيتون')) ||
        (!metaMain.includes('زيت زيتون') && sheetMain.includes('زيت زيتون'))
      ) {
        return false;
      }
      return true;
    }
  }

  return false;
}

interface ColumnMap {
  gov: number;
  region: number;
  crop: number;
  min: number;
  max: number;
  unit: number;
  notes: number;
  date: number;
}

function detectColumnsAndHeader(firstRow: string[]): {
  hasHeader: boolean;
  map: ColumnMap;
} {
  const defaultMap: ColumnMap = {
    gov: 0,
    region: 1,
    crop: 2,
    min: 3,
    max: 4,
    unit: 5,
    notes: 6,
    date: 7,
  };

  const normalized = firstRow.map((h) => normalizeArabicText(h));
  const joined = normalized.join(' ');
  const looksLikeHeader =
    joined.includes('محافظ') ||
    joined.includes('محصول') ||
    joined.includes('السعر') ||
    joined.includes('سعر') ||
    joined.includes('governorate') ||
    joined.includes('crop') ||
    joined.includes('price');

  if (!looksLikeHeader) {
    return { hasHeader: false, map: defaultMap };
  }

  const findCol = (predicate: (h: string) => boolean, fallback: number): number => {
    const idx = normalized.findIndex(predicate);
    return idx >= 0 ? idx : fallback;
  };

  return {
    hasHeader: true,
    map: {
      gov: findCol((h) => h.includes('محافظ') || h.includes('governorate'), 0),
      region: findCol(
        (h) => h.includes('منطق') || h.includes('صنف') || h.includes('ريف') || h.includes('region') || h.includes('variety'),
        1
      ),
      crop: findCol((h) => h.includes('محصول') || h.includes('منتج') || h.includes('crop'), 2),
      min: findCol(
        (h) => (h.includes('ادني') || h.includes('اقل') || h.includes('min')),
        3
      ),
      max: findCol(
        (h) => (h.includes('اعلي') || h.includes('اقصي') || h.includes('max')),
        4
      ),
      unit: findCol((h) => h.includes('وحد') || h.includes('قياس') || h.includes('unit'), 5),
      notes: findCol(
        (h) => h.includes('ملاحظ') || h.includes('جود') || h.includes('طن') || h.includes('note') || h.includes('quality'),
        6
      ),
      date: findCol((h) => h.includes('تاريخ') || h.includes('تحديث') || h.includes('date'), 7),
    },
  };
}

/**
 * Parses the 8-column Syrian Crop Prices Google Sheets CSV into typed rows:
 * (المحافظة، المنطقة / الصنف، المحصول، السعر الأدنى (ل.س جديدة)،
 *  السعر الأعلى (ل.س جديدة)، وحدة القياس، ملاحظات الجودة والطن، تاريخ التحديث)
 */
export function parseMarketPricesCsv(csvText: string): SheetMarketPriceRow[] {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) return [];

  const { hasHeader, map } = detectColumnsAndHeader(matrix[0]);
  const dataRows = hasHeader ? matrix.slice(1) : matrix;

  return dataRows
    .map((cells, idx) => {
      const governorateRaw = (cells[map.gov] || '').trim();
      const regionOrVariety = (cells[map.region] || '').trim();
      const cropRaw = (cells[map.crop] || '').trim();
      const priceMin = normalizePriceNumber(cells[map.min] || '');
      const priceMax = normalizePriceNumber(cells[map.max] || '');
      const unit = (cells[map.unit] || '').trim() || 'كغ';
      const qualityNotes = (cells[map.notes] || '').trim();
      const updatedDate = (cells[map.date] || '').trim();

      return {
        rowKey: `sheet-row-${idx}-${governorateRaw}-${cropRaw}`,
        governorateRaw,
        governorateId: matchSyriaGovernorateId(governorateRaw),
        regionOrVariety,
        cropRaw,
        priceMin,
        priceMax,
        unit,
        qualityNotes,
        updatedDate,
      };
    })
    .filter((r) => r.governorateRaw.length > 0 || r.cropRaw.length > 0);
}
