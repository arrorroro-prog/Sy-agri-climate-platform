import React, { useState } from 'react';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  BadgeCheck,
  CheckCircle2,
  MessageCircle,
  ShieldCheck,
  Store,
  Sprout,
  Zap,
} from 'lucide-react';
import { Language } from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import { EXCHANGE_CROPS, getExchangeCropMeta } from '../data/marketCrops';
import {
  OperationType,
  SUPER_ADMIN_TITLE_AR,
  auth,
  db,
  handleFirestoreError,
  isSuperAdminUser,
  sanitizeText,
} from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';

interface AdminQuickMerchantToolProps {
  lang: Language;
  onStatusMessage?: (msg: string) => void;
}

const DEFAULT_DELIVERY_OPTION = 'تسليم أرض المزرعة / البراد';
const DEFAULT_PAYMENT_METHOD = 'نقداً عند المعاينة والاستلام';

const DELIVERY_CHOICES = [
  'تسليم أرض المزرعة / البراد',
  'التوصيل متاح ضمن المحافظة',
  'الشحن متاح لجميع المحافظات عبر شركات النقل',
];

const PAYMENT_CHOICES = [
  'نقداً عند المعاينة والاستلام',
  'دفع إلكتروني (سيريتل كاش / MTN / شام كاش)',
  'حوالة داخلية (القدموس / الهرم / الفؤاد)',
];

function buildProxyMerchantRegId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `merchant_proxy_${Date.now()}_${rand}`;
}

