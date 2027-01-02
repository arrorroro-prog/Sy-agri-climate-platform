import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  BarChart3,
  BellPlus,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Database,
  Download,
  Droplets,
  ExternalLink,
  Factory,
  Globe,
  MapPin,
  MessageSquareText,
  Pencil,
  QrCode,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Sprout,
  Star,
  Sun,
  Trash2,
  Truck,
  UserCheck,
  UserMinus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdBookingRequestRecord,
  ApprovedRoleRecord,
  ChatThreadRecord,
  CoverageScope,
  DailyClimatePoint,
  DataHubConfigRecord,
  DealTicketRecord,
  ElsoLeadRecord,
  EntityType,
  FinancialRecord,
  Language,
  MarketListingRecord,
  MarketOrderRecord,
  PartnerAlertRecord,
  PartnerCommissionRecord,
  PartnerEfficiencyRating,
  PartnerJoinRequestRecord,
  PartnerJoinRequestStatus,
  ProfileUpdateRequestRecord,
  ReferencePriceRecord,
  RegistrationRecord,
  SeasonalMissionRecord,
  SponsoredBannerRecord,
  StaffTeamRole,
  TransportPartnerOption,
  UserProfileRecord,
  VisitorFeedbackRecord,
  VisitorSessionRecord,
  VisitorTrafficSource,
} from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import {
  UNIFIED_PARTNER_CATEGORIES,
  getCoverageScopeLabel,
  getPartnerCategoryMeta,
  normalizeCategoryId,
  resolveOptionalGpsCoordinates,
} from '../data/partnerCategories';
import {
  buildPredictiveRecommendation,
  fetchGovernorateForecast,
  getFrostPreventiveGuidance,
} from '../services/climateService';
import {
  OperationType,
  SUPER_ADMIN_TITLE_AR,
  SUPER_ADMIN_TITLE_EN,
  SUPER_ADMIN_UID,
  auth,
  db,
  handleFirestoreError,
  resolveAccountDisplayName,
  sanitizeText,
} from '../firebase';
import {
  TRAFFIC_SOURCE_LABELS,
  VISITOR_ACTION_LABELS,
} from '../utils/visitorAnalytics';
import { AdminActivityChart } from './AdminActivityChart';
import { AdminElsoLeadsTab } from './AdminElsoLeadsTab';
import { AdminFinanceTab } from './AdminFinanceTab';
import { AdminMarketTab } from './AdminMarketTab';
import { AdminQuickMarketingKit } from './AdminQuickMarketingKit';
import { AdminQuickMerchantTool } from './AdminQuickMerchantTool';
import { AdminVerifiedMerchantsPanel } from './AdminVerifiedMerchantsPanel';
import { AdminSponsoredBannersSection } from './AdminSponsoredBannersSection';
import { PartnerGpsCoverageFields } from './PartnerGpsCoverageFields';
import { AdminEditRegistrationModal } from './AdminEditRegistrationModal';
import { AdminPartnerAlertModal } from './AdminPartnerAlertModal';
import { SeasonalMissionsPanel } from './SeasonalMissionsPanel';
import { DEFAULT_SHIPPING_RATES_CSV_URL } from '../utils/shippingRatesCsv';
import { downloadCsvUtf8Bom, getDamascusDateStamp } from '../utils/csvExport';
import {
  buildPhoneRegistryPayload,
  computePhoneHash,
  formatAreaDunams,
  normalizeSyrianPhone,
} from '../utils/phoneRegistry';
import { PortalAccessGrant } from './AuthorizedAccessPortalModal';
import { AccreditationRequestsReviewPanel } from './AccreditationRequestsReviewPanel';
import { MarketPriceHistoryEntry } from '../utils/marketSeasonalConfig';

interface SuperAdminConsoleProps {
  lang: Language;
  registrations: RegistrationRecord[];
  registeredUsers?: UserProfileRecord[];
  financialRecords?: FinancialRecord[];
  partnerCommissions?: PartnerCommissionRecord[];
  partnerAlerts?: PartnerAlertRecord[];
  partnerJoinRequests?: PartnerJoinRequestRecord[];
  profileUpdateRequests?: ProfileUpdateRequestRecord[];
  allApprovedRoles?: ApprovedRoleRecord[];
  elsoLeads?: ElsoLeadRecord[];
  dealTickets?: DealTicketRecord[];
  sponsoredBanners?: SponsoredBannerRecord[];
  adBookingRequests?: AdBookingRequestRecord[];
  usersLoading?: boolean;
  onRefreshUsers?: () => void;
  marketListings: MarketListingRecord[];
  onListingsChanged?: () => void;
  referencePrices?: ReferencePriceRecord[];
  localPriceHistory?: MarketPriceHistoryEntry[];
  onSaveManualMarketPrice?: (entry: MarketPriceHistoryEntry, replaceEntryId?: string) => void;
  onDeleteManualMarketPrice?: (match: {
    docId?: string;
    historyId?: string;
    governorateId?: string;
    cropId?: string;
  }) => void;
  marketOrders?: MarketOrderRecord[];
  chatThreads: ChatThreadRecord[];
  dataHubConfig: DataHubConfigRecord;
  visitorSessions?: VisitorSessionRecord[];
  visitorFeedback?: VisitorFeedbackRecord[];
  lastNewVisitorEvent?: { governorateId: string; arrivedAtMs: number } | null;
  onVisitorRadarCleared?: () => void;
  onOpenChatDrawer: () => void;
  embedded?: boolean;
  seasonalMissions?: SeasonalMissionRecord[];
  transportPartners?: TransportPartnerOption[];
  portalGrant?: PortalAccessGrant | null;
  onRequestPortalUnlock?: () => void;
}

