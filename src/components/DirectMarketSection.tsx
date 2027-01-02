import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Award,
  BadgeCheck,
  Banknote,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Factory,
  FileSpreadsheet,
  ImagePlus,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquare,
  Package,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  Scale,
  Share2,
  Sprout,
  Square,
  Star,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
  Truck,
  Volume2,
  X,
} from 'lucide-react';
import {
  ApprovedRoleRecord,
  DealTicketStatus,
  Language,
  MarketListingRecord,
  MarketOfferStatus,
  PublicDealActivityRecord,
  ReferencePriceRecord,
  SponsoredBannerRecord,
  TransportPartnerOption,
} from '../types';
import {
  LiveDealActivityTicker,
  PublicMarketActivityChart,
} from './PublicDealActivityWidgets';
import { FeaturedPartnerBanner } from './FeaturedPartnerBanner';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import {
  EXCHANGE_CROPS,
  STAPLE_EXCHANGE_CROPS,
  formatSypPrice,
  getExchangeCropMeta,
  getSuggestedRegions,
} from '../data/marketCrops';
import { sanitizeText } from '../firebase';
import {
  MarketPriceHistoryRow,
  createMarketListing,
  deleteMarketListing,
  extractSupabaseError,
  fetchMarketPricesHistory,
  isSupabaseConfigured,
  updateMarketListing,
} from '../supabaseClient';
import { buildWhatsAppUrl, compressMarketImage } from '../utils/imageCompress';
import { useArabicTts } from '../utils/arabicTts';
import {
  MARKET_FEMALE_VOICES,
  useGeminiAudioBriefing,
} from '../utils/geminiAudioBriefing';
import { playActionConfirmTone } from '../utils/audioAlert';
import {
  CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG,
  DEFAULT_SORTING_WAXING_SYP_PER_KG,
} from '../utils/orderPricing';
import {
  PeakSeasonOrderInitialContext,
  PeakSeasonOrderModal,
} from './PeakSeasonOrderModal';
import {
  MarketGuidePriceSummary,
  MarketHeroCarousel,
} from './MarketHeroCarousel';
import { PredictiveReportModal } from './PredictiveReportModal';
import { MarketPriceTrendChart } from './MarketPriceTrendChart';
import { MarketPriceUpdateModal } from './MarketPriceUpdateModal';
import {
  SheetMarketPriceRow,
  cropsRoughlyMatch,
  normalizeGoogleSheetsCsvUrl,
  parseMarketPricesCsv,
} from '../utils/marketPricesCsv';
import {
  ALL_SEASONAL_CROP_GROUPS,
  MarketPriceHistoryEntry,
  OTHER_OFFICIAL_GROUP_DEF,
  PriceTrendRange,
  SEASONAL_CROP_GROUPS,
  SeasonalCropGroupId,
  appendLocalPriceHistory,
  buildMarketPriceTrendSeries,
  buildMergedMarketPrices,
  isGroupInHarvestSeason,
  loadLocalPriceHistory,
  matchSeasonalGroup,
  normalizeMarketGovId,
} from '../utils/marketSeasonalConfig';

type ExchangeTabId = 'prices' | 'offers' | 'merchants';

interface DirectMarketSectionProps {
  lang: Language;
  user: User | null;
  isSuperAdmin: boolean;
  isAdminMode?: boolean;
  approvedRole?: ApprovedRoleRecord | null;
  listings: MarketListingRecord[];
  dealActivity?: PublicDealActivityRecord[];
  sponsoredBanners?: SponsoredBannerRecord[];
  selectedGovId?: string;
  referencePrices?: ReferencePriceRecord[];
  localPriceHistory?: MarketPriceHistoryEntry[];
  onSaveManualMarketPrice?: (entry: MarketPriceHistoryEntry, replaceEntryId?: string) => void;
  marketPricesCsvUrl?: string;
  shippingRatesCsvUrl?: string;
  exchangeRateSyp?: number;
  transportPartners?: TransportPartnerOption[];
  adminWhatsappPhone?: string;
  onRequireSignIn: () => void;
  onStartMarketChat: (listing: MarketListingRecord) => void;
  onListingsChanged?: () => void;
  embedded?: boolean;
}

const PLATFORM_SHARE_URL = 'https://sy-agri-climate-platform.pages.dev';

function getQualityBadgeClass(label: string): string {
  const normalized = label.toLowerCase();
  if (
    label.includes('نخب أول') ||
    label.includes('سقاية نظيفة') ||
    label.includes('ممتاز') ||
    label.includes('أكسترا') ||
    normalized.includes('grade 1') ||
    normalized.includes('premium') ||
    normalized.includes('extra')
  ) {
    return 'bg-emerald-50 border-emerald-300 text-emerald-800';
  }
  if (
    label.includes('توضيب') ||
    label.includes('ربطات') ||
    label.includes('سوق الهال') ||
    label.includes('تصدير') ||
    label.includes('معتمد') ||
    label.includes('صوامع') ||
    normalized.includes('bundle') ||
    normalized.includes('export')
  ) {
    return 'bg-sky-50 border-sky-300 text-sky-800';
  }
  if (
    label.includes('فرز ثان') ||
    label.includes('فرزة ثانية') ||
    label.includes('ثانية') ||
    label.includes('استهلاك محلي') ||
    label.includes('تصنيع') ||
    label.includes('علف') ||
    normalized.includes('grade 2')
  ) {
    return 'bg-amber-50 border-amber-300 text-amber-800';
  }
  return 'bg-stone-50 border-stone-300 text-[#052E1C]/80';
}

function getSeasonStatusBadgeMeta(
  groupId: SeasonalCropGroupId,
  govId: string,
  inSeason: boolean,
  isAr: boolean
): { label: string; className: string; isPeak: boolean } {
  if (!inSeason) {
    return {
      label: isAr ? 'خارج الموسم' : 'Off-Season',
      className: 'bg-stone-100 border-stone-300 text-stone-700',
      isPeak: false,
    };
  }
  const month = new Date().getMonth() + 1;
  const isRifDimashqWinterPeak =
    groupId === 'vegetables' &&
    govId === 'rif_dimashq' &&
    [11, 12, 1, 2, 3].includes(month);

  if (
    groupId === 'citrus' ||
    groupId === 'olives' ||
    isRifDimashqWinterPeak ||
    groupId === 'vegetables' ||
    groupId === 'potatoes' ||
    groupId === 'fruits'
  ) {
    return {
      label: isAr ? 'ذروة الإنتاج' : 'Peak Production',
      className: 'bg-emerald-100 border-emerald-400 text-emerald-900',
      isPeak: true,
    };
  }

  return {
    label: isAr ? 'في الموسم' : 'In Season',
    className: 'bg-emerald-50 border-emerald-300 text-emerald-800',
    isPeak: false,
  };
}

function parseQuantityToTons(label: string): number {
  const numeric = Number((label || '').replace(/[^\d.]/g, ''));
  if (!Number.isFinite(numeric) || numeric <= 0) return 1;
  const lower = label.toLowerCase();
  if (lower.includes('كغ') || lower.includes('كيلو') || lower.includes('kg')) {
    return Math.max(0.01, Math.min(100000, Number((numeric / 1000).toFixed(3))));
  }
  return Math.max(0.1, Math.min(100000, numeric));
}

function getSafeImageSrc(dataUrl?: string): string | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(dataUrl)) {
    return dataUrl;
  }
  return null;
}

function getEffectiveOfferStatus(item: MarketListingRecord): MarketOfferStatus {
  if (
    item.offerStatus === 'available' ||
    item.offerStatus === 'negotiating' ||
    item.offerStatus === 'closed'
  ) {
    return item.offerStatus;
  }
  if (item.dealStatus === 'closed') return 'closed';
  if (item.dealStatus === 'in_progress') return 'negotiating';
  return 'available';
}

