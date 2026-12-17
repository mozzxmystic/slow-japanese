import React, { useEffect, useState } from 'react';
import type { AppTheme } from '../types/lms';

interface SplashScreenProps {
  onFinish: () => void;
  appTheme?: AppTheme;
  isEmbeddedPreview?: boolean;
}

const FLOATING_CHARS: { ch: string; pos: string; delay: string }[] = [
  { ch: 'あ', pos: 'top-[17%] left-[15%]', delay: '0s' },
  { ch: 'ゆ', pos: 'top-[11%] left-[36%]', delay: '0.15s' },
  { ch: 'っ', pos: 'top-[15%] left-[47%]', delay: '0.25s' },
  { ch: 'く', pos: 'top-[13%] right-[35%]', delay: '0.35s' },
  { ch: 'り', pos: 'top-[17%] right-[16%]', delay: '0.45s' },
  { ch: '日', pos: 'top-[38%] left-[12%]', delay: '0.2s' },
  { ch: '本', pos: 'top-[43%] left-[14%]', delay: '0.3s' },
  { ch: '文', pos: 'top-[29%] right-[12%]', delay: '0.4s' },
  { ch: '語', pos: 'top-[41%] right-[15%]', delay: '0.5s' },
];

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onFinish,
  appTheme = 'blue',
  isEmbeddedPreview = false,
}) => {
  const [fading, setFading] = useState(false);
  const isBlue = appTheme === 'blue';

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFading(true), 1650);
    const doneTimer = setTimeout(onFinish, 1980);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onFinish]);

  const handleDismiss = () => {
    setFading(true);
    setTimeout(onFinish, 220);
  };

  const lineStroke = isBlue ? 'rgba(255,255,255,0.34)' : 'rgba(24,24,27,0.22)';
  const cloudStroke = isBlue ? 'rgba(255,255,255,0.28)' : 'rgba(24,24,27,0.18)';

  return (
    <div
      onClick={handleDismiss}
      role="button"
      tabIndex={0}
      aria-label="Enter application"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') handleDismiss();
      }}
      className={`${
        isEmbeddedPreview ? 'absolute' : 'fixed'
      } inset-0 z-50 flex flex-col items-center justify-between overflow-hidden select-none cursor-pointer transition-opacity duration-300 ${
        isBlue
          ? 'bg-gradient-to-b from-[#256BFF] via-[#1B5AF0] to-[#1346CA] text-white'
          : 'bg-gradient-to-b from-[#FFE047] via-[#FFD21E] to-[#F5BC00] text-zinc-950'
      } ${fading ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
    >
      {/* Top-Right SVG Seigaiha Waves + Top-Left Cloud */}
      <svg
        viewBox="0 0 220 120"
        className="absolute top-2 right-0 w-44 sm:w-64 opacity-90 pointer-events-none"
        fill="none"
      >
        {[0, 1, 2, 3].map((row) =>
          [0, 1, 2, 3].map((col) => {
            const cx = 40 + col * 48 + (row % 2) * 24;
            const cy = 20 + row * 24;
            return (
              <g key={`tr-${row}-${col}`} stroke={lineStroke} strokeWidth="1.2">
                <circle cx={cx} cy={cy} r="22" />
                <circle cx={cx} cy={cy} r="15" />
                <circle cx={cx} cy={cy} r="8" />
              </g>
            );
          })
        )}
      </svg>

      <svg
        viewBox="0 0 180 60"
        className="absolute top-6 left-0 w-32 sm:w-44 pointer-events-none"
        fill="none"
      >
        <path
          d="M0 24 H64 C74 24 74 36 62 36 H28 C18 36 18 46 30 46 H86"
          stroke={cloudStroke}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>

      {/* Mid-Left & Bottom-Left Seigaiha Waves */}
      <svg
        viewBox="0 0 160 120"
        className="absolute top-[30%] -left-4 w-36 sm:w-48 pointer-events-none"
        fill="none"
      >
        {[0, 1, 2].map((row) =>
          [0, 1, 2].map((col) => {
            const cx = 10 + col * 44 + (row % 2) * 22;
            const cy = 24 + row * 24;
            return (
              <g key={`ml-${row}-${col}`} stroke={lineStroke} strokeWidth="1.2">
                <circle cx={cx} cy={cy} r="20" />
                <circle cx={cx} cy={cy} r="13" />
                <circle cx={cx} cy={cy} r="6" />
              </g>
            );
          })
        )}
      </svg>

      {/* Floating Japanese Characters */}
      <div className="absolute inset-0 max-w-md mx-auto pointer-events-none">
        {FLOATING_CHARS.map((item) => (
          <span
            key={item.ch}
            style={{ animationDelay: item.delay }}
            className={`absolute ${item.pos} jp-font text-xl sm:text-2xl font-extrabold splash-enter ${
              isBlue ? 'text-white/80' : 'text-zinc-900/65'
            }`}
          >
            {item.ch}
          </span>
        ))}
      </div>

      {/* Top Spacer */}
      <div className="h-12 sm:h-16 shrink-0" />

      {/* Center Hero: Official App Icon + Brand Title + Tagline */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 splash-enter">
        <div
          className={`w-28 h-28 sm:w-32 sm:h-32 rounded-[2rem] overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.22)] ring-4 ${
            isBlue ? 'ring-white/25' : 'ring-zinc-950/10'
          }`}
        >
          <img
            src="/assets/aistudio/image_ae216f88_3bf239f6.jpg"
            alt="yukkuri snail icon"
            className="w-full h-full object-cover scale-[1.68]"
          />
        </div>

        <h1 className="mt-6 text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
          yukkuri
        </h1>
        <p
          className={`mt-2.5 text-sm sm:text-base font-medium tracking-wide ${
            isBlue ? 'text-white/90' : 'text-zinc-900/85'
          }`}
        >
          Slow Japanese, at Your Pace
        </p>

        {/* Subtle Loading Indicator */}
        <div
          className={`mt-7 w-24 h-1 rounded-full overflow-hidden ${
            isBlue ? 'bg-white/25' : 'bg-zinc-950/15'
          }`}
        >
          <div
            className={`h-full rounded-full splash-progress ${
              isBlue ? 'bg-white' : 'bg-zinc-950'
            }`}
          />
        </div>
      </div>

      {/* Bottom Japanese Torii + Mt. Fuji Vector Skyline + Footer */}
      <div className="relative z-10 w-full flex flex-col items-center pb-6 pt-4">
        <svg
          viewBox="0 0 420 110"
          className="w-full max-w-lg h-24 sm:h-28 pointer-events-none"
          fill="none"
          preserveAspectRatio="xMidYMax meet"
        >
          {/* Horizon Mountains & Mt. Fuji */}
          <path
            d="M0 92 Q60 72 125 88 Q170 76 225 88 L286 38 Q305 38 324 38 L385 88 Q405 78 420 84"
            stroke={lineStroke}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Mt. Fuji Snow Cap */}
          <path
            d="M274 49 L288 53 L302 47 L315 54 L334 48"
            stroke={lineStroke}
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          {/* Torii Gate */}
          <g stroke={lineStroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M58 52 Q95 57 132 52" />
            <path d="M64 60 H126" />
            <line x1="76" y1="54" x2="74" y2="92" />
            <line x1="114" y1="54" x2="116" y2="92" />
            <line x1="95" y1="54" x2="95" y2="60" />
          </g>
          {/* Pagoda Silhouette */}
          <g stroke={lineStroke} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M350 90 V70 M362 90 V70" />
            <path d="M344 76 L356 68 L368 76" />
            <path d="M347 68 L356 61 L365 68" />
            <line x1="356" y1="61" x2="356" y2="54" />
          </g>
          {/* Gentle Sea Ripples */}
          <path
            d="M150 100 Q190 96 230 100 T310 100"
            stroke={lineStroke}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>

        <div
          className={`text-xs font-bold tracking-wide -mt-1 ${
            isBlue ? 'text-white/85' : 'text-zinc-900/80'
          }`}
        >
          by nihongo flash
        </div>
      </div>
    </div>
  );
};
