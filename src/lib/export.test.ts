import { describe, expect, it } from 'vitest';
import type { ChecklistRow, Question } from '../engine/types';
import {
  buildExport,
  checklistToMarkdown,
  questionsToMarkdown,
  questionsToPlainText,
  toPlainText,
} from './export';

const CHECKLIST: ChecklistRow[] = [
  { id: 'a', text: 'website', done: true, confirmed: true },
  { id: 'b', text: 'Budget: To be confirmed', done: false, confirmed: false },
  { id: 'c', text: '   ', done: false, confirmed: false },
  { id: 'd', text: 'Send invoice', done: false, confirmed: false },
];

const QUESTIONS: Question[] = [
  {
    id: 'q1',
    text: 'What is the budget?',
    priority: 'high',
    itemId: 'a',
    include: true,
  },
  {
    id: 'q2',
    text: 'Which pages?',
    priority: 'medium',
    itemId: 'b',
    include: false,
  },
];

describe('checklistToMarkdown', () => {
  it('renders checkboxes, state and skips blank rows', () => {
    expect(checklistToMarkdown(CHECKLIST)).toBe(
      '- [x] website (Confirmed)\n- [ ] Budget: To be confirmed\n- [ ] Send invoice (To be confirmed)',
    );
  });

  it('returns an empty string when every row is blank', () => {
    expect(checklistToMarkdown([CHECKLIST[2]!])).toBe('');
  });
});

describe('question exports', () => {
  it('exports only ticked questions', () => {
    expect(questionsToMarkdown(QUESTIONS)).toBe(
      '1. [High] What is the budget?',
    );
    expect(questionsToPlainText(QUESTIONS)).toBe('1. What is the budget?');
  });

  it('keeps priority labels in Markdown and none in plain text', () => {
    const all = QUESTIONS.map((question) => ({ ...question, include: true }));
    expect(questionsToMarkdown(all)).toBe(
      '1. [High] What is the budget?\n2. [Medium] Which pages?',
    );
    expect(questionsToPlainText(all)).toBe(
      '1. What is the budget?\n2. Which pages?',
    );
  });

  it('skips blank question text', () => {
    expect(
      questionsToPlainText([
        { ...QUESTIONS[0]!, text: '   ' },
        { ...QUESTIONS[1]!, include: true },
      ]),
    ).toBe('1. Which pages?');
  });
});

describe('toPlainText', () => {
  it('removes Markdown headings, bold and checkbox syntax', () => {
    const markdown = [
      '# Project brief',
      '',
      '**Bold** text',
      '- [ ] Task',
      '- bullet',
    ].join('\n');
    expect(toPlainText(markdown)).toBe(
      ['Project brief', '', 'Bold text', '- Task', '- bullet'].join('\n'),
    );
  });
});

describe('buildExport', () => {
  const data = {
    brief: '# Brief\nBody',
    checklist: CHECKLIST,
    questions: QUESTIONS,
  };

  it('exports each kind in both formats', () => {
    expect(buildExport('brief', 'markdown', data)).toBe('# Brief\nBody');
    expect(buildExport('brief', 'text', data)).toBe('Brief\nBody');
    expect(buildExport('checklist', 'markdown', data)).toContain(
      '- [x] website (Confirmed)',
    );
    expect(buildExport('checklist', 'text', data)).toContain('- website');
    expect(buildExport('questions', 'markdown', data)).toContain(
      '[High] What is the budget?',
    );
    expect(buildExport('questions', 'text', data)).toContain(
      '1. What is the budget?',
    );
  });

  it('combines all three sections in the all export', () => {
    const markdown = buildExport('all', 'markdown', data);
    expect(markdown).toContain('# BriefReady export');
    expect(markdown).toContain('## Brief');
    expect(markdown).toContain('## Checklist');
    expect(markdown).toContain('## Questions');

    const text = buildExport('all', 'text', data);
    expect(text).toContain('BriefReady export');
    expect(text).not.toContain('## ');
  });

  it('includes requirement provenance in brief and all exports when provided', () => {
    const markdown = buildExport('brief', 'markdown', {
      ...data,
      provenance: [
        {
          id: 'p1',
          section: 'Deliverables',
          text: 'website',
          tag: 'Client said',
        },
        {
          id: 'p2',
          section: 'Budget',
          text: 'To be confirmed',
          tag: 'To be confirmed',
        },
      ],
    });
    expect(markdown).toContain('## Requirement provenance');
    expect(markdown).toContain('[Client said] Deliverables: website');
    expect(markdown).toContain('[To be confirmed] Budget: To be confirmed');
  });
});
