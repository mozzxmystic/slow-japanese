import React, { useState } from 'react';
import { ArrowRight, BookOpen, Check, Mic, Sparkles, Volume2 } from 'lucide-react';
import { FlashBeeMascot } from './FlashBeeMascot';
import { speakJapanese } from '../utils/japanese';

interface KanaBlueprintIntroProps {
  onStartFirstLesson: () => void;
  layoutMode?: 'mobile' | 'desktop';
}

const ROADMAP = [
  { stage: 'Step 0', title: 'Hiragana', detail: '46 core sounds + reading rules', active: true },
  { stage: 'Step 1', title: 'Katakana', detail: 'Foreign words, menus & signs', active: false },
  { stage: 'N5', title: 'Starter Speaking', detail: 'Self-intro, daily phrases & basic kanji', active: false },
  { stage: 'N4', title: 'Daily Conversations', detail: 'Past/te-form, listening & travel', active: false },
  { stage: 'N3 → N1', title: 'Fluency & Media', detail: 'Anime, news, keigo & nuance', active: false },
];

const THREE_SCRIPTS = [
  {
    symbol: 'あ',
    name: 'Hiragana',
    role: 'Native words & grammar',
    example: 'ねこ (cat)',
    speak: 'ねこ',
    tone: 'bg-[#FFFDF0] border-amber-300',
  },
  {
    symbol: 'ア',
    name: 'Katakana',
    role: 'Loanwords & menus',
    example: 'コーヒー (coffee)',
    speak: 'コーヒー',
    tone: 'bg-sky-50 border-sky-200',
  },
  {
    symbol: '漢',
    name: 'Kanji',
    role: 'Meaning blocks (later!)',
    example: '日本 (Japan)',
    speak: 'にほん',
    tone: 'bg-rose-50 border-rose-200',
  },
];

