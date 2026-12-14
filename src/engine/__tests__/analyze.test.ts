import { describe, expect, it } from 'vitest';
import {
  analyze,
  analyzeWithReply,
  finalizeAnalysis,
  itemQuoteIsValid,
  REPLY_SEPARATOR,
} from '../analyze';
import {
  BARE_APP_PLATFORM_MISSING_TEXT,
  BARE_APP_PLATFORM_QUESTION,
} from '../decisions';
import { verifyQuote } from '../verify';
import type { Item } from '../types';

const ORIGINAL = 'Build a modern website quickly';

describe('analyze', () => {
  it('returns a complete analysis with consistent stats', () => {
    const analysis = analyze(ORIGINAL);
    expect(analysis.input).toBe(ORIGINAL);
    expect(
      analysis.stats.confirmed +
        analysis.stats.unclear +
        analysis.stats.missing,
    ).toBe(analysis.items.length);
    for (const label of ['confirmed', 'unclear', 'missing'] as const) {
      expect(analysis.stats[label]).toBe(
        analysis.items.filter((item) => item.label === label).length,
      );
    }
    expect(analysis.brief).toContain('# Project brief (draft)');
    expect(analysis.checklist.length).toBeGreaterThan(0);
    expect(analysis.questions.length).toBeGreaterThan(0);
  });

  it('sorts items Confirmed, then Unclear, then Missing', () => {
    const labels = analyze(ORIGINAL).items.map((item) => item.label);
    const order = { confirmed: 0, unclear: 1, missing: 2 };
    for (let index = 1; index < labels.length; index += 1) {
      const previous = labels[index - 1];
      const current = labels[index];
      if (!previous || !current) continue;
      expect(order[previous]).toBeLessThanOrEqual(order[current]);
    }
  });

  it('gives every item a unique id', () => {
    const items = analyze(
      'Build a website with login, payments, a contact form, search and booking.',
    ).items;
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
  });

  it('is deterministic', () => {
    expect(analyze(ORIGINAL)).toEqual(analyze(ORIGINAL));
  });

  it('only builds quotes that pass verification', () => {
    const analysis = analyze(ORIGINAL);
    for (const item of analysis.items) {
      if (item.label === 'missing') {
        expect(item.quote).toBeNull();
      } else {
        expect(item.quote).not.toBeNull();
        expect(
          verifyQuote(analysis.input, item.quote as NonNullable<Item['quote']>),
        ).toBe(true);
      }
    }
  });

  it('supports the source-quote brief option', () => {
    const plain = analyze(ORIGINAL);
    const referenced = analyze(ORIGINAL, { showSourceQuotes: true });
    expect(plain.brief).not.toContain('(from request:');
    expect(referenced.brief).toContain('(from request:');
  });

  it('handles an empty request without inventing anything', () => {
    const analysis = analyze('');
    expect(analysis.stats).toEqual({
      confirmed: 0,
      unclear: 0,
      missing: 10,
    });
    expect(analysis.items.every((item) => item.label === 'missing')).toBe(true);
    expect(analysis.questions).toHaveLength(10);
  });

  it('asks whether a bare app is mobile, web or both', () => {
    const analysis = analyze('Build an app');
    const platform = analysis.items.find(
      (item) =>
        item.label === 'missing' && item.decisionKey === 'platform_tech',
    );
    expect(platform?.reason).toBe(BARE_APP_PLATFORM_MISSING_TEXT);
    expect(
      analysis.questions.find((question) => question.itemId === platform?.id)
        ?.text,
    ).toBe(BARE_APP_PLATFORM_QUESTION);
  });

  it('uses the mobile platform question for a mobile app', () => {
    const analysis = analyze('Build a mobile app');
    const platform = analysis.items.find(
      (item) =>
        item.label === 'missing' && item.decisionKey === 'platform_tech',
    );
    expect(platform?.reason).toBe(
      'Not stated: the platform or technology to use.',
    );
    expect(
      analysis.questions.find((question) => question.itemId === platform?.id)
        ?.text,
    ).toBe(
      'Which mobile platforms and operating system versions must the app support?',
    );
  });

  it('drops an unverifiable item before display and still resolves decisions', () => {
    const input = 'Build a website';
    const fake: Item = {
      id: 'fake',
      label: 'confirmed',
      category: 'feature',
      decisionKey: 'features',
      title: 'Fake',
      quote: { text: 'invented feature', start: 0, end: 15 },
      reason: 'reason',
      source: 'ai',
      origin: 'request',
    };
    const real: Item = {
      ...fake,
      id: 'real',
      category: 'deliverable',
      decisionKey: undefined,
      title: 'Website',
      quote: {
        text: 'website',
        start: input.indexOf('website'),
        end: input.length,
      },
    };

    const analysis = finalizeAnalysis(input, [fake, real]);
    expect(analysis.items.some((item) => item.id === 'fake')).toBe(false);
    expect(analysis.items.some((item) => item.id === 'missing-features')).toBe(
      true,
    );
    expect(analysis.items.some((item) => item.id === 'real')).toBe(true);
  });

  it('reports whether an item quote is valid', () => {
    const analysis = analyze(ORIGINAL);
    for (const item of analysis.items) {
      expect(itemQuoteIsValid(analysis.input, item)).toBe(true);
    }
    expect(
      itemQuoteIsValid(ORIGINAL, {
        ...analysis.items[0]!,
        quote: { text: 'wrong', start: 0, end: 5 },
      }),
    ).toBe(false);
  });
});

