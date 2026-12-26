import {
  HIRAGANA_DAKUTEN_ROWS,
  HIRAGANA_SEION_ROWS,
  HIRAGANA_VARIATION_RULES,
  HIRAGANA_YOON_ROWS,
  KATAKANA_DAKUTEN_ROWS,
  KATAKANA_EXTENDED_LOANWORDS,
  KATAKANA_SEION_ROWS,
  KATAKANA_VARIATION_RULES,
  KATAKANA_YOON_ROWS,
  type KanaCell,
  type KanaVariationRule,
} from './kanaLibrary';
import type { CourseItem, LessonItem } from '../types/lms';

export const STARTER_KANA_COURSE_ID = 'starter-kana-zero-to-hero';

export interface KanaLessonMeta {
  lessonId: string;
  script: 'hiragana' | 'katakana';
  title: string;
  subtitle: string;
  chars: KanaCell[];
  traceChars: string[];
  rules?: KanaVariationRule[];
  loanwords?: { jp: string; romaji: string; meaning: string }[];
}

function rowCells(rows: { cells: (KanaCell | null)[] }[], rowIndex: number): KanaCell[] {
  const row = rows[rowIndex];
  if (!row) return [];
  return row.cells.filter((c): c is KanaCell => Boolean(c));
}

function firstCharList(cells: KanaCell[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of cells) {
    const ch = Array.from(c.kana)[0];
    if (ch && !seen.has(ch)) {
      seen.add(ch);
      out.push(ch);
    }
  }
  return out;
}

