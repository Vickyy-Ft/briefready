import type { RefObject } from 'react';
import {
  MAX_SOURCE_LENGTH,
  MAX_SOURCES,
  MAX_TOTAL_SOURCE_LENGTH,
  sourceKindLabel,
  type SourceInput,
  type SourceKind,
} from '../engine';
import { EXAMPLE_REQUEST, EXAMPLES, type ExampleRequest } from './examples';

export const AI_NOTICE =
  'Your request text will be sent to an AI provider for analysis. Leave this off to keep everything in your browser.';

export const PRIVACY_NOTICE_OFF =
  'Analysis runs locally and drafts are saved in this browser.';
export const PRIVACY_NOTICE_ON =
  'AI assist is on: your text is sent to an AI provider to be analysed.';

const SOURCE_KINDS: SourceKind[] = [
  'email',
  'call',
  'whatsapp',
  'document',
  'reply',
  'other',
];

interface InputPanelProps {
  sources: SourceInput[];
  onChange: (sources: SourceInput[]) => void;
  onAnalyse: () => void;
  onTryExample: (example: ExampleRequest) => void;
  onClear: () => void;
  error: string;
  textareaRef: RefObject<HTMLTextAreaElement>;
  aiEnabled: boolean;
  onAiToggle: (value: boolean) => void;
  aiMessage: string;
  aiBusy: boolean;
}

function newSource(index: number): SourceInput {
  const suffix =
    globalThis.crypto && 'randomUUID' in globalThis.crypto
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id: `source-${suffix}`,
    label: `Source ${index}`,
    kind: 'other',
    text: '',
  };
}

