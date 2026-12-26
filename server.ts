import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import kuromoji from 'kuromoji';
import { kanaToRomaji, normalizeJapaneseForTts } from './src/utils/japanese.ts';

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

// Dedicated v1beta client for Gemini 3.8 TTS (single-speaker & multi-speaker Charon/Kore)
const audioAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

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

  const LEVEL_RANK: Record<string, number> = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
  const enCollator = new Intl.Collator('en', {
    usage: 'sort',
    sensitivity: 'base',
    ignorePunctuation: true,
  });
  const jaCollator = new Intl.Collator('ja', {
    usage: 'sort',
    sensitivity: 'base',
    ignorePunctuation: true,
  });

  function escapeRegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function normalizeSearch(str: string): string {
    return String(str || '').trim().toLowerCase().normalize('NFKC');
  }

  function scoreEnglishText(rawText: string, q: string, wordBoundaryRe: RegExp | null): number {
    const text = normalizeSearch(rawText);
    if (!text) return 99;
    if (text === q) return 1;
    const stripped = text.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/^to\s+/, '').trim();
    if (stripped === q) return 2;
    if (wordBoundaryRe && wordBoundaryRe.test(text)) return 3;
    if (text.startsWith(q)) return 4;
    if (text.includes(q)) return 5;
    return 99;
  }

  function scoreJapaneseOrRomaji(rawText: string, q: string, wordBoundaryRe: RegExp | null): number {
    const text = normalizeSearch(rawText);
    if (!text) return 99;
    if (text === q) return 0;
    if (wordBoundaryRe && wordBoundaryRe.test(text)) return 2.5;
    if (text.startsWith(q)) return 3.5;
    if (text.includes(q)) return 5;
    return 99;
  }

  // 3. OpenJLPT Vocabulary Search / Browse (supports ALL or N5–N1 + pagination + relevance ranking)
  app.get('/api/opensource/vocab', async (req, res) => {
    try {
      const requested = normalizeLevel(String(req.query.level || 'N5'));
      const targetLevels: JlptLevel[] = requested === 'ALL' ? [...LEVELS] : [requested];
      const q = normalizeSearch(String(req.query.q || ''));
      const offset = Math.max(0, Number(req.query.offset) || 0);
      const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 60));

      const lists = await Promise.all(
        targetLevels.map((lv) => {
          const slug = lv.toLowerCase();
          return fetchJsonCached<any[]>(`openjlpt:vocab:${slug}`, [
            `https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/vocab/${slug}.json`,
            `https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json/vocab/${slug}.json`,
          ]);
        })
      );
      const vocab = lists.flat();

      let filtered: any[];
      if (q) {
        const isAsciiWord = /^[a-z0-9\s'-]+$/i.test(q);
        const wordBoundaryRe = isAsciiWord ? new RegExp(`(^|[^a-z0-9])${escapeRegExp(q)}([^a-z0-9]|$)`, 'i') : null;
        const scored: { item: any; score: number; meaningLen: number; levelRank: number }[] = [];

        for (const v of vocab) {
          let best = Math.min(
            scoreJapaneseOrRomaji(v.word, q, wordBoundaryRe),
            scoreJapaneseOrRomaji(v.reading, q, wordBoundaryRe),
            scoreJapaneseOrRomaji(v.romaji, q, wordBoundaryRe)
          );

          if (Array.isArray(v.other_forms)) {
            for (const f of v.other_forms) {
              best = Math.min(best, scoreJapaneseOrRomaji(f, q, wordBoundaryRe));
            }
          }

          let bestMeaningLen = 999;
          if (Array.isArray(v.meanings)) {
            for (let i = 0; i < v.meanings.length; i++) {
              const m = String(v.meanings[i] || '');
              const ms = scoreEnglishText(m, q, wordBoundaryRe);
              // Give slight boost when primary meaning (index 0) matches
              const adjusted = ms < 99 ? ms + (i === 0 ? 0 : 0.15) : 99;
              if (adjusted < best || (adjusted === best && m.length < bestMeaningLen)) {
                best = adjusted;
                bestMeaningLen = m.length;
              }
            }
          }

          if (best < 99) {
            const firstMeaningLen = String(v.meanings?.[0] || '').length;
            scored.push({
              item: v,
              score: best,
              meaningLen: bestMeaningLen < 999 ? bestMeaningLen : firstMeaningLen,
              levelRank: LEVEL_RANK[v.level] ?? 9,
            });
          }
        }

        scored.sort((a, b) => {
          if (a.score !== b.score) return a.score - b.score;
          if (a.meaningLen !== b.meaningLen) return a.meaningLen - b.meaningLen;
          if (a.levelRank !== b.levelRank) return a.levelRank - b.levelRank;
          const jaCmp = jaCollator.compare(a.item.reading || a.item.word || '', b.item.reading || b.item.word || '');
          if (jaCmp !== 0) return jaCmp;
          return enCollator.compare(a.item.romaji || '', b.item.romaji || '');
        });

        filtered = scored.map((s) => s.item);
      } else {
        filtered = vocab;
      }

      res.json({ total: filtered.length, items: filtered.slice(offset, offset + limit) });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Vocab fetch failed' });
    }
  });

  // 3b. OpenJLPT Grammar Library Search / Browse (ALL or N5–N1 + relevance ranking)
  app.get('/api/opensource/grammar', async (req, res) => {
    try {
      const requested = normalizeLevel(String(req.query.level || 'ALL'));
      const targetLevels: JlptLevel[] = requested === 'ALL' ? [...LEVELS] : [requested];
      const q = normalizeSearch(String(req.query.q || ''));
      const offset = Math.max(0, Number(req.query.offset) || 0);
      const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 50));

      const lists = await Promise.all(
        targetLevels.map((lv) => {
          const slug = lv.toLowerCase();
          return fetchJsonCached<any[]>(`openjlpt:grammar:${slug}`, [
            `https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/grammar/${slug}.json`,
            `https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json/grammar/${slug}.json`,
          ]);
        })
      );
      const grammar = lists.flat();

      let filtered: any[];
      if (q) {
        const isAsciiWord = /^[a-z0-9\s'-]+$/i.test(q);
        const wordBoundaryRe = isAsciiWord ? new RegExp(`(^|[^a-z0-9])${escapeRegExp(q)}([^a-z0-9]|$)`, 'i') : null;
        const scored: { item: any; score: number; levelRank: number }[] = [];

        for (const g of grammar) {
          const pRomaji = kanaToRomaji(g.pattern || '');
          let best = Math.min(
            scoreJapaneseOrRomaji(g.pattern, q, wordBoundaryRe),
            scoreJapaneseOrRomaji(g.romaji, q, wordBoundaryRe),
            scoreJapaneseOrRomaji(pRomaji, q, wordBoundaryRe),
            scoreEnglishText(g.meaning, q, wordBoundaryRe)
          );
          if (best === 99) {
            const formScore = scoreEnglishText(g.formation, q, wordBoundaryRe);
            const noteScore = scoreEnglishText(g.notes, q, wordBoundaryRe);
            if (formScore < 99 || noteScore < 99) best = 6;
          }
          if (best < 99) {
            scored.push({
              item: g,
              score: best,
              levelRank: LEVEL_RANK[g.level] ?? 9,
            });
          }
        }

        scored.sort((a, b) => {
          if (a.score !== b.score) return a.score - b.score;
          if (a.levelRank !== b.levelRank) return a.levelRank - b.levelRank;
          const jaCmp = jaCollator.compare(a.item.pattern || '', b.item.pattern || '');
          if (jaCmp !== 0) return jaCmp;
          return enCollator.compare(a.item.meaning || '', b.item.meaning || '');
        });

        filtered = scored.map((s) => s.item);
      } else {
        filtered = grammar;
      }

      res.json({ total: filtered.length, items: filtered.slice(offset, offset + limit) });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Grammar fetch failed' });
    }
  });

  // 3c. KanjiAPI.dev Live Jukugo Compound Dictionary Lookup by Kanji / Compound Phrase
  app.get('/api/opensource/jukugo', async (req, res) => {
    try {
      const rawQ = String(req.query.q || '').trim();
      const kanjiMatches = rawQ.match(/[\u4e00-\u9faf\u3400-\u4dbf]+/g) || [];
      const uniqueKanji = Array.from(new Set(Array.from(kanjiMatches.join('')))).slice(0, 6);
      if (!uniqueKanji.length) {
        return res.json({ query: rawQ, items: [] });
      }

      // Build candidate multi-kanji substrings (e.g. "市役所職員" -> "市役所職員", "市役所", "職員", "役所"...)
      const compoundSubstrings = new Set<string>();
      for (const block of kanjiMatches) {
        const chars = Array.from(block);
        if (chars.length >= 2) {
          for (let i = 0; i < chars.length; i++) {
            for (let j = i + 2; j <= chars.length; j++) {
              compoundSubstrings.add(chars.slice(i, j).join(''));
            }
          }
        }
      }
      const primaryBlock = kanjiMatches[0] || '';
      const isMultiKanjiQuery = Array.from(kanjiMatches.join('')).length > 1;

      const wordBuckets = await Promise.all(
        uniqueKanji.map((ch) =>
          fetchJsonCached<any[]>(`kanjiapi:words:${ch}`, [
            `https://kanjiapi.dev/v1/words/${encodeURIComponent(ch)}`,
          ]).catch(() => [])
        )
      );

      const queryLower = rawQ.toLowerCase();
      const seen = new Set<string>();
      const matches: {
        word: string;
        reading: string;
        romaji: string;
        meaning: string;
        isCommon: boolean;
        exactMatch: boolean;
        matchScore: number;
      }[] = [];

      for (const wData of wordBuckets) {
        for (const entry of wData || []) {
          const glosses = (entry.meanings || [])
            .flatMap((m: any) => (Array.isArray(m.glosses) ? m.glosses : []))
            .slice(0, 4)
            .join(', ');
          if (!glosses) continue;

          for (const variant of entry.variants || []) {
            const written = String(variant.written || '').trim();
            const pronounced = String(variant.pronounced || '').trim();
            if (!written || !pronounced || seen.has(`${written}:${pronounced}`)) continue;

            let matchedSpan = 0;
            const exact =
              written === rawQ ||
              written === primaryBlock ||
              pronounced === rawQ ||
              kanaToRomaji(pronounced).toLowerCase() === queryLower;

            if (exact) {
              matchedSpan = Array.from(written).length + 10;
            } else if (isMultiKanjiQuery) {
              // Check exact match to any 2+ kanji sub-compound (e.g. 市役所, 職員, 帰宅)
              if (compoundSubstrings.has(written)) {
                matchedSpan = Array.from(written).length * 2;
              } else {
                // Also accept words like "帰宅する" that contain a 2+ kanji compound
                for (const sub of compoundSubstrings) {
                  if (written.includes(sub) && Array.from(sub).length > matchedSpan) {
                    matchedSpan = Array.from(sub).length;
                  }
                }
              }
              if (matchedSpan === 0) continue;
            } else {
              if (!written.includes(uniqueKanji[0])) continue;
              matchedSpan = written === uniqueKanji[0] ? 2 : 1;
            }

            seen.add(`${written}:${pronounced}`);
            matches.push({
              word: written,
              reading: pronounced,
              romaji: kanaToRomaji(pronounced),
              meaning: glosses,
              isCommon: Array.isArray(variant.priorities) && variant.priorities.length > 0,
              exactMatch: exact,
              matchScore: matchedSpan,
            });
          }
        }
      }

      matches.sort(
        (a, b) =>
          Number(b.exactMatch) - Number(a.exactMatch) ||
          b.matchScore - a.matchScore ||
          Number(b.isCommon) - Number(a.isCommon) ||
          a.word.length - b.word.length
      );

      res.json({
        query: rawQ,
        items: matches.slice(0, 36).map(({ matchScore: _s, ...rest }) => rest),
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Jukugo lookup failed' });
    }
  });

  // 3d. Jisho.org (JMdict) Live Dictionary Lookup for Everyday / Non-JLPT Native Phrases
  app.get('/api/opensource/jmdict', async (req, res) => {
    try {
      const rawQ = String(req.query.q || '').trim();
      if (!rawQ || rawQ.length < 2) {
        return res.json({ query: rawQ, items: [] });
      }
      const normalized = normalizeSearch(rawQ);
      const cacheKey = `jisho:words:${normalized}`;
      const jishoRes = await fetchJsonCached<any>(cacheKey, [
        `https://jisho.org/api/v1/search/words?keyword=${encodeURIComponent(rawQ)}`,
      ]);

      const rawItems = Array.isArray(jishoRes?.data) ? jishoRes.data : [];
      const items = rawItems
        .slice(0, 20)
        .map((entry: any, idx: number) => {
          const primaryJp = Array.isArray(entry.japanese) ? entry.japanese[0] || {} : {};
          const word = String(primaryJp.word || primaryJp.reading || '').trim();
          const reading = String(primaryJp.reading || primaryJp.word || '').trim();
          if (!word) return null;

          const otherForms: string[] = [];
          if (Array.isArray(entry.japanese)) {
            for (let i = 1; i < entry.japanese.length && otherForms.length < 4; i++) {
              const alt = entry.japanese[i];
              const form = String(alt?.word || alt?.reading || '').trim();
              if (form && form !== word && !otherForms.includes(form)) {
                otherForms.push(form);
              }
            }
          }

          const meanings: string[] = [];
          const posSet = new Set<string>();
          if (Array.isArray(entry.senses)) {
            for (const sense of entry.senses.slice(0, 3)) {
              if (Array.isArray(sense.english_definitions)) {
                for (const def of sense.english_definitions.slice(0, 3)) {
                  const d = String(def || '').trim();
                  if (d && !meanings.includes(d) && meanings.length < 6) {
                    meanings.push(d);
                  }
                }
              }
              if (Array.isArray(sense.parts_of_speech)) {
                for (const p of sense.parts_of_speech.slice(0, 2)) {
                  const cleanPos = String(p || '').replace(/\s*\([^)]*\)/g, '').trim();
                  if (cleanPos && posSet.size < 2) posSet.add(cleanPos);
                }
              }
            }
          }

          if (meanings.length === 0) return null;

          const jlptTag = Array.isArray(entry.jlpt) && entry.jlpt.length > 0
            ? String(entry.jlpt[0]).replace(/^jlpt-/, '').toUpperCase()
            : undefined;

          return {
            id: `jmdict-${String(entry.slug || word)}-${idx}`,
            word,
            reading,
            romaji: kanaToRomaji(reading),
            meanings,
            pos: Array.from(posSet),
            jlpt: jlptTag,
            isCommon: Boolean(entry.is_common),
            otherForms,
          };
        })
        .filter(Boolean);

      res.json({ query: rawQ, items });
    } catch (err) {
      res.status(200).json({
        query: String(req.query.q || '').trim(),
        items: [],
        warning: err instanceof Error ? err.message : 'JMdict lookup unavailable',
      });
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
            const rawOpts: string[] = Array.isArray(item.o) ? item.o.map((x: any) => String(x)) : [];
            const rawAns = typeof item.a === 'number' ? item.a : 0;
            const correct = rawOpts[rawAns];
            const hasMeta = rawOpts.some((opt) =>
              /すべて|どれも|どちらも|どれでもない|上記|以上|以下|none of the above|all of the above|\bboth\b/i.test(opt)
            );
            const shuffledDaily =
              !hasMeta && rawOpts.length >= 2 && correct !== undefined
                ? shuffleOptions(
                    correct,
                    rawOpts.filter((_, oi) => oi !== rawAns)
                  )
                : { options: rawOpts, answerIndex: rawAns };
            results.push({
              id: `daily-${lv}-${idx}`,
              level: lv,
              source: 'daily-bank',
              sectionTitle: 'Daily Practice Bank',
              question: item.q,
              options: shuffledDaily.options,
              answerIndex: shuffledDaily.answerIndex,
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
            const sectionTitle = String(sections[q.s]?.title || `Archive ${exam.period || ''}`);
            if (/聴解/.test(sectionTitle)) return;
            if (
              !q.prompt ||
              !Array.isArray(q.options) ||
              q.options.length < 2 ||
              !q.options.every((opt: any) => typeof opt === 'string' && opt.trim().length > 0)
            ) {
              return;
            }
            results.push({
              id: `exam-${examKey}-${q.n ?? idx}`,
              level: exam.level,
              source: 'open-exams',
              examId: examKey,
              sectionTitle,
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
      const exams = Object.values(openExams).map((e: any) => {
        const sections = e.sections || [];
        const validCount = Array.isArray(e.questions)
          ? e.questions.filter((q: any) => {
              const secTitle = String(sections[q.s]?.title || '');
              return (
                !/聴解/.test(secTitle) &&
                Boolean(q.prompt) &&
                Array.isArray(q.options) &&
                q.options.length >= 2 &&
                q.options.every((opt: any) => typeof opt === 'string' && opt.trim().length > 0)
              );
            }).length
          : 0;
        return {
          id: e.id,
          level: e.level,
          period: e.period,
          sections: sections.filter((s: any) => !/聴解/.test(String(s?.title || ''))),
          questionCount: validCount,
        };
      });
      res.json({ exams });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to load open exams index' });
    }
  });

  // 7c. Morphological Japanese Tokenizer (kuromoji / IPADIC)
  // Accurately splits accidental 3+ kanji collisions (e.g. "教室食べる" -> "教室" + "食べる",
  // "教室食べて" -> "教室" + "食べて" [base: "食べる"]) while keeping true jukugo like "図書館" intact.
  type KuromojiTokenizer = kuromoji.Tokenizer<kuromoji.IpadicFeatures>;
  let kuromojiPromise: Promise<KuromojiTokenizer> | null = null;
  const KANJI_RE_SERVER = /[\u4e00-\u9faf\u3400-\u4dbf]/;
  const KATA_TO_HIRA = (str: string) =>
    str.replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));

  function getKuromojiTokenizer(): Promise<KuromojiTokenizer> {
    if (!kuromojiPromise) {
      const dicPath = path.resolve(__dirname, 'node_modules', 'kuromoji', 'dict');
      kuromojiPromise = new Promise((resolve, reject) => {
        kuromoji.builder({ dicPath }).build((err, tokenizer) => {
          if (err) {
            kuromojiPromise = null;
            reject(err);
          } else {
            resolve(tokenizer);
          }
        });
      });
    }
    return kuromojiPromise;
  }

  function mapIpPos(pos: string): 'noun' | 'verb' | 'adj' | 'adverb' | 'particle' | 'aux' | 'other' {
    if (pos === '名詞') return 'noun';
    if (pos === '動詞') return 'verb';
    if (pos === '形容詞') return 'adj';
    if (pos === '副詞') return 'adverb';
    if (pos === '助詞') return 'particle';
    if (pos === '助動詞') return 'aux';
    return 'other';
  }

  const ATTACH_CONJ_PARTICLES = new Set(['て', 'で', 'ちゃ', 'じゃ', 'ば']);
  const ATTACH_AUX_VERBS = new Set([
    'てる',
    'てい',
    'でる',
    'でい',
    'ちゃう',
    'じゃう',
    'てく',
    'とく',
    'どく',
    'いる',
    'おく',
    'しまう',
    'みる',
    'ある',
    'くれる',
    'あげる',
    'もらう',
  ]);
  const ATTACH_AUX_ADJ = new Set(['ない', 'たい', 'やすい', 'にくい']);

  function tokenizeLineToMorphs(tokenizer: KuromojiTokenizer, line: string) {
    const raw = tokenizer.tokenize(line);
    const out: {
      surface: string;
      base: string;
      reading: string;
      pos: 'noun' | 'verb' | 'adj' | 'adverb' | 'particle' | 'aux' | 'other';
      isClickable: boolean;
    }[] = [];

    for (let i = 0; i < raw.length; i++) {
      const tok = raw[i];
      let surface = tok.surface_form;
      const baseRaw = tok.basic_form && tok.basic_form !== '*' ? tok.basic_form : tok.surface_form;
      let reading = KATA_TO_HIRA(tok.reading || tok.surface_form);
      const pos = mapIpPos(tok.pos);

      // Merge conjugated verb/adjective endings (e.g. 食べ+て+る -> 食べてる [base: 食べる], 行っ+ちゃっ+た -> 行っちゃった [base: 行く])
      if (tok.pos === '動詞' || tok.pos === '形容詞') {
        let j = i + 1;
        while (j < raw.length) {
          const next = raw[j];
          const nextBase = next.basic_form && next.basic_form !== '*' ? next.basic_form : next.surface_form;
          const isConjParticle =
            next.pos === '助詞' &&
            next.pos_detail_1 === '接続助詞' &&
            ATTACH_CONJ_PARTICLES.has(next.surface_form);
          const isAux = next.pos === '助動詞';
          const isSuffixVerb =
            next.pos === '動詞' &&
            next.pos_detail_1 === '接尾' &&
            !KANJI_RE_SERVER.test(next.surface_form);
          const isSuffixAdj =
            next.pos === '形容詞' &&
            next.pos_detail_1 === '接尾' &&
            !KANJI_RE_SERVER.test(next.surface_form);
          const isBoundVerb =
            next.pos === '動詞' &&
            next.pos_detail_1 === '非自立' &&
            !KANJI_RE_SERVER.test(next.surface_form) &&
            ATTACH_AUX_VERBS.has(nextBase);
          const isBoundAdj =
            next.pos === '形容詞' &&
            next.pos_detail_1 === '非自立' &&
            !KANJI_RE_SERVER.test(next.surface_form) &&
            ATTACH_AUX_ADJ.has(nextBase);

          if (isConjParticle || isAux || isSuffixVerb || isSuffixAdj || isBoundVerb || isBoundAdj) {
            surface += next.surface_form;
            reading += KATA_TO_HIRA(next.reading || next.surface_form);
            j++;
          } else {
            break;
          }
        }
        i = j - 1;
      }

      out.push({
        surface,
        base: baseRaw,
        reading,
        pos,
        isClickable: KANJI_RE_SERVER.test(surface),
      });
    }
    return out;
  }

  app.post('/api/opensource/tokenize', async (req, res) => {
    try {
      const rawLines = Array.isArray(req.body?.lines) ? req.body.lines : [];
      const lines: string[] = rawLines
        .slice(0, 300)
        .map((l: unknown) => String(l ?? '').slice(0, 400));
      const tokenizer = await getKuromojiTokenizer();
      const tokenized = lines.map((line) => (line.trim() ? tokenizeLineToMorphs(tokenizer, line) : []));
      res.json({ tokenized });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to tokenize Japanese text' });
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
      const isQuota = /429|503|resource_exhausted|quota|rate limit|exhausted/i.test(msg);
      const status = isQuota ? 429 : 502;
      const userMsg = isQuota
        ? 'Gemini free tier quota temporarily reached. Don’t worry, it is 100% free and resets automatically (usually within a minute or daily). Try again shortly!'
        : msg;
      res.status(status).json({ error: userMsg });
    }
  });

  // 8c. Server-side Gemini AR Lens Scanner (Objects & Japanese text with spatial bounding boxes)
  app.post('/api/ai/ar-scan', async (req, res) => {
    try {
      const rawImage = String(req.body?.imageBase64 || '');
      const mimeType = String(req.body?.mimeType || 'image/jpeg');
      const targetLevel = String(req.body?.targetLevel || 'N5');
      const cleanBase64 = rawImage.replace(/^data:[^;]+;base64,/, '').trim();

      if (!cleanBase64) {
        return res.status(400).json({ error: 'Camera frame image data is required' });
      }

      const ai = getGeminiClient();
      const prompt = `Identify up to 6 clear physical objects or prominent Japanese words/signs visible in this camera frame so they can be labeled in Augmented Reality for a Japanese learner (target level: ${targetLevel}). For each item, provide:
- kanji: natural Japanese word (kanji or katakana/hiragana)
- reading: hiragana reading only
- romaji: simple romaji
- meaning: concise English meaning (1-3 words)
- jlpt: closest level ("N5", "N4", "N3", "N2", or "N1")
- exampleJa: short natural Japanese sentence using this word (under 18 chars)
- exampleEn: short English translation
- box: tight bounding box normalized to 0..1000 integers { ymin, xmin, ymax, xmax }
Avoid overlapping duplicates. Only label objects that are clearly visible.`;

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
          'You are a real-time Augmented Reality Japanese tutor. Detect objects accurately with tight normalized bounding boxes (0 to 1000) and respond strictly in valid JSON.',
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
                    kanji: { type: 'string' },
                    reading: { type: 'string' },
                    romaji: { type: 'string' },
                    meaning: { type: 'string' },
                    jlpt: { type: 'string' },
                    exampleJa: { type: 'string' },
                    exampleEn: { type: 'string' },
                    box: {
                      type: 'object',
                      properties: {
                        ymin: { type: 'number' },
                        xmin: { type: 'number' },
                        ymax: { type: 'number' },
                        xmax: { type: 'number' },
                      },
                      required: ['ymin', 'xmin', 'ymax', 'xmax'],
                    },
                  },
                  required: ['kanji', 'reading', 'romaji', 'meaning', 'jlpt', 'exampleJa', 'exampleEn', 'box'],
                },
              },
              sceneSummaryJa: { type: 'string' },
              sceneSummaryEn: { type: 'string' },
            },
            required: ['items', 'sceneSummaryJa', 'sceneSummaryEn'],
          },
        },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      const clamp = (n: unknown) => Math.max(0, Math.min(1000, Math.round(Number(n) || 0)));
      const items = (Array.isArray(parsed.items) ? parsed.items : [])
        .slice(0, 6)
        .map((it: any, idx: number) => {
          const ymin = clamp(it?.box?.ymin);
          const xmin = clamp(it?.box?.xmin);
          const ymax = Math.max(ymin + 60, clamp(it?.box?.ymax));
          const xmax = Math.max(xmin + 60, clamp(it?.box?.xmax));
          return {
            id: `ar-${Date.now()}-${idx}`,
            kanji: String(it?.kanji || '').trim(),
            reading: String(it?.reading || '').trim(),
            romaji: String(it?.romaji || '').trim(),
            meaning: String(it?.meaning || '').trim(),
            jlpt: ['N5', 'N4', 'N3', 'N2', 'N1'].includes(String(it?.jlpt))
              ? String(it.jlpt)
              : 'N5',
            exampleJa: String(it?.exampleJa || '').trim(),
            exampleEn: String(it?.exampleEn || '').trim(),
            box: {
              ymin,
              xmin,
              ymax: Math.min(1000, ymax),
              xmax: Math.min(1000, xmax),
            },
          };
        })
        .filter((it: any) => it.kanji.length > 0);

      res.json({
        items,
        sceneSummaryJa: String(parsed.sceneSummaryJa || ''),
        sceneSummaryEn: String(parsed.sceneSummaryEn || ''),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AR scan failed';
      const isQuota = /429|503|resource_exhausted|quota|rate limit|exhausted/i.test(msg);
      const status = isQuota ? 429 : 502;
      const userMsg = isQuota
        ? 'Gemini quota reached for a moment — wait a few seconds and tap Scan again.'
        : msg;
      res.status(status).json({ error: userMsg });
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

  function detectIsMusicCategory(title: string, author: string, category: string): boolean {
    if (category === 'music') return true;
    if (category === 'video') return false;
    const combined = `${title} ${author}`;
    if (/\b(?:episode|ep\.?\s*\d+|muse asia|podcast|radio|interview|vlog|full movie|trailer|dialogue)\b|第\d+話|アニメ|本編/i.test(combined)) {
      return false;
    }
    return /\b(?:music\s*video|official\s*mv|lyric\s*video|full\s*ver|song|cover|the\s*first\s*take|mv|ost|audio)\b|vevo\b|-\s*topic\b|主題歌|歌ってみた|音楽|公式|秦\s*基博|yoasobi|米津玄師|lisa|ado|あいみょん/i.test(
      combined
    );
  }

  function cleanMusicSearchText(title: string, author: string): {
    exactNorm: string;
    cleanedTrack: string;
    cleanedAuthor: string;
    bracketTrack: string;
  } {
    // Strip full-width and ASCII parentheticals / promo brackets first so Japanese MV subtitles don't pollute queries
    const strippedParens = title
      .replace(/【[^】]*】|\[[^\]]*\]|（[^）]*）|\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const exactNorm = strippedParens
      .replace(/[「」『』]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Extract inner quoted song name if present (e.g. FLOW『Sign』MUSIC VIDEO -> Sign)
    const bracketMatch = title.match(/[「『]([^」』]{1,40})[」』]/);
    const bracketTrack = bracketMatch ? bracketMatch[1].trim() : '';

    const cleanedAuthor = author
      .replace(/vevo$/i, '')
      .replace(/official\s*youtube\s*channel$/i, '')
      .replace(/official\s*channel$/i, '')
      .replace(/\s*-\s*topic$/i, '')
      .replace(/\s*official.*$/i, '')
      .trim();

    let cleanedTrack = (bracketTrack || strippedParens)
      .replace(
        /\b(?:official\s*(?:music\s*)?video|music\s*video|lyric\s*video|special\s*anime\s*movie|anime\s*movie|full\s*ver\.?|short\s*ver\.?|mv|pv|audio|hd|4k|the\s*first\s*take|live)\b/gi,
        ' '
      )
      .replace(/(?:オープニングテーマ|エンディングテーマ|主題歌|公式)/g, ' ')
      .replace(/[「」『』\-–—|/]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleanedAuthor && cleanedTrack.toLowerCase().includes(cleanedAuthor.toLowerCase())) {
      cleanedTrack = cleanedTrack
        .replace(new RegExp(cleanedAuthor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '')
        .trim();
    }

    return { exactNorm, cleanedTrack, cleanedAuthor, bracketTrack };
  }

  function parseSyncedLrcToCues(lrc: string): { startSec: number; endSec: number; text: string }[] {
    const events: { timeSec: number; text: string }[] = [];
    for (const rawLine of lrc.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const tagRe = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
      const times: number[] = [];
      let m: RegExpExecArray | null;
      while ((m = tagRe.exec(line)) !== null) {
        const mins = Number(m[1]);
        const secs = Number(m[2]);
        const fracRaw = m[3] || '0';
        const frac = Number(fracRaw) / (fracRaw.length === 3 ? 1000 : fracRaw.length === 2 ? 100 : 10);
        times.push(mins * 60 + secs + frac);
      }
      if (!times.length) continue;
      const lyricText = line.replace(tagRe, '').trim();
      for (const t of times) {
        events.push({ timeSec: t, text: lyricText });
      }
    }

    events.sort((a, b) => a.timeSec - b.timeSec);

    const cues: { startSec: number; endSec: number; text: string }[] = [];
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev.text) continue; // instrumental break marker; only affects previous cue endSec
      const next = events[i + 1];
      let endSec = next
        ? Math.min(next.timeSec - 0.05, ev.timeSec + 7.5)
        : ev.timeSec + 5.5;
      if (endSec <= ev.timeSec + 0.5) {
        endSec = ev.timeSec + 2.2;
      }
      cues.push({
        startSec: Number(ev.timeSec.toFixed(2)),
        endSec: Number(endSec.toFixed(2)),
        text: ev.text,
      });
    }
    return cues;
  }

  async function fetchYoutubeDurationSec(videoId: string): Promise<number | null> {
    const cacheKey = `yt:dur:${videoId}`;
    const cached = apiCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return typeof cached.data === 'number' ? cached.data : null;
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      }).finally(() => clearTimeout(timeout));
      if (!res.ok) return null;
      const html = await res.text();
      let sec: number | null = null;
      const lenMatch = html.match(/"lengthSeconds":"(\d+)"/);
      if (lenMatch) {
        sec = Number(lenMatch[1]);
      } else {
        const approxMatch = html.match(/"approxDurationMs":"(\d+)"/);
        if (approxMatch) {
          sec = Math.round(Number(approxMatch[1]) / 1000);
        } else {
          const isoMatch = html.match(/itemprop="duration"\s+content="PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?"/);
          if (isoMatch) {
            sec =
              Number(isoMatch[1] || 0) * 3600 +
              Number(isoMatch[2] || 0) * 60 +
              Number(isoMatch[3] || 0);
          }
        }
      }
      if (sec !== null && Number.isFinite(sec) && sec > 0) {
        apiCache.set(cacheKey, { data: sec, expiresAt: Date.now() + CACHE_TTL_MS });
        return sec;
      }
      return null;
    } catch {
      return null;
    }
  }

  async function fetchLrclibMusicLyrics(
    title: string,
    author: string,
    youtubeDurationSec: number | null
  ): Promise<{
    syncedCues: { startSec: number; endSec: number; text: string }[];
    plainLyrics?: string;
  } | null> {
    const { exactNorm, cleanedTrack, cleanedAuthor, bracketTrack } = cleanMusicSearchText(title, author);
    const wantsMv = /\b(?:music\s*videos?|official\s*(?:mv|video)|mv|pv)\b|vevo$/i.test(`${title} ${author}`);
    const queries = Array.from(
      new Set(
        [
          cleanedAuthor && bracketTrack ? `${cleanedAuthor} ${bracketTrack}` : '',
          cleanedAuthor && cleanedTrack ? `${cleanedTrack} ${cleanedAuthor}` : '',
          exactNorm,
          bracketTrack,
          cleanedTrack,
        ].filter((q) => q.length >= 2)
      )
    );

    const candidates: any[] = [];
    const seenIds = new Set<string>();
    const titleLower = `${title} ${author}`.toLowerCase().replace(/\s+/g, '');

    for (const q of queries) {
      const list = await fetchJsonCached<any[]>(`lrclib:search:${q}`, [
        `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
      ]).catch(() => []);
      if (Array.isArray(list) && list.length) {
        for (const item of list) {
          const key = item?.id != null ? String(item.id) : `${item?.trackName}:${item?.artistName}:${item?.duration}`;
          if (seenIds.has(key)) continue;
          seenIds.add(key);
          candidates.push(item);
        }
        // Only stop early if we already gathered plenty of synced candidates with at least 2 distinct timing starts
        const syncedFirsts = new Set<number>();
        for (const c of candidates) {
          if (!c?.syncedLyrics || Number(c?.duration || 0) < 45) continue;
          const m = String(c.syncedLyrics).match(/\[(\d{1,2}):(\d{2})/);
          if (m) syncedFirsts.add(Math.round((Number(m[1]) * 60 + Number(m[2])) / 2));
        }
        if (candidates.filter((c) => c?.syncedLyrics).length >= 15 && syncedFirsts.size >= 2) {
          break;
        }
      }
    }

    if (!candidates.length) return null;

    const trackFilterNorm = (bracketTrack || cleanedTrack || '').toLowerCase().replace(/\s+/g, '');
    const prepared = candidates
      .filter((item) => {
        const trackRaw = String(item.trackName || '');
        const trackNorm = trackRaw.toLowerCase().replace(/\s+/g, '');
        const name = `${trackRaw} ${item.artistName || ''} ${item.albumName || ''}`.toLowerCase();
        const isInstrumentalFlag = /karaoke|instrumental|off vocal|\binst\.?\b/i.test(name);
        if (isInstrumentalFlag && !/karaoke|instrumental|backing/i.test(title)) {
          return false;
        }
        // Prevent unrelated B-side songs from the same single album from sneaking into Translator variants
        if (trackFilterNorm.length >= 2 && !trackNorm.includes(trackFilterNorm) && !trackFilterNorm.includes(trackNorm)) {
          return false;
        }
        return Boolean(item.syncedLyrics || item.plainLyrics) && Number(item.duration || 0) >= 30;
      })
      .map((item) => {
        const synced = String(item.syncedLyrics || '');
        const plain = String(item.plainLyrics || '');
        const body = synced || plain;
        const hasJa = /[\u3040-\u30ff\u4e00-\u9faf]/.test(body);
        const cues = synced ? parseSyncedLrcToCues(synced) : [];
        const durationSec = Number(item.duration || 0);
        const firstStartSec = cues[0]?.startSec ?? null;
        const metaLower = `${item.trackName || ''} ${item.artistName || ''} ${item.albumName || ''}`.toLowerCase();
        const isBackingTrack = /backing\s*track/i.test(metaLower) && !/backing\s*track/i.test(title);
        const artistNorm = String(item.artistName || '').toLowerCase().replace(/\s+/g, '');
        const artistMatch = artistNorm.length >= 2 && titleLower.includes(artistNorm) ? 1 : 0;
        const mvMatch = wantsMv && /\b(?:music\s*videos?|videos?|mv|pv)\b/i.test(metaLower) ? 1 : 0;
        const durDiff =
          youtubeDurationSec && durationSec > 0 ? Math.abs(durationSec - youtubeDurationSec) : null;
        return { item, cues, plain, hasJa, durationSec, firstStartSec, isBackingTrack, artistMatch, mvMatch, durDiff };
      });

    if (!prepared.length) return null;

    // Score each candidate with strong YouTube duration matching, artist match, albumName MV clues, and timing consensus tie-breaking
    const scored = prepared
      .map((entry) => {
        let durScore = 0;
        if (entry.durDiff !== null) {
          if (entry.durDiff <= 1.5) durScore = 120;
          else if (entry.durDiff <= 3) durScore = 95;
          else if (entry.durDiff <= 6) durScore = 65;
          else if (entry.durDiff <= 10) durScore = 25;
          else if (entry.durDiff > 20) durScore = -60;
        }

        // Count how many synced candidates share essentially the same first-lyric timestamp (helps resolve exact-duration ties)
        let consensus = 0;
        if (entry.firstStartSec !== null && entry.cues.length >= 6) {
          for (const other of prepared) {
            if (
              other.cues.length >= 6 &&
              other.firstStartSec !== null &&
              Math.abs(other.firstStartSec - entry.firstStartSec) <= 1.0
            ) {
              consensus += 1;
            }
          }
        }

        const score =
          (entry.cues.length >= 8 ? 100 : 0) +
          (entry.hasJa ? 40 : 0) +
          (entry.isBackingTrack ? -35 : 0) +
          entry.artistMatch * 35 +
          durScore +
          entry.mvMatch * 45 +
          Math.min(entry.cues.length, 60) +
          Math.min(consensus * 2, 16);

        return { ...entry, score };
      })
      .sort((a, b) => b.score - a.score);

    const best = scored[0];
    if (!best) return null;

    if (best.cues.length >= 6) {
      return { syncedCues: best.cues };
    }

    if (best.plain && /[\u3040-\u30ff\u4e00-\u9faf]/.test(best.plain)) {
      return { syncedCues: [], plainLyrics: best.plain };
    }
    return null;
  }

  // Verified default sync offsets (seconds) for LRCLIB-sourced music videos whose official MV intro differs from community timestamps
  const VERIFIED_THEATRE_SYNC_OFFSETS: Record<string, number> = {
    'rKsQ-3N-Bks': -4, // 秦 基博 - 「ひまわりの約束」 Music Video (steady hatamotohiroVEVO entry)
  };

  // 8c. Theatre Video Immersion Transcription & Translation (Music Lyrics API + YouTube Captions + Gemini)
  app.post('/api/ai/theatre-transcribe', async (req, res) => {
    try {
      const youtubeUrl = String(req.body?.youtubeUrl || '').trim();
      const customSubtitles = String(req.body?.customSubtitles || '').trim();
      const rawCat = String(req.body?.category || 'auto').toLowerCase();
      const category: 'auto' | 'music' | 'video' =
        rawCat === 'music' ? 'music' : rawCat === 'video' ? 'video' : 'auto';
      const videoId = extractYoutubeId(youtubeUrl);
      if (!videoId) {
        return res.status(400).json({ error: 'Please paste a valid YouTube video URL or 11-character ID.' });
      }

      const transcriptCacheKey = `theatre:transcript:v11:${videoId}:${category}`;
      if (!customSubtitles) {
        const cachedTranscript = apiCache.get(transcriptCacheKey);
        if (cachedTranscript && cachedTranscript.expiresAt > Date.now()) {
          return res.json(cachedTranscript.data);
        }
      }

      const [oembed, scrapedDurationSec] = await Promise.all([
        fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`
        )
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        customSubtitles ? Promise.resolve(null) : fetchYoutubeDurationSec(videoId),
      ]);

      const bodyDuration = Number(req.body?.durationSec || 0);
      const youtubeDurationSec =
        scrapedDurationSec || (Number.isFinite(bodyDuration) && bodyDuration > 0 ? Math.round(bodyDuration) : null);

      const title = String(oembed?.title || `YouTube Video (${videoId})`);
      const author = String(oembed?.author_name || 'YouTube');
      const isMusic = detectIsMusicCategory(title, author, category);

      let rawCues: { startSec: number; endSec: number; text: string }[] = [];
      let captionLanguage = 'ja';
      let isJapaneseSource = true;
      let captionSource: 'lrclib-lyrics' | 'youtube-ja' | 'youtube-translated' | 'custom-subtitles' | 'gemini-video' = 'youtube-ja';
      let officialPlainLyricsHint = '';

      if (customSubtitles) {
        rawCues = parseCustomSubtitles(customSubtitles);
        isJapaneseSource = rawCues.some((c) => /[\u3040-\u30ff\u4e00-\u9faf]/.test(c.text));
        captionLanguage = isJapaneseSource ? 'ja' : 'en';
        captionSource = 'custom-subtitles';
      } else {
        // 1. For Music category (auto-detected or explicitly chosen), prioritize duration-matched Music Lyrics API (LRCLIB)
        if (isMusic) {
          const lrcMatch = await fetchLrclibMusicLyrics(title, author, youtubeDurationSec).catch(() => null);
          if (lrcMatch?.syncedCues?.length) {
            rawCues = lrcMatch.syncedCues.slice(0, 320);
            captionLanguage = 'ja';
            isJapaneseSource = true;
            captionSource = 'lrclib-lyrics';
          } else if (lrcMatch?.plainLyrics) {
            officialPlainLyricsHint = lrcMatch.plainLyrics;
          }
        }

        // 2. Otherwise check YouTube CC tracks (skip non-JA CC if Gemini should handle dub, unless JA CC exists)
        if (!rawCues.length) {
          const yt = await fetchYoutubeCaptions(videoId).catch(() => null);
          if (yt && yt.cues.length && yt.isJapanese) {
            rawCues = yt.cues.slice(0, 320);
            captionLanguage = yt.lang;
            isJapaneseSource = true;
            captionSource = 'youtube-ja';
          } else if (yt && yt.cues.length && !isMusic) {
            rawCues = yt.cues.slice(0, 320);
            captionLanguage = yt.lang;
            isJapaneseSource = yt.isJapanese;
            captionSource = 'youtube-translated';
          } else {
            captionSource = 'gemini-video';
            captionLanguage = 'ja';
          }
        }
      }

      const ai = getGeminiClient();

      if (captionSource === 'gemini-video') {
        const parseClockToSec = (raw: unknown): number => {
          if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, raw);
          const s = String(raw || '').trim();
          if (s.includes(':')) {
            const parts = s.split(':').map((p) => Number(p.replace(',', '.')));
            if (parts.some((n) => Number.isNaN(n))) return 0;
            if (parts.length === 3) return Math.max(0, parts[0] * 3600 + parts[1] * 60 + parts[2]);
            if (parts.length === 2) return Math.max(0, parts[0] * 60 + parts[1]);
          }
          const num = Number(s);
          return Number.isFinite(num) ? Math.max(0, num) : 0;
        };

        try {
          const videoPrompt = officialPlainLyricsHint
            ? `Video title: "${title}" (${author}). Align the exact playback start times in this audio/video to the official Japanese lyrics below. Keep the official kanji/kana spelling word-for-word without changing any words. Output ONLY lines formatted strictly as MM:SS|Japanese lyric line.\n\nOfficial Lyrics:\n${officialPlainLyricsHint}`
            : `Video title: "${title}" (${author}). Listen to the ENTIRE Japanese audio continuously from 00:00 to the end, including opening/ending songs, singing vocals, dialogue, and narration. Output ONLY plain lines formatted strictly as MM:SS|Japanese phrase (one short spoken clause or sung lyric line per line, typically 2-6 seconds each, e.g. 00:20|どうして君が泣くの). Never merge multiple verses or sentences onto one line. Cover the ENTIRE video from start to finish with exact playback start times.`;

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
              'You are a precision Japanese audio & lyric timecoder. Output ONLY lines in the exact format MM:SS|Japanese text (or HH:MM:SS|Japanese text). One short sung line or spoken phrase per line. No numbering, no English, no markdown, no commentary.',
            generation_config: {
              thinking_level: 'minimal',
              max_output_tokens: 16384,
            },
            store: false,
          });

          const rawText = String(interaction.output_text || '');
          const parsedLines: { startSec: number; endSec?: number; ja: string }[] = [];
          for (const rawLine of rawText.split(/\r?\n/)) {
            const line = rawLine.trim();
            if (!line) continue;
            // Match "MM:SS|text", "HH:MM:SS|text", or "MM:SS-MM:SS|text"
            const m = line.match(
              /^(?:\d+\.\s*)?(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?)\s*(?:[-–~]\s*(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?))?\s*\|\s*(.+)$/
            );
            if (!m) continue;
            const startSec = parseClockToSec(m[1]);
            const endSec = m[2] ? parseClockToSec(m[2]) : undefined;
            const ja = m[3].trim();
            if (!ja) continue;
            parsedLines.push({ startSec, endSec, ja });
          }

          parsedLines.sort((a, b) => a.startSec - b.startSec);

          // Deduplicate consecutive identical timestamps/lyrics and build tight rawCues
          const compactRaw: { startSec: number; endSec: number; text: string }[] = [];
          for (let i = 0; i < parsedLines.length; i++) {
            const curr = parsedLines[i];
            const prev = compactRaw[compactRaw.length - 1];
            if (prev && prev.text === curr.ja && Math.abs(curr.startSec - prev.startSec) < 3) {
              continue;
            }
            const next = parsedLines[i + 1];
            let endSec =
              curr.endSec && curr.endSec > curr.startSec
                ? curr.endSec
                : next
                ? Math.min(next.startSec - 0.05, curr.startSec + 6.5)
                : curr.startSec + 5;
            if (endSec <= curr.startSec + 0.8) {
              endSec = curr.startSec + 2.5;
            }
            if (prev && prev.endSec > curr.startSec) {
              prev.endSec = Number(Math.max(prev.startSec + 0.6, curr.startSec - 0.05).toFixed(2));
            }
            compactRaw.push({
              startSec: Number(curr.startSec.toFixed(2)),
              endSec: Number(endSec.toFixed(2)),
              text: curr.ja,
            });
          }

          if (!compactRaw.length) {
            return res.status(422).json({
              error:
                'No clear Japanese spoken dialogue was detected in this video. Try another Japanese-dubbed episode or paste .srt/.vtt subtitles below.',
              videoId,
              title,
              author,
            });
          }

          rawCues = compactRaw;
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

      // Stage 2: Fast parallel batched JSON translation (romaji, English, keywords) preserving every line idx
      const BATCH_SIZE = 55;
      const chunks: { idx: number; text: string }[][] = [];
      for (let i = 0; i < rawCues.length; i += BATCH_SIZE) {
        chunks.push(rawCues.slice(i, i + BATCH_SIZE).map((c, offset) => ({ idx: i + offset, text: c.text })));
      }

      const byIdx = new Map<number, any>();
      await Promise.all(
        chunks.map(async (cuePayload) => {
          const prompt = isJapaneseSource
            ? `Video title: "${title}" (${author}). For each Japanese subtitle/lyric line below, provide natural Hepburn romaji, accurate English translation, and up to 4 notable Japanese kanji/vocab keywords present in the line. Preserve idx exactly.`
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
          for (const row of Array.isArray(parsed.items) ? parsed.items : []) {
            byIdx.set(Number(row.idx), row);
          }
        })
      );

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

      const defaultSyncOffsetSec =
        captionSource === 'lrclib-lyrics' ? (VERIFIED_THEATRE_SYNC_OFFSETS[videoId] ?? 0) : 0;

      const payload = {
        videoId,
        title,
        author,
        captionLanguage,
        captionSource,
        durationSec: youtubeDurationSec,
        defaultSyncOffsetSec,
        cues,
      };
      if (!customSubtitles) {
        apiCache.set(transcriptCacheKey, { data: payload, expiresAt: Date.now() + CACHE_TTL_MS });
      }
      res.json(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to transcribe YouTube video';
      const isQuota = /429|503|resource_exhausted|quota|rate limit|exhausted/i.test(msg);
      const status = isQuota ? 429 : 502;
      const userMsg = isQuota
        ? 'Gemini free tier quota temporarily reached. Don’t worry, it is 100% free and resets automatically (usually within a minute or daily). Try again shortly!'
        : msg;
      res.status(status).json({ error: userMsg });
    }
  });

  // =========================================================================
  // JLPT Listening TTS — Gemini 3.8 Expressive Multi-Speaker + MP3 Cache
  // =========================================================================
  const execFileAsync = promisify(execFile);
  const TTS_CACHE_DIR = path.resolve(__dirname, 'uploads', 'tts-cache');
  if (!fs.existsSync(TTS_CACHE_DIR)) {
    fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
  }
  const ttsInFlight = new Map<string, Promise<{ buf: Buffer; mime: string }>>();
  interface ModelCooldownInfo {
    until: number;
    scope: 'daily' | 'minute';
    message: string;
  }
  const ttsModelCooldownUntil = new Map<string, ModelCooldownInfo>();

  function parseRetryDelayMs(msg: string): { delayMs: number; scope: 'daily' | 'minute' } {
    const isDaily = /per\s+day|rpd|requests?\s+per\s+day/i.test(msg);
    const match = msg.match(/retry\s+in\s+(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?\s*(?:(\d+(?:\.\d+)?)\s*s)?/i);
    if (match && (match[1] || match[2] || match[3])) {
      const hours = Number(match[1] || 0);
      const mins = Number(match[2] || 0);
      const secs = Number(match[3] || 0);
      const totalMs = Math.round((hours * 3600 + mins * 60 + secs) * 1000);
      if (totalMs > 0) {
        return { delayMs: totalMs, scope: isDaily || totalMs > 5 * 60_000 ? 'daily' : 'minute' };
      }
    }
    return isDaily
      ? { delayMs: 30 * 60_000, scope: 'daily' }
      : { delayMs: 15_000, scope: 'minute' };
  }

  class TtsQuotaError extends Error {
    model: string;
    scope: 'daily' | 'minute';
    retryAfterMs: number;
    constructor(model: string, scope: 'daily' | 'minute', retryAfterMs: number, message: string) {
      super(message);
      this.name = 'TtsQuotaError';
      this.model = model;
      this.scope = scope;
      this.retryAfterMs = retryAfterMs;
    }
  }

  type TtsSpeaker = 'M' | 'F' | 'W' | 'N';
  interface TtsLineInput {
    speaker: TtsSpeaker;
    text: string;
  }

  function normalizeTtsSpeaker(raw: unknown): TtsSpeaker {
    const s = String(raw || 'F').toUpperCase();
    if (s === 'M') return 'M';
    if (s === 'N') return 'N';
    if (s === 'W') return 'W';
    return 'F';
  }

  async function encodeWavToMp3(wavBuffer: Buffer, cacheKey: string): Promise<{ buf: Buffer; mime: string }> {
    const nonce = crypto.randomBytes(4).toString('hex');
    const tmpWav = path.join(TTS_CACHE_DIR, `${cacheKey}.${nonce}.tmp.wav`);
    const tmpMp3 = path.join(TTS_CACHE_DIR, `${cacheKey}.${nonce}.tmp.mp3`);
    const mp3Path = path.join(TTS_CACHE_DIR, `${cacheKey}.mp3`);
    try {
      await fs.promises.writeFile(tmpWav, wavBuffer);
      // Mono 24kHz 64kbps MP3: ~5-6x smaller than raw WAV while preserving full warmth and expression
      await execFileAsync('ffmpeg', [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        tmpWav,
        '-ac',
        '1',
        '-ar',
        '24000',
        '-codec:a',
        'libmp3lame',
        '-b:a',
        '64k',
        tmpMp3,
      ]);
      const mp3Buf = await fs.promises.readFile(tmpMp3);
      if (mp3Buf.length > 256) {
        await fs.promises.rename(tmpMp3, mp3Path);
        return { buf: mp3Buf, mime: 'audio/mpeg' };
      }
      throw new Error('Encoded MP3 output was empty.');
    } catch (err) {
      console.warn('[TTS MP3 encode fallback to WAV]', err instanceof Error ? err.message : err);
      const wavPath = path.join(TTS_CACHE_DIR, `${cacheKey}.wav`);
      await fs.promises.writeFile(wavPath, wavBuffer).catch(() => {});
      return { buf: wavBuffer, mime: 'audio/wav' };
    } finally {
      await fs.promises.unlink(tmpWav).catch(() => {});
      await fs.promises.unlink(tmpMp3).catch(() => {});
    }
  }

  async function synthesizeOrGetCachedAudio(
    cacheKey: string,
    modelName: string,
    producer: () => Promise<Buffer>,
    cacheOnly = false
  ): Promise<{ buf: Buffer; mime: string; cacheHit: boolean } | null> {
    const mp3Path = path.join(TTS_CACHE_DIR, `${cacheKey}.mp3`);
    if (fs.existsSync(mp3Path)) {
      const buf = await fs.promises.readFile(mp3Path);
      if (buf.length > 256) return { buf, mime: 'audio/mpeg', cacheHit: true };
    }

    // Migrate any pre-existing expressive WAV clip into compact MP3 once
    const wavPath = path.join(TTS_CACHE_DIR, `${cacheKey}.wav`);
    if (fs.existsSync(wavPath)) {
      const wavBuf = await fs.promises.readFile(wavPath);
      if (wavBuf.length > 256) {
        const compressed = await encodeWavToMp3(wavBuf, cacheKey);
        return { ...compressed, cacheHit: true };
      }
    }

    // Silent prefetch mode: return null when not on disk so we never spend Free Tier quota
    if (cacheOnly) {
      return null;
    }

    const cooldown = ttsModelCooldownUntil.get(modelName);
    if (cooldown && Date.now() < cooldown.until) {
      throw new TtsQuotaError(modelName, cooldown.scope, cooldown.until - Date.now(), cooldown.message);
    }

    const existing = ttsInFlight.get(cacheKey);
    if (existing) {
      const res = await existing;
      return { ...res, cacheHit: false };
    }

    const promise = (async () => {
      try {
        let lastErr: unknown;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const wav = await producer();
            if (!wav || wav.length <= 256) {
              throw new Error('TTS returned empty or corrupted audio buffer.');
            }
            return await encodeWavToMp3(wav, cacheKey);
          } catch (err) {
            lastErr = err;
            const msg = err instanceof Error ? err.message : String(err);
            if (/429|resource_exhausted|quota|rate limit/i.test(msg)) {
              const { delayMs, scope } = parseRetryDelayMs(msg);
              ttsModelCooldownUntil.set(modelName, {
                until: Date.now() + delayMs,
                scope,
                message: msg,
              });
              throw new TtsQuotaError(modelName, scope, delayMs, msg);
            }
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, 600));
            }
          }
        }
        throw lastErr;
      } finally {
        ttsInFlight.delete(cacheKey);
      }
    })();

    ttsInFlight.set(cacheKey, promise);
    const out = await promise;
    return { ...out, cacheHit: false };
  }

  async function synthesizeSingleLineAudio(
    speaker: TtsSpeaker,
    rawText: string,
    cacheOnly = false
  ): Promise<{ buf: Buffer; mime: string; cacheHit: boolean } | null> {
    if (!audioAi && !cacheOnly) {
      throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
    }
    const text = normalizeJapaneseForTts(rawText).slice(0, 600);
    if (!text) throw new Error('Text is required.');
    const voice = speaker === 'M' ? 'Charon' : 'Kore';
    const style =
      speaker === 'M'
        ? 'Natural, expressive adult male Japanese speaker for a JLPT listening test'
        : speaker === 'N'
        ? 'Clear, calm Japanese JLPT exam narrator reading a question'
        : 'Natural, expressive adult female Japanese speaker for a JLPT listening test';

    const cacheKey = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          v: 1,
          kind: 'line',
          speaker: speaker === 'M' ? 'M' : speaker === 'N' ? 'N' : 'F',
          voice,
          text,
        })
      )
      .digest('hex');

    return synthesizeOrGetCachedAudio(
      cacheKey,
      'gemini-3.8-flash-lite-tts',
      async () => {
        if (!audioAi) {
          throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
        }
        const interaction = await audioAi.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text,
              annotations: [{ type: 'speech_metadata', style }],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [{ language: 'ja-JP', voice }],
          },
          store: false,
        });
        const b64 = interaction.output_audio?.data;
        if (!b64) {
          throw new Error('TTS returned no audio data.');
        }
        return Buffer.from(b64, 'base64');
      },
      cacheOnly
    );
  }

  app.get('/api/tts/quota', (_req, res) => {
    const now = Date.now();
    const cooldowns: Record<string, { until: number; scope: 'daily' | 'minute'; retryAfterMs: number }> = {};
    for (const [model, info] of ttsModelCooldownUntil.entries()) {
      if (info.until > now) {
        cooldowns[model] = { until: info.until, scope: info.scope, retryAfterMs: info.until - now };
      } else {
        ttsModelCooldownUntil.delete(model);
      }
    }
    res.json({ cooldowns });
  });

  app.post('/api/tts/line', async (req, res) => {
    try {
      const speaker = normalizeTtsSpeaker(req.body?.speaker);
      const text = String(req.body?.text || '').trim();
      const cacheOnly = Boolean(req.body?.cacheOnly || req.headers['x-tts-cache-only'] === '1');
      if (!text) {
        res.status(400).json({ error: 'Missing text.' });
        return;
      }
      const audio = await synthesizeSingleLineAudio(speaker, text, cacheOnly);
      if (!audio) {
        res.setHeader('X-TTS-Cache', 'MISS');
        res.status(204).end();
        return;
      }
      res.setHeader('Content-Type', audio.mime);
      res.setHeader('X-TTS-Cache', audio.cacheHit ? 'HIT' : 'MISS');
      res.setHeader('X-TTS-Source', 'gemini');
      res.setHeader('X-TTS-Model', 'gemini-3.8-flash-lite-tts');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(audio.buf);
    } catch (err) {
      if (err instanceof TtsQuotaError) {
        console.warn(`[TTS /line quota] ${err.model} (${err.scope}) retry in ${Math.round(err.retryAfterMs / 1000)}s`);
        res.status(429).json({
          error: err.message,
          quotaExhausted: true,
          scope: err.scope,
          model: err.model,
          retryAfterMs: err.retryAfterMs,
        });
        return;
      }
      const msg = err instanceof Error ? err.message : 'TTS generation failed';
      console.error('[TTS /line error]', msg);
      const isQuota = /429|resource_exhausted|quota|rate limit/i.test(msg);
      res.status(isQuota ? 429 : 502).json({ error: msg, quotaExhausted: isQuota });
    }
  });

  app.post('/api/tts/dialogue', async (req, res) => {
    try {
      const cacheOnly = Boolean(req.body?.cacheOnly || req.headers['x-tts-cache-only'] === '1');
      if (!audioAi && !cacheOnly) {
        res.status(503).json({ error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.' });
        return;
      }
      const rawLines = Array.isArray(req.body?.lines) ? req.body.lines : [];
      const lines: TtsLineInput[] = rawLines
        .slice(0, 12)
        .map((row: { speaker?: unknown; text?: unknown }) => ({
          speaker: normalizeTtsSpeaker(row?.speaker),
          text: normalizeJapaneseForTts(String(row?.text || '')).slice(0, 400),
        }))
        .filter((l: TtsLineInput) => Boolean(l.text));

      if (lines.length === 0) {
        res.status(400).json({ error: 'Missing dialogue lines.' });
        return;
      }

      const roleOf = (sp: TtsSpeaker): 'Male' | 'Female' | 'Narrator' =>
        sp === 'M' ? 'Male' : sp === 'N' ? 'Narrator' : 'Female';
      const distinctRoles = Array.from(new Set(lines.map((l) => roleOf(l.speaker))));

      // Single-speaker shortcut only when every turn truly belongs to the same role
      if (distinctRoles.length === 1) {
        const onlySpeaker = lines[0].speaker;
        const combined = lines.map((l) => l.text).join('。 ');
        const audio = await synthesizeSingleLineAudio(onlySpeaker, combined, cacheOnly);
        if (!audio) {
          res.setHeader('X-TTS-Cache', 'MISS');
          res.status(204).end();
          return;
        }
        res.setHeader('Content-Type', audio.mime);
        res.setHeader('X-TTS-Cache', audio.cacheHit ? 'HIT' : 'MISS');
        res.setHeader('X-TTS-Source', 'gemini');
        res.setHeader('X-TTS-Model', 'gemini-3.8-flash-lite-tts');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.send(audio.buf);
        return;
      }

      // Preserve the original v1 cache key for Male + Female dialogues so existing expressive cached clips stay intact!
      const isClassicMaleFemale =
        distinctRoles.every((r) => r === 'Male' || r === 'Female') &&
        distinctRoles.length === 2;

      const normalized = lines.map((l) => ({
        role: isClassicMaleFemale
          ? l.speaker === 'M'
            ? ('Male' as const)
            : ('Female' as const)
          : roleOf(l.speaker),
        text: l.text,
      }));

      const voiceForRole: Record<'Male' | 'Female' | 'Narrator', string> = {
        Male: 'Charon',
        Female: 'Kore',
        Narrator: isClassicMaleFemale ? 'Kore' : 'Zephyr',
      };

      const styleForRole: Record<'Male' | 'Female' | 'Narrator', string> = {
        Male: 'Natural, expressive adult male Japanese speaker for a JLPT listening test',
        Female: 'Natural, expressive adult female Japanese speaker for a JLPT listening test',
        Narrator: 'Clear, calm Japanese JLPT exam narrator',
      };

      const cacheKeyObj = isClassicMaleFemale
        ? { v: 1, kind: 'dialogue', voices: { Male: 'Charon', Female: 'Kore' }, normalized }
        : {
            v: 2,
            kind: 'dialogue',
            voices: Object.fromEntries(distinctRoles.map((r) => [r, voiceForRole[r]])),
            normalized,
          };

      const cacheKey = crypto
        .createHash('sha256')
        .update(JSON.stringify(cacheKeyObj))
        .digest('hex');

      const audio = await synthesizeOrGetCachedAudio(
        cacheKey,
        'gemini-3.8-flash-tts',
        async () => {
          if (!audioAi) {
            throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
          }
          const interaction = await audioAi.interactions.create({
            model: 'gemini-3.8-flash-tts',
            input: normalized.map((turn) => ({
              type: 'text' as const,
              text: `${turn.role}: ${turn.text}`,
              annotations: [
                {
                  type: 'speech_metadata' as const,
                  speaker: turn.role,
                  style: styleForRole[turn.role],
                },
              ],
            })),
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: {
                speakers: distinctRoles.map((r) => ({
                  speaker: r,
                  voice: voiceForRole[r],
                })),
              },
            },
            store: false,
          });
          const b64 = interaction.output_audio?.data;
          if (!b64) {
            throw new Error('Multi-speaker TTS returned no audio data.');
          }
          return Buffer.from(b64, 'base64');
        },
        cacheOnly
      );

      if (!audio) {
        res.setHeader('X-TTS-Cache', 'MISS');
        res.status(204).end();
        return;
      }

      res.setHeader('Content-Type', audio.mime);
      res.setHeader('X-TTS-Cache', audio.cacheHit ? 'HIT' : 'MISS');
      res.setHeader('X-TTS-Source', 'gemini');
      res.setHeader('X-TTS-Model', 'gemini-3.8-flash-tts');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(audio.buf);
    } catch (err) {
      if (err instanceof TtsQuotaError) {
        console.warn(`[TTS /dialogue quota] ${err.model} (${err.scope}) retry in ${Math.round(err.retryAfterMs / 1000)}s`);
        res.status(429).json({
          error: err.message,
          quotaExhausted: true,
          scope: err.scope,
          model: err.model,
          retryAfterMs: err.retryAfterMs,
        });
        return;
      }
      const msg = err instanceof Error ? err.message : 'Dialogue TTS generation failed';
      console.error('[TTS /dialogue error]', msg);
      const isQuota = /429|resource_exhausted|quota|rate limit/i.test(msg);
      res.status(isQuota ? 429 : 502).json({ error: msg, quotaExhausted: isQuota });
    }
  });

  app.post('/api/tts/auto-format', async (req, res) => {
    try {
      const rawText = String(req.body?.rawText || '').trim();
      const hintLevel = String(req.body?.levelHint || '').toUpperCase();
      if (!rawText) {
        res.status(400).json({ error: 'Please paste or upload some text or JSON first.' });
        return;
      }
      if (rawText.length > 40000) {
        res.status(400).json({ error: 'Input is too large (max 40,000 characters per batch).' });
        return;
      }

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: [
          'You convert raw, messy, or differently structured JLPT listening (Choukai) questions into a strict JSON array ready for an LMS.',
          'Output ONLY a valid JSON array (no prose, no markdown fences).',
          'Do NOT invent fake answers if an answer is clearly stated; preserve original Japanese text accurately.',
          'Official section keys: N5/N4 use mondai 1 "kadai_rikai", 2 "pointo_rikai", 3 "hatsuwa_hyougen", 4 "sokuji_outou".',
          'N3 uses mondai 1 "kadai_rikai", 2 "pointo_rikai", 3 "gaiyou_rikai", 4 "hatsuwa_hyougen", 5 "sokuji_outou".',
          'N2/N1 use mondai 1 "kadai_rikai", 2 "pointo_rikai", 3 "gaiyou_rikai", 4 "sokuji_outou", 5 "tougou_rikai".',
          'Each object must have: id, level ("N5"|"N4"|"N3"|"N2"|"N1"), mondai (1..5), section, lines ([{speaker:"F"|"M"|"N", ja, en}]), question_ja (optional for sokuji_outou), either options (array of strings OR [{id,label,svg}]) with answerIndex/answer_id OR audio_options (array of 3-4 strings for audio-only choices) with answerIndex, and explanation_id (short Indonesian or English explanation).',
        ].join(' '),
        input: `${hintLevel && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(hintLevel) ? `Level hint: ${hintLevel}\n\n` : ''}Convert the following into the exact JLPT listening JSON array format:\n\n${rawText}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const outText = interaction.output_text?.trim() || '[]';
      let parsed: unknown;
      try {
        parsed = JSON.parse(outText);
      } catch {
        res.status(502).json({ error: 'Auto-formatter returned invalid JSON. Try a smaller batch.' });
        return;
      }
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { questions?: unknown[] }).questions)
        ? (parsed as { questions: unknown[] }).questions
        : parsed && typeof parsed === 'object'
        ? [parsed]
        : [];
      res.json({ questions: list });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Auto-format failed';
      const isQuota = /429|resource_exhausted|quota|rate limit/i.test(msg);
      res.status(isQuota ? 429 : 502).json({ error: msg });
    }
  });

  // 10. OpenRouter Free Direct Translation & Model Comparison Trial (strictly non-chat, :free only)
  interface OpenRouterFreeModel {
    id: string;
    name: string;
    contextLength: number;
    recommended: boolean;
    note: string;
  }

  const OPENROUTER_RECOMMENDED_ORDER: { id: string; note: string }[] = [
    { id: 'particle-ai/particle-1:free', note: 'Tested: fast & natural JP→ID' },
    { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', note: 'Tested: polished 550B flagship' },
    { id: 'openrouter/free', note: 'Tested: auto-picks active free model' },
    { id: 'liquid/lfm-3-1.7b:free', note: 'Tested: fastest lightweight output' },
    { id: 'google/gemma-4-31b-it:free', note: 'Strong multilingual (may rate-limit)' },
    { id: 'google/gemma-4-26b-a4b-it:free', note: 'Fast MoE (may rate-limit)' },
    { id: 'z-ai/glm-5.3:free', note: 'Strong CJK phrasing (may rate-limit)' },
  ];

  const OPENROUTER_FALLBACK_FREE_MODELS: OpenRouterFreeModel[] = [
    { id: 'particle-ai/particle-1:free', name: 'Particle AI: Particle-1 (free)', contextLength: 1048576, recommended: true, note: 'Tested: fast & natural JP→ID' },
    { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', name: 'NVIDIA: Nemotron 3 Ultra (free)', contextLength: 1000000, recommended: true, note: 'Tested: polished 550B flagship' },
    { id: 'openrouter/free', name: 'Free Models Router', contextLength: 200000, recommended: true, note: 'Tested: auto-picks active free model' },
    { id: 'liquid/lfm-3-1.7b:free', name: 'LiquidAI: LFM3-1.7B (free)', contextLength: 262144, recommended: true, note: 'Tested: fastest lightweight output' },
    { id: 'google/gemma-4-31b-it:free', name: 'Google: Gemma 4 31B (free)', contextLength: 262144, recommended: true, note: 'Strong multilingual (may rate-limit)' },
    { id: 'z-ai/glm-5.3:free', name: 'Z.ai: GLM 5.3 (free)', contextLength: 1048576, recommended: true, note: 'Strong CJK phrasing (may rate-limit)' },
  ];

  let openRouterModelsCache: { at: number; models: OpenRouterFreeModel[] } | null = null;
  const FREE_MODEL_ID_RE = /^[a-z0-9._~/-]+:free$/i;

  const isAllowedFreeModelId = (raw: string): boolean => {
    const id = raw.trim();
    if (!id || id.length > 120) return false;
    return id === 'openrouter/free' || FREE_MODEL_ID_RE.test(id);
  };

  async function getLiveOpenRouterFreeModels(): Promise<OpenRouterFreeModel[]> {
    const now = Date.now();
    if (openRouterModelsCache && now - openRouterModelsCache.at < 15 * 60_000) {
      return openRouterModelsCache.models;
    }
    try {
      const resp = await fetch('https://openrouter.ai/api/v1/models', {
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = (await resp.json()) as {
        data?: {
          id?: string;
          name?: string;
          context_length?: number;
          pricing?: { prompt?: string | number; completion?: string | number };
        }[];
      };
      const rows = Array.isArray(json?.data) ? json.data : [];
      const recMap = new Map(OPENROUTER_RECOMMENDED_ORDER.map((r, i) => [r.id, { i, note: r.note }]));

      const filtered: OpenRouterFreeModel[] = [];
      for (const row of rows) {
        const id = String(row?.id || '').trim();
        if (!isAllowedFreeModelId(id)) continue;
        const promptZero = Number(row?.pricing?.prompt ?? -1) === 0;
        const compZero = Number(row?.pricing?.completion ?? -1) === 0;
        if (id !== 'openrouter/free' && !(promptZero && compZero)) continue;
        const rec = recMap.get(id);
        filtered.push({
          id,
          name: String(row?.name || id).trim(),
          contextLength: Number(row?.context_length || 0),
          recommended: Boolean(rec),
          note: rec?.note || 'Free OpenRouter model',
        });
      }

      if (filtered.length === 0) return OPENROUTER_FALLBACK_FREE_MODELS;

      filtered.sort((a, b) => {
        const ar = recMap.get(a.id)?.i ?? 999;
        const br = recMap.get(b.id)?.i ?? 999;
        if (ar !== br) return ar - br;
        return a.name.localeCompare(b.name);
      });

      openRouterModelsCache = { at: now, models: filtered };
      return filtered;
    } catch {
      return openRouterModelsCache?.models || OPENROUTER_FALLBACK_FREE_MODELS;
    }
  }

  function cleanDirectTranslationOutput(raw: string): string {
    let out = String(raw || '').trim();
    // Strip reasoning blocks emitted by some reasoning models
    out = out.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    // Strip accidental markdown code fences
    out = out.replace(/^```(?:\w+)?\s*/i, '').replace(/\s*```$/i, '').trim();
    // Strip common conversational prefixes
    out = out.replace(/^(translation|terjemahan|translated text|hasil terjemahan)\s*[:：]\s*/i, '').trim();
    // Strip single wrapping quotes only if both ends match
    if (
      (out.startsWith('"') && out.endsWith('"') && out.length > 2) ||
      (out.startsWith('“') && out.endsWith('”') && out.length > 2)
    ) {
      out = out.slice(1, -1).trim();
    }
    return out;
  }

  app.get('/api/openrouter/models', async (_req, res) => {
    const models = await getLiveOpenRouterFreeModels();
    res.json({
      configured: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
      models,
    });
  });

  app.post('/api/openrouter/translate', async (req, res) => {
    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        configured: false,
        error: 'OPENROUTER_API_KEY belum ditambahkan di Settings > Secrets.',
      });
      return;
    }

    const text = String(req.body?.text || '').trim();
    if (!text) {
      res.status(400).json({ error: 'Masukkan teks yang ingin diterjemahkan.' });
      return;
    }
    if (text.length > 1200) {
      res.status(400).json({ error: 'Teks maksimal 1.200 karakter per terjemahan.' });
      return;
    }

    const rawTarget = String(req.body?.targetLang || 'id').toLowerCase();
    const targetLang: 'id' | 'en' | 'ja' =
      rawTarget === 'en' ? 'en' : rawTarget === 'ja' ? 'ja' : 'id';

    const requestedModels: string[] = Array.isArray(req.body?.models)
      ? req.body.models.map((m: unknown) => String(m || '').trim()).filter(Boolean)
      : [String(req.body?.model || 'google/gemma-4-31b-it:free').trim()];

    const uniqueModels = Array.from(new Set(requestedModels)).slice(0, 3);
    if (uniqueModels.length === 0 || !uniqueModels.every(isAllowedFreeModelId)) {
      res.status(400).json({
        error: 'Hanya model gratis OpenRouter (:free atau openrouter/free) yang diizinkan.',
      });
      return;
    }

    const targetLabel =
      targetLang === 'id'
        ? 'natural, accurate Indonesian (Bahasa Indonesia)'
        : targetLang === 'en'
        ? 'natural, accurate English'
        : 'natural, accurate Japanese (日本語 with natural kanji and kana)';

    const systemPrompt =
      `You are a strict direct translation engine. Translate the user's text into ${targetLabel}. ` +
      'Output ONLY the final translated text. Do NOT converse, greet, explain, romanize, add notes, or add quotation marks.';

    const referer = String(process.env.APP_URL || '').trim();

    const runOneModel = async (modelId: string) => {
      const started = Date.now();
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'X-Title': 'NihongoFlash Direct Translator',
        };
        if (referer && /^https?:\/\//i.test(referer)) {
          headers['HTTP-Referer'] = referer;
        }

        const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: modelId,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: text },
            ],
            temperature: 0.1,
            max_tokens: 450,
          }),
          signal: AbortSignal.timeout(22000),
        });

        const latencyMs = Date.now() - started;
        if (!resp.ok) {
          let errMsg = `HTTP ${resp.status}`;
          try {
            const j = (await resp.json()) as { error?: { message?: string } | string };
            if (typeof j?.error === 'string') errMsg = j.error;
            else if (j?.error?.message) errMsg = j.error.message;
          } catch {
            // ignore
          }
          const quotaExhausted = resp.status === 429 || /rate limit|quota|429/i.test(errMsg);
          return {
            model: modelId,
            ok: false,
            latencyMs,
            quotaExhausted,
            error: errMsg.slice(0, 220),
          };
        }

        const data = (await resp.json()) as {
          model?: string;
          choices?: { message?: { content?: string | { text?: string }[] } }[];
        };
        const rawContent = data?.choices?.[0]?.message?.content;
        const contentStr = Array.isArray(rawContent)
          ? rawContent.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('')
          : String(rawContent || '');
        const translation = cleanDirectTranslationOutput(contentStr);
        if (!translation) {
          return {
            model: modelId,
            resolvedModel: data?.model || modelId,
            ok: false,
            latencyMs,
            quotaExhausted: false,
            error: 'Model mengembalikan teks kosong.',
          };
        }

        return {
          model: modelId,
          resolvedModel: data?.model || modelId,
          ok: true,
          latencyMs,
          translation,
        };
      } catch (err) {
        const latencyMs = Date.now() - started;
        const msg = err instanceof Error ? err.message : 'Request gagal';
        return {
          model: modelId,
          ok: false,
          latencyMs,
          quotaExhausted: false,
          error: /abort|timeout/i.test(msg) ? 'Timeout (model terlalu lama merespons).' : msg.slice(0, 220),
        };
      }
    };

    const results = await Promise.all(uniqueModels.map((m) => runOneModel(m)));
    res.json({
      configured: true,
      targetLang,
      results,
    });
  });

  // 10b. Smart auto-routed OpenRouter free assistant (Google-Translate-simple + Keigo/Casual lookup)
  app.post('/api/openrouter/assist', async (req, res) => {
    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        configured: false,
        error: 'OPENROUTER_API_KEY belum ditambahkan di Settings > Secrets.',
      });
      return;
    }

    const query = String(req.body?.query || '').trim();
    if (!query) {
      res.status(400).json({ error: 'Ketik kata atau kalimat dulu.' });
      return;
    }
    if (query.length > 1000) {
      res.status(400).json({ error: 'Maksimal 1.000 karakter.' });
      return;
    }

    const isRegisterOrGrammarQuery =
      /\b(keigo|sonkeigo|son\s*keigo|kenjougo|kenjōgo|teineigo|kasual|casual|sopan|formal|informal|bentuk|beda|bedanya|arti|artinya|cara baca|romaji|grammar|tata bahasa|bahasa halus|bahasa kasar|futsuu|futsuukei)\b/i.test(
        query
      );

    // Server chooses the best active free model automatically & falls back seamlessly on 429/timeout/empty
    const modelOrder = isRegisterOrGrammarQuery
      ? [
          'nvidia/nemotron-3-ultra-550b-a55b:free',
          'particle-ai/particle-1:free',
          'openrouter/free',
          'liquid/lfm-3-1.7b:free',
        ]
      : [
          'particle-ai/particle-1:free',
          'nvidia/nemotron-3-ultra-550b-a55b:free',
          'openrouter/free',
          'liquid/lfm-3-1.7b:free',
        ];

    const systemPrompt = isRegisterOrGrammarQuery
      ? 'Kamu adalah penerjemah dan kamus ekspres bahasa Jepang super ringkas untuk pelajar Indonesia. ' +
        'Jawab langsung ke inti tanpa basa-basi atau salam. ' +
        'Jika user menanyakan keigo/sonkeigo/kenjougo/kasual/sopan, tampilkan dengan format baris singkat:\n' +
        'Kasual: <jepang> (<romaji>)\n' +
        'Sopan: <jepang> (<romaji>)\n' +
        'Sonkeigo: <jepang> (<romaji>)\n' +
        'Kenjougo: <jepang> (<romaji>)\n' +
        'Hanya sertakan baris yang relevan dan beri arti Indonesia singkat di akhir bila perlu. Jangan pakai markdown tebal/bintang berlebihan.'
      : 'Kamu adalah mesin terjemahan instan seperti Google Translate untuk bahasa Jepang dan Indonesia/Inggris. ' +
        'Jika input berbahasa Jepang, langsung terjemahkan ke Bahasa Indonesia yang natural. ' +
        'Jika input berbahasa Indonesia atau Inggris, langsung terjemahkan ke Bahasa Jepang natural (tulis kanji/kana lalu romaji singkat di baris bawah jika membantu). ' +
        'Jangan menyapa, jangan basa-basi, jangan beri penjelasan panjang. Langsung keluarkan hasilnya saja.';

    const referer = String(process.env.APP_URL || '').trim();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'X-Title': 'NihongoFlash Quick Translate',
    };
    if (referer && /^https?:\/\//i.test(referer)) {
      headers['HTTP-Referer'] = referer;
    }

    for (const modelId of modelOrder) {
      try {
        const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: modelId,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: query },
            ],
            temperature: 0.15,
            max_tokens: isRegisterOrGrammarQuery ? 500 : 350,
          }),
          signal: AbortSignal.timeout(14000),
        });

        if (!resp.ok) continue;

        const data = (await resp.json()) as {
          choices?: { message?: { content?: string | { text?: string }[] } }[];
        };
        const rawContent = data?.choices?.[0]?.message?.content;
        const contentStr = Array.isArray(rawContent)
          ? rawContent.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('')
          : String(rawContent || '');
        const answer = cleanDirectTranslationOutput(contentStr);
        if (!answer) continue;

        res.json({
          ok: true,
          answer,
          kind: isRegisterOrGrammarQuery ? 'register' : 'translate',
        });
        return;
      } catch {
        // Silently try the next free model in the fallback chain
      }
    }

    res.status(502).json({
      ok: false,
      error: 'Semua model gratis sedang sibuk sebentar. Coba kirim ulang beberapa detik lagi ya.',
    });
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
