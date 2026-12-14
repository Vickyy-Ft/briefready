import { Fragment, useMemo } from 'react';
import {
  REPLY_SEPARATOR,
  sourceKindLabel,
  type Item,
  type SourceInput,
} from '../engine';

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
  /**
   * Every item that cites this exact range. A confirmed value and the conflict
   * that repeats it share one visible mark, but each card still needs its own
   * scroll anchor.
   */
  anchors: string[];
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
  input?: string;
  sources?: SourceInput[];
  items: Item[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function buildSegments(
  input: string,
  items: Item[],
  sourceId: string,
): Segment[] {
  const ranges: Array<Omit<QuoteSegment, 'kind' | 'text'>> = [];

  for (const item of items) {
    if (!item.quote || item.label === 'missing') continue;
    if (item.label !== 'confirmed' && item.label !== 'unclear') continue;
    if (item.sourceId && item.sourceId !== sourceId) continue;

    ranges.push({
      start: item.quote.start,
      end: item.quote.end,
      itemId: item.id,
      label: item.label,
      title: item.title,
      related: false,
      anchor: false,
      anchors: [item.id],
    });
  }

  for (const item of items) {
    const isPrimary = !item.sourceId || item.sourceId === sourceId;
    const relatedQuotes = item.relatedSourceQuotes
      ? item.relatedSourceQuotes
          .filter((entry) => entry.sourceId === sourceId)
          .map((entry) => entry.quote)
      : isPrimary
        ? (item.relatedQuotes ?? [])
        : [];
    if (!isPrimary && relatedQuotes.length === 0) continue;

    for (const related of relatedQuotes) {
      const exact = ranges.find(
        (range) => range.start === related.start && range.end === related.end,
      );
      if (exact) {
        if (!exact.anchors.includes(item.id)) exact.anchors.push(item.id);
        continue;
      }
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
        anchors: [item.id],
      });
    }
  }

  const usable = ranges.filter(
    (range) =>
      range.start >= 0 && range.end <= input.length && range.end > range.start,
  );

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
      .sort((a, b) => a.end - a.start - (b.end - b.start) || a.start - b.start);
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

    // A confirmed value and a conflict can cite the exact same range. They
    // render as one visible mark, but both review cards need an anchor.
    const anchors = [
      ...new Set(
        covering
          .filter(
            (range) => range.start === chosen.start && range.end === chosen.end,
          )
          .flatMap((range) => range.anchors),
      ),
    ];

    pieces.push({
      ...chosen,
      anchors,
      anchor,
      kind: 'quote',
      text: input.slice(start, end),
      start,
      end,
    });
  }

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
      for (const id of piece.anchors) {
        if (!previous.anchors.includes(id)) previous.anchors.push(id);
      }
      continue;
    }

    merged.push(piece);
  }

  return merged;
}

