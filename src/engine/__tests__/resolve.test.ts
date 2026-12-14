import { describe, expect, it } from 'vitest';
import {
  BARE_APP_PLATFORM_MISSING_TEXT,
  BARE_APP_PLATFORM_QUESTION,
} from '../decisions';
import { resolveDecisions } from '../resolve';
import type { DecisionKey, Item, Label } from '../types';

function base(label: Label, overrides: Partial<Item> = {}): Item {
  return {
    id: `${label}-${overrides.decisionKey ?? 'none'}`,
    label,
    category: 'decision',
    title: 'Point',
    quote: label === 'missing' ? null : { text: 'quote', start: 0, end: 5 },
    reason: 'reason',
    source: 'rules',
    origin: 'request',
    ...overrides,
  };
}

function missingKeys(items: Item[]): DecisionKey[] {
  return items
    .filter((item) => item.label === 'missing' && item.decisionKey)
    .map((item) => item.decisionKey as DecisionKey);
}

describe('resolveDecisions', () => {
  it('creates one Missing item per unsettled decision', () => {
    const result = resolveDecisions([]);
    expect(result).toHaveLength(10);
    expect(result.every((item) => item.label === 'missing')).toBe(true);
    expect(result.every((item) => item.quote === null)).toBe(true);
    expect(result.every((item) => item.reason.length > 0)).toBe(true);
    expect(result.every((item) => item.suggestedQuestion?.length)).toBe(true);
  });

  it('does not create a Missing item for a decision settled by a Confirmed item', () => {
    const result = resolveDecisions([
      base('confirmed', {
        category: 'feature',
        decisionKey: 'features',
        title: 'Login',
        quote: { text: 'login', start: 0, end: 5 },
      }),
    ]);
    expect(missingKeys(result)).not.toContain('features');
    expect(result).toHaveLength(10);
  });

  it('lets an Unclear item represent the decision gap', () => {
    const result = resolveDecisions([
      base('unclear', {
        category: 'date',
        decisionKey: 'deadline',
        title: 'Timing wording',
      }),
    ]);
    expect(missingKeys(result)).not.toContain('deadline');
    expect(
      result.filter((item) => item.decisionKey === 'deadline'),
    ).toHaveLength(1);
    expect(result).toHaveLength(10);
  });

  it('keeps both a Confirmed item and an Unclear item for the same decision', () => {
    const result = resolveDecisions([
      base('confirmed', {
        category: 'feature',
        decisionKey: 'features',
        title: 'Login',
        quote: { text: 'login', start: 0, end: 5 },
      }),
      base('unclear', {
        category: 'feature',
        decisionKey: 'features',
        title: 'Scope wording',
        quote: { text: 'simple', start: 6, end: 12 },
      }),
    ]);
    expect(missingKeys(result)).not.toContain('features');
    expect(
      result.filter((item) => item.decisionKey === 'features'),
    ).toHaveLength(2);
  });

  it('removes an existing Missing item once the decision is settled', () => {
    const result = resolveDecisions([
      base('missing', { decisionKey: 'budget' }),
      base('confirmed', {
        category: 'budget',
        decisionKey: 'budget',
        title: 'Budget',
        quote: { text: '$5', start: 0, end: 2 },
      }),
    ]);
    expect(missingKeys(result)).not.toContain('budget');
    expect(result.filter((item) => item.decisionKey === 'budget')).toHaveLength(
      1,
    );
  });

  it('does not duplicate an existing Missing item', () => {
    const result = resolveDecisions([
      base('missing', {
        decisionKey: 'deadline',
        id: 'missing-deadline',
        reason: 'Custom reason.',
        suggestedQuestion: 'Custom question?',
      }),
    ]);
    const deadlines = result.filter(
      (item) => item.label === 'missing' && item.decisionKey === 'deadline',
    );
    expect(deadlines).toHaveLength(1);
    expect(deadlines[0]?.id).toBe('missing-deadline');
    expect(deadlines[0]?.reason).toBe('Custom reason.');
    expect(result).toHaveLength(10);
  });

  it('tailors the design question when a logo is explicitly excluded', () => {
    const result = resolveDecisions([
      base('confirmed', {
        category: 'constraint',
        title: 'Logo excluded',
        quote: { text: 'no logo', start: 0, end: 7 },
      }),
    ]);
    const design = result.find(
      (item) =>
        item.label === 'missing' && item.decisionKey === 'design_branding',
    );
    expect(design?.suggestedQuestion).toBe(
      'You ruled out a logo. What brand colours, fonts or visual references should be used, and is design included?',
    );
  });

  it('tailors the platform question when the deliverable is a bare app', () => {
    const result = resolveDecisions([
      base('confirmed', {
        category: 'deliverable',
        title: 'App',
        quote: { text: 'app', start: 0, end: 3 },
      }),
    ]);
    const platform = result.find(
      (item) =>
        item.label === 'missing' && item.decisionKey === 'platform_tech',
    );
    expect(platform?.suggestedQuestion).toBe(BARE_APP_PLATFORM_QUESTION);
    expect(platform?.reason).toBe(BARE_APP_PLATFORM_MISSING_TEXT);
  });

  it('uses the mobile platform question for a qualified app', () => {
    const result = resolveDecisions([
      base('confirmed', {
        category: 'deliverable',
        title: 'Mobile app',
        quote: { text: 'mobile app', start: 0, end: 10 },
      }),
    ]);
    const platform = result.find(
      (item) =>
        item.label === 'missing' && item.decisionKey === 'platform_tech',
    );
    expect(platform?.suggestedQuestion).toBe(
      'Which mobile platforms and operating system versions must the app support?',
    );
    expect(platform?.reason).toBe(
      'Not stated: the platform or technology to use.',
    );
  });

  it('uses the decision label and priority for generated Missing items', () => {
    const result = resolveDecisions([]);
    const budget = result.find((item) => item.decisionKey === 'budget');
    expect(budget?.title).toBe('Budget');
    expect(budget?.priority).toBe('high');
    expect(budget?.category).toBe('decision');
    expect(budget?.id).toBe('missing-budget');
    expect(budget?.source).toBe('rules');
    expect(budget?.origin).toBe('request');
    expect(budget?.reason).toBe('Not stated: a budget or price range.');
  });
});
