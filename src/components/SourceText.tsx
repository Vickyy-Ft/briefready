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
  anchor: boolean;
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
      anchor: false,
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
        anchor: false,
      });
    }
  }

  const usable = ranges.filter(
    (range) =>
      range.start >= 0 &&
      range.end <= input.length &&
      range.end > range.start,
  );

  // Split the request at every quote boundary. Each slice belongs to the
  // narrowest quote covering it, so a nested quote stays selectable instead of
  // being swallowed by the longer quote around it.
  const boundaries = new Set<number>([0, input.length]);
  for (const range of usable) {
    boundaries.add(range.start);
    boundaries.add(range.end);
  }
  const points = [...boundaries].sort((a, b) => a - b);
  const anchored = new Set<string>();
  const pieces: Segment[] = [];

  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index] ?? 0;
    const end = points[index + 1] ?? input.length;
    if (end <= start) continue;

    const covering = usable
      .filter((range) => range.start <= start && range.end >= end)
      .sort(
        (a, b) =>
          a.end - a.start - (b.end - b.start) || a.start - b.start,
      );
    const chosen = covering[0];

    if (!chosen) {
      pieces.push({
        kind: 'text',
        text: input.slice(start, end),
        start,
      });
      continue;
    }

    const anchor = !chosen.related && !anchored.has(chosen.itemId);
    if (anchor) anchored.add(chosen.itemId);

    pieces.push({
      ...chosen,
      anchor,
      kind: 'quote',
      text: input.slice(start, end),
      start,
      end,
    });
  }

  // Rejoin adjacent slices that resolve to the same item so the underline does
  // not break at a boundary owned by another quote.
  const merged: Segment[] = [];
  for (const piece of pieces) {
    const previous = merged[merged.length - 1];

    if (previous?.kind === 'text' && piece.kind === 'text') {
      previous.text += piece.text;
      continue;
    }

    if (
      previous?.kind === 'quote' &&
      piece.kind === 'quote' &&
      previous.itemId === piece.itemId &&
      previous.related === piece.related &&
      previous.end === piece.start
    ) {
      previous.text += piece.text;
      previous.end = piece.end;
      previous.anchor = previous.anchor || piece.anchor;
      continue;
    }

    merged.push(piece);
  }

  return merged;
}

export function SourceText({
  input,
  items,
  selectedId,
  onSelect,
}: SourceTextProps) {
  const segments = useMemo(() => buildSegments(input, items), [input, items]);
  const highlightCount = new Set(
    segments
      .filter((segment) => segment.kind === 'quote')
      .map((segment) => segment.itemId),
  ).size;
  const includesReply = input.includes(REPLY_SEPARATOR);
  const hasConfirmedHighlight = segments.some(
    (segment) => segment.kind === 'quote' && segment.label === 'confirmed',
  );
  const hasUnclearHighlight = segments.some(
    (segment) =>
      segment.kind === 'quote' &&
      segment.label === 'unclear' &&
      !segment.related,
  );
  const hasConflict = items.some((item) => item.category === 'conflict');
  const showLegend =
    hasConfirmedHighlight || hasUnclearHighlight || hasConflict;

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
                id={!segment.related && segment.anchor ? `source-${segment.itemId}` : undefined}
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

      {showLegend ? (
        <div
          className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted"
          role="group"
          aria-label="Highlight legend"
        >
          {hasConfirmedHighlight ? (
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 rounded-sm border border-line bg-confirmed-soft"
              />
              Confirmed
            </span>
          ) : null}
          {hasUnclearHighlight ? (
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 rounded-sm border border-line bg-unclear-soft"
              />
              Unclear
            </span>
          ) : null}
          {hasConflict ? (
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 rounded-sm border border-dashed border-muted bg-transparent"
              />
              Also cited by a conflict
            </span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
