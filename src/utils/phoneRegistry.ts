import { doc, getDoc, serverTimestamp } from 'firebase/firestore';
import {
  CoverageScope,
  EntityType,
  PhoneRegistryRecord,
} from '../types';
import { db, sanitizeText } from '../firebase';
import { SYRIA_GOVERNORATES } from '../data/syriaData';

const VALID_GOV_IDS = new Set(SYRIA_GOVERNORATES.map((g) => g.id));

const ARABIC_DIGIT_MAP: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

/**
 * Canonicalizes Syrian and international phone numbers to digits-only form
 * so "+963 944 123 456", "00963944123456", and "0944-123-456" match identically.
 */
export function normalizeSyrianPhone(raw: string): string {
  const ascii = String(raw || '').replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGIT_MAP[ch] ?? ch);
  let digits = ascii.replace(/\D/g, '');
  if (!digits) return '';

  if (digits.startsWith('00963')) {
    digits = '963' + digits.slice(5);
  } else if (digits.startsWith('9630')) {
    digits = '963' + digits.slice(4);
  } else if (digits.length === 10 && digits.startsWith('09')) {
    digits = '963' + digits.slice(1);
  } else if (digits.length === 9 && digits.startsWith('9')) {
    digits = '963' + digits;
  }

  return digits;
}

/**
 * Computes lowercase hex SHA-256 hash of a normalized phone number.
 * Returns null if the phone has fewer than 6 normalized digits.
 */
export async function computePhoneHash(raw: string): Promise<string | null> {
  const normalized = normalizeSyrianPhone(raw);
  if (normalized.length < 6) return null;

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(`elso-phone:${normalized}`);
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
    const bytes = new Uint8Array(hashBuffer);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  return null;
}

export function isValidPhoneHashString(value: string | null | undefined): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

/**
 * Exact-hash single-document lookup in /phoneRegistry/{phoneHash}.
 * Never lists or scans collections, preventing phone enumeration.
 */
export async function lookupPhoneRegistry(
  rawPhone: string
): Promise<PhoneRegistryRecord | null> {
  const hash = await computePhoneHash(rawPhone);
  if (!hash) return null;
  try {
    const snap = await getDoc(doc(db, 'phoneRegistry', hash));
    if (!snap.exists()) return null;
    return snap.data() as PhoneRegistryRecord;
  } catch {
    return null;
  }
}

export interface BuildPhoneRegistryInput {
  phoneHash: string;
  displayName: string;
  areaDunams: number;
  entityType: EntityType;
  governorateId: string;
  sourceType: 'registration' | 'join_request';
  sourceId: string;
}

export function buildPhoneRegistryPayload(input: BuildPhoneRegistryInput) {
  const safeGov = VALID_GOV_IDS.has(input.governorateId)
    ? input.governorateId
    : 'damascus';
  const safeArea = Number.isFinite(input.areaDunams)
    ? Math.max(0, Math.min(100000, input.areaDunams))
    : 0;
  const safeName = sanitizeText(input.displayName || 'شريك ELSO', 120);

  return {
    phoneHash: input.phoneHash,
    displayName: safeName.length >= 2 ? safeName : 'شريك ELSO',
    areaDunams: safeArea,
    entityType: input.entityType,
    governorateId: safeGov,
    sourceType: input.sourceType,
    sourceId: sanitizeText(input.sourceId, 128),
    updatedAt: serverTimestamp(),
  };
}

export interface BuildProfileUpdateRequestInput {
  phoneHash: string;
  fullName: string;
  phone: string;
  governorateId: string;
  requestedRole: EntityType;
  areaDunams: number;
  localityAddress?: string;
  cropOrSpecialty?: string;
  coverageScope?: CoverageScope;
  lat?: number;
  lng?: number;
}

export function buildProfileUpdateRequestPayload(
  input: BuildProfileUpdateRequestInput
): Record<string, unknown> {
  const safeGov = VALID_GOV_IDS.has(input.governorateId)
    ? input.governorateId
    : 'damascus';
  const safeArea = Number.isFinite(input.areaDunams)
    ? Math.max(0, Math.min(100000, input.areaDunams))
    : 0;
  const payload: Record<string, unknown> = {
    phoneHash: input.phoneHash,
    fullName: sanitizeText(input.fullName, 120),
    phone: sanitizeText(input.phone, 32),
    governorateId: safeGov,
    requestedRole: input.requestedRole,
    areaDunams: safeArea,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.localityAddress && input.localityAddress.trim().length >= 2) {
    payload.localityAddress = sanitizeText(input.localityAddress, 200);
  }
  if (input.cropOrSpecialty && input.cropOrSpecialty.trim().length >= 2) {
    payload.cropOrSpecialty = sanitizeText(input.cropOrSpecialty, 80);
  }
  if (input.coverageScope) {
    payload.coverageScope = input.coverageScope;
  }
  if (
    typeof input.lat === 'number' &&
    Number.isFinite(input.lat) &&
    input.lat >= 32 &&
    input.lat <= 37.6 &&
    typeof input.lng === 'number' &&
    Number.isFinite(input.lng) &&
    input.lng >= 35.5 &&
    input.lng <= 42.6
  ) {
    payload.lat = input.lat;
    payload.lng = input.lng;
  }

  return payload;
}

export function formatAreaDunams(val: number | undefined | null): string {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : 0;
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
}
