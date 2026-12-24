import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Bell,
  BookOpen,
  MessageSquare,
  Sprout,
  Globe,
  Volume2,
  VolumeX,
  ShieldCheck,
  LogOut,
  CheckCheck,
  Clock,
  MapPin,
  Lock,
  UserCheck,
  Sun,
  Sunrise,
  Sunset,
  Handshake,
  ChevronDown,
  Megaphone,
  Stethoscope,
  LogIn,
} from 'lucide-react';
import { GovernorateInfo, Language, MainTabId, NotificationRecord, PlatformRole } from '../types';
import { getGovernorateById } from '../data/syriaData';
import { ARCHIVE_GOVERNORATES } from '../services/climateService';
import { playClockTick, playHourlyChime } from '../utils/audioAlert';
import {
  SUPER_ADMIN_TITLE_AR,
  SUPER_ADMIN_TITLE_EN,
} from '../firebase';

interface TopHeaderProps {
  lang: Language;
  onToggleLang: () => void;
  selectedGovId: string;
  selectedGovernorate?: GovernorateInfo;
  onSelectGov: (govId: string) => void;
  user: User | null;
  isSuperAdmin: boolean;
  activeRole: PlatformRole;
  onSwitchRole: (role: PlatformRole) => void;
  roleNotice: string;
  onDismissRoleNotice: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  activeMainTab?: MainTabId;
  onSelectTab: (tab: MainTabId) => void;
  notifications: NotificationRecord[];
  unreadCount: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onMarkAllRead: () => void;
  onTestSound: () => void;
  onOpenChat: () => void;
  onOpenPackages: () => void;
}

