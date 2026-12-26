import type { JlptLevel } from '../types/lms';
import { openSourceApi } from '../services/openSourceApi';
import type { BattlePrompt, BossStage } from '../data/riderRpgData';

interface PromptEntry {
  question: string;
  answer: string;
  hint: string;
  speakText: string;
}

const HIRAGANA_POOL: PromptEntry[] = [
  { question: 'あ', answer: 'a', hint: 'Read this Hiragana', speakText: 'あ' },
  { question: 'い', answer: 'i', hint: 'Read this Hiragana', speakText: 'い' },
  { question: 'う', answer: 'u', hint: 'Read this Hiragana', speakText: 'う' },
  { question: 'え', answer: 'e', hint: 'Read this Hiragana', speakText: 'え' },
  { question: 'お', answer: 'o', hint: 'Read this Hiragana', speakText: 'お' },
  { question: 'か', answer: 'ka', hint: 'k-row', speakText: 'か' },
  { question: 'き', answer: 'ki', hint: 'k-row', speakText: 'き' },
  { question: 'く', answer: 'ku', hint: 'k-row', speakText: 'く' },
  { question: 'け', answer: 'ke', hint: 'k-row', speakText: 'け' },
  { question: 'こ', answer: 'ko', hint: 'k-row', speakText: 'こ' },
  { question: 'さ', answer: 'sa', hint: 's-row', speakText: 'さ' },
  { question: 'し', answer: 'shi', hint: 'not "si"', speakText: 'し' },
  { question: 'す', answer: 'su', hint: 's-row', speakText: 'す' },
  { question: 'せ', answer: 'se', hint: 's-row', speakText: 'せ' },
  { question: 'そ', answer: 'so', hint: 's-row', speakText: 'そ' },
  { question: 'た', answer: 'ta', hint: 't-row', speakText: 'た' },
  { question: 'ち', answer: 'chi', hint: 'not "ti"', speakText: 'ち' },
  { question: 'つ', answer: 'tsu', hint: 'not "tu"', speakText: 'つ' },
  { question: 'て', answer: 'te', hint: 't-row', speakText: 'て' },
  { question: 'と', answer: 'to', hint: 't-row', speakText: 'と' },
  { question: 'な', answer: 'na', hint: 'n-row', speakText: 'な' },
  { question: 'に', answer: 'ni', hint: 'n-row', speakText: 'に' },
  { question: 'ぬ', answer: 'nu', hint: 'n-row', speakText: 'ぬ' },
  { question: 'ね', answer: 'ne', hint: 'n-row', speakText: 'ね' },
  { question: 'の', answer: 'no', hint: 'n-row', speakText: 'の' },
  { question: 'は', answer: 'ha', hint: 'h-row', speakText: 'は' },
  { question: 'ひ', answer: 'hi', hint: 'h-row', speakText: 'ひ' },
  { question: 'ふ', answer: 'fu', hint: 'soft f', speakText: 'ふ' },
  { question: 'へ', answer: 'he', hint: 'h-row', speakText: 'へ' },
  { question: 'ほ', answer: 'ho', hint: 'h-row', speakText: 'ほ' },
  { question: 'ま', answer: 'ma', hint: 'm-row', speakText: 'ま' },
  { question: 'み', answer: 'mi', hint: 'm-row', speakText: 'み' },
  { question: 'む', answer: 'mu', hint: 'm-row', speakText: 'む' },
  { question: 'め', answer: 'me', hint: 'm-row', speakText: 'め' },
  { question: 'も', answer: 'mo', hint: 'm-row', speakText: 'も' },
  { question: 'や', answer: 'ya', hint: 'y-row', speakText: 'や' },
  { question: 'ゆ', answer: 'yu', hint: 'y-row', speakText: 'ゆ' },
  { question: 'よ', answer: 'yo', hint: 'y-row', speakText: 'よ' },
  { question: 'ら', answer: 'ra', hint: 'r-row', speakText: 'ら' },
  { question: 'り', answer: 'ri', hint: 'r-row', speakText: 'り' },
  { question: 'る', answer: 'ru', hint: 'r-row', speakText: 'る' },
  { question: 'れ', answer: 're', hint: 'r-row', speakText: 'れ' },
  { question: 'ろ', answer: 'ro', hint: 'r-row', speakText: 'ろ' },
  { question: 'わ', answer: 'wa', hint: 'w-row', speakText: 'わ' },
  { question: 'を', answer: 'wo', hint: 'object particle', speakText: 'を' },
  { question: 'ん', answer: 'n', hint: 'syllabic n', speakText: 'ん' },
];

