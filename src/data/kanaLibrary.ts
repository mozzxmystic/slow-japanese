export interface KanaCell {
  kana: string;
  romaji: string;
  note?: string;
  special?: boolean;
  example?: { jp: string; romaji: string; meaning: string };
}

export interface KanaRow {
  rowLabel: string;
  cells: (KanaCell | null)[];
}

export interface KanaVariationRule {
  id: string;
  title: string;
  badge: string;
  summary: string;
  examples: { jp: string; romaji: string; meaning: string }[];
}

export const HIRAGANA_SEION_ROWS: KanaRow[] = [
  {
    rowLabel: '∅',
    cells: [
      { kana: 'あ', romaji: 'a', example: { jp: 'あさ', romaji: 'asa', meaning: 'morning' } },
      { kana: 'い', romaji: 'i', example: { jp: 'いぬ', romaji: 'inu', meaning: 'dog' } },
      { kana: 'う', romaji: 'u', example: { jp: 'うみ', romaji: 'umi', meaning: 'sea' } },
      { kana: 'え', romaji: 'e', example: { jp: 'えき', romaji: 'eki', meaning: 'station' } },
      { kana: 'お', romaji: 'o', example: { jp: 'おちゃ', romaji: 'ocha', meaning: 'tea' } },
    ],
  },
  {
    rowLabel: 'k',
    cells: [
      { kana: 'か', romaji: 'ka', example: { jp: 'かさ', romaji: 'kasa', meaning: 'umbrella' } },
      { kana: 'き', romaji: 'ki', example: { jp: 'き', romaji: 'ki', meaning: 'tree' } },
      { kana: 'く', romaji: 'ku', example: { jp: 'くち', romaji: 'kuchi', meaning: 'mouth' } },
      { kana: 'け', romaji: 'ke', example: { jp: 'けさ', romaji: 'kesa', meaning: 'this morning' } },
      { kana: 'こ', romaji: 'ko', example: { jp: 'こども', romaji: 'kodomo', meaning: 'child' } },
    ],
  },
  {
    rowLabel: 's',
    cells: [
      { kana: 'さ', romaji: 'sa', example: { jp: 'さかな', romaji: 'sakana', meaning: 'fish' } },
      {
        kana: 'し',
        romaji: 'shi',
        special: true,
        note: 'Pronounced "shi" (not "si")',
        example: { jp: 'しろ', romaji: 'shiro', meaning: 'white' },
      },
      { kana: 'す', romaji: 'su', example: { jp: 'すし', romaji: 'sushi', meaning: 'sushi' } },
      { kana: 'せ', romaji: 'se', example: { jp: 'せかい', romaji: 'sekai', meaning: 'world' } },
      { kana: 'そ', romaji: 'so', example: { jp: 'そら', romaji: 'sora', meaning: 'sky' } },
    ],
  },
  {
    rowLabel: 't',
    cells: [
      { kana: 'た', romaji: 'ta', example: { jp: 'たべる', romaji: 'taberu', meaning: 'to eat' } },
      {
        kana: 'ち',
        romaji: 'chi',
        special: true,
        note: 'Pronounced "chi" (not "ti")',
        example: { jp: 'ちず', romaji: 'chizu', meaning: 'map' },
      },
      {
        kana: 'つ',
        romaji: 'tsu',
        special: true,
        note: 'Pronounced "tsu" (not "tu"); small っ doubles next consonant',
        example: { jp: 'つき', romaji: 'tsuki', meaning: 'moon' },
      },
      { kana: 'て', romaji: 'te', example: { jp: 'てがみ', romaji: 'tegami', meaning: 'letter' } },
      { kana: 'と', romaji: 'to', example: { jp: 'とり', romaji: 'tori', meaning: 'bird' } },
    ],
  },
  {
    rowLabel: 'n',
    cells: [
      { kana: 'な', romaji: 'na', example: { jp: 'なつ', romaji: 'natsu', meaning: 'summer' } },
      { kana: 'に', romaji: 'ni', example: { jp: 'にほん', romaji: 'nihon', meaning: 'Japan' } },
      { kana: 'ぬ', romaji: 'nu', example: { jp: 'ぬの', romaji: 'nuno', meaning: 'cloth' } },
      { kana: 'ね', romaji: 'ne', example: { jp: 'ねこ', romaji: 'neko', meaning: 'cat' } },
      { kana: 'の', romaji: 'no', example: { jp: 'のみもの', romaji: 'nomimono', meaning: 'drink' } },
    ],
  },
  {
    rowLabel: 'h',
    cells: [
      {
        kana: 'は',
        romaji: 'ha',
        note: 'Read as "wa" when used as the topic particle',
        example: { jp: 'はな', romaji: 'hana', meaning: 'flower' },
      },
      { kana: 'ひ', romaji: 'hi', example: { jp: 'ひと', romaji: 'hito', meaning: 'person' } },
      {
        kana: 'ふ',
        romaji: 'fu',
        special: true,
        note: 'Soft bilabial "fu/hu" (air blown gently between both lips)',
        example: { jp: 'ふゆ', romaji: 'fuyu', meaning: 'winter' },
      },
      {
        kana: 'へ',
        romaji: 'he',
        note: 'Read as "e" when used as the direction particle',
        example: { jp: 'へや', romaji: 'heya', meaning: 'room' },
      },
      { kana: 'ほ', romaji: 'ho', example: { jp: 'ほん', romaji: 'hon', meaning: 'book' } },
    ],
  },
  {
    rowLabel: 'm',
    cells: [
      { kana: 'ま', romaji: 'ma', example: { jp: 'まど', romaji: 'mado', meaning: 'window' } },
      { kana: 'み', romaji: 'mi', example: { jp: 'みず', romaji: 'mizu', meaning: 'water' } },
      { kana: 'む', romaji: 'mu', example: { jp: 'むし', romaji: 'mushi', meaning: 'insect' } },
      { kana: 'め', romaji: 'me', example: { jp: 'め', romaji: 'me', meaning: 'eye' } },
      { kana: 'も', romaji: 'mo', example: { jp: 'もり', romaji: 'mori', meaning: 'forest' } },
    ],
  },
  {
    rowLabel: 'y',
    cells: [
      { kana: 'や', romaji: 'ya', example: { jp: 'やま', romaji: 'yama', meaning: 'mountain' } },
      null,
      { kana: 'ゆ', romaji: 'yu', example: { jp: 'ゆき', romaji: 'yuki', meaning: 'snow' } },
      null,
      { kana: 'よ', romaji: 'yo', example: { jp: 'よる', romaji: 'yoru', meaning: 'night' } },
    ],
  },
  {
    rowLabel: 'r',
    cells: [
      { kana: 'ら', romaji: 'ra', note: 'Light tap between L and R', example: { jp: 'らいねん', romaji: 'rainen', meaning: 'next year' } },
      { kana: 'り', romaji: 'ri', example: { jp: 'りんご', romaji: 'ringo', meaning: 'apple' } },
      { kana: 'る', romaji: 'ru', example: { jp: 'くるま', romaji: 'kuruma', meaning: 'car' } },
      { kana: 'れ', romaji: 're', example: { jp: 'れきし', romaji: 'rekishi', meaning: 'history' } },
      { kana: 'ろ', romaji: 'ro', example: { jp: 'ろく', romaji: 'roku', meaning: 'six' } },
    ],
  },
  {
    rowLabel: 'w / n',
    cells: [
      { kana: 'わ', romaji: 'wa', example: { jp: 'わたし', romaji: 'watashi', meaning: 'I / me' } },
      null,
      { kana: 'ん', romaji: 'n', note: 'Syllabic nasal; "m" sound before b/p/m', example: { jp: 'にほん', romaji: 'nihon', meaning: 'Japan' } },
      null,
      { kana: 'を', romaji: 'o (wo)', special: true, note: 'Direct object marker pronounced "o"', example: { jp: 'みずをのむ', romaji: 'mizu o nomu', meaning: 'drink water' } },
    ],
  },
];

