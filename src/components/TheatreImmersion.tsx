import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clapperboard,
  FileText,
  Loader2,
  Music,
  PenTool,
  Play,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { openSourceApi } from '../services/openSourceApi';
import type {
  JapaneseMorphToken,
  JlptLevel,
  JukugoEntry,
  KanjiEntry,
  OpenJlptVocabItem,
  TheatreCategory,
  TheatreCue,
  TheatreTranscriptResponse,
} from '../types/lms';
import { speakJapanese } from '../utils/japanese';
import { LetterTracing } from './LetterTracing';

interface TheatreImmersionProps {
  masteredKanji: string[];
  onToggleMastered: (kanji: string, level: JlptLevel) => void;
  onLogStudyMinutes?: (mins: number) => void;
  layoutMode?: 'mobile' | 'desktop';
  isActive?: boolean;
}

interface TheatreSessionMemory {
  youtubeUrl: string;
  category: TheatreCategory;
  showCustomSubs: boolean;
  customSubtitles: string;
  transcript: TheatreTranscriptResponse | null;
  currentTime: number;
  syncOffsetSec: number;
  showRomaji: boolean;
  showEnglish: boolean;
  autoScroll: boolean;
}

interface TheatreVideoPrefs {
  syncOffsetSec?: number;
  manualSync?: boolean;
}

const THEATRE_PREFS_KEY = 'kiiro_theatre_prefs_v1';

