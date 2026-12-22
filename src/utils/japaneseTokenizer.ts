import { openSourceApi } from '../services/openSourceApi';
import type { JapaneseMorphToken } from '../types/lms';

const tokenLineCache = new Map<string, JapaneseMorphToken[]>();
const pendingRequests = new Map<string, Promise<JapaneseMorphToken[]>>();

const FULLWIDTH_DIGIT_RE = /[０-９]/g;
const ARABIC_NUM_RE = /^[0-9,]+$/;
const KANJI_CHAR_RE = /[\u3400-\u4dbf\u4e00-\u9faf\u3005]/;
const KANJI_NUM_RE = /^[〇一二三四五六七八九十百千]+$/;

function normalizeDigits(s: string): string {
  return s.replace(FULLWIDTH_DIGIT_RE, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
  );
}

function parseKanjiInt(s: string): number | null {
  if (!KANJI_NUM_RE.test(s)) return null;
  const digitMap: Record<string, number> = {
    〇: 0,
    一: 1,
    二: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9,
  };
  const unitMap: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };
  let total = 0;
  let current = 0;
  for (const ch of s) {
    if (ch in digitMap) {
      current = digitMap[ch];
    } else if (ch in unitMap) {
      total += (current || 1) * unitMap[ch];
      current = 0;
    }
  }
  return total + current;
}

export function numberToKanji(n: number): string {
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) return String(n);
  if (n === 0) return '〇';
  const digits = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (n < 10) return digits[n];
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    return `${tens === 1 ? '' : digits[tens]}十${digits[ones]}`;
  }
  if (n < 1000) {
    const hundreds = Math.floor(n / 100);
    const rest = n % 100;
    return `${hundreds === 1 ? '' : digits[hundreds]}百${rest ? numberToKanji(rest) : ''}`;
  }
  if (n < 10000) {
    const thousands = Math.floor(n / 1000);
    const rest = n % 1000;
    return `${thousands === 1 ? '' : digits[thousands]}千${rest ? numberToKanji(rest) : ''}`;
  }
  return String(n);
}

export function numberToHiragana(n: number): string {
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) return '';
  if (n === 0) return 'れい';
  const ones = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
  const hundredsMap: Record<number, string> = {
    1: 'ひゃく',
    2: 'にひゃく',
    3: 'さんびゃく',
    4: 'よんひゃく',
    5: 'ごひゃく',
    6: 'ろっぴゃく',
    7: 'ななひゃく',
    8: 'はっぴゃく',
    9: 'きゅうひゃく',
  };
  const thousandsMap: Record<number, string> = {
    1: 'せん',
    2: 'にせん',
    3: 'さんぜん',
    4: 'よんせん',
    5: 'ごせん',
    6: 'ろくせん',
    7: 'ななせん',
    8: 'はっせん',
    9: 'きゅうせん',
  };

  let rem = n;
  let out = '';

  if (rem >= 10000) {
    const man = Math.floor(rem / 10000);
    out += `${numberToHiragana(man)}まん`;
    rem %= 10000;
  }
  if (rem >= 1000) {
    const sen = Math.floor(rem / 1000);
    out += thousandsMap[sen] || '';
    rem %= 1000;
  }
  if (rem >= 100) {
    const hyaku = Math.floor(rem / 100);
    out += hundredsMap[hyaku] || '';
    rem %= 100;
  }
  if (rem >= 10) {
    const juu = Math.floor(rem / 10);
    out += juu === 1 ? 'じゅう' : `${ones[juu]}じゅう`;
    rem %= 10;
  }
  if (rem > 0) {
    out += ones[rem];
  }
  return out;
}

function getMonthReading(n: number): string {
  const special: Record<number, string> = {
    4: 'しがつ',
    7: 'しちがつ',
    9: 'くがつ',
  };
  if (special[n]) return special[n];
  return `${numberToHiragana(n)}がつ`;
}

function getHourReading(n: number): string {
  const special: Record<number, string> = {
    4: 'よじ',
    7: 'しちじ',
    9: 'くじ',
  };
  if (special[n]) return special[n];
  return `${numberToHiragana(n)}じ`;
}

function getDayReading(n: number): string {
  const special: Record<number, string> = {
    1: 'ついたち',
    2: 'ふつか',
    3: 'みっか',
    4: 'よっか',
    5: 'いつか',
    6: 'むいか',
    7: 'なのか',
    8: 'ようか',
    9: 'ここのか',
    10: 'とおか',
    14: 'じゅうよっか',
    20: 'はつか',
    24: 'にじゅうよっか',
  };
  if (special[n]) return special[n];
  return `${numberToHiragana(n)}にち`;
}

