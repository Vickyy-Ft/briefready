import { findAll, makeQuote, uniqueBy } from './text';
import { pageListCount, parseNumber } from './extract';
import type { Item, Quote } from './types';

interface ConflictDraft {
  type: string;
  start: number;
  end: number;
  reason: string;
  question: string;
  related: Quote[];
}

const URGENCY =
  /\b(?:ASAP|as soon as possible|quickly|urgent(?:ly)?|soon|fast)\b/giu;
const SINGLE_PAGE = /\b(?:single|one)[-\s]page\b/giu;
const NO_LOGIN = /\b(?:no|without)\s+(?:login|user\s+accounts?|accounts?)\b/giu;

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
  const quote = makeQuote(input, draft.start, draft.end, 120, 'clause');

  return {
    id: `conflict-${draft.type}-${draft.start}-${index}`,
    label: 'unclear',
    category: 'conflict',
    title: 'Conflict',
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
      reason: `The request mentions a single page while also specifying ${pages} pages or screens.`,
      question: `Which matters more: a single page or the ${pages} pages and screens listed?`,
      related: pageItems
        .map((item) => item.quote)
        .filter((quote): quote is Quote => quote !== null),
    });
  }

  const noLogin = findAll(input, NO_LOGIN)[0];
  const loginFeature = features.find((item) =>
    /login|accounts/i.test(item.title),
  );

  if (noLogin && loginFeature?.quote) {
    drafts.push({
      type: 'no-login',
      start: noLogin.start,
      end: noLogin.end,
      reason:
        'The request says there should be no login while also mentioning login or user accounts. Those cannot both be true.',
      question:
        'Which matters more: no login at all, or the login and account features mentioned?',
      related: [loginFeature.quote],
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

  return drafts.map((draft, index) => conflictItem(input, draft, index));
}
