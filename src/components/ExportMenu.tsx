import { downloadDocument } from '../lib/documentExport';
import { useRef, useState } from 'react';
import type {
  BriefProvenanceEntry,
  ChecklistRow,
  Question,
} from '../engine';
import { buildExport, downloadText, type ExportFormat } from '../lib/export';

interface ExportMenuProps {
  brief: string;
  checklist: ChecklistRow[];
  questions: Question[];
  provenance?: BriefProvenanceEntry[];
}

const DOWNLOADS: Array<{
  kind: 'brief' | 'checklist' | 'questions' | 'all';
  format: ExportFormat;
  label: string;
  extension: string;
}> = [
  { kind: 'brief', format: 'markdown', label: 'Brief (.md)', extension: 'md' },
  { kind: 'brief', format: 'text', label: 'Brief (.txt)', extension: 'txt' },
  {
    kind: 'checklist',
    format: 'markdown',
    label: 'Checklist (.md)',
    extension: 'md',
  },
  {
    kind: 'checklist',
    format: 'text',
    label: 'Checklist (.txt)',
    extension: 'txt',
  },
  {
    kind: 'questions',
    format: 'markdown',
    label: 'Questions (.md)',
    extension: 'md',
  },
  {
    kind: 'questions',
    format: 'text',
    label: 'Questions (.txt)',
    extension: 'txt',
  },
  {
    kind: 'all',
    format: 'markdown',
    label: 'Everything (.md)',
    extension: 'md',
  },
  { kind: 'all', format: 'text', label: 'Everything (.txt)', extension: 'txt' },
];

export function ExportMenu({
  brief,
  checklist,
  questions,
  provenance,
}: ExportMenuProps) {
  const [error, setError] = useState(false);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  function close(): void {
    if (detailsRef.current) detailsRef.current.open = false;
  }

  function download(
    kind: 'brief' | 'checklist' | 'questions' | 'all',
    format: ExportFormat,
    extension: string,
  ): void {
    const content = buildExport(kind, format, {
      brief,
      checklist,
      questions,
      provenance,
    });
    downloadText(`briefready-${kind}.${extension}`, content);
    close();
  }

  return (
    <details ref={detailsRef} className="relative">
      <summary className="btn btn-secondary cursor-pointer list-none">
        Export
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-64 rounded-xl border border-line bg-surface p-2 shadow-lg">
        <p className="px-2 py-1 text-xs font-semibold text-muted">Download</p>
        <ul>
          {(['pdf', 'docx'] as const).map((format) => (
            <li key={format}>
              <button
                className="btn btn-ghost w-full justify-start"
                type="button"
                onClick={async () => {
                  try {
                    setError(false);
                    await downloadDocument(format, brief, provenance);
                    close();
                  } catch {
                    setError(true);
                  }
                }}
              >
                Brief (.{format})
              </button>
            </li>
          ))}
          {error && (
            <li role="alert" className="px-2 py-1 text-xs font-medium text-mark-text">
              Download failed. Try again or use Print / Save as PDF.
            </li>
          )}
          {DOWNLOADS.map((entry) => (
            <li key={entry.label}>
              <button
                type="button"
                className="btn btn-ghost w-full justify-start"
                onClick={() =>
                  download(entry.kind, entry.format, entry.extension)
                }
              >
                {entry.label}
              </button>
            </li>
          ))}
        </ul>
        <div className="my-2 border-t border-line" />
        <button
          type="button"
          className="btn btn-ghost w-full justify-start"
          onClick={() => {
            close();
            window.print();
          }}
        >
          Print / Save as PDF
        </button>
      </div>
    </details>
  );
}
