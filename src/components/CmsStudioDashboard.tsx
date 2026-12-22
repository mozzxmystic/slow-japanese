import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  CloudDownload,
  Eye,
  Image as ImageIcon,
  Link2,
  LogIn,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CourseItem, JlptLevel, LessonItem, StudioTarget } from '../types/lms';
import {
  addFirestoreLessonMedia,
  createFirestoreCourse,
  createFirestoreLesson,
  deleteFirestoreCourse,
  deleteFirestoreLesson,
  deleteFirestoreLessonMedia,
  updateFirestoreCourse,
  updateFirestoreLesson,
} from '../services/lmsStore';
import { openSourceApi } from '../services/openSourceApi';
import { FuriganaText } from './FuriganaText';
import { MediaRenderer } from './MediaRenderer';
import { buildLessonSections } from '../utils/lessonSections';

interface CmsStudioDashboardProps {
  user: User | null;
  openJlptCourses: CourseItem[];
  customCourses: CourseItem[];
  initialTarget?: StudioTarget | null;
  onRefreshCustomCourses: () => Promise<void>;
  onSignIn: () => Promise<unknown>;
  onExitStudio: () => void;
  onPreviewCourse: (courseId: string) => void;
}

const LEVELS: JlptLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

const DEFAULT_THUMBNAIL_EMBLEMS: Record<JlptLevel, { kana: string; bg: string; accent: string }> = {
  N5: { kana: 'あ', bg: 'bg-[#FFD21E]', accent: 'text-zinc-950' },
  N4: { kana: '漢', bg: 'bg-amber-50', accent: 'text-amber-900' },
  N3: { kana: '語', bg: 'bg-zinc-100', accent: 'text-zinc-900' },
  N2: { kana: '文', bg: 'bg-zinc-900', accent: 'text-[#FFD21E]' },
  N1: { kana: '極', bg: 'bg-zinc-950', accent: 'text-amber-100' },
};

