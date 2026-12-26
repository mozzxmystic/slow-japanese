import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookOpen,
  Moon,
  FileCheck2,
  Gamepad2,
  GraduationCap,
  Home,
  LogIn,
  LogOut,
  Monitor,
  Palette,
  PenSquare,
  Search,
  Smartphone,
  Sparkles,
  Sun,
  Swords,
  User as UserIcon,
} from 'lucide-react';
import type {
  AppTheme,
  CourseItem,
  JlptLevel,
  OpenJlptMeta,
  StudioTarget,
  UserStatsData,
} from '../../types/lms';
import { CoursePlayer } from '../CoursePlayer';
import { CourseThumbnail } from '../CourseThumbnail';
import { LearnLibrary, type LearnSubTab } from '../LearnLibrary';
import { GamesHub, type GameKind } from '../GamesHub';
import { JlptExamSimulator } from '../JlptExamSimulator';
import { UiCustomizerPanel } from '../UiCustomizerPanel';
import {
  alignClass,
  densityPaddingClass,
  radiusClass,
  titleSizeClass,
  useUiLayoutCustomizer,
} from '../../utils/uiLayoutCustomizer';

export type DesktopTab = 'home' | 'learn' | 'mycourses' | 'games' | 'exams' | 'profile';

interface DesktopAppShellProps {
  user: User | null;
  meta: OpenJlptMeta | null;
  allCourses: CourseItem[];
  curriculumLoading: boolean;
  curriculumError: string;
  stats: UserStatsData;
  masteredKanji: string[];
  completedLessons: Record<string, boolean>;
  bookmarks: string[];
  activeTab: DesktopTab;
  openCourseId: string | null;
  appTheme: AppTheme;
  onChangeTab: (tab: DesktopTab) => void;
  onOpenCourse: (courseId: string | null) => void;
  onToggleBookmark: (courseId: string) => void;
  onToggleLessonComplete: (courseId: string, lessonId: string) => void;
  onToggleMasteredKanji: (kanji: string, level: JlptLevel) => void;
  onLogStudyMinutes: (mins: number) => void;
  onSaveHighScore: (score: number) => void;
  onRecordQuizResult: (correct: number, total: number) => void;
  onSignIn: () => Promise<unknown>;
  onSignOut: () => Promise<unknown>;
  onOpenStudio: (target?: StudioTarget) => void;
  onSwitchToMobilePreview: () => void;
  onChangeTheme: (theme?: AppTheme) => void;
  onShowSplash: () => void;
}

