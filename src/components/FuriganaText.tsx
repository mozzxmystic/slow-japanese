import React from 'react';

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

function renderPlainSegment(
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
  const lines = String(text || '').split('\n');
  const cleanPatterns = Array.from(
    new Set((highlightPatterns || []).map((p) => p.trim()).filter(Boolean))
  ).sort((a, b) => b.length - a.length);

  const patternSplitRegex = cleanPatterns.length
    ? new RegExp(`(${cleanPatterns.map(escapeRegExp).join('|')})`)
    : null;

  return (
    <div className={`space-y-2.5 leading-relaxed ${className}`}>
      {lines.map((line, li) => {
        if (!line.trim()) {
          return <div key={li} className="h-1" />;
        }
        const parts = line.split(/(\{[^|}]+\|[^}]+\})/g);
        return (
          <p key={li} className="text-sm sm:text-[15px] text-zinc-800 jp-font">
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
              return renderPlainSegment(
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


