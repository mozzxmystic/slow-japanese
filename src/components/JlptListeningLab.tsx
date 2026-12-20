import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileCode2,
  Headphones,
  Play,
  RotateCcw,
  Turtle,
  Volume2,
  XCircle,
} from 'lucide-react';
import { getJapaneseVoice, getJapaneseVoicePlan, normalizeJapaneseForTts } from '../utils/japanese';
import {
  LISTENING_BANK,
  type ChoukaiSectionType,
  type ListeningQuestion,
} from '../data/jlptListeningBank';
import { ListeningPictureArt, PICTURE_LABELS } from './ListeningPictureArt';
import { ListeningJsonUploader } from './ListeningJsonUploader';
import {
  CHOUKAI_BLUEPRINT,
  SECTION_LABELS,
  loadCustomListeningQuestions,
  sanitizeSvgDataUrl,
  saveCustomListeningQuestions,
} from '../utils/listeningImport';
import type { JlptLevel } from '../types/lms';

interface JlptListeningLabProps {
  level: JlptLevel | 'ALL';
  onRecordQuizResult: (correct: number, total: number) => void;
  isMobile?: boolean;
}

type ListeningFilter = 'mix' | 'picture' | 'dialogue' | 'custom';

export const JlptListeningLab: React.FC<JlptListeningLabProps> = ({
  level,
  onRecordQuizResult,
  isMobile = false,
}) => {
  const [format, setFormat] = useState<ListeningFilter>('mix');
  const [sectionFilter, setSectionFilter] = useState<ChoukaiSectionType | 'ALL'>('ALL');
  const [examOnePlay, setExamOnePlay] = useState(false);
  const [count, setCount] = useState<5 | 10 | 15>(10);
  const [showUploader, setShowUploader] = useState(false);
  const [customQuestions, setCustomQuestions] = useState<ListeningQuestion[]>(() =>
    loadCustomListeningQuestions()
  );
  const [playedOnceIds, setPlayedOnceIds] = useState<Record<string, boolean>>({});
  const [session, setSession] = useState<ListeningQuestion[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [history, setHistory] = useState<{ q: ListeningQuestion; chosen: number; ok: boolean }[]>([]);
  const [finished, setFinished] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakerStatus, setSpeakerStatus] = useState('');
  const playTokenRef = useRef(0);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const gapTimerRef = useRef<number | null>(null);
  const blobUrlCacheRef = useRef<Map<string, string>>(new Map());

  const allQuestions = [...customQuestions, ...LISTENING_BANK];

  const handleImportCustom = useCallback((incoming: ListeningQuestion[]) => {
    setCustomQuestions((prev) => {
      const byId = new Map<string, ListeningQuestion>();
      prev.forEach((item) => byId.set(item.id, item));
      incoming.forEach((item) => byId.set(item.id, item));
      const next = Array.from(byId.values());
      saveCustomListeningQuestions(next);
      return next;
    });
  }, []);

  const handleDeleteCustom = useCallback((id: string) => {
    setCustomQuestions((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveCustomListeningQuestions(next);
      return next;
    });
  }, []);

  const handleClearCustom = useCallback(() => {
    setCustomQuestions([]);
    saveCustomListeningQuestions([]);
  }, []);

  useEffect(() => {
    setSectionFilter('ALL');
  }, [level]);

  useEffect(() => {
    getJapaneseVoice();
    const cache = blobUrlCacheRef.current;
    return () => {
      cache.forEach((url) => URL.revokeObjectURL(url));
      cache.clear();
    };
  }, []);

  const clearTimers = useCallback(() => {
    if (gapTimerRef.current !== null) {
      window.clearTimeout(gapTimerRef.current);
      gapTimerRef.current = null;
    }
  }, []);

  const stopAudio = useCallback(() => {
    playTokenRef.current += 1;
    clearTimers();
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause();
        activeAudioRef.current.currentTime = 0;
        activeAudioRef.current.onended = null;
        activeAudioRef.current.onerror = null;
      } catch {
        // ignore
      }
      activeAudioRef.current = null;
    }
    activeUtteranceRef.current = null;
    setIsSpeaking(false);
    setSpeakerStatus('');
    try {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        const synth = window.speechSynthesis;
        if (synth.speaking || synth.pending) {
          synth.cancel();
        }
      }
    } catch {
      // ignore
    }
  }, [clearTimers]);

  useEffect(() => {
    return () => stopAudio();
  }, [stopAudio]);

  const fetchCachedWavUrl = useCallback(
    async (
      endpoint: '/api/tts/line' | '/api/tts/dialogue',
      body: Record<string, unknown>,
      signal: AbortSignal
    ): Promise<string> => {
      const cacheKey = `${endpoint}:${JSON.stringify(body)}`;
      const cached = blobUrlCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      });
      if (!res.ok) {
        let errText = `HTTP ${res.status}`;
        try {
          const j = (await res.json()) as { error?: string };
          if (j?.error) errText = j.error;
        } catch {
          // ignore
        }
        throw new Error(errText);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      blobUrlCacheRef.current.set(cacheKey, url);
      return url;
    },
    []
  );

  const playWavUrl = useCallback(
    (url: string, playbackRate: number, token: number): Promise<void> => {
      return new Promise((resolve, reject) => {
        if (playTokenRef.current !== token) {
          resolve();
          return;
        }
        const audio = new Audio(url);
        audio.playbackRate = playbackRate;
        // Ensure pitch stays natural when slowing down to 0.72x
        (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
        activeAudioRef.current = audio;

        audio.onended = () => {
          if (activeAudioRef.current === audio) activeAudioRef.current = null;
          resolve();
        };
        audio.onerror = () => {
          if (activeAudioRef.current === audio) activeAudioRef.current = null;
          reject(new Error('Audio element failed to play WAV.'));
        };
        audio.play().catch((err) => {
          if (activeAudioRef.current === audio) activeAudioRef.current = null;
          reject(err);
        });
      });
    },
    []
  );

  const speakBrowserFallback = useCallback(
    (
      text: string,
      speaker: 'W' | 'F' | 'M' | 'N',
      rate: number,
      token: number,
      allowVoiceRetry: boolean,
      onDone: () => void,
      statusLabel?: string
    ) => {
      if (playTokenRef.current !== token) return;
      if (typeof window === 'undefined' || !window.speechSynthesis) {
        setIsSpeaking(false);
        setSpeakerStatus('Browser speech is not available on this device.');
        return;
      }
      const synth = window.speechSynthesis;
      if (synth.paused) {
        try {
          synth.resume();
        } catch {
          // ignore
        }
      }
      if (statusLabel) setSpeakerStatus(statusLabel);

      const spoken = normalizeJapaneseForTts(text);
      if (!spoken) {
        onDone();
        return;
      }

      const utt = new SpeechSynthesisUtterance(spoken);
      activeUtteranceRef.current = utt;
      const plan = getJapaneseVoicePlan(speaker);
      const jaVoice = allowVoiceRetry ? plan.voice : null;
      if (jaVoice) utt.voice = jaVoice;
      utt.lang = 'ja-JP';
      utt.rate = rate;
      utt.pitch = allowVoiceRetry
        ? plan.pitch
        : speaker === 'M'
        ? 0.65
        : speaker === 'N'
        ? 1.0
        : 1.15;

      utt.onend = () => {
        if (playTokenRef.current !== token) return;
        onDone();
      };

      utt.onerror = (event) => {
        if (playTokenRef.current !== token) return;
        const code = event?.error || 'unknown';
        if (code === 'canceled' || code === 'interrupted') return;
        if (allowVoiceRetry && jaVoice && (code === 'synthesis-failed' || code === 'voice-unavailable')) {
          speakBrowserFallback(text, speaker, rate, token, false, onDone, statusLabel);
          return;
        }
        activeUtteranceRef.current = null;
        setIsSpeaking(false);
        setSpeakerStatus(`Audio couldn't play (${code}). Tap Play Audio again.`);
      };

      try {
        synth.speak(utt);
      } catch {
        activeUtteranceRef.current = null;
        setIsSpeaking(false);
        setSpeakerStatus('Audio playback failed.');
      }
    },
    []
  );

  const playQuestionAudioBrowserFallback = useCallback(
    (q: ListeningQuestion, rate: number, token: number) => {
      const queue: { speaker: 'W' | 'F' | 'M' | 'N'; text: string; status: string }[] = q.audioLines.map(
        (line) => ({
          speaker: line.speaker,
          text: line.ja,
          status:
            line.speaker === 'M'
              ? 'Playing (Male · fallback)...'
              : line.speaker === 'N'
              ? 'Playing question...'
              : 'Playing (Female · fallback)...',
        })
      );
      if (q.kind === 'dialogue') {
        const closingQ = q.questionJa || q.prompt;
        if (closingQ) {
          queue.push({ speaker: 'N', text: closingQ, status: 'Playing question...' });
        }
      }
      let cursor = 0;
      const speakNext = () => {
        if (playTokenRef.current !== token) return;
        if (cursor >= queue.length) {
          activeUtteranceRef.current = null;
          setIsSpeaking(false);
          setSpeakerStatus('Finished — pick your answer.');
          return;
        }
        const item = queue[cursor++];
        speakBrowserFallback(
          item.text,
          item.speaker,
          rate,
          token,
          true,
          () => {
            if (playTokenRef.current !== token) return;
            gapTimerRef.current = window.setTimeout(() => {
              gapTimerRef.current = null;
              speakNext();
            }, 260);
          },
          item.status
        );
      };
      speakNext();
    },
    [speakBrowserFallback]
  );

  const playQuestionAudio = useCallback(
    (q: ListeningQuestion, rate = 1.0) => {
      stopAudio();
      const token = playTokenRef.current;
      const controller = new AbortController();
      abortRef.current = controller;

      const playbackRate = rate < 0.85 ? 0.72 : 1.0;
      setIsSpeaking(true);
      setSpeakerStatus('Loading studio voice...');

      const linesPayload = q.audioLines.map((l) => ({ speaker: l.speaker, text: l.ja }));
      const closingQ =
        q.kind === 'dialogue' || q.section === 'kadai_rikai' || q.section === 'hatsuwa_hyougen'
          ? (q.questionJa || '').trim()
          : '';
      const audioChoiceLines = (q.audioChoices || []).map(
        (choice, ci) => `${ci + 1}番。${choice}`
      );

      const isSingleLine = linesPayload.length === 1;
      const mainPromise = isSingleLine
        ? fetchCachedWavUrl(
            '/api/tts/line',
            { speaker: linesPayload[0].speaker, text: linesPayload[0].text },
            controller.signal
          )
        : fetchCachedWavUrl('/api/tts/dialogue', { lines: linesPayload }, controller.signal);

      const qPromise = closingQ
        ? fetchCachedWavUrl('/api/tts/line', { speaker: 'N', text: closingQ }, controller.signal)
        : Promise.resolve<string | null>(null);

      const choicesPromise =
        audioChoiceLines.length > 0
          ? Promise.all(
              audioChoiceLines.map((text) =>
                fetchCachedWavUrl('/api/tts/line', { speaker: 'N', text }, controller.signal)
              )
            )
          : Promise.resolve<string[]>([]);

      void (async () => {
        try {
          const [mainUrl, qUrl, choiceUrls] = await Promise.all([
            mainPromise,
            qPromise,
            choicesPromise,
          ]);
          if (playTokenRef.current !== token) return;

          const hasMale = linesPayload.some((l) => l.speaker === 'M');
          const hasFemale = linesPayload.some((l) => l.speaker !== 'M');
          setSpeakerStatus(
            hasMale && hasFemale
              ? 'Playing dialogue (Male & Female)...'
              : hasMale
              ? 'Playing (Male)...'
              : 'Playing (Female)...'
          );

          await playWavUrl(mainUrl, playbackRate, token);
          if (playTokenRef.current !== token) return;

          if (qUrl) {
            await new Promise<void>((resolve) => {
              gapTimerRef.current = window.setTimeout(() => {
                gapTimerRef.current = null;
                resolve();
              }, 650);
            });
            if (playTokenRef.current !== token) return;
            setSpeakerStatus('Playing question...');
            await playWavUrl(qUrl, playbackRate, token);
            if (playTokenRef.current !== token) return;
          }

          for (let ci = 0; ci < choiceUrls.length; ci++) {
            await new Promise<void>((resolve) => {
              gapTimerRef.current = window.setTimeout(() => {
                gapTimerRef.current = null;
                resolve();
              }, 500);
            });
            if (playTokenRef.current !== token) return;
            setSpeakerStatus(`Playing option ${ci + 1} / ${choiceUrls.length}...`);
            await playWavUrl(choiceUrls[ci], playbackRate, token);
            if (playTokenRef.current !== token) return;
          }

          setPlayedOnceIds((prev) => ({ ...prev, [q.id]: true }));
          setIsSpeaking(false);
          setSpeakerStatus('Finished — pick your answer.');
        } catch (err) {
          if (playTokenRef.current !== token || controller.signal.aborted) return;
          // Autoplay block vs server error
          if (err instanceof DOMException && err.name === 'NotAllowedError') {
            setIsSpeaking(false);
            setSpeakerStatus('Tap Play Audio to start playback.');
            return;
          }
          // Graceful fallback to browser speechSynthesis
          playQuestionAudioBrowserFallback(q, playbackRate === 0.72 ? 0.72 : 0.94, token);
        } finally {
          if (abortRef.current === controller) abortRef.current = null;
        }
      })();
    },
    [fetchCachedWavUrl, playQuestionAudioBrowserFallback, playWavUrl, stopAudio]
  );

  const playSingleLine = useCallback(
    (text: string, speaker: 'W' | 'F' | 'M' | 'N') => {
      stopAudio();
      const token = playTokenRef.current;
      const controller = new AbortController();
      abortRef.current = controller;

      setIsSpeaking(true);
      const label =
        speaker === 'M'
          ? 'Replaying (Male)...'
          : speaker === 'N'
          ? 'Replaying question...'
          : 'Replaying (Female)...';
      setSpeakerStatus('Loading voice...');

      void (async () => {
        try {
          const url = await fetchCachedWavUrl('/api/tts/line', { speaker, text }, controller.signal);
          if (playTokenRef.current !== token) return;
          setSpeakerStatus(label);
          await playWavUrl(url, 1.0, token);
          if (playTokenRef.current === token) {
            setIsSpeaking(false);
            setSpeakerStatus('');
          }
        } catch (err) {
          if (playTokenRef.current !== token || controller.signal.aborted) return;
          if (err instanceof DOMException && err.name === 'NotAllowedError') {
            setIsSpeaking(false);
            setSpeakerStatus('Tap the speaker icon again to play.');
            return;
          }
          speakBrowserFallback(
            text,
            speaker,
            0.92,
            token,
            true,
            () => {
              if (playTokenRef.current === token) {
                activeUtteranceRef.current = null;
                setIsSpeaking(false);
                setSpeakerStatus('');
              }
            },
            label
          );
        } finally {
          if (abortRef.current === controller) abortRef.current = null;
        }
      })();
    },
    [fetchCachedWavUrl, playWavUrl, speakBrowserFallback, stopAudio]
  );

  const startListening = () => {
    const filtered = allQuestions.filter((q) => {
      const levelOk = level === 'ALL' || q.level === level;
      const fmtOk =
        format === 'mix'
          ? true
          : format === 'custom'
          ? Boolean(q.isCustom)
          : q.kind === format;
      const secOk = sectionFilter === 'ALL' || q.section === sectionFilter;
      return levelOk && fmtOk && secOk;
    });
    const fallbackPool =
      filtered.length > 0
        ? filtered
        : allQuestions.filter((q) => (format === 'custom' ? Boolean(q.isCustom) : true));
    const shuffled = [...fallbackPool].sort(() => Math.random() - 0.5).slice(0, count);
    if (shuffled.length === 0) return;
    setPlayedOnceIds({});
    setSession(shuffled);
    setIdx(0);
    setChosen(null);
    setHistory([]);
    setFinished(false);
    playQuestionAudio(shuffled[0], 1.0);
  };

  const handleChoose = (optIdx: number) => {
    if (chosen !== null || !session) return;
    stopAudio();
    const q = session[idx];
    setChosen(optIdx);
    setHistory((prev) => [...prev, { q, chosen: optIdx, ok: optIdx === q.answerIndex }]);
  };

  const handleNext = () => {
    if (!session) return;
    if (idx + 1 >= session.length) {
      stopAudio();
      setFinished(true);
      const okCount = history.filter((h) => h.ok).length;
      onRecordQuizResult(okCount, session.length);
    } else {
      const nextIdx = idx + 1;
      setIdx(nextIdx);
      setChosen(null);
      playQuestionAudio(session[nextIdx], 0.94);
    }
  };

  if (session) {
    if (finished) {
      const okCount = history.filter((h) => h.ok).length;
      const pct = Math.round((okCount / session.length) * 100);
      return (
        <div className="max-w-2xl mx-auto bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200 space-y-5">
          <div className="text-center space-y-1">
            <div className="text-xs font-semibold text-zinc-500">JLPT 聴解 Listening Summary</div>
            <h2 className="text-2xl font-bold text-zinc-900 tabular-nums">
              {okCount} / {session.length} Correct ({pct}%)
            </h2>
          </div>

          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {history.map((item, i) => (
              <div
                key={`${item.q.id}-${i}`}
                className={`p-3.5 rounded-2xl border text-xs space-y-1 ${
                  item.ok ? 'bg-emerald-50/70 border-emerald-200' : 'bg-rose-50/70 border-rose-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-zinc-900 jp-font text-sm">
                    {i + 1}. {item.q.audioLines.map((l) => l.ja).join(' ')}
                  </div>
                  {item.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                </div>
                <div className="text-zinc-700">{item.q.explanation}</div>
              </div>
            ))}
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                stopAudio();
                setSession(null);
              }}
              className="flex-1 py-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-semibold text-sm"
            >
              Back
            </button>
            <button
              type="button"
              onClick={startListening}
              className="flex-1 py-3 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 font-bold text-sm flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      );
    }

    const q = session[idx];
    const hasCustomSvg = Boolean(q.customSvgOptions && q.customSvgOptions.length > 0);
    const isPic = Boolean(q.pictureOptions && q.pictureOptions.length > 0);
    const hasAudioChoices = Boolean(q.audioChoices && q.audioChoices.length > 0);
    const situationUrl = q.situationSvg ? sanitizeSvgDataUrl(q.situationSvg) : null;
    const isPlayLocked = (examOnePlay || Boolean(q.singlePlayOnly)) && Boolean(playedOnceIds[q.id]) && chosen === null;
    const sectionInfo = q.section ? SECTION_LABELS[q.section] : null;

    return (
      <div className="max-w-2xl mx-auto bg-white rounded-3xl p-4 sm:p-6 border border-zinc-200 space-y-4">
        <div className="flex items-center justify-between text-xs text-zinc-500">
          <span className="font-semibold text-zinc-900 flex items-center gap-1.5 flex-wrap">
            <Headphones className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              JLPT {q.level}
              {q.mondai ? ` · Mondai ${q.mondai}` : ''}
              {' · '}
              {sectionInfo ? sectionInfo.ja : q.kind === 'picture' ? '聴解・絵で選ぶ' : '聴解・会話'}
            </span>
          </span>
          <span className="font-mono tabular-nums shrink-0">
            Question {idx + 1} / {session.length}
          </span>
        </div>

        <div className="w-full h-2 rounded-full bg-zinc-100 overflow-hidden">
          <div
            className="h-full bg-[#FFD21E] transition-all duration-200"
            style={{ width: `${((idx + 1) / session.length) * 100}%` }}
          />
        </div>

        {/* Prompt + Audio Player Card */}
        <div className="rounded-2xl bg-[#FAF9F5] border border-zinc-200 p-4 space-y-3">
          <div className="jp-font text-sm sm:text-base font-bold text-zinc-900">{q.prompt}</div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isPlayLocked}
              onClick={() => playQuestionAudio(q, 1.0)}
              className="px-4 py-2.5 rounded-xl bg-[#FFD21E] hover:bg-amber-400 disabled:opacity-45 text-zinc-950 text-xs font-bold flex items-center gap-2 transition-colors"
            >
              <Volume2 className={`w-4 h-4 ${isSpeaking ? 'animate-pulse' : ''}`} />
              <span>{isPlayLocked ? 'Played Once' : isSpeaking ? 'Playing...' : 'Play Audio'}</span>
            </button>
            <button
              type="button"
              disabled={isPlayLocked}
              onClick={() => playQuestionAudio(q, 0.72)}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-zinc-200 hover:border-zinc-900 disabled:opacity-45 text-zinc-800 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Turtle className="w-4 h-4 text-amber-700" />
              <span>Slow 0.72x</span>
            </button>
          </div>
          {speakerStatus ? (
            <div className="text-[11px] font-semibold text-amber-800">{speakerStatus}</div>
          ) : (
            chosen === null && (
              <div className="text-[11px] text-zinc-500">
                {hasAudioChoices
                  ? 'Listen to options 1–' + (q.audioChoices?.length || 3) + ' in the audio, then pick the matching number.'
                  : 'Transcript appears after you pick an answer.'}
              </div>
            )
          )}
        </div>

        {/* Single Situation Illustration for Hatsuwa Hyougen (発話表現) */}
        {situationUrl && (
          <div className="rounded-2xl border-2 border-zinc-200 bg-[#FAF9F5] p-3 flex items-center justify-center">
            <img
              src={situationUrl}
              alt="Situation illustration"
              className="max-h-52 w-auto object-contain"
            />
          </div>
        )}

        {/* Options: Custom SVG Grid | Built-in Picture Grid | Audio-Only Numbered Cards | Text Choices */}
        {hasCustomSvg && q.customSvgOptions ? (
          <div className="grid grid-cols-2 gap-3">
            {q.customSvgOptions.map((opt, optIdx) => {
              const svgUrl = sanitizeSvgDataUrl(opt.svg);
              let cls = 'bg-white border-zinc-200 hover:border-zinc-900';
              if (chosen !== null) {
                if (optIdx === q.answerIndex) {
                  cls = 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-500/20';
                } else if (optIdx === chosen) {
                  cls = 'bg-rose-50 border-rose-500';
                } else {
                  cls = 'bg-zinc-50 border-zinc-200 opacity-55';
                }
              }
              return (
                <button
                  key={`${opt.id}-${optIdx}`}
                  type="button"
                  onClick={() => handleChoose(optIdx)}
                  className={`relative rounded-2xl border-2 p-3 sm:p-4 flex flex-col items-center justify-center gap-1.5 min-h-[132px] transition-all ${cls}`}
                >
                  <span className="absolute top-2 left-2.5 font-mono text-xs font-bold text-zinc-400">
                    {optIdx + 1}
                  </span>
                  {svgUrl ? (
                    <img src={svgUrl} alt={opt.label || `Option ${optIdx + 1}`} className="w-20 h-20 sm:w-24 sm:h-24 object-contain" />
                  ) : (
                    <span className="text-xs text-zinc-400">Option {optIdx + 1}</span>
                  )}
                  {chosen !== null && opt.label && (
                    <div className="text-xs font-bold text-zinc-900 text-center">{opt.label}</div>
                  )}
                </button>
              );
            })}
          </div>
        ) : isPic && q.pictureOptions ? (
          <div className="grid grid-cols-2 gap-3">
            {q.pictureOptions.map((picId, optIdx) => {
              const info = PICTURE_LABELS[picId];
              let cls = 'bg-white border-zinc-200 hover:border-zinc-900';
              if (chosen !== null) {
                if (optIdx === q.answerIndex) {
                  cls = 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-500/20';
                } else if (optIdx === chosen) {
                  cls = 'bg-rose-50 border-rose-500';
                } else {
                  cls = 'bg-zinc-50 border-zinc-200 opacity-55';
                }
              }
              return (
                <button
                  key={`${picId}-${optIdx}`}
                  type="button"
                  onClick={() => handleChoose(optIdx)}
                  className={`relative rounded-2xl border-2 p-3 sm:p-4 flex flex-col items-center justify-center gap-1.5 min-h-[132px] transition-all ${cls}`}
                >
                  <span className="absolute top-2 left-2.5 font-mono text-xs font-bold text-zinc-400">
                    {optIdx + 1}
                  </span>
                  <ListeningPictureArt id={picId} className="w-20 h-20 sm:w-24 sm:h-24" />
                  {chosen !== null && (
                    <div className="text-center leading-tight">
                      <div className="jp-font text-xs font-bold text-zinc-950">{info.ja}</div>
                      <div className="text-[10px] text-zinc-500">
                        {info.romaji} · {info.en}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ) : hasAudioChoices && q.audioChoices ? (
          <div className="grid grid-cols-3 gap-2.5">
            {q.audioChoices.map((choiceText, optIdx) => {
              let cls = 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-900 text-zinc-900';
              if (chosen !== null) {
                if (optIdx === q.answerIndex) {
                  cls = 'bg-emerald-50 border-emerald-600 text-emerald-950';
                } else if (optIdx === chosen) {
                  cls = 'bg-rose-50 border-rose-500 text-rose-950';
                } else {
                  cls = 'bg-zinc-50 border-zinc-200 text-zinc-400';
                }
              }
              return (
                <button
                  key={optIdx}
                  type="button"
                  onClick={() => handleChoose(optIdx)}
                  className={`rounded-2xl border-2 py-4 px-2 text-center transition-colors flex flex-col items-center justify-center gap-1 ${cls}`}
                >
                  <span className="font-mono text-lg font-extrabold">{optIdx + 1}</span>
                  {chosen !== null && (
                    <span className="jp-font text-[11px] font-semibold leading-snug">{choiceText}</span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2.5">
            {(q.textOptions || []).map((opt, optIdx) => {
              let cls = 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-900 text-zinc-900';
              if (chosen !== null) {
                if (optIdx === q.answerIndex) {
                  cls = 'bg-emerald-50 border-emerald-600 text-emerald-950';
                } else if (optIdx === chosen) {
                  cls = 'bg-rose-50 border-rose-500 text-rose-950';
                } else {
                  cls = 'bg-zinc-50 border-zinc-200 text-zinc-400';
                }
              }
              return (
                <button
                  key={optIdx}
                  type="button"
                  onClick={() => handleChoose(optIdx)}
                  className={`w-full text-left px-4 py-3.5 rounded-2xl border-2 text-sm font-semibold jp-font transition-colors ${cls}`}
                >
                  <span className="inline-block w-6 font-mono text-xs text-zinc-500">
                    {optIdx + 1}.
                  </span>
                  {opt}
                </button>
              );
            })}
          </div>
        )}

        {/* Transcript & Explanation Reveal */}
        {chosen !== null && (
          <div className="rounded-2xl bg-[#FFFDF5] border border-amber-200 p-3.5 space-y-2">
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-amber-800">
              Transcript
            </div>
            <div className="space-y-2">
              {q.audioLines.map((line, li) => (
                <div key={li} className="flex items-start justify-between gap-2 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="jp-font font-bold text-zinc-900">
                      <span className="inline-block w-6 text-amber-700 font-mono">
                        {line.speaker === 'M' ? '男:' : line.speaker === 'N' ? '問:' : '女:'}
                      </span>
                      {line.ja}
                    </div>
                    {line.en && <div className="text-zinc-500 pl-6">{line.en}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() => playSingleLine(line.ja, line.speaker)}
                    className="p-1.5 rounded-lg bg-white border border-amber-200 hover:bg-[#FFD21E] text-zinc-700 shrink-0 transition-colors"
                    title="Replay line"
                    aria-label="Replay line"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {hasAudioChoices && q.audioChoices && (
                <div className="pt-1.5 border-t border-amber-200/70 space-y-1">
                  <div className="text-[10px] font-bold text-amber-800">Audio Options</div>
                  {q.audioChoices.map((choiceText, ci) => (
                    <div key={ci} className="flex items-center justify-between gap-2 text-xs">
                      <span className={`jp-font ${ci === q.answerIndex ? 'font-bold text-emerald-800' : 'text-zinc-700'}`}>
                        {ci + 1}. {choiceText}
                      </span>
                      <button
                        type="button"
                        onClick={() => playSingleLine(choiceText, 'N')}
                        className="p-1 rounded-lg bg-white border border-amber-200 hover:bg-[#FFD21E] text-zinc-700 shrink-0"
                        aria-label={`Replay option ${ci + 1}`}
                      >
                        <Volume2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {q.explanation && (
              <div className="pt-1.5 border-t border-amber-200/70 text-xs font-medium text-zinc-800">
                {q.explanation}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => {
              stopAudio();
              setSession(null);
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-500 hover:text-zinc-900"
          >
            Exit Listening
          </button>
          {chosen !== null && (
            <button
              type="button"
              onClick={handleNext}
              className="px-6 py-2.5 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-900 font-bold text-xs"
            >
              {idx + 1 >= session.length ? 'Finish & Grade' : 'Next Question'}
            </button>
          )}
        </div>
      </div>
    );
  }

  const levelBlueprint = level === 'ALL' ? null : CHOUKAI_BLUEPRINT[level];

  return (
    <div className="space-y-4">
      <div
        className={`bg-zinc-900 text-white rounded-3xl ${
          isMobile ? 'p-5 space-y-4' : 'p-6 flex flex-row items-center justify-between gap-5'
        }`}
      >
        <div className="space-y-2.5 min-w-0">
          <div className="text-xs font-semibold text-[#FFD21E] flex items-center gap-1.5">
            <Headphones className="w-3.5 h-3.5" />
            <span>JLPT 聴解 Listening Practice</span>
          </div>
          <h2 className={`${isMobile ? 'text-lg' : 'text-2xl'} font-bold`}>
            {level === 'ALL' ? 'Mixed N5–N1 Choukai' : `JLPT ${level} Choukai`}
          </h2>
          <p className="text-xs text-zinc-300">
            Studio Japanese voices (Charon male, Kore female) across all official Choukai formats—plus your own uploaded JSON bank.
          </p>

          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {(
              [
                { id: 'mix', label: 'Mix' },
                { id: 'picture', label: '4 Pictures' },
                { id: 'dialogue', label: 'Dialogues' },
                { id: 'custom', label: `Custom (${customQuestions.length})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFormat(item.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  format === item.id
                    ? 'bg-[#FFD21E] text-zinc-950'
                    : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                }`}
              >
                {item.label}
              </button>
            ))}
            <span className="text-zinc-600 px-0.5">·</span>
            {([5, 10, 15] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setCount(cnt)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  count === cnt
                    ? 'bg-white text-zinc-950'
                    : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                }`}
              >
                {cnt} Qs
              </button>
            ))}
            <button
              type="button"
              onClick={() => setExamOnePlay((v) => !v)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                examOnePlay
                  ? 'bg-amber-500/25 text-[#FFD21E] ring-1 ring-[#FFD21E]/60'
                  : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
              }`}
            >
              {examOnePlay ? '1x Exam Mode' : 'Replay Allowed'}
            </button>
          </div>

          {levelBlueprint && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setSectionFilter('ALL')}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors ${
                  sectionFilter === 'ALL'
                    ? 'bg-zinc-100 text-zinc-900'
                    : 'bg-zinc-800/80 text-zinc-400 hover:bg-zinc-700'
                }`}
              >
                All Mondai
              </button>
              {levelBlueprint.map((m) => (
                <button
                  key={m.section}
                  type="button"
                  onClick={() => setSectionFilter(m.section)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors ${
                    sectionFilter === m.section
                      ? 'bg-zinc-100 text-zinc-900'
                      : 'bg-zinc-800/80 text-zinc-400 hover:bg-zinc-700'
                  }`}
                  title={m.visualHint}
                >
                  M{m.mondai} {m.labelJa}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={`flex ${isMobile ? 'flex-col' : 'flex-col shrink-0'} gap-2`}>
          <button
            type="button"
            onClick={startListening}
            disabled={format === 'custom' && customQuestions.length === 0}
            className={`${
              isMobile ? 'w-full justify-center' : ''
            } px-6 py-3 rounded-xl bg-[#FFD21E] hover:bg-amber-400 disabled:opacity-45 text-zinc-900 font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap transition-colors`}
          >
            <Play className="w-4 h-4 fill-zinc-900" />
            <span>Start Listening</span>
          </button>
          <button
            type="button"
            onClick={() => setShowUploader((v) => !v)}
            className={`${
              isMobile ? 'w-full justify-center' : ''
            } px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-semibold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors`}
          >
            <FileCode2 className="w-3.5 h-3.5 text-[#FFD21E]" />
            <span>{showUploader ? 'Hide JSON Editor' : 'Upload JSON Bank'}</span>
          </button>
        </div>
      </div>

      {showUploader && (
        <ListeningJsonUploader
          customQuestions={customQuestions}
          onImport={handleImportCustom}
          onDelete={handleDeleteCustom}
          onClearAll={handleClearCustom}
          onClose={() => setShowUploader(false)}
        />
      )}
    </div>
  );
};
