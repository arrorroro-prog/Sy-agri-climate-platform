// Web Audio API notification & micro-interaction sound synthesizer (no external audio files)
let audioCtx: AudioContext | null = null;
const SOUND_STORAGE_KEY = 'elso_sound_enabled_v1';

let globalSoundEnabled: boolean = (() => {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (saved === '0' || saved === 'false') return false;
    if (saved === '1' || saved === 'true') return true;
  } catch {
    // Ignore storage errors
  }
  return true;
})();

export function getGlobalSoundEnabled(): boolean {
  return globalSoundEnabled;
}

export function setGlobalSoundEnabled(enabled: boolean): void {
  globalSoundEnabled = Boolean(enabled);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, globalSoundEnabled ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }
}

function getOrCreateContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Calm, warm opening chord when entering the Market ("السوق") section.
 * Only plays when global sound is enabled.
 */
export function playMarketOpenTone(): void {
  if (!globalSoundEnabled) return;
  try {
    const ctx = getOrCreateContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33]; // G4 -> B4 -> D5 calm botanical chord
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.055, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.44);
    });
  } catch {
    // Ignore autoplay restrictions before first user gesture
  }
}

/**
 * Ultra-subtle, short soft tick for carousel slide changes and Live Deal Pulse updates.
 * Only plays when global sound is enabled.
 */
export function playSoftTick(): void {
  if (!globalSoundEnabled) return;
  try {
    const ctx = getOrCreateContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.022);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.028, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.028);
  } catch {
    // Ignore autoplay restrictions
  }
}

/**
 * Crisp positive confirmation chime for key market actions:
 * "إضافة عرض بيع", "نشر طلب شراء", "تحديث الأسعار".
 * Only plays when global sound is enabled.
 */
export function playActionConfirmTone(): void {
  if (!globalSoundEnabled) return;
  try {
    const ctx = getOrCreateContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [659.25, 987.77]; // E5 -> B5 gentle affirmative chime
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.068, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  } catch {
    // Ignore autoplay restrictions
  }
}

export function playNotificationChime(): void {
  try {
    const ctx = getOrCreateContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [587.33, 880.0]; // D5 -> A5 crisp botanical chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.36);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.38);
    });
  } catch {
    // Ignore autoplay restrictions before first user gesture
  }
}

export function playClockTick(): void {
  try {
    const ctx = getOrCreateContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1150, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.022);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.032, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.028);
  } catch {
    // Ignore autoplay restrictions
  }
}

export function playHourlyChime(): void {
  try {
    const ctx = getOrCreateContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 gentle hourly chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.12 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.48);
    });
  } catch {
    // Ignore autoplay restrictions
  }
}

export function playFrostAlertChime(): boolean {
  try {
    const ctx = getOrCreateContext();
    if (!ctx) return false;

    const isRunning = ctx.state === 'running';
    const now = ctx.currentTime;
    const notes = [880.0, 698.46, 987.77]; // A5 -> F5 -> B5 urgent frost chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.34);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });

    return isRunning;
  } catch {
    return false;
  }
}

let activeBroadcastTimer: number | null = null;
let activeBroadcastNodes: Array<{ stop: (t?: number) => void }> = [];

export function stopBroadcastIntroChime(): void {
  if (activeBroadcastTimer !== null) {
    window.clearTimeout(activeBroadcastTimer);
    activeBroadcastTimer = null;
  }
  activeBroadcastNodes.forEach((node) => {
    try {
      node.stop();
    } catch {
      // Ignore already-stopped nodes
    }
  });
  activeBroadcastNodes = [];
}

/**
 * Warm, refined 1.2-second radio news opening chime (Web Audio API, no external file).
 * Gives market and weather briefings the polished feel of a live broadcast studio.
 */
export function playBroadcastIntroChime(): Promise<void> {
  return new Promise((resolve) => {
    stopBroadcastIntroChime();
    try {
      const ctx = getOrCreateContext();
      if (!ctx) {
        resolve();
        return;
      }

      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1850, now);
      filter.Q.setValueAtTime(0.8, now);

      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.11, now + 0.04);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.18);

      filter.connect(masterGain);
      masterGain.connect(ctx.destination);

      // Polished warm newsroom chord motif (G4 -> B4 -> D5 -> F#5/G5)
      const motif = [
        { freq: 392.0, offset: 0.0, dur: 0.72, gain: 0.45 },
        { freq: 493.88, offset: 0.14, dur: 0.68, gain: 0.42 },
        { freq: 587.33, offset: 0.28, dur: 0.72, gain: 0.48 },
        { freq: 783.99, offset: 0.42, dur: 0.76, gain: 0.40 },
      ];

      motif.forEach(({ freq, offset, dur, gain: noteGain }) => {
        const start = now + offset;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const g = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(freq * 2, start);

        const overtoneGain = ctx.createGain();
        overtoneGain.gain.setValueAtTime(0.12, start);

        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(noteGain, start + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(g);
        overtone.connect(overtoneGain);
        overtoneGain.connect(g);
        g.connect(filter);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + dur + 0.02);
        overtone.stop(start + dur + 0.02);

        activeBroadcastNodes.push(osc, overtone);
      });

      activeBroadcastTimer = window.setTimeout(() => {
        activeBroadcastTimer = null;
        activeBroadcastNodes = [];
        resolve();
      }, 1150);
    } catch {
      resolve();
    }
  });
}
