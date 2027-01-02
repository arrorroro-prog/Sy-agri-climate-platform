import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  DealTicketStatus,
  FinancialCategory,
  FinancialRecord,
  FinancialRecordType,
  MarketListingRecord,
  MarketOfferStatus,
} from './types';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

export const ELSO_DOCUMENTS_BUCKET = 'elso-documents';
export const ACCREDITATION_REQUESTS_TABLE = 'accreditation_requests';
export const FINANCIAL_ENTRIES_TABLE = 'financial_entries';
export const MARKET_PRICES_HISTORY_TABLE = 'market_prices_history';
export const MARKET_LISTINGS_TABLE = 'market_listings';

export const SUPABASE_NOT_CONFIGURED_ERROR = {
  code: 'SUPABASE_NOT_CONFIGURED',
  message:
    'Supabase environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are not configured.',
};

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(SUPABASE_NOT_CONFIGURED_ERROR.message);
  }
  return supabase;
}

export interface ClimateForecastUpsertRow {
  governorate: string;
  issued_at: string;
  target_date: string;
  source: 'open-meteo-archive' | 'open-meteo-forecast';
  temp_max: number;
  temp_min: number;
  precip_sum: number;
  shortwave_radiation_sum: number;
  et0_fao_evapotranspiration: number;
}

export function extractSupabaseError(err: unknown): { code: string; message: string } {
  if (err && typeof err === 'object') {
    const e = err as {
      code?: unknown;
      message?: unknown;
      details?: unknown;
      hint?: unknown;
    };
    const code =
      typeof e.code === 'string' && e.code.trim() ? e.code : 'UNKNOWN';
    const baseMsg =
      typeof e.message === 'string' && e.message.trim()
        ? e.message
        : String(err);
    const extra = [e.details, e.hint]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .join(' · ');
    return {
      code,
      message: extra ? `${baseMsg} (${extra})` : baseMsg,
    };
  }
  return { code: 'UNKNOWN', message: String(err) };
}

export function isSupabaseConfigError(err: unknown): boolean {
  const parsed = extractSupabaseError(err);
  return (
    parsed.code === 'SUPABASE_NOT_CONFIGURED' ||
    parsed.message.includes('VITE_SUPABASE_URL') ||
    parsed.message.includes('VITE_SUPABASE_ANON_KEY')
  );
}

export function isSafeDocumentUrl(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function upsertClimateForecasts(rows: ClimateForecastUpsertRow[]) {
  if (!supabase) {
    return { data: null, error: SUPABASE_NOT_CONFIGURED_ERROR };
  }
  return supabase.from('climate_forecasts').upsert(rows, {
    onConflict: 'governorate,issued_at,target_date,source',
  });
}

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export function dataUrlToBlob(dataUrl: string): { blob: Blob; mime: string; ext: string } {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
    dataUrl.trim()
  );
  if (!match) {
    throw new Error('INVALID_IMAGE_DATA');
  }
  const mime = match[1];
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    throw new Error('INVALID_IMAGE_MIME');
  }
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  if (bytes.byteLength < 16 || bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error('INVALID_IMAGE_SIZE');
  }
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  return { blob: new Blob([bytes], { type: mime }), mime, ext };
}

function sanitizeStoragePath(rawPath: string): string {
  const cleaned = rawPath
    .split('/')
    .map((segment) => segment.replace(/[^a-zA-Z0-9._-]/g, '_'))
    .filter((segment) => segment && segment !== '.' && segment !== '..')
    .join('/');
  if (!cleaned) {
    throw new Error('INVALID_STORAGE_PATH');
  }
  return cleaned;
}

export async function uploadElsoDocument(
  blob: Blob,
  storagePath: string,
  contentType: string
): Promise<{ path: string; publicUrl: string }> {
  const client = requireSupabase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(contentType)) {
    throw new Error('INVALID_IMAGE_MIME');
  }
  const safePath = sanitizeStoragePath(storagePath);
  const { error } = await client.storage
    .from(ELSO_DOCUMENTS_BUCKET)
    .upload(safePath, blob, {
      contentType,
      cacheControl: '3600',
      upsert: false,
    });
  if (error) {
    throw error;
  }
  const { data } = client.storage.from(ELSO_DOCUMENTS_BUCKET).getPublicUrl(safePath);
  return {
    path: safePath,
    publicUrl: isSafeDocumentUrl(data?.publicUrl) ? data.publicUrl : '',
  };
}

