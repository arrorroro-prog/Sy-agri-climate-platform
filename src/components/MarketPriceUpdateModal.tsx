import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Loader2,
  Lock,
  Save,
  ShieldAlert,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Language } from '../types';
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
  onClose: () => void;
  onSaved: (
    entry: MarketPriceHistoryEntry,
    meta: { sheetSynced: boolean; csvRow: string }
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

const MODAL_CROPS = EXCHANGE_CROPS.filter((c) => c.id !== 'other');

export const MarketPriceUpdateModal: React.FC<MarketPriceUpdateModalProps> = ({
  isOpen,
  lang,
  isSuperAdmin,
  defaultGovId,
  defaultCropId,
  defaultPrice,
  onClose,
  onSaved,
}) => {
  const isAr = lang === 'ar';
  const resolvedDefaultGov =
    defaultGovId && defaultGovId !== 'all' ? defaultGovId : 'latakia';

  const [govId, setGovId] = useState(resolvedDefaultGov);
  const [cropId, setCropId] = useState(defaultCropId || 'citrus');
  const [regionName, setRegionName] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [minInput, setMinInput] = useState('');
  const [maxInput, setMaxInput] = useState('');
  const [qualityNotes, setQualityNotes] = useState('');
  const [priceDate, setPriceDate] = useState(getTodayIsoDate2026());
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resultInfo, setResultInfo] = useState<{
    sheetSynced: boolean;
    csvRow: string;
    message: string;
  } | null>(null);
  const [copiedCsv, setCopiedCsv] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setGovId(defaultGovId && defaultGovId !== 'all' ? defaultGovId : 'latakia');
    setCropId(defaultCropId || 'citrus');
    setPriceInput(defaultPrice && defaultPrice > 0 ? String(Math.round(defaultPrice)) : '');
    setMinInput('');
    setMaxInput('');
    setRegionName('');
    setQualityNotes('');
    setPriceDate(getTodayIsoDate2026());
    setErrorMsg('');
    setResultInfo(null);
    setCopiedCsv(false);
  }, [isOpen, defaultGovId, defaultCropId, defaultPrice]);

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

  const govMeta = getGovernorateById(govId);
  const cropMeta = getExchangeCropMeta(cropId);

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

    const priceDocId = buildReferencePriceDocId(govId, cropId, cleanRegion);
    setSaving(true);

    try {
      // 1) Write live official benchmark price to Firestore referencePrices
      await setDoc(doc(db, 'referencePrices', priceDocId), {
        governorateId: govId,
        crop: cropId,
        officialPriceSypKg: Math.round(numPrice),
        priceDate: cleanDate,
        regionName: cleanRegion,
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
        id: `${priceDocId}-${cleanDate}`,
        governorateId: govId,
        cropId,
        cropLabelAr: cropMeta.ar,
        priceMin: Math.round(safeMin),
        priceMax: Math.round(safeMax),
        priceAvg: Math.round(numPrice),
        regionName: cleanRegion || undefined,
        qualityNotes: cleanNotes || undefined,
        updatedDate: cleanDate,
        source: 'admin',
      };

      onSaved(historyEntry, { sheetSynced, csvRow });

      setResultInfo({
        sheetSynced,
        csvRow,
        message: sheetSynced
          ? isAr
            ? `تم تحديث السعر في المنصة (${Math.round(numPrice).toLocaleString('en-US')} ل.س/كغ) وإرسال السجل الجديد تلقائياً إلى Google Sheets.`
            : `Updated live price (${Math.round(numPrice).toLocaleString('en-US')} SYP/kg) and appended the new row to Google Sheets.`
          : isAr
            ? `تم حفظ السعر فوراً في المنصة والجدول وبطاقة الإذاعة والرسم البياني (${Math.round(numPrice).toLocaleString('en-US')} ل.س/كغ). لتمكين الإرسال الآلي إلى Google Sheets أضف GOOGLE_SHEETS_WEBHOOK_URL في إعدادات الخادم، أو انسخ السجل أدناه.`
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
                    onChange={(e) => setGovId(e.target.value)}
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
                    {isAr ? 'المحصول' : 'Crop'}
                  </label>
                  <select
                    value={cropId}
                    onChange={(e) => setCropId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] text-xs font-bold text-[#052E1C]"
                  >
                    {MODAL_CROPS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {isAr ? c.ar : c.en}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'السعر الإرشادي (ل.س جديدة / كغ) *' : 'Guide Price (New SYP/kg) *'}
                  </label>
                  <input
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
                    placeholder={isAr ? 'البصة / أبو صرة' : 'Al-Bassa'}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#052E1C]/15 bg-[#FBF9F5] text-xs text-[#052E1C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#052E1C]/80 mb-1">
                  {isAr ? 'ملاحظات الجودة والطن (اختياري)' : 'Quality & Ton Notes (Optional)'}
                </label>
                <input
                  type="text"
                  value={qualityNotes}
                  onChange={(e) => setQualityNotes(e.target.value)}
                  placeholder={isAr ? 'نخب أول أكسترا شامل الفرز والتشميع' : 'Grade 1 incl. sorting & waxing'}
                  className="w-full h-9 px-3 rounded-lg border border-[#052E1C]/15 bg-[#FBF9F5] text-xs text-[#052E1C]"
                />
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-800">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#052E1C]/10">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-[#052E1C]/20 text-xs font-bold text-[#052E1C] hover:bg-[#F3EFE6] cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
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
