import React, { useEffect, useState } from 'react';
import { ArrowLeft, Gamepad2, Palette, Sparkles, Swords } from 'lucide-react';
import type { CourseItem, JlptLevel } from '../types/lms';
import { KanjiFlashcards } from './KanjiFlashcards';
import { KanjiDuckHunt } from './KanjiDuckHunt';
import { KanjiTileMatch } from './KanjiTileMatch';
import { SoundGuessGame } from './SoundGuessGame';
import { SpeakQuizGame } from './SpeakQuizGame';
import { ArCameraGame } from './ArCameraGame';
import { LetterTracing } from './LetterTracing';
import { TheatreImmersion } from './TheatreImmersion';
import { FlashRiderRpg } from './FlashRiderRpg';
import { NewStarburstBadge } from './NewStarburstBadge';
import { UiCustomizerPanel } from './UiCustomizerPanel';
import { useUiCustomizer } from '../utils/uiCustomizer';
import {
  alignClass,
  densityPaddingClass,
  radiusClass,
  titleSizeClass,
  useUiLayoutCustomizer,
} from '../utils/uiLayoutCustomizer';

export type GameKind = 'hub' | 'rpg' | 'flashcards' | 'duckhunt' | 'tiles' | 'sound' | 'speak' | 'ar' | 'tracing' | 'theatre';

interface GamesHubProps {
  highScore: number;
  masteredKanji: string[];
  completedLessons?: Record<string, boolean>;
  allCourses?: CourseItem[];
  quizzesCompleted?: number;
  initialGame?: GameKind;
  initialGameNonce?: number;
  isVisible?: boolean;
  onSaveHighScore: (score: number) => void;
  onToggleMastered: (kanji: string, level: JlptLevel) => void;
  onLogStudyMinutes: (mins: number) => void;
  layoutMode?: 'mobile' | 'desktop';
}

const FlashcardsGameIcon: React.FC = () => (
  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-xs">
    <rect
      x="18"
      y="14"
      width="44"
      height="54"
      rx="10"
      transform="rotate(-8 40 41)"
      fill="#F59E0B"
      stroke="#18181B"
      strokeWidth="2.5"
    />
    <rect
      x="20"
      y="12"
      width="44"
      height="54"
      rx="10"
      transform="rotate(5 42 39)"
      fill="#FFFFFF"
      stroke="#18181B"
      strokeWidth="2.5"
    />
    <text
      x="42"
      y="43"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize="24"
      fontWeight="800"
      fill="#18181B"
    >
      漢
    </text>
    <circle cx="57" cy="19" r="6" fill="#FFD21E" stroke="#18181B" strokeWidth="2" />
  </svg>
);

const DuckHuntGameIcon: React.FC = () => (
  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-xs">
    <circle cx="40" cy="40" r="30" fill="#BAE6FD" stroke="#18181B" strokeWidth="2.5" />
    <ellipse cx="35" cy="46" rx="16" ry="10" fill="#F59E0B" stroke="#18181B" strokeWidth="2.5" />
    <circle cx="47" cy="34" r="8" fill="#FFD21E" stroke="#18181B" strokeWidth="2.5" />
    <polygon points="54,32 64,35 54,38" fill="#EA580C" stroke="#18181B" strokeWidth="2" />
    <circle cx="49" cy="32.5" r="1.8" fill="#18181B" />
    {/* Target Crosshair Accent */}
    <circle cx="24" cy="24" r="8" fill="none" stroke="#DC2626" strokeWidth="2.2" />
    <line x1="24" y1="13" x2="24" y2="35" stroke="#DC2626" strokeWidth="2" />
    <line x1="13" y1="24" x2="35" y2="24" stroke="#DC2626" strokeWidth="2" />
  </svg>
);

const TracingGameIcon: React.FC = () => (
  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-xs">
    <rect x="12" y="14" width="52" height="52" rx="12" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.5" />
    <line x1="38" y1="16" x2="38" y2="64" stroke="#E4E4E7" strokeWidth="1.5" strokeDasharray="3 3" />
    <line x1="14" y1="40" x2="62" y2="40" stroke="#E4E4E7" strokeWidth="1.5" strokeDasharray="3 3" />
    <text
      x="38"
      y="43"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize="26"
      fontWeight="800"
      fill="#18181B"
    >
      あ
    </text>
    {/* Brush Tip */}
    <path d="M52 24 L67 9 L72 14 L57 29 Z" fill="#FFD21E" stroke="#18181B" strokeWidth="2" />
    <circle cx="51" cy="27" r="4" fill="#22C55E" stroke="#14532D" strokeWidth="1.5" />
  </svg>
);

