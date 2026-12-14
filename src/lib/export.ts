import {
  formatProvenanceLines,
  type BriefProvenanceEntry,
} from '../engine/brief';
import type { ChecklistRow, Question } from '../engine/types';

export type ExportFormat = 'markdown' | 'text';

export function checklistToMarkdown(rows: ChecklistRow[]): string {
  return rows
    .filter((row) => row.text.trim().length > 0)
    .map((row) => {
      const check = row.done ? 'x' : ' ';
      const text = row.text.trim();
      const state = row.confirmed
        ? ' (Confirmed)'
        : text.endsWith(': To be confirmed')
          ? ''
          : ' (To be confirmed)';
      return `- [${check}] ${text}${state}`;
    })
    .join('\n');
}

export function questionsToMarkdown(questions: Question[]): string {
  return questions
    .filter((question) => question.include && question.text.trim().length > 0)
    .map(
      (question, index) =>
        `${index + 1}. [${question.priority[0]?.toUpperCase() ?? ''}${question.priority.slice(1)}] ${question.text.trim()}`,
    )
    .join('\n');
}

export function questionsToPlainText(questions: Question[]): string {
  return questions
    .filter((question) => question.include && question.text.trim().length > 0)
    .map((question, index) => `${index + 1}. ${question.text.trim()}`)
    .join('\n');
}

export function toPlainText(markdown: string): string {
  return markdown
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/^- \[[ x]\] /gm, '- ')
    .replace(/^[-*]\s+/gm, '- ')
    .trim();
}

export function buildExport(
  kind: 'brief' | 'checklist' | 'questions' | 'all',
  format: ExportFormat,
  input: {
    brief: string;
    checklist: ChecklistRow[];
    questions: Question[];
    provenance?: BriefProvenanceEntry[];
  },
): string {
  const checklist = checklistToMarkdown(input.checklist);
  const questions =
    format === 'markdown'
      ? questionsToMarkdown(input.questions)
      : questionsToPlainText(input.questions);
  const provenanceSection =
    input.provenance && input.provenance.length > 0
      ? formatProvenanceLines(input.provenance)
      : '';
  const briefWithProvenance = provenanceSection
    ? `${input.brief}\n\n${provenanceSection}`
    : input.brief;

  if (kind === 'brief') {
    return format === 'markdown'
      ? briefWithProvenance
      : toPlainText(briefWithProvenance);
  }
  if (kind === 'checklist') {
    return format === 'markdown'
      ? checklist
      : checklist.replace(/^- \[[ x]\] /gm, '- ');
  }
  if (kind === 'questions') {
    return questions;
  }

  const sections = [
    '# BriefReady export',
    '',
    '## Brief',
    briefWithProvenance,
    '',
    '## Checklist',
    checklist,
    '',
    '## Questions',
    questions,
  ].join('\n');

  return format === 'markdown' ? sections : toPlainText(sections);
}

export function downloadText(filename: string, content: string): void {
  downloadBlob(
    filename,
    new Blob([content], { type: 'text/plain;charset=utf-8' }),
  );
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
