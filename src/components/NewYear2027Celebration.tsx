import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Gift, Settings2, Sprout, TrendingUp, Truck, X } from 'lucide-react';
import { Language } from '../types';

interface ElsoPillar {
  letter: 'E' | 'L' | 'S' | 'O';
  titleAr: string;
  descAr: string;
  titleEn: string;
  descEn: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ELSO_PILLARS: ElsoPillar[] = [
  {
    letter: 'E',
    titleAr: 'Economics & Efficiency — الاقتصاد الإداري والكفاءة',
    descAr: 'ضبط الأسعار الإرشادية، تقليل الفواقد، وربط العرض والطلب بعدالة.',
    titleEn: 'Economics & Efficiency',
    descEn: 'Calibrating guide prices, cutting post-harvest waste, and fairly balancing supply and demand.',
    icon: TrendingUp,
  },
  {
    letter: 'L',
    titleAr: 'Logistics & Local Markets — اللوجستيات والأسواق المحلية',
    descAr: 'الربط المباشر بين المزارع والتاجر والمستهلك عبر المحافظات الـ 14.',
    titleEn: 'Logistics & Local Markets',
    descEn: 'Directly connecting farmers, merchants, and consumers across all 14 Syrian governorates.',
    icon: Truck,
  },
  {
    letter: 'S',
    titleAr: 'Smart & Sustainable Agriculture — الزراعة الذكية والمستدامة',
    descAr: 'توظيف البيانات المناخية، الطاقة الشمسية، ومواسم الذروة لاتخاذ قرارات زراعية دقيقة.',
    titleEn: 'Smart & Sustainable Agriculture',
    descEn: 'Harnessing climate data, solar energy, and peak seasons for precise agricultural decisions.',
    icon: Sprout,
  },
  {
    letter: 'O',
    titleAr: 'Optimization & Operations — التحسين وإدارة العمليات',
    descAr: 'تطبيق الإدارة الرشيقة (Lean Management) وعلم البيانات لتحويل البيانات الخام إلى صفقات ناجحة.',
    titleEn: 'Optimization & Operations',
    descEn: 'Applying Lean Management and data science to turn raw data into successful deals.',
    icon: Settings2,
  },
];

const PILLAR_AUTOPLAY_MS = 4000;

interface FireworksParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  color: string;
  size: number;
  gravity: number;
  kind: 'spark' | 'star' | 'confetti';
  rotation: number;
  vr: number;
  aspect: number;
}

interface FireworkRocket {
  x: number;
  y: number;
  vy: number;
  targetY: number;
  color: string;
  trail: { x: number; y: number }[];
}

const CELEBRATION_COLORS = [
  '#FDE68A', // warm champagne gold
  '#FBBF24', // bright gold
  '#F59E0B', // deep amber gold
  '#FEF3C7', // ivory starlight
  '#10B981', // vibrant emerald
  '#34D399', // light emerald
  '#6EE7B7', // soft mint emerald
  '#059669', // rich emerald
];

const SHOW_DURATION_MS = 6000;

export const NewYear2027HeaderBadge: React.FC = () => (
  <span
    aria-label="2027"
    className="elso-ny-gold-badge inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-amber-300/90 bg-gradient-to-l from-amber-300 via-yellow-200 to-amber-400 text-[#052E1C] text-[10px] sm:text-[11px] font-extrabold tracking-wide whitespace-nowrap shrink-0 select-none"
    dir="ltr"
  >
    <span className="font-mono-tabular">2027</span>
    <span aria-hidden="true">✨</span>
  </span>
);

interface NewYear2027TickerProps {
  lang: Language;
}

