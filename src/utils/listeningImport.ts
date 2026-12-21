import type { JlptLevel } from '../types/lms';
import type { PictureId } from '../components/ListeningPictureArt';
import type {
  ChoukaiSectionType,
  CustomSvgOption,
  DialogueLine,
  ListeningQuestion,
} from '../data/jlptListeningBank';

export interface ChoukaiSectionMeta {
  mondai: 1 | 2 | 3 | 4 | 5;
  section: ChoukaiSectionType;
  label: string;
  labelJa: string;
  visualHint: string;
}

/**
 * Official JLPT N5–N1 Choukai (聴解) section order matching the real exam booklet.
 */
export const CHOUKAI_BLUEPRINT: Record<JlptLevel, ChoukaiSectionMeta[]> = {
  N5: [
    { mondai: 1, section: 'kadai_rikai', label: 'Mondai 1 · Task', labelJa: '課題理解', visualHint: '4 gambar atau teks singkat' },
    { mondai: 2, section: 'pointo_rikai', label: 'Mondai 2 · Key Point', labelJa: 'ポイント理解', visualHint: 'Opsi teks dibaca dulu' },
    { mondai: 3, section: 'hatsuwa_hyougen', label: 'Mondai 3 · Expression', labelJa: '発話表現', visualHint: '1 gambar + 3 opsi audio' },
    { mondai: 4, section: 'sokuji_outou', label: 'Mondai 4 · Quick Reply', labelJa: '即時応答', visualHint: 'Kosong · 3 opsi audio' },
  ],
  N4: [
    { mondai: 1, section: 'kadai_rikai', label: 'Mondai 1 · Task', labelJa: '課題理解', visualHint: '4 gambar atau teks singkat' },
    { mondai: 2, section: 'pointo_rikai', label: 'Mondai 2 · Key Point', labelJa: 'ポイント理解', visualHint: 'Opsi teks frasa pendek' },
    { mondai: 3, section: 'hatsuwa_hyougen', label: 'Mondai 3 · Expression', labelJa: '発話表現', visualHint: '1 gambar + 3 opsi audio' },
    { mondai: 4, section: 'sokuji_outou', label: 'Mondai 4 · Quick Reply', labelJa: '即時応答', visualHint: 'Kosong · 3 opsi audio' },
  ],
  N3: [
    { mondai: 1, section: 'kadai_rikai', label: 'Mondai 1 · Task', labelJa: '課題理解', visualHint: 'Gambar, urutan, atau teks' },
    { mondai: 2, section: 'pointo_rikai', label: 'Mondai 2 · Key Point', labelJa: 'ポイント理解', visualHint: 'Opsi teks kalimat pendek' },
    { mondai: 3, section: 'gaiyou_rikai', label: 'Mondai 3 · Gist', labelJa: '概要理解', visualHint: 'Kosong · kesimpulan di audio' },
    { mondai: 4, section: 'hatsuwa_hyougen', label: 'Mondai 4 · Expression', labelJa: '発話表現', visualHint: '1 gambar + 3 opsi audio' },
    { mondai: 5, section: 'sokuji_outou', label: 'Mondai 5 · Quick Reply', labelJa: '即時応答', visualHint: 'Kosong · 3 opsi audio' },
  ],
  N2: [
    { mondai: 1, section: 'kadai_rikai', label: 'Mondai 1 · Task', labelJa: '課題理解', visualHint: 'Teks langkah / keputusan' },
    { mondai: 2, section: 'pointo_rikai', label: 'Mondai 2 · Key Point', labelJa: 'ポイント理解', visualHint: 'Opsi kalimat agak panjang' },
    { mondai: 3, section: 'gaiyou_rikai', label: 'Mondai 3 · Gist', labelJa: '概要理解', visualHint: 'Kosong · inti di audio' },
    { mondai: 4, section: 'sokuji_outou', label: 'Mondai 4 · Quick Reply', labelJa: '即時応答', visualHint: 'Kosong · 3 opsi audio' },
    { mondai: 5, section: 'tougou_rikai', label: 'Mondai 5 · Integrated', labelJa: '統合理解', visualHint: 'Dialog panjang · campuran' },
  ],
  N1: [
    { mondai: 1, section: 'kadai_rikai', label: 'Mondai 1 · Task', labelJa: '課題理解', visualHint: 'Teks / skema kerja' },
    { mondai: 2, section: 'pointo_rikai', label: 'Mondai 2 · Key Point', labelJa: 'ポイント理解', visualHint: 'Opsi padat & abstrak' },
    { mondai: 3, section: 'gaiyou_rikai', label: 'Mondai 3 · Gist', labelJa: '概要理解', visualHint: 'Kosong · simpulan di audio' },
    { mondai: 4, section: 'sokuji_outou', label: 'Mondai 4 · Quick Reply', labelJa: '即時応答', visualHint: 'Kosong · keigo/idiom' },
    { mondai: 5, section: 'tougou_rikai', label: 'Mondai 5 · Integrated', labelJa: '統合理解', visualHint: 'Diskusi cepat · campuran' },
  ],
};

