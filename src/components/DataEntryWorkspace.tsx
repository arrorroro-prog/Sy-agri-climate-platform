import React, { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { CheckCircle2, Clock, Loader2, PlusCircle, Send, Sprout, UserCheck } from 'lucide-react';
import { Language, MarketListingRecord, SeasonalMissionRecord } from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import { EXCHANGE_CROPS, getExchangeCropMeta } from '../data/marketCrops';
import { OperationType, auth, db, handleFirestoreError, sanitizeText } from '../firebase';
import { SeasonalMissionsPanel } from './SeasonalMissionsPanel';

interface DataEntryWorkspaceProps {
  lang: Language;
  myPendingListings: MarketListingRecord[];
  seasonalMissions?: SeasonalMissionRecord[];
  onOpenRegistrationForm: () => void;
}

export const DataEntryWorkspace: React.FC<DataEntryWorkspaceProps> = ({
  lang,
  myPendingListings,
  seasonalMissions = [],
  onOpenRegistrationForm,
}) => {
  const isAr = lang === 'ar';

  const [listingType, setListingType] = useState<'supply_harvest' | 'factory_demand'>(
    'supply_harvest'
  );
  const [sellerName, setSellerName] = useState('');
  const [governorateId, setGovernorateId] = useState('latakia');
  const [crop, setCrop] = useState('citrus');
  const [quantityTons, setQuantityTons] = useState('5');
  const [pricePerTon, setPricePerTon] = useState('');
  const [harvestWindow, setHarvestWindow] = useState(
    isAr ? 'متاح خلال أسبوع' : 'Available this week'
  );
  const [notes, setNotes] = useState('');
  const [missionId, setMissionId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const activeMissions = seasonalMissions.filter((m) => m.status === 'active');

  const handleSubmitPendingOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');

    const currentUser = auth.currentUser;
    if (!currentUser) {
      setErrorMsg(isAr ? 'يرجى تسجيل الدخول أولاً.' : 'Please sign in first.');
      return;
    }

    const cleanName = sanitizeText(sellerName, 120);
    const parsedQty = Number(quantityTons);
    const cleanPrice = sanitizeText(pricePerTon, 60) || (isAr ? 'حسب الاتفاق' : 'Negotiable');

    if (cleanName.length < 2) {
      setErrorMsg(
        isAr ? 'يرجى إدخال اسم المزارع أو التاجر.' : 'Please enter farmer or merchant name.'
      );
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0 || parsedQty > 100000) {
      setErrorMsg(isAr ? 'يرجى إدخال كمية صالحة بالطن.' : 'Enter a valid quantity in tons.');
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'marketListings'), {
        ownerUid: currentUser.uid,
        sellerName: cleanName,
        listingType,
        crop,
        quantityTons: Number(parsedQty.toFixed(2)),
        quantityLabel: sanitizeText(`${Number(parsedQty.toFixed(2))} طن`, 80),
        pricePerTon: cleanPrice,
        qualityGrade: 'grade_1',
        governorateId,
        harvestWindow: sanitizeText(harvestWindow || 'متاح حالياً', 80),
        notesAr: sanitizeText(
          notes || 'مُدخل بالنيابة عبر موظف إدخال البيانات (بانتظار اعتماد الإدارة العليا)',
          400
        ),
        notesEn: sanitizeText(
          notes || 'Submitted on behalf by Data Entry staff (pending Super Admin approval)',
          400
        ),
        isApproved: false,
        isMerchantVerified: false,
        isFeatured: false,
        isAdminVerifiedDeal: false,
        status: 'pending',
        ...(missionId ? { missionId } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSellerName('');
      setPricePerTon('');
      setNotes('');
      setMissionId('');
      setStatusMsg(
        isAr
          ? 'تم إرسال العرض/الطلب بنجاح كمسودة معلّقة بانتظار المراجعة والاعتماد النهائي من الإدارة العليا.'
          : 'Offer/request submitted as pending for Super Admin final approval.'
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'marketListings');
      setErrorMsg(isAr ? 'تعذر إرسال العرض حالياً.' : 'Failed to submit listing.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <SeasonalMissionsPanel lang={lang} missions={seasonalMissions} isAdmin={false} />

      <section className="rounded-2xl bg-sky-950/95 border border-sky-400/35 text-white p-5 sm:p-6 shadow-md space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-300">
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? 'بوابة موظف إدخال البيانات (المرحلة 1 فقط — بدون اعتماد نهائي أو بيانات مالية)'
                : 'Data Entry Portal (Stage 1 Only — No Final Approval or Finance)'}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-white">
            {isAr
              ? 'إضافة العروض بالنيابة ونماذج التسجيل المبدئية'
              : 'On-Behalf Pending Listings & Stage 1 Registration'}
          </h2>
        </div>

        <button
          type="button"
          onClick={onOpenRegistrationForm}
          className="h-10 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#052E1C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Sprout className="w-4 h-4 shrink-0" />
          <span>
            {isAr ? 'فتح نموذج التسجيل (المرحلة 1)' : 'Open Stage 1 Registration Form'}
          </span>
        </button>
      </div>

      {/* On-behalf Pending Offer Form */}
      <form
        onSubmit={handleSubmitPendingOffer}
        className="rounded-xl bg-[#042316]/75 border border-white/15 p-4 space-y-4"
      >
        <h3 className="text-sm font-extrabold text-sky-200 flex items-center gap-1.5">
          <PlusCircle className="w-4 h-4 shrink-0" />
          <span>
            {isAr
              ? 'إضافة عرض بيع أو طلب شراء بالنيابة (معلّق للمراجعة)'
              : 'Add Pending Sell Offer or Buy Request on Behalf'}
          </span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-sky-100 mb-1">
              {isAr ? 'نوع الإعلان' : 'Type'}
            </label>
            <select
              value={listingType}
              onChange={(e) =>
                setListingType(e.target.value as 'supply_harvest' | 'factory_demand')
              }
              className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-bold text-white"
            >
              <option value="supply_harvest">
                {isAr ? 'عرض محصول للبيع (مزارع)' : 'Crop Supply Offer'}
              </option>
              <option value="factory_demand">
                {isAr ? 'طلب شراء (تاجر / مصنع)' : 'Merchant / Factory Demand'}
              </option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-sky-100 mb-1">
              {isAr ? 'اسم المزارع أو التاجر *' : 'Farmer / Merchant Name *'}
            </label>
            <input
              required
              type="text"
              maxLength={120}
              value={sellerName}
              onChange={(e) => setSellerName(e.target.value)}
              placeholder={isAr ? 'مثال: شركة الساحل للتجارة / مزرعة النور' : 'Name...'}
              className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-sky-100 mb-1">
              {isAr ? 'المحافظة' : 'Governorate'}
            </label>
            <select
              value={governorateId}
              onChange={(e) => setGovernorateId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-bold text-white"
            >
              {SYRIA_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {isAr ? g.nameAr : g.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-sky-100 mb-1">
              {isAr ? 'المحصول' : 'Crop'}
            </label>
            <select
              value={crop}
              onChange={(e) => setCrop(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-bold text-white"
            >
              {EXCHANGE_CROPS.map((c) => (
                <option key={c.id} value={c.id}>
                  {isAr ? c.ar : c.en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-sky-100 mb-1">
              {isAr ? 'الكمية (طن) *' : 'Quantity (tons) *'}
            </label>
            <input
              required
              type="number"
              min={0.1}
              step="any"
              value={quantityTons}
              onChange={(e) => setQuantityTons(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-mono-tabular text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-sky-100 mb-1">
              {isAr ? 'السعر المقترح' : 'Proposed Price'}
            </label>
            <input
              type="text"
              maxLength={60}
              value={pricePerTon}
              onChange={(e) => setPricePerTon(e.target.value)}
              placeholder={isAr ? 'مثال: حسب الاتفاق / 450$ للطن' : 'e.g. Negotiable'}
              className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-sky-100 mb-1">
              {isAr ? 'موعد التوفر / التسليم' : 'Availability Window'}
            </label>
            <input
              type="text"
              maxLength={80}
              value={harvestWindow}
              onChange={(e) => setHarvestWindow(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs text-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-sky-100 mb-1">
              {isAr ? 'ملاحظات إدخال مبدئية' : 'Initial Notes'}
            </label>
            <input
              type="text"
              maxLength={350}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isAr ? 'تفاصيل التعبئة أو الموقع التقريبي...' : 'Packing or notes...'}
              className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs text-white"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-[11px] font-bold text-sky-100 mb-1">
              {isAr ? 'تابع لمهمة موسمية (اختياري)' : 'Linked Seasonal Mission (optional)'}
            </label>
            <select
              value={missionId}
              onChange={(e) => setMissionId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-bold text-white"
            >
              <option value="">
                {isAr ? '— بدون ربط بمهمة موسمية —' : '— Not linked to a mission —'}
              </option>
              {activeMissions.map((m) => {
                const cm = getExchangeCropMeta(m.targetCrop);
                return (
                  <option key={m.id} value={m.id}>
                    {m.title} ({isAr ? cm.ar : cm.en} · {m.targetTons} {isAr ? 'طن' : 't'})
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-rose-500/20 border border-rose-400/50 text-xs font-bold text-rose-100">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="p-2.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-xs font-bold text-emerald-100 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="h-9 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#052E1C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Send className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {isAr ? 'إرسال كمعلّق لمراجعة الإدارة' : 'Submit as Pending'}
            </span>
          </button>
        </div>
      </form>

      {/* Own Submitted Pending Offers */}
      {myPendingListings.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-extrabold text-sky-200 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isAr
                ? `العروض التي أدخلتها (${myPendingListings.length})`
                : `Your Submitted Listings (${myPendingListings.length})`}
            </span>
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {myPendingListings.map((item) => {
              const g = getGovernorateById(item.governorateId);
              const cropMeta = getExchangeCropMeta(item.crop);
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-white">{item.sellerName}</div>
                    <div className="text-white/70 mt-0.5">
                      {isAr ? cropMeta.ar : cropMeta.en} · {item.quantityTons}{' '}
                      {isAr ? 'طن' : 'tons'} · {isAr ? g.nameAr : g.nameEn}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-amber-500/25 border border-amber-400/45 text-amber-100 text-[10px] font-bold whitespace-nowrap">
                    {item.isApproved
                      ? isAr
                        ? 'معتمد'
                        : 'Approved'
                      : isAr
                        ? 'بانتظار اعتماد الإدارة'
                        : 'Pending Admin'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      </section>
    </div>
  );
};
