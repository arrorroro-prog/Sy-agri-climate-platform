import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Banknote,
  CheckCircle2,
  FileText,
  ImagePlus,
  Loader2,
  Mail,
  Phone,
  Receipt,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { Language } from '../types';
import { compressMarketImage } from '../utils/imageCompress';
import {
  ACCREDITATION_REQUESTS_TABLE,
  ELSO_DOCUMENTS_BUCKET,
  dataUrlToBlob,
  isSupabaseConfigError,
  requireSupabase,
  uploadElsoDocument,
} from '../supabaseClient';

export type AccreditationRequestType =
  | 'climate_analyst'
  | 'agronomy_specialist'
  | 'solar_specialist'
  | 'studies_partner';

export type AccreditationPaymentMethod =
  | 'syriatel_cash'
  | 'mtn_cash'
  | 'sham_cash'
  | 'al_qadmous'
  | 'al_fouad'
  | 'al_haram'
  | 'latakia_cash';

interface AccreditationOption {
  value: AccreditationRequestType;
  labelAr: string;
  labelEn: string;
}

export const ACCREDITATION_TYPE_OPTIONS: AccreditationOption[] = [
  {
    value: 'climate_analyst',
    labelAr: 'محلل أو عالم بيانات (قسم التحليل المناخي)',
    labelEn: 'Climate / Data Analyst (Climate Analysis)',
  },
  {
    value: 'agronomy_specialist',
    labelAr: 'مهندس زراعي أو صيدلي زراعي (قسم الزراعة والتسميد والصيدلية)',
    labelEn: 'Agronomist / Agri-Pharmacist (Agronomy & Pharmacy)',
  },
  {
    value: 'solar_specialist',
    labelAr: 'شركة طاقة شمسية أو مهندس معتمد (قسم الطاقة الشمسية ELSO)',
    labelEn: 'Solar Company / Certified Engineer (Solar ELSO)',
  },
  {
    value: 'studies_partner',
    labelAr: 'شريك استراتيجي أو مستثمر (قسم الدراسات)',
    labelEn: 'Strategic Partner / Investor (Studies & Financial Model)',
  },
];

export const PAYMENT_METHOD_OPTIONS: {
  value: AccreditationPaymentMethod;
  labelAr: string;
  labelEn: string;
}[] = [
  { value: 'syriatel_cash', labelAr: 'سيريتل كاش (Syriatel Cash)', labelEn: 'Syriatel Cash' },
  { value: 'mtn_cash', labelAr: 'MTN كاش (MTN Cash)', labelEn: 'MTN Cash' },
  { value: 'sham_cash', labelAr: 'شام كاش (Sham Cash)', labelEn: 'Sham Cash' },
  { value: 'al_qadmous', labelAr: 'شركة القدموس للحوالات', labelEn: 'Al-Qadmous Transfer' },
  { value: 'al_fouad', labelAr: 'شركة الفؤاد للحوالات', labelEn: 'Al-Fouad Transfer' },
  { value: 'al_haram', labelAr: 'شركة الهرم للحوالات', labelEn: 'Al-Haram Transfer' },
  { value: 'latakia_cash', labelAr: 'الدفع نقداً في اللاذقية', labelEn: 'Cash in Latakia' },
];

export function getAccreditationTypeLabel(
  val: AccreditationRequestType,
  lang: Language
): string {
  const found = ACCREDITATION_TYPE_OPTIONS.find((o) => o.value === val);
  return found ? (lang === 'ar' ? found.labelAr : found.labelEn) : val;
}

export function getPaymentMethodLabel(
  val: AccreditationPaymentMethod,
  lang: Language
): string {
  const found = PAYMENT_METHOD_OPTIONS.find((o) => o.value === val);
  return found ? (lang === 'ar' ? found.labelAr : found.labelEn) : val;
}

interface AccreditationRequestModalProps {
  lang: Language;
  isOpen: boolean;
  defaultType?: AccreditationRequestType;
  exchangeRateSyp?: number;
  adminWhatsappPhone?: string;
  onClose: () => void;
}

const DEFAULT_FEE_USD = 25;