export const HIRAGANA_DAKUTEN_ROWS: KanaRow[] = [
  {
    rowLabel: 'g (が)',
    cells: [
      { kana: 'が', romaji: 'ga', example: { jp: 'がくせい', romaji: 'gakusei', meaning: 'student' } },
      { kana: 'ぎ', romaji: 'gi', example: { jp: 'ぎんこう', romaji: 'ginkou', meaning: 'bank' } },
      { kana: 'ぐ', romaji: 'gu', example: { jp: 'ぐあい', romaji: 'guai', meaning: 'condition' } },
      { kana: 'げ', romaji: 'ge', example: { jp: 'げんき', romaji: 'genki', meaning: 'energetic' } },
      { kana: 'ご', romaji: 'go', example: { jp: 'ごはん', romaji: 'gohan', meaning: 'rice / meal' } },
    ],
  },
  {
    rowLabel: 'z (ざ)',
    cells: [
      { kana: 'ざ', romaji: 'za', example: { jp: 'ざっし', romaji: 'zasshi', meaning: 'magazine' } },
      { kana: 'じ', romaji: 'ji', special: true, note: 'Pronounced "ji"', example: { jp: 'じかん', romaji: 'jikan', meaning: 'time' } },
      { kana: 'ず', romaji: 'zu', example: { jp: 'ちず', romaji: 'chizu', meaning: 'map' } },
      { kana: 'ぜ', romaji: 'ze', example: { jp: 'ぜんぶ', romaji: 'zenbu', meaning: 'all' } },
      { kana: 'ぞ', romaji: 'zo', example: { jp: 'かぞく', romaji: 'kazoku', meaning: 'family' } },
    ],
  },
  {
    rowLabel: 'd (だ)',
    cells: [
      { kana: 'だ', romaji: 'da', example: { jp: 'だいがく', romaji: 'daigaku', meaning: 'university' } },
      { kana: 'ぢ', romaji: 'ji (di)', special: true, note: 'Rare; pronounced like じ ("ji")', example: { jp: 'はなぢ', romaji: 'hanaji', meaning: 'nosebleed' } },
      { kana: 'づ', romaji: 'zu (du)', special: true, note: 'Rare; pronounced like ず ("zu")', example: { jp: 'つづく', romaji: 'tsuzuku', meaning: 'to continue' } },
      { kana: 'で', romaji: 'de', example: { jp: 'でんわ', romaji: 'denwa', meaning: 'telephone' } },
      { kana: 'ど', romaji: 'do', example: { jp: 'まど', romaji: 'mado', meaning: 'window' } },
    ],
  },
  {
    rowLabel: 'b (ば)',
    cells: [
      { kana: 'ば', romaji: 'ba', example: { jp: 'ばしょ', romaji: 'basho', meaning: 'place' } },
      { kana: 'び', romaji: 'bi', example: { jp: 'びょういん', romaji: 'byouin', meaning: 'hospital' } },
      { kana: 'ぶ', romaji: 'bu', example: { jp: 'ぶんか', romaji: 'bunka', meaning: 'culture' } },
      { kana: 'べ', romaji: 'be', example: { jp: 'べんきょう', romaji: 'benkyou', meaning: 'study' } },
      { kana: 'ぼ', romaji: 'bo', example: { jp: 'ぼうし', romaji: 'boushi', meaning: 'hat' } },
    ],
  },
  {
    rowLabel: 'p (ぱ)',
    cells: [
      { kana: 'ぱ', romaji: 'pa', example: { jp: 'ぱん', romaji: 'pan', meaning: 'bread' } },
      { kana: 'ぴ', romaji: 'pi', example: { jp: 'えんぴつ', romaji: 'enpitsu', meaning: 'pencil' } },
      { kana: 'ぷ', romaji: 'pu', example: { jp: 'てんぷら', romaji: 'tenpura', meaning: 'tempura' } },
      { kana: 'ぺ', romaji: 'pe', example: { jp: 'いっぺん', romaji: 'ippen', meaning: 'one time' } },
      { kana: 'ぽ', romaji: 'po', example: { jp: 'さんぽ', romaji: 'sanpo', meaning: 'stroll' } },
    ],
  },
];

