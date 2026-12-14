import { useEffect, useMemo, useState } from 'react';
import {
  fetchClientShare,
  submitClientAnswers,
  type PublicShare,
  type ShareAnswer,
} from '../share/client';
import { ThemeToggle } from './ThemeToggle';

const MAX_ANSWER = 600;

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <img
        src="/briefready-logo.jpg"
        alt=""
        aria-hidden="true"
        width={40}
        height={40}
        className="h-10 w-10 rounded-[6px] border-[1.5px] border-ink bg-paper-2 object-cover"
      />
      <div>
        <p className="font-display text-lg font-semibold leading-tight tracking-tight text-ink">
          BriefReady
        </p>
        <p className="eyebrow mt-0.5">Client clarification</p>
      </div>
    </div>
  );
}

function TerminalState({ title, body }: { title: string; body: string }) {
  return (
    <div className="panel mx-auto mt-10 max-w-2xl p-6 sm:p-8">
      <span className="badge badge-unclear">Link closed</span>
      <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-ink">
        {title}
      </h1>
      <p className="mt-3 text-base leading-7 text-muted">{body}</p>
      <p className="mt-5 border-t border-line pt-4 text-sm text-muted">
        Ask the person who sent you the link for a fresh one. No brief or
        internal notes are stored on this page.
      </p>
    </div>
  );
}

