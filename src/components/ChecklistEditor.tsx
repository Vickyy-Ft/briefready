import type { ChecklistRow } from '../engine';
import { checklistToMarkdown } from '../lib/export';
import { CopyButton } from './CopyButton';

interface ChecklistEditorProps {
  rows: ChecklistRow[];
  generatedRows: ChecklistRow[];
  edited: boolean;
  onChange: (rows: ChecklistRow[]) => void;
  onReset: () => void;
}

function newRowId(rows: ChecklistRow[]): string {
  return `manual-${Date.now()}-${rows.length}`;
}

export function ChecklistEditor({
  rows,
  generatedRows,
  edited,
  onChange,
  onReset,
}: ChecklistEditorProps) {
  function updateRow(id: string, patch: Partial<ChecklistRow>): void {
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function addRow(): void {
    onChange([
      ...rows,
      {
        id: newRowId(rows),
        text: '',
        done: false,
        confirmed: false,
      },
    ]);
  }

  function removeRow(id: string): void {
    onChange(rows.filter((row) => row.id !== id));
  }

  const markdown = checklistToMarkdown(rows);

  return (
    <section aria-labelledby="checklist-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">05 / Checklist</p>
          <h2
            id="checklist-heading"
            className="mt-0.5 text-lg font-semibold text-ink"
          >
            Checklist
          </h2>
          <p className="mt-1 text-sm text-muted">
            Tick, edit, add or remove rows. Confirmed rows come from the
            request; the rest stay marked To be confirmed.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <CopyButton
            text={markdown}
            label="Copy as Markdown"
            variant="primary"
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onReset}
            disabled={!edited}
          >
            Reset to generated
          </button>
          <button type="button" className="btn btn-secondary" onClick={addRow}>
            Add row
          </button>
        </div>
      </div>

      {edited ? (
        <p className="mt-2 text-xs text-muted">
          Your checklist edits and tick states are kept when the request
          changes. Reset to generated to rebuild it from the latest review (
          {generatedRows.length} {generatedRows.length === 1 ? 'row' : 'rows'}).
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p className="panel mt-4 p-4 text-sm text-muted">
          No checklist rows yet. Add one, or analyse a request.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((row, index) => (
            <li key={row.id} className="panel p-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <label className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 text-sm font-medium text-ink">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-brand"
                    checked={row.done}
                    onChange={(event) =>
                      updateRow(row.id, { done: event.target.checked })
                    }
                  />
                  Done
                </label>

                <div className="min-w-0 flex-1">
                  <label htmlFor={`checklist-${row.id}`} className="sr-only">
                    Checklist item {index + 1}
                  </label>
                  <input
                    id={`checklist-${row.id}`}
                    className={`input py-2 ${
                      row.done ? 'text-muted line-through' : ''
                    }`}
                    value={row.text}
                    onChange={(event) =>
                      updateRow(row.id, { text: event.target.value })
                    }
                  />
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`badge ${
                      row.confirmed ? 'badge-confirmed' : 'badge-missing'
                    }`}
                  >
                    {row.confirmed ? 'Confirmed' : 'To be confirmed'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => removeRow(row.id)}
                    aria-label={`Delete checklist item ${index + 1}`}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
