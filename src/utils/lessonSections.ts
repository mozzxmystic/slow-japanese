import type {
  CourseItem,
  LessonItem,
  LessonMediaItem,
  OpenJlptGrammarItem,
  OpenJlptVocabItem,
} from '../types/lms';

export type ParsedLessonSection =
  | {
      id: string;
      sectionKey: string;
      label: string;
      sublabel?: string;
      kind: 'grammar';
      item: OpenJlptGrammarItem;
    }
  | {
      id: string;
      sectionKey: string;
      label: string;
      sublabel?: string;
      kind: 'vocab';
      item: OpenJlptVocabItem;
    }
  | {
      id: string;
      sectionKey: string;
      label: string;
      sublabel?: string;
      kind: 'text';
      text: string;
    };

export function parseVocabBlocks(text: string, level: CourseItem['level']): OpenJlptVocabItem[] {
  const trimmed = (text || '').trim();
  if (!trimmed.startsWith('•')) return [];
  const rawBlocks = trimmed.split(/\n{2,}(?=•\s*)/);
  const parsed: OpenJlptVocabItem[] = [];

  rawBlocks.forEach((block, idx) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return;
    const m = lines[0].match(/^•\s*(.+?)\s+\[([^/\]]+?)\s*\/\s*([^\]]+?)\]\s+—\s+(.+)$/);
    if (!m) return;
    const examples: { ja: string; furigana?: string; en: string }[] = [];
    if (lines[1]) {
      const exMatch = lines[1].match(/^(.+?)\s*\(([^()]+)\)\s*$/);
      if (exMatch) {
        examples.push({
          ja: exMatch[1].replace(/\{([^|{}]+)\|[^|{}]+\}/g, '$1'),
          furigana: exMatch[1],
          en: exMatch[2],
        });
      }
    }
    parsed.push({
      id: `parsed-vocab-${idx}`,
      word: m[1].trim(),
      reading: m[2].trim(),
      romaji: m[3].trim(),
      level,
      pos: [],
      meanings: m[4]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      examples,
    });
  });

  return parsed;
}

export function parseGrammarBlocks(text: string, level: CourseItem['level']): OpenJlptGrammarItem[] {
  const trimmed = (text || '').trim();
  if (!trimmed.startsWith('•')) return [];
  const rawBlocks = trimmed.split(/\n{2,}(?=•\s*)/);
  const parsed: OpenJlptGrammarItem[] = [];

  rawBlocks.forEach((block, idx) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length || !lines[0].startsWith('•')) return;
    // Skip vocab-core style lines like "• word [reading / romaji] — meaning"
    if (/^•\s*[^—\n]+\[[^\]]+\]\s*—/.test(lines[0])) return;

    const header = lines[0].replace(/^•\s*/, '');
    const dashParts = header.split(/\s+—\s+/);
    const patternPart = dashParts[0] || header;
    const meaning = dashParts.slice(1).join(' — ');
    if (!meaning) return;

    let pattern = patternPart;
    let romaji: string | undefined;
    const romMatch = patternPart.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
    if (romMatch) {
      pattern = romMatch[1].trim();
      romaji = romMatch[2].trim();
    }

    let formation: string | undefined;
    let notes: string | undefined;
    const examples: { ja: string; furigana?: string; en: string }[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('Formation:')) {
        formation = line.replace(/^Formation:\s*/, '').trim();
      } else if (line.startsWith('Note:')) {
        notes = line.replace(/^Note:\s*/, '').trim();
      } else if (line.startsWith('Example:')) {
        const jp = line.replace(/^Example:\s*/, '').trim();
        let en = '';
        if (
          i + 1 < lines.length &&
          !lines[i + 1].startsWith('Example:') &&
          !lines[i + 1].startsWith('Formation:') &&
          !lines[i + 1].startsWith('Note:')
        ) {
          en = lines[i + 1].trim();
          i++;
        }
        examples.push({ ja: jp.replace(/\{([^|{}]+)\|[^|{}]+\}/g, '$1'), furigana: jp, en });
      }
    }

    parsed.push({
      id: `parsed-gram-${idx}`,
      pattern,
      romaji,
      level,
      meaning,
      formation,
      notes,
      examples,
    });
  });

  return parsed;
}

export function buildLessonSections(
  lesson: Pick<LessonItem, 'id' | 'title' | 'contentText' | 'grammarItems' | 'vocabItems'> | undefined,
  level: CourseItem['level']
): ParsedLessonSection[] {
  if (!lesson) return [];

  const grammarCards =
    lesson.grammarItems && lesson.grammarItems.length > 0
      ? lesson.grammarItems
      : parseGrammarBlocks(lesson.contentText, level);

  if (grammarCards.length > 0) {
    return grammarCards.map((g) => ({
      id: g.id,
      sectionKey: `grammar:${g.pattern.trim()}`,
      label: g.romaji ? `${g.pattern} (${g.romaji})` : g.pattern,
      sublabel: g.meaning,
      kind: 'grammar' as const,
      item: g,
    }));
  }

  const vocabCards =
    lesson.vocabItems && lesson.vocabItems.length > 0
      ? lesson.vocabItems
      : parseVocabBlocks(lesson.contentText, level);

  if (vocabCards.length > 0) {
    return vocabCards.map((v) => ({
      id: v.id,
      sectionKey: `vocab:${v.word.trim()}`,
      label: v.reading && v.reading !== v.word ? `${v.word} (${v.reading})` : v.word,
      sublabel: v.meanings.join(', '),
      kind: 'vocab' as const,
      item: v,
    }));
  }

  return [
    {
      id: `${lesson.id}-text`,
      sectionKey: 'lesson:text',
      label: lesson.title,
      kind: 'text' as const,
      text: lesson.contentText,
    },
  ];
}

export function mediaMatchesSection(
  media: LessonMediaItem,
  section: ParsedLessonSection | undefined
): boolean {
  const sid = (media.sectionId || '').trim();
  if (!sid) return true; // Lesson-wide media appears on every section
  if (!section) return false;
  if (sid === section.sectionKey || sid === section.id) return true;
  if (section.kind === 'grammar' && sid === section.item.pattern.trim()) return true;
  if (section.kind === 'vocab' && sid === section.item.word.trim()) return true;
  return false;
}

export function sectionHasDedicatedMedia(
  mediaList: LessonMediaItem[],
  section: ParsedLessonSection
): boolean {
  return mediaList.some((m) => {
    const sid = (m.sectionId || '').trim();
    if (!sid) return false;
    return mediaMatchesSection(m, section);
  });
}