function readAllVideoPrefs(): Record<string, TheatreVideoPrefs> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(THEATRE_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getVideoPrefs(videoId: string): TheatreVideoPrefs {
  return readAllVideoPrefs()[videoId] || {};
}

function saveVideoPrefs(videoId: string, patch: TheatreVideoPrefs): void {
  if (typeof window === 'undefined' || !videoId) return;
  try {
    const all = readAllVideoPrefs();
    all[videoId] = { ...all[videoId], ...patch };
    window.localStorage.setItem(THEATRE_PREFS_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota/privacy errors
  }
}

function formatOffsetSec(sec: number): string {
  const clean = Math.round(sec * 2) / 2;
  const label = Number.isInteger(clean) ? `${clean}` : `${clean.toFixed(1)}`;
  return clean >= 0 ? `+${label}s` : `${label}s`;
}

// Preserves the active Theatre session across navigation, close-to-hub, or preview switches
// until the user reloads or closes the browser tab.
let theatreMemory: TheatreSessionMemory = {
  youtubeUrl: '',
  category: 'auto',
  showCustomSubs: false,
  customSubtitles: '',
  transcript: null,
  currentTime: 0,
  syncOffsetSec: 0,
  showRomaji: true,
  showEnglish: true,
  autoScroll: true,
};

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
        getDuration?: () => number;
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

const KANJI_CHAR_RE = /[\u4e00-\u9faf\u3400-\u4dbf]/;
const KANJI_RUN_SPLIT_RE = /([\u4e00-\u9faf\u3400-\u4dbf]+)/g;

export const TheatreImmersion: React.FC<TheatreImmersionProps> = ({
  masteredKanji,
  onToggleMastered,
  onLogStudyMinutes,
  layoutMode = 'desktop',
  isActive = true,
}) => {
  const isMobile = layoutMode === 'mobile';
  const playerMountId = useId().replace(/:/g, '_');
  const playerRef = useRef<InstanceType<NonNullable<typeof window.YT>['Player']> | null>(null);
  const transcriptListRef = useRef<HTMLDivElement | null>(null);
  const activeCueRef = useRef<HTMLDivElement | null>(null);
  const resumeTimeRef = useRef<number>(theatreMemory.currentTime);

  const [youtubeUrl, setYoutubeUrl] = useState(() => theatreMemory.youtubeUrl);
  const [category, setCategory] = useState<TheatreCategory>(() => theatreMemory.category);
  const [showCustomSubs, setShowCustomSubs] = useState(() => theatreMemory.showCustomSubs);
  const [customSubtitles, setCustomSubtitles] = useState(() => theatreMemory.customSubtitles);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [transcript, setTranscript] = useState<TheatreTranscriptResponse | null>(
    () => theatreMemory.transcript
  );

  const [currentTime, setCurrentTime] = useState(() => theatreMemory.currentTime);
  const [syncOffsetSec, setSyncOffsetSec] = useState(() => theatreMemory.syncOffsetSec);
  const [isPlayerPlaying, setIsPlayerPlaying] = useState(false);
  const [switchingMode, setSwitchingMode] = useState<'video' | 'music' | null>(null);
  const [showRomaji, setShowRomaji] = useState(() => theatreMemory.showRomaji);
  const [showEnglish, setShowEnglish] = useState(() => theatreMemory.showEnglish);
  const [autoScroll, setAutoScroll] = useState(() => theatreMemory.autoScroll);
  const [showFullTranscript, setShowFullTranscript] = useState(false);
  const [showChangeUrlBox, setShowChangeUrlBox] = useState(false);

  // Word / Jukugo / Kanji click inspection & stroke tracing subview
  const [lookupTerm, setLookupTerm] = useState<string>('');
  const [lookupMeta, setLookupMeta] = useState<{ base: string; reading: string; pos: string } | null>(null);
  const [lookupKanjiChars, setLookupKanjiChars] = useState<string[]>([]);
  const [lookupSelectedChar, setLookupSelectedChar] = useState<string>('');
  const [lookupJukugo, setLookupJukugo] = useState<(JukugoEntry & { exactMatch?: boolean })[]>([]);
  const [lookupVocab, setLookupVocab] = useState<OpenJlptVocabItem[]>([]);
  const [lookupKanji, setLookupKanji] = useState<KanjiEntry | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupCharLoading, setLookupCharLoading] = useState(false);
  const [tracingChar, setTracingChar] = useState<string | null>(null);
  const [tokensByLine, setTokensByLine] = useState<Record<string, JapaneseMorphToken[]>>({});

  // Sync state continuously to in-memory session so it survives closing Theatre or changing tabs
  useEffect(() => {
    theatreMemory = {
      youtubeUrl,
      category,
      showCustomSubs,
      customSubtitles,
      transcript,
      currentTime,
      syncOffsetSec,
      showRomaji,
      showEnglish,
      autoScroll,
    };
  }, [
    youtubeUrl,
    category,
    showCustomSubs,
    customSubtitles,
    transcript,
    currentTime,
    syncOffsetSec,
    showRomaji,
    showEnglish,
    autoScroll,
  ]);

  // Pause video gently when user leaves Theatre without destroying the loaded session
  useEffect(() => {
    if (!isActive && playerRef.current) {
      try {
        playerRef.current.pauseVideo();
      } catch {
        // ignore if player not ready
      }
    }
  }, [isActive]);

  // Initialize YouTube player whenever transcript.videoId changes
  useEffect(() => {
    if (!transcript?.videoId) return;
    let cancelled = false;
    let pollTimer: number | null = null;

    const readPlayerTime = () => {
      try {
        const t = playerRef.current?.getCurrentTime?.();
        if (typeof t === 'number' && !Number.isNaN(t)) {
          if (Math.abs(t - resumeTimeRef.current) >= 0.04) {
            resumeTimeRef.current = t;
            setCurrentTime(t);
          }
        }
      } catch {
        // ignore when player not ready
      }
    };

    const ensurePolling = () => {
      if (pollTimer !== null || cancelled) return;
      pollTimer = window.setInterval(readPlayerTime, 80);
    };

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
            if (resumeTimeRef.current > 1) {
              try {
                playerRef.current?.seekTo(resumeTimeRef.current, true);
              } catch {
                // ignore seek on restore
              }
            }
            readPlayerTime();
            ensurePolling();
          },
          onStateChange: (event?: { data?: number }) => {
            if (cancelled) return;
            if (typeof event?.data === 'number') {
              setIsPlayerPlaying(event.data === 1);
            }
            readPlayerTime();
            ensurePolling();
          },
        },
      });
    });

    return () => {
      cancelled = true;
      setIsPlayerPlaying(false);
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

  const activeCues = useMemo(() => transcript?.cues || [], [transcript]);

  // Batch morphological tokenization (kuromoji/IPADIC) for all subtitle lines
  useEffect(() => {
    const uniqueLines = Array.from(
      new Set(activeCues.map((c) => c.ja).filter((line) => line && !tokensByLine[line]))
    );
    if (uniqueLines.length === 0) return;

    let cancelled = false;
    void openSourceApi
      .tokenizeJapaneseLines(uniqueLines)
      .then((res) => {
        if (cancelled || !Array.isArray(res?.tokenized)) return;
        setTokensByLine((prev) => {
          const next = { ...prev };
          uniqueLines.forEach((line, idx) => {
            const toks = res.tokenized[idx];
            if (Array.isArray(toks) && toks.length > 0) {
              next[line] = toks;
            }
          });
          return next;
        });
      })
      .catch(() => {
        // Fallback to regex segmentation silently if offline
      });

    return () => {
      cancelled = true;
    };
  }, [activeCues, tokensByLine]);

  const effectiveTime = Math.max(0, currentTime + syncOffsetSec);

  const activeCueIndex = useMemo(() => {
    if (!activeCues.length) return -1;
    let latest = -1;
    for (let i = 0; i < activeCues.length; i++) {
      if (activeCues[i].startSec <= effectiveTime + 0.05) {
        latest = i;
      } else {
        break;
      }
    }
    if (latest === -1) return -1;
    // Clear out stale lines during long instrumental/silent gaps (> 3.5s after cue end)
    if (effectiveTime > activeCues[latest].endSec + 3.5) {
      return -1;
    }
    return latest;
  }, [activeCues, effectiveTime]);

  const upcomingCueIndex = useMemo(() => {
    if (!activeCues.length) return -1;
    const idx = activeCues.findIndex((c) => c.startSec > effectiveTime + 0.05);
    return idx >= 0 ? idx : activeCues.length - 1;
  }, [activeCues, effectiveTime]);

  useEffect(() => {
    if (!isActive || !showFullTranscript || !autoScroll) return;
    const container = transcriptListRef.current;
    const el = activeCueRef.current;
    if (!container || !el) return;
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const targetTop = container.scrollTop + (eRect.top - cRect.top) - 4;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
  }, [activeCueIndex, autoScroll, isActive, showFullTranscript]);

  const updateSyncOffset = (nextOffset: number) => {
    const rounded = Math.round(nextOffset * 2) / 2;
    setSyncOffsetSec(rounded);
    if (transcript?.videoId) {
      saveVideoPrefs(transcript.videoId, { syncOffsetSec: rounded, manualSync: true });
    }
  };

  const handleSwitchSourceMode = async (mode: 'video' | 'music') => {
    if (!transcript || switchingMode) return;
    const isCurrentlyMusic = transcript.captionSource === 'lrclib-lyrics';
    if ((mode === 'music' && isCurrentlyMusic) || (mode === 'video' && !isCurrentlyMusic)) {
      return;
    }
    setSwitchingMode(mode);
    setErrorMsg('');
    try {
      const data = await openSourceApi.transcribeTheatreVideo(
        youtubeUrl.trim() || `https://www.youtube.com/watch?v=${transcript.videoId}`,
        undefined,
        mode
      );
      setCategory(mode);
      setTranscript(data);
      const saved = getVideoPrefs(data.videoId);
      if (!saved.manualSync) {
        setSyncOffsetSec(typeof data.defaultSyncOffsetSec === 'number' ? data.defaultSyncOffsetSec : 0);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `Unable to switch to ${mode} mode.`);
    } finally {
      setSwitchingMode(null);
    }
  };

  const handleLoadVideo = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!youtubeUrl.trim()) {
      setErrorMsg('Paste a YouTube video link first.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    setLookupTerm('');
    setLookupKanji(null);
    try {
      const data = await openSourceApi.transcribeTheatreVideo(
        youtubeUrl,
        showCustomSubs ? customSubtitles : undefined,
        category
      );
      const saved = getVideoPrefs(data.videoId);
      const defaultOffset =
        typeof data.defaultSyncOffsetSec === 'number' ? data.defaultSyncOffsetSec : 0;
      resumeTimeRef.current = 0;
      setTranscript(data);
      setCurrentTime(0);
      setSyncOffsetSec(
        saved.manualSync && typeof saved.syncOffsetSec === 'number'
          ? saved.syncOffsetSec
          : defaultOffset
      );
      setShowFullTranscript(false);
      setShowChangeUrlBox(false);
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
    const targetPlayerTime = Math.max(0, cue.startSec - syncOffsetSec);
    resumeTimeRef.current = targetPlayerTime;
    setCurrentTime(targetPlayerTime);
    try {
      playerRef.current?.seekTo(targetPlayerTime, true);
      playerRef.current?.playVideo();
    } catch {
      // player may still be initializing
    }
  };

  const loadSingleKanjiDetail = async (ch: string) => {
    setLookupSelectedChar(ch);
    setLookupCharLoading(true);
    try {
      const detail = await openSourceApi.getKanjiDetail(ch);
      setLookupKanji(detail);
    } catch {
      setLookupKanji(null);
    } finally {
      setLookupCharLoading(false);
    }
  };

  const handleInspectTerm = async (rawTerm: string, morph?: JapaneseMorphToken) => {
    const trimmed = rawTerm.trim();
    if (!trimmed) return;

    try {
      playerRef.current?.pauseVideo();
    } catch {
      // ignore
    }

    const searchTarget = morph?.base?.trim() || trimmed;
    const kanjiChars = Array.from(searchTarget).filter((c) => KANJI_CHAR_RE.test(c));
    const uniqueKanji = Array.from(new Set(kanjiChars));
    const primaryKanjiRun = searchTarget.match(/[\u4e00-\u9faf\u3400-\u4dbf]+/)?.[0] || searchTarget;
    const isCompound = kanjiChars.length > 1 || Array.from(searchTarget).length > 1;
    const vocabQuery = morph?.base ? morph.base : primaryKanjiRun;

    setLookupTerm(trimmed);
    setLookupMeta(
      morph
        ? { base: morph.base, reading: morph.reading, pos: morph.pos }
        : null
    );
    setLookupKanjiChars(uniqueKanji);
    setLookupSelectedChar(uniqueKanji[0] || '');
    setLookupJukugo([]);
    setLookupVocab([]);
    setLookupKanji(null);
    setLookupLoading(true);
    speakJapanese(morph?.reading || trimmed);

    try {
      const [jukugoRes, vocabRes, detailRes] = await Promise.all([
        uniqueKanji.length > 0
          ? openSourceApi.getJukugo(primaryKanjiRun).catch(() => ({ items: [] }))
          : Promise.resolve({ items: [] }),
        isCompound
          ? openSourceApi.getVocab('ALL', vocabQuery, 8, 0).catch(() => ({ items: [] }))
          : Promise.resolve({ items: [] }),
        uniqueKanji[0]
          ? openSourceApi.getKanjiDetail(uniqueKanji[0]).catch(() => null)
          : Promise.resolve(null),
      ]);

      setLookupJukugo(jukugoRes.items || []);
      setLookupVocab(vocabRes.items || []);
      setLookupKanji(detailRes);
    } finally {
      setLookupLoading(false);
    }
  };

  // Render real Japanese morphological words (kuromoji/IPADIC) so accidental 3-kanji
  // collisions like "教室食べる" / "教室食べて" split cleanly into "教室" + "食べる/食べて".
  const renderInteractiveJapaneseLine = (text: string) => {
    const morphs = tokensByLine[text];
    if (morphs && morphs.length > 0) {
      return morphs.map((tok, idx) => {
        if (!tok.isClickable) return <span key={idx}>{tok.surface}</span>;
        const showBase = tok.base && tok.base !== tok.surface;
        const title = showBase
          ? `Inspect 「${tok.surface}」 (base: ${tok.base} · ${tok.reading})`
          : `Inspect 「${tok.surface}」 (${tok.reading})`;
        return (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleInspectTerm(tok.surface, tok);
            }}
            title={title}
            className="underline decoration-[#FFD21E] decoration-2 underline-offset-4 hover:bg-[#FFF7D6] rounded px-0.5 transition-colors font-extrabold text-zinc-950"
          >
            {tok.surface}
          </button>
        );
      });
    }

    const segments = text.split(KANJI_RUN_SPLIT_RE).filter(Boolean);
    return segments.map((seg, idx) => {
      const isKanjiRun = KANJI_CHAR_RE.test(seg);
      if (!isKanjiRun) return <span key={idx}>{seg}</span>;
      const isMulti = Array.from(seg).length > 1;
      return (
        <button
          key={idx}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void handleInspectTerm(seg);
          }}
          title={
            isMulti
              ? `Inspect Jukugo / compound 「${seg}」`
              : `Inspect kanji 「${seg}」`
          }
          className="underline decoration-[#FFD21E] decoration-2 underline-offset-4 hover:bg-[#FFF7D6] rounded px-0.5 transition-colors font-extrabold text-zinc-950"
        >
          {seg}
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

  const activeCue = activeCueIndex >= 0 ? activeCues[activeCueIndex] || null : null;
  const upcomingCue = !activeCue && upcomingCueIndex >= 0 ? activeCues[upcomingCueIndex] || null : null;
  const displayCue = activeCue || upcomingCue;
  const isShowingUpcoming = !activeCue && Boolean(upcomingCue);
  const prevCueBeforeUpcoming =
    isShowingUpcoming && upcomingCueIndex > 0 ? activeCues[upcomingCueIndex - 1] || null : null;
  const gapBeforeUpcomingSec =
    prevCueBeforeUpcoming && upcomingCue ? upcomingCue.startSec - prevCueBeforeUpcoming.endSec : 0;
  const isIntroWait = isShowingUpcoming && upcomingCueIndex === 0;
  const isBridgeWait = isShowingUpcoming && upcomingCueIndex > 0 && gapBeforeUpcomingSec >= 7;
  const showWaitingIndicator = isIntroWait || isBridgeWait;
  const secUntilNextCue = showWaitingIndicator && upcomingCue ? Math.max(0, upcomingCue.startSec - effectiveTime) : 0;
  const isCountdownActive = showWaitingIndicator && secUntilNextCue <= 3.6;
  const visibleDots = !showWaitingIndicator
    ? 0
    : !isCountdownActive
    ? 3
    : secUntilNextCue > 2.4
    ? 3
    : secUntilNextCue > 1.2
    ? 2
    : secUntilNextCue > 0.15
    ? 1
    : 0;
  const isMastered = lookupKanji ? masteredKanji.includes(lookupKanji.kanji) : false;
  const isMusicSource = transcript?.captionSource === 'lrclib-lyrics';

  const renderUrlLoaderBox = (isSwitchBox: boolean) => (
    <div className="bg-white rounded-3xl p-4 sm:p-5 border border-zinc-200 space-y-3">
      {!isSwitchBox ? (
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
            Paste a Japanese song, anime episode, or podcast YouTube link. Songs sync with official Lyrics API; anime &amp; video dubs use Gemini 3.5 Flash Lite.
          </p>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-zinc-900 flex items-center gap-1.5">
            <Clapperboard className="w-4 h-4 text-amber-600" />
            <span>Switch Song or Video</span>
          </span>
          <button
            type="button"
            onClick={() => setShowChangeUrlBox(false)}
            className="text-xs font-bold text-zinc-500 hover:text-zinc-950 px-2.5 py-1 rounded-lg bg-zinc-100"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Category Switch: Auto / Music (Lyrics API) / Movie & Anime (Gemini 3.5 Flash) */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'auto', label: 'Auto Detect' },
            { id: 'music', label: 'Music / Song (Lyrics API)' },
            { id: 'video', label: 'Anime / Movie / Podcast (Gemini)' },
          ] as { id: TheatreCategory; label: string }[]
        ).map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
              category === cat.id
                ? 'bg-zinc-950 border-zinc-950 text-white'
                : 'bg-[#FAF9F5] border-zinc-200 text-zinc-600 hover:border-zinc-400'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <form onSubmit={(e) => void handleLoadVideo(e)} className="flex flex-col sm:flex-row gap-2">
        <input
          value={youtubeUrl}
          onChange={(e) => setYoutubeUrl(e.target.value)}
          placeholder="Paste YouTube song/episode URL (https://youtu.be/...)"
          className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-medium outline-none focus:border-zinc-900"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2.5 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          <span>{loading ? 'Loading...' : 'Load & Transcribe'}</span>
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <button
          type="button"
          onClick={() => setShowCustomSubs((v) => !v)}
          className="text-zinc-600 hover:text-zinc-950 font-semibold flex items-center gap-1"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>{showCustomSubs ? 'Hide custom SRT/VTT box' : 'Paste custom SRT / VTT (optional)'}</span>
        </button>
      </div>

      {showCustomSubs && (
        <textarea
          value={customSubtitles}
          onChange={(e) => setCustomSubtitles(e.target.value)}
          rows={3}
          placeholder="Paste .srt, .vtt, or lines here..."
          className="w-full p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-mono outline-none focus:border-zinc-900"
        />
      )}

      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      {/* Before any video is loaded, show only the loader card (Ready for Immersion section removed) */}
      {!transcript && renderUrlLoaderBox(false)}

      {/* Once loaded: Player + Single/Scrollable Subtitle Switch right at the top, URL switcher tucked UNDER */}
      {transcript && (
        <div className="space-y-3">
          <div className="bg-zinc-950 rounded-3xl overflow-hidden border border-zinc-800 shadow-lg">
            {/* Embedded Cinema Player */}
            <div className="aspect-video w-full bg-black">
              <div id={playerMountId} className="w-full h-full" />
            </div>

            {/* Unified Subtitle Stage (Single Live Card <-> Scrollable Full List Switch) */}
            <div className="p-3.5 sm:p-4 bg-white border-t border-zinc-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span className="font-bold text-zinc-800 truncate">{transcript.title}</span>
                <span className="shrink-0 font-mono tabular-nums">
                  {formatTime(currentTime)} ·{' '}
                  {transcript.captionSource === 'lrclib-lyrics'
                    ? 'Lyrics API'
                    : transcript.captionSource === 'gemini-video'
                    ? 'Gemini 3.5'
                    : transcript.captionSource === 'youtube-ja'
                    ? 'JA CC'
                    : transcript.captionSource === 'youtube-translated'
                    ? `Translated (${transcript.captionLanguage})`
                    : 'Custom Subs'}
                </span>
              </div>

              {/* SWITCH POSITION: Either Single Live Line OR Full Scrollable Transcript */}
              {!showFullTranscript ? (
                displayCue ? (
                  <div
                    className={`rounded-2xl border p-3.5 transition-all duration-500 ${
                      isShowingUpcoming
                        ? 'bg-[#FAF9F5] border-zinc-200'
                        : 'bg-[#FFFDF5] border-[#FFD21E]/70'
                    }`}
                  >
                    {/* Ambient yellow + white equalizer & 3-dot lead-in (intro & long instrumental bridges only) */}
                    <div
                      aria-hidden={!showWaitingIndicator}
                      className={`overflow-hidden transition-all duration-500 ease-out ${
                        showWaitingIndicator
                          ? 'max-h-10 opacity-100 mb-2'
                          : 'max-h-0 opacity-0 mb-0 pointer-events-none'
                      }`}
                    >
                      <div className="inline-flex items-center gap-3 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#FFF7D6] via-white to-[#FFF7D6] border border-amber-200/80">
                        <div className="flex items-end gap-[3px] h-4">
                          {[
                            { h: 'h-2.5', dur: '0.92s', delay: '0s', tone: 'from-[#FFD21E] to-white' },
                            { h: 'h-4', dur: '0.78s', delay: '0.16s', tone: 'from-amber-400 to-[#FFF7D6]' },
                            { h: 'h-3.5', dur: '1.08s', delay: '0.32s', tone: 'from-[#FFD21E] to-white' },
                            { h: 'h-4', dur: '0.84s', delay: '0.12s', tone: 'from-amber-400 to-[#FFF7D6]' },
                            { h: 'h-2.5', dur: '1.02s', delay: '0.26s', tone: 'from-[#FFD21E] to-white' },
                          ].map((bar, barIdx) => (
                            <span
                              key={barIdx}
                              style={
                                {
                                  '--eq-dur': bar.dur,
                                  '--eq-delay': bar.delay,
                                } as React.CSSProperties
                              }
                              className={`w-[3px] ${bar.h} rounded-full bg-gradient-to-t ${bar.tone} theatre-eq-bar ${
                                isPlayerPlaying && showWaitingIndicator ? 'is-playing' : ''
                              }`}
                            />
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {[0, 1, 2].map((dotIdx) => {
                            const lit = dotIdx < visibleDots;
                            return (
                              <span
                                key={dotIdx}
                                className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ease-out ${
                                  !lit
                                    ? 'opacity-0 scale-0'
                                    : isCountdownActive
                                    ? 'opacity-100 scale-100 bg-[#FFD21E] ring-2 ring-amber-300/60'
                                    : 'opacity-65 scale-90 bg-amber-300'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`space-y-1.5 transition-opacity duration-500 ${
                        isShowingUpcoming ? 'opacity-75' : 'opacity-100'
                      }`}
                    >
                      <div className="jp-font text-base sm:text-lg font-bold text-zinc-950 leading-relaxed">
                        {renderInteractiveJapaneseLine(displayCue.ja)}
                      </div>
                      {showRomaji && displayCue.romaji && (
                        <div className="text-xs font-semibold text-amber-700">{displayCue.romaji}</div>
                      )}
                      {showEnglish && displayCue.en && (
                        <div className="text-xs sm:text-sm text-zinc-600">{displayCue.en}</div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap gap-1">
                        {displayCue.keywords.map((kw) => (
                          <button
                            key={kw}
                            type="button"
                            onClick={() => void handleInspectTerm(kw)}
                            className="px-2 py-0.5 rounded-lg bg-white border border-zinc-200 text-[11px] font-bold text-zinc-800 hover:bg-[#FFD21E]"
                          >
                            {kw}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => speakJapanese(displayCue.ja)}
                        className="p-1.5 rounded-lg bg-[#FFD21E] text-zinc-950 shrink-0"
                        title="Hear Japanese line"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : null
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-500 px-0.5">
                    <span className="font-bold text-zinc-800">
                      All Lines ({activeCues.length})
                    </span>
                    <span>Tap line to jump · Tap kanji to inspect</span>
                  </div>
                  <div
                    ref={transcriptListRef}
                    className={`space-y-2 overflow-y-auto pr-1 pb-28 ${isMobile ? 'max-h-56' : 'max-h-72'}`}
                  >
                    {activeCues.map((cue, idx) => {
                      const isActiveCue = idx === activeCueIndex;
                      return (
                        <div
                          key={cue.id}
                          ref={isActiveCue ? activeCueRef : null}
                          onClick={() => handleSeekCue(cue)}
                          className={`rounded-2xl p-3 border cursor-pointer transition-colors space-y-1 ${
                            isActiveCue
                              ? 'bg-[#FFFDF5] border-[#FFD21E] ring-2 ring-[#FFD21E]/30'
                              : 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-900'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="jp-font text-sm font-bold text-zinc-950 leading-snug">
                              {renderInteractiveJapaneseLine(cue.ja)}
                            </div>
                            <span className="px-2 py-0.5 rounded-md bg-white border border-zinc-200 font-mono text-[10px] font-bold text-zinc-600 tabular-nums shrink-0">
                              {formatTime(Math.max(0, cue.startSec - syncOffsetSec))}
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
              )}

              {/* Unified Controls Strip */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowFullTranscript((v) => !v)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-extrabold border ${
                    showFullTranscript
                      ? 'bg-zinc-950 border-zinc-950 text-white'
                      : 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                  }`}
                >
                  {showFullTranscript ? 'Hide' : `Show All (${activeCues.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setShowRomaji((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    showRomaji ? 'bg-[#FFF7D6] border-amber-400 text-zinc-950' : 'bg-white border-zinc-200 text-zinc-500'
                  }`}
                >
                  Romaji
                </button>
                <button
                  type="button"
                  onClick={() => setShowEnglish((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    showEnglish ? 'bg-[#FFF7D6] border-amber-400 text-zinc-950' : 'bg-white border-zinc-200 text-zinc-500'
                  }`}
                >
                  English
                </button>
                {showFullTranscript && (
                  <button
                    type="button"
                    onClick={() => setAutoScroll((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      autoScroll ? 'bg-zinc-950 border-zinc-950 text-white' : 'bg-white border-zinc-200 text-zinc-500'
                    }`}
                  >
                    Auto-Scroll
                  </button>
                )}

                <div className="flex items-center gap-0.5 ml-auto bg-[#FAF9F5] border border-zinc-200 rounded-lg px-1 py-0.5 text-[10px] font-bold text-zinc-700">
                  <button
                    type="button"
                    onClick={() => updateSyncOffset(syncOffsetSec - 1)}
                    className="px-1.5 py-0.5 rounded hover:bg-zinc-200"
                    title="Shift subtitles 1s earlier"
                  >
                    -1s
                  </button>
                  <span className="px-1.5 py-0.5 text-zinc-500 tabular-nums select-none">
                    Sync {formatOffsetSec(syncOffsetSec)}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateSyncOffset(syncOffsetSec + 1)}
                    className="px-1.5 py-0.5 rounded hover:bg-zinc-200"
                    title="Shift subtitles 1s later"
                  >
                    +1s
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  disabled={switchingMode !== null}
                  onClick={() => void handleSwitchSourceMode('video')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 transition-colors disabled:opacity-60 ${
                    !isMusicSource
                      ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                      : 'bg-white border-zinc-200 text-zinc-600 hover:border-zinc-900'
                  }`}
                >
                  {switchingMode === 'video' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Clapperboard className="w-3.5 h-3.5" />
                  )}
                  <span>Video</span>
                </button>
                <button
                  type="button"
                  disabled={switchingMode !== null}
                  onClick={() => void handleSwitchSourceMode('music')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 transition-colors disabled:opacity-60 ${
                    isMusicSource
                      ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                      : 'bg-white border-zinc-200 text-zinc-600 hover:border-zinc-900'
                  }`}
                >
                  {switchingMode === 'music' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Music className="w-3.5 h-3.5" />
                  )}
                  <span>Music</span>
                </button>
              </div>
              {errorMsg && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-medium text-rose-700">
                  {errorMsg}
                </div>
              )}
            </div>
          </div>

          {/* UNDER the playing video: Change Movie / Song button & expandable URL form */}
          {!showChangeUrlBox ? (
            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={() => setShowChangeUrlBox(true)}
                className="w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-[#FFFDF5] border border-zinc-200 text-xs font-extrabold text-zinc-800 flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <Clapperboard className="w-4 h-4 text-amber-600" />
                <span>Change the Movie / Song</span>
              </button>
            </div>
          ) : (
            renderUrlLoaderBox(true)
          )}
        </div>
      )}

      {/* Compound Jukugo + Kanji Lookup Modal */}
      {lookupTerm && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-zinc-950/35 backdrop-blur-[2px]"
          onClick={() => setLookupTerm('')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border-2 border-[#FFD21E] p-4 shadow-2xl max-h-[82vh] overflow-y-auto space-y-3.5"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase tracking-wide text-amber-700">
                  {lookupKanjiChars.length > 1 ? 'Jukugo & Kanji Lookup' : 'Word & Kanji Lookup'}
                </div>
                <div className="jp-font text-xl font-extrabold text-zinc-950 break-words">
                  {lookupTerm}
                </div>
                {lookupMeta && (lookupMeta.base !== lookupTerm || lookupMeta.reading) && (
                  <div className="text-[11px] font-semibold text-zinc-600 mt-0.5 flex flex-wrap items-center gap-1.5">
                    {lookupMeta.base !== lookupTerm && (
                      <span className="jp-font text-amber-800 font-bold">
                        Base: {lookupMeta.base}
                      </span>
                    )}
                    {lookupMeta.reading && (
                      <span className="jp-font text-zinc-500">{lookupMeta.reading}</span>
                    )}
                    {lookupMeta.pos && lookupMeta.pos !== 'other' && (
                      <span className="uppercase text-[10px] text-zinc-400">{lookupMeta.pos}</span>
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => speakJapanese(lookupTerm)}
                  title="Hear full phrase"
                  className="w-9 h-9 rounded-full bg-[#FFD21E] text-zinc-950 flex items-center justify-center"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLookupTerm('')}
                  title="Close"
                  className="w-9 h-9 rounded-full bg-zinc-100 text-zinc-600 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {lookupLoading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs font-bold text-zinc-600">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Looking up 「{lookupTerm}」...</span>
              </div>
            ) : (
              <>
                {/* Compound Jukugo / OpenJLPT Word Matches */}
                {(lookupVocab.length > 0 || lookupJukugo.length > 0) && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-extrabold text-zinc-500 uppercase">
                      {lookupKanjiChars.length > 1 ? 'Compound / Jukugo Matches' : 'Word Matches'}
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                      {lookupVocab.slice(0, 4).map((v) => (
                        <div
                          key={v.id}
                          className="rounded-xl bg-[#FFFDF5] border border-amber-300 px-3 py-2 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-1.5">
                              <span className="jp-font text-sm font-extrabold text-zinc-950">
                                {v.word}
                              </span>
                              {v.reading && (
                                <span className="jp-font text-xs font-bold text-amber-700">
                                  {v.reading}
                                </span>
                              )}
                              {v.romaji && (
                                <span className="text-[11px] font-semibold text-zinc-500">
                                  [{v.romaji}]
                                </span>
                              )}
                              <span className="px-1.5 py-0.5 rounded bg-zinc-950 text-white text-[9px] font-bold">
                                {v.level}
                              </span>
                            </div>
                            <div className="text-xs text-zinc-700 mt-0.5">
                              {v.meanings.join(', ')}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => speakJapanese(v.reading || v.word)}
                            className="w-7 h-7 rounded-lg bg-[#FFD21E] text-zinc-950 flex items-center justify-center shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}

                      {lookupJukugo
                        .filter((j) => !lookupVocab.some((v) => v.word === j.word && v.reading === j.reading))
                        .slice(0, 6)
                        .map((j, idx) => (
                          <div
                            key={`${j.word}-${j.reading}-${idx}`}
                            className={`rounded-xl border px-3 py-2 flex items-start justify-between gap-2 ${
                              j.exactMatch
                                ? 'bg-[#FFFDF5] border-amber-300'
                                : 'bg-[#FAF9F5] border-zinc-200'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-baseline gap-1.5">
                                <span className="jp-font text-sm font-extrabold text-zinc-950">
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
                              className="w-7 h-7 rounded-lg bg-white border border-zinc-200 hover:bg-[#FFD21E] text-zinc-800 flex items-center justify-center shrink-0"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* Individual Kanji Character Selector Pills (when multi-kanji) */}
                {lookupKanjiChars.length > 0 && (
                  <div className="space-y-2 pt-1 border-t border-zinc-100">
                    {lookupKanjiChars.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-extrabold uppercase text-zinc-400">
                          Kanji in phrase:
                        </span>
                        {lookupKanjiChars.map((ch) => {
                          const active = lookupSelectedChar === ch;
                          const learned = masteredKanji.includes(ch);
                          return (
                            <button
                              key={ch}
                              type="button"
                              onClick={() => void loadSingleKanjiDetail(ch)}
                              className={`px-2.5 py-1 rounded-xl border text-xs font-extrabold jp-font flex items-center gap-1 transition-colors ${
                                active
                                  ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                                  : 'bg-[#FAF9F5] border-zinc-200 text-zinc-800 hover:border-zinc-900'
                              }`}
                            >
                              <span>{ch}</span>
                              {learned && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {lookupCharLoading ? (
                      <div className="py-4 flex items-center justify-center gap-2 text-xs text-zinc-500">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Loading 「{lookupSelectedChar}」...</span>
                      </div>
                    ) : lookupKanji ? (
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-12 h-12 rounded-2xl bg-[#FFF7D6] border border-amber-300 flex items-center justify-center jp-font text-2xl font-extrabold text-zinc-950 shrink-0">
                              {lookupKanji.kanji}
                            </div>
                            <div className="min-w-0">
                              <div className="text-[11px] font-bold text-zinc-400">
                                JLPT {lookupKanji.level} · {lookupKanji.strokes} strokes
                              </div>
                              <div className="text-xs sm:text-sm font-extrabold text-zinc-950 leading-snug">
                                {lookupKanji.meanings.slice(0, 4).join(', ')}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              speakJapanese(
                                lookupKanji.kunReadings[0]?.kana.replace(/[.-]/g, '') ||
                                  lookupKanji.onReadings[0]?.kana ||
                                  lookupKanji.kanji
                              )
                            }
                            className="w-8 h-8 rounded-full bg-zinc-100 hover:bg-[#FFD21E] text-zinc-800 flex items-center justify-center shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div className="rounded-xl bg-[#FAF9F5] p-2.5 border border-zinc-200/80">
                            <div className="text-[10px] font-extrabold text-zinc-500 uppercase">
                              Kun'yomi
                            </div>
                            <div className="mt-1 font-bold text-zinc-900 jp-font">
                              {lookupKanji.kunReadings.slice(0, 3).map((r) => r.kana).join('、') || '—'}
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#FAF9F5] p-2.5 border border-zinc-200/80">
                            <div className="text-[10px] font-extrabold text-zinc-500 uppercase">
                              On'yomi
                            </div>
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
                              setLookupTerm('');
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
                      </div>
                    ) : (
                      <div className="text-xs text-zinc-500">
                        No individual KanjiAPI entry found for 「{lookupSelectedChar}」.
                      </div>
                    )}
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
