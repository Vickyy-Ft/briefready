import type { DateValue } from './calendar';
export { canonicalDate, type DateValue } from './calendar';
import { pageListCount, parseNumberRange } from './extract';
import type { Item } from './types';

export interface MoneyRange {
  min: number;
  max: number;
  currency: string | null;
}

export interface ComparableValue {
  min: number;
  max: number;
  currency?: string | null;
}

function scaleMultiplier(scale: string): number {
  if (scale.startsWith('lakh') || scale.startsWith('lac')) return 100_000;
  if (scale.startsWith('crore') || scale === 'cr') return 10_000_000;
  if (scale.startsWith('million') || scale === 'mn') return 1_000_000;
  if (scale.startsWith('thousand') || scale === 'k') return 1_000;
  if (scale === 'm') return 1_000_000;
  return 1;
}

function currencyOf(text: string): string | null {
  const match = text.match(
    /₹|Rs\.?|INR|USD|EUR|GBP|\$|€|£|rupees?|dollars?|euros?|pounds?/i,
  );
  if (!match) return null;
  const token = match[0].toLowerCase();
  if (token === '₹' || token.startsWith('rs') || token === 'inr') return 'INR';
  if (token === '$' || token === 'usd' || token.startsWith('dollar')) {
    return 'USD';
  }
  if (token === '€' || token === 'eur' || token.startsWith('euro')) {
    return 'EUR';
  }
  if (token === '£' || token === 'gbp' || token.startsWith('pound')) {
    return 'GBP';
  }
  return token.toUpperCase();
}

export function canonicalMoney(text: string): MoneyRange | null {
  const matches = [
    ...text.matchAll(
      /(\d[\d,]*(?:\.\d+)?)\s*(thousand|thousands|lakhs?|lacs?|crores?|cr|million|millions|mn|k|m)?\b/gi,
    ),
  ];
  if (matches.length === 0) return null;

  const amounts = matches
    .map((match) => ({
      raw: Number((match[1] ?? '').replace(/,/g, '')),
      scale: (match[2] ?? '').toLowerCase(),
    }))
    .filter((entry) => Number.isFinite(entry.raw));
  if (amounts.length === 0) return null;

  // Shorthand such as "80-100k" applies the one stated scale to both sides.
  // A large bare amount in "₹500 to ₹2k" keeps its own value instead of
  // inheriting the k suffix and becoming 500,000.
  const scaled = amounts.filter((entry) => entry.scale.length > 0);
  const sharedScale = scaled.length === 1 ? (scaled[0]?.scale ?? '') : '';
  const sharedScaleBase = scaleMultiplier(sharedScale);

  const values = amounts.map((entry) => {
    const inherits =
      sharedScale &&
      entry.raw > 0 &&
      entry.raw < Math.max(100, sharedScaleBase / 10);
    const scale = entry.scale || (inherits ? sharedScale : '');
    return entry.raw * scaleMultiplier(scale);
  });

  return {
    min: Math.min(...values),
    max: Math.max(...values),
    currency: currencyOf(text),
  };
}

function sameDate(left: DateValue, right: DateValue): boolean {
  if (left.label || right.label) {
    return left.label !== undefined && left.label === right.label;
  }
  if (left.month !== right.month) return false;
  if (left.day !== null && right.day !== null && left.day !== right.day) {
    return false;
  }
  if (left.year !== null && right.year !== null && left.year !== right.year) {
    return false;
  }
  return true;
}

export function datesConflict(left: DateValue, right: DateValue): boolean {
  const leftReadings = [left, ...(left.alternate ? [left.alternate] : [])];
  const rightReadings = [right, ...(right.alternate ? [right.alternate] : [])];
  return !leftReadings.some((a) => rightReadings.some((b) => sameDate(a, b)));
}

export function numericValue(item: Item): ComparableValue | null {
  if (!item.quote) return null;
  const text = item.quote.text;

  if (item.title === 'Page list') {
    const count = pageListCount(text);
    return count > 0 ? { min: count, max: count } : null;
  }
  if (/\b(?:single|one)[-\s]page\b/i.test(text)) {
    return { min: 1, max: 1 };
  }
  if (item.category === 'budget') {
    return canonicalMoney(text);
  }

  return parseNumberRange(text);
}

export function valuesConflict(
  left: ComparableValue,
  right: ComparableValue,
): boolean {
  if (left.max <= 0 || right.max <= 0) return false;
  if (left.min > right.max || right.min > left.max) return true;
  if (left.currency && right.currency && left.currency !== right.currency) {
    return true;
  }
  return false;
}

export function platformFamily(title: string): string {
  const name = title.toLowerCase();
  if (
    /^(?:wordpress|shopify|wix|webflow|squarespace|woocommerce|magento)$/u.test(
      name,
    )
  ) {
    return 'cms';
  }
  if (
    /^(?:react|react native|next\.js|vue|angular|flutter|typescript|javascript)$/u.test(
      name,
    )
  ) {
    return 'frontend';
  }
  if (/^(?:node\.js|node|python|php|laravel|django)$/u.test(name)) {
    return 'backend';
  }
  if (/^(?:aws|vercel|firebase|supabase)$/u.test(name)) return 'hosting';
  return 'other';
}
