import { describe, expect, it } from 'vitest';
import { analyze } from '../analyze';
import { settlesDecision } from '../decisions';
import type { DecisionKey } from '../types';
import { FIXTURES } from '../fixtures';

function missingDecisions(analysis: ReturnType<typeof analyze>): DecisionKey[] {
  return analysis.items
    .filter((item) => item.label === 'missing' && item.decisionKey)
    .map((item) => item.decisionKey as DecisionKey);
}

function isSettled(
  analysis: ReturnType<typeof analyze>,
  key: DecisionKey,
): boolean {
  return analysis.items.some(
    (item) => item.label === 'confirmed' && settlesDecision(item, key),
  );
}

describe('fixtures', () => {
  for (const fixture of FIXTURES) {
    describe(fixture.id, () => {
      const analysis = analyze(fixture.text);

      it('has the expected confirmation titles', () => {
        const titles = analysis.items
          .filter((item) => item.label === 'confirmed')
          .map((item) => item.title);
        for (const title of fixture.expected.confirmedTitles ?? []) {
          expect(titles).toContain(title);
        }
      });

      it('has the expected unclear quotes', () => {
        const quotes = analysis.items
          .filter((item) => item.label === 'unclear')
          .map((item) => item.quote?.text);
        for (const quote of fixture.expected.unclearQuotes ?? []) {
          expect(quotes).toContain(quote);
        }
      });

      it('has the expected missing and settled decisions', () => {
        if (fixture.expected.missingDecisions) {
          expect(new Set(missingDecisions(analysis))).toEqual(
            new Set(fixture.expected.missingDecisions),
          );
        }
        for (const key of fixture.expected.settledDecisions ?? []) {
          expect(isSettled(analysis, key), `${key} should be settled`).toBe(
            true,
          );
        }
      });

      it('has the expected stats', () => {
        if (fixture.expected.stats) {
          expect(analysis.stats).toEqual(fixture.expected.stats);
        }
      });

      it('detects the expected conflicts', () => {
        for (const type of fixture.expected.conflictTypes ?? []) {
          expect(
            analysis.items.some(
              (item) => item.category === 'conflict' && item.id.includes(type),
            ),
          ).toBe(true);
        }
      });
    });
  }

  it('uses exactly 6,000 characters for the long fixture', () => {
    const longFixture = FIXTURES.find(
      (fixture) => fixture.id === 'long-request',
    );
    expect(longFixture?.text).toHaveLength(6_000);
  });
});