const HIRAGANA_LESSONS: KanaLessonMeta[] = [
  {
    lessonId: 'kana-h-01-vowels',
    script: 'hiragana',
    title: 'Hiragana 1: Vowels (あ い う え お)',
    subtitle: 'Your very first 5 Japanese sounds — every syllable builds on these.',
    chars: rowCells(HIRAGANA_SEION_ROWS, 0),
    traceChars: ['あ', 'い', 'う', 'え', 'お'],
  },
  {
    lessonId: 'kana-h-02-k',
    script: 'hiragana',
    title: 'Hiragana 2: K-Row (か き く け こ)',
    subtitle: 'Clear crisp K sounds + starter words like kasa (umbrella) & kodomo (child).',
    chars: rowCells(HIRAGANA_SEION_ROWS, 1),
    traceChars: ['か', 'き', 'く', 'け', 'こ'],
  },
  {
    lessonId: 'kana-h-03-s',
    script: 'hiragana',
    title: 'Hiragana 3: S-Row (さ し す せ そ)',
    subtitle: 'Watch out for し ("shi", not "si") — and learn sushi & sora!',
    chars: rowCells(HIRAGANA_SEION_ROWS, 2),
    traceChars: ['さ', 'し', 'す', 'せ', 'そ'],
  },
  {
    lessonId: 'kana-h-04-t',
    script: 'hiragana',
    title: 'Hiragana 4: T-Row (た ち つ て と)',
    subtitle: 'Two classics to master: ち ("chi") and つ ("tsu").',
    chars: rowCells(HIRAGANA_SEION_ROWS, 3),
    traceChars: ['た', 'ち', 'つ', 'て', 'と'],
  },
  {
    lessonId: 'kana-h-05-n',
    script: 'hiragana',
    title: 'Hiragana 5: N-Row (な に ぬ ね の)',
    subtitle: 'Meet essential words like nihon (Japan), neko (cat), and nomimono (drink).',
    chars: rowCells(HIRAGANA_SEION_ROWS, 4),
    traceChars: ['な', 'に', 'ぬ', 'ね', 'の'],
  },
  {
    lessonId: 'kana-h-06-h',
    script: 'hiragana',
    title: 'Hiragana 6: H-Row (は ひ ふ へ ほ)',
    subtitle: 'Learn soft ふ ("fu") and why は/へ sound like "wa"/"e" as particles.',
    chars: rowCells(HIRAGANA_SEION_ROWS, 5),
    traceChars: ['は', 'ひ', 'ふ', 'へ', 'ほ'],
  },
  {
    lessonId: 'kana-h-07-m',
    script: 'hiragana',
    title: 'Hiragana 7: M-Row (ま み む め も)',
    subtitle: 'Five smooth strokes for mado, mizu, mushi, me, and mori.',
    chars: rowCells(HIRAGANA_SEION_ROWS, 6),
    traceChars: ['ま', 'み', 'む', 'め', 'も'],
  },
  {
    lessonId: 'kana-h-08-y',
    script: 'hiragana',
    title: 'Hiragana 8: Y-Row (や ゆ よ)',
    subtitle: 'Just 3 letters — and their mini versions (ゃ ゅ ょ) blend sounds later!',
    chars: rowCells(HIRAGANA_SEION_ROWS, 7),
    traceChars: ['や', 'ゆ', 'よ'],
  },
  {
    lessonId: 'kana-h-09-r',
    script: 'hiragana',
    title: 'Hiragana 9: R-Row (ら り る れ ろ)',
    subtitle: 'A light tongue-tap between English "R" and "L".',
    chars: rowCells(HIRAGANA_SEION_ROWS, 8),
    traceChars: ['ら', 'り', 'る', 'れ', 'ろ'],
  },
  {
    lessonId: 'kana-h-10-wn',
    script: 'hiragana',
    title: 'Hiragana 10: W-Row & N (わ を ん)',
    subtitle: 'Finish the core 46 Hiragana! を is the object particle read "o".',
    chars: rowCells(HIRAGANA_SEION_ROWS, 9),
    traceChars: ['わ', 'を', 'ん'],
  },
  {
    lessonId: 'kana-h-11-dakuten',
    script: 'hiragana',
    title: 'Hiragana 11: Dakuten & Handakuten (が/ざ/だ/ば/ぱ)',
    subtitle: 'Two tiny dots (゛) voice consonants; a circle (゜) makes "p" sounds.',
    chars: [
      ...rowCells(HIRAGANA_DAKUTEN_ROWS, 0).slice(0, 2),
      ...rowCells(HIRAGANA_DAKUTEN_ROWS, 1).slice(0, 2),
      ...rowCells(HIRAGANA_DAKUTEN_ROWS, 2).slice(0, 2),
      ...rowCells(HIRAGANA_DAKUTEN_ROWS, 3).slice(0, 2),
      ...rowCells(HIRAGANA_DAKUTEN_ROWS, 4).slice(0, 2),
    ],
    traceChars: ['が', 'じ', 'だ', 'ば', 'ぱ'],
    rules: HIRAGANA_VARIATION_RULES.slice(0, 1),
  },
  {
    lessonId: 'kana-h-12-yoon-rules',
    script: 'hiragana',
    title: 'Hiragana 12: Blended Yōon, Small っ & Long Vowels',
    subtitle: 'Unlock full Japanese reading: きゃ/しゃ/ちゃ, pauses, and particle rules.',
    chars: [
      ...rowCells(HIRAGANA_YOON_ROWS, 0).slice(0, 1),
      ...rowCells(HIRAGANA_YOON_ROWS, 2).slice(0, 3),
      ...rowCells(HIRAGANA_YOON_ROWS, 4).slice(0, 3),
      ...rowCells(HIRAGANA_YOON_ROWS, 5).slice(0, 1),
      ...rowCells(HIRAGANA_YOON_ROWS, 10).slice(0, 1),
    ],
    traceChars: ['き', 'ゃ', 'し', 'ゅ', 'ち', 'ょ'],
    rules: HIRAGANA_VARIATION_RULES.slice(1),
  },
];