function SourceBlock({
  source,
  items,
  selectedId,
  onSelect,
  fallbackSourceId,
}: {
  source: SourceInput;
  items: Item[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  fallbackSourceId: string;
}) {
  const segments = useMemo(
    () => buildSegments(source.text, items, fallbackSourceId),
    [source.text, items, fallbackSourceId],
  );
  const highlightCount = new Set(
    segments
      .filter((segment) => segment.kind === 'quote')
      .map((segment) => segment.itemId),
  ).size;

  return (
    <article className="source-block" aria-label={`Source: ${source.label}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-2">
          <span className="source-dot" aria-hidden="true" />
          <h3 className="truncate text-sm font-semibold text-ink">
            {source.label}
          </h3>
          <span className="badge badge-neutral">
            {sourceKindLabel(source.kind)}
          </span>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
          {highlightCount} highlighted
        </span>
      </header>

      <div className="source-scroll mt-3 max-h-72 overflow-auto rounded-[6px] border border-line bg-paper p-4 text-sm leading-7 text-ink">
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
            const anchorId =
              !segment.related && segment.anchor
                ? `source-${segment.itemId}`
                : undefined;
            return (
              <button
                key={`quote-${segment.itemId}-${segment.start}-${segment.end}-${segment.related ? 'related' : 'primary'}`}
                type="button"
                id={anchorId}
                className="quote-mark"
                data-label={segment.label}
                data-active={active ? 'true' : 'false'}
                data-related={segment.related ? 'true' : 'false'}
                data-cited={segment.anchors.length > 1 ? 'true' : 'false'}
                aria-label={`${LABEL_TEXT[segment.label]} quote${
                  segment.related ? ' (also cited)' : ''
                } in ${source.label}: ${segment.text}. Show ${segment.title} in the review.`}
                onClick={() => onSelect(segment.itemId)}
              >
                {segment.text}
                {segment.anchors
                  .filter((id) => id !== segment.itemId)
                  .map((id) => (
                    <span
                      key={id}
                      id={`source-${id}`}
                      className="source-anchor"
                      aria-hidden="true"
                      data-source-anchor="true"
                    />
                  ))}
              </button>
            );
          })}
        </div>
      </div>
    </article>
  );
}

export function SourceText({
  input,
  sources,
  items,
  selectedId,
  onSelect,
}: SourceTextProps) {
  const displaySources = useMemo(
    () =>
      sources && sources.length > 0
        ? sources
        : [
            {
              id: 'primary',
              label: input?.includes(REPLY_SEPARATOR)
                ? 'Request and client reply'
                : 'Original request',
              kind: 'email' as const,
              text: input ?? '',
            },
          ],
    [input, sources],
  );

  const allSegments = useMemo(
    () =>
      displaySources.flatMap((source, index) =>
        buildSegments(
          source.text,
          items,
          source.id ?? displaySources[index]?.id ?? 'primary',
        ),
      ),
    [displaySources, items],
  );

  const totalCharacters = displaySources.reduce(
    (sum, source) => sum + source.text.length,
    0,
  );
  const highlightCount = new Set(
    allSegments
      .filter((segment) => segment.kind === 'quote')
      .map((segment) => segment.itemId),
  ).size;
  const hasConfirmedHighlight = allSegments.some(
    (segment) => segment.kind === 'quote' && segment.label === 'confirmed',
  );
  const hasUnclearHighlight = allSegments.some(
    (segment) =>
      segment.kind === 'quote' &&
      segment.label === 'unclear' &&
      !segment.related,
  );
  const hasConflictCitation = allSegments.some(
    (segment) =>
      segment.kind === 'quote' &&
      (segment.related || segment.anchors.length > 1),
  );
  const showLegend =
    hasConfirmedHighlight || hasUnclearHighlight || hasConflictCitation;
  const isRequestAndReply =
    displaySources.length === 2 &&
    displaySources.some((source) => source.kind === 'reply');
  const heading =
    displaySources.length > 1
      ? isRequestAndReply
        ? 'Request and client reply'
        : 'Sources and quotes'
      : displaySources[0]?.label === 'Original request'
        ? 'Original request'
        : (displaySources[0]?.label ?? 'Original request');

  return (
    <section
      id="source-panel"
      className="panel self-start p-4 sm:p-5 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-auto"
      aria-labelledby="source-heading"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="eyebrow">Evidence</p>
          <h2
            id="source-heading"
            className="mt-1 text-lg font-semibold text-ink"
          >
            {heading}
          </h2>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
          {displaySources.length}{' '}
          {displaySources.length === 1 ? 'source' : 'sources'} ·{' '}
          {highlightCount} {highlightCount === 1 ? 'quote' : 'quotes'}
        </span>
      </div>
      <p className="mt-1 text-xs leading-5 text-muted">
        Every highlight is an exact quote from its labelled source. Select one
        to open its card, or select a card to find its quote.
      </p>

      <div className="mt-3 space-y-4">
        {displaySources.map((source, index) => (
          <SourceBlock
            key={source.id}
            source={source}
            items={items}
            selectedId={selectedId}
            onSelect={onSelect}
            fallbackSourceId={
              source.id ?? displaySources[index]?.id ?? 'primary'
            }
          />
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {showLegend ? (
          <div
            className="flex flex-wrap items-center gap-4 text-xs text-muted"
            role="group"
            aria-label="Highlight legend"
          >
            {hasConfirmedHighlight ? (
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 rounded-sm border border-line bg-pass-tint"
                />
                Confirmed
              </span>
            ) : null}
            {hasUnclearHighlight ? (
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 rounded-sm border border-line bg-highlight-tint"
                />
                Unclear
              </span>
            ) : null}
            {hasConflictCitation ? (
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 rounded-sm border border-dashed border-mark bg-transparent"
                />
                Also cited by a conflict
              </span>
            ) : null}
          </div>
        ) : (
          <span />
        )}
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
          {totalCharacters.toLocaleString('en-GB')} characters
        </span>
      </div>
    </section>
  );
}
