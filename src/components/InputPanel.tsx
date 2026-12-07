import type { RefObject } from 'react';
import { MAX_REQUEST_LENGTH } from '../lib/limits';
import { EXAMPLE_REQUEST, EXAMPLES } from './examples';

export const AI_NOTICE =
  'Your request text will be sent to an AI provider for analysis. Leave this off to keep everything in your browser.';

export const PRIVACY_NOTICE_OFF = 'Your text stays in this browser tab.';
export const PRIVACY_NOTICE_ON =
  'AI assist is on: your text is sent to an AI provider to be analysed.';

interface InputPanelProps {
  value: string;
  onChange: (value: string) => void;
  onAnalyse: () => void;
  onTryExample: (request: string) => void;
  onClear: () => void;
  error: string;
  textareaRef: RefObject<HTMLTextAreaElement>;
  aiEnabled: boolean;
  onAiToggle: (value: boolean) => void;
  aiMessage: string;
  aiBusy: boolean;
}

export function InputPanel({
  value,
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
  const overLimit = value.length > MAX_REQUEST_LENGTH;
  const overBy = value.length - MAX_REQUEST_LENGTH;

  return (
    <section className="panel p-4 sm:p-6" aria-labelledby="request-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1
          id="request-heading"
          className="font-display text-2xl font-semibold tracking-tight text-ink"
        >
          Paste one client request
        </h1>
        <p className="text-sm text-muted">
          One request. One draft brief. Nothing invented.
        </p>
      </div>

      <form
        className="mt-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onAnalyse();
        }}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <label
            htmlFor="request-input"
            className="text-sm font-semibold text-ink"
          >
            Client request
          </label>
          <span
            id="request-count"
            className={`text-xs ${overLimit ? 'font-semibold text-danger' : 'text-muted'}`}
          >
            {value.length.toLocaleString('en-GB')} /{' '}
            {MAX_REQUEST_LENGTH.toLocaleString('en-GB')} characters
          </span>
        </div>

        <textarea
          ref={textareaRef}
          id="request-input"
          name="request"
          className="input mt-2 min-h-44 resize-y text-base leading-7"
          value={value}
          rows={8}
          spellCheck
          aria-describedby={`request-help request-count${
            overLimit && !error ? ' request-limit' : ''
          }${error ? ' request-error' : ''}`}
          aria-invalid={error || overLimit ? true : undefined}
          placeholder="Paste the email or chat message exactly as the client sent it."
          onChange={(event) => onChange(event.target.value)}
        />

        <p id="request-help" className="mt-2 text-xs text-muted">
          English only: the extractor looks for English words, so requests in
          other languages may not be recognised.{' '}
          {aiEnabled ? PRIVACY_NOTICE_ON : PRIVACY_NOTICE_OFF}
        </p>

        {overLimit && !error ? (
          <p
            id="request-limit"
            role="alert"
            className="mt-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-medium text-danger"
          >
            You are {overBy.toLocaleString('en-GB')}{' '}
            {overBy === 1 ? 'character' : 'characters'} over the limit. Nothing
            was cut off. Shorten the request before analysing.
          </p>
        ) : null}

        {error ? (
          <p
            id="request-error"
            role="alert"
            className="mt-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-medium text-danger"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary">
            Analyse
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onTryExample(EXAMPLE_REQUEST)}
          >
            Try example
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClear}>
            Clear
          </button>
        </div>

        <div className="mt-3 rounded-lg border border-line bg-raised p-3">
          <p className="text-sm font-semibold text-ink">Try another example</p>
          <p className="mt-1 text-xs text-muted">
            See how the review changes when the request is more specific.
          </p>
          <div
            className="mt-2 flex flex-wrap gap-2"
            role="group"
            aria-label="More example requests"
          >
            {EXAMPLES.filter(
              (example) => example.request !== EXAMPLE_REQUEST,
            ).map((example) => (
              <button
                key={example.id}
                type="button"
                className="btn btn-secondary text-xs"
                onClick={() => onTryExample(example.request)}
              >
                {example.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 rounded-lg border border-line bg-raised p-3">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
            <input
              type="checkbox"
              className="h-4 w-4 accent-brand"
              checked={aiEnabled}
              onChange={(event) => onAiToggle(event.target.checked)}
              aria-describedby="ai-notice"
            />
            AI assist
          </label>
          <p
            id="ai-notice"
            className="mt-1 max-w-2xl text-xs leading-5 text-muted"
          >
            {AI_NOTICE}
          </p>
          <p
            className="mt-2 text-sm text-muted"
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
