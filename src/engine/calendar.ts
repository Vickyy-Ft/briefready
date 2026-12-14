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
  const yearMatch = text.match(/\b(\d{4})\b/);
  return {
    month,
    day: dayMatch ? Number(dayMatch[1]) : null,
    year: normalizeYear(yearMatch?.[1]),
  };
}

/** Reject impossible complete calendar dates without guessing a missing year or date order. */
export function isImpossibleCalendarDate(text: string): boolean {
  const date = canonicalDate(text);
  if (!date) return false;
  const possible = (value: DateValue): boolean => {
    if (value.month === null || value.day === null) return true;
    if (value.month < 0 || value.month > 11 || value.day < 1) return false;
    const year = value.year;
    const leap =
      year === null ||
      (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0));
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return value.day <= days[value.month]!;
  };
  return !possible(date) && (!date.alternate || !possible(date.alternate));
}
