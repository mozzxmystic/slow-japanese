import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronRight,
  Play,
  Volume2,
  BookOpen,
  PenSquare,
} from 'lucide-react';
import type {
  CourseItem,
  LessonItem,
  OpenJlptGrammarItem,
  OpenJlptVocabItem,
  StudioTarget,
} from '../types/lms';
import { speakJapanese } from '../utils/japanese';
import { FuriganaText } from './FuriganaText';
import { MediaRenderer } from './MediaRenderer';
import { CourseThumbnail } from './CourseThumbnail';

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
  const containerTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveLessonId(initialLessonId || course.lessons[0]?.id || '');
    setMobileLessonOpen(Boolean(initialLessonId));
    setSubTab('lessons');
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

  const scrollToTop = () => {
    containerTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openLesson = (lessonId: string) => {
    setActiveLessonId(lessonId);
    if (isMobile) {
      setMobileLessonOpen(true);
    }
    scrollToTop();
  };

  const handleEditCurrentLesson = (lesson: LessonItem, index: number) => {
    onOpenStudio({
      courseId: course.id,
      lessonId: lesson.id,
      lessonIndex: index,
      lessonTitle: lesson.title,
      level: course.level,
      isOpenJlpt: course.coverType === 'openjlpt',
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
    <div className="bg-white rounded-2xl p-4 sm:p-6 border border-zinc-200 space-y-4">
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

      {activeLesson.media.length > 0 && (
        <div className="space-y-3">
          {activeLesson.media.map((m) => (
            <MediaRenderer key={m.id} item={m} />
          ))}
        </div>
      )}

      {(() => {
        const grammarCards =
          activeLesson.grammarItems && activeLesson.grammarItems.length > 0
            ? activeLesson.grammarItems
            : parseGrammarBlocks(activeLesson.contentText, course.level);

        if (grammarCards.length > 0) {
          return (
            <div className="space-y-3">
              {grammarCards.map((g) => (
                <div
                  key={g.id}
                  className="rounded-2xl border border-zinc-200 bg-[#FAF9F5] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="jp-font text-sm sm:text-base font-bold text-zinc-950">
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
                    <div key={ei} className="pt-1.5 border-t border-zinc-200/70">
                      <FuriganaText text={ex.furigana || ex.ja} />
                      {ex.en && <p className="text-xs text-zinc-500 mt-0.5">{ex.en}</p>}
                    </div>
                  ))}
                  {g.notes && (
                    <div className="pt-1.5 border-t border-zinc-200/70 text-xs text-zinc-600 leading-relaxed">
                      <span className="font-bold text-zinc-800">Note: </span>
                      {g.notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        }

        return null;
      })() ||
        (() => {
          const vocabCards =
            activeLesson.vocabItems && activeLesson.vocabItems.length > 0
              ? activeLesson.vocabItems
              : parseVocabBlocks(activeLesson.contentText, course.level);

          if (vocabCards.length > 0) {
            return (
              <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-2xl overflow-hidden">
                {vocabCards.map((v) => (
                  <div
                    key={v.id}
                    className="p-3.5 bg-white hover:bg-[#FAF9F5] flex items-start justify-between gap-2"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="jp-font font-bold text-sm sm:text-base text-zinc-900">
                          {v.word}
                        </span>
                        <span className="jp-font text-xs text-zinc-600">{v.reading}</span>
                        <span className="text-xs font-medium text-amber-700">[{v.romaji}]</span>
                      </div>
                      <div className="text-xs text-zinc-700 font-medium">{v.meanings.join(', ')}</div>
                      {v.examples?.[0] && (
                        <div className="pt-1">
                          <FuriganaText text={v.examples[0].furigana || v.examples[0].ja} />
                          <div className="text-xs text-zinc-500">{v.examples[0].en}</div>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => speakJapanese(v.reading || v.word)}
                      className="p-2 rounded-lg bg-zinc-100 hover:bg-[#FFD21E] text-zinc-700 shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            );
          }

          return (
            <div className="rounded-2xl bg-[#FAF9F5] border border-zinc-200 p-4">
              <FuriganaText text={activeLesson.contentText} />
            </div>
          );
        })()}

      {/* Seamless Prev / Next Lesson Controls */}
      <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-100">
        <button
          type="button"
          disabled={!prevLesson}
          onClick={() => prevLesson && openLesson(prevLesson.id)}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Previous Unit</span>
        </button>

        <button
          type="button"
          disabled={!nextLesson}
          onClick={() => nextLesson && openLesson(nextLesson.id)}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
        >
          <span>Next Unit</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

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
    </div>
  ) : null;

  return (
    <div ref={containerTopRef} className={isMobile ? 'space-y-4' : 'space-y-6 pb-8'}>
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        {isMobile && mobileLessonOpen ? (
          <button
            type="button"
            onClick={() => {
              setMobileLessonOpen(false);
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

      {isMobile ? (
        mobileLessonOpen && activeLesson ? (
          /* Mobile Inside-Lesson View: Content immediately on screen, zero scrolling past other units */
          <div className="space-y-4">{activeLessonBlock}</div>
        ) : (
          /* Mobile Course Overview & Lesson Picker */
          <div className="space-y-4">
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
    </div>
  );
};
