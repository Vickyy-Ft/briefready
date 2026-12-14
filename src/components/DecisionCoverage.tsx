import type { Analysis, Question } from '../engine';
import { getDecisionCoverage } from '../lib/coverage';

const STATUS = {
  settled: {
    badge: 'badge-confirmed',
    segment: 'bg-confirmed',
    icon: '✓',
    label: 'Settled',
  },
  unclear: {
    badge: 'badge-unclear',
    segment: 'bg-unclear',
    icon: '!',
    label: 'Needs detail',
  },
  missing: {
    badge: 'badge-missing',
    segment: 'bg-missing',
    icon: '?',
    label: 'Missing',
  },
} as const;

interface DecisionCoverageProps {
  analysis: Analysis;
  questions: Question[];
  onShowQuestions: () => void;
}

export function DecisionCoverage({
  analysis,
  questions,
  onShowQuestions,
}: DecisionCoverageProps) {
  const rows = getDecisionCoverage(analysis.items);
  const settled = rows.filter((row) => row.status === 'settled').length;
  const unclear = rows.filter((row) => row.status === 'unclear').length;
  const missing = rows.filter((row) => row.status === 'missing').length;
  const criticalKeys = ['budget','deadline','content_provider','definition_of_done'];
  const critical = rows.filter(row=>row.status !== 'settled' && criticalKeys.includes(row.key));
  const nextQuestion = questions.find((question) => question.include);

  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="coverage-heading">
      {analysis.items.every((item) => !item.quote) && (
        <p className="mb-3 text-sm font-semibold">
          More project information needed. Add the deliverable, intended
          audience or an example of the work.
        </p>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="eyebrow">Decision coverage</p>
          <h2
            id="coverage-heading"
            className="mt-0.5 text-lg font-semibold text-ink"
          >
            What still needs an answer
          </h2>
          <p className="mt-1 text-sm text-ink-2">
            Brief readiness · {Math.round((100 * settled) / rows.length)}%
            decision coverage. Review open decisions before agreeing to build.
          </p>
        </div>
        <p className="text-sm font-semibold text-ink" role="status">
          {settled} of {rows.length} settled
        </p>
      </div>

      <div
        className="mt-3 flex gap-1"
        role="progressbar"
        aria-label="Decision coverage"
        aria-valuemin={0}
        aria-valuemax={rows.length}
        aria-valuenow={settled}
      >
        {rows.map((row) => (
          <span
            key={row.key}
            className={`h-2 flex-1 rounded-full ${STATUS[row.status].segment}`}
          />
        ))}
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span>{settled} settled</span>
        <span>{unclear} need detail</span>
        <span>{missing} missing</span>
      </div>

      {critical.length > 0 && <p className="mt-3 text-sm font-semibold">Critical decisions pending · {critical.map(row=>row.label).join(', ')}</p>}
      <ul className="mt-3 flex flex-wrap gap-2" aria-label="Decision statuses">
        {rows.map((row) => {
          const status = STATUS[row.status];
          return (
            <li key={row.key}>
              <span className={`badge ${status.badge}`}>
                <span aria-hidden="true">{status.icon}</span>
                <span className="ml-1">{row.label}</span>
              </span>
              <span className="sr-only">: {status.label}</span>
            </li>
          );
        })}
      </ul>

      {nextQuestion ? (
        <div className="mt-4 flex flex-col gap-3 rounded-lg border border-line bg-raised p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink">
            <span className="font-semibold">Next question:</span>{' '}
            {nextQuestion.text}
          </p>
          <button
            type="button"
            className="btn btn-secondary shrink-0"
            onClick={onShowQuestions}
          >
            Open questions
          </button>
        </div>
      ) : (
        <p className="mt-4 rounded-lg border border-line bg-raised p-3 text-sm text-muted">
          {settled === rows.length
            ? 'Every tracked decision is settled. No client questions are needed.'
            : 'Clarification required. Select a question to share.'}
        </p>
      )}
    </section>
  );
}
