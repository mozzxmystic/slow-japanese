import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Languages,
  Loader2,
  Sparkles,
  Volume2,
  AlertCircle,
  Columns2,
} from 'lucide-react';
import { speakJapanese } from '../utils/japanese';

interface OpenRouterFreeModel {
  id: string;
  name: string;
  contextLength: number;
  recommended: boolean;
  note: string;
}

interface TranslateResultItem {
  model: string;
  resolvedModel?: string;
  ok: boolean;
  latencyMs: number;
  translation?: string;
  quotaExhausted?: boolean;
  error?: string;
}

type TargetLang = 'id' | 'en' | 'ja';

const SAMPLE_PHRASES: { label: string; text: string; target: TargetLang }[] = [
  {
    label: 'Keigo N4',
    text: '申し訳ございませんが、明日の会議は午後三時に変更させていただきます。',
    target: 'id',
  },
  {
    label: 'Anime Casual',
    text: 'まさかあいつが本当に来るとは思わなかったよ。',
    target: 'id',
  },
  {
    label: 'N2 Idiom',
    text: 'いくら努力しても、結果が出ないとは限らない。',
    target: 'id',
  },
  {
    label: 'ID → JP',
    text: 'Maaf ya aku telat, tadi keretanya sempat berhenti lama di tengah jalan.',
    target: 'ja',
  },
];

const FALLBACK_MODELS: OpenRouterFreeModel[] = [
  {
    id: 'particle-ai/particle-1:free',
    name: 'Particle AI: Particle-1 (free)',
    contextLength: 1048576,
    recommended: true,
    note: 'Tested: fast & natural JP→ID',
  },
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    name: 'NVIDIA: Nemotron 3 Ultra (free)',
    contextLength: 1000000,
    recommended: true,
    note: 'Tested: polished 550B flagship',
  },
  {
    id: 'openrouter/free',
    name: 'Free Models Router',
    contextLength: 200000,
    recommended: true,
    note: 'Tested: auto-picks active free model',
  },
  {
    id: 'liquid/lfm-3-1.7b:free',
    name: 'LiquidAI: LFM3-1.7B (free)',
    contextLength: 262144,
    recommended: true,
    note: 'Tested: fastest lightweight output',
  },
  {
    id: 'google/gemma-4-31b-it:free',
    name: 'Google: Gemma 4 31B (free)',
    contextLength: 262144,
    recommended: true,
    note: 'Strong multilingual (may rate-limit)',
  },
];

function containsJapanese(text: string): boolean {
  return /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9faf]/.test(text);
}

interface QuickTranslatorProps {
  layoutMode?: 'mobile' | 'desktop';
  compact?: boolean;
}

