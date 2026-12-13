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
  Lock,
  UserCheck,
} from 'lucide-react';
import { Language, NotificationRecord, PlatformRole } from '../types';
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
  activeRole: PlatformRole;
  onSwitchRole: (role: PlatformRole) => void;
  roleNotice: string;
  onDismissRoleNotice: () => void;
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
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  lang,
  onToggleLang,
  selectedGovId,
  onSelectGov,
  user,
  isSuperAdmin,
  activeRole,
  onSwitchRole,
  roleNotice,
  onDismissRoleNotice,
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

  const navItems = useMemo(() => {
    if (activeRole === 'engineer') {
      return [
        { id: 'engineer-requests-section', labelAr: 'طلبات المزارعين', labelEn: 'Farmer Requests' },
        { id: 'regional-profile-section', labelAr: 'ملخص الإقليم', labelEn: 'Regional Profile' },
        { id: 'elso-section', labelAr: 'حاسبة ELSO', labelEn: 'ELSO Calculator' },
      ];
    }
    if (activeRole === 'admin') {
      return [
        { id: 'super-admin-section', labelAr: 'إدارة الصلاحيات', labelEn: 'Permissions' },
        { id: 'datahub-section', labelAr: 'الجداول والروابط', labelEn: 'Raw Data & BI' },
        { id: 'top', labelAr: 'التوقعات المناخية', labelEn: 'Forecast' },
        { id: 'regional-profile-section', labelAr: 'ملخص الإقليم', labelEn: 'Regional Profile' },
        { id: 'elso-section', labelAr: 'حاسبة ELSO', labelEn: 'ELSO Calculator' },
      ];
    }
    return [
      { id: 'top', labelAr: 'القرار اليومي والصقيع', labelEn: 'Daily Decision' },
      { id: 'solar-compass-card', labelAr: 'بوصلة 180°', labelEn: '180° Compass' },
      { id: 'elso-section', labelAr: 'ELSO المبسطة', labelEn: 'Simple ELSO' },
      { id: 'map-section', labelAr: 'خريطة سوريا', labelEn: 'Syria Map' },
      { id: 'ecosystem-section', labelAr: 'البوابات الزراعية', labelEn: 'Ecosystem' },
      { id: 'market-section', labelAr: 'سوق الربط', labelEn: 'Direct Market' },
    ];
  }, [activeRole]);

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

        {/* Zone 2: Role-Scoped Navigation Links */}
        <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-[#052E1C]/80">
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

          {/* Auth / Logout CTA */}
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
            <button
              type="button"
              onClick={onSignIn}
              className="h-10 px-3.5 sm:px-4 rounded-lg gloss-emerald text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{isAr ? 'دخول المهندس / الإدارة' : 'Engineer / Admin Sign In'}</span>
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

      {/* 3-Role Switcher Strip (farmer / engineer / admin) */}
      <div className="border-t border-[#052E1C]/10 bg-white/80">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#052E1C]/65 me-1">
              {isAr ? 'وضع الواجهة:' : 'Interface Role:'}
            </span>

            {/* Role 1: farmer */}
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

            {/* Role 2: engineer */}
            <button
              type="button"
              onClick={() => onSwitchRole('engineer')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeRole === 'engineer'
                  ? 'gloss-emerald text-white shadow-sm'
                  : 'bg-[#FBF9F5] border border-[#052E1C]/15 text-[#052E1C]/80 hover:border-emerald-600'
              }`}
            >
              {user ? <UserCheck className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{isAr ? 'مهندس (engineer)' : 'Engineer (engineer)'}</span>
            </button>

            {/* Role 3: admin */}
            <button
              type="button"
              onClick={() => onSwitchRole('admin')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeRole === 'admin'
                  ? 'deep-forest-surface text-white shadow-sm'
                  : 'bg-[#FBF9F5] border border-[#052E1C]/15 text-[#052E1C]/80 hover:border-emerald-600'
              }`}
            >
              {isSuperAdmin ? <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{isAr ? 'الإدارة (admin)' : 'Admin (admin)'}</span>
            </button>
          </div>

          <div className="text-[11px] font-semibold text-[#052E1C]/70 flex items-center gap-2">
            {user ? (
              <span>
                {user.displayName || user.email}
                {isSuperAdmin
                  ? isAr
                    ? ' · مشرفة معتمدة'
                    : ' · Verified Admin'
                  : isAr
                    ? ' · مهندس مسجّل'
                    : ' · Authenticated Engineer'}
              </span>
            ) : (
              <span>
                {isAr
                  ? 'وضع المزارع مفتوح بدون تسجيل دخول'
                  : 'Farmer mode is open without login'}
              </span>
            )}
          </div>
        </div>
      </div>

      {roleNotice && (
        <div className="bg-amber-50 border-t border-amber-200 px-4 py-2 text-xs text-amber-900">
          <div className="max-w-[1400px] mx-auto flex items-center justify-between gap-3">
            <span className="font-semibold">{roleNotice}</span>
            <button
              type="button"
              onClick={onDismissRoleNotice}
              className="text-amber-900 font-bold hover:underline cursor-pointer shrink-0"
            >
              {isAr ? 'إغلاق' : 'Dismiss'}
            </button>
          </div>
        </div>
      )}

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
        </div>
      )}
    </header>
  );
};