export async function getElsoDocumentPreviewUrl(
  storagePath: string | null | undefined,
  fallbackUrl?: string | null
): Promise<string> {
  const client = requireSupabase();
  if (storagePath && typeof storagePath === 'string' && storagePath.trim()) {
    const safePath = sanitizeStoragePath(storagePath);
    const { data, error } = await client.storage
      .from(ELSO_DOCUMENTS_BUCKET)
      .createSignedUrl(safePath, 300);
    if (!error && data?.signedUrl && isSafeDocumentUrl(data.signedUrl)) {
      return data.signedUrl;
    }
  }
  if (fallbackUrl && isSafeDocumentUrl(fallbackUrl)) {
    return fallbackUrl.trim();
  }
  throw new Error('FILE_NOT_AVAILABLE');
}

export interface AccreditationRequestRow {
  id: string;
  reference_code: string;
  applicant_name: string;
  phone_whatsapp: string;
  email: string;
  accreditation_type:
    | 'climate_analyst'
    | 'agronomy_specialist'
    | 'solar_specialist'
    | 'studies_partner';
  credential_number: string;
  payment_method:
    | 'syriatel_cash'
    | 'mtn_cash'
    | 'sham_cash'
    | 'al_qadmous'
    | 'al_fouad'
    | 'al_haram'
    | 'latakia_cash';
  transfer_reference: string;
  fee_usd: number;
  credential_storage_path: string;
  credential_url: string;
  receipt_storage_path: string;
  receipt_url: string;
  status: 'pending_review' | 'approved' | 'rejected';
  reviewer_note: string;
  posted_to_ledger: boolean;
  created_at: string;
  updated_at: string;
}

export type SupabaseFinancialCategory =
  | 'pharmacy_subscription'
  | 'merchant_subscription'
  | 'solar_commission'
  | 'irrigation_commission'
  | 'accreditation_fee'
  | 'operating_expense'
  | 'marketer_allowance'
  | 'marketing_expense'
  | 'hosting_expense'
  | 'other_income'
  | 'other_expense';

export interface FinancialEntryRow {
  id: string;
  record_type: FinancialRecordType;
  category: SupabaseFinancialCategory;
  title: string;
  amount: number;
  currency: 'USD' | 'SYP' | 'USD+SYP';
  amount_usd: number;
  amount_syp: number;
  month_key: string;
  record_date: string;
  notes: string;
  created_by_category: 'admin' | 'studies_partner';
  created_at: string;
}

export interface CreateFinancialEntryInput {
  recordType: FinancialRecordType;
  category: SupabaseFinancialCategory;
  title: string;
  amountUsd: number;
  amountSyp: number;
  recordDate: string;
  notes?: string;
  createdByCategory?: 'admin' | 'studies_partner';
}

const VALID_UI_CATEGORIES = new Set<FinancialCategory>([
  'pharmacy_subscription',
  'merchant_subscription',
  'solar_commission',
  'irrigation_commission',
  'other_income',
  'operating_expense',
  'marketer_allowance',
  'marketing_expense',
  'hosting_expense',
]);

export function mapFinancialEntryToRecord(row: FinancialEntryRow): FinancialRecord {
  const uiCategory: FinancialCategory = VALID_UI_CATEGORIES.has(
    row.category as FinancialCategory
  )
    ? (row.category as FinancialCategory)
    : row.record_type === 'income'
      ? 'other_income'
      : 'operating_expense';

  const amountUsd =
    Number(row.amount_usd) > 0
      ? Number(row.amount_usd)
      : row.currency === 'USD'
        ? Number(row.amount) || 0
        : 0;
  const amountSyp =
    Number(row.amount_syp) > 0
      ? Number(row.amount_syp)
      : row.currency === 'SYP'
        ? Number(row.amount) || 0
        : 0;
  const safeDate =
    typeof row.record_date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(row.record_date)
      ? row.record_date.slice(0, 10)
      : new Date().toISOString().slice(0, 10);
  const monthKey =
    typeof row.month_key === 'string' && /^\d{4}-\d{2}$/.test(row.month_key)
      ? row.month_key
      : safeDate.slice(0, 7);

  return {
    id: row.id,
    recordType: row.record_type,
    category: uiCategory,
    title: row.title,
    amountUsd: Math.round(amountUsd * 100) / 100,
    amountSyp: Math.round(amountSyp),
    monthKey,
    recordDate: safeDate,
    currencyNote: row.currency,
    notes: row.notes || '',
  };
}

