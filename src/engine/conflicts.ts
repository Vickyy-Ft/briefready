import { findAll, makeQuote, rangesOverlap, uniqueBy } from './text';
import {
  findPolarityMentions,
  pageListCount,
  parseNumber,
  type PolarityMention,
} from './extract';
import {
  canonicalDate,
  canonicalMoney,
  datesConflict,
  numericValue,
  platformFamily,
  valuesConflict,
} from './valueCompare';
import type { DecisionKey, Item, Quote } from './types';

interface ConflictDraft {
  type: string;
  title?: string;
  start: number;
  end: number;
  reason: string;
  question: string;
  related: Quote[];
  decisionKey?: DecisionKey;
}

const URGENCY =
  /\b(?:ASAP|as soon as possible|quickly|urgent(?:ly)?|soon|fast)\b/giu;
const SINGLE_PAGE = /\b(?:single|one)[-\s]page\b/giu;

const AUTH_SUBJECTS = new Set([
  'login',
  'sign-up',
  'authentication',
  'user accounts',
]);
const PAYMENT_SUBJECTS = new Set([
  'payments',
  'upi',
  'card payments',
  'checkout',
  'stripe',
  'razorpay',
  'paypal',
]);

function subjectFamily(subject: string): string {
  const lower = subject.toLowerCase();
  if (AUTH_SUBJECTS.has(lower)) return 'authentication';
  if (PAYMENT_SUBJECTS.has(lower)) return 'payments';
  return lower;
}

function subjectLabel(family: string): string {
  if (family === 'authentication') return 'login or user accounts';
  return family;
}

const PLATFORM_FAMILIES = new Set([
  'wordpress',
  'shopify',
  'wix',
  'webflow',
  'react',
  'react native',
  'next.js',
  'woocommerce',
  'squarespace',
]);

function decisionForFamily(family: string): DecisionKey {
  if (family === 'logo' || family === 'branding') return 'design_branding';
  if (PLATFORM_FAMILIES.has(family)) return 'platform_tech';
  return 'features';
}

function hasTensionWord(input: string, a: Quote, b: Quote): boolean {
  const start = Math.min(a.end, b.start);
  const end = Math.max(a.start, b.end);
  return /\b(?:but|however|yet|though|although)\b/i.test(
    input.slice(start, end),
  );
}

function uniqueQuotes(quotes: Quote[]): Quote[] {
  return uniqueBy(
    quotes,
    (quote) => `${quote.start}|${quote.end}|${quote.text}`,
  );
}

function conflictItem(
  input: string,
  draft: ConflictDraft,
  index: number,
): Item {
  const clauseQuote = makeQuote(input, draft.start, draft.end, 120, 'clause');
  const overlapsRelated =
    draft.type.startsWith('revision-') &&
    draft.related.some((other) => rangesOverlap(clauseQuote, other));
  const quote = overlapsRelated
    ? makeQuote(input, draft.start, draft.end, 120, 'phrase')
    : clauseQuote;

  return {
    id: `conflict-${draft.type}-${draft.start}-${index}`,
    label: 'unclear',
    category: 'conflict',
    decisionKey: draft.decisionKey,
    title: draft.title ?? 'Conflict',
    quote,
    relatedQuotes: uniqueQuotes(draft.related),
    reason: draft.reason,
    source: 'rules',
    origin: 'request',
    suggestedQuestion: draft.question,
    priority: 'high',
  };
}

function pageCount(items: Item[]): number {
  let count = 0;

  for (const item of items) {
    if (item.label !== 'confirmed' || !item.quote) continue;
    if (item.decisionKey !== 'pages_screens') continue;

    if (item.title === 'Page list') {
      count = Math.max(count, pageListCount(item.quote.text));
    } else if (/page/i.test(item.title)) {
      count = Math.max(count, parseNumber(item.quote.text) ?? 0);
    }
  }

  return count;
}

const REVISION_MARKER =
  /\b(?:actually|revised|instead|correction|changed\s+to|updated\s+to|pushed\s+to|moved\s+to|delayed\s+to|make\s+it)\b/i;
const MILESTONE_MARKER =
  /\b(?:phase\s*(?:\d+|one|two|three)|milestone\s*(?:\d+|one|two|three)|stage\s*(?:\d+|one|two|three)|sprint\s*\d+|part\s*(?:\d+|one|two|three)|release\s*\d+|version\s*\d+|v\d+|alpha|beta|mvp|prototype|first\s+draft|initial\s+draft|wireframes?|soft\s+launch)\b/i;

