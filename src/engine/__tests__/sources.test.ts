import { describe, expect, it } from 'vitest';
import {
  analyzeSources,
  detectCrossSourceConflicts,
  normalizeSources,
  sourceKindLabel,
  MAX_SOURCES,
} from '../sources';
import { analyze } from '../analyze';
import { verifyQuote } from '../verify';
import type { Item, SourceInput } from '../types';

const EMAIL: SourceInput = {
  id: 'email',
  label: 'Client email',
  kind: 'email',
  text: 'Build a 5-page website for our bakery. Budget is ₹80,000. Launch by 15 March. Use WordPress. Accept UPI and cards.',
};

const CALL: SourceInput = {
  id: 'call',
  label: 'Discovery call',
  kind: 'call',
  text: 'Client wants an 8-page site. Budget is ₹1,20,000. Launch by 15 April. They prefer Shopify. No online payments.',
};

const REPLY: SourceInput = {
  id: 'reply',
  label: 'Client reply',
  kind: 'reply',
  text: 'The budget is ₹1,00,000. The launch is 15 April. Use Shopify. Please include UPI payments.',
};

function crossConflicts(items: Item[]): Item[] {
  return items.filter((item) => item.id.startsWith('cross-'));
}

describe('normalizeSources', () => {
  it('drops blank sources and keeps labels unique', () => {
    const sources = normalizeSources([
      { ...EMAIL, label: 'Email' },
      { id: 'blank', label: 'Blank', kind: 'other', text: '   ' },
      { ...CALL, id: 'call', label: 'Email' },
    ]);
    expect(sources).toHaveLength(2);
    expect(sources[0]?.label).toBe('Email');
    expect(sources[1]?.label).toBe('Email (2)');
  });

  it('caps the number of sources', () => {
    const many = Array.from({ length: MAX_SOURCES + 2 }, (_, index) => ({
      id: `s${index}`,
      label: `Source ${index}`,
      kind: 'other' as const,
      text: `Source ${index} says hello.`,
    }));
    expect(normalizeSources(many)).toHaveLength(MAX_SOURCES);
  });

  it('labels every source kind', () => {
    expect(sourceKindLabel('email')).toBe('Email');
    expect(sourceKindLabel('reply')).toBe('Client reply');
    expect(sourceKindLabel('call')).toBe('Call notes');
  });
});

