import { useEffect, useMemo, useState } from 'react';
import type {
  Workspace,
  WorkspaceStore,
  WorkspaceVersion,
} from '../workspace/storage';
import {
  diffLines,
  formatRelativeTime,
  summarizeChange,
} from '../workspace/diff';

interface WorkspaceBarProps {
  store: WorkspaceStore;
  active: Workspace | null;
  notice: string;
  saveNotice: string;
  onOpen: (workspaceId: string) => void;
  onNew: () => void;
  onSave: () => void;
  onRestore: (versionId: string) => void;
  onRename: (name: string) => void;
  onErase: () => void;
  onEraseAll: () => void;
  onDismissNotice: () => void;
}

function VersionDiff({
  version,
  previous,
}: {
  version: WorkspaceVersion;
  previous: WorkspaceVersion | null;
}) {
  const summary = useMemo(
    () =>
      previous
        ? summarizeChange(previous.state, version.state)
        : summarizeChange(version.state, version.state),
    [previous, version],
  );
  const lines = useMemo(
    () =>
      previous
        ? diffLines(previous.state.brief, version.state.brief)
        : diffLines('', version.state.brief),
    [previous, version],
  );
  const visible = lines.slice(0, 80);

  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-2">
        <span className="text-pass">+{summary.briefAdded} lines</span>
        <span className="text-mark-text">−{summary.briefRemoved} lines</span>
        <span>
          {summary.confirmedDelta >= 0 ? '+' : ''}
          {summary.confirmedDelta} confirmed
        </span>
        <span>
          {summary.unclearDelta >= 0 ? '+' : ''}
          {summary.unclearDelta} unclear
        </span>
        {summary.conflictsDelta !== 0 ? (
          <span className="text-mark-text">
            {summary.conflictsDelta >= 0 ? '+' : ''}
            {summary.conflictsDelta} conflicts
          </span>
        ) : null}
        {summary.sourcesAdded.length > 0 ? (
          <span>added: {summary.sourcesAdded.join(', ')}</span>
        ) : null}
        {summary.sourcesRemoved.length > 0 ? (
          <span>removed: {summary.sourcesRemoved.join(', ')}</span>
        ) : null}
      </div>

      {visible.length === 0 ? (
        <p className="mt-1 text-xs text-ink-2">No brief text saved yet.</p>
      ) : (
        <div className="mt-2 max-h-64 overflow-auto rounded-[6px] border border-hairline bg-paper-2 py-1">
          {visible.map((line, index) => (
            <div
              key={`${line.type}-${line.beforeLine ?? 'x'}-${line.afterLine ?? 'x'}-${index}`}
              className={`diff-line ${
                line.type === 'add'
                  ? 'diff-add'
                  : line.type === 'remove'
                    ? 'diff-remove'
                    : 'diff-same'
              }`}
            >
              <span className="sr-only">
                {line.type === 'add'
                  ? 'Added line: '
                  : line.type === 'remove'
                    ? 'Removed line: '
                    : 'Unchanged line: '}
              </span>
              {line.text || ' '}
            </div>
          ))}
        </div>
      )}
      {lines.length > visible.length ? (
        <p className="mt-1 text-[11px] text-ink-2">
          Showing the first {visible.length} diff lines.
        </p>
      ) : null}
    </div>
  );
}