describe('analyzeWithReply', () => {
  const REPLY =
    'The deadline is 15 March 2027. Budget is ₹40,000. Pages: Home, About, Contact. We will send the photos.';

  it('joins the request and reply with a tracked separator', () => {
    const updated = analyzeWithReply(ORIGINAL, REPLY);
    expect(updated.input).toBe(`${ORIGINAL}${REPLY_SEPARATOR}${REPLY}`);
    expect(updated.input).toContain(REPLY);
  });

  it('turns a Missing decision into a reply-sourced Confirmed item', () => {
    const updated = analyzeWithReply(ORIGINAL, REPLY);
    const deadline = updated.items.find(
      (item) => item.label === 'confirmed' && item.decisionKey === 'deadline',
    );
    expect(deadline?.origin).toBe('reply');
    expect(deadline?.resolvedByReply).toBe(true);
    expect(deadline?.quote?.text).toBe('15 March 2027');
    expect(updated.brief).toContain('"15 March 2027"');
  });

  it('removes the stale Unclear item once the reply answers the decision', () => {
    const updated = analyzeWithReply(ORIGINAL, REPLY);
    expect(updated.items.some((item) => item.quote?.text === 'quickly')).toBe(
      false,
    );
    expect(
      updated.questions.some((question) => question.text.includes('quickly')),
    ).toBe(false);
  });

  it('marks each newly settled decision resolvedByReply', () => {
    const updated = analyzeWithReply(ORIGINAL, REPLY);
    for (const key of ['deadline', 'budget', 'pages_screens'] as const) {
      const confirmed = updated.items.find(
        (item) => item.label === 'confirmed' && item.decisionKey === key,
      );
      expect(confirmed?.resolvedByReply, key).toBe(true);
    }
  });

  it('keeps original items marked as request-sourced', () => {
    const updated = analyzeWithReply(ORIGINAL, REPLY);
    const website = updated.items.find(
      (item) => item.label === 'confirmed' && item.title === 'Website',
    );
    expect(website?.origin).toBe('request');
  });

  it('leaves an unanswered Unclear item in place', () => {
    const updated = analyzeWithReply(ORIGINAL, REPLY);
    const modern = updated.items.find((item) => item.quote?.text === 'modern');
    expect(modern?.label).toBe('unclear');
    expect(modern?.origin).toBe('request');
  });

  it('resolves a page decision from a reply quantity', () => {
    const updated = analyzeWithReply('Build a website', 'It needs five pages.');
    const pages = updated.items.find(
      (item) =>
        item.label === 'confirmed' && item.decisionKey === 'pages_screens',
    );
    expect(pages?.quote?.text).toBe('five pages');
    expect(pages?.resolvedByReply).toBe(true);
  });

  it('resolves design and removes the stale style wording', () => {
    const updated = analyzeWithReply(
      'Build a modern website',
      'Use our logo and brand colours.',
    );
    expect(updated.items.some((item) => item.quote?.text === 'modern')).toBe(
      false,
    );
    expect(
      updated.items.some(
        (item) =>
          item.decisionKey === 'design_branding' && item.label === 'confirmed',
      ),
    ).toBe(true);
  });

  it('keeps unresolved siblings in the same decision after a partial reply', () => {
    const original = 'Build a website. Maybe login. Maybe online payments.';
    const before = analyze(original);
    expect(
      before.items.filter(
        (item) => item.label === 'unclear' && item.decisionKey === 'features',
      ),
    ).toHaveLength(2);

    const updated = analyzeWithReply(original, 'Please include login.');

    expect(
      updated.items.some(
        (item) =>
          item.label === 'unclear' &&
          /online payments/i.test(item.quote?.text ?? ''),
      ),
    ).toBe(true);
    expect(
      updated.questions.some((question) =>
        /online payments/i.test(question.text),
      ),
    ).toBe(true);
  });

  it('does not remove an unrelated feature when the reply adds a new one', () => {
    const updated = analyzeWithReply(
      'Build a website. Maybe online payments.',
      'Please include login.',
    );

    expect(
      updated.items.some(
        (item) =>
          item.label === 'unclear' &&
          /online payments/i.test(item.quote?.text ?? ''),
      ),
    ).toBe(true);
    expect(
      updated.items.some(
        (item) =>
          item.label === 'confirmed' &&
          item.title === 'Login' &&
          item.origin === 'reply',
      ),
    ).toBe(true);
  });

  it('removes the matching sibling rather than the first feature', () => {
    const updated = analyzeWithReply(
      'Build a website. Maybe login. Maybe online payments.',
      'Please include online payments.',
    );

    expect(
      updated.items.some(
        (item) =>
          item.label === 'unclear' && /login/i.test(item.quote?.text ?? ''),
      ),
    ).toBe(true);
    expect(
      updated.items.some(
        (item) =>
          item.label === 'confirmed' &&
          item.title === 'Payments' &&
          item.origin === 'reply',
      ),
    ).toBe(true);
  });

  it('does not remove unresolved items when the reply adds nothing', () => {
    const before = analyze(ORIGINAL);
    const after = analyzeWithReply(ORIGINAL, 'Thanks, sounds good!');
    expect(after.stats).toEqual(before.stats);
  });

  it('returns the original analysis for an empty reply', () => {
    expect(analyzeWithReply(ORIGINAL, '   ')).toEqual(analyze(ORIGINAL));
  });

  it('keeps every combined quote verifiable', () => {
    const updated = analyzeWithReply(ORIGINAL, REPLY);
    for (const item of updated.items) {
      if (item.quote) {
        expect(verifyQuote(updated.input, item.quote)).toBe(true);
      }
    }
  });

  it('clears a single-source page conflict when the reply settles the count', () => {
    const original =
      'Build a single page website. Pages: Home, About, Contact.';
    const before = analyze(original);
    expect(
      before.items.some(
        (item) =>
          item.category === 'conflict' && item.decisionKey === 'pages_screens',
      ),
    ).toBe(true);

    const after = analyzeWithReply(original, 'We need 3 pages.');

    expect(
      after.items.some(
        (item) =>
          item.category === 'conflict' && item.decisionKey === 'pages_screens',
      ),
    ).toBe(false);
    expect(
      after.items.some(
        (item) =>
          item.quote !== undefined &&
          item.quote !== null &&
          item.quote.start < original.length &&
          item.label === 'confirmed' &&
          item.decisionKey === 'pages_screens' &&
          (item.quote.text.includes('single page') ||
            item.title === 'Page list'),
      ),
    ).toBe(false);
    expect(after.brief).toContain('3 pages');
  });

  it('lets a negative reply replace the request-side payment feature', () => {
    const original = 'Build a website. Accept UPI and cards.';
    const after = analyzeWithReply(original, 'No online payments.');

    expect(
      after.items.some(
        (item) =>
          item.label === 'confirmed' &&
          item.category === 'feature' &&
          /UPI|Card payments/i.test(item.title),
      ),
    ).toBe(false);
    expect(
      after.items.some(
        (item) =>
          item.label === 'confirmed' &&
          item.title === 'Payments excluded' &&
          item.quote?.start !== undefined &&
          item.quote.start > original.length,
      ),
    ).toBe(true);
  });
});