export function ClientPortal({ token }: { token: string }) {
  const [share, setShare] = useState<PublicShare | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [clientName, setClientName] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [editing, setEditing] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  async function load(): Promise<void> {
    setLoading(true);
    setError('');
    try {
      const value = await fetchClientShare(token);
      setShare(value);
      if (value.response) {
        setClientName(value.response.clientName);
        setAnswers(
          Object.fromEntries(
            value.response.answers.map((answer) => [
              answer.questionId,
              answer.answer,
            ]),
          ),
        );
        setSubmitted(true);
        setEditing(false);
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'This client link could not be loaded.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // The token is fixed for the lifetime of this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const answeredCount = useMemo(
    () =>
      Object.values(answers).filter((answer) => answer.trim().length > 0)
        .length,
    [answers],
  );

  async function handleSubmit(): Promise<void> {
    if (!share) return;
    if (answeredCount === 0) {
      setFormError('Answer at least one question before sending.');
      return;
    }

    const payload: ShareAnswer[] = share.questions
      .map((question) => ({
        questionId: question.id,
        answer: (answers[question.id] ?? '').trim(),
      }))
      .filter((answer) => answer.answer.length > 0);

    setSubmitting(true);
    setFormError('');
    try {
      const updated = await submitClientAnswers(token, {
        clientName: clientName.trim(),
        answers: payload,
      });
      setShare(updated);
      setSubmitted(true);
      setEditing(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (caught) {
      setFormError(
        caught instanceof Error
          ? caught.message
          : 'Your answers could not be sent. Try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="app-shell min-h-screen">
      <a
        className="skip-link"
        href="#portal-main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('portal-main')?.focus();
        }}
      >
        Skip to content
      </a>
      <div className="desk-grid pointer-events-none fixed inset-0 -z-10" />

      <header className="border-b-[1.5px] border-ink bg-paper">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Brand />
          <div className="flex items-center gap-3">
            <span className="hidden text-right font-mono text-[10px] uppercase tracking-[0.16em] text-muted sm:block">
              No account needed
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main
        id="portal-main"
        tabIndex={-1}
        className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12"
      >
        {loading ? (
          <div
            className="panel p-8 text-center"
            role="status"
            aria-live="polite"
          >
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted">
              Loading client link
            </p>
            <p className="mt-2 text-lg text-ink">Opening the questions...</p>
          </div>
        ) : null}

        {!loading && error ? (
          <div className="panel p-6 sm:p-8" role="alert">
            <span className="badge badge-unclear">Could not open</span>
            <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-ink">
              This link did not load.
            </h1>
            <p className="mt-3 text-base leading-7 text-muted">{error}</p>
            <button
              type="button"
              className="btn btn-primary mt-5"
              onClick={() => void load()}
            >
              Try again
            </button>
          </div>
        ) : null}

        {!loading && !error && share?.status === 'expired' ? (
          <TerminalState
            title="This link has expired."
            body="The questions are no longer available. Nothing you typed was sent."
          />
        ) : null}

        {!loading && !error && share?.status === 'revoked' ? (
          <TerminalState
            title="This link was withdrawn."
            body="The sender has closed this link, so the questions are no longer available."
          />
        ) : null}

        {!loading && !error && share?.status === 'active' ? (
          <>
            <section className="mb-5">
              <p className="eyebrow">Project · {share.projectTitle}</p>
              <h1 className="mt-2 max-w-2xl font-display text-[2rem] font-semibold leading-[1.12] tracking-[-0.03em] text-ink sm:text-[2.6rem]">
                A few details before
                <br className="hidden sm:block" /> we start.
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-muted">
                {share.message ||
                  'Please answer what you can. Only these clarification questions are shared here — not the internal brief.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                <span>{share.questions.length} questions</span>
                <span aria-hidden="true">·</span>
                <span>Link expires {formatDate(share.expiresAt)}</span>
                <span aria-hidden="true">·</span>
                <span>No account needed</span>
              </div>
            </section>

            {submitted && !editing ? (
              <section className="panel overflow-hidden" aria-live="polite">
                <div className="border-b-[1.5px] border-ink bg-pass-tint px-5 py-4 sm:px-6">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-pass">
                    Answers sent
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">
                    Thank you. The sender can now see your answers.
                  </h2>
                </div>
                <div className="p-5 sm:p-6">
                  <p className="text-sm leading-6 text-muted">
                    Sent{' '}
                    {share.response
                      ? new Date(share.response.submittedAt).toLocaleString(
                          'en-GB',
                          {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          },
                        )
                      : 'just now'}
                    . You can update your answers until the link expires.
                  </p>

                  <ul className="mt-5 divide-y divide-line border-y border-line">
                    {share.questions.map((question, index) => {
                      const answer = answers[question.id]?.trim();
                      return (
                        <li key={question.id} className="py-3">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                            {String(index + 1).padStart(2, '0')}
                          </p>
                          <p className="mt-1 text-sm font-semibold leading-6 text-ink">
                            {question.text}
                          </p>
                          <p className="mt-1 text-sm leading-6 text-muted">
                            {answer || 'No answer given.'}
                          </p>
                        </li>
                      );
                    })}
                  </ul>

                  <button
                    type="button"
                    className="btn btn-secondary mt-5"
                    onClick={() => setEditing(true)}
                  >
                    Update answers
                  </button>
                </div>
              </section>
            ) : (
              <section className="panel overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-ink bg-canvas px-5 py-3 sm:px-6">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-ink">
                    Clarification questions
                  </p>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                    {answeredCount} of {share.questions.length} answered
                  </p>
                </div>

                <form
                  className="p-5 sm:p-6"
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault();
                    void handleSubmit();
                  }}
                >
                  <ol className="space-y-6">
                    {share.questions.map((question, index) => (
                      <li key={question.id}>
                        <label
                          htmlFor={`portal-answer-${question.id}`}
                          className="block"
                        >
                          <span className="flex items-baseline gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                            <span>{String(index + 1).padStart(2, '0')}</span>
                            <span
                              aria-hidden="true"
                              className={`h-1.5 w-1.5 rounded-full ${
                                question.priority === 'high'
                                  ? 'bg-mark'
                                  : question.priority === 'medium'
                                    ? 'bg-highlight'
                                    : 'bg-line'
                              }`}
                            />
                            <span>{question.priority} priority</span>
                          </span>
                          <span className="mt-1.5 block text-base font-semibold leading-6 text-ink">
                            {question.text}
                          </span>
                        </label>
                        <textarea
                          id={`portal-answer-${question.id}`}
                          className="input mt-2 min-h-24 resize-y text-base leading-7"
                          rows={3}
                          maxLength={MAX_ANSWER}
                          value={answers[question.id] ?? ''}
                          placeholder="Type your answer, or leave this blank if you are not sure yet."
                          onChange={(event) =>
                            setAnswers((current) => ({
                              ...current,
                              [question.id]: event.target.value,
                            }))
                          }
                        />
                      </li>
                    ))}
                  </ol>

                  <div className="mt-6 border-t border-line pt-5">
                    <label htmlFor="portal-client-name" className="field-label">
                      Your name (optional)
                    </label>
                    <input
                      id="portal-client-name"
                      className="input mt-2 max-w-sm"
                      value={clientName}
                      maxLength={80}
                      autoComplete="name"
                      placeholder="So the sender knows who replied"
                      onChange={(event) => setClientName(event.target.value)}
                    />
                  </div>

                  {formError ? (
                    <p
                      role="alert"
                      className="mt-4 border-[1.5px] border-mark bg-mark-tint px-3 py-2 text-sm font-medium text-mark-text"
                    >
                      {formError}
                    </p>
                  ) : null}

                  <div className="mt-5 flex flex-wrap items-center gap-4">
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={submitting}
                    >
                      {submitting ? 'Sending answers...' : 'Send answers'}
                    </button>
                    <p className="max-w-sm text-xs leading-5 text-muted">
                      Only your answers and name are sent. No account, brief or
                      internal source text is shared on this page.
                    </p>
                  </div>
                </form>
              </section>
            )}
          </>
        ) : null}

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
          <span>BriefReady · client clarification</span>
          <span>Nothing is invented.</span>
        </footer>
      </main>
    </div>
  );
}
