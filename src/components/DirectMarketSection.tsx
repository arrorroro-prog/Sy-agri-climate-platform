import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Factory, MessageSquare, PackageCheck, Plus, Sprout } from 'lucide-react';
import { ApprovedRoleRecord, Language, MarketListingRecord } from '../types';
import { CROP_LABELS, SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';

interface DirectMarketSectionProps {
  lang: Language;
  user: User | null;
  isSuperAdmin: boolean;
  approvedRole: ApprovedRoleRecord | null;
  listings: MarketListingRecord[];
  onRequireSignIn: () => void;
  onStartMarketChat: (listing: MarketListingRecord) => void;
  embedded?: boolean;
}

export const DirectMarketSection: React.FC<DirectMarketSectionProps> = ({
  lang,
  user,
  isSuperAdmin,
  approvedRole,
  listings,
  onRequireSignIn,
  onStartMarketChat,
  embedded = false,
}) => {
  const isAr = lang === 'ar';
  const [filterType, setFilterType] = useState<'all' | 'supply_harvest' | 'factory_demand'>('all');
  const [showForm, setShowForm] = useState(false);

  const [listingType, setListingType] = useState<'supply_harvest' | 'factory_demand'>('supply_harvest');
  const [sellerName, setSellerName] = useState('');
  const [crop, setCrop] = useState('olives');
  const [quantityTons, setQuantityTons] = useState('12');
  const [pricePerTon, setPricePerTon] = useState('');
  const [governorateId, setGovernorateId] = useState('idlib');
  const [harvestWindow, setHarvestWindow] = useState('');
  const [notesAr, setNotesAr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState('');

  const filtered = listings.filter(
    (l) => filterType === 'all' || l.listingType === filterType
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireSignIn();
      return;
    }
    setSubmitting(true);
    setSubmitMsg('');
    const autoApprove = isSuperAdmin || approvedRole?.role === 'farmer';
    const path = 'marketListings';
    try {
      await addDoc(collection(db, path), {
        ownerUid: user.uid,
        sellerName: sanitizeText(sellerName || user.displayName || 'Trader', 120),
        listingType,
        crop: sanitizeText(crop, 60),
        quantityTons: Math.max(0.5, Math.min(100000, Number(quantityTons) || 1)),
        pricePerTon: sanitizeText(pricePerTon, 60),
        governorateId: sanitizeText(governorateId, 40),
        harvestWindow: sanitizeText(harvestWindow || (isAr ? 'فوري' : 'Immediate'), 80),
        notesAr: sanitizeText(notesAr || '-', 400),
        notesEn: sanitizeText(notesAr || '-', 400),
        isApproved: autoApprove,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSellerName('');
      setPricePerTon('');
      setHarvestWindow('');
      setNotesAr('');
      setShowForm(false);
      setSubmitMsg(
        autoApprove
          ? isAr
            ? 'تم نشر العرض في سوق الربط المباشر فوراً.'
            : 'Listing published directly to Market Connect.'
          : isAr
            ? 'تم إرسال العرض للمراجعة والاعتماد من المشرفة العليا.'
            : 'Listing submitted for Super Admin approval.'
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="market-section"
      className={
        embedded
          ? 'bg-white border border-[#052E1C]/12 rounded-2xl p-5 sm:p-6 shadow-xs'
          : 'py-10 lg:py-14 bg-[#FBF9F5]'
      }
    >
      <div
        className={
          embedded
            ? 'space-y-5'
            : 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8'
        }
      >
        {/* Market Header Banner */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch mb-8">
          <div className="lg:col-span-7 bg-white border border-[#052E1C]/10 rounded-2xl p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <p className="text-xs font-bold text-emerald-700 mb-1">
                {isAr
                  ? 'سوق الربط المباشر · من المزرعة إلى المصنع والتاجر'
                  : 'Direct Market Connect · Farm-to-Factory & Wholesale Trade'}
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#052E1C] text-balance">
                {isAr
                  ? 'ربط المزارعين مباشرة بالتجار والمصانع التحويلية'
                  : 'Direct Farm-to-Merchant & Processing Factory Exchange'}
              </h2>
              <p className="mt-2.5 text-sm text-[#052E1C]/75 leading-relaxed">
                {isAr
                  ? 'إلغاء الحلقات الوسيطة عبر عرض كميات المحاصيل الجاهزة وطلبات المصانع، مع محادثة داخلية موجهة توثق الاسم ورقم الهاتف قبل فتح التفاوض.'
                  : 'Eliminate intermediaries with transparent harvest supply and factory procurement orders, backed by a guided internal chat verifying contact details before negotiation.'}
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#F3EFE6] rounded-xl border border-[#052E1C]/10">
                <button
                  type="button"
                  onClick={() => setFilterType('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    filterType === 'all' ? 'gloss-emerald text-white' : 'text-[#052E1C]/75'
                  }`}
                >
                  {isAr ? 'الكل' : 'All'}
                </button>
                <button
                  type="button"
                  onClick={() => setFilterType('supply_harvest')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    filterType === 'supply_harvest' ? 'gloss-emerald text-white' : 'text-[#052E1C]/75'
                  }`}
                >
                  {isAr ? 'عروض المزارعين' : 'Farm Supply'}
                </button>
                <button
                  type="button"
                  onClick={() => setFilterType('factory_demand')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    filterType === 'factory_demand' ? 'gloss-emerald text-white' : 'text-[#052E1C]/75'
                  }`}
                >
                  {isAr ? 'طلبات المصانع والتجار' : 'Factory Demand'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowForm((prev) => !prev)}
                className="px-4 py-2 rounded-lg bg-[#052E1C] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-[#0B3B24]"
              >
                <Plus className="w-4 h-4" />
                <span>{isAr ? 'إضافة عرض أو طلب شراء' : 'Post Harvest / Demand'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[#052E1C]/10 min-h-[220px] relative">
            <img
              src="/src/assets/images/market_harvest_connect_1796989866908.jpg"
              alt={
                isAr
                  ? 'صناديق الزيتون والحمضيات والقمح الجاهزة للتسويق المباشر'
                  : 'Freshly harvested olives, oranges, and wheat ready for direct factory trade'
              }
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#052E1C]/85 via-transparent to-transparent" />
            <div className="absolute bottom-0 inset-x-0 p-5 text-white">
              <p className="text-xs font-bold text-emerald-300">
                {isAr ? 'توثيق الصفقات المباشرة' : 'Verified Direct Procurement'}
              </p>
              <p className="text-sm font-medium mt-0.5">
                {isAr
                  ? 'اطلب التفاوض عبر الشات الداخلي الموجه في أي بطاقة عرض'
                  : 'Initiate negotiation via Guided Chat on any active listing'}
              </p>
            </div>
          </div>
        </div>

        {submitMsg && (
          <div className="mb-6 p-3.5 rounded-xl bg-emerald-50 border border-emerald-600/25 text-xs font-bold text-emerald-900">
            {submitMsg}
          </div>
        )}

        {/* New Listing Form */}
        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="mb-8 bg-white border border-[#052E1C]/15 rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            <select
              value={listingType}
              onChange={(e) => setListingType(e.target.value as 'supply_harvest' | 'factory_demand')}
              className="h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-bold"
            >
              <option value="supply_harvest">
                {isAr ? 'عرض محصول من مزارع' : 'Farmer Harvest Supply'}
              </option>
              <option value="factory_demand">
                {isAr ? 'طلب شراء من مصنع / تاجر' : 'Factory / Merchant Demand'}
              </option>
            </select>
            <input
              required
              minLength={2}
              maxLength={120}
              value={sellerName}
              onChange={(e) => setSellerName(e.target.value)}
              placeholder={isAr ? 'اسم المزرعة / المصنع / التاجر' : 'Farm / Factory / Merchant Name'}
              className="h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm"
            />
            <select
              value={crop}
              onChange={(e) => setCrop(e.target.value)}
              className="h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold"
            >
              {Object.entries(CROP_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {isAr ? v.ar : v.en}
                </option>
              ))}
            </select>
            <input
              required
              type="number"
              min={1}
              max={100000}
              value={quantityTons}
              onChange={(e) => setQuantityTons(e.target.value)}
              placeholder={isAr ? 'الكمية بالطن' : 'Quantity (Tons)'}
              className="h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular"
            />
            <input
              required
              maxLength={60}
              value={pricePerTon}
              onChange={(e) => setPricePerTon(e.target.value)}
              placeholder={isAr ? 'السعر الاسترشادي للطن' : 'Target Price / Ton'}
              className="h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm"
            />
            <select
              value={governorateId}
              onChange={(e) => setGovernorateId(e.target.value)}
              className="h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold"
            >
              {SYRIA_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {isAr ? g.nameAr : g.nameEn}
                </option>
              ))}
            </select>
            <input
              required
              maxLength={80}
              value={harvestWindow}
              onChange={(e) => setHarvestWindow(e.target.value)}
              placeholder={isAr ? 'موعد التسليم / الجني' : 'Harvest / Delivery Window'}
              className="h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm"
            />
            <input
              maxLength={400}
              value={notesAr}
              onChange={(e) => setNotesAr(e.target.value)}
              placeholder={isAr ? 'مواصفات الجودة والعبوة' : 'Quality grade & packaging notes'}
              className="h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm sm:col-span-2"
            />
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-lg border border-[#052E1C]/20 text-xs font-bold cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-lg gloss-emerald text-white text-xs font-bold cursor-pointer"
              >
                {submitting
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : isAr
                    ? 'نشر العرض'
                    : 'Submit Listing'}
              </button>
            </div>
          </form>
        )}

        {/* Listings Grid */}
        {filtered.length === 0 ? (
          <div className="bg-white border border-[#052E1C]/10 rounded-2xl p-8 text-center">
            <PackageCheck className="w-8 h-8 text-emerald-700 mx-auto mb-2" />
            <p className="text-sm font-bold text-[#052E1C]">
              {isAr
                ? 'لا توجد عروض سوقية معتمدة حالياً ضمن هذا التصنيف.'
                : 'No approved market listings in this category yet.'}
            </p>
            <p className="text-xs text-[#052E1C]/65 mt-1">
              {isAr
                ? 'أضف أول عرض محصول أو طلب شراء مصنع عبر الزر أعلاه.'
                : 'Add the first harvest supply or factory procurement order above.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((item) => {
              const gov = getGovernorateById(item.governorateId);
              const cropMeta = CROP_LABELS[item.crop as keyof typeof CROP_LABELS];
              const isDemand = item.listingType === 'factory_demand';
              return (
                <div
                  key={item.id}
                  className="bg-white border border-[#052E1C]/10 rounded-2xl p-5 flex flex-col justify-between hover:border-emerald-600/40 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs mb-2">
                      <span className="font-bold text-emerald-800 flex items-center gap-1.5">
                        {isDemand ? (
                          <Factory className="w-3.5 h-3.5" />
                        ) : (
                          <Sprout className="w-3.5 h-3.5" />
                        )}
                        {isDemand
                          ? isAr
                            ? 'طلب مصنع / تاجر'
                            : 'Factory / Buyer Demand'
                          : isAr
                            ? 'عرض محصول مباشر'
                            : 'Direct Farm Supply'}
                      </span>
                      <span className="text-[#052E1C]/60">
                        {isAr ? gov.nameAr : gov.nameEn}
                      </span>
                    </div>

                    <h3 className="text-lg font-extrabold text-[#052E1C]">
                      {cropMeta ? (isAr ? cropMeta.ar : cropMeta.en) : item.crop} ·{' '}
                      <span className="font-mono-tabular">{item.quantityTons}</span>{' '}
                      {isAr ? 'طن' : 'Tons'}
                    </h3>
                    <p className="text-xs font-semibold text-[#052E1C]/75 mt-1">
                      {item.sellerName} · {item.pricePerTon}
                    </p>
                    <p className="text-xs text-[#052E1C]/70 mt-2.5 leading-relaxed">
                      {isAr ? item.notesAr : item.notesEn}
                    </p>
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-[#052E1C]/10 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#052E1C]/60">
                      {item.harvestWindow}
                    </span>
                    <button
                      type="button"
                      onClick={() => onStartMarketChat(item)}
                      className="px-3.5 py-2 rounded-lg gloss-emerald text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{isAr ? 'شات التفاوض الموجه' : 'Guided Trade Chat'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
