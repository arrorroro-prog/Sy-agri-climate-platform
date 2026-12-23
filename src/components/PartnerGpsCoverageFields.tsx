import React, { useState } from 'react';
import { Compass, Loader2, LocateFixed, MapPin } from 'lucide-react';
import { CoverageScope, Language } from '../types';
import {
  COVERAGE_SCOPE_OPTIONS,
  captureCurrentGpsInSyria,
} from '../data/partnerCategories';

interface PartnerGpsCoverageFieldsProps {
  lang: Language;
  coverageScope: CoverageScope;
  onChangeCoverageScope: (scope: CoverageScope) => void;
  latInput: string;
  lngInput: string;
  onChangeLat: (val: string) => void;
  onChangeLng: (val: string) => void;
  tone?: 'light' | 'dark';
  compact?: boolean;
  idPrefix?: string;
}

export const PartnerGpsCoverageFields: React.FC<PartnerGpsCoverageFieldsProps> = ({
  lang,
  coverageScope,
  onChangeCoverageScope,
  latInput,
  lngInput,
  onChangeLat,
  onChangeLng,
  tone = 'light',
  compact = false,
  idPrefix = 'partner-geo',
}) => {
  const isAr = lang === 'ar';
  const isDark = tone === 'dark';
  const [capturing, setCapturing] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const handleCaptureGps = async () => {
    setCapturing(true);
    setGpsStatus(null);
    const result = await captureCurrentGpsInSyria(isAr);
    setCapturing(false);
    if (result.ok && typeof result.lat === 'number' && typeof result.lng === 'number') {
      onChangeLat(String(result.lat));
      onChangeLng(String(result.lng));
      setGpsStatus({
        type: 'ok',
        msg: isAr
          ? `تم التقاط موقعك بنجاح (${result.lat.toFixed(4)}°N, ${result.lng.toFixed(4)}°E).`
          : `Captured GPS location (${result.lat.toFixed(4)}°N, ${result.lng.toFixed(4)}°E).`,
      });
    } else if (result.error) {
      setGpsStatus({ type: 'err', msg: result.error });
    }
  };

  const labelCls = isDark
    ? 'block text-[10px] font-bold text-emerald-200 mb-1'
    : 'block text-xs font-bold text-[#052E1C] mb-1.5';
  const inputCls = isDark
    ? `w-full ${compact ? 'h-8 text-xs' : 'h-9 text-xs'} px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-white font-mono-tabular focus:outline-none focus:border-emerald-400`
    : `w-full ${compact ? 'h-9 text-xs' : 'h-10 text-sm'} px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-[#052E1C] font-mono-tabular focus:outline-none focus:border-emerald-600`;
  const selectCls = isDark
    ? `w-full ${compact ? 'h-8 text-xs' : 'h-9 text-xs'} px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-white font-semibold focus:outline-none focus:border-emerald-400`
    : `w-full ${compact ? 'h-9 text-xs' : 'h-10 text-sm'} px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-[#052E1C] font-semibold focus:outline-none focus:border-emerald-600`;
  const wrapCls = isDark
    ? 'rounded-xl bg-[#042316]/85 border border-white/10 p-3 space-y-2.5'
    : 'rounded-xl bg-[#FBF9F5] border border-[#052E1C]/12 p-3.5 space-y-3';

  return (
    <div className={wrapCls}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 ${
            isDark ? 'text-[11px] font-bold text-emerald-200' : 'text-xs font-extrabold text-[#052E1C]'
          }`}
        >
          <Compass className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`} />
          <span>
            {isAr
              ? 'نطاق التغطية الجغرافية وإحداثيات الموقع (GPS اختياري)'
              : 'Coverage Scope & GPS Coordinates (Optional)'}
          </span>
        </span>

        <button
          type="button"
          onClick={() => void handleCaptureGps()}
          disabled={capturing}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap ${
            isDark
              ? 'bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
          }`}
        >
          {capturing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <LocateFixed className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>
            {capturing
              ? isAr
                ? 'جاري الالتقاط...'
                : 'Locating...'
              : isAr
                ? 'التقاط موقعي الحالي (GPS)'
                : 'Capture My GPS'}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <label htmlFor={`${idPrefix}-coverage`} className={labelCls}>
            {isAr ? 'نطاق التغطية الجغرافية' : 'Geographic Coverage'}
          </label>
          <select
            id={`${idPrefix}-coverage`}
            value={coverageScope}
            onChange={(e) => onChangeCoverageScope(e.target.value as CoverageScope)}
            className={selectCls}
          >
            {COVERAGE_SCOPE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {isAr ? opt.labelAr : opt.labelEn}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={`${idPrefix}-lat`} className={labelCls}>
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3 h-3 opacity-70" />
              {isAr ? 'خط العرض (Latitude)' : 'Latitude'}
            </span>
          </label>
          <input
            id={`${idPrefix}-lat`}
            type="number"
            step="any"
            min="32"
            max="37.6"
            dir="ltr"
            value={latInput}
            onChange={(e) => onChangeLat(e.target.value)}
            placeholder={isAr ? 'اختياري (مثال: 35.5317)' : 'Optional (e.g. 35.5317)'}
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-lng`} className={labelCls}>
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3 h-3 opacity-70" />
              {isAr ? 'خط الطول (Longitude)' : 'Longitude'}
            </span>
          </label>
          <input
            id={`${idPrefix}-lng`}
            type="number"
            step="any"
            min="35.5"
            max="42.6"
            dir="ltr"
            value={lngInput}
            onChange={(e) => onChangeLng(e.target.value)}
            placeholder={isAr ? 'اختياري (مثال: 35.7918)' : 'Optional (e.g. 35.7918)'}
            className={inputCls}
          />
        </div>
      </div>

      {gpsStatus && (
        <p
          role="status"
          className={`text-[11px] font-semibold ${
            gpsStatus.type === 'ok'
              ? isDark
                ? 'text-emerald-300'
                : 'text-emerald-800'
              : isDark
                ? 'text-amber-300'
                : 'text-amber-800'
          }`}
        >
          {gpsStatus.msg}
        </p>
      )}
    </div>
  );
};
