import React, { useMemo, useState } from 'react';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { Language } from '../types';
import {
  ALL_SEASONAL_CROP_GROUPS,
  PriceTrendRange,
  PriceTrendResult,
  SEASONAL_CROP_GROUPS,
  SeasonalCropGroupDef,
  SeasonalCropGroupId,
  getGovDisplayName,
} from '../utils/marketSeasonalConfig';

interface MarketPriceTrendChartProps {
  lang: Language;
  selectedGroupId: SeasonalCropGroupId;
  govFilter: string;
  range: PriceTrendRange;
  onChangeRange: (next: PriceTrendRange) => void;
  trend: PriceTrendResult;
  onSelectGroup?: (id: SeasonalCropGroupId) => void;
  availableGroups?: SeasonalCropGroupDef[];
}

export const MarketPriceTrendChart: React.FC<MarketPriceTrendChartProps> = ({
  lang,
  selectedGroupId,
  govFilter,
  range,
  onChangeRange,
  trend,
  onSelectGroup,
  availableGroups,
}) => {
  const isAr = lang === 'ar';
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const groupOptions =
    availableGroups && availableGroups.length > 0 ? availableGroups : SEASONAL_CROP_GROUPS;

  const activeGroup = useMemo(
    () =>
      groupOptions.find((g) => g.id === selectedGroupId) ||
      ALL_SEASONAL_CROP_GROUPS.find((g) => g.id === selectedGroupId) ||
      groupOptions[0],
    [groupOptions, selectedGroupId]
  );

  const svgW = 720;
  const svgH = 130;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 24;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const { coords, linePath, areaPath, yTicks } = useMemo(() => {
    const pts = trend.points;
    if (pts.length === 0) {
      return { coords: [], linePath: '', areaPath: '', yTicks: [] };
    }
    const rawMin = Math.min(...pts.map((p) => p.price));
    const rawMax = Math.max(...pts.map((p) => p.price));
    const span = Math.max(4, rawMax - rawMin);
    const minY = Math.max(0, rawMin - span * 0.18);
    const maxY = rawMax + span * 0.18;
    const rangeY = Math.max(1, maxY - minY);

    const mapped = pts.map((p, idx) => {
      const x =
        pts.length === 1 ? padL + plotW / 2 : padL + (idx / (pts.length - 1)) * plotW;
      const y = padT + (1 - (p.price - minY) / rangeY) * plotH;
      return { x, y, ...p };
    });

    const line = mapped
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const area =
      mapped.length > 0
        ? `${line} L ${mapped[mapped.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${mapped[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
        : '';

    const ticks = [maxY, (maxY + minY) / 2, minY].map((val) => ({
      val: Math.round(val),
      y: padT + (1 - (val - minY) / rangeY) * plotH,
    }));

    return { coords: mapped, linePath: line, areaPath: area, yTicks: ticks };
  }, [trend.points, plotW, plotH]);

  const activePoint =
    hoverIdx !== null && coords[hoverIdx]
      ? coords[hoverIdx]
      : coords[coords.length - 1] || null;

  const isUp = trend.changePct > 0;
  const isDown = trend.changePct < 0;
  const strokeColor = isDown ? '#B45309' : '#059669';

  const rangeButtons: { id: PriceTrendRange; ar: string; en: string }[] = [
    { id: 'monthly_2026', ar: 'شهري 2026', en: 'Monthly 2026' },
    { id: 'seasonal', ar: 'موسمي', en: 'Seasonal' },
    { id: 'yearly', ar: 'سنوي', en: 'Yearly' },
  ];

  const govLabel = getGovDisplayName(govFilter, isAr);

  return (
    <div className="bg-[#FBF9F5] border-b border-[#052E1C]/10 px-4 py-3.5 sm:px-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: activeGroup.accentHex }}
          />
          <span className="text-xs sm:text-sm font-extrabold text-[#052E1C] truncate">
            {isAr
              ? `اتجاه السعر: ${activeGroup.titleAr.split('(')[0].trim()} · ${govLabel}`
              : `Price Trend: ${activeGroup.titleEn.split('(')[0].trim()} · ${govLabel}`}
          </span>

          <span className="text-xs font-extrabold font-mono-tabular text-[#052E1C]">
            {trend.currentPrice.toLocaleString('en-US')} {isAr ? 'ل.س/كغ' : 'SYP/kg'}
          </span>

          <span
            className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold font-mono-tabular border ${
              isUp
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : isDown
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-stone-100 border-stone-200 text-stone-700'
            }`}
          >
            {isUp ? (
              <TrendingUp className="w-3 h-3" />
            ) : isDown ? (
              <TrendingDown className="w-3 h-3" />
            ) : (
              <Minus className="w-3 h-3" />
            )}
            <span>{isUp ? `+${trend.changePct}%` : `${trend.changePct}%`}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onSelectGroup && (
            <select
              value={selectedGroupId}
              onChange={(e) => onSelectGroup(e.target.value as SeasonalCropGroupId)}
              aria-label={isAr ? 'اختيار المحصول للرسم البياني' : 'Select crop for chart'}
              className="h-7 px-2 rounded-lg border border-[#052E1C]/15 bg-white text-[11px] font-bold text-[#052E1C]"
            >
              {groupOptions.map((g) => (
                <option key={g.id} value={g.id}>
                  {isAr ? g.titleAr.split('(')[0].trim() : g.titleEn.split('(')[0].trim()}
                </option>
              ))}
            </select>
          )}
          <div className="inline-flex items-center rounded-lg bg-white border border-[#052E1C]/12 p-0.5">
            {rangeButtons.map((btn) => {
              const active = range === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => onChangeRange(btn.id)}
                  className={`px-2 py-1 rounded-md text-[10px] font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#052E1C] text-amber-300'
                      : 'text-[#052E1C]/70 hover:text-[#052E1C]'
                  }`}
                >
                  {isAr ? btn.ar : btn.en}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Responsive 130px SVG Area Line Chart */}
      <div className="relative rounded-xl bg-white border border-[#052E1C]/10 px-2 pt-1.5 pb-1">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-[130px] block overflow-visible"
          role="img"
          aria-label={
            isAr
              ? `مخطط تطور أسعار ${activeGroup.titleAr}`
              : `Price trend chart for ${activeGroup.titleEn}`
          }
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={`price-area-grad-${selectedGroupId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid + Y Axis Labels */}
          {yTicks.map((tick, i) => (
            <g key={i}>
              <line
                x1={padL}
                y1={tick.y}
                x2={svgW - padR}
                y2={tick.y}
                stroke="#052E1C"
                strokeOpacity="0.08"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 6}
                y={tick.y + 3}
                textAnchor="end"
                fontSize="10"
                fontWeight="700"
                fill="#052E1C"
                fillOpacity="0.55"
              >
                {tick.val}
              </text>
            </g>
          ))}

          {/* Area Fill & Crisp Line */}
          {areaPath && (
            <path d={areaPath} fill={`url(#price-area-grad-${selectedGroupId})`} />
          )}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Data Points & X Labels */}
          {coords.map((c, idx) => {
            const isHovered = hoverIdx === idx;
            const showLabel =
              coords.length <= 8 || idx % 2 === 0 || idx === coords.length - 1;
            return (
              <g
                key={`${c.fullDate}-${idx}`}
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(idx)}
              >
                <rect
                  x={c.x - 16}
                  y={padT}
                  width={32}
                  height={plotH}
                  fill="transparent"
                />
                {(isHovered || c.isLivePoint) && (
                  <line
                    x1={c.x}
                    y1={padT}
                    x2={c.x}
                    y2={padT + plotH}
                    stroke={strokeColor}
                    strokeOpacity="0.25"
                    strokeDasharray="2 2"
                  />
                )}
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isHovered ? 4.8 : c.isLivePoint ? 4 : 2.6}
                  fill={c.isLivePoint ? '#F59E0B' : strokeColor}
                  stroke="#FFFFFF"
                  strokeWidth="1.6"
                />
                {showLabel && (
                  <text
                    x={c.x}
                    y={svgH - 6}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="700"
                    fill="#052E1C"
                    fillOpacity="0.6"
                  >
                    {c.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-[#052E1C]/60">
          <span>
            {trend.isRealHistory
              ? isAr
                ? `بيانات تاريخية مسجلة (${trend.dataPointsCount} قراءة · Google Sheets & المنصة)`
                : `Recorded historical data (${trend.dataPointsCount} entries · Google Sheets & Platform)`
              : isAr
                ? 'منحنى اتجاه إرشادي مبني على أحدث سعر حي مسجل في المنصة (يُغذّى تلقائياً مع كل تحديث من الإدارة)'
                : 'Illustrative trajectory anchored on latest live benchmark (auto-builds with every Admin update)'}
          </span>
          {activePoint && (
            <span className="font-bold font-mono-tabular text-[#052E1C]/80">
              {activePoint.fullDate}: {activePoint.price.toLocaleString('en-US')}{' '}
              {isAr ? 'ل.س/كغ' : 'SYP/kg'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