function sentenceAround(input: string, quote: Quote): string {
  let start = quote.start;
  while (start > 0 && !/[.!?\n]/.test(input[start - 1] ?? '')) start -= 1;
  let end = quote.end;
  while (end < input.length && !/[.!?\n]/.test(input[end] ?? '')) end += 1;
  return input.slice(start, end);
}

function compatiblePagePair(
  left: Item,
  right: Item,
  hasRevision: boolean,
): boolean {
  if (left.title === 'Section count' || right.title === 'Section count') {
    return left.title === 'Section count' && right.title === 'Section count';
  }
  if (left.title === right.title) return true;
  if (hasRevision) return true;
  // A short partial page list alongside a larger total page count (e.g. "5-page
  // website ... Pages: Home, About") is not treated as a contradiction.
  if (left.title === 'Page count' && right.title === 'Page list') {
    const count = parseNumber(left.quote?.text ?? '') ?? 0;
    const listed = pageListCount(right.quote?.text ?? '');
    return count > 0 && listed > count;
  }
  if (left.title === 'Page list' && right.title === 'Page count') {
    const listed = pageListCount(left.quote?.text ?? '');
    const count = parseNumber(right.quote?.text ?? '') ?? 0;
    return count > 0 && listed > count;
  }
  return false;
}

function valuesDisagree(
  decisionKey: DecisionKey,
  left: Item,
  right: Item,
  hasRevision: boolean,
): boolean {
  if (!left.quote || !right.quote) return false;
  if (decisionKey === 'budget') {
    const a = canonicalMoney(left.quote.text);
    const b = canonicalMoney(right.quote.text);
    return Boolean(a && b && valuesConflict(a, b));
  }
  if (decisionKey === 'deadline') {
    const a = canonicalDate(left.quote.text);
    const b = canonicalDate(right.quote.text);
    return Boolean(a && b && datesConflict(a, b));
  }
  if (decisionKey === 'pages_screens') {
    if (!compatiblePagePair(left, right, hasRevision)) return false;
    const a = numericValue(left);
    const b = numericValue(right);
    return Boolean(a && b && valuesConflict(a, b));
  }
  if (decisionKey === 'revisions') {
    const a = numericValue(left);
    const b = numericValue(right);
    return Boolean(a && b && valuesConflict(a, b));
  }
  if (decisionKey === 'platform_tech') {
    return (
      hasRevision &&
      left.title.toLowerCase() !== right.title.toLowerCase() &&
      platformFamily(left.title) === platformFamily(right.title)
    );
  }
  return false;
}

