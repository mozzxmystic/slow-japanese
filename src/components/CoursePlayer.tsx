import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Film,
  Play,
  Volume2,
  BookOpen,
  PenSquare,
  X,
} from 'lucide-react';
import type {
  CourseItem,
  JmdictEntry,
  JukugoEntry,
  KanjiEntry,
  LessonItem,
  OpenJlptGrammarItem,
  OpenJlptVocabItem,
  StudioTarget,
} from '../types/lms';
import { openSourceApi } from '../services/openSourceApi';
import { kanaToRomaji, speakJapanese } from '../utils/japanese';
import { expandKanjiNumberVariant, getNumberCounterReading } from '../utils/japaneseTokenizer';
import { FuriganaText } from './FuriganaText';
import { MediaRenderer } from './MediaRenderer';
import { CourseThumbnail } from './CourseThumbnail';
import { KanjiStrokeDemo } from './KanjiStrokeDemo';
import { SentenceRomaji } from './SentenceRomaji';
import { SpeakingPracticeCard } from './SpeakingPracticeCard';
import { KanaLessonPlayer } from './KanaLessonPlayer';
import { KanaBlueprintIntro } from './KanaBlueprintIntro';
import { KANA_INTRO_LESSON_ID, KANA_LESSON_META_MAP } from '../data/kanaCourse';
import {
  buildLessonSections,
  mediaMatchesSection,
  sectionHasDedicatedMedia,
  type ParsedLessonSection,
} from '../utils/lessonSections';

const COURSE_KANJI_CHAR_RE = /[\u3400-\u4dbf\u4e00-\u9faf]/;

function extractGrammarHighlights(pattern: string): string[] {
  const cleaned = String(pattern || '').replace(/\([^)]*\)|（[^）]*）/g, ' ');
  return Array.from(
    new Set(
      cleaned
        .split(/[〜～~・／/\s+,、→→…]+/)
        .map((s) => s.replace(/^[「『（(【\[]+|[」』）)】\]。.！!？?]+$/g, '').trim())
        .filter((s) => s.length > 0 && /[\u3040-\u30ff\u4e00-\u9faf]/.test(s))
    )
  ).sort((a, b) => b.length - a.length);
}

function parseVocabBlocks(text: string, level: CourseItem['level']): OpenJlptVocabItem[] {
  const trimmed = (text || '').trim();
  if (!trimmed.startsWith('•')) return [];
  const rawBlocks = trimmed.split(/\n{2,}(?=•\s*)/);
  const parsed: OpenJlptVocabItem[] = [];

  rawBlocks.forEach((block, idx) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return;
    const m = lines[0].match(/^•\s*(.+?)\s+\[([^/\]]+?)\s*\/\s*([^\]]+?)\]\s+—\s+(.+)$/);
    if (!m) return;
    const examples: { ja: string; furigana?: string; en: string }[] = [];
    if (lines[1]) {
      const exMatch = lines[1].match(/^(.+?)\s*\(([^()]+)\)\s*$/);
      if (exMatch) {
        examples.push({
          ja: exMatch[1].replace(/\{([^|{}]+)\|[^|{}]+\}/g, '$1'),
          furigana: exMatch[1],
          en: exMatch[2],
        });
      }
    }
    parsed.push({
      id: `parsed-vocab-${idx}`,
      word: m[1].trim(),
      reading: m[2].trim(),
      romaji: m[3].trim(),
      level,
      pos: [],
      meanings: m[4].split(',').map((s) => s.trim()).filter(Boolean),
      examples,
    });
  });

  return parsed;
}

function parseGrammarBlocks(text: string, level: CourseItem['level']): OpenJlptGrammarItem[] {
  const trimmed = (text || '').trim();
  if (!trimmed.startsWith('•')) return [];
  const rawBlocks = trimmed.split(/\n{2,}(?=•\s*)/);
  const parsed: OpenJlptGrammarItem[] = [];

  rawBlocks.forEach((block, idx) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length || !lines[0].startsWith('•')) return;
    // Skip vocab-core style lines like "• word [reading / romaji] — meaning"
    if (/^•\s*[^—\n]+\[[^\]]+\]\s*—/.test(lines[0])) return;

    const header = lines[0].replace(/^•\s*/, '');
    const dashParts = header.split(/\s+—\s+/);
    const patternPart = dashParts[0] || header;
    const meaning = dashParts.slice(1).join(' — ');
    if (!meaning) return;

    let pattern = patternPart;
    let romaji: string | undefined;
    const romMatch = patternPart.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
    if (romMatch) {
      pattern = romMatch[1].trim();
      romaji = romMatch[2].trim();
    }

    let formation: string | undefined;
    let notes: string | undefined;
    const examples: { ja: string; furigana?: string; en: string }[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('Formation:')) {
        formation = line.replace(/^Formation:\s*/, '').trim();
      } else if (line.startsWith('Note:')) {
        notes = line.replace(/^Note:\s*/, '').trim();
      } else if (line.startsWith('Example:')) {
        const jp = line.replace(/^Example:\s*/, '').trim();
        let en = '';
        if (
          i + 1 < lines.length &&
          !lines[i + 1].startsWith('Example:') &&
          !lines[i + 1].startsWith('Formation:') &&
          !lines[i + 1].startsWith('Note:')
        ) {
          en = lines[i + 1].trim();
          i++;
        }
        examples.push({ ja: jp.replace(/\{([^|{}]+)\|[^|{}]+\}/g, '$1'), furigana: jp, en });
      }
    }

    parsed.push({
      id: `parsed-gram-${idx}`,
      pattern,
      romaji,
      level,
      meaning,
      formation,
      notes,
      examples,
    });
  });

  return parsed;
}

interface CoursePlayerProps {
  course: CourseItem;
  initialLessonId?: string | null;
  completedLessons: Record<string, boolean>;
  isBookmarked: boolean;
  onBack: () => void;
  onToggleBookmark: (courseId: string) => void;
  onToggleLessonComplete: (courseId: string, lessonId: string) => void;
  onOpenFlashcards: () => void;
  onOpenDuckHunt: () => void;
  onOpenExam: () => void;
  onOpenStudio: (target?: StudioTarget) => void;
  layoutMode?: 'mobile' | 'desktop';
}

