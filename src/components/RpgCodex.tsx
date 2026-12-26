import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Loader2, Search, Volume2 } from 'lucide-react';
import {
  GLOSSARY_KANJI,
  MONSTER_ROSTER,
  type MonsterSpecies,
} from '../data/riderRpgData';
import { drawMonsterPortrait } from '../utils/riderSprites';
import { openSourceApi } from '../services/openSourceApi';
import { speakJapanese } from '../utils/japanese';
import type { JmdictEntry, JukugoEntry, KanjiEntry } from '../types/lms';

const MonsterPortraitCanvas: React.FC<{ species: MonsterSpecies; discovered: boolean }> = ({
  species,
  discovered,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawMonsterPortrait(ctx, species, 56, 56, !discovered);
  }, [species, discovered]);

  return (
    <canvas
      ref={ref}
      width={56}
      height={56}
      className="w-14 h-14 shrink-0 block"
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

interface RpgCodexProps {
  encounteredIds: string[];
  defeatedCounts: Record<string, number>;
  initialTab?: 'bestiary' | 'glossary';
  layoutMode?: 'mobile' | 'desktop';
}

export const RpgCodex: React.FC<RpgCodexProps> = ({
  encounteredIds,
  defeatedCounts,
  initialTab = 'bestiary',
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const [tab, setTab] = useState<'bestiary' | 'glossary'>(initialTab);
  const [regionFilter, setRegionFilter] = useState<string>('all');

  // Live OpenJLPT / KanjiAPI / JMdict Glossary state
  const [selectedKanji, setSelectedKanji] = useState<string>('火');
  const [kanjiDetail, setKanjiDetail] = useState<KanjiEntry | null>(null);
  const [jukugoList, setJukugoList] = useState<JukugoEntry[]>([]);
  const [loadingKanji, setLoadingKanji] = useState(false);

  const [dictQuery, setDictQuery] = useState('');
  const [dictResults, setDictResults] = useState<JmdictEntry[]>([]);
  const [dictLoading, setDictLoading] = useState(false);
  const [dictError, setDictError] = useState('');

  useEffect(() => {
    if (tab !== 'glossary') return;
    let active = true;
    setLoadingKanji(true);
    Promise.all([
      openSourceApi.getKanjiDetail(selectedKanji).catch(() => null),
      openSourceApi.getJukugo(selectedKanji).catch(() => ({ items: [] })),
    ])
      .then(([detail, juk]) => {
        if (!active) return;
        setKanjiDetail(detail);
        setJukugoList((juk.items || []).slice(0, 6));
      })
      .finally(() => {
        if (active) setLoadingKanji(false);
      });
    return () => {
      active = false;
    };
  }, [tab, selectedKanji]);

  const handleSearchDict = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = dictQuery.trim();
    if (!q) return;
    setDictLoading(true);
    setDictError('');
    try {
      const res = await openSourceApi.searchJmdict(q);
      setDictResults((res.items || []).slice(0, 5));
      if (!res.items || res.items.length === 0) {
        setDictError('No entries found. Try "fire", "water", "dragon", or "火".');
      }
    } catch {
      setDictError('Unable to reach dictionary right now.');
    } finally {
      setDictLoading(false);
    }
  };

  const filteredMonsters = MONSTER_ROSTER.filter((m) => {
    if (regionFilter === 'all') return true;
    if (regionFilter === 'boss') return Boolean(m.isBoss);
    return m.tier === regionFilter;
  });
  const discoveredCount = MONSTER_ROSTER.filter((m) => encounteredIds.includes(m.id)).length;

  return (
    <div className="space-y-3 pb-4">
      {/* Sub-Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-2xl bg-zinc-100 border border-zinc-200">
        <button
          type="button"
          onClick={() => setTab('bestiary')}
          className={`flex-1 min-h-[40px] rounded-xl text-xs font-extrabold transition-colors ${
            tab === 'bestiary' ? 'bg-zinc-950 text-[#FFD21E]' : 'text-zinc-600 hover:text-zinc-950'
          }`}
        >
          Monster Book ({discoveredCount}/{MONSTER_ROSTER.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('glossary')}
          className={`flex-1 min-h-[40px] rounded-xl text-xs font-extrabold transition-colors ${
            tab === 'glossary' ? 'bg-zinc-950 text-[#FFD21E]' : 'text-zinc-600 hover:text-zinc-950'
          }`}
        >
          Glossary &amp; Kanji Book
        </button>
      </div>

      {/* MONSTER COLLECTION (BESTIARY / 図鑑) */}
      {tab === 'bestiary' && (
        <div className="space-y-3">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {[
              { id: 'all', label: `All (${MONSTER_ROSTER.length})` },
              { id: 'boss', label: 'Bosses (27)' },
              { id: 'KANA', label: 'Kana' },
              { id: 'N5', label: 'N5' },
              { id: 'N4', label: 'N4' },
              { id: 'N3', label: 'N3' },
              { id: 'N2', label: 'N2' },
              { id: 'N1', label: 'N1' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRegionFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 border ${
                  regionFilter === f.id
                    ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                    : 'bg-white border-zinc-200 text-zinc-600'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className={isMobile ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-2 gap-2.5'}>
            {filteredMonsters.map((m) => {
              const discovered = encounteredIds.includes(m.id) || (defeatedCounts[m.id] || 0) > 0;
              const kills = defeatedCounts[m.id] || 0;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (discovered) speakJapanese(m.jpName);
                  }}
                  className={`text-left rounded-2xl border-2 p-3 flex items-center gap-3 transition-colors ${
                    discovered
                      ? m.isBoss
                        ? 'bg-[#FFFDF0] border-amber-400 hover:border-zinc-950'
                        : 'bg-white border-zinc-200 hover:border-zinc-950'
                      : 'bg-zinc-50 border-zinc-200 opacity-75'
                  }`}
                >
                  <div className="w-14 h-14 rounded-xl bg-zinc-100 border border-black/5 flex items-center justify-center shrink-0">
                    <MonsterPortraitCanvas species={m} discovered={discovered} />
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-xs text-zinc-950 truncate">
                        {discovered ? m.name : '??? Undiscovered'}
                      </span>
                      <span className="text-[10px] font-bold text-amber-800 shrink-0 tabular-nums">
                        {m.isBoss ? 'BOSS' : `Area ${m.areaId}`}
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-zinc-700 jp-font flex items-center gap-1.5">
                      <span>{discovered ? `${m.jpName} (${m.romaji})` : 'Fight in Area ' + m.areaId}</span>
                      {discovered && <Volume2 className="w-3 h-3 text-amber-600 shrink-0" />}
                    </div>
                    <div className="text-[10px] text-zinc-500 leading-snug line-clamp-2">
                      {discovered ? m.lore : 'Defeat waves in this area to log this monster.'}
                    </div>
                    {discovered && (
                      <div className="text-[10px] font-bold text-emerald-700 tabular-nums">
                        Defeated ×{kills}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* LIVE GLOSSARY & ELEMENT KANJI GRIMOIRE */}
      {tab === 'glossary' && (
        <div className="space-y-3">
          {/* Quick Live JMdict Dictionary Search */}
          <form onSubmit={(e) => void handleSearchDict(e)} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={dictQuery}
                onChange={(e) => setDictQuery(e.target.value)}
                placeholder="Search Japanese/English word (e.g. fire, dragon, 水)..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-white border border-zinc-200 text-xs font-medium outline-none focus:border-zinc-950"
              />
            </div>
            <button
              type="submit"
              disabled={dictLoading}
              className="px-4 min-h-[40px] rounded-xl bg-[#FFD21E] border border-zinc-950 text-zinc-950 text-xs font-extrabold shrink-0"
            >
              {dictLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Lookup'}
            </button>
          </form>

          {dictError && <div className="text-xs text-amber-800">{dictError}</div>}

          {dictResults.length > 0 && (
            <div className="rounded-2xl bg-white border border-zinc-200 divide-y divide-zinc-100 overflow-hidden">
              {dictResults.map((entry, idx) => (
                <button
                  key={`${entry.word}-${idx}`}
                  type="button"
                  onClick={() => speakJapanese(entry.word || entry.reading)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-zinc-50 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="jp-font text-sm font-extrabold text-zinc-950">
                      {entry.word}{' '}
                      <span className="text-xs font-medium text-zinc-500">({entry.reading})</span>
                    </div>
                    <div className="text-[11px] text-zinc-600 line-clamp-1">
                      {(entry.meanings || []).slice(0, 3).join('; ')}
                    </div>
                  </div>
                  <Volume2 className="w-4 h-4 text-amber-600 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {/* Element Kanji Field Guide */}
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
            {GLOSSARY_KANJI.map((k) => {
              const active = selectedKanji === k.char;
              return (
                <button
                  key={k.char}
                  type="button"
                  onClick={() => {
                    setSelectedKanji(k.char);
                    speakJapanese(k.char);
                  }}
                  className={`rounded-2xl p-2 border-2 flex flex-col items-center justify-center transition-all ${
                    active ? 'bg-[#FFD21E] border-zinc-950' : 'bg-white border-zinc-200 hover:border-zinc-950'
                  }`}
                >
                  <span className="jp-font text-2xl font-extrabold text-zinc-950 leading-none">
                    {k.char}
                  </span>
                  <span className="text-[10px] font-bold text-zinc-600 mt-1 truncate max-w-full">
                    {k.meaning}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Live Kanji Detail & Jukugo Compounds */}
          <div className="rounded-3xl bg-white border-2 border-zinc-950 p-4 space-y-2.5">
            {loadingKanji ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-zinc-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading official kanji entry...</span>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="jp-font w-14 h-14 rounded-2xl bg-[#11110E] text-[#FFD21E] text-3xl font-extrabold flex items-center justify-center shrink-0">
                      {selectedKanji}
                    </span>
                    <div className="space-y-0.5">
                      <div className="font-extrabold text-sm text-zinc-950 flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-amber-700" />
                        <span>
                          {kanjiDetail?.meanings?.slice(0, 3).join(', ') ||
                            GLOSSARY_KANJI.find((k) => k.char === selectedKanji)?.meaning}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-600">
                        Kun:{' '}
                        <span className="jp-font font-bold">
                          {kanjiDetail?.kunReadings?.length
                            ? kanjiDetail.kunReadings
                                .slice(0, 3)
                                .map((r) => r.kana)
                                .join('・')
                            : '—'}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-600">
                        On:{' '}
                        <span className="jp-font font-bold">
                          {kanjiDetail?.onReadings?.length
                            ? kanjiDetail.onReadings
                                .slice(0, 3)
                                .map((r) => r.kana)
                                .join('・')
                            : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakJapanese(selectedKanji)}
                    aria-label="Hear pronunciation"
                    className="w-9 h-9 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center shrink-0"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                {jukugoList.length > 0 && (
                  <div className="pt-2 border-t border-zinc-100 space-y-1.5">
                    <div className="text-[11px] font-extrabold text-zinc-700">
                      Compound Words (Jukugo)
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {jukugoList.map((j, idx) => (
                        <button
                          key={`${j.word}-${idx}`}
                          type="button"
                          onClick={() => speakJapanese(j.word)}
                          className="text-left rounded-xl bg-zinc-50 hover:bg-amber-50 border border-zinc-200 px-2.5 py-1.5"
                        >
                          <div className="jp-font text-xs font-extrabold text-zinc-950 truncate">
                            {j.word}
                          </div>
                          <div className="text-[10px] text-zinc-500 truncate">
                            {j.reading} · {j.meaning}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
