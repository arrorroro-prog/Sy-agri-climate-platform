import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Award,
  BadgeCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  MapPin,
  MessageCircle,
  Package,
  Scale,
  Sprout,
  Star,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  Language,
  MarketListingRecord,
  MarketOrderRecord,
  MarketOrderStatus,
  ReferencePriceRecord,
} from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import {
  EXCHANGE_CROPS,
  buildReferencePriceDocId,
  formatSypPrice,
  getExchangeCropMeta,
  getSuggestedRegions,
} from '../data/marketCrops';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';

interface AdminMarketTabProps {
  lang: Language;
  marketListings: MarketListingRecord[];
  referencePrices: ReferencePriceRecord[];
  marketOrders?: MarketOrderRecord[];
  marketPricesCsvUrl?: string;
  onSaveMarketPricesCsvUrl?: (url: string) => Promise<void>;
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
  marketOrders = [],
  marketPricesCsvUrl = '',
  onSaveMarketPricesCsvUrl,
  onStatusMessage,
}) => {
  const isAr = lang === 'ar';
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const sortedOrders = useMemo(() => {
    const toMs = (val: unknown): number => {
      if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
        return (val as { toMillis: () => number }).toMillis();
      }
      return 0;
    };
    return [...marketOrders].sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
  }, [marketOrders]);

  const newOrdersCount = useMemo(
    () => marketOrders.filter((o) => o.status === 'new').length,
    [marketOrders]
  );

  const totalEstimatedDealsSyp = useMemo(
    () => marketOrders.reduce((sum, o) => sum + (Number(o.estimatedTotalSyp) || 0), 0),
    [marketOrders]
  );

  const handleUpdateOrderStatus = async (order: MarketOrderRecord, nextStatus: MarketOrderStatus) => {
    setBusyOrderId(order.id);
    try {
      await updateDoc(doc(db, 'marketOrders', order.id), {
        status: nextStatus,
      });
      const label =
        nextStatus === 'new'
          ? isAr ? 'جديد' : 'New'
          : nextStatus === 'contacted'
            ? isAr ? 'تم التواصل' : 'Contacted'
            : isAr ? 'مكتمل' : 'Completed';
      onStatusMessage(
        isAr
          ? `تم تحديث حالة حجز "${order.buyerName}" إلى: ${label}.`
          : `Updated order from "${order.buyerName}" to ${label}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `marketOrders/${order.id}`);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDeleteOrder = async (order: MarketOrderRecord) => {
    setBusyOrderId(order.id);
    try {
      await deleteDoc(doc(db, 'marketOrders', order.id));
      onStatusMessage(
        isAr ? `تم حذف سجل حجز "${order.buyerName}".` : `Deleted order from "${order.buyerName}".`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `marketOrders/${order.id}`);
    } finally {
      setBusyOrderId(null);
    }
  };
  const [csvUrlDraft, setCsvUrlDraft] = useState(marketPricesCsvUrl);
  const [savingCsvUrl, setSavingCsvUrl] = useState(false);
  const [csvUrlError, setCsvUrlError] = useState('');

  React.useEffect(() => {
    setCsvUrlDraft(marketPricesCsvUrl);
  }, [marketPricesCsvUrl]);

  const handleSaveCsvLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveMarketPricesCsvUrl) return;
    setCsvUrlError('');
    const trimmed = csvUrlDraft.trim();
    if (trimmed && !/^https:\/\//i.test(trimmed)) {
      setCsvUrlError(
        isAr
          ? 'يرجى إدخال رابط HTTPS صالح (مثال: رابط النشر على الويب CSV من Google Sheets).'
          : 'Please enter a valid HTTPS Google Sheets CSV URL.'
      );
      return;
    }
    setSavingCsvUrl(true);
    try {
      await onSaveMarketPricesCsvUrl(trimmed);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appSettings/dataHub');
    } finally {
      setSavingCsvUrl(false);
    }
  };
  const [priceGov, setPriceGov] = useState('latakia');
  const [priceRegion, setPriceRegion] = useState('');
  const [priceCrop, setPriceCrop] = useState('tomatoes_greenhouse');
  const [customCropName, setCustomCropName] = useState('');
  const [officialPrice, setOfficialPrice] = useState('');
  const [priceDate, setPriceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingPrice, setSavingPrice] = useState(false);
  const [priceError, setPriceError] = useState('');
  const [previewImg, setPreviewImg] = useState<{ src: string; title: string } | null>(null);
  const [busyListingId, setBusyListingId] = useState<string | null>(null);
  const suggestedRegions = useMemo(() => getSuggestedRegions(priceGov), [priceGov]);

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
    const finalCrop =
      priceCrop === 'other' ? sanitizeText(customCropName, 80) : sanitizeText(priceCrop, 80);
    if (finalCrop.length < 2) {
      setPriceError(
        isAr
          ? 'يرجى كتابة اسم المحصول يدوياً (حرفان على الأقل).'
          : 'Please enter a crop name (at least 2 characters).'
      );
      return;
    }
    const cleanRegion = sanitizeText(priceRegion, 80);
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(priceDate)
      ? priceDate
      : new Date().toISOString().slice(0, 10);
    const priceId = buildReferencePriceDocId(priceGov, finalCrop, cleanRegion);
    setSavingPrice(true);
    try {
      await setDoc(doc(db, 'referencePrices', priceId), {
        governorateId: priceGov,
        crop: finalCrop,
        officialPriceSypKg: Math.round(num),
        priceDate: cleanDate,
        regionName: cleanRegion,
        updatedAt: serverTimestamp(),
      });
      setOfficialPrice('');
      if (priceCrop === 'other') setCustomCropName('');
      const govName = isAr ? getGovernorateById(priceGov).nameAr : getGovernorateById(priceGov).nameEn;
      const cropName = isAr ? getExchangeCropMeta(finalCrop).ar : getExchangeCropMeta(finalCrop).en;
      const locLabel = cleanRegion ? `${govName} — ${cleanRegion}` : govName;
      onStatusMessage(
        isAr
          ? `تم حفظ السعر الاسترشادي الرسمي لـ ${cropName} في ${locLabel}: ${Math.round(num).toLocaleString('en-US')} ل.س/كغ.`
          : `Saved official price for ${cropName} in ${locLabel}: ${Math.round(num).toLocaleString('en-US')} SYP/kg.`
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
      {/* Live Quantity Reservation Notifications (Deal Flow Proof) */}
      <div className="bg-amber-500/10 border border-amber-400/35 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {isAr
                  ? 'إشعارات حجوزات الكميات والصفقات'
                  : 'Quantity Reservation Notifications & Deals'}
              </span>
              {newOrdersCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-400 text-[#052E1C] text-[11px] font-extrabold font-mono-tabular">
                  {isAr ? `${newOrdersCount} جديد` : `${newOrdersCount} new`}
                </span>
              )}
            </h3>
            <p className="text-xs text-white/70 mt-0.5">
              {isAr
                ? 'سجل فوري محمي للمشرفة العليا يوثّق طلبات الحجز المرسلة عبر زر «احجز كمية 📦» لإثبات حركة الصفقات على المنصة.'
                : 'Super Admin-only ledger tracking quantity reservations sent through the exchange.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular font-bold">
            <span className="text-white/85">
              {isAr ? `${sortedOrders.length} طلب حجز` : `${sortedOrders.length} orders`}
            </span>
            {totalEstimatedDealsSyp > 0 && (
              <span className="text-amber-200">
                {isAr
                  ? `قيمة تقديرية: ${formatSypPrice(totalEstimatedDealsSyp, true)}`
                  : `Est. Volume: ${formatSypPrice(totalEstimatedDealsSyp, false)}`}
              </span>
            )}
          </div>
        </div>

        {sortedOrders.length === 0 ? (
          <div className="p-6 text-center rounded-xl bg-white/5 border border-white/10 text-xs text-white/65">
            {isAr
              ? 'لا توجد طلبات حجز كميات مسجلة بعد. ستظهر هنا فوراً عند تأكيد أي مشترٍ لحجز كمية.'
              : 'No quantity reservations recorded yet.'}
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pe-1">
            {sortedOrders.map((order) => {
              const cropMeta = getExchangeCropMeta(order.crop);
              const gov = getGovernorateById(order.governorateId);
              const qtyText =
                order.quantityUnit === 'ton'
                  ? `${order.quantityValue} ${isAr ? 'طن' : 'T'}`
                  : `${order.quantityValue.toLocaleString('en-US')} ${isAr ? 'كغ' : 'kg'}`;
              const isBusyOrder = busyOrderId === order.id;
              const sellerWa = order.sellerPhone
                ? buildWhatsAppUrl(
                    order.sellerPhone,
                    `مرحباً ${order.sellerName}، متابعة من إدارة المنصة بخصوص طلب الحجز من المشتري ${order.buyerName} (${qtyText} ${cropMeta.ar}).`
                  )
                : null;
              const buyerWa = order.buyerPhone
                ? buildWhatsAppUrl(
                    order.buyerPhone,
                    `مرحباً ${order.buyerName}، متابعة من إدارة المنصة بخصوص حجزكم (${qtyText} ${cropMeta.ar}) من ${order.sellerName}.`
                  )
                : null;

              return (
                <div
                  key={order.id}
                  className={`p-3.5 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                    order.status === 'new'
                      ? 'bg-amber-400/15 border-amber-300/50'
                      : 'bg-white/5 border-white/12'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-extrabold text-white text-sm">
                        {order.buyerName}
                      </span>
                      <span className="text-white/60">←</span>
                      <span className="font-bold text-emerald-200">{order.sellerName}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          order.status === 'new'
                            ? 'bg-amber-400 text-[#052E1C]'
                            : order.status === 'contacted'
                              ? 'bg-sky-500/25 text-sky-200 border border-sky-400/35'
                              : 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/35'
                        }`}
                      >
                        {order.status === 'new'
                          ? isAr ? 'جديد' : 'New'
                          : order.status === 'contacted'
                            ? isAr ? 'تم التواصل' : 'Contacted'
                            : isAr ? 'مكتمل' : 'Completed'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/80">
                      <span className="font-bold text-amber-200">
                        {isAr ? cropMeta.ar : cropMeta.en} ({qtyText})
                      </span>
                      <span className="font-mono-tabular font-bold text-emerald-300">
                        {order.estimatedTotalSyp > 0
                          ? formatSypPrice(order.estimatedTotalSyp, isAr)
                          : isAr ? 'حسب الاتفاق' : 'Negotiable'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-white/65">
                        <MapPin className="w-3 h-3" />
                        {isAr ? gov.nameAr : gov.nameEn}
                        {order.regionName ? ` — ${order.regionName}` : ''}
                      </span>
                    </div>

                    {(order.buyerPhone || order.notes) && (
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-white/65">
                        {order.buyerPhone && <span dir="ltr" className="font-mono-tabular">{order.buyerPhone}</span>}
                        {order.notes && <span>{order.notes}</span>}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {buyerWa && (
                      <a
                        href={buyerWa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>{isAr ? 'مشتري' : 'Buyer'}</span>
                      </a>
                    )}
                    {sellerWa && (
                      <a
                        href={sellerWa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>{isAr ? 'مزارع' : 'Seller'}</span>
                      </a>
                    )}
                    <select
                      disabled={isBusyOrder}
                      value={order.status}
                      onChange={(e) =>
                        void handleUpdateOrderStatus(order, e.target.value as MarketOrderStatus)
                      }
                      aria-label={isAr ? 'تحديث حالة الطلب' : 'Order status'}
                      className="h-7 px-2 rounded-lg bg-[#042316] border border-white/20 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <option value="new">{isAr ? 'جديد' : 'New'}</option>
                      <option value="contacted">{isAr ? 'تم التواصل' : 'Contacted'}</option>
                      <option value="completed">{isAr ? 'مكتمل' : 'Completed'}</option>
                    </select>
                    <button
                      type="button"
                      disabled={isBusyOrder}
                      onClick={() => void handleDeleteOrder(order)}
                      className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200 cursor-pointer disabled:opacity-60"
                      aria-label={isAr ? 'حذف الحجز' : 'Delete order'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Google Sheets CSV Auto-Sync Settings Card */}
      {onSaveMarketPricesCsvUrl && (
        <div className="bg-emerald-500/10 border border-emerald-400/35 rounded-2xl p-5 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>
                  {isAr
                    ? 'ربط جدول أسعار المحاصيل (Google Sheets CSV)'
                    : 'Link Crop Prices Sheet (Google Sheets CSV)'}
                </span>
              </h3>
              <p className="text-xs text-white/75 mt-0.5 leading-relaxed">
                {isAr
                  ? 'انشر جدولك في Google Sheets عبر: ملف ← مشاركة ← النشر على الويب ← CSV، ثم الصق الرابط هنا لتتحدّث نشرة الأسعار اليومية في البورصة تلقائياً.'
                  : 'Publish your Google Sheet as CSV (File → Share → Publish to web → CSV) and paste the link here for automatic live updates.'}
              </p>
            </div>
            {marketPricesCsvUrl && (
              <a
                href={marketPricesCsvUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-emerald-200"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{isAr ? 'فتح رابط CSV' : 'Open CSV'}</span>
              </a>
            )}
          </div>

          <form onSubmit={(e) => void handleSaveCsvLink(e)} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="url"
              dir="ltr"
              maxLength={500}
              value={csvUrlDraft}
              onChange={(e) => setCsvUrlDraft(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv"
              aria-label={isAr ? 'رابط جدول أسعار المحاصيل (Google Sheets CSV)' : 'Google Sheets CSV URL'}
              className="flex-1 h-10 px-3 rounded-lg bg-[#042316] border border-emerald-400/40 text-xs font-mono-tabular text-white placeholder:text-white/40"
            />
            <button
              type="submit"
              disabled={savingCsvUrl}
              className="h-10 px-5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#052E1C] text-xs font-extrabold cursor-pointer disabled:opacity-60 shrink-0"
            >
              {savingCsvUrl
                ? isAr
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : isAr
                  ? 'حفظ الرابط وتفعيله'
                  : 'Save & Sync URL'}
            </button>
          </form>

          {csvUrlError && (
            <p className="text-xs font-bold text-red-300">{csvUrlError}</p>
          )}

          <p className="text-[11px] text-emerald-100/80 leading-relaxed">
            {isAr
              ? 'ترتيب الأعمدة الثمانية المدعوم تلقائياً: (1) المحافظة · (2) المنطقة / الصنف · (3) المحصول · (4) السعر الأدنى (ل.س جديدة) · (5) السعر الأعلى (ل.س جديدة) · (6) وحدة القياس · (7) ملاحظات الجودة والطن · (8) تاريخ التحديث.'
              : 'Expected 8 columns: Governorate, Region/Variety, Crop, Min Price, Max Price, Unit, Quality Notes, Updated Date.'}
          </p>
        </div>
      )}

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
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          <select
            value={priceGov}
            onChange={(e) => {
              setPriceGov(e.target.value);
              setPriceRegion('');
            }}
            aria-label={isAr ? 'المحافظة' : 'Governorate'}
            className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-semibold"
          >
            {SYRIA_GOVERNORATES.map((g) => (
              <option key={g.id} value={g.id}>
                {isAr ? g.nameAr : g.nameEn}
              </option>
            ))}
          </select>

          <div>
            <input
              type="text"
              list="admin-region-suggestions"
              maxLength={80}
              value={priceRegion}
              onChange={(e) => setPriceRegion(e.target.value)}
              placeholder={
                isAr
                  ? 'المنطقة / الريف (مثال: بانياس، جبلة، سهل الغاب)'
                  : 'District / Area (optional)'
              }
              aria-label={isAr ? 'المنطقة / الريف' : 'District / Area'}
              className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white placeholder:text-white/40"
            />
            <datalist id="admin-region-suggestions">
              {suggestedRegions.map((reg) => (
                <option key={reg} value={reg} />
              ))}
            </datalist>
          </div>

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

          {priceCrop === 'other' && (
            <input
              required
              type="text"
              minLength={2}
              maxLength={80}
              value={customCropName}
              onChange={(e) => setCustomCropName(e.target.value)}
              placeholder={isAr ? 'اكتب اسم المحصول يدوياً *' : 'Enter custom crop name *'}
              aria-label={isAr ? 'اسم المحصول المخصص' : 'Custom crop name'}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-amber-400/50 text-sm text-white placeholder:text-white/45"
            />
          )}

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
                  <th className="py-2.5 px-3 text-start">{isAr ? 'المحافظة / المنطقة' : 'Gov / District'}</th>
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
                        {rp.regionName ? (
                          <span className="text-emerald-200/85 font-semibold"> — {rp.regionName}</span>
                        ) : null}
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
                          {item.regionName ? ` — ${item.regionName}` : ''}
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
