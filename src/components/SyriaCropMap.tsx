import React, { useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  Sprout,
  Stethoscope,
  MessageSquare,
  Navigation,
  Layers,
  Compass,
  ExternalLink,
  ZoomOut,
  PlusCircle,
  Sparkles,
  Trash2,
  UserCheck,
  Sun,
  Store,
  Factory,
  Truck,
  PackageCheck,
  ShoppingBag,
} from 'lucide-react';
import {
  CropType,
  GovernorateInfo,
  Language,
  MapMarkerRecord,
  ReferencePriceRecord,
  SeasonType,
  TransportPartnerOption,
} from '../types';
import {
  CROP_LABELS,
  SEASON_LABELS,
  SYRIA_GOVERNORATES,
  getGovernorateById,
} from '../data/syriaData';
import {
  SYRIA_AGRICULTURAL_VILLAGES,
  doesVillageMatchFilters,
} from '../data/syriaVillagesData';
import { SyriaLeafletCanvas } from './SyriaLeafletCanvas';
import {
  PeakSeasonOrderInitialContext,
  PeakSeasonOrderModal,
} from './PeakSeasonOrderModal';
import {
  PartnerCategoryMeta,
  UNIFIED_PARTNER_CATEGORIES,
  UnifiedPartnerCategoryId,
  getCoverageScopeLabel,
  getPartnerCategoryMeta,
  normalizeCategoryId,
} from '../data/partnerCategories';
import {
  SCENIC_CATEGORY_LABELS,
  SYRIA_SCENIC_SPOTS,
  ScenicCategory,
  ScenicSpot,
  getGovernorateScenicGradient,
} from '../data/syriaScenicData';

function renderCategoryLucideIcon(
  glyph: PartnerCategoryMeta['glyph'],
  className = 'w-3.5 h-3.5 shrink-0'
) {
  switch (glyph) {
    case 'sprout':
      return <Sprout className={className} />;
    case 'cross':
      return <Stethoscope className={className} />;
    case 'compass':
      return <UserCheck className={className} />;
    case 'sun':
      return <Sun className={className} />;
    case 'store':
      return <Store className={className} />;
    case 'factory':
      return <Factory className={className} />;
    case 'truck':
      return <Truck className={className} />;
    case 'package_check':
      return <PackageCheck className={className} />;
  }
}

const USER_SCENIC_STORAGE_KEY = 'syria_agri_user_scenic_spots_v1';

// In-memory cache for Wikimedia Commons thumbnail URLs keyed by wikiQuery
const WIKIMEDIA_IMAGE_CACHE = new Map<string, string | null>();

