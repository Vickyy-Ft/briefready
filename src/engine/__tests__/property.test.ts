import { describe, expect, it } from 'vitest';
import { analyze } from '../analyze';
import { FIXTURES } from '../fixtures';
import type { Analysis } from '../types';

/** Small deterministic PRNG so a failure can always be reproduced. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function randomSlice(text: string, random: () => number): string {
  if (text.length === 0) return '';
  const start = Math.floor(random() * text.length);
  const maxLength = text.length - start;
  const length = 1 + Math.floor(random() * Math.min(maxLength, 240));
  return text.slice(start, start + length);
}

function assertVerified(analysis: Analysis): void {
  for (const item of analysis.items) {
    if (item.label === 'missing') {
      expect(item.quote).toBeNull();
      continue;
    }

    expect(item.quote).not.toBeNull();
    const quote = item.quote!;
    expect(analysis.input.slice(quote.start, quote.end)).toBe(quote.text);

    for (const related of item.relatedQuotes ?? []) {
      expect(analysis.input.slice(related.start, related.end)).toBe(
        related.text,
      );
    }
  }
}

describe('quote-offset property', () => {
  it('verifies every quote in every full fixture', () => {
    for (const fixture of FIXTURES) {
      assertVerified(analyze(fixture.text));
    }
  });

  it('verifies every quote in 25 random slices of every fixture', () => {
    const random = mulberry32(0x5eed_2026);

    for (const fixture of FIXTURES) {
      for (let index = 0; index < 25; index += 1) {
        const slice = randomSlice(fixture.text, random);
        assertVerified(analyze(slice));
      }
    }
  });

  it('verifies quotes when a slice ends inside a word or sentence', () => {
    const text = FIXTURES.map((fixture) => fixture.text).join(' ');

    for (let end = 1; end <= Math.min(text.length, 400); end += 1) {
      assertVerified(analyze(text.slice(0, end)));
    }
  });

  it('never produces an empty quote or a reversed range', () => {
    const random = mulberry32(42);

    for (const fixture of FIXTURES) {
      for (let index = 0; index < 10; index += 1) {
        const analysis = analyze(randomSlice(fixture.text, random));
        for (const item of analysis.items) {
          if (!item.quote) continue;
          expect(item.quote.end).toBeGreaterThan(item.quote.start);
          expect(item.quote.text.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('is deterministic for every fixture and slice', () => {
    const random = mulberry32(7);

    for (const fixture of FIXTURES) {
      const slice = randomSlice(fixture.text, random);
      expect(analyze(slice)).toEqual(analyze(slice));
    }
  });
});