export const SECTION_LABELS: Record<ChoukaiSectionType, { short: string; ja: string }> = {
  kadai_rikai: { short: 'Task (Kadai)', ja: '課題理解' },
  pointo_rikai: { short: 'Key Point', ja: 'ポイント理解' },
  gaiyou_rikai: { short: 'Gist (Overview)', ja: '概要理解' },
  hatsuwa_hyougen: { short: 'Expression', ja: '発話表現' },
  sokuji_outou: { short: 'Quick Reply', ja: '即時応答' },
  tougou_rikai: { short: 'Integrated', ja: '統合理解' },
};

export const SECTION_SLUGS: Record<ChoukaiSectionType, string> = {
  kadai_rikai: 'kadai',
  pointo_rikai: 'pointo',
  gaiyou_rikai: 'gaiyou',
  hatsuwa_hyougen: 'hatsuwa',
  sokuji_outou: 'sokuji',
  tougou_rikai: 'tougou',
};

/**
 * Generates a neat, standardized filename from the contents of a listening bank,
 * regardless of the original uploaded filename (e.g. "ambatukam.json" -> "jlpt-n4-m1-kadai-02q.json").
 */
export function formatListeningFileName(
  questions: Pick<ListeningQuestion, 'level' | 'mondai' | 'section'>[]
): string {
  if (questions.length === 0) return 'jlpt-choukai-00q.json';
  const levels = Array.from(new Set(questions.map((q) => q.level)));
  const sections = Array.from(
    new Set(questions.map((q) => q.section).filter((s): s is ChoukaiSectionType => Boolean(s)))
  );
  const mondais = Array.from(
    new Set(questions.map((q) => q.mondai).filter((m): m is 1 | 2 | 3 | 4 | 5 => Boolean(m)))
  );

  const lvlPart = levels.length === 1 ? levels[0].toLowerCase() : 'mixed';
  const secPart =
    sections.length === 1
      ? `${mondais.length === 1 ? `m${mondais[0]}-` : ''}${SECTION_SLUGS[sections[0]]}`
      : 'choukai';
  const countPart = `${String(questions.length).padStart(2, '0')}q`;
  return `jlpt-${lvlPart}-${secPart}-${countPart}.json`;
}

const CANONICAL_ID_RE = /^n[1-5]\.[a-z0-9_]+\.[a-z0-9_-]+$/i;