export const AdminQuickMerchantTool: React.FC<AdminQuickMerchantToolProps> = ({
  lang,
  onStatusMessage,
}) => {
  const isAr = lang === 'ar';

  const [listingType, setListingType] = useState<'factory_demand' | 'supply_harvest'>(
    'factory_demand'
  );
  const [merchantName, setMerchantName] = useState('');
  const [governorateId, setGovernorateId] = useState('latakia');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [crop, setCrop] = useState('citrus');
  const [customCrop, setCustomCrop] = useState('');
  const [quantityTons, setQuantityTons] = useState('');
  const [proposedPriceSypKg, setProposedPriceSypKg] = useState('');
  const [deliveryOption, setDeliveryOption] = useState(DEFAULT_DELIVERY_OPTION);
  const [paymentMethod, setPaymentMethod] = useState(DEFAULT_PAYMENT_METHOD);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [publishedInfo, setPublishedInfo] = useState<{
    merchantName: string;
    cropLabel: string;
    quantityTons: number;
    priceText: string;
    govLabel: string;
    listingType: 'factory_demand' | 'supply_harvest';
    phone: string;
    waUrl: string | null;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setPublishedInfo(null);

    const currentUser = auth.currentUser;
    if (!isSuperAdminUser(currentUser) || !currentUser) {
      setErrorMsg(
        isAr
          ? 'هذه الأداة محمية ومحصورة بحساب المشرفة العليا فقط.'
          : 'This tool is restricted strictly to the verified Super Admin account.'
      );
      return;
    }

    const cleanName = sanitizeText(merchantName, 120);
    if (cleanName.length < 2) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال اسم التاجر أو المكتب (حرفان على الأقل).'
          : 'Please enter the merchant or office name (at least 2 characters).'
      );
      return;
    }

    const cleanPhone = sanitizeText(whatsappPhone, 32);
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    if (phoneDigits.length < 8) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال رقم واتساب صالح للتاجر (8 أرقام على الأقل).'
          : 'Please enter a valid merchant WhatsApp number (at least 8 digits).'
      );
      return;
    }

    const finalCrop =
      crop === 'other' ? sanitizeText(customCrop, 60) : sanitizeText(crop, 60);
    if (finalCrop.length < 2) {
      setErrorMsg(
        isAr
          ? 'يرجى تحديد المحصول أو كتابة اسمه يدوياً (حرفان على الأقل).'
          : 'Please select or type a crop name (at least 2 characters).'
      );
      return;
    }

    const qtyNum = Number(quantityTons);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0 || qtyNum > 100000) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال كمية صحيحة بالطن (أكبر من صفر).'
          : 'Please enter a valid quantity in tons (> 0).'
      );
      return;
    }

    const priceRaw = proposedPriceSypKg.trim();
    const priceNum = priceRaw ? Number(priceRaw) : 0;
    if (priceRaw && (!Number.isFinite(priceNum) || priceNum < 0 || priceNum > 100000000)) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال سعر مقترح صالح أو ترك الحقل فارغاً (حسب الاتفاق).'
          : 'Please enter a valid proposed price or leave blank.'
      );
      return;
    }

    const gov = getGovernorateById(governorateId);
    const safeLat = Math.min(37.6, Math.max(32.0, gov.lat));
    const safeLng = Math.min(42.6, Math.max(35.5, gov.lng));
    const cropMeta = getExchangeCropMeta(finalCrop);
    const cropSpecialtyAr = sanitizeText(cropMeta.ar || finalCrop, 80);
    const cleanCropSpecialty =
      cropSpecialtyAr.length >= 2 ? cropSpecialtyAr : sanitizeText(finalCrop, 80);

    const hasNumericPrice = priceNum > 0;
    const roundedPrice = hasNumericPrice ? Math.round(priceNum) : 0;
    const priceText = hasNumericPrice
      ? `${roundedPrice.toLocaleString('en-US')} ${isAr ? 'ل.س/كغ' : 'SYP/kg'}`
      : isAr
        ? 'حسب الاتفاق'
        : 'Negotiable';
    const qtyRounded = Number(qtyNum.toFixed(3));
    const localityAr = sanitizeText(
      `${gov.nameAr} — مسجل بالنيابة عبر الهاتف`,
      200
    );
    const syntheticEmail = sanitizeText(
      `merchant-${phoneDigits.slice(-8) || 'phone'}@phone.sy-agri.local`,
      160
    );

    const regId = buildProxyMerchantRegId();
    const regRef = doc(db, 'registrations', regId);
    const markerRef = doc(db, 'mapMarkers', regId);
    const listingRef = doc(collection(db, 'marketListings'));

    const isDemand = listingType === 'factory_demand';

    setSubmitting(true);
    try {
      const batch = writeBatch(db);

      // 1. Approved merchant registration record
      batch.set(regRef, {
        ownerUid: currentUser.uid,
        ownerEmail: syntheticEmail,
        entityType: 'merchant',
        fullName: cleanName,
        phone: cleanPhone,
        governorateId: gov.id,
        localityAddress: localityAr,
        cropOrSpecialty: cleanCropSpecialty,
        season: 'all',
        areaDunams: 0,
        irrigationSystem: 'advisory',
        lat: safeLat,
        lng: safeLng,
        status: 'approved',
        enteredByUid: currentUser.uid,
        enteredByName: sanitizeText(SUPER_ADMIN_TITLE_AR, 120),
        enteredAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 2. Public map marker for the approved merchant
      batch.set(markerRef, {
        registrationId: regId,
        ownerUid: currentUser.uid,
        entityType: 'merchant',
        displayName: cleanName,
        governorateId: gov.id,
        localityAddress: localityAr,
        crop: cleanCropSpecialty,
        season: 'all',
        irrigationSystem: 'advisory',
        areaDunams: 0,
        lat: safeLat,
        lng: safeLng,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 3. Immediately published listing in Merchants Portal / Crop Exchange
      batch.set(listingRef, {
        ownerUid: currentUser.uid,
        sellerName: cleanName,
        listingType,
        crop: finalCrop,
        quantityTons: qtyRounded,
        quantityLabel: sanitizeText(`${qtyRounded} طن`, 80),
        pricePerTon: sanitizeText(priceText, 60),
        pricePerKgSyp: roundedPrice,
        qualityGrade: 'grade_1',
        whatsappPhone: cleanPhone,
        imageDataUrl: '',
        isFeatured: false,
        isMerchantVerified: true,
        paymentMethod: sanitizeText(paymentMethod, 120),
        deliveryOption: sanitizeText(deliveryOption, 120),
        governorateId: gov.id,
        regionName: '',
        harvestWindow: sanitizeText(isDemand ? 'مطلوب فوراً' : 'متاح فوراً', 80),
        notesAr: sanitizeText(
          isDemand
            ? 'طلب شراء من تاجر معتمد (مسجل بالنيابة عبر التواصل الهاتفي)'
            : 'عرض بيع من تاجر معتمد (مسجل بالنيابة عبر التواصل الهاتفي)',
          400
        ),
        notesEn: sanitizeText(
          isDemand
            ? 'Verified merchant buy request (published via phone concierge)'
            : 'Verified merchant sell offer (published via phone concierge)',
          400
        ),
        isApproved: true,
        status: 'approved',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      const waUrl = buildWhatsAppUrl(
        cleanPhone,
        `مرحباً ${cleanName}، تم اعتماد حسابكم ونشر ${
          isDemand ? 'طلب الشراء' : 'عرض البيع'
        } (${cropMeta.ar} — ${qtyRounded} طن) في المنصة الزراعية المناخية السورية بنجاح.`
      );

      setPublishedInfo({
        merchantName: cleanName,
        cropLabel: isAr ? cropMeta.ar : cropMeta.en,
        quantityTons: qtyRounded,
        priceText,
        govLabel: isAr ? gov.nameAr : gov.nameEn,
        listingType,
        phone: cleanPhone,
        waUrl,
      });

      onStatusMessage?.(
        isAr
          ? `تم اعتماد التاجر "${cleanName}" ونشر ${
              isDemand ? 'طلبه في بوابة التجار' : 'عرضه في بورصة المحاصيل'
            } فوراً برقم واتساب (${cleanPhone}).`
          : `Approved merchant "${cleanName}" and published listing immediately.`
      );

      setMerchantName('');
      setWhatsappPhone('');
      setCustomCrop('');
      setQuantityTons('');
      setProposedPriceSypKg('');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        'registrations/mapMarkers/marketListings'
      );
      setErrorMsg(
        isAr
          ? 'تعذّر إتمام الحفظ والنشر. تأكد من الاتصال وصلاحية حساب المشرفة العليا.'
          : 'Failed to save and publish. Verify connection and Super Admin session.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-6 bg-white/5 border border-amber-400/35 rounded-2xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 mb-1">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? 'أداة سريعة محمية للمشرفة العليا فقط'
                : 'Super Admin Protected Quick Tool'}
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-white flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-300 shrink-0" />
            <span>
              {isAr
                ? 'تسجيل تاجر ونشر طلبه بالنيابة ⚡'
                : 'Register Merchant & Publish On Behalf ⚡'}
            </span>
          </h3>
          <p className="text-xs text-white/75 mt-1">
            {isAr
              ? 'للتجار الذين يفضلون التواصل الهاتفي: يُنشئ سجلاً معتمداً (approved) وينشر الطلب فوراً في بوابة التجار وبورصة المحاصيل برقم واتساب التاجر للتواصل المباشر.'
              : 'For phone-first merchants: creates an approved merchant record and publishes their listing immediately with direct WhatsApp contact.'}
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-[#042316] p-1 border border-white/15 gap-1 shrink-0 self-start">
          <button
            type="button"
            onClick={() => setListingType('factory_demand')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              listingType === 'factory_demand'
                ? 'bg-amber-400 text-[#052E1C]'
                : 'text-white/75 hover:text-white'
            }`}
          >
            <Store className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'طلب شراء (بوابة التجار)' : 'Buy Request'}</span>
          </button>
          <button
            type="button"
            onClick={() => setListingType('supply_harvest')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              listingType === 'supply_harvest'
                ? 'gloss-emerald text-white'
                : 'text-white/75 hover:text-white'
            }`}
          >
            <Sprout className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'عرض بيع (البورصة)' : 'Sell Offer'}</span>
          </button>
        </div>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="proxy-merchant-name"
              className="block text-[11px] font-bold text-emerald-200 mb-1"
            >
              {isAr ? 'اسم التاجر / المكتب *' : 'Merchant / Office Name *'}
            </label>
            <input
              id="proxy-merchant-name"
              required
              type="text"
              minLength={2}
              maxLength={120}
              value={merchantName}
              onChange={(e) => setMerchantName(e.target.value)}
              placeholder={isAr ? 'مثال: مكتب الأمل لتجارة الحمضيات' : 'e.g. Al-Amal Wholesale'}
              className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label
              htmlFor="proxy-merchant-gov"
              className="block text-[11px] font-bold text-emerald-200 mb-1"
            >
              {isAr ? 'المحافظة *' : 'Governorate *'}
            </label>
            <select
              id="proxy-merchant-gov"
              value={governorateId}
              onChange={(e) => setGovernorateId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-semibold focus:outline-none focus:border-amber-400"
            >
              {SYRIA_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {isAr ? g.nameAr : g.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="proxy-merchant-phone"
              className="block text-[11px] font-bold text-emerald-200 mb-1"
            >
              {isAr ? 'رقم واتساب التاجر *' : 'Merchant WhatsApp *'}
            </label>
            <input
              id="proxy-merchant-phone"
              required
              type="tel"
              dir="ltr"
              maxLength={32}
              value={whatsappPhone}
              onChange={(e) => setWhatsappPhone(e.target.value)}
              placeholder="+9639XXXXXXXX"
              className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-mono-tabular placeholder:text-white/40 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label
              htmlFor="proxy-merchant-crop"
              className="block text-[11px] font-bold text-emerald-200 mb-1"
            >
              {isAr
                ? listingType === 'factory_demand'
                  ? 'المحصول المطلوب للشراء *'
                  : 'المحصول المعروض للبيع *'
                : 'Crop *'}
            </label>
            <select
              id="proxy-merchant-crop"
              value={crop}
              onChange={(e) => setCrop(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-semibold focus:outline-none focus:border-amber-400"
            >
              {EXCHANGE_CROPS.map((c) => (
                <option key={c.id} value={c.id}>
                  {isAr ? c.ar : c.en}
                </option>
              ))}
            </select>
          </div>

          {crop === 'other' && (
            <div>
              <label
                htmlFor="proxy-merchant-custom-crop"
                className="block text-[11px] font-bold text-amber-200 mb-1"
              >
                {isAr ? 'اسم المحصول يدوياً *' : 'Custom Crop Name *'}
              </label>
              <input
                id="proxy-merchant-custom-crop"
                required
                type="text"
                minLength={2}
                maxLength={60}
                value={customCrop}
                onChange={(e) => setCustomCrop(e.target.value)}
                placeholder={isAr ? 'مثال: رمان، كرز، زيت زيتون...' : 'Enter crop name'}
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-amber-400/50 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-amber-400"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="proxy-merchant-qty"
              className="block text-[11px] font-bold text-emerald-200 mb-1"
            >
              {isAr ? 'الكمية بالطن *' : 'Quantity (Tons) *'}
            </label>
            <input
              id="proxy-merchant-qty"
              required
              type="number"
              min={0.1}
              max={100000}
              step="any"
              value={quantityTons}
              onChange={(e) => setQuantityTons(e.target.value)}
              placeholder={isAr ? 'مثال: 10' : 'e.g. 10'}
              className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-mono-tabular placeholder:text-white/40 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label
              htmlFor="proxy-merchant-price"
              className="block text-[11px] font-bold text-emerald-200 mb-1"
            >
              {isAr
                ? 'السعر المقترح (ل.س جديدة / كغ)'
                : 'Proposed Price (New SYP/kg)'}
            </label>
            <input
              id="proxy-merchant-price"
              type="number"
              min={0}
              max={100000000}
              step="any"
              value={proposedPriceSypKg}
              onChange={(e) => setProposedPriceSypKg(e.target.value)}
              placeholder={isAr ? 'اتركه فارغاً لـ «حسب الاتفاق»' : 'Leave blank for negotiable'}
              className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white font-mono-tabular placeholder:text-white/40 focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label
              htmlFor="proxy-merchant-delivery"
              className="block text-[11px] font-bold text-white/75 mb-1"
            >
              {isAr ? 'خيار التسليم والشحن' : 'Delivery & Shipping'}
            </label>
            <select
              id="proxy-merchant-delivery"
              value={deliveryOption}
              onChange={(e) => setDeliveryOption(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/15 text-xs text-white"
            >
              {DELIVERY_CHOICES.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="proxy-merchant-payment"
              className="block text-[11px] font-bold text-white/75 mb-1"
            >
              {isAr ? 'طريقة الدفع المفضلة' : 'Preferred Payment Method'}
            </label>
            <select
              id="proxy-merchant-payment"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/15 text-xs text-white"
            >
              {PAYMENT_CHOICES.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-500/20 border border-red-400/45 text-red-100 text-xs font-bold"
          >
            {errorMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-200/85">
            <BadgeCheck className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>
              {isAr
                ? 'يُضاف فوراً بحالة معتمد (approved) مع شارة تاجر موثق ورابط واتساب التاجر.'
                : 'Published instantly as approved with Verified Merchant badge and direct WhatsApp.'}
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm transition-colors"
          >
            <Zap className="w-4 h-4 shrink-0" />
            <span>
              {submitting
                ? isAr
                  ? 'جاري الاعتماد والنشر...'
                  : 'Approving & Publishing...'
                : isAr
                  ? 'اعتماد ونشر فوري باسم التاجر'
                  : 'Approve & Publish On Behalf'}
            </span>
          </button>
        </div>
      </form>

      {publishedInfo && (
        <div
          role="status"
          aria-live="polite"
          className="p-4 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-50 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <div className="font-extrabold text-sm flex items-center gap-1.5 text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isAr
                  ? `تم اعتماد «${publishedInfo.merchantName}» ونشر ${
                      publishedInfo.listingType === 'factory_demand'
                        ? 'طلبه في بوابة التجار'
                        : 'عرضه في بورصة المحاصيل'
                    } فوراً!`
                  : `Approved "${publishedInfo.merchantName}" and published listing!`}
              </span>
            </div>
            <div className="text-white/85 flex flex-wrap gap-x-3 gap-y-1">
              <span>{publishedInfo.govLabel}</span>
              <span>· {publishedInfo.cropLabel}</span>
              <span className="font-mono-tabular">
                · {publishedInfo.quantityTons} {isAr ? 'طن' : 'T'}
              </span>
              <span className="font-mono-tabular text-amber-200">
                · {publishedInfo.priceText}
              </span>
              <span dir="ltr" className="font-mono-tabular text-emerald-200">
                · {publishedInfo.phone}
              </span>
            </div>
          </div>

          {publishedInfo.waUrl && (
            <a
              href={publishedInfo.waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{isAr ? 'مراسلة التاجر واتساب' : 'Message Merchant'}</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
};
