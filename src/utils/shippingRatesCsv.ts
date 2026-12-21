import {
  normalizeArabicText,
  normalizeGoogleSheetsCsvUrl,
  parseCsvMatrix,
} from './marketPricesCsv';

export const DEFAULT_SHIPPING_RATES_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1HZwd3TykOImtF9egVTHxU1NpSvF2koRYmg9jXX-q6eA/export?format=csv';

export interface ShippingRateRow {
  routeId: string;
  destinationGov: string;
  distanceLabel: string;
  estHours: string;
  truck5tRange: string;
  truck5tAvgUsd: number;
  truckLargeRange: string;
  truckLargeAvgUsd: number;
  costPerTonRange: string;
  costPerTonAvgUsd: number;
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

/**
 * Extracts one or two numeric values from a range string such as
 * "38 – 45", "12 - 15", "22.5 – 26.5", or "40" and returns their arithmetic mean.
 */
export function parseRangeAverage(raw: string): number | null {
  if (!raw) return null;
  const converted = raw
    .replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGITS_MAP[ch] || ch)
    .replace(/,/g, '.');
  const matches = converted.match(/\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return null;

  const numbers = matches
    .map((m) => Number(m))
    .filter((n) => Number.isFinite(n) && n >= 0);

  if (numbers.length === 0) return null;
  if (numbers.length === 1) return Number(numbers[0].toFixed(2));
  const avg = (numbers[0] + numbers[1]) / 2;
  return Number(avg.toFixed(2));
}

export const FALLBACK_SHIPPING_RATES: ShippingRateRow[] = [
  {
    routeId: 'CST-TO-LAT',
    destinationGov: 'اللاذقية وطرطوس (داخلي)',
    distanceLabel: '20 – 90 كم',
    estHours: '1 – 2 ساعة',
    truck5tRange: '60 – 90',
    truck5tAvgUsd: 75,
    truckLargeRange: '110 – 150',
    truckLargeAvgUsd: 130,
    costPerTonRange: '12 – 15',
    costPerTonAvgUsd: 13.5,
  },
  {
    routeId: 'CST-TO-HMS',
    destinationGov: 'حمص',
    distanceLabel: '~150 كم',
    estHours: '2.5 – 3 ساعات',
    truck5tRange: '130 – 160',
    truck5tAvgUsd: 145,
    truckLargeRange: '220 – 260',
    truckLargeAvgUsd: 240,
    costPerTonRange: '22 – 26',
    costPerTonAvgUsd: 24,
  },
  {
    routeId: 'CST-TO-HAM',
    destinationGov: 'حماة',
    distanceLabel: '~140 كم',
    estHours: '2.5 – 3 ساعات',
    truck5tRange: '130 – 160',
    truck5tAvgUsd: 145,
    truckLargeRange: '220 – 260',
    truckLargeAvgUsd: 240,
    costPerTonRange: '22 – 26',
    costPerTonAvgUsd: 24,
  },
  {
    routeId: 'CST-TO-DAM',
    destinationGov: 'دمشق وريفها',
    distanceLabel: '~330 كم',
    estHours: '5 – 6 ساعات',
    truck5tRange: '240 – 280',
    truck5tAvgUsd: 260,
    truckLargeRange: '380 – 450',
    truckLargeAvgUsd: 415,
    costPerTonRange: '38 – 45',
    costPerTonAvgUsd: 41.5,
  },
  {
    routeId: 'CST-TO-ALP',
    destinationGov: 'حلب',
    distanceLabel: '~280 كم',
    estHours: '4.5 – 5.5 ساعات',
    truck5tRange: '220 – 260',
    truck5tAvgUsd: 240,
    truckLargeRange: '350 – 420',
    truckLargeAvgUsd: 385,
    costPerTonRange: '35 – 42',
    costPerTonAvgUsd: 38.5,
  },
  {
    routeId: 'CST-TO-DRZ',
    destinationGov: 'دير الزور',
    distanceLabel: '~580 كم',
    estHours: '8 – 10 ساعات',
    truck5tRange: '420 – 480',
    truck5tAvgUsd: 450,
    truckLargeRange: '650 – 750',
    truckLargeAvgUsd: 700,
    costPerTonRange: '65 – 75',
    costPerTonAvgUsd: 70,
  },
  {
    routeId: 'CST-TO-HSK',
    destinationGov: 'الحسكة والقامشلي',
    distanceLabel: '~750 كم',
    estHours: '11 – 13 ساعة',
    truck5tRange: '550 – 650',
    truck5tAvgUsd: 600,
    truckLargeRange: '850 – 950',
    truckLargeAvgUsd: 900,
    costPerTonRange: '85 – 95',
    costPerTonAvgUsd: 90,
  },
];

function findColumnIndex(headers: string[], keywords: string[], fallbackIndex: number): number {
  const idx = headers.findIndex((h) => {
    const norm = normalizeArabicText(h);
    return keywords.some((kw) => norm.includes(normalizeArabicText(kw)));
  });
  return idx >= 0 ? idx : fallbackIndex;
}

export function parseShippingRatesCsv(csvText: string): ShippingRateRow[] {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) return [];

