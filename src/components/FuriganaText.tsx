import React, { useEffect, useMemo, useState } from 'react';
import type { JapaneseMorphToken } from '../types/lms';
import {
  fetchMorphTokens,
  getCachedMorphTokens,
  parseRubyLine,
  type ParsedRubyLine,
} from '../utils/japaneseTokenizer';

interface FuriganaTextProps {
  text: string;
  className?: string;
  highlightPatterns?: string[];
  highlightKanji?: boolean;
  onHighlightClick?: (term: string, kind: 'pattern' | 'kanji') => void;
}

const KANJI_RUN_RE = /([\u3400-\u4dbf\u4e00-\u9faf\u3005]+)/g;
const KANJI_TEST_RE = /[\u3400-\u4dbf\u4e00-\u9faf\u3005]/;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderRubyContent(
  text: string,
  offset: number,
  rubySpans: ParsedRubyLine['rubySpans'],
  highlightKanjiStyle: boolean
): React.ReactNode {
  const end = offset + text.length;
  const overlapping = rubySpans.filter((s) => s.start < end && s.end > offset);
  if (overlapping.length === 0) {
    return text;
  }

  const nodes: React.ReactNode[] = [];
  let cursor = offset;

  overlapping.forEach((span, idx) => {
    if (span.start > cursor) {
      nodes.push(
        <React.Fragment key={`pre-${idx}`}>
          {text.slice(cursor - offset, span.start - offset)}
        </React.Fragment>
      );
    }
    const sliceStart = Math.max(span.start, offset);
    const sliceEnd = Math.min(span.end, end);
    const basePart = text.slice(sliceStart - offset, sliceEnd - offset);
    nodes.push(
      <ruby key={`r-${idx}`} className={highlightKanjiStyle ? 'font-semibold' : 'mx-0.5 font-semibold text-zinc-950'}>
        <span>{basePart}</span>
        <rt className="text-[10px] font-medium text-amber-700 select-none no-underline">
          {span.rt}
        </rt>
      </ruby>
    );
    cursor = sliceEnd;
  });

  if (cursor < end) {
    nodes.push(
      <React.Fragment key="tail">{text.slice(cursor - offset)}</React.Fragment>
    );
  }

  return nodes;
}

function renderTokenizedLine(
  parsed: ParsedRubyLine,
  tokens: JapaneseMorphToken[],
  patternSet: Set<string>,
  highlightKanji: boolean,
  onHighlightClick: ((term: string, kind: 'pattern' | 'kanji') => void) | undefined,
  lineIdx: number
): React.ReactNode {
  let cursor = 0;

  return tokens.map((tok, ti) => {
    const idx = parsed.plain.indexOf(tok.surface, cursor);
    const start = idx >= 0 ? idx : cursor;
    cursor = start + tok.surface.length;

    const isPattern =
      patternSet.has(tok.surface) || (tok.pos === 'particle' && patternSet.has(tok.base));
    const hasKanji = KANJI_TEST_RE.test(tok.surface);
    // Keep dictionary base form for verbs/adjectives when inspecting (e.g. 降っています -> 降る, 食べて -> 食べる)
    const lookupTerm =
      (tok.pos === 'verb' || tok.pos === 'adj') && tok.base && tok.base !== '*'
        ? tok.base
        : tok.surface;

    const inner = renderRubyContent(tok.surface, start, parsed.rubySpans, hasKanji && highlightKanji);

    if (isPattern) {
      if (onHighlightClick) {
        return (
          <button
            key={`${lineIdx}-tok-${ti}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onHighlightClick(tok.surface, 'pattern');
            }}
            title={`Tap to see meaning of 「${tok.surface}」`}
            className="inline underline decoration-[#2563EB] decoration-2 underline-offset-4 font-bold text-[#1D4ED8] bg-blue-50/90 hover:bg-blue-100 rounded px-0.5 transition-colors cursor-pointer"
          >
            {inner}
          </button>
        );
      }
      return (
        <span
          key={`${lineIdx}-tok-${ti}`}
          className="underline decoration-[#2563EB] decoration-2 underline-offset-4 font-bold text-[#1D4ED8] bg-blue-50/90 rounded px-0.5"
        >
          {inner}
        </span>
      );
    }

    if (highlightKanji && hasKanji) {
      const tooltip =
        lookupTerm !== tok.surface
          ? `Tap to inspect 「${tok.surface}」 (${lookupTerm})`
          : `Tap to inspect 「${tok.surface}」`;
      if (onHighlightClick) {
        return (
          <button
            key={`${lineIdx}-tok-${ti}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onHighlightClick(lookupTerm, 'kanji');
            }}
            title={tooltip}
            className="inline font-semibold text-[#C2410C] underline decoration-amber-400/80 decoration-2 underline-offset-4 hover:bg-[#FFF7D6] rounded px-0.5 transition-colors cursor-pointer"
          >
            {inner}
          </button>
        );
      }
      return (
        <span
          key={`${lineIdx}-tok-${ti}`}
          className="font-semibold text-[#C2410C] underline decoration-amber-400/80 decoration-2 underline-offset-4"
        >
          {inner}
        </span>
      );
    }

    return <span key={`${lineIdx}-tok-${ti}`}>{inner}</span>;
  });
}

