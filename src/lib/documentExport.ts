import {
  formatProvenanceLines,
  type BriefProvenanceEntry,
} from '../engine/brief';
import { downloadBlob } from './export';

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
            text: line.replace(/^#{1,2} /, ''),
            heading: line.startsWith('# ')
              ? HeadingLevel.TITLE
              : line.startsWith('## ')
                ? HeadingLevel.HEADING_1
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
  const pdf = new jsPDF();
  const response = await fetch('/fonts/inter-export.ttf');
  if (!response.ok) throw new Error('Font unavailable');
  const bytes = new Uint8Array(await response.arrayBuffer());
  pdf.addFileToVFS(
    'inter.ttf',
    btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')),
  );
  pdf.addFont('inter.ttf', 'Inter', 'normal');
  pdf.setFont('Inter');
  let y = 20;
  for (const line of content.split('\n')) {
    const heading = line.startsWith('#');
    pdf.setFontSize(heading ? 15 : 10);
    const lines: string[] = pdf.splitTextToSize(
      line
        .replace(/^#{1,3} /, '')
        .replace(/₹/g, 'INR ')
        .replace(/→/g, '->'),
      170,
    );
    for (const wrapped of lines) {
      if (y > 276) {
        pdf.addPage();
        y = 20;
      }
      pdf.text(wrapped, 20, y);
      y += heading ? 8 : 5;
    }
  }
  pdf.save('briefready-brief.pdf');
}