function getSokuonCounter(n: number, base: string, hSuffix?: string, bSuffix?: string): string {
  if (n > 0 && n % 10 === 0 && n < 100) {
    const tens = n / 10;
    const prefix = tens === 1 ? 'じゅっ' : `${numberToHiragana(tens * 10).replace(/じゅう$/, 'じゅっ')}`;
    return `${prefix}${hSuffix || base}`;
  }
  const ones = n % 10;
  const tensPart = n >= 10 ? numberToHiragana(n - ones) : '';
  if (ones === 1) return `${tensPart}いっ${hSuffix || base}`;
  if (ones === 3 && bSuffix) return `${tensPart}さん${bSuffix}`;
  if (ones === 6 && hSuffix) return `${tensPart}ろっ${hSuffix}`;
  if (ones === 8) return `${tensPart}はっ${hSuffix || base}`;
  return `${numberToHiragana(n)}${base}`;
}

export function getNumberCounterReading(
  numStr: string,
  counter: string,
  fallbackCounterReading?: string
): string | null {
  const normalized = normalizeDigits(numStr).replace(/,/g, '');
  let n: number | null = null;
  if (ARABIC_NUM_RE.test(normalized)) {
    n = parseInt(normalized, 10);
  } else {
    n = parseKanjiInt(normalized);
  }
  if (n === null || !Number.isFinite(n) || n < 0 || n > 99999999) return null;

  switch (counter) {
    case '月':
      return getMonthReading(n);
    case '時':
      return getHourReading(n);
    case '時間':
      return `${getHourReading(n)}かん`;
    case '日':
      return getDayReading(n);
    case '日間':
      return n === 1 ? 'いちにちかん' : `${getDayReading(n)}かん`;
    case '年':
      if (n === 4) return 'よねん';
      if (n === 7) return 'ななねん';
      if (n === 9) return 'くねん';
      return `${numberToHiragana(n)}ねん`;
    case '年間':
      return `${getNumberCounterReading(String(n), '年') || `${numberToHiragana(n)}ねん`}かん`;
    case '分':
      if (n === 0) return 'れいふん';
      if (n % 10 === 4) return `${n >= 10 ? numberToHiragana(n - 4) : ''}よんぷん`;
      if (n % 10 === 3) return `${n >= 10 ? numberToHiragana(n - 3) : ''}さんぷん`;
      return getSokuonCounter(n, 'ふん', 'ぷん');
    case '分間':
      return `${getNumberCounterReading(String(n), '分')}かん`;
    case '秒':
      return `${numberToHiragana(n)}びょう`;
    case '人':
      if (n === 1) return 'ひとり';
      if (n === 2) return 'ふたり';
      if (n === 4) return 'よにん';
      return `${numberToHiragana(n)}にん`;
    case '円':
      return `${numberToHiragana(n)}えん`;
    case '歳':
    case '才':
      if (n === 20) return 'はたち';
      return getSokuonCounter(n, 'さい');
    case '階':
      if (n % 10 === 3) return `${n >= 10 ? numberToHiragana(n - 3) : ''}さんがい`;
      return getSokuonCounter(n, 'かい');
    case '回':
      return getSokuonCounter(n, 'かい');
    case '枚':
      return `${numberToHiragana(n)}まい`;
    case '台':
      return `${numberToHiragana(n)}だい`;
    case '冊':
      return getSokuonCounter(n, 'さつ');
    case '本':
      return getSokuonCounter(n, 'ほん', 'ぽん', 'ぼん');
    case '匹':
      return getSokuonCounter(n, 'ひき', 'ぴき', 'びき');
    case '杯':
      return getSokuonCounter(n, 'はい', 'ぱい', 'ばい');
    case '個':
      return getSokuonCounter(n, 'こ');
    case '番':
      return `${numberToHiragana(n)}ばん`;
    case '号':
      return `${numberToHiragana(n)}ごう`;
    case '度':
      return `${numberToHiragana(n)}ど`;
    case '週':
      return getSokuonCounter(n, 'しゅう');
    case '週間':
      return `${getSokuonCounter(n, 'しゅう')}かん`;
    case 'か月':
    case 'ヶ月':
    case 'カ月':
      return getSokuonCounter(n, 'かげつ');
    case 'つ': {
      const tsuMap: Record<number, string> = {
        1: 'ひとつ',
        2: 'ふたつ',
        3: 'みっつ',
        4: 'よっつ',
        5: 'いつつ',
        6: 'むっつ',
        7: 'ななつ',
        8: 'やっつ',
        9: 'ここのつ',
        10: 'とお',
      };
      return tsuMap[n] || `${numberToHiragana(n)}つ`;
    }
    default: {
      const baseNum = numberToHiragana(n);
      if (!baseNum) return null;
      if (fallbackCounterReading && fallbackCounterReading !== '*') {
        return `${baseNum}${fallbackCounterReading}`;
      }
      return null;
    }
  }
}