export const KanaBlueprintIntro: React.FC<KanaBlueprintIntroProps> = ({
  onStartFirstLesson,
  layoutMode = 'desktop',
}) => {
  const [slide, setSlide] = useState<0 | 1 | 2>(0);
  const isMobile = layoutMode === 'mobile';

  return (
    <div className="rounded-3xl bg-white border-2 border-zinc-950 p-4 sm:p-5 space-y-4 shadow-[0_6px_0_#18181B]">
      {/* Progress Dots */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {[0, 1, 2].map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => setSlide(i as 0 | 1 | 2)}
              aria-label={`Slide ${i + 1}`}
              className={`h-2 rounded-full transition-all ${
                slide === i ? 'w-7 bg-[#FFD21E] border border-zinc-950' : 'w-2 bg-zinc-200'
              }`}
            />
          ))}
        </div>
        <span className="text-[11px] font-extrabold text-zinc-400">
          {slide + 1} / 3
        </span>
      </div>

      {/* SLIDE 0: Mascot Introduction */}
      {slide === 0 && (
        <div className="space-y-4">
          <div className="flex flex-col items-center text-center gap-2 pt-1">
            <FlashBeeMascot mood="wave" size="lg" />
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFD21E] border border-zinc-950 text-[11px] font-extrabold text-zinc-950">
              <Sparkles className="w-3 h-3" />
              <span>Hi! I&apos;m Bachi, your Japanese guide</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-zinc-950 leading-snug pt-1">
              Let&apos;s go from zero to speaking Japanese — fast &amp; fun!
            </h2>
            <p className="text-xs sm:text-sm text-zinc-600 max-w-sm leading-relaxed">
              Japanese looks intimidating at first, I promise it&apos;s not. In just a few short bites a day, you&apos;ll read real words, trace strokes, speak aloud, and even play Kana Snake to prove you nailed it.
            </p>
          </div>

          <button
            type="button"
            onClick={() => speakJapanese('こんにちは！いっしょに がんばろう！')}
            className="w-full min-h-[40px] rounded-2xl bg-zinc-50 hover:bg-amber-50 border border-zinc-200 px-3 py-2 text-xs font-bold text-zinc-800 flex items-center justify-center gap-2"
          >
            <Volume2 className="w-4 h-4 text-amber-600" />
            <span className="jp-font">こんにちは！いっしょに がんばろう！</span>
            <span className="text-zinc-400 font-medium">(Let&apos;s do this!)</span>
          </button>

          <button
            type="button"
            onClick={() => setSlide(1)}
            className="w-full min-h-[46px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-sm flex items-center justify-center gap-2 active:translate-y-[1px] transition-all"
          >
            <span>How Japanese Works</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SLIDE 1: The 3 Scripts */}
      {slide === 1 && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <FlashBeeMascot mood="happy" size="sm" />
            <div>
              <h3 className="font-extrabold text-base text-zinc-950 leading-tight">
                Japanese uses 3 friendly scripts
              </h3>
              <p className="text-xs text-zinc-500">Tap any card to hear how it sounds.</p>
            </div>
          </div>

          <div className={isMobile ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-3 gap-2.5'}>
            {THREE_SCRIPTS.map((sc) => (
              <button
                key={sc.name}
                type="button"
                onClick={() => speakJapanese(sc.speak)}
                className={`text-left rounded-2xl border-2 border-b-4 p-3.5 transition-all active:translate-y-[1px] flex ${
                  isMobile ? 'items-center gap-3.5' : 'flex-col gap-1.5'
                } ${sc.tone}`}
              >
                <span className="jp-font text-3xl font-extrabold text-zinc-950 leading-none w-11 h-11 rounded-xl bg-white border border-black/10 flex items-center justify-center shrink-0">
                  {sc.symbol}
                </span>
                <div className="min-w-0">
                  <div className="font-extrabold text-sm text-zinc-950">{sc.name}</div>
                  <div className="text-[11px] font-medium text-zinc-600 leading-snug">
                    {sc.role}
                  </div>
                  <div className="jp-font text-[11px] font-bold text-amber-800 mt-0.5">
                    {sc.example}
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSlide(0)}
              className="min-h-[44px] px-4 rounded-2xl bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-zinc-800"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setSlide(2)}
              className="flex-1 min-h-[44px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-sm flex items-center justify-center gap-2 active:translate-y-[1px]"
            >
              <span>See Fastest Blueprint</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* SLIDE 2: Fastest Blueprint 0 -> N1 */}
      {slide === 2 && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <FlashBeeMascot mood="cheer" size="sm" />
            <div>
              <h3 className="font-extrabold text-base text-zinc-950 leading-tight">
                Your Fastest Path: 0 → Speaking
              </h3>
              <p className="text-xs text-zinc-500">
                Follow the path in order — no guessing what to study next.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {ROADMAP.map((step, i) => (
              <div
                key={step.stage}
                className={`rounded-2xl border-2 px-3 py-2.5 flex items-center gap-3 ${
                  step.active
                    ? 'bg-[#FFFDF0] border-zinc-950'
                    : 'bg-zinc-50/70 border-zinc-200'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-extrabold shrink-0 ${
                    step.active
                      ? 'bg-[#FFD21E] border border-zinc-950 text-zinc-950'
                      : 'bg-white border border-zinc-200 text-zinc-500'
                  }`}
                >
                  {step.active ? <Check className="w-4 h-4" /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-wide text-amber-700">
                      {step.stage}
                    </span>
                    <span className="text-xs font-extrabold text-zinc-950">{step.title}</span>
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate">{step.detail}</div>
                </div>
                {step.active && (
                  <span className="px-2 py-0.5 rounded-lg bg-zinc-950 text-[#FFD21E] text-[10px] font-extrabold shrink-0">
                    Start
                  </span>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-[11px] text-emerald-950 font-medium flex items-start gap-2">
            <div className="flex items-center gap-1 text-emerald-700 shrink-0 mt-0.5">
              <BookOpen className="w-3.5 h-3.5" />
              <Mic className="w-3.5 h-3.5" />
            </div>
            <span>
              <strong>Secret hack:</strong> Say every word out loud (Step 3) and beat the <strong>Kana Snake</strong> test (Step 5) to lock it in 3× faster!
            </span>
          </div>

          <button
            type="button"
            onClick={onStartFirstLesson}
            className="w-full min-h-[48px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-sm flex items-center justify-center gap-2 active:translate-y-[1px]"
          >
            <span>Start Hiragana Lesson 1!</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