export const HIRAGANA_YOON_ROWS: KanaRow[] = [
  { rowLabel: 'ky', cells: [{ kana: 'きゃ', romaji: 'kya' }, { kana: 'きゅ', romaji: 'kyu' }, { kana: 'きょ', romaji: 'kyo' }] },
  { rowLabel: 'gy', cells: [{ kana: 'ぎゃ', romaji: 'gya' }, { kana: 'ぎゅ', romaji: 'gyu' }, { kana: 'ぎょ', romaji: 'gyo' }] },
  { rowLabel: 'sh', cells: [{ kana: 'しゃ', romaji: 'sha' }, { kana: 'しゅ', romaji: 'shu' }, { kana: 'しょ', romaji: 'sho' }] },
  { rowLabel: 'j', cells: [{ kana: 'じゃ', romaji: 'ja' }, { kana: 'じゅ', romaji: 'ju' }, { kana: 'じょ', romaji: 'jo' }] },
  { rowLabel: 'ch', cells: [{ kana: 'ちゃ', romaji: 'cha' }, { kana: 'ちゅ', romaji: 'chu' }, { kana: 'ちょ', romaji: 'cho' }] },
  { rowLabel: 'ny', cells: [{ kana: 'にゃ', romaji: 'nya' }, { kana: 'にゅ', romaji: 'nyu' }, { kana: 'にょ', romaji: 'nyo' }] },
  { rowLabel: 'hy', cells: [{ kana: 'ひゃ', romaji: 'hya' }, { kana: 'ひゅ', romaji: 'hyu' }, { kana: 'ひょ', romaji: 'hyo' }] },
  { rowLabel: 'by', cells: [{ kana: 'びゃ', romaji: 'bya' }, { kana: 'びゅ', romaji: 'byu' }, { kana: 'びょ', romaji: 'byo' }] },
  { rowLabel: 'py', cells: [{ kana: 'ぴゃ', romaji: 'pya' }, { kana: 'ぴゅ', romaji: 'pyu' }, { kana: 'ぴょ', romaji: 'pyo' }] },
  { rowLabel: 'my', cells: [{ kana: 'みゃ', romaji: 'mya' }, { kana: 'みゅ', romaji: 'myu' }, { kana: 'みょ', romaji: 'myo' }] },
  { rowLabel: 'ry', cells: [{ kana: 'りゃ', romaji: 'rya' }, { kana: 'りゅ', romaji: 'ryu' }, { kana: 'りょ', romaji: 'ryo' }] },
];

