import { describe, expect, it, vi } from 'vitest';
import { layoutBriefPdf, sanitizePdfText } from './documentExport';

function createFakePdf() {
  const calls: Array<{ type: string; args: unknown[] }> = [];
  let pages = 1;
  return {
    calls,
    setFontSize: vi.fn((size: number) =>
      calls.push({ type: 'fontSize', args: [size] }),
    ),
    setTextColor: vi.fn((r: number, g: number, b: number) =>
      calls.push({ type: 'textColor', args: [r, g, b] }),
    ),
    setDrawColor: vi.fn((r: number, g: number, b: number) =>
      calls.push({ type: 'drawColor', args: [r, g, b] }),
    ),
    setLineWidth: vi.fn((width: number) =>
      calls.push({ type: 'lineWidth', args: [width] }),
    ),
    line: vi.fn((x1: number, y1: number, x2: number, y2: number) =>
      calls.push({ type: 'line', args: [x1, y1, x2, y2] }),
    ),
    splitTextToSize: vi.fn((text: string) => [text]),
    text: vi.fn(
      (text: string, x: number, y: number, options?: { align?: 'right' }) =>
        calls.push({ type: 'text', args: [text, x, y, options] }),
    ),
    addPage: vi.fn(() => {
      pages += 1;
      calls.push({ type: 'addPage', args: [pages] });
    }),
    getNumberOfPages: vi.fn(() => pages),
    setPage: vi.fn((page: number) =>
      calls.push({ type: 'setPage', args: [page] }),
    ),
  };
}

describe('sanitizePdfText', () => {
  it('replaces unsupported glyphs with ASCII equivalents', () => {
    expect(sanitizePdfText('Budget ₹80,000 → “Final” — Phase 1…')).toBe(
      'Budget INR 80,000 -> "Final" -- Phase 1...',
    );
  });
});

describe('layoutBriefPdf', () => {
  it('formats headings with rules, indents bullets, and adds page footers', () => {
    const pdf = createFakePdf();
    layoutBriefPdf(
      pdf,
      [
        '# Project brief (draft)',
        '',
        '## Deliverables',
        '- "website"',
        '',
        '## Budget',
        'To be confirmed',
      ].join('\n'),
    );

    expect(pdf.line).toHaveBeenCalled();
    expect(pdf.text).toHaveBeenCalledWith('Project brief (draft)', 18, 20);
    expect(pdf.text).toHaveBeenCalledWith('-', 20, expect.any(Number));
    expect(pdf.text).toHaveBeenCalledWith('"website"', 25, expect.any(Number));
    expect(pdf.text).toHaveBeenCalledWith('Page 1 of 1', 192, 287, {
      align: 'right',
    });
  });

  it('paginates long briefs and stamps page numbers on every page', () => {
    const pdf = createFakePdf();
    const longContent = Array.from(
      { length: 65 },
      (_, index) => `- Requirement item ${index + 1}`,
    ).join('\n');

    layoutBriefPdf(pdf, `# Brief\n\n${longContent}`);

    expect(pdf.getNumberOfPages()).toBeGreaterThan(1);
    expect(pdf.text).toHaveBeenCalledWith('Page 1 of 2', 192, 287, {
      align: 'right',
    });
    expect(pdf.text).toHaveBeenCalledWith('Page 2 of 2', 192, 287, {
      align: 'right',
    });
  });
});
