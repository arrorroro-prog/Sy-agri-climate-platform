import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  EyeOff,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Store,
} from 'lucide-react';
import {
  Language,
  MarketListingRecord,
  PartnerAlertRecord,
  PartnerCommissionRecord,
  PartnerEfficiencyRating,
  RegistrationRecord,
} from '../types';
import { getGovernorateById } from '../data/syriaData';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { normalizeSyrianPhone } from '../utils/phoneRegistry';

interface AdminVerifiedMerchantsPanelProps {
  lang: Language;
  registrations: RegistrationRecord[];
  marketListings: MarketListingRecord[];
  commissionByRegId: Map<string, PartnerCommissionRecord>;
  partnerAlerts: PartnerAlertRecord[];
  savingRatingRegId: string | null;
  onUpdateEfficiencyRating: (
    reg: RegistrationRecord,
    nextRating: PartnerEfficiencyRating | ''
  ) => Promise<void>;
  onOpenAlertModal: (reg: RegistrationRecord) => void;
  onStatusMessage: (msg: string) => void;
}

function doesListingBelongToMerchant(
  listing: MarketListingRecord,
  merchant: RegistrationRecord
): boolean {
  const merchantPhone = normalizeSyrianPhone(merchant.phone);
  const listingPhone = normalizeSyrianPhone(listing.whatsappPhone || '');
  if (merchantPhone && listingPhone && merchantPhone === listingPhone) return true;
  const isProxy = merchant.id.startsWith('merchant_proxy_');
  if (!isProxy && merchant.ownerUid && listing.ownerUid === merchant.ownerUid) {
    return true;
  }
  const mName = merchant.fullName.trim().toLowerCase();
  const sName = (listing.sellerName || '').trim().toLowerCase();
  if (mName.length >= 2 && sName === mName && listing.governorateId === merchant.governorateId) {
    return true;
  }
  return false;
}

