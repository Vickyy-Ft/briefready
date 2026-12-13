import { describe, expect, it } from 'vitest';
import { analyze } from '../analyze';
import { detectConflicts } from '../conflicts';
import { extractAllItems } from '../extract';
import { verifyQuote } from '../verify';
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
});
