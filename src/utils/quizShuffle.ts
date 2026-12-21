import type { JlptQuestion } from '../types/lms';
import type { ListeningQuestion } from '../data/jlptListeningBank';

/**
 * Unbiased Fisher-Yates shuffle returning a new array.
 */
export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function shuffleWithAnswer<T>(items: T[], answerIndex: number): { items: T[]; answerIndex: number } {
  if (items.length < 2 || answerIndex < 0 || answerIndex >= items.length) {
    return { items: [...items], answerIndex };
  }
  const order = shuffleArray(items.map((_, i) => i));
  return {
    items: order.map((idx) => items[idx]),
    answerIndex: order.indexOf(answerIndex),
  };
}

const META_OPTION_RE =
  /すべて|どれも|どちらも|どれでもない|上記|以上の|以下の|none of the above|all of the above|\bboth\b|[1-4]\s*[と・and]\s*[1-4]|[A-D]\s*[と・and]\s*[A-D]/i;

export function shouldShuffleTextOptions(options: string[]): boolean {
  if (options.length < 2) return false;
  return !options.some((opt) => META_OPTION_RE.test(String(opt || '')));
}

export function shuffleJlptQuestion(q: JlptQuestion): JlptQuestion {
  if (!Array.isArray(q.options) || !shouldShuffleTextOptions(q.options)) {
    return q;
  }
  const { items, answerIndex } = shuffleWithAnswer(q.options, q.answerIndex);
  return {
    ...q,
    options: items,
    answerIndex,
  };
}

export function shuffleListeningQuestion(q: ListeningQuestion): ListeningQuestion {
  // Prefer shuffling whichever option array is rendered to the user
  if (q.customSvgOptions && q.customSvgOptions.length >= 2) {
    const { items, answerIndex } = shuffleWithAnswer(q.customSvgOptions, q.answerIndex);
    return { ...q, customSvgOptions: items, answerIndex };
  }
  if (q.pictureOptions && q.pictureOptions.length >= 2) {
    const { items, answerIndex } = shuffleWithAnswer(q.pictureOptions, q.answerIndex);
    return { ...q, pictureOptions: items, answerIndex };
  }
  if (q.audioChoices && q.audioChoices.length >= 2 && shouldShuffleTextOptions(q.audioChoices)) {
    const { items, answerIndex } = shuffleWithAnswer(q.audioChoices, q.answerIndex);
    return { ...q, audioChoices: items, answerIndex };
  }
  if (q.textOptions && q.textOptions.length >= 2 && shouldShuffleTextOptions(q.textOptions)) {
    const { items, answerIndex } = shuffleWithAnswer(q.textOptions, q.answerIndex);
    return { ...q, textOptions: items, answerIndex };
  }
  return q;
}