const KATAKANA_POOL: PromptEntry[] = [
  { question: 'ア', answer: 'a', hint: 'Read this Katakana', speakText: 'ア' },
  { question: 'イ', answer: 'i', hint: 'Read this Katakana', speakText: 'イ' },
  { question: 'ウ', answer: 'u', hint: 'Read this Katakana', speakText: 'ウ' },
  { question: 'エ', answer: 'e', hint: 'Read this Katakana', speakText: 'エ' },
  { question: 'オ', answer: 'o', hint: 'Read this Katakana', speakText: 'オ' },
  { question: 'カ', answer: 'ka', hint: 'k-row', speakText: 'カ' },
  { question: 'キ', answer: 'ki', hint: 'k-row', speakText: 'キ' },
  { question: 'ク', answer: 'ku', hint: 'k-row', speakText: 'ク' },
  { question: 'ケ', answer: 'ke', hint: 'k-row', speakText: 'ケ' },
  { question: 'コ', answer: 'ko', hint: 'k-row', speakText: 'コ' },
  { question: 'サ', answer: 'sa', hint: 's-row', speakText: 'サ' },
  { question: 'シ', answer: 'shi', hint: 'strokes angle up/right', speakText: 'シ' },
  { question: 'ス', answer: 'su', hint: 's-row', speakText: 'ス' },
  { question: 'セ', answer: 'se', hint: 's-row', speakText: 'セ' },
  { question: 'ソ', answer: 'so', hint: 'strokes point down', speakText: 'ソ' },
  { question: 'タ', answer: 'ta', hint: 't-row', speakText: 'タ' },
  { question: 'チ', answer: 'chi', hint: 't-row', speakText: 'チ' },
  { question: 'ツ', answer: 'tsu', hint: 'compare with シ', speakText: 'ツ' },
  { question: 'テ', answer: 'te', hint: 't-row', speakText: 'テ' },
  { question: 'ト', answer: 'to', hint: 't-row', speakText: 'ト' },
  { question: 'ナ', answer: 'na', hint: 'n-row', speakText: 'ナ' },
  { question: 'ニ', answer: 'ni', hint: 'n-row', speakText: 'ニ' },
  { question: 'ネ', answer: 'ne', hint: 'n-row', speakText: 'ネ' },
  { question: 'ノ', answer: 'no', hint: 'n-row', speakText: 'ノ' },
  { question: 'ハ', answer: 'ha', hint: 'h-row', speakText: 'ハ' },
  { question: 'マ', answer: 'ma', hint: 'm-row', speakText: 'マ' },
  { question: 'メ', answer: 'me', hint: 'm-row', speakText: 'メ' },
  { question: 'ラ', answer: 'ra', hint: 'r-row', speakText: 'ラ' },
  { question: 'リ', answer: 'ri', hint: 'r-row', speakText: 'リ' },
  { question: 'ル', answer: 'ru', hint: 'r-row', speakText: 'ル' },
  { question: 'ロ', answer: 'ro', hint: 'r-row', speakText: 'ロ' },
  { question: 'ワ', answer: 'wa', hint: 'w-row', speakText: 'ワ' },
  { question: 'ン', answer: 'n', hint: 'compare with ソ', speakText: 'ン' },
];

