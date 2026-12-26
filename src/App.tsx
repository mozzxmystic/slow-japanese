import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Monitor, PenSquare } from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  deleteFirestoreCourse,
  ensureUserDocuments,
  fetchCustomCourses,
  fetchUserLearningState,
  saveUserStats,
  setKanjiMasteryDoc,
  setLessonProgressDoc,
  toggleBookmarkDoc,
} from './services/lmsStore';
import { openSourceApi } from './services/openSourceApi';
import type {
  AppTheme,
  CourseItem,
  JlptLevel,
  OpenJlptMeta,
  StudioTarget,
  UserStatsData,
} from './types/lms';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CmsStudioDashboard } from './components/CmsStudioDashboard';
import { SplashScreen } from './components/SplashScreen';
import { MobileAppShell, type MobileTab } from './components/mobile/MobileAppShell';
import { DesktopAppShell, type DesktopTab } from './components/desktop/DesktopAppShell';
import { startSilentListeningPrefetch } from './utils/listeningAudioCache';
import { FloatingTranslateBubble } from './components/FloatingTranslateBubble';
import { STARTER_KANA_COURSE } from './data/kanaCourse';

type WorkspaceMode = 'student' | 'studio';

const EMPTY_STATS: UserStatsData = {
  duckHighScore: 0,
  quizzesCompleted: 0,
  totalCorrect: 0,
  totalAnswered: 0,
  weeklyMinutes: { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0 },
};

function desktopToMobileTab(t: DesktopTab): MobileTab {
  if (t === 'mycourses') return 'courses';
  return t;
}

function mobileToDesktopTab(t: MobileTab): DesktopTab {
  if (t === 'courses') return 'mycourses';
  return t;
}

