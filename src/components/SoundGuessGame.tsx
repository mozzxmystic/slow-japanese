import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Flag,
  Headphones,
  Heart,
  HelpCircle,
  Infinity as InfinityIcon,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { JlptLevel, OpenJlptVocabItem } from '../types/lms';
import { openSourceApi } from '../services/openSourceApi';
import { soundEffects, speakJapanese } from '../utils/japanese';
import { GameLevelModal, type SelectableLevel } from './GameLevelModal';

type AnswerMode = 'word' | 'meaning';
type RoundLength = 'endless' | 10 | 15;

interface SoundQuestion {
  target: OpenJlptVocabItem;
  options: OpenJlptVocabItem[];
}

interface RoundResult {
  item: OpenJlptVocabItem;
  correct: boolean;
}

interface SoundGuessGameProps {
  isActive?: boolean;
  onLogStudyMinutes: (mins: number) => void;
  layoutMode?: 'mobile' | 'desktop';
}

const LEVELS: SelectableLevel[] = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];
const BEST_SCORE_KEY = 'kiiro_sound_quiz_best_score';

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getSpeakable(item: OpenJlptVocabItem): string {
  return (item.reading || item.word).trim();
}

function getPrimaryMeaning(item: OpenJlptVocabItem): string {
  return (item.meanings?.[0] || item.word).trim();
}

function buildQuestions(
  sourcePool: OpenJlptVocabItem[],
  count: RoundLength,
  mode: AnswerMode,
  avoidReading?: string
): SoundQuestion[] {
  const usable = sourcePool.filter(
    (item) =>
      Boolean(item.word?.trim()) &&
      Boolean(getSpeakable(item)) &&
      Array.isArray(item.meanings) &&
      item.meanings.length > 0
  );

  // Deduplicate by spoken reading so the round avoids duplicate homophone prompts
  const uniqueByReading: OpenJlptVocabItem[] = [];
  const seenPromptReadings = new Set<string>();
  for (const item of shuffleArray(usable)) {
    const key = getSpeakable(item).toLowerCase();
    if (seenPromptReadings.has(key)) continue;
    seenPromptReadings.add(key);
    uniqueByReading.push(item);
  }

  // Avoid immediately repeating the previous word when refilling an endless deck
  if (avoidReading && uniqueByReading.length > 1) {
    const firstKey = getSpeakable(uniqueByReading[0]).toLowerCase();
    if (firstKey === avoidReading.toLowerCase()) {
      const swapIdx = 1 + Math.floor(Math.random() * (uniqueByReading.length - 1));
      [uniqueByReading[0], uniqueByReading[swapIdx]] = [
        uniqueByReading[swapIdx],
        uniqueByReading[0],
      ];
    }
  }

  const targetCount = count === 'endless' ? uniqueByReading.length : Math.min(count, uniqueByReading.length);
  const targets = uniqueByReading.slice(0, targetCount);

  return targets.map((target) => {
    const targetReading = getSpeakable(target).toLowerCase();
    const targetMeaning = getPrimaryMeaning(target).toLowerCase();
    const targetWord = target.word.trim().toLowerCase();

    const usedReadings = new Set<string>([targetReading]);
    const usedLabels = new Set<string>([mode === 'word' ? targetWord : targetMeaning]);
    const distractors: OpenJlptVocabItem[] = [];

    for (const candidate of shuffleArray(usable)) {
      if (distractors.length >= 3) break;
      const candReading = getSpeakable(candidate).toLowerCase();
      const candLabel = (mode === 'word' ? candidate.word : getPrimaryMeaning(candidate))
        .trim()
        .toLowerCase();
      if (usedReadings.has(candReading) || usedLabels.has(candLabel)) continue;
      usedReadings.add(candReading);
      usedLabels.add(candLabel);
      distractors.push(candidate);
    }

    return {
      target,
      options: shuffleArray([target, ...distractors]),
    };
  });
}

