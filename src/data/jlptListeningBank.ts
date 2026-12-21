import type { JlptLevel } from '../types/lms';
import type { PictureId } from '../components/ListeningPictureArt';

export type ChoukaiSectionType =
  | 'kadai_rikai'
  | 'pointo_rikai'
  | 'gaiyou_rikai'
  | 'hatsuwa_hyougen'
  | 'sokuji_outou'
  | 'tougou_rikai';

export interface DialogueLine {
  speaker: 'W' | 'F' | 'M' | 'N';
  ja: string;
  en: string;
}

export interface CustomSvgOption {
  id: string;
  label?: string;
  svg: string;
}

export interface ListeningQuestion {
  id: string;
  level: JlptLevel;
  kind: 'picture' | 'dialogue';
  mondai?: 1 | 2 | 3 | 4 | 5;
  section?: ChoukaiSectionType;
  prompt: string;
  introJa?: string;
  questionJa?: string;
  audioLines: DialogueLine[];
  answerIndex: number;
  pictureOptions?: PictureId[];
  customSvgOptions?: CustomSvgOption[];
  situationSvg?: string;
  textOptions?: string[];
  audioChoices?: string[];
  singlePlayOnly?: boolean;
  isCustom?: boolean;
  sourceFile?: string;
  originalFile?: string;
  explanation: string;
}

