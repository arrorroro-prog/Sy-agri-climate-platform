import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Award,
  BadgeCheck,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Scale,
  Sprout,
  Star,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { Language, MarketListingRecord, ReferencePriceRecord } from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import {
  EXCHANGE_CROPS,
  formatSypPrice,
  getExchangeCropMeta,
} from '../data/marketCrops';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';

interface AdminMarketTabProps {
  lang: Language;
  marketListings: MarketListingRecord[];
  referencePrices: ReferencePriceRecord[];
  onStatusMessage: (msg: string) => void;
}

function getSafeImageSrc(dataUrl?: string): string | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(dataUrl)) {
    return dataUrl;
  }
  return null;
}

export const AdminMarketTab: React.FC<AdminMarketTabProps> = ({
  lang,
  marketListings,
  referencePrices,
  onStatusMessage,
}) => {
  const isAr = lang === 'ar';
  const [priceGov, setPriceGov] = useState('latakia');
  const [priceCrop, setPriceCrop] = useState('tomatoes');
  const [officialPrice, setOfficialPrice] = useState('');
  const [priceDate, setPriceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingPrice, setSavingPrice] = useState(false);
  const [priceError, setPriceError] = useState('');
  const [previewImg, setPreviewImg] = useState<{ src: string; title: string } | null>(null);
  const [busyListingId, setBusyListingId] = useState<string | null>(null);

  const formatRefDate = (rp: ReferencePriceRecord): string => {
    if (rp.priceDate && /^\d{4}-\d{2}-\d{2}$/.test(rp.priceDate)) return rp.priceDate;
    const raw = rp.updatedAt;
    if (raw && typeof raw === 'object' && 'toDate' in raw && typeof (raw as { toDate: () => Date }).toDate === 'function') {
      return (raw as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
    }
    return '—';
  };

  const sortedListings = useMemo(() => {
    return [...marketListings].sort((a, b) => {
      if (a.isApproved !== b.isApproved) return a.isApproved ? 1 : -1;
      const af = a.isFeatured ? 1 : 0;
      const bf = b.isFeatured ? 1 : 0;
      return bf - af;
    });
  }, [marketListings]);

  const pendingCount = useMemo(
    () => marketListings.filter((m) => !m.isApproved).length,
    [marketListings]
  );
  const approvedCount = marketListings.length - pendingCount;

  const sortedRefPrices = useMemo(() => {
    return [...referencePrices].sort((a, b) => {
      if (a.governorateId !== b.governorateId) {
        return a.governorateId.localeCompare(b.governorateId);
      }
      return a.crop.localeCompare(b.crop);
    });
  }, [referencePrices]);

  const handleSaveOfficialPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    setPriceError('');
    const num = Number(officialPrice);
    if (!Number.isFinite(num) || num <= 0 || num > 100000000) {
      setPriceError(
        isAr ? 'يرجى إدخال سعر استرشادي صحيح بالليرة السورية.' : 'Enter a valid official SYP/kg price.'
      );
      return;
    }
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(priceDate)
      ? priceDate
      : new Date().toISOString().slice(0, 10);
    const priceId = `${priceGov}_${priceCrop}`;
    setSavingPrice(true);
    try {
      await setDoc(doc(db, 'referencePrices', priceId), {
        governorateId: priceGov,
        crop: priceCrop,
        officialPriceSypKg: Math.round(num),
        priceDate: cleanDate,
        updatedAt: serverTimestamp(),
      });
      setOfficialPrice('');
      const govName = isAr ? getGovernorateById(priceGov).nameAr : getGovernorateById(priceGov).nameEn;
      const cropName = isAr ? getExchangeCropMeta(priceCrop).ar : getExchangeCropMeta(priceCrop).en;
      onStatusMessage(
        isAr
          ? `تم حفظ السعر الاسترشادي الرسمي لـ ${cropName} في ${govName}: ${Math.round(num).toLocaleString('en-US')} ل.س/كغ.`
          : `Saved official price for ${cropName} in ${govName}: ${Math.round(num).toLocaleString('en-US')} SYP/kg.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `referencePrices/${priceId}`);
    } finally {
      setSavingPrice(false);
    }
  };

  const handleDeleteRefPrice = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'referencePrices', id));
      onStatusMessage(isAr ? 'تم حذف السعر الاسترشادي الرسمي.' : 'Deleted official reference price.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `referencePrices/${id}`);
    }
  };

  const handleToggleApproval = async (item: MarketListingRecord) => {
    setBusyListingId(item.id);
    const nextApproved = !item.isApproved;
    try {
      await updateDoc(doc(db, 'marketListings', item.id), {
        isApproved: nextApproved,
        status: nextApproved ? 'approved' : 'pending',
        updatedAt: serverTimestamp(),
      });
      onStatusMessage(
        nextApproved
          ? isAr
            ? `تم اعتماد ونشر عرض "${item.sellerName}" في بورصة المحاصيل.`
            : `Approved and published "${item.sellerName}".`
          : isAr
            ? `تم إخفاء عرض "${item.sellerName}" وإعادته لقيد المراجعة.`
            : `Unpublished "${item.sellerName}".`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `marketListings/${item.id}`);
    } finally {
      setBusyListingId(null);
    }
  };

  const handleToggleFeatured = async (item: MarketListingRecord) => {
    setBusyListingId(item.id);
    const nextFeatured = !item.isFeatured;
    try {
      await updateDoc(doc(db, 'marketListings', item.id), {
        isFeatured: nextFeatured,
        updatedAt: serverTimestamp(),
      });
      onStatusMessage(
        nextFeatured
          ? isAr
            ? `تم تمييز "${item.sellerName}" في صدارة القائمة بإطار ذهبي ⭐.`
            : `Featured "${item.sellerName}" at the top of the exchange.`
          : isAr
            ? `تم إلغاء تمييز "${item.sellerName}".`
            : `Removed featured status from "${item.sellerName}".`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `marketListings/${item.id}`);
    } finally {
      setBusyListingId(null);
    }
  };

  const handleDeleteListing = async (item: MarketListingRecord) => {
    setBusyListingId(item.id);
    try {
      await deleteDoc(doc(db, 'marketListings', item.id));
      onStatusMessage(
        isAr ? `تم حذف عرض "${item.sellerName}".` : `Deleted "${item.sellerName}".`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `marketListings/${item.id}`);
    } finally {
      setBusyListingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Official Reference Prices Manager */}
      <div className="bg-white/5 border border-white/15 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Scale className="w-4 h-4 text-amber-300" />
              <span>
                {isAr
                  ? 'إدارة البورصة والأسعار · تحديث السعر الاسترشادي الرسمي (ل.س / كغ)'
                  : 'Exchange & Prices · Official Reference Price Manager (SYP / kg)'}
              </span>
            </h3>
            <p className="text-xs text-white/65 mt-0.5">
              {isAr
                ? 'تظهر هذه الأسعار فوراً في لوحة الأسعار المرجعية الهجينة أعلى قسم البورصة وتُقارن بمتوسط عروض المزارعين.'
                : 'These benchmark prices appear immediately in the Hybrid Reference Price Board.'}
            </p>
          </div>
          <span className="text-xs font-mono-tabular text-amber-200 font-bold">
            {isAr ? `${sortedRefPrices.length} سعر رسمي مُسجّل` : `${sortedRefPrices.length} saved`}
          </span>
        </div>

        <form
          onSubmit={handleSaveOfficialPrice}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
        >
          <select
            value={priceGov}
            onChange={(e) => setPriceGov(e.target.value)}
            aria-label={isAr ? 'المحافظة' : 'Governorate'}
            className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-semibold"
          >
            {SYRIA_GOVERNORATES.map((g) => (
              <option key={g.id} value={g.id}>
                {isAr ? g.nameAr : g.nameEn}
              </option>
            ))}
          </select>

          <select
            value={priceCrop}
            onChange={(e) => setPriceCrop(e.target.value)}
            aria-label={isAr ? 'المحصول' : 'Crop'}
            className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-semibold"
          >
            {EXCHANGE_CROPS.map((c) => (
              <option key={c.id} value={c.id}>
                {isAr ? c.ar : c.en}
              </option>
            ))}
          </select>

          <input
            required
            type="number"
            min={1}
            max={100000000}
            step="any"
            value={officialPrice}
            onChange={(e) => setOfficialPrice(e.target.value)}
            placeholder={isAr ? 'السعر الرسمي (ل.س / كغ)' : 'Official price (SYP/kg)'}
            aria-label={isAr ? 'السعر الرسمي بالجملة' : 'Official wholesale price'}
            className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-mono-tabular placeholder:text-white/40"
          />

          <input
            required
            type="date"
            value={priceDate}
            onChange={(e) => setPriceDate(e.target.value)}
            aria-label={isAr ? 'تاريخ النشرة' : 'Bulletin date'}
            className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-mono-tabular"
          />

          <button
            type="submit"
            disabled={savingPrice}
            className="h-10 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold cursor-pointer disabled:opacity-60"
          >
            {savingPrice
              ? isAr
                ? 'جاري الحفظ...'
                : 'Saving...'
              : isAr
                ? 'حفظ السعر الرسمي'
                : 'Save Official Price'}
          </button>
        </form>

        {priceError && (
          <p className="text-xs font-bold text-red-300">{priceError}</p>
        )}

        {sortedRefPrices.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full text-xs">
              <thead className="bg-white/5 text-white/70">
                <tr>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'المحافظة' : 'Governorate'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'المحصول' : 'Crop'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'السعر الرسمي (ل.س/كغ)' : 'Official (SYP/kg)'}</th>
                  <th className="py-2.5 px-3 text-start">{isAr ? 'تاريخ التحديث' : 'Updated'}</th>
                  <th className="py-2.5 px-3 text-end">{isAr ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {sortedRefPrices.map((rp) => {
                  const gov = getGovernorateById(rp.governorateId);
                  const meta = getExchangeCropMeta(rp.crop);
                  return (
                    <tr key={rp.id} className="hover:bg-white/5">
                      <td className="py-2.5 px-3 font-bold text-white">
                        {isAr ? gov.nameAr : gov.nameEn}
                      </td>
                      <td className="py-2.5 px-3 text-emerald-200 font-semibold">
                        {isAr ? meta.ar : meta.en}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular font-extrabold text-amber-200">
                        {formatSypPrice(rp.officialPriceSypKg, isAr)} / {isAr ? 'كغ' : 'kg'}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular text-white/75">
                        {formatRefDate(rp)}
                      </td>
                      <td className="py-2.5 px-3 text-end">
                        <button
                          type="button"
                          onClick={() => void handleDeleteRefPrice(rp.id)}
                          className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200 cursor-pointer"
                          aria-label={isAr ? 'حذف السعر' : 'Delete price'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Market Listings Moderation List with Thumbnails */}
      <div className="bg-white/5 border border-white/15 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-white">
            {isAr
              ? 'مراجعة واعتماد عروض بورصة المحاصيل'
              : 'Crop Exchange Listings Moderation'}
          </h3>
          <div className="flex items-center gap-3 text-xs font-bold font-mono-tabular">
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Clock className="w-3.5 h-3.5" />
              {isAr ? `بانتظار الاعتماد: ${pendingCount}` : `Pending: ${pendingCount}`}
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isAr ? `منشور: ${approvedCount}` : `Approved: ${approvedCount}`}
            </span>
          </div>
        </div>

        {sortedListings.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-white/5 border border-white/10 text-xs text-white/65">
            {isAr ? 'لا توجد عروض سوقية مسجلة حالياً.' : 'No market listings submitted yet.'}
          </div>
        ) : (
          <div className="space-y-3">
            {sortedListings.map((item) => {
              const gov = getGovernorateById(item.governorateId);
              const meta = getExchangeCropMeta(item.crop);
              const safeImg = getSafeImageSrc(item.imageDataUrl);
              const gradeText =
                item.qualityGrade === 'grade_2'
                  ? isAr
                    ? 'نخب ثاني'
                    : 'Grade 2'
                  : item.qualityGrade === 'grade_1'
                    ? isAr
                      ? 'نخب أول'
                      : 'Grade 1'
                    : null;
              const qtyText =
                item.quantityLabel || `${item.quantityTons} ${isAr ? 'طن' : 'T'}`;
              const priceText =
                typeof item.pricePerKgSyp === 'number' && item.pricePerKgSyp > 0
                  ? `${formatSypPrice(item.pricePerKgSyp, isAr)} / ${isAr ? 'كغ' : 'kg'}`
                  : item.pricePerTon;
              const waUrl = item.whatsappPhone
                ? buildWhatsAppUrl(
                    item.whatsappPhone,
                    `مرحباً ${item.sellerName}، بخصوص عرضك (${meta.ar}) في بورصة المحاصيل السورية.`
                  )
                : null;
              const isBusy = busyListingId === item.id;

              const isDemand = item.listingType === 'factory_demand';
              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    item.isFeatured
                      ? 'bg-amber-500/15 border-2 border-amber-400 shadow-sm shadow-amber-500/10'
                      : item.isApproved
                        ? 'bg-white/5 border-white/10'
                        : 'bg-amber-500/10 border-amber-400/35'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {/* Thumbnail */}
                    {safeImg ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImg({
                            src: safeImg,
                            title: `${item.sellerName} · ${meta.ar}`,
                          })
                        }
                        className="w-20 h-20 rounded-xl overflow-hidden border border-white/20 shrink-0 cursor-pointer hover:opacity-90"
                        title={isAr ? 'اضغط لتكبير الصورة' : 'Click to enlarge'}
                      >
                        <img
                          src={safeImg}
                          alt={meta.ar}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ) : (
                      <div className="w-20 h-20 rounded-xl bg-white/10 border border-white/15 flex flex-col items-center justify-center shrink-0 text-emerald-200">
                        {isDemand ? (
                          <Store className="w-6 h-6 text-amber-300 opacity-90" />
                        ) : (
                          <Sprout className="w-6 h-6 opacity-80" />
                        )}
                        <span className="text-[10px] font-bold mt-1">{meta.ar}</span>
                      </div>
                    )}

                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-sm text-white">
                          {item.sellerName}
                        </span>
                        {isDemand && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-sky-500/20 text-sky-200 border border-sky-400/35 inline-flex items-center gap-1">
                            {item.isMerchantVerified && (
                              <BadgeCheck className="w-3.5 h-3.5 text-emerald-300" />
                            )}
                            <span>{isAr ? 'طلب تاجر' : 'Buyer Request'}</span>
                          </span>
                        )}
                        {item.isFeatured && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-extrabold bg-amber-400 text-[#052E1C] inline-flex items-center gap-1">
                            <Star className="w-3 h-3 fill-[#052E1C]" />
                            <span>{isAr ? 'مميز في الأعلى' : 'Featured'}</span>
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            item.isApproved
                              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                              : 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                          }`}
                        >
                          {item.isApproved
                            ? isAr
                              ? 'منشور ومعتمد'
                              : 'Published'
                            : isAr
                              ? 'بانتظار الاعتماد'
                              : 'Pending Review'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/80">
                        <span className="font-bold text-emerald-200">
                          {isAr ? meta.ar : meta.en} ({qtyText})
                        </span>
                        <span className="font-mono-tabular font-bold text-amber-200">
                          {priceText}
                        </span>
                        <span className="inline-flex items-center gap-1 text-white/70">
                          <MapPin className="w-3 h-3" />
                          {isAr ? gov.nameAr : gov.nameEn}
                        </span>
                        {gradeText && (
                          <span className="inline-flex items-center gap-1 text-white/80">
                            <Award className="w-3 h-3 text-amber-300" />
                            {gradeText}
                          </span>
                        )}
                      </div>

                      {item.whatsappPhone && (
                        <div className="text-[11px] text-white/65 flex items-center gap-2 font-mono-tabular">
                          <span dir="ltr">{item.whatsappPhone}</span>
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-300 hover:underline font-sans font-bold"
                            >
                              <MessageCircle className="w-3 h-3" />
                              {isAr ? 'واتساب' : 'WhatsApp'}
                            </a>
                          )}
                        </div>
                      )}

                      {item.notesAr && item.notesAr !== '-' && (
                        <p className="text-[11px] text-white/60 line-clamp-2">
                          {isAr ? item.notesAr : item.notesEn}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Admin Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleFeatured(item)}
                      className={`px-3 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 whitespace-nowrap border transition-colors ${
                        item.isFeatured
                          ? 'bg-amber-400 hover:bg-amber-300 text-[#052E1C] border-amber-300'
                          : 'bg-amber-500/15 hover:bg-amber-500/30 text-amber-200 border-amber-400/40'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${item.isFeatured ? 'fill-[#052E1C]' : ''}`} />
                      <span>
                        {item.isFeatured
                          ? isAr
                            ? 'إلغاء التمييز'
                            : 'Unfeature'
                          : isAr
                            ? 'تمييز في الأعلى ⭐'
                            : 'Feature Top ⭐'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleApproval(item)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-extrabold cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                        item.isApproved
                          ? 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
                          : 'gloss-emerald text-white'
                      }`}
                    >
                      {item.isApproved
                        ? isAr
                          ? 'إخفاء'
                          : 'Unpublish'
                        : isAr
                          ? 'اعتماد ونشر'
                          : 'Approve & Publish'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteListing(item)}
                      className="px-2.5 py-2 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      aria-label={isAr ? 'حذف العرض' : 'Delete listing'}
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>{isAr ? 'حذف' : 'Delete'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inline Image Lightbox Modal */}
      {previewImg && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewImg(null)}
        >
          <div
            className="bg-[#052E1C] border border-white/20 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-white truncate">{previewImg.title}</span>
              <button
                type="button"
                onClick={() => setPreviewImg(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 cursor-pointer"
                aria-label={isAr ? 'إغلاق' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewImg.src}
              alt={previewImg.title}
              className="w-full max-h-[70vh] object-contain bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
};
