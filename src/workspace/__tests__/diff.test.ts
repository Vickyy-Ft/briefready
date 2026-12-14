import { describe, expect, it } from 'vitest';
import type {
  Analysis,
  ChecklistRow,
  Question,
  SourceInput,
} from '../../engine';
import { diffLines, formatRelativeTime, summarizeChange } from '../diff';
import type { WorkspaceState } from '../storage';

const SOURCE: SourceInput = {
  id: 'email',
  label: 'Client email',
  kind: 'email',
  text: 'Budget is ₹80,000.',
};

const QUESTION: Question = {
  id: 'q1',
  text: 'Which pages are needed?',
  priority: 'high',
  itemId: 'item-1',
  include: true,
};

const CHECK: ChecklistRow = {
  id: 'c1',
  text: 'Confirm the page list',
  done: true,
  confirmed: true,
};

function analysis(overrides: Partial<Analysis> = {}): Analysis {
  return {
    input: SOURCE.text,
    items: [],
    questions: [],
    brief: '',
    checklist: [],
    stats: { confirmed: 1, unclear: 1, missing: 2 },
    sources: [SOURCE],
    ...overrides,
  } as Analysis;
}

function state(overrides: Partial<WorkspaceState> = {}): WorkspaceState {
  return {
    sources: [SOURCE],
    analysis: analysis(),
    brief: 'one\ntwo\nthree',
    checklist: [],
    questions: [],
    showSourceQuotes: false,
    reply: '',
    buildGoal: '',
    ...overrides,
  };
}

describe('diffLines', () => {
  it('returns no lines for two empty strings', () => {
    expect(diffLines('', '')).toEqual([]);
  });

  it('marks added, removed and unchanged lines in order', () => {
    const diff = diffLines('one\ntwo\nthree', 'one\nTWO\nthree\nfour');

    expect(
      diff.filter((line) => line.type === 'same').map((line) => line.text),
    ).toEqual(['one', 'three']);
    expect(
      diff.filter((line) => line.type === 'remove').map((line) => line.text),
    ).toEqual(['two']);
    expect(
      diff.filter((line) => line.type === 'add').map((line) => line.text),
    ).toEqual(['TWO', 'four']);
    expect(diff[0]).toMatchObject({ beforeLine: 1, afterLine: 1 });
  });

  it('normalises Windows and old Mac line endings', () => {
    expect(diffLines('one\r\ntwo\rthree', 'one\ntwo\nthree')).toEqual([
      { type: 'same', text: 'one', beforeLine: 1, afterLine: 1 },
      { type: 'same', text: 'two', beforeLine: 2, afterLine: 2 },
      { type: 'same', text: 'three', beforeLine: 3, afterLine: 3 },
    ]);
  });

  it('treats an empty side as all added or all removed', () => {
    expect(diffLines('', 'a\nb')).toEqual([
      { type: 'add', text: 'a', afterLine: 1 },
      { type: 'add', text: 'b', afterLine: 2 },
    ]);
    expect(diffLines('a\nb', '')).toEqual([
      { type: 'remove', text: 'a', beforeLine: 1 },
      { type: 'remove', text: 'b', beforeLine: 2 },
    ]);
  });

  it('uses the compact prefix/suffix diff for long documents', () => {
    const before = Array.from({ length: 300 }, (_, index) => `line ${index}`);
    const after = [...before];
    after[150] = 'changed line';

    const diff = diffLines(before.join('\n'), after.join('\n'));
    expect(diff.length).toBe(301);
    expect(diff.filter((line) => line.type === 'remove')).toHaveLength(1);
    expect(diff.filter((line) => line.type === 'add')).toHaveLength(1);
    expect(diff[0]).toMatchObject({ type: 'same', text: 'line 0' });
    expect(diff[diff.length - 1]).toMatchObject({
      type: 'same',
      text: 'line 299',
    });
  });

  it('keeps identical long documents as unchanged lines', () => {
    const lines = Array.from({ length: 300 }, (_, index) => `line ${index}`);
    const diff = diffLines(lines.join('\n'), lines.join('\n'));
    expect(diff).toHaveLength(300);
    expect(diff.every((line) => line.type === 'same')).toBe(true);
  });
});

