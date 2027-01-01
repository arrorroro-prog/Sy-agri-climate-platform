import React, { useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BatteryCharging,
  Check,
  CheckCircle2,
  ClipboardCopy,
  DollarSign,
  Download,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sun,
  Trash2,
  Zap,
} from 'lucide-react';
import { DealTicketRecord, ElsoLeadRecord, ElsoLeadStatus, Language } from '../types';
import { getGovernorateById } from '../data/syriaData';
import { ELSO_APPLICATIONS } from '../data/elsoDataset';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';
import { downloadCsvUtf8Bom, getDamascusDateStamp } from '../utils/csvExport';
import { AdminQuickDealPublisher } from './AdminQuickDealPublisher';

interface AdminElsoLeadsTabProps {
  lang: Language;
  elsoLeads: ElsoLeadRecord[];
  dealTickets?: DealTicketRecord[];
  exchangeRateSyp?: number;
  onSaveExchangeRateSyp?: (nextRate: number) => Promise<void>;
  onStatusMessage: (msg: string) => void;
}

const DEFAULT_EXCHANGE_RATE_NEW_SYP = 145;

const STATUS_META: Record<
  ElsoLeadStatus,
  { ar: string; en: string; badgeClass: string }
> = {
  new: {
    ar: 'جديد',
    en: 'New',
    badgeClass: 'bg-amber-400/20 text-amber-200 border-amber-400/45',
  },
  referred: {
    ar: 'مُحال لشركة الطاقة',
    en: 'Referred to Solar Co.',
    badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/45',
  },
  contracted: {
    ar: 'تم التعاقد — بانتظار التحصيل',
    en: 'Contracted — Pending',
    badgeClass: 'bg-violet-500/20 text-violet-200 border-violet-400/45',
  },
  commission_collected: {
    ar: 'تم تحصيل العمولة ✅',
    en: 'Commission Collected ✅',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45',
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
  const d = parts.find((p) => p.type === 'day')?.value || '20';
  return `${y}-${m}-${d}`;
}

function getTimestampMs(val: unknown): number {
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function formatUsd(val: number): string {
  return `$${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: val % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(val)}`;
}

function formatSyp(val: number, isAr: boolean): string {
  return `${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(Math.round(val))} ${isAr ? 'ل.س جديدة' : 'New SYP'}`;
}

export const AdminElsoLeadsTab: React.FC<AdminElsoLeadsTabProps> = ({
  lang,
  elsoLeads,
  dealTickets = [],
  exchangeRateSyp,
  onSaveExchangeRateSyp,
  onStatusMessage,
}) => {
  const isAr = lang === 'ar';
  const [statusFilter, setStatusFilter] = useState<'all' | ElsoLeadStatus>('all');
  const [copiedLeadId, setCopiedLeadId] = useState<string | null>(null);
  const [busyLeadId, setBusyLeadId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [contractDrafts, setContractDrafts] = useState<Record<string, string>>({});
  const [savingRate, setSavingRate] = useState(false);

  // Synced directly from central Firestore document `appSettings/dataHub` (no localStorage)
  const [exchangeRateInput, setExchangeRateInput] = useState<string>(() => {
    if (typeof exchangeRateSyp === 'number' && Number.isFinite(exchangeRateSyp) && exchangeRateSyp > 0) {
      return String(exchangeRateSyp);
    }
    return String(DEFAULT_EXCHANGE_RATE_NEW_SYP);
  });

  React.useEffect(() => {
    if (typeof exchangeRateSyp === 'number' && Number.isFinite(exchangeRateSyp) && exchangeRateSyp > 0) {
      setExchangeRateInput(String(exchangeRateSyp));
    }
  }, [exchangeRateSyp]);

  const exchangeRate = useMemo(() => {
    const parsed = Number(exchangeRateInput);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 1_000_000) return parsed;
    if (typeof exchangeRateSyp === 'number' && Number.isFinite(exchangeRateSyp) && exchangeRateSyp > 0) {
      return exchangeRateSyp;
    }
    return DEFAULT_EXCHANGE_RATE_NEW_SYP;
  }, [exchangeRateInput, exchangeRateSyp]);

  const handleExchangeRateChange = (val: string) => {
    setExchangeRateInput(val);
  };

  const handlePublishRate = async () => {
    setSavingRate(true);
    try {
      if (onSaveExchangeRateSyp) {
        await onSaveExchangeRateSyp(exchangeRate);
      } else {
        await updateDoc(doc(db, 'appSettings', 'dataHub'), {
          exchangeRateSyp: exchangeRate,
          updatedAt: serverTimestamp(),
        });
        onStatusMessage(
          isAr
            ? `تم تحديث سعر الصرف المركزي في appSettings/dataHub إلى ${exchangeRate.toLocaleString('en-US')} ل.س جديدة/$.`
            : `Updated central exchange rate in appSettings/dataHub to ${exchangeRate} New SYP/$.`
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appSettings/dataHub');
    } finally {
      setSavingRate(false);
    }
  };

  const sortedLeads = useMemo(() => {
    return [...elsoLeads]
      .filter((l) => (statusFilter === 'all' ? true : l.status === statusFilter))
      .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
  }, [elsoLeads, statusFilter]);

  const kpis = useMemo(() => {
    let newCount = 0;
    let activeCount = 0;
    let collectedUsd = 0;
    let collectedSyp = 0;
    let totalKw = 0;

    for (const l of elsoLeads) {
      totalKw += Number(l.systemKw) || 0;
      if (l.status === 'new') newCount += 1;
      if (l.status === 'referred' || l.status === 'contracted') activeCount += 1;
      if (l.status === 'commission_collected' || l.postedToFinance) {
        collectedUsd += Number(l.commissionUsd) || 0;
        collectedSyp += Number(l.commissionSyp) || 0;
      }
    }

    return {
      total: elsoLeads.length,
      newCount,
      activeCount,
      collectedUsd,
      collectedSyp,
      totalKw: Number(totalKw.toFixed(1)),
    };
  }, [elsoLeads]);

  const buildReferralNotice = (lead: ElsoLeadRecord): string => {
    const gov = getGovernorateById(lead.governorateId);
    const appMeta =
      ELSO_APPLICATIONS[lead.applicationType] || ELSO_APPLICATIONS.greenhouse_heating;
    const regionLabel = lead.regionName
      ? `${gov.nameAr} — ${lead.regionName}`
      : gov.nameAr;

    return [
      `📋 إشعار إحالة رسمي — منصة الزراعة الذكية والتنبؤ المناخي (ELSO)`,
      `━━━━━━━━━━━━━━━━━━`,
      `🔖 رقم الإحالة المرجعي: ${lead.referralCode}`,
      `📅 تاريخ الطلب: ${lead.requestDate}`,
      `👤 اسم المزارع: ${lead.farmerName}`,
      `📍 الموقع: ${regionLabel}`,
      `📞 رقم الهاتف / واتساب: ${lead.farmerPhone}`,
      `⚙️ التطبيق الزراعي: ${appMeta.labelAr}`,
      `☀️ الاستطاعة الشمسية المطلوبة: ${lead.systemKw} kWp`,
      `🔋 سعة البطاريات المقترحة: ${lead.batteryKwh} kWh`,
      `⚡ قدرة العاكس (Inverter): ${lead.inverterKva} kVA`,
      lead.notes ? `📝 ملاحظات المزارع: ${lead.notes}` : '',
      `━━━━━━━━━━━━━━━━━━`,
      `⚖️ تنويه رسمي لحفظ الحقوق:`,
      `تمت إحالة هذا العميل حصرياً عبر منصة ELSO تحت الرقم المرجعي (${lead.referralCode}). تُحفظ للمنصة عمولة الوساطة الهندسية المتفق عليها والبالغة (3%) من إجمالي قيمة العقد عند التعاقد والتنفيذ، ويرجى إعلام الإدارة فور إتمام الاتفاق أو توقيع العقد.`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleCopyNotice = async (lead: ElsoLeadRecord) => {
    const text = buildReferralNotice(lead);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedLeadId(lead.id);
      onStatusMessage(
        isAr
          ? `تم نسخ إشعار الإحالة الرسمي (${lead.referralCode}) — جاهز للصق في واتساب شركة الطاقة الشمسية.`
          : `Copied referral notice (${lead.referralCode}) — ready to paste into WhatsApp.`
      );
      window.setTimeout(
        () => setCopiedLeadId((prev) => (prev === lead.id ? null : prev)),
        3000
      );
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleUpdateStatus = async (lead: ElsoLeadRecord, nextStatus: ElsoLeadStatus) => {
    setBusyLeadId(lead.id);
    try {
      await updateDoc(doc(db, 'elsoLeads', lead.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      onStatusMessage(
        isAr
          ? `تم تحديث حالة الإحالة ${lead.referralCode} إلى: ${STATUS_META[nextStatus].ar}.`
          : `Updated ${lead.referralCode} status to ${STATUS_META[nextStatus].en}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `elsoLeads/${lead.id}`);
    } finally {
      setBusyLeadId(null);
    }
  };

  const getDraftContractValue = (lead: ElsoLeadRecord): string => {
    if (lead.id in contractDrafts) return contractDrafts[lead.id];
    return lead.contractValueUsd > 0 ? String(lead.contractValueUsd) : '';
  };

  const handlePostCommissionToFinance = async (lead: ElsoLeadRecord) => {
    if (lead.postedToFinance) return;
    const rawStr = getDraftContractValue(lead);
    const contractUsd = Number(rawStr);
    if (!Number.isFinite(contractUsd) || contractUsd <= 0 || contractUsd > 10_000_000) {
      onStatusMessage(
        isAr
          ? `يرجى إدخال قيمة عقد صحيحة بالدولار للإحالة ${lead.referralCode} قبل الترحيل.`
          : `Enter a valid contract value in USD for ${lead.referralCode}.`
      );
      return;
    }

    const commissionUsd = Number((contractUsd * 0.03).toFixed(2));
    const commissionSyp = Math.round(commissionUsd * exchangeRate);
    const todayIso = getDamascusTodayIso();
    const monthKey = todayIso.slice(0, 7);
    const gov = getGovernorateById(lead.governorateId);
    const regionPart = lead.regionName ? ` — ${lead.regionName}` : '';

    setBusyLeadId(lead.id);
    try {
      const batch = writeBatch(db);
      const finRef = doc(collection(db, 'financialRecords'));
      const leadRef = doc(db, 'elsoLeads', lead.id);

      const title = sanitizeText(
        `عمولة طاقة شمسية 3% (${lead.referralCode}) — ${lead.farmerName}`,
        160
      );
      const notes = sanitizeText(
        `قيمة العقد: $${contractUsd} | عمولة 3% | سعر الصرف: ${exchangeRate} ل.س جديدة/$ | الموقع: ${gov.nameAr}${regionPart} | الاستطاعة: ${lead.systemKw} kWp`,
        400
      );

      batch.set(finRef, {
        recordType: 'income',
        category: 'solar_commission',
        title,
        amountUsd: commissionUsd,
        amountSyp: commissionSyp,
        monthKey,
        recordDate: todayIso,
        currencyNote: commissionSyp > 0 ? 'USD+SYP' : 'USD',
        notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(leadRef, {
        status: 'commission_collected',
        contractValueUsd: Number(contractUsd.toFixed(2)),
        commissionUsd,
        commissionSyp,
        exchangeRateSyp: exchangeRate,
        postedToFinance: true,
        financialRecordId: finRef.id,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      onStatusMessage(
        isAr
          ? `تم ترحيل عمولة ${lead.referralCode} (${formatUsd(commissionUsd)} / ${formatSyp(commissionSyp, true)}) كإيراد في الإدارة المالية بنجاح.`
          : `Posted commission for ${lead.referralCode} (${formatUsd(commissionUsd)}) to Financial Records.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `elsoLeads/${lead.id}+financialRecords`);
    } finally {
      setBusyLeadId(null);
    }
  };

  const handleDeleteLead = async (lead: ElsoLeadRecord) => {
    setBusyLeadId(lead.id);
    try {
      await deleteDoc(doc(db, 'elsoLeads', lead.id));
      setConfirmDeleteId(null);
      onStatusMessage(
        isAr
          ? `تم حذف طلب الإحالة ${lead.referralCode}.`
          : `Deleted referral ${lead.referralCode}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `elsoLeads/${lead.id}`);
    } finally {
      setBusyLeadId(null);
    }
  };

  const handleExportLeadsCsv = () => {
    const headers = [
      'رقم الإحالة',
      'تاريخ الطلب',
      'الحالة',
      'اسم المزارع / العميل',
      'الهاتف / واتساب',
      'المحافظة',
      'المنطقة',
      'التطبيق',
      'الاستطاعة (kWp)',
      'البطاريات (kWh)',
      'العاكس (kVA)',
      'قيمة العقد (USD)',
      'العمولة (USD)',
      'العمولة (ل.س جديدة)',
      'سعر الصرف',
      'مرحّلة للسجل المالي',
      'ملاحظات',
    ];
    const rows = sortedLeads.map((l) => {
      const gov = getGovernorateById(l.governorateId);
      const appMeta =
        ELSO_APPLICATIONS[l.applicationType] || ELSO_APPLICATIONS.greenhouse_heating;
      const statusMeta = STATUS_META[l.status] || STATUS_META.new;
      return [
        l.referralCode,
        l.requestDate,
        statusMeta.ar,
        l.farmerName,
        l.farmerPhone,
        gov.nameAr,
        l.regionName || '',
        appMeta.labelAr,
        l.systemKw,
        l.batteryKwh,
        l.inverterKva,
        l.contractValueUsd || 0,
        l.commissionUsd || 0,
        l.commissionSyp || 0,
        l.exchangeRateSyp || exchangeRate,
        l.postedToFinance ? 'نعم' : 'لا',
        l.notes || '',
      ];
    });
    const count = downloadCsvUtf8Bom(
      `elso-solar-leads-${getDamascusDateStamp()}.csv`,
      headers,
      rows
    );
    onStatusMessage(
      isAr
        ? `تم تصدير ${count} إحالة إلى ملف CSV (UTF-8 BOM) متوافق مع Excel و Google Sheets.`
        : `Exported ${count} referral leads to UTF-8 BOM CSV.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Quick Verified Deal Publisher (Deal Tickets ELSO-DEAL-XXX) */}
      <AdminQuickDealPublisher
        lang={lang}
        dealTickets={dealTickets}
        exchangeRateSyp={exchangeRate}
        onStatusMessage={onStatusMessage}
      />

      {/* Header + Exchange Rate Strip */}
      <div className="rounded-2xl bg-[#042316]/90 border border-amber-400/30 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? 'قسم محمي للمشرفة العليا · تتبع الإحالات وتحصيل عمولة الـ 3%'
                  : 'Super Admin Protected · ELSO Referral & 3% Commission Tracker'}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-white">
              {isAr
                ? 'نظام تتبع إحالات الطاقة الشمسية (ELSO) والعمولات'
                : 'ELSO Solar Referral Leads & Commission Pipeline'}
            </h3>
          </div>

          {/* Editable Exchange Rate for New SYP */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 border border-white/15 px-3 py-2 shrink-0">
            <DollarSign className="w-4 h-4 text-amber-300 shrink-0" />
            <label
              htmlFor="elso-fx-rate-input"
              className="text-[11px] font-bold text-emerald-100 whitespace-nowrap"
            >
              {isAr ? 'سعر الصرف (ل.س جديدة / 1$):' : 'Rate (New SYP / $1):'}
            </label>
            <input
              id="elso-fx-rate-input"
              type="number"
              min="1"
              step="0.5"
              value={exchangeRateInput}
              onChange={(e) => handleExchangeRateChange(e.target.value)}
              className="w-24 h-8 px-2 rounded-lg bg-[#052E1C] border border-amber-400/40 text-xs font-mono-tabular font-bold text-amber-200 focus:outline-none focus:border-amber-300"
            />
            {onSaveExchangeRateSyp && (
              <button
                type="button"
                disabled={savingRate}
                onClick={() => void handlePublishRate()}
                className="h-8 px-3 rounded-lg gloss-emerald text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {savingRate
                  ? isAr
                    ? 'جاري...'
                    : '...'
                  : isAr
                    ? 'اعتماد لجميع الباقات'
                    : 'Save Globally'}
              </button>
            )}
            <button
              type="button"
              onClick={handleExportLeadsCsv}
              className="h-8 px-3 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/45 text-amber-100 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'تصدير إلى CSV (UTF-8 BOM)' : 'Export CSV (UTF-8 BOM)'}</span>
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-amber-200">
              {isAr ? 'إجمالي الإحالات / الجديدة' : 'Total / New Leads'}
            </div>
            <div className="text-xl font-extrabold text-white font-mono-tabular flex items-baseline gap-2">
              <span>{kpis.total}</span>
              <span className="text-xs font-bold text-amber-300">
                ({kpis.newCount} {isAr ? 'جديد' : 'new'})
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-sky-200">
              {isAr ? 'قيد المتابعة / التعاقد' : 'Active / Contracted'}
            </div>
            <div className="text-xl font-extrabold text-sky-300 font-mono-tabular">
              {kpis.activeCount}
            </div>
          </div>

          <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-emerald-200">
              {isAr ? 'العمولات المحصّلة (3%)' : 'Collected Commissions'}
            </div>
            <div className="text-xl font-extrabold text-emerald-300 font-mono-tabular">
              {formatUsd(kpis.collectedUsd)}
            </div>
            <div className="text-[11px] font-semibold text-white/75 font-mono-tabular">
              {formatSyp(kpis.collectedSyp, isAr)}
            </div>
          </div>

          <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-1">
            <div className="text-[11px] font-bold text-emerald-200">
              {isAr ? 'إجمالي القدرة المطلوبة' : 'Total Requested PV'}
            </div>
            <div className="text-xl font-extrabold text-white font-mono-tabular">
              {kpis.totalKw} <span className="text-xs text-emerald-300">kWp</span>
            </div>
          </div>
        </div>

        {/* Status Filter Strip */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {(
            [
              { id: 'all', ar: `الكل (${elsoLeads.length})`, en: `All (${elsoLeads.length})` },
              {
                id: 'new',
                ar: `جديد (${elsoLeads.filter((l) => l.status === 'new').length})`,
                en: `New`,
              },
              {
                id: 'referred',
                ar: `مُحال لشركة الطاقة (${elsoLeads.filter((l) => l.status === 'referred').length})`,
                en: `Referred`,
              },
              {
                id: 'contracted',
                ar: `تم التعاقد — بانتظار التحصيل (${elsoLeads.filter((l) => l.status === 'contracted').length})`,
                en: `Contracted`,
              },
              {
                id: 'commission_collected',
                ar: `تم تحصيل العمولة ✅ (${elsoLeads.filter((l) => l.status === 'commission_collected').length})`,
                en: `Collected`,
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatusFilter(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                statusFilter === opt.id
                  ? 'gloss-emerald text-white'
                  : 'bg-white/5 text-white/75 hover:bg-white/10 border border-white/10'
              }`}
            >
              {isAr ? opt.ar : opt.en}
            </button>
          ))}
        </div>
      </div>

      {/* Leads List */}
      {sortedLeads.length === 0 ? (
        <div className="rounded-2xl bg-white/5 border border-white/10 p-8 text-center text-xs sm:text-sm text-white/70">
          {isAr
            ? 'لا توجد طلبات إحالة طاقة شمسية في هذا التصنيف حالياً. عند ضغط أي مزارع على «اطلب تنفيذ المنظومة من شركة معتمدة» في حاسبة ELSO سيظهر طلبه هنا فوراً.'
            : 'No ELSO solar referral leads in this filter yet.'}
        </div>
      ) : (
        <div className="space-y-3.5">
          {sortedLeads.map((lead) => {
            const gov = getGovernorateById(lead.governorateId);
            const appMeta =
              ELSO_APPLICATIONS[lead.applicationType] || ELSO_APPLICATIONS.greenhouse_heating;
            const statusMeta = STATUS_META[lead.status] || STATUS_META.new;
            const isBusy = busyLeadId === lead.id;
            const isCopied = copiedLeadId === lead.id;
            const draftVal = getDraftContractValue(lead);
            const parsedContract = Number(draftVal);
            const validContract = Number.isFinite(parsedContract) && parsedContract > 0;
            const liveCommissionUsd = lead.postedToFinance
              ? lead.commissionUsd
              : validContract
                ? Number((parsedContract * 0.03).toFixed(2))
                : 0;
            const liveCommissionSyp = lead.postedToFinance
              ? lead.commissionSyp
              : validContract
                ? Math.round(liveCommissionUsd * exchangeRate)
                : 0;
            const farmerWaUrl = buildWhatsAppUrl(
              lead.farmerPhone,
              `مرحباً ${lead.farmerName}، نتواصل معك بخصوص طلب تنفيذ منظومة الطاقة الشمسية رقم (${lead.referralCode}) باستطاعة ${lead.systemKw} kWp عبر منصة ELSO.`
            );

            return (
              <div
                key={lead.id}
                className="rounded-2xl bg-[#042316]/90 border border-white/12 p-4 sm:p-5 space-y-4 hover:border-emerald-400/35 transition-colors"
              >
                {/* Row 1: Reference Code, Status Badge, Date & Delete */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      dir="ltr"
                      className="px-2.5 py-1 rounded-lg bg-[#052E1C] border border-emerald-400/40 text-emerald-300 font-mono-tabular text-xs font-extrabold"
                    >
                      {lead.referralCode}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${statusMeta.badgeClass}`}
                    >
                      {isAr ? statusMeta.ar : statusMeta.en}
                    </span>
                    <span className="text-[11px] font-mono-tabular text-white/60">
                      {lead.requestDate}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={lead.status}
                      disabled={isBusy}
                      aria-label={isAr ? 'تحديث حالة الصفقة' : 'Update lead status'}
                      onChange={(e) =>
                        void handleUpdateStatus(lead, e.target.value as ElsoLeadStatus)
                      }
                      className="h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-[11px] font-bold text-white focus:outline-none focus:border-emerald-400 cursor-pointer"
                    >
                      <option value="new">{STATUS_META.new.ar}</option>
                      <option value="referred">{STATUS_META.referred.ar}</option>
                      <option value="contracted">{STATUS_META.contracted.ar}</option>
                      <option value="commission_collected">
                        {STATUS_META.commission_collected.ar}
                      </option>
                    </select>

                    {confirmDeleteId === lead.id ? (
                      <div className="inline-flex items-center gap-1 bg-rose-950/80 border border-rose-400/40 rounded-lg px-2 py-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteLead(lead)}
                          className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                        >
                          {isAr ? 'تأكيد' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-0.5 rounded bg-white/10 text-white/80 text-[10px] font-bold cursor-pointer"
                        >
                          {isAr ? 'إلغاء' : 'Cancel'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(lead.id)}
                        aria-label={isAr ? 'حذف الإحالة' : 'Delete lead'}
                        className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Row 2: Farmer Details + System Specs */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                  <div className="lg:col-span-5 space-y-1.5">
                    <div className="text-sm sm:text-base font-extrabold text-white">
                      {lead.farmerName}
                    </div>
                    <div className="text-xs text-white/80 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span>
                        {isAr ? gov.nameAr : gov.nameEn}
                        {lead.regionName ? ` — ${lead.regionName}` : ''}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <a
                        href={`tel:${lead.farmerPhone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-mono-tabular text-white transition-colors"
                      >
                        <Phone className="w-3 h-3 text-emerald-300" />
                        <span dir="ltr">{lead.farmerPhone}</span>
                      </a>
                      {farmerWaUrl && (
                        <a
                          href={farmerWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#25D366]/20 hover:bg-[#25D366]/35 border border-[#25D366]/45 text-[11px] font-bold text-emerald-200 transition-colors"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>{isAr ? 'واتساب المزارع' : 'WhatsApp Farmer'}</span>
                        </a>
                      )}
                    </div>
                    {lead.notes && (
                      <p className="text-[11px] text-white/65 pt-1 leading-relaxed">
                        {isAr ? 'ملاحظات:' : 'Notes:'} {lead.notes}
                      </p>
                    )}
                  </div>

                  {/* System Specs */}
                  <div className="lg:col-span-4 grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 text-center">
                      <div className="text-[10px] text-white/65 flex items-center justify-center gap-1">
                        <Sun className="w-3 h-3 text-amber-300" />
                        <span>{isAr ? 'الألواح' : 'PV'}</span>
                      </div>
                      <div className="text-sm font-extrabold font-mono-tabular text-white mt-0.5">
                        {lead.systemKw}
                      </div>
                      <div className="text-[10px] text-emerald-300 font-mono-tabular">kWp</div>
                    </div>
                    <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 text-center">
                      <div className="text-[10px] text-white/65 flex items-center justify-center gap-1">
                        <BatteryCharging className="w-3 h-3 text-emerald-300" />
                        <span>{isAr ? 'بطاريات' : 'Battery'}</span>
                      </div>
                      <div className="text-sm font-extrabold font-mono-tabular text-white mt-0.5">
                        {lead.batteryKwh}
                      </div>
                      <div className="text-[10px] text-emerald-300 font-mono-tabular">kWh</div>
                    </div>
                    <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 text-center">
                      <div className="text-[10px] text-white/65 flex items-center justify-center gap-1">
                        <Zap className="w-3 h-3 text-sky-300" />
                        <span>{isAr ? 'عاكس' : 'Inverter'}</span>
                      </div>
                      <div className="text-sm font-extrabold font-mono-tabular text-white mt-0.5">
                        {lead.inverterKva}
                      </div>
                      <div className="text-[10px] text-emerald-300 font-mono-tabular">kVA</div>
                    </div>
                    <div className="col-span-3 text-[11px] text-emerald-200/90 text-center font-semibold">
                      {isAr ? appMeta.labelAr : appMeta.labelEn}
                    </div>
                  </div>

                  {/* Copy Referral Notice Action */}
                  <div className="lg:col-span-3 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyNotice(lead)}
                      className={`w-full py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        isCopied
                          ? 'bg-emerald-500 text-white'
                          : 'bg-white/10 hover:bg-white/20 border border-emerald-400/40 text-emerald-100'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-4 h-4 shrink-0" />
                          <span>{isAr ? 'تم نسخ الإشعار!' : 'Copied!'}</span>
                        </>
                      ) : (
                        <>
                          <ClipboardCopy className="w-4 h-4 text-amber-300 shrink-0" />
                          <span>
                            {isAr
                              ? 'نسخ إشعار الإحالة للشركة 📋'
                              : 'Copy Partner Referral 📋'}
                          </span>
                        </>
                      )}
                    </button>

                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(buildReferralNotice(lead))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2 px-3 rounded-xl bg-[#25D366]/20 hover:bg-[#25D366]/35 border border-[#25D366]/45 text-emerald-100 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isAr ? 'إرسال الإشعار عبر واتساب' : 'Send via WhatsApp'}
                      </span>
                    </a>
                  </div>
                </div>

                {/* Row 3: Automatic 3% Commission Calculator & Financial Posting */}
                <div className="rounded-xl bg-[#052E1C] border border-amber-400/25 p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-end gap-3 flex-1">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-amber-200">
                        {isAr
                          ? 'قيمة العقد الإجمالية ($ USD)'
                          : 'Total Contract Value ($ USD)'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        disabled={lead.postedToFinance || isBusy}
                        value={draftVal}
                        onChange={(e) =>
                          setContractDrafts((prev) => ({
                            ...prev,
                            [lead.id]: e.target.value,
                          }))
                        }
                        placeholder="e.g. 5000"
                        className="w-40 h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs font-mono-tabular font-bold text-white focus:outline-none focus:border-amber-300 disabled:opacity-70"
                      />
                    </div>

                    <div className="rounded-lg bg-white/5 border border-white/10 px-3.5 py-2 flex flex-wrap items-center gap-3">
                      <span className="text-[11px] font-bold text-emerald-200">
                        {isAr ? 'عمولة الـ 3% التلقائية:' : '3% Commission:'}
                      </span>
                      <span className="text-sm font-extrabold font-mono-tabular text-amber-300">
                        {formatUsd(liveCommissionUsd)}
                      </span>
                      <span className="text-white/40">|</span>
                      <span className="text-xs font-bold font-mono-tabular text-emerald-200">
                        {formatSyp(liveCommissionSyp, isAr)}
                      </span>
                    </div>
                  </div>

                  {lead.postedToFinance ? (
                    <div className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-xs font-extrabold whitespace-nowrap shrink-0">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {isAr
                          ? 'تم الترحيل للإدارة المالية ✅'
                          : 'Posted to Finance ✅'}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy || !validContract}
                      onClick={() => void handlePostCommissionToFinance(lead)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors"
                    >
                      <DollarSign className="w-4 h-4 shrink-0" />
                      <span>
                        {isAr
                          ? 'ترحيل العمولة إلى الإدارة المالية 💰'
                          : 'Post Commission to Finance 💰'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