export async function fetchFinancialEntries(): Promise<FinancialEntryRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(FINANCIAL_ENTRIES_TABLE)
    .select('*')
    .order('record_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) {
    throw error;
  }
  return (data as FinancialEntryRow[]) || [];
}

export async function createFinancialEntry(
  input: CreateFinancialEntryInput
): Promise<FinancialEntryRow> {
  const client = requireSupabase();
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(input.recordDate)
    ? input.recordDate
    : new Date().toISOString().slice(0, 10);
  const safeUsd = Math.max(0, Math.round((Number(input.amountUsd) || 0) * 100) / 100);
  const safeSyp = Math.max(0, Math.round(Number(input.amountSyp) || 0));
  const currency: 'USD' | 'SYP' | 'USD+SYP' =
    safeUsd > 0 && safeSyp > 0 ? 'USD+SYP' : safeUsd > 0 ? 'USD' : 'SYP';
  const primaryAmount = safeUsd > 0 ? safeUsd : safeSyp;

  const payload = {
    record_type: input.recordType,
    category: input.category,
    title: input.title.trim().slice(0, 160),
    amount: primaryAmount,
    currency,
    amount_usd: safeUsd,
    amount_syp: safeSyp,
    month_key: safeDate.slice(0, 7),
    record_date: safeDate,
    notes: (input.notes || '').trim().slice(0, 400),
    created_by_category: input.createdByCategory || 'admin',
  };

  const { data, error } = await client
    .from(FINANCIAL_ENTRIES_TABLE)
    .insert(payload)
    .select('*')
    .single();
  if (error) {
    throw error;
  }
  return data as FinancialEntryRow;
}

export async function deleteFinancialEntry(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from(FINANCIAL_ENTRIES_TABLE)
    .delete()
    .eq('id', id);
  if (error) {
    throw error;
  }
}

export interface MarketPriceHistoryRow {
  id?: string | number;
  governorate: string;
  crop_category: string;
  crop_variety: string;
  grading_tier: string;
  price_syp: number;
  price_min?: number | null;
  price_max?: number | null;
  recorded_date: string;
  created_at?: string;
}

export interface CreateMarketPriceHistoryInput {
  governorate: string;
  crop_category: string;
  crop_variety: string;
  grading_tier: string;
  price_syp: number;
  price_min?: number | null;
  price_max?: number | null;
  recorded_date: string;
}

export async function fetchMarketPricesHistory(limitCount = 300): Promise<MarketPriceHistoryRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(MARKET_PRICES_HISTORY_TABLE)
    .select('*')
    .order('recorded_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limitCount);
  if (error) {
    throw error;
  }
  return (data as MarketPriceHistoryRow[]) || [];
}

