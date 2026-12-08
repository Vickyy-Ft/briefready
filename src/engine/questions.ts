import { DECISION_BY_KEY, DECISION_ORDER } from './decisions';
import type { Item, Priority, Question } from './types';

const PRIORITY_RANK: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const FALLBACK_QUESTION = 'Could you clarify what this means for the project?';

/** Quoting these back adds no context, so the question stays generic. */
const NO_INJECTION_QUOTES = new Set([
  'everything',
  'etc',
  'and so on',
  'some',
  'a few',
]);

const MAX_INJECTED_QUOTE_LENGTH = 40;

function shouldInjectQuote(text: string): boolean {
  const trimmed = text.trim();
  const normalized = trimmed.toLowerCase().replace(/[.,;:!?]+$/u, '');
  if (NO_INJECTION_QUOTES.has(normalized)) return false;
  return trimmed.length <= MAX_INJECTED_QUOTE_LENGTH;
}

export function baseQuestionForItem(item: Item): string {
  const decision = item.decisionKey
    ? DECISION_BY_KEY[item.decisionKey]
    : undefined;
  return item.suggestedQuestion ?? decision?.question ?? FALLBACK_QUESTION;
}

export function questionTextForItem(item: Item): string {
  const base = baseQuestionForItem(item);

  if (
    item.label === 'unclear' &&
    item.quote &&
    shouldInjectQuote(item.quote.text)
  ) {
    return `You wrote "${item.quote.text}": ${base}`;
  }

  return base;
}

function priorityForItem(item: Item): Priority {
  if (item.priority) return item.priority;
  if (item.decisionKey) {
    return DECISION_BY_KEY[item.decisionKey].priority;
  }
  return 'medium';
}

function orderForItem(item: Item): number {
  if (item.category === 'conflict') return -1;
  if (item.decisionKey) return DECISION_ORDER[item.decisionKey];
  return 90;
}

/** Within a priority, Unclear questions come before Missing questions. */
function labelRank(item: Item): number {
  return item.label === 'unclear' ? 0 : 1;
}

/**
 * One question per Unclear or Missing item, deduplicated, high priority first,
 * then Unclear before Missing, then by the order of the ten tracked decisions.
 */
export function buildQuestions(items: Item[]): Question[] {
  const candidates = items
    .filter((item) => item.label === 'unclear' || item.label === 'missing')
    .map((item) => ({
      item,
      text: questionTextForItem(item).trim(),
      priority: priorityForItem(item),
    }))
    .filter((candidate) => candidate.text.length > 0);

  candidates.sort((a, b) => {
    const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (byPriority !== 0) return byPriority;

    const byLabel = labelRank(a.item) - labelRank(b.item);
    if (byLabel !== 0) return byLabel;

    const byDecision = orderForItem(a.item) - orderForItem(b.item);
    if (byDecision !== 0) return byDecision;

    const aStart = a.item.quote?.start ?? Number.MAX_SAFE_INTEGER;
    const bStart = b.item.quote?.start ?? Number.MAX_SAFE_INTEGER;
    if (aStart !== bStart) return aStart - bStart;

    return a.item.id.localeCompare(b.item.id);
  });

  const seen = new Set<string>();
  const questions: Question[] = [];

  for (const candidate of candidates) {
    const key = candidate.text.toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) continue;
    seen.add(key);

    questions.push({
      id: `question-${candidate.item.id}`,
      text: candidate.text,
      priority: candidate.priority,
      itemId: candidate.item.id,
      include: true,
    });
  }

  return questions;
}

export function buildClientMessage(questions: Question[]): string {
  const selected = questions.filter(
    (question) => question.include && question.text.trim().length > 0,
  );
  const header =
    'Hi, thanks for sending this over. Before I start, could you confirm the following:';

  if (selected.length === 0) return header;

  const lines = selected.map(
    (question, index) => `${index + 1}. ${question.text.trim()}`,
  );

  return `${header}\n\n${lines.join('\n')}`;
}