function formatCanonicalId(
  rawId: string | undefined,
  level: JlptLevel,
  section: ChoukaiSectionType | undefined,
  usedIds: Set<string>
): { id: string; wasAutoFormatted: boolean } {
  const trimmed = String(rawId || '').trim();
  if (trimmed && CANONICAL_ID_RE.test(trimmed)) {
    const clean = trimmed.toLowerCase();
    usedIds.add(clean);
    return { id: clean, wasAutoFormatted: clean !== trimmed };
  }

  const slug = section ? SECTION_SLUGS[section] : 'listening';
  const prefix = `${level.toLowerCase()}.${slug}.`;
  let seq = 1;
  while (usedIds.has(`${prefix}q${String(seq).padStart(3, '0')}`)) {
    seq += 1;
  }
  const generated = `${prefix}q${String(seq).padStart(3, '0')}`;
  usedIds.add(generated);
  return { id: generated, wasAutoFormatted: true };
}

const VALID_LEVELS: JlptLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];
const VALID_SECTIONS: ChoukaiSectionType[] = [
  'kadai_rikai',
  'pointo_rikai',
  'gaiyou_rikai',
  'hatsuwa_hyougen',
  'sokuji_outou',
  'tougou_rikai',
];
const VALID_PICTURE_IDS = new Set<string>([
  'drink', 'food', 'clothes', 'train', 'car', 'bus', 'bicycle',
  'book', 'phone', 'clock', 'umbrella', 'sun', 'house', 'school',
  'hospital', 'bag', 'shoes', 'money', 'ticket', 'key', 'cup', 'plate', 'knife',
]);

export const CUSTOM_LISTENING_STORAGE_KEY = 'kiiro_custom_listening_v1';

/**
 * Safely sanitizes an inline SVG string and returns an <img>-ready data URL.
 * Browsers disable scripts/event handlers inside SVGs loaded via <img>, and we also strip
 * dangerous elements/attributes up front for defense in depth.
 */
