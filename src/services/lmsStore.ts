import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  CourseItem,
  JlptLevel,
  LessonItem,
  LessonMediaItem,
  UserStatsData,
} from '../types/lms';

const DEFAULT_STATS: UserStatsData = {
  duckHighScore: 0,
  quizzesCompleted: 0,
  totalCorrect: 0,
  totalAnswered: 0,
  weeklyMinutes: { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0 },
};

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export async function ensureUserDocuments(user: User): Promise<void> {
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: (user.displayName || 'JLPT Learner').slice(0, 100),
        photoUrl: (user.photoURL || '').slice(0, 500),
        role: 'creator',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }

  if (user.email) {
    const privRef = doc(db, 'users', user.uid, 'private', 'info');
    try {
      const pSnap = await getDoc(privRef);
      if (!pSnap.exists()) {
        await setDoc(privRef, {
          uid: user.uid,
          email: user.email.slice(0, 200),
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/private/info`);
    }
  }

  const statsRef = doc(db, 'users', user.uid, 'stats', 'summary');
  try {
    const sSnap = await getDoc(statsRef);
    if (!sSnap.exists()) {
      await setDoc(statsRef, {
        uid: user.uid,
        ...DEFAULT_STATS,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/stats/summary`);
  }
}

export async function fetchUserLearningState(uid: string): Promise<{
  stats: UserStatsData;
  masteredKanji: string[];
  completedLessons: Record<string, boolean>;
  bookmarks: string[];
}> {
  const statsPath = `users/${uid}/stats/summary`;
  let stats: UserStatsData = { ...DEFAULT_STATS };
  try {
    const sSnap = await getDoc(doc(db, 'users', uid, 'stats', 'summary'));
    if (sSnap.exists()) {
      const data = sSnap.data();
      stats = {
        duckHighScore: Number(data.duckHighScore || 0),
        quizzesCompleted: Number(data.quizzesCompleted || 0),
        totalCorrect: Number(data.totalCorrect || 0),
        totalAnswered: Number(data.totalAnswered || 0),
        weeklyMinutes: (data.weeklyMinutes as Record<string, number>) || DEFAULT_STATS.weeklyMinutes,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, statsPath);
  }

  const masteredKanji: string[] = [];
  const kanjiPath = `users/${uid}/kanjiMastery`;
  try {
    const q = query(collection(db, 'users', uid, 'kanjiMastery'), where('uid', '==', uid), limit(300));
    const snap = await getDocs(q);
    snap.forEach((d) => {
      const data = d.data();
      if (data.mastered && typeof data.kanji === 'string') {
        masteredKanji.push(data.kanji);
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, kanjiPath);
  }

  const completedLessons: Record<string, boolean> = {};
  const progressPath = `users/${uid}/lessonProgress`;
  try {
    const q = query(collection(db, 'users', uid, 'lessonProgress'), where('uid', '==', uid), limit(300));
    const snap = await getDocs(q);
    snap.forEach((d) => {
      const data = d.data();
      if (data.completed && typeof data.lessonId === 'string') {
        completedLessons[data.lessonId] = true;
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, progressPath);
  }

  const bookmarks: string[] = [];
  const bmPath = `users/${uid}/bookmarks`;
  try {
    const q = query(collection(db, 'users', uid, 'bookmarks'), where('uid', '==', uid), limit(100));
    const snap = await getDocs(q);
    snap.forEach((d) => {
      const data = d.data();
      if (typeof data.courseId === 'string') bookmarks.push(data.courseId);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, bmPath);
  }

  return { stats, masteredKanji, completedLessons, bookmarks };
}

export async function saveUserStats(uid: string, stats: UserStatsData): Promise<void> {
  const path = `users/${uid}/stats/summary`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'stats', 'summary'),
      {
        uid,
        duckHighScore: Math.max(0, Math.round(stats.duckHighScore)),
        quizzesCompleted: Math.max(0, Math.round(stats.quizzesCompleted)),
        totalCorrect: Math.max(0, Math.round(stats.totalCorrect)),
        totalAnswered: Math.max(0, Math.round(stats.totalAnswered)),
        weeklyMinutes: stats.weeklyMinutes,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setKanjiMasteryDoc(
  uid: string,
  kanji: string,
  level: JlptLevel,
  mastered: boolean
): Promise<void> {
  const docId = `k_${Array.from(kanji).map((c) => c.codePointAt(0)?.toString(16)).join('_')}`;
  const path = `users/${uid}/kanjiMastery/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'kanjiMastery', docId), {
      uid,
      kanji,
      level,
      mastered,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setLessonProgressDoc(
  uid: string,
  courseId: string,
  lessonId: string,
  completed: boolean
): Promise<void> {
  const safeProgressId = `${courseId}__${lessonId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/lessonProgress/${safeProgressId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'lessonProgress', safeProgressId), {
      uid,
      courseId: courseId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
      lessonId: lessonId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
      completed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleBookmarkDoc(
  uid: string,
  courseId: string,
  shouldBookmark: boolean
): Promise<void> {
  const safeId = courseId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/bookmarks/${safeId}`;
  try {
    if (shouldBookmark) {
      await setDoc(doc(db, 'users', uid, 'bookmarks', safeId), {
        uid,
        courseId: safeId,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'users', uid, 'bookmarks', safeId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// =========================================================================
// Creator CMS Courses, Lessons & Media (Firestore)
// =========================================================================
export async function fetchCustomCourses(uid?: string | null): Promise<CourseItem[]> {
  const loadedCourses = new Map<string, CourseItem>();

  try {
    const pubQuery = query(collection(db, 'courses'), where('isPublished', '==', true), limit(50));
    const pubSnap = await getDocs(pubQuery);
    pubSnap.forEach((d) => {
      const data = d.data();
      loadedCourses.set(d.id, {
        id: d.id,
        authorId: data.authorId,
        level: data.level,
        title: data.title,
        description: data.description,
        mentorName: data.mentorName,
        duration: data.duration,
        coverType: data.coverType || 'custom',
        thumbnailUrl: data.thumbnailUrl || '',
        thumbnailSymbol: data.thumbnailSymbol || '',
        thumbnailLabel: data.thumbnailLabel || '',
        isPublished: Boolean(data.isPublished),
        lessons: [],
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'courses');
  }

  if (uid) {
    try {
      const myQuery = query(collection(db, 'courses'), where('authorId', '==', uid), limit(50));
      const mySnap = await getDocs(myQuery);
      mySnap.forEach((d) => {
        const data = d.data();
        loadedCourses.set(d.id, {
          id: d.id,
          authorId: data.authorId,
          level: data.level,
          title: data.title,
          description: data.description,
          mentorName: data.mentorName,
          duration: data.duration,
          coverType: data.coverType || 'custom',
          thumbnailUrl: data.thumbnailUrl || '',
          thumbnailSymbol: data.thumbnailSymbol || '',
          thumbnailLabel: data.thumbnailLabel || '',
          isPublished: Boolean(data.isPublished),
          lessons: [],
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'courses');
    }
  }

  // Hydrate lessons and media for each Firestore course
  const coursesArr = Array.from(loadedCourses.values());
  await Promise.all(
    coursesArr.map(async (course) => {
      const lessonsPath = `courses/${course.id}/lessons`;
      try {
        const lSnap = await getDocs(query(collection(db, 'courses', course.id, 'lessons'), limit(50)));
        const lessons: LessonItem[] = [];
        for (const lDoc of lSnap.docs) {
          const ld = lDoc.data();
          const mediaPath = `courses/${course.id}/lessons/${lDoc.id}/media`;
          let media: LessonMediaItem[] = [];
          try {
            const mSnap = await getDocs(query(collection(db, 'courses', course.id, 'lessons', lDoc.id, 'media'), limit(30)));
            media = mSnap.docs.map((m) => {
              const md = m.data();
              return {
                id: m.id,
                lessonId: lDoc.id,
                courseId: course.id,
                authorId: md.authorId,
                mediaType: md.mediaType,
                sourceType: md.sourceType,
                title: md.title,
                url: md.url,
                mimeType: md.mimeType,
                sectionId: md.sectionId,
                sectionLabel: md.sectionLabel,
              };
            });
          } catch (error) {
            handleFirestoreError(error, OperationType.LIST, mediaPath);
          }

          lessons.push({
            id: lDoc.id,
            courseId: course.id,
            authorId: ld.authorId,
            title: ld.title,
            duration: ld.duration,
            orderIndex: Number(ld.orderIndex || 0),
            contentText: ld.contentText,
            openJlptRef: ld.openJlptRef,
            media,
          });
        }
        lessons.sort((a, b) => a.orderIndex - b.orderIndex);
        course.lessons = lessons;
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, lessonsPath);
      }
    })
  );

  return coursesArr;
}

export async function createFirestoreCourse(
  uid: string,
  input: Omit<CourseItem, 'id' | 'lessons' | 'authorId'>,
  customId?: string
): Promise<CourseItem> {
  const courseId = customId || makeSafeId('course');
  const path = `courses/${courseId}`;
  try {
    const payload: Record<string, unknown> = {
      courseId,
      authorId: uid,
      level: input.level,
      title: input.title.slice(0, 160),
      description: input.description.slice(0, 2000),
      mentorName: input.mentorName.slice(0, 100),
      duration: input.duration.slice(0, 50),
      coverType: input.coverType,
      isPublished: input.isPublished,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.thumbnailUrl) payload.thumbnailUrl = input.thumbnailUrl.slice(0, 1000);
    if (input.thumbnailSymbol) payload.thumbnailSymbol = input.thumbnailSymbol.slice(0, 24);
    if (input.thumbnailLabel) payload.thumbnailLabel = input.thumbnailLabel.slice(0, 24);

    await setDoc(doc(db, 'courses', courseId), payload);
    return { id: courseId, authorId: uid, ...input, lessons: [] };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFirestoreCourse(
  courseId: string,
  patch: Partial<
    Pick<
      CourseItem,
      | 'level'
      | 'title'
      | 'description'
      | 'mentorName'
      | 'duration'
      | 'coverType'
      | 'thumbnailUrl'
      | 'thumbnailSymbol'
      | 'thumbnailLabel'
      | 'isPublished'
    >
  >
): Promise<void> {
  const path = `courses/${courseId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.level) clean.level = patch.level;
    if (patch.title !== undefined) clean.title = patch.title.slice(0, 160);
    if (patch.description !== undefined) clean.description = patch.description.slice(0, 2000);
    if (patch.mentorName !== undefined) clean.mentorName = patch.mentorName.slice(0, 100);
    if (patch.duration !== undefined) clean.duration = patch.duration.slice(0, 50);
    if (patch.coverType) clean.coverType = patch.coverType;
    if (patch.thumbnailUrl !== undefined) clean.thumbnailUrl = patch.thumbnailUrl.slice(0, 1000);
    if (patch.thumbnailSymbol !== undefined) clean.thumbnailSymbol = patch.thumbnailSymbol.slice(0, 24);
    if (patch.thumbnailLabel !== undefined) clean.thumbnailLabel = patch.thumbnailLabel.slice(0, 24);
    if (patch.isPublished !== undefined) clean.isPublished = patch.isPublished;
    await updateDoc(doc(db, 'courses', courseId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFirestoreCourse(courseId: string): Promise<void> {
  const path = `courses/${courseId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createFirestoreLesson(
  uid: string,
  courseId: string,
  input: Omit<LessonItem, 'id' | 'courseId' | 'authorId' | 'media'>,
  customLessonId?: string
): Promise<LessonItem> {
  const lessonId = customLessonId || makeSafeId('lesson');
  const path = `courses/${courseId}/lessons/${lessonId}`;
  try {
    const payload: Record<string, unknown> = {
      lessonId,
      courseId,
      authorId: uid,
      title: input.title.slice(0, 180),
      duration: input.duration.slice(0, 50),
      orderIndex: input.orderIndex,
      contentText: input.contentText.slice(0, 20000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.openJlptRef) payload.openJlptRef = input.openJlptRef.slice(0, 200);
    await setDoc(doc(db, 'courses', courseId, 'lessons', lessonId), payload);
    return {
      id: lessonId,
      courseId,
      authorId: uid,
      ...input,
      media: [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFirestoreLesson(
  courseId: string,
  lessonId: string,
  patch: Partial<Pick<LessonItem, 'title' | 'duration' | 'orderIndex' | 'contentText' | 'openJlptRef'>>
): Promise<void> {
  const path = `courses/${courseId}/lessons/${lessonId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.title !== undefined) clean.title = patch.title.slice(0, 180);
    if (patch.duration !== undefined) clean.duration = patch.duration.slice(0, 50);
    if (patch.orderIndex !== undefined) clean.orderIndex = patch.orderIndex;
    if (patch.contentText !== undefined) clean.contentText = patch.contentText.slice(0, 20000);
    if (patch.openJlptRef !== undefined) clean.openJlptRef = patch.openJlptRef.slice(0, 200);
    await updateDoc(doc(db, 'courses', courseId, 'lessons', lessonId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFirestoreLesson(courseId: string, lessonId: string): Promise<void> {
  const path = `courses/${courseId}/lessons/${lessonId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId, 'lessons', lessonId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addFirestoreLessonMedia(
  uid: string,
  courseId: string,
  lessonId: string,
  input: Omit<LessonMediaItem, 'id' | 'courseId' | 'lessonId' | 'authorId'>
): Promise<LessonMediaItem> {
  const mediaId = makeSafeId('media');
  const path = `courses/${courseId}/lessons/${lessonId}/media/${mediaId}`;
  try {
    const payload: Record<string, unknown> = {
      mediaId,
      lessonId,
      courseId,
      authorId: uid,
      mediaType: input.mediaType,
      sourceType: input.sourceType,
      title: input.title.slice(0, 180),
      url: input.url.slice(0, 1000),
      createdAt: serverTimestamp(),
    };
    if (input.mimeType) payload.mimeType = input.mimeType.slice(0, 120);
    if (input.sectionId) payload.sectionId = input.sectionId.slice(0, 180);
    if (input.sectionLabel) payload.sectionLabel = input.sectionLabel.slice(0, 180);
    await setDoc(doc(db, 'courses', courseId, 'lessons', lessonId, 'media', mediaId), payload);
    return {
      id: mediaId,
      courseId,
      lessonId,
      authorId: uid,
      ...input,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFirestoreLessonMedia(
  courseId: string,
  lessonId: string,
  mediaId: string
): Promise<void> {
  const path = `courses/${courseId}/lessons/${lessonId}/media/${mediaId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId, 'lessons', lessonId, 'media', mediaId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
