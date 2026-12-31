import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Loader2,
  Lock,
  Percent,
  PlusCircle,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { FinancialCategory, FinancialRecord, Language } from '../types';
import { PortalAccessGrant } from './AuthorizedAccessPortalModal';
import { AccreditationRequestsReviewPanel } from './AccreditationRequestsReviewPanel';

type ServerEntryCategory =
  | 'pharmacy_subscription'
  | 'merchant_subscription'
  | 'solar_commission'
  | 'irrigation_commission'
  | 'accreditation_fee'
  | 'operating_expense'
  | 'marketer_allowance'
  | 'other_income'
  | 'other_expense';

interface ServerFinancialEntry {
  id: string;
  recordType: 'income' | 'expense';
  category: ServerEntryCategory;
  title: string;
  amount: number;
  currency: 'USD' | 'SYP';
  recordDate: string;
  notes: string;
  createdByCategory: 'admin' | 'studies_partner';
  createdAt: string;
}

interface BaseCommissionRates {
  merchantPct: number;
  solarPct: number;
  irrigationPct: number;
  pharmacyPct: number;
  accreditationFeeUsd: number;
  updatedAt?: string;
  updatedByCategory?: 'admin' | 'system';
}

interface FinancialModelOperationsPanelProps {
  lang: Language;
  portalGrant: PortalAccessGrant | null;
  isSuperAdmin: boolean;
  firestoreFinancialRecords?: FinancialRecord[];
  onRequestAdminPortal?: () => void;
}

const DEFAULT_RATES: BaseCommissionRates = {
  merchantPct: 3,
  solarPct: 4,
  irrigationPct: 4,
  pharmacyPct: 5,
  accreditationFeeUsd: 25,
};

const CATEGORY_OPTIONS: {
  id: ServerEntryCategory;
  ar: string;
  en: string;
  defaultType: 'income' | 'expense';
}[] = [
  { id: 'accreditation_fee', ar: 'رسوم اعتماد وتوثيق', en: 'Accreditation Fee', defaultType: 'income' },
  { id: 'merchant_subscription', ar: 'اشتراك / عمولة تاجر', en: 'Merchant Subscription / Comm', defaultType: 'income' },
  { id: 'pharmacy_subscription', ar: 'اشتراك صيدلية زراعية', en: 'Pharmacy Subscription', defaultType: 'income' },
  { id: 'solar_commission', ar: 'عمولة طاقة شمسية', en: 'Solar Commission', defaultType: 'income' },
  { id: 'irrigation_commission', ar: 'عمولة أنظمة ري', en: 'Irrigation Commission', defaultType: 'income' },
  { id: 'other_income', ar: 'إيراد آخر', en: 'Other Income', defaultType: 'income' },
  { id: 'operating_expense', ar: 'مصروف تشغيلي', en: 'Operating Expense', defaultType: 'expense' },
  { id: 'marketer_allowance', ar: 'بدل مواصلات / تسويق', en: 'Marketer Allowance', defaultType: 'expense' },
  { id: 'other_expense', ar: 'مصروف آخر', en: 'Other Expense', defaultType: 'expense' },
];