const KATAKANA_LESSONS: KanaLessonMeta[] = [
  {
    lessonId: 'kana-k-01-vowels',
    script: 'katakana',
    title: 'Katakana 1: Vowels (ア イ ウ エ オ)',
    subtitle: 'Angular, crisp characters used for loanwords, menus, and emphasis.',
    chars: rowCells(KATAKANA_SEION_ROWS, 0),
    traceChars: ['ア', 'イ', 'ウ', 'エ', 'オ'],
  },
  {
    lessonId: 'kana-k-02-k',
    script: 'katakana',
    title: 'Katakana 2: K-Row (カ キ ク ケ コ)',
    subtitle: 'Spot the sharp shapes — カ resembles Hiragana か without the dot!',
    chars: rowCells(KATAKANA_SEION_ROWS, 1),
    traceChars: ['カ', 'キ', 'ク', 'ケ', 'コ'],
  },
  {
    lessonId: 'kana-k-03-s',
    script: 'katakana',
    title: 'Katakana 3: S-Row (サ シ ス セ ソ)',
    subtitle: 'Pay close attention to シ ("shi") and ソ ("so") stroke directions.',
    chars: rowCells(KATAKANA_SEION_ROWS, 2),
    traceChars: ['サ', 'シ', 'ス', 'セ', 'ソ'],
  },
  {
    lessonId: 'kana-k-04-t',
    script: 'katakana',
    title: 'Katakana 4: T-Row (タ チ ツ テ ト)',
    subtitle: 'Compare ツ ("tsu") vertical ticks vs シ ("shi") horizontal ticks!',
    chars: rowCells(KATAKANA_SEION_ROWS, 3),
    traceChars: ['タ', 'チ', 'ツ', 'テ', 'ト'],
  },
  {
    lessonId: 'kana-k-05-n',
    script: 'katakana',
    title: 'Katakana 5: N-Row (ナ ニ ヌ ネ ノ)',
    subtitle: 'Simple, clean strokes — you will see these constantly on café signs.',
    chars: rowCells(KATAKANA_SEION_ROWS, 4),
    traceChars: ['ナ', 'ニ', 'ヌ', 'ネ', 'ノ'],
  },
  {
    lessonId: 'kana-k-06-h',
    script: 'katakana',
    title: 'Katakana 6: H-Row (ハ ヒ フ ヘ ホ)',
    subtitle: 'Notice how ヘ looks almost identical to Hiragana へ.',
    chars: rowCells(KATAKANA_SEION_ROWS, 5),
    traceChars: ['ハ', 'ヒ', 'フ', 'ヘ', 'ホ'],
  },
  {
    lessonId: 'kana-k-07-m',
    script: 'katakana',
    title: 'Katakana 7: M-Row (マ ミ ム メ モ)',
    subtitle: 'Great milestone — learn to spot メ on menus (e.g. メニュー).',
    chars: rowCells(KATAKANA_SEION_ROWS, 6),
    traceChars: ['マ', 'ミ', 'ム', 'メ', 'モ'],
  },
  {
    lessonId: 'kana-k-08-y',
    script: 'katakana',
    title: 'Katakana 8: Y-Row (ヤ ユ ヨ)',
    subtitle: 'Three bold characters used inside countless foreign words.',
    chars: rowCells(KATAKANA_SEION_ROWS, 7),
    traceChars: ['ヤ', 'ユ', 'ヨ'],
  },
  {
    lessonId: 'kana-k-09-r',
    script: 'katakana',
    title: 'Katakana 9: R-Row (ラ リ ル レ ロ)',
    subtitle: 'Meet everyday loanwords: ラーメン, リスト, ルーム, レストラン!',
    chars: rowCells(KATAKANA_SEION_ROWS, 8),
    traceChars: ['ラ', 'リ', 'ル', 'レ', 'ロ'],
  },
  {
    lessonId: 'kana-k-10-wn',
    script: 'katakana',
    title: 'Katakana 10: W-Row & N (ワ ヲ ン)',
    subtitle: 'Notice ン ("n") ticks horizontally like シ ("shi"), unlike ソ ("so").',
    chars: rowCells(KATAKANA_SEION_ROWS, 9),
    traceChars: ['ワ', 'ヲ', 'ン'],
  },
  {
    lessonId: 'kana-k-11-dakuten',
    script: 'katakana',
    title: 'Katakana 11: Dakuten & Handakuten (ガ/ザ/ダ/バ/パ)',
    subtitle: 'Voice Katakana sounds for words like ゲーム, バス, and パン.',
    chars: [
      ...rowCells(KATAKANA_DAKUTEN_ROWS, 0).slice(0, 2),
      ...rowCells(KATAKANA_DAKUTEN_ROWS, 1).slice(0, 2),
      ...rowCells(KATAKANA_DAKUTEN_ROWS, 2).slice(0, 2),
      ...rowCells(KATAKANA_DAKUTEN_ROWS, 3).slice(0, 2),
      ...rowCells(KATAKANA_DAKUTEN_ROWS, 4).slice(0, 2),
    ],
    traceChars: ['ガ', 'ジ', 'ダ', 'バ', 'パ'],
  },
  {
    lessonId: 'kana-k-12-yoon-loanwords',
    script: 'katakana',
    title: 'Katakana 12: Yōon, Lookalikes & Loanwords',
    subtitle: 'Master ー long dashes, シ/ツ・ソ/ン lookalikes, and ファ/ティ/ヴ.',
    chars: [
      ...rowCells(KATAKANA_YOON_ROWS, 0).slice(0, 1),
      ...rowCells(KATAKANA_YOON_ROWS, 2).slice(0, 3),
      ...rowCells(KATAKANA_YOON_ROWS, 3).slice(0, 1),
      ...rowCells(KATAKANA_YOON_ROWS, 4).slice(0, 3),
      ...rowCells(KATAKANA_YOON_ROWS, 5).slice(0, 1),
    ],
    traceChars: firstCharList([
      { kana: 'シ', romaji: 'shi' },
      { kana: 'ツ', romaji: 'tsu' },
      { kana: 'ソ', romaji: 'so' },
      { kana: 'ン', romaji: 'n' },
    ]),
    rules: KATAKANA_VARIATION_RULES,
    loanwords: KATAKANA_EXTENDED_LOANWORDS.map((lw) => ({
      jp: lw.example?.jp || lw.kana,
      romaji: lw.example?.romaji || lw.romaji,
      meaning: lw.example?.meaning || lw.romaji,
    })),
  },
];

