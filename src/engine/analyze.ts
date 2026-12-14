import { generateBrief } from './brief';
import { buildChecklist } from './checklist';
import { conflictFamily, itemFamily, titleFamily } from './conflictState';
import { detectConflicts } from './conflicts';
import { DECISION_ORDER, settlesDecision } from './decisions';
import { extractAllItems, findPolarityMentions } from './extract';
import { buildQuestions } from './questions';
import { resolveDecisions } from './resolve';
import { verifyItems, verifyQuote } from './verify';
import type { Analysis, BriefOptions, DecisionKey, Item } from './types';

export const REPLY_SEPARATOR = '\n\n[Client reply]\n\n';

/** Decisions where the latest reply replaces an older single value. */
const REPLY_SUPERSEDING_DECISIONS = new Set<DecisionKey>([
  'budget',
  'deadline',
  'pages_screens',
  'platform_tech',
  'revisions',
]);

function replyFamilies(reply: string, replyItems: Item[]): Set<string> {
  const families = new Set<string>();

  for (const mention of findPolarityMentions(reply)) {
    const family = titleFamily(mention.subject);
    if (family) families.add(family);
  }
  for (const item of replyItems) {
    if (item.label !== 'confirmed') continue;
    const family = itemFamily(item);
    if (family) families.add(family);
  }

  return families;
}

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
  const resolved = resolveDecisions(
    options.projectCategory
      ? verifiedOnce.map((item) => ({
          ...item,
          projectCategory: options.projectCategory,
        }))
      : verifiedOnce,
    options.projectCategory,
  );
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
  const revisions = conflicts.filter((item) =>
    item.id.startsWith('conflict-revision-'),
  );
  if (revisions.length === 0) return [...extracted, ...conflicts];

  const replyIdx = input.indexOf(REPLY_SEPARATOR);
  const segmentOf = (item: Item): 'reply' | 'request' =>
    replyIdx !== -1 && item.quote && item.quote.start >= replyIdx
      ? 'reply'
      : 'request';

  return [
    ...extracted.filter(
      (item) =>
        !revisions.some(
          (conflict) =>
            item.label === 'confirmed' &&
            item.decisionKey === conflict.decisionKey &&
            segmentOf(item) === segmentOf(conflict),
        ),
    ),
    ...conflicts,
  ];
}

/**
 * Pure, synchronous public API. No React, browser storage or network access.
 */
export function analyze(input: string, options: BriefOptions = {}): Analysis {
  return finalizeAnalysis(input, runRules(input), options);
}

function findPrior(confirmedItem: Item, prior: Item[]): Item | undefined {
  const candidates = prior.filter((item) => item.label !== 'confirmed');

  // Match the same subject first so a reply about one feature never removes a
  // sibling requirement that happens to share the same decision.
  const title = confirmedItem.title.toLowerCase();
  const sameSubject = candidates.find(
    (item) =>
      item.category === confirmedItem.category &&
      item.title.toLowerCase() === title,
  );
  if (sameSubject) return sameSubject;

  if (!confirmedItem.decisionKey) return undefined;

  // A concrete unresolved item (for example "Maybe payments") must only be
  // cleared by a reply about that same subject. The decision fallback is for
  // missing rows and generic wording such as "Timing wording" or
  // "Style wording" that a settled reply replaces.
  const decisionKey = confirmedItem.decisionKey;
  return candidates.find(
    (item) =>
      item.decisionKey === decisionKey &&
      (item.label === 'missing' ||
        /\bwording$/i.test(item.title) ||
        (item.category === 'conflict' &&
          REPLY_SUPERSEDING_DECISIONS.has(decisionKey))),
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
  const baseline = analyze(original, options);
  const combined = finalizeAnalysis(
    combinedInput,
    runRules(combinedInput),
    options,
  );
  const prior = baseline.items;

  const resolvedReplyIds = new Set<string>();
  const matchedPriorIds = new Set<string>();
  const settledReplyDecisions = new Set<DecisionKey>();

  for (const item of combined.items) {
    if (item.label !== 'confirmed') continue;
    if (!item.quote || item.quote.start < replyStart) continue;

    if (item.decisionKey && settlesDecision(item, item.decisionKey)) {
      settledReplyDecisions.add(item.decisionKey);
    }

    const match = findPrior(item, prior);
    if (!match) continue;
    if (item.decisionKey && !settlesDecision(item, item.decisionKey)) continue;

    resolvedReplyIds.add(item.id);
    matchedPriorIds.add(match.id);
  }

  const answeredFamilies = replyFamilies(
    reply,
    combined.items.filter(
      (item) => item.quote !== null && item.quote.start >= replyStart,
    ),
  );

  // A reply that settles a value also ends the request-side contradiction it
  // answers. For additive decisions this is scoped to the subject family, so
  // answering payments never clears a separate login dispute.
  const replyResolvesConflict = (item: Item): boolean => {
    if (!item.quote || item.quote.start >= replyStart) return false;
    if (item.label !== 'unclear' || item.category !== 'conflict') return false;

    if (item.decisionKey && settledReplyDecisions.has(item.decisionKey)) {
      return true;
    }
    if (
      item.decisionKey === 'features' ||
      item.decisionKey === 'design_branding'
    ) {
      const family = conflictFamily(item);
      return family !== null && answeredFamilies.has(family);
    }
    return false;
  };

  const supersededByReply = (item: Item): boolean => {
    if (!item.quote || item.quote.start >= replyStart) return false;
    if (item.label === 'missing') return false;

    if (
      item.decisionKey &&
      REPLY_SUPERSEDING_DECISIONS.has(item.decisionKey) &&
      settledReplyDecisions.has(item.decisionKey)
    ) {
      return true;
    }

    const family = itemFamily(item);
    return family !== null && answeredFamilies.has(family);
  };

  // Remove only the unresolved item this reply actually answers. Other
  // questions linked to the same decision stay open; a single answer must not
  // silently settle unrelated scope.
  const stalePriorIds = new Set(
    prior
      .filter(
        (item) => item.label !== 'confirmed' && matchedPriorIds.has(item.id),
      )
      .map((item) => item.id),
  );

  const remapped = combined.items
    .filter(
      (item) =>
        !stalePriorIds.has(item.id) &&
        !replyResolvesConflict(item) &&
        !supersededByReply(item),
    )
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
