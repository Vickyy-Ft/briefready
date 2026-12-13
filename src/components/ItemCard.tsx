import type { Category, Item, Label } from '../engine';

const LABEL_TEXT: Record<Label, string> = {
  confirmed: 'Confirmed',
  unclear: 'Unclear',
  missing: 'Missing',
};

const LABEL_CLASS: Record<Label, string> = {
  confirmed: 'badge badge-confirmed',
  unclear: 'badge badge-unclear',
  missing: 'badge badge-missing',
};

function labelForCategory(category: Category): string {
  const text = category.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

interface ItemCardProps {
  item: Item;
  selected: boolean;
  onSelect: (id: string) => void;
}

export function ItemCard({ item, selected, onSelect }: ItemCardProps) {
  const related = item.relatedSourceQuotes ?? [];
  const hasRelated = related.length > 0;

  return (
    <li
      id={`item-${item.id}`}
      className={`source-anchor item-card panel cursor-pointer p-4 transition-colors ${
        selected ? 'item-card-selected' : ''
      }`}
      data-selected={selected ? 'true' : 'false'}
      onClick={() => onSelect(item.id)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={LABEL_CLASS[item.label]}>
            {LABEL_TEXT[item.label]}
          </span>
          {item.sourceLabel ? (
            <span className="source-tag">
              <span className="source-dot" aria-hidden="true" />
              {item.sourceLabel}
            </span>
          ) : null}
        </div>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
          {labelForCategory(item.category)}
        </span>
      </div>

      <h3 className="mt-2 text-base font-semibold leading-6 text-ink">
        {item.title}
      </h3>

      {item.quote ? (
        <>
          <blockquote className="item-quote mt-2 pl-3 text-sm leading-6 text-ink">
            “{item.quote.text}”
          </blockquote>
          <p className="mt-2 text-sm leading-6 text-muted">{item.reason}</p>
        </>
      ) : (
        <div className="mt-2 flex flex-wrap items-start gap-2 text-sm leading-6 text-muted">
          <span className="badge badge-neutral">No quote</span>
          <p className="min-w-0 flex-1">{item.reason}</p>
        </div>
      )}

      {hasRelated ? (
        <div className="mt-3 border-l-2 border-mark pl-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-mark-text">
            {item.label === 'unclear' ? 'The other side' : 'Also cited'}
          </p>
          <ul className="mt-1 space-y-2 text-sm leading-6 text-ink">
            {related.map((entry) => (
              <li
                key={`${entry.sourceId}-${entry.quote.start}-${entry.quote.end}`}
              >
                <span className="source-tag mb-1">
                  <span className="source-dot" aria-hidden="true" />
                  {entry.sourceLabel}
                </span>
                <span className="block italic">“{entry.quote.text}”</span>
              </li>
            ))}
          </ul>
        </div>
      ) : item.relatedQuotes && item.relatedQuotes.length > 0 ? (
        <div className="mt-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            Also cited
          </p>
          <ul className="mt-1 space-y-1 text-sm leading-6 text-ink">
            {item.relatedQuotes.map((quote) => (
              <li key={`${quote.start}-${quote.end}`}>“{quote.text}”</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {item.source === 'ai' ? (
          <span className="badge badge-ai">AI-suggested</span>
        ) : null}
        {item.resolvedByReply ? (
          <span className="badge badge-confirmed">
            Updated from client reply
          </span>
        ) : null}
        {item.category === 'conflict' ? (
          <span className="badge badge-conflict">Contradiction</span>
        ) : null}
        {item.quote ? (
          <button
            type="button"
            className="btn btn-ghost ml-auto"
            onClick={(event) => {
              event.stopPropagation();
              onSelect(item.id);
            }}
          >
            Show quote in source
          </button>
        ) : null}
      </div>
    </li>
  );
}
