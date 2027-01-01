import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  Download,
  ExternalLink,
  FileSpreadsheet,
  LineChart as LineChartIcon,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  FinancialCategory,
  FinancialRecord,
  FinancialRecordType,
  Language,
} from '../types';
import { sanitizeText } from '../firebase';
import {
  createFinancialEntry,
  deleteFinancialEntry,
  fetchFinancialEntries,
  isSupabaseConfigError,
  mapFinancialEntryToRecord,
} from '../supabaseClient';
import { AdminFinancialCalculators } from './AdminFinancialCalculators';

interface AdminFinanceTabProps {
  lang: Language;
  financialRecords?: FinancialRecord[];
  exchangeRateSyp?: number;
  onNotify?: (msg: string) => void;
}

const FEASIBILITY_SHEET_STORAGE_KEY = 'syria_agri_admin_feasibility_sheet_url';

const CATEGORY_META: Record<
  FinancialCategory,
  { ar: string; en: string; defaultType: FinancialRecordType }
> = {
  pharmacy_subscription: {
    ar: 'اشتراك صيدلية زراعية',
    en: 'Pharmacy Subscription',
    defaultType: 'income',
  },
  merchant_subscription: {
    ar: 'اشتراك / عمولة تاجر',
    en: 'Merchant Subscription',
    defaultType: 'income',
  },
  solar_commission: {
    ar: 'عمولة طاقة شمسية',
    en: 'Solar Commission',
    defaultType: 'income',
  },
  irrigation_commission: {
    ar: 'عمولة أنظمة ري',
    en: 'Irrigation Commission',
    defaultType: 'income',
  },
  other_income: {
    ar: 'إيراد آخر',
    en: 'Other Income',
    defaultType: 'income',
  },
  operating_expense: {
    ar: 'مصروف تشغيلي',
    en: 'Operating Expense',
    defaultType: 'expense',
  },
  marketer_allowance: {
    ar: 'بدل مواصلات المسوقين',
    en: 'Marketer Transport Allowance',
    defaultType: 'expense',
  },
  marketing_expense: {
    ar: 'مصروف تسويق وإعلانات',
    en: 'Marketing Expense',
    defaultType: 'expense',
  },
  hosting_expense: {
    ar: 'استضافة ونطاقات وتقنية',
    en: 'Hosting & Tech',
    defaultType: 'expense',
  },
};

type SeriesKey = 'income' | 'expense' | 'net';

const SERIES_META: Record<
  SeriesKey,
  { color: string; ar: string; en: string; textClass: string }
> = {
  income: {
    color: '#34d399',
    ar: 'الإيرادات المحصلة',
    en: 'Collected Revenue',
    textClass: 'text-emerald-300',
  },
  expense: {
    color: '#f97316',
    ar: 'المصاريف والبدلات',
    en: 'Expenses & Allowances',
    textClass: 'text-orange-300',
  },
  net: {
    color: '#fbbf24',
    ar: 'صافي الربح',
    en: 'Net Profit',
    textClass: 'text-amber-300',
  },
};

type IncomeSliceKey = 'solar' | 'pharmacy' | 'merchant' | 'other';

const INCOME_SLICE_META: Record<
  IncomeSliceKey,
  { ar: string; en: string; color: string; dotClass: string }
> = {
  solar: {
    ar: 'طاقة شمسية',
    en: 'Solar Energy',
    color: '#f59e0b',
    dotClass: 'bg-amber-400',
  },
  pharmacy: {
    ar: 'صيدليات زراعية',
    en: 'Agri Pharmacies',
    color: '#10b981',
    dotClass: 'bg-emerald-400',
  },
  merchant: {
    ar: 'تجار',
    en: 'Merchants',
    color: '#38bdf8',
    dotClass: 'bg-sky-400',
  },
  other: {
    ar: 'ري وإيرادات أخرى',
    en: 'Irrigation & Other',
    color: '#a78bfa',
    dotClass: 'bg-violet-400',
  },
};

function getDamascusTodayIso(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Damascus',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '12';
  const d = parts.find((p) => p.type === 'day')?.value || '19';
  return `${y}-${m}-${d}`;
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatNumber(val: number, decimals = 0): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

function formatUsd(val: number): string {
  const sign = val < 0 ? '-' : '';
  return `${sign}$${formatNumber(Math.abs(val), Math.abs(val) % 1 === 0 ? 0 : 2)}`;
}

function formatSyp(val: number, isAr: boolean): string {
  const sign = val < 0 ? '-' : '';
  return `${sign}${formatNumber(Math.abs(val), 0)} ${isAr ? 'ل.س' : 'SYP'}`;
}

function csvSafeCell(value: string | number): string {
  const raw = String(value ?? '');
  const trimmed = raw.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function monthKeyToDate(monthKey: string): Date {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, 15));
}

