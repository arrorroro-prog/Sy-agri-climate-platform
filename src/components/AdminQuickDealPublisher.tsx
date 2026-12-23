import React, { useMemo, useState } from 'react';
import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sun,
  Ticket,
  Trash2,
} from 'lucide-react';
import {
  DealTicketRecord,
  DealTicketStatus,
  DealTicketType,
  DealTicketUnit,
  Language,
} from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import { OperationType, auth, db, handleFirestoreError, sanitizeText } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';

interface AdminQuickDealPublisherProps {
  lang: Language;
  dealTickets: DealTicketRecord[];
  onStatusMessage: (msg: string) => void;
}

const DEAL_TYPE_META: Record<
  DealTicketType,
  { ar: string; en: string; sectorAr: string; sectorEn: string; defaultUnit: DealTicketUnit }
> = {
  crop_supply: {
    ar: 'عرض بيع محصول من مزارع',
    en: 'Farmer Crop Supply Offer',
    sectorAr: 'بورصة المحاصيل — عرض بيع موثق',
    sectorEn: 'Crop Exchange — Verified Supply',
    defaultUnit: 'ton',
  },
  crop_demand: {
    ar: 'طلب شراء محصول من تاجر معتمد',
    en: 'Verified Merchant Buy Request',
    sectorAr: 'بورصة المحاصيل — طلب شراء معتمد',
    sectorEn: 'Crop Exchange — Verified Demand',
    defaultUnit: 'ton',
  },
  solar_request: {
    ar: 'طلب منظومة طاقة شمسية',
    en: 'Solar System Request',
    sectorAr: 'الطاقة الشمسية الزراعية (ELSO)',
    sectorEn: 'Solar Agriculture (ELSO)',
    defaultUnit: 'kw',
  },
};

const DEAL_STATUS_META: Record<
  DealTicketStatus,
  { ar: string; en: string; badgeClass: string }
> = {
  active: {
    ar: 'نشطة',
    en: 'Active',
    badgeClass: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200',
  },
  in_progress: {
    ar: 'قيد التفاوض',
    en: 'In Progress',
    badgeClass: 'bg-amber-400/20 border-amber-400/45 text-amber-200',
  },
  closed: {
    ar: 'مغلقة / مكتملة',
    en: 'Closed',
    badgeClass: 'bg-white/10 border-white/25 text-white/75',
  },
};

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

function formatUnitLabel(unit: DealTicketUnit, isAr: boolean): string {
  if (unit === 'kg') return isAr ? 'كيلوغرام' : 'kg';
  if (unit === 'kw') return isAr ? 'kW' : 'kW';
  return isAr ? 'طن' : 'Ton';
}

function getDamascusMonthKey(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Damascus',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    if (y && m) return `${y}-${m}`;
  } catch {
    // Fallback to UTC YYYY-MM
  }
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function getTicketMonthKey(ticket: DealTicketRecord): string {
  const ms = getTimestampMs(ticket.updatedAt) || getTimestampMs(ticket.createdAt);
  if (ms > 0) return getDamascusMonthKey(new Date(ms));
  return getDamascusMonthKey();
}

