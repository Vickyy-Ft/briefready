import { describe, expect, it } from 'vitest';
import { analyze } from '../analyze';
import { buildChecklist } from '../checklist';

describe('buildChecklist', () => {
  it('creates a To be confirmed row for every unresolved decision', () => {
    const analysis = analyze('Build a modern website quickly');
    const rows = buildChecklist(analysis.items);
    const unresolvedRows = rows.filter((row) => !row.confirmed);

    expect(rows).toHaveLength(11);
    expect(rows.filter((row) => row.confirmed).map((row) => row.text)).toEqual([
      'website',
    ]);
    expect(unresolvedRows).toHaveLength(10);
    expect(
      unresolvedRows.every((row) => row.text.endsWith(': To be confirmed')),
    ).toBe(true);
  });

  it('uses only Confirmed deliverables, features and quantities as confirmed rows', () => {
    const analysis = analyze(
      "We need a 5-page website for our bakery on WordPress by 15 January. Pages: Home, Menu, About, Gallery, Contact. We'll send photos and menu text. Budget is ₹40,000. Two rounds of revisions included. Done when the owner signs off.",
    );
    const rows = buildChecklist(analysis.items);
    const confirmed = rows.filter((row) => row.confirmed);

    expect(confirmed.map((row) => row.text)).toEqual([
      '5-page',
      'website',
      'Pages: Home, Menu, About, Gallery, Contact',
      'Two rounds',
    ]);
    expect(rows.map((row) => row.text)).toContain('Features: To be confirmed');
    expect(rows.map((row) => row.text)).toContain(
      'Design and branding: To be confirmed',
    );
    expect(rows.map((row) => row.text)).toContain(
      'Hosting and maintenance: To be confirmed',
    );
  });

  it('renders each confirmed row from the item quote', () => {
    const analysis = analyze(
      'Build a website with login, payments and a contact form.',
    );
    const rows = buildChecklist(analysis.items).filter((row) => row.confirmed);
    const quotes = analysis.items
      .filter(
        (item) =>
          item.label === 'confirmed' &&
          (item.category === 'deliverable' || item.category === 'feature'),
      )
      .map((item) => item.quote?.text);

    expect(rows.map((row) => row.text)).toEqual(quotes);
    expect(rows.every((row) => row.done === false)).toBe(true);
  });

  it('has unique row ids', () => {
    const analysis = analyze(
      'Build a website with login, payments and a contact form.',
    );
    const rows = buildChecklist(analysis.items);
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
  });
});
