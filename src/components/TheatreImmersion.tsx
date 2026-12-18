import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clapperboard,
  FileText,
  Loader2,
  PenTool,
  Play,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { openSourceApi } from '../services/openSourceApi';
import type { JlptLevel, KanjiEntry, TheatreCue, TheatreTranscriptResponse } from '../types/lms';
import { speakJapanese } from '../utils/japanese';
import { LetterTracing } from './LetterTracing';

interface TheatreImmersionProps {
  masteredKanji: string[];
  onToggleMastered: (kanji: string, level: JlptLevel) => void;
  onLogStudyMinutes?: (mins: number) => void;
  layoutMode?: 'mobile' | 'desktop';
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: string | HTMLElement,
        opts: {
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: () => void;
            onStateChange?: (event: { data: number }) => void;
          };
        }
      ) => {
        getCurrentTime: () => number;
        seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
        playVideo: () => void;
        pauseVideo: () => void;
        destroy: () => void;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiLoadPromise: Promise<void> | null = null;
function loadYoutubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiLoadPromise) return ytApiLoadPromise;

  ytApiLoadPromise = new Promise((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      resolve();
    };
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(tag);
    }
  });
  return ytApiLoadPromise;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export const TheatreImmersion: React.FC<TheatreImmersionProps> = ({
  masteredKanji,
  onToggleMastered,
  onLogStudyMinutes,
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const playerMountId = useId().replace(/:/g, '_');
  const playerRef = useRef<InstanceType<NonNullable<typeof window.YT>['Player']> | null>(null);
  const activeCueRef = useRef<HTMLDivElement | null>(null);

  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [showCustomSubs, setShowCustomSubs] = useState(false);
  const [customSubtitles, setCustomSubtitles] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [transcript, setTranscript] = useState<TheatreTranscriptResponse | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [showRomaji, setShowRomaji] = useState(true);
  const [showEnglish, setShowEnglish] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);

  // Word/Kanji click inspection & stroke tracing subview
  const [lookupKanji, setLookupKanji] = useState<KanjiEntry | null>(null);
  const [lookupChar, setLookupChar] = useState<string>('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [tracingChar, setTracingChar] = useState<string | null>(null);

  // Initialize YouTube player whenever transcript.videoId changes
  useEffect(() => {
    if (!transcript?.videoId) return;
    let cancelled = false;
    let pollTimer: number | null = null;

    loadYoutubeIframeApi().then(() => {
      if (cancelled || !window.YT?.Player) return;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore cleanup errors
        }
        playerRef.current = null;
      }

      playerRef.current = new window.YT.Player(playerMountId, {
        videoId: transcript.videoId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onReady: () => {
            if (cancelled) return;
            pollTimer = window.setInterval(() => {
              try {
                const t = playerRef.current?.getCurrentTime();
                if (typeof t === 'number' && !Number.isNaN(t)) {
                  setCurrentTime(t);
                }
              } catch {
                // ignore when unmounted
              }
            }, 180);
          },
        },
      });
    });

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, [transcript?.videoId, playerMountId]);

  const activeCueIndex = useMemo(() => {
    if (!transcript?.cues.length) return -1;
    const idx = transcript.cues.findIndex(
      (c) => currentTime >= c.startSec && currentTime <= c.endSec + 0.3
    );
    if (idx !== -1) return idx;
    // Fallback to most recent cue before currentTime
    let latest = -1;
    for (let i = 0; i < transcript.cues.length; i++) {
      if (transcript.cues[i].startSec <= currentTime) latest = i;
      else break;
    }
    return latest;
  }, [transcript, currentTime]);

  useEffect(() => {
    if (autoScroll && activeCueRef.current) {
      activeCueRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [activeCueIndex, autoScroll]);

  const handleLoadVideo = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!youtubeUrl.trim()) {
      setErrorMsg('Paste a YouTube video link first.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    setLookupKanji(null);
    setLookupChar('');
    try {
      const data = await openSourceApi.transcribeTheatreVideo(
        youtubeUrl,
        showCustomSubs ? customSubtitles : undefined
      );
      setTranscript(data);
      setCurrentTime(0);
      if (onLogStudyMinutes) onLogStudyMinutes(2);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load video transcript.';
      setErrorMsg(msg);
      if (
        msg.toLowerCase().includes('srt/vtt') ||
        msg.toLowerCase().includes('no selectable youtube captions')
      ) {
        setShowCustomSubs(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSeekCue = (cue: TheatreCue) => {
    setCurrentTime(cue.startSec);
    try {
      playerRef.current?.seekTo(cue.startSec, true);
      playerRef.current?.playVideo();
    } catch {
      // player may still be initializing
    }
  };

  const handleInspectKanji = async (ch: string) => {
    try {
      playerRef.current?.pauseVideo();
    } catch {
      // ignore
    }
    setLookupChar(ch);
    setLookupLoading(true);
    setLookupKanji(null);
    try {
      const detail = await openSourceApi.getKanjiDetail(ch);
      setLookupKanji(detail);
      speakJapanese(
        detail.kunReadings[0]?.kana.replace(/[.-]/g, '') || detail.onReadings[0]?.kana || ch
      );
    } catch {
      setLookupKanji(null);
    } finally {
      setLookupLoading(false);
    }
  };

  const renderInteractiveJapaneseLine = (text: string) => {
    return Array.from(text).map((ch, idx) => {
      const isKanji = /[\u4e00-\u9faf\u3400-\u4dbf]/.test(ch);
      if (!isKanji) return <span key={idx}>{ch}</span>;
      return (
        <button
          key={idx}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void handleInspectKanji(ch);
          }}
          title={`Inspect kanji 「${ch}」`}
          className="underline decoration-[#FFD21E] decoration-2 underline-offset-4 hover:bg-[#FFF7D6] rounded px-0.5 transition-colors font-extrabold text-zinc-950"
        >
          {ch}
        </button>
      );
    });
  };

  if (tracingChar) {
    return (
      <LetterTracing
        initialChar={tracingChar}
        layoutMode={layoutMode}
        onLogStudyMinutes={onLogStudyMinutes}
        onBack={() => setTracingChar(null)}
        backLabel="Back to Theatre"
      />
    );
  }

  const activeCue = activeCueIndex >= 0 && transcript ? transcript.cues[activeCueIndex] : null;
  const isMastered = lookupKanji ? masteredKanji.includes(lookupKanji.kanji) : false;

  return (
    <div className="space-y-4">
      {/* Header + YouTube Link Loader */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-zinc-200 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-extrabold uppercase tracking-wide">
              <Sparkles className="w-3 h-3" />
              <span>Video Immersion · New</span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 mt-1 flex items-center gap-2">
              <Clapperboard className="w-5 h-5 text-amber-600" />
              <span>Japanese Theatre</span>
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Paste a single Japanese anime episode or YouTube clip link (Japanese dub supported even without CC!). Tap any kanji in a line to pause and inspect it.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleLoadVideo(e)} className="flex flex-col sm:flex-row gap-2">
          <input
            value={youtubeUrl}
            onChange={(e) => setYoutubeUrl(e.target.value)}
            placeholder="Paste YouTube episode/clip URL (https://youtu.be/...)"
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-medium outline-none focus:border-zinc-900"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2.5 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>{loading ? 'Transcribing audio...' : 'Load & Transcribe'}</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => setShowCustomSubs((v) => !v)}
            className="text-zinc-600 hover:text-zinc-950 font-semibold flex items-center gap-1"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{showCustomSubs ? 'Hide custom SRT/VTT box' : 'Paste custom SRT / VTT / lines (optional)'}</span>
          </button>
          <span className="text-zinc-400">Direct Japanese audio + CC transcription</span>
        </div>

        {showCustomSubs && (
          <textarea
            value={customSubtitles}
            onChange={(e) => setCustomSubtitles(e.target.value)}
            rows={4}
            placeholder="Paste .srt, .vtt, or Japanese/English lines here if the YouTube video has no CC track..."
            className="w-full p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-mono outline-none focus:border-zinc-900"
          />
        )}

        {errorMsg && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs font-medium text-rose-700">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Player + Synchronized Live Subtitle & Running Transcript */}
      {transcript ? (
        <div className="space-y-4">
          {/* Embedded Cinema Player */}
          <div className="bg-zinc-950 rounded-3xl overflow-hidden border border-zinc-800 shadow-lg">
            <div className="aspect-video w-full bg-black">
              <div id={playerMountId} className="w-full h-full" />
            </div>

            {/* Live Active Subtitle Stage */}
            <div className="p-4 sm:p-5 bg-white border-t border-zinc-200 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span className="font-bold text-zinc-800 truncate">{transcript.title}</span>
                <span className="shrink-0 font-mono tabular-nums">
                  {formatTime(currentTime)} ·{' '}
                  {transcript.captionSource === 'gemini-video'
                    ? 'AI Audio Dub'
                    : transcript.captionSource === 'youtube-ja'
                    ? 'JA CC'
                    : transcript.captionSource === 'youtube-translated'
                    ? `Translated (${transcript.captionLanguage})`
                    : 'Custom Subs'}
                </span>
              </div>

              {activeCue ? (
                <div className="rounded-2xl bg-[#FAF9F5] border border-zinc-200 p-3.5 space-y-1.5">
                  <div className="jp-font text-base sm:text-lg font-bold text-zinc-950 leading-relaxed">
                    {renderInteractiveJapaneseLine(activeCue.ja)}
                  </div>
                  {showRomaji && activeCue.romaji && (
                    <div className="text-xs font-semibold text-amber-700">{activeCue.romaji}</div>
                  )}
                  {showEnglish && activeCue.en && (
                    <div className="text-xs sm:text-sm text-zinc-600">{activeCue.en}</div>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap gap-1">
                      {activeCue.keywords.map((kw) => {
                        const firstKanji = Array.from(kw).find((c) => /[\u4e00-\u9faf]/.test(c));
                        return (
                          <button
                            key={kw}
                            type="button"
                            onClick={() => firstKanji && void handleInspectKanji(firstKanji)}
                            className="px-2 py-0.5 rounded-lg bg-white border border-zinc-200 text-[11px] font-bold text-zinc-800 hover:bg-[#FFD21E]"
                          >
                            {kw}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => speakJapanese(activeCue.ja)}
                      className="p-1.5 rounded-lg bg-[#FFD21E] text-zinc-950 shrink-0"
                      title="Hear Japanese line"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#FAF9F5] border border-zinc-200 p-3.5 text-xs text-zinc-500 text-center">
                  Press Play on the video or tap any line below to start synchronized subtitles.
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowRomaji((v) => !v)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold border ${
                    showRomaji ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950' : 'bg-white border-zinc-200 text-zinc-500'
                  }`}
                >
                  Romaji
                </button>
                <button
                  type="button"
                  onClick={() => setShowEnglish((v) => !v)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold border ${
                    showEnglish ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950' : 'bg-white border-zinc-200 text-zinc-500'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setAutoScroll((v) => !v)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold border ${
                    autoScroll ? 'bg-zinc-950 border-zinc-950 text-white' : 'bg-white border-zinc-200 text-zinc-500'
                  }`}
                >
                  Auto-Scroll
                </button>
              </div>
            </div>
          </div>

          {/* Running Interactive Transcript List */}
          <div className="bg-white rounded-3xl p-4 border border-zinc-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-extrabold text-zinc-900">
                Running Transcript ({transcript.cues.length} lines)
              </h3>
              <span className="text-[11px] text-zinc-500">Tap line to jump · Tap kanji to inspect</span>
            </div>

            <div className={`space-y-2 overflow-y-auto pr-1 ${isMobile ? 'max-h-72' : 'max-h-96'}`}>
              {transcript.cues.map((cue, idx) => {
                const isActive = idx === activeCueIndex;
                return (
                  <div
                    key={cue.id}
                    ref={isActive ? activeCueRef : null}
                    onClick={() => handleSeekCue(cue)}
                    className={`rounded-2xl p-3 border cursor-pointer transition-colors space-y-1 ${
                      isActive
                        ? 'bg-[#FFFDF5] border-[#FFD21E] ring-2 ring-[#FFD21E]/30'
                        : 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="jp-font text-sm font-bold text-zinc-950 leading-snug">
                        {renderInteractiveJapaneseLine(cue.ja)}
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-zinc-200 font-mono text-[10px] font-bold text-zinc-600 tabular-nums shrink-0">
                        {formatTime(cue.startSec)}
                      </span>
                    </div>
                    {showRomaji && cue.romaji && (
                      <div className="text-[11px] font-semibold text-amber-700">{cue.romaji}</div>
                    )}
                    {showEnglish && cue.en && (
                      <div className="text-xs text-zinc-600">{cue.en}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-6 border border-zinc-200 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-zinc-950 text-[#FFD21E] flex items-center justify-center mx-auto">
            <Clapperboard className="w-6 h-6" />
          </div>
          <div className="text-sm font-extrabold text-zinc-900">Ready for Immersion</div>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            Drop any Muse Asia or Japanese YouTube link above to start watching with synchronized Japanese + English subtitles and instant click-to-learn kanji cards.
          </p>
        </div>
      )}

      {/* Word / Kanji Lookup Modal */}
      {lookupChar && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-5 bg-zinc-950/35 backdrop-blur-[2px]"
          onClick={() => setLookupChar('')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl border-2 border-[#FFD21E] p-4 shadow-2xl max-h-[80vh] overflow-y-auto space-y-3"
          >
            {lookupLoading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs font-bold text-zinc-600">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Looking up 「{lookupChar}」...</span>
              </div>
            ) : lookupKanji ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-14 h-14 rounded-2xl bg-[#FFF7D6] border border-amber-300 flex items-center justify-center jp-font text-3xl font-extrabold text-zinc-950 shrink-0">
                      {lookupKanji.kanji}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-zinc-400">
                        JLPT {lookupKanji.level} · {lookupKanji.strokes} strokes
                      </div>
                      <div className="text-sm font-extrabold text-zinc-950 leading-snug">
                        {lookupKanji.meanings.slice(0, 4).join(', ')}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        speakJapanese(
                          lookupKanji.kunReadings[0]?.kana.replace(/[.-]/g, '') ||
                            lookupKanji.onReadings[0]?.kana ||
                            lookupKanji.kanji
                        )
                      }
                      className="w-9 h-9 rounded-full bg-[#FFD21E] text-zinc-950 flex items-center justify-center"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLookupChar('')}
                      className="w-9 h-9 rounded-full bg-zinc-100 text-zinc-600 flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-[#FAF9F5] p-2.5 border border-zinc-200/80">
                    <div className="text-[10px] font-extrabold text-zinc-500 uppercase">Kun'yomi</div>
                    <div className="mt-1 font-bold text-zinc-900 jp-font">
                      {lookupKanji.kunReadings.slice(0, 3).map((r) => r.kana).join('、') || '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FAF9F5] p-2.5 border border-zinc-200/80">
                    <div className="text-[10px] font-extrabold text-zinc-500 uppercase">On'yomi</div>
                    <div className="mt-1 font-bold text-zinc-900 jp-font">
                      {lookupKanji.onReadings.slice(0, 3).map((r) => r.kana).join('、') || '—'}
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const c = lookupKanji.kanji;
                      setLookupChar('');
                      setTracingChar(c);
                    }}
                    className="flex-1 min-h-[38px] px-3 py-2 rounded-xl bg-zinc-950 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    <span>Trace</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleMastered(lookupKanji.kanji, lookupKanji.level)}
                    className={`min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                      isMastered ? 'bg-emerald-600 text-white' : 'bg-[#FFD21E] text-zinc-950'
                    }`}
                  >
                    {isMastered && <Check className="w-3.5 h-3.5" />}
                    <span>{isMastered ? 'Learned' : 'Mark Learned'}</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-zinc-700">
                  No KanjiAPI entry found for 「{lookupChar}」.
                </span>
                <button
                  type="button"
                  onClick={() => setLookupChar('')}
                  className="px-3 py-1.5 rounded-xl bg-zinc-100 text-xs font-bold"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
