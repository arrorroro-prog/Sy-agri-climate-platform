import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Gift, X } from 'lucide-react';
import { Language } from '../types';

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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const lastLaunchRef = useRef<number>(0);
  const lastConfettiRef = useRef<number>(0);
  const rocketsRef = useRef<FireworkRocket[]>([]);
  const particlesRef = useRef<FireworksParticle[]>([]);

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
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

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
          className="elso-no-print fixed inset-0 z-[65] flex items-center justify-center p-4 sm:p-6 bg-[#02120B]/75 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="elso-ny2027-title"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="elso-ny-modal-card relative w-full max-w-xl rounded-3xl p-[2px] shadow-[0_24px_80px_rgba(0,0,0,0.65),0_0_45px_rgba(245,158,11,0.28)]"
            style={{
              background:
                'linear-gradient(135deg, #FDE68A 0%, #D97706 32%, #10B981 65%, #FBBF24 100%)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="relative rounded-[22px] overflow-hidden px-5 py-7 sm:px-9 sm:py-9 text-center text-white"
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
                onClick={() => setModalOpen(false)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="absolute top-4 end-4 z-10 h-8 w-8 rounded-full border border-amber-300/40 bg-black/25 hover:bg-amber-400/20 text-amber-100 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Festive Year Crest */}
              <div className="relative z-10 mx-auto mb-4 inline-flex items-center gap-2 px-4 py-1 rounded-full border border-amber-300/55 bg-amber-400/10 text-amber-200 text-xs font-extrabold tracking-widest">
                <span>ELSO AgriTech</span>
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
                  ? '🎆 2027 — عام الانطلاقة الذكية مع ELSO AgriTech 🎆'
                  : '🎆 2027 — Year of Smart Launch with ELSO AgriTech 🎆'}
              </h2>

              {/* Main Message */}
              <p className="relative z-10 mt-3.5 text-sm sm:text-[15px] text-emerald-50/90 leading-relaxed max-w-md mx-auto">
                {isAr
                  ? 'نحتفل معكم ببداية عام جديد من الوفرة والزراعة الذكية، وربط المزارع والتاجر والمستهلك مباشرة في كافة المحافظات السورية.'
                  : 'We celebrate a new year of abundance and smart farming, connecting farmers, merchants, and consumers directly across all Syrian governorates.'}
              </p>

              {/* Launch Gift Card */}
              <div
                className="relative z-10 mt-5 rounded-2xl border border-amber-300/55 px-4 py-3.5 sm:px-5 sm:py-4 text-center shadow-[0_0_24px_rgba(251,191,36,0.16)]"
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
                    ? '✨ بمناسبة العام الجديد: التسجيل وعرض المحاصيل مجاني بالكامل، وشهر اشتراك مجاني لأول 20 صيدلية ومركز زراعي في يناير 2027 ✨'
                    : '✨ For the New Year: Registration and crop listings are completely free, plus one free subscription month for the first 20 agricultural pharmacies & centers in January 2027 ✨'}
                </p>
              </div>

              {/* Primary CTA Button */}
              <div className="relative z-10 mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="elso-ny-gold-badge w-full sm:w-auto px-7 py-3 rounded-xl bg-gradient-to-l from-amber-300 via-yellow-200 to-amber-400 hover:brightness-105 text-[#052E1C] text-sm sm:text-base font-extrabold cursor-pointer transition-transform active:scale-[0.98] whitespace-nowrap"
                >
                  {isAr ? 'ابدأ رحلتك في 2027 ←' : 'Start Your 2027 Journey →'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bottom Replay Celebration Button */}
      <button
        type="button"
        onClick={() => startFireworksShow()}
        className="elso-no-print fixed bottom-5 start-5 z-[60] h-10 px-3.5 sm:px-4 rounded-full border border-amber-300/75 bg-gradient-to-l from-[#052E1C] via-[#0B4A2D] to-[#052E1C] hover:border-amber-200 text-amber-100 text-xs font-extrabold shadow-[0_8px_24px_rgba(0,0,0,0.38),0_0_14px_rgba(251,191,36,0.28)] inline-flex items-center gap-1.5 cursor-pointer transition-transform hover:-translate-y-0.5 active:scale-95 whitespace-nowrap"
        title={isAr ? 'إعادة تشغيل الألعاب النارية' : 'Replay 2027 fireworks'}
      >
        <span>
          {isAr ? '🎉 أطلق الاحتفال مجدداً' : '🎉 Replay Celebration'}
        </span>
      </button>
    </>
  );
};
