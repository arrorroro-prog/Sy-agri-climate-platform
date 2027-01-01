import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Loader2,
  Lock,
  ShieldCheck,
  Square,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  DealTicketStatus,
  DealTicketType,
  Language,
  PublicDealActivityRecord,
} from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import { playSoftTick } from '../utils/audioAlert';
import { useGeminiAudioBriefing } from '../utils/geminiAudioBriefing';
import { RadioSoundwaveBars } from './RadioSoundwaveBars';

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

function getDamascusCurrentMonthKey(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Damascus',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    if (y && m) return `${y}-${m}`;
  } catch {
    // Fallback to UTC
  }
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

function getDealTypeLabel(dealType: DealTicketType, isAr: boolean): string {
  switch (dealType) {
    case 'crop_demand':
      return isAr ? 'طلب شراء محصول' : 'Crop Buy Request';
    case 'solar_request':
      return isAr ? 'طلب منظومة طاقة شمسية' : 'Solar System Request';
    case 'crop_supply':
    default:
      return isAr ? 'عرض بيع محصول' : 'Crop Supply Offer';
  }
}

function formatActivityMessage(
  item: PublicDealActivityRecord,
  isAr: boolean
): { text: string; toneClass: string; badgeLabel: string; status: DealTicketStatus } {
  const gov = getGovernorateById(item.governorateId);
  const govName = isAr ? gov.nameAr : gov.nameEn;
  const typeLabel = getDealTypeLabel(item.dealType, isAr);

  if (item.status === 'in_progress') {
    return {
      status: 'in_progress',
      badgeLabel: isAr ? 'جاري التفاوض' : 'Negotiating',
      toneClass: 'bg-amber-400/20 border-amber-300/45 text-amber-200',
      text: isAr
        ? `🟠 جاري التفاوض حالياً على صفقة #${item.dealCode} في ${govName}`
        : `🟠 Currently negotiating deal #${item.dealCode} in ${govName}`,
    };
  }

  if (item.status === 'closed') {
    return {
      status: 'closed',
      badgeLabel: isAr ? 'تم الإغلاق' : 'Closed',
      toneClass: 'bg-emerald-500/25 border-emerald-300/50 text-emerald-200',
      text: isAr
        ? `✅ تم إغلاق صفقة بنجاح في ${govName}`
        : `✅ Deal successfully closed in ${govName}`,
    };
  }

  return {
    status: 'active',
    badgeLabel: isAr ? 'متاحة الآن' : 'Available',
    toneClass: 'bg-emerald-400/20 border-emerald-300/45 text-emerald-100',
    text: isAr
      ? `🟢 صفقة جديدة متاحة: ${typeLabel} في ${govName}`
      : `🟢 New deal available: ${typeLabel} in ${govName}`,
  };
}

interface LiveDealActivityTickerProps {
  lang: Language;
  activity: PublicDealActivityRecord[];
  compact?: boolean;
  liveBriefingText?: string;
  preferredVoice?: string;
  onOpenMarket?: () => void;
}

