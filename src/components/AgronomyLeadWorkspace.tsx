import React, { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  MessageSquare,
  Save,
  Stethoscope,
} from 'lucide-react';
import { ChatThreadRecord, Language, MarketListingRecord } from '../types';
import { getGovernorateById } from '../data/syriaData';
import { getExchangeCropMeta } from '../data/marketCrops';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { extractSupabaseError, updateMarketListing } from '../supabaseClient';

interface AgronomyLeadWorkspaceProps {
  lang: Language;
  chatThreads: ChatThreadRecord[];
  marketListings: MarketListingRecord[];
  onOpenChatThread: (thread: ChatThreadRecord) => void;
}

/**
 * Agronomy Lead RBAC Workspace:
 * - Shows ONLY agronomy consultations and crop quality / sorting grade reviews.
 * - STRICTLY strips/hides all phone numbers, financial figures, commissions, and final approval buttons.
 */
export const AgronomyLeadWorkspace: React.FC<AgronomyLeadWorkspaceProps> = ({
  lang,
  chatThreads,
  marketListings,
  onOpenChatThread,
}) => {
  const isAr = lang === 'ar';
  const [activeTab, setActiveTab] = useState<'consultations' | 'quality'>('consultations');
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, 'grade_1' | 'grade_2'>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const agronomyThreads = chatThreads.filter((t) => t.topic === 'agronomy');

  const handleSaveQualityReview = async (listing: MarketListingRecord) => {
    const nextGrade = gradeDrafts[listing.id] ?? listing.qualityGrade ?? 'grade_1';
    const nextNotes = sanitizeText(noteDrafts[listing.id] ?? listing.notesAr ?? '', 400);
    setSavingId(listing.id);
    setStatusMsg('');
    try {
      await updateMarketListing(listing.id, {
        qualityGrade: nextGrade,
        notesAr: nextNotes,
      });
      setStatusMsg(
        isAr
          ? `تم حفظ تقييم جودة المحصول ودرجة الفرز لـ «${listing.sellerName}» في Supabase.`
          : `Saved crop quality & sorting grade for ${listing.sellerName} in Supabase.`
      );
    } catch (error) {
      const parsed = extractSupabaseError(error);
      setStatusMsg(
        isAr
          ? `تعذر حفظ التقييم (${parsed.code}): ${parsed.message}`
          : `Failed to save quality review (${parsed.code}): ${parsed.message}`
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleResolveThread = async (thread: ChatThreadRecord) => {
    setResolvingId(thread.id);
    setStatusMsg('');
    try {
      await updateDoc(doc(db, 'chatThreads', thread.id), {
        status: thread.status === 'resolved' ? 'open' : 'resolved',
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(
        isAr
          ? `تم تحديث حالة الاستشارة «${thread.subject}».`
          : `Updated consultation status for "${thread.subject}".`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `chatThreads/${thread.id}`);
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <section className="rounded-2xl bg-teal-950/95 border border-teal-400/35 text-white p-5 sm:p-6 shadow-md space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-300">
            <Stethoscope className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? 'بوابة المشرف الفني والزراعي (الاستشارات ومراجعة الجودة فقط — محجوب السجل المالي والهواتف)'
                : 'Agronomy Lead Portal (Consultations & Quality Only — Finance & Phones Hidden)'}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-white">
            {isAr
              ? 'إدارة الاستشارات الفنية ومراجعة درجات الفرز'
              : 'Agronomy Consultations & Crop Sorting Grade Review'}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('consultations')}
            className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'consultations'
                ? 'bg-teal-400 text-[#052E1C]'
                : 'bg-white/10 text-teal-100 hover:bg-white/15'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isAr
                ? `الاستشارات (${agronomyThreads.length})`
                : `Consultations (${agronomyThreads.length})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('quality')}
            className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'quality'
                ? 'bg-teal-400 text-[#052E1C]'
                : 'bg-white/10 text-teal-100 hover:bg-white/15'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isAr
                ? `مراجعة الجودة والفرز (${marketListings.length})`
                : `Quality Review (${marketListings.length})`}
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

      {activeTab === 'consultations' ? (
        agronomyThreads.length === 0 ? (
          <div className="rounded-xl bg-[#042316]/70 border border-dashed border-white/20 p-6 text-center text-xs text-teal-100/75">
            {isAr
              ? 'لا توجد طلبات استشارة زراعية حالياً.'
              : 'No agronomy consultation requests right now.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {agronomyThreads.map((thread) => (
              <div
                key={thread.id}
                className="rounded-xl bg-[#042316]/85 border border-white/15 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-white truncate">
                      {thread.subject}
                    </h3>
                    <p className="text-[11px] text-teal-200/80 mt-0.5">
                      {thread.visitorName}
                    </p>
                  </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        thread.status === 'resolved'
                          ? 'bg-emerald-500/25 text-emerald-200'
                          : 'bg-amber-500/25 text-amber-200'
                      }`}
                    >
                      {thread.status === 'resolved'
                        ? isAr
                          ? 'مكتملة'
                          : 'Resolved'
                        : isAr
                          ? 'مفتوحة'
                          : 'Open'}
                    </span>
                  </div>

                  {thread.lastMessage && (
                    <p className="text-xs text-white/80 line-clamp-2 leading-relaxed">
                      {thread.lastMessage}
                    </p>
                  )}

                  <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => onOpenChatThread(thread)}
                      className="h-8 px-3 rounded-lg bg-teal-500 hover:bg-teal-400 text-[#052E1C] text-xs font-bold cursor-pointer"
                    >
                      {isAr ? 'فتح والرد الفني' : 'Open & Reply'}
                    </button>
                    <button
                      type="button"
                      disabled={resolvingId === thread.id}
                      onClick={() => void handleResolveThread(thread)}
                      className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {resolvingId === thread.id
                        ? '...'
                        : thread.status === 'resolved'
                          ? isAr
                            ? 'إعادة فتح'
                            : 'Reopen'
                          : isAr
                            ? 'إغلاق كمكتملة'
                            : 'Mark Resolved'}
                    </button>
                  </div>
                </div>
            ))}
          </div>
        )
      ) : marketListings.length === 0 ? (
        <div className="rounded-xl bg-[#042316]/70 border border-dashed border-white/20 p-6 text-center text-xs text-teal-100/75">
          {isAr
            ? 'لا توجد محاصيل متاحة لمراجعة الجودة حالياً.'
            : 'No crop listings available for quality review.'}
        </div>
      ) : (
        <div className="space-y-3">
          {marketListings.map((listing) => {
            const g = getGovernorateById(listing.governorateId);
            const cropMeta = getExchangeCropMeta(listing.crop);
            const gradeVal = gradeDrafts[listing.id] ?? listing.qualityGrade ?? 'grade_1';
            const noteVal = noteDrafts[listing.id] ?? listing.notesAr ?? '';
            const busy = savingId === listing.id;
            // STRICT PII PRIVACY: never render whatsappPhone, price, or approval buttons here.
            return (
              <div
                key={listing.id}
                className="rounded-xl bg-[#042316]/85 border border-white/15 p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end"
              >
                <div className="lg:col-span-4 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-extrabold text-white">
                      {isAr ? cropMeta.ar : cropMeta.en}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-teal-500/20 border border-teal-400/40 text-teal-200 text-[10px] font-bold">
                      {listing.quantityTons} {isAr ? 'طن' : 'tons'}
                    </span>
                  </div>
                  <div className="text-xs text-white/70">
                    {listing.sellerName} · {isAr ? g.nameAr : g.nameEn}
                  </div>
                  <div className="text-[11px] text-teal-200/75">
                    {listing.harvestWindow}
                  </div>
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-[10px] font-bold text-teal-200 mb-1">
                    {isAr ? 'درجة الفرز والجودة' : 'Sorting Grade'}
                  </label>
                  <select
                    value={gradeVal}
                    onChange={(e) =>
                      setGradeDrafts((prev) => ({
                        ...prev,
                        [listing.id]: e.target.value as 'grade_1' | 'grade_2',
                      }))
                    }
                    className="w-full h-9 px-2 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-bold text-white"
                  >
                    <option value="grade_1">
                      {isAr ? 'نخب أول (Grade 1)' : 'Grade 1'}
                    </option>
                    <option value="grade_2">
                      {isAr ? 'نخب ثاني (Grade 2)' : 'Grade 2'}
                    </option>
                  </select>
                </div>

                <div className="lg:col-span-4">
                  <label className="block text-[10px] font-bold text-teal-200 mb-1">
                    {isAr ? 'ملاحظات الفحص الفني والجودة' : 'Quality Inspection Notes'}
                  </label>
                  <input
                    type="text"
                    maxLength={400}
                    value={noteVal}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [listing.id]: e.target.value }))
                    }
                    placeholder={
                      isAr
                        ? 'مثال: نسبة رطوبة ممتازة / خالٍ من الإصابات'
                        : 'e.g. Clean, sorted, export-ready'
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs text-white"
                  />
                </div>

                <div className="lg:col-span-2 flex justify-end">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveQualityReview(listing)}
                    className="w-full lg:w-auto h-9 px-3.5 rounded-lg bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-[#052E1C] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {busy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <Save className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{isAr ? 'حفظ التقييم' : 'Save Grade'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
