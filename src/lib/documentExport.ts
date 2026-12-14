import {
  formatProvenanceLines,
  type BriefProvenanceEntry,
} from '../engine/brief';
import { downloadBlob } from './export';

const PAGE_LEFT = 18;
const PAGE_RIGHT = 192;
const USABLE_WIDTH = PAGE_RIGHT - PAGE_LEFT;
const TOP_Y = 20;
const BOTTOM_LIMIT = 274;

/** Normalize symbols that are absent from the embedded Inter export subset. */
export function sanitizePdfText(text: string): string {
  return text
    .replace(/₹/g, 'INR ')
    .replace(/→/g, '->')
    .replace(/—/g, '--')
    .replace(/–/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...');
}

interface PdfWriter {
  setFontSize(size: number): void;
  setTextColor(r: number, g: number, b: number): void;
  setDrawColor(r: number, g: number, b: number): void;
  setLineWidth(width: number): void;
  line(x1: number, y1: number, x2: number, y2: number): void;
  splitTextToSize(text: string, maxWidth: number): string[];
  text(text: string, x: number, y: number, options?: { align?: 'right' }): void;
  addPage(): void;
  getNumberOfPages(): number;
  setPage(page: number): void;
}

/** Render Markdown brief text into structured, paginated A4 PDF pages. */
export function layoutBriefPdf(pdf: PdfWriter, content: string): void {
  let y = TOP_Y;
  let lastWasBlank = true;

  const ensureSpace = (needed: number): void => {
    if (y + needed > BOTTOM_LIMIT) {
      pdf.addPage();
      y = TOP_Y;
      lastWasBlank = true;
    }
  };

  for (const rawLine of content.split('\n')) {
    const trimmed = rawLine.trim();

    if (trimmed.length === 0) {
      if (!lastWasBlank) {
        y += 3;
        lastWasBlank = true;
      }
      continue;
    }
    lastWasBlank = false;

    if (trimmed.startsWith('# ')) {
      const title = sanitizePdfText(trimmed.slice(2).trim());
      ensureSpace(14);
      pdf.setFontSize(18);
      pdf.setTextColor(17, 19, 24);
      for (const wrapped of pdf.splitTextToSize(title, USABLE_WIDTH)) {
        ensureSpace(8);
        pdf.text(wrapped, PAGE_LEFT, y);
        y += 7;
      }
      pdf.setDrawColor(235, 166, 45);
      pdf.setLineWidth(0.7);
      pdf.line(PAGE_LEFT, y - 3, PAGE_RIGHT, y - 3);
      y += 4;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      const heading = sanitizePdfText(trimmed.slice(3).trim());
      if (y > TOP_Y) y += 3.5;
      ensureSpace(14);
      pdf.setFontSize(12.5);
      pdf.setTextColor(17, 19, 24);
      for (const wrapped of pdf.splitTextToSize(heading, USABLE_WIDTH)) {
        ensureSpace(6);
        pdf.text(wrapped, PAGE_LEFT, y);
        y += 5;
      }
      pdf.setDrawColor(216, 206, 185);
      pdf.setLineWidth(0.3);
      pdf.line(PAGE_LEFT, y - 2.5, PAGE_RIGHT, y - 2.5);
      y += 2.5;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      const subheading = sanitizePdfText(trimmed.slice(4).trim());
      if (y > TOP_Y) y += 2;
      ensureSpace(10);
      pdf.setFontSize(11);
      pdf.setTextColor(17, 19, 24);
      for (const wrapped of pdf.splitTextToSize(subheading, USABLE_WIDTH)) {
        ensureSpace(5);
        pdf.text(wrapped, PAGE_LEFT, y);
        y += 5;
      }
      continue;
    }

    if (trimmed.startsWith('- ')) {
      const body = sanitizePdfText(trimmed.slice(2).trim());
      pdf.setFontSize(10);
      const isTbc = body === 'To be confirmed';
      if (isTbc) {
        pdf.setTextColor(75, 81, 96);
      } else {
        pdf.setTextColor(17, 19, 24);
      }
      const bulletX = PAGE_LEFT + 2;
      const textX = PAGE_LEFT + 7;
      const wrappedLines = pdf.splitTextToSize(body, USABLE_WIDTH - 7);
      wrappedLines.forEach((wrapped, index) => {
        ensureSpace(5);
        if (index === 0) {
          pdf.text('-', bulletX, y);
        }
        pdf.text(wrapped, textX, y);
        y += 4.8;
      });
      continue;
    }

    const lineText = sanitizePdfText(trimmed);
    pdf.setFontSize(10);
    if (lineText === 'To be confirmed') {
      pdf.setTextColor(75, 81, 96);
    } else {
      pdf.setTextColor(17, 19, 24);
    }
    for (const wrapped of pdf.splitTextToSize(lineText, USABLE_WIDTH)) {
      ensureSpace(5);
      pdf.text(wrapped, PAGE_LEFT, y);
      y += 4.8;
    }
  }

  const totalPages = pdf.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    pdf.setPage(page);
    pdf.setDrawColor(216, 206, 185);
    pdf.setLineWidth(0.25);
    pdf.line(PAGE_LEFT, 281, PAGE_RIGHT, 281);
    pdf.setFontSize(8.5);
    pdf.setTextColor(75, 81, 96);
    pdf.text('BriefReady - Draft brief', PAGE_LEFT, 287);
    pdf.text(`Page ${page} of ${totalPages}`, PAGE_RIGHT, 287, {
      align: 'right',
    });
  }
}

export async function downloadDocument(
  format: 'docx' | 'pdf',
  brief: string,
  provenance?: BriefProvenanceEntry[],
) {
  const provenanceSection =
    provenance && provenance.length > 0
      ? formatProvenanceLines(provenance)
      : '';
  const content = provenanceSection ? `${brief}\n\n${provenanceSection}` : brief;
  if (format === 'docx') {
    const { Document, Paragraph, Packer, HeadingLevel } = await import('docx');
    const children = content
      .split('\n')
      .map(
        (line) =>
          new Paragraph({
            text: line.replace(/^#{1,3} /, ''),
            heading: line.startsWith('# ')
              ? HeadingLevel.TITLE
              : line.startsWith('## ')
                ? HeadingLevel.HEADING_1
                : line.startsWith('### ')
                  ? HeadingLevel.HEADING_2
                  : undefined,
          }),
      );
    downloadBlob(
      'briefready-brief.docx',
      await Packer.toBlob(new Document({ sections: [{ children }] })),
    );
    return;
  }
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const response = await fetch('/fonts/inter-export.ttf');
  if (!response.ok) throw new Error('Font unavailable');
  const bytes = new Uint8Array(await response.arrayBuffer());
  pdf.addFileToVFS(
    'inter.ttf',
    btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')),
  );
  pdf.addFont('inter.ttf', 'Inter', 'normal');
  pdf.setFont('Inter');
  layoutBriefPdf(pdf, content);
  pdf.save('briefready-brief.pdf');
}
