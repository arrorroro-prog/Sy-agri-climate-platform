import React, { useMemo, useState } from 'react';
import { MapPin, Sprout, Stethoscope, MessageSquare, Navigation, Layers } from 'lucide-react';
import {
  CropType,
  GovernorateInfo,
  Language,
  MapMarkerRecord,
  SeasonType,
} from '../types';
import {
  CROP_LABELS,
  SEASON_LABELS,
  SYRIA_GOVERNORATES,
  getGovernorateById,
  latLngToSvg,
} from '../data/syriaData';

interface SyriaCropMapProps {
  lang: Language;
  selectedGov: GovernorateInfo;
  onSelectGov: (govId: string) => void;
  markers: MapMarkerRecord[];
  onStartChatWithMarker: (marker: MapMarkerRecord) => void;
  onOpenFarmerPortal: (govId: string) => void;
}

export const SyriaCropMap: React.FC<SyriaCropMapProps> = ({
  lang,
  selectedGov,
  onSelectGov,
  markers,
  onStartChatWithMarker,
  onOpenFarmerPortal,
}) => {
  const isAr = lang === 'ar';
  const [cropFilter, setCropFilter] = useState<CropType | 'all'>('all');
  const [seasonFilter, setSeasonFilter] = useState<SeasonType>('all');
  const [selectedMarker, setSelectedMarker] = useState<MapMarkerRecord | null>(null);

  const cropList: (CropType | 'all')[] = ['all', 'citrus', 'olives', 'wheat', 'cotton', 'vegetables'];
  const seasonList: SeasonType[] = ['all', 'spring', 'summer', 'autumn', 'winter'];

  const matchingGovIds = useMemo(() => {
    const ids = new Set<string>();
    SYRIA_GOVERNORATES.forEach((gov) => {
      const seasonCrops = gov.seasonalPeak[seasonFilter] || gov.crops;
      const matches = cropFilter === 'all' ? seasonCrops.length > 0 : seasonCrops.includes(cropFilter);
      if (matches) ids.add(gov.id);
    });
    return ids;
  }, [cropFilter, seasonFilter]);

  const filteredMarkers = useMemo(() => {
    return markers.filter((m) => {
      if (!m.isActive) return false;
      const cropMatch =
        cropFilter === 'all' || m.crop.toLowerCase() === cropFilter;
      const seasonMatch = seasonFilter === 'all' || m.season === 'all' || m.season === seasonFilter;
      return cropMatch && seasonMatch;
    });
  }, [markers, cropFilter, seasonFilter]);

  const govMarkers = useMemo(
    () => filteredMarkers.filter((m) => m.governorateId === selectedGov.id),
    [filteredMarkers, selectedGov.id]
  );

  return (
    <section id="map-section" className="py-10 lg:py-14 bg-[#FBF9F5]">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Heading & Filters */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-6">
          <div>
            <p className="text-xs font-bold text-emerald-700 mb-1">
              {isAr
                ? 'الخريطة الجغرافية التفاعلية · 14 محافظة سورية'
                : 'Interactive Geographic Atlas · 14 Syrian Governorates'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#052E1C] text-balance">
              {isAr
                ? 'خريطة المحاصيل الموسمية والمواقع المعتمدة'
                : 'Syria Seasonal Crops & Approved Field Locations'}
            </h2>
          </div>

          {/* Crop & Season Interactive Filter Bars */}
          <div className="flex flex-col sm:flex-row flex-wrap items-start sm:items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#F3EFE6] rounded-xl border border-[#052E1C]/10 flex-wrap">
              {cropList.map((crop) => (
                <button
                  key={crop}
                  type="button"
                  onClick={() => setCropFilter(crop)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    cropFilter === crop
                      ? 'gloss-emerald text-white shadow-sm'
                      : 'text-[#052E1C]/75 hover:text-[#052E1C]'
                  }`}
                >
                  {crop === 'all'
                    ? isAr
                      ? 'كل المحاصيل'
                      : 'All Crops'
                    : isAr
                      ? CROP_LABELS[crop].ar
                      : CROP_LABELS[crop].en}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#F3EFE6] rounded-xl border border-[#052E1C]/10 flex-wrap">
              {seasonList.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSeasonFilter(s)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    seasonFilter === s
                      ? 'bg-[#052E1C] text-white shadow-sm'
                      : 'text-[#052E1C]/75 hover:text-[#052E1C]'
                  }`}
                >
                  {isAr ? SEASON_LABELS[s].ar : SEASON_LABELS[s].en}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Main Map + Inspector Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Interactive Syria SVG Map (Glossy Emerald & Deep Forest) */}
          <div className="lg:col-span-8 deep-forest-surface rounded-2xl border border-emerald-500/25 p-4 sm:p-6 relative overflow-hidden flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-100/85 mb-3">
              <div className="flex items-center gap-4 flex-wrap">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-[#10B981] inline-block" />
                  {isAr ? 'محافظة مطابقة للفلتر' : 'Matching Governorate'}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-amber-400 border border-white inline-block" />
                  {isAr ? 'مزارع معتمد' : 'Approved Farmer'}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-cyan-300 border border-white inline-block" />
                  {isAr ? 'صيدلية زراعية / مهندس' : 'Agri Pharmacy / Engineer'}
                </span>
              </div>
              <span className="font-mono-tabular text-emerald-200">
                {isAr
                  ? `${filteredMarkers.length} موقع معتمد على الخريطة`
                  : `${filteredMarkers.length} approved pins`}
              </span>
            </div>

            <div className="relative w-full aspect-[4/3] bg-[#042316] rounded-xl border border-emerald-500/20 overflow-hidden">
              <svg
                viewBox="0 0 800 580"
                className="w-full h-full select-none"
                role="img"
                aria-label={isAr ? 'خريطة محافظات سوريا الزراعية' : 'Syria Governorates Agricultural Map'}
              >
                <defs>
                  <linearGradient id="emeraldActive" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#10B981" />
                    <stop offset="100%" stopColor="#059669" />
                  </linearGradient>
                  <linearGradient id="emeraldSelected" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#34D399" />
                    <stop offset="100%" stopColor="#10B981" />
                  </linearGradient>
                  <pattern id="geoGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                    <path
                      d="M 40 0 L 0 0 0 40"
                      fill="none"
                      stroke="rgba(16, 185, 129, 0.10)"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>

                {/* Cartographic Coordinate Grid */}
                <rect x="0" y="0" width="800" height="580" fill="url(#geoGrid)" />

                {/* Mediterranean Coastline Hint */}
                <path
                  d="M0,180 Q45,230 58,335 L0,360 Z"
                  fill="rgba(14, 116, 144, 0.16)"
                />
                <text
                  x="24"
                  y="278"
                  fill="rgba(167, 243, 208, 0.45)"
                  fontSize="11"
                  transform="rotate(-90 24 278)"
                  textAnchor="middle"
                >
                  {isAr ? 'البحر المتوسط' : 'Mediterranean'}
                </text>

                {/* Euphrates River Path */}
                <path
                  d="M295,112 Q385,158 440,192 T545,255 T630,320"
                  fill="none"
                  stroke="rgba(56, 189, 248, 0.35)"
                  strokeWidth="3"
                  strokeDasharray="6 4"
                />

                {/* All 14 Governorates Polygons */}
                {SYRIA_GOVERNORATES.map((gov) => {
                  const isSelected = gov.id === selectedGov.id;
                  const isMatch = matchingGovIds.has(gov.id);
                  const fill = isSelected
                    ? 'url(#emeraldSelected)'
                    : isMatch
                      ? 'url(#emeraldActive)'
                      : '#0B3B24';
                  const fillOpacity = isSelected ? 0.95 : isMatch ? 0.68 : 0.45;
                  return (
                    <g
                      key={gov.id}
                      onClick={() => {
                        onSelectGov(gov.id);
                        setSelectedMarker(null);
                      }}
                      className="cursor-pointer transition-opacity"
                    >
                      <path
                        d={gov.svgPath}
                        fill={fill}
                        fillOpacity={fillOpacity}
                        stroke={isSelected ? '#FBF9F5' : '#6EE7B7'}
                        strokeWidth={isSelected ? 2.5 : 1.1}
                        strokeOpacity={isSelected ? 1 : 0.65}
                      />
                      <text
                        x={gov.labelX}
                        y={gov.labelY}
                        textAnchor="middle"
                        fill={isSelected ? '#052E1C' : '#FBF9F5'}
                        fontSize={gov.id === 'damascus' ? '10' : '12'}
                        fontWeight={isSelected ? '800' : '600'}
                        className="pointer-events-none"
                      >
                        {isAr ? gov.nameAr : gov.nameEn}
                      </text>
                    </g>
                  );
                })}

                {/* Dynamic Approved Farmer & Pharmacy Markers */}
                {filteredMarkers.map((marker) => {
                  const pos = latLngToSvg(marker.lat, marker.lng);
                  const isFocused = selectedMarker?.id === marker.id;
                  const isPharmacy = marker.entityType === 'pharmacy';
                  return (
                    <g
                      key={marker.id}
                      transform={`translate(${pos.x}, ${pos.y})`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectGov(marker.governorateId);
                        setSelectedMarker(marker);
                      }}
                      className="cursor-pointer"
                    >
                      <circle
                        r={isFocused ? 12 : 8}
                        fill={isPharmacy ? '#22D3EE' : '#FBBF24'}
                        fillOpacity={0.28}
                      />
                      <circle
                        r={isFocused ? 7 : 5.5}
                        fill={isPharmacy ? '#06B6D4' : '#F59E0B'}
                        stroke="#FBF9F5"
                        strokeWidth="1.8"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Quick 14-Governorate Selector Strip */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {SYRIA_GOVERNORATES.map((g) => {
                const active = g.id === selectedGov.id;
                const matched = matchingGovIds.has(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      onSelectGov(g.id);
                      setSelectedMarker(null);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#FBF9F5] text-[#052E1C]'
                        : matched
                          ? 'bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/40'
                          : 'bg-white/5 text-white/50 hover:text-white/80'
                    }`}
                  >
                    {isAr ? g.nameAr : g.nameEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Governorate & Approved Marker Details Panel */}
          <div className="lg:col-span-4 bg-white border border-[#052E1C]/10 rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 text-xs text-emerald-700 font-semibold mb-1">
                <span className="flex items-center gap-1">
                  <Navigation className="w-3.5 h-3.5" />
                  {isAr ? selectedGov.regionAr : selectedGov.regionEn}
                </span>
                <span className="font-mono-tabular text-[#052E1C]/60">
                  {selectedGov.lat.toFixed(2)}°N · {selectedGov.lng.toFixed(2)}°E
                </span>
              </div>

              <h3 className="text-2xl font-extrabold text-[#052E1C]">
                {isAr ? selectedGov.nameAr : selectedGov.nameEn}
              </h3>

              <p className="mt-2 text-sm text-[#052E1C]/75 leading-relaxed">
                {isAr ? selectedGov.soilNoteAr : selectedGov.soilNoteEn}
              </p>

              {/* Seasonal Crop Summary (Unboxed Typographic List) */}
              <div className="mt-4 pt-4 border-t border-[#052E1C]/10">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#052E1C] mb-2">
                  <Layers className="w-3.5 h-3.5 text-emerald-700" />
                  <span>
                    {isAr ? 'المحاصيل الموسمية الرئيسية' : 'Key Seasonal Crops'}
                  </span>
                </div>
                <p className="text-sm font-semibold text-emerald-800">
                  {(selectedGov.seasonalPeak[seasonFilter] || selectedGov.crops)
                    .map((c) => (isAr ? CROP_LABELS[c].ar : CROP_LABELS[c].en))
                    .join(' · ')}
                </p>
              </div>

              {/* Selected Pin Detail */}
              {selectedMarker && (
                <div className="mt-4 p-4 rounded-xl bg-emerald-50/70 border border-emerald-600/25">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-800 mb-1">
                    <span className="flex items-center gap-1.5">
                      {selectedMarker.entityType === 'pharmacy' ? (
                        <Stethoscope className="w-3.5 h-3.5" />
                      ) : (
                        <Sprout className="w-3.5 h-3.5" />
                      )}
                      {selectedMarker.entityType === 'pharmacy'
                        ? isAr
                          ? 'صيدلية زراعية معتمدة'
                          : 'Approved Agri Pharmacy'
                        : isAr
                          ? 'مزارع معتمد'
                          : 'Approved Farmer'}
                    </span>
                    <span className="font-mono-tabular text-[#052E1C]/60">
                      {selectedMarker.lat.toFixed(3)}, {selectedMarker.lng.toFixed(3)}
                    </span>
                  </div>
                  <h4 className="text-base font-extrabold text-[#052E1C]">
                    {selectedMarker.displayName}
                  </h4>
                  <p className="text-xs text-[#052E1C]/75 mt-1">
                    {selectedMarker.localityAddress} · {selectedMarker.crop}
                    {selectedMarker.areaDunams > 0
                      ? ` · ${selectedMarker.areaDunams} ${isAr ? 'دونم' : 'dunams'}`
                      : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() => onStartChatWithMarker(selectedMarker)}
                    className="mt-3 w-full py-2 px-3 rounded-lg gloss-emerald text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{isAr ? 'بدء محادثة مباشرة' : 'Start Guided Chat'}</span>
                  </button>
                </div>
              )}

              {/* List of Approved Locations in this Governorate */}
              <div className="mt-5 pt-4 border-t border-[#052E1C]/10">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-bold text-[#052E1C]">
                    {isAr
                      ? `المواقع المعتمدة في ${selectedGov.nameAr}`
                      : `Approved Locations in ${selectedGov.nameEn}`}
                  </span>
                  <span className="text-xs font-mono-tabular text-[#052E1C]/60">
                    {govMarkers.length}
                  </span>
                </div>

                {govMarkers.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 text-xs text-[#052E1C]/70 leading-relaxed">
                    {isAr
                      ? 'لا توجد علامات معتمدة بعد في هذه المحافظة وفق الفلتر الحالي. عند تسجيل مزارع أو صيدلية زراعية واعتمادها من المشرفة العليا، يظهر موقعها هنا تلقائياً.'
                      : 'No approved pins in this governorate for the current filter yet. Newly approved farms and agricultural pharmacies appear here automatically.'}
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pe-1">
                    {govMarkers.map((m) => (
                      <div
                        key={m.id}
                        onClick={() => setSelectedMarker(m)}
                        className={`p-3 rounded-xl border transition-colors cursor-pointer ${
                          selectedMarker?.id === m.id
                            ? 'border-emerald-600 bg-emerald-50/50'
                            : 'border-[#052E1C]/10 hover:border-emerald-600/40 bg-[#FBF9F5]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#052E1C] truncate">
                            {m.displayName}
                          </span>
                          <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                            {m.entityType === 'pharmacy'
                              ? isAr
                                ? 'صيدلية'
                                : 'Pharmacy'
                              : isAr
                                ? 'مزرعة'
                                : 'Farm'}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-[#052E1C]/70">
                          <MapPin className="w-3 h-3 text-emerald-700 shrink-0" />
                          <span className="truncate">
                            {m.localityAddress} · {m.crop}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenFarmerPortal(selectedGov.id)}
              className="mt-5 w-full py-2.5 px-4 rounded-lg border border-emerald-700 text-emerald-800 hover:bg-emerald-50 text-xs font-bold cursor-pointer transition-colors"
            >
              {isAr
                ? `تسجيل مزرعة أو صيدلية في ${selectedGov.nameAr}`
                : `Register Farm or Pharmacy in ${selectedGov.nameEn}`}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