export const NewYear2027Ticker: React.FC<NewYear2027TickerProps> = ({ lang }) => {
  const isAr = lang === 'ar';
  const message = isAr
    ? '✨ كل عام وأنتم بخير بمناسبة عام 2027 — ELSO AgriTech نحو مستقبل زراعي ذكي ومستدام في سوريا 🌱'
    : '✨ Happy New Year 2027 — ELSO AgriTech toward a smart and sustainable agricultural future in Syria 🌱';

  return (
    <div
      className="elso-ny-ticker-wrap elso-no-print relative w-full overflow-hidden border-b border-amber-300/60 text-amber-50"
      style={{
        background:
          'linear-gradient(90deg, #052E1C 0%, #0B4A2D 22%, #9B6F12 50%, #0B4A2D 78%, #052E1C 100%)',
      }}
      role="banner"
      aria-label={isAr ? 'شريط تهنئة العام الجديد 2027' : 'New Year 2027 greeting ticker'}
    >
      <div className="py-1.5 text-[11px] sm:text-xs font-bold tracking-wide">
        <div className={isAr ? 'elso-ny-ticker-track-rtl' : 'elso-ny-ticker-track-ltr'}>
          {Array.from({ length: 4 }).map((_, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-6 px-8 whitespace-nowrap shrink-0"
            >
              <span>{message}</span>
              <span className="text-amber-300/80" aria-hidden="true">
                ✦
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

interface NewYear2027CelebrationProps {
  lang: Language;
}

export const NewYear2027Celebration: React.FC<NewYear2027CelebrationProps> = ({ lang }) => {
  const isAr = lang === 'ar';
  const [modalOpen, setModalOpen] = useState(true);
  const [isClosing, setIsClosing] = useState(false);
  const [activePillarIdx, setActivePillarIdx] = useState(0);
  const [pillarVisible, setPillarVisible] = useState(true);
  const [autoplayTick, setAutoplayTick] = useState(0);
  const closeTimerRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const lastLaunchRef = useRef<number>(0);
  const lastConfettiRef = useRef<number>(0);
  const rocketsRef = useRef<FireworkRocket[]>([]);
  const particlesRef = useRef<FireworksParticle[]>([]);

  const handleCloseModal = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setModalOpen(false);
      setIsClosing(false);
    }, 240);
  }, [isClosing]);

  const selectPillar = useCallback((idx: number, manual = false) => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    setPillarVisible(false);
    transitionTimerRef.current = window.setTimeout(() => {
      setActivePillarIdx(idx);
      setPillarVisible(true);
    }, 150);
    if (manual) {
      setAutoplayTick((t) => t + 1);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!modalOpen || isClosing) return;
    const interval = window.setInterval(() => {
      setPillarVisible(false);
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = window.setTimeout(() => {
        setActivePillarIdx((prev) => (prev + 1) % ELSO_PILLARS.length);
        setPillarVisible(true);
      }, 150);
    }, PILLAR_AUTOPLAY_MS);
    return () => window.clearInterval(interval);
  }, [modalOpen, isClosing, autoplayTick]);

  const spawnBurst = useCallback((cx: number, cy: number, intensity = 1) => {
    const primaryGold = Math.random() < 0.58;
    const baseColors = primaryGold
      ? ['#FDE68A', '#FBBF24', '#F59E0B', '#FEF3C7', '#34D399']
      : ['#10B981', '#34D399', '#6EE7B7', '#FDE68A', '#FBBF24'];

    const count = Math.round((46 + Math.random() * 22) * intensity);
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
      const speed = (1.6 + Math.random() * 4.8) * intensity;
      const isStar = i % 5 === 0;
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.4,
        alpha: 1,
        decay: 0.01 + Math.random() * 0.012,
        color: baseColors[i % baseColors.length],
        size: isStar ? 4.2 + Math.random() * 2.6 : 1.8 + Math.random() * 2.4,
        gravity: 0.048,
        kind: isStar ? 'star' : 'spark',
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.16,
        aspect: 1,
      });
    }
  }, []);

  const spawnConfettiBatch = useCallback((width: number, amount = 8) => {
    for (let i = 0; i < amount; i++) {
      const isTopEdge = Math.random() < 0.78;
      particlesRef.current.push({
        x: Math.random() * width,
        y: isTopEdge ? -12 - Math.random() * 35 : Math.random() * 140,
        vx: (Math.random() - 0.5) * 2.6,
        vy: 1.8 + Math.random() * 2.8,
        alpha: 0.95,
        decay: 0.0045 + Math.random() * 0.004,
        color: CELEBRATION_COLORS[Math.floor(Math.random() * CELEBRATION_COLORS.length)],
        size: 5 + Math.random() * 5,
        gravity: 0.03,
        kind: 'confetti',
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.18,
        aspect: 0.45 + Math.random() * 0.35,
      });
    }
  }, []);

  const drawFourPointStar = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    rotation: number
  ) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.beginPath();
    const inner = radius * 0.36;
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? radius : inner;
      const a = (i * Math.PI) / 4;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  const startFireworksShow = useCallback(() => {
    stopLoop();
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const ctx = canvas.getContext('2d');
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    rocketsRef.current = [];
    particlesRef.current = [];
    const now = performance.now();
    startTimeRef.current = now;
    lastLaunchRef.current = now - 500;
    lastConfettiRef.current = now - 300;

    // Immediate celebratory opening bursts across the viewport
    const initW = window.innerWidth;
    const initH = window.innerHeight;
    spawnBurst(initW * 0.22, initH * 0.28, 1.05);
    spawnBurst(initW * 0.78, initH * 0.26, 1.05);
    spawnBurst(initW * 0.5, initH * 0.18, 0.95);
    spawnConfettiBatch(initW, 28);

    const tick = (ts: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const width = window.innerWidth;
      const height = window.innerHeight;
      const elapsed = ts - startTimeRef.current;
      const activeLaunching = elapsed < SHOW_DURATION_MS;

      ctx.clearRect(0, 0, width, height);

      if (activeLaunching && ts - lastLaunchRef.current > 460 + Math.random() * 240) {
        lastLaunchRef.current = ts;
        const count = Math.random() < 0.45 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          rocketsRef.current.push({
            x: width * (0.12 + Math.random() * 0.76),
            y: height + 10,
            vy: -(7.8 + Math.random() * 3.8),
            targetY: height * (0.14 + Math.random() * 0.36),
            color: CELEBRATION_COLORS[Math.floor(Math.random() * CELEBRATION_COLORS.length)],
            trail: [],
          });
        }
      }

      if (activeLaunching && ts - lastConfettiRef.current > 240) {
        lastConfettiRef.current = ts;
        spawnConfettiBatch(width, 9);
      }

      // Update & render rockets
      const nextRockets: FireworkRocket[] = [];
      for (const r of rocketsRef.current) {
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 7) r.trail.shift();
        r.y += r.vy;
        r.vy *= 0.982;

        // Draw rocket trail
        for (let t = 0; t < r.trail.length; t++) {
          const pt = r.trail[t];
          const frac = (t + 1) / r.trail.length;
          ctx.globalAlpha = frac * 0.65;
          ctx.fillStyle = r.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.5 + frac * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }

        if (r.y <= r.targetY || r.vy > -1.2) {
          spawnBurst(r.x, r.y, 0.95 + Math.random() * 0.25);
        } else {
          nextRockets.push(r);
        }
      }
      rocketsRef.current = nextRockets;

      // Update & render particles (sparks, golden/green stars, tumbling confetti)
      const nextParticles: FireworksParticle[] = [];
      for (const p of particlesRef.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= p.kind === 'confetti' ? 0.985 : 0.972;
        p.rotation += p.vr;
        p.alpha -= p.decay;

        if (p.alpha <= 0.02 || p.y > height + 40) continue;

        ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
        ctx.fillStyle = p.color;

        if (p.kind === 'star') {
          ctx.shadowBlur = 10;
          ctx.shadowColor = p.color;
          drawFourPointStar(ctx, p.x, p.y, p.size, p.rotation);
          ctx.shadowBlur = 0;
        } else if (p.kind === 'confetti') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillRect(
            -p.size / 2,
            (-p.size * p.aspect) / 2,
            p.size,
            p.size * p.aspect
          );
          ctx.restore();
        } else {
          ctx.shadowBlur = 6;
          ctx.shadowColor = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }

        nextParticles.push(p);
      }
      ctx.globalAlpha = 1;
      particlesRef.current = nextParticles;

      if (activeLaunching || nextRockets.length > 0 || nextParticles.length > 0) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [spawnBurst, spawnConfettiBatch, stopLoop]);

  // Launch fireworks unconditionally on mount (6-second celebratory show)
  useEffect(() => {
    startFireworksShow();
    const handleResize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      canvas.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      stopLoop();
    };
  }, [startFireworksShow, stopLoop]);

  // Close modal with Escape key
  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, handleCloseModal]);

  const activePillar = ELSO_PILLARS[activePillarIdx];
  const ActivePillarIcon = activePillar.icon;

  return (
    <>
      {/* Full-screen Fireworks & Gold/Green Confetti Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="elso-no-print fixed inset-0 z-[70] pointer-events-none"
      />

      {/* Grand 2027 Celebration Card Modal (appears unconditionally on load) */}
      {modalOpen && (
        <div
          className={`elso-no-print fixed inset-0 z-[65] flex items-center justify-center p-4 sm:p-6 bg-[#02120B]/75 backdrop-blur-sm overflow-y-auto transition-opacity duration-200 ${
            isClosing ? 'opacity-0' : 'opacity-100'
          }`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="elso-ny2027-title"
          onClick={handleCloseModal}
        >
          <div
            className={`elso-ny-modal-card relative w-full max-w-xl rounded-3xl p-[2px] shadow-[0_24px_80px_rgba(0,0,0,0.65),0_0_45px_rgba(245,158,11,0.28)] transition-all duration-200 ${
              isClosing ? 'scale-95 opacity-0' : 'scale-100 opacity-100'
            }`}
            style={{
              background:
                'linear-gradient(135deg, #FDE68A 0%, #D97706 32%, #10B981 65%, #FBBF24 100%)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="relative rounded-[22px] overflow-hidden px-5 py-6 sm:px-9 sm:py-8 text-center text-white"
              style={{
                background:
                  'radial-gradient(circle at 50% -10%, rgba(251,191,36,0.24) 0%, rgba(6,44,28,0.96) 46%, #031B11 100%)',
              }}
            >
              {/* Subtle glowing gold inner hairline frame */}
              <div
                aria-hidden="true"
                className="elso-ny-border-sheen pointer-events-none absolute inset-2.5 rounded-[16px] border border-amber-300/35"
              />

              {/* Decorative corner gold star glints */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-4 start-5 text-amber-300/75 text-sm select-none"
              >
                ✦
              </span>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-4 end-5 text-emerald-300/75 text-sm select-none"
              >
                ✦
              </span>

              {/* Discreet Close Button */}
              <button
                type="button"
                onClick={handleCloseModal}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="absolute top-4 end-4 z-10 h-8 w-8 rounded-full border border-amber-300/40 bg-black/25 hover:bg-amber-400/20 text-amber-100 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Festive Year Crest */}
              <div className="relative z-10 mx-auto mb-3.5 inline-flex items-center gap-2 px-4 py-1 rounded-full border border-amber-300/55 bg-amber-400/10 text-amber-200 text-xs font-extrabold tracking-widest">
                <span>ELSO</span>
                <span aria-hidden="true">·</span>
                <span dir="ltr" className="font-mono-tabular text-amber-300">
                  2027
                </span>
              </div>

              {/* Headline */}
              <h2
                id="elso-ny2027-title"
                className="relative z-10 text-xl sm:text-2xl md:text-[26px] font-extrabold leading-snug text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-amber-200 to-amber-400"
                style={{ textWrap: 'balance' }}
              >
                {isAr
                  ? '2027 — عام الانطلاقة الذكية مع ELSO'
                  : '2027 — Year of Smart Launch with ELSO'}
              </h2>

              {/* Interactive E-L-S-O Auto-Playing Pillars Carousel */}
              <div className="relative z-10 mt-5 space-y-3">
                {/* E - L - S - O Tab Buttons (always LTR order) */}
                <div
                  dir="ltr"
                  role="tablist"
                  aria-label={isAr ? 'أركان منصة ELSO' : 'ELSO Pillars'}
                  className="flex items-center justify-center gap-2.5 sm:gap-3"
                >
                  {ELSO_PILLARS.map((pillar, idx) => {
                    const isActive = idx === activePillarIdx;
                    return (
                      <button
                        key={pillar.letter}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-controls={`elso-pillar-panel-${pillar.letter}`}
                        onClick={() => selectPillar(idx, true)}
                        className={`h-11 w-12 sm:h-12 sm:w-14 rounded-xl font-extrabold text-base sm:text-lg tracking-wider transition-all duration-300 cursor-pointer flex items-center justify-center ${
                          isActive
                            ? 'bg-gradient-to-b from-amber-200 via-amber-300 to-emerald-400 text-[#052E1C] border-2 border-amber-100 ring-2 ring-emerald-400/50 shadow-[0_0_22px_rgba(251,191,36,0.45)] scale-105'
                            : 'bg-emerald-950/60 hover:bg-emerald-900/75 text-amber-200/80 hover:text-amber-100 border border-amber-300/30 hover:border-amber-300/60'
                        }`}
                      >
                        {pillar.letter}
                      </button>
                    );
                  })}
                </div>

                {/* Active Pillar Content Card */}
                <div
                  id={`elso-pillar-panel-${activePillar.letter}`}
                  role="tabpanel"
                  className="relative overflow-hidden rounded-2xl border border-emerald-400/35 bg-[#042316]/85 px-4 py-4 sm:px-5 sm:py-4.5 min-h-[124px] flex flex-col items-center justify-center shadow-[inset_0_1px_0_rgba(253,230,138,0.18)]"
                >
                  <div
                    className={`w-full transition-all duration-200 ease-out ${
                      pillarVisible
                        ? 'opacity-100 translate-y-0'
                        : 'opacity-0 translate-y-1.5'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-2 mb-2">
                      <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-amber-300/25 to-emerald-400/25 border border-amber-300/45 flex items-center justify-center text-amber-300 shrink-0">
                        <ActivePillarIcon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <span
                        dir="ltr"
                        className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-amber-300/15 border border-amber-300/40 text-amber-200"
                      >
                        {activePillar.letter}
                      </span>
                    </div>
                    <h3 className="text-sm sm:text-[15px] font-extrabold text-amber-200 leading-snug">
                      {isAr ? activePillar.titleAr : activePillar.titleEn}
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-sm text-emerald-50/90 leading-relaxed max-w-md mx-auto">
                      {isAr ? activePillar.descAr : activePillar.descEn}
                    </p>
                  </div>

                  {/* Subtle step progress dots */}
                  <div
                    dir="ltr"
                    className="mt-3 flex items-center justify-center gap-1.5"
                    aria-hidden="true"
                  >
                    {ELSO_PILLARS.map((p, idx) => (
                      <span
                        key={p.letter}
                        className={`h-1 rounded-full transition-all duration-300 ${
                          idx === activePillarIdx
                            ? 'w-6 bg-gradient-to-r from-amber-300 to-emerald-400'
                            : 'w-2 bg-white/20'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Launch Gift Card */}
              <div
                className="relative z-10 mt-4 rounded-2xl border border-amber-300/55 px-4 py-3.5 sm:px-5 sm:py-4 text-center shadow-[0_0_24px_rgba(251,191,36,0.16)]"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(251,191,36,0.14) 0%, rgba(16,185,129,0.14) 100%)',
                }}
              >
                <div className="flex items-center justify-center gap-1.5 text-amber-300 text-xs font-extrabold mb-1.5">
                  <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isAr ? 'هدية الانطلاقة' : 'New Year Launch Gift'}</span>
                </div>
                <p className="text-xs sm:text-sm font-bold text-amber-50 leading-relaxed">
                  {isAr
                    ? 'بمناسبة العام الجديد: التسجيل وعرض المحاصيل مجاني بالكامل، وشهر اشتراك مجاني لأول 20 صيدلية ومركز زراعي في يناير 2027'
                    : 'For the New Year: Registration and crop listings are completely free, plus one free subscription month for the first 20 agricultural pharmacies & centers in January 2027'}
                </p>
              </div>

              {/* Primary CTA Button */}
              <div className="relative z-10 mt-5 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="elso-ny-gold-badge w-full sm:w-auto px-7 py-3 rounded-xl bg-gradient-to-l from-amber-300 via-yellow-200 to-amber-400 hover:brightness-105 text-[#052E1C] text-sm sm:text-base font-extrabold cursor-pointer transition-transform active:scale-[0.98] whitespace-nowrap"
                >
                  {isAr ? 'ابدأ رحلتك مع ELSO ←' : 'Start Your Journey with ELSO →'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