export function WorkspaceBar({
  store,
  active,
  notice,
  saveNotice,
  onOpen,
  onNew,
  onSave,
  onRestore,
  onRename,
  onErase,
  onEraseAll,
  onDismissNotice,
}: WorkspaceBarProps) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<'workspace' | 'all' | null>(null);
  const [name, setName] = useState(active?.name ?? '');

  useEffect(() => {
    setName(active?.name ?? '');
    setConfirm(null);
  }, [active?.id, active?.name]);

  if (!active) return null;

  const versions = [...active.versions].reverse();
  const activeVersions = active.versions;
  const savedAt = formatRelativeTime(active.updatedAt);

  return (
    <div className="workspace-bar">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="eyebrow">Local workspace</span>
          <span className="max-w-[22rem] truncate text-sm font-semibold text-ink">
            {active.name}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-2">
            {active.versions.length}{' '}
            {active.versions.length === 1 ? 'version' : 'versions'} · saved{' '}
            {savedAt}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn btn-secondary min-h-9 px-3 py-1.5 text-xs"
            onClick={onSave}
          >
            Save version
          </button>
          <button
            type="button"
            className="btn btn-secondary min-h-9 px-3 py-1.5 text-xs"
            aria-expanded={open}
            aria-controls="workspace-drawer"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? 'Close history' : 'History'}
          </button>
        </div>
      </div>

      {saveNotice ? (
        <p
          className="mx-auto max-w-7xl px-4 pb-2 font-mono text-[10px] uppercase tracking-[0.1em] text-pass sm:px-6"
          role="status"
          aria-live="polite"
        >
          {saveNotice}
        </p>
      ) : null}

      {notice ? (
        <div role="alert" className="mx-auto max-w-7xl px-4 pb-2 sm:px-6">
          <div className="rounded-[8px] border-[1.5px] border-mark bg-mark-tint p-2.5 text-xs leading-5 text-mark-text">
            <p>{notice}</p>
            <button
              type="button"
              className="mt-1 font-semibold underline"
              onClick={onDismissNotice}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {open ? (
        <section
          id="workspace-drawer"
          className="workspace-drawer"
          aria-label="Workspace history"
        >
          <div className="mx-auto grid max-w-7xl gap-4 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="eyebrow">Versions</p>
                  <h2 className="mt-1 text-lg font-semibold text-ink">
                    Saved in this browser only
                  </h2>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost min-h-9 px-2 py-1 text-xs"
                  onClick={onSave}
                >
                  Save a version now
                </button>
              </div>

              <p className="mt-1 text-xs leading-5 text-ink-2">
                Snapshots are created on analysis, AI suggestions, client
                replies, manual saves and edits. Up to 30 versions are kept per
                workspace.
              </p>

              {versions.length === 0 ? (
                <p className="mt-3 border-t border-hairline pt-3 text-sm text-ink-2">
                  No versions yet.
                </p>
              ) : (
                <ol className="mt-3">
                  {versions.map((version) => {
                    const index = activeVersions.findIndex(
                      (entry) => entry.id === version.id,
                    );
                    const previous =
                      index > 0 ? (activeVersions[index - 1] ?? null) : null;
                    return (
                      <li key={version.id} className="version-row">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-ink">
                              {version.reason}
                            </p>
                            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-2">
                              {formatRelativeTime(version.createdAt)} ·{' '}
                              {version.state.sources.length} source
                              {version.state.sources.length === 1
                                ? ''
                                : 's'} ·{' '}
                              {version.state.analysis?.items.length ?? 0} review
                              items
                            </p>
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary min-h-8 px-2 py-1 text-xs"
                            aria-label={`Restore ${version.reason} from ${formatRelativeTime(version.createdAt)}`}
                            onClick={() => onRestore(version.id)}
                          >
                            Restore
                          </button>
                        </div>
                        <details className="mt-1">
                          <summary className="inline-flex min-h-8 cursor-pointer items-center font-mono text-[10px] uppercase tracking-[0.1em] text-ink-2">
                            Show diff from previous version
                            <span className="sr-only">: {version.reason}</span>
                          </summary>
                          <VersionDiff version={version} previous={previous} />
                        </details>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>

            <aside className="space-y-4">
              <div className="rounded-[8px] border border-hairline bg-paper p-3">
                <label htmlFor="workspace-name" className="eyebrow">
                  Workspace name
                </label>
                <input
                  id="workspace-name"
                  className="input mt-1 py-2 text-sm"
                  value={name}
                  maxLength={80}
                  onChange={(event) => setName(event.target.value)}
                  onBlur={() => onRename(name)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      onRename(name);
                    }
                  }}
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-secondary min-h-8 px-2 py-1 text-xs"
                    onClick={() => onRename(name)}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost min-h-8 px-2 py-1 text-xs"
                    onClick={onNew}
                  >
                    New workspace
                  </button>
                </div>
              </div>

              {store.workspaces.length > 1 ? (
                <div className="rounded-[8px] border border-hairline bg-paper p-3">
                  <p className="eyebrow">Other workspaces</p>
                  <ul className="mt-2 space-y-2">
                    {store.workspaces
                      .filter((workspace) => workspace.id !== active.id)
                      .map((workspace) => (
                        <li
                          key={workspace.id}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="min-w-0 truncate text-xs text-ink-2">
                            {workspace.name}
                          </span>
                          <button
                            type="button"
                            className="btn btn-ghost min-h-7 shrink-0 px-1.5 py-0.5 text-[11px]"
                            onClick={() => onOpen(workspace.id)}
                          >
                            Open
                          </button>
                        </li>
                      ))}
                  </ul>
                </div>
              ) : null}

              <div className="rounded-[8px] border-[1.5px] border-mark bg-paper p-3">
                <p className="eyebrow text-mark-text">Erase local data</p>
                <p className="mt-1 text-xs leading-5 text-ink-2">
                  Versions live only in this browser. Erasing is permanent and
                  also clears saved client-link keys here.
                </p>

                {confirm === null ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn btn-secondary min-h-8 border-mark px-2 py-1 text-xs text-mark-text"
                      onClick={() => setConfirm('workspace')}
                    >
                      Erase this workspace…
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost min-h-8 px-2 py-1 text-xs text-mark-text"
                      onClick={() => setConfirm('all')}
                    >
                      Erase everything…
                    </button>
                  </div>
                ) : (
                  <div
                    role="alertdialog"
                    aria-label="Confirm erase"
                    className="mt-2 border-t border-mark/30 pt-2"
                  >
                    <p className="text-xs font-semibold text-mark-text">
                      {confirm === 'workspace'
                        ? `Erase “${active.name}” and every saved version? This cannot be undone.`
                        : 'Erase every local workspace and saved link key? This cannot be undone.'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn btn-primary min-h-8 px-2 py-1 text-xs"
                        onClick={() => {
                          if (confirm === 'workspace') onErase();
                          else onEraseAll();
                          setConfirm(null);
                        }}
                      >
                        Yes, erase permanently
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary min-h-8 px-2 py-1 text-xs"
                        onClick={() => setConfirm(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </section>
      ) : null}
    </div>
  );
}
