import { describe, expect, it } from 'vitest';
import type { Item, Quote } from '../types';
import { verifyItems, verifyQuote } from '../verify';

const INPUT = 'Build a modern website quickly.';
const VALID: Quote = {
  text: 'modern website',
  start: INPUT.indexOf('modern'),
  end: INPUT.indexOf('modern') + 'modern website'.length,
};

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: 'item-1',
    label: 'confirmed',
    category: 'deliverable',
    title: 'Deliverable',
    quote: VALID,
    reason: 'The request names it.',
    source: 'rules',
    origin: 'request',
    ...overrides,
  };
}

describe('verifyQuote', () => {
  it('accepts an exact in-range quote', () => {
    expect(verifyQuote(INPUT, VALID)).toBe(true);
  });

  it('rejects a quote whose text does not match its offsets', () => {
    expect(verifyQuote(INPUT, { ...VALID, text: 'Modern website' })).toBe(
      false,
    );
  });

  it('rejects invalid ranges', () => {
    expect(verifyQuote(INPUT, { ...VALID, start: -1 })).toBe(false);
    expect(verifyQuote(INPUT, { ...VALID, end: INPUT.length + 1 })).toBe(false);
    expect(verifyQuote(INPUT, { ...VALID, end: VALID.start })).toBe(false);
    expect(verifyQuote(INPUT, { ...VALID, start: 1.5 })).toBe(false);
  });
});

describe('verifyItems', () => {
  it('keeps a verified confirmed item', () => {
    expect(verifyItems(INPUT, [item()])).toHaveLength(1);
  });

  it('drops an item with an unverifiable quote', () => {
    expect(
      verifyItems(INPUT, [item({ quote: { ...VALID, text: 'invented' } })]),
    ).toEqual([]);
  });

  it('drops a missing item that carries a quote', () => {
    expect(
      verifyItems(INPUT, [item({ label: 'missing', quote: VALID })]),
    ).toEqual([]);
  });

  it('keeps a missing item with no quote', () => {
    expect(
      verifyItems(INPUT, [item({ label: 'missing', quote: null })]),
    ).toHaveLength(1);
  });

  it('drops confirmed or unclear items with no quote', () => {
    expect(verifyItems(INPUT, [item({ quote: null })])).toEqual([]);
    expect(
      verifyItems(INPUT, [item({ label: 'unclear', quote: null })]),
    ).toEqual([]);
  });

  it('drops unknown labels, categories, sources and origins', () => {
    expect(
      verifyItems(INPUT, [
        item({ label: 'maybe' as Item['label'] }),
        item({ category: 'other' as Item['category'] }),
        item({ source: 'manual' as Item['source'] }),
        item({ origin: 'import' as Item['origin'] }),
      ]),
    ).toEqual([]);
  });

  it('removes invalid related quotes but keeps the main quote', () => {
    const result = verifyItems(INPUT, [
      item({
        label: 'unclear',
        relatedQuotes: [VALID, { text: 'not here', start: 0, end: 8 }],
      }),
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]?.relatedQuotes).toEqual([VALID]);
  });
});
