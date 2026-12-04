import { Fragment, useMemo } from 'react';
import { REPLY_SEPARATOR, type Item } from '../engine';

interface QuoteSegment {
  kind: 'quote';
  text: string;
  start: number;
  end: number;
  itemId: string;
  label: 'confirmed' | 'unclear';
  title: string;
  related: boolean;
}

interface TextSegment {
  kind: 'text';
  text: string;
  start: number;
}

type Segment = QuoteSegment | TextSegment;

const LABEL_TEXT: Record<'confirmed' | 'unclear', string> = {
  confirmed: 'Confirmed',
  unclear: 'Unclear',
};

interface SourceTextProps {
  input: string;
  items: Item[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function buildSegments(input: string, items: Item[]): Segment[] {
  const ranges: Array<Omit<QuoteSegment, 'kind' | 'text'>> = [];

  for (const item of items) {
    if (!item.quote || item.label === 'missing') continue;
    if (item.label !== 'confirmed' && item.label !== 'unclear') continue;
    ranges.push({
      start: item.quote.start,
      end: item.quote.end,
      itemId: item.id,
      label: item.label,
      title: item.title,
      related: false,
    });
  }

  for (const item of items) {
    for (const related of item.relatedQuotes ?? []) {
      const overlaps = ranges.some(
        (range) => range.start < related.end && related.start < range.end,
      );
      if (overlaps) continue;
      ranges.push({
        start: related.start,
        end: related.end,
        itemId: item.id,
        label: 'unclear',
        title: item.title,
        related: true,
      });
    }
  }

  ranges.sort(
    (a, b) => a.start - b.start || b.end - b.start - (a.end - a.start),
  );

  const segments: Segment[] = [];
  let cursor = 0;

  for (const range of ranges) {
    if (range.start < cursor || range.end <= range.start) continue;

    if (range.start > cursor) {
      segments.push({
        kind: 'text',
        text: input.slice(cursor, range.start),
        start: cursor,
      });
    }

    segments.push({
      ...range,
      kind: 'quote',
      text: input.slice(range.start, range.end),
    });
    cursor = range.end;
  }

  if (cursor < input.length) {
    segments.push({
      kind: 'text',
      text: input.slice(cursor),
      start: cursor,
    });
  }

  return segments;
}

export function SourceText({
  input,
  items,
  selectedId,
  onSelect,
}: SourceTextProps) {
  const segments = useMemo(() => buildSegments(input, items), [input, items]);
  const highlightCount = segments.filter(
    (segment) => segment.kind === 'quote',
  ).length;
  const includesReply = input.includes(REPLY_SEPARATOR);

  return (
    <section
      id="source-panel"
      className="panel self-start p-4 sm:p-5 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)]"
      aria-labelledby="source-heading"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="source-heading" className="text-lg font-semibold text-ink">
          {includesReply ? 'Request and client reply' : 'Original request'}
        </h2>
        <span className="text-xs text-muted">
          {input.length.toLocaleString('en-GB')} characters · {highlightCount}{' '}
          highlighted {highlightCount === 1 ? 'quote' : 'quotes'}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted">
        Highlights use the verified quotes in the review. Select a highlight to
        open its card, or a card to find its highlight.
      </p>

      <div className="source-scroll mt-3 max-h-96 overflow-auto rounded-lg border border-line bg-raised p-4 text-sm leading-7 text-ink lg:max-h-[calc(100vh-13rem)]">
        <div className="whitespace-pre-wrap break-words">
          {segments.map((segment) => {
            if (segment.kind === 'text') {
              return (
                <Fragment key={`text-${segment.start}`}>
                  {segment.text}
                </Fragment>
              );
            }

            const active = selectedId === segment.itemId;
            return (
              <button
                key={`quote-${segment.itemId}-${segment.start}-${segment.end}-${segment.related ? 'related' : 'primary'}`}
                type="button"
                id={segment.related ? undefined : `source-${segment.itemId}`}
                className="quote-mark"
                data-label={segment.label}
                data-active={active ? 'true' : 'false'}
                data-related={segment.related ? 'true' : 'false'}
                aria-label={`${LABEL_TEXT[segment.label]} quote${
                  segment.related ? ' (also cited)' : ''
                }: ${segment.text}. Show ${segment.title} in the review.`}
                onClick={() => onSelect(segment.itemId)}
              >
                {segment.text}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted"
        role="group"
        aria-label="Highlight legend"
      >
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-sm border border-line bg-confirmed-soft"
          />
          Confirmed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-sm border border-line bg-unclear-soft"
          />
          Unclear
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-sm border border-dashed border-muted bg-transparent"
          />
          Also cited by a conflict
        </span>
      </div>
    </section>
  );
}