function computeGovernorateSolarTelemetry(date: Date, lat: number, lng: number) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Damascus',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value || date.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value || date.getUTCMonth() + 1);
  const day = Number(parts.find((p) => p.type === 'day')?.value || date.getUTCDate());

  const utcDate = new Date(date.toLocaleString('en-US', { timeZone: 'UTC' }));
  const damascusDate = new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Damascus' }));
  const tzOffsetMinutes = Math.round((damascusDate.getTime() - utcDate.getTime()) / 60000);

  const startOfYear = Date.UTC(year, 0, 1);
  const currentDay = Date.UTC(year, month - 1, day);
  const dayOfYear = Math.floor((currentDay - startOfYear) / 86400000) + 1;

  const DEG2RAD = Math.PI / 180;
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);

  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const latRad = lat * DEG2RAD;
  const solarNoonLocalMin = 720 - 4 * lng - eqTime + tzOffsetMinutes;

  const hourAngleForZenith = (zenithDeg: number) => {
    const cosHa =
      Math.cos(zenithDeg * DEG2RAD) / (Math.cos(latRad) * Math.cos(decl)) -
      Math.tan(latRad) * Math.tan(decl);
    const clamped = Math.max(-1, Math.min(1, cosHa));
    return Math.acos(clamped) / DEG2RAD;
  };

  const haSunDeg = hourAngleForZenith(90.833);
  const sunriseMin = solarNoonLocalMin - 4 * haSunDeg;
  const sunsetMin = solarNoonLocalMin + 4 * haSunDeg;

  // Optimal solar pumping window where solar altitude >= 16° (zenith = 74°)
  const haPumpDeg = hourAngleForZenith(74);
  const pumpStartMin = haPumpDeg > 5 ? solarNoonLocalMin - 4 * haPumpDeg : sunriseMin + 120;
  const pumpEndMin = haPumpDeg > 5 ? solarNoonLocalMin + 4 * haPumpDeg : sunsetMin - 120;

  const fmtMin = (m: number) => {
    const normalized = ((Math.round(m) % 1440) + 1440) % 1440;
    const hh = String(Math.floor(normalized / 60)).padStart(2, '0');
    const mm = String(normalized % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  return {
    damascusDayKey: `${year}-${month}-${day}`,
    sunrise: fmtMin(sunriseMin),
    sunset: fmtMin(sunsetMin),
    pumpingWindow: `${fmtMin(pumpStartMin)} – ${fmtMin(pumpEndMin)}`,
  };
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  lang,
  onToggleLang,
  selectedGovId,
  selectedGovernorate,
  onSelectGov,
  user,
  isSuperAdmin,
  activeRole,
  onSwitchRole,
  roleNotice,
  onDismissRoleNotice,
  onSignIn,
  onSignOut,
  activeMainTab,
  onSelectTab,
  notifications,
  unreadCount,
  soundEnabled,
  onToggleSound,
  onMarkAllRead,
  onTestSound,
  onOpenChat,
  onOpenPackages,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [staffMenuOpen, setStaffMenuOpen] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [clockSoundEnabled, setClockSoundEnabled] = useState(false); // Muted by default
  const [hourlyChimeOnly, setHourlyChimeOnly] = useState(false);
  const lastChimedHourRef = useRef<string>('');
  const isAr = lang === 'ar';
  const activeGov = useMemo(
    () => selectedGovernorate ?? getGovernorateById(selectedGovId),
    [selectedGovernorate, selectedGovId]
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = new Date();
      setNow(current);
      if (clockSoundEnabled) {
        const parts = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Damascus',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
          hourCycle: 'h23',
        }).formatToParts(current);
        const h = parts.find((p) => p.type === 'hour')?.value || '';
        const m = parts.find((p) => p.type === 'minute')?.value || '';
        const s = parts.find((p) => p.type === 'second')?.value || '';
        const hourKey = `${current.toISOString().slice(0, 10)}-${h}`;

        if (m === '00' && s === '00' && lastChimedHourRef.current !== hourKey) {
          lastChimedHourRef.current = hourKey;
          playHourlyChime();
        } else if (!hourlyChimeOnly) {
          playClockTick();
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [clockSoundEnabled, hourlyChimeOnly]);

  const clockFormatters = useMemo(() => {
    const dateLocale = isAr ? 'ar-SY-u-nu-latn' : 'en-GB';
    return {
      damascusDate: new Intl.DateTimeFormat(dateLocale, {
        timeZone: 'Asia/Damascus',
        weekday: 'long',
        year: 'numeric',
        month: isAr ? 'long' : 'short',
        day: 'numeric',
      }),
      damascusWeekday: new Intl.DateTimeFormat(dateLocale, {
        timeZone: 'Asia/Damascus',
        weekday: 'long',
      }),
      damascusDateCompact: new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Damascus',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }),
      damascusTime: new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Damascus',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        hourCycle: 'h23',
      }),
      utcDate: new Intl.DateTimeFormat(dateLocale, {
        timeZone: 'UTC',
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      }),
      utcDateCompact: new Intl.DateTimeFormat('en-GB', {
        timeZone: 'UTC',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }),
      utcTime: new Intl.DateTimeFormat('en-GB', {
        timeZone: 'UTC',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        hourCycle: 'h23',
      }),
    };
  }, [isAr]);

  const damascusDayStr = clockFormatters.damascusDateCompact.format(now);
  const solarTelemetry = useMemo(
    () => computeGovernorateSolarTelemetry(now, activeGov.lat, activeGov.lng),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [damascusDayStr, activeGov.lat, activeGov.lng]
  );

  const severityLabel = (sev: NotificationRecord['severity']) => {
    if (sev === 'alert') return isAr ? 'تحذير مناخي' : 'Alert';
    if (sev === 'warning') return isAr ? 'تنبيه وقائي' : 'Warning';
    if (sev === 'success') return isAr ? 'اعتماد' : 'Approved';
    return isAr ? 'تحديث' : 'Update';
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FBF9F5]/95 backdrop-blur-md border-b border-[#052E1C]/10">
      {/* Compact Live Dual-Timezone Utility Bar (Asia/Damascus + UTC/GMT + Clock Audio + 14-Gov Sync) */}
      <div className="bg-[#052E1C] text-white/90 border-b border-emerald-500/20">
        <div className="max-w-[1400px] mx-auto px-3 sm:px-6 lg:px-8 py-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] sm:text-xs">
          {/* Clocks Cluster */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Clock className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="font-semibold text-emerald-300 whitespace-nowrap">
                {isAr ? `توقيت ${activeGov.nameAr}:` : `${activeGov.nameEn} Time:`}
              </span>
              <span dir="ltr" className="font-mono-tabular font-bold text-white whitespace-nowrap">
                {clockFormatters.damascusTime.format(now)}
              </span>
              <span className="text-white/40">·</span>
              <span className="hidden sm:inline text-white/80 whitespace-nowrap">
                {clockFormatters.damascusDate.format(now)}
              </span>
              <span className="sm:hidden text-white/80 whitespace-nowrap">
                {clockFormatters.damascusWeekday.format(now)} ·{' '}
                <span dir="ltr" className="font-mono-tabular">
                  {clockFormatters.damascusDateCompact.format(now)}
                </span>
              </span>
            </div>

            {activeRole !== 'farmer' && (
              <>
                <span className="hidden md:inline text-white/25">|</span>

                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-semibold text-emerald-300 whitespace-nowrap">
                    {isAr ? 'GMT/UTC:' : 'GMT / UTC:'}
                  </span>
                  <span dir="ltr" className="font-mono-tabular font-bold text-white whitespace-nowrap">
                    {clockFormatters.utcTime.format(now)}
                  </span>
                  <span className="text-white/40">·</span>
                  <span className="hidden sm:inline text-white/80 whitespace-nowrap">
                    {clockFormatters.utcDate.format(now)}
                  </span>
                  <span dir="ltr" className="sm:hidden font-mono-tabular text-white/80 whitespace-nowrap">
                    {clockFormatters.utcDateCompact.format(now)}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Compact Audio Toggle + 14-Governorate Favorite Sync Dropdown */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !clockSoundEnabled;
                setClockSoundEnabled(next);
                if (next && !hourlyChimeOnly) {
                  playClockTick();
                } else if (next && hourlyChimeOnly) {
                  playHourlyChime();
                }
              }}
              title={
                clockSoundEnabled
                  ? isAr
                    ? 'كتم صوت الساعة'
                    : 'Mute clock sound'
                  : isAr
                    ? 'تشغيل صوت الساعة'
                    : 'Enable clock sound'
              }
              aria-label={isAr ? 'تشغيل أو كتم صوت الساعة' : 'Toggle clock sound'}
              className={`h-6 px-2 rounded border text-[10px] sm:text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                clockSoundEnabled
                  ? 'bg-emerald-600/35 border-emerald-400/50 text-emerald-200'
                  : 'bg-white/5 border-white/15 text-white/70 hover:text-white'
              }`}
            >
              {clockSoundEnabled ? (
                <Volume2 className="w-3 h-3 text-emerald-300" />
              ) : (
                <VolumeX className="w-3 h-3" />
              )}
              <span className="hidden sm:inline">
                {clockSoundEnabled
                  ? isAr
                    ? 'صوت الساعة'
                    : 'Tick On'
                  : isAr
                    ? 'مكتوم'
                    : 'Muted'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const nextHourly = !hourlyChimeOnly;
                setHourlyChimeOnly(nextHourly);
                if (!clockSoundEnabled && nextHourly) {
                  setClockSoundEnabled(true);
                  playHourlyChime();
                }
              }}
              title={
                isAr
                  ? 'تنبيه لطيف على رأس كل ساعة فقط'
                  : 'Gentle chime on top of each hour only'
              }
              className={`h-6 px-2 rounded border text-[10px] sm:text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                hourlyChimeOnly
                  ? 'bg-amber-500/25 border-amber-300/50 text-amber-200'
                  : 'bg-white/5 border-white/15 text-white/70 hover:text-white'
              }`}
            >
              {isAr ? 'رأس الساعة' : 'Hourly'}
            </button>

            <div className="flex items-center gap-1 bg-white/10 border border-white/20 rounded px-1.5 h-6">
              <MapPin className="w-3 h-3 text-emerald-300 shrink-0" />
              <select
                aria-label={isAr ? 'المحافظة المفضلة' : 'Favorite governorate'}
                value={selectedGovId}
                onChange={(e) => onSelectGov(e.target.value)}
                className="bg-transparent text-white text-[11px] font-bold focus:outline-none cursor-pointer pr-1"
              >
                {ARCHIVE_GOVERNORATES.map((g) => (
                  <option key={g.id} value={g.id} className="text-[#052E1C] bg-white">
                    {isAr ? g.nameAr : g.nameEn}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Live Coordinates-Driven Solar Telemetry Strip (Sunrise, Sunset & Pumping Window for Selected Governorate) */}
        <div className="bg-[#042416] border-t border-white/10">
          <div className="max-w-[1400px] mx-auto px-3 sm:px-6 lg:px-8 py-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[10px] sm:text-[11px] text-white/85">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span className="inline-flex items-center gap-1 text-amber-200 font-semibold whitespace-nowrap">
                <Sunrise className="w-3 h-3 text-amber-300 shrink-0" />
                <span>{isAr ? 'الشروق:' : 'Sunrise:'}</span>
                <span dir="ltr" className="font-mono-tabular font-bold text-white">
                  {solarTelemetry.sunrise}
                </span>
              </span>

              <span className="text-white/25">·</span>

              <span className="inline-flex items-center gap-1 text-orange-200 font-semibold whitespace-nowrap">
                <Sunset className="w-3 h-3 text-orange-300 shrink-0" />
                <span>{isAr ? 'الغروب:' : 'Sunset:'}</span>
                <span dir="ltr" className="font-mono-tabular font-bold text-white">
                  {solarTelemetry.sunset}
                </span>
              </span>

              <span className="text-white/25">·</span>

              <span className="inline-flex items-center gap-1 text-emerald-200 font-semibold whitespace-nowrap">
                <Sun className="w-3 h-3 text-yellow-300 shrink-0" />
                <span>{isAr ? 'نافذة الضخ الشمسي:' : 'Solar Pumping Window:'}</span>
                <span dir="ltr" className="font-mono-tabular font-bold text-emerald-300">
                  {solarTelemetry.pumpingWindow}
                </span>
              </span>
            </div>

            <span dir="ltr" className="hidden md:inline font-mono-tabular text-white/55 whitespace-nowrap">
              {activeGov.nameEn} · {activeGov.lat.toFixed(2)}°N, {activeGov.lng.toFixed(2)}°E
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            onSelectTab('overview');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="text-start font-extrabold text-base sm:text-lg tracking-tight text-[#052E1C] whitespace-nowrap shrink-0 cursor-pointer hover:text-emerald-700 transition-colors"
        >
          {isAr ? 'الزراعة الذكية · سوريا' : 'Syria Smart AgriClimate'}
        </button>

        {/* Zone 2: Clean Desktop Navigation Links */}
        <nav
          aria-label={isAr ? 'روابط سريعة' : 'Quick links'}
          className="hidden md:flex items-center gap-3 lg:gap-5"
        >
          <button
            type="button"
            onClick={() => {
              onSelectTab('studies');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-current={activeMainTab === 'studies' ? 'page' : undefined}
            className={`px-3 py-1.5 rounded-lg text-xs lg:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeMainTab === 'studies'
                ? 'gloss-emerald text-white shadow-xs'
                : 'text-[#052E1C]/85 hover:text-emerald-700 hover:bg-emerald-50/80'
            }`}
          >
            <BookOpen
              className={`w-4 h-4 shrink-0 ${
                activeMainTab === 'studies' ? 'text-white' : 'text-emerald-700'
              }`}
              aria-hidden="true"
            />
            <span>{isAr ? 'الدراسات' : 'Studies'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenPackages}
            className="text-xs lg:text-sm font-bold text-[#052E1C]/85 hover:text-emerald-700 underline-offset-4 hover:underline inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Handshake className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>{isAr ? 'باقات الشركاء والخدمات' : 'Partner Packages & Services'}</span>
          </button>
        </nav>

        {/* Zone 3: Real-time Tools & Primary Action */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Language Switcher */}
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={isAr ? 'Switch to English' : 'التبديل للعربية'}
            className="h-10 px-3 rounded-lg border border-[#052E1C]/15 bg-white text-[#052E1C] hover:border-emerald-600 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Globe className="w-3.5 h-3.5 text-emerald-700" />
            <span>{isAr ? 'EN' : 'عربي'}</span>
          </button>

          {/* Real-Time Notification Bell with Counter & Sound */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                if (!notifOpen && unreadCount > 0) {
                  onMarkAllRead();
                }
              }}
              aria-label={isAr ? 'الإشعارات الفورية' : 'Real-time notifications'}
              className="relative h-10 w-10 rounded-lg border border-[#052E1C]/15 bg-white text-[#052E1C] hover:border-emerald-600 flex items-center justify-center cursor-pointer transition-colors"
            >
              <Bell className="w-4 h-4 text-[#052E1C]" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -end-1.5 min-w-[20px] h-5 px-1 rounded-md gloss-emerald text-white text-[11px] font-bold font-mono-tabular flex items-center justify-center shadow-sm">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute end-0 mt-2 w-80 sm:w-96 bg-white border border-[#052E1C]/15 rounded-xl shadow-xl overflow-hidden z-50">
                <div className="px-4 py-3 bg-[#052E1C] text-white flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">
                    {isAr ? 'مركز التنبيهات الفورية' : 'Real-Time Alerts'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onTestSound}
                      className="text-xs px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer whitespace-nowrap"
                    >
                      {isAr ? 'اختبار الصوت' : 'Test Tone'}
                    </button>
                    <button
                      type="button"
                      onClick={onToggleSound}
                      aria-label={soundEnabled ? 'Mute alerts' : 'Unmute alerts'}
                      className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    >
                      {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={onMarkAllRead}
                      aria-label={isAr ? 'تحديد كمقروء' : 'Mark all read'}
                      className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-[#052E1C]/10">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-sm text-[#052E1C]/60">
                      {isAr
                        ? 'لا توجد تنبيهات جديدة حالياً. ستصلك إشعارات الطقس والاعتماد هنا فوراً.'
                        : 'No alerts yet. Live climate & approval notifications appear here.'}
                    </div>
                  ) : (
                    notifications.map((n) => {
                      const gov = getGovernorateById(n.governorateId);
                      return (
                        <div key={n.id} className="p-3.5 hover:bg-[#FBF9F5] transition-colors">
                          <div className="flex items-center justify-between gap-2 text-xs text-emerald-800 font-semibold mb-1">
                            <span>{severityLabel(n.severity)}</span>
                            <span className="text-[#052E1C]/60">
                              {n.governorateId === 'all'
                                ? isAr
                                  ? 'كافة المحافظات'
                                  : 'All Governorates'
                                : isAr
                                  ? gov.nameAr
                                  : gov.nameEn}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-[#052E1C]">
                            {isAr ? n.titleAr : n.titleEn}
                          </p>
                          <p className="text-xs text-[#052E1C]/75 mt-1 leading-relaxed">
                            {isAr ? n.bodyAr : n.bodyEn}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Consultation Request Button (Farmer) */}
          {activeRole === 'farmer' && (
            <button
              type="button"
              onClick={onOpenChat}
              aria-label={isAr ? 'طلب استشارة للمهندس' : 'Consult Engineer'}
              className="h-10 px-3 rounded-lg border border-[#052E1C]/15 bg-white text-[#052E1C] hover:border-emerald-600 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-4 h-4 text-emerald-700" />
              <span className="hidden sm:inline text-xs font-semibold">
                {isAr ? 'استشارة مهندس' : 'Ask Engineer'}
              </span>
            </button>
          )}

          {/* Auth / Two-Tier Staff Login Dropdown */}
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              className="h-10 px-3.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              {/* General Public / External Engineer Sign In Button */}
              <button
                type="button"
                onClick={onSignIn}
                className="h-10 px-3 sm:px-3.5 rounded-lg border border-[#052E1C]/20 bg-white hover:border-emerald-600 hover:bg-emerald-50/60 text-[#052E1C] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>{isAr ? 'تسجيل الدخول' : 'Sign In'}</span>
              </button>

              {/* Organization Team & Admin 4-Tier Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setStaffMenuOpen((prev) => !prev)}
                  aria-expanded={staffMenuOpen}
                  className="h-10 px-3.5 sm:px-4 rounded-lg gloss-emerald text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isAr ? 'دخول فريق المؤسسة والإدارة' : 'Team & Admin Sign In'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-85 shrink-0" />
                </button>

                {staffMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setStaffMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute end-0 mt-2 w-80 bg-white border border-[#052E1C]/15 rounded-xl shadow-xl overflow-hidden z-50">
                      <div className="px-4 py-2.5 bg-[#052E1C] text-white text-xs font-bold">
                        {isAr
                          ? 'مستويات دخول فريق المؤسسة عبر بريد Gmail'
                          : 'Organization Access Tiers (Gmail Verified)'}
                      </div>
                      <div className="p-2 space-y-1">
                        <button
                          type="button"
                          onClick={() => {
                            setStaffMenuOpen(false);
                            onSwitchRole('admin');
                          }}
                          className="w-full text-start p-2.5 rounded-lg hover:bg-emerald-50 border border-transparent hover:border-emerald-200 transition-colors cursor-pointer flex items-start gap-2.5"
                        >
                          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                          <div>
                            <div className="text-xs font-extrabold text-[#052E1C]">
                              {isAr ? 'الإدارة العليا (Super Admin)' : 'Super Admin'}
                            </div>
                            <div className="text-[11px] text-[#052E1C]/65 mt-0.5">
                              {isAr
                                ? 'الصلاحيات الكاملة، التوثيق، العمولات، المالية وإدارة الفريق'
                                : 'Full control, verification, commissions, finance & team'}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setStaffMenuOpen(false);
                            onSwitchRole('data_entry');
                          }}
                          className="w-full text-start p-2.5 rounded-lg hover:bg-sky-50 border border-transparent hover:border-sky-200 transition-colors cursor-pointer flex items-start gap-2.5"
                        >
                          <UserCheck className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                          <div>
                            <div className="text-xs font-extrabold text-[#052E1C]">
                              {isAr ? 'موظف إدخال البيانات (Data Entry)' : 'Data Entry'}
                            </div>
                            <div className="text-[11px] text-[#052E1C]/65 mt-0.5">
                              {isAr
                                ? 'إدخال بيانات الشركاء والمزارعين فقط (المرحلة 1: تسجيل)'
                                : 'Partner & farmer data entry only (Stage 1: Registration)'}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setStaffMenuOpen(false);
                            onSwitchRole('agronomy_lead');
                          }}
                          className="w-full text-start p-2.5 rounded-lg hover:bg-teal-50 border border-transparent hover:border-teal-200 transition-colors cursor-pointer flex items-start gap-2.5"
                        >
                          <Stethoscope className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                          <div>
                            <div className="text-xs font-extrabold text-[#052E1C]">
                              {isAr
                                ? 'المشرف الفني والزراعي (Agronomy Lead)'
                                : 'Agronomy Lead'}
                            </div>
                            <div className="text-[11px] text-[#052E1C]/65 mt-0.5">
                              {isAr
                                ? 'متابعة الإرشاد الزراعي، الطقس، الصقيع والاستشارات الفنية'
                                : 'Agronomy advisories, weather, frost & technical oversight'}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setStaffMenuOpen(false);
                            onSwitchRole('marketing');
                          }}
                          className="w-full text-start p-2.5 rounded-lg hover:bg-amber-50 border border-transparent hover:border-amber-200 transition-colors cursor-pointer flex items-start gap-2.5"
                        >
                          <Megaphone className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                          <div>
                            <div className="text-xs font-extrabold text-[#052E1C]">
                              {isAr
                                ? 'أخصائي الشراكات والتسويق (Marketing)'
                                : 'Marketing & Partnerships'}
                            </div>
                            <div className="text-[11px] text-[#052E1C]/65 mt-0.5">
                              {isAr
                                ? 'متابعة الشراكات، البورصة، حملات السوق والتنسيق التجاري'
                                : 'Partnerships, crop exchange, market campaigns & outreach'}
                            </div>
                          </div>
                        </button>
                      </div>
                      <div className="px-3.5 py-2 bg-[#FBF9F5] border-t border-[#052E1C]/10 text-[10px] font-semibold text-[#052E1C]/70 leading-relaxed">
                        {isAr
                          ? 'ملاحظة: المهندسون الزراعيون الخارجيون يدخلون عبر زر «تسجيل الدخول» العام وليس من قائمة فريق الإدارة.'
                          : 'Note: External agricultural engineers should use the general "Sign In" button.'}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Compact Mobile Link Row for Studies & Partner Packages */}
      <div className="md:hidden border-t border-[#052E1C]/10 bg-white/80 px-4 py-1.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            onSelectTab('studies');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          aria-current={activeMainTab === 'studies' ? 'page' : undefined}
          className={`px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeMainTab === 'studies'
              ? 'gloss-emerald text-white shadow-xs'
              : 'text-[#052E1C] hover:text-emerald-700 bg-[#F3EFE6]/75'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{isAr ? 'الدراسات' : 'Studies'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenPackages}
          className="text-xs font-bold text-emerald-800 hover:text-emerald-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Handshake className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{isAr ? 'باقات الشركاء والخدمات' : 'Partner Packages & Services'}</span>
        </button>
      </div>

      {/* Authenticated Super-Admin Internal Role Switcher (Hidden from public/farmer screen) */}
      {user && isSuperAdmin && (
        <div className="border-t border-[#052E1C]/10 bg-white/80">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-[#052E1C]/65 me-1">
                {isAr ? 'معاينة الصلاحيات:' : 'Role Preview:'}
              </span>

              <button
                type="button"
                onClick={() => onSwitchRole('farmer')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeRole === 'farmer'
                    ? 'gloss-emerald text-white shadow-sm'
                    : 'bg-[#FBF9F5] border border-[#052E1C]/15 text-[#052E1C]/80 hover:border-emerald-600'
                }`}
              >
                <Sprout className="w-3.5 h-3.5" />
                <span>{isAr ? 'مزارع (farmer)' : 'Farmer (farmer)'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSwitchRole('data_entry')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeRole === 'data_entry'
                    ? 'bg-sky-700 text-white shadow-sm'
                    : 'bg-[#FBF9F5] border border-[#052E1C]/15 text-[#052E1C]/80 hover:border-sky-600'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>{isAr ? 'إدخال بيانات (data_entry)' : 'Data Entry'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSwitchRole('agronomy_lead')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeRole === 'agronomy_lead'
                    ? 'bg-teal-700 text-white shadow-sm'
                    : 'bg-[#FBF9F5] border border-[#052E1C]/15 text-[#052E1C]/80 hover:border-teal-600'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span>{isAr ? 'المشرف الفني' : 'Agronomy Lead'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSwitchRole('marketing')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeRole === 'marketing'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'bg-[#FBF9F5] border border-[#052E1C]/15 text-[#052E1C]/80 hover:border-amber-600'
                }`}
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>{isAr ? 'التسويق والشراكات' : 'Marketing'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSwitchRole('engineer')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeRole === 'engineer'
                    ? 'gloss-emerald text-white shadow-sm'
                    : 'bg-[#FBF9F5] border border-[#052E1C]/15 text-[#052E1C]/80 hover:border-emerald-600'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>{isAr ? 'مهندس خارجي' : 'External Engineer'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSwitchRole('admin')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeRole === 'admin'
                    ? 'deep-forest-surface text-white shadow-sm'
                    : 'bg-[#FBF9F5] border border-[#052E1C]/15 text-[#052E1C]/80 hover:border-emerald-600'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                <span>{isAr ? 'الإدارة (admin)' : 'Admin (admin)'}</span>
              </button>
            </div>

            <div className="text-[11px] font-semibold text-[#052E1C]/75">
              {isAr ? SUPER_ADMIN_TITLE_AR : SUPER_ADMIN_TITLE_EN}
            </div>
          </div>
        </div>
      )}

      {roleNotice && (
        <div
          role="alert"
          className={`border-t px-4 py-2.5 text-xs ${
            roleNotice.startsWith('تم رفض الدخول') || roleNotice.startsWith('Access denied')
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="max-w-[1400px] mx-auto flex items-center justify-between gap-3">
            <span className="font-bold">{roleNotice}</span>
            <button
              type="button"
              onClick={onDismissRoleNotice}
              className="font-bold hover:underline cursor-pointer shrink-0"
            >
              {isAr ? 'إغلاق' : 'Dismiss'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
