import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  Bookmark,
  BookOpen,
  ChevronRight,
  Moon,
  FileCheck2,
  Gamepad2,
  GraduationCap,
  Home,
  LogIn,
  LogOut,
  Palette,
  PenSquare,
  Play,
  Search,
  Settings,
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
import { CourseThumbnail, LEVEL_EMBLEM } from '../CourseThumbnail';
import { LearnLibrary, type LearnSubTab } from '../LearnLibrary';
import { GamesHub, type GameKind } from '../GamesHub';
import { JlptExamSimulator } from '../JlptExamSimulator';
import { UiCustomizerPanel } from '../UiCustomizerPanel';
import {
  radiusClass,
  useUiLayoutCustomizer,
  type EditableSectionId,
} from '../../utils/uiLayoutCustomizer';

export type MobileTab = 'home' | 'learn' | 'courses' | 'games' | 'exams' | 'profile';

interface MobileAppShellProps {
  user: User | null;
  meta: OpenJlptMeta | null;
  allCourses: CourseItem[];
  curriculumLoading: boolean;
  curriculumError: string;
  stats: UserStatsData;
  masteredKanji: string[];
  completedLessons: Record<string, boolean>;
  bookmarks: string[];
  activeTab: MobileTab;
  openCourseId: string | null;
  appTheme: AppTheme;
  onChangeTab: (tab: MobileTab) => void;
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
  onChangeTheme: (theme?: AppTheme) => void;
  onShowSplash: () => void;
  isEmbeddedPreview?: boolean;
}

