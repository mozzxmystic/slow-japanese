import type { ListeningQuestion } from '../data/jlptListeningBank';

export interface AudioSegment {
  kind: 'intro' | 'main' | 'question' | 'choice';
  label: string;
  pauseBeforeMs: number;
  lines: { speaker: 'W' | 'F' | 'M' | 'N'; text: string }[];
}

export interface TtsRequestSpec {
  endpoint: '/api/tts/line' | '/api/tts/dialogue';
  body: Record<string, unknown>;
}

export function getEffectiveIntroAndClosing(q: ListeningQuestion): {
  introJa: string;
  closingJa: string;
} {
  const isDialogueLike =
    q.kind === 'dialogue' &&
    q.section !== 'sokuji_outou' &&
    q.section !== 'hatsuwa_hyougen';
  const hasNarratorStart = q.audioLines[0]?.speaker === 'N';
  const hasMale = q.audioLines.some((l) => l.speaker === 'M');
  const hasFemale = q.audioLines.some((l) => l.speaker !== 'M' && l.speaker !== 'N');
  const rawClosing =
    q.questionJa?.trim() ||
    (isDialogueLike && q.section !== 'gaiyou_rikai' ? q.prompt.trim() : '');

  let introJa = q.introJa?.trim() || '';
  if (!introJa && isDialogueLike && !hasNarratorStart && q.audioLines.length > 0) {
    const whoPrefix =
      hasMale && hasFemale
        ? '男の人と女の人が話しています。'
        : hasMale
        ? '男の人が話しています。'
        : '女の人が話しています。';
    introJa =
      q.section === 'gaiyou_rikai' || !rawClosing
        ? whoPrefix
        : `${whoPrefix}${rawClosing}`;
  }

  let closingJa = '';
  if (q.section === 'sokuji_outou') {
    closingJa = '';
  } else if (q.section === 'hatsuwa_hyougen') {
    const firstJa = q.audioLines[0]?.ja || '';
    const alreadyAsks = /何と言いますか[。？?]?$/.test(firstJa.trim());
    closingJa = alreadyAsks ? '' : q.questionJa?.trim() || q.prompt.trim();
  } else {
    closingJa = rawClosing;
  }

  return { introJa, closingJa };
}

export function buildListeningSegments(
  q: ListeningQuestion,
  readPrintedChoices: boolean
): AudioSegment[] {
  const segments: AudioSegment[] = [];
  const { introJa, closingJa } = getEffectiveIntroAndClosing(q);

  if (introJa) {
    segments.push({
      kind: 'intro',
      label: 'Playing intro & question...',
      pauseBeforeMs: 0,
      lines: [{ speaker: 'N', text: introJa }],
    });
  }

  const mainLines = q.audioLines.map((l) => ({ speaker: l.speaker, text: l.ja }));
  const hasMale = mainLines.some((l) => l.speaker === 'M');
  const hasFemale = mainLines.some((l) => l.speaker !== 'M' && l.speaker !== 'N');
  const mainLabel =
    hasMale && hasFemale
      ? 'Playing dialogue (Male & Female)...'
      : hasMale
      ? 'Playing (Male)...'
      : mainLines.every((l) => l.speaker === 'N')
      ? 'Playing situation...'
      : 'Playing (Female)...';

  if (mainLines.length > 0) {
    segments.push({
      kind: 'main',
      label: mainLabel,
      pauseBeforeMs: segments.length > 0 ? 1000 : 0,
      lines: mainLines,
    });
  }

  if (closingJa) {
    segments.push({
      kind: 'question',
      label: introJa && q.section !== 'gaiyou_rikai' ? 'Repeating question...' : 'Playing question...',
      pauseBeforeMs: 2000,
      lines: [{ speaker: 'N', text: closingJa }],
    });
  }

  const spokenChoices =
    q.audioChoices && q.audioChoices.length > 0
      ? q.audioChoices
      : readPrintedChoices && q.textOptions && q.textOptions.length > 0
      ? q.textOptions
      : [];

  spokenChoices.forEach((choiceText, ci) => {
    segments.push({
      kind: 'choice',
      label: `Playing option ${ci + 1} / ${spokenChoices.length}...`,
      pauseBeforeMs: ci === 0 ? (closingJa ? 900 : 1200) : 750,
      lines: [{ speaker: 'N', text: `${ci + 1}番。${choiceText}` }],
    });
  });

  return segments;
}

export function segmentToTtsRequest(seg: AudioSegment): TtsRequestSpec {
  const isSingle = seg.lines.length === 1;
  return isSingle
    ? {
        endpoint: '/api/tts/line',
        body: { speaker: seg.lines[0].speaker, text: seg.lines[0].text },
      }
    : {
        endpoint: '/api/tts/dialogue',
        body: { lines: seg.lines },
      };
}