export function sanitizeSvgDataUrl(rawSvg: string): string | null {
  const trimmed = String(rawSvg || '').trim();
  if (!trimmed || !/<svg[\s>]/i.test(trimmed)) return null;

  let cleaned = trimmed
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<(iframe|object|embed|link|meta)[\s\S]*?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|xlink:href)\s*=\s*["']\s*javascript:[^"']*["']/gi, '');

  if (!/xmlns\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleaned)}`;
}

function stripMarkdownFences(raw: string): string {
  const s = raw.trim();
  const fence = s.match(/^```(?:json|js|javascript|ts|typescript)?\s*([\s\S]*?)\s*```$/i);
  return fence ? fence[1].trim() : s;
}

function normalizeSpeaker(raw: unknown): 'W' | 'F' | 'M' | 'N' {
  const s = String(raw || 'F').toUpperCase().trim();
  if (s === 'M' || s === 'MALE' || s === '男' || s === 'BOY' || s === 'MAN') return 'M';
  if (s === 'N' || s === 'NARRATOR' || s === 'Q' || s === 'QUESTION' || s === '問') return 'N';
  if (s === 'W' || s === 'WOMAN') return 'W';
  return 'F';
}

function normalizeLevel(raw: unknown): JlptLevel {
  const s = String(raw || 'N4').toUpperCase().trim();
  return VALID_LEVELS.includes(s as JlptLevel) ? (s as JlptLevel) : 'N4';
}

function normalizeSection(raw: unknown): ChoukaiSectionType | undefined {
  const s = String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
  if (VALID_SECTIONS.includes(s as ChoukaiSectionType)) return s as ChoukaiSectionType;
  if (s.includes('kadai') || s.includes('task') || s.includes('課題')) return 'kadai_rikai';
  if (s.includes('pointo') || s.includes('point') || s.includes('ポイント')) return 'pointo_rikai';
  if (s.includes('gaiyou') || s.includes('gist') || s.includes('overview') || s.includes('summary') || s.includes('概要')) return 'gaiyou_rikai';
  if (s.includes('hatsuwa') || s.includes('expr') || s.includes('utter') || s.includes('発話')) return 'hatsuwa_hyougen';
  if (s.includes('sokuji') || s.includes('quick') || s.includes('immediate') || s.includes('reply') || s.includes('response') || s.includes('即時')) return 'sokuji_outou';
  if (s.includes('tougou') || s.includes('integ') || s.includes('統合')) return 'tougou_rikai';
  return undefined;
}

function parseScriptString(script: string): DialogueLine[] {
  return script
    .split(/\r?\n+/)
    .map((rawLine) => rawLine.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(M|F|W|N|Male|Female|Man|Woman|Narrator|男|女|問|A|B)\s*[:：]\s*(.+)$/i);
      if (m) {
        const sp = m[1].toUpperCase();
        const role: 'W' | 'F' | 'M' | 'N' =
          sp === 'M' || sp === 'MALE' || sp === 'MAN' || sp === '男' || sp === 'A'
            ? 'M'
            : sp === 'N' || sp === 'NARRATOR' || sp === '問'
            ? 'N'
            : 'F';
        return { speaker: role, ja: m[2].trim(), en: '' };
      }
      return { speaker: 'F' as const, ja: line, en: '' };
    });
}

function inferMondai(level: JlptLevel, section?: ChoukaiSectionType, rawMondai?: unknown): (1 | 2 | 3 | 4 | 5) | undefined {
  const num = Number(rawMondai);
  if (num >= 1 && num <= 5) return num as 1 | 2 | 3 | 4 | 5;
  if (!section) return undefined;
  const hit = CHOUKAI_BLUEPRINT[level].find((m) => m.section === section);
  return hit?.mondai;
}

export interface ListeningImportOptions {
  existingIds?: Iterable<string>;
  originalFileName?: string;
}

export interface ListeningImportResult {
  questions: ListeningQuestion[];
  errors: string[];
  formattedFileName: string;
  originalFileName?: string;
  renamedIdsCount: number;
}

export function parseListeningImport(
  rawText: string,
  options: ListeningImportOptions = {}
): ListeningImportResult {
  const originalFileName = options.originalFileName?.trim() || undefined;
  const cleaned = stripMarkdownFences(rawText);
  if (!cleaned) {
    return {
      questions: [],
      errors: ['Paste a JSON object or array first.'],
      formattedFileName: '',
      originalFileName,
      renamedIdsCount: 0,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    return {
      questions: [],
      errors: [`Invalid JSON syntax: ${err instanceof Error ? err.message : 'Check commas and quotes.'}`],
      formattedFileName: '',
      originalFileName,
      renamedIdsCount: 0,
    };
  }

  let rawItems: unknown[] = [];
  if (Array.isArray(parsed)) {
    rawItems = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.questions)) rawItems = obj.questions;
    else if (Array.isArray(obj.items)) rawItems = obj.items;
    else rawItems = [obj];
  } else {
    return {
      questions: [],
      errors: ['Expected a JSON object or array of question objects.'],
      formattedFileName: '',
      originalFileName,
      renamedIdsCount: 0,
    };
  }

  const questions: ListeningQuestion[] = [];
  const errors: string[] = [];
  const usedIds = new Set<string>(
    Array.from(options.existingIds || []).map((x) => String(x).toLowerCase())
  );
  let renamedIdsCount = 0;

  rawItems.forEach((raw, idx) => {
    const label = `Item #${idx + 1}`;
    if (!raw || typeof raw !== 'object') {
      errors.push(`${label}: not a valid object.`);
      return;
    }
    const o = raw as Record<string, unknown>;
    const level = normalizeLevel(o.level);
    const section = normalizeSection(o.section || o.type || o.category);
    const mondai = inferMondai(level, section, o.mondai);
    const { id, wasAutoFormatted } = formatCanonicalId(
      typeof o.id === 'string' ? o.id : undefined,
      level,
      section,
      usedIds
    );
    if (wasAutoFormatted) renamedIdsCount += 1;

    // Dialogue lines (supports native audioLines, Gemini lines, JLPTSuccess script_ja, japanese-daily-dialogue utterances, or transcript)
    const lineSource = Array.isArray(o.audioLines)
      ? o.audioLines
      : Array.isArray(o.lines)
      ? o.lines
      : Array.isArray(o.script_ja)
      ? o.script_ja
      : Array.isArray(o.utterances)
      ? o.utterances
      : Array.isArray(o.dialogue)
      ? o.dialogue
      : typeof o.script_ja === 'string'
      ? parseScriptString(o.script_ja)
      : typeof o.transcript === 'string'
      ? parseScriptString(o.transcript)
      : typeof o.prompt_ja === 'string'
      ? [{ speaker: o.speaker || 'F', ja: o.prompt_ja, en: o.prompt_en || '' }]
      : [];

    const audioLines: DialogueLine[] = lineSource
      .map((l) => {
        if (typeof l === 'string' && l.trim()) {
          return parseScriptString(l)[0] || null;
        }
        if (!l || typeof l !== 'object') return null;
        const lr = l as Record<string, unknown>;
        const ja = String(lr.ja || lr.ja_sentence || lr.text || lr.utterance || lr.jp || '').trim();
        if (!ja) return null;
        return {
          speaker: normalizeSpeaker(lr.speaker || lr.role),
          ja,
          en: String(lr.en || lr.en_sentence || lr.translation || lr.id || '').trim(),
        };
      })
      .filter((x): x is DialogueLine => Boolean(x));

    if (audioLines.length === 0) {
      errors.push(`${label} (${id}): missing dialogue lines ("lines" or "audioLines").`);
      return;
    }

    const introJa = String(o.introJa || o.intro_ja || o.opening_ja || o.openingJa || '').trim() || undefined;
    const questionJa = String(o.questionJa || o.question_ja || '').trim() || undefined;
    const prompt = String(
      o.prompt ||
        questionJa ||
        (section === 'hatsuwa_hyougen'
          ? '矢印の人は何と言いますか。'
          : section === 'sokuji_outou'
          ? '音声を聞いて、一番いい返事を選んでください。'
          : '音声を聞いて、正しい答えを選んでください。')
    ).trim();

    const explanation = String(o.explanation || o.explanation_id || o.explanation_en || '').trim();
    const situationSvg = typeof (o.situationSvg || o.situation_svg) === 'string'
      ? String(o.situationSvg || o.situation_svg).trim()
      : undefined;

    // Audio-only options (for hatsuwa_hyougen, sokuji_outou, gaiyou_rikai, or tougou_rikai)
    const rawAudioOpts = Array.isArray(o.audioChoices)
      ? o.audioChoices
      : Array.isArray(o.audio_options)
      ? o.audio_options
      : undefined;
    const audioChoices = rawAudioOpts
      ?.map((x) => {
        if (typeof x === 'string') return x.trim();
        if (x && typeof x === 'object') {
          const xr = x as Record<string, unknown>;
          return String(xr.ja || xr.text || xr.label || '').trim();
        }
        return '';
      })
      .filter(Boolean);

    // Options: supports custom SVG objects, built-in PictureId strings, or plain text choices
    let pictureOptions: PictureId[] | undefined;
    let customSvgOptions: CustomSvgOption[] | undefined;
    let textOptions: string[] | undefined;
    let answerIndex = typeof o.answerIndex === 'number' ? o.answerIndex : -1;
    const answerId = typeof o.answer_id === 'string' ? o.answer_id.trim() : undefined;

    if (Array.isArray(o.customSvgOptions) && o.customSvgOptions.length > 0) {
      customSvgOptions = o.customSvgOptions
        .map((x, oi): CustomSvgOption | null => {
          if (!x || typeof x !== 'object') return null;
          const xr = x as Record<string, unknown>;
          const svg = String(xr.svg || '').trim();
          if (!svg) return null;
          const opt: CustomSvgOption = { id: String(xr.id || `opt-${oi}`), svg };
          if (xr.label) opt.label = String(xr.label);
          return opt;
        })
        .filter((x): x is CustomSvgOption => x !== null);
    }

    if (Array.isArray(o.pictureOptions) && o.pictureOptions.length > 0) {
      const ids = o.pictureOptions.map((x) => String(x).trim()).filter((x) => VALID_PICTURE_IDS.has(x));
      if (ids.length > 0) pictureOptions = ids as PictureId[];
    }

    if (Array.isArray(o.textOptions) && o.textOptions.length > 0) {
      textOptions = o.textOptions.map((x) => String(x).trim()).filter(Boolean);
    }

    // Support `choices` alias (Open-JLPT / generic quiz formats)
    const rawOptionsList = Array.isArray(o.options)
      ? o.options
      : Array.isArray(o.choices)
      ? o.choices
      : undefined;

    if (rawOptionsList && rawOptionsList.length > 0) {
      const firstObj = rawOptionsList.find((x) => x && typeof x === 'object') as Record<string, unknown> | undefined;
      if (firstObj && typeof firstObj.svg === 'string') {
        const svgs: CustomSvgOption[] = [];
        rawOptionsList.forEach((opt, oi) => {
          if (!opt || typeof opt !== 'object') return;
          const or = opt as Record<string, unknown>;
          const optId = String(or.id || `opt-${oi}`);
          if (answerId && optId === answerId) answerIndex = svgs.length;
          svgs.push({
            id: optId,
            label: or.label ? String(or.label) : undefined,
            svg: String(or.svg || '').trim(),
          });
        });
        if (svgs.length > 0) customSvgOptions = svgs;
      } else {
        const texts: string[] = [];
        rawOptionsList.forEach((opt, oi) => {
          if (typeof opt === 'string') {
            texts.push(opt.trim());
          } else if (opt && typeof opt === 'object') {
            const or = opt as Record<string, unknown>;
            const optId = String(or.id || `opt-${oi}`);
            if (answerId && optId === answerId) answerIndex = texts.length;
            texts.push(String(or.ja || or.text || or.label || '').trim());
          }
        });
        if (texts.length > 0 && !audioChoices?.length) {
          textOptions = texts;
        }
      }
    }

    // Handle alternate answer keys (`answer`, `answer_index`, `correct_answer`, `correctIndex`)
    if (answerIndex < 0 && typeof o.correctIndex === 'number') {
      answerIndex = o.correctIndex;
    }
    if (answerIndex < 0 && typeof o.correct_index === 'number') {
      answerIndex = o.correct_index;
    }
    if (answerIndex < 0 && typeof o.correct_answer === 'number') {
      answerIndex = o.correct_answer >= 1 && o.correct_answer <= (textOptions?.length || audioChoices?.length || customSvgOptions?.length || 4)
        ? o.correct_answer - 1
        : o.correct_answer;
    }
    if (answerIndex < 0 && typeof o.answer === 'number') {
      answerIndex = o.answer >= 1 ? o.answer - 1 : o.answer;
    }
    if (answerIndex < 0 && typeof o.answer_index === 'number') {
      answerIndex = o.answer_index;
    }

    const totalOptions =
      customSvgOptions?.length ||
      pictureOptions?.length ||
      textOptions?.length ||
      audioChoices?.length ||
      0;

    if (totalOptions < 2) {
      errors.push(`${label} (${id}): needs at least 2 options ("options", "textOptions", "pictureOptions", or "audio_options").`);
      return;
    }
    if (answerIndex < 0 || answerIndex >= totalOptions) {
      errors.push(`${label} (${id}): invalid answer index (got ${answerIndex}, expected 0..${totalOptions - 1} or matching "answer_id").`);
      return;
    }

    const isPic = Boolean(customSvgOptions?.length || pictureOptions?.length || situationSvg);

    questions.push({
      id,
      level,
      kind: isPic && section !== 'hatsuwa_hyougen' ? 'picture' : 'dialogue',
      mondai,
      section,
      prompt,
      introJa,
      questionJa,
      audioLines,
      answerIndex,
      pictureOptions,
      customSvgOptions,
      situationSvg,
      textOptions,
      audioChoices: audioChoices?.length ? audioChoices : undefined,
      singlePlayOnly: Boolean(o.singlePlayOnly ?? o.single_play_only ?? false),
      isCustom: true,
      originalFile: originalFileName,
      explanation,
    });
  });

  const formattedFileName = formatListeningFileName(questions);
  const stamped = questions.map((q) => ({
    ...q,
    sourceFile: formattedFileName,
  }));

  return {
    questions: stamped,
    errors,
    formattedFileName,
    originalFileName,
    renamedIdsCount,
  };
}