function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(y || 2026, (m || 1) - 1 + deltaMonths, 1));
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${yy}-${mm}`;
}

interface MonthBucket {
  monthKey: string;
  shortLabel: string;
  fullLabel: string;
  income: number;
  expense: number;
  net: number;
}

export const AdminFinanceTab: React.FC<AdminFinanceTabProps> = ({
  lang,
  exchangeRateSyp = 145,
  onNotify,
}) => {
  const isAr = lang === 'ar';

  // Single source of truth: Supabase financial_entries table
  const [entries, setEntries] = useState<FinancialRecord[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [loadError, setLoadError] = useState('');

  const loadFinancialEntries = useCallback(async () => {
    setLoadingEntries(true);
    setLoadError('');
    try {
      const rows = await fetchFinancialEntries();
      setEntries(rows.map(mapFinancialEntryToRecord));
    } catch (err) {
      if (isSupabaseConfigError(err)) {
        setLoadError(
          isAr
            ? 'يرجى ضبط متغيرات Supabase (VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY) لتحميل السجل المالي.'
            : 'Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to load financial entries.'
        );
      } else {
        setLoadError(
          isAr
            ? 'تعذر تحميل السجل المالي من جدول financial_entries في Supabase.'
            : 'Unable to load financial entries from Supabase.'
        );
      }
    } finally {
      setLoadingEntries(false);
    }
  }, [isAr]);

  useEffect(() => {
    void loadFinancialEntries();
  }, [loadFinancialEntries]);

  // Google Sheets Feasibility Study link state
  const [sheetUrl, setSheetUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(FEASIBILITY_SHEET_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [editingSheetUrl, setEditingSheetUrl] = useState(false);
  const [draftSheetUrl, setDraftSheetUrl] = useState(sheetUrl);
  const [sheetError, setSheetError] = useState('');

  // Chart UI state
  const [chartMode, setChartMode] = useState<'bar' | 'line'>('bar');
  const [chartCurrency, setChartCurrency] = useState<'usd' | 'syp'>('usd');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [hoveredSliceKey, setHoveredSliceKey] = useState<IncomeSliceKey | null>(null);
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    income: true,
    expense: true,
    net: true,
  });

  // Ledger filter & delete confirm
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add Transaction Form state
  const [category, setCategory] = useState<FinancialCategory>('pharmacy_subscription');
  const [recordType, setRecordType] = useState<FinancialRecordType>('income');
  const [title, setTitle] = useState('');
  const [recordDate, setRecordDate] = useState<string>(() => getDamascusTodayIso());
  const [amountUsd, setAmountUsd] = useState('');
  const [amountSyp, setAmountSyp] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const handleSaveSheetUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftSheetUrl.trim();
    if (trimmed && !isSafeHttpsUrl(trimmed)) {
      setSheetError(
        isAr
          ? 'يرجى إدخال رابط آمن يبدأ بـ https:// (مثل رابط Google Sheets).'
          : 'Please enter a valid https:// URL.'
      );
      return;
    }
    setSheetError('');
    setSheetUrl(trimmed);
    setEditingSheetUrl(false);
    try {
      if (trimmed) {
        localStorage.setItem(FEASIBILITY_SHEET_STORAGE_KEY, trimmed);
      } else {
        localStorage.removeItem(FEASIBILITY_SHEET_STORAGE_KEY);
      }
    } catch {
      // Ignore storage failures
    }
    onNotify?.(
      isAr
        ? trimmed
          ? 'تم حفظ رابط ملف دراسة الجدوى (Google Sheets).'
          : 'تمت إزالة رابط دراسة الجدوى.'
        : 'Feasibility Google Sheets link updated.'
    );
  };

  const handleCategoryChange = (nextCat: FinancialCategory) => {
    setCategory(nextCat);
    setRecordType(CATEGORY_META[nextCat].defaultType);
  };

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanTitle = sanitizeText(title, 160);
    if (cleanTitle.length < 2) {
      setFormError(isAr ? 'يرجى إدخال بيان المعاملة (حرفان على الأقل).' : 'Enter a valid title.');
      return;
    }

    const usdNum = amountUsd.trim() === '' ? 0 : Number(amountUsd);
    const sypNum = amountSyp.trim() === '' ? 0 : Number(amountSyp);
    if (
      !Number.isFinite(usdNum) ||
      !Number.isFinite(sypNum) ||
      usdNum < 0 ||
      sypNum < 0 ||
      usdNum > 10_000_000 ||
      sypNum > 10_000_000_000
    ) {
      setFormError(isAr ? 'يرجى إدخال مبالغ صحيحة غير سالبة.' : 'Enter valid non-negative amounts.');
      return;
    }

    if (usdNum === 0 && sypNum === 0) {
      setFormError(
        isAr
          ? 'يرجى إدخال المبلغ بالدولار أو بالليرة السورية الجديدة.'
          : 'Enter an amount in USD or New SYP.'
      );
      return;
    }

    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(recordDate)
      ? recordDate
      : getDamascusTodayIso();

    setSubmitting(true);
    try {
      const inserted = await createFinancialEntry({
        recordType,
        category,
        title: cleanTitle,
        amountUsd: Number(usdNum.toFixed(2)),
        amountSyp: Math.round(sypNum),
        recordDate: validDate,
        notes: sanitizeText(notes, 400),
        createdByCategory: 'admin',
      });
      setEntries((prev) => [mapFinancialEntryToRecord(inserted), ...prev]);
      setLoadError('');
      setTitle('');
      setAmountUsd('');
      setAmountSyp('');
      setNotes('');
      onNotify?.(
        isAr
          ? `تم حفظ المعاملة المالية «${cleanTitle}» في Supabase بنجاح.`
          : `Saved financial record "${cleanTitle}" to Supabase.`
      );
    } catch (err) {
      if (isSupabaseConfigError(err)) {
        setFormError(
          isAr
            ? 'يرجى ضبط متغيرات Supabase (VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY).'
            : 'Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
        );
      } else {
        setFormError(
          isAr ? 'تعذّر حفظ المعاملة في Supabase — تحققي من إعداد جدول financial_entries.' : 'Failed to save record in Supabase.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRecord = async (id: string) => {
    try {
      await deleteFinancialEntry(id);
      setEntries((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
      onNotify?.(isAr ? 'تم حذف السجل المالي من Supabase بنجاح.' : 'Financial record deleted from Supabase.');
    } catch {
      setFormError(
        isAr ? 'تعذّر حذف المعاملة من Supabase.' : 'Failed to delete record from Supabase.'
      );
    }
  };

  const totals = useMemo(() => {
    let incomeUsd = 0;
    let expenseUsd = 0;
    let incomeSyp = 0;
    let expenseSyp = 0;
    let allowanceUsd = 0;
    let allowanceSyp = 0;

    for (const r of entries) {
      if (r.recordType === 'income') {
        incomeUsd += Number(r.amountUsd) || 0;
        incomeSyp += Number(r.amountSyp) || 0;
      } else {
        expenseUsd += Number(r.amountUsd) || 0;
        expenseSyp += Number(r.amountSyp) || 0;
        if (r.category === 'marketer_allowance') {
          allowanceUsd += Number(r.amountUsd) || 0;
          allowanceSyp += Number(r.amountSyp) || 0;
        }
      }
    }

    const netUsd = incomeUsd - expenseUsd;
    const netSyp = incomeSyp - expenseSyp;
    const roiUsdPct = expenseUsd > 0 ? (netUsd / expenseUsd) * 100 : null;
    const roiSypPct = expenseSyp > 0 ? (netSyp / expenseSyp) * 100 : null;

    return {
      incomeUsd,
      expenseUsd,
      netUsd,
      incomeSyp,
      expenseSyp,
      netSyp,
      allowanceUsd,
      allowanceSyp,
      roiUsdPct,
      roiSypPct,
    };
  }, [entries]);

  const incomeSourceData = useMemo(() => {
    const sums: Record<IncomeSliceKey, number> = {
      solar: 0,
      pharmacy: 0,
      merchant: 0,
      other: 0,
    };

    for (const r of entries) {
      if (r.recordType !== 'income') continue;
      const val = chartCurrency === 'usd' ? Number(r.amountUsd) || 0 : Number(r.amountSyp) || 0;
      if (val <= 0) continue;
      if (r.category === 'solar_commission') {
        sums.solar += val;
      } else if (r.category === 'pharmacy_subscription') {
        sums.pharmacy += val;
      } else if (r.category === 'merchant_subscription') {
        sums.merchant += val;
      } else {
        sums.other += val;
      }
    }

    const total = sums.solar + sums.pharmacy + sums.merchant + sums.other;
    const orderedKeys: IncomeSliceKey[] = ['solar', 'pharmacy', 'merchant', 'other'];
    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    let cumulativeFraction = 0;

    const slices = orderedKeys.map((key) => {
      const value = sums[key];
      const fraction = total > 0 ? value / total : 0;
      const dashLength = fraction * circumference;
      const dashOffset = -cumulativeFraction * circumference;
      cumulativeFraction += fraction;
      return {
        key,
        ...INCOME_SLICE_META[key],
        value,
        pct: fraction * 100,
        dashLength,
        dashOffset,
      };
    });

    return {
      total,
      radius,
      circumference,
      slices,
    };
  }, [entries, chartCurrency]);

  const monthlyData = useMemo<MonthBucket[]>(() => {
    const currentMonthKey = getDamascusTodayIso().slice(0, 7);
    const keysSet = new Set<string>();
    for (let i = 5; i >= 0; i -= 1) {
      keysSet.add(shiftMonthKey(currentMonthKey, -i));
    }
    for (const r of entries) {
      if (typeof r.monthKey === 'string' && /^\d{4}-\d{2}$/.test(r.monthKey)) {
        keysSet.add(r.monthKey);
      }
    }
    const sortedKeys = Array.from(keysSet).sort().slice(-12);

    const locale = isAr ? 'ar-SY-u-nu-latn' : 'en-GB';
    const shortFmt = new Intl.DateTimeFormat(locale, {
      timeZone: 'UTC',
      month: 'short',
    });
    const fullFmt = new Intl.DateTimeFormat(locale, {
      timeZone: 'UTC',
      month: 'long',
      year: 'numeric',
    });

    const map = new Map<string, MonthBucket>();
    for (const k of sortedKeys) {
      const d = monthKeyToDate(k);
      map.set(k, {
        monthKey: k,
        shortLabel: shortFmt.format(d),
        fullLabel: fullFmt.format(d),
        income: 0,
        expense: 0,
        net: 0,
      });
    }

    for (const r of entries) {
      const bucket = map.get(r.monthKey);
      if (!bucket) continue;
      const val = chartCurrency === 'usd' ? Number(r.amountUsd) || 0 : Number(r.amountSyp) || 0;
      if (r.recordType === 'income') {
        bucket.income += val;
      } else {
        bucket.expense += val;
      }
    }

    return sortedKeys.map((k) => {
      const b = map.get(k)!;
      return { ...b, net: b.income - b.expense };
    });
  }, [entries, chartCurrency, isAr]);

  const activeSeriesKeys = useMemo(
    () => (['income', 'expense', 'net'] as SeriesKey[]).filter((k) => visibleSeries[k]),
    [visibleSeries]
  );

  const chartGeom = useMemo(() => {
    const width = 760;
    const height = 270;
    const padL = 62;
    const padR = 20;
    const padT = 20;
    const padB = 48;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const slotW = plotW / Math.max(1, monthlyData.length);

    let maxPos = 0;
    let minNeg = 0;
    for (const m of monthlyData) {
      for (const k of activeSeriesKeys) {
        if (m[k] > maxPos) maxPos = m[k];
        if (m[k] < minNeg) minNeg = m[k];
      }
    }

    if (maxPos === 0 && minNeg === 0) {
      maxPos = chartCurrency === 'usd' ? 100 : 1_000_000;
    } else {
      maxPos = maxPos * 1.15;
      minNeg = minNeg < 0 ? minNeg * 1.15 : 0;
    }

    const span = Math.max(1, maxPos - minNeg);
    const yFor = (val: number) => padT + ((maxPos - val) / span) * plotH;
    const zeroY = yFor(0);
    const xCenter = (idx: number) => padL + slotW * idx + slotW / 2;

    const tickCount = 4;
    const ticks = Array.from({ length: tickCount + 1 }, (_, i) => {
      const ratio = i / tickCount;
      return maxPos - ratio * span;
    });

    const linePaths: Record<SeriesKey, string> = { income: '', expense: '', net: '' };
    for (const key of ['income', 'expense', 'net'] as SeriesKey[]) {
      linePaths[key] = monthlyData
        .map((m, i) => `${i === 0 ? 'M' : 'L'} ${xCenter(i).toFixed(1)} ${yFor(m[key]).toFixed(1)}`)
        .join(' ');
    }

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      slotW,
      zeroY,
      ticks,
      xCenter,
      yFor,
      linePaths,
    };
  }, [monthlyData, activeSeriesKeys, chartCurrency]);

  const filteredRecords = useMemo(() => {
    return [...entries]
      .filter((r) => (typeFilter === 'all' ? true : r.recordType === typeFilter))
      .sort((a, b) => (b.recordDate || '').localeCompare(a.recordDate || ''));
  }, [entries, typeFilter]);

  const handleExportCsv = () => {
    const headers = [
      'التاريخ',
      'الشهر',
      'النوع',
      'الفئة',
      'البيان',
      'المبلغ (USD)',
      'المبلغ (ليرة سورية جديدة)',
      'ملاحظات',
    ];
    const rows = filteredRecords.map((r) => [
      csvSafeCell(r.recordDate),
      csvSafeCell(r.monthKey),
      csvSafeCell(r.recordType === 'income' ? 'إيراد' : 'مصروف'),
      csvSafeCell(CATEGORY_META[r.category]?.ar || r.category),
      csvSafeCell(r.title),
      csvSafeCell(r.amountUsd),
      csvSafeCell(r.amountSyp),
      csvSafeCell(r.notes || ''),
    ]);
    const csvContent =
      '\uFEFF' + [headers.map(csvSafeCell).join(','), ...rows.map((row) => row.join(','))].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `elso-financial-ledger-${getDamascusTodayIso()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    onNotify?.(
      isAr
        ? `تم تصدير ${filteredRecords.length} سجل مالي إلى ملف Excel (CSV).`
        : `Exported ${filteredRecords.length} financial records to CSV.`
    );
  };

  const toggleSeries = (key: SeriesKey) => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.income && !next.expense && !next.net) return prev;
      return next;
    });
  };

  const formatAxisTick = (val: number) => {
    const rounded = Math.round(val);
    if (chartCurrency === 'usd') {
      if (Math.abs(rounded) >= 1000) return `$${(rounded / 1000).toFixed(1)}k`;
      return `$${rounded}`;
    }
    if (Math.abs(rounded) >= 1_000_000) return `${(rounded / 1_000_000).toFixed(1)}M`;
    if (Math.abs(rounded) >= 1000) return `${Math.round(rounded / 1000)}k`;
    return `${rounded}`;
  };

  const activeBucket = hoveredIdx !== null ? monthlyData[hoveredIdx] : null;
  const activeLeftPct =
    hoveredIdx !== null ? (chartGeom.xCenter(hoveredIdx) / chartGeom.width) * 100 : 50;
  const validSheetUrl = sheetUrl && isSafeHttpsUrl(sheetUrl) ? sheetUrl : '';

  return (
    <div className="space-y-5">
      {loadError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-4 py-2.5 text-xs font-bold text-rose-200"
        >
          {loadError}
        </div>
      )}
      {/* Top Confidential Header + Google Sheets Feasibility Link + CSV Export */}
      <div className="rounded-2xl bg-[#042316]/90 border border-emerald-400/30 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? 'قسم سري محمي · حصراً لحساب المشرفة العليا'
                  : 'Confidential · Restricted to Super Admin'}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-white">
              {isAr ? 'الإدارة المالية والاشتراكات' : 'Financial Management & Subscriptions'}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {validSheetUrl ? (
              <a
                href={validSheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600/30 hover:bg-emerald-600/45 border border-emerald-400/45 text-emerald-100 text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>
                  {isAr
                    ? 'فتح ملف دراسة الجدوى (Google Sheets)'
                    : 'Open Feasibility Study (Google Sheets)'}
                </span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDraftSheetUrl(sheetUrl);
                  setEditingSheetUrl(true);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/40 text-emerald-100 text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>
                  {isAr
                    ? 'فتح ملف دراسة الجدوى (Google Sheets)'
                    : 'Open Feasibility Study (Google Sheets)'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setDraftSheetUrl(sheetUrl);
                setSheetError('');
                setEditingSheetUrl((prev) => !prev);
              }}
              title={isAr ? 'تعديل رابط Google Sheets' : 'Edit Google Sheets URL'}
              aria-label={isAr ? 'تعديل رابط Google Sheets' : 'Edit Google Sheets URL'}
              className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shadow-sm"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>
                {isAr ? 'تصدير السجل إلى Excel (CSV)' : 'Export Ledger to Excel (CSV)'}
              </span>
            </button>
          </div>
        </div>

        {/* Inline Google Sheets URL Editor */}
        {editingSheetUrl && (
          <form
            onSubmit={handleSaveSheetUrl}
            className="pt-3 border-t border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <input
              type="url"
              dir="ltr"
              value={draftSheetUrl}
              onChange={(e) => setDraftSheetUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="flex-1 h-10 px-3 rounded-xl bg-[#052E1C] border border-white/20 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              className="h-10 px-4 rounded-xl gloss-emerald text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isAr ? 'حفظ الرابط' : 'Save Link'}</span>
            </button>
            <button
              type="button"
              onClick={() => setEditingSheetUrl(false)}
              className="h-10 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 text-xs font-bold cursor-pointer shrink-0"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
          </form>
        )}
        {sheetError && <p className="text-xs text-rose-300 font-semibold">{sheetError}</p>}

        {/* KPI Totals Summary Strip (including automatic ROI %) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          <div className="rounded-xl bg-white/5 border border-emerald-400/20 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-emerald-200">
              {isAr ? 'إجمالي الإيرادات المحصّلة' : 'Total Collected Revenue'}
            </div>
            <div className="text-xl font-extrabold text-emerald-300 font-mono-tabular">
              {formatUsd(totals.incomeUsd)}
            </div>
            <div className="text-xs font-semibold text-white/75 font-mono-tabular">
              {formatSyp(totals.incomeSyp, isAr)}
            </div>
          </div>

          <div className="rounded-xl bg-white/5 border border-orange-400/20 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-orange-200">
              {isAr ? 'إجمالي المصاريف والبدلات' : 'Total Expenses & Allowances'}
            </div>
            <div className="text-xl font-extrabold text-orange-300 font-mono-tabular">
              {formatUsd(totals.expenseUsd)}
            </div>
            <div className="text-xs font-semibold text-white/75 font-mono-tabular">
              {formatSyp(totals.expenseSyp, isAr)}
            </div>
            {(totals.allowanceUsd > 0 || totals.allowanceSyp > 0) && (
              <div className="text-[10px] text-orange-200/80 font-mono-tabular pt-0.5">
                {isAr
                  ? `منها بدلات مسوقين: ${formatUsd(totals.allowanceUsd)}`
                  : `Allowances: ${formatUsd(totals.allowanceUsd)}`}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-white/5 border border-amber-400/20 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-amber-200">
              {isAr ? 'صافي الربح' : 'Net Profit'}
            </div>
            <div
              className={`text-xl font-extrabold font-mono-tabular ${
                totals.netUsd >= 0 ? 'text-amber-300' : 'text-rose-300'
              }`}
            >
              {formatUsd(totals.netUsd)}
            </div>
            <div className="text-xs font-semibold text-white/75 font-mono-tabular">
              {formatSyp(totals.netSyp, isAr)}
            </div>
          </div>

          <div className="rounded-xl bg-emerald-950/70 border border-emerald-400/35 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-emerald-200">
              {isAr ? 'العائد على الاستثمار (ROI)' : 'Return on Investment (ROI)'}
            </div>
            {(() => {
              const activeRoi =
                chartCurrency === 'usd'
                  ? totals.roiUsdPct
                  : totals.roiSypPct;
              const secondaryRoi =
                chartCurrency === 'usd' ? totals.roiSypPct : totals.roiUsdPct;
              const displayRoi = activeRoi ?? secondaryRoi;
              const colorCls =
                displayRoi === null
                  ? 'text-white/60'
                  : displayRoi >= 0
                    ? 'text-emerald-300'
                    : 'text-rose-300';
              return (
                <>
                  <div className={`text-xl font-extrabold font-mono-tabular ${colorCls}`}>
                    {displayRoi === null
                      ? '—'
                      : `${displayRoi > 0 ? '+' : ''}${displayRoi.toFixed(1)}%`}
                  </div>
                  <div className="text-[10px] font-semibold text-white/65 leading-snug">
                    {displayRoi === null
                      ? isAr
                        ? 'أضيفي مصروفاً لحساب نسبة العائد'
                        : 'Add an expense to compute ROI'
                      : isAr
                        ? `((الإيرادات - المصاريف) ÷ المصاريف) × 100 · ${
                            activeRoi !== null
                              ? chartCurrency === 'usd'
                                ? 'USD'
                                : 'ل.س'
                              : chartCurrency === 'usd'
                                ? 'ل.س'
                                : 'USD'
                          }`
                        : `((Rev - Exp) ÷ Exp) × 100`}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Interactive Monthly Financial Chart */}
      <div className="rounded-2xl bg-[#042316]/90 border border-white/10 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div>
            <h4 className="text-sm font-extrabold text-white">
              {isAr
                ? 'المقارنة الشهرية: الإيرادات · المصاريف · صافي الربح'
                : 'Monthly Comparison: Revenue · Expenses · Net Profit'}
            </h4>
            <p className="text-[11px] text-white/60 mt-0.5">
              {isAr
                ? 'مرّري المؤشر أو اضغطي على أي شهر لعرض التفاصيل الدقيقة'
                : 'Hover or tap any month to inspect exact figures'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Currency Switch */}
            <div className="inline-flex rounded-xl bg-white/5 border border-white/10 p-1 gap-0.5">
              <button
                type="button"
                onClick={() => setChartCurrency('usd')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  chartCurrency === 'usd'
                    ? 'gloss-emerald text-white'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {isAr ? 'الدولار ($)' : 'USD ($)'}
              </button>
              <button
                type="button"
                onClick={() => setChartCurrency('syp')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  chartCurrency === 'syp'
                    ? 'gloss-emerald text-white'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {isAr ? 'ل.س جديدة' : 'New SYP'}
              </button>
            </div>

            {/* Chart Type Switch */}
            <div className="inline-flex rounded-xl bg-white/5 border border-white/10 p-1 gap-0.5">
              <button
                type="button"
                onClick={() => setChartMode('bar')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  chartMode === 'bar'
                    ? 'gloss-emerald text-white'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>{isAr ? 'أعمدة' : 'Bar'}</span>
              </button>
              <button
                type="button"
                onClick={() => setChartMode('line')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  chartMode === 'line'
                    ? 'gloss-emerald text-white'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                <LineChartIcon className="w-3.5 h-3.5" />
                <span>{isAr ? 'خطي' : 'Line'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Interactive Legend Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {(['income', 'expense', 'net'] as SeriesKey[]).map((key) => {
            const meta = SERIES_META[key];
            const active = visibleSeries[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleSeries(key)}
                aria-pressed={active}
                className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-2 border cursor-pointer transition-opacity ${
                  active
                    ? 'bg-white/5 border-white/15 text-white'
                    : 'bg-transparent border-white/5 text-white/40 opacity-60'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: meta.color }}
                  aria-hidden="true"
                />
                <span>{isAr ? meta.ar : meta.en}</span>
              </button>
            );
          })}
        </div>

        {/* SVG Chart Canvas */}
        <div
          className="relative w-full rounded-xl bg-[#052E1C]/65 border border-white/10 px-2 pt-3 pb-1"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {activeBucket && (
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              className="pointer-events-none absolute top-2 z-20 w-56 rounded-xl bg-[#03190f]/95 border border-emerald-400/35 px-3 py-2.5 shadow-lg text-xs"
              style={{
                left: `${Math.min(Math.max(activeLeftPct, 18), 82)}%`,
                transform: 'translateX(-50%)',
              }}
            >
              <div className="font-extrabold text-white border-b border-white/10 pb-1.5 mb-1.5">
                {activeBucket.fullLabel}
              </div>
              <div className="space-y-1">
                {activeSeriesKeys.map((key) => {
                  const meta = SERIES_META[key];
                  const val = activeBucket[key];
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="flex items-center gap-1.5 text-white/85">
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: meta.color }}
                        />
                        <span>{isAr ? meta.ar : meta.en}</span>
                      </span>
                      <span
                        className={`font-mono-tabular font-extrabold ${
                          key === 'net' && val < 0 ? 'text-rose-300' : meta.textClass
                        }`}
                      >
                        {chartCurrency === 'usd'
                          ? formatUsd(val)
                          : formatSyp(val, isAr)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="overflow-x-auto" dir="ltr">
            <svg
              viewBox={`0 0 ${chartGeom.width} ${chartGeom.height}`}
              className="w-full min-w-[540px] h-[250px] sm:h-[268px] block select-none"
              role="img"
              aria-label={
                isAr
                  ? 'رسم بياني مالي شهري للمقارنة بين الإيرادات والمصاريف وصافي الربح'
                  : 'Monthly financial comparison chart'
              }
            >
              {/* Gridlines & Y Ticks */}
              {chartGeom.ticks.map((tick, idx) => {
                const y = chartGeom.yFor(tick);
                return (
                  <g key={idx}>
                    <line
                      x1={chartGeom.padL}
                      x2={chartGeom.width - chartGeom.padR}
                      y1={y}
                      y2={y}
                      stroke="rgba(255,255,255,0.08)"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={chartGeom.padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill="rgba(255,255,255,0.62)"
                      fontSize={10.5}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {formatAxisTick(tick)}
                    </text>
                  </g>
                );
              })}

              {/* Zero Baseline */}
              <line
                x1={chartGeom.padL}
                x2={chartGeom.width - chartGeom.padR}
                y1={chartGeom.zeroY}
                y2={chartGeom.zeroY}
                stroke="rgba(255,255,255,0.3)"
                strokeWidth={1.2}
              />

              {/* Hover Highlight */}
              {hoveredIdx !== null && (
                <rect
                  x={chartGeom.padL + hoveredIdx * chartGeom.slotW + 4}
                  y={chartGeom.padT}
                  width={Math.max(0, chartGeom.slotW - 8)}
                  height={chartGeom.plotH}
                  rx={8}
                  fill="rgba(52, 211, 153, 0.08)"
                />
              )}

              {/* Bar Mode */}
              {chartMode === 'bar' &&
                monthlyData.map((m, idx) => {
                  const count = activeSeriesKeys.length;
                  const gap = 4;
                  const groupMaxW = Math.min(60, chartGeom.slotW - 22);
                  const barW = Math.max(8, (groupMaxW - gap * (count - 1)) / count);
                  const totalW = barW * count + gap * (count - 1);
                  const startX = chartGeom.xCenter(idx) - totalW / 2;

                  return (
                    <g key={m.monthKey}>
                      {activeSeriesKeys.map((key, sIdx) => {
                        const val = m[key];
                        const yVal = chartGeom.yFor(val);
                        const yTop = Math.min(yVal, chartGeom.zeroY);
                        const h = val === 0 ? 0 : Math.max(3, Math.abs(yVal - chartGeom.zeroY));
                        const x = startX + sIdx * (barW + gap);
                        return (
                          <rect
                            key={key}
                            x={x}
                            y={yTop}
                            width={barW}
                            height={h}
                            rx={3}
                            fill={SERIES_META[key].color}
                            fillOpacity={
                              hoveredIdx === null || hoveredIdx === idx ? 0.92 : 0.42
                            }
                            className="transition-opacity duration-150"
                          />
                        );
                      })}
                    </g>
                  );
                })}

              {/* Line Mode */}
              {chartMode === 'line' && (
                <g>
                  {activeSeriesKeys.map((key) => (
                    <path
                      key={key}
                      d={chartGeom.linePaths[key]}
                      fill="none"
                      stroke={SERIES_META[key].color}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                  {monthlyData.map((m, idx) => (
                    <g key={m.monthKey}>
                      {activeSeriesKeys.map((key) => (
                        <circle
                          key={key}
                          cx={chartGeom.xCenter(idx)}
                          cy={chartGeom.yFor(m[key])}
                          r={hoveredIdx === idx ? 5.5 : 3.5}
                          fill="#042316"
                          stroke={SERIES_META[key].color}
                          strokeWidth={hoveredIdx === idx ? 2.8 : 2}
                        />
                      ))}
                    </g>
                  ))}
                </g>
              )}

              {/* X-Axis Labels */}
              {monthlyData.map((m, idx) => (
                <g key={`lbl-${m.monthKey}`}>
                  <text
                    x={chartGeom.xCenter(idx)}
                    y={chartGeom.padT + chartGeom.plotH + 20}
                    textAnchor="middle"
                    fill={hoveredIdx === idx ? '#6ee7b7' : 'rgba(255,255,255,0.86)'}
                    fontSize={11.5}
                    fontWeight={hoveredIdx === idx ? 700 : 600}
                  >
                    {m.shortLabel}
                  </text>
                  <text
                    x={chartGeom.xCenter(idx)}
                    y={chartGeom.padT + chartGeom.plotH + 35}
                    textAnchor="middle"
                    fill="rgba(255,255,255,0.5)"
                    fontSize={9.5}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {m.monthKey.slice(0, 4)}
                  </text>
                </g>
              ))}

              {/* Interactive Hit Columns */}
              {monthlyData.map((m, idx) => (
                <rect
                  key={`hit-${m.monthKey}`}
                  x={chartGeom.padL + idx * chartGeom.slotW}
                  y={chartGeom.padT}
                  width={chartGeom.slotW}
                  height={chartGeom.plotH + chartGeom.padB}
                  fill="transparent"
                  className="cursor-pointer outline-none"
                  tabIndex={0}
                  role="button"
                  aria-label={m.fullLabel}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onFocus={() => setHoveredIdx(idx)}
                  onBlur={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                />
              ))}
            </svg>
          </div>
        </div>
      </div>

      {/* Interactive Income Sources Donut Chart (Solar / Pharmacies / Merchants) */}
      <div className="rounded-2xl bg-[#042316]/90 border border-white/10 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div>
            <h4 className="text-sm font-extrabold text-white">
              {isAr
                ? 'توزيع مصادر الدخل (طاقة شمسية · صيدليات · تجار)'
                : 'Income Source Distribution (Solar · Pharmacies · Merchants)'}
            </h4>
            <p className="text-[11px] text-white/60 mt-0.5">
              {isAr
                ? `نِسَب المساهمة حسب ${chartCurrency === 'usd' ? 'الدولار الأمريكي ($)' : 'الليرة السورية الجديدة'}`
                : `Share of collected income in ${chartCurrency === 'usd' ? 'USD ($)' : 'New SYP'}`}
            </p>
          </div>
          <span className="text-[11px] font-bold text-emerald-300 font-mono-tabular">
            {isAr ? 'الإجمالي:' : 'Total:'}{' '}
            {chartCurrency === 'usd'
              ? formatUsd(incomeSourceData.total)
              : formatSyp(incomeSourceData.total, isAr)}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-5 flex items-center justify-center">
            <div className="relative w-48 h-48 sm:w-52 sm:h-52">
              <svg
                viewBox="0 0 180 180"
                className="w-full h-full -rotate-90 select-none"
                role="img"
                aria-label={isAr ? 'مخطط دائري لتوزيع مصادر الدخل' : 'Income sources donut chart'}
              >
                <circle
                  cx="90"
                  cy="90"
                  r={incomeSourceData.radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="22"
                />
                {incomeSourceData.total > 0 &&
                  incomeSourceData.slices.map((slice) => {
                    if (slice.value <= 0) return null;
                    const isActive = hoveredSliceKey === slice.key;
                    const isDimmed = hoveredSliceKey !== null && !isActive;
                    return (
                      <circle
                        key={slice.key}
                        cx="90"
                        cy="90"
                        r={incomeSourceData.radius}
                        fill="none"
                        stroke={slice.color}
                        strokeWidth={isActive ? 26 : 22}
                        strokeDasharray={`${slice.dashLength} ${incomeSourceData.circumference}`}
                        strokeDashoffset={slice.dashOffset}
                        strokeLinecap="butt"
                        opacity={isDimmed ? 0.35 : 0.96}
                        className="transition-all duration-200 cursor-pointer"
                        onMouseEnter={() => setHoveredSliceKey(slice.key)}
                        onMouseLeave={() => setHoveredSliceKey(null)}
                        onClick={() =>
                          setHoveredSliceKey((prev) => (prev === slice.key ? null : slice.key))
                        }
                      />
                    );
                  })}
              </svg>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                {(() => {
                  const active = hoveredSliceKey
                    ? incomeSourceData.slices.find((s) => s.key === hoveredSliceKey)
                    : null;
                  if (active) {
                    return (
                      <>
                        <span className="text-[11px] font-bold text-white/80 leading-tight">
                          {isAr ? active.ar : active.en}
                        </span>
                        <span className="text-lg font-extrabold text-white font-mono-tabular mt-0.5">
                          {active.pct.toFixed(1)}%
                        </span>
                        <span className="text-[10px] text-emerald-200 font-mono-tabular">
                          {chartCurrency === 'usd'
                            ? formatUsd(active.value)
                            : formatSyp(active.value, isAr)}
                        </span>
                      </>
                    );
                  }
                  return (
                    <>
                      <span className="text-[11px] font-bold text-white/65">
                        {isAr ? 'إجمالي الإيرادات' : 'Total Revenue'}
                      </span>
                      <span className="text-base sm:text-lg font-extrabold text-emerald-300 font-mono-tabular mt-0.5">
                        {chartCurrency === 'usd'
                          ? formatUsd(incomeSourceData.total)
                          : formatSyp(incomeSourceData.total, isAr)}
                      </span>
                      {incomeSourceData.total === 0 && (
                        <span className="text-[10px] text-white/50 mt-0.5">
                          {isAr ? 'لا توجد إيرادات بعد' : 'No income yet'}
                        </span>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          </div>

          <div className="md:col-span-7 space-y-2.5">
            {incomeSourceData.slices.map((slice) => {
              const isActive = hoveredSliceKey === slice.key;
              return (
                <button
                  key={slice.key}
                  type="button"
                  onMouseEnter={() => setHoveredSliceKey(slice.key)}
                  onMouseLeave={() => setHoveredSliceKey(null)}
                  onClick={() =>
                    setHoveredSliceKey((prev) => (prev === slice.key ? null : slice.key))
                  }
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-start transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-white/10 border-emerald-400/45'
                      : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.07]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 font-bold text-white">
                      <span
                        className="w-3 h-3 rounded-xs shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span>{isAr ? slice.ar : slice.en}</span>
                    </span>
                    <div className="flex items-center gap-2.5 font-mono-tabular">
                      <span className="text-white/90 font-bold">
                        {chartCurrency === 'usd'
                          ? formatUsd(slice.value)
                          : formatSyp(slice.value, isAr)}
                      </span>
                      <span
                        className="min-w-[48px] text-end text-[11px] font-extrabold"
                        style={{ color: slice.color }}
                      >
                        {slice.pct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(slice.value > 0 ? 2 : 0, Math.min(100, slice.pct))}%`,
                        backgroundColor: slice.color,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Add Transaction Form */}
      <form
        onSubmit={(e) => void handleAddRecord(e)}
        className="rounded-2xl bg-white/5 border border-white/10 p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-extrabold text-white">
          <Plus className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>{isAr ? 'تسجيل معاملة مالية جديدة' : 'Record New Financial Transaction'}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'الفئة' : 'Category'}
            </label>
            <select
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value as FinancialCategory)}
              className="w-full h-10 px-3 rounded-xl bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
            >
              {(Object.keys(CATEGORY_META) as FinancialCategory[]).map((k) => (
                <option key={k} value={k}>
                  {isAr ? CATEGORY_META[k].ar : CATEGORY_META[k].en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'نوع المعاملة' : 'Type'}
            </label>
            <select
              value={recordType}
              onChange={(e) => setRecordType(e.target.value as FinancialRecordType)}
              className="w-full h-10 px-3 rounded-xl bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
            >
              <option value="income">{isAr ? 'إيراد محصّل / اشتراك' : 'Revenue / Income'}</option>
              <option value="expense">{isAr ? 'مصروف تشغيلي / بدل مسوقين' : 'Expense / Allowance'}</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'البيان / اسم الصيدلية أو الشركة' : 'Description / Partner Name'}
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isAr
                  ? 'مثال: اشتراك صيدلية الأمل - حلب (شهر 12)'
                  : 'e.g., Al-Amal Pharmacy subscription (Dec)'
              }
              className="w-full h-10 px-3 rounded-xl bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'التاريخ' : 'Date'}
            </label>
            <input
              type="date"
              required
              value={recordDate}
              onChange={(e) => setRecordDate(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#042316] border border-white/20 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'المبلغ بالدولار ($ USD)' : 'Amount (USD)'}
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={amountUsd}
              onChange={(e) => setAmountUsd(e.target.value)}
              placeholder="15"
              className="w-full h-10 px-3 rounded-xl bg-[#042316] border border-white/20 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'المبلغ بالليرة السورية الجديدة' : 'Amount (New SYP)'}
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={amountSyp}
              onChange={(e) => setAmountSyp(e.target.value)}
              placeholder="0"
              className="w-full h-10 px-3 rounded-xl bg-[#042316] border border-white/20 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'ملاحظات (اختياري)' : 'Notes (optional)'}
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isAr ? 'رقم الإيصال أو طريقة الدفع...' : 'Receipt or method...'}
              className="w-full h-10 px-3 rounded-xl bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
            />
          </div>
        </div>

        {formError && <p className="text-xs text-rose-300 font-bold">{formError}</p>}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[42px] px-5 py-2 rounded-xl gloss-emerald text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm hover:opacity-95"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>
              {submitting
                ? isAr
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : isAr
                  ? 'حفظ المعاملة المالية'
                  : 'Save Financial Record'}
            </span>
          </button>
        </div>
      </form>

      {/* Financial Ledger Table */}
      <div className="rounded-2xl bg-white/5 border border-white/10 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-extrabold text-white">
              {isAr ? 'جدول السجل المالي' : 'Financial Ledger'}
            </h4>
            <span className="text-xs font-mono-tabular text-white/60">
              ({filteredRecords.length})
            </span>
          </div>

          <div className="inline-flex rounded-xl bg-[#042316] border border-white/15 p-1 gap-0.5 text-[11px] font-bold">
            {(
              [
                { id: 'all', ar: 'الكل', en: 'All' },
                { id: 'income', ar: 'الإيرادات', en: 'Revenue' },
                { id: 'expense', ar: 'المصاريف', en: 'Expenses' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-3 py-1 rounded-lg cursor-pointer transition-colors ${
                  typeFilter === opt.id
                    ? 'gloss-emerald text-white'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {isAr ? opt.ar : opt.en}
              </button>
            ))}
          </div>
        </div>

        {loadingEntries && entries.length === 0 ? (
          <div className="py-8 text-center text-xs text-white/60">
            {isAr ? 'جاري تحميل السجل المالي...' : 'Loading financial ledger...'}
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="py-8 text-center text-xs text-white/60">
            {isAr
              ? 'لا توجد معاملات مالية مسجلة بعد — أضيفي أول اشتراك صيدلية أو عمولة أو مصروف تشغيلي من النموذج أعلاه.'
              : 'No financial records yet — add your first subscription, commission, or expense above.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-white/15 text-emerald-200">
                  <th className="py-2.5 px-3 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'البيان' : 'Description'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'الفئة' : 'Category'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'النوع' : 'Type'}</th>
                  <th className="py-2.5 px-3 text-end">{isAr ? 'الدولار ($)' : 'USD'}</th>
                  <th className="py-2.5 px-3 text-end">
                    {isAr ? 'ل.س جديدة' : 'New SYP'}
                  </th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'ملاحظات' : 'Notes'}</th>
                  <th className="py-2.5 px-3 text-end">{isAr ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredRecords.map((r) => {
                  const isIncome = r.recordType === 'income';
                  return (
                    <tr key={r.id} className="hover:bg-white/5 transition-colors">
                      <td className="py-2.5 px-3 font-mono-tabular text-white/80 whitespace-nowrap">
                        {r.recordDate}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-white">{r.title}</td>
                      <td className="py-2.5 px-3 text-white/80 whitespace-nowrap">
                        {isAr ? CATEGORY_META[r.category]?.ar : CATEGORY_META[r.category]?.en}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-bold ${
                            isIncome ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {isIncome
                            ? isAr
                              ? 'إيراد'
                              : 'Income'
                            : isAr
                              ? 'مصروف'
                              : 'Expense'}
                        </span>
                      </td>
                      <td
                        className={`py-2.5 px-3 text-end font-mono-tabular font-bold whitespace-nowrap ${
                          isIncome ? 'text-emerald-200' : 'text-rose-200'
                        }`}
                      >
                        {formatUsd(r.amountUsd)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-end font-mono-tabular whitespace-nowrap ${
                          isIncome ? 'text-emerald-100' : 'text-rose-100'
                        }`}
                      >
                        {formatSyp(r.amountSyp, isAr)}
                      </td>
                      <td className="py-2.5 px-3 text-white/65 max-w-[180px] truncate">
                        {r.notes || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-end whitespace-nowrap">
                        {confirmDeleteId === r.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDeleteRecord(r.id)}
                              className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                            >
                              {isAr ? 'تأكيد' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white/80 text-[10px] font-bold cursor-pointer"
                            >
                              {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(r.id)}
                            aria-label={isAr ? 'حذف المعاملة' : 'Delete record'}
                            className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Interactive Financial Calculators & Dynamic Pricing (strictly inside AdminFinanceTab) */}
      <AdminFinancialCalculators
        lang={lang}
        financialRecords={entries}
        exchangeRateSyp={exchangeRateSyp}
      />
    </div>
  );
};
