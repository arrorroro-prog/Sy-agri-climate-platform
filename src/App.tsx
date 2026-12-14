import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  isSuperAdminUser,
  logoutUser,
  retryFirestoreConnection,
  signInWithGoogle,
  whenFirestoreReady,
} from './firebase';
import {
  AdvisoryRecord,
  ApprovedRoleRecord,
  ChatThreadRecord,
  DailyClimatePoint,
  DataHubConfigRecord,
  Language,
  LocalConsultationRequest,
  MainTabId,
  MapMarkerRecord,
  MarketListingRecord,
  NotificationRecord,
  PlatformRole,
  RegistrationRecord,
} from './types';
import { SYRIA_GOVERNORATES, getGovernorateById } from './data/syriaData';
import {
  ARCHIVE_GOVERNORATES,
  buildPredictiveRecommendation,
  fetchGovernorateForecast,
  getFrostPreventiveGuidance,
} from './services/climateService';
import { playNotificationChime } from './utils/audioAlert';
import {
  ArrowDown,
  Check,
  CloudRain,
  Copy,
  Database,
  Home,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  Send,
  Share2,
  ShieldCheck,
  Sprout,
  Store,
  Sun,
  UserCheck,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopHeader } from './components/TopHeader';
import { ClimateForecastHeader } from './components/ClimateForecastHeader';
import { RegionalProfileSection } from './components/RegionalProfileSection';
import { SyriaCropMap } from './components/SyriaCropMap';
import { EcosystemSection } from './components/EcosystemSection';
import { ElsoSizingEngine } from './components/ElsoSizingEngine';
import { ElsoApplicationType } from './data/elsoDataset';
import { DirectMarketSection } from './components/DirectMarketSection';
import { DataHubSection } from './components/DataHubSection';
import { SuperAdminConsole } from './components/SuperAdminConsole';
import { GuidedChatDrawer } from './components/GuidedChatDrawer';
import { EngineerRequestsSection } from './components/EngineerRequestsSection';
import { SmartFertilizationCard } from './components/SmartFertilizationCard';
import { SeasonalYieldCard } from './components/SeasonalYieldCard';
import { SolarCompassCard } from './components/SolarCompassCard';

const DEFAULT_DATA_HUB: DataHubConfigRecord = {
  isPublic: true,
  tableauUrl: '',
  lookerStudioUrl: '',
  googleSheetsCsvUrl: '',
  colabNotebookUrl: '',
  notesAr:
    'يدعم مركز البيانات التحديث التلقائي من نماذج Google Colab وربط جداول Google Sheets وتضمين تقارير Looker Studio و Tableau.',
  notesEn:
    'The Data Hub supports Google Colab predictive outputs, live Google Sheets CSV sync, and embedded Looker Studio & Tableau analytics.',
};

const SOCIAL_LINKS = {
  instagram: 'https://www.instagram.com/', // رابط صفحة المشروع على إنستغرام فقط
  facebook: 'https://www.facebook.com/', // ضع رابط صفحتك هنا
  linkedin: 'https://www.linkedin.com/', // ضع رابط حسابك هنا
  x: 'https://x.com/', // ضع رابط حسابك هنا
};

