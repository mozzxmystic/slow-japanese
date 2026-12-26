import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  Gamepad2,
  Mic,
  PenTool,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { KanaLessonMeta } from '../data/kanaCourse';
import { ALL_KANA_LESSONS } from '../data/kanaCourse';
import { soundEffects, speakJapanese } from '../utils/japanese';
import { LetterTracing } from './LetterTracing';
import { SpeakingPracticeCard, type SpeakingPromptItem } from './SpeakingPracticeCard';
import { FlashBeeMascot } from './FlashBeeMascot';
import { KanaSnakeGame } from './KanaSnakeGame';

type KanaStep = 'learn' | 'trace' | 'speak' | 'quiz' | 'snake';

interface QuizQuestion {
  id: string;
  mode: 'kana-to-romaji' | 'romaji-to-kana';
  prompt: string;
  correct: string;
  speakText: string;
  options: string[];
}

interface PairTile {
  id: string;
  kanaKey: string;
  text: string;
  kind: 'kana' | 'romaji';
}

function deterministicShuffle<T>(arr: T[], seedStr: string): T[] {
  const out = [...arr];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function buildLessonQuiz(meta: KanaLessonMeta): QuizQuestion[] {
  const pool = meta.chars.filter((c) => c.kana && c.romaji);
  const allSameScript = ALL_KANA_LESSONS.filter((l) => l.script === meta.script).flatMap(
    (l) => l.chars
  );
  const distractPool = allSameScript.length >= 6 ? allSameScript : pool;

  const picked = pool.slice(0, Math.min(4, pool.length));
  return picked.map((target, idx) => {
    const mode: QuizQuestion['mode'] = idx % 2 === 0 ? 'kana-to-romaji' : 'romaji-to-kana';
    const targetVal = mode === 'kana-to-romaji' ? target.romaji : target.kana;
    const wrongCandidates = deterministicShuffle(
      Array.from(
        new Set(
          distractPool
            .map((c) => (mode === 'kana-to-romaji' ? c.romaji : c.kana))
            .filter((v) => v && v !== targetVal)
        )
      ),
      `${meta.lessonId}-${idx}-wrong`
    ).slice(0, 3);

    const options = deterministicShuffle(
      [targetVal, ...wrongCandidates],
      `${meta.lessonId}-${idx}-opts`
    );

    return {
      id: `${meta.lessonId}-q-${idx}`,
      mode,
      prompt: mode === 'kana-to-romaji' ? target.kana : target.romaji,
      correct: targetVal,
      speakText: target.kana,
      options,
    };
  });
}

function buildPairTiles(meta: KanaLessonMeta): PairTile[] {
  const unique = Array.from(new Map(meta.chars.map((c) => [c.kana, c])).values()).slice(0, 4);
  const tiles: PairTile[] = [];
  for (const c of unique) {
    tiles.push({ id: `k-${c.kana}`, kanaKey: c.kana, text: c.kana, kind: 'kana' });
    tiles.push({ id: `r-${c.kana}`, kanaKey: c.kana, text: c.romaji, kind: 'romaji' });
  }
  return deterministicShuffle(tiles, `${meta.lessonId}-pairs`);
}

interface KanaLessonPlayerProps {
  meta: KanaLessonMeta;
  isCompleted: boolean;
  hasNextLesson: boolean;
  layoutMode?: 'mobile' | 'desktop';
  onCompleteAndNext: () => void;
}

export const KanaLessonPlayer: React.FC<KanaLessonPlayerProps> = ({
  meta,
  isCompleted,
  hasNextLesson,
  layoutMode = 'desktop',
  onCompleteAndNext,
}) => {
  const isMobile = layoutMode === 'mobile';

  const [step, setStep] = useState<KanaStep>('learn');
  const [selectedTraceChar, setSelectedTraceChar] = useState<string>(
    meta.traceChars[0] || meta.chars[0]?.kana || 'あ'
  );
  const [activeCardKana, setActiveCardKana] = useState<string | null>(null);
  const [snakeWon, setSnakeWon] = useState(false);

  // Quiz state (Duolingo-style multiple choice + Tap the Pairs finale!)
  const questions = useMemo(() => buildLessonQuiz(meta), [meta]);
  const pairTiles = useMemo(() => buildPairTiles(meta), [meta]);
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [checkedOption, setCheckedOption] = useState<boolean>(false);
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [quizStage, setQuizStage] = useState<'choice' | 'pairs' | 'done'>('choice');

  // Tap-the-Pairs state
  const [pickedTileId, setPickedTileId] = useState<string | null>(null);
  const [matchedKeys, setMatchedKeys] = useState<string[]>([]);
  const [wrongPairIds, setWrongPairIds] = useState<string[]>([]);

  useEffect(() => {
    setStep('learn');
    setSelectedTraceChar(meta.traceChars[0] || meta.chars[0]?.kana || 'あ');
    setActiveCardKana(null);
    setSnakeWon(false);
    setQuizIndex(0);
    setSelectedOption(null);
    setCheckedOption(false);
    setQuizCorrect(0);
    setQuizStage('choice');
    setPickedTileId(null);
    setMatchedKeys([]);
    setWrongPairIds([]);
  }, [meta.lessonId]);

  const speakingItems: SpeakingPromptItem[] = useMemo(() => {
    const withExamples = meta.chars
      .filter((c) => c.example?.jp)
      .map((c, idx) => ({
        id: `${meta.lessonId}-spk-${idx}`,
        ja: c.example!.jp,
        en: `${c.example!.romaji} — ${c.example!.meaning}`,
        label: `${c.kana} (${c.romaji})`,
      }));
    if (withExamples.length > 0) return withExamples;
    return meta.chars.slice(0, 6).map((c, idx) => ({
      id: `${meta.lessonId}-syl-${idx}`,
      ja: c.kana,
      en: c.romaji,
      label: `Syllable ${idx + 1}`,
    }));
  }, [meta]);

  const allSameScriptDistractors = useMemo(
    () =>
      ALL_KANA_LESSONS.filter((l) => l.script === meta.script).flatMap((l) => l.chars),
    [meta.script]
  );

  const currentQ = questions[quizIndex];
  const quizPct = questions.length > 0 ? Math.round((quizCorrect / questions.length) * 100) : 100;
  const totalPairsCount = pairTiles.length / 2;

  const handleCheckChoice = () => {
    if (!currentQ || selectedOption === null || checkedOption) return;
    setCheckedOption(true);
    const ok = selectedOption === currentQ.correct;
    if (ok) {
      setQuizCorrect((c) => c + 1);
      soundEffects.play('hit');
    } else {
      soundEffects.play('miss');
    }
    speakJapanese(currentQ.speakText);
  };

  const handleContinueChoice = () => {
    if (quizIndex + 1 >= questions.length) {
      setQuizStage('pairs');
    } else {
      setQuizIndex((i) => i + 1);
      setSelectedOption(null);
      setCheckedOption(false);
    }
  };

  const handleTapPair = (tile: PairTile) => {
    if (matchedKeys.includes(tile.kanaKey)) return;
    if (tile.kind === 'kana') speakJapanese(tile.text);

    if (!pickedTileId) {
      setPickedTileId(tile.id);
      return;
    }
    if (pickedTileId === tile.id) {
      setPickedTileId(null);
      return;
    }
    const first = pairTiles.find((t) => t.id === pickedTileId);
    if (!first) {
      setPickedTileId(tile.id);
      return;
    }
    if (first.kind === tile.kind) {
      setPickedTileId(tile.id);
      return;
    }

    if (first.kanaKey === tile.kanaKey) {
      soundEffects.play('hit');
      const nextMatched = [...matchedKeys, tile.kanaKey];
      setMatchedKeys(nextMatched);
      setPickedTileId(null);
      if (nextMatched.length >= totalPairsCount) {
        window.setTimeout(() => setQuizStage('done'), 420);
      }
    } else {
      soundEffects.play('miss');
      setWrongPairIds([first.id, tile.id]);
      setPickedTileId(null);
      window.setTimeout(() => setWrongPairIds([]), 450);
    }
  };

  const handleResetQuiz = () => {
    setQuizIndex(0);
    setSelectedOption(null);
    setCheckedOption(false);
    setQuizCorrect(0);
    setQuizStage('choice');
    setPickedTileId(null);
    setMatchedKeys([]);
    setWrongPairIds([]);
  };

  const handlePlayAll = async () => {
    for (const c of meta.chars) {
      setActiveCardKana(c.kana);
      speakJapanese(c.kana);
      await new Promise((r) => window.setTimeout(r, 700));
    }
    setActiveCardKana(null);
  };

  const steps: { id: KanaStep; label: string; icon: React.ReactNode }[] = [
    { id: 'learn', label: 'Learn', icon: <Eye className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'trace', label: 'Trace', icon: <PenTool className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'speak', label: 'Speak', icon: <Mic className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'quiz', label: 'Quiz', icon: <Sparkles className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'snake', label: 'Snake', icon: <Gamepad2 className="w-3.5 h-3.5 shrink-0" /> },
  ];

  // Progress bar fill for Duolingo-style header feedback
  const stepOrder: KanaStep[] = ['learn', 'trace', 'speak', 'quiz', 'snake'];
  const progressPct = Math.round(((stepOrder.indexOf(step) + 1) / stepOrder.length) * 100);

  return (
    <div className="space-y-4">
      {/* Friendly Bachi Header & Progress Bar */}
      <div className="rounded-3xl bg-[#FFFDF2] border-2 border-zinc-950 p-3.5 space-y-3 shadow-[0_4px_0_#E5E7EB]">
        <div className="flex items-center gap-3">
          <FlashBeeMascot
            mood={step === 'snake' || snakeWon ? 'cheer' : step === 'quiz' ? 'think' : 'happy'}
            size="sm"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded-lg bg-[#FFD21E] border border-zinc-950 text-zinc-950 text-[10px] font-extrabold uppercase tracking-wide">
                {meta.script === 'hiragana' ? 'Hiragana' : 'Katakana'}
              </span>
              {step === 'learn' && (
                <button
                  type="button"
                  onClick={() => void handlePlayAll()}
                  className="px-2.5 py-1 rounded-xl bg-white hover:bg-zinc-100 border border-zinc-300 text-[11px] font-bold text-zinc-900 inline-flex items-center gap-1 shrink-0"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>Play All</span>
                </button>
              )}
            </div>
            <p className="text-xs font-semibold text-zinc-700 leading-snug">
              {meta.subtitle}
            </p>
          </div>
        </div>

        {/* Duolingo-style chunky rounded progress track */}
        <div className="h-2.5 rounded-full bg-zinc-200/80 overflow-hidden border border-black/5">
          <div
            className="h-full rounded-full bg-[#FFD21E] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Clean non-truncating step pills */}
        <div className="grid grid-cols-5 gap-1">
          {steps.map((s) => {
            const active = step === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`min-h-[42px] px-1 py-1.5 rounded-2xl text-[10px] font-extrabold flex flex-col items-center justify-center gap-0.5 transition-all border-2 ${
                  active
                    ? 'bg-zinc-950 border-zinc-950 text-[#FFD21E] shadow-xs'
                    : 'bg-white border-zinc-200 text-zinc-600 hover:border-zinc-400'
                }`}
              >
                {s.icon}
                <span className="leading-none">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 1: LEARN (Tactile Duolingo-style non-squishing cards!) */}
      {step === 'learn' && (
        <div className="space-y-3.5">
          <div
            className={
              isMobile
                ? 'grid grid-cols-2 gap-2.5'
                : 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3'
            }
          >
            {meta.chars.map((c) => {
              const isHighlighted = activeCardKana === c.kana;
              return (
                <button
                  key={c.kana}
                  type="button"
                  onClick={() => {
                    setActiveCardKana(c.kana);
                    speakJapanese(c.kana);
                    window.setTimeout(
                      () => setActiveCardKana((p) => (p === c.kana ? null : p)),
                      550
                    );
                  }}
                  className={`text-left rounded-2xl p-3.5 border-2 border-b-4 transition-all active:translate-y-[2px] flex flex-col justify-between gap-2.5 ${
                    isHighlighted
                      ? 'bg-[#FFD21E] border-zinc-950'
                      : c.special
                      ? 'bg-amber-50 border-amber-400 hover:border-zinc-950'
                      : 'bg-white border-zinc-200 hover:border-zinc-950'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="jp-font text-4xl font-extrabold text-zinc-950 leading-none">
                      {c.kana}
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-zinc-100 text-zinc-500 flex items-center justify-center shrink-0">
                      <Volume2 className="w-3.5 h-3.5" />
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="inline-flex px-2 py-0.5 rounded-lg bg-amber-100/90 text-amber-900 text-xs font-extrabold">
                      {c.romaji}
                    </div>
                    {c.example && (
                      <div className="pt-1.5 border-t border-zinc-100">
                        <div className="jp-font text-xs font-extrabold text-zinc-900">
                          {c.example.jp}
                        </div>
                        <div className="text-[11px] text-zinc-500 leading-snug">
                          {c.example.meaning}
                        </div>
                      </div>
                    )}
                    {c.note && (
                      <div className="mt-1 rounded-lg bg-amber-100/70 px-2 py-1 text-[10px] font-semibold text-amber-950 leading-snug">
                        {c.note}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {meta.rules && meta.rules.length > 0 && (
            <div className="space-y-2.5">
              {meta.rules.map((rule) => (
                <div
                  key={rule.id}
                  className="rounded-2xl bg-white border-2 border-zinc-200 p-3.5 space-y-2"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-lg bg-zinc-950 text-[#FFD21E] text-[10px] font-extrabold">
                      {rule.badge}
                    </span>
                    <span className="font-extrabold text-xs sm:text-sm text-zinc-950">
                      {rule.title}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 leading-relaxed">{rule.summary}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {rule.examples.map((ex) => (
                      <button
                        key={ex.jp}
                        type="button"
                        onClick={() => speakJapanese(ex.jp.split('(')[0].trim())}
                        className="px-2.5 py-1.5 rounded-xl bg-zinc-50 hover:bg-[#FFD21E]/40 border border-zinc-200 text-[11px] font-bold text-zinc-900 inline-flex items-center gap-1.5"
                      >
                        <span className="jp-font">{ex.jp}</span>
                        <span className="text-zinc-500 font-medium">· {ex.meaning}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {meta.loanwords && meta.loanwords.length > 0 && (
            <div className="rounded-2xl bg-white border-2 border-zinc-200 p-3.5 space-y-2">
              <div className="font-extrabold text-xs sm:text-sm text-zinc-950">
                Bonus Loanword Sounds
              </div>
              <div className="flex flex-wrap gap-1.5">
                {meta.loanwords.map((lw) => (
                  <button
                    key={lw.jp}
                    type="button"
                    onClick={() => speakJapanese(lw.jp)}
                    className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-[#FFD21E]/50 border border-amber-200 text-[11px] font-bold text-zinc-900"
                  >
                    <span className="jp-font">{lw.jp}</span>{' '}
                    <span className="text-amber-800">({lw.romaji})</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setStep('trace')}
            className="w-full min-h-[46px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-sm flex items-center justify-center gap-2 active:translate-y-[1px]"
          >
            <span>Next: Trace Stroke Order</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* STEP 2: TRACE */}
      {step === 'trace' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-zinc-700">Pick a character:</span>
            <div className="flex flex-wrap gap-1.5">
              {meta.traceChars.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => {
                    setSelectedTraceChar(ch);
                    speakJapanese(ch);
                  }}
                  className={`jp-font w-10 h-10 rounded-xl text-lg font-extrabold border-2 border-b-4 transition-all active:translate-y-[1px] ${
                    selectedTraceChar === ch
                      ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                      : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-900'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>

          <LetterTracing
            key={selectedTraceChar}
            initialChar={selectedTraceChar}
            layoutMode={layoutMode}
            compact
          />

          <button
            type="button"
            onClick={() => setStep('speak')}
            className="w-full min-h-[46px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-sm flex items-center justify-center gap-2 active:translate-y-[1px]"
          >
            <span>Next: Speaking Check</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* STEP 3: SPEAK */}
      {step === 'speak' && (
        <div className="space-y-3">
          <SpeakingPracticeCard
            lessonKey={`${meta.lessonId}-speaking`}
            title={`Speaking Check · ${meta.script === 'hiragana' ? 'Hiragana' : 'Katakana'}`}
            items={speakingItems}
          />

          <button
            type="button"
            onClick={() => setStep('quiz')}
            className="w-full min-h-[46px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-sm flex items-center justify-center gap-2 active:translate-y-[1px]"
          >
            <span>Next: Quiz &amp; Tap Pairs</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* STEP 4: DUOLINGO-STYLE QUIZ + TAP THE PAIRS */}
      {step === 'quiz' && (
        <div className="rounded-3xl bg-white border-2 border-zinc-950 p-4 space-y-4 overflow-hidden">
          {quizStage === 'choice' && currentQ && (
            <>
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-zinc-500">
                <span>
                  Question {quizIndex + 1} / {questions.length}
                </span>
                <span className="text-emerald-700 tabular-nums">Correct: {quizCorrect}</span>
              </div>

              <div className="text-center space-y-3 py-1">
                <div className="text-sm font-extrabold text-zinc-900">
                  {currentQ.mode === 'kana-to-romaji'
                    ? 'What sound does this make?'
                    : 'Pick the matching character'}
                </div>

                {/* Bold chunky Duolingo-style character hero tile */}
                <button
                  type="button"
                  onClick={() => speakJapanese(currentQ.speakText)}
                  className="mx-auto w-36 h-36 rounded-3xl bg-[#1CB0F6] hover:bg-[#199FE0] border-2 border-[#0F8AC7] border-b-[6px] text-white flex flex-col items-center justify-center gap-1 shadow-sm active:translate-y-[2px] transition-all"
                >
                  <span
                    className={
                      currentQ.mode === 'kana-to-romaji'
                        ? 'jp-font text-6xl font-extrabold leading-none'
                        : 'text-4xl font-extrabold leading-none'
                    }
                  >
                    {currentQ.prompt}
                  </span>
                  <Volume2 className="w-5 h-5 opacity-90 mt-1" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {currentQ.options.map((opt) => {
                  const isSelected = selectedOption === opt;
                  const isRight = opt === currentQ.correct;
                  let cls =
                    'bg-white border-zinc-200 text-zinc-950 hover:border-zinc-400 hover:bg-zinc-50';
                  if (!checkedOption && isSelected) {
                    cls = 'bg-sky-50 border-[#1CB0F6] text-sky-900';
                  } else if (checkedOption) {
                    if (isRight) cls = 'bg-emerald-50 border-emerald-500 text-emerald-900';
                    else if (isSelected) cls = 'bg-rose-50 border-rose-500 text-rose-800';
                    else cls = 'bg-zinc-50 border-zinc-200 text-zinc-400';
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={checkedOption}
                      onClick={() => {
                        setSelectedOption(opt);
                        if (currentQ.mode === 'romaji-to-kana') speakJapanese(opt);
                      }}
                      className={`min-h-[54px] rounded-2xl border-2 border-b-4 font-extrabold transition-all active:translate-y-[1px] ${
                        currentQ.mode === 'romaji-to-kana' ? 'jp-font text-2xl' : 'text-lg'
                      } ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {/* Duolingo-style instant bottom feedback bar */}
              {!checkedOption ? (
                <button
                  type="button"
                  disabled={selectedOption === null}
                  onClick={handleCheckChoice}
                  className="w-full min-h-[48px] rounded-2xl bg-[#58CC02] hover:bg-[#4EB700] disabled:bg-zinc-200 disabled:text-zinc-400 border-b-4 border-[#46A302] disabled:border-zinc-300 text-white font-extrabold text-sm uppercase tracking-wide active:translate-y-[1px]"
                >
                  Check
                </button>
              ) : (
                <div
                  className={`-mx-4 -mb-4 px-4 py-3.5 border-t-2 space-y-2.5 ${
                    selectedOption === currentQ.correct
                      ? 'bg-emerald-100 border-emerald-300'
                      : 'bg-rose-100 border-rose-300'
                  }`}
                >
                  <div
                    className={`font-extrabold text-sm flex items-center gap-1.5 ${
                      selectedOption === currentQ.correct ? 'text-emerald-800' : 'text-rose-800'
                    }`}
                  >
                    {selectedOption === currentQ.correct ? (
                      <>
                        <CheckCircle2 className="w-5 h-5" />
                        <span>You nailed it!</span>
                      </>
                    ) : (
                      <span>Nice try — answer: {currentQ.correct}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleContinueChoice}
                    className={`w-full min-h-[44px] rounded-2xl font-extrabold text-sm uppercase tracking-wide text-white border-b-4 active:translate-y-[1px] ${
                      selectedOption === currentQ.correct
                        ? 'bg-[#58CC02] border-[#46A302]'
                        : 'bg-rose-500 border-rose-700'
                    }`}
                  >
                    Continue
                  </button>
                </div>
              )}
            </>
          )}

          {/* TAP THE PAIRS ROUND */}
          {quizStage === 'pairs' && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-extrabold text-sm text-zinc-950">Tap the matching pairs</div>
                <span className="text-xs font-extrabold text-emerald-700 tabular-nums">
                  {matchedKeys.length}/{totalPairsCount}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {pairTiles.map((tile) => {
                  const isMatched = matchedKeys.includes(tile.kanaKey);
                  const isPicked = pickedTileId === tile.id;
                  const isWrong = wrongPairIds.includes(tile.id);

                  let cls = 'bg-white border-zinc-200 text-zinc-950 hover:border-zinc-400';
                  if (isMatched) {
                    cls = 'bg-emerald-100 border-emerald-400 text-emerald-800 opacity-60';
                  } else if (isWrong) {
                    cls = 'bg-rose-100 border-rose-500 text-rose-800';
                  } else if (isPicked) {
                    cls = 'bg-sky-50 border-[#1CB0F6] text-sky-900';
                  }

                  return (
                    <button
                      key={tile.id}
                      type="button"
                      disabled={isMatched}
                      onClick={() => handleTapPair(tile)}
                      className={`min-h-[54px] rounded-2xl border-2 border-b-4 font-extrabold transition-all active:translate-y-[1px] ${
                        tile.kind === 'kana' ? 'jp-font text-2xl' : 'text-base'
                      } ${cls}`}
                    >
                      {tile.text}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* QUIZ FINISHED -> LAUNCH CUTE SNAKE! */}
          {quizStage === 'done' && (
            <div className="text-center py-3 space-y-3">
              <div className="flex justify-center">
                <FlashBeeMascot mood="cheer" size="md" />
              </div>
              <div className="text-lg font-extrabold text-zinc-950">
                Quiz Complete! ({quizCorrect}/{questions.length} · {quizPct}%)
              </div>
              <p className="text-xs text-zinc-600 max-w-xs mx-auto leading-relaxed">
                Ready for the final fun boss test? Beat <strong>Cute Kana Snake</strong> to lock these characters in!
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleResetQuiz}
                  className="min-h-[42px] px-4 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-zinc-900 inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry Quiz</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep('snake')}
                  className="min-h-[44px] px-5 rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-2 border-zinc-950 border-b-4 text-xs font-extrabold text-zinc-950 inline-flex items-center gap-1.5 active:translate-y-[1px]"
                >
                  <Gamepad2 className="w-4 h-4" />
                  <span>Play Kana Snake Test!</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 5: CUTE KANA SNAKE FINAL TEST */}
      {step === 'snake' && (
        <div className="space-y-3">
          <KanaSnakeGame
            chars={meta.chars}
            distractors={allSameScriptDistractors}
            goalCount={Math.min(5, Math.max(3, meta.chars.length))}
            layoutMode={layoutMode}
            onWin={() => setSnakeWon(true)}
          />

          <button
            type="button"
            onClick={onCompleteAndNext}
            className={`w-full min-h-[46px] rounded-2xl border-2 border-b-4 font-extrabold text-sm flex items-center justify-center gap-2 active:translate-y-[1px] transition-colors ${
              snakeWon || isCompleted
                ? 'bg-[#58CC02] hover:bg-[#4EB700] border-[#3F9400] text-white'
                : 'bg-[#FFD21E] hover:bg-amber-400 border-zinc-950 text-zinc-950'
            }`}
          >
            {(snakeWon || isCompleted) && <Check className="w-4 h-4" />}
            <span>
              {hasNextLesson
                ? snakeWon
                  ? 'Complete & Next Lesson!'
                  : 'Skip to Next Lesson'
                : isCompleted || snakeWon
                ? 'Course Complete!'
                : 'Mark Complete'}
            </span>
            {hasNextLesson && <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      )}
    </div>
  );
};
