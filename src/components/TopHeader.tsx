import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Bell,
  MessageSquare,
  Sprout,
  Globe,
  Volume2,
  VolumeX,
  ShieldCheck,
  LogOut,
  CheckCheck,
  Menu,
  X,
  Clock,
  MapPin,
} from 'lucide-react';
import { Language, NotificationRecord } from '../types';
import { getGovernorateById } from '../data/syriaData';
import { ARCHIVE_GOVERNORATES } from '../services/climateService';
import { playClockTick, playHourlyChime } from '../utils/audioAlert';

interface TopHeaderProps {
  lang: Language;
  onToggleLang: () => void;
  selectedGovId: string;
  onSelectGov: (govId: string) => void;
  user: User | null;
  isSuperAdmin: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onNavigateSection: (sectionId: string) => void;
  notifications: NotificationRecord[];
  unreadCount: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onMarkAllRead: () => void;
  onTestSound: () => void;
  onOpenChat: () => void;
  onOpenFarmerPortal: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  lang,
  onToggleLang,
  selectedGovId,
  onSelectGov,
  user,
  isSuperAdmin,
  onSignIn,
  onSignOut,
  onNavigateSection,
  notifications,
  unreadCount,
  soundEnabled,
  onToggleSound,
  onMarkAllRead,
  onTestSound,
  onOpenChat,
  onOpenFarmerPortal,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [clockSoundEnabled, setClockSoundEnabled] = useState(false); // Muted by default
  const [hourlyChimeOnly, setHourlyChimeOnly] = useState(false);
  const lastChimedHourRef = useRef<string>('');
  const isAr = lang === 'ar';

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
        year: 'numeric',
        month: 'short',
        day: '2-digit',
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

  const navItems = [
    { id: 'regional-profile-section', labelAr: 'ملف الإقليم', labelEn: 'Regional Profile' },
    { id: 'map-section', labelAr: 'خريطة المحاصيل', labelEn: 'Crop Map' },
    { id: 'ecosystem-section', labelAr: 'البوابات الزراعية', labelEn: 'Ecosystem' },
    { id: 'elso-section', labelAr: 'حاسبة ELSO', labelEn: 'ELSO Sizing' },
    { id: 'market-section', labelAr: 'سوق الربط', labelEn: 'Direct Market' },
    { id: 'datahub-section', labelAr: 'مركز البيانات', labelEn: 'Data Hub' },
  ];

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
                {isAr ? 'دمشق:' : 'Damascus:'}
              </span>
              <span dir="ltr" className="font-mono-tabular font-bold text-white whitespace-nowrap">
                {clockFormatters.damascusTime.format(now)}
              </span>
              <span className="text-white/40">·</span>
              <span className="hidden sm:inline text-white/80 whitespace-nowrap">
                {clockFormatters.damascusDate.format(now)}
              </span>
              <span dir="ltr" className="sm:hidden font-mono-tabular text-white/80 whitespace-nowrap">
                {clockFormatters.damascusDateCompact.format(now)}
              </span>
            </div>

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
      </div>

      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigateSection('top')}
          className="text-start font-extrabold text-base sm:text-lg tracking-tight text-[#052E1C] whitespace-nowrap shrink-0 cursor-pointer hover:text-emerald-700 transition-colors"
        >
          {isAr ? 'الزراعة الذكية · سوريا' : 'Syria Smart AgriClimate'}
        </button>

        {/* Zone 2: Concise Navigation Links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#052E1C]/80">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigateSection(item.id)}
              className="hover:text-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 border-b-2 border-transparent hover:border-emerald-600"
            >
              {isAr ? item.labelAr : item.labelEn}
            </button>
          ))}
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => onNavigateSection('super-admin-section')}
              className="flex items-center gap-1.5 text-emerald-800 font-semibold hover:text-emerald-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 border-b-2 border-emerald-600"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isAr ? 'الإدارة العليا' : 'Super Admin'}</span>
            </button>
          )}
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

          {/* Internal Guided Chat Icon */}
          <button
            type="button"
            onClick={onOpenChat}
            aria-label={isAr ? 'الشات الداخلي والاستشارات' : 'Internal Guided Chat'}
            className="h-10 px-3 rounded-lg border border-[#052E1C]/15 bg-white text-[#052E1C] hover:border-emerald-600 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquare className="w-4 h-4 text-emerald-700" />
            <span className="hidden sm:inline text-xs font-semibold">
              {isAr ? 'الاستشارات' : 'Chat'}
            </span>
          </button>

          {/* Primary CTA: Farmer Portal / Sign In */}
          {user ? (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenFarmerPortal}
                className="h-10 px-3.5 rounded-lg gloss-emerald text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
              >
                <Sprout className="w-4 h-4" />
                <span className="max-w-[130px] truncate">
                  {user.displayName || (isAr ? 'بوابتي' : 'My Portal')}
                </span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                title={isAr ? 'تسجيل الخروج' : 'Sign Out'}
                aria-label={isAr ? 'تسجيل الخروج' : 'Sign Out'}
                className="h-10 w-10 rounded-lg border border-[#052E1C]/15 bg-white text-[#052E1C]/80 hover:text-red-700 hover:border-red-300 flex items-center justify-center cursor-pointer transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="h-10 px-3.5 sm:px-4 rounded-lg gloss-emerald text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
            >
              <Sprout className="w-4 h-4" />
              <span>{isAr ? 'بوابة المزارع / دخول' : 'Farmer Portal / Sign In'}</span>
            </button>
          )}

          {/* Mobile Nav Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Menu"
            className="lg:hidden h-10 w-10 rounded-lg border border-[#052E1C]/15 bg-white flex items-center justify-center text-[#052E1C] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[#052E1C]/10 bg-[#FBF9F5] px-4 py-3 flex flex-col gap-2">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigateSection(item.id);
                setMobileMenuOpen(false);
              }}
              className="text-start py-2 px-3 rounded-lg text-sm font-semibold text-[#052E1C] hover:bg-emerald-50 cursor-pointer"
            >
              {isAr ? item.labelAr : item.labelEn}
            </button>
          ))}
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => {
                onNavigateSection('super-admin-section');
                setMobileMenuOpen(false);
              }}
              className="text-start py-2 px-3 rounded-lg text-sm font-bold text-emerald-800 bg-emerald-50 cursor-pointer flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isAr ? 'لوحة الإدارة العليا' : 'Super Admin Console'}</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
};