export const LiveDealActivityTicker: React.FC<LiveDealActivityTickerProps> = ({
  lang,
  activity,
  compact = false,
  liveBriefingText,
  preferredVoice,
  onOpenMarket,
}) => {
  const isAr = lang === 'ar';
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const briefing = useGeminiAudioBriefing();

  const sortedActivity = useMemo(() => {
    return [...activity].sort((a, b) => getTimestampMs(b.updatedAt) - getTimestampMs(a.updatedAt));
  }, [activity]);

  const counts = useMemo(() => {
    let active = 0;
    let inProgress = 0;
    let closed = 0;
    sortedActivity.forEach((item) => {
      if (item.status === 'closed') closed += 1;
      else if (item.status === 'in_progress') inProgress += 1;
      else active += 1;
    });
    return { active, inProgress, closed, total: sortedActivity.length };
  }, [sortedActivity]);

  const tickerItems = useMemo(() => sortedActivity.slice(0, 12), [sortedActivity]);

  useEffect(() => {
    if (activeIndex >= tickerItems.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, tickerItems.length]);

  const prevTickRef = React.useRef<{ idx: number; total: number }>({
    idx: 0,
    total: sortedActivity.length,
  });

  useEffect(() => {
    if (paused || tickerItems.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % tickerItems.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [paused, tickerItems.length]);

  useEffect(() => {
    const prev = prevTickRef.current;
    if (prev.idx !== activeIndex || (sortedActivity.length > prev.total && prev.total > 0)) {
      playSoftTick();
    }
    prevTickRef.current = { idx: activeIndex, total: sortedActivity.length };
  }, [activeIndex, sortedActivity.length]);

  const currentItem = tickerItems[activeIndex] || null;
  const formatted = currentItem ? formatActivityMessage(currentItem, isAr) : null;

  const handlePrev = () => {
    if (tickerItems.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + tickerItems.length) % tickerItems.length);
  };

  const handleNext = () => {
    if (tickerItems.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % tickerItems.length);
  };

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`rounded-2xl bg-gradient-to-l from-[#052E1C] via-[#073823] to-[#052E1C] border border-emerald-400/30 text-white shadow-sm overflow-hidden ${
        compact ? 'p-3.5 sm:p-4' : 'p-4 sm:p-5'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Header Label + Live Indicator */}
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
          </span>
          <div className="flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-emerald-300 shrink-0" />
            <span className="text-xs sm:text-sm font-extrabold text-emerald-200 whitespace-nowrap">
              {isAr ? 'نبض الصفقات الحي' : 'Live Deal Pulse'}
            </span>
          </div>
          {counts.total > 0 && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 border border-white/15 text-[10px] font-bold text-white/85 font-mono-tabular">
              <span>{counts.active} {isAr ? 'متاحة' : 'open'}</span>
              <span>·</span>
              <span className="text-amber-200">{counts.inProgress} {isAr ? 'تفاوض' : 'active'}</span>
              <span>·</span>
              <span className="text-emerald-200">{counts.closed} {isAr ? 'مغلقة' : 'closed'}</span>
            </span>
          )}
        </div>

        {/* Animated Spotlight Update */}
        <div className="flex-1 min-w-0 flex items-center justify-between gap-2 bg-[#042316]/75 border border-white/10 rounded-xl px-3.5 py-2.5 min-h-[44px]">
          {formatted ? (
            <>
              <div
                key={`${currentItem?.id}-${currentItem?.status}`}
                className="flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0 transition-opacity duration-300"
              >
                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold whitespace-nowrap shrink-0 ${formatted.toneClass}`}>
                  {formatted.badgeLabel}
                </span>
                <p className="text-xs sm:text-sm font-bold text-white leading-snug truncate">
                  {formatted.text}
                </p>
              </div>

              {tickerItems.length > 1 && (
                <div className="flex items-center gap-1 shrink-0">
                  <span className="hidden md:inline text-[10px] font-mono-tabular text-white/60 me-1">
                    {activeIndex + 1}/{tickerItems.length}
                  </span>
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label={isAr ? 'التحديث السابق' : 'Previous update'}
                    className="p-1 rounded-md bg-white/10 hover:bg-white/20 text-white/85 cursor-pointer"
                  >
                    {isAr ? (
                      <ChevronRight className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronLeft className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label={isAr ? 'التحديث التالي' : 'Next update'}
                    className="p-1 rounded-md bg-white/10 hover:bg-white/20 text-white/85 cursor-pointer"
                  >
                    {isAr ? (
                      <ChevronLeft className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-white/75 font-semibold">
              {isAr
                ? 'سيتم عرض آخر تحديثات الصفقات الموثقة هنا فور طرحها من الإدارة (بدون أي بيانات شخصية).'
                : 'Verified deal updates appear here live as published by Admin (zero personal data).'}
            </p>
          )}
        </div>

        {/* Professional Audio Bulletin Button (Unified Studio Neural MP3 + Broadcast Chime) */}
        {liveBriefingText && (() => {
          const TICKER_AUDIO_KEY = `market-ticker-briefing-${lang}`;
          const isTickerLoading = briefing.isLoading && briefing.activeKey === TICKER_AUDIO_KEY;
          const isTickerPlaying = briefing.isPlaying && briefing.activeKey === TICKER_AUDIO_KEY;
          return (
            <button
              type="button"
              onClick={() => {
                if (isTickerPlaying || isTickerLoading) {
                  briefing.stopBriefing();
                  return;
                }
                void briefing.playBriefing(
                  liveBriefingText,
                  TICKER_AUDIO_KEY,
                  lang,
                  preferredVoice
                );
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer border transition-colors whitespace-nowrap ${
                isTickerPlaying
                  ? 'bg-amber-400 border-amber-300 text-[#052E1C] hover:bg-amber-300'
                  : 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-300/50 text-emerald-100'
              }`}
            >
              {isTickerLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : isTickerPlaying ? (
                <>
                  <RadioSoundwaveBars bars={4} size="xs" tone="dark" />
                  <Square className="w-2.5 h-2.5 fill-current shrink-0" />
                </>
              ) : (
                <Headphones className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              )}
              <span>
                {isTickerLoading
                  ? isAr ? 'جاري التحضير...' : 'Preparing...'
                  : isTickerPlaying
                    ? isAr ? 'إيقاف' : 'Stop'
                    : isAr ? 'استمع للنشرة' : 'Listen to Bulletin'}
              </span>
            </button>
          );
        })()}

        {/* Optional Market Jump CTA (Home / Overview tab) */}
        {onOpenMarket && (
          <button
            type="button"
            onClick={onOpenMarket}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <span>{isAr ? 'استعرض السوق' : 'Open Market'}</span>
            {isAr ? (
              <ChevronLeft className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 shrink-0" />
            )}
          </button>
        )}
      </div>

      {liveBriefingText && briefing.errorMsg && (
        <div className="mt-2.5 rounded-xl bg-red-950/75 border border-red-400/50 px-3 py-2 text-[11px] font-bold text-red-100 flex items-start justify-between gap-2">
          <span>{briefing.errorMsg}</span>
          <button
            type="button"
            onClick={briefing.clearError}
            aria-label={isAr ? 'إخفاء التنبيه' : 'Dismiss error'}
            className="p-0.5 rounded hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Recent Public Activity Chips (non-compact Market view) */}
      {!compact && tickerItems.length > 1 && (
        <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-white/60 shrink-0">
            <ShieldCheck className="w-3 h-3 text-emerald-300" />
            {isAr ? 'آخر التحديثات الموثقة:' : 'Latest verified:'}
          </span>
          {tickerItems.slice(0, 4).map((item, idx) => {
            const gov = getGovernorateById(item.governorateId);
            const selected = idx === activeIndex;
            const dot =
              item.status === 'closed'
                ? '✅'
                : item.status === 'in_progress'
                  ? '🟠'
                  : '🟢';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                  selected
                    ? 'bg-emerald-500/25 border-emerald-300/60 text-white'
                    : 'bg-white/5 border-white/12 text-white/75 hover:bg-white/12'
                }`}
              >
                <span>{dot} </span>
                <span>{isAr ? gov.nameAr : gov.nameEn}</span>
                {item.status === 'in_progress' && (
                  <span dir="ltr" className="font-mono-tabular text-amber-200 ms-1">
                    #{item.dealCode}
                  </span>
                )}
              </button>
            );
          })}
          <span className="ms-auto hidden xl:inline-flex items-center gap-1 text-[10px] text-white/55">
            <Lock className="w-3 h-3 text-emerald-300/80" />
            {isAr ? 'الأسماء والهواتف والبيانات المالية محمية بالكامل' : 'Names, phones & financials strictly protected'}
          </span>
        </div>
      )}
    </div>
  );
};

interface PublicMarketActivityChartProps {
  lang: Language;
  activity: PublicDealActivityRecord[];
}

export const PublicMarketActivityChart: React.FC<PublicMarketActivityChartProps> = ({
  lang,
  activity,
}) => {
  const isAr = lang === 'ar';
  const [showAllGovs, setShowAllGovs] = useState(false);

  const currentMonthKey = useMemo(() => getDamascusCurrentMonthKey(), []);

  const summary = useMemo(() => {
    let activeTotal = 0;
    let inProgressTotal = 0;
    let closedTotal = 0;
    let closedThisMonth = 0;

    const byGov = new Map<
      string,
      { id: string; nameAr: string; nameEn: string; active: number; inProgress: number; closed: number; total: number }
    >();

    SYRIA_GOVERNORATES.forEach((g) => {
      byGov.set(g.id, {
        id: g.id,
        nameAr: g.nameAr,
        nameEn: g.nameEn,
        active: 0,
        inProgress: 0,
        closed: 0,
        total: 0,
      });
    });

    activity.forEach((item) => {
      const bucket = byGov.get(item.governorateId);
      if (item.status === 'closed') {
        closedTotal += 1;
        if (item.monthKey === currentMonthKey) closedThisMonth += 1;
        if (bucket) bucket.closed += 1;
      } else if (item.status === 'in_progress') {
        inProgressTotal += 1;
        if (bucket) bucket.inProgress += 1;
      } else {
        activeTotal += 1;
        if (bucket) bucket.active += 1;
      }
      if (bucket) bucket.total += 1;
    });

    const allRows = Array.from(byGov.values()).sort(
      (a, b) => b.total - a.total || b.closed - a.closed
    );
    const activeRows = allRows.filter((r) => r.total > 0);
    const maxTotal = Math.max(1, ...allRows.map((r) => r.total));

    return {
      activeTotal,
      inProgressTotal,
      closedTotal,
      closedThisMonth,
      openCombined: activeTotal + inProgressTotal,
      allRows,
      activeRows,
      maxTotal,
    };
  }, [activity, currentMonthKey]);

  const displayedRows = showAllGovs
    ? summary.allRows
    : summary.activeRows.length > 0
      ? summary.activeRows
      : summary.allRows.slice(0, 6);

  return (
    <div className="bg-white border border-[#052E1C]/12 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
      {/* Header & Public KPI */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#052E1C]/10">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? 'مؤشرات الثقة والشفافية العامة · 14 محافظة سورية'
                : 'Public Market Transparency · 14 Syrian Governorates'}
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-[#052E1C]">
            {isAr
              ? 'نشاط الصفقات الموثقة حسب المحافظة'
              : 'Verified Deal Activity by Governorate'}
          </h3>
          <p className="text-xs text-[#052E1C]/65">
            {isAr
              ? 'عرض إحصائي مباشر لعدد الصفقات النشطة والمغلقة فقط — مع الحفاظ التام على سرية الأسماء والبيانات المالية.'
              : 'Live aggregate count of active vs. closed deals only — zero personal or financial figures.'}
          </p>
        </div>

        {/* Public KPI Cards (Zero Profits / Zero Commissions) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 shrink-0">
          <div className="rounded-xl bg-[#052E1C] text-white px-4 py-3 border border-emerald-400/25">
            <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'إجمالي الصفقات المنجزة هذا الشهر' : 'Closed This Month'}</span>
            </div>
            <div className="text-2xl font-extrabold font-mono-tabular mt-0.5 text-white">
              {summary.closedThisMonth}
            </div>
          </div>

          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-3">
            <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-800">
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'متاحة / قيد التفاوض' : 'Active / Negotiating'}</span>
            </div>
            <div className="text-2xl font-extrabold font-mono-tabular mt-0.5 text-[#052E1C]">
              {summary.openCombined}
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/12 px-3.5 py-3">
            <div className="flex items-center gap-1 text-[10px] font-bold text-[#052E1C]/70">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>{isAr ? 'إجمالي المغلقة بنجاح' : 'Total Closed'}</span>
            </div>
            <div className="text-2xl font-extrabold font-mono-tabular mt-0.5 text-emerald-800">
              {summary.closedTotal}
            </div>
          </div>
        </div>
      </div>

      {/* Legend & View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4 font-bold text-[#052E1C]/80">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" />
            <span>{isAr ? 'صفقات نشطة / متاحة' : 'Active / Open'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-amber-400 inline-block" />
            <span>{isAr ? 'قيد التفاوض' : 'In Negotiation'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#052E1C] inline-block" />
            <span>{isAr ? 'تم إغلاقها بنجاح' : 'Closed Successfully'}</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowAllGovs((v) => !v)}
          className="px-3 py-1.5 rounded-lg border border-[#052E1C]/15 bg-[#FBF9F5] hover:bg-[#F3EFE6] text-[11px] font-bold text-[#052E1C] cursor-pointer transition-colors"
        >
          {showAllGovs
            ? isAr
              ? 'إظهار المحافظات النشطة فقط'
              : 'Active Governorates Only'
            : isAr
              ? 'عرض كافة المحافظات (14)'
              : 'Show All 14 Governorates'}
        </button>
      </div>

      {/* Horizontal Stacked Bar Chart */}
      {activity.length === 0 ? (
        <div className="rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 p-8 text-center space-y-1">
          <BarChart3 className="w-8 h-8 text-[#052E1C]/35 mx-auto" />
          <p className="text-sm font-extrabold text-[#052E1C]">
            {isAr
              ? 'لا توجد بيانات صفقات مسجّلة في النبض العام بعد'
              : 'No public deal activity recorded yet'}
          </p>
          <p className="text-xs text-[#052E1C]/65">
            {isAr
              ? 'بمجرد طرح صفقات موثقة من لوحة الإدارة، سيظهر التوزيع البياني للمحافظات هنا تلقائياً وبشكل مباشر.'
              : 'Once deals are published from Admin, governorate activity bars update here live.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {displayedRows.map((row) => {
            const openPct = (row.active / summary.maxTotal) * 100;
            const negPct = (row.inProgress / summary.maxTotal) * 100;
            const closedPct = (row.closed / summary.maxTotal) * 100;

            return (
              <div
                key={row.id}
                className="grid grid-cols-12 items-center gap-2 sm:gap-3 text-xs"
              >
                <div className="col-span-4 sm:col-span-3 font-bold text-[#052E1C] truncate">
                  {isAr ? row.nameAr : row.nameEn}
                </div>

                <div className="col-span-6 sm:col-span-7">
                  <div className="h-5 w-full rounded-lg bg-[#F3EFE6] overflow-hidden flex items-stretch border border-[#052E1C]/8">
                    {row.active > 0 && (
                      <div
                        className="bg-emerald-500 h-full transition-all duration-500"
                        style={{ width: `${openPct}%` }}
                        title={`${isAr ? 'متاحة' : 'Open'}: ${row.active}`}
                      />
                    )}
                    {row.inProgress > 0 && (
                      <div
                        className="bg-amber-400 h-full transition-all duration-500"
                        style={{ width: `${negPct}%` }}
                        title={`${isAr ? 'قيد التفاوض' : 'Negotiating'}: ${row.inProgress}`}
                      />
                    )}
                    {row.closed > 0 && (
                      <div
                        className="bg-[#052E1C] h-full transition-all duration-500"
                        style={{ width: `${closedPct}%` }}
                        title={`${isAr ? 'مغلقة' : 'Closed'}: ${row.closed}`}
                      />
                    )}
                  </div>
                </div>

                <div className="col-span-2 text-end font-mono-tabular text-[11px] font-bold whitespace-nowrap">
                  <span className="text-emerald-700">{row.active + row.inProgress}</span>
                  <span className="text-[#052E1C]/35 mx-1">/</span>
                  <span className="text-[#052E1C]">{row.closed}</span>
                </div>
              </div>
            );
          })}
          <p className="text-[10px] text-[#052E1C]/55 pt-1 text-end">
            {isAr
              ? 'الأرقام على اليسار: (نشطة وقيد التفاوض / مغلقة بنجاح)'
              : 'Counts: (Open & Negotiating / Closed)'}
          </p>
        </div>
      )}
    </div>
  );
};
