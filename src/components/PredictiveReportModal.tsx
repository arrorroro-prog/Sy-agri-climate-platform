import React, { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  FileBarChart2,
  Loader2,
  MessageCircle,
  Package,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { SYRIA_GOVERNORATES } from '../data/syriaData';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { Language, ReportOrderEdition } from '../types';
import { buildWhatsAppUrl } from '../utils/imageCompress';
import {
  CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG,
  DEFAULT_SORTING_WAXING_SYP_PER_KG,
  PACKAGING_OPTIONS,
} from '../utils/orderPricing';

interface PredictiveReportModalProps {
  isOpen: boolean;
  lang: Language;
  defaultGovernorateId?: string;
  adminWhatsappPhone?: string;
  onClose: () => void;
}

const REPORT_CODE = 'CITRUS_FORECAST_2027_Q1' as const;
const REPORT_TITLE_AR = 'تقرير ELSO التنبؤي لموسم الحمضيات (كانون الثاني – آذار 2027)';
const REPORT_TITLE_EN = 'ELSO Predictive Citrus Season Report (Jan – Mar 2027)';

const EDITION_OPTIONS: Array<{
  id: ReportOrderEdition;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
}> = [
  {
    id: 'executive_pdf',
    labelAr: 'التقرير التنفيذي (PDF)',
    labelEn: 'Executive Report (PDF)',
    descAr: 'ملخص تحليلي وتوقعات الأسعار والأصناف عبر المحافظات.',
    descEn: 'Analytical brief with price & variety forecasts.',
  },
  {
    id: 'full_b2b_data',
    labelAr: 'التقرير الكامل + ملف البيانات (Excel/CSV)',
    labelEn: 'Full Report + Dataset (CSV/Excel)',
    descAr: 'يشمل جداول الفرز والشحن وأوزان العبوات وتقديرات الطلب.',
    descEn: 'Includes sorting, shipping, tare weights & demand sheets.',
  },
  {
    id: 'enterprise_briefing',
    labelAr: 'باقة الشركات + جلسة عرض خاصة',
    labelEn: 'Enterprise Pack + Briefing Session',
    descAr: 'نسخة مخصصة لسلاسل الإمداد والمصانع وتجار الجملة.',
    descEn: 'Tailored briefing for factories & wholesale buyers.',
  },
];

export const PredictiveReportModal: React.FC<PredictiveReportModalProps> = ({
  isOpen,
  lang,
  defaultGovernorateId = 'damascus',
  adminWhatsappPhone = '',
  onClose,
}) => {
  const isAr = lang === 'ar';
  const [activeView, setActiveView] = useState<'preview' | 'order'>('preview');
  const [edition, setEdition] = useState<ReportOrderEdition>('full_b2b_data');
  const [buyerName, setBuyerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [governorateId, setGovernorateId] = useState(
    SYRIA_GOVERNORATES.some((g) => g.id === defaultGovernorateId) ? defaultGovernorateId : 'damascus'
  );
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleClose = () => {
    setError('');
    setSubmittedRef(null);
    setActiveView('preview');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = sanitizeText(buyerName, 120);
    const cleanCompany = sanitizeText(companyName, 120);
    const cleanPhone = sanitizeText(buyerPhone, 32);
    const cleanEmail = sanitizeText(buyerEmail, 160);
    const cleanNotes = sanitizeText(notes, 400);

    if (cleanName.length < 2) {
      setError(isAr ? 'يرجى إدخال الاسم الكامل (حرفين على الأقل).' : 'Please enter your full name.');
      return;
    }
    if (cleanPhone.length < 6) {
      setError(isAr ? 'يرجى إدخال رقم هاتف أو واتساب صحيح.' : 'Please enter a valid phone/WhatsApp number.');
      return;
    }
    if (!SYRIA_GOVERNORATES.some((g) => g.id === governorateId)) {
      setError(isAr ? 'يرجى اختيار محافظة صحيحة.' : 'Please select a valid governorate.');
      return;
    }

    setSaving(true);
    try {
      const ref = await addDoc(collection(db, 'reportOrders'), {
        reportCode: REPORT_CODE,
        reportTitle: sanitizeText(REPORT_TITLE_AR, 160),
        edition,
        buyerName: cleanName,
        companyName: cleanCompany,
        buyerPhone: cleanPhone,
        buyerEmail: cleanEmail,
        governorateId,
        notes: cleanNotes,
        status: 'new',
        createdAt: serverTimestamp(),
      });
      setSubmittedRef(ref.id.slice(0, 8).toUpperCase());
      setBuyerName('');
      setCompanyName('');
      setBuyerPhone('');
      setBuyerEmail('');
      setNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reportOrders');
      setError(
        isAr
          ? 'تعذّر إرسال طلب التقرير حالياً، يرجى المحاولة مرة أخرى.'
          : 'Could not submit the report order right now. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const waUrl =
    submittedRef && adminWhatsappPhone
      ? buildWhatsAppUrl(
          adminWhatsappPhone,
          `مرحباً إدارة ELSO، أرسلت طلب شراء تقرير: ${REPORT_TITLE_AR} (رقم الطلب: #RPT-${submittedRef}).`
        )
      : null;

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={handleClose}
    >
      <div
        className="bg-[#FBF9F5] text-[#052E1C] rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-hidden shadow-2xl border border-[#052E1C]/20 flex flex-col my-auto"
        dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#052E1C] text-white px-5 py-4 flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
              <FileBarChart2 className="w-4 h-4 shrink-0" />
              <span>{isAr ? 'تقارير ذكاء السوق B2B · معاينة وطلب' : 'B2B Market Intelligence · Preview & Order'}</span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold leading-snug">
              {isAr ? REPORT_TITLE_AR : REPORT_TITLE_EN}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg hover:bg-white/15 text-white/80 cursor-pointer shrink-0"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Switcher Tabs */}
        <div className="px-5 pt-3 pb-2 bg-[#F3EFE6] border-b border-[#052E1C]/12 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView('preview')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeView === 'preview'
                ? 'bg-[#052E1C] text-white shadow-xs'
                : 'bg-white text-[#052E1C]/80 hover:bg-white/80 border border-[#052E1C]/12'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'معاينة الملخص المجاني' : 'Free Summary Preview'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('order')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeView === 'order'
                ? 'bg-amber-400 text-[#052E1C] shadow-xs'
                : 'bg-white text-[#052E1C]/80 hover:bg-white/80 border border-[#052E1C]/12'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'طلب شراء التقرير الكامل' : 'Order Full Report'}</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {submittedRef ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-extrabold text-[#052E1C]">
                {isAr ? 'تم استلام طلب شراء التقرير بنجاح' : 'Report Order Received'}
              </h4>
              <p className="text-xs sm:text-sm text-[#052E1C]/80 max-w-md mx-auto leading-relaxed">
                {isAr
                  ? 'تم تسجيل طلبك في نظام ELSO، وسيتواصل معك فريق البيانات والمبيعات لإتمام التسليم وتأكيد تفاصيل النسخة المطلوبة.'
                  : 'Your order is saved in ELSO. Our team will reach out shortly to finalize delivery.'}
              </p>
              <div className="inline-block px-3 py-1 rounded-lg bg-white border border-emerald-300 text-xs font-extrabold font-mono-tabular text-[#052E1C]" dir="ltr">
                #RPT-{submittedRef}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {waUrl && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{isAr ? 'متابعة فورية عبر واتساب' : 'Follow Up on WhatsApp'}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2.5 rounded-xl bg-[#052E1C] hover:bg-[#0B3B24] text-white text-xs font-extrabold cursor-pointer"
                >
                  {isAr ? 'العودة إلى السوق' : 'Back to Market'}
                </button>
              </div>
            </div>
          ) : activeView === 'preview' ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#052E1C]/5 border border-[#052E1C]/12 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#047857]">
                  <TrendingUp className="w-4 h-4 shrink-0" />
                  <span>
                    {isAr
                      ? 'أبرز مؤشرات الملخص التنفيذي المجاني (موسم 2027)'
                      : 'Free Executive Preview Highlights (2027 Season)'}
                  </span>
                </div>
                <p className="text-xs sm:text-[13px] text-[#052E1C]/85 leading-relaxed">
                  {isAr
                    ? 'يعتمد التقرير على بيانات ميدانية موثقة من مراكز الفرز في ريف اللاذقية (البصة/الهنادة والبهلولية)، لتقديم رؤية تسعيرية ولوجستية واضحة لتجار الجملة والمصانع وسلاسل التوريد خلال الربع الأول من عام 2027.'
                    : 'Built on field-verified sorting center data from Latakia (Al-Bassa & Al-Bahluliyah) to guide wholesale buyers and food factories across Q1 2027.'}
                </p>
              </div>

              {/* 3 Peak Month KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-white border border-[#052E1C]/12 p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#047857]">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span>{isAr ? 'كانون الأول – كانون الثاني' : 'Dec – Jan Peak'}</span>
                  </div>
                  <div className="text-sm font-extrabold text-[#052E1C]">
                    {isAr ? 'برتقال أبو صرة (أكسترا)' : 'Abu Surra (Extra)'}
                  </div>
                  <div className="text-xs font-bold text-amber-700 font-mono-tabular">
                    {isAr
                      ? `${CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG} ل.س جديد / كغ`
                      : `${CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG} New SYP / kg`}
                  </div>
                </div>

                <div className="rounded-xl bg-white border border-[#052E1C]/12 p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#047857]">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span>{isAr ? 'شباط 2027' : 'February 2027'}</span>
                  </div>
                  <div className="text-sm font-extrabold text-[#052E1C]">
                    {isAr ? 'برتقال يافاوي (شموطي)' : 'Jaffa (Shamouti)'}
                  </div>
                  <div className="text-xs text-[#052E1C]/70">
                    {isAr ? 'ذروة الطلب والتوريد البيني' : 'Mid-season wholesale peak'}
                  </div>
                </div>

                <div className="rounded-xl bg-white border border-[#052E1C]/12 p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#047857]">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span>{isAr ? 'آذار 2027' : 'March 2027'}</span>
                  </div>
                  <div className="text-sm font-extrabold text-[#052E1C]">
                    {isAr ? 'برتقال فلنسيا' : 'Valencia Orange'}
                  </div>
                  <div className="text-xs text-[#052E1C]/70">
                    {isAr ? 'موسم العصير والتخزين' : 'Juice & late-season window'}
                  </div>
                </div>
              </div>

              {/* Packaging & Sorting Cost Preview */}
              <div className="rounded-xl bg-white border border-[#052E1C]/12 p-4 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#052E1C]">
                  <Package className="w-4 h-4 text-[#047857] shrink-0" />
                  <span>
                    {isAr
                      ? `مؤشرات الفرز والتوضيب والعبوات المعتمدة (تكلفة الفرز والتشميع: ${DEFAULT_SORTING_WAXING_SYP_PER_KG} ل.س/كغ)`
                      : `Verified Sorting & Packaging Benchmarks (${DEFAULT_SORTING_WAXING_SYP_PER_KG} SYP/kg)`}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  {PACKAGING_OPTIONS.filter((p) => typeof p.tareWeightKg === 'number').map((pkg) => (
                    <div
                      key={pkg.value}
                      className="rounded-lg bg-[#F3EFE6] border border-[#052E1C]/10 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="font-bold text-[#052E1C]">
                        {isAr ? `عبوة ${pkg.netWeightKg} كغ` : `${pkg.netWeightKg} kg Crate`}
                      </span>
                      <span className="font-mono-tabular text-[11px] font-bold text-[#047857] shrink-0">
                        {isAr
                          ? `فارغ ${Math.round((pkg.tareWeightKg || 0) * 1000)}غ`
                          : `${Math.round((pkg.tareWeightKg || 0) * 1000)}g tare`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Locked Contents Summary */}
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-[#052E1C]/85 space-y-1.5">
                <div className="font-extrabold text-amber-900">
                  {isAr ? 'ماذا يتضمن التقرير الكامل عند الطلب؟' : 'Included in the Full B2B Report:'}
                </div>
                <ul className="space-y-1 pr-4 list-disc">
                  <li>{isAr ? 'نطاقات الأسعار المتوقعة أسبوعياً بين كانون الثاني وآذار 2027 لكل صنف ونخب.' : 'Weekly forecast price bands (Jan–Mar 2027) per variety and grade.'}</li>
                  <li>{isAr ? 'تحليل تكلفة النقل والشحن المبرد/العادي من اللاذقية إلى دمشق، حلب، حمص، وحماة.' : 'Freight cost matrix from Latakia to major governorates.'}</li>
                  <li>{isAr ? 'مقارنة هوامش الربح بين البيع بالصندوق 5/9/12 كغ والبيع بالجملة الصافية.' : 'Margin breakdowns across 5/9/12 kg crates vs bulk weight.'}</li>
                </ul>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setActiveView('order')}
                  className="px-5 py-2.5 rounded-xl bg-[#052E1C] hover:bg-[#0B3B24] text-white text-xs sm:text-sm font-extrabold cursor-pointer inline-flex items-center gap-2 transition-colors"
                >
                  <FileBarChart2 className="w-4 h-4 text-amber-300" />
                  <span>{isAr ? 'المتابعة لطلب شراء التقرير الكامل' : 'Proceed to Order Full Report'}</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
              {/* Edition selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-[#052E1C]">
                  {isAr ? 'اختر نسخة التقرير المطلوبة' : 'Select Report Edition'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {EDITION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEdition(opt.id)}
                      className={`text-right p-3 rounded-xl border transition-all cursor-pointer ${
                        edition === opt.id
                          ? 'bg-[#052E1C] text-white border-[#052E1C] shadow-xs'
                          : 'bg-white text-[#052E1C] border-[#052E1C]/15 hover:border-[#052E1C]/40'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{isAr ? opt.labelAr : opt.labelEn}</div>
                      <div
                        className={`text-[10.5px] mt-1 leading-snug ${
                          edition === opt.id ? 'text-emerald-200' : 'text-[#052E1C]/65'
                        }`}
                      >
                        {isAr ? opt.descAr : opt.descEn}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'الاسم الكامل *' : 'Full Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder={isAr ? 'مثال: أحمد علي' : 'e.g., Ahmad Ali'}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#052E1C]/20 text-xs font-bold text-[#052E1C] focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'الشركة / المؤسسة (اختياري)' : 'Company / Organization'}
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder={isAr ? 'اسم الشركة أو السوق التجاري' : 'Company name'}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#052E1C]/20 text-xs font-bold text-[#052E1C] focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'رقم الهاتف / واتساب *' : 'Phone / WhatsApp *'}
                  </label>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    placeholder="+963 9XX XXX XXX"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#052E1C]/20 text-xs font-mono-tabular font-bold text-[#052E1C] focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'البريد الإلكتروني (اختياري لاستلام PDF)' : 'Email (Optional)'}
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="buyer@company.com"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#052E1C]/20 text-xs font-mono-tabular text-[#052E1C] focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1">
                  {isAr ? 'المحافظة' : 'Governorate'}
                </label>
                <select
                  value={governorateId}
                  onChange={(e) => setGovernorateId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#052E1C]/20 text-xs font-bold text-[#052E1C] focus:outline-none focus:border-emerald-600"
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
                  {isAr ? 'ملاحظات أو استفسارات إضافية (اختياري)' : 'Notes (Optional)'}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={400}
                  placeholder={
                    isAr
                      ? 'مثال: مهتمون ببيانات الفرز المبرد أو عقود التوريد لدمشق وحلب...'
                      : 'Any specific crops, routes, or data points needed...'
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#052E1C]/20 text-xs text-[#052E1C] focus:outline-none focus:border-emerald-600 resize-none"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-700">
                  {error}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveView('preview')}
                  className="px-4 py-2.5 rounded-xl bg-white border border-[#052E1C]/20 text-[#052E1C] text-xs font-bold cursor-pointer"
                >
                  {isAr ? 'العودة للملخص' : 'Back to Summary'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[#052E1C] hover:bg-[#0B3B24] disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                  )}
                  <span>{isAr ? 'تأكيد إرسال طلب التقرير' : 'Submit Report Order'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
