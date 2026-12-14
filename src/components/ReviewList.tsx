import type { Item } from '../engine';
import { ItemCard } from './ItemCard';
import type { ReviewFilter } from './SummaryBar';

const FILTER_EMPTY: Record<ReviewFilter, string> = {
  all: 'No items to review.',
  confirmed: 'No Confirmed items in this request yet.',
  unclear: 'No Unclear items in this request.',
  missing: 'No Missing items in this request.',
};

interface ReviewListProps {
  onReview?: (
    id: string,
    status: Item['label'] | 'irrelevant',
    text: string,
  ) => void;
  items: Item[];
  filter: ReviewFilter;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function ReviewList({
  items,
  filter,
  selectedId,
  onReview,
  onSelect,
}: ReviewListProps) {
  const visible =
    filter === 'all' ? items : items.filter((item) => item.label === filter);

  if (visible.length === 0) {
    return (
      <p className="panel p-4 text-sm text-muted" role="status">
        {FILTER_EMPTY[filter]}
      </p>
    );
  }

  return (
    <div>
      <p className="mb-3 text-sm text-ink-2">
        {visible.length} {visible.length === 1 ? 'item' : 'items'} shown.
        Confirmed and Unclear cards quote their source; Missing cards never do.
      </p>
      <ul className="space-y-3">
        {visible.map((item) => (
          <ItemCard
            key={item.id}
            onReview={onReview}
            item={item}
            selected={selectedId === item.id}
            onSelect={onSelect}
          />
        ))}
      </ul>
    </div>
  );
}