// Curated fallback real Kanji & Jukugo banks for instant 0ms response before API completes
const FALLBACK_KANJI: Record<JlptLevel, PromptEntry[]> = {
  N5: [
    { question: '火', answer: 'fire', hint: 'N5 Kanji (hi)', speakText: '火' },
    { question: '水', answer: 'water', hint: 'N5 Kanji (mizu)', speakText: '水' },
    { question: '川', answer: 'river', hint: 'N5 Kanji (kawa)', speakText: '川' },
    { question: '木', answer: 'tree / wood', hint: 'N5 Kanji (ki)', speakText: '木' },
    { question: '山', answer: 'mountain', hint: 'N5 Kanji (yama)', speakText: '山' },
    { question: '日', answer: 'sun / day', hint: 'N5 Kanji (hi)', speakText: '日' },
    { question: '月', answer: 'moon / month', hint: 'N5 Kanji (tsuki)', speakText: '月' },
    { question: '土', answer: 'earth / soil', hint: 'N5 Kanji (tsuchi)', speakText: '土' },
    { question: '雨', answer: 'rain', hint: 'N5 Kanji (ame)', speakText: '雨' },
    { question: '空', answer: 'sky', hint: 'N5 Kanji (sora)', speakText: '空' },
    { question: '電', answer: 'electricity', hint: 'N5 Kanji (den)', speakText: '電' },
    { question: '人', answer: 'person', hint: 'N5 Kanji (hito)', speakText: '人' },
    { question: '口', answer: 'mouth', hint: 'N5 Kanji (kuchi)', speakText: '口' },
    { question: '目', answer: 'eye', hint: 'N5 Kanji (me)', speakText: '目' },
    { question: '手', answer: 'hand', hint: 'N5 Kanji (te)', speakText: '手' },
  ],
  N4: [
    { question: '風', answer: 'wind', hint: 'N4 Kanji (kaze)', speakText: '風' },
    { question: '海', answer: 'sea / ocean', hint: 'N4 Kanji (umi)', speakText: '海' },
    { question: '森', answer: 'forest', hint: 'N4 Kanji (mori)', speakText: '森' },
    { question: '林', answer: 'woods', hint: 'N4 Kanji (hayashi)', speakText: '林' },
    { question: '光', answer: 'light', hint: 'N4 Kanji (hikari)', speakText: '光' },
    { question: '音', answer: 'sound', hint: 'N4 Kanji (oto)', speakText: '音' },
    { question: '力', answer: 'power', hint: 'N4 Kanji (chikara)', speakText: '力' },
    { question: '心', answer: 'heart / mind', hint: 'N4 Kanji (kokoro)', speakText: '心' },
    { question: '体', answer: 'body', hint: 'N4 Kanji (karada)', speakText: '体' },
    { question: '夜', answer: 'night', hint: 'N4 Kanji (yoru)', speakText: '夜' },
    { question: '朝', answer: 'morning', hint: 'N4 Kanji (asa)', speakText: '朝' },
    { question: '冬', answer: 'winter', hint: 'N4 Kanji (fuyu)', speakText: '冬' },
  ],
  N3: [
    { question: '雷', answer: 'lightning', hint: 'N3 Kanji (kaminari)', speakText: '雷' },
    { question: '氷', answer: 'ice', hint: 'N3 Kanji (koori)', speakText: '氷' },
    { question: '炎', answer: 'flame', hint: 'N3 Kanji (honoo)', speakText: '炎' },
    { question: '星', answer: 'star', hint: 'N3 Kanji (hoshi)', speakText: '星' },
    { question: '闇', answer: 'darkness', hint: 'N3 Kanji (yami)', speakText: '闇' },
    { question: '戦', answer: 'battle / war', hint: 'N3 Kanji (tatakau)', speakText: '戦' },
    { question: '勝', answer: 'victory', hint: 'N3 Kanji (katsu)', speakText: '勝' },
    { question: '守', answer: 'protect', hint: 'N3 Kanji (mamoru)', speakText: '守' },
    { question: '命', answer: 'life / fate', hint: 'N3 Kanji (inochi)', speakText: '命' },
    { question: '夢', answer: 'dream', hint: 'N3 Kanji (yume)', speakText: '夢' },
  ],
  N2: [
    { question: '嵐', answer: 'storm', hint: 'N2 Kanji (arashi)', speakText: '嵐' },
    { question: '剣', answer: 'sword', hint: 'N2 Kanji (tsurugi)', speakText: '剣' },
    { question: '盾', answer: 'shield', hint: 'N2 Kanji (tate)', speakText: '盾' },
    { question: '影', answer: 'shadow', hint: 'N2 Kanji (kage)', speakText: '影' },
    { question: '鬼', answer: 'demon / oni', hint: 'N2 Kanji (oni)', speakText: '鬼' },
    { question: '龍', answer: 'dragon', hint: 'N2 Kanji (ryuu)', speakText: '龍' },
    { question: '刃', answer: 'blade edge', hint: 'N2 Kanji (yaiba)', speakText: '刃' },
    { question: '鉄', answer: 'iron', hint: 'N2 Kanji (tetsu)', speakText: '鉄' },
    { question: '輝', answer: 'shine / radiance', hint: 'N2 Kanji (kagayaku)', speakText: '輝' },
    { question: '響', answer: 'echo / resonate', hint: 'N2 Kanji (hibiku)', speakText: '響' },
  ],
  N1: [
    { question: '轟', answer: 'roar / thunder', hint: 'N1 Kanji (todoroku)', speakText: '轟' },
    { question: '焔', answer: 'blaze', hint: 'N1 Kanji (homura)', speakText: '焔' },
    { question: '霞', answer: 'mist / haze', hint: 'N1 Kanji (kasumi)', speakText: '霞' },
    { question: '覇', answer: 'supremacy', hint: 'N1 Kanji (ha)', speakText: '覇' },
    { question: '剛', answer: 'sturdy / mighty', hint: 'N1 Kanji (gou)', speakText: '剛' },
    { question: '閃', answer: 'flash', hint: 'N1 Kanji (hirameku)', speakText: '閃' },
    { question: '凛', answer: 'gallant / crisp', hint: 'N1 Kanji (rin)', speakText: '凛' },
    { question: '蒼', answer: 'azure blue', hint: 'N1 Kanji (ao)', speakText: '蒼' },
    { question: '暁', answer: 'dawn', hint: 'N1 Kanji (akatsuki)', speakText: '暁' },
    { question: '極', answer: 'extreme / zenith', hint: 'N1 Kanji (kiwami)', speakText: '極' },
  ],
};

