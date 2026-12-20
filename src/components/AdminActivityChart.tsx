import React, { useMemo, useState } from 'react';
import { BarChart3, LineChart as LineChartIcon } from 'lucide-react';
import {
  Language,
  RegistrationRecord,
  UserProfileRecord,
  VisitorSessionRecord,
} from '../types';

interface AdminActivityChartProps {
  lang: Language;
  visitorSessions: VisitorSessionRecord[];
  registeredUsers: UserProfileRecord[];
  registrations: RegistrationRecord[];
}

interface DayBucket {
  dayKey: string;
  weekdayLabel: string;
  shortDateLabel: string;
  fullDateLabel: string;
  isToday: boolean;
  visitors: number;
  users: number;
  registrations: number;
}

type ChartMode = 'bar' | 'line';
type SeriesKey = 'visitors' | 'users' | 'registrations';

const SERIES_META: Record<
  SeriesKey,
  { color: string; strokeSoft: string; ar: string; en: string; textClass: string }
> = {
  visitors: {
    color: '#34d399',
    strokeSoft: 'rgba(52, 211, 153, 0.22)',
    ar: 'الزوار اليوميون',
    en: 'Daily Visitors',
    textClass: 'text-emerald-300',
  },
  users: {
    color: '#38bdf8',
    strokeSoft: 'rgba(56, 189, 248, 0.20)',
    ar: 'مستخدمو Google الجدد',
    en: 'New Google Users',
    textClass: 'text-sky-300',
  },
  registrations: {
    color: '#fbbf24',
    strokeSoft: 'rgba(251, 191, 36, 0.20)',
    ar: 'المسجلون الجدد (الاستمارة)',
    en: 'New Registrations',
    textClass: 'text-amber-300',
  },
};

function getDamascusDayKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Damascus',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

function parseTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Date) return Number.isFinite(val.getTime()) ? val.getTime() : 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof val === 'object') {
    if ('toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
      return (val as { toMillis: () => number }).toMillis();
    }
    if ('seconds' in val && typeof (val as { seconds: number }).seconds === 'number') {
      return (val as { seconds: number }).seconds * 1000;
    }
  }
  return 0;
}

function computeNiceIntegerTicks(maxValue: number): { maxTick: number; ticks: number[] } {
  if (maxValue <= 4) {
    return { maxTick: 4, ticks: [0, 1, 2, 3, 4] };
  }
  const steps = 4;
  const rawStep = maxValue / steps;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  let niceUnit = 1;
  if (normalized <= 1) niceUnit = 1;
  else if (normalized <= 2) niceUnit = 2;
  else if (normalized <= 2.5) niceUnit = 2.5;
  else if (normalized <= 5) niceUnit = 5;
  else niceUnit = 10;

  let step = Math.ceil(niceUnit * magnitude);
  if (step < 1) step = 1;
  const maxTick = step * steps;
  return {
    maxTick,
    ticks: Array.from({ length: steps + 1 }, (_, i) => i * step),
  };
}