export const ALL_KANA_LESSONS: KanaLessonMeta[] = [...HIRAGANA_LESSONS, ...KATAKANA_LESSONS];

export const KANA_LESSON_META_MAP = new Map<string, KanaLessonMeta>(
  ALL_KANA_LESSONS.map((m) => [m.lessonId, m])
);

export const KANA_INTRO_LESSON_ID = 'kana-00-welcome-blueprint';

const introLesson: LessonItem = {
  id: KANA_INTRO_LESSON_ID,
  courseId: STARTER_KANA_COURSE_ID,
  title: 'Start Here: Meet Bachi & Fastest Blueprint (0→N1)',
  duration: '2 min',
  orderIndex: 0,
  contentText:
    'Welcome to NihongoFlash! Meet Bachi the Flash Bee, discover the 3 Japanese scripts (Hiragana, Katakana, Kanji), and see the fastest roadmap from zero to speaking.',
  media: [],
};

const kanaCourseLessons: LessonItem[] = [
  introLesson,
  ...ALL_KANA_LESSONS.map((meta, idx) => ({
    id: meta.lessonId,
    courseId: STARTER_KANA_COURSE_ID,
    title: meta.title,
    duration: '5 min',
    orderIndex: idx + 1,
    contentText: `${meta.title}\n${meta.subtitle}\n${meta.chars
      .map((c) => `${c.kana} (${c.romaji})${c.example ? ` — ${c.example.jp} (${c.example.meaning})` : ''}`)
      .join('\n')}`,
    media: [],
  })),
];

export const STARTER_KANA_COURSE: CourseItem = {
  id: STARTER_KANA_COURSE_ID,
  level: 'N5',
  title: 'Start Here: Hiragana & Katakana (0 → Reading)',
  description:
    'Interactive step-by-step Japanese alphabet course guided by Bachi. Every unit combines See & Hear, KanjiVG Stroke Tracing, Speaking Check, Duolingo-style Quiz + Pairs, and a Cute Kana Snake test!',
  mentorName: 'Bachi · NihongoFlash Guide',
  duration: '25 lessons · ~2 hrs',
  coverType: 'custom',
  thumbnailSymbol: 'あア',
  thumbnailLabel: 'STEP 0 · KANA',
  isPublished: true,
  lessons: kanaCourseLessons,
};
