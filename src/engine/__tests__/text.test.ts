import { describe, expect, it } from 'vitest';
import {
  escapeRegex,
  findAll,
  makeQuote,
  overlapLength,
  rangesOverlap,
  trimRange,
  uniqueBy,
} from '../text';

describe('findAll', () => {
  it('does not mutate the caller pattern or miss later matches', () => {
    const pattern = /\bmodern\b/giu;
    pattern.lastIndex = 2;
    const matches = findAll('Modern and modern again', pattern);
    expect(matches.map((match) => match.text)).toEqual(['Modern', 'modern']);
    expect(pattern.lastIndex).toBe(2);
  });

  it('handles unicode text and emoji offsets', () => {
    const input = 'Café ☕ website';
    const matches = findAll(input, /\bwebsite\b/iu);
    expect(matches).toEqual([
      { start: input.indexOf('website'), end: input.length, text: 'website' },
    ]);
  });

  it('skips zero-length matches without looping forever', () => {
    const matches = findAll('abc', /x*/gu);
    expect(matches).toEqual([]);
  });
});

describe('makeQuote', () => {
  it('uses the matched phrase by default', () => {
    const input = 'We need a 5-page website for our bakery.';
    const start = input.indexOf('5-page');
    const quote = makeQuote(input, start, start + '5-page'.length);
    expect(quote).toEqual({ text: '5-page', start, end: start + 6 });
  });

  it('uses the surrounding clause when asked', () => {
    const input = "We'll send photos and menu text. Then we start.";
    const start = input.indexOf("We'll send");
    const quote = makeQuote(input, start, start + 5, 120, 'clause');
    expect(quote.text).toBe("We'll send photos and menu text");
    expect(input.slice(quote.start, quote.end)).toBe(quote.text);
  });

  it('caps a long quote at 120 characters and never cuts the match', () => {
    const input = `Start ${'word '.repeat(40)}target ${'word '.repeat(40)} end.`;
    const start = input.indexOf('target');
    const quote = makeQuote(
      input,
      start,
      start + 'target'.length,
      120,
      'clause',
    );
    expect(quote.end - quote.start).toBeLessThanOrEqual(120);
    expect(quote.text).toContain('target');
    expect(input.slice(quote.start, quote.end)).toBe(quote.text);
  });

  it('trims whitespace from both edges', () => {
    expect(trimRange('  hello  ', 0, 9)).toEqual({ start: 2, end: 7 });
  });
});

describe('range helpers', () => {
  it('detects overlap and measures it', () => {
    expect(rangesOverlap({ start: 0, end: 5 }, { start: 4, end: 9 })).toBe(
      true,
    );
    expect(rangesOverlap({ start: 0, end: 5 }, { start: 5, end: 9 })).toBe(
      false,
    );
    expect(overlapLength({ start: 0, end: 5 }, { start: 4, end: 9 })).toBe(1);
  });

  it('deduplicates by key while preserving order', () => {
    expect(
      uniqueBy(
        [
          { id: 1, name: 'a' },
          { id: 2, name: 'a' },
          { id: 3, name: 'b' },
        ],
        (item) => item.name,
      ),
    ).toEqual([
      { id: 1, name: 'a' },
      { id: 3, name: 'b' },
    ]);
  });

  it('escapes regular expression syntax', () => {
    expect(new RegExp(escapeRegex('H&M (store)')).test('H&M (store)')).toBe(
      true,
    );
  });
});