export function InputPanel({
  sources,
  onChange,
  onAnalyse,
  onTryExample,
  onClear,
  error,
  textareaRef,
  aiEnabled,
  onAiToggle,
  aiMessage,
  aiBusy,
}: InputPanelProps) {
  const totalLength = sources.reduce(
    (sum, source) => sum + source.text.length,
    0,
  );
  const totalOver = totalLength > MAX_TOTAL_SOURCE_LENGTH;
  const nonEmptySources = sources.filter(
    (source) => source.text.trim().length > 0,
  ).length;
  const aiAvailable = nonEmptySources <= 1;

  function updateSource(id: string, patch: Partial<SourceInput>): void {
    onChange(
      sources.map((source) =>
        source.id === id ? { ...source, ...patch } : source,
      ),
    );
  }

  function removeSource(id: string): void {
    if (sources.length === 1) return;
    onChange(sources.filter((source) => source.id !== id));
  }

  function addSource(): void {
    if (sources.length >= MAX_SOURCES) return;
    onChange([...sources, newSource(sources.length + 1)]);
  }

  return (
    <section
      className="panel overflow-hidden"
      aria-labelledby="request-heading"
    >
      <div className="border-b-[1.5px] border-ink bg-paper-2 px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow eyebrow-mark">01 / Intake</p>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-2">
            {sources.length} of {MAX_SOURCES} sources
          </p>
        </div>
        <h1
          id="request-heading"
          className="mt-2 max-w-2xl font-sans text-[1.65rem] font-semibold leading-[1.12] tracking-[-0.035em] text-ink sm:text-[2rem]"
        >
          What did the client ask for?
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-2">
          Add the email, call notes or messages. Every quote stays tied to the
          source it came from; contradictions are shown, never silently
          resolved.
        </p>
      </div>

      <form
        className="p-4 sm:p-6"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onAnalyse();
        }}
      >
        <div className="space-y-4">
          {sources.map((source, index) => {
            const overLimit = source.text.length > MAX_SOURCE_LENGTH;
            const overBy = source.text.length - MAX_SOURCE_LENGTH;
            const textId =
              index === 0 ? 'request-input' : `request-input-${source.id}`;
            const textLabel =
              index === 0 && source.label.trim() === 'Client request'
                ? 'Client request'
                : `${source.label.trim() || `Source ${index + 1}`} text`;
            const countId = `request-count-${source.id}`;
            const errorId = `request-error-${source.id}`;

            return (
              <article
                key={source.id}
                className="rounded-[8px] border-[1.5px] border-hairline-strong bg-paper"
                aria-label={`Source ${index + 1}`}
              >
                <div className="flex flex-wrap items-end gap-3 border-b border-hairline bg-paper-2 px-3 py-3 sm:px-4">
                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor={`source-label-${source.id}`}
                      className="eyebrow"
                    >
                      Source {String(index + 1).padStart(2, '0')}
                    </label>
                    <input
                      id={`source-label-${source.id}`}
                      className="mt-1 w-full border-0 bg-transparent p-0 text-sm font-semibold text-ink outline-none placeholder:text-ink-faint focus:ring-0"
                      value={source.label}
                      maxLength={80}
                      aria-label={`Source ${index + 1} label`}
                      placeholder="Where did this come from?"
                      onChange={(event) =>
                        updateSource(source.id, { label: event.target.value })
                      }
                    />
                  </div>

                  <div className="w-32 shrink-0">
                    <label
                      htmlFor={`source-kind-${source.id}`}
                      className="eyebrow"
                    >
                      Type
                    </label>
                    <select
                      id={`source-kind-${source.id}`}
                      className="mt-1 w-full rounded-[4px] border border-hairline bg-paper px-2 py-1 text-xs text-ink"
                      value={source.kind}
                      aria-label={`Source ${index + 1} type`}
                      onChange={(event) =>
                        updateSource(source.id, {
                          kind: event.target.value as SourceKind,
                        })
                      }
                    >
                      {SOURCE_KINDS.map((kind) => (
                        <option key={kind} value={kind}>
                          {sourceKindLabel(kind)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {sources.length > 1 ? (
                    <button
                      type="button"
                      className="btn btn-ghost min-h-9 px-2 py-1 text-xs"
                      onClick={() => removeSource(source.id)}
                      aria-label={`Remove source ${index + 1}`}
                    >
                      Remove
                    </button>
                  ) : null}
                </div>

                <div className="p-3 sm:p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <label
                      htmlFor={textId}
                      className="text-sm font-semibold text-ink"
                    >
                      {textLabel}
                    </label>
                    <span
                      id={countId}
                      className={`font-mono text-[10px] uppercase tracking-[0.1em] ${
                        overLimit
                          ? 'font-semibold text-mark-text'
                          : 'text-ink-2'
                      }`}
                    >
                      {source.text.length.toLocaleString('en-GB')} /{' '}
                      {MAX_SOURCE_LENGTH.toLocaleString('en-GB')} characters
                    </span>
                  </div>

                  <textarea
                    ref={index === 0 ? textareaRef : undefined}
                    id={textId}
                    name={`request-${source.id}`}
                    className="input mt-2 min-h-36 resize-y text-base leading-7"
                    value={source.text}
                    rows={index === 0 ? 7 : 5}
                    spellCheck
                    aria-describedby={`${countId}${overLimit ? ` ${errorId}` : ''}`}
                    aria-invalid={overLimit ? true : undefined}
                    placeholder={
                      index === 0
                        ? 'Paste the email or chat message exactly as the client sent it.'
                        : 'Paste this call note, message or document exactly as written.'
                    }
                    onChange={(event) =>
                      updateSource(source.id, { text: event.target.value })
                    }
                  />

                  {overLimit && !error ? (
                    <p
                      id={errorId}
                      role="alert"
                      className="mt-2 border-[1.5px] border-mark bg-mark-tint px-3 py-2 text-sm font-medium text-mark-text"
                    >
                      You are {overBy.toLocaleString('en-GB')}{' '}
                      {overBy === 1 ? 'character' : 'characters'} over the
                      limit. Nothing was cut off. Shorten this source before
                      analysing.
                    </p>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={addSource}
            disabled={sources.length >= MAX_SOURCES}
          >
            Add another source
          </button>
          <p className="text-xs leading-5 text-ink-2">
            Optional. Up to {MAX_SOURCES} sources,{' '}
            {MAX_TOTAL_SOURCE_LENGTH.toLocaleString('en-GB')} characters in
            total.
          </p>
        </div>

        {totalOver && !error ? (
          <p
            role="alert"
            className="mt-3 border-[1.5px] border-mark bg-mark-tint px-3 py-2 text-sm font-medium text-mark-text"
          >
            All sources together are{' '}
            {(totalLength - MAX_TOTAL_SOURCE_LENGTH).toLocaleString('en-GB')}{' '}
            characters over the total limit. Shorten one source before
            analysing.
          </p>
        ) : null}

        <p className="mt-3 text-xs leading-5 text-ink-2">
          English only: the extractor looks for English words, so requests in
          other languages may not be recognised.{' '}
          {aiEnabled ? PRIVACY_NOTICE_ON : PRIVACY_NOTICE_OFF}
        </p>

        {error ? (
          <p
            id="request-error"
            role="alert"
            className="mt-3 border-[1.5px] border-mark bg-mark-tint px-3 py-2 text-sm font-medium text-mark-text"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-hairline pt-5">
          <button type="submit" className="btn btn-primary">
            Analyse
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onTryExample(EXAMPLES[0] as ExampleRequest)}
          >
            Try example
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClear}>
            Clear
          </button>
          <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.12em] text-ink-2">
            Rules first · nothing invented
          </span>
        </div>

        <div className="mt-5 rounded-[8px] border border-hairline bg-rail p-3 sm:p-4">
          <p className="eyebrow">Examples</p>
          <p className="mt-1 text-xs leading-5 text-ink-2">
            See how the review changes when the request is more specific, or
            when two sources disagree.
          </p>
          <div
            className="mt-2 flex flex-wrap gap-2"
            role="group"
            aria-label="Example requests"
          >
            {EXAMPLES.map((example) => (
              <button
                key={example.id}
                type="button"
                className="btn btn-secondary min-h-9 px-3 py-1.5 text-xs"
                onClick={() => onTryExample(example)}
              >
                {example.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-5 text-ink-2">
            Default example: “{EXAMPLE_REQUEST}”
          </p>
        </div>

        <div className="mt-5 rounded-[8px] border border-hairline bg-paper-2 p-3 sm:p-4">
          <label
            className={`inline-flex min-h-11 items-center gap-2 text-sm font-semibold ${
              aiAvailable
                ? 'cursor-pointer text-ink'
                : 'cursor-not-allowed text-ink-3'
            }`}
          >
            <input
              type="checkbox"
              className="h-4 w-4 accent-ink"
              checked={aiEnabled}
              disabled={!aiAvailable}
              onChange={(event) => onAiToggle(event.target.checked)}
              aria-describedby="ai-notice"
            />
            AI assist
          </label>
          <p
            id="ai-notice"
            className="mt-1 max-w-2xl text-xs leading-5 text-ink-2"
          >
            {aiAvailable
              ? AI_NOTICE
              : 'AI assist works on one source at a time. The rules engine still reads every source, and contradictions stay visible.'}
          </p>
          <p
            className="mt-2 text-sm text-ink-2"
            role="status"
            aria-live="polite"
            aria-busy={aiBusy}
          >
            {aiMessage}
          </p>
        </div>
      </form>
    </section>
  );
}