function LMSApp() {
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('student');
  const [isSmallScreen, setIsSmallScreen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [phonePreview, setPhonePreview] = useState(false);

  // Synchronized tab state across Mobile & Desktop shells
  const [desktopTab, setDesktopTab] = useState<DesktopTab>('home');
  const [openCourseId, setOpenCourseId] = useState<string | null>(null);
  const [studioTarget, setStudioTarget] = useState<StudioTarget | null>(null);
  const [appTheme, setAppTheme] = useState<AppTheme>(() => {
    if (typeof window === 'undefined') return 'yellow';
    const saved = window.localStorage.getItem('kiiro_app_theme');
    return saved === 'dark' || saved === 'blue' ? 'dark' : 'yellow';
  });
  const [showSplash, setShowSplash] = useState<boolean>(true);

  // Firebase Auth
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  // Open-Source Data (evanclan/OpenJLPT)
  const [meta, setMeta] = useState<OpenJlptMeta | null>(null);
  const [openJlptCourses, setOpenJlptCourses] = useState<CourseItem[]>([]);
  const [curriculumLoading, setCurriculumLoading] = useState(true);
  const [curriculumError, setCurriculumError] = useState('');

  // Firestore Persisted Custom Courses & Learner State
  const [customCourses, setCustomCourses] = useState<CourseItem[]>([]);
  const [stats, setStats] = useState<UserStatsData>(EMPTY_STATS);
  const [masteredKanji, setMasteredKanji] = useState<string[]>([]);
  const [completedLessons, setCompletedLessons] = useState<Record<string, boolean>>({});
  const [bookmarks, setBookmarks] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsSmallScreen(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', appTheme);
    window.localStorage.setItem('kiiro_app_theme', appTheme);
  }, [appTheme]);

  // Silently download and cache JLPT listening audio into device IndexedDB
  useEffect(() => {
    startSilentListeningPrefetch(3500);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;
    setCurriculumLoading(true);
    Promise.all([openSourceApi.getMeta(), openSourceApi.getCurriculum('ALL')])
      .then(([metaData, currData]) => {
        if (!active) return;
        setMeta(metaData);
        setOpenJlptCourses(currData.courses);
      })
      .catch((err) => {
        if (!active) return;
        setCurriculumError(
          err instanceof Error ? err.message : 'Unable to reach OpenJLPT upstream API'
        );
      })
      .finally(() => {
        if (active) setCurriculumLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshCustomCourses = useCallback(async () => {
    const list = await fetchCustomCourses(user?.uid);
    if (user) {
      const staleDuplicates = list.filter(
        (c) =>
          c.authorId === user.uid &&
          c.coverType === 'openjlpt' &&
          c.title.includes('(Studio Edition)')
      );
      if (staleDuplicates.length > 0) {
        await Promise.all(staleDuplicates.map((d) => deleteFirestoreCourse(d.id).catch(() => undefined)));
        setCustomCourses(list.filter((c) => !staleDuplicates.some((d) => d.id === c.id)));
        return;
      }
    }
    setCustomCourses(list);
  }, [user]);

  useEffect(() => {
    if (!authReady) return;
    let active = true;
    (async () => {
      try {
        await refreshCustomCourses();
        if (user) {
          await ensureUserDocuments(user);
          const learnerState = await fetchUserLearningState(user.uid);
          if (!active) return;
          setStats(learnerState.stats);
          setMasteredKanji(learnerState.masteredKanji);
          setCompletedLessons(learnerState.completedLessons);
          setBookmarks(learnerState.bookmarks);
        } else {
          setStats(EMPTY_STATS);
          setMasteredKanji([]);
          setCompletedLessons({});
          setBookmarks([]);
        }
      } catch (err) {
        console.error('Firestore hydration error:', err);
      }
    })();
    return () => {
      active = false;
    };
  }, [authReady, user, refreshCustomCourses]);

  const allCourses = useMemo(() => {
    const cleanCustom = customCourses.filter((c) => !c.title.includes('(Studio Edition)'));
    const customIds = new Set(cleanCustom.map((c) => c.id));
    const nonOverriddenOpenJlpt = openJlptCourses.filter((c) => !customIds.has(c.id));
    return [STARTER_KANA_COURSE, ...cleanCustom, ...nonOverriddenOpenJlpt];
  }, [customCourses, openJlptCourses]);

  const handleLogStudyMinutes = useCallback(
    (mins: number) => {
      const dayKey = String(new Date().getDay());
      setStats((prev) => {
        const next: UserStatsData = {
          ...prev,
          weeklyMinutes: {
            ...prev.weeklyMinutes,
            [dayKey]: Math.min(480, (prev.weeklyMinutes[dayKey] || 0) + mins),
          },
        };
        if (user) void saveUserStats(user.uid, next);
        return next;
      });
    },
    [user]
  );

  const handleSaveHighScore = useCallback(
    (score: number) => {
      setStats((prev) => {
        if (score <= prev.duckHighScore) return prev;
        const next: UserStatsData = { ...prev, duckHighScore: score };
        if (user) void saveUserStats(user.uid, next);
        return next;
      });
    },
    [user]
  );

  const handleRecordQuizResult = useCallback(
    (correct: number, total: number) => {
      const dayKey = String(new Date().getDay());
      setStats((prev) => {
        const next: UserStatsData = {
          ...prev,
          quizzesCompleted: prev.quizzesCompleted + 1,
          totalCorrect: prev.totalCorrect + correct,
          totalAnswered: prev.totalAnswered + total,
          weeklyMinutes: {
            ...prev.weeklyMinutes,
            [dayKey]: Math.min(480, (prev.weeklyMinutes[dayKey] || 0) + 10),
          },
        };
        if (user) void saveUserStats(user.uid, next);
        return next;
      });
    },
    [user]
  );

  const handleToggleMasteredKanji = useCallback(
    (kanji: string, level: JlptLevel) => {
      const willMaster = !masteredKanji.includes(kanji);
      setMasteredKanji((prev) =>
        willMaster ? [...prev, kanji] : prev.filter((k) => k !== kanji)
      );
      if (user) void setKanjiMasteryDoc(user.uid, kanji, level, willMaster);
      handleLogStudyMinutes(2);
    },
    [masteredKanji, user, handleLogStudyMinutes]
  );

  const handleToggleLessonComplete = useCallback(
    (courseId: string, lessonId: string) => {
      const nextCompleted = !completedLessons[lessonId];
      setCompletedLessons((prev) => ({ ...prev, [lessonId]: nextCompleted }));
      if (user) void setLessonProgressDoc(user.uid, courseId, lessonId, nextCompleted);
      if (nextCompleted) handleLogStudyMinutes(15);
    },
    [completedLessons, user, handleLogStudyMinutes]
  );

  const handleToggleBookmark = useCallback(
    (courseId: string) => {
      const willSave = !bookmarks.includes(courseId);
      setBookmarks((prev) =>
        willSave ? [...prev, courseId] : prev.filter((id) => id !== courseId)
      );
      if (user) void toggleBookmarkDoc(user.uid, courseId, willSave);
    },
    [bookmarks, user]
  );

  const handleOpenStudio = useCallback((target?: StudioTarget) => {
    setStudioTarget(target || null);
    setWorkspaceMode('studio');
  }, []);

  const handleToggleTheme = useCallback((next?: AppTheme) => {
    setAppTheme((prev) => next || (prev === 'yellow' ? 'dark' : 'yellow'));
  }, []);

  const studentShell = isSmallScreen ? (
    <>
      {showSplash && (
        <SplashScreen
          onFinish={() => setShowSplash(false)}
          appTheme={appTheme}
        />
      )}
      <MobileAppShell
        user={user}
        meta={meta}
        allCourses={allCourses}
        curriculumLoading={curriculumLoading}
        curriculumError={curriculumError}
        stats={stats}
        masteredKanji={masteredKanji}
        completedLessons={completedLessons}
        bookmarks={bookmarks}
        activeTab={desktopToMobileTab(desktopTab)}
        openCourseId={openCourseId}
        appTheme={appTheme}
        onChangeTab={(mTab) => setDesktopTab(mobileToDesktopTab(mTab))}
        onOpenCourse={setOpenCourseId}
        onToggleBookmark={handleToggleBookmark}
        onToggleLessonComplete={handleToggleLessonComplete}
        onToggleMasteredKanji={handleToggleMasteredKanji}
        onLogStudyMinutes={handleLogStudyMinutes}
        onSaveHighScore={handleSaveHighScore}
        onRecordQuizResult={handleRecordQuizResult}
        onSignIn={signInWithGoogle}
        onSignOut={signOutUser}
        onOpenStudio={handleOpenStudio}
        onChangeTheme={handleToggleTheme}
        onShowSplash={() => setShowSplash(true)}
      />
    </>
  ) : phonePreview ? (
    <div className="min-h-screen bg-[#FFF7D6] flex flex-col">
      <header className="bg-white border-b border-zinc-200 px-6 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2.5">
          <img
            src="/assets/aistudio/image_ae216f88_3bf239f6.jpg"
            alt="nihongoflash icon"
            className="w-8 h-8 rounded-xl object-cover shadow-xs"
          />
          <span className="text-base font-extrabold text-zinc-950 whitespace-nowrap shrink-0">
            nihongoflash Mobile
          </span>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Theme Toggle Pill */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 border border-zinc-200 text-xs font-bold">
            <button
              type="button"
              onClick={() => handleToggleTheme('yellow')}
              className={`px-2.5 py-1 rounded-lg transition-colors ${
                appTheme === 'yellow' ? 'bg-[#FFD21E] text-zinc-950 shadow-xs' : 'text-zinc-600'
              }`}
            >
              Light
            </button>
            <button
              type="button"
              onClick={() => handleToggleTheme('dark')}
              className={`px-2.5 py-1 rounded-lg transition-colors ${
                appTheme === 'dark' ? 'bg-zinc-950 text-[#FFD21E] shadow-xs ring-1 ring-[#FFD21E]/50' : 'text-zinc-600'
              }`}
            >
              Dark
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSplash(true)}
            className="px-3 py-2 rounded-xl bg-[#FFF7D6] hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold whitespace-nowrap shrink-0"
          >
            Play Splash
          </button>

          <button
            type="button"
            onClick={() => setPhonePreview(false)}
            className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Monitor className="w-4 h-4" />
            <span>PC / Tablet View</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenStudio()}
            className="px-4 py-2 rounded-xl bg-zinc-950 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <PenSquare className="w-4 h-4" />
            <span>CMS Studio</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-[390px] h-[780px] rounded-[2.75rem] border-[9px] border-zinc-950 shadow-2xl overflow-hidden relative bg-[#FAF9F5]">
          {showSplash && (
            <SplashScreen
              onFinish={() => setShowSplash(false)}
              appTheme={appTheme}
              isEmbeddedPreview={true}
            />
          )}
          <MobileAppShell
            user={user}
            meta={meta}
            allCourses={allCourses}
            curriculumLoading={curriculumLoading}
            curriculumError={curriculumError}
            stats={stats}
            masteredKanji={masteredKanji}
            completedLessons={completedLessons}
            bookmarks={bookmarks}
            activeTab={desktopToMobileTab(desktopTab)}
            openCourseId={openCourseId}
            appTheme={appTheme}
            onChangeTab={(mTab) => setDesktopTab(mobileToDesktopTab(mTab))}
            onOpenCourse={setOpenCourseId}
            onToggleBookmark={handleToggleBookmark}
            onToggleLessonComplete={handleToggleLessonComplete}
            onToggleMasteredKanji={handleToggleMasteredKanji}
            onLogStudyMinutes={handleLogStudyMinutes}
            onSaveHighScore={handleSaveHighScore}
            onRecordQuizResult={handleRecordQuizResult}
            onSignIn={signInWithGoogle}
            onSignOut={signOutUser}
            onOpenStudio={handleOpenStudio}
            onChangeTheme={handleToggleTheme}
            onShowSplash={() => setShowSplash(true)}
            isEmbeddedPreview={true}
          />
          {!showSplash && <FloatingTranslateBubble contained />}
        </div>
      </div>
    </div>
  ) : (
    <>
      {showSplash && (
        <SplashScreen
          onFinish={() => setShowSplash(false)}
          appTheme={appTheme}
        />
      )}
      <DesktopAppShell
        user={user}
        meta={meta}
        allCourses={allCourses}
        curriculumLoading={curriculumLoading}
        curriculumError={curriculumError}
        stats={stats}
        masteredKanji={masteredKanji}
        completedLessons={completedLessons}
        bookmarks={bookmarks}
        activeTab={desktopTab}
        openCourseId={openCourseId}
        appTheme={appTheme}
        onChangeTab={setDesktopTab}
        onOpenCourse={setOpenCourseId}
        onToggleBookmark={handleToggleBookmark}
        onToggleLessonComplete={handleToggleLessonComplete}
        onToggleMasteredKanji={handleToggleMasteredKanji}
        onLogStudyMinutes={handleLogStudyMinutes}
        onSaveHighScore={handleSaveHighScore}
        onRecordQuizResult={handleRecordQuizResult}
        onSignIn={signInWithGoogle}
        onSignOut={signOutUser}
        onOpenStudio={handleOpenStudio}
        onSwitchToMobilePreview={() => setPhonePreview(true)}
        onChangeTheme={handleToggleTheme}
        onShowSplash={() => setShowSplash(true)}
      />
    </>
  );

  return (
    <>
      {workspaceMode === 'studio' && (
        <CmsStudioDashboard
          user={user}
          openJlptCourses={openJlptCourses}
          customCourses={customCourses}
          initialTarget={studioTarget}
          onRefreshCustomCourses={refreshCustomCourses}
          onSignIn={signInWithGoogle}
          onExitStudio={() => {
            setStudioTarget(null);
            setWorkspaceMode('student');
          }}
          onPreviewCourse={(cid) => {
            setStudioTarget(null);
            setWorkspaceMode('student');
            setDesktopTab('mycourses');
            setOpenCourseId(cid);
          }}
        />
      )}
      <div className={workspaceMode === 'studio' ? 'hidden' : 'block'}>
        {studentShell}
      </div>
      {!showSplash && !phonePreview && <FloatingTranslateBubble />}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LMSApp />
    </ErrorBoundary>
  );
}