function renderFallbackPlainSegment(
  segment: string,
  patternRegex: RegExp | null,
  highlightKanji: boolean,
  onHighlightClick: ((term: string, kind: 'pattern' | 'kanji') => void) | undefined,
  keyPrefix: string
): React.ReactNode {
  const tokens = patternRegex ? segment.split(patternRegex) : [segment];
  return tokens.map((tok, ti) => {
    if (!tok) return null;
    const isPattern = Boolean(patternRegex && patternRegex.test(tok));
    if (isPattern) {
      if (onHighlightClick) {
        return (
          <button
            key={`${keyPrefix}-p-${ti}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onHighlightClick(tok, 'pattern');
            }}
            title={`Tap to see meaning of 「${tok}」`}
            className="inline underline decoration-[#2563EB] decoration-2 underline-offset-4 font-bold text-[#1D4ED8] bg-blue-50/90 hover:bg-blue-100 rounded px-0.5 transition-colors cursor-pointer"
          >
            {tok}
          </button>
        );
      }
      return (
        <span
          key={`${keyPrefix}-p-${ti}`}
          className="underline decoration-[#2563EB] decoration-2 underline-offset-4 font-bold text-[#1D4ED8] bg-blue-50/90 rounded px-0.5"
        >
          {tok}
        </span>
      );
    }
    if (!highlightKanji || !KANJI_TEST_RE.test(tok)) {
      return <span key={`${keyPrefix}-t-${ti}`}>{tok}</span>;
    }
    return tok.split(KANJI_RUN_RE).map((sub, si) => {
      if (!sub) return null;
      if (KANJI_TEST_RE.test(sub)) {
        if (onHighlightClick) {
          return (
            <button
              key={`${keyPrefix}-k-${ti}-${si}`}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onHighlightClick(sub, 'kanji');
              }}
              title={`Tap to inspect 「${sub}」`}
              className="inline font-semibold text-[#C2410C] underline decoration-amber-400/80 decoration-2 underline-offset-4 hover:bg-[#FFF7D6] rounded px-0.5 transition-colors cursor-pointer"
            >
              {sub}
            </button>
          );
        }
        return (
          <span
            key={`${keyPrefix}-k-${ti}-${si}`}
            className="font-semibold text-[#C2410C] underline decoration-amber-400/80 decoration-2 underline-offset-4"
          >
            {sub}
          </span>
        );
      }
      return <span key={`${keyPrefix}-s-${ti}-${si}`}>{sub}</span>;
    });
  });
}

export const FuriganaText: React.FC<FuriganaTextProps> = ({
  text,
  className = '',
  highlightPatterns,
  highlightKanji = false,
  onHighlightClick,
}) => {
  const lines = useMemo(() => String(text || '').split('\n'), [text]);
  const parsedLines = useMemo(() => lines.map((l) => parseRubyLine(l)), [lines]);

  const cleanPatterns = useMemo(
    () =>
      Array.from(new Set((highlightPatterns || []).map((p) => p.trim()).filter(Boolean))).sort(
        (a, b) => b.length - a.length
      ),
    [highlightPatterns]
  );

  const patternSet = useMemo(() => new Set(cleanPatterns), [cleanPatterns]);
  const patternSplitRegex = useMemo(
    () => (cleanPatterns.length ? new RegExp(`(${cleanPatterns.map(escapeRegExp).join('|')})`) : null),
    [cleanPatterns]
  );

  const [morphMap, setMorphMap] = useState<Record<string, JapaneseMorphToken[]>>(() => {
    const init: Record<string, JapaneseMorphToken[]> = {};
    parsedLines.forEach((pl) => {
      const cached = getCachedMorphTokens(pl.plain.trim());
      if (cached) init[pl.plain.trim()] = cached;
    });
    return init;
  });

  useEffect(() => {
    if (!highlightKanji) return;
    let active = true;

    const toFetch = parsedLines
      .map((pl) => pl.plain.trim())
      .filter((s) => s && KANJI_TEST_RE.test(s) && !morphMap[s]);

    if (toFetch.length === 0) return;

    const unique = Array.from(new Set(toFetch));
    void Promise.all(
      unique.map(async (plain) => {
        const toks = await fetchMorphTokens(plain);
        return [plain, toks] as const;
      })
    ).then((entries) => {
      if (!active) return;
      setMorphMap((prev) => {
        let changed = false;
        const next = { ...prev };
        entries.forEach(([plain, toks]) => {
          if (toks.length > 0 && !next[plain]) {
            next[plain] = toks;
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    });

    return () => {
      active = false;
    };
  }, [highlightKanji, parsedLines, morphMap]);

  return (
    <div className={`space-y-2.5 leading-relaxed ${className}`}>
      {lines.map((line, li) => {
        if (!line.trim()) {
          return <div key={li} className="h-1" />;
        }

        const parsed = parsedLines[li];
        const plainKey = parsed.plain.trim();
        const tokens = highlightKanji ? morphMap[plainKey] : undefined;

        if (tokens && tokens.length > 0) {
          return (
            <p key={li} className="text-sm sm:text-[15px] text-zinc-800 jp-font leading-8">
              {renderTokenizedLine(
                parsed,
                tokens,
                patternSet,
                highlightKanji,
                onHighlightClick,
                li
              )}
            </p>
          );
        }

        const parts = line.split(/(\{[^|}]+\|[^}]+\})/g);
        return (
          <p key={li} className="text-sm sm:text-[15px] text-zinc-800 jp-font leading-8">
            {parts.map((part, pi) => {
              const match = part.match(/^\{([^|]+)\|([^}]+)\}$/);
              if (match) {
                const isBaseKanji = KANJI_TEST_RE.test(match[1]);
                const shouldHighlight = highlightKanji && isBaseKanji;
                if (shouldHighlight && onHighlightClick) {
                  return (
                    <ruby key={pi} className="mx-0.5 font-semibold text-zinc-950">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onHighlightClick(match[1], 'kanji');
                        }}
                        title={`Tap to inspect 「${match[1]}」`}
                        className="inline text-[#C2410C] underline decoration-amber-400/80 decoration-2 underline-offset-4 hover:bg-[#FFF7D6] rounded px-0.5 transition-colors cursor-pointer"
                      >
                        {match[1]}
                      </button>
                      <rt className="text-[10px] font-medium text-amber-700 select-none no-underline">
                        {match[2]}
                      </rt>
                    </ruby>
                  );
                }
                return (
                  <ruby key={pi} className="mx-0.5 font-semibold text-zinc-950">
                    <span
                      className={
                        shouldHighlight
                          ? 'text-[#C2410C] underline decoration-amber-400/80 decoration-2 underline-offset-4'
                          : undefined
                      }
                    >
                      {match[1]}
                    </span>
                    <rt className="text-[10px] font-medium text-amber-700 select-none no-underline">
                      {match[2]}
                    </rt>
                  </ruby>
                );
              }
              return renderFallbackPlainSegment(
                part,
                patternSplitRegex,
                highlightKanji,
                onHighlightClick,
                `${li}-${pi}`
              );
            })}
          </p>
        );
      })}
    </div>
  );
};
