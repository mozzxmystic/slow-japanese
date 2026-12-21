import { openSourceApi } from '../services/openSourceApi';
import type { JapaneseMorphToken } from '../types/lms';

const tokenLineCache = new Map<string, JapaneseMorphToken[]>();
const pendingRequests = new Map<string, Promise<JapaneseMorphToken[]>>();

export function getCachedMorphTokens(line: string): JapaneseMorphToken[] | null {
  return tokenLineCache.get(line) ?? null;
}

export async function fetchMorphTokens(line: string): Promise<JapaneseMorphToken[]> {
  const clean = line.trim();
  if (!clean) return [];

  const hit = tokenLineCache.get(clean);
  if (hit) return hit;

  const inflight = pendingRequests.get(clean);
  if (inflight) return inflight;

  const req = openSourceApi
    .tokenizeJapaneseLines([clean])
    .then((res) => {
      const toks = Array.isArray(res?.tokenized?.[0]) ? res.tokenized[0] : [];
      tokenLineCache.set(clean, toks);
      return toks;
    })
    .catch(() => [] as JapaneseMorphToken[])
    .finally(() => {
      pendingRequests.delete(clean);
    });

  pendingRequests.set(clean, req);
  return req;
}

export interface ParsedRubyLine {
  plain: string;
  // Map of starting character index in `plain` -> { end: exclusive char index, base, rt }
  rubySpans: { start: number; end: number; base: string; rt: string }[];
}

export function parseRubyLine(rawLine: string): ParsedRubyLine {
  const rubySpans: { start: number; end: number; base: string; rt: string }[] = [];
  let plain = '';
  const regex = /\{([^|{}]+)\|([^|{}]+)\}/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(rawLine)) !== null) {
    if (match.index > lastIndex) {
      plain += rawLine.slice(lastIndex, match.index);
    }
    const base = match[1];
    const rt = match[2];
    const start = plain.length;
    plain += base;
    rubySpans.push({ start, end: plain.length, base, rt });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < rawLine.length) {
    plain += rawLine.slice(lastIndex);
  }

  return { plain, rubySpans };
}
