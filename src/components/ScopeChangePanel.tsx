import type { ScopeChangeKind, ScopeChangeReport } from '../engine';

const KIND_META: Record<
  ScopeChangeKind,
  { label: string; badgeClass: string }
> = {
  added: { label: 'New requirement', badgeClass: 'badge badge-ai' },
  conflicted: { label: 'Conflict', badgeClass: 'badge badge-conflict' },
  removed: { label: 'Removed', badgeClass: 'badge badge-high' },
  answered: { label: 'Question answered', badgeClass: 'badge badge-confirmed' },
  agreed: { label: 'Already agreed', badgeClass: 'badge badge-neutral' },
};

interface ScopeChangePanelProps {
  mode: 'preview' | 'applied';
  report: ScopeChangeReport;
  canUndo: boolean;
  onApply?: () => void;
  onDismiss?: () => void;
  onUndo?: () => void;
}

export function ScopeChangePanel({
  mode,
  report,
  canUndo,
  onApply,
  onDismiss,
  onUndo,
}: ScopeChangePanelProps) {
  const activeChanges = report.entries.filter(
    (entry) => entry.kind !== 'agreed',
  );
  const agreedEntries = report.entries.filter(
    (entry) => entry.kind === 'agreed',
  );
  const { summary } = report;

  return (
    <section
      className="panel p-4 sm:p-5"
      aria-labelledby="scope-change-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Scope change detection</p>
          <h2
            id="scope-change-heading"
            className="mt-1 text-lg font-semibold text-ink"
          >
            {mode === 'preview'
              ? report.hasChanges
                ? 'New scope detected — preview before applying'
                : 'No scope changes detected'
              : 'Scope changes applied'}
          </h2>
          <p className="mt-1 text-sm text-ink-2">
            {summary.added} new · {summary.conflicted} conflicting ·{' '}
            {summary.removed} removed · {summary.answered} answered ·{' '}
            {summary.agreed} already agreed
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'preview' && onApply ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={onApply}
            >
              Apply scope changes
            </button>
          ) : null}
          {mode === 'preview' && onDismiss ? (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onDismiss}
            >
              Dismiss preview
            </button>
          ) : null}
          {mode === 'applied' && canUndo && onUndo ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onUndo}
            >
              Undo scope update
            </button>
          ) : null}
        </div>
      </div>

      {activeChanges.length > 0 ? (
        <ul className="mt-4 space-y-2.5">
          {activeChanges.map((entry) => {
            const meta = KIND_META[entry.kind];
            return (
              <li
                key={entry.id}
                className="rounded-[8px] border border-hairline bg-paper-2 p-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-ink">{entry.title}</span>
                  <span className={meta.badgeClass}>{meta.label}</span>
                </div>
                <p className="mt-1 text-xs text-ink-2">{entry.detail}</p>
                {entry.beforeText || entry.afterText ? (
                  <p className="mt-1.5 font-mono text-xs text-ink">
                    {entry.beforeText ? `"${entry.beforeText}"` : null}
                    {entry.beforeText && entry.afterText ? ' → ' : null}
                    {entry.afterText ? `"${entry.afterText}"` : null}
                  </p>
                ) : null}
                <p className="mt-1.5 text-xs font-medium text-ink-2">
                  Suggested action: {entry.suggestedAction}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-ink-2">
          All {summary.agreed} agreed requirements remain unchanged.
        </p>
      )}

      {agreedEntries.length > 0 ? (
        <details className="mt-3 text-xs text-ink-2">
          <summary className="inline-flex min-h-9 cursor-pointer items-center font-semibold text-ink">
            Already agreed ({agreedEntries.length})
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {agreedEntries.map((entry) => (
              <li key={entry.id}>
                {entry.title}
                {entry.beforeText ? `: "${entry.beforeText}"` : ''}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
