import React, { useEffect, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { openSourceApi } from '../services/openSourceApi';
import type { StrokeOrderData } from '../types/lms';

interface KanjiStrokeDemoProps {
  char: string;
}

const strokeCache = new Map<string, StrokeOrderData>();

function extractStrokeStart(d: string): { x: number; y: number } | null {
  const m = d.match(/M\s*(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)/i);
  if (!m) return null;
  return { x: parseFloat(m[1]), y: parseFloat(m[2]) };
}

export const KanjiStrokeDemo: React.FC<KanjiStrokeDemoProps> = ({ char }) => {
  const firstChar = Array.from((char || '').trim())[0] || '';
  const [data, setData] = useState<StrokeOrderData | null>(() =>
    firstChar ? strokeCache.get(firstChar) || null : null
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [activeCount, setActiveCount] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [playNonce, setPlayNonce] = useState<number>(0);

  useEffect(() => {
    if (!firstChar) return;
    let alive = true;

    const cached = strokeCache.get(firstChar);
    if (cached) {
      setData(cached);
      setError('');
      setLoading(false);
      setActiveCount(0);
      setPlaying(true);
      setPlayNonce((n) => n + 1);
      return;
    }

    setLoading(true);
    setError('');
    setData(null);
    setPlaying(false);
    setActiveCount(0);

    openSourceApi
      .getStrokeOrder(firstChar)
      .then((res) => {
        if (!alive) return;
        strokeCache.set(firstChar, res);
        setData(res);
        setLoading(false);
        setActiveCount(0);
        setPlaying(true);
        setPlayNonce((n) => n + 1);
      })
      .catch(() => {
        if (!alive) return;
        setLoading(false);
        setError('Stroke guide unavailable for this character.');
      });

    return () => {
      alive = false;
    };
  }, [firstChar]);

  useEffect(() => {
    if (!playing || !data || data.strokes.length === 0) return;
    if (activeCount >= data.strokes.length) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setActiveCount((c) => Math.min(data.strokes.length, c + 1));
    }, activeCount === 0 ? 180 : 520);
    return () => window.clearTimeout(timer);
  }, [playing, activeCount, data, playNonce]);

  const handleReplay = () => {
    if (!data) return;
    setActiveCount(0);
    setPlaying(true);
    setPlayNonce((n) => n + 1);
  };

  if (!firstChar) return null;

  return (
    <div className="rounded-2xl bg-white border border-amber-200/80 p-3 flex items-center gap-3.5">
      <div className="relative w-24 h-24 rounded-xl bg-[#FFFDF5] border border-zinc-200 shrink-0 overflow-hidden flex items-center justify-center">
        {loading ? (
          <span className="text-[10px] font-bold text-zinc-400">Loading...</span>
        ) : error || !data ? (
          <span className="jp-font text-3xl font-bold text-zinc-300">{firstChar}</span>
        ) : (
          <svg
            key={`${firstChar}-${playNonce}`}
            viewBox="0 0 109 109"
            className="w-full h-full p-1"
            aria-label={`Stroke order animation for ${firstChar}`}
          >
            {/* Dashed writing guide crosshairs */}
            <line
              x1="54.5"
              y1="0"
              x2="54.5"
              y2="109"
              stroke="#E4E4E7"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <line
              x1="0"
              y1="54.5"
              x2="109"
              y2="54.5"
              stroke="#E4E4E7"
              strokeWidth="1"
              strokeDasharray="3 3"
            />

            {/* Faint full character guide */}
            {data.strokes.map((st) => (
              <path
                key={`guide-${st.order}`}
                d={st.d}
                fill="none"
                stroke="#E4E4E7"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {/* Animated completed + current strokes */}
            {data.strokes.slice(0, activeCount).map((st, idx) => {
              const isCurrent = idx === activeCount - 1 && playing;
              return (
                <path
                  key={`draw-${st.order}`}
                  d={st.d}
                  fill="none"
                  stroke={isCurrent ? '#C2410C' : '#18181B'}
                  strokeWidth="4.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {isCurrent && (
                    <animate
                      attributeName="stroke-dasharray"
                      from="0,240"
                      to="240,0"
                      dur="0.42s"
                      fill="freeze"
                    />
                  )}
                </path>
              );
            })}

            {/* Current stroke number badge */}
            {activeCount > 0 &&
              (() => {
                const curr = data.strokes[activeCount - 1];
                const pt = curr ? extractStrokeStart(curr.d) : null;
                if (!pt) return null;
                return (
                  <g transform={`translate(${Math.max(8, Math.min(101, pt.x))}, ${Math.max(8, Math.min(101, pt.y))})`}>
                    <circle r="7" fill="#FFD21E" stroke="#18181B" strokeWidth="1.2" />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="8.5"
                      fontWeight="800"
                      fill="#18181B"
                    >
                      {activeCount}
                    </text>
                  </g>
                );
              })()}
          </svg>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-extrabold uppercase tracking-wide text-zinc-500">
            How to Draw · KanjiVG
          </span>
          {data && (
            <span className="text-[11px] font-bold text-amber-700 tabular-nums">
              {Math.min(activeCount, data.strokeCount)} / {data.strokeCount}
            </span>
          )}
        </div>

        <p className="text-xs text-zinc-600 leading-snug">
          {loading
            ? `Fetching official stroke order for 「${firstChar}」...`
            : error
            ? error
            : playing
            ? `Drawing stroke ${activeCount || 1} of ${data?.strokeCount ?? 0}`
            : `All ${data?.strokeCount ?? 0} strokes shown — tap Replay to watch again.`}
        </p>

        {data && (
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleReplay}
              className="px-3 py-1 rounded-lg bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors"
            >
              {playing ? <RotateCcw className="w-3 h-3" /> : <Play className="w-3 h-3 fill-zinc-950" />}
              <span>{playing ? 'Restart' : 'Replay Draw'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
