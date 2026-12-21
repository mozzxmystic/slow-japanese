import React, { useEffect, useRef, useState } from 'react';
import type { AppTheme } from '../types/lms';

interface SplashScreenProps {
  onFinish: () => void;
  appTheme?: AppTheme;
  isEmbeddedPreview?: boolean;
}

const YellowFlashSplash: React.FC<{
  onFinish: () => void;
  isEmbeddedPreview: boolean;
}> = ({ onFinish, isEmbeddedPreview }) => {
  const [phase, setPhase] = useState<'play' | 'pulse' | 'exit' | 'done'>('play');
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    // 1. Soft, eye-friendly pulse directly on the bolt icon after 1.5x slower bolt + wordmark settle
    const tPulse = window.setTimeout(() => setPhase('pulse'), 2350);
    // 2. Clean fade-out into the main app (no harsh elongated white flash)
    const tExit = window.setTimeout(() => setPhase('exit'), 2800);
    // 3. Unmount cleanly
    const tDone = window.setTimeout(() => {
      setPhase('done');
      onFinishRef.current();
    }, 3250);

    return () => {
      window.clearTimeout(tPulse);
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
    };
  }, []);

  if (phase === 'done') return null;

  const isPulsing = phase === 'pulse';
  const isExiting = phase === 'exit';

  return (
    <div
      className={`${
        isEmbeddedPreview ? 'absolute' : 'fixed'
      } inset-0 z-50 flex items-center justify-center bg-[#FFD21E] overflow-hidden select-none transition-opacity duration-500 ease-out ${
        isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Centered Logo + Slogan Lockup */}
      <div
        className={`relative z-10 flex flex-col items-center justify-center text-center px-6 scale-[0.88] origin-center transition-transform duration-500 ease-out ${
          isExiting ? 'scale-[0.94]' : 'scale-[0.88]'
        }`}
      >
        <div className="flex items-center justify-center gap-1.5">
          {/* Lightning Bolt Container: starts still at center, then glides/widens leftward */}
          <div className="relative w-12 h-20 shrink-0 flex items-center justify-center">
            {/* Soft afterimage trails only as bolt glides left */}
            <svg
              className="absolute inset-0 w-12 h-20 anim-bolt-shadow-2 pointer-events-none"
              viewBox="0 0 60 100"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path d="M44 2L6 54H31L18 98L56 44H31L44 2Z" fill="#FFFFFF" />
            </svg>
            <svg
              className="absolute inset-0 w-12 h-20 anim-bolt-shadow-1 pointer-events-none"
              viewBox="0 0 60 100"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path d="M44 2L6 54H31L18 98L56 44H31L44 2Z" fill="#FFFFFF" />
            </svg>
            {/* Main White Lightning Bolt */}
            <svg
              className="relative w-12 h-20 anim-bolt-hero"
              viewBox="0 0 60 100"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path d="M44 2L6 54H31L18 98L56 44H31L44 2Z" fill="#FFFFFF" />
            </svg>

            {/* Subtle soft glow confined to the bolt icon (no elongated blinding flash) */}
            {isPulsing && (
              <div className="absolute left-1/2 top-1/2 z-30 w-14 h-14 rounded-full bg-white/75 pointer-events-none bolt-soft-pulse blur-[6px]" />
            )}
          </div>

          {/* Wordmark whipping in smoothly (1.5x slower) as bolt moves left */}
          <div className="flex flex-col items-start text-left font-montserrat-logo text-[#141414] text-[40px] sm:text-[44px] tracking-[-0.03em]">
            <span className="anim-nihongo-whip leading-[1.08] pb-1">nihongo</span>
            <span className="anim-flash-whip leading-[1.0] -mt-1.5">flash</span>
          </div>
        </div>

        {/* Slogan: fast mask reveal / wipe-up */}
        <div className="mt-3.5 flex items-center justify-center gap-2 font-poppins-slogan text-[14px] text-[#141414] tracking-wide">
          <span className="inline-block overflow-hidden align-bottom py-0.5">
            <span className="inline-block anim-s1">Fast.</span>
          </span>
          <span className="inline-block overflow-hidden align-bottom py-0.5">
            <span className="inline-block anim-s2">Free.</span>
          </span>
          <span className="inline-block overflow-hidden align-bottom py-0.5">
            <span className="inline-block anim-s3">Fluent.</span>
          </span>
        </div>
      </div>
    </div>
  );
};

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

const BlueYukkuriSplash: React.FC<{
  onFinish: () => void;
  isEmbeddedPreview: boolean;
}> = ({ onFinish, isEmbeddedPreview }) => {
  const [fading, setFading] = useState(false);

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

  const lineStroke = 'rgba(255,255,255,0.34)';
  const cloudStroke = 'rgba(255,255,255,0.28)';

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
      } inset-0 z-50 flex flex-col items-center justify-between overflow-hidden select-none cursor-pointer transition-opacity duration-300 bg-gradient-to-b from-[#256BFF] via-[#1B5AF0] to-[#1346CA] text-white ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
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
            className={`absolute ${item.pos} jp-font text-xl sm:text-2xl font-extrabold splash-enter text-white/80`}
          >
            {item.ch}
          </span>
        ))}
      </div>

      {/* Top Spacer */}
      <div className="h-12 sm:h-16 shrink-0" />

      {/* Center Hero: Official App Icon + Brand Title + Tagline */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 splash-enter">
        <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-[2rem] overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.22)] ring-4 ring-white/25">
          <img
            src="/assets/aistudio/image_ae216f88_3bf239f6.jpg"
            alt="yukkuri snail icon"
            className="w-full h-full object-cover scale-[1.68]"
          />
        </div>

        <h1 className="mt-6 text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
          yukkuri
        </h1>
        <p className="mt-2.5 text-sm sm:text-base font-medium tracking-wide text-white/90">
          Slow Japanese, at Your Pace
        </p>

        {/* Subtle Loading Indicator */}
        <div className="mt-7 w-24 h-1 rounded-full overflow-hidden bg-white/25">
          <div className="h-full rounded-full splash-progress bg-white" />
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

        <div className="text-xs font-bold tracking-wide -mt-1 text-white/85">
          by nihongo flash
        </div>
      </div>
    </div>
  );
};

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onFinish,
  appTheme = 'yellow',
  isEmbeddedPreview = false,
}) => {
  if (appTheme === 'blue') {
    return (
      <BlueYukkuriSplash onFinish={onFinish} isEmbeddedPreview={isEmbeddedPreview} />
    );
  }
  return <YellowFlashSplash onFinish={onFinish} isEmbeddedPreview={isEmbeddedPreview} />;
};

