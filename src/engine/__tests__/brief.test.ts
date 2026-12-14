import { describe, expect, it } from 'vitest';
import { analyze } from '../analyze';
import {
  collectBriefProvenance,
  formatProvenanceLines,
  generateBrief,
} from '../brief';

const SECTIONS = [
  '## Overview',
  '## Deliverables',
  '## Scope details',
  '## Features',
  '## Platform and constraints',
  '## Timeline',
  '## Responsibilities',
  '## Budget',
  '## Definition of done',
  '## Needs clarification',
];

describe('generateBrief', () => {
  const vague = analyze('Build a modern website quickly');
  const filled = vague.brief.split('## Needs clarification')[0] ?? '';

  it('contains every required section', () => {
    for (const section of SECTIONS) {
      expect(vague.brief).toContain(section);
    }
  });

  it('uses the verbatim deliverable quote in the overview', () => {
    expect(vague.brief).toContain('Project type: "website"');
  });

  it('writes exactly "To be confirmed" for unresolved fields', () => {
    expect(vague.brief).toMatch(/## Features\nTo be confirmed/);
    expect(vague.brief).toMatch(/## Platform and constraints\nTo be confirmed/);
    expect(vague.brief).toMatch(/## Timeline\nTo be confirmed/);
    expect(vague.brief).toMatch(/## Responsibilities\nTo be confirmed/);
    expect(vague.brief).toMatch(/## Budget\nTo be confirmed/);
    expect(vague.brief).toMatch(/## Definition of done\nTo be confirmed/);
  });

  it('does not put Unclear text into filled fields', () => {
    expect(filled).not.toContain('modern');
    expect(filled).not.toContain('quickly');
    expect(vague.brief).toContain('## Needs clarification');
    expect(vague.brief).toContain('"modern"');
    expect(vague.brief).toContain('"quickly"');
  });

  it('lists every unresolved decision in Needs clarification', () => {
    for (const missing of vague.items.filter(
      (item) => item.label === 'missing',
    )) {
      expect(vague.brief).toContain(missing.title);
    }
  });

  it('renders source references only when the toggle is on', () => {
    const withSources = generateBrief(vague.items, { showSourceQuotes: true });
    expect(withSources).toContain('(from request: "website")');

    const withoutSources = generateBrief(vague.items);
    expect(withoutSources).not.toContain('(from request:');
  });

  it('uses a verbatim Confirmed quote on every filled line', () => {
    const detailed = analyze(
      "We need a 5-page website for our bakery on WordPress by 15 January. Pages: Home, Menu, About, Gallery, Contact. We'll send photos and menu text. Budget is ₹40,000. Two rounds of revisions included. Done when the owner signs off.",
    );
    const confirmedQuotes = detailed.items
      .filter((item) => item.label === 'confirmed')
      .map((item) => `"${item.quote?.text ?? ''}"`);

    expect(confirmedQuotes.length).toBeGreaterThan(0);

    const filled = (
      detailed.brief.split('## Needs clarification')[0] ?? ''
    ).split('\n');
    const filledLines = filled.filter(
      (line) => line.startsWith('- ') || line.startsWith('Project type: '),
    );

    expect(filledLines.length).toBeGreaterThan(0);
    for (const line of filledLines) {
      expect(line).not.toContain('To be confirmed');
      expect(
        confirmedQuotes.some((quote) => line.includes(quote)),
        `${line} should contain a confirmed quote`,
      ).toBe(true);
    }
  });

  it('puts confirmed quantities in scope details', () => {
    const quantity = analyze(
      'We need an online store with around 20 products and no more than 5 pages.',
    );
    expect(quantity.brief).toMatch(
      /## Scope details\n- "around 20 products"\n- "no more than 5 pages"/,
    );
  });

  it('does not repeat the same quote twice in one section', () => {
    const exclusion = analyze("Don't use WordPress and Shopify");
    const constraints =
      exclusion.brief.split('## Out of scope')[1]?.split('##')[0] ?? '';
    expect(constraints.match(/Don't use WordPress and Shopify/g)).toHaveLength(
      1,
    );
  });

  it('does not invent content for an empty request', () => {
    const empty = analyze('');
    expect(empty.brief).toContain('Project type: To be confirmed');
    for (const heading of [
      '## Deliverables',
      '## Features',
      '## Platform and constraints',
      '## Timeline',
      '## Responsibilities',
      '## Budget',
      '## Definition of done',
    ]) {
      expect(empty.brief).toContain(`${heading}\nTo be confirmed`);
    }
    expect(empty.brief).not.toContain('undefined');
    expect(empty.brief).not.toContain('null');
  });

  it('states when every decision is settled', () => {
    const settled = analyze(
      'A 5-page website on WordPress by 15 January. Pages: Home, About. We will send the photos. Logo provided. Budget is $5,000. Two revisions. Done when the owner signs off. Hosting included. Features: login, payments.',
    );
    expect(settled.brief).toContain('None. Every tracked decision is settled');
  });

  it('collects Client said, You added, To be confirmed, and Edited by you provenance', () => {
    const base = analyze('Build a website quickly.');
    const items = base.items.map((item) =>
      item.title === 'Timing wording'
        ? {
            ...item,
            label: 'confirmed' as const,
            category: 'date' as const,
            reviewedText: '20 May 2026',
          }
        : item,
    );
    const generated = generateBrief(items);
    const edited = `${generated}\n- Custom note added manually`;
    const entries = collectBriefProvenance(items, {
      briefEdited: true,
      currentBrief: edited,
      generatedBrief: generated,
    });

    expect(entries.some((entry) => entry.tag === 'Client said')).toBe(true);
    expect(entries.some((entry) => entry.tag === 'You added')).toBe(true);
    expect(entries.some((entry) => entry.tag === 'To be confirmed')).toBe(true);
    expect(entries.some((entry) => entry.tag === 'Edited by you')).toBe(true);
    expect(formatProvenanceLines(entries)).toContain('## Requirement provenance');
  });
});
