import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PrintSheet } from '../components/PrintSheet';
import type { ChecklistRow, Question } from '../engine';

const checklist: ChecklistRow[] = [
  { id: 'a', text: 'website', done: true, confirmed: true },
  { id: 'b', text: '   ', done: false, confirmed: false },
];

const questions: Question[] = [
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

describe('PrintSheet', () => {
  it('renders a formatted brief, checklist and selected questions', () => {
    const { container } = render(
      <PrintSheet
        brief={'# Project brief\n\n## Features\n- "login"'}
        checklist={checklist}
        questions={questions}
      />,
    );

    expect(container.querySelector('.print-document h1')?.textContent).toBe(
      'Project brief',
    );
    expect(container.querySelector('.print-document h2')?.textContent).toBe(
      'Features',
    );
    expect(container.querySelector('.print-document li')?.textContent).toBe(
      '"login"',
    );
    expect(container.querySelectorAll('.print-checklist li')).toHaveLength(1);
    expect(container.querySelector('.print-checklist')).toHaveTextContent(
      '☑ website (Confirmed)',
    );
    expect(container.querySelectorAll('.print-questions li')).toHaveLength(1);
    expect(container.querySelector('.print-questions')).toHaveTextContent(
      'What is the budget?',
    );
    expect(container).not.toHaveTextContent('Which pages?');
  });
});
