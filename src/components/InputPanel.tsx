import type { RefObject } from 'react';

const MAX_LENGTH = 6_000;
export const EXAMPLE_REQUEST = 'Build a modern website quickly';

interface InputPanelProps {
  value: string;
  onChange: (value: string) => void;
  onAnalyse: () => void;
  onTryExample: () => void;
  onClear: () => void;
  error: string;
  textareaRef: RefObject<HTMLTextAreaElement>;
}

export function InputPanel({
  value,
  onChange,
  onAnalyse,
  onTryExample,
  onClear,
  error,
  textareaRef,
}: InputPanelProps) {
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
          <span id="request-count" className="text-xs text-muted">
            {value.length.toLocaleString('en-GB')} /{' '}
            {MAX_LENGTH.toLocaleString('en-GB')} characters
          </span>
        </div>

        <textarea
          ref={textareaRef}
          id="request-input"
          name="request"
          className="input mt-2 min-h-44 resize-y text-base leading-7"
          value={value}
          maxLength={MAX_LENGTH}
          rows={8}
          spellCheck
          aria-describedby={`request-help request-count${error ? ' request-error' : ''}`}
          aria-invalid={error ? true : undefined}
          placeholder="Paste the email or chat message exactly as the client sent it."
          onChange={(event) => onChange(event.target.value)}
        />

        <p id="request-help" className="mt-2 text-xs text-muted">
          English only: the extractor looks for English words, so requests in
          other languages may not be recognised. Your text stays in this browser
          tab.
        </p>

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
            onClick={onTryExample}
          >
            Try example
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClear}>
            Clear
          </button>
        </div>
      </form>
    </section>
  );
}
