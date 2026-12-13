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
        <div>
          <p className="eyebrow">02 / Review</p>
          <h2
            id="summary-heading"
            className="mt-0.5 text-xl font-semibold text-ink"
          >
            The split
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p
            className="rounded-[6px] border border-hairline bg-paper-2 px-2.5 py-1.5 font-mono text-[11px] font-medium tracking-[0.02em] text-ink"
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
            <span className="font-mono text-[11px] tabular-nums text-ink-2">
              {countFor(entry.key)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
