import { MAX_REPLY_LENGTH } from '../lib/limits';

const MAX_LENGTH = MAX_REPLY_LENGTH;

interface ClientReplyBoxProps {
  value: string;
  onChange: (value: string) => void;
  onUpdate: () => void;
  onPreview?: () => void;
  error: string;
  status: string;
}

export function ClientReplyBox({
  value,
  onChange,
  onUpdate,
  onPreview,
  error,
  status,
}: ClientReplyBoxProps) {
  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="reply-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="eyebrow">Client reply</p>
          <h2
            id="reply-heading"
            className="mt-0.5 text-lg font-semibold text-ink"
          >
            Add the client&apos;s answer
          </h2>
          <p className="mt-1 text-sm text-muted">
            Paste the client&apos;s answer to update the brief. New quotes are
            marked as coming from the reply.
          </p>
        </div>
        <span className="text-xs text-muted">
          {value.length.toLocaleString('en-GB')} /{' '}
          {MAX_LENGTH.toLocaleString('en-GB')} characters
        </span>
      </div>

      <label
        htmlFor="client-reply"
        className="mt-4 block text-sm font-semibold text-ink"
      >
        Paste the client&apos;s reply
      </label>
      <textarea
        id="client-reply"
        className="input mt-2 min-h-32 resize-y text-base leading-7"
        value={value}
        maxLength={MAX_LENGTH}
        rows={5}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'reply-error' : undefined}
        placeholder="Paste the reply exactly as the client sent it."
        onChange={(event) => onChange(event.target.value)}
      />

      {error ? (
        <p
          id="reply-error"
          role="alert"
          className="mt-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-medium text-danger"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={onUpdate}>
          Update brief
        </button>
        {onPreview ? (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onPreview}
          >
            Preview scope changes
          </button>
        ) : null}
        <span className="text-sm text-muted" role="status" aria-live="polite">
          {status}
        </span>
      </div>
    </section>
  );
}
