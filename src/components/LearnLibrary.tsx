import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  PenTool,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  HIRAGANA_DAKUTEN_ROWS,
  HIRAGANA_SEION_ROWS,
  HIRAGANA_VARIATION_RULES,
  HIRAGANA_YOON_ROWS,
  KATAKANA_DAKUTEN_ROWS,
  KATAKANA_EXTENDED_LOANWORDS,
  KATAKANA_SEION_ROWS,
  KATAKANA_VARIATION_RULES,
  KATAKANA_YOON_ROWS,
  type KanaCell,
  type KanaRow,
  type KanaVariationRule,
} from '../data/kanaLibrary';
import { openSourceApi } from '../services/openSourceApi';
import type { JlptLevel, KanjiEntry } from '../types/lms';
import { speakJapanese } from '../utils/japanese';
import { LetterTracing } from './LetterTracing';

export type LearnSubTab = 'hiragana' | 'katakana' | 'kanji' | 'tracing';

interface LearnLibraryProps {
  masteredKanji: string[];
  onToggleMastered: (kanji: string, level: JlptLevel) => void;
  onLogStudyMinutes: (mins: number) => void;
  initialSubTab?: LearnSubTab;
  layoutMode?: 'mobile' | 'desktop';
}

const JLPT_LEVELS: JlptLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