const TheatreGameIcon: React.FC = () => (
  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-xs">
    {/* Clapperboard slate angled behind top-right */}
    <g transform="rotate(10 52 22)">
      <rect x="34" y="10" width="32" height="10" rx="2.5" fill="#18181B" stroke="#18181B" strokeWidth="1.8" />
      <polygon points="37,10 43,10 40,20 34,20" fill="#FFD21E" />
      <polygon points="48,10 54,10 51,20 45,20" fill="#FFFFFF" />
      <polygon points="59,10 65,10 62,20 56,20" fill="#FFD21E" />
    </g>
    {/* Sleek Black TV Body */}
    <rect x="12" y="22" width="56" height="40" rx="10" fill="#18181B" stroke="#09090B" strokeWidth="2.5" />
    {/* Screen */}
    <rect x="17" y="27" width="46" height="28" rx="6" fill="#27272A" stroke="#3F3F46" strokeWidth="1.5" />
    {/* Glowing Play Triangle */}
    <polygon points="36,34 48,41 36,48" fill="#FFD21E" stroke="#FEF08A" strokeWidth="1.2" strokeLinejoin="round" />
    {/* TV Stand */}
    <rect x="31" y="62" width="18" height="4" rx="2" fill="#18181B" />
    <rect x="24" y="65" width="32" height="4" rx="2" fill="#3F3F46" />
  </svg>
);

