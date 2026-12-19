import React, { useEffect, useRef, useState } from 'react';
import type { AppTheme } from '../types/lms';

interface SplashScreenProps {
  onFinish: () => void;
  appTheme?: AppTheme;
  isEmbeddedPreview?: boolean;
}

const GARGANTA_COLUMNS = [
  { delay: 130, duration: 360, line: true },
  { delay: 55, duration: 320, line: false },
  { delay: 165, duration: 380, line: true },
  { delay: 25, duration: 300, line: false },
  { delay: 85, duration: 340, line: true },
  { delay: 0, duration: 280, line: false },
  { delay: 40, duration: 310, line: true },
  { delay: 15, duration: 290, line: false },
  { delay: 105, duration: 350, line: true },
  { delay: 45, duration: 315, line: false },
  { delay: 150, duration: 370, line: true },
  { delay: 75, duration: 330, line: false },
];

const YellowFlashSplash: React.FC<{
  onFinish: () => void;
  isEmbeddedPreview: boolean;
}> = ({ onFinish, isEmbeddedPreview }) => {
  const [phase, setPhase] = useState<'closed' | 'open' | 'ceroCharge' | 'ceroBlast' | 'done'>(
    'closed'
  );
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    // 1. Rip open the Bleach Garganta gate & trigger the heroic bolt arrival
    const tOpen = window.setTimeout(() => setPhase('open'), 60);
    // 2. Charge White Cero directly on the lightning bolt at 1.85s
    const tCharge = window.setTimeout(() => setPhase('ceroCharge'), 1850);
    // 3. Fire blinding White Cero beam from the bolt at 2.15s
    const tBlast = window.setTimeout(() => setPhase('ceroBlast'), 2150);
    // 4. Unmount into main app at 2.75s
    const tDone = window.setTimeout(() => {
      setPhase('done');
      onFinishRef.current();
    }, 2750);

    return () => {
      window.clearTimeout(tOpen);
      window.clearTimeout(tCharge);
      window.clearTimeout(tBlast);
      window.clearTimeout(tDone);
    };
  }, []);

  if (phase === 'done') return null;

  const isGateOpen = phase !== 'closed';
  const isFiringCero = phase === 'ceroBlast';

  return (
    <div
      className={`${
        isEmbeddedPreview ? 'absolute' : 'fixed'
      } inset-0 z-50 flex items-center justify-center bg-[#FFD21E] overflow-hidden select-none`}
    >
      {/* Centered Logo + Slogan Lockup */}
      <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 scale-[0.88] origin-center">
        <div className="flex items-center justify-center gap-1.5">
          {/* Lightning Bolt Container (Anchors Heroic Trail + Cero Blast directly on the bolt) */}
          <div className="relative w-12 h-20 shrink-0 flex items-center justify-center">
            {/* Static Bolt + Afterimage Trails fade out as Cero blasts so the beam stays pure white */}
            <div
              className={`absolute inset-0 transition-all duration-300 ease-out ${
                isFiringCero ? 'opacity-0 scale-[1.06] blur-[3px]' : 'opacity-100'
              }`}
            >
              {/* Afterimage Trail 2 */}
              <svg
                className="absolute inset-0 w-12 h-20 anim-bolt-shadow-2 pointer-events-none"
                viewBox="0 0 60 100"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M44 2L6 54H31L18 98L56 44H31L44 2Z" fill="#FFFFFF" />
              </svg>
              {/* Afterimage Trail 1 */}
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
            </div>

            {/* White Cero Charging Orb directly on the Lightning Bolt */}
            {phase === 'ceroCharge' && (
              <div className="absolute left-1/2 top-1/2 z-30 w-11 h-11 rounded-full bg-white pointer-events-none cero-orb shadow-[0_0_24px_12px_rgba(255,255,255,1),0_0_55px_25px_rgba(255,255,255,0.85)]" />
            )}

            {/* White Cero Beam firing right from the Lightning Bolt across the screen */}
            {isFiringCero && (
              <div className="absolute left-1/2 top-1/2 z-30 w-[140vw] h-16 bg-white pointer-events-none origin-left cero-beam shadow-[0_0_40px_20px_rgba(255,255,255,1),0_0_95px_45px_rgba(255,255,255,0.9)]" />
            )}
          </div>

          {/* Wordmark whipping in at lightning speed right after bolt reaches left */}
          <div
            className={`flex flex-col items-start text-left font-montserrat-logo text-[#141414] text-[40px] sm:text-[44px] tracking-[-0.03em] transition-all duration-300 ease-out ${
              isFiringCero ? 'opacity-0 scale-[1.06] blur-[3px]' : 'opacity-100'
            }`}
          >
            <span
              className={
                isGateOpen ? 'anim-nihongo-whip leading-[1.08] pb-1' : 'opacity-0 leading-[1.08] pb-1'
              }
            >
              nihongo
            </span>
            <span
              className={
                isGateOpen ? 'anim-flash-whip leading-[1.0] -mt-1.5' : 'opacity-0 leading-[1.0] -mt-1.5'
              }
            >
              flash
            </span>
          </div>
        </div>

        {/* Slogan */}
        <div
          className={`mt-3.5 flex items-center justify-center gap-2 font-poppins-slogan text-[14px] text-[#141414] tracking-wide transition-all duration-300 ease-out ${
            isFiringCero ? 'opacity-0 scale-[1.06] blur-[3px]' : 'opacity-100'
          }`}
        >
          <span className={isGateOpen ? 'anim-s1' : 'opacity-0'}>Fast.</span>
          <span className={isGateOpen ? 'anim-s2' : 'opacity-0'}>Free.</span>
          <span className={isGateOpen ? 'anim-s3' : 'opacity-0'}>Fluent.</span>
        </div>
      </div>

      {/* ENTRANCE: Bleach Garganta Black Dimensional Gate */}
      <div className="absolute inset-0 z-20 flex pointer-events-none">
        {GARGANTA_COLUMNS.map((col, idx) => (
          <div key={idx} className="relative flex-1 h-full">
            <div
              style={{
                transitionDelay: isGateOpen ? `${col.delay}ms` : '0ms',
                transitionDuration: `${col.duration}ms`,
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className={`absolute inset-x-[-0.5px] top-0 h-1/2 bg-[#080808] origin-top transition-transform ${
                isGateOpen ? 'scale-y-0' : 'scale-y-100'
              }`}
            />
            <div
              style={{
                transitionDelay: isGateOpen ? `${col.delay}ms` : '0ms',
                transitionDuration: `${col.duration}ms`,
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className={`absolute inset-x-[-0.5px] bottom-0 h-1/2 bg-[#080808] origin-bottom transition-transform ${
                isGateOpen ? 'scale-y-0' : 'scale-y-100'
              }`}
            />
            {col.line && (
              <div
                style={{
                  transitionDelay: isGateOpen ? `${col.delay + 60}ms` : '0ms',
                  transitionDuration: `${col.duration + 80}ms`,
                }}
                className={`absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-[1.5px] bg-[#080808] origin-center transition-transform ease-out ${
                  isGateOpen ? 'scale-y-0' : 'scale-y-100'
                }`}
              />
            )}
          </div>
        ))}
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

