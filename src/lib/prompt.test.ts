import { describe, expect, it } from 'vitest';
import type { ChecklistRow, Item, Question } from '../engine/types';
import { buildAgentPrompt, MAX_BUILD_GOAL_LENGTH } from './prompt';

function item(overrides: Partial<Item> & Pick<Item, 'id' | 'category'>): Item {
  return {
    label: 'confirmed',
    title: 'Item',
    quote: null,
    reason: 'Stated in the request.',
    source: 'rules',
    origin: 'request',
    ...overrides,
  };
}

const ITEMS: Item[] = [
  item({
    id: 'deliverable-site',
    category: 'deliverable',
    title: 'Website',
    quote: { text: 'a 5-page website', start: 0, end: 16 },
    sourceId: 'email',
    sourceLabel: 'Client email',
  }),
  item({
    id: 'feature-contact',
    category: 'feature',
    title: 'Contact form',
    quote: { text: 'a contact form', start: 20, end: 34 },
    sourceId: 'email',
    sourceLabel: 'Client email',
  }),
  item({
    id: 'constraint-mobile',
    category: 'constraint',
    title: 'Mobile',
    quote: { text: 'must work on mobile', start: 38, end: 57 },
    sourceId: 'email',
    sourceLabel: 'Client email',
  }),
  item({
    id: 'budget-confirmed',
    category: 'budget',
    decisionKey: 'budget',
    title: 'Budget',
    quote: { text: '₹80,000', start: 60, end: 67 },
    sourceId: 'email',
    sourceLabel: 'Client email',
  }),
  item({
    id: 'conflict-budget',
    category: 'conflict',
    label: 'unclear',
    decisionKey: 'budget',
    title: 'Conflict',
    quote: { text: '₹80,000', start: 60, end: 67 },
    relatedSourceQuotes: [
      {
        quote: { text: '₹1,20,000', start: 4, end: 13 },
        sourceId: 'call',
        sourceLabel: 'Discovery call',
      },
    ],
    sourceId: 'email',
    sourceLabel: 'Client email',
    reason: 'The two sources disagree on the budget.',
  }),
  item({
    id: 'unclear-modern',
    category: 'constraint',
    label: 'unclear',
    title: 'Modern',
    quote: { text: 'modern', start: 70, end: 76 },
    sourceId: 'email',
    sourceLabel: 'Client email',
    reason: 'The word is subjective.',
    suggestedQuestion: 'What does modern mean here?',
  }),
];

const CHECKLIST: ChecklistRow[] = [
  { id: 'c1', text: 'a 5-page website', done: false, confirmed: true },
  {
    id: 'c2',
    text: 'Budget: To be confirmed',
    done: false,
    confirmed: false,
  },
];

const QUESTIONS: Question[] = [
  {
    id: 'q1',
    text: 'What is the exact budget?',
    priority: 'high',
    itemId: 'conflict-budget',
    include: true,
  },
  {
    id: 'q2',
    text: 'What does modern mean here?',
    priority: 'medium',
    itemId: 'unclear-modern',
    include: false,
  },
];

function section(prompt: string, heading: string, next: string): string {
  const start = prompt.indexOf(heading);
  const end = prompt.indexOf(next);
  return prompt.slice(start, end === -1 ? undefined : end);
}

describe('buildAgentPrompt', () => {
  const prompt = buildAgentPrompt({
    projectName: 'Bakery site',
    goal: 'Build the confirmed pages and leave the budget out.',
    items: ITEMS,
    checklist: CHECKLIST,
    questions: QUESTIONS,
  });

  it('puts the human goal and the no-invention rules first', () => {
    expect(prompt).toContain('# Coding task: Bakery site');
    expect(prompt).toContain(
      'Build the confirmed pages and leave the budget out.',
    );
    expect(prompt).toContain('Do not invent requirements');
    expect(prompt).toContain('Do not treat "Unresolved" items');
  });

  it('lists only confirmed, non-conflicted requirements with IDs', () => {
    const confirmed = section(
      prompt,
      '## Confirmed requirements',
      '## Acceptance checklist',
    );

    expect(confirmed).toContain('R1 [Deliverables] "a 5-page website"');
    expect(confirmed).toContain('R2 [Features] "a contact form"');
    expect(confirmed).toContain('R3 [Constraints] "must work on mobile"');
    expect(confirmed).toContain('(source: Client email)');
    expect(confirmed).not.toContain('₹80,000');
    expect(confirmed).not.toContain('₹1,20,000');
  });

  it('keeps the conflict, missing decision and questions out of the requirements', () => {
    const unresolved = section(
      prompt,
      '## Unresolved — do not guess',
      '## Before you start',
    );

    expect(unresolved).toContain('Budget (needs detail)');
    expect(unresolved).toContain(
      '"₹80,000" (Client email) vs "₹1,20,000" (Discovery call)',
    );
    expect(unresolved).toContain('Ask the human which side is correct.');
    expect(unresolved).toContain('[High] What is the exact budget?');
    expect(unresolved).toContain('[Medium] What does modern mean here?');
    expect(unresolved).toContain('Pages and screens (missing)');
  });

  it('includes the checklist and marks unresolved rows', () => {
    const checklist = section(
      prompt,
      '## Acceptance checklist',
      '## Unresolved — do not guess',
    );

    expect(checklist).toContain('a 5-page website — confirmed by the client');
    expect(checklist).toContain(
      'Budget: To be confirmed — unresolved; do not implement without an answer',
    );
  });

  it('is deterministic and does not leak undefined values', () => {
    expect(
      buildAgentPrompt({
        projectName: 'Bakery site',
        goal: 'Build the confirmed pages and leave the budget out.',
        items: ITEMS,
        checklist: CHECKLIST,
        questions: QUESTIONS,
      }),
    ).toBe(prompt);
    expect(prompt).not.toContain('undefined');
  });

  it('handles an empty goal and an empty requirement set safely', () => {
    const empty = buildAgentPrompt({
      projectName: '',
      goal: '   ',
      items: [],
      checklist: [],
      questions: [],
    });

    expect(empty).toContain('# Coding task: Client project');
    expect(empty).toContain(
      'Not specified. Ask the human what to build before writing any code.',
    );
    expect(empty).toContain('No confirmed requirements yet.');
    expect(empty).toContain('No checklist rows were added.');
    expect(empty).toContain('Pages and screens (missing)');
    expect(empty).toContain(
      'Do not build anything until the client answers the open questions.',
    );
  });

  it('does not invent a requirement when several confirmed quotes repeat', () => {
    const repeated = buildAgentPrompt({
      projectName: 'Repeat',
      goal: 'Build it.',
      items: [ITEMS[0]!, { ...ITEMS[0]!, id: 'duplicate' }, ITEMS[1]!],
      checklist: [],
      questions: [],
    });

    expect(repeated.match(/\[Deliverables\]/g)).toHaveLength(1);
    expect(repeated).not.toContain('R3');
  });

  it('caps a stored build goal at the UI limit', () => {
    const longGoal = 'x'.repeat(MAX_BUILD_GOAL_LENGTH + 50);
    const capped = buildAgentPrompt({
      projectName: 'Cap',
      goal: longGoal,
      items: [],
      checklist: [],
      questions: [],
    });

    expect(capped).toContain('x'.repeat(MAX_BUILD_GOAL_LENGTH));
    expect(capped).not.toContain(longGoal);
  });

  it('exposes the UI limit for the build goal', () => {
    expect(MAX_BUILD_GOAL_LENGTH).toBeGreaterThan(0);
  });
});
