import { describe, expect, it } from 'vitest';
import { analyze, analyzeSources } from '../index';
import { getDecisionCoverage } from '../../lib/coverage';
import { reviewKey, reviewAnalysis } from '../review';

describe('requests outside the example presets', () => {
  it('separates exclusions and future scope', () => {
    const result = analyze(
      "Build a modern e-commerce website with five pages. We don't need login or online payments. We may add a chatbot later. Our budget is ₹50,000.",
    );
    expect(
      result.items.filter((item) => item.title.endsWith(' excluded')),
    ).toHaveLength(2);
    expect(result.brief).toContain('## Future considerations');
    expect(
      result.checklist.some((row) => /chatbot|login|payments/i.test(row.text)),
    ).toBe(false);
  });
  it('carries a correction into a single clarification', () => {
    const result = analyze('Need 5 pages. Actually, make it 8 pages.');
    expect(
      result.items
        .filter((i) => i.decisionKey === 'pages_screens')
        .map((i) => i.label),
    ).toEqual(['unclear']);
    expect(result.checklist.some((row) => row.confirmed)).toBe(false);
  });
  it('uses applicable decisions for creative briefs', () => {
    const result = analyze('Build a logo for my bakery');
    expect(result.questions.map((q) => q.text).join(' ')).toMatch(/concepts/);
    expect(
      getDecisionCoverage(result.items).map((row) => row.key),
    ).not.toContain('hosting_maintenance');
  });
  it('asks for an exact relative date', () =>
    expect(
      analyze('Complete it before next Friday').items.find(
        (i) => i.decisionKey === 'deadline',
      )?.label,
    ).toBe('unclear'));
  it('keeps the latest budget through an unrelated later reply', () => {
    const result = analyzeSources(
      ['Website. Budget $5000.', 'Budget $3000.', '5 pages.'].map(
        (text, index) => ({
          text,
          id: String(index),
          label: 'Source ' + index,
          kind: index ? 'reply' : 'email',
        }),
      ),
    );
    expect(result.brief).toContain('3000');
    expect(result.brief).not.toContain('5000');
  });
  it('preserves evidence and supports undoing a user verification', () => {
    const result = analyze('Build a website');
    const missing = result.items.find((i) => i.decisionKey === 'budget')!;
    const reviewed = reviewAnalysis(
      result,
      {
        [reviewKey(missing)]: { status: 'confirmed', text: '₹50,000 approved' },
      },
      false,
    );
    expect(reviewed.brief).toContain('₹50,000 approved');
    expect(
      getDecisionCoverage(reviewed.items).find((row) => row.key === 'budget')
        ?.status,
    ).toBe('settled');
    expect(reviewAnalysis(reviewed, {}, false).questions).toEqual(
      result.questions,
    );
  });
  it('keeps verification keys consistent when transitioning from one to multiple sources', () => {
    const single = analyze('Build a website.');
    const deliverable = single.items.find(
      (item) => item.category === 'deliverable',
    )!;
    const multi = analyzeSources([
      {
        id: 'source-request',
        label: 'Client request',
        kind: 'email',
        text: 'Build a website.',
      },
      {
        id: 'reply-1',
        label: 'Client reply 1',
        kind: 'reply',
        text: 'Budget is ₹50,000.',
      },
    ]);
    const multiDeliverable = multi.items.find(
      (item) => item.category === 'deliverable',
    )!;
    expect(reviewKey(multiDeliverable)).toBe(reviewKey(deliverable));
  });
});
