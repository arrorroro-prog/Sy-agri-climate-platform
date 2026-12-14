import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Inbox,
  MapPin,
  MessageSquare,
  Phone,
  Sprout,
} from 'lucide-react';
import {
  ChatThreadRecord,
  GovernorateInfo,
  Language,
  LocalConsultationRequest,
} from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';

interface EngineerRequestsSectionProps {
  lang: Language;
  selectedGov: GovernorateInfo;
  onSelectGov: (govId: string) => void;
  chatThreads: ChatThreadRecord[];
  localConsultations: LocalConsultationRequest[];
  onToggleLocalConsultationStatus: (id: string) => void;
  onOpenChatThread: (threadId: string) => void;
  engineerDisplayName: string;
  embedded?: boolean;
}

function inferGovernorateId(subject: string, fallbackGovId: string): string {
  const lower = subject.toLowerCase();
  for (const g of SYRIA_GOVERNORATES) {
    if (
      subject.includes(g.nameAr) ||
      lower.includes(g.nameEn.toLowerCase()) ||
      lower.includes(`[${g.id}]`)
    ) {
      return g.id;
    }
  }
  return fallbackGovId;
}

export const EngineerRequestsSection: React.FC<EngineerRequestsSectionProps> = ({
  lang,
  selectedGov,
  onSelectGov,
  chatThreads,
  localConsultations,
  onToggleLocalConsultationStatus,
  onOpenChatThread,
  engineerDisplayName,
  embedded = false,
}) => {
  const isAr = lang === 'ar';
  const [filterGovId, setFilterGovId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>('all');

  const unifiedRequests = useMemo(() => {
    const cloudItems = chatThreads.map((t) => {
      const govId = inferGovernorateId(t.subject, selectedGov.id);
      return {
        id: t.id,
        source: 'cloud' as const,
        governorateId: govId,
        visitorName: t.visitorName,
        visitorPhone: t.visitorPhone,
        topic: t.topic,
        subject: t.subject,
        message: t.lastMessage,
        status: t.status,
      };
    });

    const localItems = localConsultations.map((c) => ({
      id: c.id,
      source: 'local' as const,
      governorateId: c.governorateId || selectedGov.id,
      visitorName: c.visitorName,
      visitorPhone: c.visitorPhone,
      topic: c.topic,
      subject: c.subject,
      message: c.details,
      status: c.status,
    }));

    return [...localItems, ...cloudItems];
  }, [chatThreads, localConsultations, selectedGov.id]);

  const countsByGov = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of unifiedRequests) {
      map.set(r.governorateId, (map.get(r.governorateId) || 0) + 1);
    }
    return map;
  }, [unifiedRequests]);

  const filteredRequests = useMemo(() => {
    return unifiedRequests.filter((r) => {
      const matchGov = filterGovId === 'all' || r.governorateId === filterGovId;
      const matchStatus = statusFilter === 'all' || r.status === statusFilter;
      return matchGov && matchStatus;
    });
  }, [unifiedRequests, filterGovId, statusFilter]);

  const handleChooseGovFilter = (govId: string) => {
    setFilterGovId(govId);
    if (govId !== 'all') {
      onSelectGov(govId);
    }
  };

  return (
    <section
      id="engineer-requests-section"
      className={
        embedded
          ? 'bg-white border border-[#052E1C]/12 rounded-2xl p-5 sm:p-6 shadow-xs'
          : 'py-8 lg:py-10 bg-gradient-to-b from-[#F3EFE6]/65 to-[#FBF9F5] border-b border-[#052E1C]/10'
      }
    >
      <div
        className={
          embedded
            ? 'space-y-5'
            : 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6'
        }
      >
        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 mb-1.5">
              <Sprout className="w-4 h-4" />
              <span>
                {isAr
                  ? `بوابة المهندس الزراعي · ${engineerDisplayName}`
                  : `Agricultural Engineer Portal · ${engineerDisplayName}`}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#052E1C] text-balance">
              {isAr
                ? 'طلبات المزارعين الواردة حسب المحافظة'
                : 'Incoming Farmer Consultation Requests by Governorate'}
            </h1>
            <p className="mt-1.5 text-sm text-[#052E1C]/75">
              {isAr
                ? 'تصفية ومتابعة استشارات المزارعين عبر المحافظات الـ 14 مع ملخص الإقليم وحاسبة ELSO الهندسية أدناه.'
                : 'Filter and respond to incoming farmer consultations across all 14 governorates alongside the Regional Profile and ELSO Calculator.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', labelAr: `الكل (${unifiedRequests.length})`, labelEn: `All (${unifiedRequests.length})` },
                {
                  id: 'open',
                  labelAr: `قيد المتابعة (${unifiedRequests.filter((r) => r.status === 'open').length})`,
                  labelEn: `Open (${unifiedRequests.filter((r) => r.status === 'open').length})`,
                },
                {
                  id: 'resolved',
                  labelAr: `مكتملة (${unifiedRequests.filter((r) => r.status === 'resolved').length})`,
                  labelEn: `Resolved (${unifiedRequests.filter((r) => r.status === 'resolved').length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  statusFilter === tab.id
                    ? 'gloss-emerald text-white shadow-sm'
                    : 'bg-white border border-[#052E1C]/15 text-[#052E1C]/80 hover:border-emerald-600'
                }`}
              >
                {isAr ? tab.labelAr : tab.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* 14-Governorate Filter Strip */}
        <div className="bg-white border border-[#052E1C]/10 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#052E1C]">
              <MapPin className="w-4 h-4 text-emerald-700" />
              <span>
                {isAr ? 'تصفية الطلبات حسب المحافظة (14 محافظة):' : 'Filter Requests by Governorate (14):'}
              </span>
            </div>
            {filterGovId !== 'all' && (
              <button
                type="button"
                onClick={() => setFilterGovId('all')}
                className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
              >
                {isAr ? 'عرض جميع المحافظات' : 'Show All'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleChooseGovFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                filterGovId === 'all'
                  ? 'deep-forest-surface text-white'
                  : 'bg-[#FBF9F5] border border-[#052E1C]/15 text-[#052E1C] hover:border-emerald-600'
              }`}
            >
              {isAr ? `جميع المحافظات (${unifiedRequests.length})` : `All (${unifiedRequests.length})`}
            </button>
            {SYRIA_GOVERNORATES.map((g) => {
              const count = countsByGov.get(g.id) || 0;
              const active = filterGovId === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => handleChooseGovFilter(g.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5 ${
                    active
                      ? 'gloss-emerald text-white shadow-sm'
                      : 'bg-[#FBF9F5] border border-[#052E1C]/15 text-[#052E1C]/85 hover:border-emerald-600'
                  }`}
                >
                  <span>{isAr ? g.nameAr : g.nameEn}</span>
                  {count > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular ${
                        active ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Requests Grid */}
        {filteredRequests.length === 0 ? (
          <div className="bg-white border border-[#052E1C]/10 rounded-2xl p-8 text-center space-y-2">
            <Inbox className="w-8 h-8 text-emerald-700/60 mx-auto" />
            <h3 className="text-sm font-extrabold text-[#052E1C]">
              {isAr
                ? 'لا توجد طلبات استشارة واردة مطابقة للتصفية الحالية'
                : 'No incoming farmer consultation requests match this filter'}
            </h3>
            <p className="text-xs text-[#052E1C]/65 max-w-xl mx-auto leading-relaxed">
              {isAr
                ? 'ستظهر هنا فورياً جميع طلبات الاستشارة التي يرسلها المزارعون الموجهة لحسابك الهندسي أو المسجلة من واجهة المزارع مصنفة حسب المحافظة.'
                : 'Farmer consultation requests directed to your engineer account or submitted from the Farmer view appear here grouped by governorate.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRequests.map((req) => {
              const gov = getGovernorateById(req.governorateId);
              return (
                <div
                  key={`${req.source}-${req.id}`}
                  className="bg-white border border-[#052E1C]/12 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-emerald-600/45 transition-colors"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {isAr ? gov.nameAr : gov.nameEn}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold flex items-center gap-1 ${
                          req.status === 'resolved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {req.status === 'resolved' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        {req.status === 'resolved'
                          ? isAr
                            ? 'تمت المتابعة'
                            : 'Resolved'
                          : isAr
                            ? 'طلب وارد'
                            : 'Open'}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-extrabold text-[#052E1C]">{req.subject}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#052E1C]/75">
                        <span className="font-bold">{req.visitorName}</span>
                        <span className="font-mono-tabular inline-flex items-center gap-1 text-emerald-800">
                          <Phone className="w-3 h-3" />
                          {req.visitorPhone}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-[#052E1C]/80 bg-[#FBF9F5] border border-[#052E1C]/10 rounded-xl p-3 leading-relaxed">
                      {req.message}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#052E1C]/10">
                    <button
                      type="button"
                      onClick={() => onSelectGov(gov.id)}
                      className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
                    >
                      {isAr ? 'مراجعة الإقليم وELSO' : 'Inspect Region & ELSO'}
                    </button>

                    {req.source === 'cloud' ? (
                      <button
                        type="button"
                        onClick={() => onOpenChatThread(req.id)}
                        className="px-3.5 py-2 rounded-lg gloss-emerald text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{isAr ? 'الرد في المحادثة' : 'Reply in Chat'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onToggleLocalConsultationStatus(req.id)}
                        className="px-3.5 py-2 rounded-lg border border-[#052E1C]/20 hover:border-emerald-600 bg-[#FBF9F5] text-[#052E1C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        <span>
                          {req.status === 'resolved'
                            ? isAr
                              ? 'إعادة فتح'
                              : 'Reopen'
                            : isAr
                              ? 'تحديد كمكتمل'
                              : 'Mark Resolved'}
                        </span>
                      </button>
                    )}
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
