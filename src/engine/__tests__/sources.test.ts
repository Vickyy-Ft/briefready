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
import { getDecisionCoverage } from '../../lib/coverage';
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
    expect(cross.some((item) => item.decisionKey === 'budget')).toBe(false);
    const budgets = analysis.items.filter(
      (item) => item.label === 'confirmed' && item.decisionKey === 'budget',
    );
    expect(budgets).toHaveLength(1);
    expect(budgets[0]?.sourceId).toBe('reply');
    expect(budgets[0]?.resolvedByReply).toBe(true);
  });

  it('keeps unrelated feature questions when a reply answers one feature', () => {
    const first: SourceInput = {
      id: 'first',
      label: 'Client email',
      kind: 'email',
      text: 'Build a website. Maybe login.',
    };
    const second: SourceInput = {
      id: 'second',
      label: 'Call notes',
      kind: 'call',
      text: 'Build a website. Maybe online payments.',
    };
    const reply: SourceInput = {
      id: 'reply',
      label: 'Client reply',
      kind: 'reply',
      text: 'Please include login.',
    };

    const analysis = analyzeSources([first, second, reply]);
    expect(
      analysis.items.some(
        (item) =>
          item.label === 'unclear' &&
          /online payments/i.test(item.quote?.text ?? ''),
      ),
    ).toBe(true);
    expect(
      analysis.items.some(
        (item) => item.label === 'unclear' && item.title === 'Login',
      ),
    ).toBe(false);
    expect(
      analysis.items.some(
        (item) =>
          item.label === 'confirmed' &&
          item.title === 'Login' &&
          item.sourceId === 'reply',
      ),
    ).toBe(true);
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

  it('never reports a conflicting decision as settled or as a confirmed fact', () => {
    const analysis = analyzeSources([EMAIL, CALL]);
    const filled = analysis.brief.split('## Needs clarification')[0] ?? '';
    const coverage = getDecisionCoverage(analysis.items);

    for (const key of [
      'budget',
      'deadline',
      'pages_screens',
      'platform_tech',
    ] as const) {
      expect(
        analysis.items.some(
          (item) => item.label === 'confirmed' && item.decisionKey === key,
        ),
        `${key} should still have evidence`,
      ).toBe(true);
      expect(coverage.find((row) => row.key === key)?.status).toBe('unclear');
    }

    expect(filled).not.toContain('₹80,000');
    expect(filled).not.toContain('₹1,20,000');
    expect(filled).not.toContain('5-page');
    expect(filled).not.toContain('8-page');
    expect(filled).not.toContain('15 March');
    expect(filled).not.toContain('15 April');
    expect(filled).not.toContain('WordPress');
    expect(filled).not.toContain('Shopify');

    expect(analysis.checklist.map((row) => row.text)).toEqual(
      expect.arrayContaining([
        'Budget: To be confirmed',
        'Deadline: To be confirmed',
        'Pages and screens: To be confirmed',
        'Platform: To be confirmed',
        'Features: To be confirmed',
      ]),
    );
    expect(
      analysis.checklist.some(
        (row) =>
          row.confirmed &&
          /₹80,000|₹1,20,000|15 March|15 April|WordPress|Shopify/.test(
            row.text,
          ),
      ),
    ).toBe(false);
    expect(analysis.brief).toContain('Budget conflict');
  });

  it('keeps uncontested feature siblings when one subject conflicts', () => {
    const email: SourceInput = {
      id: 'email',
      label: 'Client email',
      kind: 'email',
      text: 'Build a website with booking, contact form, analytics, search and login.',
    };
    const call: SourceInput = {
      id: 'call',
      label: 'Call notes',
      kind: 'call',
      text: 'No login for guests.',
    };

    const analysis = analyzeSources([email, call]);
    const features =
      analysis.brief.split('## Features')[1]?.split('## Platform')[0] ?? '';
    expect(features).toMatch(/"bookings?"/i);
    expect(features).toMatch(/contact form/i);
    expect(features).toMatch(/analytics/i);
    expect(features).toMatch(/search/i);
    expect(features).not.toMatch(/login/i);
    expect(
      getDecisionCoverage(analysis.items).find((row) => row.key === 'features')
        ?.status,
    ).toBe('unclear');
  });

  it('clears a polarity conflict when the reply answers the subject', () => {
    const email: SourceInput = {
      id: 'email',
      label: 'Client email',
      kind: 'email',
      text: 'Build a website. Accept UPI and cards.',
    };
    const call: SourceInput = {
      id: 'call',
      label: 'Call notes',
      kind: 'call',
      text: 'No online payments.',
    };
    const reply: SourceInput = {
      id: 'reply',
      label: 'Client reply',
      kind: 'reply',
      text: 'No online payments.',
    };

    const analysis = analyzeSources([email, call, reply]);
    expect(
      analysis.items.some(
        (item) =>
          item.category === 'conflict' &&
          item.decisionKey === 'features' &&
          /payment/i.test(item.title),
      ),
    ).toBe(false);
    expect(analysis.brief).not.toMatch(/\bUPI\b/);
    expect(analysis.brief).not.toMatch(/Card payments/);
    expect(
      analysis.items.some(
        (item) =>
          item.label === 'confirmed' &&
          item.title === 'Payments excluded' &&
          item.sourceId === 'reply',
      ),
    ).toBe(true);
  });

  it('clears a polarity conflict when the reply picks a positive answer', () => {
    const email: SourceInput = {
      id: 'email',
      label: 'Client email',
      kind: 'email',
      text: 'Build a website. Accept UPI and cards.',
    };
    const call: SourceInput = {
      id: 'call',
      label: 'Call notes',
      kind: 'call',
      text: 'No online payments.',
    };
    const reply: SourceInput = {
      id: 'reply',
      label: 'Client reply',
      kind: 'reply',
      text: 'Please include UPI payments.',
    };

    const analysis = analyzeSources([email, call, reply]);
    expect(
      analysis.items.some(
        (item) =>
          item.category === 'conflict' && item.decisionKey === 'features',
      ),
    ).toBe(false);
    expect(analysis.brief).not.toMatch(/No online payments/);
    expect(analysis.brief).toMatch(/UPI/);
  });

  it('does not raise a platform conflict for a complementary stack', () => {
    const email: SourceInput = {
      id: 'email',
      label: 'Client email',
      kind: 'email',
      text: 'Build a website. Use React.',
    };
    const call: SourceInput = {
      id: 'call',
      label: 'Call notes',
      kind: 'call',
      text: 'Deploy it on Vercel.',
    };

    const conflicts = crossConflicts(analyzeSources([email, call]).items);
    expect(conflicts.some((item) => item.decisionKey === 'platform_tech')).toBe(
      false,
    );
  });

  it('reads US and UK numeric dates without inventing a conflict', () => {
    const us: SourceInput = {
      id: 'us',
      label: 'US note',
      kind: 'email',
      text: 'Launch on 03/15/2027.',
    };
    const uk: SourceInput = {
      id: 'uk',
      label: 'UK note',
      kind: 'email',
      text: 'Launch on 15 March 2027.',
    };
    const ambiguous: SourceInput = {
      id: 'ambiguous',
      label: 'Ambiguous note',
      kind: 'email',
      text: 'Launch on 04/05/2027.',
    };
    const written: SourceInput = {
      id: 'written',
      label: 'Written note',
      kind: 'email',
      text: 'Launch on 5 April 2027.',
    };

    const direct = crossConflicts(analyzeSources([us, uk]).items);
    expect(direct.some((item) => item.decisionKey === 'deadline')).toBe(false);

    const ambiguousResult = crossConflicts(
      analyzeSources([ambiguous, written]).items,
    );
    expect(
      ambiguousResult.some((item) => item.decisionKey === 'deadline'),
    ).toBe(false);
  });

  it('flags different symbolic deadlines without a calendar date', () => {
    const monday: SourceInput = {
      id: 'monday',
      label: 'First note',
      kind: 'email',
      text: 'Launch by Monday.',
    };
    const friday: SourceInput = {
      id: 'friday',
      label: 'Second note',
      kind: 'email',
      text: 'Launch by Friday.',
    };

    const conflicts = crossConflicts(analyzeSources([monday, friday]).items);
    expect(conflicts.some((item) => item.decisionKey === 'deadline')).toBe(
      true,
    );
  });

  it('does not inherit a k suffix across a large leading amount', () => {
    const first: SourceInput = {
      id: 'first',
      label: 'First note',
      kind: 'email',
      text: 'Budget is ₹500 to ₹2k.',
    };
    const second: SourceInput = {
      id: 'second',
      label: 'Second note',
      kind: 'email',
      text: 'Budget is ₹1,50,000.',
    };

    const conflicts = crossConflicts(analyzeSources([first, second]).items);
    expect(conflicts.some((item) => item.decisionKey === 'budget')).toBe(true);
  });

  it('treats the same number in different currencies as a conflict', () => {
    const dollars: SourceInput = {
      id: 'dollars',
      label: 'Dollar quote',
      kind: 'email',
      text: 'Budget is $5,000.',
    };
    const rupees: SourceInput = {
      id: 'rupees',
      label: 'Rupee quote',
      kind: 'email',
      text: 'Budget is ₹5,000.',
    };

    const conflicts = crossConflicts(analyzeSources([dollars, rupees]).items);
    const budget = conflicts.find((item) => item.decisionKey === 'budget');
    expect(budget).toBeDefined();
    expect(budget?.reason).toContain('$5,000');
    expect(budget?.reason).toContain('₹5,000');
  });

  it('does not treat a missing year as a different deadline', () => {
    const shortDate: SourceInput = {
      id: 'short-date',
      label: 'First note',
      kind: 'email',
      text: 'Launch by 15 March.',
    };
    const longDate: SourceInput = {
      id: 'long-date',
      label: 'Second note',
      kind: 'email',
      text: 'Launch by 15 March 2027.',
    };

    const conflicts = crossConflicts(
      analyzeSources([shortDate, longDate]).items,
    );
    expect(conflicts.some((item) => item.decisionKey === 'deadline')).toBe(
      false,
    );
  });

  it('compares every stated value in a source, not just the first', () => {
    const first: SourceInput = {
      id: 'first',
      label: 'First note',
      kind: 'email',
      text: 'The budget is ₹80,000. A later budget is ₹1,20,000.',
    };
    const second: SourceInput = {
      id: 'second',
      label: 'Second note',
      kind: 'email',
      text: 'The budget is ₹80,000.',
    };

    const conflicts = crossConflicts(analyzeSources([first, second]).items);
    expect(conflicts.some((item) => item.decisionKey === 'budget')).toBe(true);
  });

  it('attributes a polarity conflict to the source that asked for it', () => {
    const negative: SourceInput = {
      id: 'negative',
      label: 'Call notes',
      kind: 'call',
      text: 'No online payments.',
    };
    const positive: SourceInput = {
      id: 'positive',
      label: 'Client email',
      kind: 'email',
      text: 'Accept UPI and cards.',
    };

    const conflict = analyzeSources([negative, positive]).items.find(
      (item) => item.category === 'conflict' && item.decisionKey === 'features',
    );
    expect(conflict?.reason).toContain(
      'Client email asks for online payments, while Call notes rules it out.',
    );
  });

  it('does not flag an agreed budget written in different formats', () => {
    const items = detectCrossSourceConflicts([
      {
        source: {
          id: 'a',
          label: 'A',
          kind: 'email',
          text: 'Budget is ₹80,000.',
        },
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
