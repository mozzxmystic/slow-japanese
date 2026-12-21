import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileJson, Headphones, Palette, Play, RotateCcw, XCircle } from 'lucide-react';
import type { JlptLevel, JlptQuestion, OpenExamSummary } from '../types/lms';
import { openSourceApi } from '../services/openSourceApi';
import { JlptListeningLab } from './JlptListeningLab';
import { shuffleJlptQuestion } from '../utils/quizShuffle';
import { UiCustomizerPanel } from './UiCustomizerPanel';
import {
  alignClass,
  densityPaddingClass,
  radiusClass,
  titleSizeClass,
  useUiLayoutCustomizer,
  type EditableSectionId,
} from '../utils/uiLayoutCustomizer';

interface JlptExamSimulatorProps {
  onRecordQuizResult: (correct: number, total: number) => void;
  layoutMode?: 'mobile' | 'desktop';
}

const LEVELS: (JlptLevel | 'ALL')[] = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];

export const JlptExamSimulator: React.FC<JlptExamSimulatorProps> = ({
  onRecordQuizResult,
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const [level, setLevel] = useState<JlptLevel | 'ALL'>('N5');
  const [source, setSource] = useState<'all' | 'exams' | 'daily' | 'generated' | 'listening'>('exams');
  const [questionCount, setQuestionCount] = useState<15 | 30 | 50>(15);
  const [examsList, setExamsList] = useState<OpenExamSummary[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [customizerTarget, setCustomizerTarget] = useState<EditableSectionId>('exams_hero');
  const { getSection } = useUiLayoutCustomizer();

  const [activeQuestions, setActiveQuestions] = useState<JlptQuestion[] | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [chosenOpt, setChosenOpt] = useState<number | null>(null);
  const [history, setHistory] = useState<{ q: JlptQuestion; chosen: number; correct: boolean }[]>([]);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    openSourceApi
      .getOpenExams()
      .then((res) => setExamsList(res.exams))
      .catch(() => {
        // Non-blocking
      });
  }, []);

  const startSession = async (limit = 15, examIdOverride = '') => {
    setLoading(true);
    setStatusMsg('');
    try {
      const res = await openSourceApi.getJlptQuestions(
        level,
        examIdOverride ? 'exams' : source === 'listening' ? 'exams' : source,
        limit,
        examIdOverride
      );
      if (!res.questions.length) {
        setStatusMsg('No questions found for that selection.');
        return;
      }
      setActiveQuestions(res.questions.map(shuffleJlptQuestion));
      setQIdx(0);
      setChosenOpt(null);
      setHistory([]);
      setFinished(false);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to load JLPT questions');
    } finally {
      setLoading(false);
    }
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const arr = Array.isArray(parsed) ? parsed : parsed.questions || [];
        const normalized: JlptQuestion[] = arr.map((item: Record<string, unknown>, idx: number) => ({
          id: String(item.id || `imported_${idx}`),
          level: (String(item.level || 'N5').toUpperCase() as JlptLevel) || 'N5',
          source: 'daily-bank',
          sectionTitle: 'Imported JSON Bank',
          question: String(item.question || item.q || item.prompt || 'Question'),
          underline: item.ul ? String(item.ul) : undefined,
          options: (item.options || item.o || item.choices || []) as string[],
          answerIndex: Number(item.answerIndex ?? item.answer ?? item.a ?? 0),
        }));
        if (!normalized.length) throw new Error('Empty JSON array');
        setActiveQuestions(normalized.slice(0, 30).map(shuffleJlptQuestion));
        setQIdx(0);
        setChosenOpt(null);
        setHistory([]);
        setFinished(false);
        setStatusMsg(`Loaded ${normalized.length} questions from ${file.name}`);
      } catch {
        setStatusMsg('Invalid JSON structure. Expected array of questions with options and answer index.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const selectOption = (optIdx: number) => {
    if (chosenOpt !== null || !activeQuestions) return;
    const curr = activeQuestions[qIdx];
    setChosenOpt(optIdx);
    setHistory((prev) => [...prev, { q: curr, chosen: optIdx, correct: optIdx === curr.answerIndex }]);
  };

  const nextQuestion = () => {
    if (!activeQuestions) return;
    if (qIdx + 1 >= activeQuestions.length) {
      setFinished(true);
      const correctCount = history.filter((h) => h.correct).length;
      onRecordQuizResult(correctCount, activeQuestions.length);
    } else {
      setQIdx((i) => i + 1);
      setChosenOpt(null);
    }
  };

  const renderPromptWithUnderline = (text: string, underline?: string) => {
    if (!underline || !text.includes(underline)) {
      return <span>{text}</span>;
    }
    const parts = text.split(underline);
    return (
      <span>
        {parts[0]}
        <span className="underline decoration-2 decoration-[#FFD21E] underline-offset-4 font-extrabold text-zinc-950">
          {underline}
        </span>
        {parts.slice(1).join(underline)}
      </span>
    );
  };

  if (activeQuestions) {
    if (finished) {
      const correctCount = history.filter((h) => h.correct).length;
      const pct = Math.round((correctCount / activeQuestions.length) * 100);
      return (
        <div className="max-w-2xl mx-auto bg-white rounded-3xl p-6 border border-zinc-200 space-y-5 pb-24 md:pb-8">
          <div className="text-center space-y-1">
            <div className="text-xs font-semibold text-zinc-500">JLPT Practice Summary</div>
            <h2 className="text-2xl font-bold text-zinc-900 tabular-nums">
              {correctCount} / {activeQuestions.length} Correct ({pct}%)
            </h2>
          </div>

          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            {history.map((item, i) => (
              <div
                key={i}
                className={`p-4 rounded-2xl border text-xs space-y-1 ${
                  item.correct ? 'bg-emerald-50/70 border-emerald-200' : 'bg-rose-50/70 border-rose-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-zinc-900 jp-font text-sm">
                    {i + 1}. {renderPromptWithUnderline(item.q.question, item.q.underline)}
                  </div>
                  {item.correct ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                </div>
                <div className="text-zinc-700 jp-font">
                  Your answer: <b>{item.q.options[item.chosen]}</b> · Correct:{' '}
                  <b>{item.q.options[item.q.answerIndex]}</b>
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setActiveQuestions(null)}
              className="flex-1 py-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-semibold text-sm"
            >
              Back to Exam Hub
            </button>
            <button
              type="button"
              onClick={() => startSession(activeQuestions.length, selectedExamId)}
              className="flex-1 py-3 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 font-bold text-sm flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      );
    }

    const curr = activeQuestions[qIdx];
    return (
      <div className="max-w-2xl mx-auto bg-white rounded-3xl p-6 border border-zinc-200 space-y-5 pb-24 md:pb-8">
        <div className="flex items-center justify-between text-xs text-zinc-500">
          <span className="font-semibold text-zinc-900">
            JLPT {curr.level} · {curr.sectionTitle || curr.source}
          </span>
          <span className="font-mono tabular-nums">
            Question {qIdx + 1} / {activeQuestions.length}
          </span>
        </div>

        <div className="w-full h-2 rounded-full bg-zinc-100 overflow-hidden">
          <div
            className="h-full bg-[#FFD21E] transition-all duration-200"
            style={{ width: `${((qIdx + 1) / activeQuestions.length) * 100}%` }}
          />
        </div>

        <div className="jp-font text-lg sm:text-xl font-bold text-zinc-950 py-2 leading-relaxed">
          {renderPromptWithUnderline(curr.question, curr.underline)}
        </div>

        <div className="space-y-2.5">
          {curr.options.map((opt, idx) => {
            let cls = 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-900 text-zinc-900';
            if (chosenOpt !== null) {
              if (idx === curr.answerIndex) {
                cls = 'bg-emerald-50 border-emerald-600 text-emerald-950';
              } else if (idx === chosenOpt) {
                cls = 'bg-rose-50 border-rose-500 text-rose-950';
              } else {
                cls = 'bg-zinc-50 border-zinc-200 text-zinc-400';
              }
            }
            return (
              <button
                key={idx}
                type="button"
                onClick={() => selectOption(idx)}
                className={`w-full text-left px-4 py-3.5 rounded-2xl border-2 text-sm font-semibold jp-font transition-colors ${cls}`}
              >
                <span className="inline-block w-6 font-mono text-xs text-zinc-500">{idx + 1}.</span>
                {opt}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => setActiveQuestions(null)}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-500 hover:text-zinc-900"
          >
            Exit Exam
          </button>
          {chosenOpt !== null && (
            <button
              type="button"
              onClick={nextQuestion}
              className="px-6 py-2.5 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 font-bold text-xs"
            >
              {qIdx + 1 >= activeQuestions.length ? 'Finish & Grade' : 'Next Question'}
            </button>
          )}
        </div>
      </div>
    );
  }

  const examsHero = getSection('exams_hero');
  const quizBanner = getSection('quiz_session_card');

  return (
    <div className={isMobile ? 'space-y-4' : 'space-y-6 pb-8'}>
      <div
        className={`bg-white ${radiusClass(examsHero.radius)} border border-zinc-200 ${densityPaddingClass(
          examsHero.density,
          'compact'
        )} ${
          isMobile
            ? `flex flex-col gap-3 ${alignClass(examsHero.align)}`
            : 'flex flex-row items-center justify-between gap-4'
        }`}
        style={examsHero.bgColor ? { backgroundColor: examsHero.bgColor } : undefined}
      >
        <div className={isMobile ? `flex flex-col ${alignClass(examsHero.align)}` : ''}>
          <h1
            className={`${titleSizeClass(examsHero.titleSize)} font-bold text-zinc-900`}
            style={examsHero.textColor ? { color: examsHero.textColor } : undefined}
          >
            {examsHero.title || 'JLPT Exam & Practice'}
          </h1>
          {examsHero.caption && (
            <p
              className="text-xs text-zinc-500 mt-0.5"
              style={examsHero.textColor ? { color: examsHero.textColor, opacity: 0.78 } : undefined}
            >
              {examsHero.caption}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setCustomizerTarget('exams_hero');
              setCustomizerOpen(true);
            }}
            className="px-3 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-[#FFD21E] text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Edit UI</span>
          </button>

          <label
            className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-semibold cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 w-fit"
            style={{
              ...(examsHero.buttonBgColor ? { backgroundColor: examsHero.buttonBgColor } : {}),
              ...(examsHero.buttonTextColor ? { color: examsHero.buttonTextColor } : {}),
            }}
          >
            <FileJson className="w-4 h-4" />
            <span>{examsHero.primaryButtonText || 'Import JSON'}</span>
            <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
          </label>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-medium text-amber-900">
          {statusMsg}
        </div>
      )}

      {/* Level & Source Filters */}
      <div className={`flex ${isMobile ? 'flex-col gap-2' : 'flex-wrap items-center justify-between gap-3'}`}>
        <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-xl overflow-x-auto no-scrollbar max-w-full">
          {LEVELS.map((lv) => (
            <button
              key={lv}
              type="button"
              onClick={() => setLevel(lv)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                level === lv ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {lv === 'ALL' ? 'All' : lv}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-xl overflow-x-auto no-scrollbar max-w-full">
          {[
            { id: 'exams', label: isMobile ? 'Past Exams' : 'Past Open Exams' },
            { id: 'listening', label: isMobile ? 'Listening' : 'Listening (聴解)' },
            { id: 'generated', label: isMobile ? 'Mock Gen' : 'OpenJLPT Mock Generator' },
            { id: 'daily', label: isMobile ? 'Daily Bank' : 'Daily Bank (250)' },
            { id: 'all', label: isMobile ? 'Mix' : 'Combined Mix' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                setSource(opt.id as 'all' | 'exams' | 'daily' | 'generated' | 'listening')
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
                source === opt.id ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {opt.id === 'listening' && <Headphones className="w-3.5 h-3.5 text-amber-600" />}
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Primary Practice Card or Interactive Listening Lab */}
      {source === 'listening' ? (
        <JlptListeningLab
          level={level}
          onRecordQuizResult={onRecordQuizResult}
          isMobile={isMobile}
        />
      ) : (
        <div
          className={`bg-zinc-900 text-white ${radiusClass(quizBanner.radius)} ${densityPaddingClass(
            quizBanner.density,
            'hero'
          )} ${isMobile ? 'space-y-4' : 'flex flex-row items-center justify-between gap-5'}`}
          style={quizBanner.bgColor ? { backgroundColor: quizBanner.bgColor } : undefined}
        >
          <div className={`space-y-1.5 flex flex-col ${alignClass(quizBanner.align)}`}>
            <div className="text-xs font-semibold text-[#FFD21E]">
              {quizBanner.badgeText ||
                (source === 'exams'
                  ? 'yentownj Past Exam Archive'
                  : source === 'generated'
                  ? 'Unlimited OpenJLPT Mock Generator'
                  : source === 'daily'
                  ? 'Daily Practice Question Bank'
                  : 'Combined JLPT Drill (Past + OpenJLPT Mock)')}
            </div>
            <h2
              className={`${titleSizeClass(quizBanner.titleSize)} font-bold`}
              style={quizBanner.textColor ? { color: quizBanner.textColor } : undefined}
            >
              {quizBanner.title ||
                (level === 'ALL' ? 'Mixed N5–N1 Mock Session' : `JLPT ${level} Practice Session`)}
            </h2>
            <p
              className="text-xs text-zinc-300"
              style={quizBanner.textColor ? { color: quizBanner.textColor, opacity: 0.82 } : undefined}
            >
              {quizBanner.caption ||
                (source === 'generated'
                  ? 'Fresh randomized Kanji Reading, Vocab Cloze & Grammar questions generated live from OpenJLPT'
                  : `${questionCount} randomized questions from open-source JLPT datasets`)}
            </p>
            <div className="flex items-center gap-1.5 pt-1 flex-wrap">
              {([15, 30, 50] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setQuestionCount(cnt)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    questionCount === cnt
                      ? 'bg-[#FFD21E] text-zinc-950'
                      : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                  }`}
                >
                  {cnt} Qs
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setCustomizerTarget('quiz_session_card');
                  setCustomizerOpen(true);
                }}
                className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[#FFD21E] text-[10px] font-bold inline-flex items-center gap-1"
              >
                <Palette className="w-3 h-3" />
                <span>Edit Card</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setSelectedExamId('');
              void startSession(questionCount);
            }}
            className={`${
              isMobile ? 'w-full justify-center' : ''
            } px-6 py-3 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 font-bold text-sm flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors`}
            style={{
              ...(quizBanner.buttonBgColor ? { backgroundColor: quizBanner.buttonBgColor } : {}),
              ...(quizBanner.buttonTextColor ? { color: quizBanner.buttonTextColor } : {}),
            }}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {loading
                ? 'Loading...'
                : quizBanner.raw.primaryButtonText
                ? quizBanner.primaryButtonText
                : `Start ${questionCount}Q Mock`}
            </span>
          </button>
        </div>
      )}

      {/* Archived Open Exams List */}
      {examsList.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-zinc-900">
            Archived Open Exams ({examsList.length} Papers)
          </h3>
          <div className={`grid gap-3 ${isMobile ? 'grid-cols-1' : 'grid-cols-2 lg:grid-cols-3'}`}>
            {examsList
              .filter((e) => level === 'ALL' || e.level === level)
              .map((exam) => (
                <div
                  key={exam.id}
                  className="bg-white rounded-2xl p-4 border border-zinc-200 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-500">
                      JLPT {exam.level} · {exam.period}
                    </div>
                    <div className="font-bold text-sm text-zinc-900 mt-0.5 truncate">
                      {exam.id}
                    </div>
                    <div className="text-xs text-zinc-500 tabular-nums mt-0.5">
                      {exam.questionCount} questions
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setSelectedExamId(exam.id);
                      void startSession(30, exam.id);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-[#FFD21E] text-zinc-900 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                  >
                    Open Paper
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}
      <UiCustomizerPanel
        open={customizerOpen}
        onClose={() => setCustomizerOpen(false)}
        initialSection="banners"
        initialBannerId={customizerTarget}
      />
    </div>
  );
};