  const headerRow = matrix[0].map((c) => c.trim());
  const routeIdx = findColumnIndex(headerRow, ['route_id', 'رمز الخط', 'رمز'], 0);
  const destIdx = findColumnIndex(headerRow, ['destination_gov', 'محافظة الوصول', 'الوصول'], 1);
  const distIdx = findColumnIndex(headerRow, ['المسافة', 'distance'], 2);
  const hoursIdx = findColumnIndex(headerRow, ['est_hours', 'مدة الوصول', 'المدة'], 3);
  const truck5tIdx = findColumnIndex(headerRow, ['5 طن', '5t', 'متوسطة'], 4);
  const truckLargeIdx = findColumnIndex(headerRow, ['10-12', 'براد', 'كبيرة', 'large'], 5);
  const costTonIdx = findColumnIndex(headerRow, ['cost_per_ton', 'تكلفة الطن', 'الطن الواحد'], 6);

  const parsedRows: ShippingRateRow[] = [];

  for (let i = 1; i < matrix.length; i += 1) {
    const row = matrix[i];
    if (!row || row.every((c) => !c.trim())) continue;

    const destinationGov = (row[destIdx] || '').trim();
    if (!destinationGov) continue;

    const routeId = (row[routeIdx] || `ROUTE-${i}`).trim();
    const distanceLabel = (row[distIdx] || '—').trim();
    const estHours = (row[hoursIdx] || '—').trim();
    const truck5tRange = (row[truck5tIdx] || '').trim();
    const truckLargeRange = (row[truckLargeIdx] || '').trim();
    const costPerTonRange = (row[costTonIdx] || '').trim();

    const costPerTonAvgUsd = parseRangeAverage(costPerTonRange);
    if (costPerTonAvgUsd === null || costPerTonAvgUsd <= 0) continue;

    parsedRows.push({
      routeId,
      destinationGov,
      distanceLabel,
      estHours,
      truck5tRange: truck5tRange || '—',
      truck5tAvgUsd: parseRangeAverage(truck5tRange) ?? 0,
      truckLargeRange: truckLargeRange || '—',
      truckLargeAvgUsd: parseRangeAverage(truckLargeRange) ?? 0,
      costPerTonRange: costPerTonRange || String(costPerTonAvgUsd),
      costPerTonAvgUsd,
    });
  }

  return parsedRows;
}

const shippingCache = new Map<
  string,
  { rows: ShippingRateRow[]; fetchedAt: number }
>();
const CACHE_TTL_MS = 5 * 60 * 1000;

export async function fetchShippingRatesCsv(rawUrl?: string): Promise<{
  rows: ShippingRateRow[];
  source: 'live' | 'fallback';
}> {
  const normalizedUrl = normalizeGoogleSheetsCsvUrl(
    (rawUrl || '').trim() || DEFAULT_SHIPPING_RATES_CSV_URL
  );
  if (!normalizedUrl) {
    return { rows: FALLBACK_SHIPPING_RATES, source: 'fallback' };
  }

  const cached = shippingCache.get(normalizedUrl);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { rows: cached.rows, source: 'live' };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(normalizedUrl, { signal: controller.signal });
    if (!res.ok) {
      return { rows: FALLBACK_SHIPPING_RATES, source: 'fallback' };
    }
    const text = await res.text();
    const rows = parseShippingRatesCsv(text);
    if (rows.length === 0) {
      return { rows: FALLBACK_SHIPPING_RATES, source: 'fallback' };
    }
    shippingCache.set(normalizedUrl, { rows, fetchedAt: Date.now() });
    return { rows, source: 'live' };
  } catch {
    return { rows: FALLBACK_SHIPPING_RATES, source: 'fallback' };
  } finally {
    window.clearTimeout(timeout);
  }
}

export function matchDefaultShippingRouteId(
  rows: ShippingRateRow[],
  governorateId: string
): string {
  const lookup: Record<string, string> = {
    latakia: 'CST-TO-LAT',
    tartus: 'CST-TO-LAT',
    homs: 'CST-TO-HMS',
    hama: 'CST-TO-HAM',
    damascus: 'CST-TO-DAM',
    rif_dimashq: 'CST-TO-DAM',
    aleppo: 'CST-TO-ALP',
    deir_ez_zor: 'CST-TO-DRZ',
    hasakah: 'CST-TO-HSK',
  };
  const targetRouteId = lookup[governorateId];
  if (targetRouteId && rows.some((r) => r.routeId === targetRouteId)) {
    return targetRouteId;
  }
  const damascusRoute = rows.find((r) => r.routeId === 'CST-TO-DAM');
  return damascusRoute?.routeId || rows[0]?.routeId || '';
}
