import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Grid2x2, Sparkles, Volume2, VolumeX } from 'lucide-react';
import type { JlptLevel, KanjiEntry } from '../types/lms';
import { openSourceApi } from '../services/openSourceApi';
import { soundEffects, speakJapanese } from '../utils/japanese';
import { GameLevelModal, type SelectableLevel } from './GameLevelModal';

type PairMode = 'meaning' | 'reading';
type BoardPairs = 4 | 6 | 8;

interface TileItem {
  tileId: string;
  pairId: string;
  kind: 'kanji' | 'clue';
  label: string;
  subLabel?: string;
  kanji: KanjiEntry;
}

interface KanjiTileMatchProps {
  masteredKanji: string[];
  onLogStudyMinutes: (mins: number) => void;
  layoutMode?: 'mobile' | 'desktop';
}

const LEVELS: SelectableLevel[] = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];
const PAIR_OPTIONS: BoardPairs[] = [4, 6, 8];
const BEST_SCORE_KEY = 'kiiro_kanji_tiles_best_score';
const READ_ALOUD_KEY = 'kiiro_kanji_tiles_read_aloud';

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function getClueText(entry: KanjiEntry, mode: PairMode): { label: string; subLabel?: string } {
  if (mode === 'meaning') {
    const main = entry.meanings[0] || entry.kanji;
    const extra = entry.meanings[1];
    return {
      label: main,
      subLabel: extra && extra.length <= 16 ? extra : undefined,
    };
  }
  const kun = entry.kunReadings[0];
  const on = entry.onReadings[0];
  if (kun) {
    return { label: kun.kana, subLabel: kun.romaji };
  }
  if (on) {
    return { label: on.kana, subLabel: on.romaji };
  }
  return { label: entry.meanings[0] || entry.kanji };
}

function getSpeakText(entry: KanjiEntry): string {
  const kun = entry.kunReadings[0]?.kana.replace(/[.\-]/g, '');
  const on = entry.onReadings[0]?.kana;
  return kun || on || entry.kanji;
}

