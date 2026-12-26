import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  Palette,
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
import { KanjiFinder } from './KanjiFinder';
import { LetterTracing } from './LetterTracing';
import { VocabGrammarLibrary } from './VocabGrammarLibrary';
import { NewStarburstBadge } from './NewStarburstBadge';
import { UiCustomizerPanel } from './UiCustomizerPanel';
import { useUiCustomizer } from '../utils/uiCustomizer';
import {
  alignClass,
  densityPaddingClass,
  radiusClass,
  titleSizeClass,
  useUiLayoutCustomizer,
} from '../utils/uiLayoutCustomizer';

export type LearnSubTab = 'hub' | 'hiragana' | 'katakana' | 'kanji' | 'finder' | 'tracing' | 'dictionary';

interface TracingReturnTarget {
  tab: Exclude<LearnSubTab, 'tracing'>;
  kanji?: KanjiEntry | null;
  level?: JlptLevel;
}

interface LearnLibraryProps {
  masteredKanji: string[];
  onToggleMastered: (kanji: string, level: JlptLevel) => void;
  onLogStudyMinutes: (mins: number) => void;
  initialSubTab?: LearnSubTab;
  initialSubTabNonce?: number;
  layoutMode?: 'mobile' | 'desktop';
}

const JLPT_LEVELS: JlptLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

const KanaHubIcon: React.FC = () => (
  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-xs">
    <rect x="10" y="16" width="36" height="44" rx="10" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.5" />
    <rect x="34" y="20" width="36" height="44" rx="10" fill="#FFD21E" stroke="#18181B" strokeWidth="2.5" />
    <text x="28" y="40" textAnchor="middle" dominantBaseline="central" fontSize="22" fontWeight="800" fill="#18181B">
      あ
    </text>
    <text x="52" y="44" textAnchor="middle" dominantBaseline="central" fontSize="21" fontWeight="800" fill="#18181B">
      ア
    </text>
  </svg>
);

const KanjiHubIcon: React.FC = () => (
  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-xs">
    <rect x="14" y="14" width="52" height="52" rx="13" fill="#FFF7D6" stroke="#18181B" strokeWidth="2.5" />
    <rect x="20" y="20" width="40" height="40" rx="8" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="1.8" />
    <text x="40" y="42" textAnchor="middle" dominantBaseline="central" fontSize="26" fontWeight="800" fill="#18181B">
      漢
    </text>
    <circle cx="58" cy="22" r="5.5" fill="#FFD21E" stroke="#18181B" strokeWidth="2" />
  </svg>
);

const FinderHubIcon: React.FC = () => (
  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-xs">
    <rect x="12" y="22" width="56" height="40" rx="11" fill="#18181B" stroke="#18181B" strokeWidth="2.5" />
    <path d="M27 22 L32 14 H48 L53 22 Z" fill="#FFD21E" stroke="#18181B" strokeWidth="2.5" strokeLinejoin="round" />
    <circle cx="40" cy="42" r="14" fill="#FFFFFF" stroke="#FFD21E" strokeWidth="3" />
    <text x="40" y="43" textAnchor="middle" dominantBaseline="central" fontSize="15" fontWeight="800" fill="#18181B">
      字
    </text>
    <circle cx="58" cy="30" r="3" fill="#38BDF8" />
  </svg>
);

const TracingHubIcon: React.FC = () => (
  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-xs">
    <rect x="12" y="14" width="52" height="52" rx="12" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.5" />
    <line x1="38" y1="16" x2="38" y2="64" stroke="#E4E4E7" strokeWidth="1.5" strokeDasharray="3 3" />
    <line x1="14" y1="40" x2="62" y2="40" stroke="#E4E4E7" strokeWidth="1.5" strokeDasharray="3 3" />
    <text x="38" y="43" textAnchor="middle" dominantBaseline="central" fontSize="24" fontWeight="800" fill="#18181B">
      筆
    </text>
    <path d="M52 24 L67 9 L72 14 L57 29 Z" fill="#FFD21E" stroke="#18181B" strokeWidth="2" />
    <circle cx="51" cy="27" r="4" fill="#22C55E" stroke="#14532D" strokeWidth="1.5" />
  </svg>
);