export const CoursePlayer: React.FC<CoursePlayerProps> = ({
  course,
  initialLessonId,
  completedLessons,
  isBookmarked,
  onBack,
  onToggleBookmark,
  onToggleLessonComplete,
  onOpenFlashcards,
  onOpenDuckHunt,
  onOpenExam,
  onOpenStudio,
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const [activeLessonId, setActiveLessonId] = useState<string>(
    initialLessonId || course.lessons[0]?.id || ''
  );
  const [mobileLessonOpen, setMobileLessonOpen] = useState<boolean>(Boolean(initialLessonId));
  const [subTab, setSubTab] = useState<'lessons' | 'practices'>('lessons');
  const [sectionIndex, setSectionIndex] = useState<number>(0);
  const [materialPickerOpen, setMaterialPickerOpen] = useState<boolean>(false);
  const [lookupTerm, setLookupTerm] = useState<string>('');
  const [lookupKind, setLookupKind] = useState<'pattern' | 'kanji' | 'kana'>('kanji');
  const [lookupGrammar, setLookupGrammar] = useState<OpenJlptGrammarItem | null>(null);
  const [lookupGrammarMatches, setLookupGrammarMatches] = useState<OpenJlptGrammarItem[]>([]);
  const [lookupKanjiChars, setLookupKanjiChars] = useState<string[]>([]);
  const [lookupSelectedChar, setLookupSelectedChar] = useState<string>('');
  const [lookupJukugo, setLookupJukugo] = useState<(JukugoEntry & { exactMatch?: boolean })[]>([]);
  const [lookupVocab, setLookupVocab] = useState<OpenJlptVocabItem[]>([]);
  const [lookupJmdict, setLookupJmdict] = useState<JmdictEntry[]>([]);
  const [lookupComputedReading, setLookupComputedReading] = useState<string>('');
  const [lookupKanji, setLookupKanji] = useState<KanjiEntry | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupCharLoading, setLookupCharLoading] = useState(false);
  const containerTopRef = useRef<HTMLDivElement | null>(null);
  const pageBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleSelectLookupChar = async (ch: string) => {
    setLookupSelectedChar(ch);
    setLookupCharLoading(true);
    try {
      const detail = await openSourceApi.getKanjiDetail(ch).catch(() => null);
      setLookupKanji(detail);
    } finally {
      setLookupCharLoading(false);
    }
  };

  const handleStepLookupChar = (delta: -1 | 1) => {
    if (lookupKanjiChars.length <= 1) return;
    const currentIdx = Math.max(0, lookupKanjiChars.indexOf(lookupSelectedChar));
    const nextIdx = currentIdx + delta;
    if (nextIdx < 0 || nextIdx >= lookupKanjiChars.length) return;
    void handleSelectLookupChar(lookupKanjiChars[nextIdx]);
  };

  const handleInspectHighlight = async (
    rawTerm: string,
    kind: 'pattern' | 'kanji' | 'kana',
    grammarCtx?: OpenJlptGrammarItem
  ) => {
    const trimmed = rawTerm.trim();
    if (!trimmed) return;
    setLookupTerm(trimmed);
    setLookupKind(kind);

    // Compute special number + counter reading if applicable (e.g. 8月 -> はちがつ)
    const numCounterMatch = trimmed.match(
      /^([0-9０-９,]+)(時間|日間|年間|分間|週間|か月|ヶ月|カ月|[\u3400-\u4dbf\u4e00-\u9faf]+|つ)$/
    );
    const numCounterReading = numCounterMatch
      ? getNumberCounterReading(numCounterMatch[1], numCounterMatch[2])
      : null;
    setLookupComputedReading(numCounterReading || '');
    speakJapanese(numCounterReading || trimmed);

    if (kind === 'pattern' && grammarCtx) {
      setLookupGrammar(grammarCtx);
      setLookupGrammarMatches([]);
      setLookupKanjiChars([]);
      setLookupSelectedChar('');
      setLookupJukugo([]);
      setLookupVocab([]);
      setLookupJmdict([]);
      setLookupKanji(null);
      setLookupLoading(false);
      return;
    }

    setLookupGrammar(null);
    setLookupGrammarMatches([]);
    const kanjiChars = Array.from(
      new Set(Array.from(trimmed).filter((c) => COURSE_KANJI_CHAR_RE.test(c)))
    );
    const kanjiVariant = expandKanjiNumberVariant(trimmed);
    const primaryRun = trimmed.match(/[\u3400-\u4dbf\u4e00-\u9faf]+/)?.[0] || trimmed;
    const vocabQuery = kanjiVariant || primaryRun;

    setLookupKanjiChars(kanjiChars);
    setLookupSelectedChar(kanjiChars[0] || '');
    setLookupJukugo([]);
    setLookupVocab([]);
    setLookupJmdict([]);
    setLookupKanji(null);
    setLookupLoading(true);

    try {
      const [jukugoRes, vocabRes, detailRes] = await Promise.all([
        kanjiChars.length > 0
          ? openSourceApi.getJukugo(kanjiVariant || primaryRun).catch(() => ({ items: [] }))
          : Promise.resolve({ items: [] }),
        openSourceApi.getVocab('ALL', vocabQuery, 6, 0).catch(() => ({ items: [] })),
        kanjiChars[0]
          ? openSourceApi.getKanjiDetail(kanjiChars[0]).catch(() => null)
          : Promise.resolve(null),
      ]);

      let vocabItems = vocabRes.items || [];
      let jmdictItems: JmdictEntry[] = [];
      let grammarItems: OpenJlptGrammarItem[] = [];

      // If no JLPT vocab match (common for kana words like この / おもしろい or particles), also query JMdict & Grammar
      if (vocabItems.length === 0 || kind === 'kana') {
        const [jmRes, grRes] = await Promise.all([
          openSourceApi.searchJmdict(vocabQuery).catch(() => ({ items: [] })),
          kind === 'kana'
            ? openSourceApi.getGrammar('ALL', trimmed, 3, 0).catch(() => ({ items: [] }))
            : Promise.resolve({ items: [] }),
        ]);
        jmdictItems = jmRes.items || [];
        grammarItems = grRes.items || [];
      }

      // Secondary fallback for number+kanji using raw reading (e.g. はちがつ) if kanji variant returned nothing
      if (vocabItems.length === 0 && jmdictItems.length === 0 && numCounterReading) {
        const jmByReading = await openSourceApi
          .searchJmdict(numCounterReading)
          .catch(() => ({ items: [] }));
        jmdictItems = jmByReading.items || [];
      }

      setLookupJukugo(jukugoRes.items || []);
      setLookupVocab(vocabItems);
      setLookupJmdict(jmdictItems);
      setLookupGrammarMatches(grammarItems);
      setLookupKanji(detailRes);
    } finally {
      setLookupLoading(false);
    }
  };

  useEffect(() => {
    setActiveLessonId(initialLessonId || course.lessons[0]?.id || '');
    setMobileLessonOpen(Boolean(initialLessonId));
    setSubTab('lessons');
    setSectionIndex(0);
    setMaterialPickerOpen(false);
  }, [course.id, initialLessonId, course.lessons]);

  const activeIndex = Math.max(
    0,
    course.lessons.findIndex((l) => l.id === activeLessonId)
  );
  const activeLesson: LessonItem | undefined = course.lessons[activeIndex] || course.lessons[0];
  const prevLesson = activeIndex > 0 ? course.lessons[activeIndex - 1] : undefined;
  const nextLesson =
    activeIndex >= 0 && activeIndex < course.lessons.length - 1
      ? course.lessons[activeIndex + 1]
      : undefined;

  const completedCount = course.lessons.filter((l) => completedLessons[l.id]).length;
  const progressPct = course.lessons.length
    ? Math.round((completedCount / course.lessons.length) * 100)
    : 0;

  const lessonSections: ParsedLessonSection[] = useMemo(
    () => buildLessonSections(activeLesson, course.level),
    [activeLesson, course.level]
  );

  const safeSectionIndex =
    lessonSections.length > 0 ? Math.min(sectionIndex, lessonSections.length - 1) : 0;
  const activeSection = lessonSections[safeSectionIndex];
  const isLastSection = safeSectionIndex >= lessonSections.length - 1;
  const visibleMedia = useMemo(
    () =>
      activeLesson
        ? activeLesson.media.filter((m) => mediaMatchesSection(m, activeSection))
        : [],
    [activeLesson, activeSection]
  );

  useEffect(() => {
    const activeBtn = pageBtnRefs.current[safeSectionIndex];
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [safeSectionIndex, activeLesson?.id]);

  const scrollToTop = () => {
    containerTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openLesson = (lessonId: string) => {
    setActiveLessonId(lessonId);
    setSectionIndex(0);
    setMaterialPickerOpen(false);
    if (isMobile) {
      setMobileLessonOpen(true);
    }
    scrollToTop();
  };

  const goToSection = (idx: number) => {
    if (!lessonSections.length) return;
    const clamped = Math.max(0, Math.min(idx, lessonSections.length - 1));
    setSectionIndex(clamped);
    setMaterialPickerOpen(false);
  };

  const handleNextStep = () => {
    if (!activeLesson) return;
    if (!isLastSection) {
      goToSection(safeSectionIndex + 1);
      return;
    }
    if (!completedLessons[activeLesson.id]) {
      onToggleLessonComplete(course.id, activeLesson.id);
    }
    if (nextLesson) {
      openLesson(nextLesson.id);
    }
  };

  const handleEditCurrentLesson = (lesson: LessonItem, index: number) => {
    onOpenStudio({
      courseId: course.id,
      lessonId: lesson.id,
      lessonIndex: index,
      lessonTitle: lesson.title,
      level: course.level,
      isOpenJlpt: course.coverType === 'openjlpt',
      sectionId: activeSection?.sectionKey,
      sectionLabel: activeSection?.label,
    });
  };

  const getLessonMetaLine = (lesson: LessonItem) => {
    const parts = [lesson.duration];
    if (lesson.grammarItems?.length) {
      parts.push(`${lesson.grammarItems.length} grammar`);
    } else if (lesson.vocabItems?.length) {
      parts.push(`${lesson.vocabItems.length} vocab`);
    }
    parts.push(`${lesson.media.length} media`);
    return parts.join(' · ');
  };

  const lessonListBlock = (
    <div className="space-y-2.5">
      {course.lessons.map((lesson, idx) => {
        const isDone = Boolean(completedLessons[lesson.id]);
        const isActive = activeLesson?.id === lesson.id;
        return (
          <div
            key={lesson.id}
            onClick={() => openLesson(lesson.id)}
            className={`rounded-2xl p-3.5 border cursor-pointer flex items-center justify-between gap-3 transition-colors ${
              !isMobile && isActive
                ? 'bg-amber-50/80 border-[#FFD21E]'
                : 'bg-white border-zinc-200 hover:border-zinc-300'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono text-xs font-bold tabular-nums shrink-0 ${
                  isDone ? 'bg-emerald-100 text-emerald-700' : 'bg-zinc-100 text-zinc-800'
                }`}
              >
                {isDone ? <Check className="w-4 h-4" /> : String(idx + 1).padStart(2, '0')}
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-zinc-900 truncate">
                  {lesson.title}
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                  {getLessonMetaLine(lesson)}
                </div>
              </div>
            </div>

            {isMobile ? (
              <div className="w-10 h-10 rounded-full bg-[#FFD21E] text-zinc-900 flex items-center justify-center shrink-0 shadow-xs">
                <ChevronRight className="w-4 h-4" />
              </div>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleLessonComplete(course.id, lesson.id);
                }}
                title={isDone ? 'Completed' : 'Mark Complete'}
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  isDone
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#FFD21E] text-zinc-900 hover:bg-amber-400'
                }`}
              >
                {isDone ? <Check className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );

  const activeLessonBlock = activeLesson ? (
    <div
      className={
        isMobile
          ? 'bg-white px-4 pt-3 pb-2 space-y-3'
          : 'bg-white rounded-2xl p-4 sm:p-6 border border-zinc-200 space-y-4'
      }
    >
      {/* Hide red-highlighted unit header block on mobile inside-lesson view */}
      {!isMobile && (
        <div className="space-y-2 border-b border-zinc-100 pb-3.5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-zinc-500">
            <span>
              Unit {String(activeIndex + 1).padStart(2, '0')} of{' '}
              {String(course.lessons.length).padStart(2, '0')} · JLPT {course.level} ·{' '}
              {activeLesson.duration}
            </span>
            {activeLesson.openJlptRef && (
              <span className="text-[11px] font-semibold text-amber-700">OpenJLPT</span>
            )}
          </div>
          <h2 className="text-base sm:text-xl font-bold text-zinc-900 leading-snug">
            {activeLesson.title}
          </h2>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => speakJapanese(activeLesson.contentText.slice(0, 300))}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Volume2 className="w-4 h-4" />
              <span>Listen</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleLessonComplete(course.id, activeLesson.id)}
              className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
                completedLessons[activeLesson.id]
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#FFD21E] text-zinc-900 hover:bg-amber-400'
              }`}
            >
              {completedLessons[activeLesson.id] && <Check className="w-3.5 h-3.5" />}
              <span>{completedLessons[activeLesson.id] ? 'Completed' : 'Mark Done'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleEditCurrentLesson(activeLesson, activeIndex)}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <PenSquare className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          </div>
        </div>
      )}

      {!isMobile && visibleMedia.length > 0 && (
        <div className="space-y-3">
          {visibleMedia.map((m) => (
            <MediaRenderer key={m.id} item={m} />
          ))}
        </div>
      )}

      {/* Single active material section so the video player stays in view */}
      {activeSection?.kind === 'grammar' && (() => {
        const g = activeSection.item;
        const particleHighlights = extractGrammarHighlights(g.pattern);
        return (
          <div className="rounded-2xl border border-zinc-200 bg-[#FAF9F5] p-3.5 sm:p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="jp-font text-base sm:text-lg font-bold text-zinc-950">
                  {g.pattern}{' '}
                  {g.romaji && (
                    <span className="font-sans text-xs font-medium text-amber-700">
                      ({g.romaji})
                    </span>
                  )}
                </div>
                <div className="text-xs sm:text-sm text-zinc-700 font-medium mt-0.5">
                  {g.meaning}
                </div>
              </div>
              <button
                type="button"
                onClick={() => speakJapanese(g.examples?.[0]?.ja || g.pattern)}
                className="p-2 rounded-lg bg-white border border-zinc-200 text-zinc-700 hover:bg-[#FFD21E] shrink-0"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
            {g.formation && (
              <div className="text-xs text-zinc-600 font-mono bg-white px-2.5 py-1.5 rounded-lg border border-zinc-200/80">
                {g.formation}
              </div>
            )}
            {g.examples?.map((ex, ei) => (
              <div
                key={ei}
                className="pt-2.5 border-t border-zinc-200/70 flex items-start justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <FuriganaText
                    text={ex.furigana || ex.ja}
                    highlightPatterns={particleHighlights}
                    highlightKanji
                    onHighlightClick={(term, kind) => void handleInspectHighlight(term, kind, g)}
                  />
                  <SentenceRomaji text={ex.furigana || ex.ja} />
                  {ex.en && <p className="text-xs text-zinc-500 mt-0.5">{ex.en}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => speakJapanese(ex.ja)}
                  title="Listen to this sentence"
                  aria-label="Listen to this sentence"
                  className="w-8 h-8 rounded-xl bg-white border border-zinc-200 hover:bg-[#FFD21E] text-zinc-700 flex items-center justify-center shrink-0 mt-1 transition-colors"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {g.notes && (
              <div className="pt-2 border-t border-zinc-200/70 text-xs text-zinc-600 leading-relaxed">
                <span className="font-bold text-zinc-800">Note: </span>
                {g.notes}
              </div>
            )}
            <div className="text-[11px] text-zinc-400 pt-0.5">
              Tap any word, particle, or kanji to see its meaning
            </div>
          </div>
        );
      })()}

      {activeSection?.kind === 'grammar' && (() => {
        const speakingItems = (activeSection.item.examples || [])
          .filter((ex) => ex.ja && /[\u3040-\u30ff\u4e00-\u9faf]/.test(ex.ja))
          .map((ex, ei, arr) => ({
            id: `${activeLesson.id}-g-${activeSection.item.id || safeSectionIndex}-${ei}`,
            ja: ex.ja,
            furigana: ex.furigana,
            en: ex.en,
            label: `${activeSection.item.pattern} · Contoh ${ei + 1}/${arr.length}`,
          }));
        if (speakingItems.length === 0) return null;
        return (
          <SpeakingPracticeCard
            lessonKey={`${activeLesson.id}-grammar-${activeSection.item.id || safeSectionIndex}`}
            title={`Latihan Bicara · JLPT ${course.level}`}
            items={speakingItems}
          />
        );
      })()}

      {activeSection?.kind === 'vocab' && (() => {
        const v = activeSection.item;
        return (
          <div className="rounded-2xl border border-zinc-200 bg-[#FAF9F5] p-3.5 sm:p-4 flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-baseline gap-2">
                <button
                  type="button"
                  onClick={() => void handleInspectHighlight(v.word, 'kanji')}
                  className="jp-font font-bold text-base sm:text-lg text-[#C2410C] underline decoration-amber-400/80 decoration-2 underline-offset-4 hover:bg-[#FFF7D6] rounded px-0.5 transition-colors cursor-pointer"
                >
                  {v.word}
                </button>
                {v.reading && (
                  <span className="jp-font text-xs sm:text-sm text-zinc-600">{v.reading}</span>
                )}
                {v.romaji && (
                  <span className="text-xs font-medium text-amber-700">[{v.romaji}]</span>
                )}
              </div>
              <div className="text-xs sm:text-sm text-zinc-700 font-medium">
                {v.meanings.join(', ')}
              </div>
              {v.examples?.map((ex, ei) => (
                <div
                  key={ei}
                  className="pt-2 border-t border-zinc-200/70 flex items-start justify-between gap-2.5"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <FuriganaText
                      text={ex.furigana || ex.ja}
                      highlightPatterns={[v.word]}
                      highlightKanji
                      onHighlightClick={(term, kind) => void handleInspectHighlight(term, kind)}
                    />
                    <SentenceRomaji text={ex.furigana || ex.ja} />
                    {ex.en && <div className="text-xs text-zinc-500 mt-0.5">{ex.en}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() => speakJapanese(ex.ja)}
                    title="Listen to this sentence"
                    aria-label="Listen to this sentence"
                    className="w-8 h-8 rounded-xl bg-white border border-zinc-200 hover:bg-[#FFD21E] text-zinc-700 flex items-center justify-center shrink-0 mt-1 transition-colors"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => speakJapanese(v.reading || v.word)}
              className="p-2 rounded-lg bg-white border border-zinc-200 hover:bg-[#FFD21E] text-zinc-700 shrink-0"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>
        );
      })()}

      {activeSection?.kind === 'vocab' && (() => {
        const v = activeSection.item;
        const exampleItems = (v.examples || [])
          .filter((ex) => ex.ja && /[\u3040-\u30ff\u4e00-\u9faf]/.test(ex.ja))
          .map((ex, ei, arr) => ({
            id: `${activeLesson.id}-v-${v.id || safeSectionIndex}-ex-${ei}`,
            ja: ex.ja,
            furigana: ex.furigana,
            en: ex.en,
            label: `${v.word} · Contoh ${ei + 1}/${arr.length}`,
          }));
        const fallbackWordItem =
          v.word && /[\u3040-\u30ff\u4e00-\u9faf]/.test(v.word)
            ? [
                {
                  id: `${activeLesson.id}-v-${v.id || safeSectionIndex}-word`,
                  ja: v.word,
                  furigana:
                    v.reading && /[\u4e00-\u9faf]/.test(v.word)
                      ? `{${v.word}|${v.reading}}`
                      : v.word,
                  en: v.meanings.join(', '),
                  label: `Kosakata · ${course.level}`,
                },
              ]
            : [];
        const speakingItems = exampleItems.length > 0 ? exampleItems : fallbackWordItem;
        if (speakingItems.length === 0) return null;
        return (
          <SpeakingPracticeCard
            lessonKey={`${activeLesson.id}-vocab-${v.id || safeSectionIndex}`}
            title={`Latihan Bicara · JLPT ${course.level}`}
            items={speakingItems}
          />
        );
      })()}

      {activeLesson.id === KANA_INTRO_LESSON_ID ? (
        <KanaBlueprintIntro
          layoutMode={layoutMode}
          onStartFirstLesson={() => {
            if (!completedLessons[activeLesson.id]) {
              onToggleLessonComplete(course.id, activeLesson.id);
            }
            if (nextLesson) {
              openLesson(nextLesson.id);
            }
          }}
        />
      ) : KANA_LESSON_META_MAP.has(activeLesson.id) ? (
        <KanaLessonPlayer
          meta={KANA_LESSON_META_MAP.get(activeLesson.id)!}
          isCompleted={Boolean(completedLessons[activeLesson.id])}
          hasNextLesson={Boolean(nextLesson)}
          layoutMode={layoutMode}
          onCompleteAndNext={() => {
            if (!completedLessons[activeLesson.id]) {
              onToggleLessonComplete(course.id, activeLesson.id);
            }
            if (nextLesson) {
              openLesson(nextLesson.id);
            }
          }}
        />
      ) : activeSection?.kind === 'text' && (
        <div className="rounded-2xl bg-[#FAF9F5] border border-zinc-200 p-4">
          <FuriganaText
            text={activeSection.text}
            highlightKanji
            onHighlightClick={(term, kind) => void handleInspectHighlight(term, kind)}
          />
        </div>
      )}

      {/* Section Pagination & Material Jump Picker */}
      <div className="pt-3 border-t border-zinc-100 space-y-2.5">
        {lessonSections.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {lessonSections.map((sec, idx) => {
              const isCurrent = idx === safeSectionIndex;
              const hasMedia = activeLesson
                ? sectionHasDedicatedMedia(activeLesson.media, sec)
                : false;
              return (
                <button
                  key={sec.id}
                  ref={(el) => {
                    pageBtnRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => goToSection(idx)}
                  title={hasMedia ? `${sec.label} · has media` : sec.label}
                  className={`relative min-w-[30px] h-7 px-2 rounded-lg text-[11px] font-bold tabular-nums shrink-0 transition-colors ${
                    isCurrent
                      ? 'bg-[#FFD21E] text-zinc-950'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                  }`}
                >
                  {idx + 1}
                  {hasMedia && (
                    <span
                      className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-[#C2410C]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="relative flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={safeSectionIndex === 0 && !prevLesson}
            onClick={() => {
              if (safeSectionIndex > 0) {
                goToSection(safeSectionIndex - 1);
              } else if (prevLesson) {
                openLesson(prevLesson.id);
              }
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{safeSectionIndex === 0 && prevLesson ? 'Prev Unit' : 'Prev'}</span>
          </button>

          {lessonSections.length > 1 ? (
            <button
              type="button"
              onClick={() => setMaterialPickerOpen((v) => !v)}
              className="min-h-[42px] flex-1 max-w-[180px] px-3 py-2 rounded-xl bg-[#FFFDF5] border border-amber-200/90 hover:border-[#FFD21E] text-zinc-900 text-xs font-bold tabular-nums flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>
                {safeSectionIndex + 1} / {lessonSections.length}
              </span>
              <ChevronUp
                className={`w-3.5 h-3.5 text-amber-700 transition-transform ${
                  materialPickerOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          ) : (
            <span className="text-xs font-semibold text-zinc-500 tabular-nums">
              Unit {activeIndex + 1} / {course.lessons.length}
            </span>
          )}

          <button
            type="button"
            onClick={handleNextStep}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              isLastSection && !nextLesson && completedLessons[activeLesson.id]
                ? 'bg-emerald-600 text-white'
                : 'bg-[#FFD21E] hover:bg-amber-400 text-zinc-950'
            }`}
          >
            {isLastSection && !nextLesson && completedLessons[activeLesson.id] ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Completed</span>
              </>
            ) : (
              <>
                <span>
                  {isLastSection ? (nextLesson ? 'Next Unit' : 'Complete') : 'Next'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>

          {/* Material List Popover (replaces number dropdown) */}
          {materialPickerOpen && lessonSections.length > 1 && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setMaterialPickerOpen(false)}
              />
              <div className="absolute bottom-[calc(100%+10px)] left-0 right-0 z-50 bg-white border border-zinc-200 rounded-2xl shadow-xl overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-zinc-100 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-zinc-900">Jump to Material</div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      {lessonSections[0]?.label} → {lessonSections[lessonSections.length - 1]?.label}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMaterialPickerOpen(false)}
                    className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 shrink-0"
                    aria-label="Close material list"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-zinc-100 p-1.5">
                  {lessonSections.map((sec, idx) => {
                    const isCurrent = idx === safeSectionIndex;
                    const hasMedia = activeLesson
                      ? sectionHasDedicatedMedia(activeLesson.media, sec)
                      : false;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => goToSection(idx)}
                        className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center gap-2.5 transition-colors ${
                          isCurrent
                            ? 'bg-[#FFF7D6] text-zinc-950'
                            : 'hover:bg-[#FAF9F5] text-zinc-800'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono text-[10px] font-bold tabular-nums shrink-0 ${
                            isCurrent
                              ? 'bg-[#FFD21E] text-zinc-950'
                              : 'bg-zinc-100 text-zinc-600'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="jp-font text-xs font-bold truncate">{sec.label}</div>
                          {sec.sublabel && (
                            <div className="text-[11px] text-zinc-500 truncate">{sec.sublabel}</div>
                          )}
                        </div>
                        {hasMedia && (
                          <Film
                            className="w-3.5 h-3.5 text-[#C2410C] shrink-0"
                            aria-label="Has attached media"
                          />
                        )}
                        {isCurrent && <Check className="w-3.5 h-3.5 text-amber-700 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {!isMobile && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-zinc-500">
          <span className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            <span>
              {course.coverType === 'openjlpt' ? 'OpenJLPT Live Dataset' : 'Studio Course'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => handleEditCurrentLesson(activeLesson, activeIndex)}
            className="font-semibold text-amber-700 hover:underline flex items-center gap-1"
          >
            <PenSquare className="w-3.5 h-3.5" />
            <span>Edit this lesson in CMS Studio</span>
          </button>
        </div>
      )}
    </div>
  ) : null;

  return (
    <div
      ref={containerTopRef}
      className={isMobile ? 'bg-white min-h-full' : 'space-y-6 pb-8'}
    >
      {/* Top Bar (+ sticky Video Player wrapper on mobile inside-lesson scroll) */}
      <div
        className={
          isMobile && mobileLessonOpen
            ? 'sticky top-0 z-20 bg-white border-b border-zinc-100 px-4 pt-3 pb-3 space-y-2.5'
            : `flex items-center justify-between gap-3 ${isMobile ? 'px-4 pt-3 pb-2 bg-white' : ''}`
        }
      >
        <div className={isMobile && mobileLessonOpen ? 'flex items-center justify-between gap-3' : 'contents'}>
          {isMobile && mobileLessonOpen ? (
            <button
              type="button"
              onClick={() => {
                setMobileLessonOpen(false);
                setMaterialPickerOpen(false);
                scrollToTop();
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-white border border-zinc-200 text-zinc-900 hover:bg-zinc-50 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>All Lessons</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] px-3.5 rounded-xl bg-white border border-zinc-200 text-zinc-800 hover:bg-zinc-50 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleBookmark(course.id)}
            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              isBookmarked
                ? 'bg-[#FFD21E] border-[#FFD21E] text-zinc-900'
                : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-zinc-900' : ''}`} />
            <span>{isBookmarked ? 'Saved' : 'Save'}</span>
          </button>
        </div>

        {isMobile && mobileLessonOpen && activeLesson && visibleMedia.length > 0 && (
          <div className="space-y-2.5">
            {visibleMedia.map((m) => (
              <MediaRenderer key={m.id} item={m} />
            ))}
          </div>
        )}
      </div>

      {isMobile ? (
        mobileLessonOpen && activeLesson ? (
          /* Mobile Inside-Lesson View: Edge-to-edge white, video pinned sticky at top, paginated sections */
          <div>{activeLessonBlock}</div>
        ) : (
          /* Mobile Course Overview & Lesson Picker */
          <div className="p-4 space-y-4">
            <div className="bg-white rounded-3xl p-4 border border-zinc-200 space-y-3">
              <div className="flex items-start gap-3">
                <CourseThumbnail course={course} variant="square-md" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between text-xs text-zinc-500">
                    <span className="font-bold text-zinc-900">JLPT {course.level}</span>
                    <span className="tabular-nums">
                      {completedCount}/{course.lessons.length} · {progressPct}%
                    </span>
                  </div>
                  <h1 className="text-lg font-bold text-zinc-900 leading-snug">{course.title}</h1>
                </div>
              </div>
              <p className="text-xs text-zinc-600 leading-relaxed">{course.description}</p>
              <div className="w-full h-2 rounded-full bg-zinc-100 overflow-hidden">
                <div className="h-full bg-[#FFD21E]" style={{ width: `${progressPct}%` }} />
              </div>
              {activeLesson && (
                <button
                  type="button"
                  onClick={() => openLesson(activeLesson.id)}
                  className="w-full py-2.5 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-zinc-950" />
                  <span>Open {activeLesson.title.split(':')[0]}</span>
                </button>
              )}
            </div>

            <div className="flex gap-1 p-1 bg-zinc-100 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setSubTab('lessons')}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold ${
                  subTab === 'lessons' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                }`}
              >
                Lessons ({course.lessons.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('practices')}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold ${
                  subTab === 'practices' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                }`}
              >
                Practices
              </button>
            </div>

            {subTab === 'lessons' ? (
              lessonListBlock
            ) : (
              <div className="bg-white rounded-2xl p-4 border border-zinc-200 space-y-3">
                <h3 className="font-bold text-sm text-zinc-900">Practice {course.level}</h3>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={onOpenFlashcards}
                    className="w-full py-2.5 rounded-xl bg-[#FFD21E] text-zinc-900 text-xs font-bold"
                  >
                    Open {course.level} Kanji Cards
                  </button>
                  <button
                    type="button"
                    onClick={onOpenDuckHunt}
                    className="w-full py-2.5 rounded-xl bg-zinc-900 text-white text-xs font-bold"
                  >
                    Play Duck Hunt
                  </button>
                  <button
                    type="button"
                    onClick={onOpenExam}
                    className="w-full py-2.5 rounded-xl bg-zinc-100 text-zinc-800 text-xs font-bold"
                  >
                    Take {course.level} Exam
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      ) : (
        /* Spacious Desktop 2-Column Split */
        <div className="grid grid-cols-12 gap-6 items-start">
          <div className="col-span-5 space-y-5">
            <div className="bg-white rounded-2xl p-5 border border-zinc-200 space-y-4">
              <div className="flex items-start gap-3.5">
                <CourseThumbnail course={course} variant="square-md" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-zinc-500">
                    <span className="font-semibold text-zinc-800">JLPT {course.level}</span>
                    <span className="tabular-nums">
                      {completedCount}/{course.lessons.length} units · {progressPct}%
                    </span>
                  </div>
                  <h1 className="text-xl font-bold text-zinc-900 leading-snug">{course.title}</h1>
                  <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-2">
                    <span>{course.mentorName}</span>
                    <span>·</span>
                    <span>{course.lessons.length} Lessons</span>
                    <span>·</span>
                    <span>{course.duration}</span>
                  </div>
                </div>
              </div>
              <p className="text-sm text-zinc-600 leading-relaxed">{course.description}</p>
              <div className="w-full h-2 rounded-full bg-zinc-100 overflow-hidden">
                <div className="h-full bg-[#FFD21E]" style={{ width: `${progressPct}%` }} />
              </div>
            </div>

            <div className="flex gap-1 p-1 bg-zinc-100 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setSubTab('lessons')}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold ${
                  subTab === 'lessons' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                }`}
              >
                Lessons ({course.lessons.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTab('practices')}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold ${
                  subTab === 'practices' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                }`}
              >
                {course.level} Drills
              </button>
            </div>

            {subTab === 'lessons' ? (
              lessonListBlock
            ) : (
              <div className="bg-white rounded-2xl p-5 border border-zinc-200 space-y-3">
                <h3 className="font-bold text-sm text-zinc-900">
                  Practice JLPT {course.level} Materials
                </h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onOpenFlashcards}
                    className="px-4 py-2 rounded-xl bg-[#FFD21E] text-zinc-900 text-xs font-semibold"
                  >
                    Open {course.level} Kanji Cards
                  </button>
                  <button
                    type="button"
                    onClick={onOpenDuckHunt}
                    className="px-4 py-2 rounded-xl bg-zinc-900 text-white text-xs font-semibold"
                  >
                    Play Duck Hunt
                  </button>
                  <button
                    type="button"
                    onClick={onOpenExam}
                    className="px-4 py-2 rounded-xl bg-zinc-100 text-zinc-800 text-xs font-semibold"
                  >
                    Take {course.level} Exam
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="col-span-7">{activeLessonBlock}</div>
        </div>
      )}

      {/* Theatre-style Tap-to-Inspect Meaning Modal */}
      {lookupTerm && (
        <div
          className="fixed inset-0 z-50 bg-zinc-950/40 flex items-end sm:items-center justify-center p-3 sm:p-4"
          onClick={() => setLookupTerm('')}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl border border-zinc-200 shadow-2xl overflow-hidden max-h-[80vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-100 flex items-center justify-between gap-2 bg-[#FAF9F5]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`jp-font text-xl font-extrabold px-2 py-0.5 rounded-xl shrink-0 ${
                    lookupKind === 'pattern'
                      ? 'bg-blue-50 text-[#1D4ED8] border border-blue-200'
                      : lookupKind === 'kana'
                      ? 'bg-zinc-100 text-zinc-900 border border-zinc-200'
                      : 'bg-[#FFF7D6] text-[#C2410C] border border-amber-200'
                  }`}
                >
                  {lookupTerm}
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
                    {lookupKind === 'pattern'
                      ? 'Grammar Particle / Pattern'
                      : lookupKind === 'kana'
                      ? 'Word Meaning'
                      : 'Kanji & Word Meaning'}
                  </div>
                  {lookupComputedReading && (
                    <div className="text-xs font-semibold text-amber-700 truncate">
                      <span className="jp-font">{lookupComputedReading}</span>
                      <span className="text-zinc-400 mx-1">·</span>
                      <span className="italic">{kanaToRomaji(lookupComputedReading)}</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => speakJapanese(lookupComputedReading || lookupTerm)}
                  className="p-2 rounded-xl bg-[#FFD21E] text-zinc-950 hover:bg-amber-400"
                  title="Listen"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLookupTerm('')}
                  className="p-2 rounded-xl bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                  aria-label="Close meaning popup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto">
              {lookupKind === 'pattern' && lookupGrammar ? (
                <div className="space-y-2.5">
                  <div className="rounded-2xl bg-blue-50/70 border border-blue-200/80 p-3 space-y-1">
                    <div className="jp-font text-base font-bold text-[#1D4ED8]">
                      {lookupGrammar.pattern}{' '}
                      {lookupGrammar.romaji && (
                        <span className="font-sans text-xs font-semibold text-blue-700/80">
                          ({lookupGrammar.romaji})
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-zinc-900">{lookupGrammar.meaning}</div>
                  </div>
                  {lookupGrammar.formation && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-extrabold uppercase tracking-wide text-zinc-500">
                        Formation
                      </div>
                      <div className="font-mono text-xs bg-[#FAF9F5] border border-zinc-200 rounded-xl px-3 py-2 text-zinc-800">
                        {lookupGrammar.formation}
                      </div>
                    </div>
                  )}
                  {lookupGrammar.notes && (
                    <div className="text-xs text-zinc-600 leading-relaxed bg-[#FAF9F5] border border-zinc-200 rounded-xl p-3">
                      <span className="font-bold text-zinc-900">Note: </span>
                      {lookupGrammar.notes}
                    </div>
                  )}
                </div>
              ) : lookupLoading ? (
                <div className="py-8 text-center text-xs font-semibold text-zinc-500">
                  Looking up meaning for 「{lookupTerm}」...
                </div>
              ) : (
                <div className="space-y-3">
                  {/* 1. KANJI BREAKDOWN AT THE TOP + ANIMATED STROKE DRAW DEMO + ROUND ARROWS */}
                  {lookupKanjiChars.length > 0 &&
                    (() => {
                      const activeCharIdx = Math.max(
                        0,
                        lookupKanjiChars.indexOf(lookupSelectedChar || lookupKanjiChars[0])
                      );
                      const hasPrev = activeCharIdx > 0;
                      const hasNext = activeCharIdx < lookupKanjiChars.length - 1;
                      const multi = lookupKanjiChars.length > 1;
                      return (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-extrabold uppercase tracking-wide text-zinc-500">
                                Kanji Breakdown
                              </span>
                              {multi && (
                                <span className="text-[10px] font-bold text-amber-800 bg-[#FFF7D6] border border-amber-200 rounded-full px-2 py-0.5 tabular-nums">
                                  {activeCharIdx + 1} / {lookupKanjiChars.length}
                                </span>
                              )}
                            </div>
                            {multi && (
                              <div className="flex gap-1">
                                {lookupKanjiChars.map((ch) => (
                                  <button
                                    key={ch}
                                    type="button"
                                    onClick={() => void handleSelectLookupChar(ch)}
                                    className={`w-7 h-7 rounded-full jp-font text-sm font-bold border transition-colors cursor-pointer ${
                                      lookupSelectedChar === ch
                                        ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950 shadow-xs'
                                        : 'bg-white border-zinc-200 text-zinc-700 hover:border-amber-400'
                                    }`}
                                  >
                                    {ch}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {hasPrev && (
                              <button
                                type="button"
                                onClick={() => handleStepLookupChar(-1)}
                                aria-label="Previous kanji"
                                title="Previous kanji"
                                className="w-9 h-14 shrink-0 rounded-2xl bg-[#FFFDF5] hover:bg-[#FFD21E] border border-amber-200 hover:border-amber-400 text-zinc-950 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <ChevronLeft className="w-5 h-5 kanji-arrow-nudge-left" />
                              </button>
                            )}

                            <div className="flex-1 min-w-0 space-y-2">
                              {lookupCharLoading ? (
                                <div className="rounded-2xl bg-[#FFFDF5] border border-amber-200 p-4 text-xs text-zinc-500 text-center">
                                  Loading kanji details...
                                </div>
                              ) : lookupKanji ? (
                                <div className="rounded-2xl bg-[#FFFDF5] border border-amber-200 p-3 space-y-2">
                                  <div className="flex items-center gap-3">
                                    <div className="w-12 h-12 rounded-xl bg-white border border-amber-200 flex items-center justify-center jp-font text-2xl font-extrabold text-[#C2410C] shrink-0">
                                      {lookupKanji.kanji}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="text-sm font-bold text-zinc-950">
                                        {lookupKanji.meanings.slice(0, 4).join(', ')}
                                      </div>
                                      <div className="text-[11px] text-zinc-500">
                                        {lookupKanji.strokes ? `${lookupKanji.strokes} strokes` : ''}
                                        {lookupKanji.level ? ` · JLPT ${lookupKanji.level}` : ''}
                                      </div>
                                    </div>
                                  </div>
                                  {(lookupKanji.onReadings?.length > 0 ||
                                    lookupKanji.kunReadings?.length > 0) && (
                                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                                      {lookupKanji.onReadings?.length > 0 && (
                                        <div className="bg-white rounded-lg border border-zinc-200/80 px-2 py-1">
                                          <div className="text-[9px] font-bold uppercase text-zinc-400">
                                            On
                                          </div>
                                          <div className="jp-font font-semibold text-zinc-800 truncate">
                                            {lookupKanji.onReadings
                                              .slice(0, 3)
                                              .map((r) => r.kana)
                                              .join('・')}
                                          </div>
                                        </div>
                                      )}
                                      {lookupKanji.kunReadings?.length > 0 && (
                                        <div className="bg-white rounded-lg border border-zinc-200/80 px-2 py-1">
                                          <div className="text-[9px] font-bold uppercase text-zinc-400">
                                            Kun
                                          </div>
                                          <div className="jp-font font-semibold text-zinc-800 truncate">
                                            {lookupKanji.kunReadings
                                              .slice(0, 3)
                                              .map((r) => r.kana)
                                              .join('・')}
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              ) : null}

                              {/* Animated KanjiVG Stroke Order Demo right under Kanji Breakdown */}
                              <KanjiStrokeDemo char={lookupSelectedChar || lookupKanjiChars[0]} />
                            </div>

                            {hasNext && (
                              <button
                                type="button"
                                onClick={() => handleStepLookupChar(1)}
                                aria-label="Next kanji"
                                title="Next kanji"
                                className="w-9 h-14 shrink-0 rounded-2xl bg-[#FFFDF5] hover:bg-[#FFD21E] border border-amber-200 hover:border-amber-400 text-zinc-950 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <ChevronRight className="w-5 h-5 kanji-arrow-nudge-right" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                  {/* 2. VOCABULARY MATCH */}
                  {lookupVocab.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-extrabold uppercase tracking-wide text-zinc-500">
                        Vocabulary Match
                      </div>
                      {lookupVocab.slice(0, 3).map((v) => (
                        <div
                          key={v.id}
                          className="rounded-xl bg-[#FAF9F5] border border-zinc-200 px-3 py-2 space-y-0.5"
                        >
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="jp-font text-sm font-bold text-zinc-950">{v.word}</span>
                            {v.reading && (
                              <span className="jp-font text-xs text-amber-700">{v.reading}</span>
                            )}
                            {v.level && (
                              <span className="text-[10px] font-bold text-zinc-500">{v.level}</span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-700">{v.meanings.join(', ')}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 2b. JMDICT MATCH (for plain kana words & number+counter fallbacks) */}
                  {lookupJmdict.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-extrabold uppercase tracking-wide text-zinc-500">
                        Dictionary Match
                      </div>
                      {lookupJmdict.slice(0, 4).map((entry, idx) => (
                        <div
                          key={`${entry.word}-${idx}`}
                          className="rounded-xl bg-[#FAF9F5] border border-zinc-200 px-3 py-2 space-y-0.5"
                        >
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="jp-font text-sm font-bold text-zinc-950">
                              {entry.word}
                            </span>
                            {entry.reading && entry.reading !== entry.word && (
                              <span className="jp-font text-xs text-amber-700">
                                {entry.reading}
                              </span>
                            )}
                            {entry.pos && (
                              <span className="text-[10px] font-semibold text-zinc-400">
                                {entry.pos}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-700">{entry.meanings.join(', ')}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 2c. GRAMMAR MATCH (for kana particles / expressions) */}
                  {lookupGrammarMatches.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-extrabold uppercase tracking-wide text-zinc-500">
                        Grammar Note
                      </div>
                      {lookupGrammarMatches.slice(0, 2).map((gm) => (
                        <div
                          key={gm.id}
                          className="rounded-xl bg-blue-50/60 border border-blue-200/80 px-3 py-2 space-y-0.5"
                        >
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="jp-font text-sm font-bold text-[#1D4ED8]">
                              {gm.pattern}
                            </span>
                            {gm.romaji && (
                              <span className="text-xs font-medium text-blue-700/80">
                                ({gm.romaji})
                              </span>
                            )}
                            {gm.level && (
                              <span className="text-[10px] font-bold text-zinc-500">
                                {gm.level}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-800">{gm.meaning}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 3. COMPOUND / JUKUGO */}
                  {lookupJukugo.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-extrabold uppercase tracking-wide text-zinc-500">
                        Compound / Jukugo
                      </div>
                      {lookupJukugo.slice(0, 4).map((jk, i) => (
                        <div
                          key={`${jk.word}-${i}`}
                          className="rounded-xl bg-white border border-zinc-200 px-3 py-2 space-y-0.5"
                        >
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="jp-font text-sm font-bold text-zinc-950">{jk.word}</span>
                            <span className="jp-font text-xs text-amber-700">{jk.reading}</span>
                          </div>
                          <div className="text-xs text-zinc-600">{jk.meaning}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {!lookupVocab.length &&
                    !lookupJmdict.length &&
                    !lookupGrammarMatches.length &&
                    !lookupJukugo.length &&
                    !lookupKanji && (
                      <div className="py-4 text-center text-xs text-zinc-500">
                        No extra dictionary entries found for 「{lookupTerm}」.
                      </div>
                    )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
