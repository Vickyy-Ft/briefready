import { finalizeAnalysis } from '../engine/analyze';
import { rangesOverlap } from '../engine/text';
import type { Analysis, Item } from '../engine/types';

/**
 * AI items may add details but can never remove or relabel a rules item. Where
 * an AI quote overlaps a rules quote, the rules item is kept and the AI item is
 * dropped; the cautious label is already represented by an Unclear rules item
 * whenever the rules engine was unsure. Resolution runs again so a newly
 * settled Missing decision disappears.
 */
export function mergeWithAi(
  rules: Analysis,
  aiItems: Item[],
  input: string,
): Analysis {
  const existingQuotes = rules.items
    .map((item) => item.quote)
    .filter((quote): quote is NonNullable<Item['quote']> => quote !== null);

  const additions: Item[] = [];
  const seen = new Set<string>();

  for (const item of aiItems) {
    if (!item.quote) continue;

    const overlapsRules = existingQuotes.some(
      (quote) =>
        quote.start === item.quote?.start && quote.end === item.quote?.end,
    );
    if (overlapsRules) continue;

    const overlapsRuleRange = existingQuotes.some((quote) =>
      rangesOverlap(quote, item.quote as NonNullable<Item['quote']>),
    );
    if (overlapsRuleRange) continue;

    const key = `${item.label}|${item.category}|${item.quote.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    additions.push(item);
  }

  return finalizeAnalysis(input, [...rules.items, ...additions]);
}