function computeWeightedFarmerStats(
  offers: MarketListingRecord[],
  guidePriceSypKg: number | null
): {
  weightedAvg: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  includedCount: number;
  excludedOutlierCount: number;
  totalTons: number;
} {
  const availableValid = offers.filter((o) => {
    if (o.listingType !== 'supply_harvest' || !o.isApproved) return false;
    if (getEffectiveOfferStatus(o) !== 'available') return false;
    const price = Number(o.pricePerKgSyp);
    const qty = Number(o.quantityTons);
    return Number.isFinite(price) && price > 0 && Number.isFinite(qty) && qty > 0;
  });

  let excludedOutlierCount = 0;
  const filtered = availableValid.filter((o) => {
    if (
      guidePriceSypKg &&
      guidePriceSypKg > 0 &&
      Number(o.pricePerKgSyp) > guidePriceSypKg * 3
    ) {
      excludedOutlierCount += 1;
      return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    return {
      weightedAvg: null,
      minPrice: null,
      maxPrice: null,
      includedCount: 0,
      excludedOutlierCount,
      totalTons: 0,
    };
  }

  let weightedSum = 0;
  let totalTons = 0;
  const prices: number[] = [];
  for (const o of filtered) {
    const p = Number(o.pricePerKgSyp) || 0;
    const q = Number(o.quantityTons) || 0;
    weightedSum += p * q;
    totalTons += q;
    prices.push(p);
  }

  return {
    weightedAvg: totalTons > 0 ? Math.round(weightedSum / totalTons) : null,
    minPrice: Math.round(Math.min(...prices)),
    maxPrice: Math.round(Math.max(...prices)),
    includedCount: filtered.length,
    excludedOutlierCount,
    totalTons: Number(totalTons.toFixed(2)),
  };
}

export const DirectMarketSection: React.FC<DirectMarketSectionProps> = ({
  lang,
  user,
  isSuperAdmin,
  isAdminMode,
  approvedRole = null,
  listings,
  dealActivity = [],
  sponsoredBanners = [],
  selectedGovId = 'damascus',
  referencePrices = [],
  localPriceHistory: sharedLocalPriceHistory,
  onSaveManualMarketPrice,
  marketPricesCsvUrl = '',
  shippingRatesCsvUrl = '',
  exchangeRateSyp = 145,
  transportPartners = [],
  adminWhatsappPhone = '',
  onRequireSignIn,
  onStartMarketChat,
  onListingsChanged,
  embedded = false,
}) => {
  const isAr = lang === 'ar';
  const effectiveAdminMode = Boolean(isAdminMode ?? isSuperAdmin);
  const isApprovedMerchant = approvedRole?.role === 'merchant';
  const canPostMerchantDemand = effectiveAdminMode || isApprovedMerchant;
  const tts = useArabicTts();
  const marketBriefing = useGeminiAudioBriefing();
  const marketFemaleVoice = MARKET_FEMALE_VOICES[lang];

  // Map live status updates by dealCode so cards stay synchronized with Admin Deal Tickets
  const dealStatusByCode = useMemo(() => {
    const map = new Map<string, DealTicketStatus>();
    dealActivity.forEach((item) => {
      if (item.dealCode) {
        map.set(item.dealCode, item.status);
      }
    });
    return map;
  }, [dealActivity]);

  // Exact 3 internal portal tabs requested
  const [activeTab, setActiveTab] = useState<ExchangeTabId>('prices');
  const [govFilter, setGovFilter] = useState<string>('all');
  const [cropFilter, setCropFilter] = useState<string>('all');
  const [showForm, setShowForm] = useState(false);
  const [orderModalCtx, setOrderModalCtx] = useState<PeakSeasonOrderInitialContext | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);

  // Market Daily Price Board: Chart, Seasonal Accordions & Protected Admin Modal
  const [fallbackLocalPriceHistory, setFallbackLocalPriceHistory] = useState<MarketPriceHistoryEntry[]>(() =>
    loadLocalPriceHistory()
  );
  const [supabasePriceHistory, setSupabasePriceHistory] = useState<MarketPriceHistoryEntry[]>([]);
  const [supabaseLoaded, setSupabaseLoaded] = useState(false);
  const [priceSaveBanner, setPriceSaveBanner] = useState<string>('');
  const localPriceHistory = sharedLocalPriceHistory ?? fallbackLocalPriceHistory;
  // When Supabase is configured and loaded, treat market_prices_history as the authoritative source
  // so price_min / price_max are always read from Supabase instead of stale localStorage entries.
  const effectivePriceHistory = useMemo(
    () =>
      isSupabaseConfigured && (supabaseLoaded || supabasePriceHistory.length > 0)
        ? supabasePriceHistory
        : localPriceHistory,
    [supabaseLoaded, supabasePriceHistory, localPriceHistory]
  );
  const [trendGroupId, setTrendGroupId] = useState<SeasonalCropGroupId>('citrus');
  const [trendRange, setTrendRange] = useState<PriceTrendRange>('monthly_2026');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    citrus: true, // Only Citrus opens automatically by default
  });
  const [priceModalOpen, setPriceModalOpen] = useState(false);

  const mapSupabasePriceRowToEntry = (row: MarketPriceHistoryRow): MarketPriceHistoryEntry | null => {
    const price = Math.round(Number(row.price_syp));
    if (!Number.isFinite(price) || price <= 0) return null;
    const rawMin =
      row.price_min !== undefined && row.price_min !== null && Number(row.price_min) > 0
        ? Math.round(Number(row.price_min))
        : null;
    const rawMax =
      row.price_max !== undefined && row.price_max !== null && Number(row.price_max) > 0
        ? Math.round(Number(row.price_max))
        : null;
    const priceMin =
      rawMin !== null && rawMax !== null ? Math.min(rawMin, rawMax) : rawMin ?? price;
    const priceMax =
      rawMin !== null && rawMax !== null ? Math.max(rawMin, rawMax) : rawMax ?? price;
    const govId = normalizeMarketGovId(row.governorate || '');
    if (!govId) return null;
    const cropLabel = (row.crop_category || '').trim();
    if (!cropLabel) return null;
    const safeDate =
      typeof row.recorded_date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(row.recorded_date)
        ? row.recorded_date.slice(0, 10)
        : new Date().toISOString().slice(0, 10);
    const createdMs = row.created_at ? Date.parse(row.created_at) : 0;
    return {
      id: `sb-${row.id !== undefined && row.id !== null ? String(row.id) : `${govId}-${safeDate}-${price}`}`,
      governorateId: govId,
      cropId: cropLabel,
      cropLabelAr: cropLabel,
      priceMin,
      priceMax,
      priceAvg: price,
      regionName: (row.crop_variety || '').trim() || undefined,
      qualityNotes: (row.grading_tier || '').trim() || undefined,
      updatedDate: safeDate,
      updatedAtMs: Number.isFinite(createdMs) && createdMs > 0 ? createdMs : Date.parse(safeDate) || 1,
      source: 'admin',
    };
  };

  React.useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    fetchMarketPricesHistory(300)
      .then((rows) => {
        if (cancelled) return;
        const mapped = rows
          .map(mapSupabasePriceRowToEntry)
          .filter((item): item is MarketPriceHistoryEntry => item !== null);
        setSupabasePriceHistory(mapped);
        setSupabaseLoaded(true);
      })
      .catch(() => {
        // Keep local & Firestore fallback seamlessly if Supabase read fails
        setSupabaseLoaded(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleSeasonalGroup = (groupId: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const speakMarketText = (speechKey: string, text: string) => {
    if (
      (marketBriefing.isPlaying || marketBriefing.isLoading) &&
      marketBriefing.activeKey === speechKey
    ) {
      marketBriefing.stopBriefing();
      return;
    }
    void marketBriefing.playBriefing(text, speechKey, lang, marketFemaleVoice);
  };

  // Live Google Sheets CSV sync state
  const normalizedCsvUrl = useMemo(
    () => normalizeGoogleSheetsCsvUrl(marketPricesCsvUrl),
    [marketPricesCsvUrl]
  );
  const [sheetRows, setSheetRows] = useState<SheetMarketPriceRow[]>([]);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [sheetError, setSheetError] = useState('');
  const [sheetLastSynced, setSheetLastSynced] = useState<string>('');
  const [sheetRefreshTick, setSheetRefreshTick] = useState(0);

  React.useEffect(() => {
    if (!normalizedCsvUrl) {
      setSheetRows([]);
      setSheetError('');
      setSheetLastSynced('');
      setSheetLoading(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const loadCsv = async () => {
      setSheetLoading(true);
      setSheetError('');
      try {
        const cacheBustUrl = normalizedCsvUrl.includes('?')
          ? `${normalizedCsvUrl}&_t=${Date.now()}`
          : `${normalizedCsvUrl}?_t=${Date.now()}`;
        const res = await fetch(cacheBustUrl, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`HTTP_${res.status}`);
        }
        const text = await res.text();
        if (text.trim().toLowerCase().startsWith('<!doctype html') || text.trim().toLowerCase().startsWith('<html')) {
          throw new Error('NOT_CSV');
        }
        const parsed = parseMarketPricesCsv(text);
        if (!cancelled) {
          setSheetRows(parsed);
          const now = new Date();
          setSheetLastSynced(
            `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
          );
          if (parsed.length === 0) {
            setSheetError(
              isAr
                ? 'تم جلب الملف بنجاح لكن لا توجد صفوف أسعار مطابقة بعد.'
                : 'CSV fetched, but no price rows were found.'
            );
          }
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'AbortError') return;
        setSheetRows([]);
        setSheetError(
          msg === 'NOT_CSV'
            ? isAr
              ? 'الرابط لا يُرجع ملف CSV مباشرة. في Google Sheets اختر: ملف ← مشاركة ← النشر على الويب ← صيغة CSV ثم انسخ الرابط.'
              : 'The URL returned HTML instead of CSV. Please publish the Google Sheet as CSV.'
            : isAr
              ? 'تعذّر جلب جدول الأسعار من Google Sheets حالياً. تأكد من تفعيل (النشر على الويب بصيغة CSV) وصحة الاتصال.'
              : 'Could not fetch live CSV from Google Sheets. Ensure the sheet is published as CSV.'
        );
      } finally {
        if (!cancelled) setSheetLoading(false);
      }
    };

    void loadCsv();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [normalizedCsvUrl, sheetRefreshTick, isAr]);

  // Unified single source of truth merging Google Sheets + Firestore referencePrices + Supabase market_prices_history + local updates
  const mergedMarketPrices = useMemo(
    () =>
      buildMergedMarketPrices({
        sheetRows,
        referencePrices,
        localHistory: effectivePriceHistory,
      }),
    [sheetRows, referencePrices, effectivePriceHistory]
  );

  const liveBriefingText = useMemo(() => {
    const activeCount = dealActivity.filter((d) => d.status === 'active').length;
    const negCount = dealActivity.filter((d) => d.status === 'in_progress').length;
    const closedCount = dealActivity.filter((d) => d.status === 'closed').length;

    const citrusEntry = mergedMarketPrices.find((p) => p.groupId === 'citrus' && p.priceAvg > 0);
    const citrusRef = referencePrices.find((p) => {
      const c = p.crop.toLowerCase();
      return c === 'citrus' || p.crop.includes('حمضيات') || p.crop.includes('أبو صرة');
    });
    const citrusPrice =
      citrusEntry?.priceAvg ||
      (citrusRef && citrusRef.officialPriceSypKg > 0
        ? citrusRef.officialPriceSypKg
        : CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG);

    // Highlighted daily price from unified mergedMarketPrices (preferring the most recently updated entry)
    const mostRecentEntry = [...mergedMarketPrices]
      .filter((p) => p.priceAvg > 0)
      .sort((a, b) => {
        const dateCmp = (b.updatedDate || '').localeCompare(a.updatedDate || '');
        if (dateCmp !== 0) return dateCmp;
        return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
      })[0];
    const featuredEntry =
      mostRecentEntry ||
      mergedMarketPrices.find((p) => p.groupId !== 'citrus' && p.priceAvg > 0) ||
      citrusEntry;
    const featuredPricePart =
      featuredEntry && featuredEntry.priceAvg > 0
        ? `وفي أبرز أسعار نشرة اليوم، سجل ${featuredEntry.cropLabelAr} في محافظة ${featuredEntry.governorateNameAr} سعراً مرجعياً قدره ${featuredEntry.priceAvg} ليرة سورية جديدة للكيلوغرام.`
        : '';

    const latestDeal = dealActivity[0];
    const latestDealPart = latestDeal
      ? `وأحدث تحديث في السوق هو ${
          latestDeal.dealType === 'crop_demand'
            ? 'طلب شراء محصول'
            : latestDeal.dealType === 'solar_request'
              ? 'طلب منظومة طاقة شمسية'
              : 'عرض بيع محصول'
        } في محافظة ${getGovernorateById(latestDeal.governorateId).nameAr}.`
      : '';

    const dealsPart =
      dealActivity.length > 0
        ? `في نبض الصفقات الحي، يوجد الآن ${activeCount} صفقات متاحة، و${negCount} صفقات قيد التفاوض، و${closedCount} صفقات مغلقة بنجاح. ${latestDealPart}`
        : 'في نبض الصفقات الحي، تتوفر الآن فرص توريد مباشر من مراكز الفرز في البصة والبهلولية إلى دمشق وكافة المحافظات السورية.';

    const fxPart =
      exchangeRateSyp > 0
        ? `سعر الصرف المرجعي المعتمد هو ${exchangeRateSyp} ليرة سورية جديدة لكل دولار أمريكي.`
        : '';

    if (!isAr) {
      const featuredPriceEn =
        featuredEntry && featuredEntry.priceAvg > 0
          ? `In today's benchmark board, ${featuredEntry.cropLabelEn} in ${featuredEntry.governorateNameEn} stands at ${featuredEntry.priceAvg} new Syrian pounds per kilogram.`
          : '';
      const latestDealEn = latestDeal
        ? `The latest market update is a ${
            latestDeal.dealType === 'crop_demand'
              ? 'wholesale buy request'
              : latestDeal.dealType === 'solar_request'
                ? 'solar system request'
                : 'direct crop supply offer'
          } in ${getGovernorateById(latestDeal.governorateId).nameEn}.`
        : '';
      const dealsPartEn =
        dealActivity.length > 0
          ? `In the live deal pulse, there are currently ${activeCount} active deals, ${negCount} in negotiation, and ${closedCount} successfully closed. ${latestDealEn}`
          : 'Direct wholesale supply opportunities are available now from Latakia sorting centers in Al-Bassa and Al-Bahluliyah to Damascus and all governorates.';
      const fxPartEn =
        exchangeRateSyp > 0
          ? `The reference exchange rate is ${exchangeRateSyp} new Syrian pounds per US dollar.`
          : '';

      return `Welcome to the live Elso economic and agricultural market briefing. Leading today's peak season index, Abu Surra extra oranges from Latakia countryside are priced at ${citrusPrice} new Syrian pounds per kilogram, including ${DEFAULT_SORTING_WAXING_SYP_PER_KG} pounds per kilogram for sorting and waxing. ${dealsPartEn} ${featuredPriceEn} ${fxPartEn} Wishing you successful trading.`
        .replace(/[#—–·•|*_~`<>]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    return `أهلاً بكم في النشرة الاقتصادية والزراعية المباشرة لمنصة إلسو. في مؤشر الذروة الحالي، يتصدر برتقال أبو صرة أكسترا في ريف اللاذقية، منطقة البصة والبهلولية، بسعر استرشادي يبلغ ${citrusPrice} ليرة سورية جديدة للكيلوغرام، شاملاً خدمة الفرز والتشميع البالغة ${DEFAULT_SORTING_WAXING_SYP_PER_KG} ليرات للكيلوغرام. ${dealsPart} ${featuredPricePart} ${fxPart} نتمنى لكم تداولاً موفقاً.`
      .replace(/[#—–·•|*_~`<>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }, [dealActivity, mergedMarketPrices, referencePrices, exchangeRateSyp, isAr]);

  const enrichedSheetRows = useMemo(() => {
    const approvedSupply = listings.filter(
      (l) => l.isApproved && l.listingType === 'supply_harvest'
    );
    const normalizedFilterGov = govFilter === 'all' ? 'all' : normalizeMarketGovId(govFilter);
    return mergedMarketPrices
      .filter((row) => normalizedFilterGov === 'all' || row.governorateId === normalizedFilterGov)
      .map((row) => {
        const matchingFarmers = approvedSupply.filter((l) => {
          const govOk =
            !row.governorateId || normalizeMarketGovId(l.governorateId) === row.governorateId;
          const cropOk =
            cropsRoughlyMatch(l.crop, row.cropRaw) ||
            cropsRoughlyMatch(l.crop, row.cropLabelAr);
          const hasPrice = typeof l.pricePerKgSyp === 'number' && l.pricePerKgSyp > 0;
          return govOk && cropOk && hasPrice;
        });
        const prices = matchingFarmers.map((l) => l.pricePerKgSyp || 0);
        const farmerAvg =
          prices.length > 0
            ? Math.round(prices.reduce((sum, p) => sum + p, 0) / prices.length)
            : null;
        const farmerMin = prices.length > 0 ? Math.round(Math.min(...prices)) : null;
        const farmerMax = prices.length > 0 ? Math.round(Math.max(...prices)) : null;
        return {
          ...row,
          farmerAvg,
          farmerMin,
          farmerMax,
          farmerCount: matchingFarmers.length,
        };
      });
  }, [mergedMarketPrices, listings, govFilter]);

  // Submission form state
  const [listingType, setListingType] = useState<'supply_harvest' | 'factory_demand'>('supply_harvest');
  const [sellerName, setSellerName] = useState('');
  const [governorateId, setGovernorateId] = useState('latakia');
  const [regionName, setRegionName] = useState('');
  const [crop, setCrop] = useState('tomatoes_greenhouse');
  const [customCropName, setCustomCropName] = useState('');
  const [qualityGrade, setQualityGrade] = useState<'grade_1' | 'grade_2'>('grade_1');
  const [quantityLabel, setQuantityLabel] = useState('');
  const DELIVERY_OPTIONS = [
    {
      ar: 'تسليم أرض المزرعة / البراد',
      en: 'Farm-gate / Cold Storage Pickup',
    },
    {
      ar: 'التوصيل متاح ضمن المحافظة',
      en: 'Delivery Available Within Governorate',
    },
    {
      ar: 'الشحن متاح لجميع المحافظات عبر شركات النقل',
      en: 'Nationwide Shipping via Freight Carriers',
    },
  ];
  const PAYMENT_OPTIONS = [
    {
      ar: 'نقداً عند المعاينة والاستلام',
      en: 'Cash on Inspection & Delivery',
    },
    {
      ar: 'دفع إلكتروني (سيريتل كاش / MTN / شام كاش)',
      en: 'E-Payment (Syriatel Cash / MTN / Sham Cash)',
    },
    {
      ar: 'حوالة داخلية (القدموس / الهرم / الفؤاد)',
      en: 'Local Transfer (Al-Qadmous / Al-Haram / Al-Fouad)',
    },
  ];
  const [pricePerKgSyp, setPricePerKgSyp] = useState('');
  const [deliveryOption, setDeliveryOption] = useState(DELIVERY_OPTIONS[0].ar);
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_OPTIONS[0].ar);
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [harvestWindow, setHarvestWindow] = useState('');
  const [notesAr, setNotesAr] = useState('');
  const suggestedRegions = useMemo(() => getSuggestedRegions(governorateId), [governorateId]);

  const filterCropOptions = useMemo(() => {
    const map = new Map<string, { id: string; ar: string; en: string }>();
    EXCHANGE_CROPS.filter((c) => c.id !== 'other').forEach((c) => {
      map.set(c.id, { id: c.id, ar: c.ar, en: c.en });
    });
    listings.forEach((l) => {
      if (l.crop && !map.has(l.crop)) {
        const meta = getExchangeCropMeta(l.crop);
        map.set(l.crop, { id: l.crop, ar: meta.ar, en: meta.en });
      }
    });
    return Array.from(map.values());
  }, [listings]);

  // Auto-compression state (< 200 KB JPEG)
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [imageSizeKb, setImageSizeKb] = useState<number | null>(null);
  const [compressingImage, setCompressingImage] = useState(false);
  const [imageError, setImageError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Edit / Delete Listing state (Supabase market_listings)
  const [editingListing, setEditingListing] = useState<MarketListingRecord | null>(null);
  const [editPriceSyp, setEditPriceSyp] = useState('');
  const [editQtyTons, setEditQtyTons] = useState('');
  const [editGovId, setEditGovId] = useState('damascus');
  const [editOfferStatus, setEditOfferStatus] = useState<MarketOfferStatus>('available');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const [deletingListing, setDeletingListing] = useState<MarketListingRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [manageFeedback, setManageFeedback] = useState('');

  const farmerOffers = useMemo(() => {
    return listings
      .filter((l) => l.listingType === 'supply_harvest')
      .filter((l) => govFilter === 'all' || l.governorateId === govFilter)
      .filter((l) => cropFilter === 'all' || l.crop === cropFilter)
      .sort((a, b) => (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0));
  }, [listings, govFilter, cropFilter]);

  const merchantRequests = useMemo(() => {
    return listings
      .filter((l) => l.listingType === 'factory_demand')
      .filter((l) => govFilter === 'all' || l.governorateId === govFilter)
      .filter((l) => cropFilter === 'all' || l.crop === cropFilter)
      .sort((a, b) => (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0));
  }, [listings, govFilter, cropFilter]);

  const totalOffersCount = useMemo(
    () => listings.filter((l) => l.listingType === 'supply_harvest').length,
    [listings]
  );
  const totalMerchantsCount = useMemo(
    () => listings.filter((l) => l.listingType === 'factory_demand').length,
    [listings]
  );

  // Hybrid Daily Reference Price Board rows
  const priceBoardRows = useMemo(() => {
    const approvedSupply = listings.filter(
      (l) => l.isApproved && l.listingType === 'supply_harvest'
    );

    const cropIdSet = new Set<string>(STAPLE_EXCHANGE_CROPS.map((c) => c.id));
    referencePrices.forEach((rp) => {
      if (govFilter === 'all' || rp.governorateId === govFilter) {
        cropIdSet.add(rp.crop);
      }
    });
    approvedSupply.forEach((item) => {
      if (
        (govFilter === 'all' || item.governorateId === govFilter) &&
        typeof item.pricePerKgSyp === 'number' &&
        item.pricePerKgSyp > 0
      ) {
        cropIdSet.add(item.crop);
      }
    });

    return Array.from(cropIdSet).map((cropId) => {
      const meta = getExchangeCropMeta(cropId);

      const matchingOfficial = referencePrices.filter(
        (rp) =>
          rp.crop === cropId &&
          (govFilter === 'all' || rp.governorateId === govFilter) &&
          rp.officialPriceSypKg > 0
      );
      const officialAvg =
        matchingOfficial.length > 0
          ? Math.round(
              matchingOfficial.reduce((sum, r) => sum + r.officialPriceSypKg, 0) /
                matchingOfficial.length
            )
          : null;

      const officialDates = matchingOfficial
        .map((r) => {
          if (r.priceDate && /^\d{4}-\d{2}-\d{2}$/.test(r.priceDate)) return r.priceDate;
          const raw = r.updatedAt;
          if (raw && typeof raw === 'object' && 'toDate' in raw && typeof (raw as { toDate: () => Date }).toDate === 'function') {
            return (raw as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
          }
          return null;
        })
        .filter((d): d is string => Boolean(d))
        .sort();
      const officialUpdatedDate =
        officialDates.length > 0 ? officialDates[officialDates.length - 1] : null;

      const matchingFarmers = approvedSupply.filter(
        (l) =>
          l.crop === cropId &&
          (govFilter === 'all' || l.governorateId === govFilter)
      );
      const weighted = computeWeightedFarmerStats(matchingFarmers, officialAvg);
      const farmerAvg = weighted.weightedAvg;
      const farmerMin = weighted.minPrice;
      const farmerMax = weighted.maxPrice;

      const diffPct =
        officialAvg && farmerAvg
          ? Math.round(((farmerAvg - officialAvg) / officialAvg) * 100)
          : null;

      const regionsSet = new Set<string>();
      matchingOfficial.forEach((r) => {
        if (r.regionName && r.regionName.trim()) regionsSet.add(r.regionName.trim());
      });
      matchingFarmers.forEach((l) => {
        if (l.regionName && l.regionName.trim()) regionsSet.add(l.regionName.trim());
      });
      const regions = Array.from(regionsSet);

      return {
        cropId,
        meta,
        officialAvg,
        officialUpdatedDate,
        farmerAvg,
        farmerMin,
        farmerMax,
        farmerCount: weighted.includedCount,
        excludedOutlierCount: weighted.excludedOutlierCount,
        totalTons: weighted.totalTons,
        diffPct,
        regions,
      };
    });
  }, [listings, referencePrices, govFilter]);

  // Seasonal collapsible price board rows fed strictly by the unified mergedMarketPrices array
  const seasonalGroupsData = useMemo(() => {
    const approvedSupply = listings.filter(
      (l) => l.isApproved && l.listingType === 'supply_harvest'
    );

    const now = new Date();
    const normalizedFilterGov = govFilter === 'all' ? 'all' : normalizeMarketGovId(govFilter);

    // Show "other_official" whenever any merged record falls outside the 9 named seasonal groups
    const hasOtherOfficialRecords = mergedMarketPrices.some(
      (mp) => mp.groupId === 'other_official' && mp.priceAvg > 0
    );

    const groupsToRender = hasOtherOfficialRecords
      ? ALL_SEASONAL_CROP_GROUPS
      : SEASONAL_CROP_GROUPS;

    return groupsToRender.map((group) => {
      const inSeason = isGroupInHarvestSeason(group, now);
      const groupMergedRows = mergedMarketPrices.filter(
        (mp) => mp.groupId === group.id && mp.priceAvg > 0
      );

      // Union default producing governorates with EVERY governorate present in mergedMarketPrices for this crop group
      const groupGovIdSet = new Set<string>(group.producingGovIds);
      groupMergedRows.forEach((mp) => {
        if (mp.governorateId) groupGovIdSet.add(mp.governorateId);
      });

      const allGroupGovIds = Array.from(groupGovIdSet);
      const targetGovIds =
        normalizedFilterGov === 'all'
          ? allGroupGovIds
          : allGroupGovIds.includes(normalizedFilterGov)
            ? [normalizedFilterGov]
            : [];

      const rows = targetGovIds.map((gId) => {
        const govMeta = getGovernorateById(gId);

        // Pick winning unified entry for (group, governorate): manual overrides ALWAYS beat Google Sheets
        const candidates = groupMergedRows.filter((mp) => mp.governorateId === gId);
        const sortedCandidates = [...candidates].sort((a, b) => {
          if (a.isManualOverride !== b.isManualOverride) {
            return a.isManualOverride ? -1 : 1;
          }
          const dateCmp = (b.updatedDate || '').localeCompare(a.updatedDate || '');
          if (dateCmp !== 0) return dateCmp;
          return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
        });
        const bestEntry = sortedCandidates[0] || null;

        let officialAvg: number | null = bestEntry ? bestEntry.priceAvg : null;
        let officialMin: number | null = bestEntry ? bestEntry.priceMin : null;
        let officialMax: number | null = bestEntry ? bestEntry.priceMax : null;
        let updatedDate: string | null = bestEntry?.updatedDate || null;
        let notes = bestEntry
          ? bestEntry.regionOrVariety.trim() || bestEntry.cropLabelAr
          : '';
        let qualityNotes = bestEntry?.qualityNotes || '';
        const isManualOverride = Boolean(bestEntry?.isManualOverride);

        // Field-verified citrus default only for Latakia/Tartus when no live record saved yet
        if (officialAvg === null && group.id === 'citrus' && (gId === 'latakia' || gId === 'tartus')) {
          officialAvg = CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG;
          notes = gId === 'latakia'
            ? isAr ? 'البصة / البهلولية · أبو صرة أكسترا' : 'Al-Bassa / Al-Bahluliyah'
            : isAr ? 'طرطوس / سهل عكار · حمضيات ساحلية' : 'Tartus / Akkar Plain';
        }

        // Live available farmer offers — quantity-weighted average excluding outliers > 3x guide price
        const matchingFarmers = approvedSupply.filter((l) => {
          if (normalizeMarketGovId(l.governorateId) !== gId) return false;
          const lGroup =
            matchSeasonalGroup(l.crop) ||
            matchSeasonalGroup(getExchangeCropMeta(l.crop).ar) ||
            OTHER_OFFICIAL_GROUP_DEF;
          return lGroup.id === group.id;
        });
        const weighted = computeWeightedFarmerStats(matchingFarmers, officialAvg);
        const farmerAvg = weighted.weightedAvg;

        const diffPct =
          officialAvg && farmerAvg
            ? Math.round(((farmerAvg - officialAvg) / officialAvg) * 100)
            : null;

        return {
          govId: gId,
          govNameAr: govMeta.nameAr,
          govNameEn: govMeta.nameEn,
          officialAvg,
          officialMin,
          officialMax,
          updatedDate,
          notes,
          qualityNotes,
          isManualOverride,
          farmerAvg,
          farmerCount: weighted.includedCount,
          excludedOutlierCount: weighted.excludedOutlierCount,
          farmerTotalTons: weighted.totalTons,
          diffPct,
        };
      });

      const pricedRows = rows.filter((r) => r.officialAvg !== null);
      const groupAvg =
        pricedRows.length > 0
          ? Math.round(
              pricedRows.reduce((s, r) => s + (r.officialAvg || 0), 0) /
                pricedRows.length
            )
          : null;
      const latestDate =
        rows
          .map((r) => r.updatedDate)
          .filter((d): d is string => Boolean(d))
          .sort()
          .pop() || null;

      return {
        group,
        inSeason,
        rows,
        groupAvg,
        latestDate,
        totalOffers: rows.reduce((s, r) => s + r.farmerCount, 0),
      };
    });
  }, [listings, mergedMarketPrices, govFilter, isAr]);

  // Automatic guide price summary fed directly into the top MarketHeroCarousel & audio briefings
  const guidePriceSummary: MarketGuidePriceSummary = useMemo(() => {
    const citrusGroup = seasonalGroupsData.find((g) => g.group.id === 'citrus');
    const selectedGroupData =
      seasonalGroupsData.find((g) => g.group.id === trendGroupId) || citrusGroup;

    // Prefer selected gov row if filtered, otherwise Latakia citrus row, otherwise first priced row
    const candidateRow =
      (govFilter !== 'all'
        ? selectedGroupData?.rows.find((r) => r.govId === govFilter && r.officialAvg !== null)
        : undefined) ||
      citrusGroup?.rows.find((r) => r.govId === 'latakia' && r.officialAvg !== null) ||
      selectedGroupData?.rows.find((r) => r.officialAvg !== null);

    if (candidateRow && candidateRow.officialAvg !== null) {
      const grp = selectedGroupData && selectedGroupData.rows.includes(candidateRow)
        ? selectedGroupData.group
        : citrusGroup?.group || SEASONAL_CROP_GROUPS[0];
      return {
        pricePerKg: candidateRow.officialAvg,
        cropLabelAr: grp.id === 'citrus' ? 'برتقال أبو صرة أكسترا' : grp.titleAr.split('(')[0].trim(),
        cropLabelEn: grp.id === 'citrus' ? 'Abu Surra Extra Oranges' : grp.titleEn.split('(')[0].trim(),
        govLabelAr: candidateRow.govNameAr,
        govLabelEn: candidateRow.govNameEn,
        updatedDate: candidateRow.updatedDate,
      };
    }

    return {
      pricePerKg: CITRUS_DEFAULT_GUIDE_PRICE_SYP_KG,
      cropLabelAr: 'برتقال أبو صرة أكسترا',
      cropLabelEn: 'Abu Surra Extra Oranges',
      govLabelAr: 'اللاذقية',
      govLabelEn: 'Latakia',
      updatedDate: null,
    };
  }, [seasonalGroupsData, trendGroupId, govFilter]);

  const activeTrendData = useMemo(() => {
    const groupData = seasonalGroupsData.find((g) => g.group.id === trendGroupId);
    const anchorRow =
      (govFilter !== 'all'
        ? groupData?.rows.find((r) => r.govId === govFilter && r.officialAvg !== null)
        : undefined) || groupData?.rows.find((r) => r.officialAvg !== null);
    return buildMarketPriceTrendSeries({
      groupId: trendGroupId,
      govFilter,
      range: trendRange,
      isAr,
      referencePrices,
      sheetRows,
      localHistory: effectivePriceHistory,
      anchorPriceOverride: anchorRow?.officialAvg ?? null,
    });
  }, [
    seasonalGroupsData,
    trendGroupId,
    govFilter,
    trendRange,
    isAr,
    referencePrices,
    sheetRows,
    effectivePriceHistory,
  ]);

  const selectedGovLabel =
    govFilter === 'all'
      ? isAr ? 'اللاذقية والمحافظات' : 'Governorates'
      : isAr
        ? getGovernorateById(govFilter).nameAr
        : getGovernorateById(govFilter).nameEn;

  const handleOpenForm = (type: 'supply_harvest' | 'factory_demand') => {
    if (!user) {
      onRequireSignIn();
      return;
    }
    if (type === 'factory_demand' && !canPostMerchantDemand) {
      setSubmitError(
        isAr
          ? 'نشر طلبات الشراء بالجملة متاح للتجار المعتمدين من إدارة المنصة فقط.'
          : 'Posting wholesale buy requests requires an approved merchant account.'
      );
      return;
    }
    setListingType(type);
    setSubmitMsg('');
    setSubmitError('');
    setShowForm(true);
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError('');
    setCompressingImage(true);
    try {
      const compressed = await compressMarketImage(file);
      setImageDataUrl(compressed.dataUrl);
      setImageSizeKb(compressed.sizeKb);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'UNSUPPORTED_TYPE') {
        setImageError(
          isAr ? 'يرجى اختيار ملف صورة صالح (JPG / PNG / WebP).' : 'Please select a valid image file.'
        );
      } else if (code === 'FILE_TOO_LARGE') {
        setImageError(
          isAr ? 'حجم الصورة الأصلي كبير جداً (الحد الأقصى 15 ميغابايت).' : 'Original image exceeds 15 MB.'
        );
      } else {
        setImageError(
          isAr
            ? 'تعذّر ضغط الصورة دون 200 كيلوبايت. يرجى تجربة صورة أصغر.'
            : 'Could not compress image under 200 KB. Please try another photo.'
        );
      }
      setImageDataUrl('');
      setImageSizeKb(null);
    } finally {
      setCompressingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireSignIn();
      return;
    }
    setSubmitError('');
    setSubmitMsg('');

    const isDemandSubmit = listingType === 'factory_demand';
    const priceNum = Number(pricePerKgSyp);
    if (!isDemandSubmit && (!Number.isFinite(priceNum) || priceNum <= 0)) {
      setSubmitError(
        isAr ? 'يرجى إدخال سعر صحيح للكيلوغرام (ل.س/كغ).' : 'Please enter a valid price per kg (SYP).'
      );
      return;
    }
    if (isDemandSubmit && (!Number.isFinite(priceNum) || priceNum <= 0) && !paymentMethod.trim()) {
      setSubmitError(
        isAr
          ? 'يرجى إدخال السعر المقترح أو شروط الدفع المطلوبة.'
          : 'Please enter a proposed price or payment terms.'
      );
      return;
    }

    const cleanPhone = whatsappPhone.trim();
    if (cleanPhone.replace(/\D/g, '').length < 8) {
      setSubmitError(
        isAr ? 'يرجى إدخال رقم واتساب صحيح للتواصل.' : 'Please enter a valid WhatsApp phone number.'
      );
      return;
    }

    if (isDemandSubmit && !canPostMerchantDemand) {
      setSubmitError(
        isAr
          ? 'نشر طلبات الشراء بالجملة متاح للتجار المعتمدين فقط.'
          : 'Posting buy requests requires an approved merchant account.'
      );
      return;
    }

    const finalCrop =
      crop === 'other' ? sanitizeText(customCropName, 60) : sanitizeText(crop, 60);
    if (finalCrop.length < 2) {
      setSubmitError(
        isAr
          ? 'يرجى كتابة اسم المحصول يدوياً (حرفان على الأقل).'
          : 'Please enter a crop name (at least 2 characters).'
      );
      return;
    }
    const cleanRegion = sanitizeText(regionName, 80);

    setSubmitting(true);
    // Strict moderation: ALL non-admin offers and merchant requests save as 'pending'
    const shouldAutoApprove = isSuperAdmin;
    const qtyText = sanitizeText(quantityLabel || '1 طن', 80);
    const derivedTons = parseQuantityToTons(qtyText);
    const hasNumericPrice = Number.isFinite(priceNum) && priceNum > 0;
    const cleanPayment = sanitizeText(paymentMethod, 120);
    const cleanDelivery = sanitizeText(deliveryOption, 120);
    const formattedPriceTon = sanitizeText(
      hasNumericPrice
        ? `${priceNum.toLocaleString('en-US')} ${isAr ? 'ل.س/كغ' : 'SYP/kg'}`
        : cleanPayment || (isAr ? 'حسب الاتفاق' : 'Negotiable'),
      60
    );

    try {
      await createMarketListing({
        ownerUid: user.uid,
        sellerName: sanitizeText(
          sellerName.trim() || (isAr ? 'مزارع' : 'Farmer'),
          120
        ),
        listingType,
        crop: finalCrop,
        quantityTons: derivedTons,
        quantityLabel: qtyText,
        pricePerTon: formattedPriceTon,
        pricePerKgSyp: hasNumericPrice ? Math.round(priceNum) : 0,
        qualityGrade,
        whatsappPhone: sanitizeText(cleanPhone, 32),
        imageDataUrl: imageDataUrl || '',
        isFeatured: false,
        isMerchantVerified: isDemandSubmit && (isApprovedMerchant || isSuperAdmin),
        paymentMethod: cleanPayment,
        deliveryOption: cleanDelivery,
        governorateId: sanitizeText(governorateId, 40),
        regionName: cleanRegion,
        harvestWindow: sanitizeText(harvestWindow || (isAr ? 'متاح فوراً' : 'Available now'), 80),
        notesAr: sanitizeText(notesAr || '-', 400),
        notesEn: sanitizeText(notesAr || '-', 400),
        isApproved: shouldAutoApprove,
        offerStatus: 'available',
      });

      onListingsChanged?.();
      setSellerName('');
      setRegionName('');
      setCustomCropName('');
      setQuantityLabel('');
      setPricePerKgSyp('');
      setDeliveryOption(DELIVERY_OPTIONS[0].ar);
      setPaymentMethod(PAYMENT_OPTIONS[0].ar);
      setWhatsappPhone('');
      setHarvestWindow('');
      setNotesAr('');
      setImageDataUrl('');
      setImageSizeKb(null);
      setImageError('');
      setShowForm(false);
      setSubmitMsg(
        shouldAutoApprove
          ? isAr
            ? 'تم اعتماد ونشر الإعلان مباشرة في جدول market_listings في Supabase.'
            : 'Listing approved and published directly to Supabase market_listings.'
          : isAr
            ? 'تم استلام إعلانك في Supabase وهو الآن بحالة «بانتظار الاعتماد»، ولن يظهر للعامة إلا بعد مراجعته واعتماده من المشرفة العليا.'
            : 'Your listing was saved to Supabase as Pending Review until approved by Super Admin.'
      );
    } catch (error) {
      const parsed = extractSupabaseError(error);
      setSubmitError(
        isAr
          ? `تعذر حفظ العرض في Supabase (${parsed.code}): ${parsed.message}`
          : `Failed to save listing to Supabase (${parsed.code}): ${parsed.message}`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openEditListingModal = (item: MarketListingRecord) => {
    setEditError('');
    setEditingListing(item);
    setEditPriceSyp(
      typeof item.pricePerKgSyp === 'number' && item.pricePerKgSyp > 0
        ? String(item.pricePerKgSyp)
        : ''
    );
    setEditQtyTons(String(item.quantityTons || 1));
    setEditGovId(item.governorateId || 'damascus');
    setEditOfferStatus(getEffectiveOfferStatus(item));
  };

  const handleSaveListingEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingListing) return;
    setEditError('');
    const parsedPrice = editPriceSyp.trim() ? Number(editPriceSyp.replace(/,/g, '')) : 0;
    const parsedQty = Number(editQtyTons);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setEditError(isAr ? 'يرجى إدخال كمية صالحة بالطن.' : 'Enter a valid quantity in tons.');
      return;
    }
    if (editPriceSyp.trim() && (!Number.isFinite(parsedPrice) || parsedPrice <= 0)) {
      setEditError(isAr ? 'يرجى إدخال سعر صالح أكبر من صفر.' : 'Enter a valid price greater than zero.');
      return;
    }
    setEditSaving(true);
    try {
      await updateMarketListing(editingListing.id, {
        pricePerKgSyp: parsedPrice > 0 ? Math.round(parsedPrice) : undefined,
        quantityTons: Number(parsedQty.toFixed(2)),
        quantityLabel: `${Number(parsedQty.toFixed(2))} ${isAr ? 'طن' : 'Tons'}`,
        governorateId: editGovId,
        offerStatus: editOfferStatus,
      });
      setEditingListing(null);
      setManageFeedback(
        isAr
          ? 'تم تحديث بيانات العرض بنجاح في Supabase.'
          : 'Listing updated successfully in Supabase.'
      );
      onListingsChanged?.();
    } catch (error) {
      const parsed = extractSupabaseError(error);
      setEditError(
        isAr
          ? `فشل التحديث (${parsed.code}): ${parsed.message}`
          : `Update failed (${parsed.code}): ${parsed.message}`
      );
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmDeleteListing = async () => {
    if (!deletingListing) return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await deleteMarketListing(deletingListing.id);
      setDeletingListing(null);
      setManageFeedback(
        isAr
          ? 'تم حذف العرض من جدول market_listings بنجاح.'
          : 'Listing deleted from Supabase market_listings.'
      );
      onListingsChanged?.();
    } catch (error) {
      const parsed = extractSupabaseError(error);
      setDeleteError(
        isAr
          ? `فشل الحذف (${parsed.code}): ${parsed.message}`
          : `Delete failed (${parsed.code}): ${parsed.message}`
      );
    } finally {
      setDeleteBusy(false);
    }
  };

  const buildFacebookPromoText = (item: MarketListingRecord): string => {
    const meta = getExchangeCropMeta(item.crop);
    const gov = getGovernorateById(item.governorateId);
    const gradeText = item.qualityGrade === 'grade_2' ? 'نخب ثاني' : 'نخب أول';
    const priceText =
      typeof item.pricePerKgSyp === 'number' && item.pricePerKgSyp > 0
        ? `${item.pricePerKgSyp.toLocaleString('en-US')} ل.س/كغ`
        : item.pricePerTon;
    const qtyText = item.quantityLabel || `${item.quantityTons} طن`;
    return [
      item.listingType === 'factory_demand'
        ? 'طلب شراء بالجملة عبر بورصة المحاصيل السورية'
        : 'عرض مباشر من المزرعة إلى المشتري بدون وسطاء',
      `المحصول: ${meta.ar}${item.listingType === 'supply_harvest' ? ` (${gradeText})` : ''}`,
      `المحافظة: ${gov.nameAr}${item.regionName ? ` — ${item.regionName}` : ''}`,
      `الكمية: ${qtyText}`,
      `السعر: ${priceText}`,
      `المُعلِن: ${item.sellerName}`,
      `تصفح الأسعار اليومية والعروض المعتمدة في 14 محافظة سورية:`,
      PLATFORM_SHARE_URL,
    ].join('\n');
  };

  const handleFacebookShareClick = (item: MarketListingRecord) => {
    const promoText = buildFacebookPromoText(item);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(promoText).catch(() => undefined);
    }
    setCopiedId(item.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === item.id ? null : prev));
    }, 3200);
  };

  const renderListingCard = (item: MarketListingRecord) => {
    const gov = getGovernorateById(item.governorateId);
    const meta = getExchangeCropMeta(item.crop);
    const isDemand = item.listingType === 'factory_demand';
    const isFeatured = Boolean(item.isFeatured);
    const isVerifiedMerchant = Boolean(item.isMerchantVerified);
    const isAdminVerifiedDeal = Boolean(item.isAdminVerifiedDeal);
    const effectiveStatus = getEffectiveOfferStatus(item);
    const liveDealStatus: DealTicketStatus =
      (item.dealCode ? dealStatusByCode.get(item.dealCode) : undefined) ||
      (effectiveStatus === 'closed'
        ? 'closed'
        : effectiveStatus === 'negotiating'
          ? 'in_progress'
          : 'active');
    const isDealClosed = liveDealStatus === 'closed';
    const canManageListing =
      effectiveAdminMode ||
      Boolean(user?.uid && item.ownerUid && item.ownerUid === user.uid);
    const safeImg = getSafeImageSrc(item.imageDataUrl);
    const gradeText =
      !isDemand && item.qualityGrade === 'grade_2'
        ? isAr
          ? 'نخب ثاني'
          : 'Grade 2'
        : !isDemand && item.qualityGrade === 'grade_1'
          ? isAr
            ? 'نخب أول'
            : 'Grade 1'
          : null;
    const displayQty = item.quantityLabel || `${item.quantityTons} ${isAr ? 'طن' : 'Tons'}`;
    const displayPrice =
      typeof item.pricePerKgSyp === 'number' && item.pricePerKgSyp > 0
        ? `${formatSypPrice(item.pricePerKgSyp, isAr)} / ${isAr ? 'كغ' : 'kg'}`
        : item.pricePerTon;
    // CRITICAL: NEVER expose direct seller phone/WhatsApp in ANY public Market listing card!
    const elsoDealMessage = isAr
      ? `مرحباً إدارة ELSO، أرغب بطلب إتمام الصفقة (${item.dealCode || meta.ar}) — ${meta.ar} (${displayQty}) في محافظة ${gov.nameAr}.`
      : `Hello ELSO Admin, I would like to complete deal (${item.dealCode || meta.en}) — ${meta.en} (${displayQty}) in ${gov.nameEn}.`;
    const elsoAdminWaUrl =
      adminWhatsappPhone ? buildWhatsAppUrl(adminWhatsappPhone, elsoDealMessage) : null;
    const fbQuote = buildFacebookPromoText(item);
    const fbShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
      PLATFORM_SHARE_URL
    )}&quote=${encodeURIComponent(fbQuote)}`;
    const isCopied = copiedId === item.id;

    return (
      <article
        key={item.id}
        className={`rounded-2xl overflow-hidden flex flex-col justify-between transition-all ${
          isFeatured
            ? 'bg-gradient-to-b from-amber-50/85 via-white to-white border-2 border-amber-400 ring-2 ring-amber-300/50 shadow-md shadow-amber-500/10'
            : 'bg-white border border-[#052E1C]/12 hover:border-emerald-700/45 shadow-2xs'
        }`}
      >
        {/* Golden Featured Banner */}
        {isFeatured && (
          <div className="bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-[#052E1C] px-4 py-1.5 text-[11px] font-extrabold flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5 fill-[#052E1C]" />
              <span>{isAr ? 'عرض مميز ⭐' : 'Featured ⭐'}</span>
            </span>
            <span>{isAr ? 'في صدارة القائمة' : 'Top Spotlight'}</span>
          </div>
        )}

        {/* Admin / Owner Top Action Bar — Prominent Blue Edit & Red Delete */}
        {canManageListing && (
          <div className="relative z-30 shrink-0 px-3 py-2 bg-slate-100 border-b border-[#052E1C]/15 flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-[#052E1C]/80 truncate">
              {effectiveAdminMode
                ? isAr
                  ? 'تحكم الإدارة بالعرض'
                  : 'Admin Controls'
                : isAr
                  ? 'إدارة عرضك'
                  : 'Manage Offer'}
            </span>
            <div className="inline-flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => openEditListingModal(item)}
                title={isAr ? 'تعديل العرض' : 'Edit listing'}
                aria-label={isAr ? 'تعديل العرض' : 'Edit listing'}
                className="h-7 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow-sm border border-blue-500 cursor-pointer transition-colors"
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'تعديل' : 'Edit'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteError('');
                  setDeletingListing(item);
                }}
                title={isAr ? 'حذف العرض' : 'Delete listing'}
                aria-label={isAr ? 'حذف العرض' : 'Delete listing'}
                className="h-7 px-2.5 rounded-lg bg-red-600 hover:bg-red-700 active:bg-red-800 text-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow-sm border border-red-500 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'حذف' : 'Delete'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Photo or Crop Placeholder */}
        <div className="relative aspect-[16/10] overflow-hidden border-b border-[#052E1C]/10 bg-[#F4F1EA]">
          {safeImg ? (
            <img
              src={safeImg}
              alt={`${meta.ar} - ${item.sellerName}`}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <div
              className={`w-full h-full flex flex-col items-center justify-center gap-2 ${
                isDemand ? 'bg-[#052E1C]/5' : meta.bgClass
              }`}
            >
              {isDemand ? (
                <Store className="w-10 h-10 text-[#052E1C] opacity-75" />
              ) : (
                <Sprout className={`w-10 h-10 ${meta.textClass} opacity-80`} />
              )}
              <span
                className={`text-sm font-extrabold ${
                  isDemand ? 'text-[#052E1C]' : meta.textClass
                }`}
              >
                {isDemand
                  ? isAr
                    ? `مطلوب: ${meta.ar}`
                    : `Wanted: ${meta.en}`
                  : isAr
                    ? meta.ar
                    : meta.en}
              </span>
            </div>
          )}

          <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2">
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold backdrop-blur-sm inline-flex items-center gap-1 ${
                isDemand
                  ? 'bg-[#052E1C]/90 text-amber-200'
                  : 'bg-[#052E1C]/85 text-emerald-100'
              }`}
            >
              {isDemand ? <Factory className="w-3 h-3" /> : <Sprout className="w-3 h-3" />}
              {isDemand
                ? isAr
                  ? 'مطلوب للشراء'
                  : 'Buy Request'
                : isAr
                  ? 'للبيع'
                  : 'For Sale'}
            </span>

            <div className="flex items-center gap-1.5">
              {isAdminVerifiedDeal ? (
                <span className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-emerald-600 text-white inline-flex items-center gap-1 shadow-xs">
                  <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{isAr ? 'موثق من الإدارة ✓' : 'Verified by Admin ✓'}</span>
                </span>
              ) : isDemand && isVerifiedMerchant ? (
                <span className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-emerald-600 text-white inline-flex items-center gap-1 shadow-xs">
                  <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{isAr ? 'تاجر موثق' : 'Verified'}</span>
                </span>
              ) : gradeText ? (
                <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/95 text-[#052E1C] flex items-center gap-1 shadow-xs">
                  <Award className="w-3 h-3 text-amber-600" />
                  <span>{gradeText}</span>
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Card Content */}
        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold text-[#052E1C] leading-snug">
                  {isDemand
                    ? isAr
                      ? `مطلوب: ${meta.ar}`
                      : `Wanted: ${meta.en}`
                    : isAr
                      ? meta.ar
                      : meta.en}
                </h3>
                <p className="text-xs font-bold text-[#052E1C]/80 mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span>{item.sellerName}</span>
                  {(isAdminVerifiedDeal || (isDemand && isVerifiedMerchant)) && (
                    <BadgeCheck
                      className="w-4 h-4 text-emerald-600 shrink-0"
                      aria-label={isAr ? 'موثق من الإدارة' : 'Verified by Admin'}
                    />
                  )}
                  {isAdminVerifiedDeal && item.dealCode && (
                    <span
                      dir="ltr"
                      className="px-1.5 py-0.5 rounded bg-[#052E1C] text-emerald-300 text-[10px] font-mono-tabular font-bold"
                    >
                      {item.dealCode}
                    </span>
                  )}
                </p>
              </div>
              <span className="text-xs font-semibold text-[#052E1C]/70 flex items-center gap-1 shrink-0">
                <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  {isAr ? gov.nameAr : gov.nameEn}
                  {item.regionName ? ` — ${item.regionName}` : ''}
                </span>
              </span>
            </div>

            {/* Interactive Deal Status Badge (live synced from Admin Deal Tickets) */}
            <div className="flex flex-wrap items-center gap-1.5">
              {liveDealStatus === 'closed' ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#052E1C]/10 border border-[#052E1C]/25 text-[#052E1C] text-[11px] font-extrabold">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>{isAr ? '🔒 تم إغلاق الصفقة بنجاح' : '🔒 Deal Closed Successfully'}</span>
                </span>
              ) : liveDealStatus === 'in_progress' ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-extrabold">
                  <span>{isAr ? '🟠 جاري التفاوض' : '🟠 In Negotiation'}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 text-[11px] font-extrabold">
                  <span>{isAr ? '🟢 متاحة للطلب' : '🟢 Available to Order'}</span>
                </span>
              )}
            </div>

            <div className="flex items-baseline justify-between gap-2 py-2.5 px-3 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/8">
              <div>
                <p className="text-[11px] text-[#052E1C]/60">
                  {isDemand
                    ? isAr
                      ? 'السعر المقترح'
                      : 'Proposed Price'
                    : isAr
                      ? 'السعر المطلوب'
                      : 'Price'}
                </p>
                <p className="text-base font-extrabold text-emerald-800 font-mono-tabular">
                  {displayPrice}
                </p>
              </div>
              <div className="text-end">
                <p className="text-[11px] text-[#052E1C]/60">
                  {isDemand
                    ? isAr
                      ? 'الكمية المطلوبة'
                      : 'Requested Qty'
                    : isAr
                      ? 'الكمية المتوفرة'
                      : 'Quantity'}
                </p>
                <p className="text-sm font-bold text-[#052E1C] font-mono-tabular">
                  {displayQty}
                </p>
              </div>
            </div>

            {(item.deliveryOption || item.paymentMethod) && (
              <div className="flex flex-wrap gap-1.5">
                {item.deliveryOption && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-900 bg-sky-50 border border-sky-200/80 rounded-lg px-2 py-1 leading-tight">
                    <Truck className="w-3 h-3 text-sky-700 shrink-0" />
                    <span>{item.deliveryOption}</span>
                  </span>
                )}
                {item.paymentMethod && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-900 bg-emerald-50 border border-emerald-200/80 rounded-lg px-2 py-1 leading-tight">
                    <Banknote className="w-3 h-3 text-emerald-700 shrink-0" />
                    <span>{item.paymentMethod}</span>
                  </span>
                )}
              </div>
            )}

            {item.notesAr && item.notesAr !== '-' && (
              <p className="text-xs text-[#052E1C]/72 leading-relaxed line-clamp-2">
                {isAr ? item.notesAr : item.notesEn}
              </p>
            )}

            <p className="text-[11px] text-[#052E1C]/55">
              {isAr ? 'موعد التسليم: ' : 'Delivery: '}
              <span className="font-semibold text-[#052E1C]/80">{item.harvestWindow}</span>
            </p>
          </div>

          {/* Actions */}
          <div className="space-y-2 pt-3 border-t border-[#052E1C]/10">
            {(() => {
              const speechId = `listing-${item.id}`;
              const isSpeaking =
                (marketBriefing.isPlaying || marketBriefing.isLoading) &&
                marketBriefing.activeKey === speechId;
              const locPhrase = item.regionName
                ? `في محافظة ${gov.nameAr}... منطقة ${item.regionName}`
                : `في محافظة ${gov.nameAr}`;
              const speechParts = isDemand
                ? [
                    `طلب شراء بالجملة ${locPhrase}`,
                    `المحصول المطلوب ${meta.ar}`,
                    `من ${item.sellerName}`,
                    `الكمية المطلوبة ${displayQty}`,
                    typeof item.pricePerKgSyp === 'number' && item.pricePerKgSyp > 0
                      ? `السعر المقترح ${item.pricePerKgSyp} ليرة سورية للكيلوغرام`
                      : `السعر المقترح ${item.pricePerTon}`,
                    item.deliveryOption ? `التسليم والشحن... ${item.deliveryOption}` : '',
                    item.paymentMethod ? `طريقة الدفع... ${item.paymentMethod}` : '',
                  ]
                : [
                    `عرض بيع محصول ${meta.ar}`,
                    gradeText ? `${gradeText}` : '',
                    locPhrase,
                    `من ${item.sellerName}`,
                    `الكمية المتوفرة ${displayQty}`,
                    typeof item.pricePerKgSyp === 'number' && item.pricePerKgSyp > 0
                      ? `السعر المطلوب ${item.pricePerKgSyp} ليرة سورية للكيلوغرام`
                      : `السعر المطلوب ${item.pricePerTon}`,
                    item.deliveryOption ? `التسليم والشحن... ${item.deliveryOption}` : '',
                    item.paymentMethod ? `طريقة الدفع... ${item.paymentMethod}` : '',
                  ];

              return (
                <button
                  type="button"
                  onClick={() =>
                    speakMarketText(speechId, `${speechParts.filter(Boolean).join('. ')}.`)
                  }
                  className={`w-full px-3 py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors border ${
                    isSpeaking
                      ? 'bg-red-600 hover:bg-red-700 text-white border-red-600'
                      : 'bg-amber-50 hover:bg-amber-100 text-[#052E1C] border-amber-300/80'
                  }`}
                >
                  {isSpeaking ? (
                    <>
                      <Square className="w-3 h-3 fill-white shrink-0" />
                      <span>{isAr ? 'إيقاف الصوت' : 'Stop Audio'}</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>{isAr ? '🔊 استمع للعرض' : 'Listen to Listing'}</span>
                    </>
                  )}
                </button>
              );
            })()}
            {!isDemand && (
              <button
                type="button"
                disabled={isDealClosed}
                onClick={() =>
                  setOrderModalCtx({
                    crop: item.crop,
                    governorateId: item.governorateId,
                    regionName: item.regionName || '',
                    listingId: item.id,
                    sellerName: item.sellerName,
                  })
                }
                className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
                  isDealClosed
                    ? 'bg-neutral-200 text-neutral-500 cursor-not-allowed border border-neutral-300'
                    : 'bg-amber-400 hover:bg-amber-300 text-[#052E1C] cursor-pointer shadow-2xs'
                }`}
              >
                {isDealClosed ? (
                  <>
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>{isAr ? 'تم إغلاق الصفقة بنجاح' : 'Deal Closed'}</span>
                  </>
                ) : (
                  <>
                    <Package className="w-4 h-4 shrink-0" />
                    <span>{isAr ? 'احجز كمية 📦' : 'Reserve Quantity 📦'}</span>
                  </>
                )}
              </button>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              {isDealClosed ? (
                <button
                  type="button"
                  disabled
                  className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#052E1C]/10 border border-[#052E1C]/20 text-[#052E1C]/55 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-not-allowed whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isAr ? '🔒 تم إغلاق الصفقة بنجاح' : '🔒 Deal Closed Successfully'}
                  </span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setOrderModalCtx({
                        crop: item.crop,
                        governorateId: item.governorateId,
                        regionName: item.regionName || '',
                        listingId: item.id,
                        sellerName: item.sellerName,
                      })
                    }
                    className="flex-1 px-3.5 py-2.5 rounded-lg gloss-emerald text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-95 whitespace-nowrap"
                  >
                    <BadgeCheck className="w-4 h-4 shrink-0" />
                    <span>
                      {isAr ? 'طلب إتمام الصفقة عبر ELSO' : 'Complete Deal via ELSO'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartMarketChat(item)}
                    className="px-3 py-2.5 rounded-lg border border-[#052E1C]/20 hover:bg-[#FBF9F5] text-[#052E1C] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer shrink-0"
                    title={isAr ? 'شات التفاوض الموجه' : 'Guided Trade Chat'}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span className="sm:hidden lg:inline">{isAr ? 'محادثة' : 'Chat'}</span>
                  </button>
                </>
              )}
            </div>
            {!isDealClosed && elsoAdminWaUrl && (
              <p className="text-[10px] text-[#052E1C]/60 flex items-center justify-center gap-1">
                <Lock className="w-2.5 h-2.5 text-emerald-700 shrink-0" />
                <span>
                  {isAr
                    ? 'أرقام الهواتف محجوبة لحماية الخصوصية ويُنسّق التواصل عبر تذكرة رسمية.'
                    : 'Phones are masked for privacy and coordinated via official ticket.'}
                </span>
              </p>
            )}

            {!isDemand && (
              <a
                href={fbShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleFacebookShareClick(item)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors"
              >
                {isCopied ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" />
                    <span>
                      {isAr
                        ? 'تم نسخ نص الإعلان · جارٍ فتح فيسبوك'
                        : 'Promo text copied · Opening Facebook'}
                    </span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4 shrink-0" />
                    <span>
                      {isAr ? 'مشاركة العرض على فيسبوك' : 'Share Offer on Facebook'}
                    </span>
                  </>
                )}
              </a>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <section
      id="market-section"
      className={
        embedded
          ? 'bg-white border border-[#052E1C]/12 rounded-2xl p-5 sm:p-6 shadow-xs'
          : 'py-10 lg:py-14 bg-[#FBF9F5]'
      }
    >
      <div className={embedded ? 'space-y-6' : 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6'}>
        {/* Interactive Hero Radio Carousel (Vertical layout + Quick Ton Button + Live Table Guide Price) */}
        <MarketHeroCarousel
          lang={lang}
          liveBriefingText={liveBriefingText}
          guidePriceSummary={guidePriceSummary}
          onQuickAddQuantity={() => {
            playActionConfirmTone();
            handleOpenForm('supply_harvest');
          }}
          onOpenReportModal={() => setReportModalOpen(true)}
          onOrderDirectDeal={() =>
            setOrderModalCtx({
              crop: 'citrus',
              governorateId: 'latakia',
              destinationGovId: selectedGovId && selectedGovId !== 'latakia' ? selectedGovId : 'damascus',
              regionName: isAr ? 'البصة / البهلولية' : 'Al-Bassa / Al-Bahluliyah',
            })
          }
          onExplorePeakIndex={() =>
            setOrderModalCtx({
              crop: 'citrus',
              governorateId: 'latakia',
              destinationGovId: selectedGovId && selectedGovId !== 'latakia' ? selectedGovId : 'damascus',
              regionName: isAr ? 'برتقال أبو صرة أكسترا' : 'Abu Surra Extra',
            })
          }
        />

        {/* Exchange Header */}
        <div className="bg-[#052E1C] text-white rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-bold text-emerald-300 mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4" />
              <span>
                {isAr
                  ? 'ربط المزارعين والتجار في 14 محافظة سورية بدون وسطاء'
                  : 'Direct Farm-to-Merchant Exchange across 14 Governorates'}
              </span>
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-balance">
              {isAr
                ? 'بورصة المحاصيل والأسعار المباشرة (14 محافظة)'
                : 'Live Crop Exchange & Benchmark Prices (14 Governorates)'}
            </h2>
            <p className="mt-2 text-sm text-white/80 leading-relaxed">
              {isAr
                ? 'بوابة شاملة تجمع نشرة الأسعار اليومية الرسمية مع عروض المزارعين المعتمدة وطلبات التجار الموثقين في مكان واحد.'
                : 'Unified portal combining daily official price benchmarks, verified farmer offers, and wholesale merchant buy requests.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                playActionConfirmTone();
                handleOpenForm('supply_harvest');
              }}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'إضافة عرض بيع (مزارع)' : 'Post Crop Offer'}</span>
            </button>

            {canPostMerchantDemand && (
              <button
                type="button"
                onClick={() => {
                  playActionConfirmTone();
                  handleOpenForm('factory_demand');
                }}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052E1C] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Store className="w-4 h-4" />
                <span>{isAr ? 'نشر طلب شراء (تاجر)' : 'Post Buy Request'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Deal Activity Ticker (Zero PII / Zero Financials · Unified Female Neural Voice) */}
        <LiveDealActivityTicker
          lang={lang}
          activity={dealActivity}
          liveBriefingText={liveBriefingText}
          preferredVoice={marketFemaleVoice}
        />

        {/* Featured Sponsored Partner Banner (auto-hidden when no active ad) */}
        <FeaturedPartnerBanner
          lang={lang}
          banners={sponsoredBanners}
          placement="market"
          selectedGovId={selectedGovId}
          adminWhatsappPhone={adminWhatsappPhone}
        />

        {/* 3 Clear Internal Tabs Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F3EFE6] p-2 rounded-2xl border border-[#052E1C]/12">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'prices'}
              onClick={() => setActiveTab('prices')}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer transition-all ${
                activeTab === 'prices'
                  ? 'bg-[#052E1C] text-white shadow-sm'
                  : 'text-[#052E1C]/80 hover:bg-white/80'
              }`}
            >
              <Scale className="w-4 h-4 shrink-0" />
              <span>
                {isAr ? 'نشرة الأسعار اليومية (14 محافظة)' : 'Daily Price Board (14 Gov)'}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'offers'}
              onClick={() => setActiveTab('offers')}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer transition-all ${
                activeTab === 'offers'
                  ? 'gloss-emerald text-white shadow-sm'
                  : 'text-[#052E1C]/80 hover:bg-white/80'
              }`}
            >
              <Sprout className="w-4 h-4 shrink-0" />
              <span>
                {isAr
                  ? `عروض المزارعين (للبيع) · ${totalOffersCount}`
                  : `Farmer Offers (${totalOffersCount})`}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'merchants'}
              onClick={() => setActiveTab('merchants')}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer transition-all ${
                activeTab === 'merchants'
                  ? 'bg-[#052E1C] text-amber-300 shadow-sm'
                  : 'text-[#052E1C]/80 hover:bg-white/80'
              }`}
            >
              <Store className="w-4 h-4 shrink-0" />
              <span>
                {isAr
                  ? `بوابة التجار (مطلوب للشراء) · ${totalMerchantsCount}`
                  : `Merchant Portal (${totalMerchantsCount})`}
              </span>
            </button>
          </div>

          {/* Shared Governorate Filter */}
          <div className="flex items-center gap-2 pe-1">
            <MapPin className="w-4 h-4 text-emerald-700 shrink-0" />
            <select
              value={govFilter}
              onChange={(e) => setGovFilter(e.target.value)}
              aria-label={isAr ? 'تصفية حسب المحافظة' : 'Filter by governorate'}
              className="h-9 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-xs font-bold text-[#052E1C]"
            >
              <option value="all">
                {isAr ? 'كافة المحافظات (14)' : 'All 14 Governorates'}
              </option>
              {SYRIA_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {isAr ? g.nameAr : g.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Status Notification Banner */}
        {submitMsg && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-600/30 text-sm font-bold text-emerald-900 flex items-center gap-2.5">
            <PackageCheck className="w-5 h-5 text-emerald-700 shrink-0" />
            <span>{submitMsg}</span>
          </div>
        )}

        {/* New Offer / Merchant Buy Request Form */}
        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="bg-[#FBF9F5] border border-[#052E1C]/20 rounded-2xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#052E1C]/10 pb-3.5">
              <div>
                <h3 className="text-lg font-extrabold text-[#052E1C]">
                  {listingType === 'factory_demand'
                    ? isAr
                      ? 'نشر طلب شراء بالجملة (بوابة التجار)'
                      : 'Post Wholesale Buy Request'
                    : isAr
                      ? 'إضافة عرض محصول للبيع (للمزارعين)'
                      : 'Submit Farmer Crop Offer'}
                </h3>
                <p className="text-xs text-[#052E1C]/65 mt-0.5">
                  {isSuperAdmin
                    ? isAr
                      ? 'بصفتك المشرفة العليا سيتم نشر الإعلان مباشرة.'
                      : 'As Super Admin, your listing publishes immediately.'
                    : isAr
                      ? 'تُحفظ جميع العروض والطلبات الجديدة بحالة (بانتظار الاعتماد) ولا تظهر للعامة إلا بعد مراجعتها واعتمادها من المشرفة العليا.'
                      : 'All new offers and requests are saved as Pending Review and approved by Super Admin before publishing.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg hover:bg-[#052E1C]/10 text-[#052E1C]/70 cursor-pointer"
                aria-label={isAr ? 'إغلاق النموذج' : 'Close form'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {submitError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-xs font-bold text-red-800">
                {submitError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#052E1C]/80">
                  {isAr ? 'نوع الإعلان' : 'Listing Type'}
                </label>
                <select
                  value={listingType}
                  onChange={(e) => setListingType(e.target.value as 'supply_harvest' | 'factory_demand')}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-sm font-semibold text-[#052E1C]"
                >
                  <option value="supply_harvest">
                    {isAr ? 'عروض المزارعين (للبيع)' : 'Farmer Offer (For Sale)'}
                  </option>
                  {canPostMerchantDemand && (
                    <option value="factory_demand">
                      {isAr ? 'بوابة التجار (مطلوب للشراء)' : 'Merchant Buy Request'}
                    </option>
                  )}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#052E1C]/80">
                  {listingType === 'factory_demand'
                    ? isAr
                      ? 'اسم التاجر / المؤسسة التجارية *'
                      : 'Merchant / Business Name *'
                    : isAr
                      ? 'اسم المزارع / المزرعة *'
                      : 'Farmer / Farm Name *'}
                </label>
                <input
                  required
                  autoComplete="off"
                  minLength={2}
                  maxLength={120}
                  value={sellerName}
                  onChange={(e) => setSellerName(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: شركة الساحل للتجارة / مزرعة النور'
                      : 'e.g. Al-Sahel Trading Co. / Al-Nour Farm'
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#052E1C]/80">
                  {isAr ? 'المحافظة (14 محافظة) *' : 'Governorate *'}
                </label>
                <select
                  value={governorateId}
                  onChange={(e) => {
                    setGovernorateId(e.target.value);
                    setRegionName('');
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-sm font-semibold text-[#052E1C]"
                >
                  {SYRIA_GOVERNORATES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {isAr ? g.nameAr : g.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#052E1C]/80">
                  {isAr ? 'المنطقة / الريف (اختياري)' : 'District / Countryside'}
                </label>
                <input
                  type="text"
                  list="exchange-region-suggestions"
                  maxLength={80}
                  value={regionName}
                  onChange={(e) => setRegionName(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: بانياس، جبلة، القرداحة، سهل الغاب، حوران، عفرين، القامشلي'
                      : 'e.g. Baniyas, Jableh, Al-Ghab, Hauran, Afrin'
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-sm text-[#052E1C]"
                />
                <datalist id="exchange-region-suggestions">
                  {suggestedRegions.map((reg) => (
                    <option key={reg} value={reg} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#052E1C]/80">
                  {listingType === 'factory_demand'
                    ? isAr
                      ? 'المحصول المطلوب *'
                      : 'Requested Crop *'
                    : isAr
                      ? 'اسم المحصول *'
                      : 'Crop Name *'}
                </label>
                <select
                  value={crop}
                  onChange={(e) => setCrop(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-sm font-semibold text-[#052E1C]"
                >
                  {EXCHANGE_CROPS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isAr ? c.ar : c.en}
                    </option>
                  ))}
                </select>
              </div>

              {crop === 'other' && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#052E1C]/80">
                    {isAr ? 'اكتب اسم المحصول يدوياً *' : 'Custom Crop Name *'}
                  </label>
                  <input
                    required
                    minLength={2}
                    maxLength={60}
                    value={customCropName}
                    onChange={(e) => setCustomCropName(e.target.value)}
                    placeholder={isAr ? 'مثال: رمان، تين، ثوم، فستق حلبي...' : 'e.g. Pomegranate, Figs, Garlic...'}
                    className="w-full h-10 px-3 rounded-lg border border-amber-500/50 bg-amber-50/40 text-sm text-[#052E1C]"
                  />
                </div>
              )}

              {listingType === 'supply_harvest' && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#052E1C]/80">
                    {isAr ? 'درجة الجودة *' : 'Quality Grade *'}
                  </label>
                  <select
                    value={qualityGrade}
                    onChange={(e) => setQualityGrade(e.target.value as 'grade_1' | 'grade_2')}
                    className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-sm font-semibold text-[#052E1C]"
                  >
                    <option value="grade_1">{isAr ? 'نخب أول' : 'Grade 1'}</option>
                    <option value="grade_2">{isAr ? 'نخب ثاني' : 'Grade 2'}</option>
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#052E1C]/80">
                  {listingType === 'factory_demand'
                    ? isAr
                      ? 'الكمية المطلوبة *'
                      : 'Requested Quantity *'
                    : isAr
                      ? 'الكمية المتوفرة *'
                      : 'Available Quantity *'}
                </label>
                <input
                  required
                  maxLength={80}
                  value={quantityLabel}
                  onChange={(e) => setQuantityLabel(e.target.value)}
                  placeholder={isAr ? 'مثال: 5 طن أو 800 كغ' : 'e.g. 5 Tons or 800 kg'}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#052E1C]/80">
                  {listingType === 'factory_demand'
                    ? isAr
                      ? 'السعر المقترح (ل.س / كغ - اختياري)'
                      : 'Proposed Price (SYP/kg - optional)'
                    : isAr
                      ? 'السعر المطلوب (ل.س / كغ) *'
                      : 'Asking Price (SYP / kg) *'}
                </label>
                <input
                  required={listingType !== 'factory_demand'}
                  type="number"
                  min={1}
                  max={100000000}
                  step="any"
                  value={pricePerKgSyp}
                  onChange={(e) => setPricePerKgSyp(e.target.value)}
                  placeholder={isAr ? 'مثال: 6500' : 'e.g. 6500'}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-sm font-mono-tabular"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#052E1C]/80 flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span>{isAr ? 'خيار التسليم والشحن' : 'Delivery & Shipping Option'}</span>
                </label>
                <select
                  value={deliveryOption}
                  onChange={(e) => setDeliveryOption(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-xs sm:text-sm font-semibold text-[#052E1C]"
                >
                  {DELIVERY_OPTIONS.map((opt) => (
                    <option key={opt.ar} value={opt.ar}>
                      {isAr ? opt.ar : opt.en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#052E1C]/80 flex items-center gap-1">
                  <Banknote className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>{isAr ? 'طريقة الدفع المفضلة' : 'Preferred Payment Method'}</span>
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-xs sm:text-sm font-semibold text-[#052E1C]"
                >
                  {PAYMENT_OPTIONS.map((opt) => (
                    <option key={opt.ar} value={opt.ar}>
                      {isAr ? opt.ar : opt.en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#052E1C]/80">
                  {isAr ? 'رقم واتساب للتواصل *' : 'WhatsApp Phone *'}
                </label>
                <input
                  required
                  type="tel"
                  maxLength={32}
                  value={whatsappPhone}
                  onChange={(e) => setWhatsappPhone(e.target.value)}
                  placeholder={isAr ? 'مثال: 0944123456' : 'e.g. +963944123456'}
                  dir="ltr"
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-sm font-mono-tabular text-start"
                />
                <p className="text-[10px] text-emerald-800 font-semibold">
                  {isAr
                    ? '🔒 يُحفظ هذا الرقم سرياً لدى الإدارة ولا يُعرض للعامة في بطاقة الإعلان.'
                    : '🔒 Kept confidential for Admin only; never shown publicly.'}
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#052E1C]/80">
                  {isAr ? 'موعد التسليم / الجني' : 'Delivery Window'}
                </label>
                <input
                  maxLength={80}
                  value={harvestWindow}
                  onChange={(e) => setHarvestWindow(e.target.value)}
                  placeholder={isAr ? 'مثال: متاح فوراً / خلال أسبوع' : 'e.g. Ready now'}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-sm"
                />
              </div>

              <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                <label className="text-xs font-bold text-[#052E1C]/80">
                  {isAr ? 'ملاحظات التعبئة والمواصفات' : 'Packaging & Specs Notes'}
                </label>
                <input
                  maxLength={400}
                  value={notesAr}
                  onChange={(e) => setNotesAr(e.target.value)}
                  placeholder={isAr ? 'مثال: قطف يومي · صناديق بلاستيكية وزن 18 كغ' : 'e.g. Freshly picked in 18kg crates'}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-sm"
                />
              </div>
            </div>

            {/* Auto-Compressed Product Photo (<200 KB) */}
            <div className="p-4 rounded-xl bg-white border border-dashed border-emerald-700/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                {imageDataUrl ? (
                  <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#052E1C]/15 shrink-0">
                    <img
                      src={imageDataUrl}
                      alt={isAr ? 'معاينة صورة المنتج' : 'Product preview'}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setImageDataUrl('');
                        setImageSizeKb(null);
                      }}
                      className="absolute top-1 end-1 w-5 h-5 rounded-full bg-[#052E1C]/80 text-white flex items-center justify-center cursor-pointer"
                      aria-label={isAr ? 'إزالة الصورة' : 'Remove photo'}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                    {compressingImage ? (
                      <Loader2 className="w-6 h-6 text-emerald-700 animate-spin" />
                    ) : (
                      <ImagePlus className="w-6 h-6 text-emerald-700" />
                    )}
                  </div>
                )}

                <div>
                  <p className="text-sm font-bold text-[#052E1C]">
                    {isAr
                      ? 'صورة المنتج (اختياري — تُضغط تلقائياً لأقل من 200 كيلوبايت)'
                      : 'Product photo (optional — auto-compressed under 200 KB)'}
                  </p>
                  <p className="text-xs text-[#052E1C]/65 mt-0.5">
                    {isAr
                      ? 'يتم ضغط الصورة داخل المتصفح مع الحفاظ على وضوحها لتسريع التصفح على الهاتف.'
                      : 'Compressed in-browser while keeping sharpness for fast mobile loading.'}
                  </p>
                  {imageSizeKb !== null && (
                    <p className="mt-1.5 text-xs font-bold text-emerald-700 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {isAr
                          ? `تم الضغط بنجاح (${imageSizeKb} كيلوبايت)`
                          : `Compressed (${imageSizeKb} KB)`}
                      </span>
                    </p>
                  )}
                  {imageError && (
                    <p className="mt-1.5 text-xs font-bold text-red-700">{imageError}</p>
                  )}
                </div>
              </div>

              <label className="px-4 py-2.5 rounded-lg bg-[#052E1C] hover:bg-[#0B3B24] text-white text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0">
                <ImagePlus className="w-4 h-4" />
                <span>
                  {compressingImage
                    ? isAr
                      ? 'جاري الضغط...'
                      : 'Compressing...'
                    : imageDataUrl
                      ? isAr
                        ? 'تغيير الصورة'
                        : 'Change Photo'
                      : isAr
                        ? 'رفع صورة المنتج'
                        : 'Upload Photo'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/*"
                  onChange={(e) => void handleImageChange(e)}
                  disabled={compressingImage}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2.5 rounded-lg border border-[#052E1C]/20 bg-white text-xs font-bold text-[#052E1C] cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={submitting || compressingImage}
                className="px-6 py-2.5 rounded-lg gloss-emerald text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? isAr
                    ? 'جاري الإرسال...'
                    : 'Submitting...'
                  : isSuperAdmin
                    ? isAr
                      ? 'اعتماد ونشر فوري'
                      : 'Publish Immediately'
                    : isAr
                      ? 'إرسال للمراجعة والاعتماد'
                      : 'Submit for Review'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 1: DAILY PRICE BOARD (TREND CHART + SEASONAL COLLAPSIBLE GROUPS + ADMIN LOCKED UPDATE) */}
        {activeTab === 'prices' && (
          <div className="bg-[#FBF9F5] border border-[#052E1C]/12 rounded-2xl overflow-hidden">
            {/* Clean Header (Duplicate extra crop filter bar removed to reduce clutter) */}
            <div className="p-4 sm:p-5 border-b border-[#052E1C]/10 bg-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#052E1C] flex flex-wrap items-center gap-2">
                  <span>
                    {isAr
                      ? 'نشرة الأسعار اليومية حسب الموسم والمحصول'
                      : 'Daily Price Board by Season & Crop'}
                  </span>
                  {mergedMarketPrices.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>
                        {supabasePriceHistory.length > 0
                          ? isAr
                            ? 'محدّث مباشرة عبر Supabase'
                            : 'Live Supabase Board'
                          : normalizedCsvUrl && sheetRows.length > 0
                            ? isAr
                              ? 'موحّد: Google Sheets + تحديثات الإدارة'
                              : 'Unified: Sheets + Admin'
                            : isAr
                              ? 'محدّث مباشرة من الإدارة'
                              : 'Live Admin Board'}
                      </span>
                    </span>
                  )}
                </h3>
                <p className="text-xs text-[#052E1C]/65 mt-0.5">
                  {isAr
                    ? 'قوائم قابلة للطي منظمة حسب المحصول وموسم الذروة: الحمضيات مفتوحة تلقائياً (اللاذقية وطرطوس فقط)، وتُطوى القمح والقطن خارج موسم الحصاد.'
                    : 'Collapsible groups ordered by peak season: Citrus auto-opens for Latakia & Tartus only; Wheat & Cotton remain collapsed off-season.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {normalizedCsvUrl && (
                  <button
                    type="button"
                    disabled={sheetLoading}
                    onClick={() => {
                      playActionConfirmTone();
                      setSheetRefreshTick((t) => t + 1);
                    }}
                    className="h-9 px-3 rounded-lg bg-[#F3EFE6] hover:bg-[#EAE4D7] border border-[#052E1C]/15 text-[#052E1C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${sheetLoading ? 'animate-spin' : ''}`} />
                    <span>{isAr ? 'تحديث من Sheets' : 'Sync Sheets'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    playActionConfirmTone();
                    setPriceModalOpen(true);
                  }}
                  className="h-9 px-3.5 rounded-lg bg-[#052E1C] hover:bg-[#0B3B24] text-amber-300 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isAr
                      ? 'تحديث أسعار المحاصيل في المحافظات'
                      : 'Update Crop Prices Across Governorates'}
                  </span>
                </button>
              </div>
            </div>

            {marketBriefing.errorMsg && (
              <div className="mx-4 mt-3 p-3 rounded-lg bg-amber-50 border border-amber-300/80 text-xs font-semibold text-amber-900 flex items-start justify-between gap-2">
                <span>{marketBriefing.errorMsg}</span>
                <button
                  type="button"
                  onClick={() => marketBriefing.clearError()}
                  className="text-amber-800 hover:text-amber-950 cursor-pointer shrink-0"
                  aria-label={isAr ? 'إغلاق التنبيه' : 'Dismiss'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {priceSaveBanner && (
              <div
                role="status"
                className="mx-4 mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-extrabold text-emerald-900 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{priceSaveBanner}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPriceSaveBanner('')}
                  className="text-emerald-800 hover:text-emerald-950 cursor-pointer shrink-0"
                  aria-label={isAr ? 'إغلاق الإشعار' : 'Dismiss'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {sheetError && normalizedCsvUrl && (
              <div className="mx-4 mt-3 p-3 rounded-lg bg-amber-50 border border-amber-300/80 text-xs font-semibold text-amber-900">
                {sheetError}
              </div>
            )}

            {/* Compact 130px Area Line Chart directly above the table */}
            <MarketPriceTrendChart
              lang={lang}
              selectedGroupId={trendGroupId}
              govFilter={govFilter}
              range={trendRange}
              onChangeRange={setTrendRange}
              trend={activeTrendData}
              onSelectGroup={setTrendGroupId}
              availableGroups={seasonalGroupsData.map((d) => d.group)}
            />

            {/* Seasonal Collapsible Crop Accordions */}
            <div className="divide-y divide-[#052E1C]/10 bg-white">
              {seasonalGroupsData.map(({ group, inSeason, rows, groupAvg, latestDate, totalOffers }) => {
                const isOpen = Boolean(expandedGroups[group.id]);
                const groupTitle = isAr ? group.titleAr : group.titleEn;
                const seasonLabel = isAr ? group.seasonLabelAr : group.seasonLabelEn;
                const offSeasonNotice = isAr ? group.offSeasonNoticeAr : group.offSeasonNoticeEn;
                const isChartFocused = trendGroupId === group.id;

                return (
                  <div key={group.id} className="transition-colors">
                    {/* Accordion Header */}
                    <button
                      type="button"
                      onClick={() => {
                        toggleSeasonalGroup(group.id);
                        setTrendGroupId(group.id);
                      }}
                      className={`w-full px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-start cursor-pointer transition-colors ${
                        isOpen
                          ? 'bg-[#052E1C]/[0.035]'
                          : 'bg-white hover:bg-[#FBF9F5]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: group.accentHex }}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-[#052E1C]">
                              {groupTitle}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                inSeason
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-stone-100 border-stone-300 text-stone-700'
                              }`}
                            >
                              {inSeason
                                ? isAr ? 'في الموسم' : 'In Season'
                                : isAr ? 'خارج الموسم' : 'Off-Season'}
                            </span>
                            {isChartFocused && (
                              <span className="text-[10px] font-bold text-amber-700">
                                {isAr ? '· معروض في الرسم البياني' : '· On Chart'}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#052E1C]/60 mt-0.5">
                            {inSeason ? seasonLabel : offSeasonNotice}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {groupAvg !== null ? (
                          <div className="text-end">
                            <div className="text-xs sm:text-sm font-extrabold font-mono-tabular text-[#052E1C]">
                              {formatSypPrice(groupAvg, isAr)} / {isAr ? 'كغ' : 'kg'}
                            </div>
                            {latestDate && (
                              <div className="text-[10px] text-[#052E1C]/55 font-mono-tabular">
                                {latestDate}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-[#052E1C]/50">
                            {isAr ? 'مغلق / قيد التحديث' : 'Pending'}
                          </span>
                        )}

                        <span className="text-[10px] font-bold text-[#052E1C]/60 hidden sm:inline font-mono-tabular">
                          {rows.length} {isAr ? 'محافظات' : 'gov'}
                          {totalOffers > 0 ? ` · ${totalOffers} ${isAr ? 'عرض' : 'offers'}` : ''}
                        </span>

                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-[#052E1C]/70 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#052E1C]/70 shrink-0" />
                        )}
                      </div>
                    </button>

                    {/* Accordion Body: Producing Governorates Table */}
                    {isOpen && (
                      <div className="border-t border-[#052E1C]/8 bg-[#FBF9F5]/60">
                        {!inSeason && (
                          <div className="mx-4 sm:mx-5 mt-3 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs font-bold text-amber-900">
                            {offSeasonNotice}
                          </div>
                        )}

                        {rows.length === 0 ? (
                          <div className="py-5 px-5 text-xs font-semibold text-[#052E1C]/60">
                            {isAr
                              ? `المحافظة المختارة (${selectedGovLabel}) ليست ضمن المحافظات المنتجة الرئيسية لمحصول ${groupTitle.split('(')[0].trim()}.`
                              : `${selectedGovLabel} is not listed among the primary producing governorates for this crop.`}
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs sm:text-sm min-w-[920px]">
                              <thead>
                                <tr className="bg-[#052E1C]/[0.03] text-[#052E1C]/75 text-[11px] font-extrabold border-b border-[#052E1C]/8">
                                  <th className="py-2.5 px-4 text-start">{isAr ? 'المحافظة المنتجة' : 'Governorate'}</th>
                                  <th className="py-2.5 px-4 text-start">{isAr ? 'درجة الفرز والجودة' : 'Quality & Grade'}</th>
                                  <th className="py-2.5 px-4 text-start">{isAr ? 'حالة الموسم' : 'Season Status'}</th>
                                  <th className="py-2.5 px-4 text-start">{isAr ? 'السعر الإرشادي الرسمي' : 'Official Guide Price'}</th>
                                  <th className="py-2.5 px-4 text-start">{isAr ? 'متوسط عروض المزارعين' : 'Live Farmer Avg'}</th>
                                  <th className="py-2.5 px-4 text-start">{isAr ? 'تاريخ التحديث' : 'Updated'}</th>
                                  <th className="py-2.5 px-4 text-start">{isAr ? 'الفارق' : 'Spread'}</th>
                                  <th className="py-2.5 px-4 text-end">{isAr ? 'استماع' : 'Listen'}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#052E1C]/8 bg-white">
                                {rows.map((r) => {
                                  const rowSpeechId = `price-${group.id}-${r.govId}`;
                                  const isSpeakingRow =
                                    (marketBriefing.isPlaying || marketBriefing.isLoading) &&
                                    marketBriefing.activeKey === rowSpeechId;
                                  const seasonBadge = getSeasonStatusBadgeMeta(
                                    group.id,
                                    r.govId,
                                    inSeason,
                                    isAr
                                  );
                                  const qualityText = r.qualityNotes.trim();
                                  const rowSpeechText = isAr
                                    ? [
                                        `نشرة أسعار السوق لمحصول ${group.titleAr.split('(')[0].trim()} في محافظة ${r.govNameAr}`,
                                        r.notes ? `المنطقة أو الصنف ${r.notes}` : '',
                                        qualityText ? `درجة الفرز والجودة ${qualityText}` : '',
                                        `حالة الموسم ${seasonBadge.label}`,
                                        r.officialAvg !== null
                                          ? `السعر الإرشادي الرسمي ${r.officialAvg} ليرة سورية جديدة للكيلوغرام${r.updatedDate ? `، آخر تحديث بتاريخ ${r.updatedDate}` : ''}`
                                          : offSeasonNotice,
                                        r.farmerAvg !== null
                                          ? `متوسط عروض المزارعين ${r.farmerAvg} ليرة من أصل ${r.farmerCount} عرض معتمد`
                                          : '',
                                      ]
                                        .filter(Boolean)
                                        .join('. ')
                                    : [
                                        `Market price update for ${group.titleEn.split('(')[0].trim()} in ${r.govNameEn}`,
                                        qualityText ? `Grade ${qualityText}` : '',
                                        `Season status ${seasonBadge.label}`,
                                        r.officialAvg !== null
                                          ? `Official benchmark is ${r.officialAvg} new Syrian pounds per kilogram${r.updatedDate ? `, last updated ${r.updatedDate}` : ''}`
                                          : offSeasonNotice,
                                        r.farmerAvg !== null
                                          ? `Live farmer average is ${r.farmerAvg} pounds across ${r.farmerCount} offers`
                                          : '',
                                      ]
                                        .filter(Boolean)
                                        .join('. ');

                                  return (
                                    <tr
                                      key={`${group.id}-${r.govId}`}
                                      onClick={() => setTrendGroupId(group.id)}
                                      className="hover:bg-emerald-50/40 cursor-pointer transition-colors"
                                    >
                                      <td className="py-3 px-4">
                                        <div className="font-bold text-[#052E1C] flex flex-wrap items-center gap-1.5">
                                          <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                          <span>{isAr ? r.govNameAr : r.govNameEn}</span>
                                          {r.isManualOverride && (
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[9px] font-extrabold text-amber-900">
                                              {isAr ? 'محدّث يدوياً' : 'Manual'}
                                            </span>
                                          )}
                                        </div>
                                        {r.notes && (
                                          <div className="text-[11px] text-[#052E1C]/60 ps-5 mt-0.5">
                                            {r.notes}
                                          </div>
                                        )}
                                      </td>

                                      <td className="py-3 px-4">
                                        {qualityText ? (
                                          <span
                                            className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-bold leading-snug max-w-[230px] ${getQualityBadgeClass(qualityText)}`}
                                          >
                                            {qualityText}
                                          </span>
                                        ) : (
                                          <span className="text-[11px] text-[#052E1C]/40">
                                            {isAr ? '— غير محدد' : '—'}
                                          </span>
                                        )}
                                      </td>

                                      <td className="py-3 px-4 whitespace-nowrap">
                                        <span
                                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-extrabold ${seasonBadge.className}`}
                                        >
                                          {seasonBadge.isPeak && (
                                            <span
                                              className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0"
                                              aria-hidden="true"
                                            />
                                          )}
                                          <span>{seasonBadge.label}</span>
                                        </span>
                                      </td>

                                      <td className="py-3 px-4 font-mono-tabular whitespace-nowrap">
                                        {r.officialAvg !== null ? (
                                          <div>
                                            <span className="font-extrabold text-[#052E1C]">
                                              {formatSypPrice(r.officialAvg, isAr)} / {isAr ? 'كغ' : 'kg'}
                                            </span>
                                            {r.officialMin !== null &&
                                              r.officialMax !== null &&
                                              r.officialMin !== r.officialMax && (
                                                <div className="text-[10px] text-[#052E1C]/60">
                                                  {r.officialMin.toLocaleString('en-US')} – {r.officialMax.toLocaleString('en-US')}
                                                </div>
                                              )}
                                          </div>
                                        ) : (
                                          <span className="text-[11px] text-[#052E1C]/45 font-sans">
                                            {isAr ? 'قيد التحديث الرسمي' : 'Pending update'}
                                          </span>
                                        )}
                                      </td>

                                      <td className="py-3 px-4 font-mono-tabular whitespace-nowrap">
                                        {r.farmerAvg !== null ? (
                                          <div>
                                            <span className="font-extrabold text-emerald-700">
                                              {formatSypPrice(r.farmerAvg, isAr)} / {isAr ? 'كغ' : 'kg'}
                                            </span>
                                            <div className="text-[10px] text-emerald-700/80 font-sans">
                                              {isAr
                                                ? `${r.farmerCount} عرض متاح · مرجّح بالكمية`
                                                : `${r.farmerCount} available · qty-weighted`}
                                              {r.excludedOutlierCount > 0 && (
                                                <span className="text-amber-700 ms-1">
                                                  {isAr
                                                    ? `(استُبعد ${r.excludedOutlierCount} شاذ)`
                                                    : `(${r.excludedOutlierCount} outlier excl.)`}
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        ) : (
                                          <span className="text-[11px] text-[#052E1C]/45 font-sans">
                                            {r.excludedOutlierCount > 0
                                              ? isAr
                                                ? `استُبعد ${r.excludedOutlierCount} سعر شاذ`
                                                : `${r.excludedOutlierCount} outlier excl.`
                                              : isAr
                                                ? 'لا عروض متاحة بعد'
                                                : 'No available offers'}
                                          </span>
                                        )}
                                      </td>

                                      <td className="py-3 px-4 text-xs font-mono-tabular text-[#052E1C]/70 whitespace-nowrap">
                                        {r.updatedDate || '—'}
                                      </td>

                                      <td className="py-3 px-4 whitespace-nowrap">
                                        {r.diffPct !== null ? (
                                          <span
                                            className={`inline-flex items-center gap-1 text-xs font-bold font-mono-tabular ${
                                              r.diffPct <= 0 ? 'text-emerald-700' : 'text-amber-700'
                                            }`}
                                          >
                                            {r.diffPct <= 0 ? (
                                              <TrendingDown className="w-3.5 h-3.5" />
                                            ) : (
                                              <TrendingUp className="w-3.5 h-3.5" />
                                            )}
                                            {r.diffPct > 0 ? `+${r.diffPct}%` : `${r.diffPct}%`}
                                          </span>
                                        ) : (
                                          <span className="text-xs text-[#052E1C]/35">—</span>
                                        )}
                                      </td>

                                      <td className="py-3 px-4 text-end">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            speakMarketText(rowSpeechId, rowSpeechText);
                                          }}
                                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap border ${
                                            isSpeakingRow
                                              ? 'bg-red-600 text-white border-red-600'
                                              : 'bg-amber-50 hover:bg-amber-100 text-[#052E1C] border-amber-300/80'
                                          }`}
                                        >
                                          {isSpeakingRow ? (
                                            <>
                                              <Square className="w-2.5 h-2.5 fill-white shrink-0" />
                                              <span>{isAr ? 'إيقاف' : 'Stop'}</span>
                                            </>
                                          ) : (
                                            <>
                                              <Volume2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                              <span>{isAr ? 'استمع' : 'Listen'}</span>
                                            </>
                                          )}
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Table Footer with Admin Sync Info */}
            <div className="px-4 sm:px-5 py-3 bg-[#052E1C]/[0.03] border-t border-[#052E1C]/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#052E1C]/65">
              <span>
                {sheetLastSynced
                  ? isAr
                    ? `آخر مزامنة مع Google Sheets: ${sheetLastSynced} · إجمالي السجلات الموحدة: ${enrichedSheetRows.length}`
                    : `Last Google Sheets sync: ${sheetLastSynced} · Unified rows: ${enrichedSheetRows.length}`
                  : isAr
                    ? `إجمالي السجلات الموحدة (البيانات اليدوية والإدارة أولوية عليا): ${enrichedSheetRows.length}`
                    : `Unified price records (manual/admin priority): ${enrichedSheetRows.length}`}
              </span>
              {priceBoardRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPriceModalOpen(true)}
                  className="font-bold text-[#052E1C] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>
                    {isAr
                      ? `تحديث أسعار ${selectedGovLabel}`
                      : `Update ${selectedGovLabel} Prices`}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: FARMER OFFERS (FOR SALE) */}
        {activeTab === 'offers' && (
          <div className="space-y-4">
            {tts.errorMsg && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-300/80 text-xs font-semibold text-amber-900 flex items-start justify-between gap-2">
                <span>{tts.errorMsg}</span>
                <button
                  type="button"
                  onClick={() => tts.clearError()}
                  className="text-amber-800 hover:text-amber-950 cursor-pointer shrink-0"
                  aria-label={isAr ? 'إغلاق التنبيه' : 'Dismiss'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={cropFilter}
                  onChange={(e) => setCropFilter(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-[#052E1C]/20 bg-white text-xs font-bold text-[#052E1C]"
                >
                  <option value="all">{isAr ? 'جميع المحاصيل' : 'All Crops'}</option>
                  {filterCropOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isAr ? c.ar : c.en}
                    </option>
                  ))}
                </select>
                <span className="text-xs font-semibold text-[#052E1C]/65 font-mono-tabular">
                  {isAr
                    ? `${farmerOffers.length} عرض معتمد للبيع`
                    : `${farmerOffers.length} approved offers`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleOpenForm('supply_harvest')}
                className="px-3.5 py-2 rounded-lg gloss-emerald text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAr ? 'أضف عرض محصولك' : 'Post Your Offer'}</span>
              </button>
            </div>

            {farmerOffers.length === 0 ? (
              <div className="bg-[#FBF9F5] border border-[#052E1C]/10 rounded-2xl p-10 text-center">
                <PackageCheck className="w-9 h-9 text-emerald-700 mx-auto mb-2.5" />
                <p className="text-sm font-extrabold text-[#052E1C]">
                  {isAr
                    ? 'لا توجد عروض مزارعين معتمدة مطابقة لخيارات التصفية الحالية.'
                    : 'No approved farmer offers match the selected filters.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {farmerOffers.map(renderListingCard)}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: MERCHANT PORTAL (WANTED TO BUY) */}
        {activeTab === 'merchants' && (
          <div className="space-y-4">
            {tts.errorMsg && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-300/80 text-xs font-semibold text-amber-900 flex items-start justify-between gap-2">
                <span>{tts.errorMsg}</span>
                <button
                  type="button"
                  onClick={() => tts.clearError()}
                  className="text-amber-800 hover:text-amber-950 cursor-pointer shrink-0"
                  aria-label={isAr ? 'إغلاق التنبيه' : 'Dismiss'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <div className="p-4 rounded-xl bg-amber-50/75 border border-amber-300/70 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-[#052E1C]">
                <BadgeCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <p className="leading-relaxed font-semibold">
                  {canPostMerchantDemand
                    ? isAr
                      ? 'حسابك مؤهل لنشر طلبات الشراء بالجملة في بوابة التجار. يُحفظ كل طلب بحالة «بانتظار الاعتماد» وتراجعه المشرفة العليا قبل عرضه للمزارعين.'
                      : 'Your account can submit wholesale buy requests. All new requests are reviewed by Super Admin before publishing.'
                    : isAr
                      ? 'نشر طلبات الشراء بالجملة متاح للتجار المعتمدين فقط. إذا كنت تاجراً أو مشترياً بالجملة، اختر دور «تاجر زراعي / مشتري بالجملة» عند التسجيل ليُعتمد حسابك من الإدارة.'
                      : 'Posting wholesale buy requests is exclusive to approved Wholesale Merchants.'}
                </p>
              </div>
              {canPostMerchantDemand ? (
                <button
                  type="button"
                  onClick={() => {
                    playActionConfirmTone();
                    handleOpenForm('factory_demand');
                  }}
                  className="px-4 py-2 rounded-lg bg-[#052E1C] text-amber-300 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Store className="w-4 h-4" />
                  <span>{isAr ? 'نشر طلب شراء جديد' : 'New Buy Request'}</span>
                </button>
              ) : !user ? (
                <button
                  type="button"
                  onClick={onRequireSignIn}
                  className="px-3.5 py-2 rounded-lg bg-[#052E1C] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  {isAr ? 'تسجيل حساب تاجر' : 'Register as Merchant'}
                </button>
              ) : null}
            </div>

            {merchantRequests.length === 0 ? (
              <div className="bg-[#FBF9F5] border border-[#052E1C]/10 rounded-2xl p-10 text-center">
                <Store className="w-9 h-9 text-[#052E1C]/60 mx-auto mb-2.5" />
                <p className="text-sm font-extrabold text-[#052E1C]">
                  {isAr
                    ? 'لا توجد طلبات شراء معتمدة من التجار حالياً ضمن هذا الفلتر.'
                    : 'No approved merchant buy requests match the selected filters.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {merchantRequests.map(renderListingCard)}
              </div>
            )}
          </div>
        )}

        {/* Public Market Activity Chart (Active vs Closed by Governorate + Monthly KPI) */}
        <PublicMarketActivityChart lang={lang} activity={dealActivity} />
      </div>

      <PeakSeasonOrderModal
        lang={lang}
        isOpen={Boolean(orderModalCtx)}
        initialContext={orderModalCtx}
        referencePrices={referencePrices}
        shippingRatesCsvUrl={shippingRatesCsvUrl || undefined}
        exchangeRateSyp={exchangeRateSyp}
        transportPartners={transportPartners}
        canAccessDetailedOrder={canPostMerchantDemand}
        onClose={() => setOrderModalCtx(null)}
      />

      <PredictiveReportModal
        isOpen={reportModalOpen}
        lang={lang}
        defaultGovernorateId={selectedGovId}
        adminWhatsappPhone={adminWhatsappPhone}
        onClose={() => setReportModalOpen(false)}
      />

      <MarketPriceUpdateModal
        isOpen={priceModalOpen}
        lang={lang}
        isSuperAdmin={effectiveAdminMode}
        defaultGovId={govFilter}
        defaultCropId={
          ALL_SEASONAL_CROP_GROUPS.find((g) => g.id === trendGroupId)?.defaultCropId || 'citrus'
        }
        defaultPrice={activeTrendData.currentPrice}
        referencePrices={referencePrices}
        localPriceHistory={effectivePriceHistory}
        onClose={() => setPriceModalOpen(false)}
        onSaved={(entry, meta) => {
          setSupabasePriceHistory((prev) => {
            const filtered = prev.filter(
              (item) =>
                item.id !== entry.id &&
                !(meta.replacedEntryId && item.id === meta.replacedEntryId)
            );
            return [entry, ...filtered];
          });
          setSupabaseLoaded(true);
          if (!isSupabaseConfigured) {
            if (onSaveManualMarketPrice) {
              onSaveManualMarketPrice(entry, meta.replacedEntryId);
            } else {
              setFallbackLocalPriceHistory(appendLocalPriceHistory(entry, meta.replacedEntryId));
            }
          }
          const matchedGroup =
            matchSeasonalGroup(entry.cropId) ||
            matchSeasonalGroup(entry.cropLabelAr) ||
            OTHER_OFFICIAL_GROUP_DEF;
          setTrendGroupId(matchedGroup.id);
          setExpandedGroups((prev) => ({ ...prev, [matchedGroup.id]: true }));
          const savedGovId = normalizeMarketGovId(entry.governorateId);
          if (govFilter !== 'all' && savedGovId && govFilter !== savedGovId) {
            setGovFilter(savedGovId);
          }
          setPriceSaveBanner(
            isAr
              ? `تم حفظ السعر وتحديث النشرة بنجاح — ${getGovernorateById(savedGovId || entry.governorateId).nameAr} · ${entry.cropLabelAr} (${entry.priceAvg.toLocaleString('en-US')} ل.س/كغ · ${entry.updatedDate})`
              : `Price saved and bulletin updated successfully — ${getGovernorateById(savedGovId || entry.governorateId).nameEn} (${entry.priceAvg.toLocaleString('en-US')} SYP/kg · ${entry.updatedDate})`
          );
        }}
      />

      {/* Manage Feedback Toast Banner */}
      {manageFeedback && (
        <div className="fixed bottom-5 end-5 z-[75] max-w-sm px-4 py-3 rounded-xl bg-[#052E1C] text-emerald-100 border border-emerald-400/50 shadow-xl flex items-center justify-between gap-3 text-xs font-bold">
          <span>{manageFeedback}</span>
          <button
            type="button"
            onClick={() => setManageFeedback('')}
            className="text-white/75 hover:text-white cursor-pointer"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Edit Market Listing Modal (Admin / Owner only) */}
      {editingListing && (
        <div className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#052E1C]/15 max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-[#052E1C]">
                  {isAr ? 'تعديل بيانات العرض' : 'Edit Market Listing'}
                </h3>
                <p className="text-xs text-[#052E1C]/65 mt-0.5">
                  {editingListing.sellerName} · {getExchangeCropMeta(editingListing.crop)[isAr ? 'ar' : 'en']}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingListing(null)}
                className="p-1 rounded-lg hover:bg-[#F3EFE6] text-[#052E1C]/70 cursor-pointer"
                aria-label={isAr ? 'إغلاق' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveListingEdit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1">
                  {isAr ? 'السعر (ل.س جديدة / كغ)' : 'Price (New SYP / kg)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={editPriceSyp}
                  onChange={(e) => setEditPriceSyp(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular text-[#052E1C]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1">
                  {isAr ? 'الكمية (طن)' : 'Quantity (Tons)'}
                </label>
                <input
                  type="number"
                  min={0.01}
                  step={0.01}
                  required
                  value={editQtyTons}
                  onChange={(e) => setEditQtyTons(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular text-[#052E1C]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1">
                  {isAr ? 'المحافظة' : 'Governorate'}
                </label>
                <select
                  value={editGovId}
                  onChange={(e) => setEditGovId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-bold text-[#052E1C]"
                >
                  {SYRIA_GOVERNORATES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {isAr ? g.nameAr : g.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1">
                  {isAr ? 'حالة العرض' : 'Offer Status'}
                </label>
                <select
                  value={editOfferStatus}
                  onChange={(e) => setEditOfferStatus(e.target.value as MarketOfferStatus)}
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-bold text-[#052E1C]"
                >
                  <option value="available">{isAr ? '🟢 متاحة (available)' : '🟢 Available'}</option>
                  <option value="negotiating">{isAr ? '🟠 قيد التفاوض (negotiating)' : '🟠 Negotiating'}</option>
                  <option value="closed">{isAr ? '🔒 مغلقة (closed)' : '🔒 Closed'}</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingListing(null)}
                  className="px-4 py-2 rounded-lg border border-[#052E1C]/20 text-xs font-bold text-[#052E1C] cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-4 py-2 rounded-lg gloss-emerald text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {editSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isAr ? 'حفظ التعديلات في Supabase' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Listing Confirmation Modal */}
      {deletingListing && (
        <div className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-red-200 max-w-sm w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-extrabold text-red-900">
              {isAr ? 'تأكيد حذف العرض' : 'Confirm Delete Listing'}
            </h3>
            <p className="text-xs text-[#052E1C]/80 leading-relaxed">
              {isAr
                ? `هل أنت متأكد من حذف عرض "${deletingListing.sellerName}" (${getExchangeCropMeta(deletingListing.crop).ar}) نهائياً من جدول market_listings في Supabase؟`
                : `Are you sure you want to permanently delete "${deletingListing.sellerName}" (${getExchangeCropMeta(deletingListing.crop).en}) from Supabase market_listings?`}
            </p>
            {deleteError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
                {deleteError}
              </div>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingListing(null)}
                className="px-4 py-2 rounded-lg border border-[#052E1C]/20 text-xs font-bold text-[#052E1C] cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteListing()}
                disabled={deleteBusy}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deleteBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isAr ? 'تأكيد الحذف' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
