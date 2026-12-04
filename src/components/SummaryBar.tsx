import type { ReactNode } from 'react';
import type { Analysis, Label } from '../engine';

export type ReviewFilter = Label | 'all';

const FILTERS: Array<{ key: ReviewFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'unclear', label: 'Unclear' },
  { key: 'missing', label: 'Missing' },
];

interface SummaryBarProps {
  analysis: Analysis;
  filter: ReviewFilter;
  onFilter: (filter: ReviewFilter) => void;
  actions?: ReactNode;
}

export function SummaryBar({
  analysis,
  filter,
  onFilter,
  actions,
}: SummaryBarProps) {
  const { confirmed, unclear, missing } = analysis.stats;
  const countFor = (key: ReviewFilter): number =>
    key === 'all' ? analysis.items.length : analysis.stats[key];

  return (
    <section
      className="panel flex flex-col gap-4 p-4 sm:p-5"
      aria-labelledby="summary-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="summary-heading" className="text-lg font-semibold text-ink">
          Results
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <p
            className="text-sm font-semibold text-ink"
            role="status"
            aria-live="polite"
          >
            {confirmed} Confirmed, {unclear} Unclear, {missing} Missing
          </p>
          {actions}
        </div>
      </div>

      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Filter review items"
      >
        {FILTERS.map((entry) => (
          <button
            key={entry.key}
            type="button"
            className="chip"
            aria-pressed={filter === entry.key}
            onClick={() => onFilter(entry.key)}
          >
            {entry.label}
            <span className="text-xs tabular-nums text-muted">
              {countFor(entry.key)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
