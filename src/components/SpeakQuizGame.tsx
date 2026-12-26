import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Mic,
  RotateCcw,
  Square,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { CourseItem, JlptLevel } from '../types/lms';
import { openSourceApi } from '../services/openSourceApi';
import { soundEffects, speakJapanese } from '../utils/japanese';
import { FuriganaText } from './FuriganaText';

type SpeakPromptKind = 'sentence' | 'kanji' | 'jukugo';

interface SpeakPrompt {
  id: string;
  kind: SpeakPromptKind;
  ja: string;
  furigana?: string;
  reading: string; // hiragana reading for fair ASR matching
  romaji: string;
  meaning: string;
}

interface SpeechAlt {
  transcript: string;
}
interface SpeechRes {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechAlt;
}
interface SpeechEv {
  resultIndex: number;
  results: { length: number; [index: number]: SpeechRes };
}
interface SpeechInst {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechEv) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechCtor = new () => SpeechInst;

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function katakanaToHiragana(str: string): string {
  return str.replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

function stripPunct(str: string): string {
  return str.replace(/[\s　。、．，！？!?「」『』（）()【】\[\]・〜～~ー―….,'"`\-_:;]/g, '');
}

function furiganaToReading(input: string): string {
  return stripPunct(katakanaToHiragana(input.replace(/\{[^|{}]+\|([^{}]+)\}/g, '$1')));
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function scoreMatch(target: string, spoken: string): number {
  if (!target || !spoken) return 0;
  const maxLen = Math.max(target.length, spoken.length);
  return Math.max(0, Math.round(((maxLen - levenshtein(target, spoken)) / maxLen) * 100));
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const LEVELS: JlptLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

// Built-in starter sentences (includes the user's beloved "watashi wa gakusei desu"!)
const FALLBACK_SENTENCES: Record<JlptLevel, SpeakPrompt[]> = {
  N5: [
    { id: 's-n5-1', kind: 'sentence', ja: '私は学生です', furigana: '{私|わたし}は{学生|がくせい}です', reading: 'わたしはがくせいです', romaji: 'watashi wa gakusei desu', meaning: 'I am a student' },
    { id: 's-n5-2', kind: 'sentence', ja: 'おはようございます', reading: 'おはようございます', romaji: 'ohayou gozaimasu', meaning: 'Good morning' },
    { id: 's-n5-3', kind: 'sentence', ja: 'ありがとうございます', reading: 'ありがとうございます', romaji: 'arigatou gozaimasu', meaning: 'Thank you very much' },
    { id: 's-n5-4', kind: 'sentence', ja: 'これは本です', furigana: 'これは{本|ほん}です', reading: 'これはほんです', romaji: 'kore wa hon desu', meaning: 'This is a book' },
    { id: 's-n5-5', kind: 'sentence', ja: '水を飲みます', furigana: '{水|みず}を{飲|の}みます', reading: 'みずをのみます', romaji: 'mizu wo nomimasu', meaning: 'I drink water' },
    { id: 's-n5-6', kind: 'sentence', ja: '学校へ行きます', furigana: '{学校|がっこう}へ{行|い}きます', reading: 'がっこうへいきます', romaji: 'gakkou e ikimasu', meaning: 'I go to school' },
    { id: 's-n5-7', kind: 'sentence', ja: '日本語が好きです', furigana: '{日本語|にほんご}が{好|す}きです', reading: 'にほんごがすきです', romaji: 'nihongo ga suki desu', meaning: 'I like Japanese' },
    { id: 's-n5-8', kind: 'sentence', ja: '今日はいい天気です', furigana: '{今日|きょう}はいい{天気|てんき}です', reading: 'きょうはいいてんきです', romaji: 'kyou wa ii tenki desu', meaning: 'Today is nice weather' },
  ],
  N4: [
    { id: 's-n4-1', kind: 'sentence', ja: '駅まで歩きます', furigana: '{駅|えき}まで{歩|ある}きます', reading: 'えきまであるきます', romaji: 'eki made arukimasu', meaning: 'I walk to the station' },
    { id: 's-n4-2', kind: 'sentence', ja: '日本語を勉強しています', furigana: '{日本語|にほんご}を{勉強|べんきょう}しています', reading: 'にほんごをべんきょうしています', romaji: 'nihongo wo benkyou shiteimasu', meaning: 'I am studying Japanese' },
    { id: 's-n4-3', kind: 'sentence', ja: '明日会いましょう', furigana: '{明日|あした}{会|あ}いましょう', reading: 'あしたあいましょう', romaji: 'ashita aimashou', meaning: 'Let us meet tomorrow' },
    { id: 's-n4-4', kind: 'sentence', ja: '写真をとってもいいですか', furigana: '{写真|しゃしん}をとってもいいですか', reading: 'しゃしんをとってもいいですか', romaji: 'shashin wo totte mo ii desu ka', meaning: 'May I take a photo?' },
    { id: 's-n4-5', kind: 'sentence', ja: '少し疲れています', furigana: '{少|すこ}し{疲|つか}れています', reading: 'すこしつかれています', romaji: 'sukoshi tsukareteimasu', meaning: 'I am a little tired' },
    { id: 's-n4-6', kind: 'sentence', ja: '音楽を聞くのが好きです', furigana: '{音楽|おんがく}を{聞|き}くのが{好|す}きです', reading: 'おんがくをきくのがすきです', romaji: 'ongaku wo kiku no ga suki desu', meaning: 'I like listening to music' },
    { id: 's-n4-7', kind: 'sentence', ja: '電車が遅れました', furigana: '{電車|でんしゃ}が{遅|おく}れました', reading: 'でんしゃがおくれました', romaji: 'densha ga okuremashita', meaning: 'The train was delayed' },
    { id: 's-n4-8', kind: 'sentence', ja: '早く寝たほうがいいです', furigana: '{早|はや}く{寝|ね}たほうがいいです', reading: 'はやくねたほうがいいです', romaji: 'hayaku neta hou ga ii desu', meaning: 'You should sleep early' },
  ],
  N3: [
    { id: 's-n3-1', kind: 'sentence', ja: '時間を守ることが大切です', furigana: '{時間|じかん}を{守|まも}ることが{大切|たいせつ}です', reading: 'じかんをまもることがたいせつです', romaji: 'jikan wo mamoru koto ga taisetsu desu', meaning: 'Being punctual is important' },
    { id: 's-n3-2', kind: 'sentence', ja: '約束を忘れてしまいました', furigana: '{約束|やくそく}を{忘|わす}れてしまいました', reading: 'やくそくをわすれてしまいました', romaji: 'yakusoku wo wasurete shimaimashita', meaning: 'I accidentally forgot the promise' },
    { id: 's-n3-3', kind: 'sentence', ja: 'おかげさまで元気です', reading: 'おかげさまでげんきです', romaji: 'okagesama de genki desu', meaning: 'Thanks to you, I am doing well' },
    { id: 's-n3-4', kind: 'sentence', ja: '毎日少しずつ練習します', furigana: '{毎日|まいにち}{少|すこ}しずつ{練習|れんしゅう}します', reading: 'まいにちすこしずつれんしゅうします', romaji: 'mainichi sukoshizutsu renshuu shimasu', meaning: 'I practice little by little every day' },
    { id: 's-n3-5', kind: 'sentence', ja: '雨が降りそうですね', furigana: '{雨|あめ}が{降|ふ}りそうですね', reading: 'あめがふりそうですね', romaji: 'ame ga furisou desu ne', meaning: 'It looks like it is going to rain' },
    { id: 's-n3-6', kind: 'sentence', ja: 'もう一度説明してください', furigana: 'もう{一度|いちど}{説明|せつめい}してください', reading: 'もういちどせつめいしてください', romaji: 'mou ichido setsumei shite kudasai', meaning: 'Please explain one more time' },
    { id: 's-n3-7', kind: 'sentence', ja: 'この本は役に立ちます', furigana: 'この{本|ほん}は{役|やく}に{立|た}ちます', reading: 'このほんはやくにたちます', romaji: 'kono hon wa yaku ni tachimasu', meaning: 'This book is useful' },
    { id: 's-n3-8', kind: 'sentence', ja: '気をつけて帰ってください', furigana: '{気|き}をつけて{帰|かえ}ってください', reading: 'きをつけてかえってください', romaji: 'ki wo tsukete kaette kudasai', meaning: 'Please get home safely' },
  ],
  N2: [
    { id: 's-n2-1', kind: 'sentence', ja: '経験は最高の教師です', furigana: '{経験|けいけん}は{最高|さいこう}の{教師|きょうし}です', reading: 'けいけんはさいこうのきょうしです', romaji: 'keiken wa saikou no kyoushi desu', meaning: 'Experience is the best teacher' },
    { id: 's-n2-2', kind: 'sentence', ja: '環境問題に関心があります', furigana: '{環境問題|かんきょうもんだい}に{関心|かんしん}があります', reading: 'かんきょうもんだいにかんしんがあります', romaji: 'kankyou mondai ni kanshin ga arimasu', meaning: 'I care about environmental issues' },
    { id: 's-n2-3', kind: 'sentence', ja: 'できるだけ早く連絡します', furigana: 'できるだけ{早|はや}く{連絡|れんらく}します', reading: 'できるだけはやくれんらくします', romaji: 'dekiru dake hayaku renraku shimasu', meaning: 'I will contact you as soon as possible' },
    { id: 's-n2-4', kind: 'sentence', ja: '努力が実を結びました', furigana: '{努力|どりょく}が{実|み}を{結|むす}びました', reading: 'どりょくがみをむすびました', romaji: 'doryoku ga mi wo musubimashita', meaning: 'Hard work paid off' },
    { id: 's-n2-5', kind: 'sentence', ja: '新しい技術が発展しています', furigana: '{新|あたら}しい{技術|ぎじゅつ}が{発展|はってん}しています', reading: 'あたらしいぎじゅつがはってんしています', romaji: 'atarashii gijutsu ga hatten shiteimasu', meaning: 'New technology is advancing' },
    { id: 's-n2-6', kind: 'sentence', ja: '計画を見直す必要があります', furigana: '{計画|けいかく}を{見直|みなお}す{必要|ひつよう}があります', reading: 'けいかくをみなおすひつようがあります', romaji: 'keikaku wo minaosu hitsuyou ga arimasu', meaning: 'We need to review the plan' },
    { id: 's-n2-7', kind: 'sentence', ja: 'お互いの意見を尊重しましょう', furigana: 'お{互|たが}いの{意見|いけん}を{尊重|そんちょう}しましょう', reading: 'おたがいのいけんをそんちょうしましょう', romaji: 'otagai no iken wo sonchou shimashou', meaning: 'Let us respect each other’s opinions' },
    { id: 's-n2-8', kind: 'sentence', ja: '緊張して眠れませんでした', furigana: '{緊張|きんちょう}して{眠|ねむ}れませんでした', reading: 'きんちょうしてねむれませんでした', romaji: 'kinchou shite nemuremasen deshita', meaning: 'I was too nervous to sleep' },
  ],
  N1: [
    { id: 's-n1-1', kind: 'sentence', ja: '継続は力なりと信じています', furigana: '{継続|けいぞく}は{力|ちから}なりと{信|しん}じています', reading: 'けいぞくはちからなりとしんじています', romaji: 'keizoku wa chikara nari to shinjiteimasu', meaning: 'I believe perseverance is strength' },
    { id: 's-n1-2', kind: 'sentence', ja: '迅速な対応が求められます', furigana: '{迅速|じんそく}な{対応|たいおう}が{求|もと}められます', reading: 'じんそくなたいおうがもとめられます', romaji: 'jinsoku na taiou ga motomeraremasu', meaning: 'A swift response is required' },
    { id: 's-n1-3', kind: 'sentence', ja: '状況を冷静に分析してください', furigana: '{状況|じょうきょう}を{冷静|れいせい}に{分析|ぶんせき}してください', reading: 'じょうきょうをれいせいにぶんせきしてください', romaji: 'joukyou wo reisei ni bunseki shite kudasai', meaning: 'Please analyze the situation calmly' },
    { id: 's-n1-4', kind: 'sentence', ja: '常識にとらわれない発想です', furigana: '{常識|じょうしき}にとらわれない{発想|はっそう}です', reading: 'じょうしきにとらわれないはっそうです', romaji: 'joushiki ni torawarenai hassou desu', meaning: 'It is an idea unbound by convention' },
    { id: 's-n1-5', kind: 'sentence', ja: '誠実な姿勢が信頼を生みます', furigana: '{誠実|せいじつ}な{姿勢|しせい}が{信頼|しんらい}を{生|う}みます', reading: 'せいじつなしせいがしんらいをうみます', romaji: 'seijitsu na shisei ga shinrai wo umimasu', meaning: 'A sincere attitude builds trust' },
    { id: 's-n1-6', kind: 'sentence', ja: '矛盾を解消する方策を探ります', furigana: '{矛盾|むじゅん}を{解消|かいしょう}する{方策|ほうさく}を{探|さぐ}ります', reading: 'むじゅんをかいしょうするほうさくをさぐります', romaji: 'mujun wo kaishou suru housaku wo sagurimasu', meaning: 'We seek a measure to resolve the contradiction' },
    { id: 's-n1-7', kind: 'sentence', ja: '慎重に判断する必要があります', furigana: '{慎重|しんちょう}に{判断|はんだん}する{必要|ひつよう}があります', reading: 'しんちょうにはんだんするひつようがあります', romaji: 'shinchou ni handan suru hitsuyou ga arimasu', meaning: 'We must judge carefully' },
    { id: 's-n1-8', kind: 'sentence', ja: '普遍的な価値を大切にします', furigana: '{普遍的|ふへんてき}な{価値|かち}を{大切|たいせつ}にします', reading: 'ふへんてきなかちをたいせつにします', romaji: 'fuhenteki na kachi wo taisetsu ni shimasu', meaning: 'We cherish universal values' },
  ],
};

const FALLBACK_KANJI: SpeakPrompt[] = [
  { id: 'k-1', kind: 'kanji', ja: '川', reading: 'かわ', romaji: 'kawa', meaning: 'river' },
  { id: 'k-2', kind: 'kanji', ja: '水', reading: 'みず', romaji: 'mizu', meaning: 'water' },
  { id: 'k-3', kind: 'kanji', ja: '火', reading: 'ひ', romaji: 'hi', meaning: 'fire' },
  { id: 'k-4', kind: 'kanji', ja: '木', reading: 'き', romaji: 'ki', meaning: 'tree / wood' },
  { id: 'k-5', kind: 'kanji', ja: '風', reading: 'かぜ', romaji: 'kaze', meaning: 'wind' },
  { id: 'k-6', kind: 'kanji', ja: '山', reading: 'やま', romaji: 'yama', meaning: 'mountain' },
];

const FALLBACK_JUKUGO: SpeakPrompt[] = [
  { id: 'j-1', kind: 'jukugo', ja: '学校', reading: 'がっこう', romaji: 'gakkou', meaning: 'school' },
  { id: 'j-2', kind: 'jukugo', ja: '学生', reading: 'がくせい', romaji: 'gakusei', meaning: 'student' },
  { id: 'j-3', kind: 'jukugo', ja: '先生', reading: 'せんせい', romaji: 'sensei', meaning: 'teacher' },
  { id: 'j-4', kind: 'jukugo', ja: '天気', reading: 'てんき', romaji: 'tenki', meaning: 'weather' },
  { id: 'j-5', kind: 'jukugo', ja: '電車', reading: 'でんしゃ', romaji: 'densha', meaning: 'train' },
  { id: 'j-6', kind: 'jukugo', ja: '日本語', reading: 'にほんご', romaji: 'nihongo', meaning: 'Japanese language' },
];

interface SpeakQuizGameProps {
  allCourses?: CourseItem[];
  isActive?: boolean;
  onLogStudyMinutes?: (mins: number) => void;
  onSaveHighScore?: (score: number) => void;
  layoutMode?: 'mobile' | 'desktop';
}

export const SpeakQuizGame: React.FC<SpeakQuizGameProps> = ({
  allCourses = [],
  isActive = true,
  onLogStudyMinutes,
  onSaveHighScore,
}) => {
  const [level, setLevel] = useState<JlptLevel>('N5');
  const [deck, setDeck] = useState<SpeakPrompt[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(false);

  const [listening, setListening] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [interim, setInterim] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [narrating, setNarrating] = useState(false);

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [finished, setFinished] = useState(false);
  const [verdict, setVerdict] = useState<{
    ok: boolean;
    scorePct: number;
    heard: string;
    skipped?: boolean;
  } | null>(null);

  const recRef = useRef<SpeechInst | null>(null);
  const readingCacheRef = useRef<Map<string, string>>(new Map());
  const supported = useMemo(() => Boolean(getSpeechCtor()), []);

  const stopMic = useCallback(() => {
    try {
      recRef.current?.abort();
    } catch {
      // ignore
    }
    recRef.current = null;
    setListening(false);
  }, []);

  useEffect(() => {
    if (!isActive) stopMic();
  }, [isActive, stopMic]);

  useEffect(() => () => stopMic(), [stopMic]);

  // Narrator ALWAYS reads the right sentence/kanji/jukugo aloud!
  const narrateAnswer = useCallback((prompt: SpeakPrompt) => {
    setNarrating(true);
    speakJapanese(prompt.ja);
    window.setTimeout(() => setNarrating(false), 1600);
  }, []);

  // Build a 10-round deck: 8 sentences + 1 single Kanji (1:10) + 1 Jukugo compound (1:10)!
  const buildRoundDeck = useCallback(
    async (lvl: JlptLevel) => {
      setLoading(true);
      stopMic();
      setFinished(false);
      setIndex(0);
      setScore(0);
      setStreak(0);
      setVerdict(null);
      setErrorMsg('');
      setInterim('');

      // 1) Sentences from existing courses + built-in starter sentences (ensures "私は学生です"!)
      const courseSentences: SpeakPrompt[] = [];
      for (const c of allCourses.filter((co) => co.level === lvl)) {
        for (const l of c.lessons) {
          const exampleBuckets = [
            ...(l.grammarItems || []).flatMap((g) => g.examples || []),
            ...(l.vocabItems || []).flatMap((v) => v.examples || []),
          ];
          for (const ex of exampleBuckets) {
            if (ex.ja && ex.ja.length >= 4 && ex.ja.length <= 22 && /[\u3040-\u30ff\u4e00-\u9faf]/.test(ex.ja)) {
              courseSentences.push({
                id: `cs-${l.id}-${courseSentences.length}`,
                kind: 'sentence',
                ja: ex.ja.replace(/[。．！？!?]/g, ''),
                furigana: ex.furigana,
                reading: ex.furigana ? furiganaToReading(ex.furigana) : '',
                romaji: '',
                meaning: ex.en || '',
              });
            }
          }
        }
      }

      const sentencePool = [...FALLBACK_SENTENCES[lvl], ...shuffle(courseSentences).slice(0, 12)];

      // 2) Live Kanji & Jukugo from OpenJLPT API (with instant fallback!)
      let kanjiPool: SpeakPrompt[] = [];
      let jukugoPool: SpeakPrompt[] = [];
      try {
        const [kRes, vRes] = await Promise.all([
          openSourceApi.getKanjiList(lvl, 40),
          openSourceApi.getVocab(lvl, '', 60),
        ]);
        kanjiPool = (kRes.items || [])
          .filter((k) => k.kanji && (k.kunReadings[0]?.kana || k.onReadings[0]?.kana))
          .map((k, i) => {
            const pick = k.kunReadings[0] || k.onReadings[0];
            return {
              id: `api-k-${lvl}-${i}`,
              kind: 'kanji' as const,
              ja: k.kanji,
              reading: stripPunct(katakanaToHiragana((pick?.kana || '').split('.')[0])),
              romaji: (pick?.romaji || '').split('.')[0],
              meaning: k.meanings.slice(0, 2).join(', '),
            };
          });

        jukugoPool = (vRes.items || [])
          .filter((v) => v.word && v.reading && /^[\u4e00-\u9faf]{2,4}$/.test(v.word))
          .map((v, i) => ({
            id: `api-j-${lvl}-${i}`,
            kind: 'jukugo' as const,
            ja: v.word,
            reading: stripPunct(katakanaToHiragana(v.reading)),
            romaji: v.romaji || '',
            meaning: v.meanings.slice(0, 2).join(', '),
          }));
      } catch {
        // graceful fallback
      }

      const pickedSentences = shuffle(sentencePool).slice(0, 8);
      // Keep "私は学生です" guaranteed in N5 if not randomly picked
      if (lvl === 'N5' && !pickedSentences.some((s) => s.ja.includes('学生'))) {
        pickedSentences[0] = FALLBACK_SENTENCES.N5[0];
      }
      const pickedKanji = shuffle(kanjiPool.length ? kanjiPool : FALLBACK_KANJI)[0];
      const pickedJukugo = shuffle(jukugoPool.length ? jukugoPool : FALLBACK_JUKUGO)[0];

      // Mix 8 sentences + 1 Kanji (1:10) + 1 Jukugo (1:10)!
      const mixed = shuffle([...pickedSentences, pickedKanji, pickedJukugo]);
      setDeck(mixed);
      setLoading(false);
    },
    [allCourses, stopMic]
  );

  useEffect(() => {
    void buildRoundDeck(level);
  }, [level, buildRoundDeck]);

  const current = deck[index];

  const getReading = useCallback(async (text: string, furigana?: string): Promise<string> => {
    if (furigana && furigana.includes('{')) return furiganaToReading(furigana);
    const clean = stripPunct(text);
    if (!clean) return '';
    if (/^[\u3040-\u30ff]+$/.test(clean)) return katakanaToHiragana(clean);
    const hit = readingCacheRef.current.get(clean);
    if (hit) return hit;
    try {
      const { tokenized } = await openSourceApi.tokenizeJapaneseLines([text]);
      const joined = (tokenized?.[0] || []).map((t) => t.reading || t.surface).join('');
      const norm = stripPunct(katakanaToHiragana(joined || clean));
      readingCacheRef.current.set(clean, norm);
      return norm;
    } catch {
      return katakanaToHiragana(clean);
    }
  }, []);

  const evaluateSpeech = useCallback(
    async (alts: string[], prompt: SpeakPrompt) => {
      setEvaluating(true);
      try {
        const targetReading = prompt.reading || (await getReading(prompt.ja, prompt.furigana));
        const targetSurface = stripPunct(katakanaToHiragana(prompt.ja));

        let bestPct = 0;
        let bestHeard = alts[0] || '';

        for (const alt of alts) {
          const cleanAlt = stripPunct(katakanaToHiragana(alt));
          const altReading = await getReading(alt);
          const pct = Math.max(
            scoreMatch(targetSurface, cleanAlt),
            scoreMatch(targetReading, altReading),
            scoreMatch(targetReading.replace(/は/g, 'わ'), altReading.replace(/は/g, 'わ'))
          );
          if (pct > bestPct) {
            bestPct = pct;
            bestHeard = alt;
          }
        }

        const ok = bestPct >= 75;
        if (ok) {
          soundEffects.play('hit');
          setScore((s) => s + 100 + streak * 20);
          setStreak((st) => st + 1);
        } else {
          soundEffects.play('miss');
          setStreak(0);
        }
        setVerdict({ ok, scorePct: bestPct, heard: bestHeard });
        // Narrator ALWAYS reads the correct sentence/kanji/jukugo!
        narrateAnswer(prompt);
      } finally {
        setEvaluating(false);
      }
    },
    [getReading, narrateAnswer, streak]
  );

  const startSpeaking = () => {
    if (!current || verdict) return;
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setErrorMsg('Microphone speech recognition requires Chrome, Edge, or Safari.');
      return;
    }
    stopMic();
    setErrorMsg('');
    setInterim('');

    const rec = new Ctor();
    rec.lang = 'ja-JP';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 3;

    let finalAlts: string[] = [];
    rec.onresult = (ev) => {
      let live = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) {
          for (let j = 0; j < res.length; j++) {
            const t = res[j]?.transcript?.trim();
            if (t) finalAlts.push(t);
          }
        } else {
          live += res[0]?.transcript || '';
        }
      }
      if (live) setInterim(live);
      if (finalAlts.length > 0) {
        setInterim(finalAlts[0]);
        void evaluateSpeech(finalAlts, current);
      }
    };
    rec.onerror = (ev) => {
      setListening(false);
      if (ev.error === 'not-allowed') setErrorMsg('Please allow microphone access in your browser.');
      else if (ev.error === 'no-speech') setErrorMsg('No speech detected — tap Speak and try again!');
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
    };

    try {
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setErrorMsg('Could not start microphone.');
    }
  };

  const handleRevealSkip = () => {
    if (!current || verdict) return;
    stopMic();
    setStreak(0);
    setVerdict({ ok: false, scorePct: 0, heard: 'Skipped', skipped: true });
    narrateAnswer(current);
  };

  const handleNext = () => {
    stopMic();
    setVerdict(null);
    setInterim('');
    setErrorMsg('');
    if (index + 1 >= deck.length) {
      setFinished(true);
      onSaveHighScore?.(score);
      onLogStudyMinutes?.(4);
    } else {
      setIndex((i) => i + 1);
    }
  };

  if (finished) {
    return (
      <div className="rounded-3xl bg-white border-2 border-zinc-950 p-6 text-center space-y-4 shadow-[0_5px_0_#18181B]">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FFD21E] border-2 border-zinc-950 flex items-center justify-center">
          <Trophy className="w-7 h-7 text-zinc-950" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold text-zinc-950">Speak Quiz Complete!</h2>
          <p className="text-xs text-zinc-600 mt-1">
            Level {level} · 8 Sentences + 1 Kanji + 1 Jukugo
          </p>
        </div>
        <div className="text-3xl font-extrabold text-amber-600 tabular-nums">{score} pts</div>
        <button
          type="button"
          onClick={() => void buildRoundDeck(level)}
          className="min-h-[46px] px-6 rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-sm inline-flex items-center gap-2"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Play Another Round</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-6">
      {/* Level Picker & Score Header */}
      <div className="rounded-3xl bg-[#11110E] border-2 border-zinc-950 p-4 text-white space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold text-[#FFD21E] uppercase tracking-wide">
              Speak Quiz · 反対 of Sound Quiz
            </div>
            <h2 className="text-base font-extrabold">Speak Japanese to Win!</h2>
          </div>
          <div className="text-right tabular-nums">
            <div className="text-sm font-extrabold text-[#FFD21E]">{score} pts</div>
            <div className="text-[10px] text-zinc-400">Streak {streak}</div>
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setLevel(lvl)}
              className={`px-3 py-1 rounded-xl text-xs font-extrabold border transition-colors ${
                level === lvl
                  ? 'bg-[#FFD21E] border-[#FFD21E] text-zinc-950'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-white'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      {/* Main Prompt Card */}
      <div className="rounded-3xl bg-white border-2 border-zinc-950 p-4 sm:p-5 space-y-4 shadow-[0_4px_0_#18181B]">
        {loading || !current ? (
          <div className="py-10 text-center text-xs font-bold text-zinc-500">
            Loading {level} sentences, Kanji &amp; Jukugo...
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold uppercase border ${
                    current.kind === 'kanji'
                      ? 'bg-amber-100 border-amber-400 text-amber-900'
                      : current.kind === 'jukugo'
                      ? 'bg-purple-100 border-purple-400 text-purple-900'
                      : 'bg-sky-100 border-sky-400 text-sky-900'
                  }`}
                >
                  {current.kind === 'kanji'
                    ? 'Kanji (1:10)'
                    : current.kind === 'jukugo'
                    ? 'Jukugo (1:10)'
                    : 'Sentence'}
                </span>
                <span className="text-xs font-extrabold text-zinc-500 tabular-nums">
                  {index + 1} / {deck.length}
                </span>
              </div>

              <div className="text-[10px] font-bold text-zinc-400">
                {verdict ? 'Reading revealed ✓' : 'Furigana & Romaji hidden'}
              </div>
            </div>

            <div className="rounded-2xl bg-[#FFFDF2] border-2 border-zinc-200 p-4 text-center space-y-2">
              <div
                className={`jp-font font-extrabold text-zinc-950 leading-snug ${
                  current.kind === 'sentence' ? 'text-2xl sm:text-3xl' : 'text-5xl'
                }`}
              >
                {verdict && current.furigana ? (
                  <FuriganaText text={current.furigana} />
                ) : (
                  current.ja
                )}
              </div>

              {verdict && (current.reading || current.romaji) && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5">
                  {current.reading && (
                    <span className="jp-font inline-flex px-2.5 py-0.5 rounded-lg bg-sky-100 text-sky-900 text-xs font-extrabold">
                      {current.reading}
                    </span>
                  )}
                  {current.romaji && (
                    <span className="inline-flex px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 text-xs font-extrabold">
                      {current.romaji}
                    </span>
                  )}
                </div>
              )}

              {current.meaning && (
                <div className="text-xs font-semibold text-zinc-600">{current.meaning}</div>
              )}
            </div>

            {!verdict ? (
              <div className="space-y-2.5">
                <div className="flex gap-2">
                  {!listening ? (
                    <button
                      type="button"
                      disabled={!supported || evaluating}
                      onClick={startSpeaking}
                      className="flex-1 min-h-[50px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 disabled:bg-zinc-200 disabled:text-zinc-400 border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-sm flex items-center justify-center gap-2 active:translate-y-[1px]"
                    >
                      <Mic className="w-5 h-5" />
                      <span>{evaluating ? 'Scoring...' : 'Tap to Speak'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopMic}
                      className="flex-1 min-h-[50px] rounded-2xl bg-rose-600 hover:bg-rose-700 border-2 border-rose-900 text-white font-extrabold text-sm flex items-center justify-center gap-2 animate-pulse"
                    >
                      <Square className="w-4 h-4 fill-current" />
                      <span>Listening... (Stop)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleRevealSkip}
                    className="min-h-[50px] px-4 rounded-2xl bg-zinc-100 hover:bg-zinc-200 border-2 border-zinc-300 text-xs font-extrabold text-zinc-700"
                  >
                    Reveal
                  </button>
                </div>

                {listening && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-950 text-center">
                    Heard: <span className="jp-font font-bold">{interim || 'Speak clearly in Japanese...'}</span>
                  </div>
                )}
              </div>
            ) : (
              <div
                className={`rounded-2xl border-2 p-3.5 space-y-2.5 ${
                  verdict.ok
                    ? 'bg-emerald-50 border-emerald-400'
                    : 'bg-rose-50 border-rose-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`font-extrabold text-sm flex items-center gap-1.5 ${
                      verdict.ok ? 'text-emerald-800' : 'text-rose-800'
                    }`}
                  >
                    {verdict.ok ? (
                      <>
                        <CheckCircle2 className="w-5 h-5" />
                        <span>Great pronunciation! ({verdict.scorePct}%)</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-5 h-5" />
                        <span>
                          {verdict.skipped
                            ? 'Answer revealed'
                            : `Close! (${verdict.scorePct}%)`}
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => narrateAnswer(current)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border inline-flex items-center gap-1 ${
                      narrating
                        ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                        : 'bg-white border-zinc-300 text-zinc-900'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{narrating ? 'Narrating...' : 'Replay'}</span>
                  </button>
                </div>

                {!verdict.skipped && (
                  <div className="text-xs text-zinc-700">
                    You said: <span className="jp-font font-bold text-zinc-950">{verdict.heard}</span>
                  </div>
                )}

                <div className="text-xs text-zinc-700">
                  Correct:{' '}
                  <span className="jp-font font-extrabold text-zinc-950">{current.ja}</span>{' '}
                  {current.reading && (
                    <span className="jp-font text-zinc-500">({current.reading})</span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleNext}
                  className="w-full min-h-[44px] rounded-2xl bg-zinc-950 hover:bg-zinc-800 text-[#FFD21E] font-extrabold text-xs flex items-center justify-center gap-1.5"
                >
                  <span>{index + 1 >= deck.length ? 'Finish Quiz' : 'Next Prompt'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {(errorMsg || !supported) && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {errorMsg ||
                    'Speech Recognition is not supported in this browser. Try Chrome, Edge, or Safari.'}
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
