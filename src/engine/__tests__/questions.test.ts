import { describe, expect, it } from 'vitest';
import { analyze } from '../analyze';
import {
  baseQuestionForItem,
  buildClientMessage,
  buildQuestions,
  questionTextForItem,
} from '../questions';
import type { Item, Question } from '../types';

function item(overrides: Partial<Item>): Item {
  return {
    id: 'item',
    label: 'unclear',
    category: 'date',
    title: 'Deadline',
    quote: { text: 'quickly', start: 0, end: 7 },
    reason: 'reason',
    source: 'rules',
    origin: 'request',
    ...overrides,
  };
}

describe('buildQuestions', () => {
  const analysis = analyze('Build a modern website quickly');

  it('creates one question per unresolved item', () => {
    const unresolved = analysis.items.filter(
      (entry) => entry.label === 'unclear' || entry.label === 'missing',
    );
    expect(analysis.questions).toHaveLength(unresolved.length);
    expect(new Set(analysis.questions.map((entry) => entry.itemId)).size).toBe(
      unresolved.length,
    );
  });

  it('injects the quote into an Unclear question', () => {
    const question = analysis.questions.find((entry) =>
      entry.text.includes('quickly'),
    );
    expect(question?.text).toBe(
      'You wrote "quickly": What is the exact deadline (date), and are there milestones?',
    );
  });

  it('sorts by priority and then by decision order', () => {
    const rank = { high: 0, medium: 1, low: 2 };
    for (let index = 1; index < analysis.questions.length; index += 1) {
      const previous = analysis.questions[index - 1];
      const current = analysis.questions[index];
      if (!previous || !current) continue;
      expect(rank[previous.priority]).toBeLessThanOrEqual(
        rank[current.priority],
      );
    }

    const high = analysis.questions.filter(
      (entry) => entry.priority === 'high',
    );
    expect(high[0]?.text).toContain('You wrote "quickly"');
    expect(high[1]?.text).toContain('Which pages or screens');
    expect(high[2]?.text).toContain('What must it do');
    expect(high[3]?.text).toContain('What is the budget');
    expect(high[4]?.text).toContain('How will we both know');
  });

  it('puts Unclear before Missing within a priority, then decision order', () => {
    const questions = buildQuestions([
      item({
        id: 'missing-pages',
        label: 'missing',
        quote: null,
        decisionKey: 'pages_screens',
        suggestedQuestion: 'Missing pages?',
      }),
      item({
        id: 'unclear-budget',
        label: 'unclear',
        quote: { text: 'cheap', start: 0, end: 5 },
        decisionKey: 'budget',
        suggestedQuestion: 'Unclear budget?',
      }),
      item({
        id: 'unclear-deadline',
        label: 'unclear',
        quote: { text: 'soon', start: 0, end: 4 },
        decisionKey: 'deadline',
        suggestedQuestion: 'Unclear deadline?',
      }),
    ]);

    expect(questions.map((entry) => entry.text)).toEqual([
      'You wrote "soon": Unclear deadline?',
      'You wrote "cheap": Unclear budget?',
      'Missing pages?',
    ]);
  });

  it('puts a conflict question before missing high-priority questions', () => {
    const conflict = analyze(
      'Build a website with login and user accounts. No login for guests.',
    );
    expect(conflict.questions[0]?.text).toMatch(/login or user accounts/i);
    expect(conflict.questions[0]?.text).not.toContain('Which pages or screens');
  });

  it('deduplicates identical question text', () => {
    const questions = buildQuestions([
      item({
        id: 'one',
        label: 'missing',
        quote: null,
        decisionKey: 'deadline',
      }),
      item({
        id: 'two',
        label: 'missing',
        quote: null,
        decisionKey: 'deadline',
      }),
    ]);
    expect(questions).toHaveLength(1);
    expect(questions[0]?.text).toBe(
      'What is the exact deadline, and are there milestones?',
    );
  });

  it('uses the suggested question and priority when present', () => {
    const questions = buildQuestions([
      item({
        id: 'custom',
        suggestedQuestion: 'Which shade of blue?',
        priority: 'low',
      }),
    ]);
    expect(questions[0]?.text).toBe(
      'You wrote "quickly": Which shade of blue?',
    );
    expect(questions[0]?.priority).toBe('low');
  });

  it('falls back when an item has no question source', () => {
    expect(
      questionTextForItem(
        item({ decisionKey: undefined, suggestedQuestion: undefined }),
      ),
    ).toBe(
      'You wrote "quickly": Could you clarify what this means for the project?',
    );
    expect(
      baseQuestionForItem(
        item({ decisionKey: undefined, suggestedQuestion: undefined }),
      ),
    ).toBe('Could you clarify what this means for the project?');
  });

  it('does not inject vague quotes that carry no context', () => {
    for (const text of [
      'everything',
      'Everything',
      'etc',
      'etc.',
      'and so on',
      'some',
      'A few',
    ]) {
      expect(
        questionTextForItem(
          item({
            quote: { text, start: 0, end: text.length },
            suggestedQuestion: 'What exactly?',
          }),
        ),
        text,
      ).toBe('What exactly?');
    }
  });

  it('injects a quote only when it is 40 characters or shorter', () => {
    const short = 'a'.repeat(40);
    expect(
      questionTextForItem(
        item({
          quote: { text: short, start: 0, end: short.length },
          suggestedQuestion: 'What exactly?',
        }),
      ),
    ).toBe(`You wrote "${short}": What exactly?`);

    const long = 'b'.repeat(41);
    expect(
      questionTextForItem(
        item({
          quote: { text: long, start: 0, end: long.length },
          suggestedQuestion: 'What exactly?',
        }),
      ),
    ).toBe('What exactly?');
  });

  it('keeps the scope question generic for "everything"', () => {
    const scope = analyze('I want a site with everything');
    const vague = scope.items.find(
      (entry) => entry.quote?.text === 'everything',
    );
    const question = scope.questions.find(
      (entry) => entry.itemId === vague?.id,
    );
    expect(question?.text).toBe(
      'What does "everything" cover? Please list what must be included.',
    );
    expect(question?.text).not.toContain('You wrote');
  });
});

describe('buildClientMessage', () => {
  const questions: Question[] = [
    {
      id: 'q1',
      text: 'First question?',
      priority: 'high',
      itemId: 'a',
      include: true,
    },
    {
      id: 'q2',
      text: 'Second question?',
      priority: 'medium',
      itemId: 'b',
      include: false,
    },
    {
      id: 'q3',
      text: 'Third question?',
      priority: 'low',
      itemId: 'c',
      include: true,
    },
  ];

  it('uses only included questions and numbers them', () => {
    const message = buildClientMessage(questions);
    expect(message).toContain(
      'Hi, thanks for sending this over. Before I start, could you confirm the following:',
    );
    expect(message).toContain('1. First question?');
    expect(message).toContain('2. Third question?');
    expect(message).not.toContain('Second question?');
  });

  it('returns only the header when nothing is included', () => {
    expect(
      buildClientMessage(
        questions.map((question) => ({ ...question, include: false })),
      ),
    ).toBe(
      'Hi, thanks for sending this over. Before I start, could you confirm the following:',
    );
  });

  it('ignores blank question text', () => {
    const message = buildClientMessage([
      {
        id: 'blank',
        text: '   ',
        priority: 'high',
        itemId: 'x',
        include: true,
      },
    ]);
    expect(message).not.toContain('1.');
  });
});
