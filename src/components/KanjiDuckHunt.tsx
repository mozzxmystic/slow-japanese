import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Heart, Volume2, VolumeX, RotateCcw } from 'lucide-react';
import type { JlptLevel, KanjiEntry } from '../types/lms';
import { openSourceApi } from '../services/openSourceApi';
import { soundEffects, speakJapanese } from '../utils/japanese';
import { GameLevelModal, type SelectableLevel } from './GameLevelModal';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';
type PromptMode = 'meaning' | 'reading';

interface DuckEntity {
  id: string;
  kanji: KanjiEntry;
  x: number;
  y: number;
  speed: number;
}

interface KanjiDuckHuntProps {
  highScore: number;
  onSaveHighScore: (score: number) => void;
  onLogStudyMinutes: (mins: number) => void;
  layoutMode?: 'mobile' | 'desktop';
}

const LEVELS: SelectableLevel[] = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];

export const KanjiDuckHunt: React.FC<KanjiDuckHuntProps> = ({
  highScore,
  onSaveHighScore,
  onLogStudyMinutes,
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const [level, setLevel] = useState<JlptLevel | 'ALL'>('N5');
  const [pendingLevel, setPendingLevel] = useState<JlptLevel | 'ALL'>('N5');
  const [mode, setMode] = useState<PromptMode>('meaning');
  const [pendingMode, setPendingMode] = useState<PromptMode>('meaning');
  const [pool, setPool] = useState<KanjiEntry[]>([]);
  const [loadedLevel, setLoadedLevel] = useState<JlptLevel | 'ALL' | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [lives, setLives] = useState(3);
  const [timeLeft, setTimeLeft] = useState(60);
  const [muted, setMuted] = useState(false);

  const [target, setTarget] = useState<KanjiEntry | null>(null);
  const [ducks, setDucks] = useState<DuckEntity[]>([]);
  const [feedback, setFeedback] = useState<string>('');

  const rafRef = useRef<number | null>(null);

  const spawnRound = useCallback((sourcePool: KanjiEntry[]) => {
    if (sourcePool.length < 4) return;
    const shuffled = [...sourcePool].sort(() => Math.random() - 0.5);
    const chosen = shuffled.slice(0, 4);
    const chosenTarget = chosen[Math.floor(Math.random() * chosen.length)];
    setTarget(chosenTarget);

    const lanes = [20, 40, 60, 78];
    setDucks(
      chosen.map((item, idx) => {
        const dir = idx % 2 === 0 ? 1 : -1;
        return {
          id: `${item.kanji}_${Date.now()}_${idx}`,
          kanji: item,
          x: dir === 1 ? -8 - idx * 12 : 108 + idx * 12,
          y: lanes[idx],
          speed: (0.22 + Math.random() * 0.2) * dir,
        };
      })
    );
  }, []);

  const launchWithPool = useCallback(
    (sourcePool: KanjiEntry[]) => {
      if (sourcePool.length < 4) return;
      setScore(0);
      setCombo(1);
      setLives(3);
      setTimeLeft(60);
      setFeedback('Aim and click the duck carrying the matching Kanji.');
      setGameState('PLAYING');
      spawnRound(sourcePool);
    },
    [spawnRound]
  );

  const handleConfirmLevel = async () => {
    const chosen = pendingLevel;
    const chosenMode = pendingMode;
    setLoadError('');
    if (loadedLevel === chosen && pool.length >= 4) {
      setLevel(chosen);
      setMode(chosenMode);
      launchWithPool(pool);
      return;
    }

    setLoading(true);
    try {
      const res = await openSourceApi.getKanjiList(chosen, 200);
      setLevel(chosen);
      setMode(chosenMode);
      setLoadedLevel(chosen);
      setPool(res.items);
      launchWithPool(res.items);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load OpenJLPT Kanji pool');
    } finally {
      setLoading(false);
    }
  };

  // Animation loop
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(40, now - last) / 16.67;
      last = now;
      setDucks((prev) =>
        prev.map((d) => {
          let nx = d.x + d.speed * dt;
          if (d.speed > 0 && nx > 108) nx = -10;
          if (d.speed < 0 && nx < -10) nx = 108;
          return { ...d, x: nx };
        })
      );
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [gameState]);

  // Countdown timer
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [gameState]);

  // End game cleanly when timer reaches zero
  useEffect(() => {
    if (gameState === 'PLAYING' && timeLeft <= 0) {
      setGameState('GAME_OVER');
      onLogStudyMinutes(4);
    }
  }, [gameState, timeLeft, onLogStudyMinutes]);

  useEffect(() => {
    if (score > highScore) {
      onSaveHighScore(score);
    }
  }, [score, highScore, onSaveHighScore]);

  const handleShootDuck = (duck: DuckEntity) => {
    if (gameState !== 'PLAYING' || !target) return;
    if (duck.kanji.kanji === target.kanji) {
      soundEffects.play('hit');
      const pts = 100 * combo;
      setScore((s) => s + pts);
      setCombo((c) => Math.min(5, c + 1));
      const kun = duck.kanji.kunReadings[0];
      const on = duck.kanji.onReadings[0];
      const readingText = [
        kun ? `Kun: ${kun.kana} (${kun.romaji})` : '',
        on ? `On: ${on.kana} (${on.romaji})` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      setFeedback(
        `Hit 「${duck.kanji.kanji}」 (${duck.kanji.meanings[0] || ''}) ${readingText ? `— ${readingText}` : ''} (+${pts} pts)`
      );
      speakJapanese(kun?.kana.replace(/[.-]/g, '') || on?.kana || duck.kanji.kanji);
      spawnRound(pool);
    } else {
      soundEffects.play('miss');
      const nextLives = Math.max(0, lives - 1);
      setCombo(1);
      setLives(nextLives);
      if (nextLives <= 0) {
        setGameState('GAME_OVER');
        onLogStudyMinutes(3);
      }
      setFeedback(
        `Missed! 「${duck.kanji.kanji}」 means "${duck.kanji.meanings.slice(0, 2).join(', ')}"`
      );
    }
  };

  const targetPrompt = useMemo(() => {
    if (!target) return '';
    if (mode === 'meaning') {
      return target.meanings.slice(0, 2).join(' / ') || target.kanji;
    }
    const kun = target.kunReadings[0];
    const on = target.onReadings[0];
    const parts: string[] = [];
    if (kun) parts.push(`Kun: ${kun.kana} (${kun.romaji})`);
    if (on) parts.push(`On: ${on.kana} (${on.romaji})`);
    return parts.join('  ·  ') || target.meanings[0] || target.kanji;
  }, [target, mode]);

  const toggleSfx = () => {
    soundEffects.muted = !muted;
    setMuted(!muted);
  };

  // Before game starts, show ONLY the clean setup popup (no top menu bar!)
  if (gameState === 'TITLE_MENU') {
    return (
      <GameLevelModal
        standalone
        title="Kanji Duck Hunt"
        icon={<Crosshair className="w-6 h-6" />}
        levels={LEVELS}
        selectedLevel={pendingLevel}
        onSelectLevel={setPendingLevel}
        onConfirm={() => void handleConfirmLevel()}
        confirmLabel="Start Game"
        loading={loading}
        error={loadError}
      >
        <div className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wide text-center">
              Prompt Mode
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'meaning', label: 'Meaning' },
                  { id: 'reading', label: 'Kun/On + Romaji' },
                ] as const
              ).map((opt) => {
                const active = pendingMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPendingMode(opt.id)}
                    className={`py-2 px-2.5 rounded-xl border-2 text-xs font-bold transition-all active:scale-[0.97] ${
                      active
                        ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                        : 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-950 text-zinc-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={toggleSfx}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                muted
                  ? 'bg-zinc-100 border-zinc-200 text-zinc-500'
                  : 'bg-[#FFF7D6] border-[#FFD21E] text-zinc-950'
              }`}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{muted ? 'SFX Off' : 'SFX On'}</span>
            </button>
          </div>
        </div>
      </GameLevelModal>
    );
  }

  return (
    <div className={isMobile ? 'space-y-3' : 'space-y-4 pb-8'}>
      {/* Arena Canvas */}
      <div className={`relative rounded-3xl overflow-hidden border-2 border-zinc-900 bg-gradient-to-b from-sky-200 via-sky-100 to-cyan-600 ${isMobile ? 'min-h-[430px]' : 'min-h-[480px]'} select-none cursor-crosshair`}>
        {/* Top HUD */}
        <div className="relative z-20 m-3.5 bg-white/95 backdrop-blur rounded-2xl px-3.5 py-2.5 border border-zinc-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
            <span className="px-2.5 py-1 rounded-lg bg-[#FFD21E] text-zinc-900">
              Score: {score}
            </span>
            <span className="text-zinc-700">x{combo}</span>
            <span className="flex items-center gap-0.5 text-rose-600">
              {Array.from({ length: 3 }).map((_, i) => (
                <Heart
                  key={i}
                  className={`w-4 h-4 ${i < lives ? 'fill-rose-500 text-rose-500' : 'text-zinc-300'}`}
                />
              ))}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-xs font-bold tabular-nums">
            <span className="text-zinc-500">Best: {Math.max(highScore, score)}</span>
            <span
              className={`px-2.5 py-1 rounded-lg ${
                timeLeft <= 10 ? 'bg-rose-100 text-rose-700' : 'bg-zinc-100 text-zinc-800'
              }`}
            >
              {timeLeft}s
            </span>
            <button
              type="button"
              onClick={toggleSfx}
              aria-label={muted ? 'Unmute SFX' : 'Mute SFX'}
              title={muted ? 'SFX: OFF' : 'SFX: ON'}
              className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                muted
                  ? 'bg-zinc-100 border-zinc-200 text-zinc-400 hover:bg-zinc-200'
                  : 'bg-[#FFF7D6] border-[#FFD21E] text-zinc-950 hover:bg-[#FFD21E]'
              }`}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Target Prompt Banner */}
        {gameState === 'PLAYING' && target && (
          <div className="relative z-20 mx-auto max-w-lg px-4">
            <div className="bg-zinc-900 text-white rounded-2xl px-5 py-3 text-center border-2 border-[#FFD21E] shadow-lg">
              <div className="text-[11px] font-semibold text-[#FFD21E]">
                Target Kanji · JLPT {target.level}
              </div>
              <div className="text-base sm:text-lg font-bold mt-0.5">{targetPrompt}</div>
            </div>
          </div>
        )}

        {/* Active Ducks */}
        {gameState === 'PLAYING' && (
          <div className="relative w-full h-[290px] mt-2">
            {ducks.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => handleShootDuck(d)}
                style={{ left: `${d.x}%`, top: `${d.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 group focus:outline-none duck-bob"
              >
                <div className="flex flex-col items-center">
                  <div className="bg-white group-hover:bg-[#FFD21E] border-2 border-zinc-900 rounded-2xl w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center shadow-md transition-transform group-hover:scale-110">
                    <span className="jp-font text-3xl sm:text-4xl font-bold text-zinc-950">
                      {d.kanji.kanji}
                    </span>
                  </div>
                  {/* Custom crisp SVG Duck */}
                  <svg
                    viewBox="0 0 64 40"
                    className={`w-14 h-9 -mt-1.5 drop-shadow ${d.speed < 0 ? 'scale-x-[-1]' : ''}`}
                  >
                    <ellipse cx="30" cy="24" rx="20" ry="11" fill="#F59E0B" stroke="#18181B" strokeWidth="2.5" />
                    <circle cx="44" cy="14" r="9" fill="#FBBF24" stroke="#18181B" strokeWidth="2.5" />
                    <polygon points="52,13 62,16 52,19" fill="#EA580C" stroke="#18181B" strokeWidth="2" />
                    <circle cx="46" cy="12" r="2" fill="#18181B" />
                    <path d="M18 22 Q28 16 34 24" fill="none" stroke="#18181B" strokeWidth="2" />
                  </svg>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Waterline */}
        <div className="absolute bottom-0 left-0 right-0 h-14 bg-cyan-800/45 border-t border-cyan-300/40 pointer-events-none" />

        {/* Game Over Modal */}
        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 z-30 bg-zinc-950/65 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl p-6 max-w-sm w-full text-center border border-zinc-200 shadow-xl space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#FFD21E] text-zinc-900 mx-auto flex items-center justify-center">
                <Crosshair className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-zinc-900">Round Complete</h2>
                <p className="text-xs text-zinc-600 mt-1 tabular-nums">
                  Final Score: {score} pts · Best: {Math.max(highScore, score)} pts
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingLevel(level);
                    setPendingMode(mode);
                    setLoadError('');
                    setGameState('TITLE_MENU');
                  }}
                  className="px-4 py-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-bold text-xs whitespace-nowrap"
                >
                  Change Level
                </button>
                <button
                  type="button"
                  disabled={pool.length < 4}
                  onClick={() => launchWithPool(pool)}
                  className="flex-1 py-3 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Play Again</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Feedback Bar */}
      {feedback && (
        <div className="bg-white rounded-2xl px-4 py-3 border border-zinc-200 text-xs sm:text-sm font-semibold text-zinc-800">
          {feedback}
        </div>
      )}
    </div>
  );
};
