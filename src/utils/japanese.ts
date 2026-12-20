const KANA_MAP: Record<string, string> = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo',
  てぃ: 'ti', でぃ: 'di', しぇ: 'she', ちぇ: 'che', じぇ: 'je',
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'wo', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o', ゃ: 'ya', ゅ: 'yu', ょ: 'yo',
};

export function katakanaToHiragana(str = ''): string {
  return str.replace(/[\u30a1-\u30f6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

export function kanaToRomaji(input = ''): string {
  const clean = katakanaToHiragana(String(input).replace(/[.\-\s]/g, ''));
  let out = '';
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const two = clean.slice(i, i + 2);
    if (ch === 'っ') {
      const next = KANA_MAP[clean.slice(i + 1, i + 3)] || KANA_MAP[clean[i + 1]] || '';
      if (next) out += next[0];
      continue;
    }
    if (ch === 'ー' && out.length > 0) {
      const lastVowel = out[out.length - 1];
      if ('aeiou'.includes(lastVowel)) out += lastVowel;
      continue;
    }
    if (KANA_MAP[two]) {
      out += KANA_MAP[two];
      i++;
    } else if (KANA_MAP[ch]) {
      out += KANA_MAP[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

export function stripFurigana(text = ''): string {
  return text.replace(/\{([^|]+)\|[^}]+\}/g, '$1');
}

export function normalizeJapaneseForTts(input = ''): string {
  // Remove decorative grammar markers like 〜 / ～ / ~ and trim surrounding spaces
  const cleaned = stripFurigana(input)
    .replace(/^[〜～~\s・]+|[〜～~\s・]+$/g, '')
    .trim();
  if (!cleaned) return '';

  // Standalone single particles that Japanese TTS often misreads as ha/he
  if (cleaned === 'は') return 'わ';
  if (cleaned === 'へ') return 'え';

  // Common grammar-pattern endings where は acts as topic marker "wa" (e.g., のは, には, では, とは, からは, までは)
  const waSuffixMatch = cleaned.match(
    /^(の|に|で|と|から|まで|って|より|ほど|さえ|だけ|しか|など|て|じゃ|これ|それ|あれ|ここ|そこ|あそこ|今日|昨日|明日|私|僕|彼|彼女)は$/
  );
  if (waSuffixMatch) {
    return `${waSuffixMatch[1]}わ`;
  }

  return cleaned;
}

export type JapaneseSpeakerRole = 'M' | 'F' | 'W' | 'N';

export interface JapaneseVoicePlan {
  voice: SpeechSynthesisVoice | null;
  pitch: number;
  isDistinctMale: boolean;
}

const MALE_VOICE_RE =
  /\b(ichiro|keita|otoya|hattori|kenji|takumi|daichi|naoki|shohei|masaru|taro|kenta|ryo|shinji|haruto|male|man|boy)\b|x-jad|男性|男/i;
const FEMALE_VOICE_RE =
  /\b(ayumi|haruka|nanami|kyoko|sayaka|shiori|mayu|aoi|o-ren|hikari|yui|sakura|female|woman|girl)\b|x-ja[bce]|x-htm|女性|女/i;

let cachedJaVoice: SpeechSynthesisVoice | null = null;
let voiceListenerBound = false;
let activeSingleUtterance: SpeechSynthesisUtterance | null = null;
let pendingSpeakTimer: number | null = null;

function isJaVoice(v: SpeechSynthesisVoice): boolean {
  return v.lang.toLowerCase().startsWith('ja');
}

function isJaJpVoice(v: SpeechSynthesisVoice): boolean {
  return v.lang.toLowerCase() === 'ja-jp';
}

function sortLocalFirst(list: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return [...list].sort((a, b) => {
    const jpDiff = Number(isJaJpVoice(b)) - Number(isJaJpVoice(a));
    if (jpDiff !== 0) return jpDiff;
    return Number(b.localService) - Number(a.localService);
  });
}

function pickBestJapaneseVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const ja = sortLocalFirst(voices.filter(isJaVoice));
  return ja[0] || null;
}

function refreshJapaneseVoice(): SpeechSynthesisVoice | null {
  try {
    if (typeof window === 'undefined' || !window.speechSynthesis) return null;
    const voices = window.speechSynthesis.getVoices();
    const found = pickBestJapaneseVoice(voices);
    if (found) cachedJaVoice = found;
    return found || cachedJaVoice;
  } catch {
    return cachedJaVoice;
  }
}

export function getJapaneseVoices(): SpeechSynthesisVoice[] {
  try {
    if (typeof window === 'undefined' || !window.speechSynthesis) return [];
    return sortLocalFirst(window.speechSynthesis.getVoices().filter(isJaVoice));
  } catch {
    return [];
  }
}

export function getJapaneseVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  if (!voiceListenerBound) {
    voiceListenerBound = true;
    try {
      refreshJapaneseVoice();
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        refreshJapaneseVoice();
      });
    } catch {
      // ignore environments without event listener support
    }
  }
  return refreshJapaneseVoice();
}

/**
 * Picks the best Japanese voice + pitch for a speaker role.
 * Prefers a genuine male voice (e.g. Ichiro, Keita, Otoya, Hattori, x-jad) for 'M'
 * and a genuine female voice (e.g. Ayumi, Haruka, Nanami, Kyoko) for 'F'/'W'.
 * Falls back to a second distinct Japanese voice or stronger pitch separation when
 * only one Japanese voice is installed on the device.
 */
export function getJapaneseVoicePlan(speaker: JapaneseSpeakerRole): JapaneseVoicePlan {
  getJapaneseVoice(); // ensure listener is bound & cache warmed
  const voices = getJapaneseVoices();

  const maleVoices = voices.filter((v) => MALE_VOICE_RE.test(v.name) || MALE_VOICE_RE.test(v.voiceURI));
  const femaleVoices = voices.filter(
    (v) => (FEMALE_VOICE_RE.test(v.name) || FEMALE_VOICE_RE.test(v.voiceURI)) && !maleVoices.includes(v)
  );
  const chosenFemale = femaleVoices[0] || voices.find((v) => !maleVoices.includes(v)) || voices[0] || null;
  const confirmedMale = maleVoices[0] || null;
  const unnamedSecond =
    voices.find(
      (v) =>
        v !== chosenFemale &&
        v.localService &&
        !FEMALE_VOICE_RE.test(v.name) &&
        !FEMALE_VOICE_RE.test(v.voiceURI)
    ) || null;

  if (speaker === 'M') {
    if (confirmedMale && confirmedMale !== chosenFemale) {
      return { voice: confirmedMale, pitch: 1.0, isDistinctMale: true };
    }
    if (unnamedSecond) {
      return { voice: unnamedSecond, pitch: 0.68, isDistinctMale: true };
    }
    // Single-voice fallback: prefer a local voice if available (local OS voices actually honor pitch)
    const fallback = voices.find((v) => v.localService) || chosenFemale || cachedJaVoice;
    return { voice: fallback, pitch: 0.65, isDistinctMale: false };
  }

  if (speaker === 'N') {
    return { voice: chosenFemale || cachedJaVoice, pitch: 1.0, isDistinctMale: false };
  }

  // Female speaker ('F' | 'W')
  const hasConfirmedMale = Boolean(confirmedMale && confirmedMale !== chosenFemale);
  return {
    voice: chosenFemale || cachedJaVoice,
    pitch: hasConfirmedMale ? 1.02 : 1.15,
    isDistinctMale: false,
  };
}

// Warm up voices immediately on client load so first click never returns an empty voice list
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  getJapaneseVoice();
}