function getDamascusDayKey(date = new Date()): string {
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

function formatDamascusDateTime(val: unknown, isAr: boolean): string {
  const ms = getTimestampMs(val);
  if (!ms) return isAr ? 'الآن' : 'Just now';
  return new Intl.DateTimeFormat(isAr ? 'ar-SY-u-nu-latn' : 'en-GB', {
    timeZone: 'Asia/Damascus',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ms));
}

export const SuperAdminConsole: React.FC<SuperAdminConsoleProps> = ({
  lang,
  registrations,
  registeredUsers = [],
  financialRecords = [],
  partnerCommissions = [],
  partnerAlerts = [],
  partnerJoinRequests = [],
  profileUpdateRequests = [],
  allApprovedRoles = [],
  elsoLeads = [],
  dealTickets = [],
  sponsoredBanners = [],
  adBookingRequests = [],
  usersLoading = false,
  onRefreshUsers,
  marketListings,
  onListingsChanged,
  referencePrices = [],
  localPriceHistory = [],
  onSaveManualMarketPrice,
  onDeleteManualMarketPrice,
  marketOrders = [],
  chatThreads,
  dataHubConfig,
  visitorSessions = [],
  visitorFeedback = [],
  lastNewVisitorEvent = null,
  onVisitorRadarCleared,
  onOpenChatDrawer,
  embedded = false,
  seasonalMissions = [],
  transportPartners = [],
  portalGrant = null,
  onRequestPortalUnlock,
}) => {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<
    | 'registrations'
    | 'join_requests'
    | 'users'
    | 'elso'
    | 'finance'
    | 'market'
    | 'alerts'
    | 'datahub'
    | 'chats'
  >('registrations');
  const [statusMsg, setStatusMsg] = useState('');
  const [commissionDrafts, setCommissionDrafts] = useState<Record<string, string>>({});
  const [marketerDrafts, setMarketerDrafts] = useState<Record<string, string>>({});
  const [followUpDrafts, setFollowUpDrafts] = useState<Record<string, string>>({});
  const [renewalDateDrafts, setRenewalDateDrafts] = useState<Record<string, string>>({});
  const [savingCrmRegId, setSavingCrmRegId] = useState<string | null>(null);
  const [expandedGeoRegId, setExpandedGeoRegId] = useState<string | null>(null);
  const [categoryDrafts, setCategoryDrafts] = useState<Record<string, EntityType>>({});
  const [coverageDrafts, setCoverageDrafts] = useState<Record<string, CoverageScope>>({});
  const [latDrafts, setLatDrafts] = useState<Record<string, string>>({});
  const [lngDrafts, setLngDrafts] = useState<Record<string, string>>({});
  const [savingGeoRegId, setSavingGeoRegId] = useState<string | null>(null);
  const [verifyingRegId, setVerifyingRegId] = useState<string | null>(null);
  const [approvingRegId, setApprovingRegId] = useState<string | null>(null);
  const [staffUpdatingUid, setStaffUpdatingUid] = useState<string | null>(null);
  const [govChartFilter, setGovChartFilter] = useState<'approved' | 'all'>('approved');
  const [hoveredGovId, setHoveredGovId] = useState<string | null>(null);
  const [radarAlertActive, setRadarAlertActive] = useState(false);
  const [confirmResetVisits, setConfirmResetVisits] = useState(false);
  const [resettingVisits, setResettingVisits] = useState(false);
  const [editingReg, setEditingReg] = useState<RegistrationRecord | null>(null);
  const [deletingReg, setDeletingReg] = useState<RegistrationRecord | null>(null);
  const [deletingRegBusy, setDeletingRegBusy] = useState(false);
  const [alertTargetReg, setAlertTargetReg] = useState<RegistrationRecord | null>(null);
  const [savingRatingRegId, setSavingRatingRegId] = useState<string | null>(null);
  const [movingPendingRegId, setMovingPendingRegId] = useState<string | null>(null);
  const [syncingPhoneIndex, setSyncingPhoneIndex] = useState(false);

  useEffect(() => {
    if (!deletingReg) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingRegBusy) setDeletingReg(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deletingReg, deletingRegBusy]);

  const handleConfirmDeleteRegistration = async () => {
    if (!deletingReg || deletingRegBusy) return;
    const target = deletingReg;
    setDeletingRegBusy(true);
    try {
      const normalizedPhone = normalizeSyrianPhone(target.phone);
      const phoneHash = await computePhoneHash(target.phone);
      const hasOtherWithSamePhone = normalizedPhone
        ? registrations.some(
            (r) =>
              r.id !== target.id &&
              normalizeSyrianPhone(r.phone) === normalizedPhone
          )
        : false;

      const batch = writeBatch(db);
      batch.delete(doc(db, 'registrations', target.id));
      batch.delete(doc(db, 'mapMarkers', target.id));
      batch.delete(doc(db, 'solarProviders', target.id));
      batch.delete(doc(db, 'partnerCommissions', target.id));

      if (phoneHash && !hasOtherWithSamePhone) {
        batch.delete(doc(db, 'phoneRegistry', phoneHash));
        const pendingMatch = pendingUpdateByNormPhone.get(normalizedPhone);
        if (pendingMatch) {
          batch.delete(doc(db, 'profileUpdateRequests', pendingMatch.id));
        }
      }

      await batch.commit();

      if (editingReg?.id === target.id) {
        setEditingReg(null);
      }
      setDeletingReg(null);
      setStatusMsg(
        isAr
          ? `تم حذف سجل «${target.fullName}» نهائياً وإزالة بصمة رقم هاتفه وتحديث الخريطة والإحصائيات بنجاح.`
          : `Permanently deleted ${target.fullName}, cleared phone hash, and updated map & statistics.`
      );
    } catch (error) {
      setStatusMsg(
        isAr
          ? `تعذر حذف سجل «${target.fullName}» حالياً. يرجى المحاولة مرة أخرى.`
          : `Could not delete ${target.fullName} right now. Please try again.`
      );
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `registrations/${target.id}`
      );
    } finally {
      setDeletingRegBusy(false);
    }
  };

  const pendingUpdateByNormPhone = useMemo(() => {
    const map = new Map<string, ProfileUpdateRequestRecord>();
    for (const req of profileUpdateRequests) {
      if (req.status !== 'pending') continue;
      const key = normalizeSyrianPhone(req.phone);
      if (key) map.set(key, req);
    }
    return map;
  }, [profileUpdateRequests]);

  const unmatchedPendingUpdates = useMemo(() => {
    const regPhones = new Set(
      registrations.map((r) => normalizeSyrianPhone(r.phone)).filter(Boolean)
    );
    return profileUpdateRequests.filter(
      (req) =>
        req.status === 'pending' &&
        !regPhones.has(normalizeSyrianPhone(req.phone))
    );
  }, [profileUpdateRequests, registrations]);

  const handleSyncPhoneRegistry = async () => {
    setSyncingPhoneIndex(true);
    try {
      let syncedCount = 0;
      const ops: Array<{ hash: string; payload: ReturnType<typeof buildPhoneRegistryPayload> }> = [];
      const seenHashes = new Set<string>();

      for (const reg of registrations) {
        const hash = await computePhoneHash(reg.phone);
        if (!hash || seenHashes.has(hash)) continue;
        seenHashes.add(hash);
        ops.push({
          hash,
          payload: buildPhoneRegistryPayload({
            phoneHash: hash,
            displayName: reg.fullName,
            areaDunams: reg.areaDunams,
            entityType: reg.entityType,
            governorateId: reg.governorateId,
            sourceType: 'registration',
            sourceId: reg.id,
          }),
        });
      }

      for (const req of partnerJoinRequests) {
        const hash = await computePhoneHash(req.phone);
        if (!hash || seenHashes.has(hash)) continue;
        seenHashes.add(hash);
        ops.push({
          hash,
          payload: buildPhoneRegistryPayload({
            phoneHash: hash,
            displayName: req.fullName,
            areaDunams: 0,
            entityType: req.requestedRole,
            governorateId: req.governorateId,
            sourceType: 'join_request',
            sourceId: req.id,
          }),
        });
      }

      const CHUNK = 400;
      for (let i = 0; i < ops.length; i += CHUNK) {
        const slice = ops.slice(i, i + CHUNK);
        const batch = writeBatch(db);
        for (const item of slice) {
          batch.set(doc(db, 'phoneRegistry', item.hash), item.payload);
        }
        await batch.commit();
        syncedCount += slice.length;
      }

      setStatusMsg(
        isAr
          ? `تمت مزامنة دليل الهواتف المعمّى بنجاح (${syncedCount} سجل) لتفعيل كشف التكرار التلقائي.`
          : `Synced hashed phone registry (${syncedCount} record(s)) for smart duplicate detection.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'phoneRegistry');
    } finally {
      setSyncingPhoneIndex(false);
    }
  };

  const handleDismissProfileUpdate = async (req: ProfileUpdateRequestRecord) => {
    try {
      await updateDoc(doc(db, 'profileUpdateRequests', req.id), {
        status: 'dismissed',
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(
        isAr
          ? `تم إغلاق طلب تحديث «${req.fullName}».`
          : `Dismissed update request for ${req.fullName}.`
      );
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `profileUpdateRequests/${req.id}`
      );
    }
  };

  useEffect(() => {
    if (!lastNewVisitorEvent) {
      setRadarAlertActive(false);
      return;
    }
    const elapsed = Date.now() - lastNewVisitorEvent.arrivedAtMs;
    if (elapsed >= 18000) {
      setRadarAlertActive(false);
      return;
    }
    setRadarAlertActive(true);
    const timer = window.setTimeout(() => setRadarAlertActive(false), 18000 - elapsed);
    return () => window.clearTimeout(timer);
  }, [lastNewVisitorEvent]);

  const visitorRadarStats = useMemo(() => {
    const nowMs = Date.now();
    const todayDayKey = getDamascusDayKey(new Date(nowMs));
    const weekStartDayKey = getDamascusDayKey(new Date(nowMs - 6 * 86_400_000));
    const monthPrefix = todayDayKey.slice(0, 7);

    const todaySessions = visitorSessions.filter((s) => s.dayKey === todayDayKey);
    const weekTotal = visitorSessions.filter(
      (s) => typeof s.dayKey === 'string' && s.dayKey >= weekStartDayKey
    ).length;
    const monthTotal = visitorSessions.filter(
      (s) => typeof s.dayKey === 'string' && s.dayKey.startsWith(monthPrefix)
    ).length;

    const activeCutoffMs = nowMs - 15 * 60 * 1000;
    const activeNow = todaySessions.filter(
      (s) => Math.max(getTimestampMs(s.lastSeenAt), getTimestampMs(s.visitedAt)) >= activeCutoffMs
    );
    const pool = activeNow.length > 0 ? activeNow : todaySessions;

    const counts = new Map<string, { count: number; latestMs: number }>();
    for (const s of pool) {
      const ts = Math.max(getTimestampMs(s.lastSeenAt), getTimestampMs(s.visitedAt));
      const prev = counts.get(s.governorateId);
      if (!prev) {
        counts.set(s.governorateId, { count: 1, latestMs: ts });
      } else {
        counts.set(s.governorateId, {
          count: prev.count + 1,
          latestMs: Math.max(prev.latestMs, ts),
        });
      }
    }

    let topGovId: string | null = null;
    let topCount = 0;
    let topLatestMs = -1;
    for (const [govId, info] of counts.entries()) {
      if (
        info.count > topCount ||
        (info.count === topCount && info.latestMs > topLatestMs)
      ) {
        topGovId = govId;
        topCount = info.count;
        topLatestMs = info.latestMs;
      }
    }

    const sourceCounts = new Map<VisitorTrafficSource, number>();
    let solarCalcCount = 0;
    let irrigationCalcCount = 0;
    let registrationCount = 0;
    let feedbackEngagementCount = 0;

    for (const s of visitorSessions) {
      const src: VisitorTrafficSource = s.trafficSource || 'direct';
      sourceCounts.set(src, (sourceCounts.get(src) || 0) + 1);
      if (s.calculatedSolar) solarCalcCount += 1;
      if (s.calculatedIrrigation) irrigationCalcCount += 1;
      if (s.submittedRegistration) registrationCount += 1;
      if (s.submittedFeedback) feedbackEngagementCount += 1;
    }

    const sourceBreakdown = Array.from(sourceCounts.entries())
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count);

    const recentSessions = [...visitorSessions]
      .sort(
        (a, b) =>
          Math.max(getTimestampMs(b.lastSeenAt), getTimestampMs(b.visitedAt)) -
          Math.max(getTimestampMs(a.lastSeenAt), getTimestampMs(a.visitedAt))
      )
      .slice(0, 15);

    return {
      todayTotal: todaySessions.length,
      weekTotal,
      monthTotal,
      activeNowCount: activeNow.length,
      topGov: topGovId ? getGovernorateById(topGovId) : null,
      topGovCount: topCount,
      sourceBreakdown,
      engagementTotals: {
        solarCalcCount,
        irrigationCalcCount,
        registrationCount,
        feedbackEngagementCount,
      },
      recentSessions,
    };
  }, [visitorSessions]);

  const handleResetTestVisits = async () => {
    setResettingVisits(true);
    try {
      let deletedTotal = 0;
      while (true) {
        const snap = await getDocs(query(collection(db, 'visitorSessions'), limit(400)));
        if (snap.empty) break;
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        deletedTotal += snap.size;
        if (snap.size < 400) break;
      }
      setConfirmResetVisits(false);
      setRadarAlertActive(false);
      onVisitorRadarCleared?.();
      setStatusMsg(
        isAr
          ? `تم تصفير الزيارات التجريبية بنجاح (${deletedTotal} جلسة) — بدأ العد من الصفر للزوار الحقيقيين فقط.`
          : `Reset complete (${deletedTotal} test sessions cleared) — counting live external visitors from zero.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'visitorSessions');
    } finally {
      setResettingVisits(false);
    }
  };

  const feedbackStats = useMemo(() => {
    const valid = visitorFeedback.filter(
      (f) => typeof f.rating === 'number' && f.rating >= 1 && f.rating <= 5
    );
    const totalCount = valid.length;
    const avg =
      totalCount > 0
        ? Number((valid.reduce((acc, f) => acc + f.rating, 0) / totalCount).toFixed(1))
        : 0;
    const sorted = [...valid].sort(
      (a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt)
    );
    const notesCount = sorted.filter((f) => f.note && f.note.trim().length > 0).length;
    return {
      totalCount,
      averageRating: avg,
      notesCount,
      recentItems: sorted.slice(0, 15),
    };
  }, [visitorFeedback]);

  // Broadcast Alert Form
  const [alertGov, setAlertGov] = useState('all');
  const [alertSev, setAlertSev] = useState<'info' | 'warning' | 'alert' | 'success'>('warning');
  const [alertTitleAr, setAlertTitleAr] = useState('');
  const [alertTitleEn, setAlertTitleEn] = useState('');
  const [alertBodyAr, setAlertBodyAr] = useState('');
  const [alertBodyEn, setAlertBodyEn] = useState('');

  // DataHub Config Form
  const [tableauUrl, setTableauUrl] = useState(dataHubConfig.tableauUrl || '');
  const [lookerUrl, setLookerUrl] = useState(dataHubConfig.lookerStudioUrl || '');
  const [sheetsUrl, setSheetsUrl] = useState(dataHubConfig.googleSheetsCsvUrl || '');
  const [marketPricesCsvUrl, setMarketPricesCsvUrl] = useState(
    dataHubConfig.marketPricesCsvUrl || ''
  );
  const [shippingRatesCsvUrl, setShippingRatesCsvUrl] = useState(
    dataHubConfig.shippingRatesCsvUrl || DEFAULT_SHIPPING_RATES_CSV_URL
  );
  const [exchangeRateSyp, setExchangeRateSyp] = useState<string>(
    String(
      typeof dataHubConfig.exchangeRateSyp === 'number' && dataHubConfig.exchangeRateSyp >= 1
        ? dataHubConfig.exchangeRateSyp
        : 145
    )
  );
  const [adminWhatsappPhone, setAdminWhatsappPhone] = useState(
    dataHubConfig.adminWhatsappPhone || ''
  );
  const [colabUrl, setColabUrl] = useState(dataHubConfig.colabNotebookUrl || '');
  const [notesAr, setNotesAr] = useState(dataHubConfig.notesAr || '');
  const [notesEn, setNotesEn] = useState(dataHubConfig.notesEn || '');

  useEffect(() => {
    setMarketPricesCsvUrl(dataHubConfig.marketPricesCsvUrl || '');
  }, [dataHubConfig.marketPricesCsvUrl]);

  useEffect(() => {
    setShippingRatesCsvUrl(
      dataHubConfig.shippingRatesCsvUrl || DEFAULT_SHIPPING_RATES_CSV_URL
    );
  }, [dataHubConfig.shippingRatesCsvUrl]);

  useEffect(() => {
    if (
      typeof dataHubConfig.exchangeRateSyp === 'number' &&
      dataHubConfig.exchangeRateSyp >= 1
    ) {
      setExchangeRateSyp(String(dataHubConfig.exchangeRateSyp));
    }
  }, [dataHubConfig.exchangeRateSyp]);

  useEffect(() => {
    setAdminWhatsappPhone(dataHubConfig.adminWhatsappPhone || '');
  }, [dataHubConfig.adminWhatsappPhone]);

  // High-res 1024x1024 Presentation QR Code
  const PRESENTATION_URL = 'https://sy-agri-climate-platform.pages.dev';
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  // Jury Presentation (?view=jury) Dark-Green QR Modal State
  const [juryQrModalOpen, setJuryQrModalOpen] = useState<boolean>(false);
  const [juryQrDataUrl, setJuryQrDataUrl] = useState<string>('');
  const [juryLinkCopied, setJuryLinkCopied] = useState<boolean>(false);

  const juryPresentationUrl = useMemo(() => {
    try {
      const cleanBase = `${window.location.origin}${window.location.pathname}`;
      return `${cleanBase}?view=jury`;
    } catch {
      return `${PRESENTATION_URL}?view=jury`;
    }
  }, []);

  useEffect(() => {
    if (!juryQrModalOpen) return;
    let active = true;
    QRCode.toDataURL(juryPresentationUrl, {
      width: 1024,
      margin: 4,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#052E1C',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setJuryQrDataUrl(url);
      })
      .catch(() => {
        // Ignore unexpected canvas error
      });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setJuryQrModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      active = false;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [juryQrModalOpen, juryPresentationUrl]);

  const handleCopyJuryUrl = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(juryPresentationUrl);
      } else {
        const ta = document.createElement('textarea');
        ta.value = juryPresentationUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setJuryLinkCopied(true);
      window.setTimeout(() => setJuryLinkCopied(false), 3000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadJuryQrPng = () => {
    if (!juryQrDataUrl) return;
    const link = document.createElement('a');
    link.href = juryQrDataUrl;
    link.download = 'elso-jury-qr.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Smart Marketing Bulletin Scheduler State
  const [bulletinAudience, setBulletinAudience] = useState<
    'all' | 'farmers' | 'engineers' | 'promo'
  >('all');
  const [bulletinText, setBulletinText] = useState<string>('');
  const [bulletinLoading, setBulletinLoading] = useState<boolean>(false);
  const [bulletinCopied, setBulletinCopied] = useState<boolean>(false);
  const [frostAlertCount, setFrostAlertCount] = useState<number>(0);
  const [bulletinUpdatedAt, setBulletinUpdatedAt] = useState<string>('');
  const [govForecastCache, setGovForecastCache] = useState<
    Record<string, { days: DailyClimatePoint[]; source: 'live' | 'model' }>
  >({});

  const buildComprehensiveBulletin = (
    cache: Record<string, { days: DailyClimatePoint[]; source: 'live' | 'model' }>,
    audience: 'all' | 'farmers' | 'engineers' | 'promo'
  ) => {
    const entries = SYRIA_GOVERNORATES.map((gov) => {
      const days = cache[gov.id]?.days ?? [];
      const today = days[0];
      const tomorrow = days[1];
      const frost = getFrostPreventiveGuidance(days);
      const minTemp =
        frost.minTemp ??
        Math.round(8 + (gov.baseSolarKwh - 4.5) * 2.1);
      const rain7d =
        days.length > 0
          ? Number(days.reduce((acc, d) => acc + d.rainMm, 0).toFixed(1))
          : Number((gov.baseRainMm * 2.2).toFixed(1));
      const solarAvg =
        days.length > 0
          ? Number((days.reduce((acc, d) => acc + d.solarKwh, 0) / days.length).toFixed(2))
          : gov.baseSolarKwh;
      const rec = today
        ? buildPredictiveRecommendation(today, tomorrow, gov)
        : null;
      return { gov, frost, minTemp, rain7d, solarAvg, rec };
    });

    const frostAlerts = entries.filter((e) => e.minTemp <= 4).sort((a, b) => a.minTemp - b.minTemp);
    const directFrost = entries.filter((e) => e.minTemp <= 2);
    const topRain = [...entries].sort((a, b) => b.rain7d - a.rain7d).slice(0, 3);
    const topSolar = [...entries].sort((a, b) => b.solarAvg - a.solarAvg).slice(0, 3);
    const coldest = [...entries].sort((a, b) => a.minTemp - b.minTemp).slice(0, 3);

    setFrostAlertCount(frostAlerts.length);

    if (audience === 'promo') {
      if (!isAr) {
        return [
          `🌱 Empower Your Farm with Smart Precision — Free for Every Syrian Farmer & Agronomist!`,
          '',
          `Discover the Syria Smart Agriculture & Climate Forecasting Platform (ELSO) — your integrated digital companion across all 14 Syrian governorates:`,
          `☀️ Accurate Solar Panel & Area Sizing (ELSO): calculate your daily kWh energy, exact 550W solar panel count, and required mounting area (m²) tailored to your crop, well depth, and governorate sunlight.`,
          `❄️ Early Frost Warnings: live 7-day temperature tracking and early alerts before frost nights to protect sensitive crops.`,
          `💧 Smart Drip Irrigation & Fertilization: daily water need calculations (m³/day) synced with ET₀ and rainfall deficit to reduce waste.`,
          `📡 Live Data for All 14 Syrian Governorates: real-time weather and agronomy guidance — 100% free with no sensors or devices required.`,
          '',
          `🔗 Calculate your farm's exact water & solar needs for free in 2 minutes:`,
          PRESENTATION_URL,
          '#المنصات_الزراعية #الزراعة_الذكية #سوريا #ELSO #الطاقة_الشمسية #مزارعي_سوريا',
        ].join('\n');
      }

      return [
        `🌱 مزرعتك أذكى، ومياهك وطاقتك بأمان — مجاناً بالكامل لكل مزارع ومهندس زراعي في سوريا!`,
        '',
        `تعرّف على منظومة الزراعة الذكية والتنبؤ المناخي (ELSO) المصممة خصيصاً لدعم القطاع الزراعي في المحافظات السورية الـ 14:`,
        `☀️ حساب دقيق للألواح الشمسية ومساحة التركيب: احسب احتياجك اليومي من الطاقة الكهربائية (kWh)، عدد ألواح الطاقة الشمسية (550W) المطلوبة بدقة، ومساحة التركيب اللازمة (م²) وفق عمق البئر وسطوع محافظتك.`,
        `❄️ تحذيرات مبكرة من الصقيع: رصد لحظي لدرجات الحرارة الصغرى وتنبيهات استباقية فورية قبل موجات الصقيع لحماية محاصيلك وشتلاتك.`,
        `💧 توصيات ذكية للري بالتنقيط والتسميد: تقدير الاحتياج المائي اليومي (م³/يوم) وتحديد نافذة الضخ والري المثلى وفق التبخر النتحي (ET₀) وعجز الأمطار لتقليل الهدر وزيادة الإنتاج.`,
        `📡 بيانات مناخية حية لجميع المحافظات السورية الـ 14: توقعات جوية وزراعية محدثة مباشرة ومجانية دون الحاجة لأي حساسات أو أجهزة مسبقة.`,
        '',
        `🔗 سجّل بيانات أرضك واحسب احتياج مزرعتك المائي والشمسي مجاناً خلال دقيقتين:`,
        PRESENTATION_URL,
        '#المنصات_الزراعية #الزراعة_الذكية #سوريا #ELSO #الطاقة_الشمسية #الري_الذكي #مزارعي_سوريا',
      ].join('\n');
    }

    const dateLabel = new Intl.DateTimeFormat(isAr ? 'ar-SY-u-nu-latn' : 'en-GB', {
      timeZone: 'Asia/Damascus',
      weekday: 'long',
      year: 'numeric',
      month: isAr ? 'long' : 'short',
      day: 'numeric',
    }).format(new Date());

    if (!isAr) {
      const frostSummary =
        directFrost.length > 0
          ? `Urgent Frost Alert (${directFrost.map((e) => `${e.gov.nameEn} ${e.minTemp}°C`).join(', ')}): run light pre-sunset preventive irrigation and cover sensitive seedlings.`
          : frostAlerts.length > 0
            ? `Frost Precaution (${frostAlerts.map((e) => `${e.gov.nameEn} ${e.minTemp}°C`).join(', ')}): monitor low-lying fields tonight.`
            : `Thermal Range Safe across Syria (coolest 7-day lows: ${coldest.map((e) => `${e.gov.nameEn} ${e.minTemp}°C`).join(', ')}).`;
      const rainSummary = `Rainfall & Irrigation: highest 7-day precipitation in ${topRain.map((e) => `${e.gov.nameEn} (${e.rain7d} mm)`).join(', ')} — pause or adjust drip irrigation schedules accordingly.`;
      const topSolarWindowEn =
        topSolar[0]?.rec?.solarWindowEn ??
        'Optimal Solar Pumping Window: 09:00 AM – 03:30 PM';
      const solarSummary = `Solar & ELSO Sizing: peak irradiance in ${topSolar.map((e) => `${e.gov.nameEn} (${e.solarAvg} kWh/m²)`).join(', ')} — ${topSolarWindowEn} with 180° True South array alignment.`;
      const audienceNote =
        audience === 'engineers'
          ? 'Engineering Brief: calibrated on Open-Meteo ET₀ water deficit, frost thresholds, and ELSO PV/battery sizing.'
          : audience === 'farmers'
            ? 'For Farmers: check your governorate live forecast for free in 2 minutes before watering or spraying.'
            : 'For Syrian Farmers & Agronomists: live climate alerts + ELSO solar & irrigation guidance across 14 governorates.';

      return [
        `🌿 Syria Smart Agri-Climate & ELSO Bulletin (${dateLabel})`,
        audienceNote,
        '',
        `❄️ Frost & Cold Status: ${frostSummary}`,
        `💧 ${rainSummary}`,
        `☀️ ${solarSummary}`,
        '',
        `🔗 Live Governorate Portal: ${PRESENTATION_URL}`,
        '#المنصات_الزراعية #الزراعة_الذكية #سوريا #ELSO',
      ].join('\n');
    }

    const frostSummaryAr =
      directFrost.length > 0
        ? `تحذير صقيع عاجل في (${directFrost.map((e) => `${e.gov.nameAr} ${e.minTemp}°C`).join('، ')}): يُنصح بالري الوقائي الخفيف قبل الغروب وتغطية الشتلات الحساسة وتأجيل التسميد الآزوتي.`
        : frostAlerts.length > 0
          ? `تنبيه صقيع احترازي في (${frostAlerts.map((e) => `${e.gov.nameAr} ${e.minTemp}°C`).join('، ')}): مراقبة المنخفضات الليلية وتجهيز أغطية الحماية.`
          : `الوضع الحراري آمن نسبياً خلال 7 أيام (أدنى الصغرى في: ${coldest.map((e) => `${e.gov.nameAr} ${e.minTemp}°C`).join('، ')}) مع متابعة الرصد الليلي.`;

    const rainSummaryAr = `الأمطار والري: أعلى تراكم مطري متوقع خلال 7 أيام في (${topRain.map((e) => `${e.gov.nameAr} ${e.rain7d} مم`).join('، ')}) — يُوصى بتنظيم الري التكميلي أو إيقافه مؤقتاً في المناطق الماطرة لتوفير المياه والطاقة.`;

    const topSolarWindowAr =
      topSolar[0]?.rec?.solarWindowAr ??
      'نافذة الضخ المثالية 09:00 صباحاً – 03:30 عصراً';
    const solarSummaryAr = `الطاقة الشمسية وحاسبة ELSO: أعلى إشعاع شمسي في (${topSolar.map((e) => `${e.gov.nameAr} ${e.solarAvg} kWh/m²`).join('، ')}) — ${topSolarWindowAr} مع توجيه الألواح 180° جنوباً.`;

    const audienceHeaderAr =
      audience === 'engineers'
        ? '📊 نشرة هندسية وتحليلية للمهندسين الزراعيين وخبراء الطاقة (Open-Meteo + ELSO):'
        : audience === 'farmers'
          ? '🚜 النشرة الإرشادية السريعة لمزارعينا في 14 محافظة سورية:'
          : '🌿 النشرة الزراعية والمناخية الشاملة لـ 14 محافظة سورية (منظومة ELSO):';

    return [
      `${audienceHeaderAr} (${dateLabel})`,
      '',
      `❄️ حالة الصقيع والحماية الحرارية:\n${frostSummaryAr}`,
      '',
      `💧 توصية الأمطار والعجز المائي:\n${rainSummaryAr}`,
      '',
      `☀️ توصية الطاقة الشمسية والضخ (ELSO):\n${solarSummaryAr}`,
      '',
      `🔗 تابع التوقعات الحية لمحافظتك واحسب منظومة مزرعتك مجاناً:\n${PRESENTATION_URL}`,
      '#المنصات_الزراعية #الزراعة_الذكية #سوريا #ELSO',
    ].join('\n');
  };

  const refreshBulletinFromLiveApis = async () => {
    setBulletinLoading(true);
    try {
      const results = await Promise.all(
        SYRIA_GOVERNORATES.map(async (gov) => {
          const res = await fetchGovernorateForecast(gov);
          return [gov.id, res] as const;
        })
      );
      const nextCache: Record<string, { days: DailyClimatePoint[]; source: 'live' | 'model' }> = {};
      for (const [id, res] of results) {
        nextCache[id] = res;
      }
      setGovForecastCache(nextCache);
      setBulletinText(buildComprehensiveBulletin(nextCache, bulletinAudience));
      setBulletinUpdatedAt(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Damascus',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(new Date())
      );
    } finally {
      setBulletinLoading(false);
    }
  };

  useEffect(() => {
    setBulletinText(buildComprehensiveBulletin(govForecastCache, bulletinAudience));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, bulletinAudience]);

  useEffect(() => {
    void refreshBulletinFromLiveApis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCopyComprehensiveBulletin = async () => {
    if (!bulletinText) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(bulletinText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = bulletinText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setBulletinCopied(true);
      setStatusMsg(
        isAr
          ? 'تم نسخ النشرة الشاملة إلى الحافظة — جاهزة للصق الفوري على فيسبوك، لينكدإن، تيليغرام، وإنستغرام.'
          : 'Comprehensive bulletin copied to clipboard — ready to paste on Facebook, LinkedIn, Telegram & Instagram.'
      );
      window.setTimeout(() => setBulletinCopied(false), 3800);
    } catch {
      // Ignore clipboard failures
    }
  };

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(PRESENTATION_URL, {
      width: 1024,
      margin: 4,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        // Ignore unexpected canvas error
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = 'sy-agri-qr.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const commissionByRegId = useMemo(() => {
    const map = new Map<string, PartnerCommissionRecord>();
    for (const c of partnerCommissions) {
      map.set(c.registrationId || c.id, c);
    }
    return map;
  }, [partnerCommissions]);

  const approvedRoleByUid = useMemo(() => {
    const map = new Map<string, ApprovedRoleRecord>();
    for (const r of allApprovedRoles) {
      map.set(r.uid, r);
    }
    return map;
  }, [allApprovedRoles]);

  const todayDamascusIso = useMemo(() => getDamascusDayKey(new Date()), []);

  const getRenewalAlert = (dateStr: string | undefined) => {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return { status: 'none' as const, daysDiff: null as number | null };
    }
    const [ty, tm, td] = todayDamascusIso.split('-').map(Number);
    const [ry, rm, rd] = dateStr.split('-').map(Number);
    const todayUtc = Date.UTC(ty || 2026, (tm || 1) - 1, td || 1);
    const targetUtc = Date.UTC(ry || 2026, (rm || 1) - 1, rd || 1);
    const daysDiff = Math.round((targetUtc - todayUtc) / 86_400_000);
    if (daysDiff < 0) return { status: 'overdue' as const, daysDiff };
    if (daysDiff <= 7) return { status: 'soon' as const, daysDiff };
    return { status: 'upcoming' as const, daysDiff };
  };

  const dueSoonCount = useMemo(() => {
    let count = 0;
    for (const reg of registrations) {
      const comm = commissionByRegId.get(reg.id);
      const alert = getRenewalAlert(comm?.nextRenewalDate);
      if (alert.status === 'overdue' || alert.status === 'soon') {
        count += 1;
      }
    }
    return count;
  }, [registrations, commissionByRegId, todayDamascusIso]);

  const govPartnerDistribution = useMemo(() => {
    const source =
      govChartFilter === 'approved'
        ? registrations.filter((r) => r.status === 'approved')
        : registrations;
    const total = source.length;
    const rows = SYRIA_GOVERNORATES.map((gov) => {
      const matching = source.filter((r) => r.governorateId === gov.id);
      return {
        id: gov.id,
        nameAr: gov.nameAr,
        nameEn: gov.nameEn,
        count: matching.length,
        pct: total > 0 ? (matching.length / total) * 100 : 0,
        names: matching.slice(0, 3).map((r) => r.fullName),
      };
    }).sort((a, b) => b.count - a.count || a.nameAr.localeCompare(b.nameAr, 'ar'));
    const maxCount = Math.max(1, ...rows.map((r) => r.count));
    return { rows, total, maxCount };
  }, [registrations, govChartFilter]);

  const buildCrmPayloadFields = (reg: RegistrationRecord, commRecord?: PartnerCommissionRecord) => {
    const rawMarketer =
      marketerDrafts[reg.id] !== undefined
        ? marketerDrafts[reg.id]
        : commRecord?.marketerName || '';
    const rawFollowUp =
      followUpDrafts[reg.id] !== undefined
        ? followUpDrafts[reg.id]
        : commRecord?.followUpNotes || '';
    const rawRenewal =
      renewalDateDrafts[reg.id] !== undefined
        ? renewalDateDrafts[reg.id]
        : commRecord?.nextRenewalDate || '';
    const validRenewal = /^\d{4}-\d{2}-\d{2}$/.test(rawRenewal.trim()) ? rawRenewal.trim() : '';
    return {
      marketerName: sanitizeText(rawMarketer, 120),
      followUpNotes: sanitizeText(rawFollowUp, 500),
      nextRenewalDate: validRenewal,
      ...(commRecord?.efficiencyRating ? { efficiencyRating: commRecord.efficiencyRating } : {}),
    };
  };

  const handleUpdateEfficiencyRating = async (
    reg: RegistrationRecord,
    nextRating: PartnerEfficiencyRating | ''
  ) => {
    const prev = commissionByRegId.get(reg.id);
    setSavingRatingRegId(reg.id);
    try {
      const payload: Record<string, unknown> = {
        registrationId: reg.id,
        partnerCode: sanitizeText(reg.partnerCode || prev?.partnerCode || '', 32),
        commissionPct: prev ? prev.commissionPct : 0,
        notes: sanitizeText(prev?.notes || '', 300),
        marketerName: sanitizeText(prev?.marketerName || '', 120),
        followUpNotes: sanitizeText(prev?.followUpNotes || '', 500),
        nextRenewalDate: prev?.nextRenewalDate || '',
        updatedAt: serverTimestamp(),
      };
      if (nextRating) {
        payload.efficiencyRating = nextRating;
      }
      await setDoc(doc(db, 'partnerCommissions', reg.id), payload);
      const label =
        nextRating === 'elite'
          ? isAr
            ? 'نخبة'
            : 'Elite'
          : nextRating === 'compliant'
            ? isAr
              ? 'ملتزم'
              : 'Compliant'
            : nextRating === 'watchlist'
              ? isAr
                ? 'تحت المراقبة'
                : 'Under Watch'
              : isAr
                ? 'غير محدد'
                : 'Unrated';
      setStatusMsg(
        isAr
          ? `تم تحديث تقييم الكفاءة السري للشريك «${reg.fullName}» إلى: ${label} (مرئي للإدارة فقط).`
          : `Updated confidential efficiency rating for ${reg.fullName} to: ${label}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `partnerCommissions/${reg.id}`);
    } finally {
      setSavingRatingRegId(null);
    }
  };

  const handleMoveToPending = async (reg: RegistrationRecord) => {
    setMovingPendingRegId(reg.id);
    try {
      await updateDoc(doc(db, 'registrations', reg.id), {
        status: 'pending',
        updatedAt: serverTimestamp(),
      });
      await deleteDoc(doc(db, 'mapMarkers', reg.id)).catch(() => undefined);
      await deleteDoc(doc(db, 'solarProviders', reg.id)).catch(() => undefined);
      setStatusMsg(
        isAr
          ? `تم نقل الشريك «${reg.fullName}» إلى قائمة الانتظار وإيقاف ظهوره على الخريطة العامة لحين إعادة الاعتماد.`
          : `Moved ${reg.fullName} back to the waiting list and removed from public map until re-approved.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `registrations/${reg.id}`);
    } finally {
      setMovingPendingRegId(null);
    }
  };

  const handleSavePartnerCrm = async (reg: RegistrationRecord) => {
    const prev = commissionByRegId.get(reg.id);
    const rawDraftPct =
      commissionDrafts[reg.id] !== undefined
        ? commissionDrafts[reg.id]
        : prev !== undefined
          ? String(prev.commissionPct)
          : '0';
    const parsedPct = rawDraftPct.trim() === '' ? 0 : Number(rawDraftPct);
    if (!Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100) {
      setStatusMsg(
        isAr
          ? 'يرجى إدخال نسبة عمولة صحيحة بين 0 و 100%.'
          : 'Please enter a valid commission rate (0–100%).'
      );
      return;
    }

    const crmFields = buildCrmPayloadFields(reg, prev);
    setSavingCrmRegId(reg.id);
    try {
      await setDoc(doc(db, 'partnerCommissions', reg.id), {
        registrationId: reg.id,
        partnerCode: sanitizeText(reg.partnerCode || prev?.partnerCode || '', 32),
        commissionPct: Number(parsedPct.toFixed(2)),
        notes: sanitizeText(prev?.notes || '', 300),
        ...crmFields,
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(
        isAr
          ? `تم حفظ سجل المتابعة (CRM) والمسوق وتاريخ التجديد للشريك «${reg.fullName}».`
          : `Saved CRM follow-up, marketer, and renewal date for ${reg.fullName}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `partnerCommissions/${reg.id}`);
    } finally {
      setSavingCrmRegId(null);
    }
  };

  const handleExportRegistrationsCsv = () => {
    const headers = [
      'رمز الشريك',
      'الاسم الكامل',
      'الهاتف',
      'البريد الإلكتروني',
      'الفئة الموحّدة',
      'المحافظة',
      'العنوان / البلدة',
      'نطاق التغطية',
      'خط العرض (Lat)',
      'خط الطول (Lng)',
      'المحصول / الاختصاص',
      'المساحة (دونم)',
      'الموسم',
      'نظام الري',
      'حالة الاعتماد',
      'نسبة العمولة السرية (%)',
      'المسوق المسؤول',
      'تاريخ التجديد القادم',
      'ملاحظات CRM',
      'مدخل البيانات',
    ];
    const rows = registrations.map((r) => {
      const gov = getGovernorateById(r.governorateId);
      const catMeta = getPartnerCategoryMeta(r.entityType);
      const comm = commissionByRegId.get(r.id);
      return [
        r.partnerCode || '',
        r.fullName,
        r.phone,
        r.ownerEmail,
        catMeta.labelAr,
        gov.nameAr,
        r.localityAddress,
        getCoverageScopeLabel(r.coverageScope, true),
        typeof r.lat === 'number' ? r.lat.toFixed(5) : '',
        typeof r.lng === 'number' ? r.lng.toFixed(5) : '',
        r.cropOrSpecialty,
        r.areaDunams,
        r.season,
        r.irrigationSystem,
        r.status,
        comm?.commissionPct ?? '',
        comm?.marketerName || '',
        comm?.nextRenewalDate || '',
        comm?.followUpNotes || '',
        r.enteredByName || r.ownerEmail,
      ];
    });
    const count = downloadCsvUtf8Bom(
      `elso-registrations-${getDamascusDateStamp()}.csv`,
      headers,
      rows
    );
    setStatusMsg(
      isAr
        ? `تم تصدير ${count} سجل تسجيل إلى ملف CSV (UTF-8 BOM) متوافق مع Excel و Google Sheets.`
        : `Exported ${count} registrations to UTF-8 BOM CSV.`
    );
  };

  const handleExportJoinRequestsCsv = () => {
    const headers = [
      'الاسم الكامل',
      'الهاتف / الواتساب',
      'الفئة المطلوبة',
      'المحافظة',
      'نطاق التغطية',
      'خط العرض (Lat)',
      'خط الطول (Lng)',
      'الحالة',
      'تاريخ الطلب',
    ];
    const rows = [...partnerJoinRequests]
      .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
      .map((req) => {
        const gov = getGovernorateById(req.governorateId);
        const catMeta = getPartnerCategoryMeta(req.requestedRole);
        return [
          req.fullName,
          req.phone,
          catMeta.labelAr,
          gov.nameAr,
          req.coverageScope ? getCoverageScopeLabel(req.coverageScope, true) : '',
          typeof req.lat === 'number' ? req.lat.toFixed(5) : '',
          typeof req.lng === 'number' ? req.lng.toFixed(5) : '',
          req.status,
          formatDamascusDateTime(req.createdAt, true),
        ];
      });
    const count = downloadCsvUtf8Bom(
      `elso-join-requests-${getDamascusDateStamp()}.csv`,
      headers,
      rows
    );
    setStatusMsg(
      isAr
        ? `تم تصدير ${count} طلب انضمام إلى ملف CSV (UTF-8 BOM) متوافق مع Excel و Google Sheets.`
        : `Exported ${count} join requests to UTF-8 BOM CSV.`
    );
  };

  const handleSavePartnerGeoAndCategory = async (reg: RegistrationRecord) => {
    const nextCategory = categoryDrafts[reg.id] ?? normalizeCategoryId(reg.entityType);
    const nextCoverage: CoverageScope =
      coverageDrafts[reg.id] ?? reg.coverageScope ?? 'governorate';
    const rawLat = latDrafts[reg.id] ?? (typeof reg.lat === 'number' ? String(reg.lat) : '');
    const rawLng = lngDrafts[reg.id] ?? (typeof reg.lng === 'number' ? String(reg.lng) : '');

    const geo = resolveOptionalGpsCoordinates(rawLat, rawLng, reg.governorateId, isAr);
    if (!geo.ok || typeof geo.lat !== 'number' || typeof geo.lng !== 'number') {
      setStatusMsg(geo.error || (isAr ? 'إحداثيات GPS غير صالحة.' : 'Invalid GPS coordinates.'));
      return;
    }

    const existingRole = approvedRoleByUid.get(reg.ownerUid);
    const isStaffEnteredSelf =
      reg.id.startsWith('merchant_proxy_') ||
      reg.ownerUid === SUPER_ADMIN_UID ||
      (Boolean(reg.enteredByUid) && reg.enteredByUid === reg.ownerUid) ||
      (Boolean(auth.currentUser?.uid) && reg.ownerUid === auth.currentUser?.uid) ||
      existingRole?.role === 'data_entry' ||
      existingRole?.role === 'agronomy_lead' ||
      existingRole?.role === 'marketing';

    setSavingGeoRegId(reg.id);
    try {
      const batch = writeBatch(db);
      const regRef = doc(db, 'registrations', reg.id);
      batch.update(regRef, {
        entityType: nextCategory,
        coverageScope: nextCoverage,
        lat: geo.lat,
        lng: geo.lng,
        updatedAt: serverTimestamp(),
      });

      if (reg.status === 'approved') {
        const markerRef = doc(db, 'mapMarkers', reg.id);
        batch.set(
          markerRef,
          {
            registrationId: reg.id,
            ownerUid: reg.ownerUid,
            entityType: nextCategory,
            displayName: sanitizeText(reg.fullName, 120),
            governorateId: reg.governorateId,
            localityAddress: sanitizeText(reg.localityAddress, 200),
            crop: sanitizeText(reg.cropOrSpecialty, 80),
            season: reg.season,
            irrigationSystem: reg.irrigationSystem,
            areaDunams: reg.areaDunams,
            lat: geo.lat,
            lng: geo.lng,
            coverageScope: nextCoverage,
            isActive: true,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        if (!isStaffEnteredSelf) {
          const roleRef = doc(db, 'approvedRoles', reg.ownerUid);
          batch.set(
            roleRef,
            {
              uid: reg.ownerUid,
              role: nextCategory,
              displayName: sanitizeText(reg.fullName, 120),
              governorateId: reg.governorateId,
              grantedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
      }

      await batch.commit();
      setLatDrafts((prev) => ({ ...prev, [reg.id]: String(geo.lat) }));
      setLngDrafts((prev) => ({ ...prev, [reg.id]: String(geo.lng) }));
      const catMeta = getPartnerCategoryMeta(nextCategory);
      setStatusMsg(
        isAr
          ? `تم تحديث تصنيف «${reg.fullName}» إلى (${catMeta.labelAr}) ونطاق التغطية (${getCoverageScopeLabel(nextCoverage, true)}) والإحداثيات (${geo.lat.toFixed(4)}, ${geo.lng.toFixed(4)})${reg.status === 'approved' ? ' ومزامنة الدبوس على الخريطة.' : '.'}`
          : `Updated ${reg.fullName} category (${catMeta.labelEn}), coverage (${getCoverageScopeLabel(nextCoverage, false)}), and GPS coordinates.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `registrations/${reg.id}`);
    } finally {
      setSavingGeoRegId(null);
    }
  };

  const handleVerifyRegistration = async (reg: RegistrationRecord) => {
    const prev = commissionByRegId.get(reg.id);
    const rawDraft = commissionDrafts[reg.id] ?? String(prev?.commissionPct ?? '');
    const parsedPct = Number(rawDraft);
    if (rawDraft.trim() === '' || !Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100) {
      setStatusMsg(
        isAr
          ? 'يرجى إدخال نسبة العمولة المتفق عليها (من 0 إلى 100%) قبل التوثيق.'
          : 'Please enter an agreed commission rate (0–100%) before verifying.'
      );
      return;
    }

    const crmFields = buildCrmPayloadFields(reg, prev);
    setVerifyingRegId(reg.id);
    try {
      const commRef = doc(db, 'partnerCommissions', reg.id);
      const regRef = doc(db, 'registrations', reg.id);
      const batch = writeBatch(db);
      batch.set(commRef, {
        registrationId: reg.id,
        partnerCode: sanitizeText(reg.partnerCode || prev?.partnerCode || '', 32),
        commissionPct: Number(parsedPct.toFixed(2)),
        notes: sanitizeText(prev?.notes || '', 300),
        ...crmFields,
        updatedAt: serverTimestamp(),
      });
      if (reg.status !== 'approved') {
        batch.update(regRef, {
          status: 'verified',
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(regRef, {
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setStatusMsg(
        isAr
          ? `تم توثيق ملف ${reg.fullName} وحفظ نسبة العمولة السرية (${parsedPct.toFixed(2)}%) وبيانات المتابعة للإدارة العليا فقط.`
          : `Verified ${reg.fullName} and stored confidential commission (${parsedPct.toFixed(2)}%).`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'registrations/partnerCommissions');
    } finally {
      setVerifyingRegId(null);
    }
  };

  const handleApproveRegistration = async (reg: RegistrationRecord) => {
    setApprovingRegId(reg.id);
    const regRef = doc(db, 'registrations', reg.id);
    const markerRef = doc(db, 'mapMarkers', reg.id);
    const counterRef = doc(db, 'counters', 'partnerCodeSeq');
    const commRef = doc(db, 'partnerCommissions', reg.id);
    const roleRef = doc(db, 'approvedRoles', reg.ownerUid);
    const notifRef = doc(collection(db, 'notifications'));
    const existingRole = approvedRoleByUid.get(reg.ownerUid);
    const isStaffEnteredSelf =
      reg.id.startsWith('merchant_proxy_') ||
      reg.ownerUid === SUPER_ADMIN_UID ||
      (Boolean(reg.enteredByUid) && reg.enteredByUid === reg.ownerUid) ||
      (Boolean(auth.currentUser?.uid) && reg.ownerUid === auth.currentUser?.uid) ||
      existingRole?.role === 'data_entry' ||
      existingRole?.role === 'agronomy_lead' ||
      existingRole?.role === 'marketing';

    try {
      const issuedCode = await runTransaction(db, async (tx) => {
        const counterSnap = await tx.get(counterRef);
        const commSnap = await tx.get(commRef);

        let partnerCode = reg.partnerCode || '';
        if (!partnerCode) {
          const nextSeq = counterSnap.exists()
            ? Number((counterSnap.data() as { seq?: number }).seq || 0) + 1
            : 1;
          tx.set(counterRef, { seq: nextSeq });
          partnerCode = `ELSO-${String(nextSeq).padStart(3, '0')}`;
        }

        tx.update(regRef, {
          status: 'approved',
          partnerCode,
          approvedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const draftStr = commissionDrafts[reg.id];
        const parsedDraft = draftStr !== undefined && draftStr.trim() !== '' ? Number(draftStr) : null;
        if (commSnap.exists()) {
          const prev = commSnap.data() as Omit<PartnerCommissionRecord, 'id'>;
          const crmFields = buildCrmPayloadFields(reg, { id: reg.id, ...prev });
          tx.set(commRef, {
            registrationId: reg.id,
            partnerCode,
            commissionPct:
              parsedDraft !== null && Number.isFinite(parsedDraft) && parsedDraft >= 0 && parsedDraft <= 100
                ? Number(parsedDraft.toFixed(2))
                : prev.commissionPct,
            notes: sanitizeText(prev.notes || '', 300),
            ...crmFields,
            updatedAt: serverTimestamp(),
          });
        } else {
          const crmFields = buildCrmPayloadFields(reg);
          const hasCrmData =
            Boolean(crmFields.marketerName) ||
            Boolean(crmFields.followUpNotes) ||
            Boolean(crmFields.nextRenewalDate);
          if (
            (parsedDraft !== null &&
              Number.isFinite(parsedDraft) &&
              parsedDraft >= 0 &&
              parsedDraft <= 100) ||
            hasCrmData
          ) {
            tx.set(commRef, {
              registrationId: reg.id,
              partnerCode,
              commissionPct:
                parsedDraft !== null && Number.isFinite(parsedDraft) && parsedDraft >= 0 && parsedDraft <= 100
                  ? Number(parsedDraft.toFixed(2))
                  : 0,
              notes: '',
              ...crmFields,
              updatedAt: serverTimestamp(),
            });
          }
        }

        tx.set(markerRef, {
          registrationId: reg.id,
          ownerUid: reg.ownerUid,
          entityType: reg.entityType,
          displayName: sanitizeText(reg.fullName, 120),
          governorateId: reg.governorateId,
          localityAddress: sanitizeText(reg.localityAddress, 200),
          crop: sanitizeText(reg.cropOrSpecialty, 80),
          season: reg.season,
          irrigationSystem: reg.irrigationSystem,
          areaDunams: reg.areaDunams,
          lat: reg.lat,
          lng: reg.lng,
          ...(reg.coverageScope ? { coverageScope: reg.coverageScope } : {}),
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // CRITICAL: Never overwrite a data_entry staff member's RBAC role when approving a partner they entered!
        if (!isStaffEnteredSelf) {
          tx.set(roleRef, {
            uid: reg.ownerUid,
            role: reg.entityType,
            displayName: sanitizeText(reg.fullName, 120),
            governorateId: reg.governorateId,
            grantedAt: serverTimestamp(),
          });
        }

        if (reg.entityType === 'solar_provider') {
          const solarRef = doc(db, 'solarProviders', reg.id);
          tx.set(solarRef, {
            registrationId: reg.id,
            ownerUid: reg.ownerUid,
            displayName: sanitizeText(reg.fullName, 120),
            governorateId: reg.governorateId,
            localityAddress: sanitizeText(reg.localityAddress, 200),
            specialty: sanitizeText(
              reg.cropOrSpecialty && reg.cropOrSpecialty.length >= 2
                ? reg.cropOrSpecialty
                : 'تنفيذ منظومات طاقة شمسية زراعية',
              80
            ),
            phone: sanitizeText(reg.phone, 32),
            isActive: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const gov = getGovernorateById(reg.governorateId);
        tx.set(notifRef, {
          recipientUid: reg.ownerUid,
          isBroadcast: true,
          severity: 'success',
          governorateId: reg.governorateId,
          titleAr: `اعتماد شريك جديد (${partnerCode}) في ${gov.nameAr}`,
          titleEn: `New Approved Partner (${partnerCode}) in ${gov.nameEn}`,
          bodyAr: `تم اعتماد ${reg.fullName} (${reg.localityAddress}) برمز ${partnerCode} ونشره على المنصة.`,
          bodyEn: `${reg.fullName} (${reg.localityAddress}) approved with code ${partnerCode} and published.`,
          createdAt: serverTimestamp(),
        });

        return partnerCode;
      });

      const regPhoneHash = await computePhoneHash(reg.phone);
      if (regPhoneHash) {
        await setDoc(
          doc(db, 'phoneRegistry', regPhoneHash),
          buildPhoneRegistryPayload({
            phoneHash: regPhoneHash,
            displayName: reg.fullName,
            areaDunams: reg.areaDunams,
            entityType: reg.entityType,
            governorateId: reg.governorateId,
            sourceType: 'registration',
            sourceId: reg.id,
          })
        ).catch(() => undefined);
      }

      if (reg.missionId) {
        const regTons = registrations.reduce((sum, r) => {
          const nextStatus = r.id === reg.id ? 'approved' : r.status;
          return nextStatus === 'approved' && r.missionId === reg.missionId
            ? sum + (Number(r.estimatedTons) || 0)
            : sum;
        }, 0);
        const listTons = marketListings.reduce(
          (sum, l) =>
            l.isApproved && l.missionId === reg.missionId
              ? sum + (Number(l.quantityTons) || 0)
              : sum,
          0
        );
        await updateDoc(doc(db, 'seasonalMissions', reg.missionId), {
          approvedTons: Number((regTons + listTons).toFixed(2)),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }

      setStatusMsg(
        isAr
          ? `تم الاعتماد النهائي لـ ${reg.fullName} وإصدار رمز الشريك الرسمي ${issuedCode} ونشره على المنصة.`
          : `Final approval complete for ${reg.fullName} — issued partner code ${issuedCode}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'registrations/counters/mapMarkers');
    } finally {
      setApprovingRegId(null);
    }
  };

  const handleRejectRegistration = async (reg: RegistrationRecord) => {
    try {
      await updateDoc(doc(db, 'registrations', reg.id), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
      await deleteDoc(doc(db, 'mapMarkers', reg.id)).catch(() => undefined);
      await deleteDoc(doc(db, 'solarProviders', reg.id)).catch(() => undefined);
      if (reg.missionId) {
        const regTons = registrations.reduce((sum, r) => {
          const nextStatus = r.id === reg.id ? 'rejected' : r.status;
          return nextStatus === 'approved' && r.missionId === reg.missionId
            ? sum + (Number(r.estimatedTons) || 0)
            : sum;
        }, 0);
        const listTons = marketListings.reduce(
          (sum, l) =>
            l.isApproved && l.missionId === reg.missionId
              ? sum + (Number(l.quantityTons) || 0)
              : sum,
          0
        );
        await updateDoc(doc(db, 'seasonalMissions', reg.missionId), {
          approvedTons: Number((regTons + listTons).toFixed(2)),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
      setStatusMsg(isAr ? `تم رفض طلب ${reg.fullName}.` : `Rejected ${reg.fullName}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `registrations/${reg.id}`);
    }
  };

  const handleUpdateJoinRequestStatus = async (
    req: PartnerJoinRequestRecord,
    nextStatus: PartnerJoinRequestStatus
  ) => {
    try {
      await updateDoc(doc(db, 'partnerJoinRequests', req.id), {
        status: nextStatus,
      });
      setStatusMsg(
        isAr
          ? `تم تحديث حالة طلب الانضمام السريع لـ ${req.fullName}.`
          : `Updated join request status for ${req.fullName}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `partnerJoinRequests/${req.id}`);
    }
  };

  const handleDeleteJoinRequest = async (req: PartnerJoinRequestRecord) => {
    try {
      await deleteDoc(doc(db, 'partnerJoinRequests', req.id));
      setStatusMsg(
        isAr ? `تم حذف طلب ${req.fullName}.` : `Deleted join request for ${req.fullName}.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `partnerJoinRequests/${req.id}`);
    }
  };

  const handleAssignStaffRole = async (
    u: UserProfileRecord,
    nextRole: StaffTeamRole | ''
  ) => {
    if (u.uid === SUPER_ADMIN_UID) return;
    setStaffUpdatingUid(u.uid);
    try {
      const roleRef = doc(db, 'approvedRoles', u.uid);
      if (!nextRole) {
        await deleteDoc(roleRef);
        setStatusMsg(
          isAr
            ? `تم سحب صلاحية فريق المؤسسة من ${u.displayName || u.email}.`
            : `Revoked organization staff role from ${u.displayName || u.email}.`
        );
      } else {
        await setDoc(roleRef, {
          uid: u.uid,
          role: nextRole,
          displayName: sanitizeText(u.displayName || u.email, 120),
          governorateId: 'damascus',
          grantedAt: serverTimestamp(),
        });
        const label =
          nextRole === 'data_entry'
            ? isAr
              ? 'موظف إدخال البيانات (Data Entry)'
              : 'Data Entry'
            : nextRole === 'agronomy_lead'
              ? isAr
                ? 'المشرف الفني والزراعي (Agronomy Lead)'
                : 'Agronomy Lead'
              : isAr
                ? 'أخصائي الشراكات والتسويق (Marketing)'
                : 'Marketing & Partnerships';
        setStatusMsg(
          isAr
            ? `تم تعيين «${u.displayName || u.email}» بصلاحية: ${label}.`
            : `Assigned ${u.displayName || u.email} role: ${label}.`
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `approvedRoles/${u.uid}`);
    } finally {
      setStaffUpdatingUid(null);
    }
  };

  const handleSendBroadcastAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'notifications'), {
        recipientUid: 'all',
        isBroadcast: true,
        severity: alertSev,
        governorateId: alertGov,
        titleAr: sanitizeText(alertTitleAr || alertTitleEn, 160),
        titleEn: sanitizeText(alertTitleEn || alertTitleAr, 160),
        bodyAr: sanitizeText(alertBodyAr || alertBodyEn, 500),
        bodyEn: sanitizeText(alertBodyEn || alertBodyAr, 500),
        createdAt: serverTimestamp(),
      });
      setAlertTitleAr('');
      setAlertTitleEn('');
      setAlertBodyAr('');
      setAlertBodyEn('');
      setStatusMsg(
        isAr
          ? 'تم إرسال التنبيه الفوري لجميع المستخدمين.'
          : 'Live broadcast alert sent to all users.'
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'notifications');
    }
  };

  const parseSafeExchangeRate = (raw: string | number): number => {
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 1 && n <= 1_000_000) return n;
    return 145;
  };

  const handleSaveDataHub = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeRate = parseSafeExchangeRate(exchangeRateSyp);
    try {
      await setDoc(doc(db, 'appSettings', 'dataHub'), {
        isPublic: true,
        tableauUrl: sanitizeText(tableauUrl, 500),
        lookerStudioUrl: sanitizeText(lookerUrl, 500),
        googleSheetsCsvUrl: sanitizeText(sheetsUrl, 500),
        marketPricesCsvUrl: sanitizeText(marketPricesCsvUrl, 500),
        shippingRatesCsvUrl: sanitizeText(
          shippingRatesCsvUrl || DEFAULT_SHIPPING_RATES_CSV_URL,
          500
        ),
        exchangeRateSyp: safeRate,
        adminWhatsappPhone: sanitizeText(adminWhatsappPhone, 32),
        colabNotebookUrl: sanitizeText(colabUrl, 500),
        notesAr: sanitizeText(notesAr || 'تكامل مباشر مع مركز البيانات', 500),
        notesEn: sanitizeText(notesEn || 'Direct Data Hub integration', 500),
        updatedAt: serverTimestamp(),
      });
      setExchangeRateSyp(String(safeRate));
      setStatusMsg(isAr ? 'تم حفظ روابط مركز البيانات وسعر الصرف بنجاح.' : 'Data Hub settings saved.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appSettings/dataHub');
    }
  };

  const handleSaveMarketPricesCsvUrl = async (nextUrl: string) => {
    const cleanUrl = sanitizeText(nextUrl, 500);
    const safeRate = parseSafeExchangeRate(exchangeRateSyp || dataHubConfig.exchangeRateSyp || 145);
    await setDoc(doc(db, 'appSettings', 'dataHub'), {
      isPublic: true,
      tableauUrl: sanitizeText(tableauUrl || dataHubConfig.tableauUrl || '', 500),
      lookerStudioUrl: sanitizeText(lookerUrl || dataHubConfig.lookerStudioUrl || '', 500),
      googleSheetsCsvUrl: sanitizeText(sheetsUrl || dataHubConfig.googleSheetsCsvUrl || '', 500),
      marketPricesCsvUrl: cleanUrl,
      shippingRatesCsvUrl: sanitizeText(
        shippingRatesCsvUrl || dataHubConfig.shippingRatesCsvUrl || DEFAULT_SHIPPING_RATES_CSV_URL,
        500
      ),
      exchangeRateSyp: safeRate,
      adminWhatsappPhone: sanitizeText(adminWhatsappPhone || dataHubConfig.adminWhatsappPhone || '', 32),
      colabNotebookUrl: sanitizeText(colabUrl || dataHubConfig.colabNotebookUrl || '', 500),
      notesAr: sanitizeText(notesAr || dataHubConfig.notesAr || 'تكامل مباشر مع مركز البيانات', 500),
      notesEn: sanitizeText(notesEn || dataHubConfig.notesEn || 'Direct Data Hub integration', 500),
      updatedAt: serverTimestamp(),
    });
    setMarketPricesCsvUrl(cleanUrl);
    setStatusMsg(
      cleanUrl
        ? isAr
          ? 'تم حفظ رابط جدول أسعار المحاصيل (Google Sheets CSV) وتفعيله فوراً في البورصة.'
          : 'Saved Google Sheets Crop Prices CSV URL and activated live sync.'
        : isAr
          ? 'تم إلغاء ربط رابط Google Sheets والعودة للأسعار المسجلة في المنصة.'
          : 'Cleared Google Sheets CSV URL.'
    );
  };

  const handleSaveExchangeRateSyp = async (nextRate: number) => {
    const safeRate = parseSafeExchangeRate(nextRate);
    try {
      await setDoc(doc(db, 'appSettings', 'dataHub'), {
        isPublic: true,
        tableauUrl: sanitizeText(tableauUrl || dataHubConfig.tableauUrl || '', 500),
        lookerStudioUrl: sanitizeText(lookerUrl || dataHubConfig.lookerStudioUrl || '', 500),
        googleSheetsCsvUrl: sanitizeText(sheetsUrl || dataHubConfig.googleSheetsCsvUrl || '', 500),
        marketPricesCsvUrl: sanitizeText(marketPricesCsvUrl || dataHubConfig.marketPricesCsvUrl || '', 500),
        shippingRatesCsvUrl: sanitizeText(
          shippingRatesCsvUrl || dataHubConfig.shippingRatesCsvUrl || DEFAULT_SHIPPING_RATES_CSV_URL,
          500
        ),
        exchangeRateSyp: safeRate,
        adminWhatsappPhone: sanitizeText(adminWhatsappPhone || dataHubConfig.adminWhatsappPhone || '', 32),
        colabNotebookUrl: sanitizeText(colabUrl || dataHubConfig.colabNotebookUrl || '', 500),
        notesAr: sanitizeText(notesAr || dataHubConfig.notesAr || 'تكامل مباشر مع مركز البيانات', 500),
        notesEn: sanitizeText(notesEn || dataHubConfig.notesEn || 'Direct Data Hub integration', 500),
        updatedAt: serverTimestamp(),
      });
      setExchangeRateSyp(String(safeRate));
      setStatusMsg(
        isAr
          ? `تم اعتماد سعر الصرف (1$ = ${safeRate.toLocaleString('en-US')} ل.س جديدة) وتحديث أسعار باقات الشركاء فوراً.`
          : `Saved global exchange rate ($1 = ${safeRate} New SYP) and synced Partner Packages.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appSettings/dataHub');
    }
  };

  const pendingCount = registrations.filter(
    (r) => r.status === 'pending' || r.status === 'registered' || r.status === 'verified'
  ).length;
  const newJoinRequestsCount = partnerJoinRequests.filter((r) => r.status === 'new').length;
  const dataEntryStaffCount = allApprovedRoles.filter((r) => r.role === 'data_entry').length;

  const registeredOwnerUids = useMemo(
    () => new Set(registrations.map((r) => r.ownerUid)),
    [registrations]
  );

  const sortedRegisteredUsers = useMemo(() => {
    return [...registeredUsers]
      .map((u) => ({
        ...u,
        completed: Boolean(u.hasCompletedRegistration) || registeredOwnerUids.has(u.uid),
      }))
      .sort((a, b) => {
        const diff = getTimestampMs(b.lastLoginAt) - getTimestampMs(a.lastLoginAt);
        if (diff !== 0) return diff;
        return getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt);
      });
  }, [registeredUsers, registeredOwnerUids]);

  const completedUsersCount = sortedRegisteredUsers.filter((u) => u.completed).length;
  const waitingUsersCount = sortedRegisteredUsers.length - completedUsersCount;

  return (
    <section
      id="super-admin-section"
      className={
        embedded
          ? 'bg-[#052E1C] text-white rounded-2xl p-5 sm:p-6 border border-emerald-500/30 shadow-xs'
          : 'py-12 bg-[#052E1C] text-white border-t border-emerald-500/30'
      }
    >
      <div
        className={
          embedded
            ? 'space-y-5'
            : 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8'
        }
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-300 mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>
                {isAr
                  ? `لوحة الإدارة العليا المحمية · ${SUPER_ADMIN_TITLE_AR}`
                  : `Protected Super Admin Console · ${SUPER_ADMIN_TITLE_EN}`}
              </span>
            </div>
            <h2 className="text-2xl font-extrabold text-white">
              {isAr
                ? 'اعتماد المزارعين والصيدليات وإدارة البيانات الوطنية'
                : 'Farmer & Pharmacy Approvals & Data Governance'}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <a
                href="?view=jury"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isAr ? 'فتح عرض لجنة التحكيم (?view=jury)' : 'Open Jury View (?view=jury)'}
                </span>
              </a>
              <button
                type="button"
                onClick={() => setJuryQrModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-[11px] font-bold transition-colors cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>{isAr ? 'رمز QR للعرض' : 'Presentation QR'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 bg-white/10 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('registrations')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'registrations' ? 'gloss-emerald text-white' : 'text-white/75'
              }`}
            >
              <span>
                {isAr
                  ? `إدارة الاعتمادات (${pendingCount})`
                  : `Partners CRM (${pendingCount})`}
              </span>
              {dueSoonCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold font-mono-tabular">
                  {dueSoonCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('join_requests')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'join_requests' ? 'gloss-emerald text-white' : 'text-white/75'
              }`}
            >
              <span>{isAr ? 'طلبات الانضمام السريعة' : 'Quick-Join Leads'}</span>
              {newJoinRequestsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-[#052E1C] text-[10px] font-extrabold font-mono-tabular">
                  {newJoinRequestsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'users' ? 'gloss-emerald text-white' : 'text-white/75'
              }`}
            >
              {isAr
                ? `المستخدمون والموظفون (${sortedRegisteredUsers.length})`
                : `Users & Staff (${sortedRegisteredUsers.length})`}
            </button>
            <button
              type="button"
              onClick={() => setTab('elso')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'elso' ? 'bg-amber-400 text-[#052E1C]' : 'text-emerald-200 hover:text-white'
              }`}
            >
              <span>{isAr ? 'إدارة الصفقات (Deal Tickets)' : 'Deal Tickets & ELSO'}</span>
              {elsoLeads.filter((l) => l.status === 'new').length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-[#052E1C] text-[10px] font-extrabold font-mono-tabular">
                  {elsoLeads.filter((l) => l.status === 'new').length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('finance')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'finance' ? 'bg-amber-400 text-[#052E1C]' : 'text-amber-200/90 hover:text-amber-200'
              }`}
            >
              {isAr ? 'الإدارة المالية والاشتراكات' : 'Finance & Plans'}
            </button>
            <button
              type="button"
              onClick={() => setTab('market')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'market' ? 'gloss-emerald text-white' : 'text-white/75'
              }`}
            >
              <span>{isAr ? 'إدارة البورصة والأسعار' : 'Exchange & Prices'}</span>
              {marketOrders.filter((o) => o.status === 'new').length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-[#052E1C] text-[10px] font-extrabold font-mono-tabular">
                  {marketOrders.filter((o) => o.status === 'new').length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('alerts')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'alerts' ? 'gloss-emerald text-white' : 'text-white/75'
              }`}
            >
              {isAr ? 'بث تنبيه 🔔' : 'Send Alert'}
            </button>
            <button
              type="button"
              onClick={() => setTab('datahub')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'datahub' ? 'gloss-emerald text-white' : 'text-white/75'
              }`}
            >
              {isAr ? 'روابط البيانات' : 'Data Hub URLs'}
            </button>
            <button
              type="button"
              onClick={() => setTab('chats')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'chats' ? 'gloss-emerald text-white' : 'text-white/75'
              }`}
            >
              {isAr ? `المحادثات (${chatThreads.length})` : `Chats (${chatThreads.length})`}
            </button>
          </div>
        </div>

        {/* Dynamic Seasonal Missions & Campaigns (Super Admin full CRUD) */}
        <div className="mb-5">
          <SeasonalMissionsPanel
            lang={lang}
            missions={seasonalMissions}
            isAdmin={true}
            registrations={registrations}
            marketListings={marketListings}
          />
        </div>

        {/* Live Visitor Radar + Weekly/Monthly Counters + Ratings & Visitor Feedback */}
        <div
          className={`mb-5 rounded-2xl border p-4 space-y-4 transition-all duration-300 ${
            radarAlertActive
              ? 'bg-emerald-500/15 border-emerald-400/75 ring-1 ring-emerald-400/50 shadow-md'
              : 'bg-[#042316]/90 border-emerald-400/25'
          }`}
        >
          {/* Row 1: Radar Header + Reset Control + Today / Week / Month / Top Governorate */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/35 shrink-0">
                <Radio className="w-4 h-4 text-emerald-300" />
                <span
                  className="absolute -top-1 -end-1 flex h-3 w-3"
                  aria-label={isAr ? 'مؤشر البث المباشر' : 'Live indicator'}
                >
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 ${
                      radarAlertActive ? 'opacity-90' : 'opacity-65'
                    }`}
                  />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs sm:text-sm font-extrabold text-white">
                    {isAr ? 'رادار الزوار المباشر' : 'Live Visitor Radar'}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                      radarAlertActive
                        ? 'bg-emerald-400 text-[#052E1C] animate-pulse'
                        : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                    }`}
                  >
                    {radarAlertActive && lastNewVisitorEvent
                      ? isAr
                        ? `زائر جديد الآن · ${getGovernorateById(lastNewVisitorEvent.governorateId).nameAr}`
                        : `New Visitor Now · ${getGovernorateById(lastNewVisitorEvent.governorateId).nameEn}`
                      : isAr
                        ? 'رصد الزوار الحقيقيين فقط'
                        : 'Live External Visitors Only'}
                  </span>
                </div>
                <p className="text-[11px] text-white/65 truncate mt-0.5">
                  {isAr
                    ? 'يرصد النطاق الرسمي (pages.dev) فقط — يستثني حساب المشرفة ومعاينة AI Studio'
                    : 'Tracks live sy-agri-climate-platform.pages.dev only · excludes Admin & AI Studio preview'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!confirmResetVisits ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetVisits(true)}
                  disabled={resettingVisits}
                  className="px-2.5 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 text-red-200 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>{isAr ? 'تصفير الزيارات التجريبية' : 'Reset Test Visits'}</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 bg-red-950/80 border border-red-400/40 rounded-lg px-2 py-1">
                  <span className="text-[10px] font-bold text-red-200">
                    {isAr ? 'حذف الكل؟' : 'Clear all?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleResetTestVisits()}
                    disabled={resettingVisits}
                    className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    {resettingVisits
                      ? isAr
                        ? 'جاري...'
                        : '...'
                      : isAr
                        ? 'تأكيد'
                        : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetVisits(false)}
                    disabled={resettingVisits}
                    className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white/80 text-[10px] font-bold cursor-pointer"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-center">
            {/* Today / Week / Month Visit Counters */}
            <div className="xl:col-span-8 grid grid-cols-3 gap-2">
              <div className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/5 border border-white/10 min-w-0">
                <Users className="w-4 h-4 text-emerald-300 shrink-0 hidden sm:block" />
                <div className="min-w-0">
                  <div className="text-[10px] text-white/65 truncate">
                    {isAr ? 'زيارات اليوم' : 'Today'}
                  </div>
                  <div className="text-sm sm:text-base font-extrabold text-white font-mono-tabular flex items-baseline gap-1">
                    <span>{visitorRadarStats.todayTotal}</span>
                    {visitorRadarStats.activeNowCount > 0 && (
                      <span className="text-[10px] font-semibold text-emerald-300">
                        ({visitorRadarStats.activeNowCount})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="px-2.5 py-2 rounded-xl bg-white/5 border border-white/10 min-w-0">
                <div className="text-[10px] text-white/65 truncate">
                  {isAr ? 'زيارات الأسبوع' : 'This Week'}
                </div>
                <div className="text-sm sm:text-base font-extrabold text-emerald-200 font-mono-tabular">
                  {visitorRadarStats.weekTotal}
                </div>
              </div>

              <div className="px-2.5 py-2 rounded-xl bg-white/5 border border-white/10 min-w-0">
                <div className="text-[10px] text-white/65 truncate">
                  {isAr ? 'زيارات الشهر' : 'This Month'}
                </div>
                <div className="text-sm sm:text-base font-extrabold text-amber-200 font-mono-tabular">
                  {visitorRadarStats.monthTotal}
                </div>
              </div>
            </div>

            {/* Top Governorate Now */}
            <div className="xl:col-span-4 flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/5 border border-white/10 min-w-0">
              <MapPin className="w-4 h-4 text-emerald-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] text-white/65">
                  {isAr ? 'المحافظة الأكثر تصفحاً الآن' : 'Top Governorate Now'}
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-emerald-200 truncate">
                  {visitorRadarStats.topGov ? (
                    <>
                      {isAr ? visitorRadarStats.topGov.nameAr : visitorRadarStats.topGov.nameEn}{' '}
                      <span className="font-mono-tabular text-[11px] text-white/75">
                        ({visitorRadarStats.topGovCount}{' '}
                        {isAr ? 'زيارة' : 'visits'})
                      </span>
                    </>
                  ) : isAr ? (
                    'بانتظار الزيارات...'
                  ) : (
                    'Waiting for visits...'
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Row 1.5: Traffic Source (المصدر) + Action/Interest (الاهتمام) & Live External Sessions */}
          <div className="pt-3 border-t border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            {/* Traffic Sources & Interest Summary */}
            <div className="lg:col-span-5 rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-bold text-emerald-200 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-emerald-300" />
                    <span>{isAr ? 'مصادر الزيارات (المصدر)' : 'Traffic Sources'}</span>
                  </span>
                  <span className="text-[10px] font-mono-tabular text-white/60">
                    {visitorSessions.length} {isAr ? 'جلسة' : 'sessions'}
                  </span>
                </div>

                {visitorRadarStats.sourceBreakdown.length === 0 ? (
                  <p className="text-[11px] text-white/55">
                    {isAr
                      ? 'ستظهر مصادر الزوار (فيسبوك، واتساب، رابط مباشر...) عند دخول أول زائر خارجي.'
                      : 'Traffic sources (Facebook, WhatsApp, Direct...) appear when external visitors arrive.'}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {visitorRadarStats.sourceBreakdown.map(({ source, count }) => (
                      <span
                        key={source}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#052E1C]/85 border border-emerald-400/25 text-[11px] font-bold text-white"
                      >
                        <span>
                          {isAr
                            ? TRAFFIC_SOURCE_LABELS[source].ar
                            : TRAFFIC_SOURCE_LABELS[source].en}
                        </span>
                        <span className="font-mono-tabular text-emerald-300">{count}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2.5 border-t border-white/10">
                <div className="text-[11px] font-bold text-amber-200 flex items-center gap-1.5 mb-2">
                  <Compass className="w-3.5 h-3.5 text-amber-300" />
                  <span>{isAr ? 'مؤشرات الاهتمام والتفاعل' : 'Visitor Interests & Actions'}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#052E1C]/75 border border-white/10 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-white/80 truncate">
                      <Sun className="w-3 h-3 text-amber-300 shrink-0" />
                      <span className="truncate">{isAr ? 'حساب الطاقة' : 'Solar Calc'}</span>
                    </span>
                    <span className="font-mono-tabular font-extrabold text-amber-200">
                      {visitorRadarStats.engagementTotals.solarCalcCount}
                    </span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#052E1C]/75 border border-white/10 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-white/80 truncate">
                      <Droplets className="w-3 h-3 text-sky-300 shrink-0" />
                      <span className="truncate">{isAr ? 'تقدير الري' : 'Irrigation'}</span>
                    </span>
                    <span className="font-mono-tabular font-extrabold text-sky-200">
                      {visitorRadarStats.engagementTotals.irrigationCalcCount}
                    </span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#052E1C]/75 border border-white/10 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-white/80 truncate">
                      <Sprout className="w-3 h-3 text-emerald-300 shrink-0" />
                      <span className="truncate">{isAr ? 'تسجيل مزرعة' : 'Farm Reg.'}</span>
                    </span>
                    <span className="font-mono-tabular font-extrabold text-emerald-200">
                      {visitorRadarStats.engagementTotals.registrationCount}
                    </span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#052E1C]/75 border border-white/10 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-white/80 truncate">
                      <Star className="w-3 h-3 text-amber-300 shrink-0" />
                      <span className="truncate">{isAr ? 'تقييم المنصة' : 'Feedback'}</span>
                    </span>
                    <span className="font-mono-tabular font-extrabold text-amber-200">
                      {visitorRadarStats.engagementTotals.feedbackEngagementCount}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Latest External Visitor Sessions Feed (Source + Governorate + Interest) */}
            <div className="lg:col-span-7 rounded-xl bg-white/5 border border-white/10 p-3.5 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-bold text-emerald-200 flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-emerald-300" />
                  <span>
                    {isAr
                      ? 'سجل الزوار الحقيقيين (المصدر · المحافظة · الاهتمام)'
                      : 'External Visitor Activity (Source · Governorate · Interest)'}
                  </span>
                </span>
                <span className="text-[10px] font-mono-tabular text-white/60">
                  {visitorRadarStats.recentSessions.length}
                </span>
              </div>

              {visitorRadarStats.recentSessions.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-5 text-xs text-white/60 text-center">
                  {isAr
                    ? 'بانتظار دخول زوار حقيقيين عبر sy-agri-climate-platform.pages.dev...'
                    : 'Waiting for genuine external visitors on sy-agri-climate-platform.pages.dev...'}
                </div>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-2 pe-1">
                  {visitorRadarStats.recentSessions.map((sess) => {
                    const gov = getGovernorateById(sess.governorateId);
                    const src: VisitorTrafficSource = sess.trafficSource || 'direct';
                    const srcLabel = isAr
                      ? TRAFFIC_SOURCE_LABELS[src].ar
                      : TRAFFIC_SOURCE_LABELS[src].en;
                    const interests: { key: string; label: string; style: string }[] = [];
                    if (sess.calculatedSolar) {
                      interests.push({
                        key: 'solar',
                        label: isAr ? 'طاقة شمسية ELSO' : 'Solar ELSO',
                        style: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
                      });
                    }
                    if (sess.calculatedIrrigation) {
                      interests.push({
                        key: 'irrig',
                        label: isAr ? 'تقدير الري' : 'Irrigation',
                        style: 'bg-sky-500/20 text-sky-200 border-sky-400/30',
                      });
                    }
                    if (sess.submittedRegistration) {
                      interests.push({
                        key: 'reg',
                        label: isAr ? 'سجّل مزرعة' : 'Registered Farm',
                        style: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/35',
                      });
                    }
                    if (sess.submittedFeedback) {
                      interests.push({
                        key: 'fb',
                        label: isAr ? 'أرسل تقييم' : 'Rated Platform',
                        style: 'bg-purple-500/20 text-purple-200 border-purple-400/30',
                      });
                    }
                    if (interests.length === 0) {
                      interests.push({
                        key: 'browse',
                        label: isAr
                          ? VISITOR_ACTION_LABELS.browsing.ar
                          : VISITOR_ACTION_LABELS.browsing.en,
                        style: 'bg-white/10 text-white/75 border-white/15',
                      });
                    }

                    return (
                      <div
                        key={sess.id}
                        className="rounded-lg bg-[#052E1C]/80 border border-white/10 px-3 py-2 flex flex-col gap-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                              {isAr ? gov.nameAr : gov.nameEn}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10 text-white border border-white/15">
                              {isAr ? 'المصدر:' : 'Source:'} {srcLabel}
                              {sess.referrerHost &&
                              sess.referrerHost !== '' &&
                              !sess.referrerHost.startsWith('utm:')
                                ? ` (${sess.referrerHost})`
                                : ''}
                            </span>
                          </div>
                          <span className="text-[10px] text-white/55 font-mono-tabular">
                            {formatDamascusDateTime(sess.lastSeenAt || sess.visitedAt, isAr)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] text-white/55">
                            {isAr ? 'الاهتمام:' : 'Interest:'}
                          </span>
                          {interests.map((item) => (
                            <span
                              key={item.key}
                              className={`text-[10px] font-bold px-2 py-0.5 rounded border ${item.style}`}
                            >
                              {item.label}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Row 2: Overall Star Rating Summary + Latest Visitor Messages */}
          <div className="pt-3 border-t border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            {/* Overall Platform Rating (out of 5 stars) */}
            <div className="lg:col-span-4 rounded-xl bg-white/5 border border-white/10 p-3.5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  <span>{isAr ? 'متوسط التقييم العام' : 'Overall Platform Rating'}</span>
                </span>
                <span className="text-[11px] font-mono-tabular text-white/70">
                  {feedbackStats.totalCount} {isAr ? 'تقييم' : 'ratings'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl sm:text-3xl font-extrabold text-white font-mono-tabular">
                    {feedbackStats.totalCount > 0 ? feedbackStats.averageRating.toFixed(1) : '—'}
                  </span>
                  <span className="text-xs text-white/60 font-mono-tabular">/ 5</span>
                </div>

                <div
                  className="flex items-center gap-0.5"
                  aria-label={
                    isAr
                      ? `متوسط التقييم ${feedbackStats.averageRating} من 5 نجوم`
                      : `Average rating ${feedbackStats.averageRating} out of 5`
                  }
                >
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-4 h-4 ${
                        star <= Math.round(feedbackStats.averageRating)
                          ? 'text-amber-400 fill-amber-400'
                          : 'text-white/20'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <p className="text-[11px] text-white/60 mt-2">
                {feedbackStats.notesCount > 0
                  ? isAr
                    ? `${feedbackStats.notesCount} ملاحظة مكتوبة من المزارعين والزوار`
                    : `${feedbackStats.notesCount} written notes from visitors`
                  : isAr
                    ? 'تقييمات مباشرة من واجهة المزارع بدون تسجيل'
                    : 'Direct ratings from the farmer view'}
              </p>
            </div>

            {/* Latest Visitor Messages & Notes */}
            <div className="lg:col-span-8 rounded-xl bg-white/5 border border-white/10 p-3.5 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-bold text-emerald-200 flex items-center gap-1.5">
                  <MessageSquareText className="w-3.5 h-3.5 text-emerald-300" />
                  <span>
                    {isAr
                      ? 'آخر رسائل وملاحظات الزوار الواردة'
                      : 'Latest Visitor Messages & Notes'}
                  </span>
                </span>
                <span className="text-[10px] text-white/60 font-mono-tabular">
                  {feedbackStats.recentItems.length > 0
                    ? `${feedbackStats.recentItems.length}`
                    : '0'}
                </span>
              </div>

              {feedbackStats.recentItems.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-4 text-xs text-white/60">
                  {isAr
                    ? 'لا توجد تقييمات أو ملاحظات من الزوار حتى الآن.'
                    : 'No visitor ratings or feedback messages yet.'}
                </div>
              ) : (
                <div className="max-h-44 overflow-y-auto space-y-2 pe-1">
                  {feedbackStats.recentItems.map((fb) => {
                    const gov = getGovernorateById(fb.governorateId);
                    const hasNote = fb.note && fb.note.trim().length > 0;
                    return (
                      <div
                        key={fb.id}
                        className="rounded-lg bg-[#052E1C]/80 border border-white/10 px-3 py-2 flex flex-col gap-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  className={`w-3 h-3 ${
                                    star <= fb.rating
                                      ? 'text-amber-400 fill-amber-400'
                                      : 'text-white/20'
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200">
                              {isAr ? gov.nameAr : gov.nameEn}
                            </span>
                          </div>
                          <span className="text-[10px] text-white/55 font-mono-tabular">
                            {formatDamascusDateTime(fb.createdAt, isAr)}
                          </span>
                        </div>
                        <p
                          className={`text-xs leading-relaxed ${
                            hasNote ? 'text-white/90' : 'text-white/50 italic'
                          }`}
                        >
                          {hasNote
                            ? fb.note
                            : isAr
                              ? `تقييم بالنجوم (${fb.rating}/5) بدون ملاحظة مكتوبة`
                              : `Star-only rating (${fb.rating}/5)`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Interactive 7-Day Activity Analytics Chart (visitorSessions, users, registrations) */}
        <AdminActivityChart
          lang={lang}
          visitorSessions={visitorSessions}
          registeredUsers={registeredUsers}
          registrations={registrations}
        />

        {statusMsg && (
          <div className="mb-5 p-3 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-xs font-bold text-emerald-100">
            {statusMsg}
          </div>
        )}

        {/* TAB: 3-STAGE PARTNER APPROVAL PIPELINE (تسجيل -> توثيق -> اعتماد نهائي ELSO-XXX) */}
        {tab === 'registrations' && (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-4 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/80 pb-2 border-b border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/35 text-amber-200 font-bold">
                  {isAr ? '1. تسجيل (الموظف/الإدارة)' : '1. Registered'}
                </span>
                <span className="text-white/40">→</span>
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/35 text-sky-200 font-bold">
                  {isAr ? '2. توثيق + نسبة عمولة سرية %' : '2. Verified + Secret %'}
                </span>
                <span className="text-white/40">→</span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 font-bold">
                  {isAr ? '3. اعتماد نهائي + رمز ELSO-001' : '3. Approved + ELSO-001'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={syncingPhoneIndex}
                  onClick={() => void handleSyncPhoneRegistry()}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 disabled:opacity-50 border border-emerald-400/40 text-emerald-100 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncingPhoneIndex ? 'animate-spin' : ''}`} />
                  <span>
                    {syncingPhoneIndex
                      ? isAr
                        ? 'جاري المزامنة...'
                        : 'Syncing...'
                      : isAr
                        ? 'مزامنة دليل الهواتف'
                        : 'Sync Phone Index'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleExportRegistrationsCsv}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/45 text-amber-100 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{isAr ? 'تصدير إلى CSV (UTF-8 BOM)' : 'Export CSV (UTF-8 BOM)'}</span>
                </button>
                <span className="text-[11px] text-amber-200/90 font-semibold">
                  {isAr
                    ? 'نسب العمولة معزولة وسرية للإدارة العليا فقط ولا يراها موظف إدخال البيانات'
                    : 'Commissions are isolated strictly for Super Admin'}
                </span>
              </div>
            </div>

            {dueSoonCount > 0 && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-400/45 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100">
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    {isAr
                      ? `تنبيه تجديد CRM: يوجد ${dueSoonCount} شريك/شركاء موعد تجديدهم خلال 7 أيام أو متأخر.`
                      : `CRM Renewal Alert: ${dueSoonCount} partner(s) due within 7 days or overdue.`}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-amber-200/90">
                  {isAr ? 'مُبرَزون باللون الكهرماني/الأحمر في الجدول أدناه' : 'Highlighted in the table below'}
                </span>
              </div>
            )}

            {registrations.length === 0 ? (
              <p className="text-sm text-white/70">
                {isAr ? 'لا توجد طلبات مسجلة حالياً.' : 'No registration applications yet.'}
              </p>
            ) : (
              <table className="w-full text-start text-xs sm:text-sm border-collapse min-w-[940px]">
                <thead>
                  <tr className="border-b border-white/15 text-emerald-200">
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الشريك والرمز' : 'Partner & Code'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الدور والمحافظة' : 'Role & Gov'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'المُدخل والتاريخ' : 'Entered By'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'المرحلة' : 'Stage'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'العمولة السرية %' : 'Secret Comm %'}</th>
                    <th className="py-2.5 px-3 text-end">{isAr ? 'إجراءات الإدارة العليا' : 'Admin Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {registrations.map((reg) => {
                    const g = getGovernorateById(reg.governorateId);
                    const commRecord = commissionByRegId.get(reg.id);
                    const commValue =
                      commissionDrafts[reg.id] ??
                      (commRecord ? String(commRecord.commissionPct) : '');
                    const marketerValue =
                      marketerDrafts[reg.id] ?? commRecord?.marketerName ?? '';
                    const followUpValue =
                      followUpDrafts[reg.id] ?? commRecord?.followUpNotes ?? '';
                    const renewalValue =
                      renewalDateDrafts[reg.id] ?? commRecord?.nextRenewalDate ?? '';
                    const renewalAlert = getRenewalAlert(renewalValue);
                    const isDueHighlight =
                      renewalAlert.status === 'overdue' || renewalAlert.status === 'soon';
                    const isVerifying = verifyingRegId === reg.id;
                    const isApproving = approvingRegId === reg.id;
                    const isSavingCrm = savingCrmRegId === reg.id;
                    const isSavingGeo = savingGeoRegId === reg.id;
                    const isGeoExpanded = expandedGeoRegId === reg.id;
                    const catMeta = getPartnerCategoryMeta(reg.entityType);
                    const roleLabel = isAr ? catMeta.labelAr : catMeta.labelEn;
                    const draftCategory =
                      categoryDrafts[reg.id] ?? normalizeCategoryId(reg.entityType);
                    const draftCoverage: CoverageScope =
                      coverageDrafts[reg.id] ?? reg.coverageScope ?? 'governorate';
                    const draftLat =
                      latDrafts[reg.id] ?? (typeof reg.lat === 'number' ? String(reg.lat) : '');
                    const draftLng =
                      lngDrafts[reg.id] ?? (typeof reg.lng === 'number' ? String(reg.lng) : '');

                    const rowTint =
                      renewalAlert.status === 'overdue'
                        ? 'bg-rose-500/[0.08]'
                        : renewalAlert.status === 'soon'
                          ? 'bg-amber-500/[0.07]'
                          : '';

                    const matchedPendingUpdate =
                      pendingUpdateByNormPhone.get(normalizeSyrianPhone(reg.phone)) || null;
                    const efficiencyRating = commRecord?.efficiencyRating;
                    const isSavingRating = savingRatingRegId === reg.id;
                    const isMovingPending = movingPendingRegId === reg.id;
                    const unreadPartnerAlertsCount = partnerAlerts.filter(
                      (a) => a.registrationId === reg.id && !a.acknowledged
                    ).length;

                    return (
                      <React.Fragment key={reg.id}>
                        <tr className={`align-top hover:bg-white/[0.04] ${rowTint}`}>
                          <td className="py-3 px-3">
                            <div className="font-bold text-white flex flex-wrap items-center gap-1.5">
                              <span>{reg.fullName}</span>
                              {reg.partnerCode && (
                                <span
                                  dir="ltr"
                                  className="px-2 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[11px] font-mono-tabular font-bold"
                                >
                                  {reg.partnerCode}
                                </span>
                              )}
                              {reg.status === 'approved' && efficiencyRating && (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${
                                    efficiencyRating === 'elite'
                                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-100'
                                      : efficiencyRating === 'compliant'
                                        ? 'bg-sky-500/20 border-sky-400/55 text-sky-100'
                                        : 'bg-rose-500/30 border-rose-400/70 text-rose-100'
                                  }`}
                                >
                                  {efficiencyRating === 'elite'
                                    ? isAr
                                      ? 'تقييم سري: نخبة'
                                      : 'Secret: Elite'
                                    : efficiencyRating === 'compliant'
                                      ? isAr
                                        ? 'تقييم سري: ملتزم'
                                        : 'Secret: Compliant'
                                      : isAr
                                        ? 'تقييم سري: تحت المراقبة'
                                        : 'Secret: Under Watch'}
                                </span>
                              )}
                              {matchedPendingUpdate && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/25 border border-amber-300/60 text-amber-100 text-[10px] font-extrabold">
                                  <Pencil className="w-3 h-3 shrink-0" />
                                  {isAr ? 'طلب تحديث وارد' : 'Update Requested'}
                                </span>
                              )}
                              {isDueHighlight && (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                                    renewalAlert.status === 'overdue'
                                      ? 'bg-rose-500/25 border border-rose-400/60 text-rose-100'
                                      : 'bg-amber-400/25 border border-amber-300/60 text-amber-100'
                                  }`}
                                >
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  {renewalAlert.status === 'overdue'
                                    ? isAr
                                      ? `متأخر ${Math.abs(renewalAlert.daysDiff || 0)} يوم`
                                      : `Overdue ${Math.abs(renewalAlert.daysDiff || 0)}d`
                                    : renewalAlert.daysDiff === 0
                                      ? isAr
                                        ? 'تجديد اليوم'
                                        : 'Due Today'
                                      : isAr
                                        ? `تجديد خلال ${renewalAlert.daysDiff} يوم`
                                        : `Due in ${renewalAlert.daysDiff}d`}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-white/65 mt-0.5">
                              {reg.cropOrSpecialty} ·{' '}
                              <span dir="ltr" className="font-mono-tabular">{reg.phone}</span>
                              {typeof reg.areaDunams === 'number' && reg.areaDunams > 0 && (
                                <span className="text-emerald-200/90 font-semibold">
                                  {' '}
                                  · {formatAreaDunams(reg.areaDunams)}{' '}
                                  {isAr ? 'دونم' : 'dunams'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-bold ${catMeta.darkBadgeClass}`}
                              >
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: catMeta.color }}
                                />
                                <span>{roleLabel}</span>
                              </span>
                            </div>
                            <div className="text-[11px] text-white/65 mt-1">
                              {isAr ? g.nameAr : g.nameEn} · {reg.localityAddress}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-emerald-200/80">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/8 border border-white/10 font-semibold">
                                <Compass className="w-3 h-3 shrink-0" />
                                {getCoverageScopeLabel(reg.coverageScope, isAr, true)}
                              </span>
                              <span dir="ltr" className="font-mono-tabular text-white/55">
                                {Number(reg.lat).toFixed(4)}, {Number(reg.lng).toFixed(4)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedGeoRegId((prev) => (prev === reg.id ? null : reg.id))
                                }
                                className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 underline underline-offset-2 font-bold cursor-pointer"
                              >
                                <MapPin className="w-3 h-3 shrink-0" />
                                {isGeoExpanded
                                  ? isAr
                                    ? 'إخفاء تعديل الفئة/GPS'
                                    : 'Hide Geo/Role'
                                  : isAr
                                    ? 'تعديل الفئة / GPS'
                                    : 'Edit Role / GPS'}
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-[11px] text-white/75">
                            <div className="font-semibold text-white/90">
                              {reg.enteredByName || reg.ownerEmail}
                            </div>
                            <div className="font-mono-tabular text-white/60 mt-0.5">
                              {formatDamascusDateTime(reg.enteredAt || reg.createdAt, isAr)}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            {reg.status === 'approved' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold whitespace-nowrap">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                {isAr ? '3. معتمد نهائياً' : '3. Approved'}
                              </span>
                            ) : reg.status === 'verified' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[11px] font-bold whitespace-nowrap">
                                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                {isAr ? '2. موثّق' : '2. Verified'}
                              </span>
                            ) : reg.status === 'rejected' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-red-500/20 border border-red-400/40 text-red-200 text-[11px] font-bold whitespace-nowrap">
                                <XCircle className="w-3.5 h-3.5 shrink-0" />
                                {isAr ? 'مرفوض' : 'Rejected'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-bold whitespace-nowrap">
                                {isAr ? '1. مسجّل' : '1. Registered'}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step="0.5"
                                dir="ltr"
                                value={commValue}
                                onChange={(e) =>
                                  setCommissionDrafts((prev) => ({
                                    ...prev,
                                    [reg.id]: e.target.value,
                                  }))
                                }
                                placeholder="%"
                                className="w-20 h-8 px-2 rounded-lg bg-[#042316] border border-amber-400/40 text-white text-xs font-mono-tabular focus:outline-none focus:border-amber-300"
                              />
                              <button
                                type="button"
                                disabled={isVerifying}
                                onClick={() => void handleVerifyRegistration(reg)}
                                className="h-8 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                              >
                                {isVerifying ? '...' : isAr ? 'توثيق' : 'Verify'}
                              </button>
                            </div>
                            {commRecord && (
                              <div className="text-[10px] text-amber-200/90 mt-1 font-mono-tabular">
                                {isAr ? `المحفوظة: ${commRecord.commissionPct}%` : `Saved: ${commRecord.commissionPct}%`}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-end">
                            <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingReg(reg)}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                                  matchedPendingUpdate
                                    ? 'bg-amber-400 hover:bg-amber-300 text-[#052E1C]'
                                    : 'bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-100'
                                }`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>{isAr ? 'تعديل ✏️' : 'Edit'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingReg(reg)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600/25 hover:bg-rose-600/45 border border-rose-400/50 text-rose-100 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{isAr ? 'حذف 🗑️' : 'Delete'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isApproving}
                                onClick={() => void handleApproveRegistration(reg)}
                                className="px-3 py-1.5 rounded-lg gloss-emerald disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>
                                  {isApproving
                                    ? '...'
                                    : reg.status === 'approved'
                                      ? isAr
                                        ? 'تحديث النشر'
                                        : 'Republish'
                                      : isAr
                                        ? 'اعتماد نهائي'
                                        : 'Final Approve'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRejectRegistration(reg)}
                                className="px-2.5 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>{isAr ? 'رفض' : 'Reject'}</span>
                              </button>
                              {reg.status === 'approved' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setAlertTargetReg(reg)}
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/55 text-amber-100 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <BellRing className="w-3.5 h-3.5 shrink-0" />
                                    <span>{isAr ? 'إرسال تنبيه' : 'Send Alert'}</span>
                                    {unreadPartnerAlertsCount > 0 && (
                                      <span className="px-1.5 py-0.2 rounded bg-rose-500 text-white text-[10px] font-mono-tabular">
                                        {unreadPartnerAlertsCount}
                                      </span>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isMovingPending}
                                    onClick={() => void handleMoveToPending(reg)}
                                    className={`px-2.5 py-1.5 rounded-lg disabled:opacity-50 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                                      efficiencyRating === 'watchlist'
                                        ? 'bg-rose-600 hover:bg-rose-500 text-white border border-rose-300/70'
                                        : 'bg-white/10 hover:bg-white/20 border border-white/20 text-amber-100'
                                    }`}
                                    title={
                                      isAr
                                        ? 'نقل الشريك مؤقتاً لقائمة الانتظار وإيقاف ظهوره على الخريطة عند انخفاض الكفاءة'
                                        : 'Move partner back to waiting list and hide from map'
                                    }
                                  >
                                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                    <span>
                                      {isMovingPending
                                        ? '...'
                                        : isAr
                                          ? 'نقل لقائمة الانتظار'
                                          : 'Move to Waitlist'}
                                    </span>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                        {/* Confidential CRM Follow-Up, Marketer & Renewal Row (Super Admin Only) */}
                        <tr className={`${rowTint || 'bg-[#042316]/45'}`}>
                          <td colSpan={6} className="px-3 pb-3 pt-1">
                            <div className="rounded-xl bg-[#042316]/85 border border-white/10 p-2.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                              <div className="md:col-span-3">
                                <label className="block text-[10px] font-bold text-emerald-200 mb-1">
                                  {isAr ? 'المسوق المسؤول (سري)' : 'Assigned Marketer (Secret)'}
                                </label>
                                <input
                                  type="text"
                                  value={marketerValue}
                                  maxLength={120}
                                  onChange={(e) =>
                                    setMarketerDrafts((prev) => ({
                                      ...prev,
                                      [reg.id]: e.target.value,
                                    }))
                                  }
                                  placeholder={isAr ? 'اسم المسوق الميداني...' : 'Marketer name...'}
                                  className="w-full h-8 px-2.5 rounded-lg bg-[#052E1C] border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
                                />
                              </div>

                              <div className="md:col-span-2">
                                <label className="block text-[10px] font-bold text-amber-200 mb-1">
                                  {isAr ? 'تاريخ التجديد القادم' : 'Next Renewal Date'}
                                </label>
                                <input
                                  type="date"
                                  value={renewalValue}
                                  onChange={(e) =>
                                    setRenewalDateDrafts((prev) => ({
                                      ...prev,
                                      [reg.id]: e.target.value,
                                    }))
                                  }
                                  className={`w-full h-8 px-2 rounded-lg bg-[#052E1C] border text-xs font-mono-tabular text-white focus:outline-none ${
                                    renewalAlert.status === 'overdue'
                                      ? 'border-rose-400/80'
                                      : renewalAlert.status === 'soon'
                                        ? 'border-amber-400/80'
                                        : 'border-white/15 focus:border-emerald-400'
                                  }`}
                                />
                              </div>

                              <div className="md:col-span-5">
                                <label className="block text-[10px] font-bold text-emerald-200 mb-1">
                                  {isAr
                                    ? 'ملاحظات المتابعة وسجل CRM (للإدارة العليا فقط)'
                                    : 'CRM Follow-Up Notes (Super Admin Only)'}
                                </label>
                                <input
                                  type="text"
                                  value={followUpValue}
                                  maxLength={500}
                                  onChange={(e) =>
                                    setFollowUpDrafts((prev) => ({
                                      ...prev,
                                      [reg.id]: e.target.value,
                                    }))
                                  }
                                  placeholder={
                                    isAr
                                      ? 'آخر اتصال، الاتفاق، حالة الدفع، موعد الزيارة القادمة...'
                                      : 'Last call, agreement, payment status, next visit...'
                                  }
                                  className="w-full h-8 px-2.5 rounded-lg bg-[#052E1C] border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
                                />
                              </div>

                              <div className="md:col-span-2 flex justify-end">
                                <button
                                  type="button"
                                  disabled={isSavingCrm}
                                  onClick={() => void handleSavePartnerCrm(reg)}
                                  className="h-8 w-full md:w-auto px-3 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                                >
                                  <Save className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {isSavingCrm
                                      ? '...'
                                      : isAr
                                        ? 'حفظ CRM'
                                        : 'Save CRM'}
                                  </span>
                                </button>
                              </div>
                            </div>
                            {reg.status === 'approved' && (
                              <div className="mt-2 rounded-xl bg-[#042316]/75 border border-amber-400/20 px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[11px] font-bold text-amber-200">
                                    {isAr
                                      ? 'تقييم الكفاءة السري (للإدارة فقط):'
                                      : 'Confidential Efficiency Rating (Admin Only):'}
                                  </span>
                                  <select
                                    disabled={isSavingRating}
                                    value={efficiencyRating || ''}
                                    onChange={(e) =>
                                      void handleUpdateEfficiencyRating(
                                        reg,
                                        e.target.value as PartnerEfficiencyRating | ''
                                      )
                                    }
                                    className={`h-8 px-2.5 rounded-lg bg-[#052E1C] border text-xs font-bold text-white focus:outline-none ${
                                      efficiencyRating === 'elite'
                                        ? 'border-emerald-400/70 text-emerald-200'
                                        : efficiencyRating === 'compliant'
                                          ? 'border-sky-400/70 text-sky-200'
                                          : efficiencyRating === 'watchlist'
                                            ? 'border-rose-400/80 text-rose-200'
                                            : 'border-white/20 text-white/80'
                                    }`}
                                  >
                                    <option value="">{isAr ? '— غير محدد —' : '— Unrated —'}</option>
                                    <option value="elite">{isAr ? 'نخبة' : 'Elite'}</option>
                                    <option value="compliant">{isAr ? 'ملتزم' : 'Compliant'}</option>
                                    <option value="watchlist">{isAr ? 'تحت المراقبة' : 'Under Watch'}</option>
                                  </select>
                                  {isSavingRating && (
                                    <span className="text-[10px] text-emerald-200/80">
                                      {isAr ? 'جاري الحفظ...' : 'Saving...'}
                                    </span>
                                  )}
                                </div>
                                {efficiencyRating === 'watchlist' && (
                                  <span className="text-[10px] font-bold text-rose-200 inline-flex items-center gap-1">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    {isAr
                                      ? 'يُنصح بإرسال تنبيه رسمي أو نقل الشريك لقائمة الانتظار.'
                                      : 'Consider sending an alert or moving to waitlist.'}
                                  </span>
                                )}
                              </div>
                            )}
                            {isGeoExpanded && (
                              <div className="mt-2.5 rounded-xl bg-[#042316]/95 border border-emerald-400/25 p-3 space-y-2.5">
                                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                                  <div className="md:col-span-4">
                                    <label className="block text-[10px] font-bold text-emerald-200 mb-1">
                                      {isAr
                                        ? 'الفئة الموحّدة للشريك (8 فئات)'
                                        : 'Unified Partner Category (8)'}
                                    </label>
                                    <select
                                      value={draftCategory}
                                      onChange={(e) =>
                                        setCategoryDrafts((prev) => ({
                                          ...prev,
                                          [reg.id]: e.target.value as EntityType,
                                        }))
                                      }
                                      className="w-full h-8 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs text-white font-semibold focus:outline-none focus:border-emerald-400"
                                    >
                                      {UNIFIED_PARTNER_CATEGORIES.map((cat) => (
                                        <option key={cat.id} value={cat.id}>
                                          {isAr ? cat.labelAr : cat.labelEn}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="md:col-span-6 flex items-center gap-2 text-[11px] text-white/65 pb-1">
                                    <span className="inline-flex items-center gap-1">
                                      <Factory className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                                      <Truck className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                                    </span>
                                    <span>
                                      {reg.status === 'approved'
                                        ? isAr
                                          ? 'عند الحفظ سيُحدّث الدبوس تلقائياً على الخريطة التفاعلية.'
                                          : 'Saving updates the approved pin on SyriaCropMap automatically.'
                                        : isAr
                                          ? 'تُحفظ الفئة والإحداثيات وتُنقل تلقائياً للخريطة عند الاعتماد النهائي.'
                                          : 'Saved values transfer to SyriaCropMap upon final approval.'}
                                    </span>
                                  </div>
                                  <div className="md:col-span-2 flex justify-end">
                                    <button
                                      type="button"
                                      disabled={isSavingGeo}
                                      onClick={() => void handleSavePartnerGeoAndCategory(reg)}
                                      className="h-8 w-full md:w-auto px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#052E1C] text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                                    >
                                      <Save className="w-3.5 h-3.5 shrink-0" />
                                      <span>
                                        {isSavingGeo
                                          ? '...'
                                          : isAr
                                            ? 'حفظ الفئة / GPS'
                                            : 'Save Geo/Role'}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                                <PartnerGpsCoverageFields
                                  lang={lang}
                                  tone="dark"
                                  compact
                                  idPrefix={`admin-reg-${reg.id}`}
                                  coverageScope={draftCoverage}
                                  onChangeCoverageScope={(scope) =>
                                    setCoverageDrafts((prev) => ({
                                      ...prev,
                                      [reg.id]: scope,
                                    }))
                                  }
                                  latInput={draftLat}
                                  lngInput={draftLng}
                                  onChangeLat={(val) =>
                                    setLatDrafts((prev) => ({ ...prev, [reg.id]: val }))
                                  }
                                  onChangeLng={(val) =>
                                    setLngDrafts((prev) => ({ ...prev, [reg.id]: val }))
                                  }
                                />
                              </div>
                            )}
                          </td>
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}

            {unmatchedPendingUpdates.length > 0 && (
              <div className="mt-4 rounded-xl bg-amber-500/12 border border-amber-400/40 p-4 space-y-2.5">
                <div className="text-xs font-extrabold text-amber-200 flex items-center gap-1.5">
                  <Pencil className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isAr
                      ? `طلبات تحديث بيانات واردة لطلبات انضمام عامة (${unmatchedPendingUpdates.length})`
                      : `Pending Self-Service Updates for Public Leads (${unmatchedPendingUpdates.length})`}
                  </span>
                </div>
                <div className="divide-y divide-amber-400/20">
                  {unmatchedPendingUpdates.map((req) => (
                    <div
                      key={req.id}
                      className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-white/90"
                    >
                      <div className="space-y-0.5">
                        <div className="font-bold">
                          {req.fullName}{' '}
                          <span className="text-amber-200/90 font-mono-tabular" dir="ltr">
                            ({req.phone})
                          </span>
                        </div>
                        <div className="text-[11px] text-white/70">
                          {isAr
                            ? `${getGovernorateById(req.governorateId).nameAr} · المساحة: ${formatAreaDunams(req.areaDunams)} دونم · ${getPartnerCategoryMeta(req.requestedRole).labelAr}`
                            : `${getGovernorateById(req.governorateId).nameEn} · Area: ${formatAreaDunams(req.areaDunams)} dunams · ${getPartnerCategoryMeta(req.requestedRole).labelEn}`}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDismissProfileUpdate(req)}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold cursor-pointer"
                      >
                        {isAr ? 'تمت المراجعة' : 'Mark Reviewed'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB: PUBLIC QUICK-JOIN REQUESTS & ACCREDITATION APPLICATIONS */}
        {tab === 'join_requests' && (
          <div className="space-y-5">
            <AccreditationRequestsReviewPanel
              lang={lang}
              portalGrant={portalGrant}
              theme="dark"
              onRequestPortalUnlock={onRequestPortalUnlock}
            />

          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-4 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {isAr
                    ? 'طلبات الانضمام السريعة من الزوار'
                    : 'Public Quick-Join Partner Requests'}
                </h3>
                <p className="text-xs text-white/65 mt-0.5">
                  {isAr
                    ? 'طلبات تواصل مبسّطة أُرسلت من بطاقة «انضم لشبكة شركاء ELSO المعتمدين» للتواصل وإكمال التوثيق.'
                    : 'Quick contact leads submitted via the public ELSO Partner Network card.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportJoinRequestsCsv}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/45 text-amber-100 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{isAr ? 'تصدير إلى CSV (UTF-8 BOM)' : 'Export CSV (UTF-8 BOM)'}</span>
                </button>
                <span className="px-3 py-1 rounded-lg bg-amber-400/20 border border-amber-300/40 text-amber-200 text-xs font-bold font-mono-tabular">
                  {isAr
                    ? `طلبات جديدة: ${newJoinRequestsCount} / الإجمالي: ${partnerJoinRequests.length}`
                    : `New: ${newJoinRequestsCount} / Total: ${partnerJoinRequests.length}`}
                </span>
              </div>
            </div>

            {partnerJoinRequests.length === 0 ? (
              <p className="text-sm text-white/70 py-4 text-center">
                {isAr
                  ? 'لا توجد طلبات انضمام سريعة واردة حتى الآن.'
                  : 'No quick-join requests received yet.'}
              </p>
            ) : (
              <table className="w-full text-start text-xs sm:text-sm border-collapse min-w-[720px]">
                <thead>
                  <tr className="border-b border-white/15 text-emerald-200">
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الاسم' : 'Name'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'المحافظة' : 'Governorate'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الدور المطلوب' : 'Requested Role'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الهاتف / الواتساب' : 'Phone / WhatsApp'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="py-2.5 px-3 text-end">{isAr ? 'إجراء' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {[...partnerJoinRequests]
                    .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
                    .map((req) => {
                      const g = getGovernorateById(req.governorateId);
                      const cleanWa = req.phone.replace(/[^\d]/g, '');
                      const joinCatMeta = getPartnerCategoryMeta(req.requestedRole);
                      const roleText = isAr ? joinCatMeta.labelAr : joinCatMeta.labelEn;
                      return (
                        <tr key={req.id} className="hover:bg-white/[0.03]">
                          <td className="py-3 px-3 font-bold text-white">
                            <div>{req.fullName}</div>
                            <div className="text-[10px] text-white/55 font-mono-tabular">
                              {formatDamascusDateTime(req.createdAt, isAr)}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div>{isAr ? g.nameAr : g.nameEn}</div>
                            {req.coverageScope && (
                              <div className="mt-0.5 text-[10px] text-emerald-200/80 inline-flex items-center gap-1">
                                <Compass className="w-3 h-3 shrink-0" />
                                <span>{getCoverageScopeLabel(req.coverageScope, isAr, true)}</span>
                              </div>
                            )}
                            {typeof req.lat === 'number' && typeof req.lng === 'number' && (
                              <div dir="ltr" className="text-[10px] font-mono-tabular text-white/55">
                                {req.lat.toFixed(4)}, {req.lng.toFixed(4)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-bold ${joinCatMeta.darkBadgeClass}`}
                            >
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: joinCatMeta.color }}
                              />
                              <span>{roleText}</span>
                            </span>
                          </td>
                          <td className="py-3 px-3 font-mono-tabular">
                            <a
                              href={`https://wa.me/${cleanWa}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              dir="ltr"
                              className="text-emerald-300 hover:underline font-bold"
                            >
                              {req.phone}
                            </a>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                req.status === 'converted'
                                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                                  : req.status === 'contacted'
                                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                                    : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                              }`}
                            >
                              {req.status === 'converted'
                                ? isAr
                                  ? 'تم التحويل لشريك'
                                  : 'Converted'
                                : req.status === 'contacted'
                                  ? isAr
                                    ? 'تم التواصل'
                                    : 'Contacted'
                                  : isAr
                                    ? 'جديد'
                                    : 'New'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-end">
                            <div className="inline-flex items-center gap-1.5">
                              {req.status !== 'contacted' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateJoinRequestStatus(req, 'contacted')}
                                  className="px-2.5 py-1 rounded-lg bg-sky-600/80 hover:bg-sky-600 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  {isAr ? 'تم التواصل' : 'Contacted'}
                                </button>
                              )}
                              {req.status !== 'converted' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateJoinRequestStatus(req, 'converted')}
                                  className="px-2.5 py-1 rounded-lg gloss-emerald text-white text-[11px] font-bold cursor-pointer"
                                >
                                  {isAr ? 'تم التسجيل' : 'Converted'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleDeleteJoinRequest(req)}
                                aria-label={isAr ? 'حذف' : 'Delete'}
                                className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            )}
          </div>
          </div>
        )}

        {/* TAB: REGISTERED GOOGLE USERS DIRECTORY & DATA ENTRY STAFF RBAC */}
        {tab === 'users' && (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-4">
            <div className="rounded-xl bg-sky-500/10 border border-sky-400/30 p-3.5 text-xs text-sky-100 leading-relaxed">
              <div className="font-extrabold text-sky-200 mb-0.5 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 shrink-0" />
                <span>
                  {isAr
                    ? `إدارة موظفي إدخال البيانات (${dataEntryStaffCount} نشط)`
                    : `Data Entry Staff Management (${dataEntryStaffCount} active)`}
                </span>
              </div>
              {isAr
                ? 'يمكنك منح أو سحب صلاحية موظف إدخال البيانات لأي حساب Google مسجّل بنقرة واحدة. يدخل الموظف عبر زر «دخول المهندس / الإدارة ← حساب موظف إدخال البيانات» ويصل فقط لنموذج التسجيل (المرحلة 1) دون رؤية المالية أو نسب العمولات أو أزرار الاعتماد النهائي.'
                : 'Grant or revoke Data Entry staff access for any registered Google account. Staff only access Stage 1 registration and cannot view finance, commissions, or final approval controls.'}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-white">
                  {isAr
                    ? `الإجمالي: ${sortedRegisteredUsers.length}`
                    : `Total: ${sortedRegisteredUsers.length}`}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/35 text-sky-200">
                  {isAr
                    ? `موظفو إدخال بيانات: ${dataEntryStaffCount}`
                    : `Data Entry Staff: ${dataEntryStaffCount}`}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-200">
                  {isAr
                    ? `أكمل الاستمارة: ${completedUsersCount}`
                    : `Completed: ${completedUsersCount}`}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/35 text-amber-200">
                  {isAr
                    ? `بانتظار إكمال الاستمارة: ${waitingUsersCount}`
                    : `Pending Form: ${waitingUsersCount}`}
                </span>
              </div>

              {onRefreshUsers && (
                <button
                  type="button"
                  onClick={onRefreshUsers}
                  disabled={usersLoading}
                  className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${usersLoading ? 'animate-spin' : ''}`} />
                  <span>
                    {usersLoading
                      ? isAr
                        ? 'جاري التحديث...'
                        : 'Refreshing...'
                      : isAr
                        ? 'تحديث القائمة'
                        : 'Refresh List'}
                  </span>
                </button>
              )}
            </div>

            {sortedRegisteredUsers.length === 0 ? (
              <p className="text-sm text-white/70 py-4 text-center">
                {isAr
                  ? 'لا توجد حسابات Google مسجلة في القائمة حتى الآن.'
                  : 'No Google-authenticated users recorded yet.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs sm:text-sm border-collapse min-w-[780px]">
                  <thead>
                    <tr className="border-b border-white/15 text-emerald-200">
                      <th className="py-2.5 px-3 text-start whitespace-nowrap">
                        {isAr ? 'البريد الإلكتروني' : 'Email'}
                      </th>
                      <th className="py-2.5 px-3 text-start whitespace-nowrap">
                        {isAr ? 'الاسم' : 'Name'}
                      </th>
                      <th className="py-2.5 px-3 text-start whitespace-nowrap">
                        {isAr ? 'آخر نشاط' : 'Last Activity'}
                      </th>
                      <th className="py-2.5 px-3 text-start whitespace-nowrap">
                        {isAr ? 'الحالة' : 'Status'}
                      </th>
                      <th className="py-2.5 px-3 text-end whitespace-nowrap">
                        {isAr ? 'مستوى صلاحية الفريق' : 'Team Access Level'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {sortedRegisteredUsers.map((u) => {
                      const isAdminAccount = u.uid === SUPER_ADMIN_UID;
                      const currentRole = approvedRoleByUid.get(u.uid)?.role;
                      const staffRoleValue: StaffTeamRole | '' =
                        currentRole === 'data_entry' ||
                        currentRole === 'agronomy_lead' ||
                        currentRole === 'marketing'
                          ? currentRole
                          : '';
                      const isBusy = staffUpdatingUid === u.uid;
                      return (
                        <tr key={u.id} className="hover:bg-white/5 transition-colors">
                          <td className="py-3 px-3 font-mono-tabular text-white/95 whitespace-nowrap">
                            {isAdminAccount
                              ? isAr
                                ? 'حساب المشرفة العليا (مخفي للأمان)'
                                : 'Super Admin Account (Protected)'
                              : u.email}
                          </td>
                          <td className="py-3 px-3 font-bold text-white whitespace-nowrap">
                            {isAdminAccount
                              ? resolveAccountDisplayName(u.email, u.displayName, u.uid)
                              : approvedRoleByUid.get(u.uid)?.displayName?.trim() ||
                                resolveAccountDisplayName(u.email, u.displayName, u.uid)}
                          </td>
                          <td className="py-3 px-3 font-mono-tabular text-xs text-white/75 whitespace-nowrap">
                            {formatDamascusDateTime(u.lastLoginAt, isAr)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {isAdminAccount ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/25 border border-emerald-300/50 text-emerald-100 text-[11px] font-bold">
                                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>{isAr ? 'إدارة عليا' : 'Super Admin'}</span>
                              </span>
                            ) : staffRoleValue === 'data_entry' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/25 border border-sky-300/50 text-sky-100 text-[11px] font-bold">
                                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>{isAr ? 'موظف إدخال بيانات' : 'Data Entry'}</span>
                              </span>
                            ) : staffRoleValue === 'agronomy_lead' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-500/25 border border-teal-300/50 text-teal-100 text-[11px] font-bold">
                                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>{isAr ? 'المشرف الفني والزراعي' : 'Agronomy Lead'}</span>
                              </span>
                            ) : staffRoleValue === 'marketing' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/25 border border-amber-300/50 text-amber-100 text-[11px] font-bold">
                                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>{isAr ? 'أخصائي الشراكات والتسويق' : 'Marketing'}</span>
                              </span>
                            ) : u.completed ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {isAr ? 'أكمل الاستمارة' : 'Registration Complete'}
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-bold">
                                <Users className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {isAr ? 'زائر مسجّل' : 'Registered User'}
                                </span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-end whitespace-nowrap">
                            {isAdminAccount ? (
                              <span className="text-[11px] text-white/50">—</span>
                            ) : (
                              <select
                                disabled={isBusy}
                                value={staffRoleValue}
                                onChange={(e) =>
                                  void handleAssignStaffRole(
                                    u,
                                    e.target.value as StaffTeamRole | ''
                                  )
                                }
                                className="h-8 px-2.5 rounded-lg bg-[#042316] border border-white/20 text-[11px] font-bold text-white focus:outline-none focus:border-emerald-400 disabled:opacity-50"
                              >
                                <option value="">
                                  {isAr ? 'مستخدم عادي / بدون دور فريق' : 'Standard User / No Team Role'}
                                </option>
                                <option value="data_entry">
                                  {isAr ? 'موظف إدخال البيانات (Data Entry)' : 'Data Entry'}
                                </option>
                                <option value="agronomy_lead">
                                  {isAr ? 'المشرف الفني والزراعي (Agronomy Lead)' : 'Agronomy Lead'}
                                </option>
                                <option value="marketing">
                                  {isAr ? 'أخصائي الشراكات والتسويق (Marketing)' : 'Marketing'}
                                </option>
                              </select>
                            )}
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

        {/* TAB: MARKET MODERATION & OFFICIAL REFERENCE PRICES */}
        {tab === 'market' && (
          <AdminMarketTab
            lang={lang}
            marketListings={marketListings}
            referencePrices={referencePrices}
            localPriceHistory={localPriceHistory}
            onSaveManualMarketPrice={onSaveManualMarketPrice}
            onDeleteManualMarketPrice={onDeleteManualMarketPrice}
            marketOrders={marketOrders}
            marketPricesCsvUrl={marketPricesCsvUrl}
            shippingRatesCsvUrl={dataHubConfig.shippingRatesCsvUrl || DEFAULT_SHIPPING_RATES_CSV_URL}
            exchangeRateSyp={dataHubConfig.exchangeRateSyp ?? 145}
            transportPartners={transportPartners}
            onSaveMarketPricesCsvUrl={handleSaveMarketPricesCsvUrl}
            onListingsChanged={onListingsChanged}
            onStatusMessage={(msg) => setStatusMsg(msg)}
          />
        )}

        {/* TAB: BROADCAST ALERTS */}
        {tab === 'alerts' && (
          <form
            onSubmit={handleSendBroadcastAlert}
            className="bg-white/5 border border-white/10 rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <select
              value={alertGov}
              onChange={(e) => setAlertGov(e.target.value)}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white"
            >
              <option value="all">{isAr ? 'كافة المحافظات (14)' : 'All 14 Governorates'}</option>
              {SYRIA_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {isAr ? g.nameAr : g.nameEn}
                </option>
              ))}
            </select>
            <select
              value={alertSev}
              onChange={(e) => setAlertSev(e.target.value as 'info' | 'warning' | 'alert' | 'success')}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white"
            >
              <option value="warning">{isAr ? 'تنبيه وقائي' : 'Preventive Warning'}</option>
              <option value="alert">{isAr ? 'تحذير مناخي عاجل' : 'Urgent Climate Alert'}</option>
              <option value="info">{isAr ? 'تحديث بيانات' : 'Info Update'}</option>
              <option value="success">{isAr ? 'إشعار اعتماد' : 'Approval Notice'}</option>
            </select>
            <input
              required
              value={alertTitleAr}
              onChange={(e) => setAlertTitleAr(e.target.value)}
              placeholder={isAr ? 'عنوان التنبيه بالعربية' : 'Alert Title (Arabic)'}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white"
            />
            <input
              value={alertTitleEn}
              onChange={(e) => setAlertTitleEn(e.target.value)}
              placeholder={isAr ? 'عنوان التنبيه بالإنجليزية' : 'Alert Title (English)'}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white"
            />
            <textarea
              required
              rows={3}
              value={alertBodyAr}
              onChange={(e) => setAlertBodyAr(e.target.value)}
              placeholder={isAr ? 'نص الإشعار بالعربية...' : 'Alert Body (Arabic)...'}
              className="p-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white sm:col-span-2"
            />
            <button
              type="submit"
              className="sm:col-span-2 py-2.5 px-5 rounded-lg gloss-emerald text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <BellPlus className="w-4 h-4" />
              <span>{isAr ? 'بث التنبيه الفوري الآن' : 'Broadcast Real-Time Alert'}</span>
            </button>
          </form>
        )}

        {/* TAB: DATA HUB CONFIGURATION */}
        {tab === 'datahub' && (
          <form
            onSubmit={handleSaveDataHub}
            className="bg-white/5 border border-white/10 rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <div>
              <label className="block text-xs text-emerald-200 mb-1">Google Looker Studio Embed URL</label>
              <input
                value={lookerUrl}
                onChange={(e) => setLookerUrl(e.target.value)}
                placeholder="https://lookerstudio.google.com/embed/reporting/..."
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs font-mono-tabular text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-emerald-200 mb-1">Tableau Embed URL</label>
              <input
                value={tableauUrl}
                onChange={(e) => setTableauUrl(e.target.value)}
                placeholder="https://public.tableau.com/views/..."
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs font-mono-tabular text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-emerald-200 mb-1">Google Sheets CSV URL</label>
              <input
                value={sheetsUrl}
                onChange={(e) => setSheetsUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/.../pub?output=csv"
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs font-mono-tabular text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-amber-200 mb-1">
                {isAr
                  ? 'رابط جدول أسعار المحاصيل (Google Sheets CSV)'
                  : 'Crop Prices Sheet URL (Google Sheets CSV)'}
              </label>
              <input
                type="url"
                dir="ltr"
                maxLength={500}
                value={marketPricesCsvUrl}
                onChange={(e) => setMarketPricesCsvUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv"
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-amber-400/45 text-xs font-mono-tabular text-white"
              />
              <p className="text-[11px] text-white/60 mt-1">
                {isAr
                  ? 'الأعمدة الثمانية: المحافظة، المنطقة / الصنف، المحصول، السعر الأدنى (ل.س جديدة)، السعر الأعلى (ل.س جديدة)، وحدة القياس، ملاحظات الجودة والطن، تاريخ التحديث.'
                  : '8 columns: Governorate, Region/Variety, Crop, Min Price, Max Price, Unit, Quality Notes, Updated Date.'}
              </p>
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="admin-shipping-rates-csv-url"
                className="block text-xs font-bold text-sky-200 mb-1"
              >
                {isAr
                  ? 'رابط جدول تسعيرة الشحن (CSV)'
                  : 'Shipping Rates Sheet URL (CSV)'}
              </label>
              <input
                id="admin-shipping-rates-csv-url"
                type="url"
                dir="ltr"
                maxLength={500}
                value={shippingRatesCsvUrl}
                onChange={(e) => setShippingRatesCsvUrl(e.target.value)}
                placeholder={DEFAULT_SHIPPING_RATES_CSV_URL}
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-sky-400/45 text-xs font-mono-tabular text-white"
              />
              <p className="text-[11px] text-white/60 mt-1">
                {isAr
                  ? 'يُستخدم تلقائياً داخل حاسبة الشحن المبرد في نافذة «احجز كمية 📦» لحساب متوسط تكلفة الطن ومدة الوصول وأجرة البراد (مع بيانات احتياطية مدمجة عند بطء الإنترنت).'
                  : 'Powers the cold-shipping calculator inside Reserve Quantity modal with built-in fallback rates.'}
              </p>
            </div>
            <div>
              <label className="block text-xs font-bold text-amber-200 mb-1">
                {isAr
                  ? 'سعر الصرف المعتمد للباقات والعمولات (ل.س جديدة / 1$)'
                  : 'Global Exchange Rate (New SYP / $1)'}
              </label>
              <input
                type="number"
                min="1"
                max="1000000"
                step="0.5"
                value={exchangeRateSyp}
                onChange={(e) => setExchangeRateSyp(e.target.value)}
                placeholder="145"
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-amber-400/45 text-xs font-mono-tabular text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-emerald-200 mb-1">
                {isAr
                  ? 'رقم واتساب تفعيل باقات الشركاء (اختياري)'
                  : 'Partner Activation WhatsApp (optional)'}
              </label>
              <input
                type="tel"
                dir="ltr"
                maxLength={32}
                value={adminWhatsappPhone}
                onChange={(e) => setAdminWhatsappPhone(e.target.value)}
                placeholder="+963 9XX XXX XXX"
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-emerald-400/40 text-xs font-mono-tabular text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-emerald-200 mb-1">Google Colab Notebook URL</label>
              <input
                value={colabUrl}
                onChange={(e) => setColabUrl(e.target.value)}
                placeholder="https://colab.research.google.com/drive/..."
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs font-mono-tabular text-white"
              />
            </div>
            <input
              value={notesAr}
              onChange={(e) => setNotesAr(e.target.value)}
              placeholder={isAr ? 'ملاحظات التكامل بالعربية' : 'Integration notes (Arabic)'}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white"
            />
            <input
              value={notesEn}
              onChange={(e) => setNotesEn(e.target.value)}
              placeholder={isAr ? 'ملاحظات التكامل بالإنجليزية' : 'Integration notes (English)'}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white"
            />
            <button
              type="submit"
              className="sm:col-span-2 py-2.5 px-5 rounded-lg gloss-emerald text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span>{isAr ? 'حفظ إعدادات مركز البيانات' : 'Save Data Hub Configuration'}</span>
            </button>
          </form>
        )}

        {/* TAB: GUIDED CHAT INBOX */}
        {tab === 'chats' && (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-3">
            {chatThreads.length === 0 ? (
              <p className="text-sm text-white/70">
                {isAr ? 'لا توجد محادثات واردة بعد.' : 'No chat inquiries yet.'}
              </p>
            ) : (
              chatThreads.map((t) => (
                <div
                  key={t.id}
                  className="p-4 rounded-xl bg-white/5 border border-white/10 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-sm">
                      {t.visitorName} · <span className="font-mono-tabular text-emerald-300">{t.visitorPhone}</span>
                    </div>
                    <div className="text-xs text-white/75 mt-0.5">
                      {t.subject} — {t.lastMessage}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenChatDrawer}
                    className="px-3.5 py-1.5 rounded-lg gloss-emerald text-xs font-bold cursor-pointer"
                  >
                    {isAr ? 'رد في الشات' : 'Reply in Chat'}
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB: ELSO SOLAR REFERRALS & 3% COMMISSIONS */}
        {tab === 'elso' && (
          <AdminElsoLeadsTab
            lang={lang}
            elsoLeads={elsoLeads}
            dealTickets={dealTickets}
            exchangeRateSyp={parseSafeExchangeRate(
              exchangeRateSyp || dataHubConfig.exchangeRateSyp || 145
            )}
            onSaveExchangeRateSyp={handleSaveExchangeRateSyp}
            onStatusMessage={(msg) => setStatusMsg(msg)}
          />
        )}

        {/* TAB: CONFIDENTIAL FINANCE & SUBSCRIPTIONS */}
        {tab === 'finance' && (
          <AdminFinanceTab
            lang={lang}
            financialRecords={financialRecords}
            exchangeRateSyp={parseSafeExchangeRate(
              exchangeRateSyp || dataHubConfig.exchangeRateSyp || 145
            )}
            onNotify={setStatusMsg}
          />
        )}

        {/* Quick Merchant Registration & Publish On Behalf (Super Admin Only) */}
        <AdminQuickMerchantTool lang={lang} onStatusMessage={setStatusMsg} />

        {/* Active Verified Merchants Mini-List: Secret Rating, In-App/WhatsApp Alert & Freeze Verification */}
        <AdminVerifiedMerchantsPanel
          lang={lang}
          registrations={registrations}
          marketListings={marketListings}
          commissionByRegId={commissionByRegId}
          partnerAlerts={partnerAlerts}
          savingRatingRegId={savingRatingRegId}
          onUpdateEfficiencyRating={handleUpdateEfficiencyRating}
          onOpenAlertModal={(reg) => setAlertTargetReg(reg)}
          onStatusMessage={setStatusMsg}
        />

        {/* Sponsored Partner Banners Manager (Super Admin Only) */}
        <AdminSponsoredBannersSection
          lang={lang}
          banners={sponsoredBanners}
          adBookingRequests={adBookingRequests}
          onStatusMessage={setStatusMsg}
        />

        {/* Marketing & Data Analytics: 14 Governorates Approved Partners Horizontal Bar Chart (Super Admin Only) */}
        <section className="mt-6 rounded-2xl bg-[#042316]/90 border border-emerald-400/30 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300 mb-0.5">
                <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isAr
                    ? 'التسويق وتحليل البيانات · حصراً للمشرفة العليا'
                    : 'Marketing & Data Analytics · Super Admin Only'}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                {isAr
                  ? 'توزيع الشركاء المعتمدين على المحافظات السورية (14 محافظة)'
                  : 'Approved Partners Distribution Across 14 Syrian Governorates'}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex rounded-xl bg-white/5 border border-white/10 p-1 gap-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setGovChartFilter('approved')}
                  className={`px-3 py-1 rounded-lg cursor-pointer transition-colors ${
                    govChartFilter === 'approved'
                      ? 'gloss-emerald text-white'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  {isAr ? 'المعتمدون نهائياً' : 'Approved'}
                </button>
                <button
                  type="button"
                  onClick={() => setGovChartFilter('all')}
                  className={`px-3 py-1 rounded-lg cursor-pointer transition-colors ${
                    govChartFilter === 'all'
                      ? 'gloss-emerald text-white'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  {isAr ? 'جميع المسجلين' : 'All Registered'}
                </button>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-xs font-extrabold font-mono-tabular">
                {isAr
                  ? `الإجمالي: ${govPartnerDistribution.total}`
                  : `Total: ${govPartnerDistribution.total}`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5" dir={isAr ? 'rtl' : 'ltr'}>
            {govPartnerDistribution.rows.map((row) => {
              const widthPct =
                row.count > 0 ? Math.max(6, (row.count / govPartnerDistribution.maxCount) * 100) : 0;
              const isHovered = hoveredGovId === row.id;
              return (
                <div
                  key={row.id}
                  onMouseEnter={() => setHoveredGovId(row.id)}
                  onMouseLeave={() => setHoveredGovId(null)}
                  className={`relative rounded-xl px-3 py-2 border transition-colors ${
                    isHovered
                      ? 'bg-white/10 border-emerald-400/45'
                      : 'bg-white/[0.03] border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-3 text-xs">
                    <span className="w-24 sm:w-28 font-bold text-white shrink-0 truncate">
                      {isAr ? row.nameAr : row.nameEn}
                    </span>
                    <div className="flex-1 h-4 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${widthPct}%`,
                          background:
                            row.count > 0
                              ? 'linear-gradient(90deg, #10b981 0%, #34d399 100%)'
                              : 'transparent',
                        }}
                      />
                    </div>
                    <div className="w-16 flex items-center justify-end gap-1 font-mono-tabular shrink-0">
                      <span className="font-extrabold text-emerald-300">{row.count}</span>
                      <span className="text-[10px] text-white/55">
                        ({row.pct.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                  {isHovered && row.names.length > 0 && (
                    <div className="mt-1.5 text-[10px] text-emerald-100/90 truncate">
                      {isAr ? 'شركاء: ' : 'Partners: '}
                      {row.names.join(' · ')}
                      {row.count > row.names.length
                        ? ` +${row.count - row.names.length}`
                        : ''}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Quick Marketing Kit (Super Admin Only) */}
        <AdminQuickMarketingKit lang={lang} onStatusMessage={setStatusMsg} />

        {/* Smart Marketing Bulletin Scheduler (Admin Only) */}
        <div className="mt-6 bg-white/5 border border-emerald-400/25 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300 mb-1">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>
                  {isAr
                    ? 'إدارة التسويق والنشر التوعوي · 14 محافظة'
                    : 'Agri-Climate Outreach & Campaign Ops · 14 Governorates'}
                </span>
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold text-white flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-emerald-300 shrink-0" />
                <span>
                  {isAr ? 'مُجدوِل النشرات التسويقية الذكي' : 'Smart Marketing Bulletin Scheduler'}
                </span>
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex flex-wrap rounded-xl bg-[#042316] p-1 border border-white/15 gap-0.5">
                {(
                  [
                    { id: 'all', ar: 'شاملة للجميع', en: 'All Audiences' },
                    { id: 'farmers', ar: 'للمزارعين', en: 'Farmers' },
                    { id: 'engineers', ar: 'للمهندسين', en: 'Engineers' },
                    { id: 'promo', ar: 'ترويج المنصة', en: 'Platform Promotion' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBulletinAudience(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      bulletinAudience === opt.id
                        ? 'gloss-emerald text-white'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {isAr ? opt.ar : opt.en}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void refreshBulletinFromLiveApis()}
                disabled={bulletinLoading}
                className="px-3 py-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${bulletinLoading ? 'animate-spin' : ''}`} />
                <span>
                  {bulletinLoading
                    ? isAr
                      ? 'جاري التحديث...'
                      : 'Updating...'
                    : isAr
                      ? 'تحديث النشرة الحية'
                      : 'Refresh Live Data'}
                </span>
              </button>
            </div>
          </div>

          {/* Suggested Peak Publishing Schedule */}
          <div className="rounded-xl bg-[#042316]/90 border border-white/15 overflow-hidden">
            <div className="px-4 py-2 border-b border-white/10 text-[11px] font-bold text-emerald-300 flex items-center justify-between">
              <span>
                {isAr
                  ? 'الجدول الزمني لأوقات الذروة المقترحة للنشر (للمزارعين والمهندسين)'
                  : 'Peak Publishing Schedule (Farmers & Agronomists)'}
              </span>
              <span className="font-mono-tabular text-white/60">Asia/Damascus</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x rtl:md:divide-x-reverse divide-white/10">
              <div className="p-3.5">
                <div className="text-[11px] font-bold text-emerald-300 mb-1">
                  {isAr ? 'جدولة الري والتسميد' : 'Irrigation & Fertilization'}
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-white">
                  {isAr
                    ? 'الإثنين والخميس · 7:30 صباحاً'
                    : 'Monday & Thursday · 7:30 AM'}
                </div>
                <p className="text-[11px] text-white/70 mt-1">
                  {isAr
                    ? 'الوقت الأمثل لوصول المزارعين والمهندسين للتوصيات قبل جولة الحقل.'
                    : 'Peak morning reach for farmers & engineers before field schedules.'}
                </p>
              </div>

              <div className="p-3.5">
                <div className="text-[11px] font-bold text-sky-300 mb-1">
                  {isAr ? 'التقرير الأسبوعي الشامل' : 'Weekly Comprehensive Report'}
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-white">
                  {isAr
                    ? 'صباح الجمعة · 9:00 صباحاً'
                    : 'Friday Morning · 9:00 AM'}
                </div>
                <p className="text-[11px] text-white/70 mt-1">
                  {isAr
                    ? 'ملخص أسبوعي لمؤشرات الأمطار، العجز المائي ET₀، وأداء الطاقة الشمسية ELSO.'
                    : 'Weekly recap of rainfall, ET₀ water deficit & ELSO solar performance.'}
                </p>
              </div>

              <div
                className={`p-3.5 ${
                  frostAlertCount > 0 ? 'bg-amber-500/15' : ''
                }`}
              >
                <div className="text-[11px] font-bold text-amber-300 mb-1">
                  {isAr ? 'الأولوية القصوى · طوارئ' : 'Priority Urgent Trigger'}
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-white">
                  {frostAlertCount > 0
                    ? isAr
                      ? `تنبيه فوري الآن · (${frostAlertCount} محافظات تحت 4°C)`
                      : `Immediate Alert Now · (${frostAlertCount} Govs <= 4°C)`
                    : isAr
                      ? 'التنبيه الفوري عند رصد خطر صقيع'
                      : 'Instant Alert Whenever Frost Risk Detected'}
                </div>
                <p className="text-[11px] text-white/75 mt-1">
                  {isAr
                    ? 'نشر عاجل فور انخفاض الصغرى دون العتبة الحرجة لحماية المحاصيل.'
                    : 'Published immediately when forecast lows drop below frost thresholds.'}
                </p>
              </div>
            </div>
          </div>

          {/* Generated Comprehensive Bulletin Preview */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="text-xs font-bold text-emerald-200">
                {isAr
                  ? 'معاينة النشرة الشاملة المولّدة تلقائياً (التوصيات + الصقيع + ELSO + الرابط والهاشتاغات)'
                  : 'Auto-Generated Comprehensive Bulletin Preview (Advisory + Frost + ELSO + Link & Hashtags)'}
              </label>
              {bulletinUpdatedAt && (
                <span className="text-[11px] font-mono-tabular text-white/65">
                  {isAr
                    ? `آخر تحديث حي: ${bulletinUpdatedAt} (دمشق)`
                    : `Live sync: ${bulletinUpdatedAt} (Damascus)`}
                </span>
              )}
            </div>
            <textarea
              rows={9}
              value={bulletinText}
              onChange={(e) => setBulletinText(e.target.value)}
              className="w-full p-3.5 rounded-xl bg-[#042316] border border-white/20 text-xs sm:text-sm leading-relaxed text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          {/* Inline Copy Confirmation Banner */}
          {bulletinCopied && (
            <div
              role="status"
              aria-live="polite"
              className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-100 text-xs sm:text-sm font-bold flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>
                {isAr
                  ? 'تم نسخ النشرة الشاملة إلى الحافظة بنجاح! يمكنك الآن لصقها ونشرها مباشرة.'
                  : 'Comprehensive bulletin copied to clipboard! Ready to paste and publish.'}
              </span>
            </div>
          )}

          {/* One-Click Copy CTA & Quick Channels */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => void handleCopyComprehensiveBulletin()}
              className="px-5 py-2.5 rounded-xl gloss-emerald text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm hover:opacity-95"
            >
              {bulletinCopied ? (
                <Check className="w-4 h-4 shrink-0" />
              ) : (
                <Copy className="w-4 h-4 shrink-0" />
              )}
              <span>
                {bulletinCopied
                  ? isAr
                    ? 'تم نسخ النشرة الشاملة بنجاح!'
                    : 'Comprehensive Bulletin Copied!'
                  : isAr
                    ? 'نسخ النشرة الشاملة للنشر الفوري'
                    : 'Copy Comprehensive Bulletin for Instant Publishing'}
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="text-white/65">
                {isAr ? 'نشر فوري على:' : 'Publish on:'}
              </span>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(bulletinText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white font-bold inline-flex items-center gap-1 transition-colors"
              >
                <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2m5.52 14.12c-.23.65-1.35 1.24-1.88 1.31-.49.07-1.12.1-1.8-.11-.42-.13-.95-.31-1.63-.6-2.86-1.24-4.73-4.13-4.87-4.32-.14-.19-1.16-1.54-1.16-2.94 0-1.4.73-2.09.99-2.38.26-.29.57-.36.76-.36.19 0 .38 0 .54.01.18.01.41-.07.64.49.23.57.79 1.94.86 2.08.07.14.12.31.02.5-.09.19-.14.31-.28.48-.14.17-.3.37-.42.5-.14.14-.29.29-.12.58.16.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.42.29.14.45.12.62-.07.17-.19.72-.84.91-1.13.19-.29.38-.24.64-.14.26.1 1.66.78 1.94.92.29.14.48.21.55.33.07.12.07.69-.16 1.34Z" />
                </svg>
                <span>{isAr ? 'واتساب' : 'WhatsApp'}</span>
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(PRESENTATION_URL)}&quote=${encodeURIComponent(bulletinText)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => void handleCopyComprehensiveBulletin()}
                className="px-2.5 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#1465d1] text-white transition-colors"
              >
                {isAr ? 'فيسبوك' : 'Facebook'}
              </a>
              <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(PRESENTATION_URL)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => void handleCopyComprehensiveBulletin()}
                className="px-2.5 py-1.5 rounded-lg bg-[#0A66C2] hover:bg-[#0855a3] text-white transition-colors"
              >
                {isAr ? 'لينكدإن' : 'LinkedIn'}
              </a>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(PRESENTATION_URL)}&text=${encodeURIComponent(bulletinText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-[#229ED9] hover:bg-[#1b88bc] text-white transition-colors"
              >
                {isAr ? 'تيليغرام' : 'Telegram'}
              </a>
              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => void handleCopyComprehensiveBulletin()}
                className="px-2.5 py-1.5 rounded-lg bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] hover:opacity-95 text-white transition-opacity"
              >
                {isAr ? 'إنستغرام' : 'Instagram'}
              </a>
            </div>
          </div>
        </div>

        {/* Presentation QR Code Generator (Admin Only) */}
        <div className="mt-6 bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-xl bg-white p-1.5 shrink-0 flex items-center justify-center">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR Code — https://sy-agri-climate-platform.pages.dev"
                  className="w-full h-full object-contain"
                />
              ) : (
                <QrCode className="w-8 h-8 text-[#052E1C]" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300 mb-1">
                <QrCode className="w-4 h-4" />
                <span>
                  {isAr ? 'رمز QR عالي الدقة للعرض التقديمي' : 'High-Res Presentation QR Code'}
                </span>
              </div>
              <div className="text-xs font-mono-tabular text-white/90 break-all">
                {PRESENTATION_URL}
              </div>
              <div className="text-[11px] text-white/65 font-mono-tabular mt-1">
                1024 × 1024 PNG · #000000 / #FFFFFF · sy-agri-qr.png
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadQr}
            disabled={!qrDataUrl}
            className="px-4 py-2.5 rounded-lg gloss-emerald text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>
              {isAr ? 'تحميل رمز QR للعرض التقديمي' : 'Download Presentation QR'}
            </span>
          </button>
        </div>
      </div>

      {/* Jury Presentation Dark-Green QR Code Modal */}
      {juryQrModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="jury-qr-modal-title"
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-[120] bg-[#041D12]/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setJuryQrModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#FBF9F5] border border-emerald-500/35 shadow-2xl overflow-hidden text-[#052E1C]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="deep-forest-surface text-white px-5 py-4 border-b border-emerald-500/30 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5 text-emerald-300" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="jury-qr-modal-title"
                    className="text-sm sm:text-base font-extrabold text-white truncate"
                  >
                    {isAr ? 'رمز QR لعرض لجنة التحكيم' : 'Jury Presentation QR Code'}
                  </h3>
                  <p className="text-[11px] text-emerald-200/85 truncate">
                    {isAr
                      ? 'دقة عالية جاهزة للإدراج في العرض التقديمي'
                      : 'High-resolution PNG ready for presentation slides'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setJuryQrModalOpen(false)}
                aria-label={isAr ? 'إغلاق النافذة' : 'Close modal'}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-4 flex flex-col items-center">
              <div className="w-60 h-60 sm:w-64 sm:h-64 rounded-2xl bg-white border border-[#052E1C]/12 shadow-sm p-3 flex items-center justify-center">
                {juryQrDataUrl ? (
                  <img
                    src={juryQrDataUrl}
                    alt={`QR Code — ${juryPresentationUrl}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <QrCode className="w-16 h-16 text-[#052E1C]/40" />
                )}
              </div>

              <div className="w-full rounded-xl bg-white border border-[#052E1C]/12 px-3 py-2 text-center">
                <div className="text-[10px] font-bold text-emerald-800 mb-0.5">
                  {isAr ? 'الرابط المباشر للجنة التحكيم' : 'Direct Jury View URL'}
                </div>
                <div
                  dir="ltr"
                  className="text-[11px] font-mono-tabular text-[#052E1C]/85 break-all select-all"
                >
                  {juryPresentationUrl}
                </div>
              </div>

              <div className="w-full text-[11px] text-[#052E1C]/60 font-mono-tabular text-center">
                1024 × 1024 PNG · #052E1C / #FFFFFF · elso-jury-qr.png
              </div>

              <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleCopyJuryUrl()}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#052E1C]/15 bg-white hover:bg-[#F3EFE6] text-[#052E1C] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  {juryLinkCopied ? (
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <Copy className="w-4 h-4 text-emerald-700 shrink-0" />
                  )}
                  <span>
                    {juryLinkCopied
                      ? isAr
                        ? 'تم نسخ الرابط!'
                        : 'Link Copied!'
                      : isAr
                        ? 'نسخ الرابط المباشر'
                        : 'Copy Direct Link'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadJuryQrPng}
                  disabled={!juryQrDataUrl}
                  className="min-h-[42px] px-4 py-2 rounded-xl gloss-emerald text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm hover:opacity-95"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    {isAr ? 'تحميل رمز QR كصورة (PNG)' : 'Download QR (PNG)'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {editingReg && (
        <AdminEditRegistrationModal
          lang={lang}
          registration={editingReg}
          existingRole={approvedRoleByUid.get(editingReg.ownerUid)}
          pendingUpdate={
            pendingUpdateByNormPhone.get(normalizeSyrianPhone(editingReg.phone)) || null
          }
          onClose={() => setEditingReg(null)}
          onSaved={(msg) => setStatusMsg(msg)}
        />
      )}

      {alertTargetReg && (
        <AdminPartnerAlertModal
          lang={lang}
          registration={alertTargetReg}
          efficiencyRating={commissionByRegId.get(alertTargetReg.id)?.efficiencyRating}
          existingAlerts={partnerAlerts}
          onClose={() => setAlertTargetReg(null)}
          onSent={(msg) => setStatusMsg(msg)}
        />
      )}

      {deletingReg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-reg-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingRegBusy) setDeletingReg(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-[#052E1C] border border-rose-400/50 text-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#042316]/90">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-200 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <h3
                  id="delete-reg-modal-title"
                  className="text-sm sm:text-base font-extrabold text-white truncate"
                >
                  {isAr ? 'تأكيد الحذف النهائي' : 'Confirm Permanent Deletion'}
                </h3>
              </div>
              <button
                type="button"
                disabled={deletingRegBusy}
                onClick={() => setDeletingReg(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
                {isAr
                  ? 'تحذير: هذا الإجراء نهائي ولا يمكن التراجع عنه. سيتم حذف السجل التالي نهائياً من قاعدة البيانات والخريطة التفاعلية وإزالة بصمة رقم الهاتف من دليل الهواتف المعمّى:'
                  : 'Warning: This action is permanent and cannot be undone. The following record will be permanently deleted from the database, map, and hashed phone registry:'}
              </p>

              <div className="rounded-xl bg-rose-500/12 border border-rose-400/35 p-3.5 space-y-1 text-xs">
                <div className="font-extrabold text-rose-100 text-sm">
                  {deletingReg.fullName}
                  {deletingReg.partnerCode ? ` (${deletingReg.partnerCode})` : ''}
                </div>
                <div className="text-white/75 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>{getPartnerCategoryMeta(deletingReg.entityType)[isAr ? 'labelAr' : 'labelEn']}</span>
                  <span>·</span>
                  <span>{getGovernorateById(deletingReg.governorateId)[isAr ? 'nameAr' : 'nameEn']}</span>
                  {typeof deletingReg.areaDunams === 'number' && deletingReg.areaDunams > 0 && (
                    <>
                      <span>·</span>
                      <span>
                        {formatAreaDunams(deletingReg.areaDunams)} {isAr ? 'دونم' : 'dunams'}
                      </span>
                    </>
                  )}
                </div>
                <div dir="ltr" className="font-mono-tabular text-rose-200/90 text-[11px] text-start">
                  {deletingReg.phone}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-white/10">
                <button
                  type="button"
                  disabled={deletingRegBusy}
                  onClick={() => setDeletingReg(null)}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={deletingRegBusy}
                  onClick={() => void handleConfirmDeleteRegistration()}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  {deletingRegBusy ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  <span>
                    {deletingRegBusy
                      ? isAr
                        ? 'جاري الحذف...'
                        : 'Deleting...'
                      : isAr
                        ? 'تأكيد الحذف'
                        : 'Confirm Delete'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
