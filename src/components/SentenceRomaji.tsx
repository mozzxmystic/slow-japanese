import React, { useEffect, useMemo, useState } from 'react';
import type { JapaneseMorphToken } from '../types/lms';
import { kanaToRomaji, stripFurigana } from '../utils/japanese';
import {
  fetchMorphTokens,
  getCachedMorphTokens,
  getNumberCounterReading,
  normalizeMorphTokens,
} from '../utils/japaneseTokenizer';

const PUNCT_MAP: Record<string, string> = {
  '。': '.',
  '、': ',',
  '？': '?',
  '！': '!',
  '「': '"',
  '」': '"',
  '『': '"',
  '』': '"',
  '・': ' ',
  '〜': '~',
  '～': '~',
};

function expandNumberCounters(text: string): string {
  return text.replace(
    /([0-9０-９,]+)(時間|日間|年間|分間|週間|か月|ヶ月|カ月|[月時日年分秒人円歳才階回枚台冊本匹杯個番号度週つ])/g,
    (full, numStr, counter) => {
      const reading = getNumberCounterReading(numStr, counter);
      return reading || full;
    }
  );
}

function tokensToRomaji(rawTokens: JapaneseMorphToken[]): string {
  const tokens = normalizeMorphTokens(rawTokens);
  const parts: string[] = [];

  for (const tok of tokens) {
    const surface = tok.surface.trim();
    if (!surface) continue;

    if (PUNCT_MAP[surface]) {
      const p = PUNCT_MAP[surface];
      if (parts.length > 0 && p !== '"') {
        parts[parts.length - 1] = `${parts[parts.length - 1]}${p}`;
      } else {
        parts.push(p);
      }
      continue;
    }

    // Handle natural pronunciation for grammatical particles は / へ / を
    let rom = '';
    if (tok.pos === 'particle' && surface === 'は') {
      rom = 'wa';
    } else if (tok.pos === 'particle' && surface === 'へ') {
      rom = 'e';
    } else if (tok.pos === 'particle' && surface === 'を') {
      rom = 'o';
    } else if (tok.reading && tok.reading !== '*') {
      rom = kanaToRomaji(expandNumberCounters(tok.reading));
    } else {
      rom = kanaToRomaji(expandNumberCounters(surface));
    }

    if (!rom) continue;
    // Strip stray trailing fullwidth spaces/punctuation inside token
    rom = rom
      .replace(/。/g, '.')
      .replace(/、/g, ',')
      .replace(/？/g, '?')
      .replace(/！/g, '!');
    parts.push(rom);
  }

  return parts.join(' ').replace(/\s+([.,?!])/g, '$1').trim();
}

function buildQuickFallbackRomaji(rawText: string): string {
  // Replace {kanji|reading} with reading so quick fallback still gets accurate romaji for furigana parts
  const expanded = expandNumberCounters(
    rawText
      .replace(/\{[^|{}]+\|([^|{}]+)\}/g, '$1')
      .replace(/。/g, '. ')
      .replace(/、/g, ', ')
      .replace(/？/g, '? ')
      .replace(/！/g, '! ')
      .trim()
  );
  const hasKanji = /[\u3400-\u4dbf\u4e00-\u9faf]/.test(expanded);
  if (hasKanji) return '';
  return kanaToRomaji(expanded).replace(/\s+([.,?!])/g, '$1').trim();
}

interface SentenceRomajiProps {
  text: string;
  className?: string;
}

export const SentenceRomaji: React.FC<SentenceRomajiProps> = ({ text, className = '' }) => {
  const plain = useMemo(() => stripFurigana(text || '').trim(), [text]);
  const fallback = useMemo(() => buildQuickFallbackRomaji(text || ''), [text]);

  const [romaji, setRomaji] = useState<string>(() => {
    const cached = getCachedMorphTokens(plain);
    if (cached && cached.length > 0) return tokensToRomaji(cached);
    return fallback;
  });

  useEffect(() => {
    if (!plain) {
      setRomaji('');
      return;
    }
    const cached = getCachedMorphTokens(plain);
    if (cached && cached.length > 0) {
      setRomaji(tokensToRomaji(cached));
      return;
    }

    let alive = true;
    void fetchMorphTokens(plain).then((toks) => {
      if (!alive || !toks.length) return;
      setRomaji(tokensToRomaji(toks));
    });

    return () => {
      alive = false;
    };
  }, [plain]);

  if (!romaji) return null;

  return (
    <div className={`text-[11px] font-medium text-amber-700/90 italic leading-snug ${className}`}>
      {romaji}
    </div>
  );
};
