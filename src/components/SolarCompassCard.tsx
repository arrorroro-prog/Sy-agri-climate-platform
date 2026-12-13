import React, { useState } from 'react';
import { Compass, Sun } from 'lucide-react';
import { GovernorateInfo, Language } from '../types';

interface SolarCompassCardProps {
  lang: Language;
  selectedGov: GovernorateInfo;
}

export const SolarCompassCard: React.FC<SolarCompassCardProps> = ({
  lang,
  selectedGov,
}) => {
  const isAr = lang === 'ar';
  const [seasonTilt, setSeasonTilt] = useState<'annual' | 'winter' | 'summer'>('annual');

  const annualTilt = Math.round(Math.max(18, Math.min(45, selectedGov.lat - 2.5)));
  const winterTilt = Math.round(Math.max(25, Math.min(58, selectedGov.lat + 10)));
  const summerTilt = Math.round(Math.max(10, Math.min(35, selectedGov.lat - 12)));

  const activeTilt =
    seasonTilt === 'winter'
      ? winterTilt
      : seasonTilt === 'summer'
        ? summerTilt
        : annualTilt;

  return (
    <div
      id="solar-compass-card"
      className="bg-white border border-[#052E1C]/12 rounded-2xl p-5 flex flex-col justify-between gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700">
            <Compass className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? 'بوصلة توجيه الألواح الشمسية (180°)'
                : 'Solar Panel Orientation Compass (180°)'}
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-[#052E1C] mt-1">
            {isAr
              ? `الاتجاه القياسي: 180° جنوباً · ${selectedGov.nameAr}`
              : `Standard Azimuth: 180° True South · ${selectedGov.nameEn}`}
          </h3>
        </div>

        <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold font-mono-tabular">
          180° S · {activeTilt}° {isAr ? 'ميل' : 'Tilt'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
        {/* Visual 180° True South Compass SVG */}
        <div className="sm:col-span-5 flex items-center justify-center">
          <div className="relative w-40 h-40">
            <svg viewBox="0 0 180 180" className="w-full h-full select-none">
              <defs>
                <linearGradient id="southBeamGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#D97706" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#059669" stopOpacity="0.95" />
                </linearGradient>
              </defs>

              {/* Outer ring */}
              <circle
                cx="90"
                cy="90"
                r="76"
                fill="#FBF9F5"
                stroke="rgba(5, 46, 28, 0.16)"
                strokeWidth="2"
              />
              <circle
                cx="90"
                cy="90"
                r="58"
                fill="none"
                stroke="rgba(5, 46, 28, 0.1)"
                strokeDasharray="3 4"
                strokeWidth="1.5"
              />

              {/* Degree ticks */}
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
                const rad = ((deg - 90) * Math.PI) / 180;
                const x1 = 90 + Math.cos(rad) * 68;
                const y1 = 90 + Math.sin(rad) * 68;
                const x2 = 90 + Math.cos(rad) * 76;
                const y2 = 90 + Math.sin(rad) * 76;
                const isSouth = deg === 180;
                return (
                  <line
                    key={deg}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={isSouth ? '#059669' : 'rgba(5, 46, 28, 0.3)'}
                    strokeWidth={isSouth ? '3' : '1.5'}
                  />
                );
              })}

              {/* Cardinal Labels */}
              <text
                x="90"
                y="26"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="rgba(5, 46, 28, 0.55)"
              >
                {isAr ? 'ش 0°' : 'N 0°'}
              </text>
              <text
                x="154"
                y="93"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="rgba(5, 46, 28, 0.55)"
              >
                {isAr ? 'ق 90°' : 'E 90°'}
              </text>
              <text
                x="26"
                y="93"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="rgba(5, 46, 28, 0.55)"
              >
                {isAr ? 'غ 270°' : 'W 270°'}
              </text>

              {/* Highlighted South 180° Zone */}
              <path
                d="M 90 90 L 62 152 A 68 68 0 0 0 118 152 Z"
                fill="url(#southBeamGrad)"
                opacity="0.24"
              />

              {/* Panel Azimuth Arrow pointing strictly 180° South */}
              <line
                x1="90"
                y1="52"
                x2="90"
                y2="136"
                stroke="#059669"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <polygon points="90,148 82,131 98,131" fill="#059669" />

              {/* Center Pivot & Panel Icon */}
              <rect
                x="74"
                y="79"
                width="32"
                height="20"
                rx="3"
                fill="#052E1C"
                stroke="#34D399"
                strokeWidth="1.5"
              />
              <line x1="84" y1="79" x2="84" y2="99" stroke="#34D399" strokeWidth="0.9" opacity="0.65" />
              <line x1="96" y1="79" x2="96" y2="99" stroke="#34D399" strokeWidth="0.9" opacity="0.65" />
              <line x1="74" y1="89" x2="106" y2="89" stroke="#34D399" strokeWidth="0.9" opacity="0.65" />

              <text
                x="90"
                y="165"
                textAnchor="middle"
                fontSize="11"
                fontWeight="800"
                fill="#065F46"
              >
                {isAr ? 'ج 180°' : 'S 180°'}
              </text>
            </svg>
          </div>
        </div>

        {/* Orientation Metrics & Seasonal Tilt Selector */}
        <div className="sm:col-span-7 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10">
              <div className="text-[11px] text-[#052E1C]/65 font-semibold">
                {isAr ? 'سمت التوجيه (Azimuth)' : 'Panel Azimuth'}
              </div>
              <div className="text-lg font-extrabold text-emerald-800 font-mono-tabular mt-0.5">
                180° {isAr ? 'جنوب حقيقي' : 'True South'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10">
              <div className="text-[11px] text-[#052E1C]/65 font-semibold">
                {isAr ? 'زاوية الميل المثلى' : 'Optimal Tilt Angle'}
              </div>
              <div className="text-lg font-extrabold text-amber-700 font-mono-tabular mt-0.5 flex items-center gap-1">
                <Sun className="w-4 h-4 shrink-0" />
                <span>{activeTilt}°</span>
              </div>
            </div>
          </div>

          {/* Seasonal Tilt Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'annual', labelAr: `سنوي (${annualTilt}°)`, labelEn: `Annual (${annualTilt}°)` },
                { id: 'winter', labelAr: `شتوي (${winterTilt}°)`, labelEn: `Winter (${winterTilt}°)` },
                { id: 'summer', labelAr: `صيفي (${summerTilt}°)`, labelEn: `Summer (${summerTilt}°)` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSeasonTilt(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  seasonTilt === opt.id
                    ? 'gloss-emerald text-white shadow-sm'
                    : 'bg-[#FBF9F5] border border-[#052E1C]/15 text-[#052E1C]/80 hover:border-emerald-600'
                }`}
              >
                {isAr ? opt.labelAr : opt.labelEn}
              </button>
            ))}
          </div>

          <p className="text-xs text-[#052E1C]/75 leading-relaxed">
            {isAr
              ? `لخط عرض ${selectedGov.lat.toFixed(2)}°N في ${selectedGov.nameAr}: ثبّت الألواح باتجاه 180° جنوباً مع مسافة كافية بين الصفوف لتفادي التظليل بين 09:00 صباحاً و03:00 عصراً.`
              : `At ${selectedGov.lat.toFixed(2)}°N in ${selectedGov.nameEn}: align PV rows strictly at 180° True South with zero shading between 09:00 and 15:00.`}
          </p>
        </div>
      </div>
    </div>
  );
};