export const KATAKANA_SEION_ROWS: KanaRow[] = [
  {
    rowLabel: '∅',
    cells: [
      { kana: 'ア', romaji: 'a', example: { jp: 'アイス', romaji: 'aisu', meaning: 'ice cream' } },
      { kana: 'イ', romaji: 'i', example: { jp: 'インク', romaji: 'inku', meaning: 'ink' } },
      { kana: 'ウ', romaji: 'u', example: { jp: 'ウサギ', romaji: 'usagi', meaning: 'rabbit' } },
      { kana: 'エ', romaji: 'e', example: { jp: 'エレベーター', romaji: 'erebeetaa', meaning: 'elevator' } },
      { kana: 'オ', romaji: 'o', example: { jp: 'オレンジ', romaji: 'orenji', meaning: 'orange' } },
    ],
  },
  {
    rowLabel: 'k',
    cells: [
      { kana: 'カ', romaji: 'ka', example: { jp: 'カメラ', romaji: 'kamera', meaning: 'camera' } },
      { kana: 'キ', romaji: 'ki', example: { jp: 'キッチン', romaji: 'kitchin', meaning: 'kitchen' } },
      { kana: 'ク', romaji: 'ku', example: { jp: 'クラス', romaji: 'kurasu', meaning: 'class' } },
      { kana: 'ケ', romaji: 'ke', example: { jp: 'ケーキ', romaji: 'keeki', meaning: 'cake' } },
      { kana: 'コ', romaji: 'ko', example: { jp: 'コーヒー', romaji: 'koohii', meaning: 'coffee' } },
    ],
  },
  {
    rowLabel: 's',
    cells: [
      { kana: 'サ', romaji: 'sa', example: { jp: 'サラダ', romaji: 'sarada', meaning: 'salad' } },
      { kana: 'シ', romaji: 'shi', special: true, note: 'Watch シ (shi: strokes point right/up) vs ツ (tsu: strokes point down)', example: { jp: 'シャツ', romaji: 'shatsu', meaning: 'shirt' } },
      { kana: 'ス', romaji: 'su', example: { jp: 'スポーツ', romaji: 'supootsu', meaning: 'sports' } },
      { kana: 'セ', romaji: 'se', example: { jp: 'セーター', romaji: 'seetaa', meaning: 'sweater' } },
      { kana: 'ソ', romaji: 'so', note: 'Compare ソ (so: top-to-bottom stroke) vs ン (n: bottom-to-top stroke)', example: { jp: 'ソファ', romaji: 'sofa', meaning: 'sofa' } },
    ],
  },
  {
    rowLabel: 't',
    cells: [
      { kana: 'タ', romaji: 'ta', example: { jp: 'タクシー', romaji: 'takushii', meaning: 'taxi' } },
      { kana: 'チ', romaji: 'chi', special: true, note: 'Pronounced "chi"', example: { jp: 'チーズ', romaji: 'chiizu', meaning: 'cheese' } },
      { kana: 'ツ', romaji: 'tsu', special: true, note: 'Compare ツ (tsu) vs シ (shi); small ッ doubles consonant', example: { jp: 'ツアー', romaji: 'tsuaa', meaning: 'tour' } },
      { kana: 'テ', romaji: 'te', example: { jp: 'テスト', romaji: 'tesuto', meaning: 'test' } },
      { kana: 'ト', romaji: 'to', example: { jp: 'トマト', romaji: 'tomato', meaning: 'tomato' } },
    ],
  },
  {
    rowLabel: 'n',
    cells: [
      { kana: 'ナ', romaji: 'na', example: { jp: 'ナイフ', romaji: 'naifu', meaning: 'knife' } },
      { kana: 'ニ', romaji: 'ni', example: { jp: 'ニュース', romaji: 'nyuusu', meaning: 'news' } },
      { kana: 'ヌ', romaji: 'nu', example: { jp: 'ヌードル', romaji: 'nuudoru', meaning: 'noodle' } },
      { kana: 'ネ', romaji: 'ne', example: { jp: 'ネクタイ', romaji: 'nekutai', meaning: 'necktie' } },
      { kana: 'ノ', romaji: 'no', example: { jp: 'ノート', romaji: 'nooto', meaning: 'notebook' } },
    ],
  },
  {
    rowLabel: 'h',
    cells: [
      { kana: 'ハ', romaji: 'ha', example: { jp: 'ハンバーガー', romaji: 'hanbaagaa', meaning: 'hamburger' } },
      { kana: 'ヒ', romaji: 'hi', example: { jp: 'ヒント', romaji: 'hinto', meaning: 'hint' } },
      { kana: 'フ', romaji: 'fu', special: true, note: 'Pronounced "fu" (also used in ファ/フィ/フェ/フォ)', example: { jp: 'フルーツ', romaji: 'furuutsu', meaning: 'fruit' } },
      { kana: 'ヘ', romaji: 'he', example: { jp: 'ヘリコプター', romaji: 'herikoputaa', meaning: 'helicopter' } },
      { kana: 'ホ', romaji: 'ho', example: { jp: 'ホテル', romaji: 'hoteru', meaning: 'hotel' } },
    ],
  },
  {
    rowLabel: 'm',
    cells: [
      { kana: 'マ', romaji: 'ma', example: { jp: 'マップ', romaji: 'mappu', meaning: 'map' } },
      { kana: 'ミ', romaji: 'mi', example: { jp: 'ミルク', romaji: 'miruku', meaning: 'milk' } },
      { kana: 'ム', romaji: 'mu', example: { jp: 'チーム', romaji: 'chiimu', meaning: 'team' } },
      { kana: 'メ', romaji: 'me', example: { jp: 'メニュー', romaji: 'menyuu', meaning: 'menu' } },
      { kana: 'モ', romaji: 'mo', example: { jp: 'モデル', romaji: 'moderu', meaning: 'model' } },
    ],
  },
  {
    rowLabel: 'y',
    cells: [
      { kana: 'ヤ', romaji: 'ya', example: { jp: 'タイヤ', romaji: 'taiya', meaning: 'tire' } },
      null,
      { kana: 'ユ', romaji: 'yu', example: { jp: 'ユニーク', romaji: 'yuniiku', meaning: 'unique' } },
      null,
      { kana: 'ヨ', romaji: 'yo', example: { jp: 'ヨーグルト', romaji: 'yooguruto', meaning: 'yogurt' } },
    ],
  },
  {
    rowLabel: 'r',
    cells: [
      { kana: 'ラ', romaji: 'ra', example: { jp: 'ラジオ', romaji: 'rajio', meaning: 'radio' } },
      { kana: 'リ', romaji: 'ri', example: { jp: 'リスト', romaji: 'risuto', meaning: 'list' } },
      { kana: 'ル', romaji: 'ru', example: { jp: 'ルール', romaji: 'ruuru', meaning: 'rule' } },
      { kana: 'レ', romaji: 're', example: { jp: 'レストラン', romaji: 'resutoran', meaning: 'restaurant' } },
      { kana: 'ロ', romaji: 'ro', example: { jp: 'ロボット', romaji: 'robotto', meaning: 'robot' } },
    ],
  },
  {
    rowLabel: 'w / n',
    cells: [
      { kana: 'ワ', romaji: 'wa', example: { jp: 'ワイン', romaji: 'wain', meaning: 'wine' } },
      null,
      { kana: 'ン', romaji: 'n', note: 'Stroke sweeps UPWARD from bottom-left (unlike ソ so)', example: { jp: 'パン', romaji: 'pan', meaning: 'bread' } },
      null,
      { kana: 'ヲ', romaji: 'o (wo)', special: true, note: 'Rare Katakana equivalent of を' },
    ],
  },
];