export const DesktopAppShell: React.FC<DesktopAppShellProps> = ({
  user,
  meta,
  allCourses,
  curriculumLoading,
  curriculumError,
  stats,
  masteredKanji,
  completedLessons,
  bookmarks,
  activeTab,
  openCourseId,
  appTheme,
  onChangeTab,
  onOpenCourse,
  onToggleBookmark,
  onToggleLessonComplete,
  onToggleMasteredKanji,
  onLogStudyMinutes,
  onSaveHighScore,
  onRecordQuizResult,
  onSignIn,
  onSignOut,
  onOpenStudio,
  onSwitchToMobilePreview,
  onChangeTheme,
  onShowSplash,
}) => {
  const [levelFilter, setLevelFilter] = useState<JlptLevel | 'ALL'>('ALL');
  const [myCourseFilter, setMyCourseFilter] = useState<'All' | 'Ongoing' | 'Completed'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [learnInitialTab, setLearnInitialTab] = useState<LearnSubTab>('hub');
  const [learnNavNonce, setLearnNavNonce] = useState(0);
  const [gameInitialKind, setGameInitialKind] = useState<GameKind>('hub');
  const [gameNavNonce, setGameNavNonce] = useState(0);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const { getSection } = useUiLayoutCustomizer();
  const [visitedTabs, setVisitedTabs] = useState<Set<DesktopTab>>(() => new Set([activeTab]));

  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  const selectedCourse = allCourses.find((c) => c.id === openCourseId) || null;

  const getCourseProgress = (course: CourseItem) => {
    if (!course.lessons.length) return 0;
    const done = course.lessons.filter((l) => completedLessons[l.id]).length;
    return Math.round((done / course.lessons.length) * 100);
  };

  const navigate = (t: DesktopTab) => {
    onOpenCourse(null);
    onChangeTab(t);
  };

  const openLearn = (tab: LearnSubTab = 'hub') => {
    setLearnInitialTab(tab);
    setLearnNavNonce((n) => n + 1);
    navigate('learn');
  };

  const openGames = (kind: GameKind = 'hub') => {
    setGameInitialKind(kind);
    setGameNavNonce((n) => n + 1);
    navigate('games');
  };

  const renderHome = () => {
    const filteredCourses =
      levelFilter === 'ALL'
        ? allCourses
        : allCourses.filter((c) => c.level === levelFilter);

    const hero = getSection('home_hero_desktop');
    return (
      <div className="space-y-8 pb-8">
        <section
          className={`${radiusClass(hero.radius)} bg-[#FFD21E] ${densityPaddingClass(
            hero.density,
            'hero'
          )} flex flex-wrap items-center justify-between gap-6`}
          style={hero.bgColor ? { backgroundColor: hero.bgColor } : undefined}
        >
          <div className={`space-y-2 max-w-2xl flex flex-col ${alignClass(hero.align)}`}>
            <div className="text-xs font-semibold text-zinc-800">
              {user ? `Welcome back, ${user.displayName}` : 'Open-Source Japanese Learning Platform'}
              {meta
                ? ` · ${meta.counts.vocab.total.toLocaleString()} Vocab · ${meta.counts.kanji.total.toLocaleString()} Kanji · ${meta.counts.grammar.total} Grammar`
                : ''}
            </div>
            <h1
              className={`${titleSizeClass(
                hero.titleSize
              )} font-extrabold text-zinc-950 tracking-tight text-balance`}
              style={hero.textColor ? { color: hero.textColor } : undefined}
            >
              {hero.title || 'Master JLPT N5 through N1 with live open-source Japanese curricula'}
            </h1>
            {hero.caption && (
              <p
                className="text-sm text-zinc-800/90 leading-relaxed"
                style={hero.textColor ? { color: hero.textColor, opacity: 0.85 } : undefined}
              >
                {hero.caption}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openLearn('hub')}
              className="px-5 py-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white font-bold text-xs whitespace-nowrap shrink-0 transition-colors"
              style={{
                ...(hero.buttonBgColor ? { backgroundColor: hero.buttonBgColor } : {}),
                ...(hero.buttonTextColor ? { color: hero.buttonTextColor } : {}),
              }}
            >
              {hero.primaryButtonText || 'Learn Japanese Scripts'}
            </button>
            <button
              type="button"
              onClick={() => onOpenStudio()}
              className="px-5 py-3 rounded-xl bg-white hover:bg-zinc-50 text-zinc-950 font-bold text-xs whitespace-nowrap shrink-0 transition-colors"
            >
              {hero.secondaryText || 'Open CMS Studio'}
            </button>
          </div>
        </section>

        {/* Quick Access Section */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-zinc-900">Quick Access</h2>
            <button
              type="button"
              onClick={() => openLearn('hub')}
              className="text-xs font-semibold text-zinc-600 hover:text-zinc-900"
            >
              Open Library
            </button>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div
              onClick={() => openLearn('finder')}
              className="bg-white rounded-2xl p-5 border border-zinc-200 hover:border-zinc-900 cursor-pointer transition-colors flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-xs font-medium text-amber-700">Camera & Draw Lookup</div>
                <div className="text-base font-bold text-zinc-900 mt-1">Kanji Finder</div>
                <p className="text-xs text-zinc-600 mt-1">
                  Snap a quick menu or sign photo, or draw kanji strokes to inspect readings & meanings.
                </p>
              </div>
              <div>
                <span className="inline-flex px-4 py-1.5 rounded-xl bg-[#FFD21E] text-zinc-950 text-xs font-bold">
                  Open
                </span>
              </div>
            </div>

            <div
              onClick={() => openLearn('kanji')}
              className="bg-white rounded-2xl p-5 border border-zinc-200 hover:border-zinc-900 cursor-pointer transition-colors flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-xs font-medium text-zinc-500">OpenJLPT · KanjiAPI.dev</div>
                <div className="text-base font-bold text-zinc-900 mt-1">Kanji Library</div>
                <p className="text-xs text-zinc-600 mt-1">
                  Browse N5–N1 Kanji with Kun/On readings, Jukugo compounds & guided stroke order.
                </p>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-700 tabular-nums">
                  {masteredKanji.length} learned
                </span>
                <span className="inline-flex px-4 py-1.5 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold">
                  Open
                </span>
              </div>
            </div>

            <div
              onClick={() => openLearn('hiragana')}
              className="bg-white rounded-2xl p-5 border border-zinc-200 hover:border-zinc-900 cursor-pointer transition-colors flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-xs font-medium text-zinc-500">Audio Charts & Rules</div>
                <div className="text-base font-bold text-zinc-900 mt-1">
                  Hiragana & Katakana Library
                </div>
                <p className="text-xs text-zinc-600 mt-1">
                  Syllable matrices, dakuten, blends, loanword sounds & variation explanations.
                </p>
              </div>
              <div>
                <span className="inline-flex px-4 py-1.5 rounded-xl bg-zinc-100 text-zinc-800 text-xs font-bold">
                  Open
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Games, Theatre & JLPT Exams */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-zinc-900">Games, Theatre & Exams</h2>
            <button
              type="button"
              onClick={() => navigate('exams')}
              className="text-xs font-semibold text-zinc-600 hover:text-zinc-900"
            >
              View JLPT Exams
            </button>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div
              onClick={() => openGames('theatre')}
              className="bg-white rounded-2xl p-5 border border-zinc-200 hover:border-zinc-900 cursor-pointer transition-colors flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-xs font-bold text-rose-600">NEW · Video Immersion</div>
                <div className="text-base font-bold text-zinc-900 mt-1">Theatre</div>
                <p className="text-xs text-zinc-600 mt-1">
                  Play Muse Asia or Japanese YouTube videos with synchronized clickable transcripts.
                </p>
              </div>
              <div className="text-xs font-bold text-rose-600">Open Theatre →</div>
            </div>

            <div
              onClick={() => openGames('rpg')}
              className="bg-[#11110E] rounded-2xl p-5 border border-zinc-950 hover:border-[#FFD21E] cursor-pointer transition-colors flex flex-col justify-between gap-3 text-white"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-[#FFD21E]">NEW · Turn-Based Pixel RPG</div>
                  <div className="text-base font-bold text-white mt-1 flex items-center gap-1.5">
                    <Swords className="w-4 h-4 text-[#FFD21E]" />
                    <span>Flash Rider RPG</span>
                  </div>
                  <p className="text-xs text-zinc-300 mt-1">
                    Unlock Dual Kana Blades, forms &amp; N5 skills (火・水・川・木・風) by clearing lessons.
                  </p>
                </div>
                <img
                  src="/assets/aistudio/image_787da845_2abbac01.jpg"
                  alt="Flash Rider"
                  referrerPolicy="no-referrer"
                  className="w-12 h-14 rounded-xl bg-white object-contain object-top border border-[#FFD21E] shrink-0"
                />
              </div>
              <div className="text-xs font-bold text-[#FFD21E]">Play Quest →</div>
            </div>

            <div
              onClick={() => navigate('exams')}
              className="bg-white rounded-2xl p-5 border border-zinc-200 hover:border-zinc-900 cursor-pointer transition-colors flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-xs font-medium text-zinc-500">yentownj/jlpt-study-guide</div>
                <div className="text-base font-bold text-zinc-900 mt-1">
                  JLPT Practice & Past Exams
                </div>
                <p className="text-xs text-zinc-600 mt-1">
                  1,257 open-source N5–N1 practice & past exam questions with grading.
                </p>
              </div>
              <div className="text-xs font-bold text-amber-700 tabular-nums">
                {stats.quizzesCompleted} quizzes completed →
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-zinc-900">JLPT Curriculum (N5 – N1)</h2>
            <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-xl">
              {(['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'] as const).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setLevelFilter(lv)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    levelFilter === lv
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {lv === 'ALL' ? 'All' : lv}
                </button>
              ))}
            </div>
          </div>

          {curriculumLoading ? (
            <div className="grid grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-48 rounded-2xl bg-white border border-zinc-200 animate-pulse p-5" />
              ))}
            </div>
          ) : curriculumError ? (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-5 text-sm text-rose-700">
              {curriculumError}
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredCourses.map((course) => {
                const progress = getCourseProgress(course);
                return (
                  <div
                    key={course.id}
                    onClick={() => onOpenCourse(course.id)}
                    className="bg-white rounded-2xl p-5 border border-zinc-200 hover:border-zinc-900 cursor-pointer transition-colors flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      <CourseThumbnail course={course} variant="square-md" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-zinc-500 gap-2">
                          <span className="font-bold text-zinc-900">JLPT {course.level}</span>
                          <span className="truncate">
                            {course.coverType === 'openjlpt' ? 'OpenJLPT CC BY-SA' : 'Studio Course'}
                          </span>
                        </div>
                        <h3 className="font-bold text-base text-zinc-900 leading-snug line-clamp-2">
                          {course.title}
                        </h3>
                        <p className="text-xs text-zinc-600 line-clamp-2">{course.description}</p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-zinc-500 tabular-nums">
                        <span>
                          {course.lessons.length} units · {course.duration}
                        </span>
                        <span className="font-semibold text-zinc-900">{progress}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-zinc-100 overflow-hidden">
                        <div className="h-full bg-[#FFD21E]" style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  };

  const renderMyCourses = () => {
    const filtered = allCourses.filter((c) => {
      const p = getCourseProgress(c);
      if (myCourseFilter === 'Ongoing' && p === 100) return false;
      if (myCourseFilter === 'Completed' && p < 100) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          c.title.toLowerCase().includes(q) ||
          c.level.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return (
      <div className="space-y-6 pb-8">
        <div className="bg-white rounded-2xl p-5 border border-zinc-200 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-zinc-900">My Courses</h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              OpenJLPT N5–N1 courses plus custom modules created in CMS Studio
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenStudio()}
            className="px-4 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <PenSquare className="w-4 h-4" />
            <span>Create / Edit in Studio</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search JLPT N5–N1 courses..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-zinc-200 text-xs font-medium outline-none focus:border-zinc-900"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-xl">
            {(['All', 'Ongoing', 'Completed'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setMyCourseFilter(f)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  myCourseFilter === f
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {filtered.map((c) => {
            const done = c.lessons.filter((l) => completedLessons[l.id]).length;
            return (
              <div
                key={c.id}
                onClick={() => onOpenCourse(c.id)}
                className="bg-white rounded-2xl p-5 border border-zinc-200 hover:border-zinc-900 cursor-pointer transition-colors flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3.5">
                  <CourseThumbnail course={c} variant="square-md" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-zinc-500 gap-2">
                      <span className="font-bold text-zinc-900">JLPT {c.level}</span>
                      <span className="truncate">{c.mentorName}</span>
                    </div>
                    <h3 className="font-bold text-base text-zinc-900 line-clamp-2 leading-snug">
                      {c.title}
                    </h3>
                    <p className="text-xs text-zinc-600 line-clamp-2">{c.description}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-zinc-100 text-xs">
                  <span className="text-zinc-500 tabular-nums">
                    {done}/{c.lessons.length} units completed
                  </span>
                  <span className="px-3.5 py-1.5 rounded-xl bg-[#FFD21E] text-zinc-900 font-bold">
                    Open Course
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderProfile = () => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const todayIdx = new Date().getDay();
    const accuracy = stats.totalAnswered
      ? Math.round((stats.totalCorrect / stats.totalAnswered) * 100)
      : 0;

    return (
      <div className="max-w-2xl mx-auto space-y-6 pb-8">
        <div className="bg-white rounded-3xl p-6 border border-zinc-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#FFD21E] flex items-center justify-center font-bold text-xl text-zinc-950 shrink-0 overflow-hidden">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Learner'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserIcon className="w-7 h-7" />
              )}
            </div>
            <div>
              <h1 className="text-lg font-bold text-zinc-900">
                {user ? user.displayName : 'Guest Learner'}
              </h1>
              <p className="text-xs text-zinc-500">
                {user
                  ? 'Synced with Firebase Firestore'
                  : 'Sign in to persist your progress across devices'}
              </p>
            </div>
          </div>

          {user ? (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="px-4 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign in with Google</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl p-4 border border-zinc-200">
            <div className="text-xs text-zinc-500">Mastered Kanji</div>
            <div className="text-2xl font-extrabold text-zinc-900 tabular-nums mt-1">
              {masteredKanji.length}
            </div>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-zinc-200">
            <div className="text-xs text-zinc-500">Duck Hunt Best</div>
            <div className="text-2xl font-extrabold text-zinc-900 tabular-nums mt-1">
              {stats.duckHighScore}
            </div>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-zinc-200">
            <div className="text-xs text-zinc-500">JLPT Quizzes</div>
            <div className="text-2xl font-extrabold text-zinc-900 tabular-nums mt-1">
              {stats.quizzesCompleted}
            </div>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-zinc-200">
            <div className="text-xs text-zinc-500">Quiz Accuracy</div>
            <div className="text-2xl font-extrabold text-zinc-900 tabular-nums mt-1">
              {accuracy}%
            </div>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-zinc-200">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-zinc-900">Weekly Study Activity (Minutes)</h2>
            <span className="text-xs text-zinc-500">Last 7 Days</span>
          </div>
          <div className="flex items-end justify-between h-40 gap-2 pt-4">
            {days.map((day, idx) => {
              const mins = stats.weeklyMinutes[String(idx)] || 0;
              const pct = Math.max(8, Math.min(100, (mins / 120) * 100));
              const isToday = idx === todayIdx;
              return (
                <div key={day} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[11px] font-mono text-zinc-500 tabular-nums">{mins}m</span>
                  <div className="w-4 bg-zinc-100 rounded-full h-24 flex items-end overflow-hidden">
                    <div
                      className={`w-full rounded-full ${isToday ? 'bg-[#FFD21E]' : 'bg-amber-200'}`}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className={`text-xs font-semibold ${isToday ? 'text-zinc-950' : 'text-zinc-400'}`}>
                    {day}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const showCourseOverlay = Boolean(selectedCourse);

  const renderBody = () => (
    <>
      {selectedCourse && (
        <CoursePlayer
          course={selectedCourse}
          completedLessons={completedLessons}
          isBookmarked={bookmarks.includes(selectedCourse.id)}
          onBack={() => onOpenCourse(null)}
          onToggleBookmark={onToggleBookmark}
          onToggleLessonComplete={onToggleLessonComplete}
          onOpenFlashcards={() => openGames('flashcards')}
          onOpenDuckHunt={() => openGames('duckhunt')}
          onOpenExam={() => navigate('exams')}
          onOpenStudio={onOpenStudio}
          layoutMode="desktop"
        />
      )}

      {!showCourseOverlay && activeTab === 'home' && renderHome()}

      {visitedTabs.has('mycourses') && (
        <div className={!showCourseOverlay && activeTab === 'mycourses' ? 'block' : 'hidden'}>
          {renderMyCourses()}
        </div>
      )}

      {visitedTabs.has('learn') && (
        <div className={!showCourseOverlay && activeTab === 'learn' ? 'block' : 'hidden'}>
          <LearnLibrary
            masteredKanji={masteredKanji}
            onToggleMastered={onToggleMasteredKanji}
            onLogStudyMinutes={onLogStudyMinutes}
            initialSubTab={learnInitialTab}
            initialSubTabNonce={learnNavNonce}
            layoutMode="desktop"
          />
        </div>
      )}

      {visitedTabs.has('games') && (
        <div className={!showCourseOverlay && activeTab === 'games' ? 'min-h-[calc(100vh-10rem)] flex flex-col' : 'hidden'}>
          <GamesHub
            highScore={stats.duckHighScore}
            masteredKanji={masteredKanji}
            completedLessons={completedLessons}
            allCourses={allCourses}
            quizzesCompleted={stats.quizzesCompleted}
            initialGame={gameInitialKind}
            initialGameNonce={gameNavNonce}
            isVisible={!showCourseOverlay && activeTab === 'games'}
            onSaveHighScore={onSaveHighScore}
            onToggleMastered={onToggleMasteredKanji}
            onLogStudyMinutes={onLogStudyMinutes}
            layoutMode="desktop"
          />
        </div>
      )}

      {visitedTabs.has('exams') && (
        <div className={!showCourseOverlay && activeTab === 'exams' ? 'block' : 'hidden'}>
          <JlptExamSimulator onRecordQuizResult={onRecordQuizResult} layoutMode="desktop" />
        </div>
      )}

      {!showCourseOverlay && activeTab === 'profile' && renderProfile()}
    </>
  );

  const sidebarLinks: { id: DesktopTab; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { id: 'learn', label: 'Library', icon: <GraduationCap className="w-4 h-4" /> },
    { id: 'mycourses', label: 'Courses (0→N1)', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'games', label: 'Games', icon: <Gamepad2 className="w-4 h-4" /> },
    { id: 'exams', label: 'JLPT Exams', icon: <FileCheck2 className="w-4 h-4" /> },
    { id: 'profile', label: 'Profile', icon: <UserIcon className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F5]">
      {/* 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-zinc-200 px-6 py-3.5 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-zinc-950 whitespace-nowrap shrink-0"
          >
            <img
              src="/assets/aistudio/image_ae216f88_3bf239f6.jpg"
              alt="nihongoflash"
              className="w-7 h-7 rounded-lg object-cover shadow-xs"
            />
            <span>nihongoflash</span>
          </button>

          <nav className="flex items-center gap-6 text-sm font-medium text-zinc-600">
            <button
              type="button"
              onClick={() => navigate('learn')}
              className="hover:text-zinc-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Learn
            </button>
            <button
              type="button"
              onClick={() => navigate('mycourses')}
              className="hover:text-zinc-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Courses
            </button>
            <button
              type="button"
              onClick={() => navigate('games')}
              className="hover:text-zinc-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Games
            </button>
            <button
              type="button"
              onClick={() => navigate('exams')}
              className="hover:text-zinc-950 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              JLPT Exams
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onOpenStudio()}
              className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              CMS Studio
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Utility Strip */}
      <div className="border-b border-zinc-200/70 bg-[#FAF9F5] px-6 py-2">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-xs gap-3 flex-wrap">
          <span className="text-zinc-500 flex items-center gap-2">
            <Monitor className="w-3.5 h-3.5" />
            <span>PC & Tablet Workspace · OpenJLPT CC BY-SA 4.0 · KanjiAPI.dev · KanjiVG</span>
          </span>
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Light (Yellow/Cream) vs Dark (Black/Yellow/Cream) Theme Switch */}
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white border border-zinc-200">
              <button
                type="button"
                onClick={() => onChangeTheme('yellow')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors ${
                  appTheme === 'yellow' ? 'bg-[#FFD21E] text-zinc-950' : 'text-zinc-600'
                }`}
              >
                <Sun className="w-3 h-3" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme('dark')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors ${
                  appTheme === 'dark' ? 'bg-zinc-950 text-[#FFD21E] ring-1 ring-[#FFD21E]/60' : 'text-zinc-600'
                }`}
              >
                <Moon className="w-3 h-3" />
                <span>Dark</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCustomizerOpen(true)}
              className="px-3 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-[#FFD21E] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Edit UI</span>
            </button>

            <button
              type="button"
              onClick={onShowSplash}
              className="px-3 py-1 rounded-lg bg-white border border-zinc-200 text-zinc-700 hover:text-zinc-950 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>Splash</span>
            </button>

            <button
              type="button"
              onClick={onSwitchToMobilePreview}
              className="px-3 py-1 rounded-lg bg-white border border-zinc-200 text-zinc-700 hover:text-zinc-950 font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile App View</span>
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => navigate('profile')}
                className="text-zinc-700 font-semibold hover:underline whitespace-nowrap shrink-0"
              >
                {user.displayName}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="text-amber-800 font-semibold hover:underline whitespace-nowrap shrink-0"
              >
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Sidebar + Content */}
      <div className="flex-1 max-w-7xl w-full mx-auto flex">
        <aside className="flex flex-col w-56 lg:w-60 shrink-0 p-4 gap-1.5 sticky top-14 h-[calc(100vh-3.5rem)]">
          {sidebarLinks.map((item) => {
            const active = activeTab === item.id && !openCourseId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#FFD21E] text-zinc-950'
                    : 'text-zinc-600 hover:bg-white hover:text-zinc-950'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        <main className="flex-1 min-w-0 px-6 pt-5">{renderBody()}</main>
      </div>
      <UiCustomizerPanel
        open={customizerOpen}
        onClose={() => setCustomizerOpen(false)}
        initialSection="all"
      />
    </div>
  );
};