export const KanjiTileMatch: React.FC<KanjiTileMatchProps> = ({
  masteredKanji,
  onLogStudyMinutes,
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const [level, setLevel] = useState<JlptLevel | 'ALL'>('N5');
  const [pendingLevel, setPendingLevel] = useState<JlptLevel | 'ALL'>('N5');
  const [pairMode, setPairMode] = useState<PairMode>('meaning');
  const [pendingPairMode, setPendingPairMode] = useState<PairMode>('meaning');
  const [pairCount, setPairCount] = useState<BoardPairs>(6);
  const [pendingPairCount, setPendingPairCount] = useState<BoardPairs>(6);
  const [showLevelModal, setShowLevelModal] = useState(true);
  const [sessionStarted, setSessionStarted] = useState(false);

  const [muted, setMuted] = useState(false);
  const [readAloud, setReadAloud] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.localStorage.getItem(READ_ALOUD_KEY) !== 'false';
  });

  const [pool, setPool] = useState<KanjiEntry[]>([]);
  const [loadedLevel, setLoadedLevel] = useState<JlptLevel | 'ALL' | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [roundEntries, setRoundEntries] = useState<KanjiEntry[]>([]);
  const [tiles, setTiles] = useState<TileItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [mismatchIds, setMismatchIds] = useState<string[]>([]);
  const [busyMismatch, setBusyMismatch] = useState(false);

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [mistakes, setMistakes] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [bestScore, setBestScore] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    return Number(window.localStorage.getItem(BEST_SCORE_KEY) || 0);
  });
  const [feedback, setFeedback] = useState<string>('');

  const mismatchTimerRef = useRef<number | null>(null);
  const loggedCompletionRef = useRef(false);

  const clearMismatchTimer = () => {
    if (mismatchTimerRef.current !== null) {
      window.clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearMismatchTimer();
  }, []);

  const toggleReadAloud = () => {
    setReadAloud((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(READ_ALOUD_KEY, String(next));
      }
      if (!next && typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      return next;
    });
  };

  const toggleSfx = () => {
    soundEffects.muted = !muted;
    setMuted(!muted);
  };

  const openSetupModal = () => {
    setPendingLevel(level);
    setPendingPairMode(pairMode);
    setPendingPairCount(pairCount);
    setLoadError('');
    setShowLevelModal(true);
  };

  const buildBoard = useCallback(
    (sourcePool: KanjiEntry[], count: BoardPairs, mode: PairMode) => {
      clearMismatchTimer();
      loggedCompletionRef.current = false;

      const usable = sourcePool.filter((k) =>
        mode === 'meaning'
          ? Array.isArray(k.meanings) && k.meanings.length > 0
          : k.kunReadings.length > 0 || k.onReadings.length > 0
      );
      const shuffled = shuffleArray(usable);
      const picked: KanjiEntry[] = [];
      const seenLabels = new Set<string>();

      for (const item of shuffled) {
        if (picked.length >= count) break;
        const clue = getClueText(item, mode).label.trim().toLowerCase();
        if (seenLabels.has(clue)) continue;
        seenLabels.add(clue);
        picked.push(item);
      }

      const generated: TileItem[] = [];
      picked.forEach((entry, idx) => {
        const pairId = `${entry.kanji}-${idx}`;
        const clue = getClueText(entry, mode);
        generated.push({
          tileId: `${pairId}-kanji`,
          pairId,
          kind: 'kanji',
          label: entry.kanji,
          kanji: entry,
        });
        generated.push({
          tileId: `${pairId}-clue`,
          pairId,
          kind: 'clue',
          label: clue.label,
          subLabel: clue.subLabel,
          kanji: entry,
        });
      });

      setRoundEntries(picked);
      setTiles(shuffleArray(generated));
      setSelectedId(null);
      setMatchedPairIds([]);
      setMismatchIds([]);
      setBusyMismatch(false);
      setScore(0);
      setCombo(1);
      setMistakes(0);
      setElapsedSec(0);
      setCompleted(false);
      setFeedback(
        mode === 'meaning'
          ? 'Tap a kanji tile and pair it with its matching meaning.'
          : 'Tap a kanji tile and pair it with its matching reading.'
      );
    },
    []
  );

  const handleConfirmSetup = async () => {
    const chosenLevel = pendingLevel;
    const chosenMode = pendingPairMode;
    const chosenCount = pendingPairCount;
    setLoadError('');

    if (loadedLevel === chosenLevel && pool.length >= 4) {
      setLevel(chosenLevel);
      setPairMode(chosenMode);
      setPairCount(chosenCount);
      setSessionStarted(true);
      setShowLevelModal(false);
      buildBoard(pool, chosenCount, chosenMode);
      return;
    }

    setLoading(true);
    try {
      const res = await openSourceApi.getKanjiList(chosenLevel, 250);
      setLevel(chosenLevel);
      setPairMode(chosenMode);
      setPairCount(chosenCount);
      setLoadedLevel(chosenLevel);
      setPool(res.items);
      setSessionStarted(true);
      setShowLevelModal(false);
      buildBoard(res.items, chosenCount, chosenMode);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load OpenJLPT Kanji pool');
    } finally {
      setLoading(false);
    }
  };

  // Round timer (only ticks once actively playing)
  useEffect(() => {
    if (!sessionStarted || showLevelModal || loading || completed || tiles.length === 0) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sessionStarted, showLevelModal, loading, completed, tiles.length]);

  // Detect board completion cleanly outside updaters
  useEffect(() => {
    if (
      sessionStarted &&
      roundEntries.length > 0 &&
      matchedPairIds.length === roundEntries.length &&
      !loggedCompletionRef.current
    ) {
      loggedCompletionRef.current = true;
      setCompleted(true);
      onLogStudyMinutes(3);
      if (score > bestScore) {
        setBestScore(score);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(BEST_SCORE_KEY, String(score));
        }
      }
      setFeedback(`Board cleared in ${formatTimer(elapsedSec)} with ${mistakes} mistake${mistakes === 1 ? '' : 's'}!`);
    }
  }, [sessionStarted, matchedPairIds.length, roundEntries.length, score, bestScore, elapsedSec, mistakes, onLogStudyMinutes]);

  const matchedSet = useMemo(() => new Set(matchedPairIds), [matchedPairIds]);
  const mismatchSet = useMemo(() => new Set(mismatchIds), [mismatchIds]);

  const handleTileClick = (tile: TileItem) => {
    if (completed || busyMismatch || showLevelModal || matchedSet.has(tile.pairId)) return;

    if (selectedId === tile.tileId) {
      setSelectedId(null);
      return;
    }

    if (!selectedId) {
      setSelectedId(tile.tileId);
      if (tile.kind === 'kanji' && readAloud) {
        speakJapanese(getSpeakText(tile.kanji));
      }
      return;
    }

    const first = tiles.find((t) => t.tileId === selectedId);
    if (!first) {
      setSelectedId(tile.tileId);
      return;
    }

    if (first.kind === tile.kind) {
      setSelectedId(tile.tileId);
      if (tile.kind === 'kanji' && readAloud) {
        speakJapanese(getSpeakText(tile.kanji));
      }
      return;
    }

    if (first.pairId === tile.pairId) {
      soundEffects.play('hit');
      const earned = 100 * combo;
      setMatchedPairIds((prev) => [...prev, tile.pairId]);
      setSelectedId(null);
      setScore((prev) => prev + earned);
      setCombo((prev) => Math.min(5, prev + 1));

      const k = tile.kanji;
      const readingText = [
        k.kunReadings[0] ? `Kun: ${k.kunReadings[0].kana} (${k.kunReadings[0].romaji})` : '',
        k.onReadings[0] ? `On: ${k.onReadings[0].kana} (${k.onReadings[0].romaji})` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      setFeedback(
        `Match! 「${k.kanji}」 = ${k.meanings.slice(0, 2).join(', ')}${readingText ? ` — ${readingText}` : ''} (+${earned} pts)`
      );
      if (readAloud) {
        speakJapanese(getSpeakText(k));
      }
    } else {
      soundEffects.play('miss');
      setMistakes((prev) => prev + 1);
      setCombo(1);
      setMismatchIds([first.tileId, tile.tileId]);
      setBusyMismatch(true);
      setFeedback('Not a pair — try matching the kanji with its exact meaning or reading.');
      clearMismatchTimer();
      mismatchTimerRef.current = window.setTimeout(() => {
        setMismatchIds([]);
        setSelectedId(null);
        setBusyMismatch(false);
        mismatchTimerRef.current = null;
      }, 480);
    }
  };

  const gridColsClass = isMobile
    ? pairCount === 4
      ? 'grid-cols-2'
      : 'grid-cols-3'
    : pairCount === 8
    ? 'grid-cols-4'
    : 'grid-cols-3 sm:grid-cols-4';

  const setupControls = (
    <div className="space-y-3 pt-1">
      <div className="space-y-1.5">
        <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wide text-center">
          Match Mode
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: 'meaning', label: 'Kanji ↔ Meaning' },
              { id: 'reading', label: 'Kanji ↔ Reading' },
            ] as const
          ).map((opt) => {
            const active = pendingPairMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPendingPairMode(opt.id)}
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

      <div className="space-y-1.5">
        <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wide text-center">
          Board Size
        </div>
        <div className="grid grid-cols-3 gap-2">
          {PAIR_OPTIONS.map((count) => {
            const active = pendingPairCount === count;
            return (
              <button
                key={count}
                type="button"
                onClick={() => setPendingPairCount(count)}
                className={`py-2 px-2 rounded-xl border-2 text-xs font-bold transition-all active:scale-[0.97] ${
                  active
                    ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                    : 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-950 text-zinc-800'
                }`}
              >
                {count} Pairs
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={toggleSfx}
          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
            muted
              ? 'bg-zinc-100 border-zinc-200 text-zinc-500'
              : 'bg-[#FAF9F5] border-zinc-200 text-zinc-800 hover:border-zinc-950'
          }`}
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          <span>{muted ? 'SFX Off' : 'SFX On'}</span>
        </button>

        <button
          type="button"
          onClick={toggleReadAloud}
          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
            readAloud
              ? 'bg-[#FFF7D6] border-[#FFD21E] text-zinc-950'
              : 'bg-zinc-100 border-zinc-200 text-zinc-500'
          }`}
        >
          {readAloud ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span>{readAloud ? 'Voice On' : 'Voice Off'}</span>
        </button>
      </div>
    </div>
  );

  // Before the game starts, show ONLY the blank arena with the full setup popup (no top card, no scoreboard!)
  if (!sessionStarted) {
    return (
      <GameLevelModal
        standalone
        title="Kanji Tile Match"
        icon={<Grid2x2 className="w-6 h-6" />}
        levels={LEVELS}
        selectedLevel={pendingLevel}
        onSelectLevel={setPendingLevel}
        onConfirm={() => void handleConfirmSetup()}
        confirmLabel="Play Tiles"
        loading={loading}
        error={loadError}
      >
        {setupControls}
      </GameLevelModal>
    );
  }

  return (
    <div className={isMobile ? 'space-y-2.5' : 'space-y-3 pb-8'}>
      {/* Thin Single-Row Scoreboard */}
      <div className="bg-white rounded-2xl px-3 py-2 border border-zinc-200 flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
          <span className="px-2 py-0.5 rounded-md bg-[#FFD21E] text-zinc-950">
            {score}
          </span>
          <span className="text-zinc-600">x{combo}</span>
          <span className="text-emerald-700">
            {matchedPairIds.length}/{roundEntries.length}
          </span>
          <span className="text-rose-600">{mistakes}✕</span>
          <span className="text-zinc-400">Best {Math.max(bestScore, score)}</span>
          <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-800">
            {formatTimer(elapsedSec)}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleReadAloud}
          aria-label={readAloud ? 'Mute narrator voice' : 'Unmute narrator voice'}
          title={readAloud ? 'Narrator voice: ON' : 'Narrator voice: OFF'}
          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
            readAloud
              ? 'bg-[#FFF7D6] border-[#FFD21E] text-zinc-950 hover:bg-[#FFD21E]'
              : 'bg-zinc-100 border-zinc-200 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700'
          }`}
        >
          {readAloud ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
      </div>

      {/* Tile Board Arena */}
      <div className={`relative rounded-3xl overflow-hidden bg-white border border-zinc-200 ${isMobile ? 'min-h-[370px]' : 'min-h-[400px]'}`}>
        <div className="p-4 sm:p-5 space-y-4">
          {loading ? (
            <div className="py-16 text-center text-xs font-semibold text-zinc-400">
              Loading OpenJLPT Kanji tiles...
            </div>
          ) : loadError ? (
            <div className="py-12 text-center text-xs font-semibold text-rose-600">
              {loadError}
            </div>
          ) : (
            <div className={`grid ${gridColsClass} gap-3`}>
              {tiles.map((tile) => {
                const isMatched = matchedSet.has(tile.pairId);
                const isSelected = selectedId === tile.tileId;
                const isMismatch = mismatchSet.has(tile.tileId);
                const isMastered = tile.kind === 'kanji' && masteredKanji.includes(tile.kanji.kanji);

                return (
                  <button
                    key={tile.tileId}
                    type="button"
                    disabled={isMatched}
                    onClick={() => handleTileClick(tile)}
                    className={`relative rounded-2xl border-2 p-3 flex flex-col items-center justify-center text-center transition-all select-none ${
                      isMobile ? 'min-h-[96px]' : 'min-h-[112px]'
                    } ${
                      isMatched
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900 opacity-75 cursor-default'
                        : isMismatch
                        ? 'bg-rose-50 border-rose-500 text-rose-900 scale-[0.98]'
                        : isSelected
                        ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950 shadow-sm -translate-y-0.5'
                        : tile.kind === 'kanji'
                        ? 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-950 text-zinc-950 active:scale-[0.98]'
                        : 'bg-white border-zinc-200 hover:border-zinc-950 text-zinc-900 active:scale-[0.98]'
                    }`}
                  >
                    <span
                      className={`absolute top-2 left-2.5 text-[9px] font-extrabold uppercase tracking-wide ${
                        isMatched
                          ? 'text-emerald-700'
                          : isSelected
                          ? 'text-zinc-900'
                          : tile.kind === 'kanji'
                          ? 'text-amber-700'
                          : 'text-zinc-400'
                      }`}
                    >
                      {tile.kind === 'kanji' ? 'Kanji' : pairMode === 'meaning' ? 'Meaning' : 'Reading'}
                    </span>

                    {isMatched ? (
                      <span className="absolute top-1.5 right-2 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    ) : isMastered ? (
                      <span
                        title="Mastered"
                        className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-emerald-500"
                      />
                    ) : null}

                    {tile.kind === 'kanji' ? (
                      <span
                        className={`jp-font font-extrabold leading-none mt-2 ${
                          isMobile ? 'text-3xl' : 'text-4xl'
                        }`}
                      >
                        {tile.label}
                      </span>
                    ) : (
                      <div className="mt-2 px-1 max-w-full">
                        <div
                          className={`font-bold leading-snug line-clamp-2 ${
                            pairMode === 'reading' ? 'jp-font text-base sm:text-lg' : 'text-xs sm:text-sm'
                          }`}
                        >
                          {tile.label}
                        </div>
                        {tile.subLabel && (
                          <div className="text-[10px] font-semibold text-zinc-500 mt-0.5 truncate">
                            {tile.subLabel}
                          </div>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Round Complete Card */}
          {completed && (
            <div className="rounded-2xl bg-[#FFF7D6] border border-[#FFD21E] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FFD21E] text-zinc-950 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-zinc-950">
                    All {roundEntries.length} Pairs Matched!
                  </div>
                  <div className="text-xs text-zinc-700 tabular-nums">
                    Score: {score} pts · Time: {formatTimer(elapsedSec)} · Mistakes: {mistakes}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openSetupModal}
                  className="px-3.5 py-2 rounded-xl bg-white border border-zinc-200 hover:border-zinc-950 text-zinc-900 text-xs font-bold"
                >
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => buildBoard(pool, pairCount, pairMode)}
                  className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Grid2x2 className="w-3.5 h-3.5" />
                  <span>Play Next Board</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Setup Popup when reopening mid-session */}
        {showLevelModal && (
          <GameLevelModal
            title="Kanji Tile Match"
            icon={<Grid2x2 className="w-6 h-6" />}
            levels={LEVELS}
            selectedLevel={pendingLevel}
            onSelectLevel={setPendingLevel}
            onConfirm={() => void handleConfirmSetup()}
            onCancel={() => setShowLevelModal(false)}
            confirmLabel="Start Board"
            loading={loading}
            error={loadError}
          >
            {setupControls}
          </GameLevelModal>
        )}
      </div>

      {/* Feedback Bar */}
      {feedback && (
        <div className="bg-white rounded-2xl px-4 py-3 border border-zinc-200 text-xs sm:text-sm font-semibold text-zinc-800">
          {feedback}
        </div>
      )}

      {/* Matched Summary Pills after clearing */}
      {completed && roundEntries.length > 0 && (
        <div className="bg-white rounded-3xl p-4 border border-zinc-200 space-y-2.5">
          <div className="text-xs font-extrabold text-zinc-900">Round Kanji Recap</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {roundEntries.map((k) => (
              <div
                key={k.kanji}
                className="rounded-2xl bg-[#FAF9F5] border border-zinc-200 px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="jp-font text-2xl font-extrabold text-zinc-950 shrink-0">
                    {k.kanji}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-zinc-900 truncate">
                      {k.meanings.slice(0, 2).join(', ')}
                    </div>
                    <div className="text-[11px] text-zinc-500 truncate jp-font">
                      {[k.kunReadings[0]?.kana, k.onReadings[0]?.kana].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => speakJapanese(getSpeakText(k))}
                  title="Hear pronunciation"
                  className="w-8 h-8 rounded-full bg-[#FFD21E] text-zinc-950 flex items-center justify-center shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