export const AdminActivityChart: React.FC<AdminActivityChartProps> = ({
  lang,
  visitorSessions,
  registeredUsers,
  registrations,
}) => {
  const isAr = lang === 'ar';
  const [chartMode, setChartMode] = useState<ChartMode>('bar');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    visitors: true,
    users: true,
    registrations: true,
  });

  const toggleSeries = (key: SeriesKey) => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.visitors && !next.users && !next.registrations) {
        return prev;
      }
      return next;
    });
  };

  const dailyData = useMemo<DayBucket[]>(() => {
    const now = new Date();
    const locale = isAr ? 'ar-SY-u-nu-latn' : 'en-GB';
    const weekdayFmt = new Intl.DateTimeFormat(locale, {
      timeZone: 'Asia/Damascus',
      weekday: 'short',
    });
    const shortDateFmt = new Intl.DateTimeFormat(locale, {
      timeZone: 'Asia/Damascus',
      day: 'numeric',
      month: 'numeric',
    });
    const fullDateFmt = new Intl.DateTimeFormat(locale, {
      timeZone: 'Asia/Damascus',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    const buckets: DayBucket[] = [];
    const indexByKey = new Map<string, number>();

    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(now.getTime() - offset * 86_400_000);
      const dayKey = getDamascusDayKey(d);
      indexByKey.set(dayKey, buckets.length);
      buckets.push({
        dayKey,
        weekdayLabel: offset === 0 ? (isAr ? 'اليوم' : 'Today') : weekdayFmt.format(d),
        shortDateLabel: shortDateFmt.format(d),
        fullDateLabel: fullDateFmt.format(d),
        isToday: offset === 0,
        visitors: 0,
        users: 0,
        registrations: 0,
      });
    }

    for (const s of visitorSessions) {
      let key = typeof s.dayKey === 'string' && s.dayKey.length >= 10 ? s.dayKey.slice(0, 10) : '';
      if (!key) {
        const ms = parseTimestampMs(s.visitedAt || s.lastSeenAt);
        if (ms > 0) key = getDamascusDayKey(new Date(ms));
      }
      const idx = indexByKey.get(key);
      if (idx !== undefined) {
        buckets[idx].visitors += 1;
      }
    }

    for (const u of registeredUsers) {
      const ms = parseTimestampMs(u.createdAt);
      if (ms <= 0) continue;
      const key = getDamascusDayKey(new Date(ms));
      const idx = indexByKey.get(key);
      if (idx !== undefined) {
        buckets[idx].users += 1;
      }
    }

    for (const r of registrations) {
      const ms = parseTimestampMs(r.createdAt);
      if (ms <= 0) continue;
      const key = getDamascusDayKey(new Date(ms));
      const idx = indexByKey.get(key);
      if (idx !== undefined) {
        buckets[idx].registrations += 1;
      }
    }

    return buckets;
  }, [isAr, visitorSessions, registeredUsers, registrations]);

  const totals = useMemo(() => {
    return dailyData.reduce(
      (acc, d) => ({
        visitors: acc.visitors + d.visitors,
        users: acc.users + d.users,
        registrations: acc.registrations + d.registrations,
      }),
      { visitors: 0, users: 0, registrations: 0 }
    );
  }, [dailyData]);

  const activeSeriesKeys = useMemo(
    () =>
      (['visitors', 'users', 'registrations'] as SeriesKey[]).filter((k) => visibleSeries[k]),
    [visibleSeries]
  );

  const chartGeometry = useMemo(() => {
    const width = 760;
    const height = 264;
    const padL = 42;
    const padR = 20;
    const padT = 18;
    const padB = 50;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const slotW = plotW / dailyData.length;

    let maxVal = 0;
    for (const d of dailyData) {
      for (const key of activeSeriesKeys) {
        if (d[key] > maxVal) maxVal = d[key];
      }
    }
    const { maxTick, ticks } = computeNiceIntegerTicks(maxVal);

    const xCenter = (idx: number) => padL + slotW * idx + slotW / 2;
    const yFor = (val: number) => padT + plotH - (val / maxTick) * plotH;

    const linePaths: Record<SeriesKey, string> = {
      visitors: '',
      users: '',
      registrations: '',
    };
    const areaPaths: Record<SeriesKey, string> = {
      visitors: '',
      users: '',
      registrations: '',
    };

    for (const key of ['visitors', 'users', 'registrations'] as SeriesKey[]) {
      const pts = dailyData.map((d, i) => ({ x: xCenter(i), y: yFor(d[key]) }));
      linePaths[key] = pts
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join(' ');
      const baseY = padT + plotH;
      areaPaths[key] = `${linePaths[key]} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY.toFixed(
        1
      )} L ${pts[0].x.toFixed(1)} ${baseY.toFixed(1)} Z`;
    }

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      slotW,
      maxTick,
      ticks,
      xCenter,
      yFor,
      linePaths,
      areaPaths,
    };
  }, [dailyData, activeSeriesKeys]);

  const hasAnyActivity =
    totals.visitors > 0 || totals.users > 0 || totals.registrations > 0;
  const activeBucket = hoveredIndex !== null ? dailyData[hoveredIndex] : null;
  const activeLeftPct =
    hoveredIndex !== null
      ? ((chartGeometry.xCenter(hoveredIndex) / chartGeometry.width) * 100)
      : 50;

  return (
    <div className="mb-5 rounded-2xl bg-[#042316]/90 border border-emerald-400/25 p-4 sm:p-5 space-y-4">
      {/* Header + Bar/Line Segmented Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-extrabold text-white">
            {isAr
              ? 'تحليل النشاط اليومي خلال آخر 7 أيام'
              : '7-Day Platform Activity Analytics'}
          </h3>
          <p className="text-[11px] text-white/65 mt-0.5">
            {isAr
              ? 'مقارنة الزوار الحقيقيين مع مستخدمي Google والمسجلين الجدد بتوقيت دمشق'
              : 'Live comparison of external visitors, new Google users, and form registrations (Damascus time)'}
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/5 border border-white/10 self-start sm:self-auto shrink-0"
          role="group"
          aria-label={isAr ? 'نوع الرسم البياني' : 'Chart type'}
        >
          <button
            type="button"
            onClick={() => setChartMode('bar')}
            aria-pressed={chartMode === 'bar'}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              chartMode === 'bar'
                ? 'gloss-emerald text-white'
                : 'text-white/75 hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'أعمدة' : 'Bar'}</span>
          </button>
          <button
            type="button"
            onClick={() => setChartMode('line')}
            aria-pressed={chartMode === 'line'}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              chartMode === 'line'
                ? 'gloss-emerald text-white'
                : 'text-white/75 hover:text-white'
            }`}
          >
            <LineChartIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{isAr ? 'خطي' : 'Line'}</span>
          </button>
        </div>
      </div>

      {/* 7-Day Summary Strip + Interactive Legend Toggles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
        {(['visitors', 'users', 'registrations'] as SeriesKey[]).map((key) => {
          const meta = SERIES_META[key];
          const isVisible = visibleSeries[key];
          const total = totals[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => toggleSeries(key)}
              aria-pressed={isVisible}
              className={`text-start px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                isVisible
                  ? 'bg-white/5 border-white/15 hover:bg-white/10'
                  : 'bg-transparent border-white/5 opacity-50 hover:opacity-75'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-bold text-white/80">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: meta.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{isAr ? meta.ar : meta.en}</span>
                </div>
                <div className="text-[10px] text-white/55 mt-0.5">
                  {isAr ? 'إجمالي آخر 7 أيام' : '7-day total'}
                </div>
              </div>
              <span
                className={`text-xl font-extrabold font-mono-tabular shrink-0 ${meta.textClass}`}
              >
                {total}
              </span>
            </button>
          );
        })}
      </div>

      {/* Interactive SVG Chart Viewport */}
      <div
        className="relative w-full rounded-xl bg-[#052E1C]/65 border border-white/10 px-2 pt-3 pb-1"
        onMouseLeave={() => setHoveredIndex(null)}
      >
        {/* Dynamic Hover Tooltip */}
        {activeBucket && (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            className="pointer-events-none absolute top-2 z-20 w-52 rounded-xl bg-[#03190f]/95 border border-emerald-400/35 px-3 py-2.5 shadow-lg text-xs"
            style={{
              left: `${Math.min(Math.max(activeLeftPct, 18), 82)}%`,
              transform: 'translateX(-50%)',
            }}
          >
            <div className="font-extrabold text-white border-b border-white/10 pb-1.5 mb-1.5">
              {activeBucket.fullDateLabel}
            </div>
            <div className="space-y-1">
              {activeSeriesKeys.map((key) => {
                const meta = SERIES_META[key];
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="flex items-center gap-1.5 text-white/85 min-w-0">
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: meta.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{isAr ? meta.ar : meta.en}</span>
                    </span>
                    <span
                      className={`font-mono-tabular font-extrabold shrink-0 ${meta.textClass}`}
                    >
                      {activeBucket[key]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="overflow-x-auto" dir="ltr">
          <svg
            viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
            className="w-full min-w-[540px] h-[250px] sm:h-[268px] block select-none"
            role="img"
            aria-label={
              isAr
                ? 'رسم بياني تفاعلي للزوار والمستخدمين والمسجلين خلال آخر 7 أيام'
                : 'Interactive 7-day chart of visitors, Google users, and registrations'
            }
          >
            {/* Horizontal Gridlines & Integer Y-Axis Labels */}
            {chartGeometry.ticks.map((tick) => {
              const y = chartGeometry.yFor(tick);
              return (
                <g key={tick}>
                  <line
                    x1={chartGeometry.padL}
                    x2={chartGeometry.width - chartGeometry.padR}
                    y1={y}
                    y2={y}
                    stroke={tick === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)'}
                    strokeDasharray={tick === 0 ? undefined : '4 4'}
                    strokeWidth={1}
                  />
                  <text
                    x={chartGeometry.padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="rgba(255,255,255,0.62)"
                    fontSize={11}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Hover Column Highlight */}
            {hoveredIndex !== null && (
              <rect
                x={chartGeometry.padL + hoveredIndex * chartGeometry.slotW + 4}
                y={chartGeometry.padT}
                width={Math.max(0, chartGeometry.slotW - 8)}
                height={chartGeometry.plotH}
                rx={8}
                fill="rgba(52, 211, 153, 0.08)"
              />
            )}

            {/* Bar Chart Mode */}
            {chartMode === 'bar' &&
              dailyData.map((d, dayIdx) => {
                const count = activeSeriesKeys.length;
                const barGap = 4;
                const groupMaxW = Math.min(58, chartGeometry.slotW - 22);
                const barW = Math.max(8, (groupMaxW - barGap * (count - 1)) / count);
                const totalGroupW = barW * count + barGap * (count - 1);
                const startX = chartGeometry.xCenter(dayIdx) - totalGroupW / 2;

                return (
                  <g key={d.dayKey}>
                    {activeSeriesKeys.map((key, sIdx) => {
                      const value = d[key];
                      const barH =
                        value > 0
                          ? Math.max(4, (value / chartGeometry.maxTick) * chartGeometry.plotH)
                          : 0;
                      const x = startX + sIdx * (barW + barGap);
                      const y = chartGeometry.padT + chartGeometry.plotH - barH;

                      return (
                        <g key={key}>
                          <rect
                            x={x}
                            y={y}
                            width={barW}
                            height={barH}
                            rx={3}
                            fill={SERIES_META[key].color}
                            fillOpacity={
                              hoveredIndex === null || hoveredIndex === dayIdx ? 0.92 : 0.45
                            }
                            className="transition-opacity duration-150"
                          />
                          {value > 0 && hoveredIndex === dayIdx && (
                            <text
                              x={x + barW / 2}
                              y={Math.max(chartGeometry.padT + 10, y - 5)}
                              textAnchor="middle"
                              fill={SERIES_META[key].color}
                              fontSize={10}
                              fontWeight={700}
                              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                            >
                              {value}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              })}

            {/* Line Chart Mode */}
            {chartMode === 'line' && (
              <g>
                {activeSeriesKeys.map((key) => (
                  <path
                    key={`area-${key}`}
                    d={chartGeometry.areaPaths[key]}
                    fill={SERIES_META[key].strokeSoft}
                  />
                ))}
                {activeSeriesKeys.map((key) => (
                  <path
                    key={`line-${key}`}
                    d={chartGeometry.linePaths[key]}
                    fill="none"
                    stroke={SERIES_META[key].color}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
                {dailyData.map((d, dayIdx) => {
                  const cx = chartGeometry.xCenter(dayIdx);
                  return (
                    <g key={`pts-${d.dayKey}`}>
                      {activeSeriesKeys.map((key) => {
                        const cy = chartGeometry.yFor(d[key]);
                        const isHovered = hoveredIndex === dayIdx;
                        return (
                          <circle
                            key={key}
                            cx={cx}
                            cy={cy}
                            r={isHovered ? 5.5 : 3.5}
                            fill="#042316"
                            stroke={SERIES_META[key].color}
                            strokeWidth={isHovered ? 2.8 : 2}
                          />
                        );
                      })}
                    </g>
                  );
                })}
              </g>
            )}

            {/* X-Axis Arabic Weekday & Date Labels */}
            {dailyData.map((d, idx) => {
              const cx = chartGeometry.xCenter(idx);
              const isHighlighted = d.isToday || hoveredIndex === idx;
              return (
                <g key={`lbl-${d.dayKey}`}>
                  <text
                    x={cx}
                    y={chartGeometry.padT + chartGeometry.plotH + 20}
                    textAnchor="middle"
                    fill={isHighlighted ? '#6ee7b7' : 'rgba(255,255,255,0.88)'}
                    fontSize={11.5}
                    fontWeight={isHighlighted ? 700 : 600}
                  >
                    {d.weekdayLabel}
                  </text>
                  <text
                    x={cx}
                    y={chartGeometry.padT + chartGeometry.plotH + 36}
                    textAnchor="middle"
                    fill="rgba(255,255,255,0.52)"
                    fontSize={10}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {d.shortDateLabel}
                  </text>
                </g>
              );
            })}

            {/* Full-Height Interactive Hit Columns */}
            {dailyData.map((d, idx) => (
              <rect
                key={`hit-${d.dayKey}`}
                x={chartGeometry.padL + idx * chartGeometry.slotW}
                y={chartGeometry.padT}
                width={chartGeometry.slotW}
                height={chartGeometry.plotH + chartGeometry.padB}
                fill="transparent"
                className="cursor-pointer outline-none"
                tabIndex={0}
                role="button"
                aria-label={
                  isAr
                    ? `${d.fullDateLabel}: ${d.visitors} زائر، ${d.users} مستخدم، ${d.registrations} مسجل`
                    : `${d.fullDateLabel}: ${d.visitors} visitors, ${d.users} users, ${d.registrations} registrations`
                }
                onMouseEnter={() => setHoveredIndex(idx)}
                onFocus={() => setHoveredIndex(idx)}
                onBlur={() => setHoveredIndex(null)}
                onClick={() => setHoveredIndex((prev) => (prev === idx ? null : idx))}
              />
            ))}
          </svg>
        </div>

        {!hasAnyActivity && (
          <p className="text-center text-[11px] text-white/60 pb-2.5 px-3">
            {isAr
              ? 'لا يوجد نشاط مسجل خلال آخر 7 أيام حتى الآن — سيتحدث الرسم البياني تلقائياً فور وصول زوار أو مستخدمين أو استمارات تسجيل جديدة.'
              : 'No recorded activity over the last 7 days yet — this chart updates automatically as visitors, users, and registrations arrive.'}
          </p>
        )}
      </div>
    </div>
  );
};