const FALLBACK_JUKUGO: Record<JlptLevel, PromptEntry[]> = {
  N5: [
    { question: '火山', answer: 'volcano', hint: 'N5 Jukugo (kazan)', speakText: '火山' },
    { question: '電気', answer: 'electricity', hint: 'N5 Jukugo (denki)', speakText: '電気' },
    { question: '毎日', answer: 'every day', hint: 'N5 Jukugo (mainichi)', speakText: '毎日' },
    { question: '天気', answer: 'weather', hint: 'N5 Jukugo (tenki)', speakText: '天気' },
    { question: '花火', answer: 'fireworks', hint: 'N5 Jukugo (hanabi)', speakText: '花火' },
    { question: '今日', answer: 'today', hint: 'N5 Jukugo (kyou)', speakText: '今日' },
    { question: '学生', answer: 'student', hint: 'N5 Jukugo (gakusei)', speakText: '学生' },
    { question: '電車', answer: 'train', hint: 'N5 Jukugo (densha)', speakText: '電車' },
  ],
  N4: [
    { question: '台風', answer: 'typhoon', hint: 'N4 Jukugo (taifuu)', speakText: '台風' },
    { question: '計画', answer: 'plan', hint: 'N4 Jukugo (keikaku)', speakText: '計画' },
    { question: '世界', answer: 'world', hint: 'N4 Jukugo (sekai)', speakText: '世界' },
    { question: '経験', answer: 'experience', hint: 'N4 Jukugo (keiken)', speakText: '経験' },
    { question: '安心', answer: 'relief / peace', hint: 'N4 Jukugo (anshin)', speakText: '安心' },
    { question: '空気', answer: 'air / atmosphere', hint: 'N4 Jukugo (kuuki)', speakText: '空気' },
    { question: '海岸', answer: 'coast / beach', hint: 'N4 Jukugo (kaigan)', speakText: '海岸' },
  ],
  N3: [
    { question: '勝利', answer: 'victory', hint: 'N3 Jukugo (shouri)', speakText: '勝利' },
    { question: '勇気', answer: 'courage', hint: 'N3 Jukugo (yuuki)', speakText: '勇気' },
    { question: '冒険', answer: 'adventure', hint: 'N3 Jukugo (bouken)', speakText: '冒険' },
    { question: '伝説', answer: 'legend', hint: 'N3 Jukugo (densetsu)', speakText: '伝説' },
    { question: '奇跡', answer: 'miracle', hint: 'N3 Jukugo (kiseki)', speakText: '奇跡' },
    { question: '決意', answer: 'determination', hint: 'N3 Jukugo (ketsui)', speakText: '決意' },
    { question: '挑戦', answer: 'challenge', hint: 'N3 Jukugo (chousen)', speakText: '挑戦' },
  ],
  N2: [
    { question: '疾風', answer: 'gale / swift wind', hint: 'N2 Jukugo (shippuu)', speakText: '疾風' },
    { question: '運命', answer: 'destiny / fate', hint: 'N2 Jukugo (unmei)', speakText: '運命' },
    { question: '覚悟', answer: 'resolve', hint: 'N2 Jukugo (kakugo)', speakText: '覚悟' },
    { question: '突破', answer: 'breakthrough', hint: 'N2 Jukugo (toppa)', speakText: '突破' },
    { question: '光栄', answer: 'honor / glory', hint: 'N2 Jukugo (kouei)', speakText: '光栄' },
    { question: '衝撃', answer: 'shock / impact', hint: 'N2 Jukugo (shougeki)', speakText: '衝撃' },
    { question: '無限', answer: 'infinite', hint: 'N2 Jukugo (mugen)', speakText: '無限' },
  ],
  N1: [
    { question: '一閃', answer: 'single flash', hint: 'N1 Jukugo (issen)', speakText: '一閃' },
    { question: '覚醒', answer: 'awakening', hint: 'N1 Jukugo (kakusei)', speakText: '覚醒' },
    { question: '電光', answer: 'lightning flash', hint: 'N1 Jukugo (denkou)', speakText: '電光' },
    { question: '覇王', answer: 'supreme king', hint: 'N1 Jukugo (haou)', speakText: '覇王' },
    { question: '逆転', answer: 'reversal / comeback', hint: 'N1 Jukugo (gyakuten)', speakText: '逆転' },
    { question: '極限', answer: 'ultimate limit', hint: 'N1 Jukugo (kyokugen)', speakText: '極限' },
    { question: '黎明', answer: 'daybreak / dawn', hint: 'N1 Jukugo (reimei)', speakText: '黎明' },
  ],
};