export const AdminVerifiedMerchantsPanel: React.FC<AdminVerifiedMerchantsPanelProps> = ({
  lang,
  registrations,
  marketListings,
  commissionByRegId,
  partnerAlerts,
  savingRatingRegId,
  onUpdateEfficiencyRating,
  onOpenAlertModal,
  onStatusMessage,
}) => {
  const isAr = lang === 'ar';
  const [busyMerchantId, setBusyMerchantId] = useState<string | null>(null);
  const [showFrozen, setShowFrozen] = useState(true);

  const activeMerchants = useMemo(
    () =>
      registrations.filter(
        (r) => r.entityType === 'merchant' && r.status === 'approved'
      ),
    [registrations]
  );

  const frozenMerchants = useMemo(
    () =>
      registrations.filter(
        (r) => r.entityType === 'merchant' && r.status === 'pending'
      ),
    [registrations]
  );

  const handleFreezeMerchant = async (merchant: RegistrationRecord) => {
    setBusyMerchantId(merchant.id);
    try {
      const matchingActiveListings = marketListings.filter(
        (l) => doesListingBelongToMerchant(l, merchant) && (l.isApproved || l.isMerchantVerified)
      );

      const batch = writeBatch(db);
      batch.update(doc(db, 'registrations', merchant.id), {
        status: 'pending',
        updatedAt: serverTimestamp(),
      });
      for (const listing of matchingActiveListings) {
        batch.update(doc(db, 'marketListings', listing.id), {
          isApproved: false,
          isMerchantVerified: false,
          status: 'pending',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await deleteDoc(doc(db, 'mapMarkers', merchant.id)).catch(() => undefined);

      onStatusMessage(
        isAr
          ? `تم تجميد توثيق التاجر «${merchant.fullName}» وإخفاء (${matchingActiveListings.length}) من طلباته وعروضه مؤقتاً من بوابة التجار والبورصة.`
          : `Froze verification for ${merchant.fullName} and temporarily hid ${matchingActiveListings.length} listing(s) from the exchange.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `registrations/${merchant.id}/marketListings`);
    } finally {
      setBusyMerchantId(null);
    }
  };

  const handleRestoreMerchant = async (merchant: RegistrationRecord) => {
    setBusyMerchantId(merchant.id);
    try {
      const matchingHiddenListings = marketListings.filter(
        (l) =>
          doesListingBelongToMerchant(l, merchant) &&
          (!l.isApproved || l.status === 'pending')
      );

      const batch = writeBatch(db);
      batch.update(doc(db, 'registrations', merchant.id), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      for (const listing of matchingHiddenListings) {
        batch.update(doc(db, 'marketListings', listing.id), {
          isApproved: true,
          isMerchantVerified: true,
          status: 'approved',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      await setDoc(doc(db, 'mapMarkers', merchant.id), {
        registrationId: merchant.id,
        ownerUid: merchant.ownerUid,
        entityType: 'merchant',
        displayName: sanitizeText(merchant.fullName, 120),
        governorateId: merchant.governorateId,
        localityAddress: sanitizeText(merchant.localityAddress, 200),
        crop: sanitizeText(merchant.cropOrSpecialty, 80),
        season: merchant.season || 'all',
        irrigationSystem: merchant.irrigationSystem || 'advisory',
        areaDunams: merchant.areaDunams || 0,
        lat: merchant.lat,
        lng: merchant.lng,
        ...(merchant.coverageScope ? { coverageScope: merchant.coverageScope } : {}),
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);

      onStatusMessage(
        isAr
          ? `تم إعادة تفعيل توثيق التاجر «${merchant.fullName}» وإظهار (${matchingHiddenListings.length}) من طلباته وعروضه في البورصة.`
          : `Restored verification for ${merchant.fullName} and republished ${matchingHiddenListings.length} listing(s).`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `registrations/${merchant.id}/marketListings`);
    } finally {
      setBusyMerchantId(null);
    }
  };

  const renderMerchantRow = (merchant: RegistrationRecord, isFrozen: boolean) => {
    const gov = getGovernorateById(merchant.governorateId);
    const rating = commissionByRegId.get(merchant.id)?.efficiencyRating;
    const isBusy = busyMerchantId === merchant.id;
    const isSavingRating = savingRatingRegId === merchant.id;
    const merchantListings = marketListings.filter((l) =>
      doesListingBelongToMerchant(l, merchant)
    );
    const activeListingsCount = merchantListings.filter((l) => l.isApproved).length;
    const hiddenListingsCount = merchantListings.length - activeListingsCount;
    const unreadAlertsCount = partnerAlerts.filter(
      (a) => a.registrationId === merchant.id && !a.acknowledged
    ).length;

    return (
      <div
        key={merchant.id}
        className={`rounded-xl border p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
          isFrozen
            ? 'bg-rose-950/35 border-rose-400/35'
            : rating === 'watchlist'
              ? 'bg-amber-950/30 border-rose-400/45'
              : 'bg-[#042316]/85 border-white/12'
        }`}
      >
        {/* Merchant Identity & Status */}
        <div className="min-w-0 space-y-1 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-extrabold text-white">{merchant.fullName}</span>
            {merchant.partnerCode && (
              <span
                dir="ltr"
                className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[10px] font-mono-tabular font-bold"
              >
                {merchant.partnerCode}
              </span>
            )}
            {isFrozen ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/25 border border-rose-400/55 text-rose-100 text-[10px] font-extrabold">
                <EyeOff className="w-3 h-3 shrink-0" />
                {isAr ? 'مجمّد مؤقتاً' : 'Frozen'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[10px] font-bold">
                <ShieldCheck className="w-3 h-3 shrink-0" />
                {isAr ? 'موثق نشط' : 'Active Verified'}
              </span>
            )}
            {rating && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${
                  rating === 'elite'
                    ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-100'
                    : rating === 'compliant'
                      ? 'bg-sky-500/20 border-sky-400/55 text-sky-100'
                      : 'bg-rose-500/30 border-rose-400/70 text-rose-100'
                }`}
              >
                {rating === 'elite'
                  ? isAr
                    ? 'سري: نخبة'
                    : 'Secret: Elite'
                  : rating === 'compliant'
                    ? isAr
                      ? 'سري: ملتزم'
                      : 'Secret: Compliant'
                    : isAr
                      ? 'سري: تحت المراقبة'
                      : 'Secret: Watchlist'}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-white/70">
            <span>{isAr ? gov.nameAr : gov.nameEn}</span>
            <span dir="ltr" className="font-mono-tabular text-emerald-200/90">
              {merchant.phone}
            </span>
            <span className="text-white/55">
              {isAr
                ? `${activeListingsCount} ظاهر في البورصة${hiddenListingsCount > 0 ? ` · ${hiddenListingsCount} مخفي` : ''}`
                : `${activeListingsCount} live${hiddenListingsCount > 0 ? ` · ${hiddenListingsCount} hidden` : ''}`}
            </span>
          </div>
        </div>

        {/* Secret Rating + Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <label className="text-[10px] font-bold text-amber-200 whitespace-nowrap">
              {isAr ? 'التقييم السري:' : 'Secret Rating:'}
            </label>
            <select
              disabled={isSavingRating}
              value={rating || ''}
              onChange={(e) =>
                void onUpdateEfficiencyRating(
                  merchant,
                  e.target.value as PartnerEfficiencyRating | ''
                )
              }
              className={`h-8 px-2 rounded-lg bg-[#052E1C] border text-xs font-bold text-white focus:outline-none ${
                rating === 'elite'
                  ? 'border-emerald-400/70 text-emerald-200'
                  : rating === 'compliant'
                    ? 'border-sky-400/70 text-sky-200'
                    : rating === 'watchlist'
                      ? 'border-rose-400/80 text-rose-200'
                      : 'border-white/20 text-white/80'
              }`}
            >
              <option value="">{isAr ? '— غير محدد —' : '— Unrated —'}</option>
              <option value="elite">{isAr ? 'نخبة' : 'Elite'}</option>
              <option value="compliant">{isAr ? 'ملتزم' : 'Compliant'}</option>
              <option value="watchlist">{isAr ? 'تحت المراقبة' : 'Under Watch'}</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => onOpenAlertModal(merchant)}
            className="h-8 px-3 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/55 text-amber-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <BellRing className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'تنبيه' : 'Alert'}</span>
            {unreadAlertsCount > 0 && (
              <span className="px-1.5 rounded bg-rose-500 text-white text-[10px] font-mono-tabular">
                {unreadAlertsCount}
              </span>
            )}
          </button>

          {isFrozen ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleRestoreMerchant(merchant)}
              className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {isBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{isAr ? 'إعادة تفعيل' : 'Restore'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleFreezeMerchant(merchant)}
              className={`h-8 px-3 rounded-lg disabled:opacity-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                rating === 'watchlist'
                  ? 'bg-rose-600 hover:bg-rose-500 text-white border border-rose-300/70'
                  : 'bg-rose-600/25 hover:bg-rose-600/45 border border-rose-400/50 text-rose-100'
              }`}
              title={
                isAr
                  ? 'إخفاء طلبات وعروض التاجر مؤقتاً من بوابة التجار والبورصة عند انخفاض كفاءته'
                  : 'Temporarily hide merchant offers/requests from the exchange'
              }
            >
              {isBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{isAr ? 'تجميد التوثيق' : 'Freeze Verification'}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <section className="mt-4 rounded-2xl bg-[#042316]/90 border border-orange-400/30 p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
        <div>
          <h4 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
            <Store className="w-4 h-4 text-orange-300 shrink-0" />
            <span>
              {isAr
                ? 'التجار الموثقون النشطون (تقييم سري · تنبيه · تجميد)'
                : 'Active Verified Merchants (Secret Rating · Alert · Freeze)'}
            </span>
          </h4>
          <p className="text-[11px] text-emerald-100/70 mt-0.5">
            {isAr
              ? 'تقييم الكفاءة سري للإدارة العليا فقط، وزر التجميد يُخفي جميع عروض وطلبات التاجر مؤقتاً من بوابة التجار والبورصة.'
              : 'Efficiency rating is strictly Admin-only. Freezing temporarily hides all merchant listings from the exchange.'}
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-mono-tabular">
            {isAr ? `نشط: ${activeMerchants.length}` : `Active: ${activeMerchants.length}`}
          </span>
          {frozenMerchants.length > 0 && (
            <button
              type="button"
              onClick={() => setShowFrozen((v) => !v)}
              className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/45 text-rose-100 font-mono-tabular cursor-pointer inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>
                {isAr ? `مجمّد: ${frozenMerchants.length}` : `Frozen: ${frozenMerchants.length}`}
              </span>
            </button>
          )}
        </div>
      </div>

      {activeMerchants.length === 0 ? (
        <div className="rounded-xl bg-[#052E1C]/60 border border-dashed border-white/15 p-4 text-center text-xs text-white/65">
          {isAr
            ? 'لا يوجد تجار موثقون نشطون حالياً. استخدم النموذج أعلاه لتسجيل تاجر ونشر طلبه بالنيابة.'
            : 'No active verified merchants right now. Use the form above to register a merchant.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {activeMerchants.map((merchant) => renderMerchantRow(merchant, false))}
        </div>
      )}

      {showFrozen && frozenMerchants.length > 0 && (
        <div className="pt-3 border-t border-white/10 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-200">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isAr
                ? 'تجار مجمّد توثيقهم مؤقتاً (يمكن إعادة التفعيل في أي وقت):'
                : 'Temporarily Frozen Merchants (Restorable anytime):'}
            </span>
          </div>
          <div className="space-y-2">
            {frozenMerchants.map((merchant) => renderMerchantRow(merchant, true))}
          </div>
        </div>
      )}
    </section>
  );
};
