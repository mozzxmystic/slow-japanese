import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  RotateCcw,
  Search,
  Star,
  Volume2,
} from 'lucide-react';
import { TRACING_KANA_PRESETS } from '../data/kanaLibrary';
import { openSourceApi } from '../services/openSourceApi';
import type { StrokeOrderData } from '../types/lms';
import { soundEffects, speakJapanese } from '../utils/japanese';

type ScriptKind = 'hiragana' | 'katakana' | 'kanji';

interface SampledStroke {
  order: number;
  d: string;
  length: number;
  start: { x: number; y: number };
  end: { x: number; y: number };
  samples: { x: number; y: number }[];
}

interface LetterTracingProps {
  initialChar?: string;
  layoutMode?: 'mobile' | 'desktop';
  onLogStudyMinutes?: (mins: number) => void;
  onBack?: () => void;
  backLabel?: string;
  compact?: boolean;
}

function detectScript(ch: string): ScriptKind {
  const cp = ch.codePointAt(0) || 0;
  if (cp >= 0x3040 && cp <= 0x309f) return 'hiragana';
  if (cp >= 0x30a0 && cp <= 0x30ff) return 'katakana';
  return 'kanji';
}

function measureSvgStroke(d: string, order: number): SampledStroke {
  if (typeof document === 'undefined') {
    return {
      order,
      d,
      length: 40,
      start: { x: 54, y: 54 },
      end: { x: 54, y: 54 },
      samples: [{ x: 54, y: 54 }],
    };
  }
  const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  pathEl.setAttribute('d', d);
  const length = Math.max(1, pathEl.getTotalLength());
  const sampleCount = Math.max(8, Math.min(32, Math.ceil(length / 4)));
  const samples: { x: number; y: number }[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const pt = pathEl.getPointAtLength((i / sampleCount) * length);
    samples.push({ x: pt.x, y: pt.y });
  }
  return {
    order,
    d,
    length,
    start: samples[0],
    end: samples[samples.length - 1],
    samples,
  };
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export const LetterTracing: React.FC<LetterTracingProps> = ({
  initialChar,
  layoutMode = 'desktop',
  onLogStudyMinutes,
  onBack,
  backLabel,
  compact = false,
}) => {
  const isMobile = layoutMode === 'mobile';
  const defaultChar = initialChar || 'あ';

  const [scriptTab, setScriptTab] = useState<ScriptKind>(() => detectScript(defaultChar));
  const [activeChar, setActiveChar] = useState<string>(defaultChar);
  const [customInput, setCustomInput] = useState<string>('');

  const [strokeData, setStrokeData] = useState<StrokeOrderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [activeStrokeIdx, setActiveStrokeIdx] = useState(0);
  const [userPoints, setUserPoints] = useState<{ x: number; y: number }[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [hintText, setHintText] = useState('Watch me! Then trace from the green dot.');
  const [demoProgress, setDemoProgress] = useState(0); // 0..1 during stroke demo
  const [showDemo, setShowDemo] = useState(false);
  const [completed, setCompleted] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const demoRafRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialChar) {
      const first = Array.from(initialChar.trim())[0];
      if (first) {
        setActiveChar(first);
        setScriptTab(detectScript(first));
      }
    }
  }, [initialChar]);

  // Fetch official KanjiVG strokes
  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setLoadError('');
    setActiveStrokeIdx(0);
    setUserPoints([]);
    setMistakes(0);
    setCompleted(false);

    openSourceApi
      .getStrokeOrder(activeChar)
      .then((res) => {
        if (!mounted) return;
        setStrokeData(res);
      })
      .catch((err) => {
        if (!mounted) return;
        setStrokeData(null);
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load official KanjiVG stroke order'
        );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [activeChar]);

  const measuredStrokes = useMemo<SampledStroke[]>(() => {
    if (!strokeData) return [];
    return strokeData.strokes.map((s) => measureSvgStroke(s.d, s.order));
  }, [strokeData]);

  const currentStroke = measuredStrokes[activeStrokeIdx] || null;

  // Trigger animated "Watch me!" stroke demo
  const playStrokeDemo = useCallback(() => {
    if (!currentStroke) return;
    if (demoRafRef.current) cancelAnimationFrame(demoRafRef.current);
    setShowDemo(true);
    setDemoProgress(0);
    setHintText('Watch me! Then you try.');

    const duration = Math.max(650, Math.min(1250, currentStroke.length * 9));
    const startTime = performance.now();

    const frame = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      setDemoProgress(t);
      if (t < 1) {
        demoRafRef.current = requestAnimationFrame(frame);
      } else {
        setTimeout(() => {
          setShowDemo(false);
          setHintText(`Trace Stroke ${activeStrokeIdx + 1} starting from the green dot.`);
        }, 250);
      }
    };

    demoRafRef.current = requestAnimationFrame(frame);
  }, [currentStroke, activeStrokeIdx]);

  useEffect(() => {
    if (currentStroke && !completed) {
      playStrokeDemo();
    }
    return () => {
      if (demoRafRef.current) cancelAnimationFrame(demoRafRef.current);
    };
  }, [activeChar, activeStrokeIdx, completed, currentStroke, playStrokeDemo]);

  const resetCharacter = () => {
    setActiveStrokeIdx(0);
    setUserPoints([]);
    setMistakes(0);
    setCompleted(false);
  };

  const getSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 109,
      y: ((clientY - rect.top) / rect.height) * 109,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (loading || completed || !currentStroke) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setShowDemo(false);

    const pt = getSvgCoords(e.clientX, e.clientY);
    const startDist = dist(pt, currentStroke.start);
    const startThreshold = currentStroke.length < 22 ? 28 : 24;

    if (startDist > startThreshold) {
      setMistakes((m) => m + 1);
      setHintText(`Start at green dot #${activeStrokeIdx + 1}!`);
      soundEffects.play('miss');
      setIsDrawing(false);
      setUserPoints([]);
      return;
    }

    setIsDrawing(true);
    setUserPoints([pt]);
    setHintText('Keep tracing along the arrow guide...');
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawing) return;
    const pt = getSvgCoords(e.clientX, e.clientY);
    setUserPoints((prev) => {
      const last = prev[prev.length - 1];
      if (last && dist(last, pt) < 1.8) return prev;
      return [...prev, pt];
    });
  };

  const finishDrawing = () => {
    if (!isDrawing || !currentStroke) return;
    setIsDrawing(false);

    if (userPoints.length < 2) {
      setUserPoints([]);
      setHintText(`Trace the full Stroke ${activeStrokeIdx + 1} path.`);
      return;
    }

    // Measure coverage of official stroke waypoints
    const corridor = currentStroke.length < 22 ? 24 : 21;
    let covered = 0;
    for (const s of currentStroke.samples) {
      if (userPoints.some((u) => dist(u, s) <= corridor)) {
        covered++;
      }
    }
    const coverageRatio = covered / currentStroke.samples.length;

    // Verify rough progression toward end point
    const lastUser = userPoints[userPoints.length - 1];
    const endDist = dist(lastUser, currentStroke.end);
    const passed =
      coverageRatio >= (currentStroke.length < 22 ? 0.4 : 0.48) &&
      (endDist <= 28 || coverageRatio >= 0.72);

    if (passed) {
      soundEffects.play('hit');
      setUserPoints([]);
      if (activeStrokeIdx + 1 >= measuredStrokes.length) {
        setCompleted(true);
        setHintText(`Great job! Completed "${activeChar}" in official stroke order.`);
        speakJapanese(activeChar);
        onLogStudyMinutes?.(2);
      } else {
        setActiveStrokeIdx((i) => i + 1);
      }
    } else {
      soundEffects.play('miss');
      setMistakes((m) => m + 1);
      setUserPoints([]);
      setHintText(`Follow the dashed path from green dot #${activeStrokeIdx + 1} to the end.`);
    }
  };

  const presetList = TRACING_KANA_PRESETS[scriptTab];
  const nextPresetChar = () => {
    const idx = presetList.indexOf(activeChar);
    if (idx >= 0) {
      setActiveChar(presetList[(idx + 1) % presetList.length]);
    } else {
      setActiveChar(presetList[0]);
    }
  };

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const first = Array.from(customInput.trim())[0];
    if (!first) return;
    setActiveChar(first);
    setScriptTab(detectScript(first));
  };

  const starCount = mistakes <= 1 ? 3 : mistakes <= 3 ? 2 : 1;

  // Demo dot coordinates along active stroke
  const demoPoint = useMemo(() => {
    if (!currentStroke || !showDemo) return null;
    const idx = Math.min(
      currentStroke.samples.length - 1,
      Math.floor(demoProgress * (currentStroke.samples.length - 1))
    );
    return currentStroke.samples[idx];
  }, [currentStroke, showDemo, demoProgress]);

  const userPolyline = userPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const strokeCount = measuredStrokes.length;
  const inkWidth = strokeCount >= 14 ? 5.2 : strokeCount >= 9 ? 6.8 : 8.5;
  const ghostWidth = strokeCount >= 14 ? 6.2 : strokeCount >= 9 ? 8 : 10;
  const trackWidth = strokeCount >= 14 ? 7.2 : strokeCount >= 9 ? 9 : 11;

  return (
    <div className="space-y-4">
      {onBack && (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 text-xs font-bold text-zinc-900 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{backLabel || 'Back'}</span>
          </button>
        </div>
      )}
      {/* Header & Script Switcher */}
      {!compact && (
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-zinc-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-zinc-900">
              Official Stroke Order Tracing
            </h2>
            <p className="text-[11px] sm:text-xs text-zinc-500">
              Powered by KanjiVG official Japanese stroke order · Trace step-by-step from 1 to{' '}
              {measuredStrokes.length || '?'}
            </p>
          </div>

          <div className="flex gap-1 p-1 bg-zinc-100 rounded-xl">
            {(['hiragana', 'katakana', 'kanji'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setScriptTab(tab);
                  setActiveChar(TRACING_KANA_PRESETS[tab][0]);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors ${
                  scriptTab === tab ? 'bg-[#FFD21E] text-zinc-950 shadow-xs' : 'text-zinc-600'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Character Quick Strip + Any Character Search */}
        <form onSubmit={handleLookupSubmit} className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Trace any Kana or Kanji (e.g. あ, シ, 漢)"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-medium outline-none focus:border-zinc-900"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold shrink-0"
          >
            Load
          </button>
        </form>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {presetList.map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setActiveChar(ch)}
              className={`w-9 h-9 rounded-xl jp-font font-bold text-base shrink-0 border transition-colors ${
                activeChar === ch
                  ? 'bg-[#FFD21E] border-zinc-900 text-zinc-950'
                  : 'bg-[#FAF9F5] border-zinc-200 text-zinc-700 hover:border-zinc-400'
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
      </div>
      )}

      {/* Tactile Tracing Board (Inspired by Letter Tracing Video) */}
      <div className="bg-[#FFFBEB] rounded-3xl p-4 sm:p-6 border-2 border-[#FFD21E] space-y-4">
        {/* Board Top Controls */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[#FFD21E] border-2 border-zinc-900 flex items-center justify-center jp-font text-2xl font-extrabold text-zinc-950">
              {activeChar}
            </div>
            <div>
              <div className="text-xs font-extrabold text-zinc-900">
                Character 「{activeChar}」
              </div>
              <div className="text-[11px] font-semibold text-zinc-600 tabular-nums">
                {loading
                  ? 'Loading official stroke paths...'
                  : completed
                  ? `Completed · ${measuredStrokes.length} strokes`
                  : `Stroke ${activeStrokeIdx + 1} of ${measuredStrokes.length}`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => speakJapanese(activeChar)}
              title="Hear Pronunciation"
              className="w-9 h-9 rounded-full bg-white border border-zinc-200 flex items-center justify-center text-zinc-800 hover:bg-[#FFD21E]"
            >
              <Volume2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={playStrokeDemo}
              disabled={loading || completed || !currentStroke}
              title="Watch Stroke Demo"
              className="w-9 h-9 rounded-full bg-white border border-zinc-200 flex items-center justify-center text-zinc-800 hover:bg-[#FFD21E] disabled:opacity-40"
            >
              <Eye className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={resetCharacter}
              title="Reset Canvas"
              className="w-9 h-9 rounded-full bg-white border border-zinc-200 flex items-center justify-center text-zinc-800 hover:bg-[#FFD21E]"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* White Tracing Square */}
        <div className={`mx-auto ${isMobile ? 'max-w-[300px]' : 'max-w-[340px]'} w-full`}>
          <div className="aspect-square bg-white rounded-3xl border-2 border-zinc-900 shadow-sm relative overflow-hidden">
            {loading ? (
              <div className="w-full h-full flex items-center justify-center text-xs font-semibold text-zinc-400">
                Loading official KanjiVG stroke order...
              </div>
            ) : loadError ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-xs text-rose-600 gap-2">
                <span>{loadError}</span>
                <button
                  type="button"
                  onClick={resetCharacter}
                  className="px-3 py-1.5 rounded-lg bg-zinc-900 text-white font-semibold"
                >
                  Retry
                </button>
              </div>
            ) : (
              <svg
                ref={svgRef}
                viewBox="0 0 109 109"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDrawing}
                onPointerCancel={finishDrawing}
                style={{ touchAction: 'none' }}
                className="w-full h-full select-none cursor-crosshair"
              >
                {/* Genkouyoushi Crosshair Guidelines */}
                <line
                  x1="54.5"
                  y1="4"
                  x2="54.5"
                  y2="105"
                  stroke="#E5E7EB"
                  strokeWidth="0.9"
                  strokeDasharray="2.5 2.5"
                />
                <line
                  x1="4"
                  y1="54.5"
                  x2="105"
                  y2="54.5"
                  stroke="#E5E7EB"
                  strokeWidth="0.9"
                  strokeDasharray="2.5 2.5"
                />
                <rect
                  x="6"
                  y="6"
                  width="97"
                  height="97"
                  rx="8"
                  fill="none"
                  stroke="#F3F4F6"
                  strokeWidth="0.8"
                />

                {/* Ghost Full Character Base */}
                <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                  {measuredStrokes.map((s) => (
                    <path
                      key={`ghost-${s.order}`}
                      d={s.d}
                      stroke="#FEF3C7"
                      strokeWidth={ghostWidth}
                    />
                  ))}
                </g>

                {/* Completed Strokes */}
                <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                  {measuredStrokes.map((s, idx) => {
                    if (!completed && idx >= activeStrokeIdx) return null;
                    return (
                      <path
                        key={`done-${s.order}`}
                        d={s.d}
                        stroke={completed ? '#DC2626' : '#18181B'}
                        strokeWidth={inkWidth}
                      />
                    );
                  })}
                </g>

                {/* Active Stroke Track + Dashed Guide */}
                {!completed && currentStroke && (
                  <g>
                    <path
                      d={currentStroke.d}
                      fill="none"
                      stroke="#FDE047"
                      strokeWidth={trackWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity="0.7"
                    />
                    <path
                      d={currentStroke.d}
                      fill="none"
                      stroke="#D97706"
                      strokeWidth="1.4"
                      strokeDasharray="2.5 2.5"
                      strokeLinecap="round"
                    />

                    {/* Demo Animated Fill */}
                    {showDemo && (
                      <>
                        <path
                          d={currentStroke.d}
                          fill="none"
                          stroke="#F59E0B"
                          strokeWidth={inkWidth * 0.85}
                          strokeLinecap="round"
                          strokeDasharray={currentStroke.length}
                          strokeDashoffset={currentStroke.length * (1 - demoProgress)}
                        />
                        {demoPoint && (
                          <circle
                            cx={demoPoint.x}
                            cy={demoPoint.y}
                            r="4.2"
                            fill="#18181B"
                            stroke="#FFD21E"
                            strokeWidth="1.5"
                          />
                        )}
                      </>
                    )}

                    {/* Numbered Green Start Dot */}
                    <g transform={`translate(${currentStroke.start.x}, ${currentStroke.start.y})`}>
                      <circle r="7.5" fill="#22C55E" stroke="#14532D" strokeWidth="1.2" />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#FFFFFF"
                        fontSize="7.5"
                        fontWeight="800"
                      >
                        {currentStroke.order}
                      </text>
                    </g>
                  </g>
                )}

                {/* Live User Ink */}
                {userPoints.length > 1 && (
                  <polyline
                    points={userPolyline}
                    fill="none"
                    stroke="#18181B"
                    strokeWidth={inkWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </svg>
            )}
          </div>
        </div>

        {/* Instruction Pill / 3-Star Celebration */}
        {completed ? (
          <div className="bg-white rounded-2xl p-4 border border-zinc-200 text-center space-y-3">
            <div className="flex items-center justify-center gap-2">
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  className={`w-7 h-7 ${
                    n <= starCount
                      ? 'fill-[#FFD21E] text-amber-500'
                      : 'text-zinc-200 fill-zinc-100'
                  }`}
                />
              ))}
            </div>
            <div className="text-xs font-bold text-zinc-900">{hintText}</div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={resetCharacter}
                className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-bold flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Trace Again</span>
              </button>
              <button
                type="button"
                onClick={nextPresetChar}
                className="px-4 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 text-xs font-bold flex items-center gap-1.5"
              >
                <span>Next Character</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl px-4 py-2.5 border border-zinc-200 text-center text-xs font-bold text-zinc-800">
            {hintText}
          </div>
        )}

        {/* Official Stroke Order Progress Pills */}
        {!loading && measuredStrokes.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {measuredStrokes.map((s, idx) => {
              const done = completed || idx < activeStrokeIdx;
              const active = !completed && idx === activeStrokeIdx;
              return (
                <button
                  key={s.order}
                  type="button"
                  onClick={() => {
                    setCompleted(false);
                    setActiveStrokeIdx(idx);
                    setUserPoints([]);
                  }}
                  className={`w-7 h-7 rounded-lg text-[11px] font-bold tabular-nums transition-colors ${
                    done
                      ? 'bg-emerald-600 text-white'
                      : active
                      ? 'bg-[#FFD21E] text-zinc-950 ring-2 ring-zinc-900'
                      : 'bg-white text-zinc-400 border border-zinc-200'
                  }`}
                >
                  {s.order}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
