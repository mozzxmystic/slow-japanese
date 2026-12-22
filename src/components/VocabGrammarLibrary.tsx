import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Languages,
  Layers,
  PenTool,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { openSourceApi } from '../services/openSourceApi';
import type {
  JlptLevel,
  JmdictEntry,
  JukugoEntry,
  KanjiEntry,
  OpenJlptGrammarItem,
  OpenJlptVocabItem,
} from '../types/lms';
import { kanaToRomaji, speakJapanese } from '../utils/japanese';
import { SentenceRomaji } from './SentenceRomaji';

interface VocabGrammarLibraryProps {
  masteredKanji: string[];
  onToggleMastered: (kanji: string, level: JlptLevel) => void;
  onPracticeStroke: (kanji: string) => void;
  layoutMode?: 'mobile' | 'desktop';
}

type LibraryMode = 'vocab' | 'grammar';
type LevelFilter = 'ALL' | JlptLevel;

const LEVEL_FILTERS: LevelFilter[] = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];
const KANJI_CHAR_RE = /[\u4e00-\u9faf\u3400-\u4dbf]/;
const PAGE_SIZE = 40;

const QUICK_VOCAB_SUGGESTIONS = [
  { label: '徐行 (jokou)', query: '徐行' },
  { label: '電車 (train)', query: '電車' },
  { label: '食べる (eat)', query: '食べる' },
  { label: '約束 (promise)', query: '約束' },
];

const QUICK_GRAMMAR_SUGGESTIONS = [
  { label: 'ばかり', query: 'ばかり' },
  { label: 'ようとする', query: 'ようとする' },
  { label: 'ために', query: 'ために' },
  { label: 'ながら', query: 'ながら' },
];

function extractUniqueKanji(text: string): string[] {
  const seen = new Set<string>();
  for (const ch of Array.from(text || '')) {
    if (KANJI_CHAR_RE.test(ch)) {
      seen.add(ch);
    }
  }
  return Array.from(seen);
}


function formatReadableFurigana(ja: string, furigana?: string): string | null {
  if (!furigana) return null;
  const clean = furigana
    .replace(/<[^>]+>/g, '')
    .replace(/\{[^|{}]+\|([^|{}]+)\}/g, '$1')
    .trim();
  if (!clean || clean === ja.trim()) return null;
  return clean;
}