function MainPlatform() {
  const [lang, setLang] = useState<Language>('ar');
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
  const [advisories, setAdvisories] = useState<AdvisoryRecord[]>([]);
  const [marketListings, setMarketListings] = useState<MarketListingRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [dataHubConfig, setDataHubConfig] = useState<DataHubConfigRecord>(DEFAULT_DATA_HUB);

  // User-scoped collections
  const [myRegistrations, setMyRegistrations] = useState<RegistrationRecord[]>([]);
  const [approvedRole, setApprovedRole] = useState<ApprovedRoleRecord | null>(null);
  const [chatThreads, setChatThreads] = useState<ChatThreadRecord[]>([]);

  // Super Admin collections (strictly populated ONLY when isSuperAdmin is true)
  const [allRegistrations, setAllRegistrations] = useState<RegistrationRecord[]>([]);
  const [allMarketListings, setAllMarketListings] = useState<MarketListingRecord[]>([]);

  // Notifications & Audio state
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  const [seenNotifCount, setSeenNotifCount] = useState<number>(() => {
    const stored = localStorage.getItem('syria_agri_seen_notifs');
    return stored ? Number(stored) || 0 : 0;
  });
  const initialNotifLoadRef = useRef(true);

  // Guided Chat Drawer State
  const [chatOpen, setChatOpen] = useState(false);
  const [chatPrefillTopic, setChatPrefillTopic] = useState<'agronomy' | 'market' | 'support'>(
    'agronomy'
  );
  const [chatPrefillSubject, setChatPrefillSubject] = useState('');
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
  const [roleNotice, setRoleNotice] = useState<string>('');

  const activeRole: PlatformRole = useMemo(() => {
    if (!user) return 'farmer';
    if (requestedRole === 'admin' && isSuperAdmin) return 'admin';
    if (requestedRole === 'farmer') return 'farmer';
    if (isSuperAdmin && requestedRole === 'admin') return 'admin';
    return 'engineer';
  }, [user, requestedRole, isSuperAdmin]);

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
        pendingRoleTargetRef.current = null;
        return;
      }

      const currentIsAdmin = isSuperAdminUser(currentUser);
      const pending = pendingRoleTargetRef.current;
      pendingRoleTargetRef.current = null;

      if (pending === 'admin') {
        if (currentIsAdmin) {
          setRequestedRole('admin');
          setRoleNotice('');
        } else {
          setRequestedRole('engineer');
          setRoleNotice(
            langRef.current === 'ar'
              ? 'بوابة الإدارة (admin) محصورة ببريد المشرفة المعتمد فقط. تم توجيهك لبوابة المهندس.'
              : 'Admin portal is restricted strictly to the verified supervisor email. Routed to Engineer view.'
          );
        }
      } else if (pending === 'engineer') {
        setRequestedRole('engineer');
        setRoleNotice('');
      } else {
        setRequestedRole(currentIsAdmin ? 'admin' : 'engineer');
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

  // Firestore network readiness state
  const [firestoreOnline, setFirestoreOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    void whenFirestoreReady().then((ok) => {
      if (active) setFirestoreOnline(ok);
    });
    const handleOnline = () => {
      void retryFirestoreConnection().then((ok) => {
        if (active) setFirestoreOnline(ok);
      });
    };
    window.addEventListener('online', handleOnline);
    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Public Firestore Listeners (bounded with limit, gated on Firestore reachability)
  useEffect(() => {
    if (firestoreOnline !== true) {
      return;
    }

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
      (err) => handleFirestoreError(err, OperationType.LIST, 'mapMarkers')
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
      (err) => handleFirestoreError(err, OperationType.LIST, 'advisories')
    );

    const marketQuery = query(
      collection(db, 'marketListings'),
      where('isApproved', '==', true),
      limit(50)
    );
    const unsubMarket = onSnapshot(
      marketQuery,
      (snap) => {
        setMarketListings(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MarketListingRecord, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'marketListings')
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
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    const unsubDataHub = onSnapshot(
      doc(db, 'appSettings', 'dataHub'),
      (snap) => {
        if (snap.exists()) {
          setDataHubConfig(snap.data() as DataHubConfigRecord);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'appSettings/dataHub')
    );

    return () => {
      unsubMarkers();
      unsubAdvisories();
      unsubMarket();
      unsubNotif();
      unsubDataHub();
    };
  }, [firestoreOnline]);

  // User-scoped Firestore Listeners (only when signed in and Firestore reachable)
  useEffect(() => {
    if (!authReady || !user?.uid || firestoreOnline !== true) {
      setMyRegistrations([]);
      setApprovedRole(null);
      setChatThreads([]);
      return;
    }

    const myRegQuery = query(
      collection(db, 'registrations'),
      where('ownerUid', '==', user.uid),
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
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'registrations')
    );

    const unsubRole = onSnapshot(
      doc(db, 'approvedRoles', user.uid),
      (snap) => {
        setApprovedRole(snap.exists() ? (snap.data() as ApprovedRoleRecord) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `approvedRoles/${user.uid}`)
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
        (err) => handleFirestoreError(err, OperationType.LIST, 'chatThreads(admin)')
      );

      return () => {
        unsubMyReg();
        unsubRole();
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
      (err) => handleFirestoreError(err, OperationType.LIST, 'chatThreads(created)')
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
      (err) => handleFirestoreError(err, OperationType.LIST, 'chatThreads(targeted)')
    );

    return () => {
      unsubMyReg();
      unsubRole();
      unsubCreated();
      unsubTargeted();
    };
  }, [authReady, user?.uid, isSuperAdmin, firestoreOnline]);

  // Super Admin global listeners (strictly gated on isSuperAdmin and Firestore reachability)
  useEffect(() => {
    if (!authReady || !isSuperAdmin || firestoreOnline !== true) {
      setAllRegistrations([]);
      setAllMarketListings([]);
      return;
    }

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
      (err) => handleFirestoreError(err, OperationType.LIST, 'registrations(admin)')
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
      (err) => handleFirestoreError(err, OperationType.LIST, 'marketListings(admin)')
    );

    return () => {
      unsubAllReg();
      unsubAllMarket();
    };
  }, [authReady, isSuperAdmin, firestoreOnline]);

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

  const [shareCopied, setShareCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  const frostGuidance = useMemo(() => getFrostPreventiveGuidance(forecast), [forecast]);
  const { whatsappShareUrl, telegramShareUrl, copyShareText } = useMemo(() => {
    const govName = lang === 'ar' ? selectedGov.nameAr : selectedGov.nameEn;
    let pageUrl = `https://sy-agri-climate-platform.pages.dev/?gov=${encodeURIComponent(selectedGov.id)}`;
    if (typeof window !== 'undefined') {
      try {
        const u = new URL(window.location.href);
        u.searchParams.set('gov', selectedGov.id);
        pageUrl = u.toString();
      } catch {
        // Keep fallback URL with gov query parameter
      }
    }

    const line1 =
      lang === 'ar'
        ? `توصية ${govName} وتحذير الصقيع — ${frostGuidance.titleAr}`
        : `${govName} Recommendation & Frost Alert — ${frostGuidance.titleEn}`;
    const line2 =
      lang === 'ar'
        ? `${frostGuidance.adviceAr} (${recommendation.solarWindowAr})`
        : `${frostGuidance.adviceEn} (${recommendation.solarWindowEn})`;

    const whatsappMessage = `${line1}\n${line2} ${pageUrl}`;
    const telegramMessage = `${line1}\n${line2}`;
    const copyText = `${line1}\n${line2}\n${pageUrl}`;

    return {
      whatsappShareUrl: `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`,
      telegramShareUrl: `https://t.me/share/url?url=${encodeURIComponent(pageUrl)}&text=${encodeURIComponent(telegramMessage)}`,
      copyShareText: copyText,
    };
  }, [
    lang,
    selectedGov.id,
    selectedGov.nameAr,
    selectedGov.nameEn,
    frostGuidance,
    recommendation.solarWindowAr,
    recommendation.solarWindowEn,
  ]);

  const handleCopyShareSummary = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(copyShareText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = copyShareText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setShareCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setShareCopied(false), 2400);
    } catch {
      // Ignore clipboard failures
    }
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

  const navigateToTab = (tab: MainTabId, sectionId?: string) => {
    setActiveMainTab(tab);
    if (sectionId) {
      window.setTimeout(() => {
        scrollToSection(sectionId);
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      if (firestoreOnline !== true) {
        const ok = await retryFirestoreConnection();
        setFirestoreOnline(ok);
      }
    } catch {
      // Popup closed by user
    }
  };

  const handleSwitchRole = async (targetRole: PlatformRole) => {
    setRoleNotice('');
    if (targetRole === 'farmer') {
      setRequestedRole('farmer');
      return;
    }

    if (!user) {
      pendingRoleTargetRef.current = targetRole;
      await handleSignIn();
      return;
    }

    if (targetRole === 'admin' && !isSuperAdmin) {
      setRequestedRole('engineer');
      setRoleNotice(
        lang === 'ar'
          ? 'صلاحية الإدارة (admin) محصورة ببريد المشرفة المعتمد فقط. تبقى بوابة المهندس متاحة لك.'
          : 'Admin view is restricted exclusively to the verified supervisor email. Engineer view remains active.'
      );
      return;
    }

    setRequestedRole(targetRole);
  };

  const handleSignOutToFarmer = async () => {
    setRoleNotice('');
    pendingRoleTargetRef.current = null;
    setRequestedRole('farmer');
    await logoutUser();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openGuidedChat = (
    topic: 'agronomy' | 'market' | 'support',
    subject: string,
    targetUid = 'support_admin',
    threadId: string | null = null
  ) => {
    setChatPrefillTopic(topic);
    setChatPrefillSubject(subject);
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
    nonce: number;
  } | null>(null);

  const handleTriggerElsoFromRegion = (govId: string, application: ElsoApplicationType) => {
    setSelectedGovId(govId);
    setElsoPreset({ application, nonce: Date.now() });
    navigateToTab('solar', 'elso-section');
  };

  const mainTabs = useMemo<
    {
      id: MainTabId;
      labelAr: string;
      labelEn: string;
      icon: React.ReactNode;
    }[]
  >(
    () => [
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
        icon: <CloudRain className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'agronomy',
        labelAr: 'الزراعة والتسميد',
        labelEn: 'Agronomy & Fertilizer',
        icon: <Sprout className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'solar',
        labelAr: 'الطاقة الشمسية ELSO',
        labelEn: 'Solar ELSO',
        icon: <Sun className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'market',
        labelAr: 'الصيدلية والسوق',
        labelEn: 'Pharmacy & Market',
        icon: <Store className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'data_admin',
        labelAr: 'البيانات والإدارة',
        labelEn: 'Data & Admin',
        icon: <Database className="w-4 h-4 shrink-0" />,
      },
    ],
    []
  );

  const climateViewScope: 'overview' | 'climate' | 'none' =
    activeMainTab === 'overview'
      ? 'overview'
      : activeMainTab === 'climate'
        ? 'climate'
        : 'none';

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#052E1C]">
      <TopHeader
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
        selectedGovId={selectedGovId}
        onSelectGov={setSelectedGovId}
        user={user}
        isSuperAdmin={isSuperAdmin}
        activeRole={activeRole}
        onSwitchRole={(r) => void handleSwitchRole(r)}
        roleNotice={roleNotice}
        onDismissRoleNotice={() => setRoleNotice('')}
        onSignIn={handleSignIn}
        onSignOut={() => void handleSignOutToFarmer()}
        activeTab={activeMainTab}
        onSelectTab={(tab) => navigateToTab(tab)}
        notifications={notifications}
        unreadCount={unreadCount}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((prev) => !prev)}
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
      />

      <main className="flex-1 bg-gradient-to-b from-[#F3EFE6]/45 to-[#FBF9F5]">
        {/* Role Context Strip (Engineer / Super Admin) */}
        {activeRole === 'engineer' && user && (
          <div className="bg-white border-b border-[#052E1C]/10">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <UserCheck className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? `وضع المهندس (engineer) — ${user.displayName || user.email}`
                    : `Engineer Mode — ${user.displayName || user.email}`}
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
                    ? `وضع المشرفة العليا (admin) — ${user?.email}`
                    : `Super Admin Mode — ${user?.email}`}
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
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 flex-1"
            >
              {mainTabs.map((tab) => {
                const isActive = activeMainTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveMainTab(tab.id)}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-[13px] font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'gloss-emerald text-white shadow-sm'
                        : 'bg-[#F3EFE6]/70 text-[#052E1C]/80 hover:bg-[#F3EFE6] hover:text-[#052E1C] border border-[#052E1C]/10'
                    }`}
                  >
                    {tab.icon}
                    <span>{lang === 'ar' ? tab.labelAr : tab.labelEn}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => scrollToSection('map-section')}
              className="lg:hidden min-h-[40px] px-3 py-2 rounded-xl border border-emerald-700/30 bg-emerald-50 text-emerald-900 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-700" />
              <span>{lang === 'ar' ? 'الخريطة' : 'Map'}</span>
            </button>
          </div>
        </div>

        {/* Desktop Split Workspace: Sticky Right Interactive Map + Left Bento Grid for Selected Tab */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
            {/* RIGHT SIDE (Pinned / Sticky on lg+): Interactive Syria Crop & Scenic Map */}
            <aside
              className={`lg:col-span-5 xl:col-span-4 order-2 ${
                lang === 'ar' ? 'lg:order-1' : 'lg:order-2'
              } lg:sticky lg:top-[144px] lg:max-h-[calc(100vh-160px)] lg:overflow-y-auto`}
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
                compactSidebar={true}
              />
            </aside>

            {/* LEFT SIDE (Organized Bento Grid for Active Tab) */}
            <div
              className={`lg:col-span-7 xl:col-span-8 order-1 ${
                lang === 'ar' ? 'lg:order-2' : 'lg:order-1'
              } min-w-0 space-y-5`}
            >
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
                    activeRole === 'admin' ? 'data_admin' : 'market',
                    activeRole === 'admin' ? 'super-admin-section' : 'ecosystem-section'
                  )
                }
                onOpenFarmerPortal={() =>
                  navigateToTab(
                    activeRole === 'admin' ? 'data_admin' : 'market',
                    activeRole === 'admin' ? 'super-admin-section' : 'ecosystem-section'
                  )
                }
                onRequestEngineerConsult={() =>
                  openGuidedChat(
                    activeRole === 'admin' ? 'support' : 'agronomy',
                    activeRole === 'admin'
                      ? lang === 'ar'
                        ? 'مراجعة الإدارة'
                        : 'Admin Review'
                      : lang === 'ar'
                        ? `استشارة زراعية للمهندس (${selectedGov.nameAr})`
                        : `Engineer Consultation (${selectedGov.nameEn})`
                  )
                }
                whatsappShareUrl={whatsappShareUrl}
                telegramShareUrl={telegramShareUrl}
                onCopyShareSummary={() => void handleCopyShareSummary()}
                shareCopied={shareCopied}
                instagramProjectUrl={SOCIAL_LINKS.instagram}
                soundEnabled={soundEnabled}
                onForecastSaved={() => setSummaryRefreshTrigger((n) => n + 1)}
                summaryRefreshTrigger={summaryRefreshTrigger}
              />

              {/* TAB 3: AGRONOMY & FERTILIZATION (الزراعة والتسميد) */}
              {activeMainTab === 'agronomy' && (
                <div className="space-y-5">
                  <SmartFertilizationCard
                    lang={lang}
                    selectedGov={selectedGov}
                    forecast={forecast}
                    activeDay={todayClimate}
                    loading={forecastLoading}
                    onOpenAdvisorySection={() => navigateToTab('market', 'ecosystem-section')}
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

                  <RegionalProfileSection
                    lang={lang}
                    selectedGov={selectedGov}
                    onSelectGov={setSelectedGovId}
                    forecast={forecast}
                    onTriggerElsoSizing={handleTriggerElsoFromRegion}
                    embedded={true}
                  />
                </div>
              )}

              {/* TAB 4: SOLAR ELSO (الطاقة الشمسية ELSO) */}
              {activeMainTab === 'solar' && (
                <div className="space-y-5">
                  <ElsoSizingEngine
                    lang={lang}
                    selectedGov={selectedGov}
                    onSelectGov={setSelectedGovId}
                    onSendSpecsToChat={(summarySubject) =>
                      openGuidedChat('agronomy', summarySubject, 'support_admin')
                    }
                    externalAppPreset={elsoPreset}
                    simplifiedMode={activeRole === 'farmer'}
                    embedded={true}
                  />

                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                    <div className="xl:col-span-7">
                      <SolarCompassCard lang={lang} selectedGov={selectedGov} />
                    </div>

                    <div className="xl:col-span-5 deep-forest-surface text-white rounded-2xl p-5 flex flex-col justify-between gap-4">
                      <div className="space-y-2">
                        <div className="text-xs font-bold text-emerald-300">
                          {lang === 'ar'
                            ? `التواصل السريع ومشاركة المواصفات — ${selectedGov.nameAr}`
                            : `Quick Consultation & Solar Spec Share — ${selectedGov.nameEn}`}
                        </div>
                        <h3 className="text-base font-extrabold text-white">
                          {lang === 'ar'
                            ? 'استشر المهندس أو شارك توصية محافظتك'
                            : 'Consult an Agronomist or Share Governorate Summary'}
                        </h3>
                        <p className="text-xs text-white/80 leading-relaxed">
                          {lang === 'ar'
                            ? 'أرسل مواصفات ELSO للمهندس الزراعي أو شارك ملخص الصقيع والري مع رابط المحافظة.'
                            : 'Send ELSO specifications to an agronomist or share a direct governorate link.'}
                        </p>
                      </div>

                      <div className="space-y-3">
                        <button
                          type="button"
                          onClick={() =>
                            openGuidedChat(
                              'agronomy',
                              lang === 'ar'
                                ? `استشارة طاقة شمسية ELSO (${selectedGov.nameAr})`
                                : `ELSO Solar Consultation (${selectedGov.nameEn})`
                            )
                          }
                          className="w-full py-2.5 px-4 rounded-xl gloss-emerald text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm hover:opacity-95"
                        >
                          <MessageSquare className="w-4 h-4 shrink-0" />
                          <span>
                            {lang === 'ar'
                              ? 'إرسال طلب استشارة للمهندس'
                              : 'Send Consultation Request'}
                          </span>
                        </button>

                        <div className="pt-2 border-t border-white/15 flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-200">
                            <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>{lang === 'ar' ? 'مشاركة ملخص التوصية' : 'Share Summary'}</span>
                          </span>
                          <div className="flex items-center gap-2">
                            <a
                              href={whatsappShareUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={lang === 'ar' ? 'مشاركة عبر واتساب' : 'Share via WhatsApp'}
                              className="w-9 h-9 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white flex items-center justify-center transition-colors shadow-sm"
                            >
                              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2m5.52 14.12c-.23.65-1.35 1.24-1.88 1.31-.49.07-1.12.1-1.8-.11-.42-.13-.95-.31-1.63-.6-2.86-1.24-4.73-4.13-4.87-4.32-.14-.19-1.16-1.54-1.16-2.94 0-1.4.73-2.09.99-2.38.26-.29.57-.36.76-.36.19 0 .38 0 .54.01.18.01.41-.07.64.49.23.57.79 1.94.86 2.08.07.14.12.31.02.5-.09.19-.14.31-.28.48-.14.17-.3.37-.42.5-.14.14-.29.29-.12.58.16.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.42.29.14.45.12.62-.07.17-.19.72-.84.91-1.13.19-.29.38-.24.64-.14.26.1 1.66.78 1.94.92.29.14.48.21.55.33.07.12.07.69-.16 1.34Z" />
                              </svg>
                            </a>
                            <a
                              href={telegramShareUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={lang === 'ar' ? 'مشاركة عبر تلغرام' : 'Share via Telegram'}
                              className="w-9 h-9 rounded-lg bg-[#229ED9] hover:bg-[#1b88bc] text-white flex items-center justify-center transition-colors shadow-sm"
                            >
                              <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleCopyShareSummary()}
                              aria-label={lang === 'ar' ? 'نسخ الرابط' : 'Copy Link'}
                              className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                                shareCopied
                                  ? 'bg-emerald-400 border-emerald-300 text-[#052E1C]'
                                  : 'bg-white/15 hover:bg-white/25 border-white/25 text-white'
                              }`}
                            >
                              {shareCopied ? (
                                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                              ) : (
                                <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: PHARMACY & MARKET (الصيدلية والسوق) */}
              {activeMainTab === 'market' && (
                <div className="space-y-5">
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
                      engineerDisplayName={user.displayName || user.email || 'Engineer'}
                      embedded={true}
                    />
                  )}

                  <EcosystemSection
                    lang={lang}
                    user={user}
                    isSuperAdmin={isSuperAdmin}
                    approvedRole={approvedRole}
                    selectedGov={selectedGov}
                    todayClimate={todayClimate}
                    recommendation={recommendation}
                    myRegistrations={myRegistrations}
                    advisories={advisories}
                    initialPortalGovId={portalGovId}
                    onRequireSignIn={handleSignIn}
                    onOpenChatTopic={(topic, subject, targetUid) =>
                      openGuidedChat(topic, subject, targetUid || 'support_admin')
                    }
                    embedded={true}
                  />

                  <DirectMarketSection
                    lang={lang}
                    user={user}
                    isSuperAdmin={isSuperAdmin}
                    approvedRole={approvedRole}
                    listings={marketListings}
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

              {/* TAB 6: DATA & ADMIN (البيانات والإدارة) */}
              {activeMainTab === 'data_admin' && (
                <div className="space-y-5">
                  {activeRole === 'admin' && isSuperAdmin && (
                    <SuperAdminConsole
                      lang={lang}
                      registrations={allRegistrations}
                      marketListings={allMarketListings}
                      chatThreads={chatThreads}
                      dataHubConfig={dataHubConfig}
                      onOpenChatDrawer={() => setChatOpen(true)}
                      embedded={true}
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
                      engineerDisplayName={user.displayName || user.email || 'Engineer'}
                      embedded={true}
                    />
                  )}

                  {activeRole === 'farmer' && (
                    <div className="bg-white border border-[#052E1C]/12 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>
                            {lang === 'ar'
                              ? 'بوابة المهندس والإدارة العليا'
                              : 'Engineer & Super Admin Gateway'}
                          </span>
                        </div>
                        <h3 className="text-base font-extrabold text-[#052E1C]">
                          {lang === 'ar'
                            ? 'الأرشيف التاريخي ومصفوفة المحافظات متاحة للعرض والتصدير'
                            : 'Historical Archive & 14-Governorate Matrix Open for Viewing'}
                        </h3>
                        <p className="text-xs text-[#052E1C]/70">
                          {lang === 'ar'
                            ? 'لإدارة طلبات المزارعين، اعتماد المواقع، أو مزامنة Supabase، يرجى تسجيل الدخول بحساب المهندس أو المشرفة.'
                            : 'Sign in with an Engineer or Super Admin account to manage requests, approvals, or Supabase sync.'}
                        </p>
                      </div>
                      {!user && (
                        <button
                          type="button"
                          onClick={() => void handleSignIn()}
                          className="h-10 px-4 rounded-xl gloss-emerald text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'ar' ? 'دخول المهندس / الإدارة' : 'Engineer / Admin Sign In'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}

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
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Elegant Footer with Social Links & WhatsApp / Telegram Alert Share */}
      <footer className="border-t border-[#052E1C]/10 bg-white/80 py-8">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-5">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="text-xs sm:text-sm font-semibold text-[#052E1C]/75 text-center md:text-start">
              {lang === 'ar'
                ? `© ${new Date().getFullYear()} منظومة الزراعة الذكية والتنبؤ المناخي - سوريا (${SYRIA_GOVERNORATES.length} محافظة)`
                : `© ${new Date().getFullYear()} Syria Smart Agriculture & Climate Forecasting Platform (14 Governorates)`}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4">
              {/* Share Bar: Single Title + Single Share Icon + WhatsApp, Telegram */}
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#052E1C]/80">
                  <Share2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'ar' ? 'مشاركة ملخص التوصية' : 'Share Summary'}
                  </span>
                </span>

                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={lang === 'ar' ? 'مشاركة عبر واتساب' : 'Share via WhatsApp'}
                  title={lang === 'ar' ? 'مشاركة عبر واتساب' : 'Share via WhatsApp'}
                  className="w-9 h-9 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white flex items-center justify-center shadow-sm transition-colors"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2m5.52 14.12c-.23.65-1.35 1.24-1.88 1.31-.49.07-1.12.1-1.8-.11-.42-.13-.95-.31-1.63-.6-2.86-1.24-4.73-4.13-4.87-4.32-.14-.19-1.16-1.54-1.16-2.94 0-1.4.73-2.09.99-2.38.26-.29.57-.36.76-.36.19 0 .38 0 .54.01.18.01.41-.07.64.49.23.57.79 1.94.86 2.08.07.14.12.31.02.5-.09.19-.14.31-.28.48-.14.17-.3.37-.42.5-.14.14-.29.29-.12.58.16.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.42.29.14.45.12.62-.07.17-.19.72-.84.91-1.13.19-.29.38-.24.64-.14.26.1 1.66.78 1.94.92.29.14.48.21.55.33.07.12.07.69-.16 1.34Z" />
                  </svg>
                </a>

                <a
                  href={telegramShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={lang === 'ar' ? 'مشاركة عبر تلغرام' : 'Share via Telegram'}
                  title={lang === 'ar' ? 'مشاركة عبر تلغرام' : 'Share via Telegram'}
                  className="w-9 h-9 rounded-lg bg-[#229ED9] hover:bg-[#1b88bc] text-white flex items-center justify-center shadow-sm transition-colors"
                >
                  <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>
              </div>

              <span className="hidden sm:inline-block h-5 w-px bg-[#052E1C]/15" aria-hidden="true" />

              {/* Separated External Project Links (Instagram project page + Facebook, LinkedIn, X) */}
              <div className="flex items-center gap-2">
                <a
                  href={SOCIAL_LINKS.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={lang === 'ar' ? 'صفحة المشروع على إنستغرام' : 'Project Instagram Page'}
                  title={lang === 'ar' ? 'صفحة المشروع على إنستغرام' : 'Project Instagram Page'}
                  className="w-9 h-9 rounded-lg border border-[#052E1C]/15 bg-[#FBF9F5] hover:border-emerald-600 hover:text-emerald-700 text-[#052E1C]/85 flex items-center justify-center transition-colors"
                >
                  <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3Z" />
                  </svg>
                </a>
                <a
                  href={SOCIAL_LINKS.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  title="Facebook"
                  className="w-9 h-9 rounded-lg border border-[#052E1C]/15 bg-[#FBF9F5] hover:border-emerald-600 hover:text-emerald-700 text-[#052E1C]/80 flex items-center justify-center transition-colors"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                  </svg>
                </a>
                <a
                  href={SOCIAL_LINKS.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn"
                  title="LinkedIn"
                  className="w-9 h-9 rounded-lg border border-[#052E1C]/15 bg-[#FBF9F5] hover:border-emerald-600 hover:text-emerald-700 text-[#052E1C]/80 flex items-center justify-center transition-colors"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                  </svg>
                </a>
                <a
                  href={SOCIAL_LINKS.x}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="X"
                  title="X"
                  className="w-9 h-9 rounded-lg border border-[#052E1C]/15 bg-[#FBF9F5] hover:border-emerald-600 hover:text-emerald-700 text-[#052E1C]/80 flex items-center justify-center transition-colors"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
              </div>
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
              <button
                type="button"
                onClick={() => navigateToTab('data_admin', 'datahub-section')}
                className="hover:text-[#052E1C] cursor-pointer"
              >
                {lang === 'ar' ? 'البيانات والإدارة' : 'Data & Admin'}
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
        prefillSubject={chatPrefillSubject}
        prefillTargetUid={chatPrefillTargetUid}
        selectedGovId={selectedGovId}
        threads={chatThreads}
        mapMarkers={mapMarkers}
        initialThreadId={chatInitialThreadId}
        onSubmitLocalConsultation={handleSubmitLocalConsultation}
      />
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