export async function insertMarketPriceHistory(
  input: CreateMarketPriceHistoryInput
): Promise<MarketPriceHistoryRow> {
  const client = requireSupabase();
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(input.recorded_date)
    ? input.recorded_date
    : new Date().toISOString().slice(0, 10);
  const safePrice = Math.round(Number(input.price_syp));
  if (!Number.isFinite(safePrice) || safePrice <= 0) {
    throw new Error('INVALID_PRICE_SYP');
  }

  const rawMin =
    input.price_min !== undefined && input.price_min !== null
      ? Math.round(Number(input.price_min))
      : null;
  const rawMax =
    input.price_max !== undefined && input.price_max !== null
      ? Math.round(Number(input.price_max))
      : null;
  const validMin = rawMin !== null && Number.isFinite(rawMin) && rawMin > 0 ? rawMin : null;
  const validMax = rawMax !== null && Number.isFinite(rawMax) && rawMax > 0 ? rawMax : null;
  const safeMin =
    validMin !== null && validMax !== null ? Math.min(validMin, validMax) : validMin;
  const safeMax =
    validMin !== null && validMax !== null ? Math.max(validMin, validMax) : validMax;

  const payload: CreateMarketPriceHistoryInput = {
    governorate: input.governorate.trim().slice(0, 80),
    crop_category: input.crop_category.trim().slice(0, 140),
    crop_variety: input.crop_variety.trim().slice(0, 140),
    grading_tier: input.grading_tier.trim().slice(0, 220),
    price_syp: safePrice,
    price_min: safeMin,
    price_max: safeMax,
    recorded_date: safeDate,
  };

  const { data, error } = await client
    .from(MARKET_PRICES_HISTORY_TABLE)
    .insert(payload)
    .select('*')
    .single();
  if (error) {
    throw error;
  }
  return data as MarketPriceHistoryRow;
}