function collectWithinSourceValueConflicts(
  input: string,
  items: Item[],
  segmentStart: number,
  segmentEnd: number,
  drafts: ConflictDraft[],
): void {
  const inSegment = (item: Item): boolean =>
    Boolean(
      item.quote &&
        item.quote.start >= segmentStart &&
        item.quote.end <= segmentEnd,
    );

  const scalarKeys: Array<{
    key: DecisionKey;
    title: string;
    noun: string;
  }> = [
    { key: 'pages_screens', title: 'Pages and screens conflict', noun: 'page/screen count' },
    { key: 'budget', title: 'Budget conflict', noun: 'budget' },
    { key: 'deadline', title: 'Deadline conflict', noun: 'deadline' },
    { key: 'revisions', title: 'Revisions conflict', noun: 'revision count' },
    { key: 'platform_tech', title: 'Platform conflict', noun: 'platform' },
  ];

  for (const { key, title, noun } of scalarKeys) {
    const values = items
      .filter(
        (item) =>
          item.label === 'confirmed' &&
          item.decisionKey === key &&
          inSegment(item),
      )
      .sort((a, b) => (a.quote?.start ?? 0) - (b.quote?.start ?? 0));

    if (values.length < 2) continue;

    let anchor = values[0]!;
    let latest: Item | null = null;
    const related: Quote[] = [];
    let sawRevision = false;

    for (let index = 1; index < values.length; index += 1) {
      const candidate = values[index]!;
      const prevQuote = anchor.quote!;
      const nextQuote = candidate.quote!;
      if (
        prevQuote.start <= nextQuote.start &&
        nextQuote.end <= prevQuote.end
      ) {
        continue;
      }
      const context = input.slice(
        Math.max(segmentStart, prevQuote.start),
        Math.min(segmentEnd, nextQuote.end),
      );
      const hasRevision = REVISION_MARKER.test(context);
      if (!valuesDisagree(key, anchor, candidate, hasRevision)) continue;

      if (
        key === 'deadline' &&
        !hasRevision &&
        (MILESTONE_MARKER.test(sentenceAround(input, prevQuote)) ||
          MILESTONE_MARKER.test(sentenceAround(input, nextQuote)))
      ) {
        continue;
      }

      if (related.length === 0) related.push(prevQuote);
      if (latest?.quote) related.push(latest.quote);
      latest = candidate;
      anchor = candidate;
      if (hasRevision) sawRevision = true;
    }

    if (!latest?.quote) continue;
    const primaryQuote = latest.quote;
    const firstQuote = related[0]!;
    const clauseText = makeQuote(
      input,
      primaryQuote.start,
      primaryQuote.end,
      120,
      'clause',
    );
    const usePhrase = related.some((other) => rangesOverlap(clauseText, other));
    const displayNext = usePhrase ? primaryQuote.text : clauseText.text;

    let reason: string;
    let question: string;
    if (key === 'deadline' && !sawRevision) {
      reason = `The request gives two different dates ("${firstQuote.text}" and "${displayNext}").`;
      question = `Are these separate milestones, or which deadline applies: "${firstQuote.text}" or "${displayNext}"?`;
    } else if (sawRevision) {
      reason = `The request revises an earlier ${noun} ("${firstQuote.text}" vs "${displayNext}").`;
      question = `Which ${noun} should be used for the quote: "${firstQuote.text}" or "${displayNext}"?`;
    } else {
      reason = `The request gives conflicting ${noun} values ("${firstQuote.text}" and "${displayNext}").`;
      question = `Which ${noun} should be used for the quote: "${firstQuote.text}" or "${displayNext}"?`;
    }

    drafts.push({
      type: `revision-${key}`,
      title,
      start: primaryQuote.start,
      end: primaryQuote.end,
      decisionKey: key,
      related,
      reason,
      question,
    });
  }
}

/**
 * Detect tensions without choosing a side. Every condition produces an Unclear
 * conflict item with verified quotes and a question asking the client to decide.
 */