const DictionaryHubIcon: React.FC = () => (
  <svg viewBox="0 0 80 80" className="w-16 h-16 drop-shadow-xs">
    <rect x="13" y="14" width="54" height="52" rx="11" fill="#FFD21E" stroke="#18181B" strokeWidth="2.5" />
    <rect x="21" y="14" width="42" height="52" rx="7" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.2" />
    <line x1="21" y1="14" x2="21" y2="66" stroke="#18181B" strokeWidth="2.5" />
    <text x="42" y="37" textAnchor="middle" dominantBaseline="central" fontSize="18" fontWeight="800" fill="#18181B">
      辞
    </text>
    <rect x="29" y="48" width="26" height="4" rx="2" fill="#F59E0B" />
    <rect x="33" y="55" width="18" height="3.5" rx="1.75" fill="#D4D4D8" />
  </svg>
);

export const LearnLibrary: React.FC<LearnLibraryProps> = ({
  masteredKanji,
  onToggleMastered,
  onLogStudyMinutes,
  initialSubTab = 'hub',
  initialSubTabNonce = 0,
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const [subTab, setSubTab] = useState<LearnSubTab>(initialSubTab);
  const { getCardVisual } = useUiCustomizer();
  const { getSection } = useUiLayoutCustomizer();
  const [customizerOpen, setCustomizerOpen] = useState(false);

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

  // Tracing char target & contextual Back memory
  const [traceChar, setTraceChar] = useState<string>('あ');
  const [tracingReturnTarget, setTracingReturnTarget] = useState<TracingReturnTarget | null>(null);
  const pendingRestoreKanjiRef = useRef<KanjiEntry | null>(null);

  // Kanji Finder state
  const [finderInitialMode, setFinderInitialMode] = useState<'photo' | 'draw'>('photo');
  const [finderReturnToKanji, setFinderReturnToKanji] = useState(false);

  useEffect(() => {
    setSubTab(initialSubTab);
    if (initialSubTab === 'finder') {
      setFinderReturnToKanji(false);
    }
  }, [initialSubTab, initialSubTabNonce]);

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

  // Restore exact previous Kanji selection + popover position when returning from Tracing or Finder
  useEffect(() => {
    if (subTab !== 'kanji' || kanjiLoading || !pendingRestoreKanjiRef.current) return;
    const target = pendingRestoreKanjiRef.current;
    pendingRestoreKanjiRef.current = null;

    if (kanjiSearch && !kanjiList.some((k) => k.kanji === target.kanji && (k.kanji.includes(kanjiSearch.trim()) || k.meanings.some((m) => m.toLowerCase().includes(kanjiSearch.trim().toLowerCase()))))) {
      setKanjiSearch('');
    }

    const frameId = requestAnimationFrame(() => {
      const tileEl = document.querySelector<HTMLButtonElement>(
        `[data-kanji-tile="true"][data-kanji-char="${CSS.escape(target.kanji)}"]`
      );
      if (tileEl) {
        tileEl.scrollIntoView({ block: 'center', behavior: 'auto' });
        kanjiAnchorRef.current = tileEl;
        if (!isMobile) {
          setPopoverCoords(computePopoverCoords(tileEl));
        }
      }
      setSelectedKanji(target);
      openSourceApi
        .getKanjiDetail(target.kanji, target.level)
        .then((enriched) => {
          setSelectedKanji((prev) => (prev?.kanji === target.kanji ? enriched : prev));
        })
        .catch(() => {
          // Keep stored entry if KanjiAPI fetch fails transiently
        });
    });

    return () => cancelAnimationFrame(frameId);
  }, [subTab, kanjiLoading, kanjiList, isMobile, kanjiSearch]);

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
    const q = kanjiSearch.trim().toLowerCase().normalize('NFKC');
    if (!q) return kanjiList;

    const isAsciiWord = /^[a-z0-9\s'-]+$/i.test(q);
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wordBoundaryRe = isAsciiWord
      ? new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i')
      : null;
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
    const levelRank: Record<string, number> = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };

    const scoreText = (raw: string, isReading: boolean): number => {
      const text = (raw || '').trim().toLowerCase().normalize('NFKC');
      if (!text) return 99;
      const clean = isReading ? text.replace(/[.\-]/g, '') : text;
      if (clean === q || text === q) return isReading ? 0.2 : 1;
      if (wordBoundaryRe && wordBoundaryRe.test(clean)) return 3;
      if (clean.startsWith(q)) return 4;
      if (clean.includes(q)) return 5;
      return 99;
    };

    const scored: { k: KanjiEntry; score: number; meaningLen: number }[] = [];
    for (const k of kanjiList) {
      let best = k.kanji === q ? 0 : k.kanji.includes(q) ? 2 : 99;
      let bestMeaningLen = 999;

      k.meanings.forEach((m, idx) => {
        const s = scoreText(m, false);
        const adj = s < 99 ? s + (idx === 0 ? 0 : 0.15) : 99;
        if (adj < best || (adj === best && m.length < bestMeaningLen)) {
          best = adj;
          bestMeaningLen = m.length;
        }
      });
      k.kunReadings.forEach((r) => {
        best = Math.min(best, scoreText(r.romaji, true), scoreText(r.kana, true));
      });
      k.onReadings.forEach((r) => {
        best = Math.min(best, scoreText(r.romaji, true), scoreText(r.kana, true));
      });

      if (best < 99) {
        scored.push({
          k,
          score: best,
          meaningLen: bestMeaningLen < 999 ? bestMeaningLen : (k.meanings[0]?.length ?? 999),
        });
      }
    }

    scored.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      if (a.meaningLen !== b.meaningLen) return a.meaningLen - b.meaningLen;
      const lr = (levelRank[a.k.level] ?? 9) - (levelRank[b.k.level] ?? 9);
      if (lr !== 0) return lr;
      const jaCmp = jaCollator.compare(a.k.kanji, b.k.kanji);
      if (jaCmp !== 0) return jaCmp;
      return enCollator.compare(a.k.meanings[0] || '', b.k.meanings[0] || '');
    });

    return scored.map((s) => s.k);
  }, [kanjiList, kanjiSearch]);

  const jumpToTracing = (ch: string, returnTarget?: TracingReturnTarget) => {
    const first = Array.from(ch)[0] || ch;
    setTraceChar(first);
    setTracingReturnTarget(returnTarget || { tab: 'hub' });
    setSubTab('tracing');
  };

  const handleBackFromTracing = () => {
    const target = tracingReturnTarget;
    setTracingReturnTarget(null);
    if (!target) {
      setSubTab('hub');
      return;
    }
    if (target.tab === 'kanji' && target.kanji) {
      const targetLevel = target.level || target.kanji.level;
      pendingRestoreKanjiRef.current = target.kanji;
      setKanjiLevel(targetLevel);
      setSubTab('kanji');
      return;
    }
    setSubTab(target.tab);
  };

  const openKanjiFinderFromLibrary = (mode: 'photo' | 'draw') => {
    setSelectedKanji(null);
    setFinderInitialMode(mode);
    setFinderReturnToKanji(true);
    setSubTab('finder');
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
                onClick={() => jumpToTracing(selectedKana.kana, { tab: script })}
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
              const snapshotEntry = kanji;
              const currentLv = kanjiLevel;
              setSelectedKanji(null);
              jumpToTracing(snapshotEntry.kanji, {
                tab: 'kanji',
                kanji: snapshotEntry,
                level: currentLv,
              });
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
          className="fixed inset-0 z-[70] flex items-center justify-center p-5 bg-zinc-950/35 backdrop-blur-[2px]"
          onClick={() => setSelectedKanji(null)}
        >
          <div
            ref={kanjiPopoverRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl border-2 border-[#FFD21E] p-4 shadow-2xl max-h-[78vh] overflow-y-auto"
          >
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

          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={kanjiSearch}
              onChange={(e) => setKanjiSearch(e.target.value)}
              placeholder={`Search JLPT ${kanjiLevel} kanji, meaning, or romaji...`}
              className="w-full pl-9 pr-20 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-medium outline-none focus:border-zinc-900"
            />
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <button
                type="button"
                onClick={() => openKanjiFinderFromLibrary('photo')}
                title="Kanji Finder — Snap or upload photo"
                aria-label="Find Kanji by Camera"
                className="w-7 h-7 rounded-lg bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 flex items-center justify-center shadow-2xs transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openKanjiFinderFromLibrary('draw')}
                title="Kanji Finder — Draw kanji to search"
                aria-label="Find Kanji by Drawing"
                className="w-7 h-7 rounded-lg bg-white border border-zinc-200 hover:border-zinc-900 text-zinc-800 flex items-center justify-center transition-colors"
              >
                <PenTool className="w-3.5 h-3.5" />
              </button>
            </div>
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
                    data-kanji-char={k.kanji}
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

  const renderLearnHub = () => {
    const hero = getSection('learn_hero');
    const kanaVis = getCardVisual('learn_kana');
    const kanjiVis = getCardVisual('learn_kanji');
    const finderVis = getCardVisual('learn_finder');
    const tracingVis = getCardVisual('learn_tracing');
    const dictVis = getCardVisual('learn_dictionary');

    const iconBoxStyle = (vis: ReturnType<typeof getCardVisual>): React.CSSProperties =>
      vis.hasImage
        ? {
            backgroundColor: vis.bgColor,
            backgroundImage: `url(${vis.bgImage})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }
        : { backgroundColor: vis.bgColor };

    return (
      <div className="space-y-4">
        <div
          className={`${radiusClass(hero.radius)} ${
            hero.bgColor ? '' : 'bg-gradient-to-br from-[#FFD21E] to-amber-400'
          } ${densityPaddingClass(hero.density, 'hero')} border border-amber-300 shadow-xs flex flex-col ${alignClass(
            hero.align
          )}`}
          style={hero.bgColor ? { backgroundColor: hero.bgColor } : undefined}
        >
          <div className="w-full flex items-center justify-between gap-2 flex-wrap">
            {hero.badgeText ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/75 text-zinc-950 text-[11px] font-extrabold">
                {hero.showIcon && <BookOpen className="w-3.5 h-3.5 text-amber-700" />}
                <span>{hero.badgeText}</span>
              </div>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => setCustomizerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-950 hover:bg-zinc-800 text-[#FFD21E] text-[11px] font-extrabold transition-colors"
            >
              <Palette className="w-3 h-3" />
              <span>Edit UI</span>
            </button>
          </div>
          <h1
            className={`${titleSizeClass(hero.titleSize)} font-extrabold text-zinc-950 tracking-tight mt-1.5`}
            style={hero.textColor ? { color: hero.textColor } : undefined}
          >
            {hero.title || 'Learn Japanese Scripts'}
          </h1>
          {hero.caption && (
            <p
              className="text-xs sm:text-sm text-zinc-900/85 mt-1 max-w-xl"
              style={hero.textColor ? { color: hero.textColor, opacity: 0.85 } : undefined}
            >
              {hero.caption}
            </p>
          )}
        </div>

        <div className={`grid ${isMobile ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-3'} gap-3.5`}>
          <button
            type="button"
            onClick={() => setSubTab('hiragana')}
            className="relative text-left rounded-3xl bg-white border border-zinc-200 hover:border-zinc-950 p-4 flex flex-col justify-between gap-3 transition-all shadow-xs active:scale-[0.98]"
          >
            {kanaVis.showBadge && (
              <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                <NewStarburstBadge label={kanaVis.badgeText} bgColor={kanaVis.badgeColor} />
              </div>
            )}
            <div
              className="relative w-full h-24 rounded-2xl flex items-center justify-center overflow-hidden border border-black/5"
              style={iconBoxStyle(kanaVis)}
            >
              {kanaVis.hasImage && <div className="absolute inset-0 bg-black/20" />}
              <div className="relative z-10 drop-shadow-sm">
                <KanaHubIcon />
              </div>
            </div>
            <div>
              <div className="font-extrabold text-sm text-zinc-950 leading-snug">
                Hiragana & Katakana
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                Audio charts, dakuten, blends & variations
              </div>
              <div className="text-[11px] font-bold mt-2" style={{ color: kanaVis.accentColor }}>
                Open Kana Library →
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('kanji')}
            className="relative text-left rounded-3xl bg-white border border-zinc-200 hover:border-zinc-950 p-4 flex flex-col justify-between gap-3 transition-all shadow-xs active:scale-[0.98]"
          >
            {kanjiVis.showBadge && (
              <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                <NewStarburstBadge label={kanjiVis.badgeText} bgColor={kanjiVis.badgeColor} />
              </div>
            )}
            <div
              className="relative w-full h-24 rounded-2xl flex items-center justify-center overflow-hidden border border-black/5"
              style={iconBoxStyle(kanjiVis)}
            >
              {kanjiVis.hasImage && <div className="absolute inset-0 bg-black/20" />}
              <div className="relative z-10 drop-shadow-sm">
                <KanjiHubIcon />
              </div>
            </div>
            <div>
              <div className="font-extrabold text-sm text-zinc-950 leading-snug">
                Kanji Library (N5–N1)
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                Kun/On readings, Jukugo & floating cards
              </div>
              <div
                className="text-[11px] font-bold mt-2 tabular-nums"
                style={{ color: kanjiVis.accentColor }}
              >
                {masteredKanji.length} learned →
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setFinderInitialMode('photo');
              setFinderReturnToKanji(false);
              setSubTab('finder');
            }}
            className="relative text-left rounded-3xl bg-white border border-zinc-200 hover:border-zinc-950 p-4 flex flex-col justify-between gap-3 transition-all shadow-xs active:scale-[0.98]"
          >
            {finderVis.showBadge && (
              <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                <NewStarburstBadge label={finderVis.badgeText} bgColor={finderVis.badgeColor} />
              </div>
            )}
            <div
              className="relative w-full h-24 rounded-2xl flex items-center justify-center overflow-hidden border border-black/5"
              style={iconBoxStyle(finderVis)}
            >
              {finderVis.hasImage && <div className="absolute inset-0 bg-black/20" />}
              <div className="relative z-10 drop-shadow-sm">
                <FinderHubIcon />
              </div>
            </div>
            <div>
              <div className="font-extrabold text-sm text-zinc-950 leading-snug">
                Kanji Finder
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                Quick snapshot camera or hand-drawn lookup
              </div>
              <div className="text-[11px] font-bold mt-2" style={{ color: finderVis.accentColor }}>
                Open Finder →
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setTracingReturnTarget({ tab: 'hub' });
              setSubTab('tracing');
            }}
            className="relative text-left rounded-3xl bg-white border border-zinc-200 hover:border-zinc-950 p-4 flex flex-col justify-between gap-3 transition-all shadow-xs active:scale-[0.98]"
          >
            {tracingVis.showBadge && (
              <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                <NewStarburstBadge label={tracingVis.badgeText} bgColor={tracingVis.badgeColor} />
              </div>
            )}
            <div
              className="relative w-full h-24 rounded-2xl flex items-center justify-center overflow-hidden border border-black/5"
              style={iconBoxStyle(tracingVis)}
            >
              {tracingVis.hasImage && <div className="absolute inset-0 bg-black/20" />}
              <div className="relative z-10 drop-shadow-sm">
                <TracingHubIcon />
              </div>
            </div>
            <div>
              <div className="font-extrabold text-sm text-zinc-950 leading-snug">
                Stroke Order Tracing
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                Guided KanjiVG stroke numbers & canvas
              </div>
              <div className="text-[11px] font-bold mt-2" style={{ color: tracingVis.accentColor }}>
                Practice Writing →
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('dictionary')}
            className="relative col-span-2 lg:col-span-2 text-left rounded-3xl bg-white border border-zinc-200 hover:border-zinc-950 p-4 flex flex-row items-center gap-4 transition-all shadow-xs active:scale-[0.98]"
          >
            {dictVis.showBadge && (
              <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                <NewStarburstBadge label={dictVis.badgeText} bgColor={dictVis.badgeColor} />
              </div>
            )}
            <div
              className="relative w-24 h-24 rounded-2xl flex items-center justify-center shrink-0 overflow-hidden border border-black/5"
              style={iconBoxStyle(dictVis)}
            >
              {dictVis.hasImage && <div className="absolute inset-0 bg-black/20" />}
              <div className="relative z-10 drop-shadow-sm">
                <DictionaryHubIcon />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-100 text-violet-900 text-[10px] font-extrabold mb-1">
                <span>OpenJLPT + KanjiAPI.dev</span>
              </div>
              <div className="font-extrabold text-sm sm:text-base text-zinc-950 leading-snug">
                Word, Jukugo & Grammar Library
              </div>
              <div className="text-[11px] sm:text-xs text-zinc-500 mt-0.5 leading-snug">
                Search 7,811 words (N5–N1), live Jukugo compounds like 徐行, and 526 grammar points with sentences
              </div>
              <div className="text-[11px] font-bold mt-2" style={{ color: dictVis.accentColor }}>
                Browse Full Dictionary →
              </div>
            </div>
          </button>
        </div>

        <UiCustomizerPanel
          open={customizerOpen}
          onClose={() => setCustomizerOpen(false)}
          initialSection="banners"
          initialBannerId="learn_hero"
        />
      </div>
    );
  };

  const tracingBackLabel =
    tracingReturnTarget?.tab === 'kanji' && tracingReturnTarget.kanji
      ? `Back to「${tracingReturnTarget.kanji.kanji}」`
      : tracingReturnTarget?.tab === 'hiragana'
      ? 'Back to Hiragana'
      : tracingReturnTarget?.tab === 'katakana'
      ? 'Back to Katakana'
      : tracingReturnTarget?.tab === 'finder'
      ? 'Back to Kanji Finder'
      : tracingReturnTarget?.tab === 'dictionary'
      ? 'Back to Word Library'
      : 'Back to Library';

  return (
    <div className="space-y-4 pb-6">
      {subTab === 'hub' && renderLearnHub()}

      {(subTab === 'hiragana' || subTab === 'katakana') && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSubTab('hub')}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 text-xs font-bold text-zinc-900 flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Library</span>
            </button>

            <div className="flex gap-1.5">
              {(
                [
                  { id: 'hiragana', label: 'Hiragana あ' },
                  { id: 'katakana', label: 'Katakana ア' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    subTab === t.id
                      ? 'bg-[#FFD21E] text-zinc-950'
                      : 'bg-white border border-zinc-200 text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {renderKanaView(subTab)}
        </>
      )}

      {subTab === 'kanji' && (
        <>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedKanji(null);
                setSubTab('hub');
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 text-xs font-bold text-zinc-900 flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Library</span>
            </button>

            <button
              type="button"
              onClick={() => openKanjiFinderFromLibrary('photo')}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 text-xs font-bold flex items-center gap-1.5"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Kanji Finder</span>
            </button>
          </div>

          {renderKanjiLibrary()}
        </>
      )}

      {subTab === 'finder' && (
        <>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (finderReturnToKanji) {
                  setFinderReturnToKanji(false);
                  setSubTab('kanji');
                } else {
                  setSubTab('hub');
                }
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 text-xs font-bold text-zinc-900 flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{finderReturnToKanji ? 'Back to Kanji Library' : 'Back to Library'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFinderReturnToKanji(false);
                setSubTab('kanji');
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-zinc-200 hover:border-zinc-900 text-xs font-bold text-zinc-800"
            >
              Kanji Library 漢
            </button>
          </div>

          <KanjiFinder
            masteredKanji={masteredKanji}
            onToggleMastered={onToggleMastered}
            onPracticeStroke={(kanjiChar) => jumpToTracing(kanjiChar, { tab: 'finder' })}
            onOpenInLibrary={(kanjiChar, level) => {
              const targetLv = level || kanjiLevel;
              pendingRestoreKanjiRef.current = {
                kanji: kanjiChar,
                level: targetLv,
                strokes: 0,
                meanings: [],
                kunReadings: [],
                onReadings: [],
                words: [],
                source: 'kanjiapi',
              };
              setFinderReturnToKanji(false);
              setKanjiLevel(targetLv);
              setSubTab('kanji');
            }}
            initialMode={finderInitialMode}
            layoutMode={layoutMode}
          />
        </>
      )}

      {subTab === 'dictionary' && (
        <>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSubTab('hub')}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 text-xs font-bold text-zinc-900 flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Library</span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('kanji')}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-zinc-200 hover:border-zinc-900 text-xs font-bold text-zinc-800"
            >
              Kanji Library 漢
            </button>
          </div>

          <VocabGrammarLibrary
            masteredKanji={masteredKanji}
            onToggleMastered={onToggleMastered}
            onPracticeStroke={(kanjiChar) => jumpToTracing(kanjiChar, { tab: 'dictionary' })}
            layoutMode={layoutMode}
          />
        </>
      )}

      {subTab === 'tracing' && (
        <LetterTracing
          initialChar={traceChar}
          layoutMode={layoutMode}
          onLogStudyMinutes={onLogStudyMinutes}
          onBack={handleBackFromTracing}
          backLabel={tracingBackLabel}
        />
      )}
    </div>
  );
};
