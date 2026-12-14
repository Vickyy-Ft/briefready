import { useEffect, useMemo, useRef, useState } from 'react';
import type { Question } from '../engine';
import {
  createClientLink,
  fetchManagedShare,
  forgetManagedLink,
  linksForWorkspace,
  portalLink,
  rememberManagedLink,
  responseAsClientReply,
  revokeManagedLink,
  ShareApiError,
  type CreatedShare,
  type ManagedLink,
  type ManagedShare,
} from '../share/client';
import { CopyButton } from './CopyButton';

interface ShareManagerProps {
  questions: Question[];
  projectTitle: string;
  workspaceId: string | null;
  onApplyReply: (reply: string) => string;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function statusClass(status: ManagedShare['status'] | 'unknown'): string {
  if (status === 'active') return 'badge badge-confirmed';
  if (status === 'expired') return 'badge badge-missing';
  if (status === 'revoked') return 'badge badge-high';
  return 'badge badge-neutral';
}

export function ShareManager({
  questions,
  projectTitle,
  workspaceId,
  onApplyReply,
}: ShareManagerProps) {
  const shareable = useMemo(
    () =>
      questions
        .filter(
          (question) => question.include && question.text.trim().length > 0,
        )
        .slice(0, 12),
    [questions],
  );

  const [links, setLinks] = useState<ManagedLink[]>(() =>
    linksForWorkspace(workspaceId),
  );
  const [statuses, setStatuses] = useState<Record<string, ManagedShare>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [formOpen, setFormOpen] = useState(shareable.length > 0);
  const [title, setTitle] = useState(projectTitle);
  const [message, setMessage] = useState('');
  const [expiresInDays, setExpiresInDays] = useState<1 | 3 | 7>(7);
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [created, setCreated] = useState<CreatedShare | null>(null);
  const [revokeFor, setRevokeFor] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState('');
  const [applyError, setApplyError] = useState('');
  const workspaceRef = useRef(workspaceId);
  const activeIds = selectedIds ?? shareable.map((question) => question.id);
  const selectedCount = activeIds.filter((id) =>
    shareable.some((question) => question.id === id),
  ).length;

  useEffect(() => {
    if (workspaceRef.current === workspaceId) return;
    workspaceRef.current = workspaceId;
    setLinks(linksForWorkspace(workspaceId));
    setStatuses({});
    setErrors({});
    setSelectedIds(null);
    setFormOpen(shareable.length > 0);
    // Only switch scope when the workspace changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId]);

  useEffect(() => {
    setTitle(projectTitle);
  }, [projectTitle]);

  useEffect(() => {
    if (links.length === 0) {
      setStatuses({});
      setErrors({});
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    void Promise.all(
      links.map(async (link) => {
        try {
          const share = await fetchManagedShare(link);
          return { token: link.token, share, error: '' };
        } catch (caught) {
          return {
            token: link.token,
            share: null,
            error:
              caught instanceof Error
                ? caught.message
                : 'Could not check this link.',
          };
        }
      }),
    ).then((results) => {
      if (!active) return;
      const nextStatuses: Record<string, ManagedShare> = {};
      const nextErrors: Record<string, string> = {};
      for (const result of results) {
        if (result.share) nextStatuses[result.token] = result.share;
        if (result.error) nextErrors[result.token] = result.error;
      }
      setStatuses(nextStatuses);
      setErrors(nextErrors);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [links, refreshTick]);

  function toggleQuestion(id: string): void {
    const next = new Set(activeIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds([...next]);
  }

  async function handleCreate(): Promise<void> {
    const chosen = shareable.filter((question) =>
      activeIds.includes(question.id),
    );
    if (title.trim().length === 0) {
      setFormError('Give the client link a project name.');
      return;
    }
    if (chosen.length === 0) {
      setFormError('Include at least one question before creating a link.');
      return;
    }

    if (chosen.some((question) => question.text.trim().length > 300)) {
      setFormError(
        'Shorten selected questions to 300 characters each in the Questions tab.',
      );
      return;
    }
    setCreating(true);
    setFormError('');
    setActionNotice('');
    try {
      const result = await createClientLink({
        projectTitle: title.trim(),
        message: message.trim(),
        expiresInDays,
        questions: chosen.map((question) => ({
          id: question.id,
          text: question.text.trim(),
          priority: question.priority,
        })),
      });
      const link: ManagedLink = {
        token: result.token,
        manageKey: result.manageKey,
        projectTitle: title.trim(),
        createdAt: new Date().toISOString(),
        expiresAt: result.expiresAt,
        ...(workspaceId ? { workspaceId } : {}),
      };
      rememberManagedLink(link);
      setLinks(linksForWorkspace(workspaceId));
      setCreated(result);
      setFormOpen(false);
      setRefreshTick((value) => value + 1);
      setActionNotice(
        'Client link created. Anyone with the active link can read the selected questions.',
      );
    } catch (caught) {
      setFormError(
        caught instanceof Error
          ? caught.message
          : 'The client link could not be created.',
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(link: ManagedLink): Promise<void> {
    setActionNotice('');
    try {
      const share = await revokeManagedLink(link);
      setStatuses((current) => ({
        ...current,
        [link.token]: { ...share, responseCount: 0 },
      }));
      setLinks(linksForWorkspace(workspaceId));
      setRevokeFor(null);
      setActionNotice('The client link was withdrawn.');
    } catch (caught) {
      setErrors((current) => ({
        ...current,
        [link.token]:
          caught instanceof ShareApiError
            ? caught.message
            : 'The link could not be withdrawn.',
      }));
    }
  }

  function removeLocalLink(link: ManagedLink): void {
    forgetManagedLink(link.token);
    setLinks(linksForWorkspace(workspaceId));
    setStatuses((current) => {
      const next = { ...current };
      delete next[link.token];
      return next;
    });
    if (created?.token === link.token) setCreated(null);
  }

  function applyResponse(share: ManagedShare): void {
    if (!share.response) return;
    const error = onApplyReply(responseAsClientReply(share));
    if (error) {
      setActionNotice('');
      setApplyError(error);
      return;
    }
    setApplyError('');
    setActionNotice(
      'Client answers added to the client reply and applied to the review.',
    );
  }

  return (
    <section
      className="panel mt-6 overflow-hidden"
      aria-labelledby="share-heading"
    >
      <div className="border-b-[1.5px] border-ink bg-paper-2 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow eyebrow-mark">Client portal</p>
            <h2
              id="share-heading"
              className="mt-1 text-lg font-semibold text-ink"
            >
              Share the questions, not the brief
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-ink-2">
              Create an unguessable link for the questions you selected. The
              client sees no source text and no internal brief. Links expire,
              and you can withdraw them at any time.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary min-h-9 px-3 py-1.5 text-xs"
            aria-expanded={formOpen}
            aria-controls="share-form"
            onClick={() => {
              setFormOpen((value) => !value);
              setFormError('');
              setCreated(null);
            }}
          >
            {formOpen ? 'Hide link form' : 'New client link'}
          </button>
        </div>
      </div>

      {formOpen ? (
        <form
          id="share-form"
          className="p-4 sm:p-5"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void handleCreate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="share-title" className="field-label">
                Project name the client sees
              </label>
              <input
                id="share-title"
                className="input mt-1"
                value={title}
                maxLength={120}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="share-expiry" className="field-label">
                Link expiry
              </label>
              <select
                id="share-expiry"
                className="input mt-1"
                value={expiresInDays}
                onChange={(event) =>
                  setExpiresInDays(Number(event.target.value) as 1 | 3 | 7)
                }
              >
                <option value={1}>1 day</option>
                <option value={3}>3 days</option>
                <option value={7}>7 days</option>
              </select>
            </div>
          </div>

          <div className="mt-3">
            <label htmlFor="share-message" className="field-label">
              Short message (optional)
            </label>
            <textarea
              id="share-message"
              className="input mt-1 min-h-20 resize-y text-sm leading-6"
              value={message}
              maxLength={400}
              rows={2}
              placeholder="For example: These are the points we need to confirm before quoting."
              onChange={(event) => setMessage(event.target.value)}
            />
          </div>

          <fieldset className="mt-4">
            <legend className="field-label">
              Questions to share ({selectedCount} of {shareable.length}{' '}
              selected)
            </legend>
            <p className="mt-1 text-xs leading-5 text-ink-2">
              Anyone with the active link can see the title, message and
              selected questions, including any quotes they contain. Up to 12
              can be shared.
            </p>
            {shareable.length === 0 ? (
              <p
                role="status"
                className="mt-2 border border-hairline bg-paper-2 px-3 py-2 text-sm text-ink-2"
              >
                Include at least one question in the Questions tab first.
              </p>
            ) : (
              <ul className="mt-2 max-h-52 space-y-1 overflow-auto rounded-[6px] border border-hairline bg-paper-2 p-2">
                {shareable.map((question, index) => (
                  <li key={question.id}>
                    <label className="flex min-h-9 cursor-pointer items-start gap-2 rounded-[4px] px-1 py-0.5 text-sm leading-6 text-ink hover:bg-rail-hover">
                      <input
                        type="checkbox"
                        className="mt-1.5 h-4 w-4 shrink-0 accent-ink"
                        checked={activeIds.includes(question.id)}
                        onChange={() => toggleQuestion(question.id)}
                      />
                      <span>
                        <span className="mr-1 font-mono text-[10px] text-ink-2">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        {question.text}{' '}
                        {question.text.trim().length > 300 && (
                          <strong className="text-mark-text">
                            ({question.text.trim().length}/300)
                          </strong>
                        )}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>

          {formError ? (
            <p
              role="alert"
              className="mt-3 border-[1.5px] border-mark bg-mark-tint px-3 py-2 text-sm font-medium text-mark-text"
            >
              {formError}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-hairline pt-4">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={creating || shareable.length === 0}
            >
              {creating ? 'Creating link…' : 'Create client link'}
            </button>
            <p className="max-w-lg text-xs leading-5 text-ink-2">
              No account is needed. The link uses a random 32-character token;
              only question text and answers are stored. Share records expire
              after 7 days at most.
            </p>
          </div>
        </form>
      ) : null}

      {created ? (
        <div className="border-t-[1.5px] border-ink bg-pass-tint p-4 sm:p-5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-pass">
            Link created · expires {formatDate(created.expiresAt)}
          </p>
          <p className="link-created mt-2">{portalLink(created.token)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <CopyButton
              text={portalLink(created.token)}
              label="Copy client link"
              variant="primary"
            />
            <a
              className="btn btn-secondary min-h-9 px-3 py-1.5 text-xs"
              href={portalLink(created.token)}
              target="_blank"
              rel="noreferrer"
            >
              Open client view
            </a>
            <button
              type="button"
              className="btn btn-ghost min-h-9 px-2 py-1 text-xs"
              onClick={() => setCreated(null)}
            >
              Dismiss
            </button>
          </div>
          <p className="mt-2 text-xs leading-5 text-pass">
            Keep this browser’s local data: the management key for withdrawing
            the link is stored here, never in the link itself.
          </p>
        </div>
      ) : null}

      {actionNotice ? (
        <p
          className="border-t border-hairline bg-paper-2 px-4 py-2 text-sm text-ink-2"
          role="status"
          aria-live="polite"
        >
          {actionNotice}
        </p>
      ) : null}

      {applyError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-mark/40 bg-mark-tint px-4 py-2 text-sm text-mark-text"
        >
          <p>{applyError}</p>
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => setApplyError('')}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="eyebrow">Links from this workspace</p>
            <p className="mt-1 text-xs leading-5 text-ink-2">
              Revoke closes the link for the client. Forget key only removes it
              from this browser; the link stays active until it expires.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {loading ? (
              <span
                className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-2"
                role="status"
              >
                Checking…
              </span>
            ) : null}
            <button
              type="button"
              className="btn btn-secondary min-h-8 px-2 py-1 text-xs"
              onClick={() => setRefreshTick((value) => value + 1)}
            >
              Refresh responses
            </button>
          </div>
        </div>

        {links.length === 0 ? (
          <p className="mt-2 text-sm leading-6 text-ink-2">
            No client links yet. Create one above to collect answers without
            sharing the brief.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {links.map((link) => {
              const share = statuses[link.token];
              const error = errors[link.token];
              const status = share?.status ?? 'unknown';
              return (
                <li
                  key={link.token}
                  className="rounded-[8px] border border-hairline bg-paper-2 p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={statusClass(status)}>{status}</span>
                        <span className="text-sm font-semibold text-ink">
                          {link.projectTitle}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-2">
                        Created {formatDate(link.createdAt)} · expires{' '}
                        {formatDate(share?.expiresAt ?? link.expiresAt)}
                        {share ? ` · ${share.responseCount} answered` : ''}
                      </p>
                      <p className="link-created mt-1 text-ink-2">
                        {portalLink(link.token)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CopyButton
                        text={portalLink(link.token)}
                        label="Copy link"
                        variant="secondary"
                      />
                      <a
                        className="btn btn-ghost min-h-8 px-2 py-1 text-xs"
                        href={portalLink(link.token)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open
                      </a>
                      {status !== 'revoked' ? (
                        <button
                          type="button"
                          className="btn btn-ghost min-h-8 px-2 py-1 text-xs text-mark-text"
                          onClick={() => setRevokeFor(link.token)}
                        >
                          Revoke
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn-ghost min-h-8 px-2 py-1 text-xs"
                        title="Removes the management key from this browser. The link stays active until it expires."
                        onClick={() => removeLocalLink(link)}
                      >
                        Forget key
                      </button>
                    </div>
                  </div>

                  {error ? (
                    <div
                      role="alert"
                      className="mt-2 border border-mark/40 bg-mark-tint px-2 py-1.5 text-xs leading-5 text-mark-text"
                    >
                      {error}{' '}
                      <button
                        type="button"
                        className="font-semibold underline"
                        onClick={() => setRefreshTick((value) => value + 1)}
                      >
                        Retry
                      </button>
                    </div>
                  ) : null}

                  {share?.response ? (
                    <div className="mt-3 border-t border-hairline pt-2">
                      <p className="eyebrow">Client answers</p>
                      <ul className="mt-1 space-y-2">
                        {share.questions.map((question) => {
                          const answer = share.response?.answers.find(
                            (entry) => entry.questionId === question.id,
                          );
                          if (!answer) return null;
                          return (
                            <li key={question.id}>
                              <p className="text-xs font-semibold leading-5 text-ink">
                                {question.text}{' '}
                                {question.text.trim().length > 300 && (
                                  <strong>
                                    ({question.text.trim().length}/300)
                                  </strong>
                                )}
                              </p>
                              <p className="answer-mark mt-0.5 text-sm">
                                {answer.answer}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                      <button
                        type="button"
                        className="btn btn-primary mt-2 min-h-8 px-2 py-1 text-xs"
                        onClick={() => applyResponse(share)}
                      >
                        Apply answers to the brief
                      </button>
                    </div>
                  ) : null}

                  {revokeFor === link.token ? (
                    <div
                      role="alertdialog"
                      aria-label="Confirm revoke"
                      className="mt-2 border-t border-mark/30 pt-2"
                    >
                      <p className="text-xs font-semibold text-mark-text">
                        Withdraw this link? The client will see that it was
                        withdrawn, and collected answers are removed.
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="btn btn-primary min-h-8 px-2 py-1 text-xs"
                          onClick={() => void handleRevoke(link)}
                        >
                          Yes, withdraw link
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary min-h-8 px-2 py-1 text-xs"
                          onClick={() => setRevokeFor(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