export const CmsStudioDashboard: React.FC<CmsStudioDashboardProps> = ({
  user,
  openJlptCourses,
  customCourses,
  initialTarget,
  onRefreshCustomCourses,
  onSignIn,
  onExitStudio,
  onPreviewCourse,
}) => {
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    initialTarget?.courseId && customCourses.some((c) => c.id === initialTarget.courseId)
      ? initialTarget.courseId
      : customCourses[0]?.id || ''
  );
  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    initialTarget?.lessonId || ''
  );
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [dismissedTargetPrompt, setDismissedTargetPrompt] = useState(false);

  // Editable draft buffers (saved explicitly on button click — never on keystrokes)
  const [courseDraft, setCourseDraft] = useState<{
    level: JlptLevel;
    title: string;
    mentorName: string;
    duration: string;
    description: string;
    thumbnailUrl: string;
    thumbnailSymbol: string;
    thumbnailLabel: string;
    isPublished: boolean;
  }>({
    level: 'N5',
    title: '',
    mentorName: '',
    duration: '',
    description: '',
    thumbnailUrl: '',
    thumbnailSymbol: '',
    thumbnailLabel: '',
    isPublished: true,
  });

  const [lessonDraft, setLessonDraft] = useState<{
    title: string;
    duration: string;
    contentText: string;
  }>({
    title: '',
    duration: '',
    contentText: '',
  });

  const [mediaForm, setMediaForm] = useState<{
    mediaType: 'video' | 'image' | 'document';
    title: string;
    url: string;
    sectionId: string;
  }>({
    mediaType: 'video',
    title: '',
    url: '',
    sectionId: initialTarget?.sectionId || '',
  });

  const [forkLevel, setForkLevel] = useState<JlptLevel>(initialTarget?.level || 'N5');

  const selectedCourse = customCourses.find((c) => c.id === selectedCourseId) || customCourses[0];
  const selectedLesson: LessonItem | undefined =
    selectedCourse?.lessons.find((l) => l.id === selectedLessonId) || selectedCourse?.lessons[0];

  const lessonSectionOptions = useMemo(() => {
    if (!selectedLesson || !selectedCourse) return [];
    const secs = buildLessonSections(
      {
        id: selectedLesson.id,
        title: lessonDraft.title || selectedLesson.title,
        contentText: lessonDraft.contentText || selectedLesson.contentText,
        grammarItems: selectedLesson.grammarItems,
        vocabItems: selectedLesson.vocabItems,
      },
      selectedCourse.level
    );
    return secs.filter((s) => s.kind === 'grammar' || s.kind === 'vocab');
  }, [selectedLesson, selectedCourse, lessonDraft.title, lessonDraft.contentText]);

  useEffect(() => {
    if (initialTarget?.level) {
      setForkLevel(initialTarget.level);
    }
    if (initialTarget?.sectionId) {
      setMediaForm((prev) => ({ ...prev, sectionId: initialTarget.sectionId || '' }));
    }
    if (initialTarget?.courseId && customCourses.some((c) => c.id === initialTarget.courseId)) {
      setSelectedCourseId(initialTarget.courseId);
      if (initialTarget.lessonId) {
        setSelectedLessonId(initialTarget.lessonId);
      }
    }
  }, [initialTarget, customCourses]);

  useEffect(() => {
    if (!selectedCourse && customCourses.length > 0) {
      setSelectedCourseId(customCourses[0].id);
    }
  }, [customCourses, selectedCourse]);

  useEffect(() => {
    if (selectedCourse) {
      setCourseDraft({
        level: selectedCourse.level,
        title: selectedCourse.title,
        mentorName: selectedCourse.mentorName,
        duration: selectedCourse.duration,
        description: selectedCourse.description,
        thumbnailUrl: selectedCourse.thumbnailUrl || '',
        thumbnailSymbol: selectedCourse.thumbnailSymbol || '',
        thumbnailLabel: selectedCourse.thumbnailLabel || '',
        isPublished: selectedCourse.isPublished,
      });
      if (!selectedCourse.lessons.some((l) => l.id === selectedLessonId)) {
        setSelectedLessonId(selectedCourse.lessons[0]?.id || '');
      }
    }
  }, [selectedCourse, selectedLessonId]);

  useEffect(() => {
    if (selectedLesson) {
      setLessonDraft({
        title: selectedLesson.title,
        duration: selectedLesson.duration,
        contentText: selectedLesson.contentText,
      });
    }
  }, [selectedLesson]);

  const handleCreateCourse = async () => {
    if (!user) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const created = await createFirestoreCourse(user.uid, {
        level: 'N5',
        title: 'Custom JLPT Module',
        description: 'Editable JLPT study module created in CMS Studio.',
        mentorName: user.displayName || 'Instructor',
        duration: '4 hours',
        coverType: 'custom',
        isPublished: true,
      });
      await createFirestoreLesson(user.uid, created.id, {
        title: 'Lesson 01 — Introduction',
        duration: '20 mins',
        orderIndex: 0,
        contentText: '{日本語|にほんご}のレッスンです。Edit this text or attach media below.',
      });
      await onRefreshCustomCourses();
      setSelectedCourseId(created.id);
      setStatusMsg('Created new course in Firestore.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to create course');
    } finally {
      setBusy(false);
    }
  };

  const handleImportOpenJlptIntoStudio = async (
    targetLevel: JlptLevel = forkLevel,
    jumpToLessonIndex = 0
  ) => {
    if (!user) return;
    const sourceCourse = openJlptCourses.find((c) => c.level === targetLevel);
    if (!sourceCourse) {
      setStatusMsg(`OpenJLPT ${targetLevel} data is still loading.`);
      return;
    }

    // If this canonical OpenJLPT course is already in Firestore, open it in-place without duplicating
    const existingCanonical = customCourses.find((c) => c.id === sourceCourse.id);
    if (existingCanonical) {
      setSelectedCourseId(existingCanonical.id);
      const targetLesson =
        existingCanonical.lessons[jumpToLessonIndex] || existingCanonical.lessons[0];
      if (targetLesson) setSelectedLessonId(targetLesson.id);
      setDismissedTargetPrompt(true);
      setStatusMsg(`Loaded your editable ${existingCanonical.title}.`);
      return;
    }

    setBusy(true);
    setStatusMsg(`Preparing OpenJLPT ${targetLevel} curriculum for in-place editing...`);
    try {
      const created = await createFirestoreCourse(
        user.uid,
        {
          level: targetLevel,
          title: sourceCourse.title,
          description: sourceCourse.description,
          mentorName: sourceCourse.mentorName,
          duration: sourceCourse.duration,
          coverType: 'openjlpt',
          isPublished: true,
        },
        sourceCourse.id
      );

      const createdLessonIds: string[] = [];
      for (let i = 0; i < sourceCourse.lessons.length; i++) {
        const u = sourceCourse.lessons[i];
        const createdLesson = await createFirestoreLesson(
          user.uid,
          created.id,
          {
            title: u.title,
            duration: u.duration,
            orderIndex: i,
            contentText: u.contentText.slice(0, 18000),
            openJlptRef: u.openJlptRef,
          },
          u.id
        );
        createdLessonIds.push(createdLesson.id);
      }
      await onRefreshCustomCourses();
      setSelectedCourseId(created.id);
      if (createdLessonIds[jumpToLessonIndex]) {
        setSelectedLessonId(createdLessonIds[jumpToLessonIndex]);
      } else if (createdLessonIds[0]) {
        setSelectedLessonId(createdLessonIds[0]);
      }
      setDismissedTargetPrompt(true);
      setStatusMsg(
        `Saved ${createdLessonIds.length} lessons of OpenJLPT ${targetLevel} for direct editing (no duplicate created).`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to prepare OpenJLPT course');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCourse = async () => {
    if (!selectedCourse || !user) return;
    setBusy(true);
    setStatusMsg('');
    try {
      await updateFirestoreCourse(selectedCourse.id, courseDraft);
      await onRefreshCustomCourses();
      setStatusMsg('Saved course title, description & thumbnail to Firestore.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save course');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadCourseThumbnail = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedCourse || !user) return;
    setBusy(true);
    setStatusMsg('Uploading thumbnail image...');
    try {
      const uploaded = await openSourceApi.uploadLocalMedia(file);
      if (uploaded.mediaType !== 'image') {
        setStatusMsg('Please choose an image file (PNG, JPG, WebP) for the course thumbnail.');
        return;
      }
      setCourseDraft((prev) => ({ ...prev, thumbnailUrl: uploaded.url }));
      await updateFirestoreCourse(selectedCourse.id, { thumbnailUrl: uploaded.url });
      await onRefreshCustomCourses();
      setStatusMsg('Uploaded & saved course thumbnail image!');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Thumbnail upload failed');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleDeleteCourse = async () => {
    if (!selectedCourse || !user) return;
    setBusy(true);
    try {
      await deleteFirestoreCourse(selectedCourse.id);
      await onRefreshCustomCourses();
      setSelectedCourseId('');
      setStatusMsg('Deleted course from Firestore.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to delete course');
    } finally {
      setBusy(false);
    }
  };

  const handleAddLesson = async () => {
    if (!selectedCourse || !user) return;
    setBusy(true);
    try {
      const created = await createFirestoreLesson(user.uid, selectedCourse.id, {
        title: `Lesson ${String(selectedCourse.lessons.length + 1).padStart(2, '0')}`,
        duration: '25 mins',
        orderIndex: selectedCourse.lessons.length,
        contentText: 'Add Japanese notes here. Use {漢字|かんじ} for furigana.',
      });
      await onRefreshCustomCourses();
      setSelectedLessonId(created.id);
      setStatusMsg('Added new lesson.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to add lesson');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLesson = async () => {
    if (!selectedCourse || !selectedLesson || !user) return;
    setBusy(true);
    try {
      await updateFirestoreLesson(selectedCourse.id, selectedLesson.id, lessonDraft);
      await onRefreshCustomCourses();
      setStatusMsg('Saved lesson material to Firestore.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save lesson');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    if (!selectedCourse || !user) return;
    setBusy(true);
    try {
      await deleteFirestoreLesson(selectedCourse.id, lessonId);
      await onRefreshCustomCourses();
      setStatusMsg('Deleted lesson.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to delete lesson');
    } finally {
      setBusy(false);
    }
  };

  const resolveSelectedSectionMeta = () => {
    const sid = mediaForm.sectionId.trim();
    if (!sid) return {};
    const matched = lessonSectionOptions.find((s) => s.sectionKey === sid || s.id === sid);
    return {
      sectionId: matched ? matched.sectionKey : sid,
      sectionLabel: matched ? matched.label : sid,
    };
  };

  const handleUploadLocalFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedCourse || !selectedLesson || !user) return;
    setBusy(true);
    setStatusMsg('Uploading local file to server...');
    try {
      const uploaded = await openSourceApi.uploadLocalMedia(file);
      const sectionMeta = resolveSelectedSectionMeta();
      await addFirestoreLessonMedia(user.uid, selectedCourse.id, selectedLesson.id, {
        mediaType: uploaded.mediaType,
        sourceType: 'local',
        title: uploaded.title,
        url: uploaded.url,
        mimeType: uploaded.mimeType,
        ...sectionMeta,
      });
      await onRefreshCustomCourses();
      setStatusMsg(
        sectionMeta.sectionLabel
          ? `Uploaded "${uploaded.title}" for section ${sectionMeta.sectionLabel}.`
          : `Uploaded "${uploaded.title}" and linked to whole lesson.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleAddMediaLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse || !selectedLesson || !user || !mediaForm.url.trim()) return;
    setBusy(true);
    try {
      const sectionMeta = resolveSelectedSectionMeta();
      await addFirestoreLessonMedia(user.uid, selectedCourse.id, selectedLesson.id, {
        mediaType: mediaForm.mediaType,
        sourceType: 'link',
        title: mediaForm.title.trim() || 'External Resource',
        url: mediaForm.url.trim(),
        ...sectionMeta,
      });
      await onRefreshCustomCourses();
      setMediaForm({ ...mediaForm, title: '', url: '' });
      setStatusMsg(
        sectionMeta.sectionLabel
          ? `Attached link to section ${sectionMeta.sectionLabel}.`
          : 'Attached external media link to whole lesson.'
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to attach media link');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMedia = async (mediaId: string) => {
    if (!selectedCourse || !selectedLesson || !user) return;
    setBusy(true);
    try {
      await deleteFirestoreLessonMedia(selectedCourse.id, selectedLesson.id, mediaId);
      await onRefreshCustomCourses();
      setStatusMsg('Removed media attachment.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to remove media');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F5]">
      {/* Dedicated Separated Studio Top Bar (3-Zone Contract) */}
      <header className="bg-zinc-950 text-white border-b border-zinc-800 px-6 py-3.5 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8">
          <div className="text-base font-bold tracking-tight whitespace-nowrap shrink-0">
            nihongoflash Studio
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-300">
            <button
              type="button"
              onClick={onExitStudio}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Student LMS</span>
            </button>
            <span className="text-zinc-600">/</span>
            <span className="text-white whitespace-nowrap shrink-0">Curriculum & Media Editor</span>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleCreateCourse}
                className="px-4 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>New Course</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="px-4 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Studio Toolbar */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onExitStudio}
                className="md:hidden px-3 py-1.5 rounded-lg bg-zinc-100 text-xs font-semibold flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>LMS</span>
              </button>
              <h1 className="text-lg sm:text-xl font-bold text-zinc-900">
                Separated Material & Media CMS
              </h1>
            </div>
            <p className="text-xs text-zinc-500">
              Create N5–N1 modules, edit Japanese lessons with furigana, upload local files, or link external videos and PDFs to Firestore.
            </p>
          </div>

          {user && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={forkLevel}
                onChange={(e) => setForkLevel(e.target.value as JlptLevel)}
                className="px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-semibold outline-none"
              >
                {LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    OpenJLPT {lv}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleImportOpenJlptIntoStudio(forkLevel, 0)}
                className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <CloudDownload className="w-4 h-4" />
                <span>Import OpenJLPT Unit</span>
              </button>
            </div>
          )}
        </div>

        {user &&
          initialTarget?.isOpenJlpt &&
          !dismissedTargetPrompt &&
          !customCourses.some((c) => c.id === initialTarget.courseId) && (
          <div className="rounded-2xl bg-[#FFF7D6] border border-[#FFD21E] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-zinc-900">
              <span className="font-bold">Ready to edit:</span>{' '}
              <span>{initialTarget.lessonTitle || `JLPT ${initialTarget.level}`}</span>
              <span className="text-zinc-600 ml-1">
                (Enable Firestore editing for this level in-place without duplicating)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void handleImportOpenJlptIntoStudio(
                    initialTarget.level || forkLevel,
                    initialTarget.lessonIndex || 0
                  )
                }
                className="px-4 py-2 rounded-xl bg-zinc-950 text-white text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                Edit {initialTarget.level} Lesson in Studio
              </button>
              <button
                type="button"
                onClick={() => setDismissedTargetPrompt(true)}
                className="px-3 py-2 rounded-xl bg-white text-zinc-700 text-xs font-semibold"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-semibold text-amber-900">
            {statusMsg}
          </div>
        )}

        {!user ? (
          <div className="bg-white rounded-3xl p-10 border border-zinc-200 text-center max-w-lg mx-auto space-y-4">
            <h2 className="text-xl font-bold text-zinc-900">Sign in to Access CMS Database</h2>
            <p className="text-sm text-zinc-600">
              Authenticate with Google so your custom N5–N1 courses, lesson text edits, and uploaded videos/images/PDFs are securely saved to Firebase Firestore.
            </p>
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="px-6 py-3 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 font-bold text-sm inline-flex items-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign in with Google</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Sidebar: Course & Lesson Tree */}
            <div className="lg:col-span-4 space-y-5">
              <div className="bg-white rounded-2xl p-5 border border-zinc-200 space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-zinc-500">Studio Courses ({customCourses.length})</label>
                  {selectedCourse && (
                    <button
                      type="button"
                      onClick={() => onPreviewCourse(selectedCourse.id)}
                      className="text-xs font-semibold text-amber-700 hover:underline flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                  )}
                </div>

                {customCourses.length === 0 ? (
                  <div className="text-xs text-zinc-500 py-4 px-3 text-center border border-dashed border-zinc-200 rounded-xl space-y-2.5">
                    <div>Select any JLPT level below to customize its thumbnail, title &amp; description, or create a new course.</div>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {LEVELS.map((lv) => (
                        <button
                          key={lv}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleImportOpenJlptIntoStudio(lv, 0)}
                          className="px-2.5 py-1 rounded-lg bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 font-bold text-[11px]"
                        >
                          Edit {lv}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <select
                      value={selectedCourse?.id || ''}
                      onChange={(e) => setSelectedCourseId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-sm font-semibold outline-none"
                    >
                      {customCourses.map((c) => (
                        <option key={c.id} value={c.id}>
                          [{c.level}] {c.title}
                        </option>
                      ))}
                    </select>

                    {/* Quick 1-click button to bring in any unimported N5-N1 level */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold text-zinc-400">Quick Edit JLPT:</span>
                      {LEVELS.map((lv) => {
                        const existing = customCourses.find((c) => c.id === `openjlpt-${lv.toLowerCase()}`);
                        return (
                          <button
                            key={lv}
                            type="button"
                            disabled={busy}
                            onClick={() => void handleImportOpenJlptIntoStudio(lv, 0)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              selectedCourse?.id === `openjlpt-${lv.toLowerCase()}`
                                ? 'bg-zinc-950 border-zinc-950 text-white'
                                : existing
                                ? 'bg-amber-50 border-amber-200 text-amber-800 hover:border-amber-400'
                                : 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:border-zinc-400'
                            }`}
                          >
                            {lv}
                          </button>
                        );
                      })}
                    </div>

                    {selectedCourse && (
                      <div className="space-y-3 pt-2 border-t border-zinc-100">
                        {/* Course Thumbnail Editor + Live Preview */}
                        <div className="rounded-2xl bg-[#FAF9F5] border border-zinc-200 p-3 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-zinc-600 flex items-center gap-1">
                              <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                              <span>Course Thumbnail</span>
                            </span>
                            {courseDraft.thumbnailUrl && (
                              <button
                                type="button"
                                onClick={() => setCourseDraft({ ...courseDraft, thumbnailUrl: '' })}
                                className="text-[10px] font-bold text-rose-600 hover:underline flex items-center gap-0.5"
                              >
                                <X className="w-3 h-3" />
                                <span>Clear Image</span>
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-3">
                            {/* Live Preview Box */}
                            {(() => {
                              const emblem = DEFAULT_THUMBNAIL_EMBLEMS[courseDraft.level] || DEFAULT_THUMBNAIL_EMBLEMS.N5;
                              const displaySymbol = courseDraft.thumbnailSymbol.trim() || emblem.kana;
                              const displayLabel = courseDraft.thumbnailLabel.trim() || courseDraft.level;
                              return courseDraft.thumbnailUrl ? (
                                <img
                                  src={courseDraft.thumbnailUrl}
                                  alt={courseDraft.title || 'Course thumbnail'}
                                  className="w-16 h-16 rounded-2xl object-cover border border-zinc-200 shrink-0 bg-white"
                                />
                              ) : (
                                <div
                                  className={`w-16 h-16 rounded-2xl ${emblem.bg} ${emblem.accent} flex flex-col items-center justify-center shrink-0 px-1 text-center`}
                                >
                                  <span className="jp-font text-xl font-extrabold leading-tight truncate max-w-full">
                                    {displaySymbol}
                                  </span>
                                  <span className="text-[9px] font-bold mt-0.5 truncate max-w-full">
                                    {displayLabel}
                                  </span>
                                </div>
                              );
                            })()}

                            <div className="flex-1 min-w-0 space-y-1.5">
                              <label className="w-full py-1.5 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1.5">
                                <Upload className="w-3.5 h-3.5" />
                                <span>{busy ? 'Uploading...' : 'Upload Thumbnail Picture'}</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={handleUploadCourseThumbnail}
                                  className="hidden"
                                />
                              </label>
                              <input
                                value={courseDraft.thumbnailUrl}
                                onChange={(e) =>
                                  setCourseDraft({ ...courseDraft, thumbnailUrl: e.target.value })
                                }
                                placeholder="Or paste image URL (https://...)"
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 text-[11px] outline-none"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-0.5">
                            <div>
                              <label className="text-[10px] font-medium text-zinc-500">
                                Emblem Text (replaces あ)
                              </label>
                              <input
                                value={courseDraft.thumbnailSymbol}
                                maxLength={24}
                                onChange={(e) =>
                                  setCourseDraft({ ...courseDraft, thumbnailSymbol: e.target.value })
                                }
                                placeholder={DEFAULT_THUMBNAIL_EMBLEMS[courseDraft.level].kana}
                                className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 text-xs font-bold jp-font"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-medium text-zinc-500">
                                Sub-Badge (replaces {courseDraft.level})
                              </label>
                              <input
                                value={courseDraft.thumbnailLabel}
                                maxLength={24}
                                onChange={(e) =>
                                  setCourseDraft({ ...courseDraft, thumbnailLabel: e.target.value })
                                }
                                placeholder={courseDraft.level}
                                className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 text-xs font-semibold"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="text-[11px] font-medium text-zinc-500">Level</label>
                            <select
                              value={courseDraft.level}
                              onChange={(e) =>
                                setCourseDraft({ ...courseDraft, level: e.target.value as JlptLevel })
                              }
                              className="mt-1 w-full px-2.5 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-semibold"
                            >
                              {LEVELS.map((lv) => (
                                <option key={lv} value={lv}>
                                  {lv}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-span-2">
                            <label className="text-[11px] font-medium text-zinc-500">Duration</label>
                            <input
                              value={courseDraft.duration}
                              onChange={(e) =>
                                setCourseDraft({ ...courseDraft, duration: e.target.value })
                              }
                              className="mt-1 w-full px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[11px] font-medium text-zinc-500">Course Title</label>
                          <input
                            value={courseDraft.title}
                            onChange={(e) =>
                              setCourseDraft({ ...courseDraft, title: e.target.value })
                            }
                            className="mt-1 w-full px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-semibold"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-medium text-zinc-500">Instructor</label>
                          <input
                            value={courseDraft.mentorName}
                            onChange={(e) =>
                              setCourseDraft({ ...courseDraft, mentorName: e.target.value })
                            }
                            className="mt-1 w-full px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-medium text-zinc-500">Description</label>
                          <textarea
                            rows={2}
                            value={courseDraft.description}
                            onChange={(e) =>
                              setCourseDraft({ ...courseDraft, description: e.target.value })
                            }
                            className="mt-1 w-full px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs"
                          />
                        </div>

                        <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700">
                          <input
                            type="checkbox"
                            checked={courseDraft.isPublished}
                            onChange={(e) =>
                              setCourseDraft({ ...courseDraft, isPublished: e.target.checked })
                            }
                            className="rounded border-zinc-300"
                          />
                          <span>Published to Student LMS</span>
                        </label>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleSaveCourse}
                            className="flex-1 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 font-bold text-xs flex items-center justify-center gap-1.5"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Save Course</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleDeleteCourse}
                            className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600"
                            title="Delete Course"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Lessons List */}
              {selectedCourse && (
                <div className="bg-white rounded-2xl p-5 border border-zinc-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-500">
                      Lessons ({selectedCourse.lessons.length})
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleAddLesson}
                      className="px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Lesson</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {selectedCourse.lessons.map((l) => (
                      <div
                        key={l.id}
                        onClick={() => setSelectedLessonId(l.id)}
                        className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                          selectedLesson?.id === l.id
                            ? 'bg-amber-50 border-[#FFD21E]'
                            : 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-zinc-900 truncate">{l.title}</div>
                          <div className="text-[11px] text-zinc-500 tabular-nums">
                            {l.duration} · {l.media.length} media
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteLesson(l.id);
                          }}
                          className="p-1.5 text-zinc-400 hover:text-rose-600 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Editor: Lesson Text & Media Manager */}
            <div className="lg:col-span-8">
              {selectedLesson ? (
                <div className="bg-white rounded-2xl p-5 sm:p-6 border border-zinc-200 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4">
                    <h2 className="text-base font-bold text-zinc-900">Edit Lesson Material</h2>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSaveLesson}
                      className="px-4 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      <span>Save Lesson Changes</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="text-xs font-semibold text-zinc-600">Lesson Title</label>
                      <input
                        value={lessonDraft.title}
                        onChange={(e) => setLessonDraft({ ...lessonDraft, title: e.target.value })}
                        className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-sm font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-zinc-600">Duration</label>
                      <input
                        value={lessonDraft.duration}
                        onChange={(e) =>
                          setLessonDraft({ ...lessonDraft, duration: e.target.value })
                        }
                        className="mt-1 w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-zinc-600">
                        Lesson Content (supports {'{漢字|かんじ}'} furigana)
                      </label>
                      <textarea
                        rows={8}
                        value={lessonDraft.contentText}
                        onChange={(e) =>
                          setLessonDraft({ ...lessonDraft, contentText: e.target.value })
                        }
                        className="mt-1 w-full p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 text-sm jp-font outline-none focus:border-zinc-900"
                      />
                    </div>
                    <div className="rounded-xl bg-[#FAF9F5] border border-zinc-200 p-4 overflow-y-auto max-h-60">
                      <div className="text-[11px] font-semibold text-zinc-500 mb-2">
                        Live Furigana Preview
                      </div>
                      <FuriganaText text={lessonDraft.contentText} />
                    </div>
                  </div>

                  {/* Media Upload & Links Section */}
                  <div className="border-t border-zinc-100 pt-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-zinc-900">
                          Lesson Media (Local Uploads & External Links)
                        </h3>
                        <p className="text-xs text-zinc-500">
                          Upload videos, images, or PDFs directly to the server, or link YouTube, MP4, image, or document URLs.
                        </p>
                      </div>

                      <label className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0">
                        <Upload className="w-4 h-4" />
                        <span>{busy ? 'Uploading...' : 'Upload Local File'}</span>
                        <input
                          type="file"
                          accept="video/*,image/*,.pdf,.txt,.md,.doc,.docx"
                          onChange={handleUploadLocalFile}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {/* Section Target Picker (attach media to whole lesson or a specific grammar/vocab section) */}
                    {lessonSectionOptions.length > 0 && (
                      <div className="bg-[#FFFDF5] border border-amber-200/90 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-zinc-900">
                            Attach Media To Section
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            Target a specific grammar/vocab item (e.g. 〜が, 〜に) or keep it on the whole lesson.
                          </div>
                        </div>
                        <select
                          value={mediaForm.sectionId}
                          onChange={(e) =>
                            setMediaForm({ ...mediaForm, sectionId: e.target.value })
                          }
                          className="min-w-[200px] max-w-full px-3 py-2 rounded-xl bg-white border border-amber-300 text-xs font-semibold jp-font"
                        >
                          <option value="">All sections (whole lesson)</option>
                          {lessonSectionOptions.map((sec, idx) => (
                            <option key={sec.sectionKey} value={sec.sectionKey}>
                              {String(idx + 1).padStart(2, '0')}. {sec.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <form
                      onSubmit={handleAddMediaLink}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-[#FAF9F5] p-3.5 rounded-2xl border border-zinc-200"
                    >
                      <select
                        value={mediaForm.mediaType}
                        onChange={(e) =>
                          setMediaForm({
                            ...mediaForm,
                            mediaType: e.target.value as 'video' | 'image' | 'document',
                          })
                        }
                        className="sm:col-span-3 px-3 py-2 rounded-xl bg-white border border-zinc-200 text-xs font-semibold"
                      >
                        <option value="video">Video / YouTube</option>
                        <option value="image">Image URL</option>
                        <option value="document">PDF / Document URL</option>
                      </select>

                      <input
                        value={mediaForm.title}
                        onChange={(e) => setMediaForm({ ...mediaForm, title: e.target.value })}
                        placeholder="Title (optional)"
                        className="sm:col-span-3 px-3 py-2 rounded-xl bg-white border border-zinc-200 text-xs"
                      />

                      <input
                        value={mediaForm.url}
                        onChange={(e) => setMediaForm({ ...mediaForm, url: e.target.value })}
                        placeholder="Paste video, image, or document URL..."
                        className="sm:col-span-4 px-3 py-2 rounded-xl bg-white border border-zinc-200 text-xs"
                      />

                      <button
                        type="submit"
                        disabled={busy || !mediaForm.url.trim()}
                        className="sm:col-span-2 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-50"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Add Link</span>
                      </button>
                    </form>

                    {/* Attached Media List */}
                    <div className="space-y-3">
                      {selectedLesson.media.map((m) => (
                        <div key={m.id} className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span
                              className={`jp-font font-bold px-2.5 py-0.5 rounded-lg border ${
                                m.sectionId
                                  ? 'bg-[#FFF7D6] border-amber-300 text-amber-900'
                                  : 'bg-zinc-100 border-zinc-200 text-zinc-600'
                              }`}
                            >
                              {m.sectionId
                                ? `Section: ${m.sectionLabel || m.sectionId}`
                                : 'All sections'}
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRemoveMedia(m.id)}
                              className="text-xs font-semibold text-rose-600 hover:underline"
                            >
                              Remove "{m.title}"
                            </button>
                          </div>
                          <MediaRenderer item={m} />
                        </div>
                      ))}
                      {selectedLesson.media.length === 0 && (
                        <div className="text-center py-6 text-xs text-zinc-400 border border-dashed border-zinc-200 rounded-2xl">
                          No media attached yet. Upload a local file or add an external URL above.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-2xl p-10 border border-zinc-200 text-center text-sm text-zinc-500">
                  Select or create a course and lesson on the left to begin editing materials.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
