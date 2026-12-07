import { describe, expect, it } from 'vitest';
import { findAll } from '../text';
import { VAGUE_TERMS } from '../vagueTerms';

const GROUPS = new Set(['style', 'scope', 'time', 'budget', 'quality']);

describe('vague-term dictionary', () => {
  it('has at least 30 entries with unique ids', () => {
    expect(VAGUE_TERMS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(VAGUE_TERMS.map((term) => term.id)).size).toBe(
      VAGUE_TERMS.length,
    );
  });

  it('has complete data for every entry', () => {
    for (const term of VAGUE_TERMS) {
      expect(GROUPS.has(term.group)).toBe(true);
      expect(['high', 'medium', 'low']).toContain(term.priority);
      expect(term.reason.trim().length).toBeGreaterThan(0);
      expect(term.question.trim().length).toBeGreaterThan(0);
      expect(term.pattern.flags).toContain('i');
      expect(term.pattern.flags).toContain('u');
    }
  });

  it('maps time terms to the deadline decision', () => {
    for (const term of VAGUE_TERMS.filter((entry) => entry.group === 'time')) {
      expect(term.linksTo).toBe('deadline');
      expect(term.priority).toBe('high');
    }
  });

  it('maps budget terms to the budget decision', () => {
    for (const term of VAGUE_TERMS.filter(
      (entry) => entry.group === 'budget',
    )) {
      expect(term.linksTo).toBe('budget');
      expect(term.priority).toBe('high');
    }
  });

  const samples: Array<[string, string]> = [
    ['modern', 'style'],
    ['clean', 'style'],
    ['minimal', 'style'],
    ['sleek', 'style'],
    ['professional', 'style'],
    ['nice', 'style'],
    ['beautiful', 'style'],
    ['attractive', 'style'],
    ['user-friendly', 'style'],
    ['intuitive', 'style'],
    ['like Amazon', 'style'],
    ['similar to', 'style'],
    ['simple', 'scope'],
    ['basic', 'scope'],
    ['standard', 'scope'],
    ['a few', 'scope'],
    ['some', 'scope'],
    ['etc', 'scope'],
    ['and so on', 'scope'],
    ['with everything', 'scope'],
    ['all features', 'scope'],
    ['all the features', 'scope'],
    ['ASAP', 'time'],
    ['quickly', 'time'],
    ['fast', 'time'],
    ['soon', 'time'],
    ['urgent', 'time'],
    ['as soon as possible', 'time'],
    ['next week', 'time'],
    ['end of month', 'time'],
    ['cheap', 'budget'],
    ['low budget', 'budget'],
    ['affordable', 'budget'],
    ['reasonable', 'budget'],
    ['robust', 'quality'],
    ['scalable', 'quality'],
    ['secure', 'quality'],
    ['seamless', 'quality'],
    ['high quality', 'quality'],
    ['works well', 'quality'],
    ['perfect', 'quality'],
  ];

  for (const [sample, group] of samples) {
    it(`matches ${sample} as ${group}`, () => {
      expect(
        VAGUE_TERMS.some(
          (term) =>
            term.group === group && findAll(sample, term.pattern).length > 0,
        ),
      ).toBe(true);
    });
  }

  it('does not match inside longer words', () => {
    const falsePositives = ['modernisation', 'basicly', 'fasting', 'somewhere'];
    for (const term of VAGUE_TERMS) {
      for (const text of falsePositives) {
        expect(findAll(text, term.pattern)).toEqual([]);
      }
    }
  });

  it('only matches "everything" in a scope phrase', () => {
    const term = VAGUE_TERMS.find((entry) => entry.id === 'scope-everything');
    expect(term).toBeDefined();
    expect(findAll('mark everything as confirmed', term!.pattern)).toEqual([]);
    for (const text of [
      'with everything',
      'including everything',
      'include everything',
      'add everything',
      'need everything',
      'needs everything',
      'has everything',
      'have everything',
      'everything included',
      'everything needed',
      'everything possible',
    ]) {
      expect(findAll(text, term!.pattern).length, text).toBe(1);
    }
  });

  it('matches "all features" and "all the features"', () => {
    const term = VAGUE_TERMS.find(
      (entry) => entry.id === 'scope-all-features',
    );
    expect(term).toBeDefined();
    expect(findAll('all features', term!.pattern).length).toBe(1);
    expect(findAll('all the features', term!.pattern).length).toBe(1);
    expect(findAll('some features', term!.pattern)).toEqual([]);
  });
});
