import { isItemConflicted } from './conflictState';
import { baseQuestionForItem } from './questions';
import type { BriefOptions, Item } from './types';

const TO_BE_CONFIRMED = 'To be confirmed';

export type ProvenanceTag =
  | 'Client said'
  | 'You added'
  | 'To be confirmed'
  | 'Edited by you';

export interface BriefProvenanceEntry {
  id: string;
  section: string;
  text: string;
  tag: ProvenanceTag;
  sourceLabel?: string;
}

function confirmed(items: Item[]): Item[] {
  return items.filter(
    (item) =>
      item.label === 'confirmed' &&
      (item.quote !== null || Boolean(item.reviewedText)) &&
      !isItemConflicted(item, items),
  );
}

function quote(item: Item): string {
  return item.reviewedText ?? item.quote?.text ?? '';
}

function sourceSuffix(item: Item, options: BriefOptions): string {
  if (item.reviewedText)
    return item.quote
      ? ' (user verified, evidence: "' + item.quote.text + '")'
      : ' (user verified)';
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
  const scopeSection = (title: string, entries: Item[]) =>
    entries.length ? ['## ' + title, bullets(entries, options), ''] : [];
  const confirmedItems = confirmed(items);
  const deliverables = confirmedItems.filter(
    (item) => item.category === 'deliverable',
  );
  const features = confirmedItems.filter((item) => item.category === 'feature');
  const quantities = confirmedItems.filter(
    (item) => item.category === 'quantity',
  );
  const platformAndConstraints = confirmedItems.filter(
    (item) =>
      item.category === 'platform' ||
      (item.category === 'constraint' && !item.title.endsWith(' excluded')),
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
    ...scopeSection(
      'Out of scope',
      confirmedItems.filter((item) => item.title.endsWith(' excluded')),
    ),

    '## Platform and constraints',
    bullets(platformAndConstraints, options),
    '',
    '## Timeline',
    bullets(timeline, options),
    '',
    '## Responsibilities',
    ...(responsibilities.length &&
    responsibilities.every((item) =>
      /\b(?:client|developer|designer)\s+will\b/i.test(quote(item)),
    )
      ? []
      : [
          bullets(
            responsibilities.filter(
              (item) =>
                !/\b(?:client|developer|designer)\s+will\b/i.test(quote(item)),
            ),
            options,
          ),
        ]),
    ...scopeSection(
      'Client responsibilities',
      responsibilities.filter((item) => /\bclient\s+will\b/i.test(quote(item))),
    ),
    ...scopeSection(
      'Developer responsibilities',
      responsibilities.filter((item) =>
        /\b(developer|designer)\s+will\b/i.test(quote(item)),
      ),
    ),
    '',
    '## Budget',
    bullets(budget, options),
    '',
    '## Definition of done',
    bullets(done, options),
    '',
    '## Needs clarification',
    clarification,
    ...scopeSection(
      'Future considerations',
      items.filter(
        (item) => item.label === 'unclear' && item.id.includes('hedged'),
      ),
    ),
  ].join('\n');
}

const SECTION_MAP: Array<{
  section: string;
  match: (item: Item) => boolean;
}> = [
  { section: 'Deliverables', match: (item) => item.category === 'deliverable' },
  { section: 'Scope details', match: (item) => item.category === 'quantity' },
  { section: 'Features', match: (item) => item.category === 'feature' },
  {
    section: 'Out of scope',
    match: (item) =>
      item.category === 'constraint' && item.title.endsWith(' excluded'),
  },
  {
    section: 'Platform and constraints',
    match: (item) =>
      item.category === 'platform' ||
      (item.category === 'constraint' && !item.title.endsWith(' excluded')),
  },
  { section: 'Timeline', match: (item) => item.category === 'date' },
  {
    section: 'Responsibilities',
    match: (item) => item.category === 'responsibility',
  },
  { section: 'Budget', match: (item) => item.category === 'budget' },
  {
    section: 'Definition of done',
    match: (item) =>
      item.category === 'decision' && item.decisionKey === 'definition_of_done',
  },
];

/** Return the provenance tag for a single analysed item. */
export function provenanceTagForItem(
  item: Item,
  allItems: Item[] = [],
): ProvenanceTag {
  if (
    item.label !== 'confirmed' ||
    (item.quote === null && !item.reviewedText) ||
    isItemConflicted(item, allItems)
  ) {
    return TO_BE_CONFIRMED;
  }
  if (item.reviewedText) return 'You added';
  return 'Client said';
}

/** Collect provenance entries for the brief, keeping "To be confirmed" exact. */
export function collectBriefProvenance(
  items: Item[],
  options: {
    briefEdited?: boolean;
    currentBrief?: string;
    generatedBrief?: string;
  } = {},
): BriefProvenanceEntry[] {
  const entries: BriefProvenanceEntry[] = [];
  const confirmedItems = confirmed(items);
  const seen = new Set<string>();

  for (const { section, match } of SECTION_MAP) {
    const matched = confirmedItems.filter(match);
    if (matched.length === 0) {
      if (section === 'Out of scope') continue;
      entries.push({
        id: `tbc:${section}`,
        section,
        text: TO_BE_CONFIRMED,
        tag: TO_BE_CONFIRMED,
      });
      continue;
    }

    for (const item of matched) {
      const text = quote(item);
      const dedupeKey = `${section}|${text}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      entries.push({
        id: item.id,
        section,
        text,
        tag: provenanceTagForItem(item, items),
        sourceLabel: item.sourceLabel,
      });
    }
  }

  for (const item of items) {
    if (item.label === 'confirmed' && !isItemConflicted(item, items)) continue;
    entries.push({
      id: `open:${item.id}`,
      section: 'Needs clarification',
      text: item.quote ? quote(item) : `${item.title}: ${TO_BE_CONFIRMED}`,
      tag: TO_BE_CONFIRMED,
      sourceLabel: item.sourceLabel,
    });
  }

  if (
    options.briefEdited &&
    options.currentBrief &&
    options.generatedBrief &&
    options.currentBrief !== options.generatedBrief
  ) {
    const generatedLines = new Set(
      options.generatedBrief.split('\n').map((line) => line.trim()),
    );
    const editedLines = options.currentBrief
      .split('\n')
      .map((line) => line.trim())
      .filter(
        (line) =>
          line.length > 0 &&
          !line.startsWith('#') &&
          line !== TO_BE_CONFIRMED &&
          !generatedLines.has(line),
      );
    for (const [index, line] of editedLines.entries()) {
      entries.push({
        id: `edited:${index}`,
        section: 'Edited line',
        text: line.replace(/^- /, ''),
        tag: 'Edited by you',
      });
    }
  }

  return entries;
}

/** Render a Markdown Requirement provenance appendix for exports. */
export function formatProvenanceLines(
  entries: BriefProvenanceEntry[],
): string {
  if (entries.length === 0) return '';
  const rows = entries.map((entry) => {
    const src = entry.sourceLabel ? ` (${entry.sourceLabel})` : '';
    return `- [${entry.tag}] ${entry.section}: ${entry.text}${src}`;
  });
  return ['## Requirement provenance', ...rows].join('\n');
}
