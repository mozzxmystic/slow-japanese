import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Mic,
  RotateCcw,
  Square,
  Volume2,
  AlertCircle,
} from 'lucide-react';
import { openSourceApi } from '../services/openSourceApi';
import { speakJapanese } from '../utils/japanese';
import { FuriganaText } from './FuriganaText';
import { SentenceRomaji } from './SentenceRomaji';

export interface SpeakingPromptItem {
  id: string;
  ja: string;
  furigana?: string;
  en?: string;
  label?: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function katakanaToHiragana(str: string): string {
  return str.replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

function stripPunctuation(str: string): string {
  return str.replace(/[\s　。、．，！？!?「」『』（）()【】\[\]・〜～~ー―….,'"`\-_:;]/g, '');
}

/** Extracts plain Hiragana reading from furigana markup like `{私|わたし}は{学生|がくせい}です。` */
function furiganaToReading(input: string): string {
  const replaced = input.replace(/\{[^|{}]+\|([^{}]+)\}/g, '$1');
  return stripPunctuation(katakanaToHiragana(replaced));
}

/** Soft-normalizes spoken Japanese particle variants (e.g. は/わ, へ/え, を/お) for fair ASR scoring */
function phoneticNormalize(kana: string): string {
  return kana
    .replace(/ぢ/g, 'じ')
    .replace(/づ/g, 'ず')
    .replace(/を/g, 'お');
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function similarityPercent(target: string, spoken: string): number {
  if (!target || !spoken) return 0;
  const maxLen = Math.max(target.length, spoken.length);
  const dist = levenshteinDistance(target, spoken);
  return Math.max(0, Math.round(((maxLen - dist) / maxLen) * 100));
}

interface SpeakingResult {
  transcript: string;
  spokenReading: string;
  targetReading: string;
  score: number;
  status: 'pass' | 'close' | 'retry';
}

interface SpeakingPracticeCardProps {
  items: SpeakingPromptItem[];
  title?: string;
  lessonKey?: string;
}

export const SpeakingPracticeCard: React.FC<SpeakingPracticeCardProps> = ({
  items,
  title = 'Latihan Bicara (Speaking Check)',
  lessonKey = '',
}) => {
  const [index, setIndex] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [result, setResult] = useState<SpeakingResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [passedIds, setPassedIds] = useState<Record<string, number>>({});

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const readingCacheRef = useRef<Map<string, string>>(new Map());
  const supported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  // Reset cursor smoothly when grammar section changes
  useEffect(() => {
    setIndex(0);
    setResult(null);
    setInterimText('');
    setErrorMsg('');
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, [lessonKey]);

  // Stop active mic cleanly on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const safeIndex = Math.min(index, Math.max(0, items.length - 1));
  const current = items[safeIndex];

  const getHiraganaReading = useCallback(async (rawText: string, furigana?: string): Promise<string> => {
    if (furigana && furigana.includes('{')) {
      return furiganaToReading(furigana);
    }
    const cleanSurface = stripPunctuation(rawText);
    if (!cleanSurface) return '';
    // Pure kana already? Skip network call!
    if (/^[\u3040-\u30ff]+$/.test(cleanSurface)) {
      return katakanaToHiragana(cleanSurface);
    }
    const cached = readingCacheRef.current.get(cleanSurface);
    if (cached) return cached;

    try {
      const { tokenized } = await openSourceApi.tokenizeJapaneseLines([rawText]);
      const tokens = tokenized?.[0] || [];
      const joined = tokens.map((t) => t.reading || t.surface).join('');
      const normalized = stripPunctuation(katakanaToHiragana(joined || cleanSurface));
      readingCacheRef.current.set(cleanSurface, normalized);
      return normalized;
    } catch {
      return katakanaToHiragana(cleanSurface);
    }
  }, []);

  const evaluateAlternatives = useCallback(
    async (alternatives: string[], prompt: SpeakingPromptItem) => {
      setEvaluating(true);
      setErrorMsg('');
      try {
        const targetReading = await getHiraganaReading(prompt.ja, prompt.furigana);
        const targetCleanJa = stripPunctuation(katakanaToHiragana(prompt.ja));
        const targetPhon = phoneticNormalize(targetReading);

        let bestScore = -1;
        let bestTranscript = alternatives[0] || '';
        let bestSpokenReading = '';

        for (const alt of alternatives) {
          const cleanAlt = stripPunctuation(katakanaToHiragana(alt));
          if (!cleanAlt) continue;

          // Score directly against Kanji surface first (in case browser output matches exact kanji!)
          const directSurfaceScore = similarityPercent(targetCleanJa, cleanAlt);
          // Also score reading-to-reading via IPADIC morphological tokenizer (handles 私は学生です vs わたしはがくせいです!)
          const altReading = await getHiraganaReading(alt);
          const readingScore = similarityPercent(targetReading, altReading);
          const phonScore = similarityPercent(targetPhon, phoneticNormalize(altReading));
          // Slight fairness check for Chrome emitting は as わ at particle boundary
          const waNormalizedScore = similarityPercent(
            targetPhon.replace(/は/g, 'わ'),
            phoneticNormalize(altReading).replace(/は/g, 'わ')
          );

          const candidateScore = Math.max(directSurfaceScore, readingScore, phonScore, waNormalizedScore);
          if (candidateScore > bestScore) {
            bestScore = candidateScore;
            bestTranscript = alt;
            bestSpokenReading = altReading;
          }
        }

        const finalScore = Math.max(0, bestScore);
        const status: SpeakingResult['status'] =
          finalScore >= 85 ? 'pass' : finalScore >= 60 ? 'close' : 'retry';

        setResult({
          transcript: bestTranscript,
          spokenReading: bestSpokenReading,
          targetReading,
          score: finalScore,
          status,
        });

        if (status === 'pass') {
          setPassedIds((prev) => ({
            ...prev,
            [prompt.id]: Math.max(prev[prompt.id] || 0, finalScore),
          }));
        }
      } finally {
        setEvaluating(false);
      }
    },
    [getHiraganaReading]
  );

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    if (!current) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg('Browser ini belum mendukung Speech Recognition. Coba gunakan Chrome, Edge, atau Safari.');
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    setErrorMsg('');
    setResult(null);
    setInterimText('');

    const rec = new Ctor();
    rec.lang = 'ja-JP';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 3;

    let finalAlternatives: string[] = [];

    rec.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) {
          const alts: string[] = [];
          for (let j = 0; j < res.length; j++) {
            const t = res[j]?.transcript?.trim();
            if (t) alts.push(t);
          }
          if (alts.length > 0) {
            finalAlternatives = alts;
          }
        } else {
          const t = res[0]?.transcript?.trim();
          if (t) interim += t;
        }
      }
      if (interim) setInterimText(interim);
      if (finalAlternatives.length > 0) {
        setInterimText(finalAlternatives[0]);
        void evaluateAlternatives(finalAlternatives, current);
      }
    };

    rec.onerror = (ev) => {
      setIsListening(false);
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setErrorMsg('Izin mikrofon belum aktif. Izinkan akses mikrofon di browser lalu coba lagi.');
      } else if (ev.error === 'no-speech') {
        setErrorMsg('Suara belum terdengar. Dekatkan ke mikrofon lalu ucapkan dengan jelas.');
      } else if (ev.error !== 'aborted') {
        setErrorMsg('Pengenalan suara terhenti. Tekan tombol mikrofon untuk mencoba lagi.');
      }
    };

    rec.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };

    try {
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setErrorMsg('Gagal membuka mikrofon. Pastikan izin mikrofon sudah diberikan.');
    }
  }, [current, evaluateAlternatives]);

  const goTo = (nextIdx: number) => {
    stopListening();
    setIndex(Math.min(Math.max(0, nextIdx), items.length - 1));
    setResult(null);
    setInterimText('');
    setErrorMsg('');
  };

  if (!current) return null;

  const passedCount = items.filter((it) => Boolean(passedIds[it.id])).length;
  const isCurrentPassed = Boolean(passedIds[current.id]);

  return (
    <div className="rounded-2xl border-2 border-zinc-950 bg-[#FFFDF2] p-3.5 sm:p-4 space-y-3 shadow-xs">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[#FFD21E] border border-zinc-950 flex items-center justify-center shrink-0">
            <Mic className="w-4 h-4 text-zinc-950" />
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-extrabold text-zinc-950 truncate">
              {title}
            </div>
            <div className="text-[11px] text-zinc-600 truncate">
              Tirukan kalimat Jepang di bawah lalu cek ketepatan bicaramu
            </div>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-lg bg-white border border-zinc-200 text-[11px] font-bold text-zinc-800 tabular-nums shrink-0">
          {passedCount}/{items.length} Lulus
        </span>
      </div>

      {/* Target Sentence / Character Card */}
      <div className="rounded-xl bg-white border border-zinc-200 p-3.5 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-extrabold uppercase tracking-wide text-amber-700">
            {current.label || `Kalimat ${safeIndex + 1} / ${items.length}`}
          </span>
          {isCurrentPassed && (
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Sudah Lulus ({passedIds[current.id]}%)</span>
            </span>
          )}
        </div>

        <div
          className={`jp-font font-bold text-zinc-950 leading-relaxed ${
            current.ja.length <= 2 ? 'text-5xl py-1' : 'text-lg sm:text-xl'
          }`}
        >
          <FuriganaText text={current.furigana || current.ja} />
        </div>
        {current.en && current.ja.length <= 2 ? (
          <div className="inline-flex px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 text-sm font-extrabold">
            {current.en}
          </div>
        ) : (
          <>
            <SentenceRomaji text={current.furigana || current.ja} />
            {current.en && <div className="text-xs text-zinc-500">{current.en}</div>}
          </>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => speakJapanese(current.ja)}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white hover:bg-zinc-100 border border-zinc-300 text-xs font-bold text-zinc-900 inline-flex items-center gap-1.5 transition-colors"
        >
          <Volume2 className="w-4 h-4 text-zinc-700" />
          <span>Dengarkan</span>
        </button>

        {!isListening ? (
          <button
            type="button"
            disabled={!supported || evaluating}
            onClick={startListening}
            className="flex-1 min-w-[150px] min-h-[42px] px-4 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 disabled:bg-zinc-200 disabled:text-zinc-400 border-2 border-zinc-950 disabled:border-transparent text-xs sm:text-sm font-extrabold text-zinc-950 inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Mic className="w-4 h-4" />
            <span>{evaluating ? 'Memeriksa...' : result ? 'Ucapkan Lagi' : 'Mulai Bicara'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopListening}
            className="flex-1 min-w-[150px] min-h-[42px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 border-2 border-red-800 text-xs sm:text-sm font-extrabold text-white inline-flex items-center justify-center gap-2 animate-pulse"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Mendengarkan... (Stop)</span>
          </button>
        )}

        {items.length > 1 && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => goTo(safeIndex - 1)}
              className="w-10 h-10 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-100 disabled:opacity-35 flex items-center justify-center text-zinc-700"
              aria-label="Kalimat sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={safeIndex >= items.length - 1}
              onClick={() => goTo(safeIndex + 1)}
              className="w-10 h-10 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-100 disabled:opacity-35 flex items-center justify-center text-zinc-700"
              aria-label="Kalimat berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Live Interim Transcript */}
      {isListening && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-950">
          <span className="font-bold">Terdeteksi: </span>
          <span className="jp-font">{interimText || 'Silakan ucapkan kalimat Jepang...'}</span>
        </div>
      )}

      {/* Browser / Mic Error */}
      {(errorMsg || !supported) && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {errorMsg ||
              'Browser ini belum mendukung pengenalan suara. Coba buka di Chrome, Edge, atau Safari.'}
          </span>
        </div>
      )}

      {/* Result Verdict */}
      {result && (
        <div
          className={`rounded-xl border p-3 space-y-2 ${
            result.status === 'pass'
              ? 'bg-emerald-50 border-emerald-200'
              : result.status === 'close'
              ? 'bg-amber-50 border-amber-200'
              : 'bg-rose-50 border-rose-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div
              className={`text-xs sm:text-sm font-extrabold ${
                result.status === 'pass'
                  ? 'text-emerald-800'
                  : result.status === 'close'
                  ? 'text-amber-900'
                  : 'text-rose-800'
              }`}
            >
              {result.status === 'pass'
                ? 'Tepat sekali! Pelafalan bagus 🎉'
                : result.status === 'close'
                ? 'Hampir tepat! Sedikit lagi 💪'
                : 'Belum pas, yuk dengarkan & coba lagi'}
            </div>
            <span
              className={`px-2 py-0.5 rounded-lg text-xs font-extrabold tabular-nums ${
                result.status === 'pass'
                  ? 'bg-emerald-600 text-white'
                  : result.status === 'close'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'bg-rose-600 text-white'
              }`}
            >
              {result.score}%
            </span>
          </div>

          <div className="grid gap-1 text-xs">
            <div className="text-zinc-700">
              <span className="font-bold">Yang terdengar: </span>
              <span className="jp-font font-semibold text-zinc-950">{result.transcript}</span>
            </div>
            {result.status !== 'pass' && (
              <div className="text-zinc-600">
                <span className="font-bold">Target bacaan: </span>
                <span className="jp-font text-zinc-900">{result.targetReading}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pt-0.5">
            {result.status !== 'pass' && (
              <button
                type="button"
                onClick={startListening}
                className="px-3 py-1.5 rounded-lg bg-white border border-zinc-300 hover:bg-zinc-50 text-[11px] font-bold text-zinc-900 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Coba Lagi</span>
              </button>
            )}
            {result.status === 'pass' && safeIndex < items.length - 1 && (
              <button
                type="button"
                onClick={() => goTo(safeIndex + 1)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-[11px] font-bold text-white inline-flex items-center gap-1"
              >
                <span>Kalimat Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
