import React, { useMemo, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import {
  Building2,
  CheckCircle2,
  Loader2,
  MapPin,
  Megaphone,
} from 'lucide-react';
import {
  Language,
  MapMarkerRecord,
  PartnerJoinRequestRecord,
  SeasonalMissionRecord,
} from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import { getPartnerCategoryMeta } from '../data/partnerCategories';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { SeasonalMissionsPanel } from './SeasonalMissionsPanel';

interface MarketingWorkspaceProps {
  lang: Language;
  partnerJoinRequests: PartnerJoinRequestRecord[];
  mapMarkers: MapMarkerRecord[];
  seasonalMissions?: SeasonalMissionRecord[];
}

const TARGET_SEATS_PER_GOV = 12;

// Strict partner/company allowlist — excludes farmer, farmland, and engineer records
const MARKETING_ALLOWED_ROLES = new Set<string>([
  'merchant',
  'factory',
  'sorting_center',
  'pharmacy',
  'solar_provider',
  'transport',
]);

/**
 * Marketing & Partnerships RBAC Workspace:
 * - Follow up on company/partner requests (new <-> contacted only; NO final approval/converted).
 * - View live available partner seats across the 14 Syrian governorates.
 * - STRICTLY excludes confidential financial vault, commissions, and final approval buttons.
 */
export const MarketingWorkspace: React.FC<MarketingWorkspaceProps> = ({
  lang,
  partnerJoinRequests,
  mapMarkers,
  seasonalMissions = [],
}) => {
  const isAr = lang === 'ar';
  const [activeTab, setActiveTab] = useState<'requests' | 'seats'>('requests');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const handleMarkContacted = async (req: PartnerJoinRequestRecord) => {
    const nextStatus = req.status === 'contacted' ? 'new' : 'contacted';
    setBusyId(req.id);
    setStatusMsg('');
    try {
      await updateDoc(doc(db, 'partnerJoinRequests', req.id), {
        status: nextStatus,
      });
      setStatusMsg(
        isAr
          ? `تم تحديث حالة متابعة «${req.fullName}» إلى: ${
              nextStatus === 'contacted' ? 'تم التواصل' : 'جديد'
            }.`
          : `Updated follow-up status for ${req.fullName} to ${nextStatus}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `partnerJoinRequests/${req.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const partnerRequests = useMemo(
    () => partnerJoinRequests.filter((req) => MARKETING_ALLOWED_ROLES.has(req.requestedRole)),
    [partnerJoinRequests]
  );

  const seatStatsByGov = useMemo(() => {
    const countMap = new Map<string, number>();
    for (const marker of mapMarkers) {
      if (!marker.isActive) continue;
      if (!MARKETING_ALLOWED_ROLES.has(marker.entityType)) continue;
      countMap.set(marker.governorateId, (countMap.get(marker.governorateId) || 0) + 1);
    }
    return SYRIA_GOVERNORATES.map((g) => {
      const filled = countMap.get(g.id) || 0;
      const available = Math.max(0, TARGET_SEATS_PER_GOV - filled);
      const pct = Math.min(100, Math.round((filled / TARGET_SEATS_PER_GOV) * 100));
      return {
        gov: g,
        filled,
        available,
        pct,
      };
    });
  }, [mapMarkers]);

  return (
    <div className="space-y-5">
      <SeasonalMissionsPanel lang={lang} missions={seasonalMissions} isAdmin={false} />

      <section className="rounded-2xl bg-amber-950/95 border border-amber-400/35 text-white p-5 sm:p-6 shadow-md space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
            <Megaphone className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? 'بوابة أخصائي الشراكات والتسويق (متابعة الطلبات والمقاعد المتاحة — بدون مالية أو اعتماد نهائي)'
                : 'Marketing & Partnerships Portal (Requests & Open Seats — No Finance or Approval)'}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-white">
            {isAr
              ? 'متابعة طلبات الشركات والمقاعد المتاحة في المحافظات'
              : 'Company Requests & Open Governorate Seats'}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-amber-400 text-[#052E1C]'
                : 'bg-white/10 text-amber-100 hover:bg-white/15'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isAr
                ? `طلبات الشركات والشركاء (${partnerRequests.length})`
                : `Partner & Company Requests (${partnerRequests.length})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('seats')}
            className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'seats'
                ? 'bg-amber-400 text-[#052E1C]'
                : 'bg-white/10 text-amber-100 hover:bg-white/15'
            }`}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isAr ? 'المقاعد المتاحة (14 محافظة)' : 'Open Seats (14 Govs)'}
            </span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-xs font-bold text-emerald-100 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {activeTab === 'requests' ? (
        partnerRequests.length === 0 ? (
          <div className="rounded-xl bg-[#042316]/70 border border-dashed border-white/20 p-6 text-center text-xs text-amber-100/75">
            {isAr
              ? 'لا توجد طلبات انضمام شركات أو تجار أو مصانع أو مراكز فرز أو صيدليات أو شركات طاقة شمسية حالياً (سجلات المزارعين مستبعدة).'
              : 'No company, merchant, factory, sorting center, pharmacy, or solar partner requests at the moment (farmer records excluded).'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {partnerRequests.map((req) => {
              const g = getGovernorateById(req.governorateId);
              const cat = getPartnerCategoryMeta(req.requestedRole);
              const busy = busyId === req.id;
              const isConverted = req.status === 'converted';
              return (
                <div
                  key={req.id}
                  className="rounded-xl bg-[#042316]/85 border border-white/15 p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-extrabold text-white">
                        {req.fullName}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/10 border border-white/15 text-[10px] font-bold text-amber-200">
                        {isAr ? cat.labelAr : cat.labelEn}
                      </span>
                    </div>
                    <div className="text-xs text-white/75">
                      {isAr ? g.nameAr : g.nameEn} ·{' '}
                      <span dir="ltr" className="font-mono-tabular text-amber-200/90">
                        {req.phone}
                      </span>
                    </div>
                    <div className="text-[10px] font-bold text-white/60">
                      {req.status === 'converted'
                        ? isAr
                          ? 'الحالة: معتمد من الإدارة العليا'
                          : 'Status: Approved by Admin'
                        : req.status === 'contacted'
                          ? isAr
                            ? 'الحالة: تم التواصل'
                            : 'Status: Contacted'
                          : isAr
                            ? 'الحالة: طلب جديد'
                            : 'Status: New'}
                    </div>
                  </div>

                  {isConverted ? (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[11px] font-bold whitespace-nowrap">
                      {isAr ? 'معتمد' : 'Approved'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleMarkContacted(req)}
                      className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                        req.status === 'contacted'
                          ? 'bg-emerald-600/80 hover:bg-emerald-600 text-white'
                          : 'bg-amber-500 hover:bg-amber-400 text-[#052E1C]'
                      }`}
                    >
                      {busy && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                      <span>
                        {req.status === 'contacted'
                          ? isAr
                            ? 'تم التواصل ✓'
                            : 'Contacted ✓'
                          : isAr
                            ? 'تسجيل التواصل'
                            : 'Mark Contacted'}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {seatStatsByGov.map(({ gov, filled, available, pct }) => (
            <div
              key={gov.id}
              className="rounded-xl bg-[#042316]/85 border border-white/15 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-white">
                  {isAr ? gov.nameAr : gov.nameEn}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono-tabular ${
                    available > 0
                      ? 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-200'
                      : 'bg-rose-500/20 border border-rose-400/45 text-rose-200'
                  }`}
                >
                  {isAr ? `${available} متاح` : `${available} open`}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-400 transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-white/70 font-mono-tabular">
                <span>
                  {isAr ? `المشغول: ${filled}` : `Filled: ${filled}`}
                </span>
                <span>
                  {isAr
                    ? `السعة المستهدفة: ${TARGET_SEATS_PER_GOV}`
                    : `Target: ${TARGET_SEATS_PER_GOV}`}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
      </section>
    </div>
  );
};
