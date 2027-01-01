import React from 'react';

interface RadioSoundwaveBarsProps {
  /** Number of vertical equalizer bars (default: 4) */
  bars?: number;
  /** Controls bar height scale */
  size?: 'xs' | 'sm' | 'md';
  /** Bar color preset tailored to button/banner contrast */
  tone?: 'dark' | 'light' | 'amber';
  className?: string;
}

const BAR_HEIGHT_BY_SIZE: Record<NonNullable<RadioSoundwaveBarsProps['size']>, string> = {
  xs: 'h-3',
  sm: 'h-3.5',
  md: 'h-4',
};

const BAR_COLOR_BY_TONE: Record<NonNullable<RadioSoundwaveBarsProps['tone']>, string> = {
  dark: 'bg-[#052E1C]',
  light: 'bg-white',
  amber: 'bg-amber-300',
};

const DELAY_PATTERN = [0, 0.16, 0.34, 0.12, 0.28];
const DURATION_PATTERN = [0.78, 0.94, 0.72, 1.02, 0.86];

export const RadioSoundwaveBars: React.FC<RadioSoundwaveBarsProps> = ({
  bars = 4,
  size = 'sm',
  tone = 'amber',
  className = '',
}) => {
  const heightClass = BAR_HEIGHT_BY_SIZE[size];
  const colorClass = BAR_COLOR_BY_TONE[tone];

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-end gap-[2.5px] shrink-0 ${heightClass} ${className}`}
    >
      {Array.from({ length: bars }).map((_, idx) => (
        <span
          key={idx}
          className={`w-[2.5px] h-full rounded-full elso-soundwave-bar ${colorClass}`}
          style={{
            animationDelay: `${DELAY_PATTERN[idx % DELAY_PATTERN.length]}s`,
            animationDuration: `${DURATION_PATTERN[idx % DURATION_PATTERN.length]}s`,
          }}
        />
      ))}
    </span>
  );
};
