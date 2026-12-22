export type JlptLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';

export interface OpenJlptMeta {
  name: string;
  version: string;
  license: string;
  homepage: string;
  counts: {
    vocab: Record<string, number>;
    kanji: Record<string, number>;
    grammar: Record<string, number>;
  };
  vocab_with_examples: number;
}

export interface OpenJlptExample {
  ja: string;
  furigana?: string;
  en: string;
}

export interface OpenJlptGrammarItem {
  id: string;
  pattern: string;
  romaji?: string;
  level: JlptLevel;
  meaning: string;
  formation?: string;
  notes?: string;
  examples: OpenJlptExample[];
}

export interface OpenJlptVocabItem {
  id: string;
  word: string;
  reading: string;
  romaji: string;
  meanings: string[];
  level: JlptLevel;
  pos: string[];
  other_forms?: string[];
  examples: OpenJlptExample[];
}

export interface JukugoEntry {
  word: string;
  reading: string;
  romaji: string;
  meaning: string;
  isCommon?: boolean;
}

export interface JmdictEntry {
  id: string;
  word: string;
  reading: string;
  romaji: string;
  meanings: string[];
  pos: string[];
  jlpt?: string;
  isCommon?: boolean;
  otherForms?: string[];
}

export interface KanjiEntry {
  kanji: string;
  level: JlptLevel;
  strokes: number;
  grade?: number | null;
  freq?: number | null;
  radical?: string;
  meanings: string[];
  kunReadings: { kana: string; romaji: string }[];
  onReadings: { kana: string; romaji: string }[];
  words: string[];
  jukugo?: JukugoEntry[];
  source: 'openjlpt' | 'kanjiapi';
}

export interface LessonMediaItem {
  id: string;
  lessonId: string;
  courseId: string;
  authorId?: string;
  mediaType: 'video' | 'image' | 'document';
  sourceType: 'local' | 'link';
  title: string;
  url: string;
  mimeType?: string;
  sectionId?: string;
  sectionLabel?: string;
}

export interface LessonItem {
  id: string;
  courseId: string;
  authorId?: string;
  title: string;
  duration: string;
  orderIndex: number;
  contentText: string;
  openJlptRef?: string;
  grammarItems?: OpenJlptGrammarItem[];
  vocabItems?: OpenJlptVocabItem[];
  media: LessonMediaItem[];
}

export interface CourseItem {
  id: string;
  authorId?: string;
  level: JlptLevel;
  title: string;
  description: string;
  mentorName: string;
  duration: string;
  coverType: 'openjlpt' | 'custom';
  thumbnailUrl?: string;
  thumbnailSymbol?: string;
  thumbnailLabel?: string;
  isPublished: boolean;
  lessons: LessonItem[];
}

export interface JlptQuestion {
  id: string;
  level: JlptLevel;
  source: 'daily-bank' | 'open-exams' | 'openjlpt-generated';
  examId?: string;
  sectionTitle?: string;
  question: string;
  underline?: string;
  options: string[];
  answerIndex: number;
}

export interface OpenExamSummary {
  id: string;
  level: JlptLevel;
  period: string;
  sections: { title: string; count: number }[];
  questionCount: number;
}

export interface UserProfileData {
  uid: string;
  displayName: string;
  photoUrl?: string;
  role: 'learner' | 'creator';
}

export interface UserStatsData {
  duckHighScore: number;
  quizzesCompleted: number;
  totalCorrect: number;
  totalAnswered: number;
  weeklyMinutes: Record<string, number>;
}

export interface StudioTarget {
  courseId?: string;
  lessonId?: string;
  lessonIndex?: number;
  lessonTitle?: string;
  level?: JlptLevel;
  isOpenJlpt?: boolean;
  sectionId?: string;
  sectionLabel?: string;
}

export interface StrokeOrderPath {
  order: number;
  d: string;
  type?: string;
}

export interface StrokeOrderData {
  char: string;
  hex: string;
  source: string;
  strokeCount: number;
  strokes: StrokeOrderPath[];
}

export type AppTheme = 'yellow' | 'dark';

export interface KanjiFinderCandidate {
  kanji: string;
  reading: string;
  quickMeaning: string;
  confidenceNote: string;
  jlptLevel?: JlptLevel | null;
}

export interface KanjiFinderResponse {
  mode: 'photo' | 'draw';
  detectedText: string;
  candidates: KanjiFinderCandidate[];
}

export interface TheatreCue {
  id: string;
  startSec: number;
  endSec: number;
  ja: string;
  romaji: string;
  en: string;
  keywords: string[];
}

export type TheatreCategory = 'auto' | 'music' | 'video';

export interface TheatreTranscriptResponse {
  videoId: string;
  title: string;
  author: string;
  captionLanguage: string;
  captionSource: 'lrclib-lyrics' | 'youtube-ja' | 'youtube-translated' | 'custom-subtitles' | 'gemini-video';
  durationSec?: number | null;
  defaultSyncOffsetSec?: number;
  cues: TheatreCue[];
}

export interface JapaneseMorphToken {
  surface: string;
  base: string;
  reading: string;
  pos: 'noun' | 'verb' | 'adj' | 'adverb' | 'particle' | 'aux' | 'other';
  isClickable: boolean;
}