// Runtime caches populated lazily from the app's OpenJLPT library API!
const liveKanjiCache: Partial<Record<JlptLevel, PromptEntry[]>> = {};
const liveJukugoCache: Partial<Record<JlptLevel, PromptEntry[]>> = {};
const loadingPromises: Partial<Record<JlptLevel, Promise<void>>> = {};

export function preloadTierLibrary(level: JlptLevel): Promise<void> {
  if (liveKanjiCache[level] && liveJukugoCache[level]) return Promise.resolve();
  if (loadingPromises[level]) return loadingPromises[level]!;

  loadingPromises[level] = Promise.all([
    openSourceApi.getKanjiList(level, 220).catch(() => ({ items: [] })),
    openSourceApi.getVocab(level, '', 220).catch(() => ({ items: [] })),
  ]).then(([kanjiRes, vocabRes]) => {
    const kList: PromptEntry[] = (kanjiRes.items || [])
      .filter((k) => k.kanji && k.meanings && k.meanings.length > 0)
      .map((k) => {
        const read = k.kunReadings?.[0]?.romaji || k.onReadings?.[0]?.romaji || '';
        return {
          question: k.kanji,
          answer: k.meanings[0].toLowerCase().slice(0, 20),
          hint: `${level} Kanji${read ? ` (${read})` : ''}`,
          speakText: k.kanji,
        };
      });
    if (kList.length >= 6) liveKanjiCache[level] = kList;

    const jList: PromptEntry[] = (vocabRes.items || [])
      .filter((v) => v.word && v.word.length >= 2 && /[\u4e00-\u9faf]{2,}/.test(v.word) && v.meanings?.length)
      .map((v) => ({
        question: v.word,
        answer: v.meanings[0].toLowerCase().replace(/^to\s+/i, '').slice(0, 22),
        hint: `${level} Jukugo (${v.romaji || v.reading})`,
        speakText: v.reading || v.word,
      }));
    if (jList.length >= 6) liveJukugoCache[level] = jList;
  });

  return loadingPromises[level]!;
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function buildStagePrompt(stage: BossStage): BattlePrompt {
  let pool: PromptEntry[] = HIRAGANA_POOL;

  if (stage.promptMode === 'hiragana') {
    pool = HIRAGANA_POOL;
  } else if (stage.promptMode === 'katakana') {
    pool = KATAKANA_POOL;
  } else if (stage.promptMode === 'jukugo') {
    const lvl = stage.tier as JlptLevel;
    pool = liveJukugoCache[lvl]?.length ? liveJukugoCache[lvl]! : FALLBACK_JUKUGO[lvl];
  } else {
    // STRICTLY Kanji (no kana!) for N5–N1
    const lvl = stage.tier as JlptLevel;
    pool = liveKanjiCache[lvl]?.length ? liveKanjiCache[lvl]! : FALLBACK_KANJI[lvl];
  }

  const target = pool[Math.floor(Math.random() * pool.length)];
  const distinctWrongs = Array.from(
    new Set(pool.filter((p) => p.answer !== target.answer).map((p) => p.answer))
  );
  const wrongs = shuffle(distinctWrongs).slice(0, 2);

  return {
    question: target.question,
    hint: target.hint,
    answer: target.answer,
    options: shuffle([target.answer, ...wrongs]),
    speakText: target.speakText,
  };
}