export const LearnLibrary: React.FC<LearnLibraryProps> = ({
  masteredKanji,
  onToggleMastered,
  onLogStudyMinutes,
  initialSubTab = 'hiragana',
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const [subTab, setSubTab] = useState<LearnSubTab>(initialSubTab);

  // Selected Kana inspector
  const [selectedKana, setSelectedKana] = useState<KanaCell>({
    kana: 'あ',
    romaji: 'a',
    example: { jp: 'あさ', romaji: 'asa', meaning: 'morning' },
  });
  const [kanaGroup, setKanaGroup] = useState<'seion' | 'dakuten' | 'yoon'>('seion');

  // Kanji Library state (OpenJLPT + KanjiAPI.dev)
  const [kanjiLevel, setKanjiLevel] = useState<JlptLevel>('N5');
  const [kanjiSearch, setKanjiSearch] = useState('');
  const [kanjiList, setKanjiList] = useState<KanjiEntry[]>([]);
  const [kanjiLoading, setKanjiLoading] = useState(false);
  const [kanjiError, setKanjiError] = useState('');
  const [selectedKanji, setSelectedKanji] = useState<KanjiEntry | null>(null);
  const [kanjiDetailLoading, setKanjiDetailLoading] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState<{
    left: number;
    width: number;
    placement: 'above' | 'below';
    top?: number;
    bottom?: number;
    maxHeight: number;
    arrowLeft: number;
  } | null>(null);
  const kanjiAnchorRef = useRef<HTMLButtonElement | null>(null);
  const kanjiPopoverRef = useRef<HTMLDivElement | null>(null);

  // Tracing char target
  const [traceChar, setTraceChar] = useState<string>('あ');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (subTab === 'hiragana') {
      setSelectedKana({
        kana: 'あ',
        romaji: 'a',
        example: { jp: 'あさ', romaji: 'asa', meaning: 'morning' },
      });
      setKanaGroup('seion');
    } else if (subTab === 'katakana') {
      setSelectedKana({
        kana: 'ア',
        romaji: 'a',
        example: { jp: 'アイス', romaji: 'aisu', meaning: 'ice cream' },
      });
      setKanaGroup('seion');
    }
  }, [subTab]);

  // Load OpenJLPT Kanji Library when viewing Kanji tab or changing JLPT level
  useEffect(() => {
    if (subTab !== 'kanji') return;
    let active = true;
    setKanjiLoading(true);
    setKanjiError('');
    openSourceApi
      .getKanjiList(kanjiLevel, 1300)
      .then((res) => {
        if (!active) return;
        setKanjiList(res.items);
        setSelectedKanji((prev) =>
          prev && res.items.some((k) => k.kanji === prev.kanji) ? prev : null
        );
      })
      .catch((err) => {
        if (!active) return;
        setKanjiError(err instanceof Error ? err.message : 'Failed to load Kanji library');
      })
      .finally(() => {
        if (active) setKanjiLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subTab, kanjiLevel]);

  const computePopoverCoords = (btn: HTMLElement) => {
    const rect = btn.getBoundingClientRect();
    const width = Math.min(400, window.innerWidth - 24);
    const tileCenterX = rect.left + rect.width / 2;
    const left = Math.max(12, Math.min(tileCenterX - width / 2, window.innerWidth - width - 12));
    const arrowLeft = Math.max(22, Math.min(tileCenterX - left, width - 22));
    const spaceBelow = window.innerHeight - rect.bottom - 14;
    const spaceAbove = rect.top - 14;
    const preferBelow = spaceBelow >= 360 || spaceBelow >= spaceAbove;
    if (preferBelow) {
      return {
        left,
        width,
        placement: 'below' as const,
        top: rect.bottom + 10,
        maxHeight: Math.min(460, Math.max(220, spaceBelow)),
        arrowLeft,
      };
    }
    return {
      left,
      width,
      placement: 'above' as const,
      bottom: window.innerHeight - rect.top + 10,
      maxHeight: Math.min(460, Math.max(220, spaceAbove)),
      arrowLeft,
    };
  };

  useEffect(() => {
    if (!selectedKanji || isMobile) return;

    const handlePositionUpdate = () => {
      if (!kanjiAnchorRef.current || !document.body.contains(kanjiAnchorRef.current)) {
        setSelectedKanji(null);
        return;
      }
      const rect = kanjiAnchorRef.current.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        setSelectedKanji(null);
        return;
      }
      setPopoverCoords(computePopoverCoords(kanjiAnchorRef.current));
    };

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (kanjiPopoverRef.current?.contains(target)) return;
      if (target.closest('[data-kanji-tile="true"]')) return;
      setSelectedKanji(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedKanji(null);
    };

    window.addEventListener('scroll', handlePositionUpdate, true);
    window.addEventListener('resize', handlePositionUpdate);
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('scroll', handlePositionUpdate, true);
      window.removeEventListener('resize', handlePositionUpdate);
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedKanji, isMobile]);

  // Enrich selected Kanji live with KanjiAPI.dev readings + Jukugo
  const handleSelectKanji = async (entry: KanjiEntry, anchorEl: HTMLButtonElement) => {
    if (selectedKanji?.kanji === entry.kanji) {
      setSelectedKanji(null);
      return;
    }
    kanjiAnchorRef.current = anchorEl;
    if (!isMobile) {
      setPopoverCoords(computePopoverCoords(anchorEl));
    }
    setSelectedKanji(entry);
    speakJapanese(entry.kunReadings[0]?.kana.replace(/[.-]/g, '') || entry.onReadings[0]?.kana || entry.kanji);
    setKanjiDetailLoading(true);
    try {
      const enriched = await openSourceApi.getKanjiDetail(entry.kanji, entry.level);
      setSelectedKanji((prev) => (prev?.kanji === entry.kanji ? enriched : prev));
    } catch {
      // Keep base OpenJLPT entry if KanjiAPI fails transiently
    } finally {
      setKanjiDetailLoading(false);
    }
  };

  const filteredKanji = useMemo(() => {
    const q = kanjiSearch.trim().toLowerCase();
    if (!q) return kanjiList;
    return kanjiList.filter(
      (k) =>
        k.kanji.includes(q) ||
        k.meanings.some((m) => m.toLowerCase().includes(q)) ||
        k.kunReadings.some((r) => r.romaji.toLowerCase().includes(q) || r.kana.includes(q)) ||
        k.onReadings.some((r) => r.romaji.toLowerCase().includes(q) || r.kana.includes(q))
    );
  }, [kanjiList, kanjiSearch]);

  const jumpToTracing = (ch: string) => {
    const first = Array.from(ch)[0] || ch;
    setTraceChar(first);
    setSubTab('tracing');
  };

  const handleSelectKanaTile = (cell: KanaCell) => {
    setSelectedKana(cell);
    speakJapanese(cell.kana);
  };

  const renderKanaMatrix = (rows: KanaRow[], colsCount: 5 | 3) => (
    <div className="space-y-2">
      {colsCount === 5 && (
        <div className="grid grid-cols-6 gap-1.5 text-center text-[10px] font-extrabold text-zinc-400 px-1">
          <div>row</div>
          <div>a</div>
          <div>i</div>
          <div>u</div>
          <div>e</div>
          <div>o</div>
        </div>
      )}
      {colsCount === 3 && (
        <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] font-extrabold text-zinc-400 px-1">
          <div>row</div>
          <div>ya</div>
          <div>yu</div>
          <div>yo</div>
        </div>
      )}

      <div className="space-y-1.5">
        {rows.map((row) => (
          <div
            key={row.rowLabel}
            className={`grid ${colsCount === 5 ? 'grid-cols-6' : 'grid-cols-4'} gap-1.5 items-center`}
          >
            <div className="text-center text-[11px] font-bold text-zinc-500 font-mono">
              {row.rowLabel}
            </div>
            {row.cells.map((cell, ci) =>
              cell ? (
                <button
                  key={`${row.rowLabel}-${ci}`}
                  type="button"
                  onClick={() => handleSelectKanaTile(cell)}
                  className={`rounded-xl py-2 px-1 border text-center transition-all active:scale-95 ${
                    selectedKana.kana === cell.kana
                      ? 'bg-[#FFD21E] border-zinc-950 shadow-xs'
                      : cell.special
                      ? 'bg-amber-50 border-amber-300 hover:border-zinc-900'
                      : 'bg-white border-zinc-200 hover:border-zinc-900'
                  }`}
                >
                  <div className="jp-font text-base sm:text-lg font-extrabold text-zinc-950 leading-tight">
                    {cell.kana}
                  </div>
                  <div className="text-[10px] font-bold text-zinc-600 leading-tight mt-0.5">
                    {cell.romaji}
                  </div>
                </button>
              ) : (
                <div
                  key={`${row.rowLabel}-empty-${ci}`}
                  className="h-12 rounded-xl bg-zinc-100/50 border border-dashed border-zinc-200/70"
                />
              )
            )}
          </div>
        ))}
      </div>
    </div>
  );

  const renderVariationRules = (rules: KanaVariationRule[]) => (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-amber-600" />
        <h3 className="text-sm font-extrabold text-zinc-900">
          How to Read & Pronunciation Variations
        </h3>
      </div>
      <div className="space-y-2.5">
        {rules.map((rule) => (
          <div
            key={rule.id}
            className="bg-white rounded-2xl p-4 border border-zinc-200 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-xs sm:text-sm text-zinc-900">{rule.title}</div>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold shrink-0">
                {rule.badge}
              </span>
            </div>
            <p className="text-xs text-zinc-600 leading-relaxed">{rule.summary}</p>
            <div className="space-y-1.5">
              {rule.examples.map((ex, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-2 bg-[#FAF9F5] rounded-xl px-3 py-2 border border-zinc-200/70"
                >
                  <div className="min-w-0">
                    <div className="jp-font text-xs font-bold text-zinc-950">
                      {ex.jp}{' '}
                      <span className="font-sans text-[11px] font-semibold text-amber-700">
                        ({ex.romaji})
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500">{ex.meaning}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakJapanese(ex.jp.replace(/→|vs|\//g, ' '))}
                    title="Hear pronunciation"
                    className="w-8 h-8 rounded-lg bg-white border border-zinc-200 hover:bg-[#FFD21E] flex items-center justify-center shrink-0"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-zinc-800" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderKanaView = (script: 'hiragana' | 'katakana') => {
    const seion = script === 'hiragana' ? HIRAGANA_SEION_ROWS : KATAKANA_SEION_ROWS;
    const dakuten = script === 'hiragana' ? HIRAGANA_DAKUTEN_ROWS : KATAKANA_DAKUTEN_ROWS;
    const yoon = script === 'hiragana' ? HIRAGANA_YOON_ROWS : KATAKANA_YOON_ROWS;
    const rules = script === 'hiragana' ? HIRAGANA_VARIATION_RULES : KATAKANA_VARIATION_RULES;

    return (
      <div className="space-y-4">
        {/* Selected Kana Sound & Tracing Inspector Card */}
        <div className="bg-[#FFD21E] rounded-3xl p-4 sm:p-5 border border-amber-300/80 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-16 h-16 rounded-2xl bg-white border-2 border-zinc-950 flex items-center justify-center jp-font text-3xl font-extrabold text-zinc-950 shrink-0 shadow-xs">
                {selectedKana.kana}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-zinc-800/80 uppercase tracking-wide">
                  {script} · Tap any tile to hear
                </div>
                <div className="text-lg font-extrabold text-zinc-950">
                  "{selectedKana.romaji}"
                </div>
                {selectedKana.note && (
                  <div className="text-[11px] font-semibold text-zinc-900 mt-0.5 leading-snug">
                    {selectedKana.note}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => speakJapanese(selectedKana.kana)}
                className="px-3.5 py-2 rounded-xl bg-white text-zinc-950 text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Sound</span>
              </button>
              <button
                type="button"
                onClick={() => jumpToTracing(selectedKana.kana)}
                className="px-3.5 py-2 rounded-xl bg-zinc-950 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Trace</span>
              </button>
            </div>
          </div>

          {selectedKana.example && (
            <div className="bg-white/90 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="jp-font text-sm font-bold text-zinc-950">
                  {selectedKana.example.jp}
                </span>
                <span className="text-xs font-semibold text-amber-800 ml-2">
                  ({selectedKana.example.romaji})
                </span>
                <span className="text-xs text-zinc-600 ml-2">— {selectedKana.example.meaning}</span>
              </div>
              <button
                type="button"
                onClick={() => speakJapanese(selectedKana.example!.jp)}
                className="w-8 h-8 rounded-lg bg-[#FFD21E] text-zinc-950 flex items-center justify-center shrink-0"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Kana Group Tabs (Basic / Dakuten / Yoon) */}
        <div className="bg-white rounded-3xl p-4 border border-zinc-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1 p-1 bg-zinc-100 rounded-xl">
              {(
                [
                  { id: 'seion', label: 'Basic (46)' },
                  { id: 'dakuten', label: 'Dakuten ゛/゜' },
                  { id: 'yoon', label: 'Blends (Yoon)' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setKanaGroup(g.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    kanaGroup === g.id ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-500'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-medium text-amber-700">
              Amber tiles = special reading
            </span>
          </div>

          {kanaGroup === 'seion' && renderKanaMatrix(seion, 5)}
          {kanaGroup === 'dakuten' && renderKanaMatrix(dakuten, 5)}
          {kanaGroup === 'yoon' && (
            <div className="space-y-4">
              {renderKanaMatrix(yoon, 3)}
              {script === 'katakana' && (
                <div className="pt-3 border-t border-zinc-100 space-y-2">
                  <div className="text-xs font-extrabold text-zinc-800">
                    Extended Foreign Loanword Sounds
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {KATAKANA_EXTENDED_LOANWORDS.map((cell) => (
                      <button
                        key={cell.kana}
                        type="button"
                        onClick={() => handleSelectKanaTile(cell)}
                        className={`rounded-xl py-2 px-1 border text-center ${
                          selectedKana.kana === cell.kana
                            ? 'bg-[#FFD21E] border-zinc-950'
                            : 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-900'
                        }`}
                      >
                        <div className="jp-font text-sm font-extrabold text-zinc-950">
                          {cell.kana}
                        </div>
                        <div className="text-[10px] font-bold text-zinc-600">{cell.romaji}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Complete Variation Explanations */}
        {renderVariationRules(rules)}
      </div>
    );
  };

  const renderKanjiDetailBody = (kanji: KanjiEntry) => {
    const isMastered = masteredKanji.includes(kanji.kanji);
    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-[#FFF7D6] border border-amber-300 flex items-center justify-center jp-font text-3xl font-extrabold text-zinc-950 shrink-0">
              {kanji.kanji}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-zinc-400">
                JLPT {kanji.level} · {kanji.strokes} strokes
              </div>
              <div className="text-sm sm:text-base font-extrabold text-zinc-950 leading-snug">
                {kanji.meanings.slice(0, 4).join(', ')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                speakJapanese(
                  kanji.kunReadings[0]?.kana.replace(/[.-]/g, '') ||
                    kanji.onReadings[0]?.kana ||
                    kanji.kanji
                )
              }
              title="Hear reading"
              className="w-9 h-9 rounded-full bg-[#FFD21E] text-zinc-950 flex items-center justify-center shrink-0"
            >
              <Volume2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedKanji(null)}
              title="Close detail"
              className="w-9 h-9 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-600 flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-[#FAF9F5] p-3 border border-zinc-200/80">
            <div className="text-[10px] font-extrabold text-zinc-500 uppercase">Kun'yomi</div>
            <div className="mt-1 space-y-0.5 text-xs">
              {kanji.kunReadings.length ? (
                kanji.kunReadings.slice(0, 4).map((r, idx) => (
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
            <div className="text-[10px] font-extrabold text-zinc-500 uppercase">On'yomi</div>
            <div className="mt-1 space-y-0.5 text-xs">
              {kanji.onReadings.length ? (
                kanji.onReadings.slice(0, 4).map((r, idx) => (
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

        {/* Jukugo Compounds */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500">
            <span>Jukugo Compounds</span>
            {kanjiDetailLoading && <span>Loading KanjiAPI.dev...</span>}
          </div>
          {kanji.jukugo && kanji.jukugo.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {kanji.jukugo.slice(0, 4).map((j, idx) => (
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
          ) : (
            <div className="text-xs text-zinc-500">
              {kanji.words.slice(0, 6).join(' · ') || 'No compounds listed.'}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              const target = kanji.kanji;
              setSelectedKanji(null);
              jumpToTracing(target);
            }}
            className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>Practice Stroke Order</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleMastered(kanji.kanji, kanji.level)}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
              isMastered
                ? 'bg-emerald-600 text-white'
                : 'bg-[#FFD21E] text-zinc-950'
            }`}
          >
            {isMastered && <Check className="w-3.5 h-3.5" />}
            <span>{isMastered ? 'Learned' : 'Mark Learned'}</span>
          </button>
        </div>
      </div>
    );
  };

  const renderKanjiOverlay = () => {
    if (!selectedKanji) return null;

    if (isMobile) {
      return (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-zinc-950/35 backdrop-blur-[1px]"
          onClick={() => setSelectedKanji(null)}
        >
          <div
            ref={kanjiPopoverRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-t-3xl border-t-2 border-[#FFD21E] p-4 pb-7 shadow-2xl max-h-[82vh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-zinc-300 mx-auto mb-3" />
            {renderKanjiDetailBody(selectedKanji)}
          </div>
        </div>
      );
    }

    if (!popoverCoords) return null;

    return (
      <div
        ref={kanjiPopoverRef}
        style={{
          position: 'fixed',
          left: popoverCoords.left,
          width: popoverCoords.width,
          top: popoverCoords.top,
          bottom: popoverCoords.bottom,
          zIndex: 70,
        }}
        className="bg-white rounded-2xl border-2 border-[#FFD21E] shadow-2xl p-4"
      >
        <div
          style={{ left: popoverCoords.arrowLeft }}
          className={`absolute -translate-x-1/2 w-3.5 h-3.5 rotate-45 bg-white border-[#FFD21E] ${
            popoverCoords.placement === 'below'
              ? '-top-[8px] border-t-2 border-l-2'
              : '-bottom-[8px] border-b-2 border-r-2'
          }`}
        />
        <div
          style={{ maxHeight: popoverCoords.maxHeight }}
          className="overflow-y-auto pr-0.5"
        >
          {renderKanjiDetailBody(selectedKanji)}
        </div>
      </div>
    );
  };

  const renderKanjiLibrary = () => {
    return (
      <div className="space-y-4">
        {/* Level Filter & Search */}
        <div className="bg-white rounded-3xl p-4 border border-zinc-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-zinc-900">
                Kanji Library (N5–N1)
              </h2>
              <p className="text-[11px] text-zinc-500">
                OpenJLPT + KanjiAPI.dev · Tap any Kanji to preview readings, Jukugo & stroke order right beside it
              </p>
            </div>
            <span className="text-xs font-bold text-amber-700 tabular-nums">
              {masteredKanji.length} learned
            </span>
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {JLPT_LEVELS.map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => setKanjiLevel(lv)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition-colors ${
                  kanjiLevel === lv
                    ? 'bg-[#FFD21E] text-zinc-950'
                    : 'bg-zinc-100 text-zinc-600 hover:text-zinc-900'
                }`}
              >
                JLPT {lv}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={kanjiSearch}
              onChange={(e) => setKanjiSearch(e.target.value)}
              placeholder={`Search JLPT ${kanjiLevel} kanji, meaning, or romaji...`}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-medium outline-none focus:border-zinc-900"
            />
          </div>
        </div>

        {/* Kanji Grid */}
        <div className="bg-white rounded-3xl p-4 border border-zinc-200">
          {kanjiLoading ? (
            <div className="py-10 text-center text-xs font-semibold text-zinc-400">
              Loading JLPT {kanjiLevel} Kanji library...
            </div>
          ) : kanjiError ? (
            <div className="py-6 text-center text-xs text-rose-600">{kanjiError}</div>
          ) : filteredKanji.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500">
              No matching Kanji found in JLPT {kanjiLevel}.
            </div>
          ) : (
            <div className={`grid ${isMobile ? 'grid-cols-5' : 'grid-cols-8'} gap-2`}>
              {filteredKanji.map((k) => {
                const active = selectedKanji?.kanji === k.kanji;
                const learned = masteredKanji.includes(k.kanji);
                return (
                  <button
                    key={k.kanji}
                    type="button"
                    data-kanji-tile="true"
                    onClick={(e) => void handleSelectKanji(k, e.currentTarget)}
                    className={`rounded-2xl py-2.5 px-1 border text-center relative transition-colors ${
                      active
                        ? 'bg-[#FFD21E] border-zinc-950 ring-2 ring-zinc-950/15'
                        : 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-900'
                    }`}
                  >
                    {learned && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500" />
                    )}
                    <div className="jp-font text-xl font-extrabold text-zinc-950">{k.kanji}</div>
                    <div className="text-[9px] font-semibold text-zinc-500 truncate px-1 mt-0.5">
                      {k.meanings[0] || ''}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {renderKanjiOverlay()}
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Learn Hub Header */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-zinc-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-zinc-950 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-amber-600" />
              <span>Learn Japanese Scripts</span>
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Hiragana, Katakana, N5–N1 Kanji Library & Official Stroke Order Tracing
            </p>
          </div>
        </div>

        {/* 4-Pill Section Switcher */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'hiragana', label: 'Hiragana あ' },
              { id: 'katakana', label: 'Katakana ア' },
              { id: 'kanji', label: 'Kanji Library 漢' },
              { id: 'tracing', label: 'Stroke Tracing 筆' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                subTab === t.id
                  ? 'bg-[#FFD21E] text-zinc-950'
                  : 'bg-zinc-100 text-zinc-600 hover:text-zinc-950'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'hiragana' && renderKanaView('hiragana')}
      {subTab === 'katakana' && renderKanaView('katakana')}
      {subTab === 'kanji' && renderKanjiLibrary()}
      {subTab === 'tracing' && (
        <LetterTracing
          initialChar={traceChar}
          layoutMode={layoutMode}
          onLogStudyMinutes={onLogStudyMinutes}
        />
      )}
    </div>
  );
};
