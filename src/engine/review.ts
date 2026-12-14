import { isItemConflicted } from './conflictState';
import { DECISION_BY_KEY } from './decisions';
import { buildChecklist } from './checklist';
import { generateBrief } from './brief';
import { buildQuestions } from './questions';
import type { Analysis, Item } from './types';

export type ReviewChanges = NonNullable<Analysis['reviewChanges']>;
export function reviewKey(item: Item) {
  const sourceId =
    item.sourceId && item.sourceId !== 'source-request' ? item.sourceId : null;
  const id = item.id.startsWith('source-request:')
    ? item.id.slice('source-request:'.length)
    : item.id;
  return JSON.stringify([sourceId, id, item.quote?.text ?? null]);
}
export function reviewAnalysis(
  base: Analysis,
  changes: ReviewChanges,
  showSourceQuotes: boolean,
): Analysis {
  const originals = base.originalItems ?? base.items;
  const items: Item[] = [];
  const sources = (
    base.sources?.length
      ? base.sources
      : [
          {
            id: 'primary',
            label: 'Original request and replies',
            text: base.input,
            kind: 'email' as const,
          },
        ]
  ).filter((source) => !source.id.startsWith('verification:'));
  const reviewedConflicts = originals.filter(
    (item) =>
      item.category === 'conflict' &&
      changes[reviewKey(item)]?.status === 'confirmed',
  );
  for (const original of originals) {
    if (
      original.label === 'confirmed' &&
      isItemConflicted(original, reviewedConflicts)
    )
      continue;
    const item =
      original.quote && !original.sourceId
        ? {
            ...original,
            sourceId: sources[0]!.id,
            sourceLabel: sources[0]!.label,
          }
        : original;
    const change = changes[reviewKey(original)];
    if (!change) {
      items.push(item);
      continue;
    }
    if (change.status === 'irrelevant') continue;
    const sourceId = 'verification:' + item.id;
    const text = change.text;
    if (change.status !== 'missing' && !item.quote)
      sources.push({
        id: sourceId,
        label: 'User verification',
        kind: 'other',
        text,
      });
    items.push({
      ...item,
      label: change.status,
      category:
        item.decisionKey &&
        (item.category === 'decision' || item.category === 'conflict')
          ? (DECISION_BY_KEY[item.decisionKey].settledBy[0] ?? item.category)
          : item.category,
      reviewedText: text,
      title: text,
      reason: 'User reviewed · ' + text,
      quote:
        change.status === 'missing'
          ? null
          : (item.quote ?? { text, start: 0, end: text.length }),
      ...(change.status !== 'unclear' ? { suggestedQuestion: undefined } : {}),
      ...(change.status !== 'missing' && !item.quote
        ? { sourceId, sourceLabel: 'User verification' }
        : {}),
    });
  }
  const represented = new Set(
    items
      .filter((item) => item.label !== 'missing' && item.decisionKey)
      .map((item) => item.decisionKey),
  );
  const effectiveItems = items.filter(
    (item) =>
      item.label !== 'missing' ||
      !item.decisionKey ||
      !represented.has(item.decisionKey),
  );
  const activeChanges = Object.fromEntries(
    originals.flatMap((item) => {
      const key = reviewKey(item);
      return changes[key] ? [[key, changes[key]!]] : [];
    }),
  );
  const stats = { confirmed: 0, unclear: 0, missing: 0 };
  effectiveItems.forEach((item) => stats[item.label]++);
  return {
    ...base,
    originalItems: originals,
    reviewChanges: activeChanges,
    items: effectiveItems,
    sources,
    stats,
    brief: generateBrief(effectiveItems, { showSourceQuotes }),
    questions: buildQuestions(effectiveItems),
    checklist: buildChecklist(effectiveItems),
  };
}
