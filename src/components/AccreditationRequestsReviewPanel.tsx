import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Receipt,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { Language } from '../types';
import { buildWhatsAppUrl } from '../utils/imageCompress';
import { PortalAccessGrant } from './AuthorizedAccessPortalModal';
import {
  AccreditationPaymentMethod,
  AccreditationRequestType,
  getAccreditationTypeLabel,
  getPaymentMethodLabel,
} from './AccreditationRequestModal';
import {
  ACCREDITATION_REQUESTS_TABLE,
  type AccreditationRequestRow,
  createFinancialEntry,
  getElsoDocumentPreviewUrl,
  isSupabaseConfigError,
  requireSupabase,
} from '../supabaseClient';

export interface AccreditationRequestItem {
  id: string;
  referenceCode: string;
  applicantName: string;
  phoneWhatsapp: string;
  email: string;
  accreditationType: AccreditationRequestType;
  credentialNumber: string;
  paymentMethod: AccreditationPaymentMethod;
  transferReference: string;
  feeUsd: number;
  credentialStoragePath: string;
  credentialUrl: string;
  receiptStoragePath: string;
  receiptUrl: string;
  hasCredentialFile: boolean;
  hasReceiptFile: boolean;
  status: 'pending_review' | 'approved' | 'rejected';
  reviewerNote: string;
  createdAt: string;
  updatedAt: string;
  postedToLedger?: boolean;
}

function mapAccreditationRow(row: AccreditationRequestRow): AccreditationRequestItem {
  return {
    id: row.id,
    referenceCode: row.reference_code,
    applicantName: row.applicant_name,
    phoneWhatsapp: row.phone_whatsapp,
    email: row.email,
    accreditationType: row.accreditation_type,
    credentialNumber: row.credential_number,
    paymentMethod: row.payment_method,
    transferReference: row.transfer_reference,
    feeUsd: Number(row.fee_usd) || 25,
    credentialStoragePath: row.credential_storage_path || '',
    credentialUrl: row.credential_url || '',
    receiptStoragePath: row.receipt_storage_path || '',
    receiptUrl: row.receipt_url || '',
    hasCredentialFile: Boolean(row.credential_storage_path || row.credential_url),
    hasReceiptFile: Boolean(row.receipt_storage_path || row.receipt_url),
    status: row.status,
    reviewerNote: row.reviewer_note || '',
    postedToLedger: Boolean(row.posted_to_ledger),
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
  };
}

interface AccreditationRequestsReviewPanelProps {
  lang: Language;
  portalGrant: PortalAccessGrant | null;
  theme?: 'light' | 'dark';
  onRequestPortalUnlock?: () => void;
  onFeePosted?: () => void;
}

export const AccreditationRequestsReviewPanel: React.FC<
  AccreditationRequestsReviewPanelProps
