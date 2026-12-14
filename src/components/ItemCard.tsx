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
  onReview?: (id: string, status: Label | 'irrelevant', text: string) => void;
  item: Item;
  selected: boolean;
  onSelect: (id: string) => void;
}

export function ItemCard({
  item,
  selected,
  onSelect,
  onReview,
}: ItemCardProps) {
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

      {item.reviewedText && (
        <span className="badge badge-neutral mt-2">
          {item.label === 'confirmed' ? 'User confirmed' : 'User reviewed'}
        </span>
      )}
      {onReview && (
        <details
          onClick={(event) => event.stopPropagation()}
          className="mt-2 text-sm"
        >
          <summary className="cursor-pointer py-1.5 text-xs font-medium text-ink-2 hover:text-ink">
            Verify requirement
          </summary>
          <form
            className="mt-2 space-y-2.5 rounded-[6px] border border-hairline bg-paper-2 p-3"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = new FormData(form);
              const text = String(data.get('requirement')).trim();
              if (text) {
                onReview(
                  item.id,
                  String(data.get('status')) as Label | 'irrelevant',
                  text,
                );
                form.closest('details')?.removeAttribute('open');
              }
            }}
          >
            <label className="block text-xs font-semibold text-ink">
              Review status
              <select
                className="input mt-1 text-sm"
                name="status"
                defaultValue={item.label}
              >
                {['confirmed', 'unclear', 'missing', 'irrelevant'].map(
                  (value) => (
                    <option key={value}>{value}</option>
                  ),
                )}
              </select>
            </label>
            <label className="block text-xs font-semibold text-ink">
              Requirement or reason
              <input
                className="input mt-1 text-sm"
                required
                maxLength={500}
                name="requirement"
                defaultValue={item.reviewedText ?? item.quote?.text ?? ''}
              />
            </label>
            <button type="submit" className="btn btn-secondary text-xs">
              Save verification
            </button>
          </form>
        </details>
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
