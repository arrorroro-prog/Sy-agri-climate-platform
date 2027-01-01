import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  OperationType,
  SUPER_ADMIN_TITLE_AR,
  SUPER_ADMIN_TITLE_EN,
  auth,
  db,
  handleFirestoreError,
  handleSnapshotError,
  isSuperAdminUser,
  logoutUser,
  resolveAccountDisplayName,
  retryFirestoreConnection,
  sanitizeText,
  signInWithGoogle,
  whenFirestoreReady,
} from './firebase';
import {
  AdBookingRequestRecord,
  AdvisoryRecord,
  ApprovedRoleRecord,
  ChatThreadRecord,
  DailyClimatePoint,
  DataHubConfigRecord,
  EntityType,
  Language,
  LocalConsultationRequest,
  MainTabId,
  MapMarkerRecord,
  MarketListingRecord,
  MarketOrderRecord,
  NotificationRecord,
  PartnerAlertRecord,
  PlatformRole,
  ProfileUpdateRequestRecord,
  ReferencePriceRecord,
  RegistrationRecord,
  SeasonalMissionRecord,
  SolarProviderRecord,
  TransportPartnerOption,
  UnlockedFarmProfile,
  UserProfileRecord,
  VisitorActionType,
  DealTicketRecord,
  ElsoLeadRecord,
  FinancialRecord,
  PartnerCommissionRecord,
  PartnerJoinRequestRecord,
  PublicDealActivityRecord,
  SponsoredBannerRecord,
  VisitorFeedbackRecord,
  VisitorSessionRecord,
} from './types';
import {
  VISITOR_SESSION_CREATED_KEY,
  detectTrafficSource,
  getOrCreateVisitorSessionId,
  isGenuineExternalVisitor,
} from './utils/visitorAnalytics';
import { SYRIA_GOVERNORATES, getGovernorateById } from './data/syriaData';
import {
  ARCHIVE_GOVERNORATES,
  buildPredictiveRecommendation,
  fetchGovernorateForecast,
  getFrostPreventiveGuidance,
} from './services/climateService';
import {
  getGlobalSoundEnabled,
  playMarketOpenTone,
  playNotificationChime,
  playSoftTick,
  setGlobalSoundEnabled,
} from './utils/audioAlert';
import {
  ArrowDown,
  BookOpen,
  CheckCircle2,
  CloudRain,
  Database,
  Home,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  ShieldCheck,
  Sprout,
  Stethoscope,
  Store,
  Sun,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopHeader } from './components/TopHeader';
import { NewYear2027Celebration } from './components/NewYear2027Celebration';
import { ClimateForecastHeader } from './components/ClimateForecastHeader';
import { RegionalProfileSection } from './components/RegionalProfileSection';
import { SyriaCropMap } from './components/SyriaCropMap';
import { EcosystemSection } from './components/EcosystemSection';
import { ElsoSizingEngine } from './components/ElsoSizingEngine';
import { ElsoApplicationType } from './data/elsoDataset';
import { DirectMarketSection } from './components/DirectMarketSection';
import {
  MarketPriceHistoryEntry,
  appendLocalPriceHistory,
  loadLocalPriceHistory,
  removeLocalPriceHistoryEntry,
} from './utils/marketSeasonalConfig';
import { LiveDealActivityTicker } from './components/PublicDealActivityWidgets';
import { HomeAudioBriefingCard } from './components/HomeAudioBriefingCard';
import { FeaturedPartnerBanner } from './components/FeaturedPartnerBanner';
import { B2BSupplyCard } from './components/B2BSupplyCard';
import { StudiesProtectedModal } from './components/StudiesProtectedModal';
import { ClimateProtectedModal } from './components/ClimateProtectedModal';
import { AgronomyProtectedModal } from './components/AgronomyProtectedModal';
import { SolarProtectedModal } from './components/SolarProtectedModal';
import {
  AuthorizedAccessPortalModal,
  PortalAccessGrant,
  PortalCategory,
} from './components/AuthorizedAccessPortalModal';
import {
  AccreditationRequestModal,
  AccreditationRequestType,
} from './components/AccreditationRequestModal';
const StudiesMethodologySection = React.lazy(() =>
  import('./components/StudiesMethodologySection').then((m) => ({
    default: m.StudiesMethodologySection,
  }))
);
import { DataHubSection } from './components/DataHubSection';
import { SuperAdminConsole } from './components/SuperAdminConsole';
import { GuidedChatDrawer } from './components/GuidedChatDrawer';
import { EngineerRequestsSection } from './components/EngineerRequestsSection';
import { DataEntryWorkspace } from './components/DataEntryWorkspace';
import { AgronomyLeadWorkspace } from './components/AgronomyLeadWorkspace';
import { MarketingWorkspace } from './components/MarketingWorkspace';
import { SmartFertilizationCard } from './components/SmartFertilizationCard';
import { SeasonalYieldCard } from './components/SeasonalYieldCard';
import { SolarCompassCard } from './components/SolarCompassCard';
import { ShareLinksBundle, ShareSummaryBar } from './components/ShareSummaryBar';
import { FarmerFeedbackCard } from './components/FarmerFeedbackCard';
import { MandatoryRegistrationModal } from './components/MandatoryRegistrationModal';
import { PartnerAlertBanner } from './components/PartnerAlertBanner';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { RegistrationCtaBanner } from './components/RegistrationCtaBanner';
import { PartnerPackagesModal } from './components/PartnerPackagesModal';
import { JuryPresentationView } from './components/JuryPresentationView';
import { DEFAULT_SHIPPING_RATES_CSV_URL } from './utils/shippingRatesCsv';

const DEFAULT_DATA_HUB: DataHubConfigRecord = {
  isPublic: true,
  tableauUrl: '',
  lookerStudioUrl: '',
  googleSheetsCsvUrl: '',
  marketPricesCsvUrl: '',
  shippingRatesCsvUrl: DEFAULT_SHIPPING_RATES_CSV_URL,
  exchangeRateSyp: 145,
  adminWhatsappPhone: '',
  colabNotebookUrl: '',
  notesAr:
    'يدعم مركز البيانات التحديث التلقائي من نماذج Google Colab وربط جداول Google Sheets وتضمين تقارير Looker Studio و Tableau.',
  notesEn:
    'The Data Hub supports Google Colab predictive outputs, live Google Sheets CSV sync, and embedded Looker Studio & Tableau analytics.',
};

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