export function detectConflicts(input: string, items: Item[]): Item[] {
  const features = uniqueBy(
    items.filter(
      (item) => item.label === 'confirmed' && item.category === 'feature',
    ),
    (item) => item.title.toLowerCase(),
  );
  const deliverables = uniqueBy(
    items.filter(
      (item) => item.label === 'confirmed' && item.category === 'deliverable',
    ),
    (item) => item.title.toLowerCase(),
  );
  const drafts: ConflictDraft[] = [];
  const replyMarker = input.indexOf('\n\n[Client reply]\n\n');
  if (replyMarker === -1) {
    collectWithinSourceValueConflicts(input, items, 0, input.length, drafts);
  } else {
    collectWithinSourceValueConflicts(input, items, 0, replyMarker, drafts);
    collectWithinSourceValueConflicts(
      input,
      items,
      replyMarker,
      input.length,
      drafts,
    );
  }
  const scopeQuotes = [...features, ...deliverables]
    .map((item) => item.quote)
    .filter((quote): quote is Quote => quote !== null);

  const urgencyMatch = findAll(input, URGENCY)[0];
  const urgentDate = items.find((item) => {
    if (item.label !== 'confirmed' || item.category !== 'date' || !item.quote) {
      return false;
    }
    const match = item.quote.text.match(/\b(?:in|within)\s+(\d+)\s+days?\b/i);
    return match ? Number(match[1]) <= 7 : false;
  });

  if (
    (urgencyMatch || urgentDate) &&
    (features.length >= 5 || deliverables.length >= 3)
  ) {
    const trigger =
      urgencyMatch ??
      (urgentDate?.quote
        ? {
            start: urgentDate.quote.start,
            end: urgentDate.quote.end,
            text: urgentDate.quote.text,
          }
        : null);
    if (trigger) {
      drafts.push({
        type: 'urgency-scope',
        start: trigger.start,
        end: trigger.end,
        reason: `The request asks for speed while also listing ${features.length} features and ${deliverables.length} deliverables. Those may not all fit the requested timing.`,
        question:
          'Which matters more: the requested timing or the full list of features and deliverables?',
        related: scopeQuotes,
      });
    }
  }

  const simpleItem = items.find(
    (item) =>
      item.label === 'unclear' &&
      Boolean(item.quote && /simple|basic|minimal/i.test(item.quote.text)),
  );

  if (simpleItem?.quote && features.length >= 5) {
    drafts.push({
      type: 'simple-scope',
      start: simpleItem.quote.start,
      end: simpleItem.quote.end,
      reason: `The request calls the project simple while listing ${features.length} features. "Simple" may not include all of them.`,
      question:
        'Which matters more: a genuinely simple scope or all of the listed features?',
      related: scopeQuotes,
    });
  }

  const singlePage = findAll(input, SINGLE_PAGE)[0];
  const pages = pageCount(items);

  if (singlePage && pages > 1) {
    const pageItems = items.filter(
      (item) =>
        item.label === 'confirmed' && item.decisionKey === 'pages_screens',
    );
    drafts.push({
      type: 'single-page',
      start: singlePage.start,
      end: singlePage.end,
      decisionKey: 'pages_screens',
      reason: `The request mentions a single page while also specifying ${pages} pages or screens.`,
      question: `Which matters more: a single page or the ${pages} pages and screens listed?`,
      related: pageItems
        .map((item) => item.quote)
        .filter((quote): quote is Quote => quote !== null),
    });
  }

  const polarityGroups = new Map<
    string,
    {
      label: string;
      positive: PolarityMention[];
      negative: PolarityMention[];
    }
  >();

  for (const mention of findPolarityMentions(input)) {
    const family = subjectFamily(mention.subject);
    const group = polarityGroups.get(family) ?? {
      label: subjectLabel(family),
      positive: [],
      negative: [],
    };
    group[mention.polarity].push(mention);
    polarityGroups.set(family, group);
  }

  for (const [family, group] of polarityGroups) {
    if (group.positive.length === 0 || group.negative.length === 0) continue;
    const negative = group.negative[0];
    if (!negative) continue;

    drafts.push({
      type: `polarity-${family.replace(/[^a-z0-9]+/gi, '-')}`,
      start: negative.quote.start,
      end: negative.quote.end,
      decisionKey: decisionForFamily(family),
      reason: `The request both asks for ${group.label} and rules it out. Those cannot both be true.`,
      question: `Which is correct for ${group.label}: include it or leave it out?`,
      related: group.positive.map((mention) => mention.quote),
    });
  }

  const lowBudgetItem = items.find(
    (item) =>
      item.label === 'unclear' &&
      item.category === 'budget' &&
      Boolean(
        item.quote &&
        /cheap|low budget|affordable|reasonable|within budget/i.test(
          item.quote.text,
        ),
      ),
  );

  if (lowBudgetItem?.quote && features.length >= 5) {
    drafts.push({
      type: 'low-budget-scope',
      start: lowBudgetItem.quote.start,
      end: lowBudgetItem.quote.end,
      reason: `The request calls the budget low while listing ${features.length} features, which may not all fit the stated budget.`,
      question:
        'Which matters more: the stated budget or the full list of features?',
      related: scopeQuotes,
    });
  }

  const budgetItem = items.find(
    (item) =>
      item.label === 'confirmed' &&
      item.category === 'budget' &&
      item.quote !== null,
  );
  const firstFeatureQuote = features[0]?.quote;
  const budgetTension =
    Boolean(budgetItem?.quote) &&
    (/\b(?:only|just|max(?:imum)?|up to|tight|limited|low|small|cheap|affordable)\b/i.test(
      budgetItem?.quote?.text ?? '',
    ) ||
      Boolean(
        firstFeatureQuote &&
        hasTensionWord(input, budgetItem!.quote!, firstFeatureQuote),
      ));

  if (
    !lowBudgetItem &&
    budgetItem?.quote &&
    features.length >= 4 &&
    budgetTension
  ) {
    drafts.push({
      type: 'budget-scope',
      start: budgetItem.quote.start,
      end: budgetItem.quote.end,
      reason: `The request states a budget while also listing ${features.length} features. Those may not all fit the stated budget.`,
      question: `Does the stated budget cover all ${features.length} features, or should some be descoped?`,
      related: features
        .map((item) => item.quote)
        .filter((quote): quote is Quote => quote !== null),
    });
  }

  return drafts.map((draft, index) => conflictItem(input, draft, index));
}
