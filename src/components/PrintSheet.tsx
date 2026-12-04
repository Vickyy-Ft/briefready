import type { ChecklistRow, Question } from '../engine';
import { checklistToMarkdown, questionsToMarkdown } from '../lib/export';

interface PrintSheetProps {
  brief: string;
  checklist: ChecklistRow[];
  questions: Question[];
}

/**
 * Screen readers ignore this hidden copy. The browser shows it only when the
 * user prints, so the printed page contains the full editable output instead
 * of the app chrome.
 */
export function PrintSheet({ brief, checklist, questions }: PrintSheetProps) {
  return (
    <div className="print-only" aria-hidden="true">
      <h1>BriefReady draft</h1>
      <pre>{brief}</pre>
      <h2>Checklist</h2>
      <pre>{checklistToMarkdown(checklist)}</pre>
      <h2>Questions</h2>
      <pre>{questionsToMarkdown(questions)}</pre>
    </div>
  );
}