export const VocabGrammarLibrary: React.FC<VocabGrammarLibraryProps> = ({
  masteredKanji,
  onToggleMastered,
  onPracticeStroke,
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const [mode, setMode] = useState<LibraryMode>('vocab');
  const [level, setLevel] = useState<LevelFilter>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  // Vocab state
  const [vocabItems, setVocabItems] = useState<OpenJlptVocabItem[]>([]);
  const [vocabTotal, setVocabTotal] = useState(0);
  const [vocabLoading, setVocabLoading] = useState(false);
  const [vocabLoadingMore, setVocabLoadingMore] = useState(false);

  // Jukugo live lookup state (KanjiAPI.dev)
  const [jukugoItems, setJukugoItems] = useState<(JukugoEntry & { exactMatch?: boolean })[]>([]);
  const [jukugoLoading, setJukugoLoading] = useState(false);

  // Jisho / JMdict everyday Japanese lookup state
  const [jmdictItems, setJmdictItems] = useState<JmdictEntry[]>([]);
  const [jmdictLoading, setJmdictLoading] = useState(false);

  // Grammar state
  const [grammarItems, setGrammarItems] = useState<OpenJlptGrammarItem[]>([]);
  const [grammarTotal, setGrammarTotal] = useState(0);
  const [grammarLoading, setGrammarLoading] = useState(false);
  const [grammarLoadingMore, setGrammarLoadingMore] = useState(false);

  const [error, setError] = useState('');
  const [expandedExamples, setExpandedExamples] = useState<Record<string, boolean>>({});

  // Kanji Quick Inspector Modal
  const [inspectChar, setInspectChar] = useState<string | null>(null);
  const [inspectDetail, setInspectDetail] = useState<KanjiEntry | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 260);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Fetch Vocab + Jukugo when in vocab mode
  useEffect(() => {
    if (mode !== 'vocab') return;
    let active = true;
    setError('');
    setVocabLoading(true);

    const hasKanji = KANJI_CHAR_RE.test(debouncedQuery);
    setJukugoLoading(hasKanji);

    openSourceApi
      .getVocab(level, debouncedQuery, PAGE_SIZE, 0)
      .then((res) => {
        if (!active) return;
        setVocabItems(res.items);
        setVocabTotal(res.total);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load OpenJLPT vocabulary');
      })
      .finally(() => {
        if (active) setVocabLoading(false);
      });

    if (hasKanji) {
      openSourceApi
        .getJukugo(debouncedQuery)
        .then((res) => {
          if (!active) return;
          setJukugoItems(res.items);
        })
        .catch(() => {
          if (!active) return;
          setJukugoItems([]);
        })
        .finally(() => {
          if (active) setJukugoLoading(false);
        });
    } else {
      setJukugoItems([]);
      setJukugoLoading(false);
    }

    if (debouncedQuery.length >= 2) {
      setJmdictLoading(true);
      openSourceApi
        .searchJmdict(debouncedQuery)
        .then((res) => {
          if (!active) return;
          setJmdictItems(res.items);
        })
        .catch(() => {
          if (!active) return;
          setJmdictItems([]);
        })
        .finally(() => {
          if (active) setJmdictLoading(false);
        });
    } else {
      setJmdictItems([]);
      setJmdictLoading(false);
    }

    return () => {
      active = false;
    };
  }, [mode, level, debouncedQuery]);

  // Fetch Grammar when in grammar mode
  useEffect(() => {
    if (mode !== 'grammar') return;
    let active = true;
    setError('');
    setGrammarLoading(true);

    openSourceApi
      .getGrammar(level, debouncedQuery, PAGE_SIZE, 0)
      .then((res) => {
        if (!active) return;
        setGrammarItems(res.items);
        setGrammarTotal(res.total);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load OpenJLPT grammar');
      })
      .finally(() => {
        if (active) setGrammarLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mode, level, debouncedQuery]);

  const handleLoadMoreVocab = async () => {
    if (vocabLoadingMore || vocabItems.length >= vocabTotal) return;
    setVocabLoadingMore(true);
    try {
      const res = await openSourceApi.getVocab(level, debouncedQuery, PAGE_SIZE, vocabItems.length);
      setVocabItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const next = res.items.filter((item) => !seen.has(item.id));
        return [...prev, ...next];
      });
      setVocabTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load more words');
    } finally {
      setVocabLoadingMore(false);
    }
  };

  const handleLoadMoreGrammar = async () => {
    if (grammarLoadingMore || grammarItems.length >= grammarTotal) return;
    setGrammarLoadingMore(true);
    try {
      const res = await openSourceApi.getGrammar(level, debouncedQuery, PAGE_SIZE, grammarItems.length);
      setGrammarItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const next = res.items.filter((item) => !seen.has(item.id));
        return [...prev, ...next];
      });
      setGrammarTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load more grammar points');
    } finally {
      setGrammarLoadingMore(false);
    }
  };

  const openKanjiInspector = async (ch: string, levelHint?: JlptLevel) => {
    setInspectChar(ch);
    setInspectDetail(null);
    setInspectLoading(true);
    speakJapanese(ch);
    try {
      const detail = await openSourceApi.getKanjiDetail(ch, levelHint);
      setInspectDetail(detail);
    } catch {
      setInspectDetail({
        kanji: ch,
        level: levelHint || 'N5',
        strokes: 0,
        meanings: ['Details unavailable'],
        kunReadings: [],
        onReadings: [],
        words: [],
        source: 'kanjiapi',
      });
    } finally {
      setInspectLoading(false);
    }
  };

  const toggleExpanded = (key: string) => {
    setExpandedExamples((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const suggestions = useMemo(
    () => (mode === 'vocab' ? QUICK_VOCAB_SUGGESTIONS : QUICK_GRAMMAR_SUGGESTIONS),
    [mode]
  );

  const uniqueJmdictItems = useMemo(() => {
    if (!jmdictItems.length) return [];
    const seen = new Set(vocabItems.map((v) => `${v.word}::${v.reading}`));
    const seenWords = new Set(vocabItems.map((v) => v.word));
    return jmdictItems.filter(
      (item) => !seen.has(`${item.word}::${item.reading}`) && !seenWords.has(item.word)
    );
  }, [jmdictItems, vocabItems]);

  const activeTotal = mode === 'vocab' ? vocabTotal : grammarTotal;
  const activeCount = mode === 'vocab' ? vocabItems.length : grammarItems.length;

  return (
    <div className="space-y-4">
      {/* Header & Controls Card */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-zinc-200 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase tracking-wide">
              <BookOpen className="w-3 h-3" />
              <span>OpenJLPT + KanjiAPI.dev</span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 mt-1">
              Japanese Word, Jukugo & Grammar Library
            </h2>
            <p className="text-[11px] sm:text-xs text-zinc-500">
              Browse 7,811 N5–N1 words, live Jukugo compounds (e.g. 徐行), and 526 grammar points with real examples.
            </p>
          </div>

          <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl tabular-nums shrink-0">
            {activeCount.toLocaleString()} / {activeTotal.toLocaleString()}
          </span>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-100 rounded-2xl">
          <button
            type="button"
            onClick={() => setMode('vocab')}
            className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
              mode === 'vocab'
                ? 'bg-[#FFD21E] text-zinc-950 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            <Languages className="w-3.5 h-3.5" />
            <span>Words & Jukugo</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('grammar')}
            className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
              mode === 'grammar'
                ? 'bg-[#FFD21E] text-zinc-950 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Grammar Patterns</span>
          </button>
        </div>

        {/* JLPT Level Filter */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {LEVEL_FILTERS.map((lv) => (
            <button
              key={lv}
              type="button"
              onClick={() => setLevel(lv)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition-colors ${
                level === lv
                  ? 'bg-zinc-950 text-white'
                  : 'bg-zinc-100 text-zinc-600 hover:text-zinc-950'
              }`}
            >
              {lv === 'ALL' ? 'All N5–N1' : `JLPT ${lv}`}
            </button>
          ))}
        </div>

        {/* Search Box */}
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={
              mode === 'vocab'
                ? 'Search kanji (徐行), kana (じょこう), romaji (jokou), or English...'
                : 'Search grammar pattern (ばかり), romaji, or English meaning...'
            }
            className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs sm:text-sm font-medium outline-none focus:border-zinc-950 focus:bg-white transition-colors"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-zinc-200/80 hover:bg-zinc-300 text-zinc-700 flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Quick Search Chips */}
        {!searchInput && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-zinc-400">Try:</span>
            {suggestions.map((s) => (
              <button
                key={s.query}
                type="button"
                onClick={() => setSearchInput(s.query)}
                className="px-2.5 py-1 rounded-full bg-[#FAF9F5] hover:bg-[#FFD21E]/40 border border-zinc-200 text-[11px] font-semibold text-zinc-700 transition-colors"
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* VOCABULARY + JUKUGO RESULTS */}
      {mode === 'vocab' && (
        <div className="space-y-4">
          {/* Live KanjiAPI.dev Jukugo Section (shown when searching kanji/compounds) */}
          {(jukugoLoading || jukugoItems.length > 0) && (
            <div className="rounded-3xl bg-gradient-to-br from-amber-50 to-white border-2 border-[#FFD21E] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-zinc-950">
                      KanjiAPI.dev Live Jukugo Compounds
                    </h3>
                    <p className="text-[11px] text-zinc-500">
                      Full dictionary compound matches beyond core JLPT lists
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-amber-800 shrink-0">
                  {jukugoLoading ? 'Searching...' : `${jukugoItems.length} found`}
                </span>
              </div>

              {jukugoLoading && !jukugoItems.length ? (
                <div className="py-4 text-center text-xs text-zinc-500">
                  Looking up Jukugo compounds for「{debouncedQuery}」...
                </div>
              ) : (
                <div className={`grid ${isMobile ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
                  {jukugoItems.slice(0, 12).map((j, idx) => {
                    const kanjis = extractUniqueKanji(j.word);
                    return (
                      <div
                        key={`${j.word}-${j.reading}-${idx}`}
                        className={`rounded-2xl p-3 border bg-white flex flex-col justify-between gap-2 ${
                          j.exactMatch ? 'border-amber-400 ring-1 ring-amber-300' : 'border-zinc-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-1.5">
                              <span className="jp-font text-base font-extrabold text-zinc-950">
                                {j.word}
                              </span>
                              <span className="jp-font text-xs font-bold text-amber-700">
                                {j.reading}
                              </span>
                              <span className="text-[11px] font-semibold text-zinc-500">
                                [{j.romaji}]
                              </span>
                            </div>
                            <div className="text-xs text-zinc-700 mt-0.5 leading-snug">
                              {j.meaning}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => speakJapanese(j.reading || j.word)}
                            title="Hear pronunciation"
                            className="w-8 h-8 rounded-xl bg-[#FFD21E] text-zinc-950 flex items-center justify-center shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-zinc-100">
                          <div className="flex flex-wrap items-center gap-1">
                            {kanjis.map((ch) => {
                              const learned = masteredKanji.includes(ch);
                              return (
                                <button
                                  key={ch}
                                  type="button"
                                  onClick={() => void openKanjiInspector(ch)}
                                  className="px-2 py-0.5 rounded-lg bg-[#FAF9F5] hover:bg-[#FFD21E]/50 border border-zinc-200 text-[11px] font-bold text-zinc-900 flex items-center gap-1"
                                >
                                  <span className="jp-font">{ch}</span>
                                  {learned && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          {j.isCommon && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                              Common
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* OpenJLPT Vocab List */}
          {vocabLoading ? (
            <div className="bg-white rounded-3xl p-10 border border-zinc-200 text-center text-xs font-semibold text-zinc-400">
              Loading OpenJLPT vocabulary...
            </div>
          ) : vocabItems.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 border border-zinc-200 text-center text-xs text-zinc-500">
              {jukugoItems.length > 0
                ? `No exact OpenJLPT vocabulary match for "${debouncedQuery}", see the KanjiAPI.dev Jukugo matches above.`
                : uniqueJmdictItems.length > 0
                ? `No exact OpenJLPT vocabulary match for "${debouncedQuery}" in ${level === 'ALL' ? 'N5–N1' : level} — see Jisho / JMdict everyday matches below.`
                : `No vocabulary matched "${debouncedQuery}" in ${level === 'ALL' ? 'N5–N1' : level}.`}
            </div>
          ) : (
            <div className="space-y-2.5">
              {vocabItems.map((item) => {
                const kanjis = extractUniqueKanji(item.word);
                const examples = item.examples || [];
                const isExpanded = !!expandedExamples[item.id];
                const visibleExamples = isExpanded ? examples : examples.slice(0, 1);

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-3xl p-4 border border-zinc-200 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="jp-font text-lg sm:text-xl font-extrabold text-zinc-950">
                            {item.word}
                          </span>
                          {item.reading && item.reading !== item.word && (
                            <span className="jp-font text-xs sm:text-sm font-bold text-amber-700">
                              {item.reading}
                            </span>
                          )}
                          {item.romaji && (
                            <span className="text-xs font-semibold text-zinc-500">
                              [{item.romaji}]
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-zinc-950 text-white text-[10px] font-extrabold">
                            {item.level}
                          </span>
                          {item.pos?.slice(0, 2).map((p) => (
                            <span
                              key={p}
                              className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 text-[10px] font-semibold"
                            >
                              {p}
                            </span>
                          ))}
                        </div>

                        <div className="text-xs sm:text-sm font-semibold text-zinc-800 leading-snug">
                          {item.meanings.join('; ')}
                        </div>

                        {item.other_forms && item.other_forms.length > 0 && (
                          <div className="text-[11px] text-zinc-500">
                            Also written:{' '}
                            <span className="jp-font font-semibold text-zinc-700">
                              {item.other_forms.join(' · ')}
                            </span>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => speakJapanese(item.reading || item.word)}
                        title="Hear pronunciation"
                        className="w-9 h-9 rounded-full bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 flex items-center justify-center shrink-0 transition-colors"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Clickable Kanji Breakdown Pills */}
                    {kanjis.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-extrabold uppercase text-zinc-400">
                          Inspect Kanji:
                        </span>
                        {kanjis.map((ch) => {
                          const learned = masteredKanji.includes(ch);
                          return (
                            <button
                              key={ch}
                              type="button"
                              onClick={() => void openKanjiInspector(ch, item.level)}
                              className="px-2.5 py-1 rounded-xl bg-[#FAF9F5] hover:bg-[#FFD21E]/50 border border-zinc-200 hover:border-zinc-950 text-xs font-extrabold text-zinc-900 flex items-center gap-1.5 transition-colors"
                            >
                              <span className="jp-font">{ch}</span>
                              {learned && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Example Sentences */}
                    {visibleExamples.length > 0 && (
                      <div className="space-y-1.5 pt-1 border-t border-zinc-100">
                        {visibleExamples.map((ex, idx) => {
                          const helper = formatReadableFurigana(ex.ja, ex.furigana);
                          return (
                            <div
                              key={idx}
                              className="rounded-2xl bg-[#FAF9F5] px-3 py-2 border border-zinc-200/70 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="jp-font text-xs sm:text-sm font-bold text-zinc-950">
                                  {ex.ja}
                                </div>
                                {helper && (
                                  <div className="jp-font text-[11px] text-zinc-500 mt-0.5">
                                    {helper}
                                  </div>
                                )}
                                <SentenceRomaji text={ex.furigana || ex.ja} className="mt-0.5" />
                                <div className="text-[11px] text-zinc-600 mt-0.5">{ex.en}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => speakJapanese(ex.ja)}
                                title="Hear sentence"
                                className="w-8 h-8 rounded-xl bg-white border border-zinc-200 hover:bg-[#FFD21E] flex items-center justify-center shrink-0"
                              >
                                <Volume2 className="w-3.5 h-3.5 text-zinc-800" />
                              </button>
                            </div>
                          );
                        })}

                        {examples.length > 1 && (
                          <button
                            type="button"
                            onClick={() => toggleExpanded(item.id)}
                            className="text-[11px] font-bold text-amber-700 hover:text-amber-900 flex items-center gap-1 pt-0.5"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" />
                                <span>Show fewer examples</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" />
                                <span>Show {examples.length - 1} more examples</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {vocabItems.length < vocabTotal && (
                <button
                  type="button"
                  onClick={() => void handleLoadMoreVocab()}
                  disabled={vocabLoadingMore}
                  className="w-full py-3 rounded-2xl bg-white border border-zinc-200 hover:border-zinc-950 text-xs font-extrabold text-zinc-900 transition-colors disabled:opacity-50"
                >
                  {vocabLoadingMore
                    ? 'Loading more words...'
                    : `Load More Words (${(vocabTotal - vocabItems.length).toLocaleString()} remaining)`}
                </button>
              )}
            </div>
          )}

          {/* Jisho / JMdict Everyday & Non-JLPT Results */}
          {debouncedQuery.length >= 2 && (jmdictLoading || uniqueJmdictItems.length > 0) && (
            <div className="bg-white rounded-3xl p-4 sm:p-5 border border-zinc-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-zinc-950">
                    Everyday Japanese &amp; Phrases (Jisho / JMdict)
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Includes common native expressions and words outside the OpenJLPT deck
                  </p>
                </div>
                {jmdictLoading ? (
                  <span className="text-[11px] font-semibold text-zinc-400">Searching JMdict...</span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-700 text-[10px] font-extrabold tabular-nums">
                    {uniqueJmdictItems.length} more
                  </span>
                )}
              </div>

              {uniqueJmdictItems.length > 0 && (
                <div className="space-y-2.5">
                  {uniqueJmdictItems.map((item) => {
                    const kanjis = extractUniqueKanji(item.word);
                    const jlptLevel =
                      item.jlpt && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(item.jlpt)
                        ? (item.jlpt as JlptLevel)
                        : undefined;
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-[#FAF9F5] p-3.5 border border-zinc-200 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="jp-font text-base sm:text-lg font-extrabold text-zinc-950">
                                {item.word}
                              </span>
                              {item.reading && item.reading !== item.word && (
                                <span className="jp-font text-xs font-bold text-amber-700">
                                  {item.reading}
                                </span>
                              )}
                              {item.romaji && (
                                <span className="text-[11px] font-semibold text-zinc-500">
                                  [{item.romaji}]
                                </span>
                              )}
                              {jlptLevel && (
                                <span className="px-2 py-0.5 rounded-full bg-zinc-950 text-white text-[10px] font-extrabold">
                                  {jlptLevel}
                                </span>
                              )}
                              {item.isCommon && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                  Common
                                </span>
                              )}
                              {item.pos.slice(0, 2).map((p) => (
                                <span
                                  key={p}
                                  className="px-2 py-0.5 rounded-full bg-white border border-zinc-200 text-zinc-600 text-[10px] font-semibold"
                                >
                                  {p}
                                </span>
                              ))}
                            </div>

                            <div className="text-xs sm:text-sm font-semibold text-zinc-800 leading-snug">
                              {item.meanings.join('; ')}
                            </div>

                            {item.otherForms && item.otherForms.length > 0 && (
                              <div className="text-[11px] text-zinc-500">
                                Also written:{' '}
                                <span className="jp-font font-semibold text-zinc-700">
                                  {item.otherForms.join(' · ')}
                                </span>
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => speakJapanese(item.reading || item.word)}
                            title="Hear pronunciation"
                            className="w-8 h-8 rounded-full bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 flex items-center justify-center shrink-0 transition-colors"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {kanjis.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-zinc-200/70">
                            <span className="text-[10px] font-extrabold uppercase text-zinc-400">
                              Inspect Kanji:
                            </span>
                            {kanjis.map((ch) => {
                              const learned = masteredKanji.includes(ch);
                              return (
                                <button
                                  key={ch}
                                  type="button"
                                  onClick={() => void openKanjiInspector(ch, jlptLevel)}
                                  className="px-2 py-0.5 rounded-lg bg-white hover:bg-[#FFD21E]/50 border border-zinc-200 text-[11px] font-bold text-zinc-900 flex items-center gap-1"
                                >
                                  <span className="jp-font">{ch}</span>
                                  {learned && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* GRAMMAR PATTERNS RESULTS */}
      {mode === 'grammar' && (
        <div className="space-y-2.5">
          {grammarLoading ? (
            <div className="bg-white rounded-3xl p-10 border border-zinc-200 text-center text-xs font-semibold text-zinc-400">
              Loading OpenJLPT grammar points...
            </div>
          ) : grammarItems.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 border border-zinc-200 text-center text-xs text-zinc-500">
              No grammar points matched "{debouncedQuery}" in {level === 'ALL' ? 'N5–N1' : level}.
            </div>
          ) : (
            <>
              {grammarItems.map((g) => {
                const romaji = g.romaji || kanaToRomaji(g.pattern);
                const examples = g.examples || [];
                const isExpanded = !!expandedExamples[g.id];
                const visibleExamples = isExpanded ? examples : examples.slice(0, 2);
                const kanjis = extractUniqueKanji(g.pattern);

                return (
                  <div
                    key={g.id}
                    className="bg-white rounded-3xl p-4 border border-zinc-200 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="jp-font text-base sm:text-lg font-extrabold text-zinc-950">
                            {g.pattern}
                          </span>
                          {romaji && (
                            <span className="text-xs font-semibold text-amber-700">
                              ({romaji})
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-zinc-950 text-white text-[10px] font-extrabold">
                            {g.level}
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-zinc-800">
                          {g.meaning}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => speakJapanese(examples[0]?.ja || g.pattern)}
                        title="Hear grammar example"
                        className="w-9 h-9 rounded-full bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 flex items-center justify-center shrink-0"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    {g.formation && (
                      <div className="rounded-xl bg-amber-50/80 border border-amber-200/70 px-3 py-2 text-xs text-zinc-800">
                        <span className="font-extrabold text-amber-900">Formation: </span>
                        <span className="jp-font">{g.formation}</span>
                      </div>
                    )}

                    {g.notes && (
                      <p className="text-[11px] sm:text-xs text-zinc-600 leading-relaxed">
                        {g.notes}
                      </p>
                    )}

                    {kanjis.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-extrabold uppercase text-zinc-400">
                          Kanji:
                        </span>
                        {kanjis.map((ch) => (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => void openKanjiInspector(ch, g.level)}
                            className="px-2 py-0.5 rounded-lg bg-[#FAF9F5] hover:bg-[#FFD21E]/50 border border-zinc-200 text-xs font-bold text-zinc-900 jp-font"
                          >
                            {ch}
                          </button>
                        ))}
                      </div>
                    )}

                    {visibleExamples.length > 0 && (
                      <div className="space-y-1.5 pt-1 border-t border-zinc-100">
                        {visibleExamples.map((ex, idx) => {
                          const helper = formatReadableFurigana(ex.ja, ex.furigana);
                          return (
                            <div
                              key={idx}
                              className="rounded-2xl bg-[#FAF9F5] px-3 py-2 border border-zinc-200/70 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="jp-font text-xs sm:text-sm font-bold text-zinc-950">
                                  {ex.ja}
                                </div>
                                {helper && (
                                  <div className="jp-font text-[11px] text-zinc-500 mt-0.5">
                                    {helper}
                                  </div>
                                )}
                                <SentenceRomaji text={ex.furigana || ex.ja} className="mt-0.5" />
                                <div className="text-[11px] text-zinc-600 mt-0.5">{ex.en}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => speakJapanese(ex.ja)}
                                title="Hear sentence"
                                className="w-8 h-8 rounded-xl bg-white border border-zinc-200 hover:bg-[#FFD21E] flex items-center justify-center shrink-0"
                              >
                                <Volume2 className="w-3.5 h-3.5 text-zinc-800" />
                              </button>
                            </div>
                          );
                        })}

                        {examples.length > 2 && (
                          <button
                            type="button"
                            onClick={() => toggleExpanded(g.id)}
                            className="text-[11px] font-bold text-amber-700 hover:text-amber-900 flex items-center gap-1 pt-0.5"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" />
                                <span>Show fewer examples</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" />
                                <span>Show {examples.length - 2} more examples</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {grammarItems.length < grammarTotal && (
                <button
                  type="button"
                  onClick={() => void handleLoadMoreGrammar()}
                  disabled={grammarLoadingMore}
                  className="w-full py-3 rounded-2xl bg-white border border-zinc-200 hover:border-zinc-950 text-xs font-extrabold text-zinc-900 transition-colors disabled:opacity-50"
                >
                  {grammarLoadingMore
                    ? 'Loading more grammar...'
                    : `Load More Grammar (${(grammarTotal - grammarItems.length).toLocaleString()} remaining)`}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Kanji & Jukugo Quick Inspector Modal */}
      {inspectChar && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-zinc-950/40 backdrop-blur-[2px]"
          onClick={() => setInspectChar(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl border-2 border-[#FFD21E] p-4 sm:p-5 shadow-2xl max-h-[82vh] overflow-y-auto space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-14 h-14 rounded-2xl bg-[#FFF7D6] border border-amber-300 flex items-center justify-center jp-font text-3xl font-extrabold text-zinc-950 shrink-0">
                  {inspectChar}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-zinc-400">
                    {inspectLoading
                      ? 'Loading KanjiAPI.dev...'
                      : `JLPT ${inspectDetail?.level || 'N5'} · ${inspectDetail?.strokes || 0} strokes`}
                  </div>
                  <div className="text-sm sm:text-base font-extrabold text-zinc-950 leading-snug">
                    {inspectDetail?.meanings.slice(0, 4).join(', ') || 'Inspecting character...'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    speakJapanese(
                      inspectDetail?.kunReadings[0]?.kana.replace(/[.-]/g, '') ||
                        inspectDetail?.onReadings[0]?.kana ||
                        inspectChar
                    )
                  }
                  className="w-9 h-9 rounded-full bg-[#FFD21E] text-zinc-950 flex items-center justify-center"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setInspectChar(null)}
                  className="w-9 h-9 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-600 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {inspectDetail && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-2xl bg-[#FAF9F5] p-3 border border-zinc-200/80">
                    <div className="text-[10px] font-extrabold text-zinc-500 uppercase">
                      Kun'yomi
                    </div>
                    <div className="mt-1 space-y-0.5 text-xs">
                      {inspectDetail.kunReadings.length ? (
                        inspectDetail.kunReadings.slice(0, 4).map((r, idx) => (
                          <div key={idx} className="font-bold text-zinc-900">
                            <span className="jp-font">{r.kana}</span>{' '}
                            <span className="text-amber-700 font-semibold">({r.romaji})</span>
                          </div>
                        ))
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#FAF9F5] p-3 border border-zinc-200/80">
                    <div className="text-[10px] font-extrabold text-zinc-500 uppercase">
                      On'yomi
                    </div>
                    <div className="mt-1 space-y-0.5 text-xs">
                      {inspectDetail.onReadings.length ? (
                        inspectDetail.onReadings.slice(0, 4).map((r, idx) => (
                          <div key={idx} className="font-bold text-zinc-900">
                            <span className="jp-font">{r.kana}</span>{' '}
                            <span className="text-amber-700 font-semibold">({r.romaji})</span>
                          </div>
                        ))
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </div>
                  </div>
                </div>

                {inspectDetail.jukugo && inspectDetail.jukugo.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-zinc-500">
                      Related Jukugo Compounds
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {inspectDetail.jukugo.slice(0, 4).map((j, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => speakJapanese(j.reading || j.word)}
                          className="text-left rounded-xl bg-[#FAF9F5] hover:bg-amber-50 border border-zinc-200 px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="jp-font text-xs font-bold text-zinc-950 truncate">
                              {j.word}{' '}
                              <span className="font-sans text-[11px] text-amber-700">
                                {j.reading} [{j.romaji}]
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-500 truncate">{j.meaning}</div>
                          </div>
                          <Volume2 className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const ch = inspectDetail.kanji;
                      setInspectChar(null);
                      onPracticeStroke(ch);
                    }}
                    className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    <span>Practice Stroke Order</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleMastered(inspectDetail.kanji, inspectDetail.level)}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                      masteredKanji.includes(inspectDetail.kanji)
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#FFD21E] text-zinc-950'
                    }`}
                  >
                    {masteredKanji.includes(inspectDetail.kanji) && <Check className="w-3.5 h-3.5" />}
                    <span>
                      {masteredKanji.includes(inspectDetail.kanji) ? 'Learned' : 'Mark Learned'}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
