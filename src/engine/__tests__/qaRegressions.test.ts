import { describe, expect, it } from 'vitest';
import { analyze } from '../analyze';
import { analyzeSources } from '../sources';
import { getDecisionCoverage } from '../../lib/coverage';
import { canonicalMoney } from '../valueCompare';
import { verifyQuote } from '../verify';

describe('QA interpretation regressions', () => {
  it.each([
    'No login, payments or analytics are needed.',
    'No login, payments and analytics are required.',
    'No login, payments, search, chat, booking or analytics are needed.',
    'Login, payments and analytics are not needed.',
  ])('keeps exclusions out of confirmed features: %s', (request) => {
    const result = analyze(`Build a website. ${request}`);
    expect(
      result.items.filter(
        (item) => item.label === 'confirmed' && item.category === 'feature',
      ),
    ).toEqual([]);
    expect(
      result.items.some((item) => item.title === 'Analytics excluded'),
    ).toBe(true);
    expect(result.brief.split('## Features')[1]?.split('## ')[0]).not.toContain(
      'analytics',
    );
  });

  it.each([
    'No login, but analytics are needed.',
    'No login or payments, but analytics are required.',
    'No login; analytics are needed.',
    'No login, analytics is required.',
  ])('keeps an independently requested feature: %s', (request) => {
    expect(
      analyze(request).items.some(
        (item) => item.title === 'Analytics' && item.label === 'confirmed',
      ),
    ).toBe(true);
  });

  it.each([
    ['between $3000 and $5000', 3000, 5000],
    ['between 3000 and 5000 USD', 3000, 5000],
    ['between INR 3000 and INR 5000', 3000, 5000],
    ['between ₹30k and ₹50k', 30000, 50000],
  ])('preserves the explicit budget range %s', (range, min, max) => {
    const input = `Build a website. Budget is ${range}.`;
    const result = analyze(input);
    expect(result.items.filter((item) => item.category === 'conflict')).toEqual(
      [],
    );
    const budgets = result.items.filter(
      (item) => item.category === 'budget' && item.label === 'confirmed',
    );
    expect(budgets).toHaveLength(1);
    expect(budgets[0]?.quote?.text).toBe(range);
    expect(canonicalMoney(budgets[0]!.quote!.text)).toMatchObject({ min, max });
    expect(verifyQuote(input, budgets[0]!.quote!)).toBe(true);
    expect(
      getDecisionCoverage(result.items).find((row) => row.key === 'budget')
        ?.status,
    ).toBe('settled');
  });

  it('does not treat a nearby page range as a second budget', () => {
    const result = analyze('Budget is $5000. We need between 3 and 5 pages.');
    expect(
      result.items.filter(
        (item) => item.category === 'budget' && item.label === 'confirmed',
      ),
    ).toHaveLength(1);
    expect(result.items.some((item) => item.title === 'Budget conflict')).toBe(
      false,
    );
  });

  it('still flags distinct budget commitments', () => {
    const result = analyze(
      'Build a website. Budget is $3000 and the budget is $5000.',
    );
    expect(result.items.some((item) => item.title === 'Budget conflict')).toBe(
      true,
    );
  });

  it('compares a range against another source rather than ignoring conflicts', () => {
    const result = analyzeSources([
      {
        id: 'email',
        label: 'Email',
        kind: 'email',
        text: 'Build a website. Budget is between $3000 and $5000.',
      },
      { id: 'call', label: 'Call', kind: 'call', text: 'The budget is $8000.' },
    ]);
    expect(result.items.some((item) => item.title === 'Budget conflict')).toBe(
      true,
    );
  });

  it.each([
    '31 February 2027',
    'February 31, 2027',
    '29 February 2027',
    '29 February 2100',
    '29 February 1900',
    '31 April 2027',
    '2027-02-31',
    '2027-13-10',
    '31/02/2027',
    '02/31/2027',
    '00/03/2027',
  ])('asks for a valid deadline instead of confirming %s', (date) => {
    const input = `Build a website. The deadline is ${date}.`;
    const result = analyze(input);
    const deadlines = result.items.filter((item) => item.category === 'date');
    expect(deadlines).toHaveLength(1);
    expect(deadlines[0]?.label).toBe('unclear');
    expect(verifyQuote(input, deadlines[0]!.quote!)).toBe(true);
    expect(result.brief.split('## Timeline')[1]?.split('## ')[0]).not.toContain(
      date,
    );
    expect(
      getDecisionCoverage(result.items).find((row) => row.key === 'deadline')
        ?.status,
    ).toBe('unclear');
    expect(
      result.questions.some((question) => /calendar date/.test(question.text)),
    ).toBe(true);
  });

  it.each([
    '29 February 2028',
    '29 February 2000',
    '29 February',
    '2028-02-29',
    '15/03/2027',
    '03/15/2027',
    '04/05/2027',
    'in March',
    'before Diwali',
  ])('preserves valid or partial dates: %s', (date) => {
    expect(
      analyze(`The deadline is ${date}.`).items.some(
        (item) => item.category === 'date' && item.label === 'confirmed',
      ),
    ).toBe(true);
  });
});