function MainPlatform() {
  const [lang, setLang] = useState<Language>('ar');
  const [isJuryView, setIsJuryView] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get('view') === 'jury';
    } catch {
      return false;
    }
  });
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeMainTab, setActiveMainTab] = useState<MainTabId>('overview');

  const [selectedGovId, setSelectedGovId] = useState<string>(() => {
    try {
      const urlGov = new URLSearchParams(window.location.search).get('gov');
      if (urlGov && ARCHIVE_GOVERNORATES.some((g) => g.id === urlGov)) {
        return urlGov;
      }
      const saved = localStorage.getItem('syria_agri_fav_governorate');
      if (saved && ARCHIVE_GOVERNORATES.some((g) => g.id === saved)) {
        return saved;
      }
    } catch {
      // Ignore URL/storage access errors
    }
    return 'damascus';
  });
  const [portalGovId, setPortalGovId] = useState<string>(selectedGovId);
  const [preferredRegistrationEntityType, setPreferredRegistrationEntityType] =
    useState<EntityType | null>(null);
  const [registrationPreselectSeq, setRegistrationPreselectSeq] = useState(0);
  const selectedGov = useMemo(() => getGovernorateById(selectedGovId), [selectedGovId]);

  useEffect(() => {
    try {
      localStorage.setItem('syria_agri_fav_governorate', selectedGovId);
      const url = new URL(window.location.href);
      if (url.searchParams.get('gov') !== selectedGovId) {
        url.searchParams.set('gov', selectedGovId);
        window.history.replaceState(null, '', url.toString());
      }
    } catch {
      // Ignore storage/history access errors
    }
  }, [selectedGovId]);

  const [forecast, setForecast] = useState<DailyClimatePoint[]>([]);
  const [forecastSource, setForecastSource] = useState<'live' | 'model'>('model');
  const [forecastLoading, setForecastLoading] = useState<boolean>(true);

  // Firestore synced collections
  const [mapMarkers, setMapMarkers] = useState<MapMarkerRecord[]>([]);
  const transportPartners = useMemo<TransportPartnerOption[]>(
    () =>
      mapMarkers
        .filter((m) => m.entityType === 'transport' && m.isActive)
        .map((m) => ({
          id: m.id,
          displayName: m.displayName,
          governorateId: m.governorateId,
          coverageScope: m.coverageScope,
        })),
    [mapMarkers]
  );
  const [advisories, setAdvisories] = useState<AdvisoryRecord[]>([]);
  const [marketListings, setMarketListings] = useState<MarketListingRecord[]>([]);
  const [publicDealActivity, setPublicDealActivity] = useState<PublicDealActivityRecord[]>([]);
  const [publicSponsoredBanners, setPublicSponsoredBanners] = useState<SponsoredBannerRecord[]>([]);
  const [referencePrices, setReferencePrices] = useState<ReferencePriceRecord[]>([]);
  const [localPriceHistory, setLocalPriceHistory] = useState<MarketPriceHistoryEntry[]>(() =>
    loadLocalPriceHistory()
  );
  const handleSaveManualMarketPrice = useCallback(
    (entry: MarketPriceHistoryEntry, replaceEntryId?: string) => {
      const next = appendLocalPriceHistory(entry, replaceEntryId);
      setLocalPriceHistory(next);
      // Optimistically reflect in referencePrices so Data & Admin and Market stay instantly synced
      const optimisticId = entry.priceDocId || entry.id;
      setReferencePrices((prev) => {
        const idx = prev.findIndex((rp) => rp.id === optimisticId);
        const optimisticRecord: ReferencePriceRecord = {
          id: optimisticId,
          governorateId: entry.governorateId,
          crop: entry.cropId,
          officialPriceSypKg: Math.round(entry.priceAvg),
          priceDate: entry.updatedDate,
          regionName: entry.regionName || '',
          qualityNotes: entry.qualityNotes || '',
          updatedAt: { toMillis: () => entry.updatedAtMs || Date.now(), toDate: () => new Date(entry.updatedAtMs || Date.now()) },
        };
        if (idx === -1) return [...prev, optimisticRecord];
        const copy = [...prev];
        copy[idx] = { ...copy[idx], ...optimisticRecord };
        return copy;
      });
    },
    []
  );
  const handleDeleteManualMarketPrice = useCallback(
    (match: { docId?: string; historyId?: string; governorateId?: string; cropId?: string }) => {
      const next = removeLocalPriceHistoryEntry({
        id: match.historyId,
        priceDocId: match.docId,
        governorateId: match.governorateId,
        cropId: match.cropId,
      });
      setLocalPriceHistory(next);
      if (match.docId) {
        setReferencePrices((prev) => prev.filter((rp) => rp.id !== match.docId));
      }
    },
    []
  );
  const [solarProviders, setSolarProviders] = useState<SolarProviderRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [dataHubConfig, setDataHubConfig] = useState<DataHubConfigRecord>(DEFAULT_DATA_HUB);

  // User-scoped collections
  const [myRegistrations, setMyRegistrations] = useState<RegistrationRecord[]>([]);
  const [myRegsLoadedUid, setMyRegsLoadedUid] = useState<string | null>(null);
  const [sessionSubmittedRegUid, setSessionSubmittedRegUid] = useState<string | null>(null);
  const [awaitingPostSubmitAck, setAwaitingPostSubmitAck] = useState(false);
  const [approvedRole, setApprovedRole] = useState<ApprovedRoleRecord | null>(null);
  const [approvedRoleLoadedUid, setApprovedRoleLoadedUid] = useState<string | null>(null);
  const [chatThreads, setChatThreads] = useState<ChatThreadRecord[]>([]);
  const [myDataEntryListings, setMyDataEntryListings] = useState<MarketListingRecord[]>([]);
  const [agronomyThreads, setAgronomyThreads] = useState<ChatThreadRecord[]>([]);
  const [agronomyListings, setAgronomyListings] = useState<MarketListingRecord[]>([]);
  const [marketingJoinRequests, setMarketingJoinRequests] = useState<PartnerJoinRequestRecord[]>([]);
  const [seasonalMissions, setSeasonalMissions] = useState<SeasonalMissionRecord[]>([]);

  // Super Admin collections (strictly populated ONLY when isSuperAdmin is true)
  const [allRegistrations, setAllRegistrations] = useState<RegistrationRecord[]>([]);
  const [allMarketListings, setAllMarketListings] = useState<MarketListingRecord[]>([]);
  const [marketOrders, setMarketOrders] = useState<MarketOrderRecord[]>([]);
  const [elsoLeads, setElsoLeads] = useState<ElsoLeadRecord[]>([]);
  const [dealTickets, setDealTickets] = useState<DealTicketRecord[]>([]);
  const [allSponsoredBanners, setAllSponsoredBanners] = useState<SponsoredBannerRecord[]>([]);
  const [adBookingRequests, setAdBookingRequests] = useState<AdBookingRequestRecord[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<UserProfileRecord[]>([]);
  const [financialRecords, setFinancialRecords] = useState<FinancialRecord[]>([]);
  const [partnerCommissions, setPartnerCommissions] = useState<PartnerCommissionRecord[]>([]);
  const [myPartnerAlerts, setMyPartnerAlerts] = useState<PartnerAlertRecord[]>([]);
  const [adminPartnerAlerts, setAdminPartnerAlerts] = useState<PartnerAlertRecord[]>([]);
  const [partnerJoinRequests, setPartnerJoinRequests] = useState<PartnerJoinRequestRecord[]>([]);
  const [profileUpdateRequests, setProfileUpdateRequests] = useState<ProfileUpdateRequestRecord[]>([]);
  const [allApprovedRoles, setAllApprovedRoles] = useState<ApprovedRoleRecord[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [visitorSessions, setVisitorSessions] = useState<VisitorSessionRecord[]>([]);
  const [visitorFeedback, setVisitorFeedback] = useState<VisitorFeedbackRecord[]>([]);
  const loginSyncedUidRef = useRef<string | null>(null);
  const hasMarkedCompletedUidRef = useRef<string | null>(null);
  const jurySnapshotSigRef = useRef<string>('');
  const [lastNewVisitorEvent, setLastNewVisitorEvent] = useState<{
    governorateId: string;
    arrivedAtMs: number;
  } | null>(null);
  const initialVisitorLoadRef = useRef(true);
  const visitorSyncedSignatureRef = useRef<string>('');
  const [visitorEngagement, setVisitorEngagement] = useState<{
    calculatedSolar: boolean;
    calculatedIrrigation: boolean;
    submittedFeedback: boolean;
    submittedRegistration: boolean;
    lastAction: VisitorActionType;
  }>({
    calculatedSolar: false,
    calculatedIrrigation: false,
    submittedFeedback: false,
    submittedRegistration: false,
    lastAction: 'browsing',
  });

  const recordVisitorAction = (action: Exclude<VisitorActionType, 'browsing'>) => {
    setVisitorEngagement((prev) => {
      const nextSolar =
        prev.calculatedSolar || action === 'solar_calc' || action === 'registration';
      const nextIrrigation =
        prev.calculatedIrrigation ||
        action === 'irrigation_calc' ||
        action === 'registration';
      const nextFeedback = prev.submittedFeedback || action === 'feedback';
      const nextReg = prev.submittedRegistration || action === 'registration';

      if (
        prev.calculatedSolar === nextSolar &&
        prev.calculatedIrrigation === nextIrrigation &&
        prev.submittedFeedback === nextFeedback &&
        prev.submittedRegistration === nextReg &&
        prev.lastAction === action
      ) {
        return prev;
      }

      return {
        calculatedSolar: nextSolar,
        calculatedIrrigation: nextIrrigation,
        submittedFeedback: nextFeedback,
        submittedRegistration: nextReg,
        lastAction: action,
      };
    });
  };

  // Notifications & Audio state
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => getGlobalSoundEnabled());
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    setGlobalSoundEnabled(soundEnabled);
  }, [soundEnabled]);
  const [seenNotifCount, setSeenNotifCount] = useState<number>(() => {
    const stored = localStorage.getItem('syria_agri_seen_notifs');
    return stored ? Number(stored) || 0 : 0;
  });
  const initialNotifLoadRef = useRef(true);

  // Guided Chat Drawer & Privacy Policy Modal State
  const [chatOpen, setChatOpen] = useState(false);
  const [privacyPolicyOpen, setPrivacyPolicyOpen] = useState(false);
  const [partnerPackagesOpen, setPartnerPackagesOpen] = useState(false);
  const [studiesBlockedModalOpen, setStudiesBlockedModalOpen] = useState(false);
  const [climateBlockedModalOpen, setClimateBlockedModalOpen] = useState(false);
  const [agronomyBlockedModalOpen, setAgronomyBlockedModalOpen] = useState(false);
  const [solarBlockedModalOpen, setSolarBlockedModalOpen] = useState(false);
  const [portalModalOpen, setPortalModalOpen] = useState(false);
  const [portalDefaultCategory, setPortalDefaultCategory] = useState<PortalCategory>('admin');
  const [portalGrant, setPortalGrant] = useState<PortalAccessGrant | null>(null);
  const [accreditationModalOpen, setAccreditationModalOpen] = useState(false);
  const [accreditationDefaultType, setAccreditationDefaultType] =
    useState<AccreditationRequestType>('agronomy_specialist');
  const portalRequestedTabRef = useRef<'climate' | 'agronomy' | 'solar' | 'studies' | null>(null);
  const pendingAgronomyOpenRef = useRef(false);
  const pendingSolarOpenRef = useRef(false);
  const [chatPrefillTopic, setChatPrefillTopic] = useState<'agronomy' | 'market' | 'support'>(
    'agronomy'
  );
  const [chatPrefillServiceType, setChatPrefillServiceType] = useState<
    'solar' | 'agronomy' | 'market' | 'support'
  >('agronomy');
  const [chatPrefillSubject, setChatPrefillSubject] = useState('');
  const [chatPrefillDetails, setChatPrefillDetails] = useState('');
  const [chatPrefillTargetUid, setChatPrefillTargetUid] = useState('support_admin');
  const [chatInitialThreadId, setChatInitialThreadId] = useState<string | null>(null);

  // Local Farmer Consultation Requests (supports open unauthenticated farmer submissions)
  const [localConsultations, setLocalConsultations] = useState<LocalConsultationRequest[]>(() => {
    try {
      const raw = localStorage.getItem('syria_agri_local_consultations');
      return raw ? (JSON.parse(raw) as LocalConsultationRequest[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('syria_agri_local_consultations', JSON.stringify(localConsultations));
    } catch {
      // Ignore storage access errors
    }
  }, [localConsultations]);

  const isSuperAdmin = isSuperAdminUser(user);

  // 3-Role UI State: defaults to open 'farmer' without login
  const [requestedRole, setRequestedRole] = useState<PlatformRole>('farmer');
  const pendingRoleTargetRef = useRef<PlatformRole | null>(null);
  const pendingTeamGateRef = useRef<'admin' | 'data_entry' | 'agronomy_lead' | 'marketing' | null>(
    null
  );
  const [pendingTeamGate, setPendingTeamGate] = useState<
    'admin' | 'data_entry' | 'agronomy_lead' | 'marketing' | null
  >(null);
  const [roleNotice, setRoleNotice] = useState<string>('');

  const hasApprovedEngineerOrPharmacy =
    approvedRole?.role === 'engineer' || approvedRole?.role === 'pharmacy';
  const hasApprovedSolarOrEngineer =
    approvedRole?.role === 'solar_provider' || approvedRole?.role === 'engineer';
  const isDataEntryRole = approvedRole?.role === 'data_entry';
  const isAgronomyLeadRole = approvedRole?.role === 'agronomy_lead';
  const isMarketingRole = approvedRole?.role === 'marketing';
  const isInternalStaffRole =
    isDataEntryRole || isAgronomyLeadRole || isMarketingRole;

  const hasPortalClimate = Boolean(
    portalGrant && portalGrant.expiresAt > Date.now() && portalGrant.grantedTabs.includes('climate')
  );
  const hasPortalAgronomy = Boolean(
    portalGrant && portalGrant.expiresAt > Date.now() && portalGrant.grantedTabs.includes('agronomy')
  );
  const hasPortalSolar = Boolean(
    portalGrant && portalGrant.expiresAt > Date.now() && portalGrant.grantedTabs.includes('solar')
  );
  const hasPortalStudies = Boolean(
    portalGrant && portalGrant.expiresAt > Date.now() && portalGrant.grantedTabs.includes('studies')
  );

  const canAccessClimate = hasPortalClimate || (Boolean(user) && isSuperAdmin);

  const canAccessAgronomy =
    hasPortalAgronomy || (Boolean(user) && (isSuperAdmin || hasApprovedEngineerOrPharmacy));

  const canAccessSolar =
    hasPortalSolar || (Boolean(user) && (isSuperAdmin || hasApprovedSolarOrEngineer));

  const canAccessStudies =
    hasPortalStudies ||
    (Boolean(user) &&
      (isSuperAdmin ||
        Boolean(
          approvedRole &&
            approvedRole.role !== 'farmer' &&
            approvedRole.role !== 'farmland'
        )));

  const activeRole: PlatformRole = useMemo(() => {
    if (!user) return 'farmer';
    if (isSuperAdmin && requestedRole === 'admin') return 'admin';
    if (isSuperAdmin && requestedRole === 'data_entry') return 'data_entry';
    if (isSuperAdmin && requestedRole === 'agronomy_lead') return 'agronomy_lead';
    if (isSuperAdmin && requestedRole === 'marketing') return 'marketing';
    if (isSuperAdmin && requestedRole === 'farmer') return 'farmer';
    if (isSuperAdmin && requestedRole === 'engineer') return 'engineer';
    if (isDataEntryRole) return 'data_entry';
    if (isAgronomyLeadRole) return 'agronomy_lead';
    if (isMarketingRole) return 'marketing';
    if (requestedRole === 'farmer') return 'farmer';
    if (
      !isSuperAdmin &&
      !hasApprovedEngineerOrPharmacy &&
      myRegistrations.some((r) => r.entityType === 'farmer') &&
      !myRegistrations.some(
        (r) => r.entityType === 'engineer' || r.entityType === 'pharmacy'
      )
    ) {
      return 'farmer';
    }
    return 'engineer';
  }, [
    user,
    requestedRole,
    isSuperAdmin,
    isDataEntryRole,
    isAgronomyLeadRole,
    isMarketingRole,
    hasApprovedEngineerOrPharmacy,
    myRegistrations,
  ]);

  const canEnterDetailedRegistration =
    activeRole === 'admin' && isSuperAdmin
      ? true
      : activeRole === 'data_entry' && (isSuperAdmin || isDataEntryRole);

  // Dynamically resolve team member name strictly from approvedRoles record, or label preview sessions explicitly
  const isPreviewingTeamRole =
    isSuperAdmin && activeRole !== 'admin' && activeRole !== 'farmer';
  const activeStaffDisplayName = useMemo(() => {
    if (!user) return '';
    if (isPreviewingTeamRole) {
      return lang === 'ar'
        ? 'حساب معاينة تجريبي - بدون موظف معين'
        : 'Preview Account — No Assigned Staff';
    }
    return approvedRole?.displayName?.trim() || user.email || '';
  }, [user, isPreviewingTeamRole, approvedRole?.displayName, lang]);

  // Firestore network readiness state
  const [firestoreOnline, setFirestoreOnline] = useState<boolean | null>(null);
  const firestoreOnlineRef = useRef<boolean | null>(null);
  const signInInFlightRef = useRef<boolean>(false);
  const [publicStreamEpoch, setPublicStreamEpoch] = useState<number>(0);
  const publicStreamRetriesRef = useRef<number>(0);
  useEffect(() => {
    firestoreOnlineRef.current = firestoreOnline;
  }, [firestoreOnline]);

  const checkingMyRegistration =
    authReady &&
    Boolean(user) &&
    !isSuperAdmin &&
    !isInternalStaffRole &&
    !pendingTeamGate &&
    firestoreOnline === true &&
    myRegsLoadedUid !== user?.uid;

  const requiresMandatoryRegistration =
    authReady &&
    Boolean(user) &&
    !isSuperAdmin &&
    !isInternalStaffRole &&
    !pendingTeamGate &&
    !hasApprovedEngineerOrPharmacy &&
    (firestoreOnline !== true ||
      myRegsLoadedUid !== user?.uid ||
      (myRegistrations.length === 0 && sessionSubmittedRegUid !== user?.uid) ||
      awaitingPostSubmitAck);

  const hasPendingRegistration =
    Boolean(user) &&
    !isSuperAdmin &&
    myRegsLoadedUid === user?.uid &&
    myRegistrations.length > 0 &&
    !approvedRole &&
    myRegistrations.every((r) => r.status === 'pending');

  const [unlockedFarmProfile, setUnlockedFarmProfile] = useState<UnlockedFarmProfile | null>(
    () => {
      try {
        const raw = localStorage.getItem('syria_agri_unlocked_farm_profile');
        return raw ? (JSON.parse(raw) as UnlockedFarmProfile) : null;
      } catch {
        return null;
      }
    }
  );

  useEffect(() => {
    try {
      if (unlockedFarmProfile) {
        localStorage.setItem(
          'syria_agri_unlocked_farm_profile',
          JSON.stringify(unlockedFarmProfile)
        );
      } else {
        localStorage.removeItem('syria_agri_unlocked_farm_profile');
      }
    } catch {
      // Ignore storage access errors
    }
  }, [unlockedFarmProfile]);

  const isFarmerAlertsUnlocked =
    activeRole !== 'farmer' ||
    Boolean(unlockedFarmProfile) ||
    myRegistrations.some((r) => r.entityType === 'farmer');

  const langRef = useRef<Language>(lang);

  // Sync HTML dir/lang instantaneously
  useEffect(() => {
    langRef.current = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // Auth Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        setRequestedRole('farmer');
        setMyRegsLoadedUid(null);
        setApprovedRoleLoadedUid(null);
        setSessionSubmittedRegUid(null);
        setAwaitingPostSubmitAck(false);
        pendingRoleTargetRef.current = null;
        pendingTeamGateRef.current = null;
        setPendingTeamGate(null);
        return;
      }

      const currentIsAdmin = isSuperAdminUser(currentUser);
      const pending = pendingRoleTargetRef.current;
      pendingRoleTargetRef.current = null;

      if (pending === 'admin') {
        pendingTeamGateRef.current = null;
        setPendingTeamGate(null);
        if (currentIsAdmin) {
          setRequestedRole('admin');
          setActiveMainTab('data_admin');
          setRoleNotice('');
        } else {
          setRequestedRole('farmer');
          setActiveMainTab('overview');
          setRoleNotice(
            langRef.current === 'ar'
              ? 'تم رفض الدخول: صلاحية الإدارة العليا (Super Admin) محصورة ببريد المشرفة المعتمد فقط. تم إعادتك كزائر عادي.'
              : 'Access denied: Super Admin portal is restricted exclusively to the verified supervisor email. Redirected as a regular visitor.'
          );
          void logoutUser();
        }
      } else if (
        pending === 'data_entry' ||
        pending === 'agronomy_lead' ||
        pending === 'marketing'
      ) {
        // Defer granting/rejecting until approvedRoles/{uid} snapshot resolves
        pendingTeamGateRef.current = pending;
        setPendingTeamGate(pending);
        setRoleNotice('');
      } else if (pending === 'engineer') {
        pendingTeamGateRef.current = null;
        setPendingTeamGate(null);
        setRequestedRole('engineer');
        setRoleNotice('');
      } else {
        pendingTeamGateRef.current = null;
        setPendingTeamGate(null);
        setRequestedRole(currentIsAdmin ? 'admin' : 'farmer');
      }
    });
    return unsub;
  }, []);

  // Load 7-day Climate Forecast whenever selected governorate changes
  useEffect(() => {
    let cancelled = false;
    setForecastLoading(true);
    fetchGovernorateForecast(selectedGov).then((res) => {
      if (cancelled) return;
      setForecast(res.days);
      setForecastSource(res.source);
      setForecastLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedGov]);

  useEffect(() => {
    let active = true;
    let autoRetryTimer: number | null = null;
    void whenFirestoreReady().then((ok) => {
      if (!active) return;
      setFirestoreOnline(ok);
      if (!ok && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        autoRetryTimer = window.setTimeout(() => {
          if (!active || firestoreOnlineRef.current === true) return;
          void retryFirestoreConnection().then((recovered) => {
            if (active) setFirestoreOnline(recovered);
          });
        }, 5000);
      }
    });
    const handleOnline = () => {
      if (firestoreOnlineRef.current !== false) return;
      void retryFirestoreConnection().then((ok) => {
        if (active) setFirestoreOnline(ok);
      });
    };
    window.addEventListener('online', handleOnline);
    return () => {
      active = false;
      if (autoRetryTimer !== null) window.clearTimeout(autoRetryTimer);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Public Firestore Listeners (bounded with limit, gated on Firestore reachability)
  useEffect(() => {
    if (firestoreOnline !== true) {
      return;
    }

    let retryTimer: number | null = null;
    const schedulePublicStreamRetry = () => {
      if (retryTimer !== null || publicStreamRetriesRef.current >= 2) return;
      publicStreamRetriesRef.current += 1;
      retryTimer = window.setTimeout(() => {
        setPublicStreamEpoch((n) => n + 1);
      }, 450 * publicStreamRetriesRef.current);
    };

    const markersQuery = query(
      collection(db, 'mapMarkers'),
      where('isActive', '==', true),
      limit(100)
    );
    const unsubMarkers = onSnapshot(
      markersQuery,
      (snap) => {
        setMapMarkers(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MapMarkerRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'mapMarkers', schedulePublicStreamRetry)
    );

    const advisoriesQuery = query(
      collection(db, 'advisories'),
      where('isPublished', '==', true),
      limit(50)
    );
    const unsubAdvisories = onSnapshot(
      advisoriesQuery,
      (snap) => {
        setAdvisories(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AdvisoryRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'advisories', schedulePublicStreamRetry)
    );

    const marketQuery = query(
      collection(db, 'marketListings'),
      where('isApproved', '==', true),
      limit(30)
    );
    const unsubMarket = onSnapshot(
      marketQuery,
      (snap) => {
        const toMs = (val: unknown): number => {
          if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
            return (val as { toMillis: () => number }).toMillis();
          }
          return 0;
        };
        const items = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MarketListingRecord, 'id'>),
          }))
          .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
        setMarketListings(items);
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'marketListings', schedulePublicStreamRetry)
    );

    const notifQuery = query(
      collection(db, 'notifications'),
      where('isBroadcast', '==', true),
      limit(20)
    );
    const unsubNotif = onSnapshot(
      notifQuery,
      (snap) => {
        const toMs = (val: unknown): number => {
          if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
            return (val as { toMillis: () => number }).toMillis();
          }
          return 0;
        };
        const items = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NotificationRecord, 'id'>),
          }))
          .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
        setNotifications(items);
        if (!initialNotifLoadRef.current && snap.docChanges().some((c) => c.type === 'added')) {
          if (soundEnabledRef.current) {
            playNotificationChime();
          }
        }
        initialNotifLoadRef.current = false;
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'notifications', schedulePublicStreamRetry)
    );

    const unsubDataHub = onSnapshot(
      doc(db, 'appSettings', 'dataHub'),
      (snap) => {
        if (snap.exists()) {
          setDataHubConfig(snap.data() as DataHubConfigRecord);
        }
      },
      (err) => handleSnapshotError(err, OperationType.GET, 'appSettings/dataHub', schedulePublicStreamRetry)
    );

    const unsubRefPrices = onSnapshot(
      query(collection(db, 'referencePrices'), limit(200)),
      (snap) => {
        setReferencePrices(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ReferencePriceRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'referencePrices', schedulePublicStreamRetry)
    );

    const solarProvidersQuery = query(
      collection(db, 'solarProviders'),
      where('isActive', '==', true),
      limit(100)
    );
    const unsubSolarProviders = onSnapshot(
      solarProvidersQuery,
      (snap) => {
        setSolarProviders(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SolarProviderRecord, 'id'>),
          }))
        );
      },
      (err) =>
        handleSnapshotError(
          err,
          OperationType.LIST,
          'solarProviders',
          schedulePublicStreamRetry
        )
    );

    const unsubPublicDealActivity = onSnapshot(
      query(
        collection(db, 'publicDealActivity'),
        orderBy('updatedAt', 'desc'),
        limit(15)
      ),
      (snap) => {
        setPublicDealActivity(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PublicDealActivityRecord, 'id'>),
          }))
        );
      },
      (err) =>
        handleSnapshotError(
          err,
          OperationType.LIST,
          'publicDealActivity',
          schedulePublicStreamRetry
        )
    );

    const unsubPublicBanners = onSnapshot(
      query(
        collection(db, 'sponsoredBanners'),
        where('isActive', '==', true),
        limit(20)
      ),
      (snap) => {
        setPublicSponsoredBanners(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SponsoredBannerRecord, 'id'>),
          }))
        );
      },
      (err) =>
        handleSnapshotError(
          err,
          OperationType.LIST,
          'sponsoredBanners',
          schedulePublicStreamRetry
        )
    );

    return () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
      unsubMarkers();
      unsubAdvisories();
      unsubMarket();
      unsubNotif();
      unsubDataHub();
      unsubRefPrices();
      unsubSolarProviders();
      unsubPublicDealActivity();
      unsubPublicBanners();
    };
  }, [firestoreOnline, publicStreamEpoch]);

  // User-scoped Firestore Listeners (only when signed in and Firestore reachable)
  useEffect(() => {
    if (!authReady || !user?.uid || firestoreOnline !== true) {
      setMyRegistrations([]);
      setMyRegsLoadedUid(null);
      setApprovedRole(null);
      setApprovedRoleLoadedUid(null);
      setChatThreads([]);
      setMyPartnerAlerts([]);
      return;
    }

    const activeUid = user.uid;
    const myRegQuery = query(
      collection(db, 'registrations'),
      where('ownerUid', '==', activeUid),
      limit(20)
    );
    const unsubMyReg = onSnapshot(
      myRegQuery,
      (snap) => {
        setMyRegistrations(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RegistrationRecord, 'id'>),
          }))
        );
        setMyRegsLoadedUid(activeUid);
      },
      (err) => {
        setMyRegsLoadedUid(activeUid);
        handleSnapshotError(err, OperationType.LIST, 'registrations');
      }
    );

    const unsubRole = onSnapshot(
      doc(db, 'approvedRoles', user.uid),
      (snap) => {
        setApprovedRole(snap.exists() ? (snap.data() as ApprovedRoleRecord) : null);
        setApprovedRoleLoadedUid(activeUid);
      },
      (err) => {
        setApprovedRoleLoadedUid(activeUid);
        handleSnapshotError(err, OperationType.GET, `approvedRoles/${user.uid}`);
      }
    );

    const unsubMyPartnerAlerts = onSnapshot(
      query(
        collection(db, 'partnerAlerts'),
        where('recipientUid', '==', activeUid),
        limit(20)
      ),
      (snap) => {
        setMyPartnerAlerts(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PartnerAlertRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'partnerAlerts')
    );

    if (isSuperAdmin) {
      const adminChatQuery = query(collection(db, 'chatThreads'), limit(50));
      const unsubChats = onSnapshot(
        adminChatQuery,
        (snap) => {
          setChatThreads(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ChatThreadRecord, 'id'>),
            }))
          );
        },
        (err) => handleSnapshotError(err, OperationType.LIST, 'chatThreads(admin)')
      );

      return () => {
        unsubMyReg();
        unsubRole();
        unsubMyPartnerAlerts();
        unsubChats();
      };
    }

    // For non-admin authenticated engineers/users: query both created threads and threads targeting their UID
    let createdList: ChatThreadRecord[] = [];
    let targetedList: ChatThreadRecord[] = [];
    const mergeThreads = () => {
      const byId = new Map<string, ChatThreadRecord>();
      for (const item of [...targetedList, ...createdList]) {
        byId.set(item.id, item);
      }
      setChatThreads(Array.from(byId.values()));
    };

    const createdQuery = query(
      collection(db, 'chatThreads'),
      where('creatorUid', '==', user.uid),
      limit(30)
    );
    const targetedQuery = query(
      collection(db, 'chatThreads'),
      where('targetOwnerUid', '==', user.uid),
      limit(30)
    );

    const unsubCreated = onSnapshot(
      createdQuery,
      (snap) => {
        createdList = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatThreadRecord, 'id'>),
        }));
        mergeThreads();
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'chatThreads(created)')
    );

    const unsubTargeted = onSnapshot(
      targetedQuery,
      (snap) => {
        targetedList = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatThreadRecord, 'id'>),
        }));
        mergeThreads();
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'chatThreads(targeted)')
    );

    return () => {
      unsubMyReg();
      unsubRole();
      unsubMyPartnerAlerts();
      unsubCreated();
      unsubTargeted();
    };
  }, [authReady, user?.uid, isSuperAdmin, firestoreOnline]);

  // Strict RBAC verification gate after Gmail login to any internal team portal
  useEffect(() => {
    if (
      !authReady ||
      !user?.uid ||
      firestoreOnline !== true ||
      approvedRoleLoadedUid !== user.uid ||
      !pendingTeamGateRef.current
    ) {
      return;
    }

    const gate = pendingTeamGateRef.current;
    pendingTeamGateRef.current = null;
    setPendingTeamGate(null);

    if (gate === 'admin') {
      if (isSuperAdmin) {
        setRequestedRole('admin');
        setActiveMainTab('data_admin');
        setRoleNotice('');
      } else {
        setRequestedRole('farmer');
        setActiveMainTab('overview');
        setRoleNotice(
          langRef.current === 'ar'
            ? 'تم رفض الدخول: هذا البريد الإلكتروني غير مدرج ضمن قائمة فريق المؤسسة المعتمد لهذه الصلاحية. تم إعادتك كزائر عادي.'
            : 'Access denied: this Gmail account is not authorized for this team portal. Redirected as a regular visitor.'
        );
        void logoutUser();
      }
      return;
    }

    if (isSuperAdmin || approvedRole?.role === gate) {
      setRequestedRole(gate);
      setActiveMainTab(gate === 'data_entry' ? 'market' : 'data_admin');
      setRoleNotice('');
    } else {
      setRequestedRole('farmer');
      setActiveMainTab('overview');
      setRoleNotice(
        langRef.current === 'ar'
          ? 'تم رفض الدخول: هذا البريد الإلكتروني غير مدرج ضمن قائمة فريق المؤسسة المعتمد لهذه الصلاحية. تم إعادتك كزائر عادي.'
          : 'Access denied: this Gmail account is not listed in the authorized team roster for this portal. Redirected as a regular visitor.'
      );
      void logoutUser();
    }
  }, [authReady, user?.uid, firestoreOnline, approvedRoleLoadedUid, approvedRole, isSuperAdmin]);

  // Role-scoped Firestore listeners for internal staff (strict least-privilege, zero finance/commission leaks)
  useEffect(() => {
    if (!authReady || !user?.uid || firestoreOnline !== true) {
      setMyDataEntryListings([]);
      setAgronomyThreads([]);
      setAgronomyListings([]);
      setMarketingJoinRequests([]);
      setSeasonalMissions([]);
      return;
    }

    const unsubs: (() => void)[] = [];
    const uid = user.uid;

    if (isDataEntryRole || (isSuperAdmin && activeRole === 'data_entry')) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'marketListings'), where('ownerUid', '==', uid), limit(50)),
          (snap) => {
            setMyDataEntryListings(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<MarketListingRecord, 'id'>),
              }))
            );
          },
          (err) => handleSnapshotError(err, OperationType.LIST, 'marketListings(data_entry)')
        )
      );
    } else {
      setMyDataEntryListings([]);
    }

    if (!isSuperAdmin && isAgronomyLeadRole) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'chatThreads'), where('topic', '==', 'agronomy'), limit(50)),
          (snap) => {
            setAgronomyThreads(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<ChatThreadRecord, 'id'>),
              }))
            );
          },
          (err) => handleSnapshotError(err, OperationType.LIST, 'chatThreads(agronomy_lead)')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'marketListings'), limit(100)),
          (snap) => {
            setAgronomyListings(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<MarketListingRecord, 'id'>),
              }))
            );
          },
          (err) => handleSnapshotError(err, OperationType.LIST, 'marketListings(agronomy_lead)')
        )
      );
    } else {
      setAgronomyThreads([]);
      setAgronomyListings([]);
    }

    if (!isSuperAdmin && isMarketingRole) {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'partnerJoinRequests'),
            where('requestedRole', 'in', [
              'merchant',
              'factory',
              'sorting_center',
              'pharmacy',
              'solar_provider',
              'transport',
            ]),
            limit(200)
          ),
          (snap) => {
            setMarketingJoinRequests(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<PartnerJoinRequestRecord, 'id'>),
              }))
            );
          },
          (err) =>
            handleSnapshotError(err, OperationType.LIST, 'partnerJoinRequests(marketing)')
        )
      );
    } else {
      setMarketingJoinRequests([]);
    }

    if (isSuperAdmin || isDataEntryRole || isMarketingRole) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'seasonalMissions'), limit(50)),
          (snap) => {
            setSeasonalMissions(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<SeasonalMissionRecord, 'id'>),
              }))
            );
          },
          (err) => handleSnapshotError(err, OperationType.LIST, 'seasonalMissions')
        )
      );
    } else {
      setSeasonalMissions([]);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [
    authReady,
    user?.uid,
    firestoreOnline,
    isSuperAdmin,
    activeRole,
    isDataEntryRole,
    isAgronomyLeadRole,
    isMarketingRole,
  ]);

  // Automatically record every Google sign-in in users/{uid} (even before registration completion)
  const markCurrentUserRegistrationCompleted = async (currentUser: User) => {
    if (
      !currentUser.email ||
      !currentUser.emailVerified ||
      firestoreOnline !== true ||
      auth.currentUser?.uid !== currentUser.uid
    ) {
      return;
    }
    const userRef = doc(db, 'users', currentUser.uid);
    const safeEmail = sanitizeText(currentUser.email, 160);
    const safeName = sanitizeText(
      resolveAccountDisplayName(safeEmail, currentUser.displayName, currentUser.uid),
      120
    );
    try {
      const snap = await getDoc(userRef);
      if (auth.currentUser?.uid !== currentUser.uid) return;
      if (snap.exists()) {
        await updateDoc(userRef, {
          displayName: safeName,
          hasCompletedRegistration: true,
          lastLoginAt: serverTimestamp(),
        });
      } else {
        await setDoc(userRef, {
          uid: currentUser.uid,
          email: safeEmail,
          displayName: safeName,
          hasCompletedRegistration: true,
          createdAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
        });
      }
      hasMarkedCompletedUidRef.current = currentUser.uid;
      loginSyncedUidRef.current = currentUser.uid;
    } catch (err) {
      if (auth.currentUser?.uid !== currentUser.uid) return;
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${currentUser.uid}`);
      } catch {
        // Keep login tracking non-blocking
      }
    }
  };

  useEffect(() => {
    if (!authReady || !user?.uid || !user.email || !user.emailVerified || firestoreOnline !== true) {
      if (!user?.uid) {
        loginSyncedUidRef.current = null;
        hasMarkedCompletedUidRef.current = null;
      }
      return;
    }
    // Wait until any team-portal RBAC verification finishes so rejected logins never write users/{uid}
    if (pendingTeamGate || pendingTeamGateRef.current) return;
    if (auth.currentUser?.uid !== user.uid) return;
    if (loginSyncedUidRef.current === user.uid) return;
    loginSyncedUidRef.current = user.uid;

    const activeUid = user.uid;
    const userRef = doc(db, 'users', activeUid);
    const safeEmail = sanitizeText(user.email, 160);
    const safeName = sanitizeText(
      resolveAccountDisplayName(safeEmail, user.displayName, user.uid),
      120
    );

    let cancelled = false;
    void (async () => {
      try {
        const snap = await getDoc(userRef);
        if (cancelled || auth.currentUser?.uid !== activeUid || pendingTeamGateRef.current) return;
        if (!snap.exists()) {
          await setDoc(userRef, {
            uid: activeUid,
            email: safeEmail,
            displayName: safeName,
            hasCompletedRegistration: false,
            createdAt: serverTimestamp(),
            lastLoginAt: serverTimestamp(),
          });
        } else {
          await updateDoc(userRef, {
            displayName: safeName,
            lastLoginAt: serverTimestamp(),
          });
        }
      } catch (err) {
        if (cancelled || auth.currentUser?.uid !== activeUid) return;
        loginSyncedUidRef.current = null;
        try {
          handleFirestoreError(err, OperationType.WRITE, `users/${activeUid}`);
        } catch {
          // Keep login tracking non-blocking
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, firestoreOnline, pendingTeamGate]);

  useEffect(() => {
    if (
      !authReady ||
      !user?.uid ||
      firestoreOnline !== true ||
      myRegsLoadedUid !== user.uid ||
      myRegistrations.length === 0 ||
      hasMarkedCompletedUidRef.current === user.uid
    ) {
      return;
    }
    void markCurrentUserRegistrationCompleted(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user, firestoreOnline, myRegsLoadedUid, myRegistrations.length]);

  // Background External Visitor Radar Beacon:
  // Strictly logs genuine external visitors on sy-agri-climate-platform.pages.dev,
  // excluding the Super Admin UID and Google AI Studio preview iframe sessions.
  useEffect(() => {
    if (firestoreOnline !== true) return;
    if (!isGenuineExternalVisitor(user, authReady)) return;
    if (!ARCHIVE_GOVERNORATES.some((g) => g.id === selectedGovId)) return;

    const sid = getOrCreateVisitorSessionId();
    if (!sid) return;

    let alreadyCreated = false;
    try {
      alreadyCreated = sessionStorage.getItem(VISITOR_SESSION_CREATED_KEY) === '1';
    } catch {
      alreadyCreated = false;
    }

    const signature = [
      selectedGovId,
      visitorEngagement.calculatedSolar ? 1 : 0,
      visitorEngagement.calculatedIrrigation ? 1 : 0,
      visitorEngagement.submittedFeedback ? 1 : 0,
      visitorEngagement.submittedRegistration ? 1 : 0,
      visitorEngagement.lastAction,
    ].join('|');

    if (alreadyCreated && visitorSyncedSignatureRef.current === signature) {
      return;
    }

    let cancelled = false;
    const delayMs = alreadyCreated ? 900 : 150;
    const timer = window.setTimeout(() => {
      void (async () => {
        if (cancelled) return;
        const sessionRef = doc(db, 'visitorSessions', sid);
        const dayKey = getDamascusDayKey();
        const { trafficSource, referrerHost } = detectTrafficSource();

        if (!alreadyCreated) {
          try {
            await setDoc(sessionRef, {
              sessionId: sid,
              governorateId: selectedGovId,
              dayKey,
              trafficSource,
              referrerHost,
              calculatedSolar: visitorEngagement.calculatedSolar,
              calculatedIrrigation: visitorEngagement.calculatedIrrigation,
              submittedFeedback: visitorEngagement.submittedFeedback,
              submittedRegistration: visitorEngagement.submittedRegistration,
              lastAction: visitorEngagement.lastAction,
              visitedAt: serverTimestamp(),
              lastSeenAt: serverTimestamp(),
            });
            visitorSyncedSignatureRef.current = signature;
            try {
              sessionStorage.setItem(VISITOR_SESSION_CREATED_KEY, '1');
            } catch {
              // Ignore storage errors
            }
          } catch (err) {
            try {
              handleFirestoreError(err, OperationType.CREATE, `visitorSessions/${sid}`);
            } catch {
              // Keep background visitor telemetry non-blocking
            }
          }
        } else {
          try {
            await updateDoc(sessionRef, {
              governorateId: selectedGovId,
              dayKey,
              calculatedSolar: visitorEngagement.calculatedSolar,
              calculatedIrrigation: visitorEngagement.calculatedIrrigation,
              submittedFeedback: visitorEngagement.submittedFeedback,
              submittedRegistration: visitorEngagement.submittedRegistration,
              lastAction: visitorEngagement.lastAction,
              lastSeenAt: serverTimestamp(),
            });
            visitorSyncedSignatureRef.current = signature;
          } catch (err) {
            const code =
              err && typeof err === 'object' && 'code' in err
                ? String((err as { code?: unknown }).code)
                : '';
            if (code === 'not-found') {
              try {
                await setDoc(sessionRef, {
                  sessionId: sid,
                  governorateId: selectedGovId,
                  dayKey,
                  trafficSource,
                  referrerHost,
                  calculatedSolar: visitorEngagement.calculatedSolar,
                  calculatedIrrigation: visitorEngagement.calculatedIrrigation,
                  submittedFeedback: visitorEngagement.submittedFeedback,
                  submittedRegistration: visitorEngagement.submittedRegistration,
                  lastAction: visitorEngagement.lastAction,
                  visitedAt: serverTimestamp(),
                  lastSeenAt: serverTimestamp(),
                });
                visitorSyncedSignatureRef.current = signature;
              } catch {
                // Keep background visitor telemetry non-blocking
              }
            } else {
              try {
                handleFirestoreError(err, OperationType.UPDATE, `visitorSessions/${sid}`);
              } catch {
                // Keep background visitor telemetry non-blocking
              }
            }
          }
        }
      })();
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [firestoreOnline, authReady, user, selectedGovId, visitorEngagement]);

  // Super Admin global listeners (strictly gated on isSuperAdmin and Firestore reachability)
  useEffect(() => {
    if (!authReady || !isSuperAdmin || firestoreOnline !== true) {
      setAllRegistrations([]);
      setAllMarketListings([]);
      setMarketOrders([]);
      setElsoLeads([]);
      setRegisteredUsers([]);
      setFinancialRecords([]);
      setPartnerCommissions([]);
      setPartnerJoinRequests([]);
      setAllApprovedRoles([]);
      setVisitorSessions([]);
      setVisitorFeedback([]);
      setLastNewVisitorEvent(null);
      initialVisitorLoadRef.current = true;
      return;
    }

    initialVisitorLoadRef.current = true;
    const todayDayKey = getDamascusDayKey();
    const weekStartDayKey = getDamascusDayKey(new Date(Date.now() - 6 * 86_400_000));
    const monthStartDayKey = `${todayDayKey.slice(0, 7)}-01`;
    const minStartDayKey =
      weekStartDayKey < monthStartDayKey ? weekStartDayKey : monthStartDayKey;

    const unsubAllReg = onSnapshot(
      query(collection(db, 'registrations'), limit(100)),
      (snap) => {
        setAllRegistrations(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RegistrationRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'registrations(admin)')
    );

    const unsubAllMarket = onSnapshot(
      query(collection(db, 'marketListings'), limit(100)),
      (snap) => {
        setAllMarketListings(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MarketListingRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'marketListings(admin)')
    );

    const unsubVisitors = onSnapshot(
      query(
        collection(db, 'visitorSessions'),
        where('dayKey', '>=', minStartDayKey),
        limit(500)
      ),
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<VisitorSessionRecord, 'id'>),
        }));
        setVisitorSessions(items);

        if (!initialVisitorLoadRef.current) {
          const addedChanges = snap.docChanges().filter((c) => {
            if (c.type !== 'added') return false;
            const d = c.doc.data() as Omit<VisitorSessionRecord, 'id'>;
            return d.dayKey === todayDayKey;
          });
          if (addedChanges.length > 0) {
            const latest = addedChanges[addedChanges.length - 1].doc.data() as Omit<
              VisitorSessionRecord,
              'id'
            >;
            setLastNewVisitorEvent({
              governorateId: latest.governorateId,
              arrivedAtMs: Date.now(),
            });
          }
        }
        initialVisitorLoadRef.current = false;
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'visitorSessions(admin)')
    );

    const unsubFeedback = onSnapshot(
      query(collection(db, 'visitorFeedback'), limit(150)),
      (snap) => {
        setVisitorFeedback(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<VisitorFeedbackRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'visitorFeedback(admin)')
    );

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(200)),
      (snap) => {
        setRegisteredUsers(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<UserProfileRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'users(admin)')
    );

    // Financial entries migrated exclusively to Supabase `financial_entries` table.

    const unsubMarketOrders = onSnapshot(
      query(collection(db, 'marketOrders'), limit(200)),
      (snap) => {
        setMarketOrders(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MarketOrderRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'marketOrders(admin)')
    );

    const unsubElsoLeads = onSnapshot(
      query(collection(db, 'elsoLeads'), limit(200)),
      (snap) => {
        setElsoLeads(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ElsoLeadRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'elsoLeads(admin)')
    );

    const unsubCommissions = onSnapshot(
      query(collection(db, 'partnerCommissions'), limit(200)),
      (snap) => {
        setPartnerCommissions(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PartnerCommissionRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'partnerCommissions(admin)')
    );

    const unsubJoinRequests = onSnapshot(
      query(collection(db, 'partnerJoinRequests'), limit(200)),
      (snap) => {
        setPartnerJoinRequests(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PartnerJoinRequestRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'partnerJoinRequests(admin)')
    );

    const unsubApprovedRoles = onSnapshot(
      query(collection(db, 'approvedRoles'), limit(200)),
      (snap) => {
        setAllApprovedRoles(
          snap.docs.map((d) => d.data() as ApprovedRoleRecord)
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'approvedRoles(admin)')
    );

    const unsubDealTickets = onSnapshot(
      query(collection(db, 'dealTickets'), limit(200)),
      (snap) => {
        setDealTickets(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DealTicketRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'dealTickets(admin)')
    );

    const unsubAllBanners = onSnapshot(
      query(collection(db, 'sponsoredBanners'), limit(100)),
      (snap) => {
        setAllSponsoredBanners(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SponsoredBannerRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'sponsoredBanners(admin)')
    );

    const unsubAdBookingRequests = onSnapshot(
      query(collection(db, 'adBookingRequests'), limit(100)),
      (snap) => {
        setAdBookingRequests(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AdBookingRequestRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'adBookingRequests(admin)')
    );

    const unsubProfileUpdateRequests = onSnapshot(
      query(collection(db, 'profileUpdateRequests'), limit(200)),
      (snap) => {
        setProfileUpdateRequests(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ProfileUpdateRequestRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'profileUpdateRequests(admin)')
    );

    const unsubAdminPartnerAlerts = onSnapshot(
      query(collection(db, 'partnerAlerts'), limit(200)),
      (snap) => {
        setAdminPartnerAlerts(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PartnerAlertRecord, 'id'>),
          }))
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, 'partnerAlerts(admin)')
    );

    return () => {
      unsubAllReg();
      unsubAllMarket();
      unsubVisitors();
      unsubFeedback();
      unsubUsers();
      unsubMarketOrders();
      unsubElsoLeads();
      unsubCommissions();
      unsubJoinRequests();
      unsubApprovedRoles();
      unsubDealTickets();
      unsubAllBanners();
      unsubAdBookingRequests();
      unsubProfileUpdateRequests();
      unsubAdminPartnerAlerts();
    };
  }, [authReady, isSuperAdmin, firestoreOnline]);

  // Auto-publish strictly anonymized zero-PII aggregates to /publicStats/jurySnapshot (Super Admin only)
  useEffect(() => {
    if (!authReady || !isSuperAdmin || firestoreOnline !== true) return;

    const govCounts: Record<string, number> = {};
    for (const s of visitorSessions) {
      if (SYRIA_GOVERNORATES.some((g) => g.id === s.governorateId)) {
        govCounts[s.governorateId] = (govCounts[s.governorateId] || 0) + 1;
      }
    }
    for (const r of allRegistrations) {
      if (SYRIA_GOVERNORATES.some((g) => g.id === r.governorateId)) {
        govCounts[r.governorateId] = (govCounts[r.governorateId] || 0) + 1;
      }
    }

    let roleFarmers = 0;
    let roleEngineers = 0;
    let rolePharmacies = 0;
    let totalDunams = 0;
    for (const r of allRegistrations) {
      if (r.entityType === 'farmer') roleFarmers += 1;
      else if (r.entityType === 'engineer') roleEngineers += 1;
      else if (r.entityType === 'pharmacy') rolePharmacies += 1;
      totalDunams += Number(r.areaDunams) || 0;
    }

    let totalSolarCalcs = 0;
    let totalIrrigationCalcs = 0;
    for (const s of visitorSessions) {
      if (s.calculatedSolar) totalSolarCalcs += 1;
      if (s.calculatedIrrigation) totalIrrigationCalcs += 1;
    }

    const estimatedDunams = Math.round(totalDunams);
    const estimatedSolarKw = Number((estimatedDunams * 0.45 + totalSolarCalcs * 7.5).toFixed(1));
    const totalMarketCount = allMarketListings.filter((m) => m.isApproved).length;

    const payload = {
      totalVisitors: visitorSessions.length,
      totalUsers: registeredUsers.length,
      totalRegistrations: allRegistrations.length,
      totalSolarCalcs,
      totalIrrigationCalcs,
      totalFeedbackCount: visitorFeedback.length,
      totalMarketCount,
      roleFarmers,
      roleEngineers,
      rolePharmacies,
      estimatedSolarKw,
      estimatedWaterSavingPct: 38,
      estimatedFuelSavingPct: 76,
      estimatedDunams,
      govCounts,
    };

    const sig = JSON.stringify(payload);
    if (jurySnapshotSigRef.current === sig) return;
    jurySnapshotSigRef.current = sig;

    setDoc(doc(db, 'publicStats', 'jurySnapshot'), {
      ...payload,
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // Non-blocking background sync
    });
  }, [
    authReady,
    isSuperAdmin,
    firestoreOnline,
    visitorSessions,
    registeredUsers,
    allRegistrations,
    visitorFeedback,
    allMarketListings,
  ]);

  const handleRefreshRegisteredUsers = async () => {
    if (!isSuperAdmin || firestoreOnline !== true) return;
    setUsersLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'users'), limit(200)));
      setRegisteredUsers(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<UserProfileRecord, 'id'>),
        }))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'users(refresh)');
    } finally {
      setUsersLoading(false);
    }
  };

  const todayClimate = forecast[0];
  const tomorrowClimate = forecast[1];
  const recommendation = useMemo(() => {
    const fallbackToday: DailyClimatePoint = todayClimate || {
      date: '',
      dayLabelAr: 'اليوم',
      dayLabelEn: 'Today',
      solarKwh: selectedGov.baseSolarKwh,
      solarMj: Number((selectedGov.baseSolarKwh * 3.6).toFixed(1)),
      rainMm: selectedGov.baseRainMm,
      et0Mm: 3.4,
      tempMax: 24,
      tempMin: 12,
      humidity: selectedGov.baseHumidity,
      windKmh: 12,
    };
    return buildPredictiveRecommendation(fallbackToday, tomorrowClimate, selectedGov);
  }, [todayClimate, tomorrowClimate, selectedGov]);

  const [shareToast, setShareToast] = useState<{
    message: string;
    platform: 'instagram' | 'linkedin';
  } | null>(null);
  const shareToastTimerRef = useRef<number | null>(null);

  const frostGuidance = useMemo(() => getFrostPreventiveGuidance(forecast), [forecast]);
  const { shareLinks, linkedinCopyText, instagramCopyText } = useMemo<{
    shareLinks: ShareLinksBundle;
    linkedinCopyText: string;
    instagramCopyText: string;
  }>(() => {
    const buildShareUrl = (source: string) =>
      `https://sy-agri-climate-platform.pages.dev/?gov=${encodeURIComponent(selectedGov.id)}&utm_source=${source}`;
    const platformShareUrl = `https://sy-agri-climate-platform.pages.dev/?gov=${encodeURIComponent(selectedGov.id)}`;

    const operationalSummaryAr = `${frostGuidance.titleAr}: ${frostGuidance.adviceAr} · ${recommendation.irrigationActionAr} · ${recommendation.solarWindowAr}`;
    const operationalSummaryEn = `${frostGuidance.titleEn}: ${frostGuidance.adviceEn} · ${recommendation.irrigationActionEn} · ${recommendation.solarWindowEn}`;

    const xCompactSummaryAr = `${frostGuidance.titleAr} — ${recommendation.solarWindowAr}`;
    const xCompactSummaryEn = `${frostGuidance.titleEn} — ${recommendation.solarWindowEn}`;

    const whatsappUrl = buildShareUrl('whatsapp');
    const telegramUrl = buildShareUrl('telegram');
    const facebookUrl = buildShareUrl('facebook');
    const linkedInUrl = buildShareUrl('linkedin');
    const xUrl = buildShareUrl('x');

    const whatsappText =
      lang === 'ar'
        ? `🌿 النشرة الزراعية والمناخية الحية لمحافظة ${selectedGov.nameAr} من منظومة ELSO:\n${operationalSummaryAr}\n🔗 تابع التوقعات الحية لمحافظتك مجاناً: ${whatsappUrl}\n#المنصات_الزراعية #الزراعة_الذكية #سوريا`
        : `🌿 Live Agri-Climate Bulletin for ${selectedGov.nameEn} from ELSO:\n${operationalSummaryEn}\n🔗 Track free live forecasts for your governorate: ${whatsappUrl}\n#AgriTech #SmartFarming #Syria`;

    const telegramText =
      lang === 'ar'
        ? `🌿 النشرة الزراعية والمناخية الحية لمحافظة ${selectedGov.nameAr} من منظومة ELSO:\n${operationalSummaryAr}\n🔗 تابع التوقعات الحية لمحافظتك مجاناً: ${telegramUrl}\n#المنصات_الزراعية #الزراعة_الذكية #سوريا`
        : `🌿 Live Agri-Climate Bulletin for ${selectedGov.nameEn} from ELSO:\n${operationalSummaryEn}\n🔗 Track free live forecasts for your governorate: ${telegramUrl}\n#AgriTech #SmartFarming #Syria`;

    const facebookQuoteText =
      lang === 'ar'
        ? `🌱 قرارات زراعية أدق وحماية لمحاصيلك في محافظة ${selectedGov.nameAr}!\n${operationalSummaryAr}\nاكتشف منظومة الزراعة الذكية والتنبؤ المناخي (ELSO) لـ 14 محافظة سورية مجاناً:\n${facebookUrl}\n#المنصات_الزراعية #الزراعة_الذكية #مزارعي_سوريا #التنبؤ_المناخي #الطاقة_الشمسية`
        : `🌱 Smarter farming decisions & crop protection in ${selectedGov.nameEn}!\n${operationalSummaryEn}\nExplore the Smart Agriculture & Climate Forecasting Platform (ELSO) across 14 Syrian governorates for free:\n${facebookUrl}\n#AgriTech #SmartFarming #SyrianFarmers #ClimateForecast #SolarEnergy`;

    const linkedInText =
      lang === 'ar'
        ? `📊 قراءة تحليلية ومناخية حية لمحافظة ${selectedGov.nameAr} عبر منظومة ELSO:\n${operationalSummaryAr}\nنموذج يجمع بين النمذجة الفيزيائية للفقد الحراري (ELSO)، علم البيانات، وبيانات الأرصاد الجوية الحية لدعم القطاع الزراعي والطاقي في سوريا.\n🔗 استكشف المنصة: ${linkedInUrl}\n#المنصات_الزراعية #علم_البيانات #الزراعة_الذكية #الطاقة_المتجددة #AgriTech #DataScience #ELSO`
        : `📊 Live Climate & Agronomic Analysis for ${selectedGov.nameEn} via ELSO:\n${operationalSummaryEn}\nCombining physical thermal-loss modeling (ELSO), data science, and live weather data to empower agriculture and clean energy in Syria.\n🔗 Explore the platform: ${linkedInUrl}\n#AgriTech #DataScience #SmartFarming #RenewableEnergy #ELSO`;

    const instagramText =
      lang === 'ar'
        ? `🌿 حالة الطقس والتوصية الزراعية اليوم في ${selectedGov.nameAr} من منظومة ELSO ☀️💧\n${operationalSummaryAr}\nرابط المنصة في البايو أو عبر: ${buildShareUrl('instagram')}\n#المنصات_الزراعية #الزراعة_الذكية #زراعة #سوريا #اللاذقية #دمشق #حمص #حلب #طاقة_شمسية`
        : `🌿 Today's Weather & Agri Advisory in ${selectedGov.nameEn} from ELSO ☀️💧\n${operationalSummaryEn}\nPlatform link in bio or at: ${buildShareUrl('instagram')}\n#AgriTech #SmartFarming #Agriculture #Syria #SolarEnergy`;

    const xTweetText =
      lang === 'ar'
        ? `🌦️ التوصية الزراعية الحية لـ ${selectedGov.nameAr} عبر منظومة ELSO: ${xCompactSummaryAr} 🔗 ${xUrl} #المنصات_الزراعية #الزراعة_الذكية #سوريا`
        : `🌦️ Live Agri Advisory for ${selectedGov.nameEn} via ELSO: ${xCompactSummaryEn} 🔗 ${xUrl} #AgriTech #SmartFarming #Syria`;

    return {
      linkedinCopyText: linkedInText,
      instagramCopyText: instagramText,
      shareLinks: {
        whatsappShareUrl: `https://wa.me/?text=${encodeURIComponent(whatsappText)}`,
        telegramShareUrl: `https://t.me/share/url?url=${encodeURIComponent(telegramUrl)}&text=${encodeURIComponent(telegramText)}`,
        facebookShareUrl: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(facebookUrl)}&quote=${encodeURIComponent(facebookQuoteText)}`,
        linkedinShareUrl: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(linkedInUrl || platformShareUrl)}`,
        xShareUrl: `https://twitter.com/intent/tweet?text=${encodeURIComponent(xTweetText)}`,
        instagramShareUrl: 'https://www.instagram.com/',
      },
    };
  }, [lang, selectedGov.id, selectedGov.nameAr, selectedGov.nameEn, frostGuidance, recommendation]);

  const copyShareTextToClipboard = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch {
      // Ignore clipboard failures
    }
  };

  const triggerShareToast = (platform: 'instagram' | 'linkedin', message: string) => {
    setShareToast({ platform, message });
    if (shareToastTimerRef.current) window.clearTimeout(shareToastTimerRef.current);
    shareToastTimerRef.current = window.setTimeout(() => setShareToast(null), 5000);
  };

  const handleShareLinkedIn = () => {
    void copyShareTextToClipboard(linkedinCopyText);
    triggerShareToast(
      'linkedin',
      lang === 'ar'
        ? 'تم نسخ نص القراءة التحليلية والرابط للحافظة، جاري فتح لينكدإن لتسهيل لصقه في منشورك.'
        : 'Analytical post & link copied to clipboard. Opening LinkedIn for your post.'
    );
  };

  const handleShareInstagram = () => {
    void copyShareTextToClipboard(instagramCopyText);
    triggerShareToast(
      'instagram',
      lang === 'ar'
        ? 'تم نسخ نص التوصية والرابط، جاري فتح إنستغرام للصقها في قصتك أو منشورك'
        : 'Summary & link copied! Opening Instagram to paste into your story or post.'
    );
  };

  const unreadCount = Math.max(0, notifications.length - seenNotifCount);

  const handleMarkAllRead = () => {
    setSeenNotifCount(notifications.length);
    localStorage.setItem('syria_agri_seen_notifs', String(notifications.length));
  };

  const scrollToSection = (id: string) => {
    if (id === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const clearTabFromUrl = (tabSlug: 'studies' | 'climate' | 'agronomy' | 'solar') => {
    try {
      const url = new URL(window.location.href);
      let changed = false;
      if (url.searchParams.get('tab') === tabSlug) {
        url.searchParams.delete('tab');
        changed = true;
      }
      if (url.hash.toLowerCase() === `#${tabSlug}`) {
        url.hash = '';
        changed = true;
      }
      const slugRegex = new RegExp(`\\/${tabSlug}\\/?$`, 'i');
      if (slugRegex.test(url.pathname)) {
        url.pathname = url.pathname.replace(slugRegex, '/') || '/';
        changed = true;
      }
      if (changed) {
        window.history.replaceState(null, '', url.toString());
      }
    } catch {
      // Ignore history access errors
    }
  };

  const navigateToTab = (tab: MainTabId, sectionId?: string) => {
    if (requiresMandatoryRegistration) {
      setActiveMainTab('overview');
      return;
    }
    if (tab === 'climate' && !canAccessClimate) {
      clearTabFromUrl('climate');
      setActiveMainTab('overview');
      setClimateBlockedModalOpen(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (tab === 'agronomy' && !canAccessAgronomy) {
      clearTabFromUrl('agronomy');
      setActiveMainTab('overview');
      setAgronomyBlockedModalOpen(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (tab === 'solar' && !canAccessSolar) {
      clearTabFromUrl('solar');
      setActiveMainTab('overview');
      setSolarBlockedModalOpen(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (tab === 'studies' && !canAccessStudies) {
      clearTabFromUrl('studies');
      setActiveMainTab('overview');
      setStudiesBlockedModalOpen(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (tab === 'exchange' && activeMainTab !== 'exchange') {
      playMarketOpenTone();
    }
    setActiveMainTab(tab);
    if (sectionId) {
      window.setTimeout(() => {
        scrollToSection(sectionId);
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenFactoryRegistration = () => {
    setPreferredRegistrationEntityType('factory');
    setRegistrationPreselectSeq((n) => n + 1);
    if (!requiresMandatoryRegistration) {
      navigateToTab('market', 'ecosystem-section');
    }
  };

  const handleSignIn = async () => {
    if (signInInFlightRef.current) return;
    signInInFlightRef.current = true;
    try {
      const signedInUser = await signInWithGoogle();
      if (!signedInUser) {
        pendingRoleTargetRef.current = null;
        pendingTeamGateRef.current = null;
        setPendingTeamGate(null);
        return;
      }
      if (firestoreOnlineRef.current === false) {
        const ok = await retryFirestoreConnection();
        setFirestoreOnline(ok);
      }
    } catch {
      pendingRoleTargetRef.current = null;
      pendingTeamGateRef.current = null;
      setPendingTeamGate(null);
      // Popup closed or cancelled by user
    } finally {
      signInInFlightRef.current = false;
    }
  };

  const handleSwitchRole = async (targetRole: PlatformRole) => {
    setRoleNotice('');
    if (targetRole === 'farmer') {
      pendingRoleTargetRef.current = null;
      pendingTeamGateRef.current = null;
      setPendingTeamGate(null);
      setRequestedRole('farmer');
      return;
    }

    if (!user) {
      if (signInInFlightRef.current) return;
      pendingRoleTargetRef.current = targetRole;
      if (
        targetRole === 'admin' ||
        targetRole === 'data_entry' ||
        targetRole === 'agronomy_lead' ||
        targetRole === 'marketing'
      ) {
        pendingTeamGateRef.current = targetRole;
        setPendingTeamGate(targetRole);
      }
      await handleSignIn();
      return;
    }

    if (targetRole === 'admin' && !isSuperAdmin) {
      setRequestedRole('farmer');
      setActiveMainTab('overview');
      setRoleNotice(
        lang === 'ar'
          ? 'تم رفض الدخول: هذا البريد الإلكتروني غير مدرج ضمن قائمة فريق المؤسسة المعتمد لهذه الصلاحية. تم إعادتك كزائر عادي.'
          : 'Access denied: this Gmail account is not authorized for the Super Admin portal. Redirected as a regular visitor.'
      );
      void logoutUser();
      return;
    }

    if (
      (targetRole === 'data_entry' && !isSuperAdmin && !isDataEntryRole) ||
      (targetRole === 'agronomy_lead' && !isSuperAdmin && !isAgronomyLeadRole) ||
      (targetRole === 'marketing' && !isSuperAdmin && !isMarketingRole)
    ) {
      setRequestedRole('farmer');
      setActiveMainTab('overview');
      setRoleNotice(
        lang === 'ar'
          ? 'تم رفض الدخول: هذا البريد الإلكتروني غير مدرج ضمن قائمة فريق المؤسسة المعتمد لهذه الصلاحية. تم إعادتك كزائر عادي.'
          : 'Access denied: this Gmail account is not listed in the authorized team roster for this portal. Redirected as a regular visitor.'
      );
      void logoutUser();
      return;
    }

    if (targetRole === 'data_entry') {
      setActiveMainTab('market');
    } else if (
      targetRole === 'agronomy_lead' ||
      targetRole === 'marketing' ||
      targetRole === 'admin'
    ) {
      setActiveMainTab('data_admin');
    }

    setRequestedRole(targetRole);
  };

  const handleSignOutToFarmer = async () => {
    setRoleNotice('');
    pendingRoleTargetRef.current = null;
    pendingTeamGateRef.current = null;
    setPendingTeamGate(null);
    setRequestedRole('farmer');
    setAwaitingPostSubmitAck(false);
    setSessionSubmittedRegUid(null);
    setMyRegsLoadedUid(null);
    setApprovedRoleLoadedUid(null);
    setChatOpen(false);
    setPortalGrant(null);
    portalRequestedTabRef.current = null;
    await logoutUser();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openGuidedChat = (
    topic: 'agronomy' | 'market' | 'support',
    subject: string,
    targetUid = 'support_admin',
    threadId: string | null = null,
    details = '',
    serviceTypeOverride?: 'solar' | 'agronomy' | 'market' | 'support'
  ) => {
    setChatPrefillTopic(topic);
    setChatPrefillServiceType(serviceTypeOverride || topic);
    setChatPrefillSubject(subject);
    setChatPrefillDetails(details);
    setChatPrefillTargetUid(targetUid);
    setChatInitialThreadId(threadId);
    setChatOpen(true);
  };

  const handleSubmitLocalConsultation = (
    req: Omit<LocalConsultationRequest, 'id' | 'status' | 'createdAtIso'>
  ) => {
    const record: LocalConsultationRequest = {
      ...req,
      id: `local-${Date.now()}`,
      status: 'open',
      createdAtIso: new Date().toISOString(),
    };
    setLocalConsultations((prev) => [record, ...prev]);
  };

  const handleToggleLocalConsultationStatus = (id: string) => {
    setLocalConsultations((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, status: c.status === 'open' ? 'resolved' : 'open' } : c
      )
    );
  };

  const [summaryRefreshTrigger, setSummaryRefreshTrigger] = useState(0);
  const [riskMetrics, setRiskMetrics] = useState<{
    rainDeviationPct: number | null;
    avg7DayDeficit: number;
    frostDaysCount: number;
  }>({
    rainDeviationPct: null,
    avg7DayDeficit: 0,
    frostDaysCount: 0,
  });
  const [elsoPreset, setElsoPreset] = useState<{
    application: ElsoApplicationType;
    farmAreaDunams?: number;
    nonce: number;
  } | null>(null);

  const handleTriggerElsoFromRegion = (govId: string, application: ElsoApplicationType) => {
    setSelectedGovId(govId);
    setElsoPreset({ application, nonce: Date.now() });
    navigateToTab('solar', 'elso-section');
  };

  const handleOpenElsoFromRegistration = (payload: {
    governorateId: string;
    areaDunams: number;
  }) => {
    if (user?.uid) {
      setSessionSubmittedRegUid(user.uid);
    }
    setAwaitingPostSubmitAck(false);
    setRequestedRole('farmer');
    setSelectedGovId(payload.governorateId);
    setElsoPreset({
      application: 'irrigation_pumps',
      farmAreaDunams: payload.areaDunams > 0 ? payload.areaDunams : undefined,
      nonce: Date.now(),
    });
    setActiveMainTab('solar');
    window.setTimeout(() => {
      scrollToSection('elso-section');
    }, 100);
  };

  const mainTabs = useMemo<
    {
      id: MainTabId;
      labelAr: string;
      labelEn: string;
      icon: React.ReactNode;
    }[]
  >(() => {
    const allTabs: {
      id: MainTabId;
      labelAr: string;
      labelEn: string;
      icon: React.ReactNode;
    }[] = [
      {
        id: 'overview',
        labelAr: 'الرئيسية والتوصيات',
        labelEn: 'Home & Advice',
        icon: <Home className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'climate',
        labelAr: 'التحليل المناخي والأمطار',
        labelEn: 'Climate & Rain',
        icon: canAccessClimate ? (
          <CloudRain className="w-4 h-4 shrink-0" />
        ) : (
          <Lock className="w-3.5 h-3.5 shrink-0 text-amber-700" />
        ),
      },
      {
        id: 'agronomy',
        labelAr: 'الزراعة والتسميد والصيدلية',
        labelEn: 'Agronomy, Fertilizer & Pharmacy',
        icon: canAccessAgronomy ? (
          <Sprout className="w-4 h-4 shrink-0" />
        ) : (
          <Lock className="w-3.5 h-3.5 shrink-0 text-amber-700" />
        ),
      },
      {
        id: 'solar',
        labelAr: 'الطاقة الشمسية ELSO',
        labelEn: 'Solar ELSO',
        icon: canAccessSolar ? (
          <Sun className="w-4 h-4 shrink-0" />
        ) : (
          <Lock className="w-3.5 h-3.5 shrink-0 text-amber-700" />
        ),
      },
      {
        id: 'exchange',
        labelAr: 'السوق',
        labelEn: 'Market',
        icon: <Store className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'market',
        labelAr: 'بوابة التسجيل',
        labelEn: 'Registration Gate',
        icon: <UserPlus className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'studies',
        labelAr: 'الدراسات والنموذج المالي',
        labelEn: 'Studies & Financial Model',
        icon: canAccessStudies ? (
          <BookOpen className="w-4 h-4 shrink-0" />
        ) : (
          <Lock className="w-3.5 h-3.5 shrink-0 text-amber-700" />
        ),
      },
      {
        id: 'data_admin',
        labelAr:
          activeRole === 'admin' && isSuperAdmin
            ? 'البيانات والإدارة'
            : activeRole === 'agronomy_lead'
              ? 'الاستشارات والجودة'
              : activeRole === 'marketing'
                ? 'الشراكات والتسويق'
                : 'البيانات والاستشارات',
        labelEn:
          activeRole === 'admin' && isSuperAdmin
            ? 'Data & Admin'
            : activeRole === 'agronomy_lead'
              ? 'Consultations & Quality'
              : activeRole === 'marketing'
                ? 'Partnerships & Marketing'
                : 'Data & Requests',
        icon: <Database className="w-4 h-4 shrink-0" />,
      },
    ];
    return activeRole === 'farmer' || activeRole === 'data_entry'
      ? allTabs.filter((tab) => tab.id !== 'data_admin')
      : allTabs;
  }, [activeRole, isSuperAdmin, canAccessStudies, canAccessClimate, canAccessAgronomy, canAccessSolar]);

  useEffect(() => {
    if (
      (activeRole === 'farmer' || activeRole === 'data_entry') &&
      activeMainTab === 'data_admin'
    ) {
      setActiveMainTab(activeRole === 'data_entry' ? 'market' : 'overview');
    }
    if (activeMainTab === 'climate' && !canAccessClimate) {
      setActiveMainTab('overview');
    }
    if (activeMainTab === 'agronomy' && !canAccessAgronomy) {
      setActiveMainTab('overview');
    }
    if (activeMainTab === 'solar' && !canAccessSolar) {
      setActiveMainTab('overview');
    }
    if (activeMainTab === 'studies' && !canAccessStudies) {
      setActiveMainTab('overview');
    }
    if (pendingAgronomyOpenRef.current && authReady && user) {
      if (canAccessAgronomy && !requiresMandatoryRegistration) {
        pendingAgronomyOpenRef.current = false;
        setAgronomyBlockedModalOpen(false);
        setActiveMainTab('agronomy');
      } else if (isSuperAdmin || firestoreOnline !== true || approvedRoleLoadedUid === user.uid) {
        pendingAgronomyOpenRef.current = false;
      }
    }
    if (pendingSolarOpenRef.current && authReady && user) {
      if (canAccessSolar && !requiresMandatoryRegistration) {
        pendingSolarOpenRef.current = false;
        setSolarBlockedModalOpen(false);
        setActiveMainTab('solar');
      } else if (isSuperAdmin || firestoreOnline !== true || approvedRoleLoadedUid === user.uid) {
        pendingSolarOpenRef.current = false;
      }
    }
    if (requiresMandatoryRegistration) {
      if (activeMainTab !== 'overview') {
        setActiveMainTab('overview');
      }
      if (chatOpen) {
        setChatOpen(false);
      }
    }
  }, [
    activeRole,
    activeMainTab,
    canAccessStudies,
    canAccessClimate,
    canAccessAgronomy,
    canAccessSolar,
    requiresMandatoryRegistration,
    chatOpen,
    authReady,
    user,
    isSuperAdmin,
    firestoreOnline,
    approvedRoleLoadedUid,
  ]);

  // Guard direct URL access for protected tabs (climate, agronomy, solar, studies) once auth & role state settle
  useEffect(() => {
    if (!authReady) return;
    if (user && !isSuperAdmin && firestoreOnline === true && approvedRoleLoadedUid !== user.uid) {
      return;
    }

    const checkProtectedUrlAccess = () => {
      try {
        const url = new URL(window.location.href);
        const wantsClimate =
          url.searchParams.get('tab') === 'climate' ||
          url.hash.toLowerCase() === '#climate' ||
          /\/climate\/?$/i.test(url.pathname);
        if (wantsClimate) {
          if (canAccessClimate && !requiresMandatoryRegistration) {
            setActiveMainTab('climate');
          } else {
            clearTabFromUrl('climate');
            setActiveMainTab('overview');
            setClimateBlockedModalOpen(true);
          }
          return;
        }

        const wantsAgronomy =
          url.searchParams.get('tab') === 'agronomy' ||
          url.hash.toLowerCase() === '#agronomy' ||
          /\/agronomy\/?$/i.test(url.pathname);
        if (wantsAgronomy) {
          if (canAccessAgronomy && !requiresMandatoryRegistration) {
            setActiveMainTab('agronomy');
          } else {
            clearTabFromUrl('agronomy');
            setActiveMainTab('overview');
            setAgronomyBlockedModalOpen(true);
          }
          return;
        }

        const wantsSolar =
          url.searchParams.get('tab') === 'solar' ||
          url.hash.toLowerCase() === '#solar' ||
          /\/solar\/?$/i.test(url.pathname);
        if (wantsSolar) {
          if (canAccessSolar && !requiresMandatoryRegistration) {
            setActiveMainTab('solar');
          } else {
            clearTabFromUrl('solar');
            setActiveMainTab('overview');
            setSolarBlockedModalOpen(true);
          }
          return;
        }

        const wantsStudies =
          url.searchParams.get('tab') === 'studies' ||
          url.hash.toLowerCase() === '#studies' ||
          /\/studies\/?$/i.test(url.pathname);
        if (!wantsStudies) return;

        if (canAccessStudies && !requiresMandatoryRegistration) {
          setActiveMainTab('studies');
        } else {
          clearTabFromUrl('studies');
          setActiveMainTab('overview');
          setStudiesBlockedModalOpen(true);
        }
      } catch {
        // Ignore URL parsing errors
      }
    };

    checkProtectedUrlAccess();
    window.addEventListener('hashchange', checkProtectedUrlAccess);
    window.addEventListener('popstate', checkProtectedUrlAccess);
    return () => {
      window.removeEventListener('hashchange', checkProtectedUrlAccess);
      window.removeEventListener('popstate', checkProtectedUrlAccess);
    };
  }, [authReady, user, isSuperAdmin, firestoreOnline, approvedRoleLoadedUid, canAccessStudies, canAccessClimate, canAccessAgronomy, canAccessSolar, requiresMandatoryRegistration]);

  const climateViewScope: 'overview' | 'climate' | 'none' =
    activeMainTab === 'overview'
      ? 'overview'
      : activeMainTab === 'climate' && canAccessClimate
        ? 'climate'
        : 'none';

  const showSidebarMap =
    activeMainTab !== 'agronomy' &&
    activeMainTab !== 'solar' &&
    activeMainTab !== 'exchange' &&
    activeMainTab !== 'market' &&
    activeMainTab !== 'studies';

  if (isJuryView) {
    return (
      <JuryPresentationView
        lang={lang}
        onExitJury={() => {
          setIsJuryView(false);
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete('view');
            window.history.replaceState({}, '', url.toString());
          } catch {
            // Ignore history error
          }
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#052E1C]">
      <div
        className={`flex flex-col flex-1 ${
          requiresMandatoryRegistration ? 'pointer-events-none select-none' : ''
        }`}
        aria-hidden={requiresMandatoryRegistration ? true : undefined}
      >
      <TopHeader
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
        selectedGovId={selectedGovId}
        selectedGovernorate={selectedGov}
        onSelectGov={setSelectedGovId}
        user={user}
        isSuperAdmin={isSuperAdmin}
        activeRole={activeRole}
        onSwitchRole={(r) => void handleSwitchRole(r)}
        roleNotice={roleNotice}
        onDismissRoleNotice={() => setRoleNotice('')}
        onSignIn={handleSignIn}
        onSignOut={() => void handleSignOutToFarmer()}
        activeMainTab={activeMainTab}
        onSelectTab={(tab) => navigateToTab(tab)}
        notifications={notifications}
        unreadCount={unreadCount}
        soundEnabled={soundEnabled}
        onToggleSound={() =>
          setSoundEnabled((prev) => {
            const next = !prev;
            setGlobalSoundEnabled(next);
            if (next) {
              // Unlock Web Audio on gesture and give subtle confirmation
              playMarketOpenTone();
              window.setTimeout(() => playSoftTick(), 20);
            }
            return next;
          })
        }
        onMarkAllRead={handleMarkAllRead}
        onTestSound={playNotificationChime}
        onOpenChat={() =>
          openGuidedChat(
            'agronomy',
            lang === 'ar'
              ? `استشارة زراعية للمهندس (${selectedGov.nameAr})`
              : `Engineer Consultation (${selectedGov.nameEn})`
          )
        }
        onOpenPackages={() => setPartnerPackagesOpen(true)}
        onOpenAccessPortal={() => {
          portalRequestedTabRef.current = null;
          setPortalDefaultCategory(portalGrant?.category || 'admin');
          setPortalModalOpen(true);
        }}
        hasPortalAccess={Boolean(portalGrant && portalGrant.expiresAt > Date.now())}
      />

      <main className="flex-1 bg-gradient-to-b from-[#F3EFE6]/45 to-[#FBF9F5]">
        {user && myPartnerAlerts.length > 0 && (
          <PartnerAlertBanner lang={lang} alerts={myPartnerAlerts} />
        )}
        {authReady && !user && (
          <RegistrationCtaBanner
            lang={lang}
            onStartRegistration={async () => {
              pendingRoleTargetRef.current = null;
              await handleSignIn();
            }}
          />
        )}
        {hasPendingRegistration && !requiresMandatoryRegistration && (
          <div className="bg-amber-50 border-b border-amber-200">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-amber-900">
              <span>
                {lang === 'ar'
                  ? 'طلب تسجيلك تم استلامه وهو قيد المراجعة من المشرفة العليا.'
                  : 'Your registration request has been received and is currently under review by the admin.'}
              </span>
            </div>
          </div>
        )}
        {/* Role Context Strip (Data Entry / Engineer / Super Admin) */}
        {activeRole === 'data_entry' && user && (
          <div className="bg-sky-50 border-b border-sky-200">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-sky-900">
                <UserCheck className="w-4 h-4 shrink-0 text-sky-700" />
                <span>
                  {lang === 'ar'
                    ? `وضع موظف إدخال البيانات (تسجيل فقط) — ${activeStaffDisplayName}`
                    : `Data Entry Staff Mode (Stage 1 only) — ${activeStaffDisplayName}`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigateToTab('market', 'ecosystem-section')}
                  className="px-3 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
                >
                  {lang === 'ar' ? 'فتح نموذج التسجيل' : 'Open Registration Form'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOutToFarmer()}
                  className="px-3 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeRole === 'agronomy_lead' && user && (
          <div className="bg-teal-50 border-b border-teal-200">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-teal-900">
                <Stethoscope className="w-4 h-4 shrink-0 text-teal-700" />
                <span>
                  {lang === 'ar'
                    ? `وضع المشرف الفني والزراعي (Agronomy Lead) — ${activeStaffDisplayName}`
                    : `Agronomy Lead Mode — ${activeStaffDisplayName}`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigateToTab('data_admin')}
                  className="px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
                >
                  {lang === 'ar' ? 'فتح الاستشارات والجودة' : 'Open Consultations & Quality'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOutToFarmer()}
                  className="px-3 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeRole === 'marketing' && user && (
          <div className="bg-amber-50 border-b border-amber-200">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                <Megaphone className="w-4 h-4 shrink-0 text-amber-700" />
                <span>
                  {lang === 'ar'
                    ? `وضع أخصائي الشراكات والتسويق (Marketing) — ${activeStaffDisplayName}`
                    : `Marketing & Partnerships Mode — ${activeStaffDisplayName}`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigateToTab('data_admin')}
                  className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                >
                  {lang === 'ar' ? 'فتح الشراكات والتسويق' : 'Open Partnerships'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOutToFarmer()}
                  className="px-3 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeRole === 'engineer' && user && !requiresMandatoryRegistration && (
          <div className="bg-white border-b border-[#052E1C]/10">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <UserCheck className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? `وضع المهندس (engineer) — ${activeStaffDisplayName}`
                    : `Engineer Mode — ${activeStaffDisplayName}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOutToFarmer()}
                className="px-3 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>
                  {lang === 'ar' ? 'تسجيل الخروج والعودة لدور المزارع' : 'Sign Out to Farmer'}
                </span>
              </button>
            </div>
          </div>
        )}

        {activeRole === 'admin' && isSuperAdmin && (
          <div className="deep-forest-surface text-white border-b border-emerald-500/30">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-200">
                <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? `وضع الإدارة العليا (Super Admin) — ${SUPER_ADMIN_TITLE_AR}`
                    : `Super Admin Mode — ${SUPER_ADMIN_TITLE_EN}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOutToFarmer()}
                className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>
                  {lang === 'ar' ? 'تسجيل الخروج (العودة لدور farmer)' : 'Sign Out (Return to Farmer)'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Top 6-Tab Workspace Bar */}
        <div className="bg-white/95 border-b border-[#052E1C]/10">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label={lang === 'ar' ? 'أقسام المنصة الرئيسية' : 'Main Platform Tabs'}
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 flex-1 min-w-0"
            >
              {mainTabs.map((tab) => {
                const isActive = activeMainTab === tab.id;
                const isLockedStudiesTab = tab.id === 'studies' && !canAccessStudies;
                const isLockedClimateTab = tab.id === 'climate' && !canAccessClimate;
                const isLockedAgronomyTab = tab.id === 'agronomy' && !canAccessAgronomy;
                const isLockedSolarTab = tab.id === 'solar' && !canAccessSolar;
                const isLockedTab =
                  isLockedStudiesTab ||
                  isLockedClimateTab ||
                  isLockedAgronomyTab ||
                  isLockedSolarTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={
                      isLockedClimateTab
                        ? lang === 'ar'
                          ? 'التحليل المناخي والأمطار (قسم تقني محمي ومخصص لمحللي وعلماء البيانات المعتمدين)'
                          : 'Climate & Rainfall Analysis (protected technical section for authorized analysts)'
                        : isLockedAgronomyTab
                          ? lang === 'ar'
                            ? 'الزراعة والتسميد والصيدلية (قسم محمي ومخصص للإدارة والمهندسين الزراعيين والصيادلة الزراعيين)'
                            : 'Agronomy, Fertilization & Pharmacy (protected for admin, agricultural engineers & pharmacists)'
                          : isLockedSolarTab
                            ? lang === 'ar'
                              ? 'الطاقة الشمسية ELSO (قسم محمي ومخصص للإدارة وشركات الطاقة والمهندسين الحاصلين على الاعتماد)'
                              : 'Solar ELSO (protected for admin, solar companies & accredited engineers)'
                            : isLockedStudiesTab
                              ? lang === 'ar'
                                ? 'الدراسات والنموذج المالي (قسم محمي ومخصص للإدارة العليا والإدارة المالية)'
                                : 'Studies & Financial Model (protected for Senior Admin & Financial Management)'
                              : undefined
                    }
                    onClick={() => navigateToTab(tab.id)}
                    className={`min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-[13px] font-bold flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'gloss-emerald text-white shadow-sm'
                        : isLockedTab
                          ? 'bg-amber-50/75 text-[#052E1C]/85 hover:bg-amber-100/80 border border-amber-500/35'
                          : 'bg-[#F3EFE6]/70 text-[#052E1C]/80 hover:bg-[#F3EFE6] hover:text-[#052E1C] border border-[#052E1C]/10'
                    }`}
                  >
                    {tab.icon}
                    <span>{lang === 'ar' ? tab.labelAr : tab.labelEn}</span>
                  </button>
                );
              })}
            </div>

            {showSidebarMap && (
              <button
                type="button"
                onClick={() => scrollToSection('map-section')}
                className="lg:hidden min-h-[40px] px-3 py-2 rounded-xl border border-emerald-700/30 bg-emerald-50 text-emerald-900 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                <span>{lang === 'ar' ? 'الخريطة' : 'Map'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Desktop Split Workspace: Sticky Right Interactive Map + Left Bento Grid for Selected Tab */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
            {/* RIGHT SIDE (Pinned / Sticky on lg+): Interactive Syria Crop & Scenic Map */}
            {showSidebarMap && (
              <aside
                className={`lg:col-span-5 xl:col-span-4 order-2 ${
                  lang === 'ar' ? 'lg:order-1' : 'lg:order-2'
                } lg:sticky ${
                  user && isSuperAdmin
                    ? 'lg:top-[172px] lg:max-h-[calc(100vh-188px)]'
                    : 'lg:top-[132px] lg:max-h-[calc(100vh-148px)]'
                } lg:overflow-y-auto`}
              >
                <SyriaCropMap
                  lang={lang}
                  selectedGov={selectedGov}
                  onSelectGov={setSelectedGovId}
                  markers={mapMarkers}
                  onStartChatWithMarker={(marker) =>
                    openGuidedChat(
                      marker.entityType === 'pharmacy' ? 'agronomy' : 'market',
                      `${marker.displayName} · ${marker.crop}`,
                      marker.ownerUid
                    )
                  }
                  onOpenFarmerPortal={(govId) => {
                    setPortalGovId(govId);
                    navigateToTab('market', 'ecosystem-section');
                  }}
                  referencePrices={referencePrices}
                  shippingRatesCsvUrl={
                    dataHubConfig.shippingRatesCsvUrl || DEFAULT_SHIPPING_RATES_CSV_URL
                  }
                  exchangeRateSyp={dataHubConfig.exchangeRateSyp ?? 145}
                  canAccessDetailedOrder={isSuperAdmin || approvedRole?.role === 'merchant'}
                  compactSidebar={true}
                />
              </aside>
            )}

            {/* LEFT SIDE (Organized Bento Grid for Active Tab) */}
            <div
              className={`${
                showSidebarMap
                  ? `lg:col-span-7 xl:col-span-8 order-1 ${
                      lang === 'ar' ? 'lg:order-2' : 'lg:order-1'
                    }`
                  : 'lg:col-span-12'
              } min-w-0 space-y-5`}
            >
              {/* TAB 1 (OVERVIEW): Live Deal Activity Pulse (Zero PII / Zero Financials) */}
              {activeMainTab === 'overview' && (
                <>
                  <LiveDealActivityTicker
                    lang={lang}
                    activity={publicDealActivity}
                    compact={true}
                    onOpenMarket={() => navigateToTab('exchange', 'market-section')}
                  />
                  <HomeAudioBriefingCard
                    lang={lang}
                    selectedGov={selectedGov}
                    forecast={forecast}
                    forecastSource={forecastSource}
                    forecastLoading={forecastLoading}
                    recommendation={recommendation}
                    onOpenMarket={() => navigateToTab('exchange', 'market-section')}
                  />
                </>
              )}

              {/* TAB 1 (OVERVIEW): Farmer Quick Welcome Bento Card (Farmer role only) */}
              {activeMainTab === 'overview' && activeRole === 'farmer' && (
                <section
                  aria-label={
                    lang === 'ar' ? 'استقبال المزارع السريع' : 'Farmer Quick Welcome'
                  }
                  className="bg-white border border-[#052E1C]/12 rounded-2xl p-5 sm:p-6 shadow-xs"
                >
                  <div className="space-y-4">
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#052E1C] leading-tight text-balance">
                      {lang === 'ar'
                        ? 'أخبرنا عن مزرعتك، ونحن نحسب لك'
                        : 'Tell us about your farm, and we calculate for you'}
                    </h2>

                    <p className="text-sm text-[#052E1C]/80 leading-relaxed max-w-2xl">
                      {lang === 'ar'
                        ? 'حدّد محافظتك ونوع زراعتك، وسنجهّز لك رابطاً مباشراً لتنبيهات الصقيع وموعد الري وحجم الطاقة الشمسية والبطاريات لمزرعتك.'
                        : 'Select your governorate and farming type, and we will prepare a direct link for frost alerts, irrigation timing, and solar & battery sizing for your farm.'}
                    </p>

                    <p className="text-xs sm:text-sm font-semibold text-emerald-800 leading-relaxed">
                      {lang === 'ar'
                        ? 'الاستخدام مجاني بالكامل | بدون أجهزة أو حساسات في البداية | دقيقتان فقط وتبدأ فوراً.'
                        : 'Completely free to use | No devices or sensors required at first | Just 2 minutes to start immediately.'}
                    </p>

                    <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#052E1C]/10 bg-[#FBF9F5]">
                      <img
                        src="/farmer-welcome.png"
                        alt={
                          lang === 'ar'
                            ? 'مزرعة سورية مروية بالطاقة الشمسية والتنقيط الذكي'
                            : 'Syrian farm with solar-powered precision drip irrigation'
                        }
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.dataset.fallbackApplied) return;
                          img.dataset.fallbackApplied = '1';
                          img.src = '/src/assets/images/farmer_welcome_1797167418610.jpg';
                        }}
                        className="w-full h-auto aspect-video object-cover block"
                      />
                    </div>

                    {/* Single-Line 3-Step Flow Strip */}
                    <div
                      aria-label={
                        lang === 'ar'
                          ? 'خطوات استخدام المنصة'
                          : 'Platform 3-step workflow'
                      }
                      className="w-full max-w-xl rounded-xl border border-[#052E1C]/10 bg-[#FBF9F5] px-3 sm:px-4 py-2.5 overflow-x-auto"
                    >
                      <div className="flex items-center justify-between gap-2 sm:gap-3 whitespace-nowrap text-[11px] sm:text-xs font-bold text-[#052E1C]">
                        <span className="shrink-0">
                          {lang === 'ar' ? '1. اختر محافظتك' : '1. Choose Governorate'}
                        </span>
                        <span className="text-emerald-700 font-extrabold shrink-0" aria-hidden="true">
                          {lang === 'ar' ? '←' : '→'}
                        </span>
                        <span className="shrink-0">
                          {lang === 'ar'
                            ? '2. شاهد تنبيه الصقيع والري'
                            : '2. View Frost & Irrigation Alert'}
                        </span>
                        <span className="text-emerald-700 font-extrabold shrink-0" aria-hidden="true">
                          {lang === 'ar' ? '←' : '→'}
                        </span>
                        <span className="shrink-0 font-mono-tabular">
                          {lang === 'ar' ? '3. احسب الطاقة (ELSO)' : '3. Size Solar (ELSO)'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => navigateToTab('solar', 'elso-section')}
                        className="min-h-[44px] w-full sm:w-auto py-2.5 px-6 rounded-xl gloss-emerald text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                      >
                        <span>
                          {lang === 'ar'
                            ? 'ابدأ حساب مزرعتك مجاناً'
                            : 'Start calculating your farm for free'}
                        </span>
                        <ArrowDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {/* Persistent ClimateForecastHeader: renders Bento Grid for 'overview' and 'climate', and stays mounted ('none') for live < 2°C instant audio/popup alerts + risk metrics */}
              <ClimateForecastHeader
                lang={lang}
                userRole={activeRole}
                selectedGov={selectedGov}
                onSelectGov={setSelectedGovId}
                forecast={forecast}
                forecastSource={forecastSource}
                recommendation={recommendation}
                loading={forecastLoading}
                viewScope={climateViewScope}
                onJumpToTab={(tab) => navigateToTab(tab)}
                onRiskMetricsChange={setRiskMetrics}
                onOpenAdvisorySection={() =>
                  navigateToTab(
                    activeRole === 'admin' && isSuperAdmin ? 'data_admin' : 'market',
                    activeRole === 'admin' && isSuperAdmin ? 'super-admin-section' : 'ecosystem-section'
                  )
                }
                onOpenFarmerPortal={() =>
                  navigateToTab(
                    activeRole === 'admin' && isSuperAdmin ? 'data_admin' : 'market',
                    activeRole === 'admin' && isSuperAdmin ? 'super-admin-section' : 'ecosystem-section'
                  )
                }
                onRequestEngineerConsult={() =>
                  openGuidedChat(
                    activeRole === 'admin' && isSuperAdmin ? 'support' : 'agronomy',
                    activeRole === 'admin' && isSuperAdmin
                      ? lang === 'ar'
                        ? 'مراجعة الإدارة'
                        : 'Admin Review'
                      : lang === 'ar'
                        ? `استشارة زراعية للمهندس (${selectedGov.nameAr})`
                        : `Engineer Consultation (${selectedGov.nameEn})`
                  )
                }
                shareLinks={shareLinks}
                onShareLinkedIn={handleShareLinkedIn}
                onShareInstagram={handleShareInstagram}
                soundEnabled={soundEnabled}
                onForecastSaved={() => setSummaryRefreshTrigger((n) => n + 1)}
                summaryRefreshTrigger={summaryRefreshTrigger}
                alertsUnlocked={isFarmerAlertsUnlocked}
              />

              {activeMainTab === 'overview' && activeRole === 'farmer' && (
                <FarmerFeedbackCard
                  lang={lang}
                  selectedGov={selectedGov}
                  firestoreOnline={firestoreOnline}
                  onFeedbackSubmitted={() => recordVisitorAction('feedback')}
                />
              )}

              {/* TAB 3: AGRONOMY, FERTILIZATION & PHARMACY (الزراعة والتسميد والصيدلية) */}
              {activeMainTab === 'agronomy' && canAccessAgronomy && (
                <div className="space-y-5">
                  <SmartFertilizationCard
                    lang={lang}
                    selectedGov={selectedGov}
                    forecast={forecast}
                    activeDay={todayClimate}
                    loading={forecastLoading}
                    onOpenAdvisorySection={() => navigateToTab('market', 'ecosystem-section')}
                    onIrrigationEngaged={() => recordVisitorAction('irrigation_calc')}
                    embedded={true}
                  />

                  <SeasonalYieldCard
                    lang={lang}
                    selectedGov={selectedGov}
                    onSelectGov={setSelectedGovId}
                    forecast={forecast}
                    rainDeviationPct={riskMetrics.rainDeviationPct}
                    avg7DayDeficit={riskMetrics.avg7DayDeficit}
                    frostDaysCount={riskMetrics.frostDaysCount}
                    loading={forecastLoading}
                    embedded={true}
                  />

                  {activeRole !== 'farmer' && (
                    <RegionalProfileSection
                      lang={lang}
                      selectedGov={selectedGov}
                      onSelectGov={setSelectedGovId}
                      forecast={forecast}
                      onTriggerElsoSizing={handleTriggerElsoFromRegion}
                      embedded={true}
                    />
                  )}
                </div>
              )}

              {/* TAB 4: SOLAR ELSO (الطاقة الشمسية ELSO) */}
              {activeMainTab === 'solar' && canAccessSolar && (
                <div className="space-y-5">
                  <ElsoSizingEngine
                    lang={lang}
                    selectedGov={selectedGov}
                    onSelectGov={setSelectedGovId}
                    onSendSpecsToChat={(summarySubject, summaryDetails, targetUid) =>
                      openGuidedChat(
                        'agronomy',
                        summarySubject,
                        targetUid || 'support_admin',
                        null,
                        summaryDetails || '',
                        'solar'
                      )
                    }
                    onSolarCalculated={(app) => {
                      recordVisitorAction('solar_calc');
                      if (app === 'irrigation_pumps') {
                        recordVisitorAction('irrigation_calc');
                      }
                    }}
                    onNotifyShare={triggerShareToast}
                    externalAppPreset={elsoPreset}
                    simplifiedMode={activeRole === 'farmer'}
                    embedded={true}
                    defaultFarmerName=""
                    defaultFarmerPhone={unlockedFarmProfile?.phone || ''}
                    defaultRegionName={unlockedFarmProfile?.localityAddress || ''}
                    defaultFarmAreaDunams={unlockedFarmProfile?.areaDunams || 0}
                    solarProviders={solarProviders}
                  />

                  {/* Featured Sponsored Partner Banner (auto-hidden when no active ad) */}
                  <FeaturedPartnerBanner
                    lang={lang}
                    banners={publicSponsoredBanners}
                    placement="solar"
                    selectedGovId={selectedGovId}
                    adminWhatsappPhone={dataHubConfig.adminWhatsappPhone || ''}
                  />

                  <SolarCompassCard lang={lang} selectedGov={selectedGov} />
                </div>
              )}

              {/* TAB 5: MARKET & CROP EXCHANGE (السوق) */}
              {activeMainTab === 'exchange' && (
                <div className="space-y-6">
                  <DirectMarketSection
                    lang={lang}
                    user={user}
                    isSuperAdmin={isSuperAdmin}
                    approvedRole={approvedRole}
                    listings={marketListings}
                    dealActivity={publicDealActivity}
                    sponsoredBanners={publicSponsoredBanners}
                    selectedGovId={selectedGovId}
                    referencePrices={referencePrices}
                    localPriceHistory={localPriceHistory}
                    onSaveManualMarketPrice={handleSaveManualMarketPrice}
                    marketPricesCsvUrl={dataHubConfig.marketPricesCsvUrl || ''}
                    shippingRatesCsvUrl={
                      dataHubConfig.shippingRatesCsvUrl || DEFAULT_SHIPPING_RATES_CSV_URL
                    }
                    exchangeRateSyp={dataHubConfig.exchangeRateSyp ?? 145}
                    transportPartners={transportPartners}
                    adminWhatsappPhone={dataHubConfig.adminWhatsappPhone || ''}
                    onRequireSignIn={handleSignIn}
                    onStartMarketChat={(listing) =>
                      openGuidedChat(
                        'market',
                        `${listing.sellerName} · ${listing.crop} (${listing.quantityTons}T)`,
                        listing.ownerUid
                      )
                    }
                    embedded={true}
                  />
                </div>
              )}

              {/* TAB 6: REGISTRATION GATE (بوابة التسجيل) */}
              {activeMainTab === 'market' && (
                <div className="space-y-5">
                  {activeRole === 'data_entry' && user && (
                    <DataEntryWorkspace
                      lang={lang}
                      myPendingListings={myDataEntryListings}
                      seasonalMissions={seasonalMissions}
                      onOpenRegistrationForm={() => scrollToSection('ecosystem-section')}
                    />
                  )}

                  {activeRole === 'engineer' && user && (
                    <EngineerRequestsSection
                      lang={lang}
                      selectedGov={selectedGov}
                      onSelectGov={setSelectedGovId}
                      chatThreads={chatThreads}
                      localConsultations={localConsultations}
                      onToggleLocalConsultationStatus={handleToggleLocalConsultationStatus}
                      onOpenChatThread={(threadId) =>
                        openGuidedChat('agronomy', '', 'support_admin', threadId)
                      }
                      engineerDisplayName={activeStaffDisplayName}
                      embedded={true}
                    />
                  )}

                  <EcosystemSection
                    lang={lang}
                    user={user}
                    isSuperAdmin={isSuperAdmin}
                    approvedRole={approvedRole}
                    selectedGov={selectedGov}
                    forecast={forecast}
                    todayClimate={todayClimate}
                    recommendation={recommendation}
                    myRegistrations={myRegistrations}
                    advisories={advisories}
                    initialPortalGovId={portalGovId}
                    unlockedFarmProfile={unlockedFarmProfile}
                    onUnlockFarmProfile={(profile) => {
                      setUnlockedFarmProfile(profile);
                      setSelectedGovId(profile.governorateId);
                      recordVisitorAction('registration');
                    }}
                    onRegistrationSubmitted={() => {
                      recordVisitorAction('registration');
                      if (user) {
                        void markCurrentUserRegistrationCompleted(user);
                      }
                    }}
                    onRequireSignIn={handleSignIn}
                    onOpenPrivacyPolicy={() => setPrivacyPolicyOpen(true)}
                    onOpenChatTopic={(topic, subject, targetUid) =>
                      openGuidedChat(topic, subject, targetUid || 'support_admin')
                    }
                    onOpenElsoCalculator={handleOpenElsoFromRegistration}
                    embedded={true}
                    canEnterDetailedRegistration={canEnterDetailedRegistration}
                    isDataEntryStaff={activeRole === 'data_entry'}
                    onStaffLoginAdmin={() => void handleSwitchRole('admin')}
                    onStaffLoginDataEntry={() => void handleSwitchRole('data_entry')}
                    preferredEntityType={preferredRegistrationEntityType}
                    preselectSeq={registrationPreselectSeq}
                    seasonalMissions={canEnterDetailedRegistration ? seasonalMissions : []}
                  />
                </div>
              )}

              {/* TAB: STUDIES & METHODOLOGY (Strictly gated & lazy-loaded for Super Admin & approved partners only) */}
              {activeMainTab === 'studies' && canAccessStudies && (
                <React.Suspense
                  fallback={
                    <div className="rounded-2xl bg-white border border-[#052E1C]/10 p-8 text-center text-sm font-bold text-[#052E1C]/70">
                      {lang === 'ar' ? 'جاري تحميل الدراسات...' : 'Loading studies...'}
                    </div>
                  }
                >
                  <StudiesMethodologySection
                    lang={lang}
                    portalGrant={portalGrant && portalGrant.expiresAt > Date.now() ? portalGrant : null}
                    isSuperAdmin={isSuperAdmin}
                    firestoreFinancialRecords={financialRecords}
                    onRequestAdminPortal={() => {
                      portalRequestedTabRef.current = 'studies';
                      setPortalDefaultCategory('admin');
                      setPortalModalOpen(true);
                    }}
                    onBackToHome={() => {
                      navigateToTab('overview');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                </React.Suspense>
              )}

              {/* TAB 6: DATA & ADMIN (البيانات والإدارة — Engineer & Super Admin only; hidden from data_entry & public) */}
              {activeMainTab === 'data_admin' && activeRole !== 'farmer' && activeRole !== 'data_entry' && (
                <div className="space-y-5">
                  {activeRole === 'admin' && isSuperAdmin && (
                    <SuperAdminConsole
                      lang={lang}
                      registrations={allRegistrations}
                      registeredUsers={registeredUsers}
                      financialRecords={financialRecords}
                      partnerCommissions={partnerCommissions}
                      partnerAlerts={adminPartnerAlerts}
                      partnerJoinRequests={partnerJoinRequests}
                      profileUpdateRequests={profileUpdateRequests}
                      allApprovedRoles={allApprovedRoles}
                      elsoLeads={elsoLeads}
                      dealTickets={dealTickets}
                      sponsoredBanners={allSponsoredBanners}
                      adBookingRequests={adBookingRequests}
                      usersLoading={usersLoading}
                      onRefreshUsers={() => void handleRefreshRegisteredUsers()}
                      marketListings={allMarketListings}
                      referencePrices={referencePrices}
                      localPriceHistory={localPriceHistory}
                      onSaveManualMarketPrice={handleSaveManualMarketPrice}
                      onDeleteManualMarketPrice={handleDeleteManualMarketPrice}
                      marketOrders={marketOrders}
                      chatThreads={chatThreads}
                      dataHubConfig={dataHubConfig}
                      visitorSessions={visitorSessions}
                      visitorFeedback={visitorFeedback}
                      lastNewVisitorEvent={lastNewVisitorEvent}
                      onVisitorRadarCleared={() => setLastNewVisitorEvent(null)}
                      onOpenChatDrawer={() => setChatOpen(true)}
                      embedded={true}
                      seasonalMissions={seasonalMissions}
                      transportPartners={transportPartners}
                      portalGrant={portalGrant && portalGrant.expiresAt > Date.now() ? portalGrant : null}
                      onRequestPortalUnlock={() => {
                        portalRequestedTabRef.current = null;
                        setPortalDefaultCategory('admin');
                        setPortalModalOpen(true);
                      }}
                    />
                  )}

                  {activeRole === 'engineer' && user && (
                    <EngineerRequestsSection
                      lang={lang}
                      selectedGov={selectedGov}
                      onSelectGov={setSelectedGovId}
                      chatThreads={chatThreads}
                      localConsultations={localConsultations}
                      onToggleLocalConsultationStatus={handleToggleLocalConsultationStatus}
                      onOpenChatThread={(threadId) =>
                        openGuidedChat('agronomy', '', 'support_admin', threadId)
                      }
                      engineerDisplayName={activeStaffDisplayName}
                      embedded={true}
                    />
                  )}

                  {activeRole === 'agronomy_lead' && user && (
                    <AgronomyLeadWorkspace
                      lang={lang}
                      chatThreads={isSuperAdmin ? chatThreads : agronomyThreads}
                      marketListings={isSuperAdmin ? allMarketListings : agronomyListings}
                      onOpenChatThread={(thread) =>
                        openGuidedChat(
                          'agronomy',
                          thread.subject,
                          thread.creatorUid,
                          thread.id
                        )
                      }
                    />
                  )}

                  {activeRole === 'marketing' && user && (
                    <MarketingWorkspace
                      lang={lang}
                      partnerJoinRequests={
                        isSuperAdmin ? partnerJoinRequests : marketingJoinRequests
                      }
                      mapMarkers={mapMarkers}
                      seasonalMissions={seasonalMissions}
                    />
                  )}

                  {((activeRole === 'admin' && isSuperAdmin) || activeRole === 'engineer') && (
                    <DataHubSection
                      lang={lang}
                      config={dataHubConfig}
                      markers={mapMarkers}
                      selectedGovId={selectedGovId}
                      onSelectGov={setSelectedGovId}
                      summaryRefreshTrigger={summaryRefreshTrigger}
                      onSupabaseSynced={() => setSummaryRefreshTrigger((n) => n + 1)}
                      embedded={true}
                      isAdmin={activeRole === 'admin' && isSuperAdmin}
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          {(activeMainTab === 'overview' || activeMainTab === 'exchange') && (
            <div className="mt-5 sm:mt-6 space-y-5 sm:space-y-6">
              <B2BSupplyCard
                lang={lang}
                onRegisterFactory={handleOpenFactoryRegistration}
              />
            </div>
          )}
        </div>
      </main>

      {/* Elegant Footer with Social Links & WhatsApp / Telegram Alert Share */}
      <footer className="border-t border-[#052E1C]/10 bg-white/80 py-8">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-5">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="text-xs sm:text-sm font-semibold text-[#052E1C]/75 text-center md:text-start">
              {lang === 'ar'
                ? `© ${new Date().getFullYear()} منظومة الزراعة الذكية والتنبؤ المناخي - سوريا (${SYRIA_GOVERNORATES.length} محافظة) · جميع الحقوق محفوظة: ${SUPER_ADMIN_TITLE_AR}`
                : `© ${new Date().getFullYear()} Syria Smart Agriculture & Climate Forecasting Platform (14 Governorates) · All rights reserved: ${SUPER_ADMIN_TITLE_EN}`}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <ShareSummaryBar
                lang={lang}
                shareLinks={shareLinks}
                onShareLinkedIn={handleShareLinkedIn}
                onShareInstagram={handleShareInstagram}
                variant="light"
              />
            </div>
          </div>

          <div className="rounded-2xl bg-[#FBF9F5] border border-[#052E1C]/10 p-4 space-y-2.5">
            <h3 className="text-xs sm:text-sm font-extrabold text-[#052E1C]">
              {lang === 'ar'
                ? 'قنوات الدفع المعتمدة وخدمات الشحن'
                : 'Approved Payment Channels & Shipping Services'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] sm:text-xs leading-relaxed text-[#052E1C]/80">
              <p>
                <strong className="text-emerald-800">
                  {lang === 'ar' ? 'الدفع للمنصة والشركاء: ' : 'Payments: '}
                </strong>
                {lang === 'ar'
                  ? 'متاح عبر الدفع الإلكتروني المحلي (سيريتل كاش، MTN كاش، شام كاش)، شركات الحوالات الداخلية (القدموس، الفؤاد، الهرم)، أو نقداً في اللاذقية.'
                  : 'Local e-payments (Syriatel Cash, MTN Cash, Sham Cash), domestic transfers (Al-Qadmous, Al-Fouad, Al-Haram), or cash in Latakia.'}
              </p>
              <p>
                <strong className="text-sky-800">
                  {lang === 'ar' ? 'الشحن بين المحافظات: ' : 'Shipping: '}
                </strong>
                {lang === 'ar'
                  ? 'شحن الحمولات الكبيرة يتم بالاتفاق المباشر أو عبر أسطول التاجر، وشحن الطرود والغراس والمستلزمات الزراعية متاح عبر شركات الشحن الداخلي إلى كافة المحافظات.'
                  : 'Bulk freight is arranged directly or via merchant fleets; parcels, seedlings, and agricultural supplies ship via domestic carriers across all 14 governorates.'}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-[#052E1C]/10 flex flex-wrap items-center justify-between gap-4 text-xs text-[#052E1C]/65">
            <div className="flex items-center gap-5 flex-wrap">
              <button
                type="button"
                onClick={() => scrollToSection('map-section')}
                className="hover:text-[#052E1C] cursor-pointer"
              >
                {lang === 'ar' ? 'خريطة المحاصيل' : 'Crop Map'}
              </button>
              <button
                type="button"
                onClick={() => navigateToTab('market', 'ecosystem-section')}
                className="hover:text-[#052E1C] cursor-pointer"
              >
                {lang === 'ar' ? 'بوابة المزارعين' : 'Farmers Portal'}
              </button>
              <button
                type="button"
                onClick={() => navigateToTab('solar', 'elso-section')}
                className="hover:text-[#052E1C] cursor-pointer"
              >
                {lang === 'ar'
                  ? activeRole === 'farmer'
                    ? 'حاسبة ELSO المبسطة'
                    : 'حاسبة ELSO'
                  : 'ELSO Calculator'}
              </button>
              {activeRole !== 'farmer' && (
                <button
                  type="button"
                  onClick={() => navigateToTab('data_admin', 'datahub-section')}
                  className="hover:text-[#052E1C] cursor-pointer"
                >
                  {lang === 'ar'
                    ? activeRole === 'admin' && isSuperAdmin
                      ? 'البيانات والإدارة'
                      : 'البيانات والاستشارات'
                    : activeRole === 'admin' && isSuperAdmin
                      ? 'Data & Admin'
                      : 'Data & Requests'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setPartnerPackagesOpen(true)}
                className="font-semibold text-emerald-800 hover:text-emerald-700 underline underline-offset-2 cursor-pointer"
              >
                {lang === 'ar' ? 'باقات الشركاء والخدمات' : 'Partner Packages & Services'}
              </button>
              <button
                type="button"
                onClick={() => setPrivacyPolicyOpen(true)}
                className="font-semibold text-emerald-800 hover:text-emerald-700 underline underline-offset-2 cursor-pointer"
              >
                سياسة الاستخدام والخصوصية
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <a
                href="https://sy-agri-climate-platform.pages.dev"
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono-tabular font-semibold text-emerald-800 hover:text-emerald-700 underline underline-offset-2"
              >
                sy-agri-climate-platform.pages.dev
              </a>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {lang === 'ar'
                  ? `${selectedGov.nameAr} · أدنى صغرى 7 أيام: ${frostGuidance.minTemp !== null ? `${frostGuidance.minTemp}°C` : '—'}`
                  : `${selectedGov.nameEn} · 7-Day Min: ${frostGuidance.minTemp !== null ? `${frostGuidance.minTemp}°C` : '—'}`}
              </span>
            </div>
          </div>
        </div>
      </footer>

      {shareToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 inset-x-4 sm:inset-x-auto sm:end-6 z-50 sm:max-w-md rounded-2xl border border-emerald-400/35 bg-[#052E1C] text-white px-4 py-3.5 shadow-2xl flex items-start gap-3"
        >
          <span
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              shareToast.platform === 'instagram'
                ? 'bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]'
                : 'bg-[#0A66C2]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-white" aria-hidden="true" />
          </span>
          <p className="text-xs sm:text-sm font-semibold leading-relaxed flex-1">
            {shareToast.message}
          </p>
          <button
            type="button"
            onClick={() => setShareToast(null)}
            aria-label={lang === 'ar' ? 'إغلاق الإشعار' : 'Dismiss notification'}
            className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      </div>

      {!requiresMandatoryRegistration && (
        <GuidedChatDrawer
          lang={lang}
          isOpen={chatOpen}
          onClose={() => {
            setChatOpen(false);
            setChatInitialThreadId(null);
          }}
          user={user}
          isSuperAdmin={isSuperAdmin}
          onRequireSignIn={handleSignIn}
          prefillTopic={chatPrefillTopic}
          prefillServiceType={chatPrefillServiceType}
          prefillSubject={chatPrefillSubject}
          prefillDetails={chatPrefillDetails}
          prefillTargetUid={chatPrefillTargetUid}
          selectedGovId={selectedGovId}
          threads={
            !isSuperAdmin && isAgronomyLeadRole ? agronomyThreads : chatThreads
          }
          mapMarkers={mapMarkers}
          initialThreadId={chatInitialThreadId}
          hideVisitorPhone={activeRole === 'agronomy_lead' && !isSuperAdmin}
          onSubmitLocalConsultation={handleSubmitLocalConsultation}
        />
      )}

      {requiresMandatoryRegistration && user && (
        <MandatoryRegistrationModal
          lang={lang}
          user={user}
          defaultGovernorateId={selectedGovId}
          defaultEntityType={preferredRegistrationEntityType || 'farmer'}
          myRegistrations={myRegistrations}
          firestoreOnline={firestoreOnline}
          checkingExisting={checkingMyRegistration}
          onRetryConnection={() => {
            void retryFirestoreConnection().then((ok) => setFirestoreOnline(ok));
          }}
          onSignOut={() => void handleSignOutToFarmer()}
          onContinue={() => setAwaitingPostSubmitAck(false)}
          onOpenElsoCalculator={handleOpenElsoFromRegistration}
          onOpenPrivacyPolicy={() => setPrivacyPolicyOpen(true)}
          onSubmitted={(payload) => {
            setSessionSubmittedRegUid(user.uid);
            setAwaitingPostSubmitAck(true);
            setSelectedGovId(payload.governorateId);
            recordVisitorAction('registration');
            void markCurrentUserRegistrationCompleted(user);
            if (payload.entityType === 'farmer' && payload.unlockedFarmerProfile) {
              setUnlockedFarmProfile(payload.unlockedFarmerProfile);
              setRequestedRole('farmer');
            }
          }}
        />
      )}

      <PrivacyPolicyModal
        isOpen={privacyPolicyOpen}
        onClose={() => setPrivacyPolicyOpen(false)}
      />

      <StudiesProtectedModal
        lang={lang}
        isOpen={studiesBlockedModalOpen}
        isSignedIn={Boolean(user)}
        onClose={() => {
          setStudiesBlockedModalOpen(false);
          setActiveMainTab('overview');
        }}
        onRequestPartnership={() => {
          setStudiesBlockedModalOpen(false);
          setActiveMainTab('overview');
          setAccreditationDefaultType('studies_partner');
          setAccreditationModalOpen(true);
        }}
        onSignIn={() => {
          setStudiesBlockedModalOpen(false);
          portalRequestedTabRef.current = 'studies';
          setPortalDefaultCategory('studies_partner');
          setPortalModalOpen(true);
        }}
      />

      <ClimateProtectedModal
        lang={lang}
        isOpen={climateBlockedModalOpen}
        onClose={() => {
          setClimateBlockedModalOpen(false);
          setActiveMainTab('overview');
        }}
        onSignIn={() => {
          setClimateBlockedModalOpen(false);
          portalRequestedTabRef.current = 'climate';
          setPortalDefaultCategory('climate_analyst');
          setPortalModalOpen(true);
        }}
        onRequestAccess={() => {
          setClimateBlockedModalOpen(false);
          setActiveMainTab('overview');
          setAccreditationDefaultType('climate_analyst');
          setAccreditationModalOpen(true);
        }}
      />

      <AgronomyProtectedModal
        lang={lang}
        isOpen={agronomyBlockedModalOpen}
        isSignedIn={Boolean(user)}
        onClose={() => {
          pendingAgronomyOpenRef.current = false;
          setAgronomyBlockedModalOpen(false);
          setActiveMainTab('overview');
        }}
        onSignIn={() => {
          pendingAgronomyOpenRef.current = false;
          setAgronomyBlockedModalOpen(false);
          portalRequestedTabRef.current = 'agronomy';
          setPortalDefaultCategory('agronomy_specialist');
          setPortalModalOpen(true);
        }}
        onRequestAccess={() => {
          pendingAgronomyOpenRef.current = false;
          setAgronomyBlockedModalOpen(false);
          setActiveMainTab('overview');
          setAccreditationDefaultType('agronomy_specialist');
          setAccreditationModalOpen(true);
        }}
      />

      <SolarProtectedModal
        lang={lang}
        isOpen={solarBlockedModalOpen}
        isSignedIn={Boolean(user)}
        onClose={() => {
          pendingSolarOpenRef.current = false;
          setSolarBlockedModalOpen(false);
          setActiveMainTab('overview');
        }}
        onSignIn={() => {
          pendingSolarOpenRef.current = false;
          setSolarBlockedModalOpen(false);
          portalRequestedTabRef.current = 'solar';
          setPortalDefaultCategory('solar_specialist');
          setPortalModalOpen(true);
        }}
        onRequestAccess={() => {
          pendingSolarOpenRef.current = false;
          setSolarBlockedModalOpen(false);
          setActiveMainTab('overview');
          setAccreditationDefaultType('solar_specialist');
          setAccreditationModalOpen(true);
        }}
      />

      <AuthorizedAccessPortalModal
        lang={lang}
        isOpen={portalModalOpen}
        defaultCategory={portalDefaultCategory}
        activeGrant={portalGrant && portalGrant.expiresAt > Date.now() ? portalGrant : null}
        onClose={() => {
          setPortalModalOpen(false);
          portalRequestedTabRef.current = null;
        }}
        onAuthenticated={(grant) => {
          setPortalGrant(grant);
          setPortalModalOpen(false);
          const requested = portalRequestedTabRef.current;
          portalRequestedTabRef.current = null;
          if (requested && grant.grantedTabs.includes(requested)) {
            setActiveMainTab(requested);
          } else if (grant.category === 'admin') {
            setActiveMainTab('climate');
          } else if (grant.grantedTabs.length > 0) {
            setActiveMainTab(grant.grantedTabs[0]);
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onClearGrant={() => {
          setPortalGrant(null);
          portalRequestedTabRef.current = null;
        }}
        onRequestAccreditation={(selectedCat) => {
          setPortalModalOpen(false);
          portalRequestedTabRef.current = null;
          setAccreditationDefaultType(
            selectedCat === 'admin' ? 'agronomy_specialist' : selectedCat
          );
          setAccreditationModalOpen(true);
        }}
        onGoogleAdminSignIn={() => {
          setPortalModalOpen(false);
          portalRequestedTabRef.current = null;
          void handleSwitchRole('admin');
        }}
      />

      <AccreditationRequestModal
        lang={lang}
        isOpen={accreditationModalOpen}
        defaultType={accreditationDefaultType}
        exchangeRateSyp={dataHubConfig.exchangeRateSyp ?? 145}
        adminWhatsappPhone={dataHubConfig.adminWhatsappPhone || ''}
        onClose={() => setAccreditationModalOpen(false)}
      />

      <PartnerPackagesModal
        lang={lang}
        isOpen={partnerPackagesOpen}
        exchangeRateSyp={dataHubConfig.exchangeRateSyp ?? 145}
        adminWhatsappPhone={dataHubConfig.adminWhatsappPhone || ''}
        onClose={() => setPartnerPackagesOpen(false)}
        onContactAdmin={(pkgLabel) => {
          setPartnerPackagesOpen(false);
          openGuidedChat(
            'support',
            lang === 'ar'
              ? `طلب تفعيل شراكة: ${pkgLabel}`
              : `Partnership activation request: ${pkgLabel}`,
            'support_admin'
          );
        }}
      />
      <NewYear2027Celebration lang={lang} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainPlatform />
    </ErrorBoundary>
  );
}