export const MobileAppShell: React.FC<MobileAppShellProps> = ({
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
  onChangeTheme,
  onShowSplash,
  isEmbeddedPreview = false,
}) => {
  const [levelFilter, setLevelFilter] = useState<JlptLevel | 'ALL'>('ALL');
  const [myFilter, setMyFilter] = useState<'All' | 'Ongoing' | 'Completed'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [learnInitialTab, setLearnInitialTab] = useState<LearnSubTab>('hub');
  const [learnNavNonce, setLearnNavNonce] = useState(0);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [customizerBannerId, setCustomizerBannerId] = useState<EditableSectionId | undefined>(
    undefined
  );
  const { getSection } = useUiLayoutCustomizer();
  const [gameInitialKind, setGameInitialKind] = useState<GameKind>('hub');
  const [gameNavNonce, setGameNavNonce] = useState(0);
  const [visitedTabs, setVisitedTabs] = useState<Set<MobileTab>>(() => new Set([activeTab]));

  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  const selectedCourse = allCourses.find((c) => c.id === openCourseId) || null;

  const openLearnSection = (section: LearnSubTab = 'hub') => {
    setLearnInitialTab(section);
    setLearnNavNonce((n) => n + 1);
    onOpenCourse(null);
    onChangeTab('learn');
  };

  const openGamesSection = (kind: GameKind = 'hub') => {
    setGameInitialKind(kind);
    setGameNavNonce((n) => n + 1);
    onOpenCourse(null);
    onChangeTab('games');
  };

  const getCourseProgress = (course: CourseItem) => {
    if (!course.lessons.length) return 0;
    const done = course.lessons.filter((l) => completedLessons[l.id]).length;
    return Math.round((done / course.lessons.length) * 100);
  };

  const firstName = user?.displayName?.split(' ')[0] || 'Learner';

  // -------------------------------------------------------------------------
  // Mobile Home Screen (Matches Inspo Center Phone)
  // -------------------------------------------------------------------------
  const renderMobileHome = () => {
    const continueCourses = allCourses.slice(0, 4);
    const filteredCourses =
      levelFilter === 'ALL'
        ? allCourses
        : allCourses.filter((c) => c.level === levelFilter);

    const cc = getSection('home_continue');
    const ccThumbClass =
      cc.thumbSize === 'sm'
        ? '!w-12 !h-12 !rounded-xl'
        : cc.thumbSize === 'lg'
        ? '!w-20 !h-20 !rounded-2xl'
        : '!w-16 !h-16 !rounded-2xl';

    return (
      <div className="space-y-4">
        {/* Marigold Yellow Curved Header */}
        <div
          className="bg-[#FFD21E] px-5 rounded-b-[2rem]"
          style={{
            paddingTop: `${cc.headerPadTop}px`,
            paddingBottom: `${cc.headerPadBottom}px`,
            ...(cc.bgColor ? { backgroundColor: cc.bgColor } : {}),
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onChangeTab('profile')}
              className="flex items-center gap-3 min-w-0 text-left"
            >
              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-zinc-900 font-bold text-sm shrink-0 overflow-hidden shadow-xs">
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={firstName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <UserIcon className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-zinc-800/80">Konnichiwa</div>
                <div className="text-sm font-extrabold text-zinc-950 truncate">
                  Hello, {firstName}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onChangeTheme()}
                title={appTheme === 'yellow' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
                className="w-9 h-9 rounded-full bg-white/45 hover:bg-white text-zinc-900 flex items-center justify-center transition-colors"
              >
                {appTheme === 'yellow' ? (
                  <Moon className="w-4 h-4" />
                ) : (
                  <Sun className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenStudio()}
                title="Open CMS Studio"
                className="w-9 h-9 rounded-full bg-white/45 hover:bg-white text-zinc-900 flex items-center justify-center transition-colors"
              >
                <PenSquare className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onChangeTab('profile')}
                title="Profile & Settings"
                className="w-9 h-9 rounded-full bg-white/45 hover:bg-white text-zinc-900 flex items-center justify-center transition-colors"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onChangeTab('exams')}
                title="JLPT Practice"
                className="w-9 h-9 rounded-full bg-white/45 hover:bg-white text-zinc-900 flex items-center justify-center transition-colors"
              >
                <Bell className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between mt-3.5 gap-2">
            <h2
              className="text-sm font-extrabold text-zinc-950 truncate"
              style={cc.textColor ? { color: cc.textColor } : undefined}
            >
              {cc.title || 'Continue Course'}
            </h2>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCustomizerBannerId('home_continue');
                  setCustomizerOpen(true);
                }}
                title="Edit Continue Course layout"
                aria-label="Edit Continue Course layout"
                className="w-6 h-6 rounded-full bg-zinc-950/15 hover:bg-zinc-950/25 text-zinc-950 flex items-center justify-center"
              >
                <Palette className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onChangeTab('courses')}
                className="text-xs font-semibold text-zinc-800 flex items-center"
                style={cc.textColor ? { color: cc.textColor } : undefined}
              >
                <span>{cc.secondaryText || 'view all'}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Overlapping Continue Course Carousel (Edge-to-Edge Scroll) */}
        <div style={{ marginTop: `-${cc.overlapPx}px` }}>
          {curriculumLoading ? (
            <div className="mx-4 h-24 rounded-3xl bg-white border border-zinc-200 animate-pulse" />
          ) : curriculumError ? (
            <div className="mx-4 rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-700">
              {curriculumError}
            </div>
          ) : (
            <div className="flex gap-3 overflow-x-auto no-scrollbar px-4 pb-2 snap-x snap-mandatory scroll-pl-4">
              {continueCourses.map((course) => {
                const doneCount = course.lessons.filter((l) => completedLessons[l.id]).length;
                return (
                  <div
                    key={course.id}
                    onClick={() => onOpenCourse(course.id)}
                    style={{ minHeight: `${cc.cardMinHeight}px` }}
                    className={`min-w-[295px] w-[86%] shrink-0 snap-start bg-white ${radiusClass(
                      cc.radius
                    )} px-3 py-2.5 border border-zinc-100 shadow-[0_8px_24px_rgba(24,24,27,0.06)] flex items-center gap-3 cursor-pointer`}
                  >
                    <CourseThumbnail
                      course={course}
                      variant="square-md"
                      className={ccThumbClass}
                    />

                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-medium text-zinc-400">
                        JLPT {course.level} · {course.coverType === 'openjlpt' ? 'OpenJLPT' : 'Studio'}
                      </div>
                      <div className="font-bold text-sm text-zinc-900 line-clamp-2 leading-snug">
                        {course.title}
                      </div>
                      <div className="flex items-center justify-between mt-1.5 gap-2">
                        <span className="text-[11px] font-semibold text-zinc-500 tabular-nums">
                          Unit {doneCount}/{course.lessons.length}
                        </span>
                        <span
                          className="px-3.5 py-1 rounded-full bg-[#FFD21E] text-zinc-950 text-xs font-bold"
                          style={{
                            ...(cc.buttonBgColor ? { backgroundColor: cc.buttonBgColor } : {}),
                            ...(cc.buttonTextColor ? { color: cc.buttonTextColor } : {}),
                          }}
                        >
                          {cc.primaryButtonText || 'Start'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Access Stack */}
        <div className="px-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-zinc-900">Quick Access</h2>
            <button
              type="button"
              onClick={() => openLearnSection('hub')}
              className="text-xs font-semibold text-zinc-500 flex items-center"
            >
              <span>open learn</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            <div
              onClick={() => openLearnSection('finder')}
              className="bg-white rounded-2xl p-3.5 border border-zinc-100 shadow-xs flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="font-bold text-sm text-zinc-900">Kanji Finder</div>
                <div className="text-[11px] text-zinc-500 mt-0.5">
                  Snap a photo or draw strokes to find any kanji instantly
                </div>
              </div>
              <span className="px-3.5 py-2 rounded-xl bg-[#FFD21E] text-zinc-950 text-xs font-bold shrink-0">
                Open
              </span>
            </div>

            <div
              onClick={() => openLearnSection('kanji')}
              className="bg-white rounded-2xl p-3.5 border border-zinc-100 shadow-xs flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="font-bold text-sm text-zinc-900">Kanji Library</div>
                <div className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                  N5–N1 readings, Jukugo & official stroke order · {masteredKanji.length} learned
                </div>
              </div>
              <span className="px-3.5 py-2 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold shrink-0">
                Open
              </span>
            </div>

            <div
              onClick={() => openLearnSection('hiragana')}
              className="bg-white rounded-2xl p-3.5 border border-zinc-100 shadow-xs flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="font-bold text-sm text-zinc-900">Hiragana & Katakana Library</div>
                <div className="text-[11px] text-zinc-500 mt-0.5">
                  Audio charts, variation rules & syllable tables
                </div>
              </div>
              <span className="px-3.5 py-2 rounded-xl bg-zinc-100 text-zinc-800 text-xs font-bold shrink-0">
                Open
              </span>
            </div>
          </div>
        </div>

        {/* Best Courses for You (N5-N1 Filter + Horizontal Cards) */}
        <div className="px-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-zinc-900">JLPT Courses (N5–N1)</h2>
            {meta && (
              <span className="text-[11px] text-zinc-500 tabular-nums">
                {meta.counts.vocab.total.toLocaleString()} vocab
              </span>
            )}
          </div>

          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {(['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'] as const).map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => setLevelFilter(lv)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  levelFilter === lv
                    ? 'bg-[#FFD21E] text-zinc-950'
                    : 'bg-white text-zinc-600 border border-zinc-200'
                }`}
              >
                {lv === 'ALL' ? 'All Levels' : `JLPT ${lv}`}
              </button>
            ))}
          </div>

          <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2">
            {filteredCourses.map((course) => {
              const saved = bookmarks.includes(course.id);
              return (
                <div
                  key={course.id}
                  onClick={() => onOpenCourse(course.id)}
                  className="w-60 shrink-0 bg-white rounded-3xl p-3 border border-zinc-100 shadow-xs cursor-pointer"
                >
                  <CourseThumbnail course={course} variant="card-top">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleBookmark(course.id);
                      }}
                      className="absolute bottom-2 right-2 w-8 h-8 rounded-xl bg-white shadow-xs flex items-center justify-center"
                    >
                      <Bookmark
                        className={`w-4 h-4 ${
                          saved ? 'fill-[#FFD21E] text-[#FFD21E]' : 'text-zinc-500'
                        }`}
                      />
                    </button>
                  </CourseThumbnail>

                  <div className="mt-2.5 px-1 space-y-1">
                    <div className="text-[11px] font-medium text-zinc-400">
                      JLPT {course.level} · {course.lessons.length} units
                    </div>
                    <div className="font-bold text-sm text-zinc-900 line-clamp-1">
                      {course.title}
                    </div>
                    <div className="text-[11px] text-zinc-500 line-clamp-1">
                      {course.description || course.mentorName}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // -------------------------------------------------------------------------
  // Mobile My Courses Screen (Matches Inspo Left Phone)
  // -------------------------------------------------------------------------
  const renderMobileCourses = () => {
    const filtered = allCourses.filter((c) => {
      const p = getCourseProgress(c);
      if (myFilter === 'Ongoing' && p === 100) return false;
      if (myFilter === 'Completed' && p < 100) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return c.title.toLowerCase().includes(q) || c.level.toLowerCase().includes(q);
      }
      return true;
    });

    const spotlight = allCourses[0];
    const spotlightEmblem = spotlight ? LEVEL_EMBLEM[spotlight.level] : LEVEL_EMBLEM.N5;

    return (
      <div className="space-y-4">
        <div className="bg-[#FFD21E] px-5 pt-5 pb-20 rounded-b-[2rem]">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-lg font-extrabold text-zinc-950">My Courses</h1>
            <button
              type="button"
              onClick={() => onOpenStudio()}
              className="px-3.5 py-1.5 rounded-full bg-white/50 hover:bg-white text-zinc-950 text-xs font-bold flex items-center gap-1"
            >
              <PenSquare className="w-3.5 h-3.5" />
              <span>CMS Studio</span>
            </button>
          </div>
        </div>

        {/* Spotlight Card */}
        {spotlight && (
          <div className="-mt-16 px-4">
            <div
              onClick={() => onOpenCourse(spotlight.id)}
              className="bg-white rounded-3xl p-3 border border-zinc-100 shadow-[0_8px_24px_rgba(24,24,27,0.06)] cursor-pointer"
            >
              <div
                className={`h-32 rounded-2xl ${spotlightEmblem.bg} flex items-center justify-center relative overflow-hidden`}
              >
                {spotlight.thumbnailUrl?.trim() ? (
                  <img
                    src={spotlight.thumbnailUrl}
                    alt={spotlight.title}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <span
                    className={`jp-font text-5xl font-extrabold opacity-20 select-none ${spotlightEmblem.accent}`}
                  >
                    {(spotlight.thumbnailSymbol ?? '').trim() || spotlightEmblem.kana}
                  </span>
                )}
                <div className="relative z-10 w-12 h-12 rounded-full bg-white/95 shadow-md flex items-center justify-center">
                  <Play className="w-5 h-5 text-zinc-900 ml-0.5 fill-zinc-900" />
                </div>
                <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/10 rounded-b-2xl overflow-hidden z-10">
                  <div
                    className="h-full bg-[#FFD21E]"
                    style={{ width: `${Math.max(12, getCourseProgress(spotlight))}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-3 mt-3 px-1">
                <div
                  className={`w-10 h-10 rounded-xl ${spotlightEmblem.bg} ${spotlightEmblem.accent} flex items-center justify-center font-bold text-xs px-1 truncate shrink-0`}
                >
                  {(spotlight.thumbnailLabel ?? '').trim() || spotlight.level}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-zinc-400">Featured Curriculum</div>
                  <div className="font-bold text-sm text-zinc-900 truncate">{spotlight.title}</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Search & Filter */}
        <div className="px-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search JLPT N5–N1 course..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white border border-zinc-200 text-xs font-medium outline-none focus:border-zinc-900"
            />
          </div>

          <div className="flex gap-2">
            {(['All', 'Ongoing', 'Completed'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setMyFilter(f)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold ${
                  myFilter === f
                    ? 'bg-[#FFD21E] text-zinc-950'
                    : 'bg-white text-zinc-500 border border-zinc-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filtered.map((course) => {
              const done = course.lessons.filter((l) => completedLessons[l.id]).length;
              return (
                <div
                  key={course.id}
                  onClick={() => onOpenCourse(course.id)}
                  className="bg-white rounded-3xl p-3.5 border border-zinc-100 shadow-xs flex items-center gap-3.5 cursor-pointer"
                >
                  <CourseThumbnail course={course} variant="square-md" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] font-semibold text-amber-700">
                      JLPT {course.level}
                    </div>
                    <h3 className="font-bold text-sm text-zinc-900 line-clamp-1 leading-snug">
                      {course.title}
                    </h3>
                    {course.description && (
                      <p className="text-[11px] text-zinc-500 line-clamp-1 mt-0.5">
                        {course.description}
                      </p>
                    )}
                    <div className="flex items-center justify-between mt-2 gap-2">
                      <span className="text-[11px] font-semibold text-zinc-500 tabular-nums">
                        Unit {done}/{course.lessons.length}
                      </span>
                      <span className="px-3.5 py-1 rounded-full bg-[#FFD21E] text-zinc-950 text-xs font-bold">
                        Start
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // -------------------------------------------------------------------------
  // Mobile Profile Screen (Matches Inspo Right Phone)
  // -------------------------------------------------------------------------
  const renderMobileProfile = () => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const todayIdx = new Date().getDay();

    return (
      <div className="space-y-5">
        <div className="bg-[#FFD21E] px-5 pt-5 pb-7 rounded-b-[2rem] text-center space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-extrabold text-zinc-950">Profile</h1>
            {user ? (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="px-3 py-1.5 rounded-full bg-white/50 text-zinc-900 text-xs font-bold flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="px-3 py-1.5 rounded-full bg-zinc-950 text-white text-xs font-bold flex items-center gap-1"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>

          <div className="w-20 h-20 rounded-full bg-white mx-auto flex items-center justify-center shadow-md ring-6 ring-white/35 overflow-hidden">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={firstName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <UserIcon className="w-9 h-9 text-zinc-800" />
            )}
          </div>

          <div>
            <div className="text-base font-extrabold text-zinc-950">
              {user ? user.displayName : 'Guest Learner'}
            </div>
            <div className="text-xs font-medium text-zinc-800/80">
              {user ? 'Synced with Firebase Firestore' : 'Sign in to save progress'}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-1">
            <div className="bg-white rounded-2xl p-3 shadow-xs">
              <div className="text-lg font-extrabold text-zinc-950 tabular-nums">
                {masteredKanji.length}
              </div>
              <div className="text-[10px] font-semibold text-zinc-500">Kanji</div>
            </div>
            <div className="bg-white rounded-2xl p-3 shadow-xs">
              <div className="text-lg font-extrabold text-zinc-950 tabular-nums">
                {stats.duckHighScore}
              </div>
              <div className="text-[10px] font-semibold text-zinc-500">Duck Best</div>
            </div>
            <div className="bg-white rounded-2xl p-3 shadow-xs">
              <div className="text-lg font-extrabold text-zinc-950 tabular-nums">
                {stats.quizzesCompleted}
              </div>
              <div className="text-[10px] font-semibold text-zinc-500">Quizzes</div>
            </div>
          </div>
        </div>

        {/* Activity Chart */}
        <div className="px-4 space-y-4">
          <div className="bg-white rounded-3xl p-4 border border-zinc-100 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-sm text-zinc-900">Activity (Minutes)</h2>
              <span className="text-xs text-zinc-400">This Week</span>
            </div>
            <div className="flex items-end justify-between h-36 gap-1.5 pt-2">
              {days.map((d, idx) => {
                const mins = stats.weeklyMinutes[String(idx)] || 0;
                const pct = Math.max(8, Math.min(100, (mins / 120) * 100));
                const isToday = idx === todayIdx;
                return (
                  <div key={d} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[10px] font-mono text-zinc-400 tabular-nums">{mins}m</span>
                    <div className="w-3 bg-zinc-100 rounded-full h-20 flex items-end overflow-hidden">
                      <div
                        className={`w-full rounded-full ${isToday ? 'bg-[#FFD21E]' : 'bg-amber-200'}`}
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[11px] font-semibold ${
                        isToday ? 'text-zinc-950' : 'text-zinc-400'
                      }`}
                    >
                      {d}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Theme & Splash Screen Card */}
          <div className="bg-white rounded-3xl p-4 border border-zinc-100 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-zinc-900">App Theme Color</span>
              <span className="text-[11px] font-semibold text-zinc-500">
                {appTheme === 'dark' ? 'Obsidian & Gold' : 'Marigold Cream'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangeTheme('yellow')}
                className={`py-2.5 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 border transition-colors ${
                  appTheme === 'yellow'
                    ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                    : 'bg-zinc-50 border-zinc-200 text-zinc-600'
                }`}
              >
                <Sun className="w-4 h-4" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme('dark')}
                className={`py-2.5 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 border transition-colors ${
                  appTheme === 'dark'
                    ? 'bg-zinc-950 border-[#FFD21E] text-[#FFD21E]'
                    : 'bg-zinc-50 border-zinc-200 text-zinc-600'
                }`}
              >
                <Moon className="w-4 h-4" />
                <span>Dark</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setCustomizerOpen(true)}
              className="w-full py-2.5 px-3 rounded-2xl bg-[#FFD21E] text-zinc-950 text-xs font-extrabold flex items-center justify-center gap-2"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Customize Cards, Images & Badges</span>
            </button>
            <button
              type="button"
              onClick={onShowSplash}
              className="w-full py-2.5 px-3 rounded-2xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-bold flex items-center justify-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>Preview nihongoflash Splash</span>
            </button>
          </div>

          <div className="bg-white rounded-3xl border border-zinc-100 shadow-xs divide-y divide-zinc-100 overflow-hidden">
            <button
              type="button"
              onClick={() => onChangeTab('courses')}
              className="w-full p-4 flex items-center justify-between text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
            >
              <span className="flex items-center gap-3">
                <Bookmark className="w-4 h-4 text-zinc-500" />
                <span>Saved Bookmarks ({bookmarks.length})</span>
              </span>
              <ChevronRight className="w-4 h-4 text-zinc-400" />
            </button>
            <button
              type="button"
              onClick={() => openLearnSection('hub')}
              className="w-full p-4 flex items-center justify-between text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
            >
              <span className="flex items-center gap-3">
                <GraduationCap className="w-4 h-4 text-zinc-500" />
                <span>Learn Kana, Kanji & Stroke Order</span>
              </span>
              <ChevronRight className="w-4 h-4 text-zinc-400" />
            </button>
            <button
              type="button"
              onClick={() => onOpenStudio()}
              className="w-full p-4 flex items-center justify-between text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
            >
              <span className="flex items-center gap-3">
                <PenSquare className="w-4 h-4 text-zinc-500" />
                <span>Open CMS Studio</span>
              </span>
              <ChevronRight className="w-4 h-4 text-zinc-400" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  // -------------------------------------------------------------------------
  // Mobile Content Router (Keep-alive after first contact until reload)
  // -------------------------------------------------------------------------
  const showCourseOverlay = Boolean(selectedCourse);

  const renderContent = () => (
    <>
      {selectedCourse && (
        <div className="bg-white flex-1">
          <CoursePlayer
            course={selectedCourse}
            completedLessons={completedLessons}
            isBookmarked={bookmarks.includes(selectedCourse.id)}
            onBack={() => onOpenCourse(null)}
            onToggleBookmark={onToggleBookmark}
            onToggleLessonComplete={onToggleLessonComplete}
            onOpenFlashcards={() => openGamesSection('flashcards')}
            onOpenDuckHunt={() => openGamesSection('duckhunt')}
            onOpenExam={() => {
              onOpenCourse(null);
              onChangeTab('exams');
            }}
            onOpenStudio={onOpenStudio}
            layoutMode="mobile"
          />
        </div>
      )}

      {!showCourseOverlay && activeTab === 'home' && renderMobileHome()}

      {visitedTabs.has('courses') && (
        <div className={!showCourseOverlay && activeTab === 'courses' ? 'block' : 'hidden'}>
          {renderMobileCourses()}
        </div>
      )}

      {visitedTabs.has('learn') && (
        <div className={!showCourseOverlay && activeTab === 'learn' ? 'p-4 block' : 'hidden'}>
          <LearnLibrary
            masteredKanji={masteredKanji}
            onToggleMastered={onToggleMasteredKanji}
            onLogStudyMinutes={onLogStudyMinutes}
            initialSubTab={learnInitialTab}
            initialSubTabNonce={learnNavNonce}
            layoutMode="mobile"
          />
        </div>
      )}

      {visitedTabs.has('games') && (
        <div className={!showCourseOverlay && activeTab === 'games' ? 'p-4 pb-2 flex-1 shrink-0 flex flex-col' : 'hidden'}>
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
            layoutMode="mobile"
          />
        </div>
      )}

      {visitedTabs.has('exams') && (
        <div className={!showCourseOverlay && activeTab === 'exams' ? 'p-4 block' : 'hidden'}>
          <JlptExamSimulator onRecordQuizResult={onRecordQuizResult} layoutMode="mobile" />
        </div>
      )}

      {!showCourseOverlay && activeTab === 'profile' && renderMobileProfile()}
    </>
  );

  const navBar = (
    <nav
      className={`${
        isEmbeddedPreview ? 'absolute' : 'fixed'
      } bottom-0 left-0 right-0 z-40 bg-white border-t border-zinc-200 px-2 py-1.5 flex items-center justify-around shadow-[0_-4px_20px_rgba(0,0,0,0.06)]`}
    >
      <button
        type="button"
        onClick={() => {
          onOpenCourse(null);
          onChangeTab('home');
        }}
        className={`min-h-[44px] flex flex-col items-center justify-center px-2 ${
          activeTab === 'home' && !openCourseId ? 'text-zinc-950' : 'text-zinc-400'
        }`}
      >
        <Home className="w-5 h-5" />
        <span className="text-[10px] font-bold mt-0.5">Home</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onOpenCourse(null);
          onChangeTab('learn');
        }}
        className={`min-h-[44px] flex flex-col items-center justify-center px-2 ${
          activeTab === 'learn' && !openCourseId ? 'text-zinc-950' : 'text-zinc-400'
        }`}
      >
        <GraduationCap className="w-5 h-5" />
        <span className="text-[10px] font-bold mt-0.5">Library</span>
      </button>

      {/* Center Elevated Marigold Courses Button */}
      <button
        type="button"
        onClick={() => {
          onOpenCourse(null);
          onChangeTab('courses');
        }}
        className="flex flex-col items-center -mt-6"
        aria-label="Courses"
      >
        <div
          className={`w-12 h-12 rounded-full border-4 border-white shadow-md flex items-center justify-center transition-transform active:scale-95 ${
            activeTab === 'courses' && !openCourseId
              ? 'bg-zinc-950 text-[#FFD21E] ring-2 ring-[#FFD21E]'
              : 'bg-[#FFD21E] text-zinc-950'
          }`}
        >
          <BookOpen className="w-5 h-5" />
        </div>
        <span className="text-[10px] font-extrabold text-zinc-900 mt-0.5">Courses</span>
      </button>

      <button
        type="button"
        onClick={() => openGamesSection('hub')}
        className={`min-h-[44px] flex flex-col items-center justify-center px-2 ${
          activeTab === 'games' && !openCourseId ? 'text-zinc-950' : 'text-zinc-400'
        }`}
      >
        <Swords className="w-5 h-5" />
        <span className="text-[10px] font-bold mt-0.5">Games</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onOpenCourse(null);
          onChangeTab('exams');
        }}
        className={`min-h-[44px] flex flex-col items-center justify-center px-2 ${
          activeTab === 'exams' && !openCourseId ? 'text-zinc-950' : 'text-zinc-400'
        }`}
      >
        <FileCheck2 className="w-5 h-5" />
        <span className="text-[10px] font-bold mt-0.5">Exams</span>
      </button>
    </nav>
  );

  return (
    <div
      className={`${showCourseOverlay ? 'bg-white' : 'bg-[#FAF9F5]'} flex flex-col ${
        isEmbeddedPreview
          ? `h-full overflow-y-auto no-scrollbar ${showCourseOverlay ? 'pb-[76px]' : 'pb-24'}`
          : `min-h-screen ${showCourseOverlay ? 'pb-[76px]' : 'pb-24'}`
      }`}
    >
      {renderContent()}
      {navBar}
      <UiCustomizerPanel
        open={customizerOpen}
        onClose={() => {
          setCustomizerOpen(false);
          setCustomizerBannerId(undefined);
        }}
        initialSection={customizerBannerId ? 'banners' : 'all'}
        initialBannerId={customizerBannerId}
      />
    </div>
  );
};