export const SoundGuessGame: React.FC<SoundGuessGameProps> = ({
  isActive = true,
  onLogStudyMinutes,
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const [level, setLevel] = useState<JlptLevel | 'ALL'>('N5');
  const [pendingLevel, setPendingLevel] = useState<JlptLevel | 'ALL'>('N5');
  const [showLevelModal, setShowLevelModal] = useState(true);
  const [sessionStarted, setSessionStarted] = useState(false);

  const [answerMode, setAnswerMode] = useState<AnswerMode>('word');
  const [pendingAnswerMode, setPendingAnswerMode] = useState<AnswerMode>('word');
  const [roundLength, setRoundLength] = useState<RoundLength>('endless');
  const [pendingRoundLength, setPendingRoundLength] = useState<RoundLength>('endless');
  const [muted, setMuted] = useState(false);

  const [pool, setPool] = useState<OpenJlptVocabItem[]>([]);
  const [loadedLevel, setLoadedLevel] = useState<JlptLevel | 'ALL' | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [questions, setQuestions] = useState<SoundQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [replayCount, setReplayCount] = useState(0);
  const [speakingRate, setSpeakingRate] = useState<'normal' | 'slow' | null>(null);

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [lives, setLives] = useState(3);
  const [correctCount, setCorrectCount] = useState(0);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [completed, setCompleted] = useState(false);
  const [bestScore, setBestScore] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    return Number(window.localStorage.getItem(BEST_SCORE_KEY) || 0);
  });

  const isActiveRef = useRef(isActive);
  const loggedCompletionRef = useRef(false);
  const pulseTimerRef = useRef<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);

  const clearAdvanceTimer = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    isActiveRef.current = isActive;
    if (!isActive) {
      clearAdvanceTimer();
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      setSpeakingRate(null);
    }
  }, [isActive, clearAdvanceTimer]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
      clearAdvanceTimer();
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, [clearAdvanceTimer]);

  const triggerSpeak = useCallback((item: OpenJlptVocabItem, mode: 'normal' | 'slow' = 'normal') => {
    if (!isActiveRef.current) return;
    const rate = mode === 'slow' ? 0.65 : 0.92;
    speakJapanese(getSpeakable(item), rate);
    setReplayCount((prev) => prev + 1);
    setSpeakingRate(mode);
    if (pulseTimerRef.current !== null) {
      window.clearTimeout(pulseTimerRef.current);
    }
    pulseTimerRef.current = window.setTimeout(() => {
      setSpeakingRate(null);
      pulseTimerRef.current = null;
    }, mode === 'slow' ? 1100 : 800);
  }, []);

  const startRound = useCallback(
    (sourcePool: OpenJlptVocabItem[], count: RoundLength, mode: AnswerMode, shouldSpeak = false) => {
      clearAdvanceTimer();
      loggedCompletionRef.current = false;
      const built = buildQuestions(sourcePool, count, mode);
      setQuestions(built);
      setCurrentIndex(0);
      setSelectedOptionId(null);
      setShowHint(false);
      setReplayCount(0);
      setSpeakingRate(null);
      setScore(0);
      setCombo(1);
      setLives(3);
      setCorrectCount(0);
      setResults([]);
      setCompleted(false);

      if (shouldSpeak && built[0] && isActiveRef.current) {
        triggerSpeak(built[0].target, 'normal');
      }
    },
    [triggerSpeak, clearAdvanceTimer]
  );

  const toggleSfx = () => {
    soundEffects.muted = !muted;
    setMuted(!muted);
  };

  const openSetupModal = () => {
    setPendingLevel(level);
    setPendingAnswerMode(answerMode);
    setPendingRoundLength(roundLength);
    setLoadError('');
    setShowLevelModal(true);
  };

  const handleConfirmSetup = async () => {
    const chosenLevel = pendingLevel;
    const chosenMode = pendingAnswerMode;
    const chosenLength = pendingRoundLength;
    setLoadError('');

    if (loadedLevel === chosenLevel && pool.length >= 4) {
      setLevel(chosenLevel);
      setAnswerMode(chosenMode);
      setRoundLength(chosenLength);
      setSessionStarted(true);
      setShowLevelModal(false);
      startRound(pool, chosenLength, chosenMode, true);
      return;
    }

    setLoading(true);
    try {
      const res = await openSourceApi.getVocab(chosenLevel, '', 200, 0);
      setLevel(chosenLevel);
      setAnswerMode(chosenMode);
      setRoundLength(chosenLength);
      setLoadedLevel(chosenLevel);
      setPool(res.items);
      setSessionStarted(true);
      setShowLevelModal(false);
      startRound(res.items, chosenLength, chosenMode, true);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load vocabulary');
    } finally {
      setLoading(false);
    }
  };

  // Persist best score & log study minutes cleanly outside updaters
  useEffect(() => {
    if (!completed || loggedCompletionRef.current) return;
    loggedCompletionRef.current = true;
    onLogStudyMinutes(3);
    if (score > bestScore) {
      setBestScore(score);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(BEST_SCORE_KEY, String(score));
      }
    }
  }, [completed, score, bestScore, onLogStudyMinutes]);

  const currentQuestion = questions[currentIndex] || null;
  const answered = selectedOptionId !== null;
  const isCurrentCorrect =
    answered && currentQuestion !== null && selectedOptionId === currentQuestion.target.id;

  const advanceQuestion = useCallback(() => {
    clearAdvanceTimer();
    if (lives <= 0) {
      setCompleted(true);
      return;
    }
    if (currentIndex + 1 >= questions.length) {
      if (roundLength === 'endless' && pool.length >= 4) {
        const lastReading = currentQuestion ? getSpeakable(currentQuestion.target) : undefined;
        const nextBatch = buildQuestions(pool, 'endless', answerMode, lastReading);
        if (nextBatch.length > 0) {
          setQuestions(nextBatch);
          setCurrentIndex(0);
          setSelectedOptionId(null);
          setShowHint(false);
          setReplayCount(0);
          if (isActiveRef.current) {
            triggerSpeak(nextBatch[0].target, 'normal');
          }
          return;
        }
      }
      setCompleted(true);
      return;
    }
    const nextIdx = currentIndex + 1;
    setCurrentIndex(nextIdx);
    setSelectedOptionId(null);
    setShowHint(false);
    setReplayCount(0);
    const nextQ = questions[nextIdx];
    if (nextQ && isActiveRef.current) {
      triggerSpeak(nextQ.target, 'normal');
    }
  }, [clearAdvanceTimer, lives, currentIndex, questions, roundLength, pool, currentQuestion, answerMode, triggerSpeak]);

  const handleNext = advanceQuestion;

  const handleFinishEndless = useCallback(() => {
    clearAdvanceTimer();
    setCompleted(true);
  }, [clearAdvanceTimer]);

  const handleSelectOption = useCallback(
    (option: OpenJlptVocabItem) => {
      if (!currentQuestion || answered || completed || showLevelModal) return;
      const correct = option.id === currentQuestion.target.id;
      setSelectedOptionId(option.id);
      setResults((prev) => [...prev, { item: currentQuestion.target, correct }]);

      let outOfLives = false;
      if (correct) {
        soundEffects.play('hit');
        const bonus = showHint ? 50 : 100;
        const earned = bonus * combo;
        const nextScore = score + earned;
        setScore(nextScore);
        if (nextScore > bestScore) {
          setBestScore(nextScore);
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(BEST_SCORE_KEY, String(nextScore));
          }
        }
        setCombo((prev) => Math.min(5, prev + 1));
        setCorrectCount((prev) => prev + 1);
      } else {
        soundEffects.play('miss');
        setCombo(1);
        const nextLives = Math.max(0, lives - 1);
        setLives(nextLives);
        outOfLives = nextLives <= 0;
      }

      clearAdvanceTimer();
      advanceTimerRef.current = window.setTimeout(() => {
        advanceTimerRef.current = null;
        if (outOfLives) {
          setCompleted(true);
        } else {
          advanceQuestion();
        }
      }, 1150);
    },
    [
      currentQuestion,
      answered,
      completed,
      showLevelModal,
      showHint,
      combo,
      lives,
      score,
      bestScore,
      clearAdvanceTimer,
      advanceQuestion,
    ]
  );

  // Helpful keyboard shortcuts while actively visible
  useEffect(() => {
    if (!isActive || !sessionStarted || showLevelModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || targetEl?.isContentEditable) {
        return;
      }
      if (!currentQuestion || completed) return;

      if (e.key === 'r' || e.key === 'R' || e.key === ' ') {
        e.preventDefault();
        triggerSpeak(currentQuestion.target, 'normal');
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        triggerSpeak(currentQuestion.target, 'slow');
      } else if (!answered && ['1', '2', '3', '4'].includes(e.key)) {
        const option = currentQuestion.options[Number(e.key) - 1];
        if (option) handleSelectOption(option);
      } else if (answered && e.key === 'Enter') {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, sessionStarted, showLevelModal, currentQuestion, completed, answered, triggerSpeak, handleSelectOption, handleNext]);

  const answeredCount = results.length;
  const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

  const setupControls = (
    <div className="space-y-3 pt-1">
      <div className="space-y-1.5">
        <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wide text-center">
          Answer Mode
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: 'word', label: 'Japanese Word' },
              { id: 'meaning', label: 'English Meaning' },
            ] as const
          ).map((opt) => {
            const active = pendingAnswerMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPendingAnswerMode(opt.id)}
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
          Round Length
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'endless', label: '♾️' },
              { id: 10, label: '10 Words' },
              { id: 15, label: '15 Words' },
            ] as const
          ).map((opt) => {
            const active = pendingRoundLength === opt.id;
            return (
              <button
                key={String(opt.id)}
                type="button"
                aria-label={opt.id === 'endless' ? 'Endless mode' : opt.label}
                onClick={() => setPendingRoundLength(opt.id)}
                className={`py-2 px-2 rounded-xl border-2 text-xs font-bold flex items-center justify-center transition-all active:scale-[0.97] ${
                  active
                    ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                    : 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-950 text-zinc-800'
                }`}
              >
                {opt.id === 'endless' ? (
                  <InfinityIcon className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
                ) : (
                  opt.label
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex justify-center pt-0.5">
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
  );

  // Before starting, show ONLY the full-height standalone setup popup (no top menu or scoreboard!)
  if (!sessionStarted) {
    return (
      <GameLevelModal
        standalone
        title="Sound Quiz"
        icon={<Headphones className="w-6 h-6" />}
        levels={LEVELS}
        selectedLevel={pendingLevel}
        onSelectLevel={setPendingLevel}
        onConfirm={() => void handleConfirmSetup()}
        confirmLabel="Play Sound Quiz"
        loading={loading}
        error={loadError}
      >
        {setupControls}
      </GameLevelModal>
    );
  }

  return (
    <div className={isMobile ? 'space-y-2.5' : 'space-y-3 pb-8'}>
      {/* Main Game Arena (No top scoreboard bar during play — shown only after round ends) */}
      <div className={`relative rounded-3xl overflow-hidden bg-white border border-zinc-200 ${isMobile ? 'min-h-[390px]' : 'min-h-[430px]'}`}>
        <div className="p-4 sm:p-5 space-y-4">
          {loading ? (
            <div className="py-16 text-center text-xs font-semibold text-zinc-400">
              Loading audio vocabulary...
            </div>
          ) : loadError ? (
            <div className="py-12 text-center text-xs font-semibold text-rose-600">
              {loadError}
            </div>
          ) : completed ? (
            <div className="space-y-5">
              <div className="rounded-2xl bg-[#FFF7D6] border border-[#FFD21E] p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-[#FFD21E] text-zinc-950 flex items-center justify-center shrink-0">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-base font-extrabold text-zinc-950">
                      {lives === 0 ? 'Out of Lives!' : 'Round Complete!'}
                    </div>
                    <div className="text-xs text-zinc-700 mt-0.5 tabular-nums">
                      Score: {score} pts · Best: {Math.max(bestScore, score)} pts · {correctCount}/{answeredCount} ({accuracy}%)
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openSetupModal}
                    className="px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 hover:border-zinc-950 text-zinc-900 text-xs font-bold"
                  >
                    Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => startRound(pool, roundLength, answerMode, true)}
                    className="px-4 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Play Next Round</span>
                  </button>
                </div>
              </div>

              {/* Recap List */}
              <div className="space-y-2.5">
                <div className="text-xs font-extrabold text-zinc-900">Round Listening Recap</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {results.map((r, idx) => (
                    <div
                      key={`${r.item.id}-${idx}`}
                      className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2.5 ${
                        r.correct
                          ? 'bg-[#FAF9F5] border-zinc-200'
                          : 'bg-rose-50/70 border-rose-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                            r.correct
                              ? 'bg-emerald-500 text-white'
                              : 'bg-rose-500 text-white'
                          }`}
                        >
                          {r.correct ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span className="jp-font text-base font-extrabold text-zinc-950">
                              {r.item.word}
                            </span>
                            {r.item.reading && r.item.reading !== r.item.word && (
                              <span className="jp-font text-xs text-zinc-500">
                                {r.item.reading}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-600 truncate">
                            {r.item.romaji ? `${r.item.romaji} · ` : ''}
                            {r.item.meanings.slice(0, 2).join(', ')}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => triggerSpeak(r.item, 'normal')}
                        title="Listen again"
                        className="w-8 h-8 rounded-full bg-[#FFD21E] text-zinc-950 flex items-center justify-center shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : currentQuestion ? (
            <>
              {/* Audio Prompt Stage with Temporary Maru / Batsu Feedback Popup */}
              <div className="relative rounded-3xl bg-[#FAF9F5] border border-zinc-200 p-5 sm:p-6 flex flex-col items-center text-center gap-3.5 overflow-hidden">
                {roundLength === 'endless' && answeredCount > 0 && (
                  <button
                    type="button"
                    onClick={handleFinishEndless}
                    aria-label="Finish round and view score"
                    title="Finish & view score"
                    className="absolute top-3 left-3 w-8 h-8 rounded-xl border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-950 hover:text-zinc-950 flex items-center justify-center transition-colors"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleSfx}
                  aria-label={muted ? 'Unmute SFX' : 'Mute SFX'}
                  title={muted ? 'SFX: OFF' : 'SFX: ON'}
                  className={`absolute top-3 right-3 w-8 h-8 rounded-xl border flex items-center justify-center transition-colors ${
                    muted
                      ? 'bg-zinc-100 border-zinc-200 text-zinc-400 hover:bg-zinc-200'
                      : 'bg-[#FFF7D6] border-[#FFD21E] text-zinc-950 hover:bg-[#FFD21E]'
                  }`}
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>

                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-zinc-200 text-[11px] font-bold text-zinc-700">
                  <Headphones className="w-3.5 h-3.5 text-amber-600" />
                  <span className="inline-flex items-center gap-1">
                    {roundLength === 'endless' ? (
                      <>
                        <span>{answered ? answeredCount : answeredCount + 1} ·</span>
                        <InfinityIcon className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
                        <span>· JLPT {currentQuestion.target.level}</span>
                      </>
                    ) : (
                      `${currentIndex + 1}/${questions.length} · JLPT ${currentQuestion.target.level}`
                    )}
                  </span>
                  <span className="text-zinc-300 mx-0.5">|</span>
                  <span className="flex items-center gap-0.5" aria-label={`${lives} of 3 lives remaining`}>
                    {Array.from({ length: 3 }).map((_, i) => (
                      <Heart
                        key={i}
                        className={`w-3.5 h-3.5 ${i < lives ? 'fill-rose-500 text-rose-500' : 'text-zinc-300'}`}
                      />
                    ))}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => triggerSpeak(currentQuestion.target, 'normal')}
                    className={`h-14 px-6 rounded-2xl border-2 border-zinc-950 bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 font-extrabold text-sm flex items-center gap-2 shadow-xs transition-all active:scale-[0.97] ${
                      speakingRate === 'normal' ? 'ring-4 ring-amber-200' : ''
                    }`}
                  >
                    <Volume2 className="w-5 h-5" />
                    <span>{replayCount === 0 ? 'Play Word' : 'Replay'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => triggerSpeak(currentQuestion.target, 'slow')}
                    className={`h-14 px-4 rounded-2xl border-2 border-zinc-200 hover:border-zinc-950 bg-white text-zinc-900 font-bold text-xs flex items-center gap-1.5 transition-all active:scale-[0.97] ${
                      speakingRate === 'slow' ? 'border-zinc-950 ring-4 ring-zinc-100' : ''
                    }`}
                  >
                    <Volume2 className="w-4 h-4 text-zinc-600" />
                    <span>Slow (0.65×)</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-zinc-500">
                  <span className="tabular-nums">
                    {replayCount === 0
                      ? 'Tap Play Word to listen'
                      : `Played ${replayCount} time${replayCount === 1 ? '' : 's'}`}
                  </span>
                  {!answered && (
                    <>
                      <span>·</span>
                      <button
                        type="button"
                        onClick={() => setShowHint(true)}
                        disabled={showHint}
                        className="inline-flex items-center gap-1 font-bold text-amber-700 hover:text-amber-800 disabled:opacity-60"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span>{showHint ? 'Hint shown' : 'Show Hint'}</span>
                      </button>
                    </>
                  )}
                </div>

                {showHint && !answered && (
                  <div className="rounded-xl bg-[#FFF7D6] border border-[#FFD21E] px-3.5 py-1.5 text-xs font-semibold text-zinc-900">
                    {answerMode === 'word'
                      ? `Meaning hint: ${currentQuestion.target.meanings.slice(0, 2).join(', ')} (${getSpeakable(currentQuestion.target).length} kana)`
                      : `Reading length: ${getSpeakable(currentQuestion.target).length} kana · starts with 「${getSpeakable(currentQuestion.target)[0]}」`}
                  </div>
                )}

                {/* Temporary Correct (Maru 〇) / Incorrect (Batsu ✕) Overlay */}
                {answered && (
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label={isCurrentCorrect ? 'Correct, tap to continue' : 'Incorrect, tap to continue'}
                    className={`absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 backdrop-blur-[2px] transition-opacity ${
                      isCurrentCorrect ? 'bg-emerald-50/92' : 'bg-rose-50/92'
                    }`}
                  >
                    {isCurrentCorrect ? (
                      <>
                        <span
                          className="w-16 h-16 rounded-full border-[6px] border-emerald-500 bg-transparent"
                          aria-hidden="true"
                        />
                        <span className="text-base font-extrabold text-emerald-700">
                          Correct
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="w-16 h-16 rounded-full bg-white border-2 border-rose-200 flex items-center justify-center shadow-sm">
                          <X className="w-10 h-10 text-rose-500 stroke-[3]" />
                        </span>
                        <span className="text-base font-extrabold text-rose-600">
                          Incorrect
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* 2×2 Square Multiple-Choice Options */}
              <div className="grid grid-cols-2 gap-3">
                {currentQuestion.options.map((option, idx) => {
                  const isTarget = option.id === currentQuestion.target.id;
                  const isPicked = selectedOptionId === option.id;

                  let stateClass =
                    'bg-white border-zinc-200 hover:border-zinc-950 text-zinc-950 active:scale-[0.97]';
                  if (answered) {
                    if (isTarget) {
                      stateClass = 'bg-emerald-50 border-emerald-500 text-emerald-950';
                    } else if (isPicked) {
                      stateClass = 'bg-rose-50 border-rose-500 text-rose-950';
                    } else {
                      stateClass = 'bg-zinc-50 border-zinc-200 text-zinc-400';
                    }
                  }

                  return (
                    <button
                      key={option.id}
                      type="button"
                      disabled={answered}
                      onClick={() => handleSelectOption(option)}
                      className={`relative rounded-2xl border-2 p-3 min-h-[124px] flex flex-col items-center justify-center text-center transition-all ${stateClass}`}
                    >
                      <span
                        className={`absolute top-2.5 left-2.5 w-6 h-6 rounded-lg text-[10px] font-extrabold flex items-center justify-center shrink-0 tabular-nums ${
                          answered && isTarget
                            ? 'bg-emerald-500 text-white'
                            : answered && isPicked
                            ? 'bg-rose-500 text-white'
                            : 'bg-zinc-100 text-zinc-600'
                        }`}
                      >
                        {answered && isTarget ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : answered && isPicked ? (
                          <X className="w-3.5 h-3.5" />
                        ) : (
                          idx + 1
                        )}
                      </span>

                      <div className="w-full px-1 mt-2">
                        {answerMode === 'word' ? (
                          <>
                            <div className="jp-font text-2xl sm:text-3xl font-extrabold leading-tight line-clamp-2">
                              {option.word}
                            </div>
                            {answered && (
                              <div className="text-[10px] font-semibold mt-1 truncate opacity-85">
                                {option.reading && option.reading !== option.word
                                  ? `${option.reading} · `
                                  : ''}
                                {getPrimaryMeaning(option)}
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            <div className="text-sm font-extrabold leading-snug line-clamp-3">
                              {option.meanings.slice(0, 2).join(', ')}
                            </div>
                            {answered && (
                              <div className="jp-font text-[11px] font-semibold mt-1 truncate opacity-85">
                                {option.word}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Subtle Desktop Keyboard Hint */}
              {!isMobile && (
                <div className="text-[11px] text-zinc-400 text-center">
                  Shortcuts: <span className="font-semibold text-zinc-600">Space / R</span> replay ·{' '}
                  <span className="font-semibold text-zinc-600">S</span> slow ·{' '}
                  <span className="font-semibold text-zinc-600">1–4</span> answer ·{' '}
                  <span className="font-semibold text-zinc-600">Enter</span> next
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Setup Popup when reopening mid-session */}
        {showLevelModal && (
          <GameLevelModal
            title="Sound Quiz"
            icon={<Headphones className="w-6 h-6" />}
            levels={LEVELS}
            selectedLevel={pendingLevel}
            onSelectLevel={setPendingLevel}
            onConfirm={() => void handleConfirmSetup()}
            onCancel={() => setShowLevelModal(false)}
            confirmLabel="Start Round"
            loading={loading}
            error={loadError}
          >
            {setupControls}
          </GameLevelModal>
        )}
      </div>
    </div>
  );
};