describe('summarizeChange', () => {
  it('reports no change for identical states', () => {
    const summary = summarizeChange(state(), state());
    expect(summary.identical).toBe(true);
    expect(summary.briefAdded).toBe(0);
    expect(summary.briefRemoved).toBe(0);
    expect(summary.confirmedDelta).toBe(0);
    expect(summary.sourcesAdded).toEqual([]);
    expect(summary.sourcesRemoved).toEqual([]);
    expect(summary.conflictsDelta).toBe(0);
  });

  it('summarises brief, decision, question and checklist movement', () => {
    const before = state({ brief: 'one\ntwo' });
    const after = state({
      brief: 'one\nTWO\nthree',
      analysis: analysis({
        stats: { confirmed: 2, unclear: 3, missing: 1 },
      }),
      questions: [QUESTION],
      checklist: [CHECK],
    });

    const summary = summarizeChange(before, after);
    expect(summary.identical).toBe(false);
    expect(summary.briefAdded).toBe(2);
    expect(summary.briefRemoved).toBe(1);
    expect(summary.confirmedDelta).toBe(1);
    expect(summary.unclearDelta).toBe(2);
    expect(summary.missingDelta).toBe(-1);
    expect(summary.questionDelta).toBe(1);
    expect(summary.checklistDelta).toBe(1);
  });

  it('reports a build goal change as a real change', () => {
    const summary = summarizeChange(
      state(),
      state({ buildGoal: 'Build the confirmed pages.' }),
    );

    expect(summary.identical).toBe(false);
    expect(summary.briefAdded).toBe(0);
    expect(summary.briefRemoved).toBe(0);
  });

  it('lists source changes by label', () => {
    const discovery: SourceInput = {
      id: 'call',
      label: 'Discovery call',
      kind: 'call',
      text: 'Budget is ₹1,20,000.',
    };
    const summary = summarizeChange(
      state(),
      state({ sources: [SOURCE, discovery] }),
    );

    expect(summary.sourcesAdded).toEqual(['Discovery call']);
    expect(summary.sourcesRemoved).toEqual([]);

    const reversed = summarizeChange(
      state({ sources: [SOURCE, discovery] }),
      state(),
    );
    expect(reversed.sourcesAdded).toEqual([]);
    expect(reversed.sourcesRemoved).toEqual(['Discovery call']);
  });

  it('counts conflict items on both sides', () => {
    const conflict = {
      id: 'cross-conflict-budget',
      label: 'unclear' as const,
      category: 'conflict' as const,
      title: 'Budget conflict',
      quote: { text: '₹80,000', start: 10, end: 17 },
      reason: 'Sources disagree.',
      source: 'rules' as const,
      origin: 'request' as const,
    };

    const before = summarizeChange(state(), state());
    const after = summarizeChange(
      state(),
      state({ analysis: analysis({ items: [conflict] as Analysis['items'] }) }),
    );

    expect(before.conflictsDelta).toBe(0);
    expect(after.conflictsDelta).toBe(1);
  });

  it('handles states without analysis', () => {
    const summary = summarizeChange(
      state({ analysis: null, sources: [] }),
      state({ analysis: null, sources: [], brief: '' }),
    );
    expect(summary.identical).toBe(false);
    expect(summary.confirmedDelta).toBe(0);
  });
});

describe('formatRelativeTime', () => {
  const now = new Date('2026-01-15T12:00:00.000Z').getTime();

  it('returns the original value when it is not a date', () => {
    expect(formatRelativeTime('not a date', now)).toBe('not a date');
  });

  it('uses short relative labels for recent and older edits', () => {
    expect(formatRelativeTime('2026-01-15T11:59:30.000Z', now)).toBe(
      'just now',
    );
    expect(formatRelativeTime('2026-01-15T11:30:00.000Z', now)).toBe(
      '30 min ago',
    );
    expect(formatRelativeTime('2026-01-15T09:00:00.000Z', now)).toBe(
      '3 hr ago',
    );
    expect(formatRelativeTime('2026-01-10T12:00:00.000Z', now)).toBe('10 Jan');
  });

  it('never shows a negative relative time for future values', () => {
    expect(formatRelativeTime('2026-01-16T12:00:00.000Z', now)).toBe(
      'just now',
    );
  });
});