> = ({ lang, portalGrant, theme = 'light', onRequestPortalUnlock, onFeePosted }) => {
  const isAr = lang === 'ar';
  const isDark = theme === 'dark';

  const hasAuthToken = Boolean(
    portalGrant &&
      portalGrant.expiresAt > Date.now() &&
      (portalGrant.category === 'admin' || portalGrant.category === 'studies_partner')
  );

  const [items, setItems] = useState<AccreditationRequestItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [postingId, setPostingId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<{
    title: string;
    objectUrl: string;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const closePreview = useCallback(() => {
    setPreview((prev) => {
      if (prev?.objectUrl && prev.objectUrl.startsWith('blob:')) {
        URL.revokeObjectURL(prev.objectUrl);
      }
      return null;
    });
  }, []);

  useEffect(() => () => closePreview(), [closePreview]);

  const loadItems = useCallback(async () => {
    if (!hasAuthToken) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from(ACCREDITATION_REQUESTS_TABLE)
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) {
        throw error;
      }
      setItems(((data as AccreditationRequestRow[]) || []).map(mapAccreditationRow));
    } catch (err) {
      if (isSupabaseConfigError(err)) {
        setErrorMsg(
          isAr
            ? 'يرجى ضبط متغيرات Supabase (VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY) لعرض طلبات الاعتماد.'
            : 'Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to load accreditation requests.'
        );
      } else {
        setErrorMsg(
          isAr ? 'تعذر تحميل طلبات الاعتماد من Supabase.' : 'Unable to load accreditation requests from Supabase.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [hasAuthToken, isAr]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const handleViewFile = async (
    item: AccreditationRequestItem,
    kind: 'credential' | 'receipt'
  ) => {
    if (!hasAuthToken) return;
    setPreviewLoading(true);
    setErrorMsg('');
    try {
      const storagePath =
        kind === 'credential' ? item.credentialStoragePath : item.receiptStoragePath;
      const fallbackUrl =
        kind === 'credential' ? item.credentialUrl : item.receiptUrl;
      const previewUrl = await getElsoDocumentPreviewUrl(storagePath, fallbackUrl);
      closePreview();
      setPreview({
        title:
          kind === 'credential'
            ? isAr
              ? `الشهادة / السجل التجاري — ${item.applicantName}`
              : `Certificate / CR — ${item.applicantName}`
            : isAr
              ? `إيصال الدفع — ${item.applicantName} (${item.transferReference})`
              : `Receipt — ${item.applicantName} (${item.transferReference})`,
        objectUrl: previewUrl,
      });
    } catch (err) {
      if (isSupabaseConfigError(err)) {
        setErrorMsg(
          isAr
            ? 'يرجى ضبط متغيرات Supabase لفتح المرفقات السحابية.'
            : 'Configure Supabase env vars to preview attachments.'
        );
      } else {
        setErrorMsg(isAr ? 'تعذر فتح الملف المرفق من حاوية elso-documents.' : 'Unable to open attachment from elso-documents.');
      }
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleStatusUpdate = async (
    item: AccreditationRequestItem,
    nextStatus: 'pending_review' | 'approved' | 'rejected'
  ) => {
    if (!hasAuthToken) return;
    setUpdatingId(item.id);
    setErrorMsg('');
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from(ACCREDITATION_REQUESTS_TABLE)
        .update({
          status: nextStatus,
          reviewer_note: (noteDrafts[item.id] ?? item.reviewerNote ?? '').trim().slice(0, 240),
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id)
        .select('*')
        .single();
      if (error || !data) {
        throw error || new Error('UPDATE_FAILED');
      }
      const mapped = mapAccreditationRow(data as AccreditationRequestRow);
      setItems((prev) => prev.map((it) => (it.id === item.id ? mapped : it)));
    } catch {
      setErrorMsg(isAr ? 'تعذر تحديث حالة الطلب في Supabase.' : 'Unable to update status in Supabase.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handlePostFeeToLedger = async (item: AccreditationRequestItem) => {
    if (!hasAuthToken || item.postedToLedger) return;
    setPostingId(item.id);
    setErrorMsg('');
    try {
      await createFinancialEntry({
        recordType: 'income',
        category: 'accreditation_fee',
        title: `رسوم اعتماد: ${item.applicantName} (${item.referenceCode})`,
        amountUsd: Math.max(1, item.feeUsd || 25),
        amountSyp: 0,
        recordDate: new Date().toISOString().slice(0, 10),
        notes: `${getPaymentMethodLabel(item.paymentMethod, 'ar')} — مرجع: ${item.transferReference}`,
        createdByCategory: portalGrant?.category === 'admin' ? 'admin' : 'studies_partner',
      });
      const client = requireSupabase();
      const { data, error } = await client
        .from(ACCREDITATION_REQUESTS_TABLE)
        .update({
          posted_to_ledger: true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id)
        .select('*')
        .single();
      if (!error && data) {
        const mapped = mapAccreditationRow(data as AccreditationRequestRow);
        setItems((prev) => prev.map((it) => (it.id === item.id ? mapped : it)));
      }
      onFeePosted?.();
    } catch (err) {
      if (isSupabaseConfigError(err)) {
        setErrorMsg(
          isAr
            ? 'يرجى ضبط متغيرات Supabase لترحيل الرسم إلى جدول financial_entries.'
            : 'Configure Supabase env vars to post fee to financial_entries.'
        );
      } else {
        setErrorMsg(isAr ? 'تعذر ترحيل الرسم إلى السجل المالي في Supabase.' : 'Failed to post fee to Supabase.');
      }
    } finally {
      setPostingId(null);
    }
  };

  const statusBadge = (status: AccreditationRequestItem['status']) => {
    if (status === 'approved') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 text-[11px] font-extrabold">
          <CheckCircle2 className="w-3 h-3" />
          <span>{isAr ? 'معتمد' : 'Approved'}</span>
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-900 text-[11px] font-extrabold">
          <XCircle className="w-3 h-3" />
          <span>{isAr ? 'مرفوض' : 'Rejected'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-950 text-[11px] font-extrabold">
        <AlertCircle className="w-3 h-3" />
        <span>{isAr ? 'قيد المراجعة' : 'Pending Review'}</span>
      </span>
    );
  };

  const pendingCount = items.filter((i) => i.status === 'pending_review').length;

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
        isDark
          ? 'bg-[#07291A] border-amber-400/30 text-white'
          : 'bg-[#FBF9F5] border-[#052E1C]/15 text-[#052E1C]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              isDark
                ? 'bg-amber-400/15 border border-amber-300/35 text-amber-300'
                : 'bg-[#052E1C] text-amber-300'
            }`}
          >
            <Award className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold">
              {isAr
                ? 'طلبات الاعتماد ورسوم الدفع الواردة'
                : 'Submitted Accreditation Applications & Fee Receipts'}
            </h3>
            <p className={`text-[11px] ${isDark ? 'text-white/70' : 'text-[#052E1C]/65'}`}>
              {isAr
                ? 'مراجعة الوثائق وإيصالات التحويل وإرسال رموز اعتماد المطالبة للمتقدمين.'
                : 'Review uploaded documents and payment receipts before issuing claim codes.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasAuthToken && (
            <>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold font-mono-tabular ${
                  isDark
                    ? 'bg-amber-400/20 border border-amber-300/40 text-amber-200'
                    : 'bg-amber-100 border border-amber-300 text-amber-950'
                }`}
              >
                {isAr
                  ? `قيد المراجعة: ${pendingCount} / الإجمالي: ${items.length}`
                  : `Pending: ${pendingCount} / Total: ${items.length}`}
              </span>
              <button
                type="button"
                onClick={() => void loadItems()}
                disabled={loading}
                aria-label={isAr ? 'تحديث القائمة' : 'Refresh list'}
                className={`p-2 rounded-lg border cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                    : 'bg-white border-[#052E1C]/15 text-[#052E1C] hover:bg-emerald-50'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </>
          )}
        </div>
      </div>

      {!hasAuthToken ? (
        <div
          className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs font-bold ${
            isDark
              ? 'bg-white/5 border-white/15 text-white/85'
              : 'bg-white border-[#052E1C]/15 text-[#052E1C]/80'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              {isAr
                ? 'لعرض وثائق وإيصالات طلبات الاعتماد، يرجى تفعيل بوابة الإدارة العليا أو الإدارة المالية برمز الصلاحية.'
                : 'Unlock the Admin or Financial Management portal to review submitted documents and receipts.'}
            </span>
          </span>
          {onRequestPortalUnlock && (
            <button
              type="button"
              onClick={onRequestPortalUnlock}
              className="h-9 px-3.5 rounded-lg gloss-emerald text-white text-xs font-extrabold cursor-pointer"
            >
              {isAr ? 'فتح بوابة التحقق' : 'Open Access Portal'}
            </button>
          )}
        </div>
      ) : (
        <>
          {errorMsg && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {loading && items.length === 0 ? (
            <div className="py-6 text-center text-xs font-bold opacity-75">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
              <span>{isAr ? 'جاري تحميل الطلبات...' : 'Loading applications...'}</span>
            </div>
          ) : items.length === 0 ? (
            <div
              className={`rounded-xl border border-dashed p-6 text-center text-xs font-semibold ${
                isDark
                  ? 'border-white/20 text-white/65'
                  : 'border-[#052E1C]/20 text-[#052E1C]/65 bg-white'
              }`}
            >
              {isAr
                ? 'لا توجد طلبات اعتماد واردة حتى الآن.'
                : 'No accreditation applications submitted yet.'}
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const waMsg = isAr
                  ? `مرحباً ${item.applicantName}، بخصوص طلب الاعتماد رقم ${item.referenceCode} في منصة ELSO AgriTech:`
                  : `Hello ${item.applicantName}, regarding ELSO AgriTech accreditation request ${item.referenceCode}:`;
                const waUrl = buildWhatsAppUrl(item.phoneWhatsapp, waMsg);
                const mailUrl = `mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent(
                  `ELSO AgriTech — طلب الاعتماد ${item.referenceCode}`
                )}`;

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 space-y-3 ${
                      isDark
                        ? 'bg-white/[0.04] border-white/15'
                        : 'bg-white border-[#052E1C]/12 shadow-xs'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold">{item.applicantName}</span>
                          <span
                            dir="ltr"
                            className={`text-[10px] font-mono-tabular font-bold px-2 py-0.5 rounded-md ${
                              isDark
                                ? 'bg-white/10 text-emerald-200'
                                : 'bg-[#052E1C]/5 text-[#052E1C]'
                            }`}
                          >
                            {item.referenceCode}
                          </span>
                          {statusBadge(item.status)}
                        </div>
                        <div
                          className={`text-xs font-bold ${
                            isDark ? 'text-emerald-300' : 'text-emerald-800'
                          }`}
                        >
                          {getAccreditationTypeLabel(item.accreditationType, lang)}
                        </div>
                      </div>
                      <div
                        dir="ltr"
                        className={`text-[11px] font-mono-tabular ${
                          isDark ? 'text-white/60' : 'text-[#052E1C]/60'
                        }`}
                      >
                        {item.createdAt.slice(0, 16).replace('T', ' ')}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
                      <div
                        className={`rounded-lg px-3 py-2 border ${
                          isDark ? 'bg-white/5 border-white/10' : 'bg-[#FBF9F5] border-[#052E1C]/10'
                        }`}
                      >
                        <div className="opacity-65 font-semibold">
                          {isAr ? 'الهاتف (واتساب)' : 'WhatsApp'}
                        </div>
                        <div dir="ltr" className="font-mono-tabular font-bold mt-0.5 text-start">
                          {item.phoneWhatsapp}
                        </div>
                      </div>
                      <div
                        className={`rounded-lg px-3 py-2 border ${
                          isDark ? 'bg-white/5 border-white/10' : 'bg-[#FBF9F5] border-[#052E1C]/10'
                        }`}
                      >
                        <div className="opacity-65 font-semibold">
                          {isAr ? 'البريد الإلكتروني' : 'Email'}
                        </div>
                        <div dir="ltr" className="font-bold mt-0.5 truncate text-start">
                          {item.email}
                        </div>
                      </div>
                      <div
                        className={`rounded-lg px-3 py-2 border ${
                          isDark ? 'bg-white/5 border-white/10' : 'bg-[#FBF9F5] border-[#052E1C]/10'
                        }`}
                      >
                        <div className="opacity-65 font-semibold">
                          {isAr ? 'المؤهل / النقابة / السجل' : 'Qualification / CR'}
                        </div>
                        <div className="font-bold mt-0.5">{item.credentialNumber}</div>
                      </div>
                      <div
                        className={`rounded-lg px-3 py-2 border ${
                          isDark ? 'bg-white/5 border-white/10' : 'bg-[#FBF9F5] border-[#052E1C]/10'
                        }`}
                      >
                        <div className="opacity-65 font-semibold">
                          {isAr
                            ? `الدفع ($${item.feeUsd})`
                            : `Payment ($${item.feeUsd})`}
                        </div>
                        <div className="font-bold mt-0.5">
                          {getPaymentMethodLabel(item.paymentMethod, lang)} ·{' '}
                          <span dir="ltr" className="font-mono-tabular">
                            {item.transferReference}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Attachments & Contact Row */}
                    <div className="flex flex-wrap items-center gap-2">
                      {item.hasCredentialFile && (
                        <button
                          type="button"
                          disabled={previewLoading}
                          onClick={() => void handleViewFile(item, 'credential')}
                          className={`h-8 px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                            isDark
                              ? 'bg-sky-500/20 border-sky-300/40 text-sky-100 hover:bg-sky-500/30'
                              : 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100'
                          }`}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{isAr ? 'عرض الشهادة / السجل' : 'View Certificate'}</span>
                          <Eye className="w-3 h-3" />
                        </button>
                      )}
                      {item.hasReceiptFile && (
                        <button
                          type="button"
                          disabled={previewLoading}
                          onClick={() => void handleViewFile(item, 'receipt')}
                          className={`h-8 px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                            isDark
                              ? 'bg-amber-400/20 border-amber-300/40 text-amber-100 hover:bg-amber-400/30'
                              : 'bg-amber-50 border-amber-200 text-amber-950 hover:bg-amber-100'
                          }`}
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>{isAr ? 'عرض إيصال الدفع' : 'View Receipt'}</span>
                          <Eye className="w-3 h-3" />
                        </button>
                      )}
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>{isAr ? 'واتساب لإرسال الرمز' : 'WhatsApp'}</span>
                        </a>
                      )}
                      <a
                        href={mailUrl}
                        className={`h-8 px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 border ${
                          isDark
                            ? 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                            : 'bg-white border-[#052E1C]/15 text-[#052E1C] hover:bg-[#F3EFE6]'
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>{isAr ? 'بريد إلكتروني' : 'Email'}</span>
                      </a>
                    </div>

                    {/* Reviewer Note & Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-current/10">
                      <input
                        type="text"
                        maxLength={240}
                        value={noteDrafts[item.id] ?? item.reviewerNote ?? ''}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder={
                          isAr ? 'ملاحظة المراجعة الإدارية أو المالية...' : 'Reviewer note...'
                        }
                        className={`flex-1 min-w-[180px] h-8 rounded-lg border px-2.5 text-xs font-medium focus:outline-none ${
                          isDark
                            ? 'bg-black/25 border-white/20 text-white placeholder:text-white/45'
                            : 'bg-[#FBF9F5] border-[#052E1C]/15 text-[#052E1C]'
                        }`}
                      />

                      <button
                        type="button"
                        disabled={updatingId === item.id || item.status === 'approved'}
                        onClick={() => void handleStatusUpdate(item, 'approved')}
                        className="h-8 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{isAr ? 'اعتماد' : 'Approve'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={updatingId === item.id || item.status === 'rejected'}
                        onClick={() => void handleStatusUpdate(item, 'rejected')}
                        className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{isAr ? 'رفض' : 'Reject'}</span>
                      </button>

                      {item.status === 'approved' && !item.postedToLedger && (
                        <button
                          type="button"
                          disabled={postingId === item.id}
                          onClick={() => void handlePostFeeToLedger(item)}
                          className="h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-[#052E1C] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {postingId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>{isAr ? 'ترحيل الرسم للإيرادات' : 'Post Fee'}</span>
                        </button>
                      )}
                      {item.postedToLedger && (
                        <span className="px-2 py-1 rounded-md bg-emerald-500/15 text-emerald-700 text-[10px] font-extrabold">
                          {isAr ? 'مُرحّل للإيرادات ✓' : 'Posted ✓'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Authenticated Attachment Preview Modal */}
      {preview && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={closePreview}
        >
          <div
            className="max-w-3xl w-full rounded-2xl bg-white overflow-hidden shadow-2xl border border-amber-400/40"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#052E1C] text-white px-4 py-3 flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-bold truncate">{preview.title}</span>
              <button
                type="button"
                onClick={closePreview}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-[#111] flex items-center justify-center max-h-[78vh] overflow-auto">
              <img
                src={preview.objectUrl}
                alt={preview.title}
                className="max-w-full max-h-[72vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
