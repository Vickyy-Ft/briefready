import type { Category, Item, Label, Quote } from './types';

const LABELS: Label[] = ['confirmed', 'unclear', 'missing'];
const CATEGORIES: Category[] = [
  'deliverable',
  'feature',
  'constraint',
  'date',
  'responsibility',
  'budget',
  'platform',
  'quantity',
  'decision',
  'conflict',
];

export function verifyQuote(input: string, quote: Quote): boolean {
  if (
    !Number.isInteger(quote.start) ||
    !Number.isInteger(quote.end) ||
    quote.start < 0 ||
    quote.end > input.length ||
    quote.start >= quote.end
  ) {
    return false;
  }

  return input.slice(quote.start, quote.end) === quote.text;
}

/**
 * The last gate before display. A Confirmed or Unclear item without an exact,
 * in-range quote is removed. A Missing item with a quote is removed. Invalid
 * related quotes are dropped without discarding the primary quote.
 */
export function verifyItems(input: string, items: Item[]): Item[] {
  const verified: Item[] = [];

  for (const item of items) {
    if (!LABELS.includes(item.label)) continue;
    if (!CATEGORIES.includes(item.category)) continue;
    if (item.source !== 'rules' && item.source !== 'ai') continue;
    if (item.origin !== 'request' && item.origin !== 'reply') continue;

    if (item.label === 'missing') {
      if (item.quote !== null) continue;
      verified.push(item);
      continue;
    }

    if (!item.quote || !verifyQuote(input, item.quote)) continue;

    const relatedQuotes = item.relatedQuotes?.filter((quote) =>
      verifyQuote(input, quote),
    );

    verified.push(
      relatedQuotes === undefined ? item : { ...item, relatedQuotes },
    );
  }

  return verified;
}
