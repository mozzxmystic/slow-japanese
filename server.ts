import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { kanaToRomaji } from './src/utils/japanese.ts';

dotenv.config();

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// =========================================================================
// In-Memory Cache for Open-Source Datasets (OpenJLPT, KanjiAPI, JLPT Bank)
// =========================================================================
interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}
const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const apiCache = new Map<string, CacheEntry<unknown>>();

async function fetchJsonCached<T>(key: string, urls: string[]): Promise<T> {
  const existing = apiCache.get(key);
  if (existing && existing.expiresAt > Date.now()) {
    return existing.data as T;
  }

  let lastError: Error | null = null;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'KiiroNihongo-LMS/1.0' },
      });
      if (!res.ok) {
        lastError = new Error(`Upstream ${url} returned ${res.status}`);
        continue;
      }
      const data = (await res.json()) as T;
      apiCache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
      return data;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError || new Error(`Failed to fetch ${key}`);
}

async function fetchTextCached(key: string, urls: string[]): Promise<string> {
  const cached = apiCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data as string;
  }
  let lastError: Error | null = null;
  for (const url of urls) {
    try {
      const res = await fetch(url, { headers: { Accept: 'image/svg+xml,text/plain,*/*' } });
      if (!res.ok) {
        lastError = new Error(`Upstream ${url} returned ${res.status}`);
        continue;
      }
      const data = await res.text();
      apiCache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
      return data;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError || new Error(`Failed to fetch ${key}`);
}

const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const;
type JlptLevel = (typeof LEVELS)[number];

function normalizeLevel(raw?: string): JlptLevel | 'ALL' {
  const upper = String(raw || 'N5').toUpperCase();
  if (upper === 'ALL') return 'ALL';
  if (LEVELS.includes(upper as JlptLevel)) return upper as JlptLevel;
  return 'N5';
}

// =========================================================================
// Multer Local Upload Storage (Videos, Images, PDF/Docs)
// =========================================================================
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '');
    const base = path
      .basename(file.originalname, path.extname(file.originalname))
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 48);
    cb(null, `${Date.now()}-${base || 'media'}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedPrefixes = ['video/', 'image/', 'application/pdf', 'text/'];
    const allowedMimes = [
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ];
    if (
      allowedPrefixes.some((p) => file.mimetype.startsWith(p)) ||
      allowedMimes.includes(file.mimetype)
    ) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Upload video, image, PDF, or text document.'));
    }
  },
});

// =========================================================================
// Express Application
// =========================================================================
async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // Serve uploaded local files safely
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'kiiro-nihongo-lms' });
  });

  // 1. OpenJLPT Metadata
  app.get('/api/opensource/meta', async (_req, res) => {
    try {
      const meta = await fetchJsonCached('openjlpt:meta', [
        'https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/meta.json',
        'https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json/meta.json',
      ]);
      res.json(meta);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'OpenJLPT meta fetch failed' });
    }
  });

  // 2. OpenJLPT Curriculum Builder (Dynamic N5-N1 courses from OpenJLPT JSON)
  app.get('/api/opensource/curriculum', async (req, res) => {
    try {
      const requested = normalizeLevel(String(req.query.level || 'ALL'));
      const targetLevels: JlptLevel[] = requested === 'ALL' ? [...LEVELS] : [requested];

      const curated = await buildCuratedKanjiByLevel().catch(() => null);

      const levelDescriptions: Record<JlptLevel, string> = {
        N5: `Essential survival Japanese: basic particles, polite verbs, everyday nouns, and ${curated?.byLevel.N5.length || 103} foundational kanji.`,
        N4: `Elementary conversational fluency: potential, volitional, conditional forms, and ${curated?.byLevel.N4.length || 144} kanji.`,
        N3: `Intermediate bridge to natural articles, passive/causative nuance, and ${curated?.byLevel.N3.length || 367} kanji.`,
        N2: `Upper-intermediate business & news Japanese: formal connectors, keigo, and ${curated?.byLevel.N2.length || 367} kanji.`,
        N1: `Advanced mastery: literary grammar, abstract discourse, and ${curated?.byLevel.N1.length || 1232} Joyo kanji.`,
      };

      const courses = await Promise.all(
        targetLevels.map(async (lv) => {
          const slug = lv.toLowerCase();
          const [grammar, vocab] = await Promise.all([
            fetchJsonCached<any[]>(`openjlpt:grammar:${slug}`, [
              `https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/grammar/${slug}.json`,
              `https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json/grammar/${slug}.json`,
            ]),
            fetchJsonCached<any[]>(`openjlpt:vocab:${slug}`, [
              `https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/vocab/${slug}.json`,
              `https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json/vocab/${slug}.json`,
            ]),
          ]);
          const kanjiCount = curated?.byLevel[lv]?.length ?? 0;

          // Group OpenJLPT grammar into structured chapters (up to 4 grammar chapters per level + 1 vocab chapter)
          const chunkSize = Math.max(8, Math.ceil(grammar.length / 4));
          const lessons: any[] = [];
          for (let i = 0; i < 4; i++) {
            const slice = grammar.slice(i * chunkSize, (i + 1) * chunkSize);
            if (!slice.length) continue;
            const summaryLines = slice
              .map((g) => {
                const exLines = (g.examples || [])
                  .slice(0, 3)
                  .map((ex: any) => `Example: ${ex.furigana || ex.ja}\n${ex.en}`)
                  .join('\n');
                const noteLine = g.notes ? `\nNote: ${g.notes}` : '';
                return `• ${g.pattern} (${g.romaji || kanaToRomaji(g.pattern)}) — ${g.meaning}${g.formation ? `\nFormation: ${g.formation}` : ''}${exLines ? `\n${exLines}` : ''}${noteLine}`;
              })
              .join('\n\n');

            lessons.push({
              id: `openjlpt-${slug}-grammar-${i + 1}`,
              courseId: `openjlpt-${slug}`,
              title: `Grammar Unit ${i + 1}: ${slice[0].pattern} – ${slice[slice.length - 1].pattern}`,
              duration: `${slice.length * 3} mins`,
              orderIndex: i,
              openJlptRef: `evanclan/OpenJLPT/data/json/grammar/${slug}.json`,
              contentText: summaryLines,
              grammarItems: slice,
              media: [],
            });
          }

          // Add Vocabulary Explorer Lesson from OpenJLPT vocab
          const vocabPreview = vocab.slice(0, 30);
          const vocabText = vocabPreview
            .map((v) => {
              const ex = v.examples?.[0];
              return `• ${v.word} [${v.reading} / ${v.romaji}] — ${v.meanings?.join(', ')}${ex ? `\n  ${ex.furigana || ex.ja} (${ex.en})` : ''}`;
            })
            .join('\n\n');

          lessons.push({
            id: `openjlpt-${slug}-vocab-1`,
            courseId: `openjlpt-${slug}`,
            title: `Vocabulary Core (${vocab.length.toLocaleString()} OpenJLPT Words)`,
            duration: '35 mins',
            orderIndex: lessons.length,
            openJlptRef: `evanclan/OpenJLPT/data/json/vocab/${slug}.json`,
            contentText: vocabText,
            vocabItems: vocab.slice(0, 80),
            media: [],
          });

          return {
            id: `openjlpt-${slug}`,
            level: lv,
            title: `JLPT ${lv} OpenJLPT Curriculum`,
            description: `${levelDescriptions[lv]} (${vocab.length.toLocaleString()} vocab · ${kanjiCount} kanji · ${grammar.length} grammar points)`,
            mentorName: 'OpenJLPT CC BY-SA 4.0',
            duration: `${Math.round((grammar.length * 3 + vocab.length * 0.2) / 60)} hours`,
            coverType: 'openjlpt',
            isPublished: true,
            stats: {
              vocabCount: vocab.length,
              kanjiCount,
              grammarCount: grammar.length,
            },
            lessons,
          };
        })
      );

      res.json({ courses });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to load OpenJLPT curriculum' });
    }
  });

  // 3. OpenJLPT Vocabulary Search / Browse
  app.get('/api/opensource/vocab', async (req, res) => {
    try {
      const lv = normalizeLevel(String(req.query.level || 'N5'));
      const slug = (lv === 'ALL' ? 'N5' : lv).toLowerCase();
      const q = String(req.query.q || '').trim().toLowerCase();
      const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 60));

      const vocab = await fetchJsonCached<any[]>(`openjlpt:vocab:${slug}`, [
        `https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/vocab/${slug}.json`,
        `https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json/vocab/${slug}.json`,
      ]);

      const filtered = q
        ? vocab.filter(
            (v) =>
              v.word?.toLowerCase().includes(q) ||
              v.reading?.includes(q) ||
              v.romaji?.toLowerCase().includes(q) ||
              v.meanings?.some((m: string) => m.toLowerCase().includes(q))
          )
        : vocab;

      res.json({ total: filtered.length, items: filtered.slice(0, limit) });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Vocab fetch failed' });
    }
  });

  // 4. OpenJLPT + KanjiAPI Curated Kanji Deck (103 N5 + clean N4-N1 sorted by Grade & Strokes)
  const N5_TEXTBOOK_EXTRAS = [
    '分', '飲', '駅', '花', '魚', '買', '週', '店', '空', '口', '目', '耳',
    '手', '足', '立', '音', '新', '古', '安', '多', '少', '広', '社', '道',
  ];

  async function buildCuratedKanjiByLevel() {
    const rawPerLevel = await Promise.all(
      LEVELS.map(async (lv) => {
        const slug = lv.toLowerCase();
        const num = lv.slice(1);
        const [ojList, kapiList] = await Promise.all([
          fetchJsonCached<any[]>(`openjlpt:kanji:${slug}`, [
            `https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/kanji/${slug}.json`,
            `https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json/kanji/${slug}.json`,
          ]),
          fetchJsonCached<string[]>(`kanjiapi:jlpt-list:${num}`, [
            `https://kanjiapi.dev/v1/kanji/jlpt-${num}`,
          ]).catch(() => null),
        ]);
        return { lv, ojList, kapiList };
      })
    );

    const openJlptMap = new Map<string, any>();
    // Prefer lower JLPT entries if duplicated in OpenJLPT
    for (let i = rawPerLevel.length - 1; i >= 0; i--) {
      for (const item of rawPerLevel[i].ojList) {
        openJlptMap.set(item.character, item);
      }
    }

    const kapiByLevel = new Map<JlptLevel, string[]>();
    for (const row of rawPerLevel) {
      if (row.kapiList) kapiByLevel.set(row.lv, row.kapiList);
    }

    const assigned = new Set<string>();
    const charToLevel = new Map<string, JlptLevel>();
    const result: Record<JlptLevel, any[]> = { N5: [], N4: [], N3: [], N2: [], N1: [] };

    for (const row of rawPerLevel) {
      const lv = row.lv;
      const official = kapiByLevel.get(lv);
      let targetChars: string[];

      if (official) {
        targetChars = lv === 'N5' ? [...official, ...N5_TEXTBOOK_EXTRAS] : official;
      } else {
        targetChars = (
          lv === 'N5' || lv === 'N4'
            ? row.ojList.filter((k) => typeof k.grade === 'number' && k.grade <= 6)
            : row.ojList
        ).map((k) => k.character);
      }

      const items: any[] = [];
      for (const ch of targetChars) {
        if (assigned.has(ch)) continue;
        const k = openJlptMap.get(ch);
        if (!k) continue;
        assigned.add(ch);
        charToLevel.set(ch, lv);
        items.push({
          kanji: k.character,
          level: lv,
          strokes: k.strokes || 0,
          grade: k.grade ?? null,
          freq: k.freq ?? null,
          radical: k.radical || '',
          meanings: Array.isArray(k.meanings) ? k.meanings : [],
          kunReadings: (k.kunyomi || []).map((r: string) => ({ kana: r, romaji: kanaToRomaji(r) })),
          onReadings: (k.onyomi || []).map((r: string) => ({ kana: r, romaji: kanaToRomaji(r) })),
          words: Array.isArray(k.words) ? k.words : [],
          source: 'openjlpt' as const,
        });
      }

      const NUMBER_KANJI_ORDER = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '百', '千', '万', '円'];
      items.sort((a, b) => {
        const ai = NUMBER_KANJI_ORDER.indexOf(a.kanji);
        const bi = NUMBER_KANJI_ORDER.indexOf(b.kanji);
        if (ai !== -1 || bi !== -1) {
          if (ai === -1) return 1;
          if (bi === -1) return -1;
          return ai - bi;
        }
        return (
          (a.grade ?? 99) - (b.grade ?? 99) ||
          (a.strokes ?? 99) - (b.strokes ?? 99) ||
          (a.freq ?? 9999) - (b.freq ?? 9999)
        );
      });
      result[lv] = items;
    }

    return { byLevel: result, charToLevel };
  }

  app.get('/api/opensource/kanji', async (req, res) => {
    try {
      const requested = normalizeLevel(String(req.query.level || 'N5'));
      const targetLevels: JlptLevel[] = requested === 'ALL' ? [...LEVELS] : [requested];
      const limit = Math.min(1500, Math.max(10, Number(req.query.limit) || 120));

      const { byLevel } = await buildCuratedKanjiByLevel();
      const merged = targetLevels.flatMap((lv) => byLevel[lv]);
      res.json({ total: merged.length, items: merged.slice(0, limit) });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Kanji fetch failed' });
    }
  });

  // 5. KanjiAPI.dev Live Lookup + Jukugo Compounds (with Romaji & Meaning)
  app.get('/api/opensource/kanji/detail/:char', async (req, res) => {
    try {
      const char = Array.from(String(req.params.char || '').trim())[0];
      if (!char) return res.status(400).json({ error: 'Missing kanji character' });

      const requestedLevelRaw = String(req.query.level || '').toUpperCase();
      const requestedLevel = LEVELS.includes(requestedLevelRaw as JlptLevel)
        ? (requestedLevelRaw as JlptLevel)
        : undefined;

      const encoded = encodeURIComponent(char);
      const [kData, wData, curated] = await Promise.all([
        fetchJsonCached<any>(`kanjiapi:kanji:${char}`, [`https://kanjiapi.dev/v1/kanji/${encoded}`]),
        fetchJsonCached<any[]>(`kanjiapi:words:${char}`, [`https://kanjiapi.dev/v1/words/${encoded}`]).catch(() => []),
        buildCuratedKanjiByLevel().catch(() => null),
      ]);

      const jlptMap: Record<number, JlptLevel> = { 5: 'N5', 4: 'N4', 3: 'N3', 2: 'N2', 1: 'N1' };

      // Prioritize common jukugo (2+ characters, has priorities, shorter length)
      const candidates = (wData || [])
        .map((entry) => {
          const variant = entry.variants?.[0];
          const meaning = entry.meanings?.[0]?.glosses?.slice(0, 3).join(', ');
          if (!variant?.written || !variant?.pronounced || !meaning) return null;
          if (variant.written.length < 2 || variant.written.length > 5) return null;
          const isCommon = Array.isArray(variant.priorities) && variant.priorities.length > 0;
          return {
            word: variant.written as string,
            reading: variant.pronounced as string,
            romaji: kanaToRomaji(variant.pronounced),
            meaning,
            isCommon,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => Number(b.isCommon) - Number(a.isCommon) || a.word.length - b.word.length);

      // Deduplicate by written word
      const seen = new Set<string>();
      const jukugo: typeof candidates = [];
      for (const item of candidates) {
        if (!seen.has(item.word)) {
          seen.add(item.word);
          jukugo.push(item);
        }
        if (jukugo.length >= 6) break;
      }

      const resolvedLevel =
        requestedLevel || curated?.charToLevel.get(char) || jlptMap[kData.jlpt] || 'N1';

      res.json({
        kanji: kData.kanji,
        level: resolvedLevel,
        strokes: kData.stroke_count || 0,
        grade: kData.grade ?? null,
        freq: kData.freq_mainichi_shinbun ?? null,
        meanings: kData.meanings || [],
        kunReadings: (kData.kun_readings || []).map((r: string) => ({ kana: r, romaji: kanaToRomaji(r) })),
        onReadings: (kData.on_readings || []).map((r: string) => ({ kana: r, romaji: kanaToRomaji(r) })),
        words: jukugo.map((j) => j.word),
        jukugo,
        source: 'kanjiapi',
      });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Kanji not found on KanjiAPI.dev' });
    }
  });

  // Helper: Pick 3 distinct distractor strings from a pool
  function pickDistractors(pool: string[], answer: string, count = 3): string[] {
    const unique = Array.from(new Set(pool.filter((x) => x && x !== answer)));
    for (let i = unique.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [unique[i], unique[j]] = [unique[j], unique[i]];
    }
    return unique.slice(0, count);
  }

  function shuffleOptions(correct: string, distractors: string[]) {
    const opts = [correct, ...distractors];
    for (let i = opts.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [opts[i], opts[j]] = [opts[j], opts[i]];
    }
    return { options: opts, answerIndex: opts.indexOf(correct) };
  }

  async function buildGeneratedOpenJlptQuestions(levelFilter: JlptLevel | 'ALL', targetCount: number) {
    const levels: JlptLevel[] = levelFilter === 'ALL' ? [...LEVELS] : [levelFilter];
    const generated: any[] = [];

    await Promise.all(
      levels.map(async (lv) => {
        const slug = lv.toLowerCase();
        const [vocab, grammar] = await Promise.all([
          fetchJsonCached<any[]>(`openjlpt:vocab:${slug}`, [
            `https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/vocab/${slug}.json`,
            `https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json/vocab/${slug}.json`,
          ]),
          fetchJsonCached<any[]>(`openjlpt:grammar:${slug}`, [
            `https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/grammar/${slug}.json`,
            `https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json/grammar/${slug}.json`,
          ]),
        ]);

        const kanjiWords = vocab.filter(
          (v) => v.word && v.reading && v.word !== v.reading && /[\u4e00-\u9faf]/.test(v.word)
        );
        const allReadings = kanjiWords.map((v) => v.reading as string);
        const allMeanings = vocab
          .map((v) => v.meanings?.[0] as string)
          .filter(Boolean);

        // 1. Kanji Reading Drills (from OpenJLPT Vocab + Examples)
        const readingSample = [...kanjiWords].sort(() => Math.random() - 0.5).slice(0, 24);
        readingSample.forEach((v, idx) => {
          const distractors = pickDistractors(allReadings, v.reading, 3);
          if (distractors.length < 3) return;
          const { options, answerIndex } = shuffleOptions(v.reading, distractors);
          const ex = v.examples?.find((e: any) => e.ja && e.ja.includes(v.word));
          generated.push({
            id: `gen-read-${lv}-${Date.now()}-${idx}`,
            level: lv,
            source: 'openjlpt-generated',
            sectionTitle: `OpenJLPT ${lv} · 文字・語彙 (Kanji Reading)`,
            question: ex
              ? `${ex.ja}（${v.meanings?.[0] || ''}）`
              : `「${v.word}」の正しい読み方はどれですか。（Meaning: ${v.meanings?.[0] || ''}）`,
            underline: v.word,
            options,
            answerIndex,
          });
        });

        // 2. Vocabulary Cloze & Meaning Drills
        const contextCandidates = vocab
          .filter((v) => v.word && v.meanings?.length && v.examples?.some((e: any) => e.ja?.includes(v.word)))
          .sort(() => Math.random() - 0.5)
          .slice(0, 20);
        const allWords = vocab.map((v) => v.word as string).filter(Boolean);

        contextCandidates.forEach((v, idx) => {
          const ex = v.examples.find((e: any) => e.ja?.includes(v.word));
          if (!ex) return;
          const blanked = ex.ja.replace(v.word, '（　　　）');
          const distractors = pickDistractors(allWords, v.word, 3);
          if (distractors.length < 3) return;
          const { options, answerIndex } = shuffleOptions(v.word, distractors);
          generated.push({
            id: `gen-ctx-${lv}-${Date.now()}-${idx}`,
            level: lv,
            source: 'openjlpt-generated',
            sectionTitle: `OpenJLPT ${lv} · 文脈規定 (Context Vocabulary)`,
            question: `${blanked}\n[${ex.en || v.meanings[0]}]`,
            options,
            answerIndex,
          });
        });

        // 3. Meaning Match Drills
        const meaningSample = [...vocab]
          .filter((v) => v.word && v.meanings?.[0])
          .sort(() => Math.random() - 0.5)
          .slice(0, 14);
        meaningSample.forEach((v, idx) => {
          const correctMeaning = v.meanings[0] as string;
          const distractors = pickDistractors(allMeanings, correctMeaning, 3);
          if (distractors.length < 3) return;
          const { options, answerIndex } = shuffleOptions(correctMeaning, distractors);
          generated.push({
            id: `gen-mean-${lv}-${Date.now()}-${idx}`,
            level: lv,
            source: 'openjlpt-generated',
            sectionTitle: `OpenJLPT ${lv} · Vocabulary Meaning`,
            question: `「${v.word}」（${v.reading}）の意味はどれですか。`,
            underline: v.word,
            options,
            answerIndex,
          });
        });

        // 4. Grammar Meaning & Usage Drills
        const allPatterns = grammar.map((g) => g.pattern as string).filter(Boolean);
        const gramSample = [...grammar].sort(() => Math.random() - 0.5).slice(0, 16);
        gramSample.forEach((g, idx) => {
          const distractors = pickDistractors(allPatterns, g.pattern, 3);
          if (distractors.length < 3) return;
          const { options, answerIndex } = shuffleOptions(g.pattern, distractors);
          const ex = g.examples?.[0];
          generated.push({
            id: `gen-gram-${lv}-${Date.now()}-${idx}`,
            level: lv,
            source: 'openjlpt-generated',
            sectionTitle: `OpenJLPT ${lv} · 文法 (Grammar Match)`,
            question: ex
              ? `Which grammar pattern means "${g.meaning}"?\nExample: ${ex.en}`
              : `Which JLPT ${lv} grammar pattern means "${g.meaning}"?${g.formation ? `\nFormation: ${g.formation}` : ''}`,
            options,
            answerIndex,
          });
        });
      })
    );

    return generated.sort(() => Math.random() - 0.5).slice(0, targetCount);
  }

  // 6. yentownj/jlpt-study-guide Open Question Bank + Unlimited OpenJLPT Mock Generator
  app.get('/api/opensource/jlpt-questions', async (req, res) => {
    try {
      const requestedLevel = normalizeLevel(String(req.query.level || 'ALL'));
      const source = String(req.query.source || 'all'); // 'daily' | 'exams' | 'generated' | 'all'
      const examIdFilter = String(req.query.examId || '');
      const limit = Math.min(200, Math.max(5, Number(req.query.limit) || 20));

      const results: any[] = [];

      if (source === 'daily' || source === 'all') {
        const daily = await fetchJsonCached<Record<string, any[]>>('yentownj:daily-bank', [
          'https://raw.githubusercontent.com/yentownj/jlpt-study-guide/main/data/daily-bank.json',
        ]);
        for (const lv of LEVELS) {
          if (requestedLevel !== 'ALL' && requestedLevel !== lv) continue;
          const arr = daily[lv] || [];
          arr.forEach((item, idx) => {
            results.push({
              id: `daily-${lv}-${idx}`,
              level: lv,
              source: 'daily-bank',
              sectionTitle: 'Daily Practice Bank',
              question: item.q,
              options: item.o || [],
              answerIndex: typeof item.a === 'number' ? item.a : 0,
            });
          });
        }
      }

      if (source === 'exams' || source === 'all') {
        const openExams = await fetchJsonCached<Record<string, any>>('yentownj:open-exams', [
          'https://raw.githubusercontent.com/yentownj/jlpt-study-guide/main/data/open-exams.json',
        ]);
        for (const [examKey, exam] of Object.entries(openExams)) {
          if (examIdFilter && examKey !== examIdFilter) continue;
          if (requestedLevel !== 'ALL' && exam.level !== requestedLevel) continue;
          const sections = exam.sections || [];
          (exam.questions || []).forEach((q: any, idx: number) => {
            if (!q.prompt || !Array.isArray(q.options) || !q.options.length) return;
            results.push({
              id: `exam-${examKey}-${q.n ?? idx}`,
              level: exam.level,
              source: 'open-exams',
              examId: examKey,
              sectionTitle: sections[q.s]?.title || `Archive ${exam.period || ''}`,
              question: q.prompt,
              underline: q.ul || undefined,
              options: q.options,
              answerIndex: typeof q.a === 'number' ? q.a : 0,
            });
          });
        }
      }

      if ((source === 'generated' || source === 'all') && !examIdFilter) {
        const genQuestions = await buildGeneratedOpenJlptQuestions(
          requestedLevel,
          source === 'generated' ? Math.max(limit, 50) : 45
        );
        results.push(...genQuestions);
      }

      const shuffled = examIdFilter ? results : [...results].sort(() => Math.random() - 0.5);
      res.json({
        totalAvailable: results.length,
        questions: shuffled.slice(0, limit),
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to load JLPT questions' });
    }
  });

  // 7. Open-Exams Archive Index (yentownj/jlpt-study-guide)
  app.get('/api/opensource/open-exams', async (_req, res) => {
    try {
      const openExams = await fetchJsonCached<Record<string, any>>('yentownj:open-exams', [
        'https://raw.githubusercontent.com/yentownj/jlpt-study-guide/main/data/open-exams.json',
      ]);
      const exams = Object.values(openExams).map((e: any) => ({
        id: e.id,
        level: e.level,
        period: e.period,
        sections: e.sections || [],
        questionCount: Array.isArray(e.questions) ? e.questions.length : 0,
      }));
      res.json({ exams });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to load open exams index' });
    }
  });

  // 7b. Official Japanese Stroke Order Paths (KanjiVG CC BY-SA 3.0 — Hiragana, Katakana & Kanji)
  app.get('/api/opensource/stroke-order/:char', async (req, res) => {
    try {
      const raw = decodeURIComponent(req.params.char || '').trim();
      const firstChar = Array.from(raw)[0];
      if (!firstChar) {
        return res.status(400).json({ error: 'Character is required' });
      }
      const codePoint = firstChar.codePointAt(0);
      if (!codePoint) {
        return res.status(400).json({ error: 'Invalid character code point' });
      }
      const hex = codePoint.toString(16).padStart(5, '0').toLowerCase();
      const svgText = await fetchTextCached(`kanjivg:${hex}`, [
        `https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@master/kanji/${hex}.svg`,
        `https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/${hex}.svg`,
      ]);

      const startIdx = svgText.search(/<g\b[^>]*id="kvg:StrokePaths_[^"]*"/i);
      let targetBlock = svgText;
      if (startIdx !== -1) {
        const tagRegex = /<\/?g\b[^>]*>/gi;
        tagRegex.lastIndex = startIdx;
        let depth = 0;
        let endIdx = svgText.length;
        let tagMatch: RegExpExecArray | null;
        while ((tagMatch = tagRegex.exec(svgText)) !== null) {
          const tag = tagMatch[0];
          if (tag.startsWith('</')) {
            depth--;
            if (depth <= 0) {
              endIdx = tagMatch.index + tag.length;
              break;
            }
          } else if (!tag.endsWith('/>')) {
            depth++;
          }
        }
        targetBlock = svgText.slice(startIdx, endIdx);
      }
      const strokes: { order: number; d: string; type?: string }[] = [];
      const pathRegex = /<path\b([^>]*?)\/?>/gi;
      let m: RegExpExecArray | null;
      while ((m = pathRegex.exec(targetBlock)) !== null) {
        const attrs = m[1];
        const dMatch = attrs.match(/\bd="([^"]+)"/);
        if (!dMatch) continue;
        const typeMatch = attrs.match(/kvg:type="([^"]+)"/);
        strokes.push({
          order: strokes.length + 1,
          d: dMatch[1],
          type: typeMatch ? typeMatch[1] : undefined,
        });
      }

      if (!strokes.length) {
        return res.status(404).json({ error: `No KanjiVG strokes found for ${firstChar}` });
      }

      res.json({
        char: firstChar,
        hex,
        source: 'KanjiVG CC BY-SA 3.0',
        strokeCount: strokes.length,
        strokes,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to load KanjiVG stroke order',
      });
    }
  });

  // 8. Local File Upload Endpoint for CMS Studio (Videos, Images, PDFs/Docs)
  app.post('/api/media/upload', upload.single('file'), (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    let mediaType: 'video' | 'image' | 'document' = 'document';
    if (req.file.mimetype.startsWith('video/')) mediaType = 'video';
    else if (req.file.mimetype.startsWith('image/')) mediaType = 'image';

    res.json({
      url: `/uploads/${req.file.filename}`,
      title: req.file.originalname,
      mediaType,
      mimeType: req.file.mimetype,
      size: req.file.size,
    });
  });

  // 8b. Server-side Gemini Kanji Finder (Photo Snapshot & Hand-Drawn Sketch)
  app.post('/api/ai/kanji-finder', async (req, res) => {
    try {
      const mode = req.body?.mode === 'draw' ? 'draw' : 'photo';
      const rawImage = String(req.body?.imageBase64 || '');
      const mimeType = String(req.body?.mimeType || 'image/png');
      const cleanBase64 = rawImage.replace(/^data:[^;]+;base64,/, '').trim();

      if (!cleanBase64) {
        return res.status(400).json({ error: 'Image data is required' });
      }

      const ai = getGeminiClient();
      const prompt =
        mode === 'draw'
          ? 'Identify the hand-drawn Japanese kanji character in this sketch. Return 4 to 6 likely single-kanji character candidates ordered from best match to close visual matches, with each reading in hiragana and brief English meaning.'
          : 'Inspect this photo carefully for any Japanese text, signs, menus, labels, or printed characters. Transcribe the visible Japanese phrase briefly in detectedText, and extract up to 10 distinct single Japanese kanji characters visible in the image (ordered by prominence), with each kanji character, reading, and brief English meaning.';

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: cleanBase64,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        system_instruction:
          'You are a fast, accurate Japanese OCR and Kanji handwriting recognition engine. Always output single Japanese kanji characters in the kanji field (1 character each, CJK Unified Ideograph) and respond strictly in valid JSON.',
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detectedText: { type: 'string' },
              candidates: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    kanji: { type: 'string' },
                    reading: { type: 'string' },
                    quickMeaning: { type: 'string' },
                    confidenceNote: { type: 'string' },
                  },
                  required: ['kanji', 'reading', 'quickMeaning', 'confidenceNote'],
                },
              },
            },
            required: ['detectedText', 'candidates'],
          },
        },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      const curated = await Promise.race([
        buildCuratedKanjiByLevel().catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
      ]);
      const seen = new Set<string>();
      const candidates: any[] = [];

      for (const item of Array.isArray(parsed.candidates) ? parsed.candidates : []) {
        for (const ch of Array.from(String(item.kanji || '').trim())) {
          if (!/[\u4e00-\u9faf\u3400-\u4dbf]/.test(ch) || seen.has(ch)) continue;
          seen.add(ch);
          candidates.push({
            kanji: ch,
            reading: String(item.reading || ''),
            quickMeaning: String(item.quickMeaning || ''),
            confidenceNote: String(item.confidenceNote || ''),
            jlptLevel: curated?.charToLevel.get(ch) ?? null,
          });
          if (candidates.length >= 10) break;
        }
        if (candidates.length >= 10) break;
      }

      res.json({
        mode,
        detectedText: String(parsed.detectedText || ''),
        candidates,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Kanji Finder request failed';
      res.status(502).json({ error: msg });
    }
  });

  // Helper: Extract YouTube video ID & parse timedtext / SRT / VTT
  function extractYoutubeId(input: string): string | null {
    const trimmed = input.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    const patterns = [
      /[?&]v=([a-zA-Z0-9_-]{11})/,
      /youtu\.be\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/live\/([a-zA-Z0-9_-]{11})/,
    ];
    for (const re of patterns) {
      const m = trimmed.match(re);
      if (m?.[1]) return m[1];
    }
    return null;
  }

  function decodeHtmlEntities(str: string): string {
    return str
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseTimestampSec(raw: string): number {
    const cleaned = raw.trim().replace(',', '.');
    const parts = cleaned.split(':').map(Number);
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return Number(cleaned) || 0;
  }

  function parseCustomSubtitles(raw: string): { startSec: number; endSec: number; text: string }[] {
    const blocks = raw.replace(/\r\n/g, '\n').trim().split(/\n{2,}/);
    const cues: { startSec: number; endSec: number; text: string }[] = [];

    for (const block of blocks) {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (!lines.length || lines[0] === 'WEBVTT') continue;
      const timeIdx = lines.findIndex((l) => l.includes('-->'));
      if (timeIdx !== -1) {
        const [startRaw, endRaw] = lines[timeIdx].split('-->').map((s) => s.trim().split(' ')[0]);
        const text = lines.slice(timeIdx + 1).join(' ').replace(/<[^>]+>/g, '').trim();
        if (text) {
          cues.push({
            startSec: parseTimestampSec(startRaw),
            endSec: parseTimestampSec(endRaw),
            text,
          });
        }
      }
    }

    if (cues.length > 0) return cues.slice(0, 60);

    // Plain lines fallback (4s per line)
    return raw
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 45)
      .map((text, idx) => ({
        startSec: idx * 4,
        endSec: (idx + 1) * 4,
        text,
      }));
  }

  async function fetchYoutubeCaptions(videoId: string): Promise<{
    lang: string;
    isJapanese: boolean;
    cues: { startSec: number; endSec: number; text: string }[];
  } | null> {
    const watchRes = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=ja`, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'Accept-Language': 'ja,en-US;q=0.9,en;q=0.8',
      },
    });
    if (!watchRes.ok) return null;
    const html = await watchRes.text();

    const marker = '"captionTracks":';
    const idx = html.indexOf(marker);
    if (idx === -1) return null;

    const arrStart = html.indexOf('[', idx);
    if (arrStart === -1) return null;
    let depth = 0;
    let arrEnd = -1;
    let inString = false;
    let escaped = false;
    for (let i = arrStart; i < html.length; i++) {
      const c = html[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (c === '\\') {
        escaped = true;
        continue;
      }
      if (c === '"') {
        inString = !inString;
        continue;
      }
      if (!inString) {
        if (c === '[') depth++;
        else if (c === ']') {
          depth--;
          if (depth === 0) {
            arrEnd = i + 1;
            break;
          }
        }
      }
    }
    if (arrEnd === -1) return null;

    let tracks: any[] = [];
    try {
      tracks = JSON.parse(html.slice(arrStart, arrEnd));
    } catch {
      return null;
    }
    if (!Array.isArray(tracks) || !tracks.length) return null;

    const pick =
      tracks.find((t) => t.languageCode === 'ja' && t.kind !== 'asr') ||
      tracks.find((t) => String(t.languageCode || '').startsWith('ja')) ||
      tracks.find((t) => t.languageCode === 'en' && t.kind !== 'asr') ||
      tracks.find((t) => String(t.languageCode || '').startsWith('en')) ||
      tracks[0];

    if (!pick?.baseUrl) return null;
    const baseUrl = String(pick.baseUrl).replace(/\\u0026/g, '&');

    // Try JSON3 first
    const j3Res = await fetch(`${baseUrl}&fmt=json3`);
    if (j3Res.ok) {
      const j3 = await j3Res.json().catch(() => null);
      if (j3?.events && Array.isArray(j3.events)) {
        const cues: { startSec: number; endSec: number; text: string }[] = [];
        for (const ev of j3.events) {
          if (!Array.isArray(ev.segs)) continue;
          const text = decodeHtmlEntities(ev.segs.map((s: any) => s.utf8 || '').join(''));
          if (!text) continue;
          const startSec = Number(((ev.tStartMs || 0) / 1000).toFixed(2));
          const endSec = Number(
            (startSec + Math.max(1.5, (ev.dDurationMs || 2500) / 1000)).toFixed(2)
          );
          cues.push({ startSec, endSec, text });
        }
        if (cues.length) {
          return {
            lang: String(pick.languageCode || 'ja'),
            isJapanese: String(pick.languageCode || '').startsWith('ja'),
            cues,
          };
        }
      }
    }

    // Fallback XML timedtext
    const xmlRes = await fetch(baseUrl);
    if (!xmlRes.ok) return null;
    const xml = await xmlRes.text();
    const cues: { startSec: number; endSec: number; text: string }[] = [];
    const textRe = /<text\b([^>]*)>([\s\S]*?)<\/text>/g;
    let m: RegExpExecArray | null;
    while ((m = textRe.exec(xml)) !== null) {
      const startMatch = m[1].match(/start="([^"]+)"/);
      const durMatch = m[1].match(/dur="([^"]+)"/);
      const startSec = Number(parseFloat(startMatch?.[1] || '0').toFixed(2));
      const dur = parseFloat(durMatch?.[1] || '2.5');
      const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ''));
      if (text) {
        cues.push({ startSec, endSec: Number((startSec + dur).toFixed(2)), text });
      }
    }
    if (!cues.length) return null;

    return {
      lang: String(pick.languageCode || 'ja'),
      isJapanese: String(pick.languageCode || '').startsWith('ja'),
      cues,
    };
  }

  // 8c. Theatre Video Immersion Transcription & Translation (YouTube Captions + Gemini)
  app.post('/api/ai/theatre-transcribe', async (req, res) => {
    try {
      const youtubeUrl = String(req.body?.youtubeUrl || '').trim();
      const customSubtitles = String(req.body?.customSubtitles || '').trim();
      const videoId = extractYoutubeId(youtubeUrl);
      if (!videoId) {
        return res.status(400).json({ error: 'Please paste a valid YouTube video URL or 11-character ID.' });
      }

      const oembed = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      const title = String(oembed?.title || `YouTube Video (${videoId})`);
      const author = String(oembed?.author_name || 'YouTube');

      let rawCues: { startSec: number; endSec: number; text: string }[] = [];
      let captionLanguage = 'ja';
      let isJapaneseSource = true;
      let captionSource: 'youtube-ja' | 'youtube-translated' | 'custom-subtitles' | 'gemini-video' = 'youtube-ja';

      if (customSubtitles) {
        rawCues = parseCustomSubtitles(customSubtitles);
        isJapaneseSource = rawCues.some((c) => /[\u3040-\u30ff\u4e00-\u9faf]/.test(c.text));
        captionLanguage = isJapaneseSource ? 'ja' : 'en';
        captionSource = 'custom-subtitles';
      } else {
        const yt = await fetchYoutubeCaptions(videoId).catch(() => null);
        if (yt && yt.cues.length) {
          rawCues = yt.cues.slice(0, 48);
          captionLanguage = yt.lang;
          isJapaneseSource = yt.isJapanese;
          captionSource = yt.isJapanese ? 'youtube-ja' : 'youtube-translated';
        } else {
          captionSource = 'gemini-video';
          captionLanguage = 'ja';
        }
      }

      const ai = getGeminiClient();

      if (captionSource === 'gemini-video') {
        try {
          const videoPrompt = `Video title: "${title}" (${author}). Listen closely to the spoken Japanese audio dialogue in this video. Transcribe up to 40 important spoken Japanese dialogue lines spanning the video with accurate startSec and endSec timestamps (in seconds), natural Japanese text (ja using standard kanji/kana), natural Hepburn romaji (ascii only), accurate English translation (en), and up to 4 notable kanji/vocab keywords present in each line. Order lines chronologically by startSec.`;

          const interaction = await ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: [
              {
                type: 'video',
                uri: `https://www.youtube.com/watch?v=${videoId}`,
                resolution: 'low',
              },
              {
                type: 'text',
                text: videoPrompt,
              },
            ],
            system_instruction:
              'You are an expert Japanese-English anime & media audio transcriber and translator for Japanese language learners. Transcribe what is actually spoken in the Japanese audio track with accurate timestamps in seconds. Never hallucinate random lines if speech is absent; return strictly valid JSON matching the schema.',
            generation_config: {
              thinking_level: 'minimal',
            },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  items: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        idx: { type: 'integer' },
                        startSec: { type: 'number' },
                        endSec: { type: 'number' },
                        ja: { type: 'string' },
                        romaji: { type: 'string' },
                        en: { type: 'string' },
                        keywords: { type: 'array', items: { type: 'string' } },
                      },
                      required: ['idx', 'startSec', 'endSec', 'ja', 'romaji', 'en', 'keywords'],
                    },
                  },
                },
                required: ['items'],
              },
            },
            store: false,
          });

          const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
          const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
          const cues = rawItems
            .map((row: any, idx: number) => {
              const startSec = Math.max(0, Number(row.startSec) || 0);
              const endSec = Math.max(startSec + 1, Number(row.endSec) || startSec + 3);
              const ja = String(row.ja || '').trim();
              if (!ja) return null;
              return {
                id: `cue-${idx}`,
                startSec: Number(startSec.toFixed(2)),
                endSec: Number(endSec.toFixed(2)),
                ja,
                romaji: String(row.romaji || kanaToRomaji(ja)),
                en: String(row.en || ''),
                keywords: Array.isArray(row.keywords) ? row.keywords.slice(0, 4).map(String) : [],
              };
            })
            .filter((x: any): x is NonNullable<typeof x> => x !== null)
            .sort((a: any, b: any) => a.startSec - b.startSec);

          if (!cues.length) {
            return res.status(422).json({
              error:
                'No clear Japanese spoken dialogue was detected in this video. Try another Japanese-dubbed episode or paste .srt/.vtt subtitles below.',
              videoId,
              title,
              author,
            });
          }

          return res.json({
            videoId,
            title,
            author,
            captionLanguage,
            captionSource,
            cues,
          });
        } catch (videoErr) {
          const msg = videoErr instanceof Error ? videoErr.message : String(videoErr);
          if (msg.includes('exceeds the maximum number of tokens')) {
            return res.status(422).json({
              error: `"${title}" is too long for direct AI audio transcription (multi-hour compilations exceed Gemini's 1M token window). Please paste a single-episode YouTube link (under ~90 min) or paste .srt/.vtt subtitles below.`,
              videoId,
              title,
              author,
            });
          }
          if (msg.includes('no supported video format') || msg.includes('cannot be processed')) {
            return res.status(422).json({
              error:
                'This YouTube video stream could not be accessed directly (it may be private, region-restricted, or disabled for external processing). Try another episode link or paste .srt/.vtt subtitles below.',
              videoId,
              title,
              author,
            });
          }
          throw videoErr;
        }
      }

      const cuePayload = rawCues.map((c, idx) => ({ idx, text: c.text }));

      const prompt = isJapaneseSource
        ? `Video title: "${title}" (${author}). For each Japanese subtitle line below, provide natural Hepburn romaji, accurate English translation, and up to 4 notable Japanese kanji/vocab keywords present in the line. Preserve idx exactly.`
        : `Video title: "${title}" (${author}). The YouTube captions below are in ${captionLanguage}. For each line, provide natural spoken Japanese anime/dialogue translation in kanji+kana (ja), Hepburn romaji, polished English (en), and up to 4 notable Japanese kanji/vocab keywords. Preserve idx exactly.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `${prompt}\n\nLines JSON:\n${JSON.stringify(cuePayload)}`,
        system_instruction:
          'You are an expert Japanese-English anime & media translator for language learners. Return strictly valid JSON matching the schema.',
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    idx: { type: 'integer' },
                    ja: { type: 'string' },
                    romaji: { type: 'string' },
                    en: { type: 'string' },
                    keywords: { type: 'array', items: { type: 'string' } },
                  },
                  required: ['idx', 'ja', 'romaji', 'en', 'keywords'],
                },
              },
            },
            required: ['items'],
          },
        },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      const byIdx = new Map<number, any>();
      for (const row of Array.isArray(parsed.items) ? parsed.items : []) {
        byIdx.set(Number(row.idx), row);
      }

      const cues = rawCues.map((c, idx) => {
        const aiRow = byIdx.get(idx);
        const jaText = isJapaneseSource ? c.text : String(aiRow?.ja || c.text);
        return {
          id: `cue-${idx}`,
          startSec: c.startSec,
          endSec: c.endSec,
          ja: jaText,
          romaji: String(aiRow?.romaji || kanaToRomaji(jaText)),
          en: String(aiRow?.en || (isJapaneseSource ? '' : c.text)),
          keywords: Array.isArray(aiRow?.keywords) ? aiRow.keywords.slice(0, 4) : [],
        };
      });

      res.json({
        videoId,
        title,
        author,
        captionLanguage,
        captionSource,
        cues,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to transcribe YouTube video',
      });
    }
  });

  // Vite / Static Frontend
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KiiroNihongo LMS server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});