export const KATAKANA_DAKUTEN_ROWS: KanaRow[] = [
  {
    rowLabel: 'g (ガ)',
    cells: [
      { kana: 'ガ', romaji: 'ga' },
      { kana: 'ギ', romaji: 'gi' },
      { kana: 'グ', romaji: 'gu' },
      { kana: 'ゲ', romaji: 'ge' },
      { kana: 'ゴ', romaji: 'go' },
    ],
  },
  {
    rowLabel: 'z (ザ)',
    cells: [
      { kana: 'ザ', romaji: 'za' },
      { kana: 'ジ', romaji: 'ji', special: true },
      { kana: 'ズ', romaji: 'zu' },
      { kana: 'ゼ', romaji: 'ze' },
      { kana: 'ゾ', romaji: 'zo' },
    ],
  },
  {
    rowLabel: 'd (ダ)',
    cells: [
      { kana: 'ダ', romaji: 'da' },
      { kana: 'ヂ', romaji: 'ji (di)', special: true },
      { kana: 'ヅ', romaji: 'zu (du)', special: true },
      { kana: 'デ', romaji: 'de' },
      { kana: 'ド', romaji: 'do' },
    ],
  },
  {
    rowLabel: 'b (バ)',
    cells: [
      { kana: 'バ', romaji: 'ba' },
      { kana: 'ビ', romaji: 'bi' },
      { kana: 'ブ', romaji: 'bu' },
      { kana: 'ベ', romaji: 'be' },
      { kana: 'ボ', romaji: 'bo' },
    ],
  },
  {
    rowLabel: 'p (パ)',
    cells: [
      { kana: 'パ', romaji: 'pa' },
      { kana: 'ピ', romaji: 'pi' },
      { kana: 'プ', romaji: 'pu' },
      { kana: 'ペ', romaji: 'pe' },
      { kana: 'ポ', romaji: 'po' },
    ],
  },
];