function mapToFirestoreCategory(
  cat: ServerEntryCategory,
  type: 'income' | 'expense'
): FinancialCategory {
  if (cat === 'accreditation_fee') return 'other_income';
  if (cat === 'other_expense') return 'operating_expense';
  if (type === 'expense' && (cat === 'other_income' || cat === 'merchant_subscription' || cat === 'pharmacy_subscription' || cat === 'solar_commission' || cat === 'irrigation_commission')) {
    return 'operating_expense';
  }
  return cat as FinancialCategory;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export const FinancialModelOperationsPanel: React.FC<FinancialModelOperationsPanelProps> = ({
  lang,
  portalGrant,
  isSuperAdmin,
  firestoreFinancialRecords = [],
  onRequestAdminPortal,
}) => {
  const isAr = lang === 'ar';
  const hasValidPortalToken = Boolean(
    portalGrant &&
      portalGrant.expiresAt > Date.now() &&
      (portalGrant.category === 'admin' || portalGrant.category === 'studies_partner')
  );
  const isPortalAdmin = hasValidPortalToken && portalGrant?.category === 'admin';
  const isFinancialOfficer = hasValidPortalToken && portalGrant?.category === 'studies_partner';
  const canEnterLedger = isPortalAdmin || isFinancialOfficer || isSuperAdmin;
  const canEditBaseCommissions = isPortalAdmin;

  const [serverEntries, setServerEntries] = useState<ServerFinancialEntry[]>([]);
  const [rates, setRates] = useState<BaseCommissionRates>(DEFAULT_RATES);
  const [rateDraft, setRateDraft] = useState<BaseCommissionRates>(DEFAULT_RATES);
  const [loading, setLoading] = useState(false);

  // Entry form state
  const [recordType, setRecordType] = useState<'income' | 'expense'>('income');
  const [category, setCategory] = useState<ServerEntryCategory>('accreditation_fee');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'SYP'>('USD');
  const [recordDate, setRecordDate] = useState(getTodayIso());
  const [notes, setNotes] = useState('');

  const [savingEntry, setSavingEntry] = useState(false);
  const [savingRates, setSavingRates] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const loadServerState = useCallback(async () => {
    if (!hasValidPortalToken || !portalGrant?.token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/financial-model/state', {
        headers: { Authorization: `Bearer ${portalGrant.token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        entries?: ServerFinancialEntry[];
        baseCommissions?: BaseCommissionRates;
      };
      if (data.ok) {
        if (Array.isArray(data.entries)) setServerEntries(data.entries);
        if (data.baseCommissions) {
          setRates(data.baseCommissions);
          setRateDraft(data.baseCommissions);
        }
      }
    } catch {
      // Keep UI usable even if transient error
    } finally {
      setLoading(false);
    }
  }, [hasValidPortalToken, portalGrant?.token]);

  useEffect(() => {
    void loadServerState();
  }, [loadServerState]);

  // Unified display list (server portal entries + Firestore records if Super Admin)
  const combinedEntries = useMemo(() => {
    const items: Array<{
      id: string;
      source: 'server' | 'firestore';
      recordType: 'income' | 'expense';
      category: string;
      title: string;
      amount: number;
      currency: 'USD' | 'SYP';
      recordDate: string;
      notes: string;
      createdByCategory: 'admin' | 'studies_partner';
    }> = [];

    for (const e of serverEntries) {
      items.push({
        id: e.id,
        source: 'server',
        recordType: e.recordType,
        category: e.category,
        title: e.title,
        amount: e.amount,
        currency: e.currency,
        recordDate: e.recordDate,
        notes: e.notes,
        createdByCategory: e.createdByCategory,
      });
    }

    if (isSuperAdmin && firestoreFinancialRecords.length > 0) {
      for (const r of firestoreFinancialRecords) {
        const isUsd = r.amountUsd > 0;
        items.push({
          id: r.id,
          source: 'firestore',
          recordType: r.recordType,
          category: r.category,
          title: r.title,
          amount: isUsd ? r.amountUsd : r.amountSyp,
          currency: isUsd ? 'USD' : 'SYP',
          recordDate: r.recordDate,
          notes: r.notes || '',
          createdByCategory: 'admin',
        });
      }
    }

    return items.sort((a, b) => (b.recordDate || '').localeCompare(a.recordDate || ''));
  }, [serverEntries, isSuperAdmin, firestoreFinancialRecords]);

  const totals = useMemo(() => {
    let incomeUsd = 0;
    let expenseUsd = 0;
    let incomeSyp = 0;
    let expenseSyp = 0;
    for (const item of combinedEntries) {
      if (item.currency === 'USD') {
        if (item.recordType === 'income') incomeUsd += item.amount;
        else expenseUsd += item.amount;
      } else {
        if (item.recordType === 'income') incomeSyp += item.amount;
        else expenseSyp += item.amount;
      }
    }
    return {
      incomeUsd,
      expenseUsd,
      netUsd: incomeUsd - expenseUsd,
      incomeSyp,
      expenseSyp,
      netSyp: incomeSyp - expenseSyp,
    };
  }, [combinedEntries]);

  const fmtNum = (n: number, dec = 2) =>
    new Intl.NumberFormat('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n);

  const getCategoryLabel = (catId: string) => {
    const found = CATEGORY_OPTIONS.find((c) => c.id === catId);
    if (found) return isAr ? found.ar : found.en;
    if (catId === 'marketing_expense') return isAr ? 'مصروف تسويق' : 'Marketing Expense';
    if (catId === 'hosting_expense') return isAr ? 'استضافة وتقنية' : 'Hosting Expense';
    return isAr ? 'بند مالي' : 'Entry';
  };

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const cleanTitle = title.trim();
    const numericAmount = Number(amount);

    if (cleanTitle.length < 2) {
      setFeedback({
        kind: 'error',
        text: isAr ? 'يرجى إدخال بيان/وصف القيد (حرفان على الأقل).' : 'Please enter a valid title.',
      });
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFeedback({
        kind: 'error',
        text: isAr ? 'يرجى إدخال مبلغ صحيح أكبر من صفر.' : 'Please enter a positive amount.',
      });
      return;
    }

    setSavingEntry(true);
    try {
      if (hasValidPortalToken && portalGrant?.token) {
        const res = await fetch('/api/financial-model/entries', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${portalGrant.token}`,
          },
          body: JSON.stringify({
            recordType,
            category,
            title: cleanTitle,
            amount: numericAmount,
            currency,
            recordDate,
            notes: notes.trim(),
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          entry?: ServerFinancialEntry;
          reason?: string;
        };
        if (!res.ok || !data.ok || !data.entry) {
          setFeedback({
            kind: 'error',
            text: isAr ? 'تعذر حفظ القيد المالي. تحقق من الصلاحية والبيانات.' : 'Failed to save entry.',
          });
          return;
        }
        setServerEntries((prev) => [data.entry!, ...prev]);
      } else if (isSuperAdmin) {
        const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(recordDate) ? recordDate : getTodayIso();
        await addDoc(collection(db, 'financialRecords'), {
          recordType,
          category: mapToFirestoreCategory(category, recordType),
          title: cleanTitle.slice(0, 160),
          amountUsd: currency === 'USD' ? Math.round(numericAmount * 100) / 100 : 0,
          amountSyp: currency === 'SYP' ? Math.round(numericAmount) : 0,
          monthKey: safeDate.slice(0, 7),
          recordDate: safeDate,
          currencyNote: currency,
          notes: notes.trim().slice(0, 400),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        setFeedback({
          kind: 'error',
          text: isAr
            ? 'يرجى تسجيل الدخول برمز صلاحية الإدارة المالية أو الإدارة العليا.'
            : 'Please sign in with Financial Management or Senior Admin access code.',
        });
        return;
      }

      setTitle('');
      setAmount('');
      setNotes('');
      setFeedback({
        kind: 'success',
        text: isAr
          ? `تم تسجيل ${recordType === 'income' ? 'الإيراد' : 'المصروف'} بنجاح.`
          : `${recordType === 'income' ? 'Income' : 'Expense'} recorded successfully.`,
      });
    } catch (err) {
      if (!hasValidPortalToken && isSuperAdmin) {
        handleFirestoreError(err, OperationType.CREATE, 'financialRecords');
      }
      setFeedback({
        kind: 'error',
        text: isAr ? 'حدث خطأ أثناء حفظ القيد المالي.' : 'Error saving financial record.',
      });
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDeleteEntry = async (item: {
    id: string;
    source: 'server' | 'firestore';
    createdByCategory: 'admin' | 'studies_partner';
  }) => {
    setFeedback(null);
    setDeletingId(item.id);
    try {
      if (item.source === 'server' && hasValidPortalToken && portalGrant?.token) {
        const res = await fetch(`/api/financial-model/entries/${encodeURIComponent(item.id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${portalGrant.token}` },
        });
        if (!res.ok) {
          setFeedback({
            kind: 'error',
            text: isAr
              ? 'لا تملك صلاحية حذف قيود الإدارة العليا.'
              : 'You cannot delete Senior Admin entries.',
          });
          return;
        }
        setServerEntries((prev) => prev.filter((e) => e.id !== item.id));
      } else if (item.source === 'firestore' && isSuperAdmin) {
        await deleteDoc(doc(db, 'financialRecords', item.id));
      }
      setFeedback({
        kind: 'success',
        text: isAr ? 'تم حذف القيد المالي.' : 'Entry deleted.',
      });
    } catch (err) {
      if (item.source === 'firestore' && isSuperAdmin) {
        handleFirestoreError(err, OperationType.DELETE, `financialRecords/${item.id}`);
      }
      setFeedback({
        kind: 'error',
        text: isAr ? 'تعذر حذف القيد.' : 'Unable to delete entry.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditBaseCommissions || !portalGrant?.token) return;
    setFeedback(null);
    setSavingRates(true);
    try {
      const res = await fetch('/api/financial-model/commissions', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${portalGrant.token}`,
        },
        body: JSON.stringify(rateDraft),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        baseCommissions?: BaseCommissionRates;
        reason?: string;
      };
      if (!res.ok || !data.ok || !data.baseCommissions) {
        setFeedback({
          kind: 'error',
          text: isAr
            ? 'تعديل نسب العمولات الأساسية محصور بالإدارة العليا فقط.'
            : 'Editing base commission rates is restricted to Senior Admin only.',
        });
        return;
      }
      setRates(data.baseCommissions);
      setRateDraft(data.baseCommissions);
      setFeedback({
        kind: 'success',
        text: isAr
          ? 'تم تحديث وحفظ نسب العمولات الأساسية بنجاح (صلاحية الإدارة العليا).'
          : 'Base commission rates updated successfully.',
      });
    } catch {
      setFeedback({
        kind: 'error',
        text: isAr ? 'تعذر الاتصال بالخادم لحفظ النسب.' : 'Unable to reach server.',
      });
    } finally {
      setSavingRates(false);
    }
  };

  const commissionFields: {
    key: keyof Omit<BaseCommissionRates, 'updatedAt' | 'updatedByCategory'>;
    labelAr: string;
    labelEn: string;
    suffix: string;
    max: number;
  }[] = [
    { key: 'merchantPct', labelAr: 'عمولة التجار والبورصة', labelEn: 'Merchant & Exchange', suffix: '%', max: 50 },
    { key: 'solarPct', labelAr: 'عمولة الطاقة الشمسية', labelEn: 'Solar Referrals', suffix: '%', max: 50 },
    { key: 'irrigationPct', labelAr: 'عمولة أنظمة الري', labelEn: 'Irrigation Systems', suffix: '%', max: 50 },
    { key: 'pharmacyPct', labelAr: 'عمولة الصيدليات الزراعية', labelEn: 'Agri-Pharmacies', suffix: '%', max: 50 },
    { key: 'accreditationFeeUsd', labelAr: 'رسوم الاعتماد المرجعية', labelEn: 'Accreditation Fee', suffix: '$', max: 50000 },
  ];

  return (
    <div
      id="financial-model-operations"
      className="rounded-3xl bg-white border border-emerald-700/20 shadow-sm overflow-hidden"
    >
      {/* Header */}
      <div className="bg-gradient-to-br from-[#052E1C] via-[#0B2217] to-[#041D12] px-5 sm:px-6 py-5 text-white flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/30">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-400/15 border border-amber-300/40 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white">
              {isAr
                ? 'لوحة الإدارة المالية: الإيرادات والمصاريف ونسب العمولات الأساسية'
                : 'Financial Model Operations: Revenue, Expenses & Base Commissions'}
            </h2>
            <p className="text-xs text-emerald-200/85 mt-0.5 leading-relaxed">
              {isAr
                ? 'إدارة النموذج المالي، المحاسبة، متابعة العمولات ورسوم الاعتماد.'
                : 'Manage financial model, accounting, commission tracking, and accreditation fees.'}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold border border-amber-300/40 bg-amber-400/15 text-amber-200 whitespace-nowrap">
          {canEditBaseCommissions ? (
            <>
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{isAr ? 'الإدارة العليا · صلاحية كاملة' : 'Senior Admin · Full Access'}</span>
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5" />
              <span>
                {isAr
                  ? 'الإدارة المالية · إدخال القيود (النسب مقفلة)'
                  : 'Financial Mgmt · Entry Only'}
              </span>
            </>
          )}
        </span>
      </div>

      <div className="p-5 sm:p-6 space-y-6">
        {/* KPI Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/80 p-4">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
              <span>{isAr ? 'إجمالي الإيرادات' : 'Total Revenue'}</span>
              <ArrowUpCircle className="w-4 h-4 text-emerald-700" />
            </div>
            <div dir="ltr" className="text-2xl font-extrabold font-mono-tabular text-[#052E1C] mt-2 text-start">
              ${fmtNum(totals.incomeUsd)}
            </div>
            {totals.incomeSyp > 0 && (
              <div className="text-[11px] font-mono-tabular font-semibold text-emerald-800/80 mt-0.5">
                + {fmtNum(totals.incomeSyp, 0)} {isAr ? 'ل.س' : 'SYP'}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-rose-50/70 border border-rose-200/80 p-4">
            <div className="flex items-center justify-between text-xs font-bold text-rose-900">
              <span>{isAr ? 'إجمالي المصاريف' : 'Total Expenses'}</span>
              <ArrowDownCircle className="w-4 h-4 text-rose-700" />
            </div>
            <div dir="ltr" className="text-2xl font-extrabold font-mono-tabular text-rose-950 mt-2 text-start">
              ${fmtNum(totals.expenseUsd)}
            </div>
            {totals.expenseSyp > 0 && (
              <div className="text-[11px] font-mono-tabular font-semibold text-rose-800/80 mt-0.5">
                + {fmtNum(totals.expenseSyp, 0)} {isAr ? 'ل.س' : 'SYP'}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[#FBF9F5] border border-amber-300/70 p-4">
            <div className="flex items-center justify-between text-xs font-bold text-[#052E1C]">
              <span>{isAr ? 'صافي التدفق المالي' : 'Net Balance'}</span>
              <Wallet className="w-4 h-4 text-amber-700" />
            </div>
            <div
              dir="ltr"
              className={`text-2xl font-extrabold font-mono-tabular mt-2 text-start ${
                totals.netUsd >= 0 ? 'text-emerald-800' : 'text-rose-700'
              }`}
            >
              {totals.netUsd >= 0 ? '' : '-'}${fmtNum(Math.abs(totals.netUsd))}
            </div>
            {(totals.incomeSyp > 0 || totals.expenseSyp > 0) && (
              <div className="text-[11px] font-mono-tabular font-semibold text-[#052E1C]/70 mt-0.5">
                {fmtNum(totals.netSyp, 0)} {isAr ? 'ل.س' : 'SYP'}
              </div>
            )}
          </div>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div
            role="status"
            className={`rounded-xl px-4 py-3 text-xs font-bold flex items-center gap-2 border ${
              feedback.kind === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {feedback.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Base Commission Rates Card — EDITABLE STRICTLY BY SENIOR ADMIN */}
        <form
          onSubmit={(e) => void handleSaveRates(e)}
          className="rounded-2xl bg-[#FBF9F5] border border-[#052E1C]/12 p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Percent className="w-4 h-4 text-amber-700 shrink-0" />
              <h3 className="text-sm font-extrabold text-[#052E1C]">
                {isAr
                  ? 'نسب العمولات الأساسية ورسوم الاعتماد المرجعية'
                  : 'Base Commission Rates & Reference Accreditation Fee'}
              </h3>
            </div>
            {!canEditBaseCommissions && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 text-[11px] font-extrabold">
                <Lock className="w-3 h-3 shrink-0" />
                <span>
                  {isAr
                    ? 'تعديل النسب محصور بالإدارة العليا فقط'
                    : 'Senior Admin Only'}
                </span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {commissionFields.map((f) => (
              <div
                key={f.key}
                className={`rounded-xl border p-3 ${
                  canEditBaseCommissions
                    ? 'bg-white border-emerald-500/35'
                    : 'bg-white/70 border-[#052E1C]/10'
                }`}
              >
                <label
                  htmlFor={`comm-rate-${f.key}`}
                  className="block text-[11px] font-bold text-[#052E1C]/75 mb-1.5"
                >
                  {isAr ? f.labelAr : f.labelEn}
                </label>
                <div className="flex items-center gap-1.5" dir="ltr">
                  <input
                    id={`comm-rate-${f.key}`}
                    type="number"
                    min="0"
                    max={f.max}
                    step="0.1"
                    disabled={!canEditBaseCommissions}
                    value={canEditBaseCommissions ? rateDraft[f.key] : rates[f.key]}
                    onChange={(e) =>
                      setRateDraft((prev) => ({
                        ...prev,
                        [f.key]: Math.max(0, Math.min(f.max, Number(e.target.value) || 0)),
                      }))
                    }
                    className={`w-full h-9 rounded-lg border px-2.5 text-sm font-extrabold font-mono-tabular focus:outline-none ${
                      canEditBaseCommissions
                        ? 'bg-white border-[#052E1C]/20 text-[#052E1C] focus:ring-2 focus:ring-emerald-600'
                        : 'bg-[#F3EFE6]/70 border-[#052E1C]/10 text-[#052E1C]/65 cursor-not-allowed'
                    }`}
                  />
                  <span className="text-xs font-extrabold text-emerald-800 shrink-0">
                    {f.suffix}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] font-medium text-[#052E1C]/65">
              {canEditBaseCommissions
                ? isAr
                  ? 'يمكنك تعديل نسب العمولات الأساسية بصفتك الإدارة العليا وسيتم حفظها على الخادم.'
                  : 'As Senior Admin, you can update and persist base commission rates.'
                : isAr
                  ? 'لأغراض الحوكمة المالية، يمكن لمسؤول الإدارة المالية الاطلاع على النسب الأساسية وإدخال الإيرادات والمصاريف فقط دون تعديل هذه النسب.'
                  : 'Financial Management can view base rates and record revenue/expenses, while editing base rates is locked to Senior Admin.'}
            </span>

            {canEditBaseCommissions ? (
              <button
                type="submit"
                disabled={savingRates}
                className="h-9 px-4 rounded-xl gloss-emerald text-white text-xs font-extrabold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60 cursor-pointer shrink-0"
              >
                {savingRates ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                )}
                <span>{isAr ? 'حفظ نسب العمولات الأساسية' : 'Save Base Rates'}</span>
              </button>
            ) : (
              isSuperAdmin &&
              onRequestAdminPortal && (
                <button
                  type="button"
                  onClick={onRequestAdminPortal}
                  className="h-9 px-3.5 rounded-xl border border-amber-400/60 bg-amber-50 hover:bg-amber-100 text-[#052E1C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-700" />
                  <span>
                    {isAr
                      ? 'فتح تعديل النسب برمز الإدارة العليا'
                      : 'Unlock Rate Editing'}
                  </span>
                </button>
              )
            )}
          </div>
        </form>

        {/* Revenue & Expense Entry Form */}
        {canEnterLedger && (
          <form
            onSubmit={(e) => void handleAddEntry(e)}
            className="rounded-2xl bg-white border border-[#052E1C]/15 p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#052E1C]">
              <PlusCircle className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {isAr ? 'إدخال إيراد أو مصروف جديد' : 'Record New Revenue or Expense'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#052E1C]/75 mb-1">
                  {isAr ? 'نوع القيد' : 'Type'}
                </label>
                <select
                  value={recordType}
                  onChange={(e) => setRecordType(e.target.value as 'income' | 'expense')}
                  className="w-full h-10 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] px-3 text-xs font-bold text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="income">{isAr ? 'إيراد (+)' : 'Revenue (+)'}</option>
                  <option value="expense">{isAr ? 'مصروف (−)' : 'Expense (−)'}</option>
                </select>
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-bold text-[#052E1C]/75 mb-1">
                  {isAr ? 'البند / التصنيف' : 'Category'}
                </label>
                <select
                  value={category}
                  onChange={(e) => {
                    const nextCat = e.target.value as ServerEntryCategory;
                    setCategory(nextCat);
                    const found = CATEGORY_OPTIONS.find((c) => c.id === nextCat);
                    if (found) setRecordType(found.defaultType);
                  }}
                  className="w-full h-10 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] px-3 text-xs font-bold text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {isAr ? opt.ar : opt.en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#052E1C]/75 mb-1">
                  {isAr ? 'المبلغ' : 'Amount'}
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  dir="ltr"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-10 rounded-xl border border-[#052E1C]/20 bg-white px-3 text-xs font-bold font-mono-tabular text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#052E1C]/75 mb-1">
                  {isAr ? 'العملة' : 'Currency'}
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'USD' | 'SYP')}
                  className="w-full h-10 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] px-3 text-xs font-bold text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="USD">USD ($)</option>
                  <option value="SYP">{isAr ? 'ل.س جديدة' : 'SYP'}</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#052E1C]/75 mb-1">
                  {isAr ? 'التاريخ' : 'Date'}
                </label>
                <input
                  type="date"
                  dir="ltr"
                  value={recordDate}
                  onChange={(e) => setRecordDate(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#052E1C]/20 bg-white px-3 text-xs font-bold font-mono-tabular text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label className="block text-[11px] font-bold text-[#052E1C]/75 mb-1">
                  {isAr ? 'البيان / الوصف' : 'Description'}
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: رسوم اعتماد شركة طاقة شمسية — حمص'
                      : 'e.g., Solar partner accreditation fee'
                  }
                  className="w-full h-10 rounded-xl border border-[#052E1C]/20 bg-white px-3 text-xs font-semibold text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[11px] font-bold text-[#052E1C]/75 mb-1">
                  {isAr ? 'ملاحظات (اختياري)' : 'Notes (optional)'}
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={isAr ? 'مرجع الحوالة أو ملاحظة محاسبية' : 'Transfer reference or note'}
                  className="w-full h-10 rounded-xl border border-[#052E1C]/20 bg-white px-3 text-xs font-semibold text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={savingEntry}
                  className="w-full h-10 rounded-xl gloss-emerald text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  {savingEntry ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <PlusCircle className="w-4 h-4 text-emerald-200" />
                  )}
                  <span>{isAr ? 'حفظ القيد المالي' : 'Save Entry'}</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Ledger Table */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-extrabold text-[#052E1C]">
              {isAr ? 'سجل الإيرادات والمصاريف المسجلة' : 'Recorded Revenue & Expense Ledger'}
            </h3>
            {loading && <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />}
          </div>

          {combinedEntries.length === 0 ? (
            <div className="rounded-2xl bg-[#FBF9F5] border border-dashed border-[#052E1C]/20 p-6 text-center text-xs font-semibold text-[#052E1C]/65">
              {isAr
                ? 'لا توجد قيود مالية مسجلة في النموذج بعد. أضف أول إيراد أو مصروف من النموذج أعلاه.'
                : 'No financial entries recorded yet. Add your first income or expense above.'}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#052E1C]/12">
              <table className="w-full text-start text-xs">
                <thead className="bg-[#052E1C] text-white">
                  <tr>
                    <th className="px-3.5 py-2.5 text-start font-bold whitespace-nowrap">{isAr ? 'التاريخ' : 'Date'}</th>
                    <th className="px-3.5 py-2.5 text-start font-bold whitespace-nowrap">{isAr ? 'النوع' : 'Type'}</th>
                    <th className="px-3.5 py-2.5 text-start font-bold whitespace-nowrap">{isAr ? 'البند' : 'Category'}</th>
                    <th className="px-3.5 py-2.5 text-start font-bold">{isAr ? 'البيان' : 'Description'}</th>
                    <th className="px-3.5 py-2.5 text-start font-bold whitespace-nowrap">{isAr ? 'المبلغ' : 'Amount'}</th>
                    <th className="px-3.5 py-2.5 text-start font-bold whitespace-nowrap">{isAr ? 'إجراء' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#052E1C]/10 bg-white">
                  {combinedEntries.map((item) => {
                    const canDelete =
                      (item.source === 'firestore' && isSuperAdmin) ||
                      (item.source === 'server' &&
                        (isPortalAdmin || (isFinancialOfficer && item.createdByCategory === 'studies_partner')));
                    return (
                      <tr key={`${item.source}-${item.id}`} className="hover:bg-[#FBF9F5]">
                        <td dir="ltr" className="px-3.5 py-2.5 font-mono-tabular text-[#052E1C]/75 whitespace-nowrap">
                          {item.recordDate}
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                              item.recordType === 'income'
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-rose-100 text-rose-900'
                            }`}
                          >
                            {item.recordType === 'income'
                              ? isAr
                                ? 'إيراد'
                                : 'Income'
                              : isAr
                                ? 'مصروف'
                                : 'Expense'}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold text-[#052E1C]/80 whitespace-nowrap">
                          {getCategoryLabel(item.category)}
                        </td>
                        <td className="px-3.5 py-2.5 font-bold text-[#052E1C]">
                          <div>{item.title}</div>
                          {item.notes && (
                            <div className="text-[10px] font-medium text-[#052E1C]/60 mt-0.5">
                              {item.notes}
                            </div>
                          )}
                        </td>
                        <td
                          dir="ltr"
                          className={`px-3.5 py-2.5 font-mono-tabular font-extrabold whitespace-nowrap ${
                            item.recordType === 'income' ? 'text-emerald-800' : 'text-rose-800'
                          }`}
                        >
                          {item.currency === 'USD'
                            ? `$${fmtNum(item.amount)}`
                            : `${fmtNum(item.amount, 0)} SYP`}
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          {canDelete ? (
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => void handleDeleteEntry(item)}
                              aria-label={isAr ? 'حذف القيد' : 'Delete entry'}
                              className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                            >
                              {deletingId === item.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : (
                            <span
                              title={isAr ? 'قيد الإدارة العليا (محمي)' : 'Admin entry (locked)'}
                              className="inline-flex items-center justify-center p-1.5 text-[#052E1C]/40"
                            >
                              <Lock className="w-3.5 h-3.5" />
                            </span>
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

        {/* Submitted Accreditation Applications & Receipts Review */}
        <AccreditationRequestsReviewPanel
          lang={lang}
          portalGrant={portalGrant}
          theme="light"
          onRequestPortalUnlock={onRequestAdminPortal}
          onFeePosted={() => void loadServerState()}
        />
      </div>
    </div>
  );
};