const KNOWN_KANJI_COUNTERS = new Set([
  '月',
  '時',
  '日',
  '年',
  '分',
  '秒',
  '人',
  '円',
  '歳',
  '才',
  '階',
  '回',
  '枚',
  '台',
  '冊',
  '本',
  '匹',
  '杯',
  '個',
  '番',
  '号',
  '度',
  '週',
  '点',
  '章',
  '課',
  '駅',
  '名',
]);

export function normalizeMorphTokens(tokens: JapaneseMorphToken[]): JapaneseMorphToken[] {
  const out: JapaneseMorphToken[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const cleanSurface = normalizeDigits(tok.surface);
    const isArabicNum = ARABIC_NUM_RE.test(cleanSurface) && /[0-9]/.test(cleanSurface);
    const isKanjiNum = KANJI_NUM_RE.test(tok.surface);

    // Combine consecutive Arabic number tokens if split (rare)
    if (isArabicNum || isKanjiNum) {
      let numSurface = tok.surface;
      let j = i + 1;
      while (
        isArabicNum &&
        j < tokens.length &&
        ARABIC_NUM_RE.test(normalizeDigits(tokens[j].surface)) &&
        /[0-9]/.test(normalizeDigits(tokens[j].surface))
      ) {
        numSurface += tokens[j].surface;
        j++;
      }

      if (j < tokens.length) {
        const next = tokens[j];
        const next2 = tokens[j + 1];

        // Check 3-token counter like 2 + 時 + 間, 3 + 週 + 間, 5 + 分 + 間, 10 + 日 + 間
        if (
          next2 &&
          next2.surface === '間' &&
          (next.surface === '時' ||
            next.surface === '週' ||
            next.surface === '分' ||
            next.surface === '日' ||
            next.surface === '年')
        ) {
          const comboCounter = `${next.surface}間`;
          const reading = getNumberCounterReading(numSurface, comboCounter);
          if (reading) {
            out.push({
              surface: `${numSurface}${comboCounter}`,
              base: `${numSurface}${comboCounter}`,
              reading,
              pos: 'noun',
              isClickable: true,
            });
            i = j + 1;
            continue;
          }
        }

        const shouldMergeArabic = isArabicNum && (KANJI_CHAR_RE.test(next.surface) || next.surface === 'つ');
        const shouldMergeKanji = isKanjiNum && KNOWN_KANJI_COUNTERS.has(next.surface);

        if (shouldMergeArabic || shouldMergeKanji) {
          const reading = getNumberCounterReading(numSurface, next.surface, next.reading);
          const mergedSurface = `${numSurface}${next.surface}`;
          out.push({
            surface: mergedSurface,
            base: mergedSurface,
            reading: reading || `${numSurface}${next.reading || next.surface}`,
            pos: 'noun',
            isClickable: true,
          });
          i = j;
          continue;
        }
      }
    }

    // Also normalize single merged tokens from IPADIC like "8月" or "４時"
    const inlineMatch = cleanSurface.match(/^([0-9,]+)([\u3400-\u4dbf\u4e00-\u9faf]+|つ)$/);
    if (inlineMatch) {
      const reading = getNumberCounterReading(inlineMatch[1], inlineMatch[2], tok.reading);
      if (reading) {
        out.push({
          ...tok,
          reading,
          isClickable: true,
        });
        continue;
      }
    }

    out.push(tok);
  }

  return out;
}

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
      const raw = Array.isArray(res?.tokenized?.[0]) ? res.tokenized[0] : [];
      const toks = normalizeMorphTokens(raw);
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

export function expandKanjiNumberVariant(term: string): string | null {
  const normalized = normalizeDigits(term.trim()).replace(/,/g, '');
  const m = normalized.match(/^([0-9]+)(.+)$/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  if (!Number.isFinite(n) || n > 9999) return null;
  return `${numberToKanji(n)}${m[2]}`;
}