export const KATAKANA_YOON_ROWS: KanaRow[] = [
  { rowLabel: 'ky', cells: [{ kana: 'キャ', romaji: 'kya' }, { kana: 'キュ', romaji: 'kyu' }, { kana: 'キョ', romaji: 'kyo' }] },
  { rowLabel: 'gy', cells: [{ kana: 'ギャ', romaji: 'gya' }, { kana: 'ギュ', romaji: 'gyu' }, { kana: 'ギョ', romaji: 'gyo' }] },
  { rowLabel: 'sh', cells: [{ kana: 'シャ', romaji: 'sha' }, { kana: 'シュ', romaji: 'shu' }, { kana: 'ショ', romaji: 'sho' }] },
  { rowLabel: 'j', cells: [{ kana: 'ジャ', romaji: 'ja' }, { kana: 'ジュ', romaji: 'ju' }, { kana: 'ジョ', romaji: 'jo' }] },
  { rowLabel: 'ch', cells: [{ kana: 'チャ', romaji: 'cha' }, { kana: 'チュ', romaji: 'chu' }, { kana: 'チョ', romaji: 'cho' }] },
  { rowLabel: 'ny', cells: [{ kana: 'ニャ', romaji: 'nya' }, { kana: 'ニュ', romaji: 'nyu' }, { kana: 'ニョ', romaji: 'nyo' }] },
  { rowLabel: 'hy', cells: [{ kana: 'ヒャ', romaji: 'hya' }, { kana: 'ヒュ', romaji: 'hyu' }, { kana: 'ヒョ', romaji: 'hyo' }] },
  { rowLabel: 'by', cells: [{ kana: 'ビャ', romaji: 'bya' }, { kana: 'ビュ', romaji: 'byu' }, { kana: 'ビョ', romaji: 'byo' }] },
  { rowLabel: 'py', cells: [{ kana: 'ピャ', romaji: 'pya' }, { kana: 'ピュ', romaji: 'pyu' }, { kana: 'ピョ', romaji: 'pyo' }] },
  { rowLabel: 'my', cells: [{ kana: 'ミャ', romaji: 'mya' }, { kana: 'ミュ', romaji: 'myu' }, { kana: 'ミョ', romaji: 'myo' }] },
  { rowLabel: 'ry', cells: [{ kana: 'リャ', romaji: 'rya' }, { kana: 'リュ', romaji: 'ryu' }, { kana: 'リョ', romaji: 'ryo' }] },
];

