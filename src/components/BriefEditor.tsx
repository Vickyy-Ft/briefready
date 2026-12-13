import { CopyButton } from './CopyButton';

interface BriefEditorProps {
  brief: string;
  generatedBrief: string;
  showSourceQuotes: boolean;
  edited: boolean;
  onBriefChange: (value: string) => void;
  onToggleSourceQuotes: (value: boolean) => void;
  onReset: () => void;
}

export function BriefEditor({
  brief,
  generatedBrief,
  showSourceQuotes,
  edited,
  onBriefChange,
  onToggleSourceQuotes,
  onReset,
}: BriefEditorProps) {
  return (
    <section aria-labelledby="brief-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">04 / Draft</p>
          <h2
            id="brief-heading"
            className="mt-1 text-lg font-semibold text-ink"
          >
            Draft brief
          </h2>
          <p className="mt-1 text-sm text-muted">
            Edit anything before you send it. The generated draft only uses
            Confirmed details.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <CopyButton text={brief} label="Copy brief" variant="primary" />
          <button type="button" className="btn btn-secondary" onClick={onReset}>
            Reset to generated
          </button>
        </div>
      </div>

      <div className="mt-4">
        <label
          htmlFor="brief-textarea"
          className="text-sm font-semibold text-ink"
        >
          Brief (editable Markdown)
        </label>
        <textarea
          id="brief-textarea"
          className="input mt-2 min-h-96 resize-y font-serif text-[15px] leading-7"
          value={brief}
          spellCheck={false}
          onChange={(event) => onBriefChange(event.target.value)}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            className="h-4 w-4 accent-brand"
            checked={showSourceQuotes}
            onChange={(event) => onToggleSourceQuotes(event.target.checked)}
          />
          Show source quotes
        </label>
        <p className="text-xs text-muted">
          {edited
            ? 'Your edits are kept when the request changes. Use Reset to generated to apply the latest review or the source-quote setting.'
            : 'Turning source quotes on or off updates the generated draft.'}
        </p>
      </div>

      <details className="mt-4 text-sm text-muted">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-ink">
          Generated version
        </summary>
        <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-raised p-3 font-mono text-xs leading-6 text-ink">
          {generatedBrief}
        </pre>
      </details>
    </section>
  );
}
