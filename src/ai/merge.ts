import { finalizeAnalysis } from '../engine/analyze';
import { DECISION_BY_KEY } from '../engine/decisions';
import { rangesOverlap } from '../engine/text';
import type { Analysis, Item, Quote } from '../engine/types';

interface Range {
  start: number;
  end: number;
}

const EDGE_PUNCTUATION = /[\s,;:.!?()[\]{}"'“”‘’\-–—]/;
const LEADING_CONNECTOR =
  /^(?:and|or|plus|with|including|include|also|then)\s+/i;
const TRAILING_CONNECTOR =
  /\s+(?:and|or|plus|with|including|include|also|then)$/i;
const GENERIC_WORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'with',
  'for',
  'to',
  'of',
  'in',
  'on',
  'at',
  'by',
  'from',
  'build',
  'create',
  'make',
  'design',
  'develop',
  'need',
  'needs',
  'want',
  'wants',
  'like',
  'would',
  'please',
  'help',
  'me',
  'us',
  'we',
  'i',
  'you',
  'it',
  'this',
  'that',
  'new',
  'some',
  'my',
  'our',
  'your',
  'is',
  'are',
  'be',
  'asap',
]);

const TENTATIVE_WORDING =
  /\b(?:maybe|perhaps|possibly|probably|might|could|may|optional|optionally|unsure|undecided|unclear|tbd|to\s+be\s+confirmed|not\s+sure|if\s+needed|nice\s+to\s+have|no|not|never|without|excluding|except|unless)\b/iu;

function isMeaningful(text: string): boolean {
  const words = text.toLowerCase().match(/[a-z0-9₹$£€]+/g) ?? [];
  return words.some((word) => !GENERIC_WORDS.has(word));
}

/**
 * AI may add context such as a business name, but it may not settle a tracked
 * decision or turn hedged/negative wording into a confirmed fact. Those
 * suggestions stay Unclear so the user must review or ask about them.
 */
function cautiousSuggestion(item: Item): Item {
  if (item.label !== 'confirmed') return item;
  const quote = item.quote?.text ?? '';
  if (
    item.decisionKey === undefined &&
    item.category !== 'conflict' &&
    !TENTATIVE_WORDING.test(quote)
  ) {
    return item;
  }

  const decision = item.decisionKey
    ? DECISION_BY_KEY[item.decisionKey]
    : undefined;
  return {
    ...item,
    label: 'unclear',
    suggestedQuestion:
      item.suggestedQuestion ??
      decision?.question ??
      'Could you confirm this detail?',
  };
}

function trimRange(input: string, range: Range): Range | null {
  let start = range.start;
  let end = range.end;

  while (start < end && EDGE_PUNCTUATION.test(input[start] ?? '')) start += 1;
  while (end > start && EDGE_PUNCTUATION.test(input[end - 1] ?? '')) end -= 1;

  // Do not start or end in the middle of a word when a rules quote ended there.
  while (
    start > 0 &&
    start < end &&
    /[A-Za-z0-9]/.test(input[start] ?? '') &&
    /[A-Za-z0-9]/.test(input[start - 1] ?? '')
  ) {
    start += 1;
  }
  while (
    end < input.length &&
    end > start &&
    /[A-Za-z0-9]/.test(input[end - 1] ?? '') &&
    /[A-Za-z0-9]/.test(input[end] ?? '')
  ) {
    end -= 1;
  }

  const leading = input.slice(start, end).match(LEADING_CONNECTOR);
  if (leading) start += leading[0].length;

  const trailing = input.slice(start, end).match(TRAILING_CONNECTOR);
  if (trailing) end -= trailing[0].length;

  if (end <= start) return null;

  const text = input.slice(start, end);
  if (!/[A-Za-z]{2}/.test(text)) return null;
  if (!isMeaningful(text)) return null;

  return { start, end };
}

/**
 * Keep every part of an AI quote that the rules result does not already cover.
 * An AI clause such as "login and checkout" can therefore add "checkout" even
 * when the rules engine already confirmed "login", instead of being dropped as
 * a whole. If rules evidence sits in the middle of a longer clause, both outer
 * parts are kept rather than only the longest one.
 */
function uncoveredQuotes(
  input: string,
  quote: Quote,
  rulesQuotes: Quote[],
): Quote[] {
  let segments: Range[] = [{ start: quote.start, end: quote.end }];

  for (const rule of rulesQuotes) {
    segments = segments.flatMap((segment) => {
      if (!rangesOverlap(segment, rule)) return [segment];

      const remaining: Range[] = [];
      if (segment.start < rule.start) {
        remaining.push({ start: segment.start, end: rule.start });
      }
      if (segment.end > rule.end) {
        remaining.push({
          start: Math.max(segment.start, rule.end),
          end: segment.end,
        });
      }
      return remaining;
    });
  }

  return segments
    .map((segment) => trimRange(input, segment))
    .filter((segment): segment is Range => segment !== null)
    .sort((a, b) => a.start - b.start)
    .map((segment) => ({
      text: input.slice(segment.start, segment.end),
      start: segment.start,
      end: segment.end,
    }));
}

/**
 * AI items may add details but can never remove or relabel a rules item. Exact
 * duplicates and the part of a quote already covered by rules evidence are
 * dropped; any new remainder is kept.
 */
export function mergeWithAi(
  rules: Analysis,
  aiItems: Item[],
  input: string,
): Analysis {
  const rulesQuotes = rules.items
    .map((item) => item.quote)
    .filter((quote): quote is Quote => quote !== null);

  const additions: Item[] = [];
  const seen = new Set<string>();
  let blocked = 0;

  for (const item of aiItems) {
    if (!item.quote) {
      blocked += 1;
      continue;
    }

    const quotes = uncoveredQuotes(input, item.quote, rulesQuotes);
    if (quotes.length === 0) {
      blocked += 1;
      continue;
    }
    let keptForItem = 0;
    for (const [index, quote] of quotes.entries()) {
      const key = `${item.label}|${item.category}|${quote.text}`;
      if (seen.has(key)) continue;
      seen.add(key);

      keptForItem += 1;
      additions.push(
        cautiousSuggestion({
          ...item,
          id: quotes.length > 1 ? `${item.id}-${index}` : item.id,
          quote,
        }),
      );
    }
    if (keptForItem === 0) blocked += 1;
  }

  return {
    ...finalizeAnalysis(input, [...rules.items, ...additions]),
    aiBlockedCount: blocked,
  };
}
