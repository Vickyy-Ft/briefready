import { describe, expect, it } from 'vitest';
import {
  DECISIONS,
  DECISION_BY_KEY,
  DECISION_ORDER,
  settlesDecision,
} from '../decisions';
import type { DecisionKey, Item } from '../types';

function item(overrides: Partial<Item>): Item {
  return {
    id: 'item',
    label: 'confirmed',
    category: 'deliverable',
    title: 'Item',
    quote: { text: 'quote', start: 0, end: 5 },
    reason: 'reason',
    source: 'rules',
    origin: 'request',
    ...overrides,
  };
}

describe('decision definitions', () => {
  it('defines the ten decisions in order', () => {
    expect(DECISIONS).toHaveLength(10);
    expect(DECISIONS.map((decision) => decision.key)).toEqual([
      'pages_screens',
      'features',
      'content_provider',
      'design_branding',
      'platform_tech',
      'deadline',
      'budget',
      'revisions',
      'definition_of_done',
      'hosting_maintenance',
    ]);
  });

  it('has unique labels, questions and a complete priority', () => {
    expect(new Set(DECISIONS.map((decision) => decision.label)).size).toBe(10);
    for (const decision of DECISIONS) {
      expect(decision.question.trim().length).toBeGreaterThan(0);
      expect(['high', 'medium', 'low']).toContain(decision.priority);
      expect(decision.missingText.startsWith('Not stated:')).toBe(true);
      expect(DECISION_BY_KEY[decision.key]).toBe(decision);
      expect(DECISION_ORDER[decision.key]).toBe(
        DECISIONS.findIndex((entry) => entry.key === decision.key),
      );
    }
  });

  it('settles only confirmed items', () => {
    expect(
      settlesDecision(
        item({ category: 'feature', decisionKey: 'features' }),
        'features',
      ),
    ).toBe(true);
    expect(
      settlesDecision(
        item({
          label: 'unclear',
          category: 'feature',
          decisionKey: 'features',
        }),
        'features',
      ),
    ).toBe(false);
  });

  const settling: Array<[DecisionKey, Partial<Item>]> = [
    [
      'pages_screens',
      {
        category: 'quantity',
        title: 'Page count',
        decisionKey: 'pages_screens',
      },
    ],
    ['features', { category: 'feature', decisionKey: 'features' }],
    [
      'content_provider',
      {
        category: 'responsibility',
        quote: { text: 'We will send the photos', start: 0, end: 23 },
        decisionKey: 'content_provider',
      },
    ],
    [
      'design_branding',
      {
        category: 'constraint',
        decisionKey: 'design_branding',
      },
    ],
    ['platform_tech', { category: 'platform', decisionKey: 'platform_tech' }],
    ['deadline', { category: 'date', decisionKey: 'deadline' }],
    ['budget', { category: 'budget', decisionKey: 'budget' }],
    [
      'revisions',
      {
        category: 'quantity',
        title: 'Revision rounds',
        decisionKey: 'revisions',
      },
    ],
    [
      'definition_of_done',
      {
        category: 'decision',
        decisionKey: 'definition_of_done',
      },
    ],
    [
      'hosting_maintenance',
      {
        category: 'constraint',
        decisionKey: 'hosting_maintenance',
      },
    ],
  ];

  for (const [key, overrides] of settling) {
    it(`settles ${key}`, () => {
      expect(settlesDecision(item(overrides), key)).toBe(true);
    });
  }

  it('does not settle a decision from an unrelated confirmed item', () => {
    expect(
      settlesDecision(item({ category: 'deliverable' }), 'pages_screens'),
    ).toBe(false);
  });
});