export const KATAKANA_EXTENDED_LOANWORDS: KanaCell[] = [
  { kana: 'ティ', romaji: 'ti', example: { jp: 'パーティー', romaji: 'paatii', meaning: 'party' } },
  { kana: 'ディ', romaji: 'di', example: { jp: 'ディズニー', romaji: 'dizunii', meaning: 'Disney' } },
  { kana: 'ファ', romaji: 'fa', example: { jp: 'ファッション', romaji: 'fasshon', meaning: 'fashion' } },
  { kana: 'フィ', romaji: 'fi', example: { jp: 'フィルム', romaji: 'firumu', meaning: 'film' } },
  { kana: 'フェ', romaji: 'fe', example: { jp: 'カフェ', romaji: 'kafe', meaning: 'cafe' } },
  { kana: 'フォ', romaji: 'fo', example: { jp: 'フォーク', romaji: 'fooku', meaning: 'fork' } },
  { kana: 'ウィ', romaji: 'wi', example: { jp: 'ウィンドウ', romaji: 'windou', meaning: 'window' } },
  { kana: 'ウェ', romaji: 'we', example: { jp: 'ウェブ', romaji: 'webu', meaning: 'web' } },
  { kana: 'ウォ', romaji: 'wo', example: { jp: 'ウォーター', romaji: 'wootaa', meaning: 'water' } },
  { kana: 'シェ', romaji: 'she', example: { jp: 'シェフ', romaji: 'shefu', meaning: 'chef' } },
  { kana: 'ジェ', romaji: 'je', example: { jp: 'ジェット', romaji: 'jetto', meaning: 'jet' } },
  { kana: 'チェ', romaji: 'che', example: { jp: 'チェック', romaji: 'chekku', meaning: 'check' } },
  { kana: 'ヴァ', romaji: 'va', example: { jp: 'ヴァイオリン', romaji: 'vaiorin', meaning: 'violin' } },
  { kana: 'ヴィ', romaji: 'vi', example: { jp: 'ビデオ', romaji: 'bideo', meaning: 'video' } },
  { kana: 'デュ', romaji: 'dyu', example: { jp: 'デュエット', romaji: 'dyuetto', meaning: 'duet' } },
];

export const HIRAGANA_VARIATION_RULES: KanaVariationRule[] = [
  {
    id: 'dakuten',
    title: 'Dakuten (゛) & Handakuten (゜)',
    badge: 'Voiced Sounds',
    summary:
      'Adding two small dashes (dakuten ゛) turns unvoiced consonants into voiced ones: K→G, S→Z, T→D, H→B. Adding a small circle (handakuten ゜) to the H-row turns it into P.',
    examples: [
      { jp: 'かき → かぎ', romaji: 'kaki → kagi', meaning: 'persimmon → key' },
      { jp: 'はし → ばし / ぱん', romaji: 'hashi → bashi / pan', meaning: 'bridge / bread' },
    ],
  },
  {
    id: 'yoon',
    title: 'Yoon (拗音) Blended Syllables',
    badge: 'i-column + small ゃ/ゅ/ょ',
    summary:
      'Combine any i-row character (き, し, ち, に, ひ, み, り) with a small ゃ, ゅ, or ょ to glide into a single beat: き + ゃ = きゃ (kya), NOT ki-ya.',
    examples: [
      { jp: 'きゅうり', romaji: 'kyuuri', meaning: 'cucumber (3 beats: kyu-u-ri)' },
      { jp: 'びょういん vs びよういん', romaji: 'byouin vs biyouin', meaning: 'hospital vs beauty salon' },
    ],
  },
  {
    id: 'sokuon',
    title: 'Sokuon (促音) Small っ Double Consonant',
    badge: 'Paused Beat',
    summary:
      'A small っ holds your mouth closed for one full rhythmic beat before releasing the next consonant. Leaving it out changes the entire meaning of a word!',
    examples: [
      { jp: 'きて vs きって', romaji: 'kite vs kitte', meaning: 'please come vs postage stamp' },
      { jp: 'ざっし', romaji: 'zasshi', meaning: 'magazine (za-s-shi)' },
    ],
  },
  {
    id: 'long-vowels',
    title: 'Long Vowels (長音) & Particle Exceptions',
    badge: 'Reading Rules',
    summary:
      'Extend vowels smoothly for two beats: おう/おお sound like long "oo", and えい sounds like long "ee". Particles は, へ, and を are read as "wa", "e", and "o".',
    examples: [
      { jp: 'おはよう', romaji: 'ohayou (oo)', meaning: 'good morning' },
      { jp: 'わたしはがっこうへいく', romaji: 'watashi wa gakkou e iku', meaning: 'は read "wa", へ read "e"' },
    ],
  },
];

