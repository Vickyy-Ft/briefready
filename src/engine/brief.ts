import { conflictedDecisionKeys } from './conflictState';
import { baseQuestionForItem } from './questions';
import type { BriefOptions, DecisionKey, Item } from './types';

const TO_BE_CONFIRMED = 'To be confirmed';

function confirmed(items: Item[], conflicted: Set<DecisionKey>): Item[] {
  return items.filter(
    (item) =>
      item.label === 'confirmed' &&
      item.quote !== null &&
      !(item.decisionKey && conflicted.has(item.decisionKey)),
  );
}

function quote(item: Item): string {
  return item.quote?.text ?? '';
}

function sourceSuffix(item: Item, options: BriefOptions): string {
  const label = item.sourceLabel ?? 'request';
  if (options.showSourceQuotes) {
    return ` (from ${label}: "${quote(item)}")`;
  }
  if (item.sourceId && item.sourceLabel) {
    return ` (source: ${item.sourceLabel})`;
  }
  return '';
}

function bullets(items: Item[], options: BriefOptions): string {
  if (items.length === 0) return TO_BE_CONFIRMED;

  const seen = new Set<string>();
  const lines: string[] = [];

  for (const item of items) {
    const text = quote(item);
    if (seen.has(text)) continue;
    seen.add(text);
    lines.push(`- "${text}"${sourceSuffix(item, options)}`);
  }

  return lines.join('\n');
}

function overview(items: Item[], options: BriefOptions): string {
  const deliverables = items.filter((item) => item.category === 'deliverable');

  if (deliverables.length === 0) return TO_BE_CONFIRMED;

  return deliverables
    .map((item) => `"${quote(item)}"${sourceSuffix(item, options)}`)
    .join('; ');
}

/**
 * Render the draft brief. Only Confirmed items are used in filled sections;
 * every empty field is exactly "To be confirmed". Unclear items appear only in
 * the final "Needs clarification" section.
 */
export function generateBrief(
  items: Item[],
  options: BriefOptions = {},
): string {
  const conflicted = conflictedDecisionKeys(items);
  const confirmedItems = confirmed(items, conflicted);
  const deliverables = confirmedItems.filter(
    (item) => item.category === 'deliverable',
  );
  const features = confirmedItems.filter((item) => item.category === 'feature');
  const quantities = confirmedItems.filter(
    (item) => item.category === 'quantity',
  );
  const platformAndConstraints = confirmedItems.filter(
    (item) => item.category === 'platform' || item.category === 'constraint',
  );
  const timeline = confirmedItems.filter((item) => item.category === 'date');
  const responsibilities = confirmedItems.filter(
    (item) => item.category === 'responsibility',
  );
  const budget = confirmedItems.filter((item) => item.category === 'budget');
  const done = confirmedItems.filter(
    (item) =>
      item.category === 'decision' && item.decisionKey === 'definition_of_done',
  );

  const unresolved = items.filter(
    (item) => item.label === 'unclear' || item.label === 'missing',
  );

  const clarification =
    unresolved.length === 0
      ? 'None. Every tracked decision is settled in the request.'
      : unresolved
          .map((item) => {
            const question = baseQuestionForItem(item);
            if (item.category === 'conflict' && item.quote) {
              const sides = [
                {
                  label: item.sourceLabel ?? 'request',
                  text: item.quote.text,
                },
                ...(item.relatedSourceQuotes ?? []).map((entry) => ({
                  label: entry.sourceLabel,
                  text: entry.quote.text,
                })),
                ...(item.relatedSourceQuotes === undefined
                  ? (item.relatedQuotes ?? []).map((related) => ({
                      label: item.sourceLabel ?? 'request',
                      text: related.text,
                    }))
                  : []),
              ];
              const quoted = sides
                .map((side) => `"${side.text}" (${side.label})`)
                .join(' vs ');
              return `- ${item.title}: ${quoted}. ${item.reason} (question: ${question})`;
            }
            if (item.label === 'unclear' && item.quote) {
              return `- "${quote(item)}": ${item.reason} (question: ${question})`;
            }
            return `- ${item.title} (missing): ${item.reason} (question: ${question})`;
          })
          .join('\n');

  return [
    '# Project brief (draft)',
    'Status: Draft. Built only from details stated in the client\'s request. Items marked "To be confirmed" need the client\'s answer.',
    '',
    '## Overview',
    `Project type: ${overview(confirmedItems, options)}`,
    '',
    '## Deliverables',
    bullets(deliverables, options),
    '',
    '## Scope details',
    bullets(quantities, options),
    '',
    '## Features',
    bullets(features, options),
    '',
    '## Platform and constraints',
    bullets(platformAndConstraints, options),
    '',
    '## Timeline',
    bullets(timeline, options),
    '',
    '## Responsibilities',
    bullets(responsibilities, options),
    '',
    '## Budget',
    bullets(budget, options),
    '',
    '## Definition of done',
    bullets(done, options),
    '',
    '## Needs clarification',
    clarification,
  ].join('\n');
}
