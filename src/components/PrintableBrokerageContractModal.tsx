import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Printer, RotateCcw, Scale, X } from 'lucide-react';
import { formatSypPrice } from '../data/marketCrops';
import { Language } from '../types';
import { formatUsd, getTieredCommissionPct } from '../utils/orderPricing';

export interface PrintableBrokerageDealData {
  referenceLabel?: string;
  contractDate?: string;
  governorateName?: string;
  cropAndVariety?: string;
  quantityTons?: number;
  priceCurrency?: 'USD' | 'SYP';
  pricePerTon?: number;
  pricePerTonText?: string;
  totalValueOverride?: number;
  commissionPctOverride?: number;
  secondPartyName?: string;
  secondPartyRole?: 'sorting_center' | 'merchant';
  secondPartyAddress?: string;
  secondPartyNationalId?: string;
}

interface PrintableBrokerageContractModalProps {
  isOpen: boolean;
  lang: Language;
  deal: PrintableBrokerageDealData | null;
  onClose: () => void;
}

function getTodayIso(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Damascus',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function extractDealDateIso(value: unknown): string {
  if (!value) return getTodayIso();
  try {
    if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
      const d = (value as { toDate: () => Date }).toDate();
      if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    }
    if (typeof value === 'object' && value !== null && 'seconds' in value) {
      const sec = Number((value as { seconds: number }).seconds);
      if (Number.isFinite(sec) && sec > 0) return new Date(sec * 1000).toISOString().slice(0, 10);
    }
    if (typeof value === 'string' || typeof value === 'number') {
      const d = new Date(value);
      if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    }
  } catch {
    // Fallback to today below
  }
  return getTodayIso();
}