export const KATAKANA_VARIATION_RULES: KanaVariationRule[] = [
  {
    id: 'choonpu',
    title: 'Choonpu (ー) Long Vowel Dash',
    badge: 'Katakana Long Beat',
    summary:
      'Unlike Hiragana (which adds あ/い/う/え), Katakana extends ANY preceding vowel using a straight dash "ー" (vertical when written top-to-bottom).',
    examples: [
      { jp: 'コーヒー', romaji: 'koohii', meaning: 'coffee (ko-o-hi-i)' },
      { jp: 'タクシー', romaji: 'takushii', meaning: 'taxi' },
    ],
  },
  {
    id: 'lookalikes',
    title: 'Lookalike Pairs: シ/ツ and ソ/ン',
    badge: 'Visual Tip',
    summary:
      'シ (shi) and ン (n) have horizontal-ish ticks and the main curve sweeps UP from bottom-left (like smiling). ツ (tsu) and ソ (so) have steeper ticks and sweep DOWN from top-right.',
    examples: [
      { jp: 'シャツ vs ツアー', romaji: 'shatsu vs tsuaa', meaning: 'shirt (シ up) vs tour (ツ down)' },
      { jp: 'パン vs ソファ', romaji: 'pan vs sofa', meaning: 'bread (ン up) vs sofa (ソ down)' },
    ],
  },
  {
    id: 'extended-foreign',
    title: 'Extended Foreign Loanword Sounds',
    badge: 'ti / fa / wi / che',
    summary:
      'Katakana pairs small vowel kana (ァ, ィ, ゥ, ェ, ォ) with フ, テ, デ, ウ, シ, チ to represent non-native sounds used in borrowed English/European words.',
    examples: [
      { jp: 'パーティー / チェック', romaji: 'paatii / chekku', meaning: 'party / check' },
      { jp: 'カフェ / ウェブサイト', romaji: 'kafe / webusaito', meaning: 'cafe / website' },
    ],
  },
];

export const TRACING_KANA_PRESETS = {
  hiragana: [
    'あ', 'い', 'う', 'え', 'お',
    'か', 'き', 'く', 'け', 'こ',
    'さ', 'し', 'す', 'せ', 'そ',
    'た', 'ち', 'つ', 'て', 'と',
    'な', 'に', 'ぬ', 'ね', 'の',
    'は', 'ひ', 'ふ', 'へ', 'ほ',
    'ま', 'み', 'む', 'め', 'も',
    'や', 'ゆ', 'よ',
    'ら', 'り', 'る', 'れ', 'ろ',
    'わ', 'を', 'ん',
  ],
  katakana: [
    'ア', 'イ', 'ウ', 'エ', 'オ',
    'カ', 'キ', 'ク', 'ケ', 'コ',
    'サ', 'シ', 'ス', 'セ', 'ソ',
    'タ', 'チ', 'ツ', 'テ', 'ト',
    'ナ', 'ニ', 'ヌ', 'ネ', 'ノ',
    'ハ', 'ヒ', 'フ', 'ヘ', 'ホ',
    'マ', 'ミ', 'ム', 'メ', 'モ',
    'ヤ', 'ユ', 'ヨ',
    'ラ', 'リ', 'ル', 'レ', 'ロ',
    'ワ', 'ヲ', 'ン',
  ],
  kanji: ['一', '二', '三', '日', '月', '火', '水', '木', '金', '土', '山', '川', '人', '口', '大', '小', '学', '校', '語', '愛'],
};
