import { useEffect, useState } from 'react';
import type { Question } from '../engine';
import { buildClientMessage } from '../engine';
import { CopyButton } from './CopyButton';

const COLLAPSED_LIMIT = 3;

const PRIORITY_CLASS = {
  high: 'badge badge-high',
  medium: 'badge badge-medium',
  low: 'badge badge-low',
} as const;

const PRIORITY_TEXT = {
  high: 'High priority',
  medium: 'Medium priority',
  low: 'Low priority',
} as const;

interface QuestionsEditorProps {
  questions: Question[];
  generatedQuestions: Question[];
  edited: boolean;
  onChange: (questions: Question[]) => void;
  onReset: () => void;
  resetKey: number;
}

export function QuestionsEditor({
  questions,
  generatedQuestions,
  edited,
  onChange,
  onReset,
  resetKey,
}: QuestionsEditorProps) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setExpanded(false);
  }, [resetKey]);

  function updateQuestion(id: string, patch: Partial<Question>): void {
    onChange(
      questions.map((question) =>
        question.id === id ? { ...question, ...patch } : question,
      ),
    );
  }

  const visible = expanded ? questions : questions.slice(0, COLLAPSED_LIMIT);
  const hiddenCount = Math.max(0, questions.length - COLLAPSED_LIMIT);
  const selectedMessage = buildClientMessage(questions);
  const allMessage = buildClientMessage(
    questions.map((question) => ({ ...question, include: true })),
  );

  return (
    <section aria-labelledby="questions-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">06 / Questions</p>
          <h2
            id="questions-heading"
            className="mt-0.5 text-lg font-semibold text-ink"
          >
            Questions for the client
          </h2>
          <p className="mt-1 text-sm text-muted">
            Prioritised and deduplicated. Edit the wording and untick anything
            you do not want to send.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <CopyButton
            text={selectedMessage}
            label="Copy selected as message"
            variant="primary"
          />
          <CopyButton
            text={buildClientMessage(
              questions.filter((q) => q.include).slice(0, 3),
            )}
            label="Copy top questions"
            variant="secondary"
          />
          <CopyButton text={allMessage} label="Copy all" variant="secondary" />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onReset}
            disabled={!edited}
          >
            Reset to generated
          </button>
        </div>
      </div>

      {edited ? (
        <p className="mt-2 text-xs text-muted">
          Your question edits and ticks are kept when the request changes. Reset
          to generated to rebuild them from the latest review (
          {generatedQuestions.length}{' '}
          {generatedQuestions.length === 1 ? 'question' : 'questions'}).
        </p>
      ) : null}

      {questions.length === 0 ? (
        <p className="panel mt-4 p-4 text-sm text-muted">
          No questions. Every tracked decision is settled in the request.
        </p>
      ) : (
        <>
          <ol className="mt-4 space-y-3">
            {visible.map((question) => {
              const index = questions.findIndex(
                (entry) => entry.id === question.id,
              );
              const trimmedLength = question.text.trim().length;
              const overShareLimit = trimmedLength > 300;
              return (
                <li key={question.id} className="panel p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">
                      Question {index + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono text-[10px] uppercase tracking-[0.08em] ${
                          overShareLimit
                            ? 'font-semibold text-mark-text'
                            : 'text-ink-2'
                        }`}
                      >
                        {trimmedLength} / 300
                      </span>
                      <span className={PRIORITY_CLASS[question.priority]}>
                        {PRIORITY_TEXT[question.priority]}
                      </span>
                    </div>
                  </div>

                  <label
                    htmlFor={`question-${question.id}`}
                    className="sr-only"
                  >
                    Question {index + 1} text
                  </label>
                  <textarea
                    id={`question-${question.id}`}
                    className="input mt-2 min-h-20 resize-y text-sm leading-6"
                    rows={2}
                    aria-invalid={overShareLimit ? true : undefined}
                    value={question.text}
                    onChange={(event) =>
                      updateQuestion(question.id, {
                        text: event.target.value,
                      })
                    }
                  />

                  {overShareLimit ? (
                    <p
                      role="alert"
                      className="mt-2 text-xs font-medium text-mark-text"
                    >
                      Over the 300-character limit for client links. Shorten
                      this question before sharing.
                    </p>
                  ) : null}

                  <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand"
                      checked={question.include}
                      onChange={(event) =>
                        updateQuestion(question.id, {
                          include: event.target.checked,
                        })
                      }
                    />
                    Include in the message
                  </label>
                </li>
              );
            })}
          </ol>

          {hiddenCount > 0 ? (
            <button
              type="button"
              className="btn btn-secondary mt-3"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? 'Show fewer' : `Show ${hiddenCount} more`}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