export const AccreditationRequestModal: React.FC<AccreditationRequestModalProps> = ({
  lang,
  isOpen,
  defaultType = 'agronomy_specialist',
  exchangeRateSyp = 145,
  adminWhatsappPhone = '',
  onClose,
}) => {
  const isAr = lang === 'ar';
  const [applicantName, setApplicantName] = useState('');
  const [phoneWhatsapp, setPhoneWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [accreditationType, setAccreditationType] =
    useState<AccreditationRequestType>(defaultType);
  const [credentialNumber, setCredentialNumber] = useState('');
  const [credentialImageDataUrl, setCredentialImageDataUrl] = useState('');
  const [credentialImageName, setCredentialImageName] = useState('');

  const [feeUsd, setFeeUsd] = useState<number>(DEFAULT_FEE_USD);
  const [paymentMethod, setPaymentMethod] =
    useState<AccreditationPaymentMethod>('sham_cash');
  const [transferReference, setTransferReference] = useState('');
  const [receiptImageDataUrl, setReceiptImageDataUrl] = useState('');
  const [receiptImageName, setReceiptImageName] = useState('');

  const [compressingKind, setCompressingKind] = useState<'credential' | 'receipt' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const credentialInputRef = useRef<HTMLInputElement | null>(null);
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  const safeRate = useMemo(() => {
    const n = Number(exchangeRateSyp);
    return Number.isFinite(n) && n >= 1 && n <= 1_000_000 ? n : 145;
  }, [exchangeRateSyp]);

  const feeSyp = useMemo(
    () => Math.round(feeUsd * safeRate).toLocaleString('en-US'),
    [feeUsd, safeRate]
  );

  useEffect(() => {
    if (!isOpen) return;
    setAccreditationType(defaultType);
    setErrorMsg('');
    setSubmittedRef(null);

    let cancelled = false;
    fetch('/api/accreditation-requests/fee-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { accreditationFeeUsd?: number } | null) => {
        if (
          !cancelled &&
          data &&
          typeof data.accreditationFeeUsd === 'number' &&
          Number.isFinite(data.accreditationFeeUsd) &&
          data.accreditationFeeUsd >= 0
        ) {
          setFeeUsd(data.accreditationFeeUsd);
        }
      })
      .catch(() => {
        // Keep default fee
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, defaultType]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const resetForm = () => {
    setApplicantName('');
    setPhoneWhatsapp('');
    setEmail('');
    setCredentialNumber('');
    setCredentialImageDataUrl('');
    setCredentialImageName('');
    setTransferReference('');
    setReceiptImageDataUrl('');
    setReceiptImageName('');
    setErrorMsg('');
  };

  const handleImagePick = async (kind: 'credential' | 'receipt', file: File | undefined) => {
    if (!file) return;
    setErrorMsg('');
    setCompressingKind(kind);
    try {
      const compressed = await compressMarketImage(file);
      if (kind === 'credential') {
        setCredentialImageDataUrl(compressed.dataUrl);
        setCredentialImageName(file.name);
      } else {
        setReceiptImageDataUrl(compressed.dataUrl);
        setReceiptImageName(file.name);
      }
    } catch {
      setErrorMsg(
        isAr
          ? 'يرجى اختيار صورة صالحة (JPG / PNG / WebP) وبحجم أقل من 15 ميغابايت.'
          : 'Please choose a valid image file (JPG / PNG / WebP) under 15 MB.'
      );
    } finally {
      setCompressingKind(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = applicantName.trim();
    const cleanPhone = phoneWhatsapp.trim();
    const cleanEmail = email.trim();
    const cleanCredential = credentialNumber.trim();
    const cleanTransferRef = transferReference.trim();

    if (cleanName.length < 3) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال الاسم الكامل أو اسم الشركة / المؤسسة.'
          : 'Please enter full name or company/institution name.'
      );
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 8) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال رقم هاتف واتساب صالح.'
          : 'Please enter a valid WhatsApp phone number.'
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال بريد إلكتروني رسمي صحيح.'
          : 'Please enter a valid official email address.'
      );
      return;
    }
    if (cleanCredential.length < 2) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال المؤهل العلمي أو رقم النقابة / السجل التجاري.'
          : 'Please enter qualification or syndicate/commercial registration number.'
      );
      return;
    }
    if (!credentialImageDataUrl) {
      setErrorMsg(
        isAr
          ? 'يرجى إرفاق صورة الشهادة أو السجل التجاري.'
          : 'Please attach the certificate or commercial registration image.'
      );
      return;
    }
    if (cleanTransferRef.length < 3) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال رقم عملية الدفع أو رقم الحوالة.'
          : 'Please enter the payment or transfer reference number.'
      );
      return;
    }
    if (!receiptImageDataUrl) {
      setErrorMsg(
        isAr
          ? 'يرجى إرفاق صورة إيصال الدفع.'
          : 'Please attach the payment receipt image.'
      );
      return;
    }

    setSubmitting(true);
    let uploadedPaths: string[] = [];
    try {
      const client = requireSupabase();
      const credImg = dataUrlToBlob(credentialImageDataUrl);
      const receiptImg = dataUrlToBlob(receiptImageDataUrl);

      const year = new Date().getUTCFullYear();
      const randBytes = new Uint8Array(3);
      crypto.getRandomValues(randBytes);
      const randHex = Array.from(randBytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
      const referenceCode = `ACC-${year}-${randHex}`;
      const stamp = Date.now();

      const credUpload = await uploadElsoDocument(
        credImg.blob,
        `accreditation/${referenceCode}_${stamp}_credential.${credImg.ext}`,
        credImg.mime
      );
      uploadedPaths.push(credUpload.path);

      const receiptUpload = await uploadElsoDocument(
        receiptImg.blob,
        `accreditation/${referenceCode}_${stamp}_receipt.${receiptImg.ext}`,
        receiptImg.mime
      );
      uploadedPaths.push(receiptUpload.path);

      const nowIso = new Date().toISOString();
      const { error: insertError } = await client
        .from(ACCREDITATION_REQUESTS_TABLE)
        .insert({
          reference_code: referenceCode,
          applicant_name: cleanName.slice(0, 140),
          phone_whatsapp: cleanPhone.slice(0, 32),
          email: cleanEmail.slice(0, 160),
          accreditation_type: accreditationType,
          credential_number: cleanCredential.slice(0, 140),
          payment_method: paymentMethod,
          transfer_reference: cleanTransferRef.slice(0, 80),
          fee_usd: feeUsd,
          credential_storage_path: credUpload.path,
          credential_url: credUpload.publicUrl,
          receipt_storage_path: receiptUpload.path,
          receipt_url: receiptUpload.publicUrl,
          status: 'pending_review',
          reviewer_note: '',
          posted_to_ledger: false,
          created_at: nowIso,
          updated_at: nowIso,
        });

      if (insertError) {
        if (uploadedPaths.length > 0) {
          await client.storage.from(ELSO_DOCUMENTS_BUCKET).remove(uploadedPaths).catch(() => undefined);
          uploadedPaths = [];
        }
        throw insertError;
      }

      setSubmittedRef(referenceCode);
      resetForm();
    } catch (err) {
      if (isSupabaseConfigError(err)) {
        setErrorMsg(
          isAr
            ? 'خدمة التخزين السحابي غير مهيأة بعد (يرجى ضبط VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY).'
            : 'Supabase is not configured yet (set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY).'
        );
      } else {
        setErrorMsg(
          isAr
            ? 'تعذر رفع الوثائق أو حفظ الطلب في Supabase. يرجى التحقق من إعداد جدول accreditation_requests وحاوية elso-documents.'
            : 'Unable to upload documents or save application to Supabase. Please verify accreditation_requests table and elso-documents bucket.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-[#03170E]/80 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="accreditation-request-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl my-auto rounded-2xl overflow-hidden bg-white shadow-2xl border border-amber-400/40 max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative bg-gradient-to-br from-[#052E1C] via-[#0B2217] to-[#041D12] px-5 sm:px-6 py-4 sm:py-5 text-white border-b border-amber-400/30 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="absolute top-4 end-4 w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-start gap-3 pe-8">
            <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Award className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h2
                id="accreditation-request-title"
                className="text-base sm:text-lg font-extrabold text-white leading-snug"
              >
                {isAr
                  ? 'نموذج تقديم طلب اعتماد وسداد الرسوم'
                  : 'Accreditation Application & Fee Payment Form'}
              </h2>
              <p className="text-xs text-emerald-200/85 mt-0.5 leading-relaxed">
                {isAr
                  ? 'أكمل البيانات وارفق الوثائق وإيصال الدفع ليتم مراجعتها وإصدار رمز اعتماد المطالبة.'
                  : 'Complete your details and attach documents and payment receipt for verification.'}
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {submittedRef ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-100 border border-emerald-300 flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9 text-emerald-700" />
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#052E1C] text-amber-300 text-xs font-mono-tabular font-extrabold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span dir="ltr">{submittedRef}</span>
              </div>

              <p className="max-w-lg mx-auto text-sm sm:text-base font-extrabold text-[#052E1C] leading-relaxed">
                تم استلام طلبك وإيصال الدفع بنجاح. ستقوم الإدارة والمالية بمراجعة الوثائق وإرسال رمز اعتماد المطالبة الخاص بك عبر البريد الإلكتروني والواتساب خلال 24 ساعة
              </p>

              <button
                type="button"
                onClick={onClose}
                className="mt-2 h-11 px-8 rounded-xl gloss-emerald text-white text-sm font-extrabold cursor-pointer hover:opacity-95"
              >
                {isAr ? 'العودة إلى المنصة' : 'Return to Platform'}
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
              {/* Applicant Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2 space-y-1">
                  <label
                    htmlFor="acc-name"
                    className="block text-xs font-extrabold text-[#052E1C]"
                  >
                    {isAr ? 'الاسم الكامل / اسم الشركة أو المؤسسة *' : 'Full Name / Company Name *'}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#052E1C]/40 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      id="acc-name"
                      type="text"
                      maxLength={140}
                      value={applicantName}
                      onChange={(e) => setApplicantName(e.target.value)}
                      placeholder={
                        isAr ? 'مثال: م. أحمد حسن / شركة النور للطاقة الشمسية' : 'Full name or organization'
                      }
                      className="w-full h-10 rounded-xl border border-[#052E1C]/20 bg-white ps-9 pe-3 text-sm font-semibold text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="acc-phone"
                    className="block text-xs font-extrabold text-[#052E1C]"
                  >
                    {isAr ? 'رقم الهاتف (واتساب) *' : 'Phone Number (WhatsApp) *'}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#052E1C]/40 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      id="acc-phone"
                      type="tel"
                      dir="ltr"
                      maxLength={30}
                      value={phoneWhatsapp}
                      onChange={(e) => setPhoneWhatsapp(e.target.value)}
                      placeholder="+963 9XX XXX XXX"
                      className="w-full h-10 rounded-xl border border-[#052E1C]/20 bg-white ps-9 pe-3 text-sm font-semibold font-mono-tabular text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="acc-email"
                    className="block text-xs font-extrabold text-[#052E1C]"
                  >
                    {isAr ? 'البريد الإلكتروني الرسمي *' : 'Official Email *'}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#052E1C]/40 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      id="acc-email"
                      type="email"
                      dir="ltr"
                      maxLength={160}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full h-10 rounded-xl border border-[#052E1C]/20 bg-white ps-9 pe-3 text-sm font-semibold text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label
                    htmlFor="acc-type"
                    className="block text-xs font-extrabold text-[#052E1C]"
                  >
                    {isAr ? 'نوع الاعتماد المطلوب *' : 'Requested Accreditation Type *'}
                  </label>
                  <select
                    id="acc-type"
                    value={accreditationType}
                    onChange={(e) =>
                      setAccreditationType(e.target.value as AccreditationRequestType)
                    }
                    className="w-full h-11 rounded-xl border border-[#052E1C]/20 bg-[#FBF9F5] px-3 text-sm font-bold text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
                  >
                    {ACCREDITATION_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {isAr ? opt.labelAr : opt.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label
                    htmlFor="acc-credential"
                    className="block text-xs font-extrabold text-[#052E1C]"
                  >
                    {isAr
                      ? 'المؤهل العلمي / رقم النقابة أو السجل التجاري *'
                      : 'Qualification / Syndicate or Commercial Register Number *'}
                  </label>
                  <div className="relative">
                    <FileText className="w-4 h-4 text-[#052E1C]/40 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      id="acc-credential"
                      type="text"
                      maxLength={140}
                      value={credentialNumber}
                      onChange={(e) => setCredentialNumber(e.target.value)}
                      placeholder={
                        isAr
                          ? 'مثال: إجازة هندسة زراعية — رقم القيد النقابي 12458 أو سجل تجاري 9876'
                          : 'e.g., BSc Agronomy — Syndicate #12458 or CR #9876'
                      }
                      className="w-full h-10 rounded-xl border border-[#052E1C]/20 bg-white ps-9 pe-3 text-sm font-semibold text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                {/* Upload Certificate / Commercial Register Image */}
                <div className="sm:col-span-2 space-y-1.5">
                  <span className="block text-xs font-extrabold text-[#052E1C]">
                    {isAr
                      ? 'صورة الشهادة أو السجل التجاري *'
                      : 'Certificate or Commercial Register Image *'}
                  </span>
                  <input
                    ref={credentialInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleImagePick('credential', e.target.files?.[0])}
                  />
                  {credentialImageDataUrl ? (
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50/60 p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={credentialImageDataUrl}
                          alt={isAr ? 'معاينة الوثيقة' : 'Document preview'}
                          className="w-14 h-14 rounded-lg object-cover border border-emerald-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-emerald-950 truncate">
                            {credentialImageName || (isAr ? 'صورة الوثيقة مرفقة' : 'Document attached')}
                          </div>
                          <div className="text-[11px] text-emerald-700 font-semibold">
                            {isAr ? 'تم ضغط الصورة وتجهيزها للرفع الآمن' : 'Compressed and ready'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCredentialImageDataUrl('');
                          setCredentialImageName('');
                          if (credentialInputRef.current) credentialInputRef.current.value = '';
                        }}
                        className="p-2 rounded-lg bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => credentialInputRef.current?.click()}
                      disabled={compressingKind === 'credential'}
                      className="w-full h-20 rounded-xl border-2 border-dashed border-[#052E1C]/20 hover:border-emerald-600 bg-[#FBF9F5] hover:bg-emerald-50/50 flex flex-col items-center justify-center gap-1 text-xs font-bold text-[#052E1C]/80 cursor-pointer transition-colors"
                    >
                      {compressingKind === 'credential' ? (
                        <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
                      ) : (
                        <ImagePlus className="w-5 h-5 text-emerald-700" />
                      )}
                      <span>
                        {isAr
                          ? 'اضغط لرفع صورة الشهادة أو السجل التجاري'
                          : 'Click to upload certificate or CR image'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Payment Section */}
              <div className="rounded-2xl bg-[#FBF9F5] border border-amber-400/45 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-amber-300/40">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-[#052E1C]">
                    <Banknote className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>{isAr ? 'بيانات سداد رسوم الاعتماد' : 'Accreditation Fee Payment Details'}</span>
                  </div>
                  <div className="px-3 py-1 rounded-lg bg-[#052E1C] text-amber-300 text-xs font-mono-tabular font-extrabold">
                    ${feeUsd} ≈ {feeSyp} {isAr ? 'ل.س' : 'SYP'}
                  </div>
                </div>

                <div className="rounded-xl bg-white border border-amber-200/80 p-3 text-[11px] sm:text-xs leading-relaxed text-[#052E1C]/85 space-y-1">
                  <p className="font-bold text-[#052E1C]">
                    {isAr ? 'طرق التحويل والسداد المعتمدة:' : 'Approved Transfer Methods:'}
                  </p>
                  <p>
                    {isAr
                      ? '• الدفع الإلكتروني المحلي: سيريتل كاش، MTN كاش، شام كاش.'
                      : '• Local e-wallets: Syriatel Cash, MTN Cash, Sham Cash.'}
                  </p>
                  <p>
                    {isAr
                      ? '• شركات الحوالات الداخلية: القدموس، الفؤاد، الهرم (أو نقداً في اللاذقية).'
                      : '• Domestic transfers: Al-Qadmous, Al-Fouad, Al-Haram (or cash in Latakia).'}
                  </p>
                  {adminWhatsappPhone && (
                    <p className="text-emerald-800 font-bold">
                      {isAr ? 'واتساب التحقق المالي: ' : 'Finance WhatsApp: '}
                      <span dir="ltr" className="font-mono-tabular">
                        {adminWhatsappPhone}
                      </span>
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="acc-pay-method"
                      className="block text-xs font-extrabold text-[#052E1C]"
                    >
                      {isAr ? 'طريقة التحويل *' : 'Payment Method *'}
                    </label>
                    <select
                      id="acc-pay-method"
                      value={paymentMethod}
                      onChange={(e) =>
                        setPaymentMethod(e.target.value as AccreditationPaymentMethod)
                      }
                      className="w-full h-10 rounded-xl border border-[#052E1C]/20 bg-white px-3 text-xs sm:text-sm font-bold text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
                    >
                      {PAYMENT_METHOD_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {isAr ? opt.labelAr : opt.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="acc-transfer-ref"
                      className="block text-xs font-extrabold text-[#052E1C]"
                    >
                      {isAr ? 'رقم عملية الدفع / الحوالة *' : 'Payment / Transfer Reference *'}
                    </label>
                    <div className="relative">
                      <Receipt className="w-4 h-4 text-[#052E1C]/40 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                      <input
                        id="acc-transfer-ref"
                        type="text"
                        dir="ltr"
                        maxLength={80}
                        value={transferReference}
                        onChange={(e) => setTransferReference(e.target.value)}
                        placeholder="TXN / #12345678"
                        className="w-full h-10 rounded-xl border border-[#052E1C]/20 bg-white ps-9 pe-3 text-sm font-bold font-mono-tabular text-[#052E1C] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                  </div>
                </div>

                {/* Upload Payment Receipt Image */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-extrabold text-[#052E1C]">
                    {isAr ? 'رفع صورة إيصال الدفع *' : 'Upload Payment Receipt Image *'}
                  </span>
                  <input
                    ref={receiptInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleImagePick('receipt', e.target.files?.[0])}
                  />
                  {receiptImageDataUrl ? (
                    <div className="rounded-xl border border-emerald-300 bg-white p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={receiptImageDataUrl}
                          alt={isAr ? 'معاينة إيصال الدفع' : 'Receipt preview'}
                          className="w-14 h-14 rounded-lg object-cover border border-emerald-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-emerald-950 truncate">
                            {receiptImageName || (isAr ? 'إيصال الدفع مرفق' : 'Receipt attached')}
                          </div>
                          <div className="text-[11px] text-emerald-700 font-semibold">
                            {isAr ? 'جاهز للإرسال للمراجعة المالية' : 'Ready for finance review'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setReceiptImageDataUrl('');
                          setReceiptImageName('');
                          if (receiptInputRef.current) receiptInputRef.current.value = '';
                        }}
                        className="p-2 rounded-lg bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => receiptInputRef.current?.click()}
                      disabled={compressingKind === 'receipt'}
                      className="w-full h-20 rounded-xl border-2 border-dashed border-amber-400/60 hover:border-emerald-600 bg-white hover:bg-emerald-50/40 flex flex-col items-center justify-center gap-1 text-xs font-bold text-[#052E1C]/80 cursor-pointer transition-colors"
                    >
                      {compressingKind === 'receipt' ? (
                        <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
                      ) : (
                        <Receipt className="w-5 h-5 text-amber-700" />
                      )}
                      <span>
                        {isAr ? 'اضغط لرفع صورة إيصال الدفع / الحوالة' : 'Click to upload receipt photo'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Error Alert */}
              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-bold text-red-800 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Submit Row */}
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="sm:w-36 h-11 rounded-xl border border-[#052E1C]/20 bg-white hover:bg-[#F3EFE6] text-[#052E1C] text-sm font-bold cursor-pointer transition-colors"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting || compressingKind !== null}
                  className="flex-1 h-11 rounded-xl gloss-emerald text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60 cursor-pointer shadow-sm"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-amber-300" />
                  )}
                  <span>{isAr ? 'إرسال الطلب' : 'Submit Application'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
