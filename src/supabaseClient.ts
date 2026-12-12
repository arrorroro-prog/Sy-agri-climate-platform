import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://yirtvycfbziqmhzjdoso.supabase.co';
const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_WKdLUBmCFXIHXc_7YwqYOg_QoIRBQND';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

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

export async function upsertClimateForecasts(rows: ClimateForecastUpsertRow[]) {
  return supabase.from('climate_forecasts').upsert(rows, {
    onConflict: 'governorate,issued_at,target_date,source',
  });
}
