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

const MONTHS: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sep: 8,
  sept: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

export interface DateValue {
  month: number | null;
  day: number | null;
  year: number | null;
  /** A weekday or festival name when no calendar date can be resolved. */
  label?: string;
  /** The other reading of an ambiguous numeric date such as 04/05. */
  alternate?: DateValue;
}

const WEEKDAYS = /\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/iu;
const FESTIVALS =
  /\b(?:Diwali|Holi|Eid|Christmas|New\s+Year(?:'s|’s)?(?:\s+Day|\s+Eve)?|Dussehra|Navratri|Onam|Pongal|Baisakhi|Raksha\s+Bandhan)\b/iu;

function normalizeYear(value: string | undefined): number | null {
  if (!value) return null;
  const year = Number(value);
  if (!Number.isFinite(year)) return null;
  return value.length === 2 ? 2_000 + year : year;
}

/**
 * Read day/month order from the numbers themselves. 03/15 can only be
 * month/day; 15/03 can only be day/month; 04/05 is ambiguous and keeps both
 * readings so an equivalent written date does not raise a false conflict.
 */
function numericDate(
  first: number,
  second: number,
  year: number | null,
): DateValue {
  if (first > 12) {
    return { day: first, month: second - 1, year };
  }
  if (second > 12) {
    return { day: second, month: first - 1, year };
  }
  return {
    day: first,
    month: second - 1,
    year,
    alternate: { day: second, month: first - 1, year },
  };
}

export function canonicalDate(text: string): DateValue | null {
  const iso = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    return {
      year: Number(iso[1]),
      month: Number(iso[2]) - 1,
      day: Number(iso[3]),
    };
  }

  const numeric = text.match(/\b(\d{1,2})([/.])(\d{1,2})(?:[/.](\d{2,4}))?\b/);
  if (numeric) {
    const first = Number(numeric[1]);
    const second = Number(numeric[3]);
    const year = normalizeYear(numeric[4]);
    return numericDate(first, second, year);
  }

  const dashedYear = text.match(/\b(\d{1,2})-(\d{1,2})-(\d{2,4})\b/);
  if (dashedYear) {
    return numericDate(
      Number(dashedYear[1]),
      Number(dashedYear[2]),
      normalizeYear(dashedYear[3]),
    );
  }

  const weekday = text.match(WEEKDAYS);
  if (weekday) {
    return {
      month: null,
      day: null,
      year: null,
      label: weekday[0].toLowerCase(),
    };
  }

  const festival = text.match(FESTIVALS);
  if (festival) {
    return {
      month: null,
      day: null,
      year: null,
      label: festival[0].toLowerCase().replace(/\s+/gu, ' '),
    };
  }

  const dashedDayMonth = text.match(
    /\b(?:1[3-9]|2\d|3[01])-(?:0?[1-9]|1[0-2])\b/,
  );
  if (dashedDayMonth) {
    const [day, month] = dashedDayMonth[0].split('-').map(Number);
    return { day: day ?? null, month: (month ?? 1) - 1, year: null };
  }

  const dashedMonthDay = text.match(
    /\b(?:0?[1-9]|1[0-2])-(?:1[3-9]|2\d|3[01])\b/,
  );
  if (dashedMonthDay) {
    const [month, day] = dashedMonthDay[0].split('-').map(Number);
    return { day: day ?? null, month: (month ?? 1) - 1, year: null };
  }

  const monthMatch = text.match(
    /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept?|october|oct|november|nov|december|dec)\b/i,
  );
  if (!monthMatch) return null;
  const month = MONTHS[(monthMatch[1] ?? '').toLowerCase()];
  if (month === undefined) return null;

  const after = text.slice((monthMatch.index ?? 0) + monthMatch[1].length);
  const before = text.slice(0, monthMatch.index ?? 0);
  const dayMatch =
    before.match(/(\d{1,2})(?:st|nd|rd|th)?\s*$/) ??
    after.match(/^\s*(\d{1,2})(?:st|nd|rd|th)?\b/);
  const yearMatch = text.match(/\b(20\d{2})\b/);
  return {
    month,
    day: dayMatch ? Number(dayMatch[1]) : null,
    year: normalizeYear(yearMatch?.[1]),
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
