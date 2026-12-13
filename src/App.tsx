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
  signInWithGoogle,
} from './firebase';
import {
  AdvisoryRecord,
  ApprovedRoleRecord,
  ChatThreadRecord,
  DailyClimatePoint,
  DataHubConfigRecord,
  Language,
  MapMarkerRecord,
  MarketListingRecord,
  NotificationRecord,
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
import { Share2 } from 'lucide-react';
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
  facebook: 'https://www.facebook.com/', // ضع رابط صفحتك هنا
  linkedin: 'https://www.linkedin.com/', // ضع رابط حسابك هنا
  x: 'https://x.com/', // ضع رابط حسابك هنا
};

function MainPlatform() {
  const [lang, setLang] = useState<Language>('ar');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [selectedGovId, setSelectedGovId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('syria_agri_fav_governorate');
      if (saved && ARCHIVE_GOVERNORATES.some((g) => g.id === saved)) {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
    return 'damascus';
  });
  const [portalGovId, setPortalGovId] = useState<string>(selectedGovId);
  const selectedGov = useMemo(() => getGovernorateById(selectedGovId), [selectedGovId]);

  useEffect(() => {
    try {
      localStorage.setItem('syria_agri_fav_governorate', selectedGovId);
    } catch {
      // Ignore storage access errors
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

  const isSuperAdmin = isSuperAdminUser(user);

  // Sync HTML dir/lang instantaneously
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // Auth Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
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

  // Public Firestore Listeners (bounded with limit)
  useEffect(() => {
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
  }, []);

  // User-scoped Firestore Listeners (only when signed in)
  useEffect(() => {
    if (!authReady || !user?.uid) {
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

    const chatQuery = isSuperAdmin
      ? query(collection(db, 'chatThreads'), limit(50))
      : query(
          collection(db, 'chatThreads'),
          where('creatorUid', '==', user.uid),
          limit(30)
        );
    const unsubChats = onSnapshot(
      chatQuery,
      (snap) => {
        setChatThreads(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ChatThreadRecord, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'chatThreads')
    );

    return () => {
      unsubMyReg();
      unsubRole();
      unsubChats();
    };
  }, [authReady, user?.uid, isSuperAdmin]);

  // Super Admin global listeners (strictly gated on isSuperAdmin)
  useEffect(() => {
    if (!authReady || !isSuperAdmin) {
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
  }, [authReady, isSuperAdmin]);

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

  const frostGuidance = useMemo(() => getFrostPreventiveGuidance(forecast), [forecast]);
  const whatsappShareUrl = useMemo(() => {
    const govName = lang === 'ar' ? selectedGov.nameAr : selectedGov.nameEn;
    const minTempLabel =
      frostGuidance.minTemp !== null ? `${frostGuidance.minTemp}°C` : '--';
    const adviceText =
      lang === 'ar' ? frostGuidance.adviceAr : frostGuidance.adviceEn;
    const message =
      lang === 'ar'
        ? `تنبيه الصقيع الزراعي — محافظة ${govName}\nأدنى حرارة صغرى متوقعة (7 أيام): ${minTempLabel}\nالتوصية الوقائية: ${adviceText}`
        : `Agricultural Frost Alert — ${govName}\n7-Day Min Temp: ${minTempLabel}\nPreventive Guidance: ${adviceText}`;
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }, [lang, selectedGov.nameAr, selectedGov.nameEn, frostGuidance]);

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

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch {
      // Popup closed by user
    }
  };

  const openGuidedChat = (
    topic: 'agronomy' | 'market' | 'support',
    subject: string,
    targetUid = 'support_admin'
  ) => {
    setChatPrefillTopic(topic);
    setChatPrefillSubject(subject);
    setChatPrefillTargetUid(targetUid);
    setChatOpen(true);
  };

  const [summaryRefreshTrigger, setSummaryRefreshTrigger] = useState(0);
  const [elsoPreset, setElsoPreset] = useState<{
    application: ElsoApplicationType;
    nonce: number;
  } | null>(null);

  const handleTriggerElsoFromRegion = (govId: string, application: ElsoApplicationType) => {
    setSelectedGovId(govId);
    setElsoPreset({ application, nonce: Date.now() });
    scrollToSection('elso-section');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#052E1C]">
      <TopHeader
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
        selectedGovId={selectedGovId}
        onSelectGov={setSelectedGovId}
        user={user}
        isSuperAdmin={isSuperAdmin}
        onSignIn={handleSignIn}
        onSignOut={() => void logoutUser()}
        onNavigateSection={scrollToSection}
        notifications={notifications}
        unreadCount={unreadCount}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((prev) => !prev)}
        onMarkAllRead={handleMarkAllRead}
        onTestSound={playNotificationChime}
        onOpenChat={() =>
          openGuidedChat(
            'agronomy',
            lang === 'ar' ? 'استشارة زراعية فورية' : 'Instant Agronomy Consultation'
          )
        }
        onOpenFarmerPortal={() => scrollToSection('ecosystem-section')}
      />

      <main className="flex-1">
        <ClimateForecastHeader
          lang={lang}
          selectedGov={selectedGov}
          onSelectGov={setSelectedGovId}
          forecast={forecast}
          forecastSource={forecastSource}
          recommendation={recommendation}
          loading={forecastLoading}
          onOpenAdvisorySection={() => scrollToSection('ecosystem-section')}
          onOpenFarmerPortal={() => scrollToSection('ecosystem-section')}
          onForecastSaved={() => setSummaryRefreshTrigger((n) => n + 1)}
          summaryRefreshTrigger={summaryRefreshTrigger}
        />

        <RegionalProfileSection
          lang={lang}
          selectedGov={selectedGov}
          onSelectGov={setSelectedGovId}
          forecast={forecast}
          onTriggerElsoSizing={handleTriggerElsoFromRegion}
        />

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
            scrollToSection('ecosystem-section');
          }}
        />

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
        />

        <ElsoSizingEngine
          lang={lang}
          selectedGov={selectedGov}
          onSelectGov={setSelectedGovId}
          onSendSpecsToChat={(summarySubject) =>
            openGuidedChat('agronomy', summarySubject, 'support_admin')
          }
          externalAppPreset={elsoPreset}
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
        />

        <DataHubSection
          lang={lang}
          config={dataHubConfig}
          markers={mapMarkers}
          selectedGovId={selectedGovId}
          onSelectGov={setSelectedGovId}
          summaryRefreshTrigger={summaryRefreshTrigger}
          onSupabaseSynced={() => setSummaryRefreshTrigger((n) => n + 1)}
        />

        {/* Hidden Super Admin Console: Strictly rendered ONLY when signed in as verified a.r.r.orroro@gmail.com */}
        {isSuperAdmin && (
          <SuperAdminConsole
            lang={lang}
            registrations={allRegistrations}
            marketListings={allMarketListings}
            chatThreads={chatThreads}
            dataHubConfig={dataHubConfig}
            onOpenChatDrawer={() => setChatOpen(true)}
          />
        )}
      </main>

      {/* Elegant Footer with Social Links & WhatsApp Frost Alert Share */}
      <footer className="border-t border-[#052E1C]/10 bg-white/80 py-8">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-5">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="text-xs sm:text-sm font-semibold text-[#052E1C]/75 text-center md:text-start">
              {lang === 'ar'
                ? `© ${new Date().getFullYear()} منظومة الزراعة الذكية والتنبؤ المناخي - سوريا (${SYRIA_GOVERNORATES.length} محافظة)`
                : `© ${new Date().getFullYear()} Syria Smart Agriculture & Climate Forecasting Platform (14 Governorates)`}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {/* WhatsApp Frost Warning Share Button */}
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? 'مشاركة تحذير الصقيع عبر واتساب'
                    : 'Share Frost Alert on WhatsApp'}
                </span>
              </a>

              {/* Social Links (Facebook, LinkedIn, X) */}
              <div className="flex items-center gap-2">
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
                onClick={() => scrollToSection('ecosystem-section')}
                className="hover:text-[#052E1C] cursor-pointer"
              >
                {lang === 'ar' ? 'بوابة المزارعين' : 'Farmers Portal'}
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('datahub-section')}
                className="hover:text-[#052E1C] cursor-pointer"
              >
                {lang === 'ar' ? 'مركز البيانات' : 'Data Hub'}
              </button>
            </div>
            <span className="font-mono-tabular">
              {lang === 'ar'
                ? `${selectedGov.nameAr} · أدنى صغرى 7 أيام: ${frostGuidance.minTemp !== null ? `${frostGuidance.minTemp}°C` : '—'}`
                : `${selectedGov.nameEn} · 7-Day Min: ${frostGuidance.minTemp !== null ? `${frostGuidance.minTemp}°C` : '—'}`}
            </span>
          </div>
        </div>
      </footer>

      <GuidedChatDrawer
        lang={lang}
        isOpen={chatOpen}
        onClose={() => setChatOpen(false)}
        user={user}
        isSuperAdmin={isSuperAdmin}
        onRequireSignIn={handleSignIn}
        prefillTopic={chatPrefillTopic}
        prefillSubject={chatPrefillSubject}
        prefillTargetUid={chatPrefillTargetUid}
        threads={chatThreads}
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