export const QuickTranslator: React.FC<QuickTranslatorProps> = ({
  layoutMode = 'mobile',
  compact = false,
}) => {
  const [models, setModels] = useState<OpenRouterFreeModel[]>(FALLBACK_MODELS);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [loadingModels, setLoadingModels] = useState(true);

  const [mode, setMode] = useState<'single' | 'compare'>(compact ? 'single' : 'compare');
  const [sourceText, setSourceText] = useState(SAMPLE_PHRASES[0].text);
  const [targetLang, setTargetLang] = useState<TargetLang>('id');

  const [singleModel, setSingleModel] = useState('particle-ai/particle-1:free');
  const [compareModels, setCompareModels] = useState<string[]>([
    'particle-ai/particle-1:free',
    'nvidia/nemotron-3-ultra-550b-a55b:free',
    'openrouter/free',
  ]);

  const [translating, setTranslating] = useState(false);
  const [results, setResults] = useState<TranslateResultItem[]>([]);
  const [globalError, setGlobalError] = useState('');
  const [copiedModel, setCopiedModel] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingModels(true);
    fetch('/api/openrouter/models')
      .then((r) => r.json())
      .then((data: { configured?: boolean; models?: OpenRouterFreeModel[] }) => {
        if (!active) return;
        setConfigured(Boolean(data?.configured));
        if (Array.isArray(data?.models) && data.models.length > 0) {
          setModels(data.models);
          const ids = new Set(data.models.map((m) => m.id));
          setSingleModel((prev) => (ids.has(prev) ? prev : data.models![0].id));
          setCompareModels((prev) => {
            const valid = prev.filter((id) => ids.has(id));
            if (valid.length >= 2) return valid.slice(0, 3);
            return data.models!.slice(0, 3).map((m) => m.id);
          });
        }
      })
      .catch(() => {
        if (!active) return;
        setConfigured(false);
      })
      .finally(() => {
        if (active) setLoadingModels(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);

  const toggleCompareModel = (id: string) => {
    setCompareModels((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((m) => m !== id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleTranslate = async () => {
    const trimmed = sourceText.trim();
    if (!trimmed) {
      setGlobalError('Masukkan teks terlebih dahulu.');
      return;
    }
    const targetModels = mode === 'single' ? [singleModel] : compareModels;
    setTranslating(true);
    setGlobalError('');
    setResults([]);
    try {
      const resp = await fetch('/api/openrouter/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          targetLang,
          models: targetModels,
        }),
      });
      const data = (await resp.json()) as {
        configured?: boolean;
        error?: string;
        results?: TranslateResultItem[];
      };
      if (data?.configured === false) {
        setConfigured(false);
      }
      if (!resp.ok) {
        setGlobalError(data?.error || 'Terjemahan gagal dijalankan.');
        return;
      }
      setConfigured(true);
      setResults(Array.isArray(data?.results) ? data.results : []);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Koneksi ke server gagal.');
    } finally {
      setTranslating(false);
    }
  };

  const handleCopy = async (modelKey: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedModel(modelKey);
      window.setTimeout(() => setCopiedModel((prev) => (prev === modelKey ? null : prev)), 1500);
    } catch {
      // ignore
    }
  };

  const fastestLatency = useMemo(() => {
    const okTimes = results.filter((r) => r.ok && r.translation).map((r) => r.latencyMs);
    return okTimes.length > 1 ? Math.min(...okTimes) : null;
  }, [results]);

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      <div
        className={
          compact
            ? 'space-y-3'
            : 'rounded-3xl bg-white border border-zinc-200 p-4 sm:p-5 shadow-xs space-y-4'
        }
      >
        {!compact && (
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#FFD21E] border border-zinc-950/10 flex items-center justify-center shrink-0">
                <Languages className="w-5 h-5 text-zinc-950" />
              </div>
              <div>
                <h2 className="font-extrabold text-base sm:text-lg text-zinc-950 leading-tight">
                  Quick Translate Lab
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5 leading-snug">
                  Direct translation only (non-chat) using free OpenRouter models — compare up to 3 side-by-side.
                </p>
              </div>
            </div>

            <div className="inline-flex p-1 rounded-2xl bg-zinc-100 border border-zinc-200 shrink-0">
              <button
                type="button"
                onClick={() => setMode('single')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  mode === 'single' ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                Single
              </button>
              <button
                type="button"
                onClick={() => setMode('compare')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1 ${
                  mode === 'compare' ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Compare (up to 3)</span>
              </button>
            </div>
          </div>
        )}

        {compact && (
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex p-0.5 rounded-xl bg-zinc-100 border border-zinc-200 shrink-0">
              <button
                type="button"
                onClick={() => setMode('single')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  mode === 'single' ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                Single
              </button>
              <button
                type="button"
                onClick={() => setMode('compare')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1 ${
                  mode === 'compare' ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                <Columns2 className="w-3 h-3" />
                <span>Compare 3</span>
              </button>
            </div>

            <div className="flex gap-1">
              {(
                [
                  { id: 'id', label: 'ID' },
                  { id: 'en', label: 'EN' },
                  { id: 'ja', label: '日本語' },
                ] as const
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setTargetLang(lang.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                    targetLang === lang.id
                      ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                      : 'bg-white border-zinc-200 text-zinc-600 hover:border-zinc-400'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {configured === false && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-950">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <span className="font-bold">OPENROUTER_API_KEY</span> belum disetel di{' '}
              <span className="font-bold">Settings → Secrets</span>. Tambahkan API key OpenRouter kamu di sana supaya hasil terjemahan langsung aktif (aman di server, tidak tersimpan di browser).
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
              Source Text
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PHRASES.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setSourceText(s.text);
                    setTargetLang(s.target);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-amber-100 text-[11px] font-bold text-zinc-700 hover:text-zinc-950 transition-colors"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <textarea
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              maxLength={1200}
              rows={3}
              placeholder="Tempel kalimat Jepang, Indonesia, atau Inggris di sini..."
              className="w-full rounded-2xl border border-zinc-200 focus:border-zinc-950 focus:outline-none bg-zinc-50/60 focus:bg-white p-3.5 text-sm text-zinc-950 placeholder:text-zinc-400 resize-y leading-relaxed"
            />
            <div className="flex items-center justify-between mt-1.5">
              <div className="flex items-center gap-1.5">
                {containsJapanese(sourceText) && (
                  <button
                    type="button"
                    onClick={() => speakJapanese(sourceText)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-[11px] font-bold text-zinc-700"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Listen</span>
                  </button>
                )}
              </div>
              <span className="text-[11px] text-zinc-400 tabular-nums">
                {sourceText.length}/1200
              </span>
            </div>
          </div>
        </div>

        <div className={compact ? 'space-y-2' : 'grid gap-3 sm:grid-cols-[auto_1fr] items-start'}>
          {!compact && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-zinc-500 flex items-center gap-1">
                <ArrowLeftRight className="w-3 h-3" />
                <span>Translate To</span>
              </div>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'id', label: 'Indonesia' },
                    { id: 'en', label: 'English' },
                    { id: 'ja', label: '日本語' },
                  ] as const
                ).map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setTargetLang(lang.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                      targetLang === lang.id
                        ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                        : 'bg-white border-zinc-200 text-zinc-600 hover:border-zinc-400'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wide text-zinc-500 flex items-center justify-between gap-2">
              <span>
                {mode === 'single'
                  ? 'Free Model (:free only)'
                  : `Selected Free Models (${compareModels.length}/3)`}
              </span>
              {loadingModels && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400 normal-case">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  syncing live list...
                </span>
              )}
            </div>

            {mode === 'single' ? (
              <select
                value={singleModel}
                onChange={(e) => setSingleModel(e.target.value)}
                className="w-full min-h-[38px] rounded-xl border border-zinc-200 bg-white px-3 text-xs font-bold text-zinc-900 focus:border-zinc-950 focus:outline-none"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.recommended ? '★ ' : ''}
                    {m.name} — {m.note}
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                {models.map((m) => {
                  const selected = compareModels.includes(m.id);
                  const shortName = m.name.replace(/\s*\(free\)\s*/i, '').trim();
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleCompareModel(m.id)}
                      title={`${m.id} — ${m.note}`}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all inline-flex items-center gap-1 ${
                        selected
                          ? 'bg-zinc-950 border-zinc-950 text-[#FFD21E]'
                          : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:border-zinc-400'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3 shrink-0" />}
                      <span className="truncate max-w-[180px]">{shortName}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {globalError && (
          <div className="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{globalError}</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleTranslate()}
          disabled={translating || !sourceText.trim()}
          className="w-full min-h-[46px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 disabled:bg-zinc-200 disabled:text-zinc-400 text-zinc-950 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors shadow-xs"
        >
          {translating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Translating directly...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>
                {mode === 'single'
                  ? 'Translate Now'
                  : `Translate & Compare (${compareModels.length} Free AI)`}
              </span>
            </>
          )}
        </button>
      </div>

      {results.length > 0 && (
        <div
          className={
            !compact && results.length > 1 && layoutMode === 'desktop'
              ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3'
              : 'grid grid-cols-1 gap-2.5'
          }
        >
          {results.map((item) => {
            const meta = modelMap.get(item.model);
            const displayName = (meta?.name || item.model).replace(/\s*\(free\)\s*/i, '').trim();
            const isFastest = fastestLatency !== null && item.ok && item.latencyMs === fastestLatency;

            return (
              <div
                key={item.model}
                className="rounded-3xl bg-white border border-zinc-200 p-4 flex flex-col justify-between gap-3 shadow-xs"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs text-zinc-950 truncate">
                        {displayName}
                      </div>
                      <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                        {item.resolvedModel && item.resolvedModel !== item.model
                          ? `${item.model} → ${item.resolvedModel}`
                          : item.model}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {isFastest && (
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                          Fastest
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-lg bg-zinc-100 text-zinc-600 text-[10px] font-bold tabular-nums">
                        {(item.latencyMs / 1000).toFixed(2)}s
                      </span>
                    </div>
                  </div>

                  {item.ok && item.translation ? (
                    <div className="rounded-2xl bg-zinc-50 border border-zinc-100 p-3 text-sm font-semibold text-zinc-950 leading-relaxed whitespace-pre-wrap break-words">
                      {item.translation}
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-red-50 border border-red-100 p-3 text-xs font-medium text-red-700 leading-snug">
                      {item.error || 'Gagal menerjemahkan.'}
                    </div>
                  )}
                </div>

                {item.ok && item.translation && (
                  <div className="flex items-center justify-end gap-1.5">
                    {containsJapanese(item.translation) && (
                      <button
                        type="button"
                        onClick={() => speakJapanese(item.translation!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-[11px] font-bold text-zinc-800"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Play</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.model, item.translation!)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-[11px] font-bold text-zinc-800"
                    >
                      {copiedModel === item.model ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
