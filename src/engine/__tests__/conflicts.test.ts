import { describe, expect, it } from 'vitest';
import { analyze, analyzeWithReply } from '../analyze';
import { detectConflicts } from '../conflicts';
import { extractAllItems } from '../extract';
import { verifyQuote } from '../verify';
import { buildAgentPrompt } from '../../lib/prompt';
import { getDecisionCoverage } from '../../lib/coverage';
import type { Item } from '../types';

function conflictsFor(input: string): Item[] {
  return analyze(input).items.filter((item) => item.category === 'conflict');
}

describe('detectConflicts', () => {
  it('finds urgency against a large scope', () => {
    const input =
      'Need a simple landing page ASAP with login, payments, admin panel, blog, chat and analytics';
    const items = conflictsFor(input);
    const conflict = items.find((item) => item.id.includes('urgency-scope'));

    expect(conflict?.label).toBe('unclear');
    expect(conflict?.priority).toBe('high');
    expect(conflict?.quote?.text).toBeTruthy();
    expect(conflict?.relatedQuotes?.length).toBeGreaterThanOrEqual(3);
    expect(conflict?.reason).toMatch(/timing|speed|fit/i);
    expect(conflict?.suggestedQuestion).toMatch(/which matters more/i);
  });

  it('finds a simple label against five or more features', () => {
    const input =
      'A simple app with login, sign-up, payments, search, booking and chat.';
    const conflict = conflictsFor(input).find((item) =>
      item.id.includes('simple-scope'),
    );
    expect(conflict?.reason).toContain('6 features');
    expect(conflict?.suggestedQuestion).toMatch(/which matters more/i);
  });

  it('finds minimal against five or more features', () => {
    const input =
      'A minimal app with login, sign-up, payments, search, booking and chat.';
    expect(
      conflictsFor(input).some((item) => item.id.includes('simple-scope')),
    ).toBe(true);
  });

  it('finds a single page against a larger page list', () => {
    const input = 'Single page website. Pages: Home, About, Contact.';
    const conflict = conflictsFor(input).find((item) =>
      item.id.includes('single-page'),
    );
    expect(conflict?.reason).toContain('3 pages');
    expect(conflict?.suggestedQuestion).toMatch(/which matters more/i);
  });

  it('finds a positive login claim against a negated one', () => {
    const input =
      'Build a website with login and user accounts. No login for guests.';
    expect(
      conflictsFor(input).some((item) =>
        item.id.includes('polarity-authentication'),
      ),
    ).toBe(true);
  });

  it('does not invent a conflict from a lone exclusion', () => {
    const input = 'Build a website without login';
    expect(conflictsFor(input)).toEqual([]);
  });

  it('finds a positive platform claim against a negated one', () => {
    const input = 'Use WordPress. Do not use WordPress on the checkout.';
    expect(
      conflictsFor(input).some((item) =>
        item.id.includes('polarity-wordpress'),
      ),
    ).toBe(true);
  });

  it('finds a stated budget in tension with a large feature list', () => {
    const input =
      'Budget is ₹20,000 but we need login, sign-up, payments, booking and chat.';
    const conflict = conflictsFor(input).find((item) =>
      item.id.includes('budget-scope'),
    );
    expect(conflict?.priority).toBe('high');
    expect(conflict?.reason).toMatch(/budget/i);
  });

  it('finds a low budget against five or more features', () => {
    const input =
      'Cheap app with login, sign-up, payments, search, booking and chat.';
    expect(
      conflictsFor(input).some((item) => item.id.includes('low-budget-scope')),
    ).toBe(true);
  });

  it('finds urgency from an in-N-days deadline when N is seven or less', () => {
    const input = 'Need a website, admin panel and blog in 5 days with login.';
    expect(
      conflictsFor(input).some((item) => item.id.includes('urgency-scope')),
    ).toBe(true);
  });

  it('does not treat a longer duration as urgent', () => {
    const input = 'Need a website, admin panel and blog in 10 days with login.';
    expect(
      conflictsFor(input).some((item) => item.id.includes('urgency-scope')),
    ).toBe(false);
  });

  it('does not create a conflict for a small scope', () => {
    const input =
      'Need a fast landing page with login, payments, chat and analytics.';
    expect(conflictsFor(input)).toEqual([]);
  });

  it('keeps every conflict quote and related quote verifiable', () => {
    const input =
      'Need a simple landing page ASAP with login, payments, admin panel, blog, chat and analytics';
    const extracted = extractAllItems(input);
    const conflicts = detectConflicts(input, extracted);

    expect(conflicts.length).toBeGreaterThan(0);
    for (const conflict of conflicts) {
      expect(
        verifyQuote(input, conflict.quote as NonNullable<Item['quote']>),
      ).toBe(true);
      for (const related of conflict.relatedQuotes ?? []) {
        expect(verifyQuote(input, related)).toBe(true);
      }
    }
  });

  it('flags conflicting page counts within a single request', () => {
    const result = analyze('Build a 5-page website. Actually make it 8 pages.');
    const conflict = result.items.find(
      (item) =>
        item.category === 'conflict' && item.decisionKey === 'pages_screens',
    );

    expect(conflict?.label).toBe('unclear');
    expect(conflict?.quote?.text).toContain('8 pages');
    expect(conflict?.relatedQuotes?.map((q) => q.text)).toContain('5-page');
    expect(
      getDecisionCoverage(result.items).find((row) => row.key === 'pages_screens')
        ?.status,
    ).toBe('unclear');
    expect(result.brief).toMatch(/## Scope details\nTo be confirmed/);
    expect(
      result.checklist.some(
        (row) => row.confirmed && /5-page|8 pages/i.test(row.text),
      ),
    ).toBe(false);
    const prompt = buildAgentPrompt({
      projectName: 'Bakery',
      goal: 'Build confirmed scope.',
      items: result.items,
      checklist: result.checklist,
      questions: result.questions,
    });
    const confirmedSection =
      prompt.split('## Confirmed requirements')[1]?.split('## Acceptance')[0] ??
      '';
    expect(confirmedSection).not.toMatch(/5-page|8 pages/);
    expect(prompt).toContain('## Unresolved — do not guess');
  });

  it('flags a revised budget within a single request', () => {
    const result = analyze('Budget is $5000. Revised budget is $3000.');
    const conflict = result.items.find(
      (item) => item.category === 'conflict' && item.decisionKey === 'budget',
    );

    expect(conflict?.label).toBe('unclear');
    expect(conflict?.quote?.text).toContain('$3000');
    expect(conflict?.relatedQuotes?.map((q) => q.text).join(' ')).toContain(
      '$5000',
    );
    expect(result.brief).toMatch(/## Budget\nTo be confirmed/);
    expect(
      result.checklist.some(
        (row) => row.confirmed && /5000|3000/.test(row.text),
      ),
    ).toBe(false);
  });

  it('flags two unlabelled dates and asks if they are separate milestones', () => {
    const result = analyze('Build a website by 15 March. Launch by 15 April.');
    const conflict = result.items.find(
      (item) => item.category === 'conflict' && item.decisionKey === 'deadline',
    );

    expect(conflict?.label).toBe('unclear');
    expect(conflict?.quote?.text).toContain('15 April');
    expect(conflict?.relatedQuotes?.map((q) => q.text)).toContain('15 March');
    expect(conflict?.suggestedQuestion).toMatch(/separate milestones/i);
    expect(result.brief).toMatch(/## Timeline\nTo be confirmed/);
    expect(
      result.checklist.some(
        (row) => row.confirmed && /15 March|15 April/.test(row.text),
      ),
    ).toBe(false);
  });

  it('distinguishes ranges, explicit phases and restated values from conflicts', () => {
    expect(
      conflictsFor('We need 5-10 pages. Budget is $5000 to $8000.'),
    ).toEqual([]);
    expect(
      conflictsFor('Phase 1 by 15 March. Phase 2 by 15 April.'),
    ).toEqual([]);
    expect(
      conflictsFor('Launch by 15 March (15/03). Budget is ₹80,000 (80k).'),
    ).toEqual([]);
  });

  it('clears a single-source revision conflict when a client reply settles it', () => {
    const updated = analyzeWithReply(
      'Build a 5-page website. Actually make it 8 pages.',
      'We need 6 pages.',
    );

    expect(
      updated.items.some(
        (item) =>
          item.category === 'conflict' && item.decisionKey === 'pages_screens',
      ),
    ).toBe(false);
    const pages = updated.items.find(
      (item) =>
        item.label === 'confirmed' && item.decisionKey === 'pages_screens',
    );
    expect(pages?.quote?.text).toBe('6 pages');
    expect(pages?.resolvedByReply).toBe(true);
    expect(updated.brief).toContain('"6 pages"');
  });
});
