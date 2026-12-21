import type {
  CourseItem,
  JapaneseMorphToken,
  JlptLevel,
  JlptQuestion,
  JmdictEntry,
  JukugoEntry,
  KanjiEntry,
  KanjiFinderResponse,
  OpenExamSummary,
  OpenJlptGrammarItem,
  OpenJlptMeta,
  OpenJlptVocabItem,
  StrokeOrderData,
  TheatreTranscriptResponse,
} from '../types/lms';

async function fetchApiJson<T>(url: string, init?: RequestInit, timeoutMs = 45000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Request failed (${res.status})`);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Request timed out. Please try again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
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

  getVocab(
    level: JlptLevel | 'ALL',
    q = '',
    limit = 60,
    offset = 0
  ): Promise<{ total: number; items: OpenJlptVocabItem[] }> {
    return fetchApiJson<{ total: number; items: OpenJlptVocabItem[] }>(
      `/api/opensource/vocab?level=${encodeURIComponent(level)}&q=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}`
    );
  },

  getGrammar(
    level: JlptLevel | 'ALL' = 'ALL',
    q = '',
    limit = 50,
    offset = 0
  ): Promise<{ total: number; items: OpenJlptGrammarItem[] }> {
    return fetchApiJson<{ total: number; items: OpenJlptGrammarItem[] }>(
      `/api/opensource/grammar?level=${encodeURIComponent(level)}&q=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}`
    );
  },

  getJukugo(q: string): Promise<{ query: string; items: (JukugoEntry & { exactMatch?: boolean })[] }> {
    return fetchApiJson<{ query: string; items: (JukugoEntry & { exactMatch?: boolean })[] }>(
      `/api/opensource/jukugo?q=${encodeURIComponent(q)}`
    );
  },

  searchJmdict(q: string): Promise<{ query: string; items: JmdictEntry[] }> {
    return fetchApiJson<{ query: string; items: JmdictEntry[] }>(
      `/api/opensource/jmdict?q=${encodeURIComponent(q)}`,
      undefined,
      15000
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

  tokenizeJapaneseLines(lines: string[]): Promise<{ tokenized: JapaneseMorphToken[][] }> {
    return fetchApiJson<{ tokenized: JapaneseMorphToken[][] }>(
      '/api/opensource/tokenize',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lines }),
      },
      20000
    );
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

  findKanjiFromImage(
    mode: 'photo' | 'draw',
    imageBase64: string,
    mimeType = 'image/png'
  ): Promise<KanjiFinderResponse> {
    return fetchApiJson<KanjiFinderResponse>(
      '/api/ai/kanji-finder',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, imageBase64, mimeType }),
      },
      45000
    );
  },

  transcribeTheatreVideo(
    youtubeUrl: string,
    customSubtitles?: string,
    category: 'auto' | 'music' | 'video' = 'auto'
  ): Promise<TheatreTranscriptResponse> {
    return fetchApiJson<TheatreTranscriptResponse>(
      '/api/ai/theatre-transcribe',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ youtubeUrl, customSubtitles, category }),
      },
      180000
    );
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