export function loadCustomListeningQuestions(): ListeningQuestion[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_LISTENING_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ListeningQuestion[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomListeningQuestions(list: ListeningQuestion[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_LISTENING_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // storage full or unavailable
  }
}

export const SAMPLE_LISTENING_JSON = `[
  {
    "id": "n4.kadai.party_001",
    "level": "N4",
    "mondai": 1,
    "section": "kadai_rikai",
    "lines": [
      { "speaker": "F", "ja": "今夜のパーティー、飲み物はもう買ったよ。", "en": "I already bought the drinks for tonight's party." },
      { "speaker": "M", "ja": "ありがとう。じゃあ、ぼくは何を持っていけばいい？紙コップは足りてる？", "en": "Thanks. What should I bring? Are there enough paper cups?" },
      { "speaker": "F", "ja": "うん、コップもお皿もあるよ。あ、ケーキを切るナイフを忘れちゃって。それをお願いできる？", "en": "Yeah, we have cups and plates. Oh, I forgot a cake knife. Can you bring that?" },
      { "speaker": "M", "ja": "わかった、すぐ持っていくね。", "en": "Got it, I'll bring it right away." }
    ],
    "question_ja": "男の人はパーティーに何を持っていきますか。",
    "answer_id": "knife",
    "explanation_id": "Minuman, gelas kertas, dan piring sudah ada; pria diminta membawa pisau pemotong kue.",
    "options": [
      { "id": "drink", "label": "Minuman", "svg": "<svg viewBox='0 0 64 64' width='56' height='56'><rect x='24' y='16' width='16' height='40' rx='4' fill='#38bdf8'/><rect x='27' y='8' width='10' height='8' rx='2' fill='#0284c7'/></svg>" },
      { "id": "cup", "label": "Gelas kertas", "svg": "<svg viewBox='0 0 64 64' width='56' height='56'><polygon points='18,16 46,16 41,54 23,54' fill='#fde68a' stroke='#d97706' stroke-width='3'/></svg>" },
      { "id": "plate", "label": "Piring", "svg": "<svg viewBox='0 0 64 64' width='56' height='56'><circle cx='32' cy='32' r='22' fill='#e2e8f0' stroke='#64748b' stroke-width='3'/><circle cx='32' cy='32' r='13' fill='#f8fafc'/></svg>" },
      { "id": "knife", "label": "Pisau", "svg": "<svg viewBox='0 0 64 64' width='56' height='56'><path d='M14 50 L36 28 L46 12 L52 18 L40 34 L18 54 Z' fill='#cbd5e1' stroke='#334155' stroke-width='2.5'/></svg>" }
    ]
  },
  {
    "id": "n4.sokuji.umbrella_001",
    "level": "N4",
    "mondai": 4,
    "section": "sokuji_outou",
    "lines": [
      { "speaker": "F", "ja": "あ、雨ですよ。かさ、ありますか。", "en": "Oh, it's raining. Do you have an umbrella?" }
    ],
    "audio_options": [
      "はい、かばんに入っています。",
      "いいえ、あしたは晴れです。",
      "ええ、きのう買いましたよ、ケーキ。"
    ],
    "answerIndex": 0,
    "explanation_id": "Respons paling alami saat ditanya punya payung atau tidak adalah 'Ya, ada di dalam tas.'"
  }
]`;