export function speakJapanese(text: string, rate = 0.92, pitch = 1.0): void {
  try {
    if (typeof window === 'undefined' || !window.speechSynthesis || !text) return;
    const spoken = normalizeJapaneseForTts(text);
    if (!spoken) return;

    const synth = window.speechSynthesis;
    if (pendingSpeakTimer !== null) {
      window.clearTimeout(pendingSpeakTimer);
      pendingSpeakTimer = null;
    }

    const doSpeak = () => {
      try {
        if (synth.paused) synth.resume();
        const utt = new SpeechSynthesisUtterance(spoken);
        activeSingleUtterance = utt;
        const jaVoice = getJapaneseVoice();
        if (jaVoice) utt.voice = jaVoice;
        utt.lang = 'ja-JP';
        utt.rate = rate;
        utt.pitch = pitch;
        utt.onend = () => {
          if (activeSingleUtterance === utt) activeSingleUtterance = null;
        };
        utt.onerror = () => {
          if (activeSingleUtterance === utt) activeSingleUtterance = null;
        };
        synth.speak(utt);
      } catch {
        activeSingleUtterance = null;
      }
    };

    if (synth.speaking || synth.pending) {
      synth.cancel();
      pendingSpeakTimer = window.setTimeout(() => {
        pendingSpeakTimer = null;
        doSpeak();
      }, 60);
    } else {
      doSpeak();
    }
  } catch {
    // SpeechSynthesis unavailable
  }
}

export const soundEffects = {
  ctx: null as AudioContext | null,
  muted: false,
  play(type: 'hit' | 'miss' | 'click') {
    if (this.muted || typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) this.ctx = new AudioCtx();
      const ctx = this.ctx;
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      const now = ctx.currentTime;
      if (type === 'hit') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(540, now);
        osc.frequency.exponentialRampToValueAtTime(980, now + 0.12);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.19);
      } else if (type === 'miss') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.exponentialRampToValueAtTime(105, now + 0.22);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.25);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
        osc.start(now);
        osc.stop(now + 0.09);
      }
    } catch {
      // Ignore audio errors
    }
  },
};
