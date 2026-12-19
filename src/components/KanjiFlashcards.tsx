import React, { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Layers, RotateCw, Shuffle, Volume2 } from 'lucide-react';
import type { JlptLevel, KanjiEntry } from '../types/lms';
import { openSourceApi } from '../services/openSourceApi';
import { speakJapanese } from '../utils/japanese';
import { GameLevelModal, type SelectableLevel } from './GameLevelModal';

interface KanjiFlashcardsProps {
  masteredKanji: string[];
  onToggleMastered: (kanji: string, level: JlptLevel) => void;
  onLogStudyMinutes: (mins: number) => void;
  layoutMode?: 'mobile' | 'desktop';
}

const LEVELS: SelectableLevel[] = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const KanjiFlashcards: React.FC<KanjiFlashcardsProps> = ({
  masteredKanji,
  onToggleMastered,
  onLogStudyMinutes,
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const [level, setLevel] = useState<SelectableLevel>('N5');
  const [pendingLevel, setPendingLevel] = useState<SelectableLevel>('N5');
  const [showLevelModal, setShowLevelModal] = useState(true);
  const [sessionStarted, setSessionStarted] = useState(false);

  const [deck, setDeck] = useState<KanjiEntry[]>([]);
  const [loadedLevel, setLoadedLevel] = useState<SelectableLevel | null>(null);
  const [rawPool, setRawPool] = useState<KanjiEntry[]>([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [detailCache, setDetailCache] = useState<Record<string, KanjiEntry>>({});
  const [detailLoading, setDetailLoading] = useState(false);

  const startRandomizedDeck = (items: KanjiEntry[]) => {
    setDeck(shuffleArray(items));
    setIndex(0);
    setFlipped(false);
  };

  const handleConfirmLevel = async () => {
    const chosen = pendingLevel;
    setError('');
    if (loadedLevel === chosen && rawPool.length > 0) {
      setLevel(chosen);
      startRandomizedDeck(rawPool);
      setSessionStarted(true);
      setShowLevelModal(false);
      return;
    }

    setLoading(true);
    try {
      const res = await openSourceApi.getKanjiList(chosen, 150);
      setLevel(chosen);
      setLoadedLevel(chosen);
      setRawPool(res.items);
      startRandomizedDeck(res.items);
      setSessionStarted(true);
      setShowLevelModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load OpenJLPT kanji');
    } finally {
      setLoading(false);
    }
  };

  const baseCard = sessionStarted ? deck[index] : undefined;
  const enrichedCard = baseCard ? detailCache[baseCard.kanji] || baseCard : undefined;

  useEffect(() => {
    if (!baseCard) return;
    if (detailCache[baseCard.kanji]?.jukugo) return;

    let active = true;
    setDetailLoading(true);
    openSourceApi
      .getKanjiDetail(baseCard.kanji)
      .then((full) => {
        if (!active) return;
        setDetailCache((prev) => ({
          ...prev,
          [baseCard.kanji]: {
            ...baseCard,
            ...full,
            level: baseCard.level,
          },
        }));
      })
      .catch(() => {
        // Keep OpenJLPT base card if KanjiAPI lookup fails
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });

    return () => {
      active = false;
    };
  }, [baseCard, detailCache]);

  const handleNext = () => {
    if (!deck.length) return;
    setIndex((prev) => (prev + 1) % deck.length);
    setFlipped(false);
    onLogStudyMinutes(1);
  };

  const handlePrev = () => {
    if (!deck.length) return;
    setIndex((prev) => (prev - 1 + deck.length) % deck.length);
    setFlipped(false);
  };

  const handleReshuffle = () => {
    if (!deck.length) return;
    startRandomizedDeck(rawPool.length > 0 ? rawPool : deck);
  };

  // Before starting, show ONLY the clean standalone level popup (no header or lookup bar!)
  if (!sessionStarted) {
    return (
      <GameLevelModal
        standalone
        title="Kanji Flashcards"
        icon={<Layers className="w-6 h-6" />}
        levels={LEVELS}
        selectedLevel={pendingLevel}
        onSelectLevel={setPendingLevel}
        onConfirm={() => void handleConfirmLevel()}
        confirmLabel="Start Flashcards"
        loading={loading}
        error={error}
      />
    );
  }

  return (
    <div className={isMobile ? 'space-y-3' : 'space-y-4 pb-8'}>
      {/* Compact Session Bar */}
      <div className={`flex ${isMobile ? 'flex-col gap-2' : 'items-center justify-between gap-3'}`}>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPendingLevel(level);
              setError('');
              setShowLevelModal(true);
            }}
            className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200 hover:border-zinc-950 text-xs font-bold text-zinc-900 whitespace-nowrap shrink-0"
          >
            {level === 'ALL' ? 'All Levels' : `JLPT ${level}`} · Change
          </button>
          <button
            type="button"
            onClick={handleReshuffle}
            className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-xs font-semibold text-zinc-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Shuffle</span>
          </button>
        </div>

        <div className="text-xs font-medium text-zinc-500 tabular-nums">
          Card {deck.length ? index + 1 : 0} of {deck.length} · Mastered: {masteredKanji.length}
        </div>
      </div>

      {/* Flashcard Arena */}
      <div className={`relative rounded-3xl overflow-hidden ${isMobile ? 'min-h-[430px]' : 'min-h-[500px]'}`}>
        {loading ? (
          <div className="max-w-xl mx-auto h-[380px] rounded-3xl bg-white border border-zinc-200 animate-pulse p-6" />
        ) : error ? (
          <div className="max-w-xl mx-auto rounded-2xl bg-rose-50 border border-rose-200 p-5 text-center text-xs text-rose-700">
            {error}
          </div>
        ) : enrichedCard ? (
          <div className={isMobile ? 'space-y-3' : 'max-w-xl mx-auto space-y-4'}>
            {/* Rock-solid 3D Flip Card */}
            <div className="flashcard-scene">
              <div
                onClick={() => setFlipped((f) => !f)}
                className={`flashcard-card w-full ${
                  isMobile ? 'h-[370px]' : 'h-[430px]'
                } cursor-pointer ${flipped ? 'is-flipped' : ''}`}
              >
                {/* FRONT FACE */}
                <div className="flashcard-face flashcard-face-front absolute inset-0 bg-white rounded-3xl border border-zinc-200 p-5 flex flex-col justify-between shadow-sm">
                  <div className="flex items-center justify-between text-xs text-zinc-500">
                    <span className="font-semibold text-zinc-900 tabular-nums">
                      JLPT {enrichedCard.level} · {enrichedCard.strokes} strokes
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const sample =
                          enrichedCard.kunReadings[0]?.kana.replace(/[.-]/g, '') ||
                          enrichedCard.onReadings[0]?.kana ||
                          enrichedCard.kanji;
                        speakJapanese(sample);
                      }}
                      className="w-10 h-10 rounded-xl bg-zinc-100 hover:bg-[#FFD21E] text-zinc-800 flex items-center justify-center transition-colors"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="text-center my-auto">
                    <div
                      className={`jp-font font-bold text-zinc-950 select-none ${
                        isMobile ? 'text-7xl' : 'text-8xl'
                      }`}
                    >
                      {enrichedCard.kanji}
                    </div>
                    <p className="mt-4 text-xs font-medium text-zinc-400 flex items-center justify-center gap-1.5">
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Tap to reveal readings, Romaji & Jukugo</span>
                    </p>
                  </div>

                  <div className="text-center text-xs h-5">
                    {masteredKanji.includes(enrichedCard.kanji) ? (
                      <span className="text-emerald-700 font-semibold">Mastered</span>
                    ) : null}
                  </div>
                </div>

                {/* BACK FACE (scroll container is INSIDE so 3D layer never mirrors!) */}
                <div className="flashcard-face flashcard-face-back absolute inset-0 bg-white rounded-3xl border-2 border-[#FFD21E] shadow-sm overflow-hidden">
                  <div className="h-full overflow-y-auto p-5 space-y-3.5">
                    <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="jp-font text-3xl font-bold bg-[#FFD21E]/25 w-12 h-12 rounded-2xl flex items-center justify-center shrink-0">
                          {enrichedCard.kanji}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-zinc-900 capitalize leading-snug">
                            {enrichedCard.meanings.join(', ')}
                          </div>
                          <div className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                            JLPT {enrichedCard.level} · {enrichedCard.strokes} strokes
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          speakJapanese(
                            enrichedCard.kunReadings[0]?.kana.replace(/[.-]/g, '') ||
                              enrichedCard.onReadings[0]?.kana ||
                              enrichedCard.kanji
                          );
                        }}
                        className="w-9 h-9 rounded-xl bg-[#FFD21E] text-zinc-900 flex items-center justify-center shrink-0"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Kunyomi & Onyomi */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="bg-[#FAF9F5] rounded-2xl p-3 border border-zinc-200/70">
                        <div className="text-[11px] font-semibold text-zinc-500 mb-1">
                          Kun'yomi
                        </div>
                        {enrichedCard.kunReadings.length ? (
                          <div className="space-y-1">
                            {enrichedCard.kunReadings.slice(0, 3).map((r, i) => (
                              <div key={i} className="text-xs font-semibold text-zinc-900 jp-font">
                                {r.kana}{' '}
                                <span className="font-sans text-[11px] font-medium text-amber-700">
                                  ({r.romaji})
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-xs text-zinc-400">None</div>
                        )}
                      </div>

                      <div className="bg-[#FAF9F5] rounded-2xl p-3 border border-zinc-200/70">
                        <div className="text-[11px] font-semibold text-zinc-500 mb-1">
                          On'yomi
                        </div>
                        {enrichedCard.onReadings.length ? (
                          <div className="space-y-1">
                            {enrichedCard.onReadings.slice(0, 3).map((r, i) => (
                              <div key={i} className="text-xs font-semibold text-zinc-900 jp-font">
                                {r.kana}{' '}
                                <span className="font-sans text-[11px] font-medium text-amber-700">
                                  ({r.romaji})
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-xs text-zinc-400">None</div>
                        )}
                      </div>
                    </div>

                    {/* Jukugo Compounds */}
                    <div>
                      <div className="text-[11px] font-semibold text-zinc-500 mb-1.5">
                        Jukugo / Combinations {detailLoading ? '(Loading...)' : ''}
                      </div>
                      <div className="space-y-1.5">
                        {enrichedCard.jukugo && enrichedCard.jukugo.length > 0 ? (
                          enrichedCard.jukugo.map((j, idx) => (
                            <div
                              key={idx}
                              onClick={(e) => {
                                e.stopPropagation();
                                speakJapanese(j.reading);
                              }}
                              className="flex items-center justify-between gap-2 bg-[#FAF9F5] hover:bg-amber-50 px-3 py-2 rounded-xl border border-zinc-200/70 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="jp-font font-bold text-zinc-900 mr-1.5">
                                  {j.word}
                                </span>
                                <span className="jp-font text-zinc-600">{j.reading}</span>
                                <span className="text-amber-700 font-medium ml-1">
                                  [{j.romaji}]
                                </span>
                              </div>
                              <span className="text-zinc-700 font-medium text-right truncate max-w-[42%]">
                                {j.meaning}
                              </span>
                            </div>
                          ))
                        ) : (
                          <div className="text-xs text-zinc-500">
                            {enrichedCard.words.length > 0
                              ? `Related: ${enrichedCard.words.slice(0, 5).join(' · ')}`
                              : 'No compounds found.'}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Navigation Buttons (>= 44px touch targets) */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handlePrev}
                className="min-h-[44px] px-3.5 rounded-xl bg-white border border-zinc-200 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleMastered(enrichedCard.kanji, enrichedCard.level)}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  masteredKanji.includes(enrichedCard.kanji)
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-900 text-white hover:bg-zinc-800'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>
                  {masteredKanji.includes(enrichedCard.kanji) ? 'Mastered' : 'Mark Mastered'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleNext}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Level Selector Popup when reopening mid-session */}
        {showLevelModal && (
          <GameLevelModal
            title="Kanji Flashcards"
            icon={<Layers className="w-6 h-6" />}
            levels={LEVELS}
            selectedLevel={pendingLevel}
            onSelectLevel={setPendingLevel}
            onConfirm={() => void handleConfirmLevel()}
            onCancel={() => setShowLevelModal(false)}
            confirmLabel="Start Shuffled Deck"
            loading={loading}
            error={error}
          />
        )}
      </div>
    </div>
  );
};
