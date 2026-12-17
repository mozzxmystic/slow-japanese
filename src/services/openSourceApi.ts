import type {
  CourseItem,
  JlptLevel,
  JlptQuestion,
  KanjiEntry,
  OpenExamSummary,
  OpenJlptMeta,
  OpenJlptVocabItem,
  StrokeOrderData,
} from '../types/lms';

async function fetchApiJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const openSourceApi = {
  getMeta(): Promise<OpenJlptMeta> {
    return fetchApiJson<OpenJlptMeta>('/api/opensource/meta');
  },

  getCurriculum(level: JlptLevel | 'ALL' = 'ALL'): Promise<{ courses: CourseItem[] }> {
    return fetchApiJson<{ courses: CourseItem[] }>(
      `/api/opensource/curriculum?level=${encodeURIComponent(level)}`
    );
  },

  getVocab(level: JlptLevel, q = '', limit = 60): Promise<{ total: number; items: OpenJlptVocabItem[] }> {
    return fetchApiJson<{ total: number; items: OpenJlptVocabItem[] }>(
      `/api/opensource/vocab?level=${encodeURIComponent(level)}&q=${encodeURIComponent(q)}&limit=${limit}`
    );
  },

  getKanjiList(level: JlptLevel | 'ALL' = 'N5', limit = 120): Promise<{ total: number; items: KanjiEntry[] }> {
    return fetchApiJson<{ total: number; items: KanjiEntry[] }>(
      `/api/opensource/kanji?level=${encodeURIComponent(level)}&limit=${limit}`
    );
  },

  getKanjiDetail(char: string, levelHint?: JlptLevel): Promise<KanjiEntry> {
    const q = levelHint ? `?level=${encodeURIComponent(levelHint)}` : '';
    return fetchApiJson<KanjiEntry>(`/api/opensource/kanji/detail/${encodeURIComponent(char)}${q}`);
  },

  getStrokeOrder(char: string): Promise<StrokeOrderData> {
    return fetchApiJson<StrokeOrderData>(`/api/opensource/stroke-order/${encodeURIComponent(char)}`);
  },

  getJlptQuestions(
    level: JlptLevel | 'ALL' = 'ALL',
    source: 'daily' | 'exams' | 'generated' | 'all' = 'all',
    limit = 20,
    examId = ''
  ): Promise<{ totalAvailable: number; questions: JlptQuestion[] }> {
    return fetchApiJson<{ totalAvailable: number; questions: JlptQuestion[] }>(
      `/api/opensource/jlpt-questions?level=${encodeURIComponent(level)}&source=${encodeURIComponent(source)}&limit=${limit}&examId=${encodeURIComponent(examId)}`
    );
  },

  getOpenExams(): Promise<{ exams: OpenExamSummary[] }> {
    return fetchApiJson<{ exams: OpenExamSummary[] }>('/api/opensource/open-exams');
  },

  async uploadLocalMedia(file: File): Promise<{
    url: string;
    title: string;
    mediaType: 'video' | 'image' | 'document';
    mimeType: string;
    size: number;
  }> {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/media/upload', {
      method: 'POST',
      body: form,
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Upload failed');
    }
    return res.json();
  },
};
