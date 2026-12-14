import { useMemo, useState } from 'react';
import type { ChecklistRow, Item, Question } from '../engine';
import { downloadText } from '../lib/export';
import { buildAgentPrompt, MAX_BUILD_GOAL_LENGTH } from '../lib/prompt';
import { CopyButton } from './CopyButton';

interface BuildPromptProps {
  goal: string;
  onGoalChange: (value: string) => void;
  projectName: string;
  items: Item[];
  checklist: ChecklistRow[];
  questions: Question[];
}

export function BuildPrompt({
  goal,
  onGoalChange,
  projectName,
  items,
  checklist,
  questions,
}: BuildPromptProps) {
  const [downloadStatus, setDownloadStatus] = useState('');
  const trimmedGoal = goal.trim();
  const ready = trimmedGoal.length > 0;

  const prompt = useMemo(
    () =>
      buildAgentPrompt({
        projectName,
        goal,
        items,
        checklist,
        questions,
      }),
    [projectName, goal, items, checklist, questions],
  );

  function handleDownload(): void {
    downloadText('briefready-coding-prompt.md', prompt);
    setDownloadStatus('Prompt downloaded.');
  }

  return (
    <section aria-labelledby="prompt-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">07 / Build prompt</p>
          <h2
            id="prompt-heading"
            className="mt-0.5 text-lg font-semibold text-ink"
          >
            Turn the brief into a coding task
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Say what you want to build. BriefReady adds only Confirmed details
            from the brief and keeps open questions separate, so a coding agent
            can start without inventing the missing client decisions.
          </p>
        </div>
        <span
          className={`badge ${ready ? 'badge-confirmed' : 'badge-missing'}`}
        >
          {ready ? 'Ready to copy' : 'Needs a goal'}
        </span>
      </div>

      <div className="panel mt-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <label htmlFor="build-goal" className="field-label">
            What do you want to build?
          </label>
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-2">
            {goal.length.toLocaleString('en-GB')} /{' '}
            {MAX_BUILD_GOAL_LENGTH.toLocaleString('en-GB')} characters
          </span>
        </div>
        <p id="build-goal-hint" className="mt-1 text-xs leading-5 text-ink-2">
          Describe the outcome in your own words. This is your instruction to
          the coding agent; it cannot add requirements that the client did not
          confirm.
        </p>
        <textarea
          id="build-goal"
          className="input mt-2 min-h-28 resize-y text-base leading-7"
          rows={4}
          value={goal}
          maxLength={MAX_BUILD_GOAL_LENGTH}
          aria-describedby="build-goal-hint build-goal-status"
          placeholder="For example: build a single-page site that uses only the confirmed sections, with the contact details I will supply separately."
          onChange={(event) => {
            setDownloadStatus('');
            onGoalChange(event.target.value);
          }}
        />

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <CopyButton
            text={prompt}
            label="Copy prompt"
            variant="primary"
            disabled={!ready}
          />
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!ready}
            onClick={handleDownload}
          >
            Download prompt (.md)
          </button>
          <span
            id="build-goal-status"
            className="text-xs font-medium text-muted"
            role="status"
            aria-live="polite"
          >
            {ready
              ? 'The prompt includes only confirmed requirements. Review it before you paste it into an agent.'
              : 'Enter a build goal to generate the prompt.'}
            {downloadStatus ? ` ${downloadStatus}` : ''}
          </span>
        </div>

        <p className="mt-3 border-t border-hairline pt-3 text-xs leading-5 text-ink-2">
          Copy or download copies the prompt exactly as shown below. It is built
          in this browser; no AI service or API key is used.
        </p>
      </div>

      {ready ? (
        <section className="mt-4" aria-labelledby="prompt-preview-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="eyebrow">Prompt preview</p>
              <h3
                id="prompt-preview-heading"
                className="mt-0.5 text-base font-semibold text-ink"
              >
                Paste this into your coding agent
              </h3>
            </div>
            <p className="text-xs text-muted">
              {prompt.length.toLocaleString('en-GB')} characters
            </p>
          </div>
          <pre
            className="mt-2 max-h-[30rem] overflow-auto whitespace-pre-wrap break-words rounded-[8px] border-[1.5px] border-hairline-strong bg-paper-2 p-3 font-mono text-[11px] leading-5 text-ink sm:p-4"
            tabIndex={0}
            aria-label="Generated coding-agent prompt"
          >
            {prompt}
          </pre>
        </section>
      ) : (
        <p className="panel mt-4 p-4 text-sm leading-6 text-ink-2">
          The prompt preview appears here once you enter a build goal. The
          exporter will never fill a missing client decision on its own.
        </p>
      )}
    </section>
  );
}