function formatDateDisplay(iso: string): string {
  if (!iso) return getTodayIso();
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export const PrintableBrokerageContractModal: React.FC<PrintableBrokerageContractModalProps> = ({
  isOpen,
  lang,
  deal,
  onClose,
}) => {
  const isAr = lang === 'ar';

  const [referenceCode, setReferenceCode] = useState('');
  const [contractDate, setContractDate] = useState(getTodayIso());
  const [governorateName, setGovernorateName] = useState('اللاذقية');
  const [cropAndVariety, setCropAndVariety] = useState('');
  const [quantityTonsInput, setQuantityTonsInput] = useState('');
  const [priceCurrency, setPriceCurrency] = useState<'USD' | 'SYP'>('USD');
  const [pricePerTonInput, setPricePerTonInput] = useState('');
  const [pricePerTonNote, setPricePerTonNote] = useState('');
  const [commissionOverride, setCommissionOverride] = useState('');

  // First Party (Broker / ELSO)
  const [firstPartyName, setFirstPartyName] = useState('منصة ELSO للتوريد والوساطة الزراعية');
  const [firstPartyNationalId, setFirstPartyNationalId] = useState('');

  // Second Party (Sorting Center Manager / Merchant)
  const [secondPartyRole, setSecondPartyRole] = useState<'sorting_center' | 'merchant'>('merchant');
  const [secondPartyName, setSecondPartyName] = useState('');
  const [secondPartyNationalId, setSecondPartyNationalId] = useState('');
  const [secondPartyAddress, setSecondPartyAddress] = useState('');

  // Optional witness names (blank renders clean handwritten lines on paper)
  const [witnessOneName, setWitnessOneName] = useState('');
  const [witnessOneNationalId, setWitnessOneNationalId] = useState('');
  const [witnessTwoName, setWitnessTwoName] = useState('');
  const [witnessTwoNationalId, setWitnessTwoNationalId] = useState('');

  useEffect(() => {
    if (!isOpen || !deal) return;
    setReferenceCode(deal.referenceLabel || `ELSO-CT-${getTodayIso().replace(/-/g, '')}`);
    setContractDate(deal.contractDate || getTodayIso());
    setGovernorateName(deal.governorateName || 'اللاذقية');
    setCropAndVariety(deal.cropAndVariety || '');
    setQuantityTonsInput(
      typeof deal.quantityTons === 'number' && deal.quantityTons > 0
        ? String(Number(deal.quantityTons.toFixed(3)))
        : ''
    );
    const cur = deal.priceCurrency === 'SYP' ? 'SYP' : 'USD';
    setPriceCurrency(cur);
    setPricePerTonInput(
      typeof deal.pricePerTon === 'number' && deal.pricePerTon > 0
        ? String(cur === 'USD' ? Number(deal.pricePerTon.toFixed(2)) : Math.round(deal.pricePerTon))
        : ''
    );
    setPricePerTonNote(deal.pricePerTonText || '');
    setCommissionOverride(
      typeof deal.commissionPctOverride === 'number' &&
        deal.commissionPctOverride > 0 &&
        deal.commissionPctOverride !== getTieredCommissionPct(deal.quantityTons || 0)
        ? String(deal.commissionPctOverride)
        : ''
    );
    setSecondPartyRole(deal.secondPartyRole === 'sorting_center' ? 'sorting_center' : 'merchant');
    setSecondPartyName(deal.secondPartyName || '');
    setSecondPartyNationalId(deal.secondPartyNationalId || '');
    setSecondPartyAddress(deal.secondPartyAddress || deal.governorateName || '');
    setWitnessOneName('');
    setWitnessOneNationalId('');
    setWitnessTwoName('');
    setWitnessTwoNationalId('');
  }, [isOpen, deal]);

  // Toggle body print mode class so window.print() outputs strictly the A4 contract sheet
  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('elso-printing-contract');
    return () => {
      document.body.classList.remove('elso-printing-contract');
    };
  }, [isOpen]);

  const parsedTons = useMemo(() => {
    const n = Number(quantityTonsInput.replace(/,/g, '').trim());
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [quantityTonsInput]);

  const autoCommissionPct = useMemo(() => getTieredCommissionPct(parsedTons), [parsedTons]);

  const effectiveCommissionPct = useMemo(() => {
    const raw = commissionOverride.trim();
    if (!raw) return autoCommissionPct;
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0 && n <= 100) {
      return Number(n.toFixed(2));
    }
    return autoCommissionPct;
  }, [commissionOverride, autoCommissionPct]);

  const parsedPricePerTon = useMemo(() => {
    const n = Number(pricePerTonInput.replace(/,/g, '').trim());
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [pricePerTonInput]);

  const totalDealValue = useMemo(() => {
    if (parsedTons > 0 && parsedPricePerTon > 0) {
      return parsedTons * parsedPricePerTon;
    }
    if (deal?.totalValueOverride && deal.totalValueOverride > 0 && !pricePerTonInput.trim()) {
      return deal.totalValueOverride;
    }
    return 0;
  }, [parsedTons, parsedPricePerTon, deal, pricePerTonInput]);

  const commissionValue = useMemo(() => {
    if (totalDealValue <= 0) return 0;
    return totalDealValue * (effectiveCommissionPct / 100);
  }, [totalDealValue, effectiveCommissionPct]);

  const formatAmount = (amount: number): string => {
    if (!Number.isFinite(amount) || amount <= 0) return '—';
    return priceCurrency === 'USD' ? formatUsd(amount) : formatSypPrice(Math.round(amount), true);
  };

  const tierDescriptionAr = useMemo(() => {
    if (parsedTons > 100) return 'أكثر من 100 طن (2%)';
    if (parsedTons >= 20) return 'من 20 إلى 100 طن (3%)';
    return 'أقل من 20 طن (5%)';
  }, [parsedTons]);

  const secondPartyRoleLabelAr =
    secondPartyRole === 'sorting_center' ? 'مركز الفرز والتوضيب' : 'تاجر / مشترٍ';

  const handlePrint = () => {
    window.print();
  };

  if (!isOpen || !deal) return null;

  const modalContent = (
    <div
      className="elso-print-modal-root fixed inset-0 z-[90] bg-black/80 backdrop-blur-xs flex items-start justify-center p-2 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="elso-print-modal-card bg-[#052E1C] border border-emerald-400/35 rounded-2xl max-w-6xl w-full my-auto shadow-2xl overflow-hidden flex flex-col max-h-[95vh]"
        onClick={(e) => e.stopPropagation()}
        dir={isAr ? 'rtl' : 'ltr'}
      >
        {/* Top Action Bar (hidden on print) */}
        <div className="elso-no-print px-4 sm:px-6 py-3.5 bg-[#042316] border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Scale className="w-4.5 h-4.5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                {isAr
                  ? 'إنشاء وطباعة عقد وساطة تجارية ثنائي (A4)'
                  : 'Printable Bilateral Brokerage Contract (A4)'}
              </h3>
              <p className="text-[11px] text-emerald-200/75 truncate">
                {isAr
                  ? `معبأ تلقائياً من الصفقة · الشريحة المطبقة: ${effectiveCommissionPct}% (${tierDescriptionAr})`
                  : `Auto-filled from deal · Applied tier: ${effectiveCommissionPct}%`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>{isAr ? 'طباعة العقد الآن' : 'Print Contract Now'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-white/10 text-white/75 cursor-pointer"
              aria-label={isAr ? 'إغلاق' : 'Close'}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body: Left Editor Panel (hidden on print) + Right Live A4 Preview */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Editable Fields Sidebar (hidden on print) */}
          <div className="elso-no-print lg:col-span-4 bg-[#042316]/90 border-b lg:border-b-0 lg:border-l border-white/10 p-4 space-y-4 overflow-y-auto">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
              <FileText className="w-3.5 h-3.5" />
              <span>{isAr ? 'بيانات إضافية وتعديل قبل الطباعة' : 'Editable Fields Before Printing'}</span>
            </div>

            {/* First Party */}
            <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2.5">
              <div className="text-[11px] font-extrabold text-emerald-300">
                {isAr ? 'الطرف الأول (الوسيط — منصة ELSO)' : 'First Party (Broker — ELSO)'}
              </div>
              <div>
                <label className="block text-[10px] font-bold text-white/70 mb-1">
                  {isAr ? 'اسم الطرف الأول / الوسيط' : 'First Party Name'}
                </label>
                <input
                  type="text"
                  value={firstPartyName}
                  onChange={(e) => setFirstPartyName(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-bold text-white focus:outline-none focus:border-emerald-400"
                  placeholder="الاسم الثلاثي للوسيط / منصة ELSO"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-white/70 mb-1">
                  {isAr ? 'الرقم الوطني للطرف الأول' : 'First Party National ID'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={firstPartyNationalId}
                  onChange={(e) => setFirstPartyNationalId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
                  placeholder="01010000000"
                />
              </div>
            </div>

            {/* Second Party */}
            <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-amber-200">
                  {isAr ? 'الطرف الثاني' : 'Second Party'}
                </span>
                <div className="inline-flex rounded-lg bg-[#052E1C] border border-white/15 p-0.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setSecondPartyRole('sorting_center')}
                    className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                      secondPartyRole === 'sorting_center'
                        ? 'bg-emerald-400 text-[#052E1C]'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {isAr ? 'مركز فرز' : 'Sorting'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSecondPartyRole('merchant')}
                    className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                      secondPartyRole === 'merchant'
                        ? 'bg-emerald-400 text-[#052E1C]'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {isAr ? 'تاجر' : 'Merchant'}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-white/70 mb-1">
                  {isAr ? 'الاسم الثلاثي (مدير مركز الفرز / التاجر)' : 'Full Name'}
                </label>
                <input
                  type="text"
                  value={secondPartyName}
                  onChange={(e) => setSecondPartyName(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-bold text-white focus:outline-none focus:border-emerald-400"
                  placeholder="الاسم الكامل للطرف الثاني"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-white/70 mb-1">
                  {isAr ? 'الرقم الوطني للطرف الثاني' : 'National ID'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={secondPartyNationalId}
                  onChange={(e) => setSecondPartyNationalId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
                  placeholder="01020000000"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-white/70 mb-1">
                  {isAr ? 'عنوان الطرف الثاني' : 'Address'}
                </label>
                <input
                  type="text"
                  value={secondPartyAddress}
                  onChange={(e) => setSecondPartyAddress(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                  placeholder="المدينة / المنطقة / العنوان التفصيلي"
                />
              </div>
            </div>

            {/* Deal Specs (Auto-filled & Editable) */}
            <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2.5">
              <div className="text-[11px] font-extrabold text-sky-200">
                {isAr ? 'بيانات الصفقة (تعبئة تلقائية قابلة للتعديل)' : 'Deal Details (Auto-filled)'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-white/70 mb-1">
                    {isAr ? 'التاريخ' : 'Date'}
                  </label>
                  <input
                    type="date"
                    dir="ltr"
                    value={contractDate}
                    onChange={(e) => setContractDate(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg bg-[#052E1C] border border-white/20 text-[11px] font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-white/70 mb-1">
                    {isAr ? 'المرجع' : 'Ref'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={referenceCode}
                    onChange={(e) => setReferenceCode(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg bg-[#052E1C] border border-white/20 text-[11px] font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-white/70 mb-1">
                    {isAr ? 'المحافظة' : 'Governorate'}
                  </label>
                  <input
                    type="text"
                    value={governorateName}
                    onChange={(e) => setGovernorateName(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-white/70 mb-1">
                    {isAr ? 'الكمية (بالطن)' : 'Qty (Tons)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    dir="ltr"
                    value={quantityTonsInput}
                    onChange={(e) => setQuantityTonsInput(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-mono-tabular font-bold text-emerald-200 focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-white/70 mb-1">
                  {isAr ? 'نوع المحصول والصنف' : 'Crop & Variety'}
                </label>
                <input
                  type="text"
                  value={cropAndVariety}
                  onChange={(e) => setCropAndVariety(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-bold text-white focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-[10px] font-bold text-white/70 mb-1">
                    {isAr ? 'السعر للطن' : 'Price / Ton'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    dir="ltr"
                    value={pricePerTonInput}
                    onChange={(e) => setPricePerTonInput(e.target.value)}
                    placeholder={pricePerTonNote || '0'}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-white/70 mb-1">
                    {isAr ? 'العملة' : 'Currency'}
                  </label>
                  <select
                    value={priceCurrency}
                    onChange={(e) => setPriceCurrency(e.target.value as 'USD' | 'SYP')}
                    className="w-full h-9 px-1.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-bold text-white focus:outline-none focus:border-emerald-400"
                  >
                    <option value="USD">USD</option>
                    <option value="SYP">ل.س جديد</option>
                  </select>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[10px] font-bold text-white/70">
                    {isAr
                      ? `العمولة % (التلقائية: ${autoCommissionPct}%)`
                      : `Commission % (Auto: ${autoCommissionPct}%)`}
                  </label>
                  {commissionOverride.trim() && (
                    <button
                      type="button"
                      onClick={() => setCommissionOverride('')}
                      className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-300 hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>{isAr ? 'تلقائي' : 'Auto'}</span>
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min="0.1"
                  max="100"
                  step="0.1"
                  dir="ltr"
                  value={commissionOverride}
                  onChange={(e) => setCommissionOverride(e.target.value)}
                  placeholder={String(autoCommissionPct)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-amber-400/40 text-xs font-mono-tabular font-bold text-amber-200 focus:outline-none focus:border-amber-300"
                />
                <p className="text-[10px] text-white/55 mt-1">
                  {isAr
                    ? 'الشرائح: أقل من 20 طن = 5% · من 20 إلى 100 طن = 3% · أكثر من 100 طن = 2%'
                    : 'Tiers: <20T = 5% · 20–100T = 3% · >100T = 2%'}
                </p>
              </div>
            </div>

            {/* Optional Witnesses Pre-fill */}
            <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
              <div className="text-[11px] font-extrabold text-white/80">
                {isAr ? 'الشهود (اختياري — يُترك فارغاً للكتابة اليدوية)' : 'Witnesses (Optional)'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={witnessOneName}
                  onChange={(e) => setWitnessOneName(e.target.value)}
                  placeholder="اسم الشاهد الأول"
                  className="h-8 px-2 rounded-lg bg-[#052E1C] border border-white/15 text-[11px] text-white focus:outline-none focus:border-emerald-400"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={witnessOneNationalId}
                  onChange={(e) => setWitnessOneNationalId(e.target.value)}
                  placeholder="الرقم الوطني 1"
                  className="h-8 px-2 rounded-lg bg-[#052E1C] border border-white/15 text-[11px] font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
                />
                <input
                  type="text"
                  value={witnessTwoName}
                  onChange={(e) => setWitnessTwoName(e.target.value)}
                  placeholder="اسم الشاهد الثاني"
                  className="h-8 px-2 rounded-lg bg-[#052E1C] border border-white/15 text-[11px] text-white focus:outline-none focus:border-emerald-400"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={witnessTwoNationalId}
                  onChange={(e) => setWitnessTwoNationalId(e.target.value)}
                  placeholder="الرقم الوطني 2"
                  className="h-8 px-2 rounded-lg bg-[#052E1C] border border-white/15 text-[11px] font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="w-full h-11 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>{isAr ? 'طباعة العقد الآن' : 'Print Contract Now'}</span>
            </button>
          </div>

          {/* Live A4 Printable Legal Sheet (RTL Arabic) */}
          <div className="lg:col-span-8 bg-[#E5E7EB] p-3 sm:p-6 overflow-y-auto flex justify-center">
            <article
              dir="rtl"
              className="elso-print-sheet bg-white text-[#111827] w-full max-w-[210mm] rounded-lg shadow-xl border border-gray-300 p-6 sm:p-9 space-y-5 leading-relaxed"
            >
              {/* Header */}
              <header className="border-b-[3px] border-[#052E1C] pb-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="text-[11px] font-extrabold text-[#047857] tracking-wide">
                    الجمهورية العربية السورية · منصة ELSO للتوريد والوساطة الزراعية
                  </div>
                  <h1 className="text-lg sm:text-[21px] font-extrabold text-[#052E1C] leading-snug">
                    عقد وساطة تجارية وتوريد منتجات زراعية (منصة ELSO)
                  </h1>
                  <p className="text-xs font-bold text-gray-800">
                    حُرّر في مدينة اللاذقية بتاريخ{' '}
                    <span className="font-mono-tabular px-1.5 py-0.5 rounded bg-gray-100 border border-gray-300">
                      {formatDateDisplay(contractDate)}
                    </span>
                  </p>
                </div>
                <div className="text-left shrink-0 space-y-1">
                  <div className="text-[10px] text-gray-500 font-bold">الرقم المرجعي</div>
                  <div
                    dir="ltr"
                    className="inline-block px-2.5 py-1 rounded border border-[#052E1C] text-xs font-extrabold font-mono-tabular text-[#052E1C]"
                  >
                    {referenceCode || 'ELSO-CT'}
                  </div>
                </div>
              </header>

              {/* Parties Identification */}
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-md border border-gray-400 bg-gray-50/70 p-3 space-y-1">
                  <div className="font-extrabold text-[#052E1C] border-b border-gray-300 pb-1">
                    الطرف الأول (الوسيط):
                  </div>
                  <div>
                    <span className="font-bold text-gray-600">الاسم: </span>
                    <span className="font-extrabold text-gray-950">
                      {firstPartyName.trim() || '........................................'}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold text-gray-600">الرقم الوطني: </span>
                    <span dir="ltr" className="font-mono-tabular font-bold text-gray-950">
                      {firstPartyNationalId.trim() || '................................'}
                    </span>
                  </div>
                </div>

                <div className="rounded-md border border-gray-400 bg-gray-50/70 p-3 space-y-1">
                  <div className="font-extrabold text-[#052E1C] border-b border-gray-300 pb-1">
                    الطرف الثاني ({secondPartyRoleLabelAr}):
                  </div>
                  <div>
                    <span className="font-bold text-gray-600">الاسم الثلاثي: </span>
                    <span className="font-extrabold text-gray-950">
                      {secondPartyName.trim() || '........................................'}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold text-gray-600">الرقم الوطني: </span>
                    <span dir="ltr" className="font-mono-tabular font-bold text-gray-950">
                      {secondPartyNationalId.trim() || '................................'}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold text-gray-600">العنوان: </span>
                    <span className="font-bold text-gray-950">
                      {secondPartyAddress.trim() || '........................................'}
                    </span>
                  </div>
                </div>
              </section>

              {/* Legal Clauses 1 - 5 */}
              <section className="space-y-3 text-[12.5px] text-gray-900">
                <div className="space-y-1">
                  <h2 className="font-extrabold text-[#052E1C] text-[13px]">
                    البند 1 (موضوع العقد):
                  </h2>
                  <p className="text-justify pr-2">
                    يتوسط الطرف الأول (منصة ELSO) لتنسيق وتوريد صفقات المنتجات الزراعية لصالح الطرف الثاني مع التجار والمشترين في المحافظات السورية.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <h2 className="font-extrabold text-[#052E1C] text-[13px]">
                    البند 2 (تفاصيل الصفقة):
                  </h2>
                  <table className="w-full border-collapse border border-gray-500 text-xs">
                    <tbody>
                      <tr>
                        <th className="bg-gray-100 border border-gray-400 px-2.5 py-1.5 text-right font-extrabold text-[#052E1C] w-[28%]">
                          المحافظة / الموقع
                        </th>
                        <td className="border border-gray-400 px-2.5 py-1.5 font-bold w-[22%]">
                          {governorateName.trim() || '—'}
                        </td>
                        <th className="bg-gray-100 border border-gray-400 px-2.5 py-1.5 text-right font-extrabold text-[#052E1C] w-[24%]">
                          تاريخ الصفقة
                        </th>
                        <td className="border border-gray-400 px-2.5 py-1.5 font-mono-tabular font-bold w-[26%]">
                          {formatDateDisplay(contractDate)}
                        </td>
                      </tr>
                      <tr>
                        <th className="bg-gray-100 border border-gray-400 px-2.5 py-1.5 text-right font-extrabold text-[#052E1C]">
                          المحصول والصنف
                        </th>
                        <td
                          className="border border-gray-400 px-2.5 py-1.5 font-extrabold"
                          colSpan={3}
                        >
                          {cropAndVariety.trim() || '........................................'}
                        </td>
                      </tr>
                      <tr>
                        <th className="bg-gray-100 border border-gray-400 px-2.5 py-1.5 text-right font-extrabold text-[#052E1C]">
                          الكمية الإجمالية (بالطن)
                        </th>
                        <td className="border border-gray-400 px-2.5 py-1.5 font-mono-tabular font-extrabold">
                          {parsedTons > 0 ? `${parsedTons} طن` : '—'}
                        </td>
                        <th className="bg-gray-100 border border-gray-400 px-2.5 py-1.5 text-right font-extrabold text-[#052E1C]">
                          السعر الإجمالي للطن
                        </th>
                        <td className="border border-gray-400 px-2.5 py-1.5 font-mono-tabular font-extrabold">
                          {parsedPricePerTon > 0
                            ? formatAmount(parsedPricePerTon)
                            : pricePerTonNote || '—'}
                        </td>
                      </tr>
                      <tr>
                        <th className="bg-gray-100 border border-gray-400 px-2.5 py-1.5 text-right font-extrabold text-[#052E1C]">
                          إجمالي قيمة الصفقة
                        </th>
                        <td className="border border-gray-400 px-2.5 py-1.5 font-mono-tabular font-extrabold">
                          {totalDealValue > 0 ? formatAmount(totalDealValue) : '—'}
                        </td>
                        <th className="bg-emerald-50 border border-gray-400 px-2.5 py-1.5 text-right font-extrabold text-[#052E1C]">
                          نسبة العمولة (الشريحة)
                        </th>
                        <td className="bg-emerald-50/70 border border-gray-400 px-2.5 py-1.5 font-extrabold text-[#052E1C]">
                          <span className="font-mono-tabular">{effectiveCommissionPct}%</span>{' '}
                          <span className="text-[10.5px] font-bold text-gray-700">
                            ({tierDescriptionAr})
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <th className="bg-emerald-50 border border-gray-400 px-2.5 py-1.5 text-right font-extrabold text-[#052E1C]">
                          قيمة العمولة المستحقة
                        </th>
                        <td
                          className="bg-emerald-50/70 border border-gray-400 px-2.5 py-1.5 font-mono-tabular font-extrabold text-[#052E1C]"
                          colSpan={3}
                        >
                          {commissionValue > 0 ? formatAmount(commissionValue) : 'تُحتسب وفق إجمالي قيمة الصفقة الفعلية عند التحميل'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="text-[10.5px] text-gray-600">
                    * نظام الشرائح المتدرجة المعتمد لدى منصة ELSO: (5% لأقل من 20 طن، 3% من 20 إلى 100 طن، 2% لأكثر من 100 طن).
                  </p>
                </div>

                <div className="space-y-1">
                  <h2 className="font-extrabold text-[#052E1C] text-[13px]">
                    البند 3 (موعد وطريقة القبض):
                  </h2>
                  <p className="text-justify pr-2 font-semibold">
                    تُستحق العمولة وتُدفع نقداً وفوراً للطرف الأول عند تحميل كل دفعة أو شاحنة وقبل خروجها من موقع التسليم، دون تعليقها على تحصيل الطرف الثاني لأمواله من المشتري.
                  </p>
                </div>

                <div className="space-y-1">
                  <h2 className="font-extrabold text-[#052E1C] text-[13px]">
                    البند 4 (حماية حق الوسيط):
                  </h2>
                  <p className="text-justify pr-2">
                    يلتزم الطرف الثاني بعدم التواصل المباشر أو إبرام صفقات جانبية لتجاوز الطرف الأول مع أي عميل تم تعريفه به عبر منصة ELSO، وتبقى العمولة مستحقة عن أي صفقات لاحقة بينهما.
                  </p>
                </div>

                <div className="space-y-1">
                  <h2 className="font-extrabold text-[#052E1C] text-[13px]">
                    البند 5 (الاختصاص القضائي):
                  </h2>
                  <p className="text-justify pr-2">
                    محاكم مدينة اللاذقية هي المختصة حصراً للبت في أي خلاف.
                  </p>
                </div>
              </section>

              {/* Signatures, 3x3 cm Ink Thumbprint Box, and Witnesses */}
              <footer className="pt-3 border-t-2 border-gray-800 space-y-4 break-inside-avoid">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 text-xs">
                  {/* First Party */}
                  <div className="sm:col-span-5 border border-gray-500 rounded-md p-3 flex flex-col justify-between min-h-[145px]">
                    <div className="space-y-1.5">
                      <div className="font-extrabold text-[#052E1C] text-center border-b border-gray-300 pb-1">
                        الطرف الأول (الوسيط)
                      </div>
                      <div>
                        <span className="font-bold text-gray-600">الاسم: </span>
                        <span className="font-bold">{firstPartyName.trim() || 'منصة ELSO'}</span>
                      </div>
                      <div>
                        <span className="font-bold text-gray-600">الرقم الوطني: </span>
                        <span dir="ltr" className="font-mono-tabular">
                          {firstPartyNationalId.trim() || '........................'}
                        </span>
                      </div>
                    </div>
                    <div className="pt-6 text-center">
                      <div className="border-t border-dotted border-gray-600 pt-1 font-bold text-gray-700 text-[11px]">
                        التوقيع
                      </div>
                    </div>
                  </div>

                  {/* Second Party + 3x3 cm Left Thumbprint Box */}
                  <div className="sm:col-span-7 border border-gray-600 rounded-md p-3 flex flex-col sm:flex-row items-stretch justify-between gap-3 min-h-[145px]">
                    <div className="flex-1 flex flex-col justify-between space-y-1.5">
                      <div className="space-y-1">
                        <div className="font-extrabold text-[#052E1C] border-b border-gray-300 pb-1">
                          الطرف الثاني ({secondPartyRole === 'sorting_center' ? 'مركز الفرز' : 'التاجر'})
                        </div>
                        <div>
                          <span className="font-bold text-gray-600">الاسم الثلاثي: </span>
                          <span className="font-bold">
                            {secondPartyName.trim() || '............................'}
                          </span>
                        </div>
                        <div>
                          <span className="font-bold text-gray-600">الرقم الوطني: </span>
                          <span dir="ltr" className="font-mono-tabular">
                            {secondPartyNationalId.trim() || '........................'}
                          </span>
                        </div>
                      </div>
                      <div className="pt-6 text-center">
                        <div className="border-t border-dotted border-gray-600 pt-1 font-bold text-gray-700 text-[11px]">
                          التوقيع اليدوي
                        </div>
                      </div>
                    </div>

                    {/* Exact 3x3 cm Ink Thumbprint Box */}
                    <div className="flex items-center justify-center shrink-0 self-center">
                      <div className="w-[3cm] h-[3cm] border-2 border-dashed border-gray-800 rounded-sm bg-gray-50 flex flex-col items-center justify-center p-1.5 text-center">
                        <span className="text-[9.5px] leading-tight font-extrabold text-gray-700">
                          مكان بصمة الإبهام الأيسر بالحبر
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Witnesses Section */}
                <div className="border border-gray-500 rounded-md p-3 space-y-2.5 break-inside-avoid">
                  <div className="font-extrabold text-[#052E1C] text-xs text-center border-b border-gray-300 pb-1">
                    الشهود
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[11.5px]">
                    {/* Witness 1 */}
                    <div className="space-y-2 sm:border-l sm:border-gray-300 sm:pl-4">
                      <div className="font-extrabold text-gray-800">الشاهد الأول:</div>
                      <div>
                        <span className="font-bold text-gray-600">الاسم الثلاثي: </span>
                        <span className="font-bold">
                          {witnessOneName.trim() || '........................................'}
                        </span>
                      </div>
                      <div>
                        <span className="font-bold text-gray-600">الرقم الوطني: </span>
                        <span dir="ltr" className="font-mono-tabular">
                          {witnessOneNationalId.trim() || '................................'}
                        </span>
                      </div>
                      <div className="pt-4">
                        <span className="font-bold text-gray-600">التوقيع: </span>
                        <span>................................</span>
                      </div>
                    </div>

                    {/* Witness 2 */}
                    <div className="space-y-2">
                      <div className="font-extrabold text-gray-800">الشاهد الثاني:</div>
                      <div>
                        <span className="font-bold text-gray-600">الاسم الثلاثي: </span>
                        <span className="font-bold">
                          {witnessTwoName.trim() || '........................................'}
                        </span>
                      </div>
                      <div>
                        <span className="font-bold text-gray-600">الرقم الوطني: </span>
                        <span dir="ltr" className="font-mono-tabular">
                          {witnessTwoNationalId.trim() || '................................'}
                        </span>
                      </div>
                      <div className="pt-4">
                        <span className="font-bold text-gray-600">التوقيع: </span>
                        <span>................................</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="text-[10px] text-gray-500 flex items-center justify-between pt-1">
                  <span>حُرّر على نسختين أصليتين لكل طرف نسخة للعمل بمقتضاها.</span>
                  <span dir="ltr" className="font-mono-tabular">
                    ELSO · {referenceCode || 'CONTRACT'}
                  </span>
                </div>
              </footer>
            </article>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