const KanjiTilesGameIcon: React.FC = () => (
  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-xs">
    {/* Top-left Kanji Tile */}
    <rect
      x="11"
      y="14"
      width="30"
      height="30"
      rx="8"
      fill="#FFD21E"
      stroke="#18181B"
      strokeWidth="2.5"
    />
    <text
      x="26"
      y="30"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize="16"
      fontWeight="800"
      fill="#18181B"
    >
      氷
    </text>
    {/* Bottom-right Meaning Tile */}
    <rect
      x="39"
      y="36"
      width="30"
      height="30"
      rx="8"
      fill="#FFFFFF"
      stroke="#18181B"
      strokeWidth="2.5"
    />
    <text
      x="54"
      y="51.5"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize="10.5"
      fontWeight="800"
      fill="#18181B"
    >
      ice
    </text>
    {/* Connecting Match Badge */}
    <circle cx="40" cy="40" r="7.5" fill="#22C55E" stroke="#18181B" strokeWidth="2" />
    <path
      d="M36.8 40 L39 42.3 L43.3 37.8"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SoundGuessGameIcon: React.FC = () => (
  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-xs">
    {/* Speaker Box / Megaphone Body */}
    <path
      d="M15 31 H27 L42 19 V61 L27 49 H15 C12.8 49 11 47.2 11 45 V35 C11 32.8 12.8 31 15 31 Z"
      fill="#FFD21E"
      stroke="#18181B"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    {/* Accent Band */}
    <rect
      x="15"
      y="33.5"
      width="8"
      height="13"
      rx="2"
      fill="#FFFFFF"
      stroke="#18181B"
      strokeWidth="1.8"
    />
    {/* Sound Waves */}
    <path
      d="M50 31 C54.5 34.5 54.5 45.5 50 49"
      fill="none"
      stroke="#18181B"
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    <path
      d="M57 24 C65 31 65 49 57 56"
      fill="none"
      stroke="#4F46E5"
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    {/* Musical / Kana Speech Dot */}
    <circle cx="66" cy="22" r="5" fill="#22C55E" stroke="#18181B" strokeWidth="2" />
  </svg>
);

const SpeakQuizGameIcon: React.FC = () => (
  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-xs">
    {/* Mic capsule */}
    <rect x="28" y="12" width="24" height="36" rx="12" fill="#FFD21E" stroke="#18181B" strokeWidth="2.5" />
    <line x1="33" y1="22" x2="47" y2="22" stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" />
    <line x1="33" y1="30" x2="47" y2="30" stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" />
    {/* Stand cradle */}
    <path d="M20 36 C20 52 60 52 60 36" fill="none" stroke="#18181B" strokeWidth="3" strokeLinecap="round" />
    <line x1="40" y1="50" x2="40" y2="63" stroke="#18181B" strokeWidth="3" strokeLinecap="round" />
    <line x1="28" y1="63" x2="52" y2="63" stroke="#18181B" strokeWidth="3.5" strokeLinecap="round" />
    {/* Speech bubble spark */}
    <circle cx="61" cy="18" r="8" fill="#10B981" stroke="#18181B" strokeWidth="2" />
    <text x="61" y="21.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#FFFFFF">あ</text>
  </svg>
);

const BannerTrophyIllustration: React.FC = () => (
  <svg viewBox="0 0 112 112" className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 drop-shadow-sm select-none" aria-label="Trophy">
    <defs>
      <linearGradient id="trophyGoldBody" x1="25" y1="18" x2="86" y2="80" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFF7AE" />
        <stop offset="38%" stopColor="#FFD21E" />
        <stop offset="80%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
      <linearGradient id="trophyPedestal" x1="36" y1="78" x2="76" y2="98" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FBBF24" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
    </defs>

    {/* Ground Shadow */}
    <ellipse cx="56" cy="98" rx="26" ry="5" fill="#78350F" opacity="0.22" />

    {/* Left & Right Curved Trophy Handles */}
    <path
      d="M34 30 C18 30 16 54 36 58"
      fill="none"
      stroke="#F59E0B"
      strokeWidth="6.5"
      strokeLinecap="round"
    />
    <path
      d="M34 30 C18 30 16 54 36 58"
      fill="none"
      stroke="#78350F"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M78 30 C94 30 96 54 76 58"
      fill="none"
      stroke="#F59E0B"
      strokeWidth="6.5"
      strokeLinecap="round"
    />
    <path
      d="M78 30 C94 30 96 54 76 58"
      fill="none"
      stroke="#78350F"
      strokeWidth="2.2"
      strokeLinecap="round"
    />

    {/* Cup Stem */}
    <path
      d="M50 67 H62 L65 82 H47 Z"
      fill="url(#trophyPedestal)"
      stroke="#78350F"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />

    {/* Cup Pedestal Base */}
    <rect
      x="38"
      y="81"
      width="36"
      height="8"
      rx="3.5"
      fill="#F59E0B"
      stroke="#78350F"
      strokeWidth="2.2"
    />
    <rect
      x="33"
      y="88"
      width="46"
      height="9"
      rx="4.5"
      fill="url(#trophyPedestal)"
      stroke="#78350F"
      strokeWidth="2.2"
    />

    {/* Cup Body */}
    <path
      d="M31 22 H81 L77 50 C75 63 67 70 56 70 C45 70 37 63 35 50 Z"
      fill="url(#trophyGoldBody)"
      stroke="#78350F"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    {/* Cup Top Rim */}
    <rect
      x="28"
      y="18"
      width="56"
      height="8"
      rx="4"
      fill="#FEF08A"
      stroke="#78350F"
      strokeWidth="2.2"
    />
    {/* Glossy Cup Highlight */}
    <path
      d="M37 30 C37 42 40 52 44 58"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="3"
      strokeLinecap="round"
      opacity="0.7"
    />

    {/* Raised Center Star Emblem on Cup */}
    <polygon
      points="56,34 59.4,41 67,42.1 61.5,47.4 62.8,55 56,51.4 49.2,55 50.5,47.4 45,42.1 52.6,41"
      fill="#FFFBEB"
      stroke="#92400E"
      strokeWidth="2"
      strokeLinejoin="round"
    />

    {/* Floating 5-Pointed Stars & Sparkles / Sprinkles */}
    <polygon
      points="20,76 22.2,80.6 27.2,81.3 23.6,84.8 24.4,89.8 20,87.4 15.6,89.8 16.4,84.8 12.8,81.3 17.8,80.6"
      fill="#FEF08A"
      stroke="#92400E"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <polygon
      points="92,72 94,76 98.4,76.6 95.2,79.7 96,84 92,82 88,84 88.8,79.7 85.6,76.6 90,76"
      fill="#FEF08A"
      stroke="#92400E"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />

    {/* 4-Point Sparkles */}
    <path
      d="M20 18 L21.8 23.2 L27 25 L21.8 26.8 L20 32 L18.2 26.8 L13 25 L18.2 23.2 Z"
      fill="#FFFFFF"
      stroke="#92400E"
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <path
      d="M93 20 L94.4 24.1 L98.5 25.5 L94.4 26.9 L93 31 L91.6 26.9 L87.5 25.5 L91.6 24.1 Z"
      fill="#FFFFFF"
      stroke="#92400E"
      strokeWidth="1.1"
      strokeLinejoin="round"
    />

    {/* Confetti Sprinkles */}
    <rect x="14" y="45" width="7" height="3.2" rx="1.6" transform="rotate(-28 17.5 46.6)" fill="#FFFFFF" stroke="#92400E" strokeWidth="1" />
    <rect x="92" y="48" width="7" height="3.2" rx="1.6" transform="rotate(24 95.5 49.6)" fill="#FB7185" stroke="#881337" strokeWidth="1" />
    <rect x="26" y="64" width="6" height="3" rx="1.5" transform="rotate(35 29 65.5)" fill="#38BDF8" stroke="#0C4A6E" strokeWidth="1" />
    <rect x="83" y="62" width="6" height="3" rx="1.5" transform="rotate(-32 86 63.5)" fill="#4ADE80" stroke="#14532D" strokeWidth="1" />
    <circle cx="40" cy="11" r="2.6" fill="#FFFFFF" stroke="#92400E" strokeWidth="1" />
    <circle cx="77" cy="12" r="2.2" fill="#FEF08A" stroke="#92400E" strokeWidth="1" />
    <circle cx="15" cy="62" r="2" fill="#FFFFFF" />
    <circle cx="98" cy="38" r="2.2" fill="#FEF08A" />
  </svg>
);

const ArCameraGameIcon: React.FC = () => (
  <svg viewBox="0 0 112 80" className="w-24 h-[68px]" aria-hidden="true">
    <rect x="20" y="18" width="72" height="46" rx="12" fill="#18181B" stroke="#FFD21E" strokeWidth="3" />
    <circle cx="56" cy="41" r="15" fill="#0EA5E9" stroke="#FFFFFF" strokeWidth="2.5" />
    <circle cx="56" cy="41" r="8" fill="#0F172A" />
    <circle cx="52" cy="37" r="3" fill="#FFFFFF" opacity="0.9" />
    <path d="M12 24V12H24 M100 24V12H88 M12 58V70H24 M100 58V70H88" stroke="#FFD21E" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <rect x="74" y="25" width="10" height="5" rx="2.5" fill="#4ADE80" />
    <text x="56" y="45" textAnchor="middle" fill="#FFD21E" fontSize="11" fontWeight="900">鏡</text>
  </svg>
);

export const GamesHub: React.FC<GamesHubProps> = ({
  highScore,
  masteredKanji,
  completedLessons = {},
  allCourses = [],
  quizzesCompleted = 0,
  initialGame = 'hub',
  initialGameNonce = 0,
  isVisible = true,
  onSaveHighScore,
  onToggleMastered,
  onLogStudyMinutes,
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const [activeGame, setActiveGame] = useState<GameKind>(initialGame);
  const { getCardVisual } = useUiCustomizer();
  const { getSection } = useUiLayoutCustomizer();
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [visitedGames, setVisitedGames] = useState<Set<GameKind>>(() =>
    initialGame !== 'hub' ? new Set([initialGame]) : new Set()
  );

  useEffect(() => {
    if (initialGameNonce === 0 && initialGame === 'hub') return;
    setActiveGame(initialGame);
    if (initialGame !== 'hub') {
      setVisitedGames((prev) => {
        if (prev.has(initialGame)) return prev;
        const next = new Set(prev);
        next.add(initialGame);
        return next;
      });
    }
  }, [initialGame, initialGameNonce]);

  const selectGame = (kind: GameKind) => {
    setActiveGame(kind);
    if (kind !== 'hub') {
      setVisitedGames((prev) => {
        if (prev.has(kind)) return prev;
        const next = new Set(prev);
        next.add(kind);
        return next;
      });
    }
  };

  const renderVisitedActivities = () => (
    <>
      {visitedGames.has('rpg') && (
        <div className={activeGame === 'rpg' ? 'flex-1 flex flex-col' : 'hidden'}>
          <FlashRiderRpg
            completedLessons={completedLessons}
            allCourses={allCourses}
            quizzesCompleted={quizzesCompleted}
            masteredKanjiCount={masteredKanji.length}
            isVisible={isVisible && activeGame === 'rpg'}
            layoutMode={layoutMode}
            onLogStudyMinutes={onLogStudyMinutes}
            onSaveHighScore={onSaveHighScore}
          />
        </div>
      )}
      {visitedGames.has('flashcards') && (
        <div className={activeGame === 'flashcards' ? 'flex-1 flex flex-col' : 'hidden'}>
          <KanjiFlashcards
            masteredKanji={masteredKanji}
            onToggleMastered={onToggleMastered}
            onLogStudyMinutes={onLogStudyMinutes}
            layoutMode={layoutMode}
          />
        </div>
      )}
      {visitedGames.has('duckhunt') && (
        <div className={activeGame === 'duckhunt' ? 'flex-1 flex flex-col' : 'hidden'}>
          <KanjiDuckHunt
            highScore={highScore}
            onSaveHighScore={onSaveHighScore}
            onLogStudyMinutes={onLogStudyMinutes}
            layoutMode={layoutMode}
          />
        </div>
      )}
      {visitedGames.has('tiles') && (
        <div className={activeGame === 'tiles' ? 'flex-1 flex flex-col' : 'hidden'}>
          <KanjiTileMatch
            masteredKanji={masteredKanji}
            onLogStudyMinutes={onLogStudyMinutes}
            layoutMode={layoutMode}
          />
        </div>
      )}
      {visitedGames.has('sound') && (
        <div className={activeGame === 'sound' ? 'flex-1 flex flex-col' : 'hidden'}>
          <SoundGuessGame
            isActive={isVisible && activeGame === 'sound'}
            onLogStudyMinutes={onLogStudyMinutes}
            layoutMode={layoutMode}
          />
        </div>
      )}
      {visitedGames.has('speak') && (
        <div className={activeGame === 'speak' ? 'flex-1 flex flex-col' : 'hidden'}>
          <SpeakQuizGame
            allCourses={allCourses}
            isActive={isVisible && activeGame === 'speak'}
            onLogStudyMinutes={onLogStudyMinutes}
            onSaveHighScore={onSaveHighScore}
            layoutMode={layoutMode}
          />
        </div>
      )}
      {visitedGames.has('ar') && (
        <div className={activeGame === 'ar' ? 'flex-1 flex flex-col' : 'hidden'}>
          <ArCameraGame
            isActive={isVisible && activeGame === 'ar'}
            onLogStudyMinutes={onLogStudyMinutes}
            layoutMode={layoutMode}
          />
        </div>
      )}
      {visitedGames.has('tracing') && (
        <div className={activeGame === 'tracing' ? 'block' : 'hidden'}>
          <LetterTracing
            layoutMode={layoutMode}
            onLogStudyMinutes={onLogStudyMinutes}
          />
        </div>
      )}
      {visitedGames.has('theatre') && (
        <div className={activeGame === 'theatre' ? 'block' : 'hidden'}>
          <TheatreImmersion
            masteredKanji={masteredKanji}
            onToggleMastered={onToggleMastered}
            onLogStudyMinutes={onLogStudyMinutes}
            layoutMode={layoutMode}
            isActive={isVisible && activeGame === 'theatre'}
          />
        </div>
      )}
    </>
  );

  if (activeGame !== 'hub') {
    return (
      <div className="space-y-2.5 flex-1 flex flex-col">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => selectGame('hub')}
            aria-label="Back to Games"
            title="Back to Games"
            className="w-9 h-9 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 text-zinc-900 flex items-center justify-center shrink-0 transition-colors active:scale-[0.96]"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        {renderVisitedActivities()}
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-6">
      {/* Keep already-started activities (e.g. Theatre video session) alive in background */}
      {visitedGames.size > 0 && <div className="hidden">{renderVisitedActivities()}</div>}
      {/* Daily Challenge Banner */}
      {(() => {
        const hero = getSection('games_hero');
        return (
          <div
            className={`${radiusClass(hero.radius)} ${
              hero.bgColor ? '' : 'bg-gradient-to-br from-[#FFD21E] to-amber-400'
            } ${densityPaddingClass(
              hero.density,
              'hero'
            )} border border-amber-300 shadow-xs flex items-center justify-between gap-4`}
            style={hero.bgColor ? { backgroundColor: hero.bgColor } : undefined}
          >
            <div className={`space-y-1.5 flex-1 flex flex-col ${alignClass(hero.align)}`}>
              {hero.badgeText && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/75 text-zinc-950 text-[11px] font-extrabold">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>{hero.badgeText}</span>
                </div>
              )}
              <h1
                className={`${titleSizeClass(
                  hero.titleSize
                )} font-extrabold text-zinc-950 tracking-tight`}
                style={hero.textColor ? { color: hero.textColor } : undefined}
              >
                {hero.title || 'Japanese Games'}
              </h1>
              {hero.caption && (
                <p
                  className="text-xs sm:text-sm text-zinc-900/85 max-w-md"
                  style={hero.textColor ? { color: hero.textColor, opacity: 0.85 } : undefined}
                >
                  {hero.caption}
                </p>
              )}
              <button
                type="button"
                onClick={() => selectGame('duckhunt')}
                className="mt-1 px-4 py-2 rounded-full bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                style={{
                  ...(hero.buttonBgColor ? { backgroundColor: hero.buttonBgColor } : {}),
                  ...(hero.buttonTextColor ? { color: hero.buttonTextColor } : {}),
                }}
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>{hero.primaryButtonText || 'Quick Play Duck Hunt'}</span>
              </button>
            </div>

            {hero.showIcon && (
              <div className="flex items-center justify-center shrink-0">
                <BannerTrophyIllustration />
              </div>
            )}
          </div>
        );
      })()}

      {/* Featured Turn-Based Pixel RPG Card */}
      <button
        type="button"
        onClick={() => selectGame('rpg')}
        className="w-full text-left rounded-3xl bg-[#11110E] hover:bg-zinc-900 border-2 border-zinc-950 p-4 flex items-center gap-4 text-white transition-all shadow-sm active:scale-[0.99]"
      >
        <div className="w-16 h-20 rounded-2xl bg-white border-2 border-[#FFD21E] overflow-hidden shrink-0">
          <img
            src="/assets/aistudio/image_787da845_2abbac01.jpg"
            alt="Flash Rider RPG"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain object-top bg-white"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-[11px] font-bold text-[#FFD21E]">
            New · Turn-Based Pixel RPG
          </div>
          <div className="font-extrabold text-base text-white leading-tight">
            Flash Rider: Kana &amp; Kanji Quest
          </div>
          <p className="text-[11px] text-zinc-300 leading-snug line-clamp-2">
            Unlock Dual Kana Blades, armor forms &amp; N5 skills (火・水・川・木・風) by clearing lessons and bosses.
          </p>
        </div>
        <span className="w-10 h-10 rounded-xl bg-[#FFD21E] text-zinc-950 flex items-center justify-center shrink-0">
          <Swords className="w-5 h-5" />
        </span>
      </button>

      {/* Category Game Tiles Grid */}
      {(() => {
        const flashcardsVis = getCardVisual('game_flashcards');
        const duckVis = getCardVisual('game_duckhunt');
        const tilesVis = getCardVisual('game_tiles');
        const soundVis = getCardVisual('game_sound');
        const tracingVis = getCardVisual('game_tracing');
        const theatreVis = getCardVisual('game_theatre');

        const iconBoxStyle = (vis: ReturnType<typeof getCardVisual>): React.CSSProperties =>
          vis.hasImage
            ? {
                backgroundColor: vis.bgColor,
                backgroundImage: `url(${vis.bgImage})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : { backgroundColor: vis.bgColor };

        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-zinc-900">Choose a Game or Activity</h2>
              <button
                type="button"
                onClick={() => setCustomizerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-950 hover:bg-zinc-800 text-[#FFD21E] text-[11px] font-extrabold transition-colors"
              >
                <Palette className="w-3 h-3" />
                <span>Edit UI</span>
              </button>
            </div>

            <div className={`grid ${isMobile ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-3'} gap-3.5`}>
              {/* Card 1: Kanji Flashcards */}
              <button
                type="button"
                onClick={() => selectGame('flashcards')}
                className="relative text-left rounded-3xl bg-white border border-zinc-200 hover:border-zinc-950 p-4 flex flex-col justify-between gap-3 transition-all shadow-xs active:scale-[0.98]"
              >
                {flashcardsVis.showBadge && (
                  <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                    <NewStarburstBadge
                      label={flashcardsVis.badgeText}
                      bgColor={flashcardsVis.badgeColor}
                    />
                  </div>
                )}
                <div
                  className="relative w-full h-24 rounded-2xl flex items-center justify-center overflow-hidden border border-black/5"
                  style={iconBoxStyle(flashcardsVis)}
                >
                  {flashcardsVis.hasImage && <div className="absolute inset-0 bg-black/20" />}
                  <div className="relative z-10 drop-shadow-sm">
                    <FlashcardsGameIcon />
                  </div>
                </div>
                <div>
                  <div className="font-extrabold text-sm text-zinc-950 leading-snug">
                    Kanji Flashcards
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                    Kun/On, Romaji & Jukugo cards
                  </div>
                  <div
                    className="text-[11px] font-bold mt-2 tabular-nums"
                    style={{ color: flashcardsVis.accentColor }}
                  >
                    {masteredKanji.length} mastered →
                  </div>
                </div>
              </button>

              {/* Card 2: Kanji Duck Hunt */}
              <button
                type="button"
                onClick={() => selectGame('duckhunt')}
                className="relative text-left rounded-3xl bg-white border border-zinc-200 hover:border-zinc-950 p-4 flex flex-col justify-between gap-3 transition-all shadow-xs active:scale-[0.98]"
              >
                {duckVis.showBadge && (
                  <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                    <NewStarburstBadge label={duckVis.badgeText} bgColor={duckVis.badgeColor} />
                  </div>
                )}
                <div
                  className="relative w-full h-24 rounded-2xl flex items-center justify-center overflow-hidden border border-black/5"
                  style={iconBoxStyle(duckVis)}
                >
                  {duckVis.hasImage && <div className="absolute inset-0 bg-black/20" />}
                  <div className="relative z-10 drop-shadow-sm">
                    <DuckHuntGameIcon />
                  </div>
                </div>
                <div>
                  <div className="font-extrabold text-sm text-zinc-950 leading-snug">
                    Kanji Duck Hunt
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                    Shoot the asked Kanji duck
                  </div>
                  <div
                    className="text-[11px] font-bold mt-2 tabular-nums"
                    style={{ color: duckVis.accentColor }}
                  >
                    Best: {highScore} pts →
                  </div>
                </div>
              </button>

              {/* Card 3: Kanji Tile Match */}
              <button
                type="button"
                onClick={() => selectGame('tiles')}
                className="relative text-left rounded-3xl bg-white border border-zinc-200 hover:border-zinc-950 p-4 flex flex-col justify-between gap-3 transition-all shadow-xs active:scale-[0.98]"
              >
                {tilesVis.showBadge && (
                  <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                    <NewStarburstBadge label={tilesVis.badgeText} bgColor={tilesVis.badgeColor} />
                  </div>
                )}
                <div
                  className="relative w-full h-24 rounded-2xl flex items-center justify-center overflow-hidden border border-black/5"
                  style={iconBoxStyle(tilesVis)}
                >
                  {tilesVis.hasImage && <div className="absolute inset-0 bg-black/20" />}
                  <div className="relative z-10 drop-shadow-sm">
                    <KanjiTilesGameIcon />
                  </div>
                </div>
                <div>
                  <div className="font-extrabold text-sm text-zinc-950 leading-snug">
                    Kanji Tiles
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                    Pair kanji with its meaning
                  </div>
                  <div className="text-[11px] font-bold mt-2" style={{ color: tilesVis.accentColor }}>
                    Match Pairs →
                  </div>
                </div>
              </button>

              {/* Card 4: Sound Quiz */}
              <button
                type="button"
                onClick={() => selectGame('sound')}
                className="relative text-left rounded-3xl bg-white border border-zinc-200 hover:border-zinc-950 p-4 flex flex-col justify-between gap-3 transition-all shadow-xs active:scale-[0.98]"
              >
                {soundVis.showBadge && (
                  <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                    <NewStarburstBadge label={soundVis.badgeText} bgColor={soundVis.badgeColor} />
                  </div>
                )}
                <div
                  className="relative w-full h-24 rounded-2xl flex items-center justify-center overflow-hidden border border-black/5"
                  style={iconBoxStyle(soundVis)}
                >
                  {soundVis.hasImage && <div className="absolute inset-0 bg-black/20" />}
                  <div className="relative z-10 drop-shadow-sm">
                    <SoundGuessGameIcon />
                  </div>
                </div>
                <div>
                  <div className="font-extrabold text-sm text-zinc-950 leading-snug">
                    Sound Quiz
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                    Listen & guess the Japanese word
                  </div>
                  <div className="text-[11px] font-bold mt-2" style={{ color: soundVis.accentColor }}>
                    Train Your Ear →
                  </div>
                </div>
              </button>

              {/* Card 4B: Speak Quiz (opposite of Sound Quiz!) */}
              <button
                type="button"
                onClick={() => selectGame('speak')}
                className="relative text-left rounded-3xl bg-white border border-zinc-200 hover:border-zinc-950 p-4 flex flex-col justify-between gap-3 transition-all shadow-xs active:scale-[0.98]"
              >
                <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                  <NewStarburstBadge label="NEW" bgColor="#10B981" />
                </div>
                <div className="relative w-full h-24 rounded-2xl flex items-center justify-center overflow-hidden border border-black/5 bg-emerald-50">
                  <div className="relative z-10 drop-shadow-sm">
                    <SpeakQuizGameIcon />
                  </div>
                </div>
                <div>
                  <div className="font-extrabold text-sm text-zinc-950 leading-snug">
                    Speak Quiz
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                    Speak sentences, Kanji &amp; Jukugo
                  </div>
                  <div className="text-[11px] font-bold mt-2 text-emerald-700">
                    Narrator Checks →
                  </div>
                </div>
              </button>

              {/* Card: Live AR Japanese Camera Lens */}
              <button
                type="button"
                onClick={() => selectGame('ar')}
                className="relative text-left rounded-3xl bg-white border border-zinc-200 hover:border-zinc-950 p-4 flex flex-col justify-between gap-3 transition-all shadow-xs active:scale-[0.98]"
              >
                <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                  <NewStarburstBadge label="AR LIVE" bgColor="#0EA5E9" />
                </div>
                <div className="relative w-full h-24 rounded-2xl flex items-center justify-center overflow-hidden border border-black/5 bg-zinc-950">
                  <div className="relative z-10 drop-shadow-sm">
                    <ArCameraGameIcon />
                  </div>
                </div>
                <div>
                  <div className="font-extrabold text-sm text-zinc-950 leading-snug">
                    AR Camera Lens
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                    Live camera Japanese object tags
                  </div>
                  <div className="text-[11px] font-bold mt-2 text-sky-700">
                    Open AR Camera →
                  </div>
                </div>
              </button>

              {/* Card 5: Official Stroke Tracing */}
              <button
                type="button"
                onClick={() => selectGame('tracing')}
                className="relative text-left rounded-3xl bg-white border border-zinc-200 hover:border-zinc-950 p-4 flex flex-col justify-between gap-3 transition-all shadow-xs active:scale-[0.98]"
              >
                {tracingVis.showBadge && (
                  <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                    <NewStarburstBadge
                      label={tracingVis.badgeText}
                      bgColor={tracingVis.badgeColor}
                    />
                  </div>
                )}
                <div
                  className="relative w-full h-24 rounded-2xl flex items-center justify-center overflow-hidden border border-black/5"
                  style={iconBoxStyle(tracingVis)}
                >
                  {tracingVis.hasImage && <div className="absolute inset-0 bg-black/20" />}
                  <div className="relative z-10 drop-shadow-sm">
                    <TracingGameIcon />
                  </div>
                </div>
                <div>
                  <div className="font-extrabold text-sm text-zinc-950 leading-snug">
                    Stroke Order Tracing
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                    Hiragana, Katakana & Kanji tracing
                  </div>
                  <div className="text-[11px] font-bold mt-2" style={{ color: tracingVis.accentColor }}>
                    3-Star Practice →
                  </div>
                </div>
              </button>

              {/* Card 6: Theatre (Video Immersion) */}
              <button
                type="button"
                onClick={() => selectGame('theatre')}
                className="relative text-left rounded-3xl bg-white border border-zinc-200 hover:border-zinc-950 p-4 flex flex-col justify-between gap-3 transition-all shadow-xs active:scale-[0.98]"
              >
                {theatreVis.showBadge && (
                  <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                    <NewStarburstBadge
                      label={theatreVis.badgeText}
                      bgColor={theatreVis.badgeColor}
                    />
                  </div>
                )}
                <div
                  className="relative w-full h-24 rounded-2xl flex items-center justify-center overflow-hidden border border-black/5"
                  style={iconBoxStyle(theatreVis)}
                >
                  {theatreVis.hasImage && <div className="absolute inset-0 bg-black/20" />}
                  <div className="relative z-10 drop-shadow-sm">
                    <TheatreGameIcon />
                  </div>
                </div>
                <div>
                  <div className="font-extrabold text-sm text-zinc-950 leading-snug">
                    Theatre
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                    Video immersion & live subtitles
                  </div>
                  <div className="text-[11px] font-bold mt-2" style={{ color: theatreVis.accentColor }}>
                    Watch & Transcribe →
                  </div>
                </div>
              </button>
            </div>
          </div>
        );
      })()}

      <UiCustomizerPanel
        open={customizerOpen}
        onClose={() => setCustomizerOpen(false)}
        initialSection="games"
      />
    </div>
  );
};