describe('analyzeSources', () => {
  it('keeps the single-source output identical in substance', () => {
    const single = analyzeSources([EMAIL]);
    const direct = analyze(EMAIL.text);
    expect(single.stats).toEqual(direct.stats);
    expect(single.items.map((item) => item.quote?.text)).toEqual(
      direct.items.map((item) => item.quote?.text),
    );
    expect(single.sources).toEqual([EMAIL]);
    expect(single.brief).toBe(direct.brief);
  });

  it('labels confirmed items with their source', () => {
    const analysis = analyzeSources([EMAIL, CALL]);
    const emailBudget = analysis.items.find(
      (item) =>
        item.label === 'confirmed' &&
        item.decisionKey === 'budget' &&
        item.sourceId === 'email',
    );
    expect(emailBudget?.sourceLabel).toBe('Client email');
    const callBudget = analysis.items.find(
      (item) =>
        item.label === 'confirmed' &&
        item.decisionKey === 'budget' &&
        item.sourceId === 'call',
    );
    expect(callBudget?.sourceLabel).toBe('Discovery call');
  });

  it('finds both sides of cross-source contradictions', () => {
    const analysis = analyzeSources([EMAIL, CALL]);
    const conflicts = crossConflicts(analysis.items);
    expect(conflicts.length).toBeGreaterThanOrEqual(4);

    const titles = conflicts.map((item) => item.title);
    expect(titles).toContain('Budget conflict');
    expect(titles).toContain('Pages and screens conflict');
    expect(titles).toContain('Deadline conflict');
    expect(titles).toContain('Platform conflict');

    for (const conflict of conflicts) {
      expect(conflict.label).toBe('unclear');
      expect(conflict.category).toBe('conflict');
      expect(conflict.relatedSourceQuotes?.length).toBeGreaterThan(0);
      const sources = analysis.sources ?? [];
      const primary = sources.find((source) => source.id === conflict.sourceId);
      expect(primary).toBeDefined();
      expect(verifyQuote(primary?.text ?? '', conflict.quote as never)).toBe(
        true,
      );
      for (const related of conflict.relatedSourceQuotes ?? []) {
        const source = sources.find((entry) => entry.id === related.sourceId);
        expect(source).toBeDefined();
        expect(verifyQuote(source?.text ?? '', related.quote)).toBe(true);
      }
    }
  });

  it('puts both sides in the brief instead of choosing one', () => {
    const analysis = analyzeSources([EMAIL, CALL]);
    expect(analysis.brief).toContain('Budget conflict');
    expect(analysis.brief).toContain('Client email');
    expect(analysis.brief).toContain('Discovery call');
    expect(analysis.brief).toContain('vs "');
    expect(analysis.brief).toContain('## Needs clarification');
  });

  it('deduplicates missing decisions across sources', () => {
    const analysis = analyzeSources([EMAIL, CALL]);
    const missing = analysis.items.filter((item) => item.label === 'missing');
    const keys = missing
      .map((item) => item.decisionKey)
      .filter((key): key is NonNullable<typeof key> => Boolean(key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('lets the latest reply supersede older conflicting confirmed values', () => {
    const analysis = analyzeSources([EMAIL, CALL, REPLY]);
    const cross = crossConflicts(analysis.items);
    expect(
      cross.some((item) => item.decisionKey === 'budget'),
    ).toBe(false);
    const budgets = analysis.items.filter(
      (item) =>
        item.label === 'confirmed' && item.decisionKey === 'budget',
    );
    expect(budgets).toHaveLength(1);
    expect(budgets[0]?.sourceId).toBe('reply');
    expect(budgets[0]?.resolvedByReply).toBe(true);
  });

  it('keeps every quote valid against the source it names', () => {
    const analysis = analyzeSources([EMAIL, CALL]);
    const sources = new Map(
      (analysis.sources ?? []).map((source) => [source.id, source.text]),
    );
    for (const item of analysis.items) {
      if (item.label === 'missing') continue;
      const text = sources.get(item.sourceId ?? '');
      expect(text, item.id).toBeDefined();
      expect(verifyQuote(text ?? '', item.quote as never), item.id).toBe(true);
    }
  });

  it('handles an empty source list without throwing', () => {
    const analysis = analyzeSources([]);
    expect(analysis.items).toEqual([]);
    expect(analysis.brief).toContain('To be confirmed');
  });

  it('does not flag an agreed budget written in different formats', () => {
    const items = detectCrossSourceConflicts([
      {
        source: { id: 'a', label: 'A', kind: 'email', text: 'Budget is ₹80,000.' },
        items: [
          {
            id: 'a:budget',
            label: 'confirmed',
            category: 'budget',
            decisionKey: 'budget',
            title: 'Budget',
            quote: { text: '₹80,000', start: 10, end: 17 },
            reason: '',
            source: 'rules',
            origin: 'request',
            sourceId: 'a',
            sourceLabel: 'A',
          },
        ],
      },
      {
        source: { id: 'b', label: 'B', kind: 'email', text: 'Budget is 80k.' },
        items: [
          {
            id: 'b:budget',
            label: 'confirmed',
            category: 'budget',
            decisionKey: 'budget',
            title: 'Budget',
            quote: { text: '80k', start: 10, end: 13 },
            reason: '',
            source: 'rules',
            origin: 'request',
            sourceId: 'b',
            sourceLabel: 'B',
          },
        ],
      },
    ]);
    expect(items).toEqual([]);
  });
});