export const LISTENING_BANK: ListeningQuestion[] = [
  // ---- 4-Picture Vocabulary Listening (Tebak Gambar) ----
  {
    id: 'pic-nomimono',
    level: 'N5',
    kind: 'picture',
    prompt: '音声を聞いて、正しい絵を選んでください。',
    audioLines: [{ speaker: 'W', ja: 'きょうは あついですね。つめたい のみものを かいます。', en: 'It is hot today. I will buy a cold drink.' }],
    pictureOptions: ['food', 'drink', 'clothes', 'train'],
    answerIndex: 1,
    explanation: 'のみもの (nomimono) = Minuman / Drink.',
  },
  {
    id: 'pic-tabemono',
    level: 'N5',
    kind: 'picture',
    prompt: '音声を聞いて、正しい絵を選んでください。',
    audioLines: [{ speaker: 'M', ja: 'おなかが すきましたね。おいしい たべものを かいに いきましょう。', en: 'I am hungry. Let us go buy delicious food.' }],
    pictureOptions: ['drink', 'bag', 'food', 'book'],
    answerIndex: 2,
    explanation: 'たべもの (tabemono) = Makanan / Food.',
  },
  {
    id: 'pic-densha',
    level: 'N5',
    kind: 'picture',
    prompt: '音声を聞いて、正しい絵を選んでください。',
    audioLines: [{ speaker: 'W', ja: 'えきまで いそぎましょう。つぎの でんしゃに のります。', en: 'Let us hurry to the station. We will take the next train.' }],
    pictureOptions: ['train', 'car', 'bus', 'bicycle'],
    answerIndex: 0,
    explanation: 'でんしゃ (densha) = Kereta listrik / Train.',
  },
  {
    id: 'pic-fuku',
    level: 'N5',
    kind: 'picture',
    prompt: '音声を聞いて、正しい絵を選んでください。',
    audioLines: [{ speaker: 'W', ja: 'きのう デパートへ いって、あたらしい ふくを かいました。', en: 'Yesterday I went to the department store and bought new clothes.' }],
    pictureOptions: ['shoes', 'bag', 'money', 'clothes'],
    answerIndex: 3,
    explanation: 'ふく (fuku) = Baju / Pakaian / Clothes.',
  },
  {
    id: 'pic-jitensha',
    level: 'N5',
    kind: 'picture',
    prompt: '音声を聞いて、正しい絵を選んでください。',
    audioLines: [{ speaker: 'M', ja: 'えきまで ちかいですから、まいにち じてんしゃに のります。', en: 'Since the station is close, I ride a bicycle every day.' }],
    pictureOptions: ['car', 'bicycle', 'train', 'bus'],
    answerIndex: 1,
    explanation: 'じてんしゃ (jitensha) = Sepeda / Bicycle.',
  },
  {
    id: 'pic-kasa',
    level: 'N5',
    kind: 'picture',
    prompt: '音声を聞いて、正しい絵を選んでください。',
    audioLines: [{ speaker: 'W', ja: 'そとは あめですよ。でかける ときに、かさを もってください。', en: 'It is raining outside. Please take an umbrella when you go out.' }],
    pictureOptions: ['sun', 'umbrella', 'bag', 'key'],
    answerIndex: 1,
    explanation: 'かさ (kasa) = Payung / Umbrella.',
  },
  {
    id: 'pic-tokei',
    level: 'N5',
    kind: 'picture',
    prompt: '音声を聞いて、正しい絵を選んでください。',
    audioLines: [{ speaker: 'M', ja: 'いま なんじですか。かべの とけいを みてください。', en: 'What time is it now? Please look at the clock on the wall.' }],
    pictureOptions: ['phone', 'book', 'clock', 'ticket'],
    answerIndex: 2,
    explanation: 'とけい (tokei) = Jam / Clock or watch.',
  },
  {
    id: 'pic-kaban',
    level: 'N5',
    kind: 'picture',
    prompt: '音声を聞いて、正しい絵を選んでください。',
    audioLines: [{ speaker: 'W', ja: 'つくえの したに ありませんね。くろい かばんは どこですか。', en: 'It is not under the desk. Where is the black bag?' }],
    pictureOptions: ['bag', 'shoes', 'clothes', 'money'],
    answerIndex: 0,
    explanation: 'かばん (kaban) = Tas / Bag.',
  },
  {
    id: 'pic-byouin',
    level: 'N5',
    kind: 'picture',
    prompt: '音声を聞いて、正しい絵を選んでください。',
    audioLines: [{ speaker: 'M', ja: 'きのうから あたまが いたいです。きょう びょういんへ いきます。', en: 'My head has hurt since yesterday. I am going to the hospital today.' }],
    pictureOptions: ['house', 'school', 'hospital', 'train'],
    answerIndex: 2,
    explanation: 'びょういん (byouin) = Rumah sakit / Hospital.',
  },
  {
    id: 'pic-kippu',
    level: 'N4',
    kind: 'picture',
    prompt: '音声を聞いて、正しい絵を選んでください。',
    audioLines: [{ speaker: 'W', ja: 'えきに つきましたね。でんしゃに のる まえに、あそこで きっぷを かってください。', en: 'We arrived at the station. Please buy a ticket over there before getting on the train.' }],
    pictureOptions: ['money', 'key', 'phone', 'ticket'],
    answerIndex: 3,
    explanation: 'きっぷ (kippu) = Tiket / Ticket.',
  },
  {
    id: 'pic-kagi',
    level: 'N4',
    kind: 'picture',
    prompt: '音声を聞いて、正しい絵を選んでください。',
    audioLines: [{ speaker: 'M', ja: 'あれ、ドアが あきませんね。すみません、いえの かぎを わすれました。', en: 'Oh, the door will not open. Sorry, I forgot my house key.' }],
    pictureOptions: ['key', 'money', 'clock', 'phone'],
    answerIndex: 0,
    explanation: 'かぎ (kagi) = Kunci / Key.',
  },
  {
    id: 'pic-kutsu',
    level: 'N5',
    kind: 'picture',
    prompt: '音声を聞いて、正しい絵を選んでください。',
    audioLines: [{ speaker: 'W', ja: 'ここからは へやの なかですよ。ここで くつを ぬいでください。', en: 'From here it is inside the room. Please take off your shoes here.' }],
    pictureOptions: ['clothes', 'shoes', 'bag', 'umbrella'],
    answerIndex: 1,
    explanation: 'くつ (kutsu) = Sepatu / Shoes.',
  },

  // ---- Short Dialogue Listening (Choukai Percakapan) ----
  {
    id: 'n4.kadai.party_001',
    level: 'N4',
    kind: 'dialogue',
    prompt: '男の人はパーティーに何を持っていきますか。',
    questionJa: '男の人はパーティーに何を持っていきますか。',
    audioLines: [
      { speaker: 'F', ja: '今夜のパーティー、飲み物はもう買ったよ。', en: 'I already bought drinks for tonight’s party.' },
      { speaker: 'M', ja: 'ありがとう。じゃあ、ぼくは何を持っていけばいい？紙コップは足りてる？', en: 'Thanks! Then what should I bring? Do we have enough paper cups?' },
      { speaker: 'F', ja: 'うん、コップもお皿もあるよ。あ、ケーキを切るナイフを忘れちゃって。それをお願いできる？', en: 'Yeah, we have cups and plates. Oh, I forgot a knife to cut the cake. Could you bring that?' },
      { speaker: 'M', ja: 'わかった、すぐ持っていくね。', en: 'Got it, I will bring it right away.' },
    ],
    pictureOptions: ['drink', 'cup', 'plate', 'knife'],
    answerIndex: 3,
    explanation: 'Minuman, gelas kertas, dan piring sudah ada; pria diminta membawa pisau pemotong kue (ケーキを切るナイフ).',
  },
  {
    id: 'dlg-n5-transport',
    level: 'N5',
    kind: 'dialogue',
    prompt: '女の人は 何で がっこうへ いきますか。',
    audioLines: [
      { speaker: 'M', ja: 'まいあさ、バスで がっこうへ いきますか。', en: 'Do you go to school by bus every morning?' },
      { speaker: 'W', ja: 'いいえ、ちかいですから、じてんしゃで いきます。', en: 'No, it is close, so I go by bicycle.' },
    ],
    pictureOptions: ['bus', 'train', 'car', 'bicycle'],
    answerIndex: 3,
    explanation: 'Wanita itu bilang 「ちかいですから、じてんしゃで いきます」= naik sepeda.',
  },
  {
    id: 'dlg-n5-shop-drink',
    level: 'N5',
    kind: 'dialogue',
    prompt: '男の人は 何を かいますか。',
    audioLines: [
      { speaker: 'W', ja: 'おなかが すきましたね。たべものを かいますか。', en: 'I am hungry. Shall we buy food?' },
      { speaker: 'M', ja: 'わたしは のどが かわきましたから、つめたい のみものを かいます。', en: 'I am thirsty, so I will buy a cold drink.' },
    ],
    pictureOptions: ['food', 'drink', 'book', 'clothes'],
    answerIndex: 1,
    explanation: 'Pria itu haus (のどが かわきました), jadi dia membeli のみもの (minuman).',
  },
  {
    id: 'dlg-n5-rain',
    level: 'N5',
    kind: 'dialogue',
    prompt: '男の人は これから 何を もっていきますか。',
    audioLines: [
      { speaker: 'W', ja: 'そとは あめですよ。かさを わすれないでくださいね。', en: 'It is raining outside. Please do not forget your umbrella.' },
      { speaker: 'M', ja: 'あ、ほんとうだ。ありがとう。もっていきます。', en: 'Oh, really. Thanks! I will take it.' },
    ],
    pictureOptions: ['sun', 'umbrella', 'bag', 'phone'],
    answerIndex: 1,
    explanation: 'Karena di luar hujan (あめ), dia membawa かさ (payung).',
  },
  {
    id: 'dlg-n5-place',
    level: 'N5',
    kind: 'dialogue',
    prompt: '女の人は きょう どこへ いきますか。',
    audioLines: [
      { speaker: 'M', ja: 'さとうさん、げんきが ないですね。', en: 'Sato-san, you look unwell.' },
      { speaker: 'W', ja: 'ええ、あたまが いたいです。これから びょういんへ いきます。', en: 'Yes, I have a headache. I am going to the hospital now.' },
    ],
    pictureOptions: ['school', 'house', 'hospital', 'train'],
    answerIndex: 2,
    explanation: 'Karena sakit kepala (あたまが いたい), dia pergi ke びょういん (rumah sakit).',
  },
  {
    id: 'dlg-n5-time',
    level: 'N5',
    kind: 'dialogue',
    prompt: 'えいがは 何じから はじまりますか。',
    audioLines: [
      { speaker: 'W', ja: 'えいがは なんじから ですか。', en: 'What time does the movie start?' },
      { speaker: 'M', ja: 'さんじからです。いま にじはんですから、いそぎましょう。', en: 'At 3 o’clock. It is 2:30 now, so let’s hurry.' },
    ],
    textOptions: ['2じ', '2じはん', '3じ', '3じはん'],
    answerIndex: 2,
    explanation: 'Film mulai jam 3 (さんじから). Sekarang jam 2:30 (にじはん).',
  },
  {
    id: 'dlg-n4-buy',
    level: 'N4',
    kind: 'dialogue',
    prompt: '二人は まず 何を しますか。',
    audioLines: [
      { speaker: 'M', ja: 'でんしゃが くるまで あと じゅっぷん ありますね。', en: 'There are 10 minutes until the train arrives.' },
      { speaker: 'W', ja: 'じゃあ、まず きっぷを かってから、トイレに いきましょう。', en: 'Then let’s buy tickets first, and then go to the restroom.' },
    ],
    pictureOptions: ['clock', 'ticket', 'money', 'bag'],
    answerIndex: 1,
    explanation: '「まず きっぷを かってから」= pertama-tama membeli tiket (きっぷ).',
  },
  {
    id: 'dlg-n4-lost',
    level: 'N4',
    kind: 'dialogue',
    prompt: '女の人は 何を さがしていますか。',
    audioLines: [
      { speaker: 'W', ja: 'あれ、かばんの なかに ないんです。', en: 'Huh, it is not inside my bag.' },
      { speaker: 'M', ja: 'でんわですか。それとも おかねですか。', en: 'Is it your phone? Or your money?' },
      { speaker: 'W', ja: 'いえ、いえの かぎです。ドアが あきません。', en: 'No, it is my house key. The door will not open.' },
    ],
    pictureOptions: ['phone', 'money', 'bag', 'key'],
    answerIndex: 3,
    explanation: 'Yang dicari adalah いえの かぎ (kunci rumah).',
  },
  {
    id: 'dlg-n3-schedule',
    level: 'N3',
    kind: 'dialogue',
    prompt: 'かいぎは いつに なりましたか。',
    audioLines: [
      { speaker: 'M', ja: 'もくようびの かいぎですが、ぶちょうが しゅっちょうに なりました。', en: 'About Thursday’s meeting, the manager has a business trip.' },
      { speaker: 'W', ja: 'そうですか。では、よくじつの ごぜんに へんこうしましょう。', en: 'I see. Let’s move it to the morning of the next day.' },
    ],
    textOptions: ['もくようびの ごぜん', 'もくようびの ごご', 'きんようびの ごぜん', 'きんようびの ごご'],
    answerIndex: 2,
    explanation: 'よくじつの ごぜん = pagi hari berikutnya setelah Kamis, yaitu Jumat pagi (きんようびの ごぜん).',
  },
  {
    id: 'dlg-n3-weather',
    level: 'N3',
    kind: 'dialogue',
    prompt: 'あしたの てんきは どう なりそうですか。',
    audioLines: [
      { speaker: 'W', ja: 'きょうは いちにちじゅう あめが ふっていますね。', en: 'It has been raining all day today.' },
      { speaker: 'M', ja: 'てんきよほうに よると、あしたの あさには はれるそうですよ。', en: 'According to the forecast, it will clear up by tomorrow morning.' },
    ],
    pictureOptions: ['umbrella', 'sun', 'train', 'house'],
    answerIndex: 1,
    explanation: 'はれる (hareru) = cerah (gambar matahari).',
  },
  {
    id: 'dlg-n2-doc',
    level: 'N2',
    kind: 'dialogue',
    prompt: '女の人は このあと、すぐ 何を しますか。',
    audioLines: [
      { speaker: 'M', ja: 'たなかさん、さきほどの しりょうを かくにんしましたか。', en: 'Tanaka-san, have you checked the document from earlier?' },
      { speaker: 'W', ja: 'はい。すこし しゅうせいが ひつようですので、いますぐ なおして おくります。', en: 'Yes. It needs a few edits, so I will fix it right away and send it.' },
    ],
    textOptions: ['でんわで ぶちょうに れんらくする', 'しりょうを なおして おくる', 'あたらしい しりょうを いんさつする', 'しゅっちょうの じゅんびをする'],
    answerIndex: 1,
    explanation: '「いますぐ なおして おくります」= segera memperbaiki lalu mengirim dokumen.',
  },
  {
    id: 'dlg-n1-decision',
    level: 'N1',
    kind: 'dialogue',
    prompt: '男の人が もっとも けねんして いるのは 何ですか。',
    audioLines: [
      { speaker: 'W', ja: 'しんきプロジェクトの ていあん、よさんてきには もんだいなさそうです。', en: 'Budget-wise, the new project proposal looks fine.' },
      { speaker: 'M', ja: 'そうですね。ただ、のうきが みじかすぎて、ひんしつが おちる おそれが あります。', en: 'True. However, the deadline is too tight, so quality might drop.' },
    ],
    textOptions: ['よさんが たりないこと', 'のうきが みじかすぎて ひんしつが おちること', 'メンバーが たりないこと', 'かんきょうに えいきょうが でること'],
    answerIndex: 1,
    explanation: 'Kekhawatiran utamanya adalah tenggat waktu terlalu singkat sehingga kualitas turun (のうきが みじかすぎて ひんしつが おちる).',
  },
];