export const AdminQuickDealPublisher: React.FC<AdminQuickDealPublisherProps> = ({
  lang,
  dealTickets,
  onStatusMessage,
}) => {
  const isAr = lang === 'ar';

  const [dealType, setDealType] = useState<DealTicketType>('crop_supply');
  const [governorateId, setGovernorateId] = useState<string>('latakia');
  const [regionName, setRegionName] = useState<string>('');
  const [itemSpecs, setItemSpecs] = useState<string>('');
  const [quantityValue, setQuantityValue] = useState<string>('');
  const [quantityUnit, setQuantityUnit] = useState<DealTicketUnit>('ton');
  const [guidePriceAmount, setGuidePriceAmount] = useState<string>('');
  const [priceCurrency, setPriceCurrency] = useState<'syp' | 'usd'>('syp');
  const [ownerName, setOwnerName] = useState<string>('');
  const [ownerPhone, setOwnerPhone] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [lastCreatedTicket, setLastCreatedTicket] = useState<DealTicketRecord | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [syncingPublic, setSyncingPublic] = useState(false);

  const handleDealTypeChange = (nextType: DealTicketType) => {
    setDealType(nextType);
    if (nextType === 'solar_request') {
      setQuantityUnit('kw');
      setPriceCurrency('usd');
    } else if (quantityUnit === 'kw') {
      setQuantityUnit('ton');
    }
  };

  const buildPartnerWhatsAppTemplate = (ticket: DealTicketRecord): string => {
    const gov = getGovernorateById(ticket.governorateId);
    const meta = DEAL_TYPE_META[ticket.dealType] || DEAL_TYPE_META.crop_supply;
    const loc = ticket.regionName
      ? `${gov.nameAr} — ${ticket.regionName}`
      : gov.nameAr;
    const qtyText = `${ticket.quantityValue} ${formatUnitLabel(ticket.quantityUnit, true)}`;

    return [
      `🎯 طرح صفقة موثقة جديدة — منصة ELSO`,
      `━━━━━━━━━━━━━━━━━━`,
      `🔖 رقم المرجع: ${ticket.dealCode}`,
      `📂 القطاع: ${meta.sectorAr}`,
      `📍 المحافظة والمنطقة: ${loc}`,
      `📦 التفاصيل الفنية / الصنف: ${ticket.itemSpecs}`,
      `⚖️ الكمية / الاستطاعة: ${qtyText}`,
      `💵 السعر الاسترشادي: ${ticket.guidePrice}`,
      ticket.notes ? `📝 ملاحظات فنية: ${ticket.notes}` : '',
      `━━━━━━━━━━━━━━━━━━`,
      `✅ لإتمام الصفقة والحصول على بيانات التواصل المباشرة للعميل ضمن نسبة العمولة المعتمدة، يرجى الرد على هذه الرسالة بكلمة: *مهتم* مع إرفاق رقم المرجع (${ticket.dealCode}).`,
      `🔒 حرصاً على الخصوصية وحقوق الوساطة، لا تُشارك بيانات العميل في الرسالة الأولى.`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const copyText = async (text: string, key: string, confirmMsg: string) => {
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
      setCopiedKey(key);
      onStatusMessage(confirmMsg);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 3000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handlePublishDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      setFormError(isAr ? 'يرجى تسجيل الدخول بحساب المشرفة العليا أولاً.' : 'Admin sign-in required.');
      return;
    }

    const cleanSpecs = sanitizeText(itemSpecs, 160);
    const cleanRegion = sanitizeText(regionName, 80);
    const cleanOwnerName = sanitizeText(ownerName, 120);
    const cleanOwnerPhone = sanitizeText(ownerPhone, 32);
    const cleanPriceRaw = sanitizeText(guidePriceAmount, 40);
    const cleanNotes = sanitizeText(notes, 400);
    const parsedQty = Number(quantityValue);

    if (cleanSpecs.length < 2) {
      setFormError(isAr ? 'يرجى إدخال الصنف والمواصفات الدقيقة.' : 'Enter item specs.');
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0 || parsedQty > 10_000_000) {
      setFormError(isAr ? 'يرجى إدخال كمية/استطاعة صحيحة أكبر من صفر.' : 'Enter valid quantity.');
      return;
    }
    if (!cleanPriceRaw) {
      setFormError(isAr ? 'يرجى إدخال السعر الاسترشادي.' : 'Enter guide price.');
      return;
    }
    if (cleanOwnerName.length < 2 || cleanOwnerPhone.length < 6) {
      setFormError(
        isAr
          ? 'يرجى إدخال الاسم ورقم الهاتف السري لصاحب الصفقة (للحفظ في الإدارة فقط).'
          : 'Enter confidential owner name and phone.'
      );
      return;
    }

    const unitSuffix = priceCurrency === 'usd' ? '$' : 'ل.س جديدة';
    const guidePriceLabel = sanitizeText(
      priceCurrency === 'usd'
        ? cleanPriceRaw.includes('$')
          ? cleanPriceRaw
          : `$${cleanPriceRaw}`
        : cleanPriceRaw.includes('ل.س')
          ? cleanPriceRaw
          : `${cleanPriceRaw} ${unitSuffix}`,
      60
    );

    const isCropPublic = dealType === 'crop_supply' || dealType === 'crop_demand';

    setSubmitting(true);
    try {
      const counterRef = doc(db, 'counters', 'dealTicketSeq');
      const ticketRef = doc(collection(db, 'dealTickets'));
      const marketRef = isCropPublic ? doc(collection(db, 'marketListings')) : null;

      const createdCode = await runTransaction(db, async (tx) => {
        const counterSnap = await tx.get(counterRef);
        const nextSeq = counterSnap.exists()
          ? Number((counterSnap.data() as { seq?: number }).seq || 104) + 1
          : 105;
        tx.set(counterRef, { seq: nextSeq });

        const dealCode = `ELSO-DEAL-${nextSeq}`;
        const marketListingId = marketRef ? marketRef.id : '';
        const monthKey = getDamascusMonthKey();

        tx.set(ticketRef, {
          dealCode,
          dealType,
          governorateId,
          regionName: cleanRegion,
          itemSpecs: cleanSpecs,
          quantityValue: Number(parsedQty.toFixed(2)),
          quantityUnit,
          guidePrice: guidePriceLabel,
          ownerName: cleanOwnerName,
          ownerPhone: cleanOwnerPhone,
          notes: cleanNotes,
          status: 'active',
          publishedToMarket: isCropPublic,
          marketListingId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Public zero-PII activity feed (strictly 6 non-sensitive fields)
        tx.set(doc(db, 'publicDealActivity', ticketRef.id), {
          dealCode,
          dealType,
          governorateId,
          status: 'active',
          monthKey,
          updatedAt: serverTimestamp(),
        });

        // CRITICAL: Publish strictly PII-FREE listing to public Market for crop deals only!
        if (marketRef) {
          const quantityTons =
            quantityUnit === 'kg'
              ? Math.max(0.01, Math.min(100000, Number((parsedQty / 1000).toFixed(3))))
              : Math.max(0.01, Math.min(100000, Number(parsedQty.toFixed(3))));
          const numericPriceOnly = Number(cleanPriceRaw.replace(/[^\d.]/g, ''));
          const pricePerKgSyp =
            priceCurrency === 'syp' &&
            Number.isFinite(numericPriceOnly) &&
            numericPriceOnly > 0 &&
            numericPriceOnly <= 100_000_000
              ? Math.round(numericPriceOnly)
              : 0;
          const qtyLabel = sanitizeText(
            `${parsedQty} ${formatUnitLabel(quantityUnit, true)}`,
            80
          );
          const publicNotesAr = sanitizeText(
            [
              `صفقة موثقة برقم مرجعي (${dealCode}) — التواصل وإتمام الاتفاق حصراً عبر إدارة ELSO.`,
              cleanNotes,
            ]
              .filter(Boolean)
              .join(' '),
            400
          );

          tx.set(marketRef, {
            ownerUid: currentUid,
            sellerName:
              dealType === 'crop_demand'
                ? 'طلب تاجر معتمد (عبر ELSO)'
                : 'عرض مزارع موثق (عبر ELSO)',
            listingType: dealType === 'crop_demand' ? 'factory_demand' : 'supply_harvest',
            crop: sanitizeText(cleanSpecs, 60),
            quantityTons,
            quantityLabel: qtyLabel,
            pricePerTon: guidePriceLabel,
            pricePerKgSyp,
            governorateId,
            regionName: cleanRegion,
            harvestWindow: 'تنسيق مباشر عبر إدارة ELSO',
            notesAr: publicNotesAr,
            notesEn: sanitizeText(
              `Admin-verified deal (${dealCode}). Contact & settlement handled exclusively via ELSO.`,
              400
            ),
            whatsappPhone: '', // STRICTLY EMPTY — Owner phone is never published publicly!
            isApproved: true,
            status: 'approved',
            isFeatured: true,
            isMerchantVerified: dealType === 'crop_demand',
            isAdminVerifiedDeal: true,
            dealCode,
            dealStatus: 'active',
            deliveryOption: 'تنسيق الشحن والتسليم عبر ELSO',
            paymentMethod: 'اتفاق موثق عبر الإدارة',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        return { dealCode, marketListingId };
      });

      const createdRecord: DealTicketRecord = {
        id: ticketRef.id,
        dealCode: createdCode.dealCode,
        dealType,
        governorateId,
        regionName: cleanRegion,
        itemSpecs: cleanSpecs,
        quantityValue: Number(parsedQty.toFixed(2)),
        quantityUnit,
        guidePrice: guidePriceLabel,
        ownerName: cleanOwnerName,
        ownerPhone: cleanOwnerPhone,
        notes: cleanNotes,
        status: 'active',
        publishedToMarket: isCropPublic,
        marketListingId: createdCode.marketListingId,
      };
      setLastCreatedTicket(createdRecord);

      setRegionName('');
      setItemSpecs('');
      setQuantityValue('');
      setGuidePriceAmount('');
      setOwnerName('');
      setOwnerPhone('');
      setNotes('');

      onStatusMessage(
        isCropPublic
          ? isAr
            ? `تم توليد التذكرة (${createdCode.dealCode}) ونشر الصفقة في تبويب «السوق» مع حجب رقم الهاتف وشارة «موثق من الإدارة ✓».`
            : `Created ${createdCode.dealCode} and published privately-masked offer to Market.`
          : isAr
            ? `تم حفظ طلب الطاقة الشمسية (${createdCode.dealCode}) في قائمة الصفقات السرية دون نشره للعامة.`
            : `Saved confidential solar deal ${createdCode.dealCode} privately.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'dealTickets/counters/marketListings');
      setFormError(
        isAr ? 'تعذّر حفظ الصفقة — تحققي من الصلاحيات والاتصال.' : 'Failed to publish deal.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateTicketStatus = async (
    ticket: DealTicketRecord,
    nextStatus: DealTicketStatus
  ) => {
    setBusyId(ticket.id);
    try {
      const batch = writeBatch(db);
      const monthKey =
        nextStatus === 'closed' ? getDamascusMonthKey() : getTicketMonthKey(ticket);

      batch.update(doc(db, 'dealTickets', ticket.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });

      // Strictly 6 non-sensitive keys for public ticker & market activity chart
      batch.set(doc(db, 'publicDealActivity', ticket.id), {
        dealCode: ticket.dealCode,
        dealType: ticket.dealType,
        governorateId: ticket.governorateId,
        status: nextStatus,
        monthKey,
        updatedAt: serverTimestamp(),
      });

      if (ticket.publishedToMarket && ticket.marketListingId) {
        batch.update(doc(db, 'marketListings', ticket.marketListingId), {
          dealStatus: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      onStatusMessage(
        isAr
          ? `تم تحديث حالة الصفقة ${ticket.dealCode} إلى «${DEAL_STATUS_META[nextStatus].ar}» ومزامنتها مع الواجهة العامة.`
          : `Updated ${ticket.dealCode} status and synced public feed.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `dealTickets/${ticket.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTicket = async (ticket: DealTicketRecord) => {
    setBusyId(ticket.id);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'dealTickets', ticket.id));
      batch.delete(doc(db, 'publicDealActivity', ticket.id));
      if (ticket.publishedToMarket && ticket.marketListingId) {
        batch.delete(doc(db, 'marketListings', ticket.marketListingId));
      }
      await batch.commit();

      setConfirmDeleteId(null);
      if (lastCreatedTicket?.id === ticket.id) {
        setLastCreatedTicket(null);
      }
      onStatusMessage(
        isAr
          ? `تم حذف الصفقة ${ticket.dealCode}${ticket.publishedToMarket ? ' وإزالتها من السوق والنبض العام' : ' وإزالتها من النبض العام'}.`
          : `Deleted deal ${ticket.dealCode}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `dealTickets/${ticket.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleBackfillPublicActivity = async () => {
    if (dealTickets.length === 0) return;
    setSyncingPublic(true);
    try {
      const chunkSize = 150; // Safe below Firestore 500-op batch limit (2 writes per ticket max)
      for (let i = 0; i < dealTickets.length; i += chunkSize) {
        const chunk = dealTickets.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        chunk.forEach((ticket) => {
          batch.set(doc(db, 'publicDealActivity', ticket.id), {
            dealCode: ticket.dealCode,
            dealType: ticket.dealType,
            governorateId: ticket.governorateId,
            status: ticket.status,
            monthKey: getTicketMonthKey(ticket),
            updatedAt: serverTimestamp(),
          });
          if (ticket.publishedToMarket && ticket.marketListingId) {
            batch.update(doc(db, 'marketListings', ticket.marketListingId), {
              dealStatus: ticket.status,
              updatedAt: serverTimestamp(),
            });
          }
        });
        await batch.commit();
      }
      onStatusMessage(
        isAr
          ? `تمت مزامنة ${dealTickets.length} صفقة مع شريط النبض العام والرسم البياني (بدون أي بيانات شخصية أو مالية).`
          : `Synced ${dealTickets.length} deals to public activity feed.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'publicDealActivity');
    } finally {
      setSyncingPublic(false);
    }
  };

  const sortedTickets = useMemo(() => {
    return [...dealTickets].sort(
      (a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt)
    );
  }, [dealTickets]);

  return (
    <div className="space-y-4">
      {/* Admin Quick Deal Publisher Form */}
      <form
        onSubmit={(e) => void handlePublishDeal(e)}
        className="rounded-2xl bg-[#042316]/95 border border-emerald-400/35 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
              <Ticket className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? 'أداة المشرفة العليا · توليد رقم مرجعي وحجب بيانات العميل تلقائياً'
                  : 'Super Admin Tool · Auto Reference Code & PII Masking'}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-white mt-0.5">
              {isAr
                ? 'ناشر الصفقات الموثقة السريع (Admin Quick Deal Publisher)'
                : 'Admin Quick Deal Publisher'}
            </h3>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold font-mono-tabular whitespace-nowrap">
            ELSO-DEAL-XXX
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Deal Type */}
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'نوع الصفقة' : 'Deal Type'}
            </label>
            <select
              value={dealType}
              onChange={(e) => handleDealTypeChange(e.target.value as DealTicketType)}
              className="w-full h-10 px-3 rounded-xl bg-[#052E1C] border border-white/20 text-xs font-bold text-white focus:outline-none focus:border-emerald-400"
            >
              {(Object.keys(DEAL_TYPE_META) as DealTicketType[]).map((key) => (
                <option key={key} value={key}>
                  {isAr ? DEAL_TYPE_META[key].ar : DEAL_TYPE_META[key].en}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-white/60 mt-1">
              {dealType === 'solar_request'
                ? isAr
                  ? '🔒 يُحفظ في الإدارة فقط لحماية خصوصية المزارع ولا يُنشر للعامة.'
                  : '🔒 Saved privately in Admin only; never published publicly.'
                : isAr
                  ? '✓ يُنشر تلقائياً في تبويب «السوق» مع شارة «موثق من الإدارة ✓» وحجب الهاتف.'
                  : '✓ Auto-published to Market with Verified badge & masked phone.'}
            </p>
          </div>

          {/* Governorate */}
          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'المحافظة (14)' : 'Governorate'}
            </label>
            <select
              value={governorateId}
              onChange={(e) => setGovernorateId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#052E1C] border border-white/20 text-xs font-bold text-white focus:outline-none focus:border-emerald-400"
            >
              {SYRIA_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {isAr ? g.nameAr : g.nameEn}
                </option>
              ))}
            </select>
          </div>

          {/* Region */}
          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'المنطقة / القرية' : 'Region / Locality'}
            </label>
            <input
              type="text"
              maxLength={80}
              value={regionName}
              onChange={(e) => setRegionName(e.target.value)}
              placeholder={isAr ? 'مثال: جبلة / القصير' : 'e.g., Jableh / Al-Qusayr'}
              className="w-full h-10 px-3 rounded-xl bg-[#052E1C] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          {/* Item Specs */}
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'الصنف والمواصفات الدقيقة' : 'Item & Technical Specs'}
            </label>
            <input
              required
              type="text"
              maxLength={160}
              value={itemSpecs}
              onChange={(e) => setItemSpecs(e.target.value)}
              placeholder={
                dealType === 'solar_request'
                  ? isAr
                    ? 'مثال: منظومة 15 kW مع بطاريات ليثيوم لتشغيل بئر'
                    : 'e.g., 15 kW solar system for well pump'
                  : isAr
                    ? 'مثال: حمضيات فرز أول (برتقال أبو صرة) معبأة'
                    : 'e.g., Grade-1 Citrus, crated'
              }
              className="w-full h-10 px-3 rounded-xl bg-[#052E1C] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          {/* Quantity + Unit */}
          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {dealType === 'solar_request'
                ? isAr
                  ? 'الاستطاعة / الكمية'
                  : 'Capacity / Qty'
                : isAr
                  ? 'الكمية المتوفرة / المطلوبة'
                  : 'Quantity'}
            </label>
            <div className="flex gap-1.5">
              <input
                required
                type="number"
                min="0.1"
                step="any"
                value={quantityValue}
                onChange={(e) => setQuantityValue(e.target.value)}
                placeholder={dealType === 'solar_request' ? '15' : '10'}
                className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#052E1C] border border-white/20 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
              />
              <select
                value={quantityUnit}
                onChange={(e) => setQuantityUnit(e.target.value as DealTicketUnit)}
                className="w-24 h-10 px-2 rounded-xl bg-[#052E1C] border border-white/20 text-[11px] font-bold text-white focus:outline-none focus:border-emerald-400"
              >
                {dealType === 'solar_request' ? (
                  <option value="kw">kW</option>
                ) : (
                  <>
                    <option value="ton">{isAr ? 'طن' : 'Ton'}</option>
                    <option value="kg">{isAr ? 'كغ' : 'kg'}</option>
                  </>
                )}
              </select>
            </div>
          </div>

          {/* Guide Price + Currency */}
          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'السعر الاسترشادي' : 'Guide Price'}
            </label>
            <div className="flex gap-1.5">
              <input
                required
                type="text"
                maxLength={40}
                value={guidePriceAmount}
                onChange={(e) => setGuidePriceAmount(e.target.value)}
                placeholder={priceCurrency === 'usd' ? '6,500' : '1,500'}
                className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#052E1C] border border-white/20 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
              />
              <select
                value={priceCurrency}
                onChange={(e) => setPriceCurrency(e.target.value as 'syp' | 'usd')}
                className="w-24 h-10 px-2 rounded-xl bg-[#052E1C] border border-white/20 text-[11px] font-bold text-white focus:outline-none focus:border-emerald-400"
              >
                <option value="syp">{isAr ? 'ل.س جديدة' : 'New SYP'}</option>
                <option value="usd">USD ($)</option>
              </select>
            </div>
          </div>

          {/* Confidential Owner Info */}
          <div className="sm:col-span-2 lg:col-span-2 rounded-xl bg-amber-500/10 border border-amber-400/35 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-200">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isAr
                  ? 'بيانات التواصل السرية لصاحب الصفقة (محفوظة في الإدارة فقط ولا تظهر للعامة)'
                  : 'Confidential Owner Contact (Admin only — never shown publicly)'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                type="text"
                maxLength={120}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder={isAr ? 'الاسم الكامل لصاحب الصفقة' : 'Owner full name'}
                className="w-full h-9 px-3 rounded-lg bg-[#052E1C] border border-amber-400/30 text-xs text-white focus:outline-none focus:border-amber-300"
              />
              <input
                required
                type="tel"
                dir="ltr"
                maxLength={32}
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
                placeholder="+963 9XX XXX XXX"
                className="w-full h-9 px-3 rounded-lg bg-[#052E1C] border border-amber-400/30 text-xs font-mono-tabular text-white focus:outline-none focus:border-amber-300"
              />
            </div>
          </div>

          {/* Notes */}
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">
              {isAr ? 'ملاحظات إضافية (اختياري)' : 'Notes (optional)'}
            </label>
            <input
              type="text"
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isAr
                  ? 'شروط التسليم، التعبئة، أو أي مواصفات فنية إضافية...'
                  : 'Delivery, packing, or extra specs...'
              }
              className="w-full h-10 px-3 rounded-xl bg-[#052E1C] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
            />
          </div>
        </div>

        {formError && <p className="text-xs text-rose-300 font-bold">{formError}</p>}

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[42px] px-5 py-2.5 rounded-xl gloss-emerald text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-55 shadow-sm hover:opacity-95"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>
              {submitting
                ? isAr
                  ? 'جاري الاعتماد والطرح...'
                  : 'Publishing...'
                : isAr
                  ? 'اعتماد وطرح الصفقة على المنصة'
                  : 'Approve & Publish Deal'}
            </span>
          </button>
        </div>
      </form>

      {/* Post-Creation Confirmation Banner with Instant WhatsApp Template Copy */}
      {lastCreatedTicket && (
        <div className="rounded-2xl bg-emerald-950/90 border border-emerald-400/50 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span className="text-sm font-extrabold text-white">
                {isAr ? 'تم اعتماد الصفقة بنجاح!' : 'Deal Approved & Saved!'}
              </span>
              <span
                dir="ltr"
                className="px-2.5 py-0.5 rounded-lg bg-emerald-500/25 border border-emerald-300/50 text-emerald-200 text-xs font-mono-tabular font-extrabold"
              >
                {lastCreatedTicket.dealCode}
              </span>
            </div>
            <p className="text-xs text-emerald-100/85">
              {lastCreatedTicket.publishedToMarket
                ? isAr
                  ? 'نُشرت تلقائياً في تبويب «السوق» العام مع شارة «موثق من الإدارة ✓» وحجب رقم الهاتف.'
                  : 'Published publicly to Market with Verified badge & masked phone.'
                : isAr
                  ? 'حُفظت في قائمة الصفقات السرية للإدارة فقط دون نشرها للعامة.'
                  : 'Saved privately to Admin Deal Tickets only.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                void copyText(
                  buildPartnerWhatsAppTemplate(lastCreatedTicket),
                  `new-${lastCreatedTicket.id}`,
                  isAr
                    ? `تم نسخ قالب طرح الصفقة (${lastCreatedTicket.dealCode}) للواتساب بدون كشف رقم العميل.`
                    : `Copied WhatsApp template for ${lastCreatedTicket.dealCode}.`
                )
              }
              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              {copiedKey === `new-${lastCreatedTicket.id}` ? (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{isAr ? 'تم نسخ القالب!' : 'Copied!'}</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-4 h-4 shrink-0" />
                  <span>
                    {isAr
                      ? 'نسخ قالب طرح الصفقة للواتساب'
                      : 'Copy WhatsApp Deal Template'}
                  </span>
                </>
              )}
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                buildPartnerWhatsAppTemplate(lastCreatedTicket)
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#25D366]/20 hover:bg-[#25D366]/35 border border-[#25D366]/45 text-emerald-100 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{isAr ? 'فتح واتساب' : 'Open WhatsApp'}</span>
            </a>
          </div>
        </div>
      )}

      {/* Active Admin Deal Tickets List */}
      {sortedTickets.length > 0 && (
        <div className="rounded-2xl bg-[#042316]/90 border border-white/10 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
            <h4 className="text-sm font-extrabold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>
                {isAr
                  ? `صفقات الإدارة الموثقة النشطة (${sortedTickets.length})`
                  : `Active Admin Deal Tickets (${sortedTickets.length})`}
              </span>
            </h4>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={syncingPublic}
                onClick={() => void handleBackfillPublicActivity()}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55 transition-colors"
                title={
                  isAr
                    ? 'تحديث ومزامنة الصفقات السابقة مع شريط النبض العام (بدون بيانات خاصة)'
                    : 'Sync existing deals to public activity feed'
                }
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncingPublic ? 'animate-spin' : ''}`} />
                <span>{isAr ? 'مزامنة النبض العام' : 'Sync Public Pulse'}</span>
              </button>
              <span className="text-[11px] text-amber-200/90 font-semibold">
                {isAr
                  ? 'أرقام الهواتف هنا سرية للمشرفة العليا فقط'
                  : 'Owner phones are strictly Super Admin only'}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            {sortedTickets.map((ticket) => {
              const gov = getGovernorateById(ticket.governorateId);
              const meta = DEAL_TYPE_META[ticket.dealType] || DEAL_TYPE_META.crop_supply;
              const statusMeta = DEAL_STATUS_META[ticket.status] || DEAL_STATUS_META.active;
              const isBusy = busyId === ticket.id;
              const isCopied = copiedKey === ticket.id;
              const ownerWa = buildWhatsAppUrl(
                ticket.ownerPhone,
                `مرحباً ${ticket.ownerName}، نتواصل معك من إدارة منصة ELSO بخصوص الصفقة الموثقة رقم (${ticket.dealCode}).`
              );

              return (
                <div
                  key={ticket.id}
                  className="rounded-xl bg-[#052E1C] border border-white/12 p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        dir="ltr"
                        className="px-2.5 py-0.5 rounded-lg bg-[#042316] border border-emerald-400/45 text-emerald-300 text-xs font-mono-tabular font-extrabold"
                      >
                        {ticket.dealCode}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${statusMeta.badgeClass}`}>
                        {isAr ? statusMeta.ar : statusMeta.en}
                      </span>
                      {ticket.publishedToMarket ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600/25 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold">
                          <BadgeCheck className="w-3 h-3 shrink-0" />
                          {isAr ? 'منشور في السوق' : 'Live in Market'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                          <Sun className="w-3 h-3 shrink-0" />
                          {isAr ? 'سري — غير منشور للعامة' : 'Private — Not Public'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <select
                        value={ticket.status}
                        disabled={isBusy}
                        onChange={(e) =>
                          void handleUpdateTicketStatus(
                            ticket,
                            e.target.value as DealTicketStatus
                          )
                        }
                        className="h-8 px-2 rounded-lg bg-[#042316] border border-white/20 text-[11px] font-bold text-white cursor-pointer"
                      >
                        <option value="active">{DEAL_STATUS_META.active.ar}</option>
                        <option value="in_progress">{DEAL_STATUS_META.in_progress.ar}</option>
                        <option value="closed">{DEAL_STATUS_META.closed.ar}</option>
                      </select>

                      {confirmDeleteId === ticket.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteTicket(ticket)}
                            className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                          >
                            {isAr ? 'تأكيد' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded bg-white/10 text-white/80 text-[10px] font-bold cursor-pointer"
                          >
                            {isAr ? 'إلغاء' : 'Cancel'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(ticket.id)}
                          aria-label={isAr ? 'حذف الصفقة' : 'Delete deal'}
                          className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center text-xs">
                    <div className="lg:col-span-6 space-y-1">
                      <div className="font-extrabold text-white">{ticket.itemSpecs}</div>
                      <div className="text-[11px] text-white/75 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-emerald-200 font-semibold">
                          {isAr ? meta.ar : meta.en}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-emerald-300" />
                          {isAr ? gov.nameAr : gov.nameEn}
                          {ticket.regionName ? ` — ${ticket.regionName}` : ''}
                        </span>
                        <span>·</span>
                        <span className="font-mono-tabular text-amber-200 font-bold">
                          {ticket.quantityValue} {formatUnitLabel(ticket.quantityUnit, isAr)} | {ticket.guidePrice}
                        </span>
                      </div>
                    </div>

                    <div className="lg:col-span-3 space-y-1">
                      <div className="text-[10px] font-bold text-amber-200 flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        <span>{ticket.ownerName}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={`tel:${ticket.ownerPhone.replace(/\s+/g, '')}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[11px] font-mono-tabular text-white"
                        >
                          <Phone className="w-3 h-3 text-emerald-300" />
                          <span dir="ltr">{ticket.ownerPhone}</span>
                        </a>
                        {ownerWa && (
                          <a
                            href={ownerWa}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#25D366]/20 hover:bg-[#25D366]/35 border border-[#25D366]/40 text-[10px] font-bold text-emerald-100"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>{isAr ? 'واتساب العميل' : 'Owner WA'}</span>
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="lg:col-span-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            buildPartnerWhatsAppTemplate(ticket),
                            ticket.id,
                            isAr
                              ? `تم نسخ قالب طرح الصفقة (${ticket.dealCode}) للواتساب بدون كشف رقم العميل.`
                              : `Copied template for ${ticket.dealCode}.`
                          )
                        }
                        className={`w-full lg:w-auto px-3 py-2 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          isCopied
                            ? 'bg-emerald-500 text-white'
                            : 'bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/45 text-amber-200'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>{isAr ? 'تم النسخ!' : 'Copied!'}</span>
                          </>
                        ) : (
                          <>
                            <ClipboardCopy className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isAr ? 'نسخ قالب الواتساب' : 'Copy WA Template'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
