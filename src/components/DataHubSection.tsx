import React, { useState } from 'react';
import {
  BarChart3,
  Download,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  Terminal,
} from 'lucide-react';
import { DataHubConfigRecord, Language, MapMarkerRecord } from '../types';
import { SYRIA_GOVERNORATES } from '../data/syriaData';

interface DataHubSectionProps {
  lang: Language;
  config: DataHubConfigRecord;
  markers: MapMarkerRecord[];
}

function isSafeEmbedUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host.includes('lookerstudio.google.com') ||
      host.includes('datastudio.google.com') ||
      host.includes('tableau.com') ||
      host.includes('colab.research.google.com') ||
      host.includes('docs.google.com')
    );
  } catch {
    return false;
  }
}

export const DataHubSection: React.FC<DataHubSectionProps> = ({
  lang,
  config,
  markers,
}) => {
  const isAr = lang === 'ar';
  const [activeEmbed, setActiveEmbed] = useState<'looker' | 'tableau' | 'matrix'>('matrix');
  const [sheetUrlInput, setSheetUrlInput] = useState(config.googleSheetsCsvUrl || '');
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');

  const activeUrl =
    activeEmbed === 'looker'
      ? config.lookerStudioUrl
      : activeEmbed === 'tableau'
        ? config.tableauUrl
        : '';

  const canRenderIframe = activeEmbed !== 'matrix' && isSafeEmbedUrl(activeUrl);

  const handleSyncSheets = async () => {
    const targetUrl = (sheetUrlInput || config.googleSheetsCsvUrl || '').trim();
    if (!targetUrl) {
      setSyncError(
        isAr
          ? 'يرجى إدخال رابط CSV منشور من Google Sheets.'
          : 'Please enter a published Google Sheets CSV URL.'
      );
      return;
    }
    setSyncError('');
    setSyncing(true);
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol !== 'https:') {
        throw new Error('HTTPS required');
      }
      const res = await fetch(targetUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const rows = text
        .split(/\r?\n/)
        .filter((line) => line.trim().length > 0)
        .slice(0, 15)
        .map((line) => line.split(',').map((cell) => cell.replace(/^"|"$/g, '').trim()));
      setSheetRows(rows);
    } catch {
      setSyncError(
        isAr
          ? 'تعذر الجلب المباشر (تأكد أن رابط Google Sheets منشور بصيغة CSV عامة مع تفعيل CORS).'
          : 'Could not fetch sheet directly. Ensure the Google Sheet is published as public CSV.'
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleExportGovernorateCsv = () => {
    const headers = [
      'governorate_id',
      'name_ar',
      'name_en',
      'lat',
      'lng',
      'base_solar_kwh_m2',
      'base_rain_mm',
      'base_humidity_pct',
      'crops',
      'approved_pins',
    ];
    const rows = SYRIA_GOVERNORATES.map((g) => {
      const pinCount = markers.filter((m) => m.governorateId === g.id).length;
      return [
        g.id,
        g.nameAr,
        g.nameEn,
        g.lat,
        g.lng,
        g.baseSolarKwh,
        g.baseRainMm,
        g.baseHumidity,
        g.crops.join('|'),
        pinCount,
      ].join(',');
    });
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'syria_agriclimate_14_governorates.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section id="datahub-section" className="py-10 lg:py-14 bg-[#F3EFE6]/60 border-t border-[#052E1C]/10">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Heading */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-bold text-emerald-700 mb-1">
              {isAr
                ? 'مركز البيانات والتكامل التحليلي'
                : 'Analytics Data Hub & External Pipeline Integration'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#052E1C] text-balance">
              {isAr
                ? 'لوحات Tableau و Looker Studio وتكامل Colab و Google Sheets'
                : 'Tableau, Google Looker Studio & Colab / Google Sheets Sync'}
            </h2>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleExportGovernorateCsv}
              className="px-4 py-2 rounded-lg bg-white border border-[#052E1C]/15 hover:border-emerald-600 text-xs font-bold text-[#052E1C] flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>{isAr ? 'تصدير CSV لـ Colab' : 'Export CSV for Colab'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 cols: Interactive BI Embed Viewport (Looker / Tableau / National Matrix) */}
          <div className="lg:col-span-8 bg-white border border-[#052E1C]/10 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-1 p-1 bg-[#FBF9F5] rounded-xl border border-[#052E1C]/10">
                <button
                  type="button"
                  onClick={() => setActiveEmbed('matrix')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    activeEmbed === 'matrix' ? 'gloss-emerald text-white' : 'text-[#052E1C]/75'
                  }`}
                >
                  {isAr ? 'مصفوفة المحافظات (14)' : '14-Gov Analytics Matrix'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveEmbed('looker')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    activeEmbed === 'looker' ? 'gloss-emerald text-white' : 'text-[#052E1C]/75'
                  }`}
                >
                  Google Looker Studio
                </button>
                <button
                  type="button"
                  onClick={() => setActiveEmbed('tableau')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    activeEmbed === 'tableau' ? 'gloss-emerald text-white' : 'text-[#052E1C]/75'
                  }`}
                >
                  Tableau Dashboard
                </button>
              </div>

              {activeEmbed !== 'matrix' && activeUrl && isSafeEmbedUrl(activeUrl) && (
                <a
                  href={activeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1"
                >
                  <span>{isAr ? 'فتح في نافذة مستقلة' : 'Open External'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {activeEmbed === 'matrix' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[#052E1C]/15 text-[#052E1C]/70">
                      <th className="py-2.5 px-3 text-start font-bold">
                        {isAr ? 'المحافظة' : 'Governorate'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-bold">
                        {isAr ? 'الإشعاع (kWh/m²)' : 'Solar (kWh/m²)'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-bold">
                        {isAr ? 'الهطول (mm)' : 'Rain (mm)'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-bold">
                        {isAr ? 'الرطوبة (%)' : 'Humidity (%)'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-bold">
                        {isAr ? 'نقاط معتمدة' : 'Approved Pins'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#052E1C]/10">
                    {SYRIA_GOVERNORATES.map((g) => {
                      const count = markers.filter((m) => m.governorateId === g.id).length;
                      return (
                        <tr key={g.id} className="hover:bg-[#FBF9F5]">
                          <td className="py-2.5 px-3 font-bold text-[#052E1C]">
                            {isAr ? g.nameAr : g.nameEn}
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono-tabular">
                            {g.baseSolarKwh.toFixed(1)}
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono-tabular">
                            {g.baseRainMm.toFixed(1)}
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono-tabular">
                            {g.baseHumidity}%
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono-tabular font-bold text-emerald-700">
                            {count}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : canRenderIframe ? (
              <div className="w-full h-[460px] rounded-xl overflow-hidden border border-[#052E1C]/15 bg-[#FBF9F5]">
                <iframe
                  src={activeUrl}
                  title={activeEmbed === 'looker' ? 'Google Looker Studio' : 'Tableau Dashboard'}
                  sandbox="allow-scripts allow-same-origin allow-popups"
                  className="w-full h-full border-0"
                />
              </div>
            ) : (
              <div className="h-[340px] rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 flex flex-col items-center justify-center p-6 text-center">
                <BarChart3 className="w-10 h-10 text-emerald-700 mb-3" />
                <h4 className="text-base font-extrabold text-[#052E1C]">
                  {activeEmbed === 'looker'
                    ? isAr
                      ? 'تضمين لوحة Google Looker Studio'
                      : 'Google Looker Studio Embed Ready'
                    : isAr
                      ? 'تضمين لوحة Tableau التفاعلية'
                      : 'Tableau Interactive Dashboard Ready'}
                </h4>
                <p className="text-xs text-[#052E1C]/70 max-w-md mt-1.5 leading-relaxed">
                  {isAr
                    ? 'لم يتم ربط رابط لوحة خارجي بعد من إدارة المنصة. يتم عرض البيانات الحية حالياً في مصفوفة المحافظات وتحديثات Google Sheets.'
                    : 'No external BI embed URL has been configured by the Super Admin yet. Live metrics remain accessible in the 14-Governorate Matrix and Google Sheets sync.'}
                </p>
              </div>
            )}
          </div>

          {/* Right 4 cols: Google Colab & Google Sheets Live Data Pipeline */}
          <div className="lg:col-span-4 space-y-5">
            <div className="bg-white border border-[#052E1C]/10 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <FileSpreadsheet className="w-4 h-4" />
                <span>
                  {isAr ? 'ربط تحديثات Google Sheets' : 'Google Sheets Live Sync'}
                </span>
              </div>

              <p className="text-xs text-[#052E1C]/75 leading-relaxed">
                {isAr
                  ? 'اربط رابط جدول Google Sheets المنشور بصيغة CSV لقراءة بيانات الإنتاج والمحاصيل الفورية.'
                  : 'Connect a published Google Sheets CSV URL to pull live agricultural telemetry rows.'}
              </p>

              <input
                type="url"
                value={sheetUrlInput}
                onChange={(e) => setSheetUrlInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/.../pub?output=csv"
                className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-xs font-mono-tabular"
              />

              <button
                type="button"
                onClick={handleSyncSheets}
                disabled={syncing}
                className="w-full py-2.5 px-4 rounded-lg gloss-emerald text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{isAr ? 'جلب وتحديث البيانات الآن' : 'Fetch & Sync Sheet Now'}</span>
              </button>

              {syncError && <p className="text-xs text-red-700 font-semibold">{syncError}</p>}

              {sheetRows.length > 0 && (
                <div className="max-h-44 overflow-auto border border-[#052E1C]/10 rounded-lg p-2 bg-[#FBF9F5] text-[11px] font-mono-tabular">
                  {sheetRows.map((row, idx) => (
                    <div
                      key={idx}
                      className={`py-1 px-1.5 truncate ${
                        idx === 0 ? 'font-bold text-emerald-800 border-b border-[#052E1C]/10' : ''
                      }`}
                    >
                      {row.join(' | ')}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="deep-forest-surface text-white rounded-2xl p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                <Terminal className="w-4 h-4" />
                <span>{isAr ? 'مفكرة النمذجة · Google Colab' : 'Forecasting Pipeline · Google Colab'}</span>
              </div>
              <p className="text-xs text-white/85 leading-relaxed">
                {isAr
                  ? config.notesAr ||
                    'تُستخدم دفاتر Google Colab لتدريب نماذج التنبؤ بالإشعاع الشمسي ومعدل الهطول وتصدير النتائج مباشرة إلى Google Sheets و Looker Studio.'
                  : config.notesEn ||
                    'Google Colab notebooks train solar & rainfall forecasting models and push predictions straight to Google Sheets and Looker Studio.'}
              </p>
              {config.colabNotebookUrl && isSafeEmbedUrl(config.colabNotebookUrl) ? (
                <a
                  href={config.colabNotebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-[#052E1C] text-xs font-bold"
                >
                  <span>{isAr ? 'فتح دفتر Google Colab' : 'Open Colab Notebook'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="inline-block text-[11px] text-emerald-200/80">
                  {isAr
                    ? 'يمكن للمشرفة العليا إضافة رابط Colab المعتمد من لوحة الإدارة.'
                    : 'Super Admin can attach the active Colab notebook URL from the admin console.'}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