export interface MarketListingRow {
  id: string;
  owner_uid?: string | null;
  seller_name?: string | null;
  listing_type?: string | null;
  crop?: string | null;
  quantity_tons?: number | string | null;
  quantity_label?: string | null;
  price_per_ton?: string | null;
  price_per_kg_syp?: number | string | null;
  quality_grade?: string | null;
  whatsapp_phone?: string | null;
  image_data_url?: string | null;
  is_featured?: boolean | null;
  is_merchant_verified?: boolean | null;
  is_admin_verified_deal?: boolean | null;
  deal_code?: string | null;
  deal_status?: string | null;
  offer_status?: string | null;
  status?: string | null;
  is_approved?: boolean | null;
  payment_method?: string | null;
  delivery_option?: string | null;
  governorate_id?: string | null;
  region_name?: string | null;
  harvest_window?: string | null;
  notes_ar?: string | null;
  notes_en?: string | null;
  mission_id?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface CreateMarketListingInput {
  ownerUid: string;
  sellerName: string;
  listingType: 'supply_harvest' | 'factory_demand';
  crop: string;
  quantityTons: number;
  quantityLabel?: string;
  pricePerTon: string;
  pricePerKgSyp?: number;
  qualityGrade?: 'grade_1' | 'grade_2';
  whatsappPhone?: string;
  imageDataUrl?: string;
  isFeatured?: boolean;
  isMerchantVerified?: boolean;
  isAdminVerifiedDeal?: boolean;
  dealCode?: string;
  dealStatus?: DealTicketStatus;
  offerStatus?: MarketOfferStatus;
  isApproved: boolean;
  paymentMethod?: string;
  deliveryOption?: string;
  governorateId: string;
  regionName?: string;
  harvestWindow?: string;
  notesAr?: string;
  notesEn?: string;
  missionId?: string;
}

export interface UpdateMarketListingInput {
  pricePerKgSyp?: number;
  pricePerTon?: string;
  quantityTons?: number;
  quantityLabel?: string;
  governorateId?: string;
  offerStatus?: MarketOfferStatus;
  dealStatus?: DealTicketStatus;
  isApproved?: boolean;
  isFeatured?: boolean;
  isMerchantVerified?: boolean;
  qualityGrade?: 'grade_1' | 'grade_2';
  notesAr?: string;
  notesEn?: string;
}

function normalizeOfferStatus(raw: string | null | undefined, dealStatusRaw?: string | null): MarketOfferStatus {
  const s = (raw || '').trim().toLowerCase();
  if (s === 'available' || s === 'negotiating' || s === 'closed') return s;
  const ds = (dealStatusRaw || '').trim().toLowerCase();
  if (ds === 'closed') return 'closed';
  if (ds === 'in_progress' || ds === 'negotiating') return 'negotiating';
  return 'available';
}

function offerStatusToDealStatus(offerStatus: MarketOfferStatus): DealTicketStatus {
  if (offerStatus === 'closed') return 'closed';
  if (offerStatus === 'negotiating') return 'in_progress';
  return 'active';
}

export function mapMarketListingRowToRecord(row: MarketListingRow): MarketListingRecord {
  const rawType = (row.listing_type || '').trim();
  const listingType: 'supply_harvest' | 'factory_demand' =
    rawType === 'factory_demand' ? 'factory_demand' : 'supply_harvest';
  const rawStatus = (row.status || '').trim().toLowerCase();
  const isApproved =
    typeof row.is_approved === 'boolean'
      ? row.is_approved
      : rawStatus === 'approved' || rawStatus === 'available' || rawStatus === 'negotiating' || rawStatus === 'closed';
  const offerStatus = normalizeOfferStatus(row.offer_status || row.status, row.deal_status);
  const approvalStatus: 'pending' | 'approved' | 'rejected' =
    rawStatus === 'rejected'
      ? 'rejected'
      : isApproved
        ? 'approved'
        : 'pending';
  const quantityTonsNum = Number(row.quantity_tons);
  const priceKgNum = Number(row.price_per_kg_syp);
  const safeQualityGrade: 'grade_1' | 'grade_2' =
    row.quality_grade === 'grade_2' ? 'grade_2' : 'grade_1';

  return {
    id: String(row.id),
    ownerUid: String(row.owner_uid || ''),
    sellerName: String(row.seller_name || ''),
    listingType,
    crop: String(row.crop || ''),
    quantityTons: Number.isFinite(quantityTonsNum) && quantityTonsNum > 0 ? quantityTonsNum : 1,
    quantityLabel: row.quantity_label ? String(row.quantity_label) : undefined,
    pricePerTon: String(row.price_per_ton || ''),
    pricePerKgSyp: Number.isFinite(priceKgNum) && priceKgNum > 0 ? priceKgNum : 0,
    qualityGrade: safeQualityGrade,
    whatsappPhone: row.whatsapp_phone ? String(row.whatsapp_phone) : '',
    imageDataUrl: row.image_data_url ? String(row.image_data_url) : '',
    isFeatured: Boolean(row.is_featured),
    isMerchantVerified: Boolean(row.is_merchant_verified),
    isAdminVerifiedDeal: Boolean(row.is_admin_verified_deal),
    dealCode: row.deal_code ? String(row.deal_code) : undefined,
    dealStatus: offerStatusToDealStatus(offerStatus),
    offerStatus,
    isApproved,
    status: approvalStatus,
    paymentMethod: row.payment_method ? String(row.payment_method) : undefined,
    deliveryOption: row.delivery_option ? String(row.delivery_option) : undefined,
    governorateId: String(row.governorate_id || 'damascus'),
    regionName: row.region_name ? String(row.region_name) : '',
    harvestWindow: String(row.harvest_window || ''),
    notesAr: String(row.notes_ar || ''),
    notesEn: String(row.notes_en || ''),
    missionId: row.mission_id ? String(row.mission_id) : undefined,
    createdAt: row.created_at || undefined,
    updatedAt: row.updated_at || undefined,
  };
}

export async function fetchMarketListings(options?: {
  onlyApproved?: boolean;
  ownerUid?: string;
  limitCount?: number;
}): Promise<MarketListingRecord[]> {
  const client = requireSupabase();
  let q = client
    .from(MARKET_LISTINGS_TABLE)
    .select('*')
    .order('created_at', { ascending: false })
    .limit(options?.limitCount ?? 200);

  if (options?.onlyApproved) {
    q = q.eq('is_approved', true);
  }
  if (options?.ownerUid) {
    q = q.eq('owner_uid', options.ownerUid);
  }

  const { data, error } = await q;
  if (error) {
    throw error;
  }
  return ((data as MarketListingRow[]) || []).map(mapMarketListingRowToRecord);
}

export async function createMarketListing(
  input: CreateMarketListingInput
): Promise<MarketListingRecord> {
  const client = requireSupabase();
  const safeOfferStatus: MarketOfferStatus = input.offerStatus || 'available';
  const payload = {
    owner_uid: input.ownerUid,
    seller_name: input.sellerName.trim().slice(0, 120),
    listing_type: input.listingType,
    crop: input.crop.trim().slice(0, 120),
    quantity_tons: Math.max(0.01, Number(input.quantityTons) || 1),
    quantity_label: (input.quantityLabel || `${input.quantityTons} طن`).trim().slice(0, 80),
    price_per_ton: input.pricePerTon.trim().slice(0, 80),
    price_per_kg_syp: Math.max(0, Math.round(Number(input.pricePerKgSyp) || 0)),
    quality_grade: input.qualityGrade || 'grade_1',
    whatsapp_phone: (input.whatsappPhone || '').trim().slice(0, 40),
    image_data_url: input.imageDataUrl || '',
    is_featured: Boolean(input.isFeatured),
    is_merchant_verified: Boolean(input.isMerchantVerified),
    is_admin_verified_deal: Boolean(input.isAdminVerifiedDeal),
    deal_code: input.dealCode || null,
    deal_status: input.dealStatus || offerStatusToDealStatus(safeOfferStatus),
    status: safeOfferStatus,
    is_approved: Boolean(input.isApproved),
    payment_method: (input.paymentMethod || '').trim().slice(0, 120),
    delivery_option: (input.deliveryOption || '').trim().slice(0, 120),
    governorate_id: input.governorateId.trim().slice(0, 40),
    region_name: (input.regionName || '').trim().slice(0, 80),
    harvest_window: (input.harvestWindow || '').trim().slice(0, 80),
    notes_ar: (input.notesAr || '').trim().slice(0, 400),
    notes_en: (input.notesEn || '').trim().slice(0, 400),
    mission_id: input.missionId || null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await client
    .from(MARKET_LISTINGS_TABLE)
    .insert(payload)
    .select('*')
    .single();
  if (error) {
    throw error;
  }
  return mapMarketListingRowToRecord(data as MarketListingRow);
}

export async function updateMarketListing(
  id: string,
  input: UpdateMarketListingInput
): Promise<MarketListingRecord> {
  const client = requireSupabase();
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.pricePerKgSyp !== undefined) {
    const safePrice = Math.max(0, Math.round(Number(input.pricePerKgSyp) || 0));
    payload.price_per_kg_syp = safePrice;
    if (input.pricePerTon === undefined && safePrice > 0) {
      payload.price_per_ton = `${safePrice.toLocaleString('en-US')} ل.س/كغ`;
    }
  }
  if (input.pricePerTon !== undefined) {
    payload.price_per_ton = input.pricePerTon.trim().slice(0, 80);
  }
  if (input.quantityTons !== undefined) {
    const safeQty = Math.max(0.01, Number(input.quantityTons) || 1);
    payload.quantity_tons = safeQty;
    if (input.quantityLabel === undefined) {
      payload.quantity_label = `${safeQty} طن`;
    }
  }
  if (input.quantityLabel !== undefined) {
    payload.quantity_label = input.quantityLabel.trim().slice(0, 80);
  }
  if (input.governorateId !== undefined) {
    payload.governorate_id = input.governorateId.trim().slice(0, 40);
  }
  if (input.offerStatus !== undefined) {
    payload.status = input.offerStatus;
    payload.deal_status = input.dealStatus || offerStatusToDealStatus(input.offerStatus);
  } else if (input.dealStatus !== undefined) {
    payload.deal_status = input.dealStatus;
  }
  if (input.isApproved !== undefined) {
    payload.is_approved = Boolean(input.isApproved);
  }
  if (input.isFeatured !== undefined) {
    payload.is_featured = Boolean(input.isFeatured);
  }
  if (input.isMerchantVerified !== undefined) {
    payload.is_merchant_verified = Boolean(input.isMerchantVerified);
  }
  if (input.qualityGrade !== undefined) {
    payload.quality_grade = input.qualityGrade;
  }
  if (input.notesAr !== undefined) {
    payload.notes_ar = input.notesAr.trim().slice(0, 400);
  }
  if (input.notesEn !== undefined) {
    payload.notes_en = input.notesEn.trim().slice(0, 400);
  }

  const { data, error } = await client
    .from(MARKET_LISTINGS_TABLE)
    .update(payload)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    throw error;
  }
  return mapMarketListingRowToRecord(data as MarketListingRow);
}

export async function deleteMarketListing(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from(MARKET_LISTINGS_TABLE)
    .delete()
    .eq('id', id);
  if (error) {
    throw error;
  }
}
