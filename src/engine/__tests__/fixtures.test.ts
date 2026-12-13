import { describe, expect, it } from 'vitest';
import { analyze } from '../analyze';
import { generateBrief } from '../brief';
import { conflictedDecisionKeys } from '../conflictState';
import { settlesDecision } from '../decisions';
import type { DecisionKey, Item } from '../types';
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

function isConfirmed(item: Item): boolean {
  return item.label === 'confirmed' && item.quote !== null;
}

const SECTION_FILTERS: Array<[string, (item: Item) => boolean]> = [
  ['Overview', (item) => item.category === 'deliverable'],
  ['Deliverables', (item) => item.category === 'deliverable'],
  ['Scope details', (item) => item.category === 'quantity'],
  ['Features', (item) => item.category === 'feature'],
  [
    'Platform and constraints',
    (item) => item.category === 'platform' || item.category === 'constraint',
  ],
  ['Timeline', (item) => item.category === 'date'],
  ['Responsibilities', (item) => item.category === 'responsibility'],
  ['Budget', (item) => item.category === 'budget'],
  [
    'Definition of done',
    (item) =>
      item.category === 'decision' && item.decisionKey === 'definition_of_done',
  ],
];

function sectionBody(brief: string, heading: string): string[] {
  const lines = brief.split('\n');
  const headingIndex = lines.indexOf(`## ${heading}`);
  if (headingIndex === -1) return [];

  const body: string[] = [];
  for (const line of lines.slice(headingIndex + 1)) {
    if (line.startsWith('## ')) break;
    if (line.trim().length === 0) continue;
    body.push(line);
  }
  return body;
}

function quotedTexts(line: string): string[] {
  return [...line.matchAll(/"([^"]*)"/g)].map((match) => match[1] ?? '');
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

      it('anchors every quote to the exact input text', () => {
        for (const item of analysis.items) {
          const quotes = [
            ...(item.quote ? [item.quote] : []),
            ...(item.relatedQuotes ?? []),
          ];
          for (const quote of quotes) {
            expect(
              fixture.text.slice(quote.start, quote.end),
              `${item.id}: ${quote.text}`,
            ).toBe(quote.text);
          }
        }
      });

      it('fills only from Confirmed quotes and marks empty fields To be confirmed', () => {
        const brief = generateBrief(analysis.items);
        const conflicted = conflictedDecisionKeys(analysis.items);
        const usable = analysis.items.filter(
          (item) =>
            isConfirmed(item) &&
            !(item.decisionKey && conflicted.has(item.decisionKey)),
        );
        const confirmedQuotes = new Set(usable.map((item) => item.quote!.text));

        for (const [heading, matches] of SECTION_FILTERS) {
          const body = sectionBody(brief, heading);
          const hasConfirmed = usable.some((item) => matches(item));

          if (!hasConfirmed) {
            const placeholder =
              heading === 'Overview'
                ? 'Project type: To be confirmed'
                : 'To be confirmed';
            expect(body, heading).toEqual([placeholder]);
            continue;
          }

          expect(body.length, heading).toBeGreaterThan(0);
          expect(body, heading).not.toContain('To be confirmed');
          for (const line of body) {
            const quoted = quotedTexts(line);
            expect(quoted.length, `${heading}: ${line}`).toBeGreaterThan(0);
            for (const text of quoted) {
              expect(confirmedQuotes.has(text), `${heading}: ${text}`).toBe(
                true,
              );
            }
          }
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

  it('keeps the over-limit fixture above 6,000 characters', () => {
    const overLimit = FIXTURES.find((fixture) => fixture.id === 'over-limit');
    expect(overLimit?.text.length).toBeGreaterThan(6_000);
  });

  it('keeps symbols and blank-line offsets exact in the portfolio fixture', () => {
    const portfolio = FIXTURES.find(
      (fixture) => fixture.id === 'portfolio-symbols',
    );
    expect(portfolio?.text).toBe(
      'Need a portfolio site.\n\nPlease use React & Tailwind — must load fast!',
    );
    if (!portfolio) return;

    const analysis = analyze(portfolio.text);
    const blankLine = portfolio.text.indexOf('\n\n');
    const deliverable = analysis.items.find(
      (item) => item.quote?.text === 'portfolio',
    );
    const react = analysis.items.find((item) => item.quote?.text === 'React');
    const fast = analysis.items.find((item) => item.quote?.text === 'fast');

    expect(deliverable?.quote).toBeDefined();
    expect(react?.quote).toBeDefined();
    expect(fast?.quote).toBeDefined();
    expect(deliverable!.quote!.start).toBeLessThan(blankLine);
    expect(react!.quote!.start).toBeGreaterThan(blankLine);
    expect(fast!.quote!.start).toBeGreaterThan(blankLine);
    for (const item of [deliverable, react, fast]) {
      expect(portfolio.text.slice(item!.quote!.start, item!.quote!.end)).toBe(
        item!.quote!.text,
      );
    }
  });
});
