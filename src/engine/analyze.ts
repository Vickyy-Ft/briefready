import { generateBrief } from './brief';
import { buildChecklist } from './checklist';
import { detectConflicts } from './conflicts';
import { DECISION_ORDER, settlesDecision } from './decisions';
import { extractAllItems } from './extract';
import { buildQuestions } from './questions';
import { resolveDecisions } from './resolve';
import { verifyItems, verifyQuote } from './verify';
import type { Analysis, BriefOptions, DecisionKey, Item } from './types';

export const REPLY_SEPARATOR = '\n\n[Client reply]\n\n';

const LABEL_ORDER = { confirmed: 0, unclear: 1, missing: 2 } as const;

function decisionOrder(item: Item): number {
  if (!item.decisionKey) return Number.MAX_SAFE_INTEGER;
  return DECISION_ORDER[item.decisionKey];
}

export function compareItems(a: Item, b: Item): number {
  const byLabel = LABEL_ORDER[a.label] - LABEL_ORDER[b.label];
  if (byLabel !== 0) return byLabel;

  if (a.label === 'missing' && b.label === 'missing') {
    const byDecision = decisionOrder(a) - decisionOrder(b);
    if (byDecision !== 0) return byDecision;
  }

  if (a.label === 'unclear' && b.label === 'unclear') {
    const aConflict = a.category === 'conflict' ? 0 : 1;
    const bConflict = b.category === 'conflict' ? 0 : 1;
    if (aConflict !== bConflict) return aConflict - bConflict;
  }

  const aStart = a.quote?.start ?? Number.MAX_SAFE_INTEGER;
  const bStart = b.quote?.start ?? Number.MAX_SAFE_INTEGER;
  if (aStart !== bStart) return aStart - bStart;

  return a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
}

/**
 * Rebuild every derived output from a set of items. Resolution runs after
 * verification so a dropped quote can never hide a missing decision, and again
 * whenever AI results or a client reply change the item set.
 */
export function finalizeAnalysis(
  input: string,
  items: Item[],
  options: BriefOptions = {},
): Analysis {
  const verifiedOnce = verifyItems(input, items);
  const resolved = resolveDecisions(verifiedOnce);
  const verified = verifyItems(input, resolved);
  const sorted = [...verified].sort(compareItems);

  const questions = buildQuestions(sorted);
  const brief = generateBrief(sorted, options);
  const checklist = buildChecklist(sorted);

  const stats = sorted.reduce(
    (counts, item) => {
      counts[item.label] += 1;
      return counts;
    },
    { confirmed: 0, unclear: 0, missing: 0 },
  );

  return {
    input,
    items: sorted,
    questions,
    brief,
    checklist,
    stats,
  };
}

function runRules(input: string): Item[] {
  const extracted = extractAllItems(input);
  const conflicts = detectConflicts(input, extracted);
  return [...extracted, ...conflicts];
}

/**
 * Pure, synchronous public API. No React, browser storage or network access.
 */
export function analyze(input: string, options: BriefOptions = {}): Analysis {
  return finalizeAnalysis(input, runRules(input), options);
}

function findPrior(confirmedItem: Item, prior: Item[]): Item | undefined {
  if (confirmedItem.decisionKey) {
    const byDecision = prior.find(
      (item) =>
        item.label !== 'confirmed' &&
        item.decisionKey === confirmedItem.decisionKey,
    );
    if (byDecision) return byDecision;
  }

  return prior.find(
    (item) =>
      item.label !== 'confirmed' &&
      item.category === confirmedItem.category &&
      item.title === confirmedItem.title,
  );
}

/**
 * Client-reply update. The combined text keeps exact offsets: items that quote
 * the reply are marked origin "reply". A reply confirmation that settles an
 * earlier Unclear or Missing point is marked resolvedByReply and the stale
 * unresolved item is removed so the question list does not ask it twice.
 */
export function analyzeWithReply(
  original: string,
  reply: string,
  options: BriefOptions = {},
): Analysis {
  if (reply.trim().length === 0) return analyze(original, options);

  const combinedInput = `${original}${REPLY_SEPARATOR}${reply}`;
  const replyStart = original.length + REPLY_SEPARATOR.length;
  const baseline = analyze(original);
  const combined = finalizeAnalysis(combinedInput, runRules(combinedInput));
  const prior = baseline.items;

  const resolvedReplyIds = new Set<string>();
  const resolvedDecisions = new Set<DecisionKey>();
  const matchedPriorIds = new Set<string>();

  for (const item of combined.items) {
    if (item.label !== 'confirmed') continue;
    if (!item.quote || item.quote.start < replyStart) continue;

    const match = findPrior(item, prior);
    if (!match) continue;
    if (item.decisionKey && !settlesDecision(item, item.decisionKey)) continue;

    resolvedReplyIds.add(item.id);
    matchedPriorIds.add(match.id);
    if (match.decisionKey) resolvedDecisions.add(match.decisionKey);
  }

  const stalePriorIds = new Set(
    prior
      .filter(
        (item) =>
          item.label !== 'confirmed' &&
          (matchedPriorIds.has(item.id) ||
            (item.decisionKey !== undefined &&
              resolvedDecisions.has(item.decisionKey))),
      )
      .map((item) => item.id),
  );

  const remapped = combined.items
    .filter((item) => !stalePriorIds.has(item.id))
    .map((item) => {
      const origin: Item['origin'] =
        item.quote && item.quote.start >= replyStart ? 'reply' : 'request';

      return {
        ...item,
        origin,
        resolvedByReply:
          item.label === 'confirmed' && resolvedReplyIds.has(item.id)
            ? true
            : item.resolvedByReply,
      };
    });

  return finalizeAnalysis(combinedInput, remapped, options);
}

export function itemQuoteIsValid(input: string, item: Item): boolean {
  return item.quote === null || verifyQuote(input, item.quote);
}