async function queryWikimediaBitmap(cleanQuery: string): Promise<{ ok: boolean; url: string | null }> {
  try {
    const endpoint =
      'https://commons.wikimedia.org/w/api.php' +
      '?action=query&generator=search&gsrnamespace=6&gsrlimit=3' +
      '&prop=imageinfo&iiprop=url&iiurlwidth=900&format=json&origin=*' +
      `&gsrsearch=${encodeURIComponent(`${cleanQuery} filetype:bitmap`)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(endpoint, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, url: null };
    }

    const data = await res.json();
    const pagesObj = data?.query?.pages;
    if (!pagesObj || typeof pagesObj !== 'object') {
      return { ok: true, url: null };
    }

    const pages = Object.values(pagesObj) as {
      title?: string;
      imageinfo?: { thumburl?: string; url?: string }[];
    }[];

    const preferred =
      pages.find((p) => {
        const t = (p.title || '').toLowerCase();
        return (
          t.endsWith('.jpg') ||
          t.endsWith('.jpeg') ||
          t.endsWith('.png') ||
          t.endsWith('.webp')
        );
      }) || pages[0];

    const resolvedUrl =
      preferred?.imageinfo?.[0]?.thumburl ||
      preferred?.imageinfo?.[0]?.url ||
      null;
    return { ok: true, url: resolvedUrl };
  } catch {
    return { ok: false, url: null };
  }
}

async function fetchWikimediaScenicImage(
  wikiQuery: string,
  fallbackQuery?: string
): Promise<string | null> {
  const cleanQuery = wikiQuery.trim();
  if (!cleanQuery) return null;
  if (WIKIMEDIA_IMAGE_CACHE.has(cleanQuery)) {
    return WIKIMEDIA_IMAGE_CACHE.get(cleanQuery) ?? null;
  }

  const primary = await queryWikimediaBitmap(cleanQuery);
  if (!primary.ok) {
    return null;
  }
  if (primary.url) {
    WIKIMEDIA_IMAGE_CACHE.set(cleanQuery, primary.url);
    return primary.url;
  }

  const cleanFallback = fallbackQuery?.trim();
  if (cleanFallback && cleanFallback !== cleanQuery) {
    if (WIKIMEDIA_IMAGE_CACHE.has(cleanFallback)) {
      const cachedFallback = WIKIMEDIA_IMAGE_CACHE.get(cleanFallback) ?? null;
      WIKIMEDIA_IMAGE_CACHE.set(cleanQuery, cachedFallback);
      return cachedFallback;
    }
    const secondary = await queryWikimediaBitmap(cleanFallback);
    if (secondary.ok) {
      WIKIMEDIA_IMAGE_CACHE.set(cleanFallback, secondary.url);
      WIKIMEDIA_IMAGE_CACHE.set(cleanQuery, secondary.url);
      return secondary.url;
    }
    return null;
  }

  WIKIMEDIA_IMAGE_CACHE.set(cleanQuery, null);
  return null;
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('File read error'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const maxW = 900;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function loadUserScenicSpots(): ScenicSpot[] {
  try {
    const raw = localStorage.getItem(USER_SCENIC_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScenicSpot[]) : [];
  } catch {
    return [];
  }
}

interface SyriaCropMapProps {
  lang: Language;
  selectedGov: GovernorateInfo;
  onSelectGov: (govId: string) => void;
  markers: MapMarkerRecord[];
  onStartChatWithMarker: (marker: MapMarkerRecord) => void;
  onOpenFarmerPortal: (govId: string) => void;
  referencePrices?: ReferencePriceRecord[];
  shippingRatesCsvUrl?: string;
  exchangeRateSyp?: number;
  canAccessDetailedOrder?: boolean;
  compactSidebar?: boolean;
}

export const SyriaCropMap: React.FC<SyriaCropMapProps> = ({
  lang,
  selectedGov,
  onSelectGov,
  markers,
  onStartChatWithMarker,
  onOpenFarmerPortal,
  referencePrices = [],
  shippingRatesCsvUrl,
  exchangeRateSyp = 145,
  canAccessDetailedOrder = false,
  compactSidebar = false,
}) => {
  const isAr = lang === 'ar';
  const [mapMode, setMapMode] = useState<'crops' | 'scenic'>('crops');
  const [cropFilter, setCropFilter] = useState<CropType | 'all'>('all');
  const [seasonFilter, setSeasonFilter] = useState<SeasonType>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | UnifiedPartnerCategoryId>('all');
  const [selectedMarker, setSelectedMarker] = useState<MapMarkerRecord | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [orderModalContext, setOrderModalContext] =
    useState<PeakSeasonOrderInitialContext | null>(null);

  const transportPartners = useMemo<TransportPartnerOption[]>(
    () =>
      markers
        .filter((m) => m.entityType === 'transport' && m.isActive)
        .map((m) => ({
          id: m.id,
          displayName: m.displayName,
          governorateId: m.governorateId,
          coverageScope: m.coverageScope,
        })),
    [markers]
  );

  const openOrderModal = (context?: PeakSeasonOrderInitialContext) => {
    setOrderModalContext(
      context || {
        governorateId: selectedGov.id,
        crop: cropFilter !== 'all' ? cropFilter : selectedGov.crops[0],
      }
    );
    setOrderModalOpen(true);
  };

  // Scenic Mode State (2-Level Exploration + 4 Categories + User-Shared Spots)
  const [scenicCategoryFilter, setScenicCategoryFilter] = useState<'all' | ScenicCategory>('all');
  const [zoomedGovId, setZoomedGovId] = useState<string | null>(null);
  const [selectedScenicSpot, setSelectedScenicSpot] = useState<ScenicSpot | null>(null);
  const [userScenicSpots, setUserScenicSpots] = useState<ScenicSpot[]>(loadUserScenicSpots);

  // "شارك منظراً من محافظتك" Form State
  const [shareGovId, setShareGovId] = useState<string>(selectedGov.id);
  const [shareCategory, setShareCategory] = useState<ScenicCategory>('scenic_spots');
  const [shareName, setShareName] = useState<string>('');
  const [shareLat, setShareLat] = useState<string>(selectedGov.lat.toFixed(4));
  const [shareLng, setShareLng] = useState<string>(selectedGov.lng.toFixed(4));
  const [shareDesc, setShareDesc] = useState<string>('');
  const [shareImageUrl, setShareImageUrl] = useState<string>('');
  const [shareMsg, setShareMsg] = useState<string>('');

  // Panoramic Image State for Selected Scenic Spot
  const [spotPhotoUrl, setSpotPhotoUrl] = useState<string | null>(null);
  const [spotPhotoLoading, setSpotPhotoLoading] = useState<boolean>(false);
  const [spotPhotoBroken, setSpotPhotoBroken] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    if (!selectedScenicSpot) {
      setSpotPhotoUrl(null);
      setSpotPhotoLoading(false);
      setSpotPhotoBroken(false);
      return;
    }

    setSpotPhotoBroken(false);

    // 1) User-attached image has highest priority
    if (selectedScenicSpot.imageUrl) {
      setSpotPhotoUrl(selectedScenicSpot.imageUrl);
      setSpotPhotoLoading(false);
      return;
    }

    // 2) Fetch from Wikimedia Commons API using wikiQuery + filetype:bitmap with in-memory caching
    const queryStr =
      selectedScenicSpot.wikiQuery || `${selectedScenicSpot.nameEn} Syria`;
    const govFallback = `${getGovernorateById(selectedScenicSpot.governorateId).nameEn} Syria`;
    if (WIKIMEDIA_IMAGE_CACHE.has(queryStr)) {
      setSpotPhotoUrl(WIKIMEDIA_IMAGE_CACHE.get(queryStr) ?? null);
      setSpotPhotoLoading(false);
      return;
    }

    setSpotPhotoUrl(null);
    setSpotPhotoLoading(true);
    void fetchWikimediaScenicImage(queryStr, govFallback).then((url) => {
      if (cancelled) return;
      setSpotPhotoUrl(url);
      setSpotPhotoLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [selectedScenicSpot]);

  useEffect(() => {
    try {
      localStorage.setItem(USER_SCENIC_STORAGE_KEY, JSON.stringify(userScenicSpots));
    } catch {
      // Ignore storage errors
    }
  }, [userScenicSpots]);

  useEffect(() => {
    setShareGovId(selectedGov.id);
    setShareLat(selectedGov.lat.toFixed(4));
    setShareLng(selectedGov.lng.toFixed(4));
  }, [selectedGov.id, selectedGov.lat, selectedGov.lng]);

  const cropList: (CropType | 'all')[] = ['all', 'citrus', 'olives', 'wheat', 'cotton', 'vegetables'];
  const seasonList: SeasonType[] = ['all', 'spring', 'summer', 'autumn', 'winter'];

  const matchingGovIds = useMemo(() => {
    const ids = new Set<string>();
    SYRIA_AGRICULTURAL_VILLAGES.forEach((village) => {
      if (doesVillageMatchFilters(village, cropFilter, seasonFilter)) {
        ids.add(village.governorateId);
      }
    });
    return ids;
  }, [cropFilter, seasonFilter]);

  useEffect(() => {
    if (mapMode !== 'crops') return;
    if (matchingGovIds.size === 0 || matchingGovIds.has(selectedGov.id)) return;
    const firstMatch = SYRIA_GOVERNORATES.find((g) => matchingGovIds.has(g.id));
    if (firstMatch) {
      onSelectGov(firstMatch.id);
    }
  }, [mapMode, matchingGovIds, selectedGov.id, onSelectGov]);

  const baseFilteredMarkers = useMemo(() => {
    return markers.filter((m) => {
      if (!m.isActive) return false;
      const cropMatch =
        cropFilter === 'all' || m.crop.toLowerCase() === cropFilter;
      const seasonMatch = seasonFilter === 'all' || m.season === 'all' || m.season === seasonFilter;
      return cropMatch && seasonMatch;
    });
  }, [markers, cropFilter, seasonFilter]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<UnifiedPartnerCategoryId, number>();
    UNIFIED_PARTNER_CATEGORIES.forEach((c) => counts.set(c.id, 0));
    baseFilteredMarkers.forEach((m) => {
      const id = normalizeCategoryId(m.entityType);
      counts.set(id, (counts.get(id) || 0) + 1);
    });
    return counts;
  }, [baseFilteredMarkers]);

  const filteredMarkers = useMemo(() => {
    if (categoryFilter === 'all') return baseFilteredMarkers;
    return baseFilteredMarkers.filter(
      (m) => normalizeCategoryId(m.entityType) === categoryFilter
    );
  }, [baseFilteredMarkers, categoryFilter]);

  const govMarkers = useMemo(
    () => filteredMarkers.filter((m) => m.governorateId === selectedGov.id),
    [filteredMarkers, selectedGov.id]
  );

  const allScenicSpots = useMemo(() => {
    const normalizedUser = userScenicSpots.map((s) => ({
      ...s,
      category: s.category || ('scenic_spots' as ScenicCategory),
      wikiQuery: s.wikiQuery || `${s.nameEn} Syria`,
    }));
    return [...SYRIA_SCENIC_SPOTS, ...normalizedUser];
  }, [userScenicSpots]);

  const filteredScenicSpots = useMemo(() => {
    if (scenicCategoryFilter === 'all') return allScenicSpots;
    return allScenicSpots.filter((s) => s.category === scenicCategoryFilter);
  }, [allScenicSpots, scenicCategoryFilter]);

  const govScenicSpots = useMemo(
    () => filteredScenicSpots.filter((s) => s.governorateId === selectedGov.id),
    [filteredScenicSpots, selectedGov.id]
  );



  const handleSelectScenicGov = (govId: string) => {
    onSelectGov(govId);
    setZoomedGovId(govId);
    const firstSpot =
      filteredScenicSpots.find((s) => s.governorateId === govId) ||
      allScenicSpots.find((s) => s.governorateId === govId) ||
      null;
    setSelectedScenicSpot(firstSpot);
  };

  const handleShareSpotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = shareName.trim();
    if (!trimmedName) {
      setShareMsg(isAr ? 'يرجى إدخال اسم الموقع أو المنظر.' : 'Please enter a spot name.');
      return;
    }
    const targetGov = getGovernorateById(shareGovId);
    const parsedLat = Number(shareLat);
    const parsedLng = Number(shareLng);
    const lat =
      Number.isFinite(parsedLat) && parsedLat >= 32.0 && parsedLat <= 37.5
        ? parsedLat
        : targetGov.lat;
    const lng =
      Number.isFinite(parsedLng) && parsedLng >= 35.4 && parsedLng <= 42.6
        ? parsedLng
        : targetGov.lng;

    const mainCropAr = targetGov.crops.map((c) => CROP_LABELS[c].ar).join(' و');
    const mainCropEn = targetGov.crops.map((c) => CROP_LABELS[c].en).join(' & ');
    const poeticText = shareDesc.trim();
    const catMeta = SCENIC_CATEGORY_LABELS[shareCategory];

    const newSpot: ScenicSpot = {
      id: `user_scenic_${Date.now()}`,
      governorateId: targetGov.id,
      category: shareCategory,
      nameAr: trimmedName,
      nameEn: trimmedName,
      categoryAr: catMeta.ar,
      categoryEn: catMeta.en,
      lat: Number(lat.toFixed(4)),
      lng: Number(lng.toFixed(4)),
      poeticDescAr:
        poeticText ||
        `إطلالة ساحرة من قلب ${targetGov.nameAr} حيث يتناغم المناخ مع تلال وبساتين ${mainCropAr}.`,
      poeticDescEn:
        poeticText ||
        `A scenic viewpoint in ${targetGov.nameEn} where local climate nurtures ${mainCropEn} landscapes.`,
      wikiQuery: `${trimmedName} ${targetGov.nameEn} Syria`,
      imageUrl: shareImageUrl.trim() || undefined,
      isUserShared: true,
    };

    setUserScenicSpots((prev) => [newSpot, ...prev]);
    if (scenicCategoryFilter !== 'all' && scenicCategoryFilter !== shareCategory) {
      setScenicCategoryFilter('all');
    }
    onSelectGov(targetGov.id);
    setZoomedGovId(targetGov.id);
    setSelectedScenicSpot(newSpot);
    setShareName('');
    setShareDesc('');
    setShareImageUrl('');
    setShareMsg(
      isAr
        ? `تمت إضافة "${newSpot.nameAr}" إلى خريطة ${targetGov.nameAr} بنجاح.`
        : `Added "${newSpot.nameEn}" to ${targetGov.nameEn} on the map.`
    );
  };

  const handleDeleteUserSpot = (spotId: string) => {
    setUserScenicSpots((prev) => prev.filter((s) => s.id !== spotId));
    if (selectedScenicSpot?.id === spotId) {
      setSelectedScenicSpot(null);
    }
  };

  return (
    <section
      id="map-section"
      className={
        compactSidebar
          ? 'bg-white border border-[#052E1C]/12 rounded-2xl p-4 sm:p-5 shadow-xs'
          : 'py-10 lg:py-14 bg-[#FBF9F5]'
      }
    >
      <div
        className={
          compactSidebar
            ? 'space-y-4'
            : 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8'
        }
      >
        {/* Section Heading & Mode Switcher */}
        <div
          className={
            compactSidebar
              ? 'flex flex-col gap-3'
              : 'flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-6'
          }
        >
          <div>
            <p className="text-xs font-bold text-emerald-700 mb-1">
              {isAr
                ? 'الخريطة الجغرافية التفاعلية · 14 محافظة سورية'
                : 'Interactive Geographic Atlas · 14 Syrian Governorates'}
            </p>
            <h2
              className={
                compactSidebar
                  ? 'text-lg sm:text-xl font-extrabold text-[#052E1C] text-balance'
                  : 'text-2xl sm:text-3xl font-extrabold text-[#052E1C] text-balance'
              }
            >
              {mapMode === 'crops'
                ? isAr
                  ? 'خريطة المحاصيل الموسمية والمواقع المعتمدة'
                  : 'Syria Seasonal Crops & Approved Field Locations'
                : isAr
                  ? 'خريطة سوريا الجمالية · مواقع خلابة وسياحية'
                  : 'Scenic Syria · Natural Wonders & Tourism Landmarks'}
            </h2>
            {mapMode === 'scenic' && (
              <p className="mt-1.5 text-xs sm:text-sm text-teal-800 font-medium italic">
                {isAr
                  ? 'من غابات الساحل ومصاطب الجبال إلى واحات الفرات وبادية تدمر.. اكتشف جمال سوريا حيث يعانق المناخ الأرض والمحصول.'
                  : 'From coastal pine forests and terraced peaks to Euphrates oases and Palmyra’s sands.. discover Syria where climate embraces earth and harvest.'}
              </p>
            )}
          </div>

          {/* Right Controls: Top Mode Switcher + Mode-Specific Filters */}
          <div
            className={
              compactSidebar
                ? 'flex flex-col items-stretch gap-2.5'
                : 'flex flex-col items-start lg:items-end gap-3'
            }
          >
            {/* Two Clear Mode Toggle Buttons */}
            <div className="flex items-center gap-1.5 p-1 bg-[#F3EFE6] rounded-xl border border-[#052E1C]/15 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setMapMode('crops');
                  setZoomedGovId(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  mapMode === 'crops'
                    ? 'gloss-emerald text-white shadow-sm'
                    : 'text-[#052E1C]/80 hover:text-[#052E1C]'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] border border-white/80 inline-block" />
                <span>{isAr ? 'المحاصيل والمناخ' : 'Crops & Climate'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMapMode('scenic');
                  setSelectedMarker(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  mapMode === 'scenic'
                    ? 'bg-gradient-to-r from-teal-700 to-amber-600 text-white shadow-sm'
                    : 'text-[#052E1C]/80 hover:text-[#052E1C]'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-tr from-teal-400 to-amber-300 border border-white/80 inline-block" />
                <span>{isAr ? 'مواقع خلابة وسياحية' : 'Scenic & Tourism'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  openOrderModal({
                    governorateId: selectedGov.id,
                    crop: cropFilter !== 'all' ? cropFilter : selectedGov.crops[0],
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-[#052E1C] hover:bg-[#0B3B24] text-amber-300 border border-emerald-400/35 text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'مواسم الذروة وطلب الكميات' : 'Peak Seasons & Orders'}</span>
              </button>
            </div>

            {/* Crop & Season Filters (Visible in Crops Mode) */}
            {mapMode === 'crops' ? (
              <div className="flex flex-col flex-wrap items-start gap-2">
                <div className="flex items-center gap-1 p-1 bg-[#F3EFE6] rounded-xl border border-[#052E1C]/10 flex-wrap">
                  {cropList.map((crop) => (
                    <button
                      key={crop}
                      type="button"
                      onClick={() => setCropFilter(crop)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
                      className={`px-2 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
            ) : (
              /* Scenic Mode 4-Category Filter Pills + Level Status & Zoom Out Control */
              <div
                className={
                  compactSidebar
                    ? 'flex flex-col items-start gap-2'
                    : 'flex flex-col items-start lg:items-end gap-2.5'
                }
              >
                <div className="flex items-center gap-1.5 p-1 bg-[#F3EFE6] rounded-xl border border-[#052E1C]/10 flex-wrap">
                  {(
                    ['all', 'rivers', 'valleys', 'waterfalls_springs', 'scenic_spots'] as const
                  ).map((catKey) => {
                    const cat = SCENIC_CATEGORY_LABELS[catKey];
                    const active = scenicCategoryFilter === catKey;
                    const count =
                      catKey === 'all'
                        ? allScenicSpots.length
                        : allScenicSpots.filter((s) => s.category === catKey).length;
                    return (
                      <button
                        key={catKey}
                        type="button"
                        onClick={() => {
                          setScenicCategoryFilter(catKey);
                          setSelectedScenicSpot(null);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-gradient-to-r from-teal-700 to-emerald-700 text-white shadow-xs'
                            : 'text-[#052E1C]/80 hover:bg-white hover:text-[#052E1C]'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full inline-block shrink-0"
                          style={{ backgroundColor: active ? '#FDE68A' : cat.dotColor }}
                        />
                        <span>{isAr ? cat.ar : cat.en}</span>
                        <span className="text-[10px] font-mono-tabular opacity-75">
                          ({count})
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 font-bold text-[11px]">
                    {zoomedGovId
                      ? isAr
                        ? `المستوى 2: استكشاف ${selectedGov.nameAr} (${govScenicSpots.length} مواقع)`
                        : `Level 2: Exploring ${selectedGov.nameEn} (${govScenicSpots.length} sites)`
                      : isAr
                        ? `المستوى 1: اضغط على أي محافظة للتقريب (${filteredScenicSpots.length} معلم مطابق)`
                        : `Level 1: Click any governorate to zoom in (${filteredScenicSpots.length} matching sites)`}
                  </span>
                  {zoomedGovId && (
                    <button
                      type="button"
                      onClick={() => {
                        setZoomedGovId(null);
                        setSelectedScenicSpot(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#052E1C] text-white font-bold flex items-center gap-1.5 cursor-pointer hover:bg-[#052E1C]/90 text-[11px]"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                      <span>{isAr ? 'عودة لخريطة سوريا الكاملة' : 'All Syria View'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Main Single Map + Inspector Split */}
        <div
          className={
            compactSidebar
              ? 'grid grid-cols-1 gap-4 items-stretch'
              : 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch'
          }
        >
          {/* Interactive Syria Leaflet Map Container */}
          <div
            className={`${
              compactSidebar ? 'p-3.5 sm:p-4' : 'lg:col-span-8 p-4 sm:p-5'
            } deep-forest-surface rounded-xl border border-emerald-500/35 shadow-sm relative overflow-hidden flex flex-col justify-between`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-100/85 mb-3">
              {mapMode === 'crops' ? (
                <div className="flex flex-col gap-2 w-full">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-emerald-200 inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#10B981] inline-block" />
                      {isAr ? 'مفتاح الخريطة (8 فئات موحّدة — اضغط للتصفية)' : 'Map Legend (8 Unified Categories — click to filter)'}
                    </span>
                    <div className="flex items-center gap-2">
                      {categoryFilter !== 'all' && (
                        <button
                          type="button"
                          onClick={() => {
                            setCategoryFilter('all');
                            setSelectedMarker(null);
                          }}
                          className="text-[10px] font-bold text-amber-200 hover:text-amber-100 underline cursor-pointer"
                        >
                          {isAr ? 'عرض الكل' : 'Show All'}
                        </button>
                      )}
                      <span className="font-mono-tabular text-emerald-200">
                        {isAr
                          ? `${filteredMarkers.length} موقع معتمد على الخريطة`
                          : `${filteredMarkers.length} approved pins`}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {UNIFIED_PARTNER_CATEGORIES.map((cat) => {
                      const count = categoryCounts.get(cat.id) || 0;
                      const isActive = categoryFilter === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setCategoryFilter((prev) => (prev === cat.id ? 'all' : cat.id));
                            setSelectedMarker(null);
                          }}
                          className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10px] font-bold transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#FBF9F5] text-[#052E1C] border-white shadow-sm'
                              : 'bg-[#042316]/80 text-emerald-50/90 border-white/15 hover:border-white/35'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-full inline-flex items-center justify-center text-white border border-white/80 shrink-0"
                            style={{ backgroundColor: cat.color }}
                          >
                            {renderCategoryLucideIcon(cat.glyph, 'w-2.5 h-2.5')}
                          </span>
                          <span className="whitespace-nowrap">
                            {isAr ? cat.shortAr : cat.shortEn}
                          </span>
                          <span
                            className={`font-mono-tabular px-1 rounded text-[9px] ${
                              isActive ? 'bg-[#052E1C]/10 text-[#052E1C]' : 'bg-white/10 text-emerald-200'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-4 flex-wrap">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-[#14B8A6] border border-[#FDE68A] inline-block" />
                    {isAr ? 'دبوس المحافظة (14)' : 'Governorate Pin (14)'}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-[#F59E0B] border border-white inline-block" />
                    {isAr ? 'موقع خلاب / سياحي' : 'Scenic / Tourism Site'}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-amber-300 border-2 border-teal-400 inline-block" />
                    {isAr ? 'منظر مشارك من المستخدم' : 'User-Shared Spot'}
                  </span>
                </div>
              )}

              {mapMode === 'scenic' && (
                <span className="font-mono-tabular text-emerald-200">
                  {isAr
                    ? zoomedGovId
                      ? `${govScenicSpots.length} نقاط في ${selectedGov.nameAr}`
                      : `${allScenicSpots.length} معلم طبيعي وسياحي`
                    : zoomedGovId
                      ? `${govScenicSpots.length} sites in ${selectedGov.nameEn}`
                      : `${allScenicSpots.length} scenic sites`}
                </span>
              )}
            </div>

            <SyriaLeafletCanvas
              lang={lang}
              mapMode={mapMode}
              selectedGov={selectedGov}
              matchingGovIds={matchingGovIds}
              filteredMarkers={filteredMarkers}
              selectedMarker={selectedMarker}
              cropFilter={cropFilter}
              seasonFilter={seasonFilter}
              onSelectGov={onSelectGov}
              onSelectMarker={setSelectedMarker}
              zoomedGovId={zoomedGovId}
              scenicCategoryFilter={scenicCategoryFilter}
              filteredScenicSpots={filteredScenicSpots}
              govScenicSpots={govScenicSpots}
              userScenicSpots={userScenicSpots}
              selectedScenicSpot={selectedScenicSpot}
              onSelectScenicGov={handleSelectScenicGov}
              onSelectScenicSpot={setSelectedScenicSpot}
              onRequestOrder={openOrderModal}
              compactSidebar={compactSidebar}
            />

            {/* Quick 14-Governorate Selector Strip */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {SYRIA_GOVERNORATES.map((g) => {
                const active =
                  mapMode === 'crops'
                    ? g.id === selectedGov.id
                    : zoomedGovId === g.id || (!zoomedGovId && g.id === selectedGov.id);
                const matched =
                  mapMode === 'scenic' ? true : matchingGovIds.has(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      if (mapMode === 'crops') {
                        onSelectGov(g.id);
                        setSelectedMarker(null);
                      } else {
                        handleSelectScenicGov(g.id);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#FBF9F5] text-[#052E1C]'
                        : matched
                          ? mapMode === 'scenic'
                            ? 'bg-teal-500/25 text-teal-100 hover:bg-teal-500/40'
                            : 'bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/40'
                          : 'bg-white/5 text-white/50 hover:text-white/80'
                    }`}
                  >
                    {isAr ? g.nameAr : g.nameEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Inspector Panel (Crops Mode OR Scenic Mode) */}
          <div
            className={`${
              compactSidebar
                ? 'bg-[#FBF9F5] border border-[#052E1C]/10 rounded-xl p-4'
                : 'lg:col-span-4 bg-white border border-[#052E1C]/10 rounded-2xl p-6'
            } flex flex-col justify-between`}
          >
            {mapMode === 'crops' ? (
              <>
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

                  {/* Seasonal Crop Summary */}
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

                  {/* Selected Crop Pin Detail */}
                  {selectedMarker && (() => {
                    const selMeta = getPartnerCategoryMeta(selectedMarker.entityType);
                    return (
                      <div className="mt-4 p-4 rounded-xl bg-emerald-50/70 border border-emerald-600/25">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold mb-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border ${selMeta.lightBadgeClass}`}
                          >
                            <span
                              className="w-4 h-4 rounded-full inline-flex items-center justify-center text-white shrink-0"
                              style={{ backgroundColor: selMeta.color }}
                            >
                              {renderCategoryLucideIcon(selMeta.glyph, 'w-2.5 h-2.5')}
                            </span>
                            <span>{isAr ? selMeta.labelAr : selMeta.labelEn}</span>
                          </span>
                          <span dir="ltr" className="font-mono-tabular text-[#052E1C]/60">
                            {selectedMarker.lat.toFixed(4)}, {selectedMarker.lng.toFixed(4)}
                          </span>
                        </div>
                        <h4 className="text-base font-extrabold text-[#052E1C]">
                          {selectedMarker.displayName}
                        </h4>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {selectedMarker.coverageScope && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#052E1C]/15 text-[10px] font-bold text-[#052E1C]">
                              <Compass className="w-3 h-3 text-emerald-700 shrink-0" />
                              <span>
                                {isAr ? 'التغطية: ' : 'Coverage: '}
                                {getCoverageScopeLabel(selectedMarker.coverageScope, isAr)}
                              </span>
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#052E1C]/75 mt-1.5">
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
                    );
                  })()}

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
                          ? 'لا توجد علامات معتمدة بعد في هذه المحافظة وفق الفلتر الحالي. عند تسجيل مزارع أو صيدلية زراعية أو تاجر واعتمادهم من المشرفة العليا، يظهر موقعهم هنا تلقائياً.'
                          : 'No approved pins in this governorate for the current filter yet. Newly approved farms, pharmacies, and merchants appear here automatically.'}
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-56 overflow-y-auto pe-1">
                        {govMarkers.map((m) => {
                          const meta = getPartnerCategoryMeta(m.entityType);
                          return (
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
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap shrink-0 ${meta.lightBadgeClass}`}
                                >
                                  <span
                                    className="w-3.5 h-3.5 rounded-full inline-flex items-center justify-center text-white shrink-0"
                                    style={{ backgroundColor: meta.color }}
                                  >
                                    {renderCategoryLucideIcon(meta.glyph, 'w-2 h-2')}
                                  </span>
                                  <span>{isAr ? meta.shortAr : meta.shortEn}</span>
                                </span>
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 text-xs text-[#052E1C]/70">
                                <span className="inline-flex items-center gap-1 truncate min-w-0">
                                  <MapPin className="w-3 h-3 text-emerald-700 shrink-0" />
                                  <span className="truncate">
                                    {m.localityAddress} · {m.crop}
                                  </span>
                                </span>
                                {m.coverageScope && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-[#052E1C]/12 text-[10px] font-semibold text-[#052E1C]/80 shrink-0">
                                    <Compass className="w-2.5 h-2.5 text-emerald-700 shrink-0" />
                                    {getCoverageScopeLabel(m.coverageScope, isAr, true)}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-5 space-y-2">
                  <button
                    type="button"
                    onClick={() =>
                      openOrderModal({
                        governorateId: selectedGov.id,
                        crop:
                          cropFilter !== 'all'
                            ? cropFilter
                            : (selectedGov.seasonalPeak[seasonFilter] || selectedGov.crops)[0],
                      })
                    }
                    className="w-full py-2.5 px-4 rounded-lg bg-[#052E1C] hover:bg-[#0B3B24] text-amber-300 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isAr
                        ? `اطلب كمية من ${selectedGov.nameAr}`
                        : `Order Quantity from ${selectedGov.nameEn}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenFarmerPortal(selectedGov.id)}
                    className="w-full py-2.5 px-4 rounded-lg border border-emerald-700 text-emerald-800 hover:bg-emerald-50 text-xs font-bold cursor-pointer transition-colors"
                  >
                    {isAr
                      ? `تسجيل شريك جديد في ${selectedGov.nameAr}`
                      : `Register a Partner in ${selectedGov.nameEn}`}
                  </button>
                </div>
              </>
            ) : (
              /* SCENIC & TOURISM INSPECTOR PANEL */
              <>
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-teal-700 font-semibold mb-1">
                    <span className="flex items-center gap-1">
                      <Compass className="w-3.5 h-3.5" />
                      {isAr ? selectedGov.regionAr : selectedGov.regionEn}
                    </span>
                    <span className="font-mono-tabular text-[#052E1C]/60">
                      {selectedGov.lat.toFixed(2)}°N · {selectedGov.lng.toFixed(2)}°E
                    </span>
                  </div>

                  <h3 className="text-2xl font-extrabold text-[#052E1C]">
                    {isAr
                      ? `معالم ${selectedGov.nameAr}`
                      : `${selectedGov.nameEn} Landmarks`}
                  </h3>

                  <p className="mt-1.5 text-xs text-[#052E1C]/70 leading-relaxed">
                    {isAr
                      ? `المحاصيل المميزة: ${selectedGov.crops.map((c) => CROP_LABELS[c].ar).join(' · ')}`
                      : `Signature crops: ${selectedGov.crops.map((c) => CROP_LABELS[c].en).join(' · ')}`}
                  </p>

                  {/* Selected Scenic Spot Elegant Card (rounded-2xl with Panoramic Photo) */}
                  {selectedScenicSpot ? (
                    <div className="mt-4 rounded-2xl bg-gradient-to-br from-teal-50 via-[#FBF9F5] to-amber-50/70 border border-teal-600/25 shadow-xs overflow-hidden">
                      {/* Panoramic Image / Loading / Governorate Nature Gradient Fallback */}
                      <div className="relative w-full aspect-video rounded-t-2xl overflow-hidden">
                        {spotPhotoUrl && !spotPhotoBroken ? (
                          <img
                            src={spotPhotoUrl}
                            alt={
                              isAr
                                ? selectedScenicSpot.nameAr
                                : selectedScenicSpot.nameEn
                            }
                            referrerPolicy="no-referrer"
                            onError={() => setSpotPhotoBroken(true)}
                            className="w-full h-full aspect-video object-cover rounded-t-2xl"
                          />
                        ) : (
                          <div
                            className={`w-full h-full aspect-video rounded-t-2xl bg-gradient-to-br ${getGovernorateScenicGradient(
                              selectedScenicSpot.governorateId
                            )} flex flex-col items-center justify-center p-4 text-center text-white relative`}
                          >
                            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(253,230,138,0.22),transparent_60%)]" />
                            <Sparkles className="w-5 h-5 text-amber-300 mb-1.5 relative z-10" />
                            <div className="text-base sm:text-lg font-extrabold tracking-tight relative z-10">
                              {isAr
                                ? selectedScenicSpot.nameAr
                                : selectedScenicSpot.nameEn}
                            </div>
                            <div className="text-[11px] text-teal-100/90 font-semibold mt-0.5 relative z-10">
                              {spotPhotoLoading
                                ? isAr
                                  ? 'جاري جلب الصورة البانورامية...'
                                  : 'Loading panoramic photo...'
                                : `${
                                    isAr ? selectedGov.nameAr : selectedGov.nameEn
                                  } · ${
                                    isAr
                                      ? selectedScenicSpot.categoryAr
                                      : selectedScenicSpot.categoryEn
                                  }`}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-teal-800">
                          <span className="flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>
                              {isAr
                                ? selectedScenicSpot.categoryAr
                                : selectedScenicSpot.categoryEn}
                            </span>
                          </span>
                          <span className="font-mono-tabular text-[#052E1C]/65">
                            {selectedScenicSpot.lat.toFixed(4)},{' '}
                            {selectedScenicSpot.lng.toFixed(4)}
                          </span>
                        </div>

                        <h4 className="text-lg font-extrabold text-[#052E1C]">
                          {isAr
                            ? selectedScenicSpot.nameAr
                            : selectedScenicSpot.nameEn}
                        </h4>

                        <p className="text-xs sm:text-[13px] text-[#052E1C]/85 leading-relaxed">
                          {isAr
                            ? selectedScenicSpot.poeticDescAr
                            : selectedScenicSpot.poeticDescEn}
                        </p>

                        <div className="pt-1 flex items-center gap-2">
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${selectedScenicSpot.lat},${selectedScenicSpot.lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-teal-700 to-emerald-700 hover:opacity-95 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-opacity"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isAr ? 'فتح في خرائط Google' : 'Open in Google Maps'}
                            </span>
                          </a>
                          {selectedScenicSpot.isUserShared && (
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteUserSpot(selectedScenicSpot.id)
                              }
                              title={
                                isAr ? 'حذف الموقع المضاف' : 'Remove shared spot'
                              }
                              className="p-2 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 p-4 rounded-2xl bg-teal-50/50 border border-teal-200 text-xs text-teal-900 leading-relaxed">
                      {isAr
                        ? 'اضغط على أي محافظة على الخريطة للتقريب، ثم اختر أي نقطة فرعية فيروزية أو ذهبية لعرض بطاقتها الشاعرية وفتح إحداثياتها في خرائط Google.'
                        : 'Click any governorate on the map to zoom in, then choose any turquoise or gold pin to view its poetic profile and Google Maps link.'}
                    </div>
                  )}

                  {/* Governorate Scenic Sub-Points List */}
                  <div className="mt-5 pt-4 border-t border-[#052E1C]/10">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-xs font-bold text-[#052E1C]">
                        {isAr
                          ? `نقاط ${selectedGov.nameAr} الخلابة والسياحية`
                          : `Scenic Sites in ${selectedGov.nameEn}`}
                      </span>
                      <span className="text-xs font-mono-tabular text-teal-700 font-bold">
                        {govScenicSpots.length}
                      </span>
                    </div>

                    <div className="space-y-2 max-h-56 overflow-y-auto pe-1">
                      {govScenicSpots.map((spot) => {
                        const isActive = selectedScenicSpot?.id === spot.id;
                        return (
                          <button
                            key={spot.id}
                            type="button"
                            onClick={() => {
                              setZoomedGovId(spot.governorateId);
                              setSelectedScenicSpot(spot);
                            }}
                            className={`w-full text-start p-3 rounded-xl border transition-colors cursor-pointer ${
                              isActive
                                ? 'border-teal-600 bg-teal-50/70'
                                : 'border-[#052E1C]/10 hover:border-teal-500/50 bg-[#FBF9F5]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-[#052E1C] truncate">
                                {isAr ? spot.nameAr : spot.nameEn}
                              </span>
                              <span
                                className={`text-[10px] font-bold whitespace-nowrap ${
                                  spot.isUserShared ? 'text-amber-700' : 'text-teal-700'
                                }`}
                              >
                                {isAr ? spot.categoryAr : spot.categoryEn}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#052E1C]/65">
                              <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                              <span>
                                {spot.lat.toFixed(4)}°N, {spot.lng.toFixed(4)}°E
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {!zoomedGovId && (
                  <button
                    type="button"
                    onClick={() => handleSelectScenicGov(selectedGov.id)}
                    className="mt-5 w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-teal-700 to-emerald-700 text-white text-xs font-bold cursor-pointer hover:opacity-95 transition-opacity"
                  >
                    {isAr
                      ? `تقريب الخريطة إلى ${selectedGov.nameAr}`
                      : `Zoom to ${selectedGov.nameEn}`}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* "شارك منظراً من محافظتك" Form (Visible in Scenic & Tourism Mode) */}
        {mapMode === 'scenic' && (
          <form
            onSubmit={handleShareSpotSubmit}
            className={`${
              compactSidebar
                ? 'mt-4 bg-[#FBF9F5] border border-teal-600/20 rounded-xl p-4'
                : 'mt-6 bg-white border border-teal-600/20 rounded-2xl p-5 sm:p-6 shadow-xs'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-teal-600 to-amber-500 text-white flex items-center justify-center shrink-0">
                  <PlusCircle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#052E1C]">
                    {isAr ? 'شارك منظراً من محافظتك' : 'Share a Scenic Spot from Your Governorate'}
                  </h3>
                  <p className="text-[11px] text-[#052E1C]/65">
                    {isAr
                      ? 'أدخل اسم الموقع واختر المحافظة أو الإحداثيات ليُضاف كدبوس إضافي على الخريطة في الوضع الجمالي'
                      : 'Enter the spot name and choose a governorate or coordinates to pin it on the scenic map'}
                  </p>
                </div>
              </div>
              {userScenicSpots.length > 0 && (
                <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg">
                  {isAr
                    ? `${userScenicSpots.length} مواقع مضافة من المستخدمين`
                    : `${userScenicSpots.length} user-shared spots`}
                </span>
              )}
            </div>

            <div
              className={
                compactSidebar
                  ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end'
                  : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end'
              }
            >
              <div className={compactSidebar ? 'sm:col-span-2' : 'lg:col-span-3'}>
                <label
                  htmlFor="scenic-share-name"
                  className="block text-xs font-bold text-[#052E1C] mb-1"
                >
                  {isAr ? 'اسم الموقع / المنظر' : 'Spot Name'}
                </label>
                <input
                  id="scenic-share-name"
                  type="text"
                  required
                  value={shareName}
                  onChange={(e) => setShareName(e.target.value)}
                  placeholder={isAr ? 'مثال: شلالات السن أو قمة النبي متى' : 'e.g. Nabi Matta Peak'}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-xs sm:text-sm font-semibold text-[#052E1C]"
                />
              </div>

              <div className={compactSidebar ? '' : 'lg:col-span-2'}>
                <label
                  htmlFor="scenic-share-gov"
                  className="block text-xs font-bold text-[#052E1C] mb-1"
                >
                  {isAr ? 'المحافظة' : 'Governorate'}
                </label>
                <select
                  id="scenic-share-gov"
                  value={shareGovId}
                  onChange={(e) => {
                    const g = getGovernorateById(e.target.value);
                    setShareGovId(g.id);
                    setShareLat(g.lat.toFixed(4));
                    setShareLng(g.lng.toFixed(4));
                  }}
                  className="w-full h-10 px-2.5 rounded-lg border border-[#052E1C]/20 bg-white text-xs sm:text-sm font-bold text-[#052E1C]"
                >
                  {SYRIA_GOVERNORATES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {isAr ? g.nameAr : g.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className={compactSidebar ? '' : 'lg:col-span-2'}>
                <label
                  htmlFor="scenic-share-lat"
                  className="block text-xs font-bold text-[#052E1C] mb-1"
                >
                  {isAr ? 'خط العرض (Lat)' : 'Latitude'}
                </label>
                <input
                  id="scenic-share-lat"
                  type="number"
                  step="0.0001"
                  value={shareLat}
                  onChange={(e) => setShareLat(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-[#052E1C]/20 bg-white text-xs font-mono-tabular text-[#052E1C]"
                />
              </div>

              <div className={compactSidebar ? '' : 'lg:col-span-2'}>
                <label
                  htmlFor="scenic-share-lng"
                  className="block text-xs font-bold text-[#052E1C] mb-1"
                >
                  {isAr ? 'خط الطول (Lng)' : 'Longitude'}
                </label>
                <input
                  id="scenic-share-lng"
                  type="number"
                  step="0.0001"
                  value={shareLng}
                  onChange={(e) => setShareLng(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-[#052E1C]/20 bg-white text-xs font-mono-tabular text-[#052E1C]"
                />
              </div>

              <div className={compactSidebar ? 'sm:col-span-2' : 'lg:col-span-3'}>
                <button
                  type="submit"
                  className="w-full h-10 px-4 rounded-lg bg-gradient-to-r from-teal-700 to-amber-600 hover:opacity-95 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span>{isAr ? 'إضافة الدبوس للخريطة' : 'Add Pin to Map'}</span>
                </button>
              </div>
            </div>

            <div
              className={
                compactSidebar
                  ? 'mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end'
                  : 'mt-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end'
              }
            >
              <div className={compactSidebar ? '' : 'lg:col-span-2'}>
                <label
                  htmlFor="scenic-share-cat"
                  className="block text-xs font-bold text-[#052E1C] mb-1"
                >
                  {isAr ? 'الفئة' : 'Category'}
                </label>
                <select
                  id="scenic-share-cat"
                  value={shareCategory}
                  onChange={(e) => setShareCategory(e.target.value as ScenicCategory)}
                  className="w-full h-10 px-2.5 rounded-lg border border-[#052E1C]/20 bg-white text-xs font-bold text-[#052E1C]"
                >
                  {(['rivers', 'valleys', 'waterfalls_springs', 'scenic_spots'] as const).map(
                    (cKey) => (
                      <option key={cKey} value={cKey}>
                        {isAr ? SCENIC_CATEGORY_LABELS[cKey].ar : SCENIC_CATEGORY_LABELS[cKey].en}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className={compactSidebar ? 'sm:col-span-2' : 'lg:col-span-4'}>
                <label
                  htmlFor="scenic-share-desc"
                  className="block text-xs font-bold text-[#052E1C] mb-1"
                >
                  {isAr ? 'وصف شاعري موجز (اختياري)' : 'Brief Poetic Note (Optional)'}
                </label>
                <input
                  id="scenic-share-desc"
                  type="text"
                  value={shareDesc}
                  onChange={(e) => setShareDesc(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: إطلالة جبلية تعانق نسائم البحر وبساتين الزيتون...'
                      : 'e.g. A misty ridge overlooking coastal olive groves...'
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-xs sm:text-sm text-[#052E1C]"
                />
              </div>

              <div className={compactSidebar ? '' : 'lg:col-span-4'}>
                <label
                  htmlFor="scenic-share-img-url"
                  className="block text-xs font-bold text-[#052E1C] mb-1"
                >
                  {isAr ? 'رابط صورة أو إرفاق ملف (اختياري)' : 'Image URL or File (Optional)'}
                </label>
                <input
                  id="scenic-share-img-url"
                  type="url"
                  value={shareImageUrl.startsWith('data:') ? '' : shareImageUrl}
                  onChange={(e) => setShareImageUrl(e.target.value)}
                  placeholder={
                    shareImageUrl.startsWith('data:')
                      ? isAr
                        ? 'تم إرفاق صورة من جهازك ✓'
                        : 'Local photo attached ✓'
                      : 'https://...'
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-xs font-mono-tabular text-[#052E1C]"
                />
              </div>

              <div className={`${compactSidebar ? '' : 'lg:col-span-2'} flex items-center gap-2`}>
                <label className="w-full h-10 px-3 rounded-lg border border-teal-600/35 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap">
                  <span>{isAr ? 'إرفاق صورة' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void compressImageToDataUrl(file)
                        .then((dataUrl) => setShareImageUrl(dataUrl))
                        .catch(() =>
                          setShareMsg(
                            isAr ? 'تعذر قراءة ملف الصورة.' : 'Could not load image file.'
                          )
                        );
                    }}
                  />
                </label>
              </div>
            </div>

            {shareMsg && (
              <p className="mt-2.5 text-xs font-bold text-teal-800">{shareMsg}</p>
            )}
          </form>
        )}
      </div>

      <PeakSeasonOrderModal
        lang={lang}
        isOpen={orderModalOpen}
        initialContext={orderModalContext}
        referencePrices={referencePrices}
        shippingRatesCsvUrl={shippingRatesCsvUrl}
        exchangeRateSyp={exchangeRateSyp}
        transportPartners={transportPartners}
        canAccessDetailedOrder={canAccessDetailedOrder}
        onClose={() => setOrderModalOpen(false)}
      />
    </section>
  );
};
