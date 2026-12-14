import type { Analysis, ChecklistRow, Question, SourceInput } from '../engine';

export const WORKSPACE_KEY = 'briefready.workspaces.v2';
export const THEME_KEY = 'briefready.theme.v1';
export type ThemePreference = 'light' | 'dark';
const MAX_WORKSPACES = 5;
const MAX_VERSIONS = 30;
const COALESCE_MS = 30_000;

export interface WorkspaceState {
  sources: SourceInput[];
  analysis: Analysis | null;
  brief: string;
  checklist: ChecklistRow[];
  questions: Question[];
  showSourceQuotes: boolean;
  reply: string;
  /** Optional so workspaces saved before the prompt exporter still load. */
  buildGoal?: string;
}

export interface WorkspaceVersion {
  id: string;
  createdAt: string;
  reason: string;
  state: WorkspaceState;
}

export interface Workspace {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  versions: WorkspaceVersion[];
}

export interface WorkspaceStore {
  schema: 1;
  activeId: string | null;
  workspaces: Workspace[];
}

export function emptyState(): WorkspaceState {
  return {
    sources: [],
    analysis: null,
    brief: '',
    checklist: [],
    questions: [],
    showSourceQuotes: false,
    reply: '',
    buildGoal: '',
  };
}

export function emptyStore(): WorkspaceStore {
  return { schema: 1, activeId: null, workspaces: [] };
}

export function newId(prefix: string): string {
  const cryptoObject = globalThis.crypto;
  if (cryptoObject && 'randomUUID' in cryptoObject) {
    return `${prefix}-${cryptoObject.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function validState(value: unknown): value is WorkspaceState {
  if (!value || typeof value !== 'object') return false;
  const state = value as Record<string, unknown>;
  return (
    Array.isArray(state.sources) &&
    (state.analysis === null || typeof state.analysis === 'object') &&
    typeof state.brief === 'string' &&
    Array.isArray(state.checklist) &&
    Array.isArray(state.questions) &&
    typeof state.showSourceQuotes === 'boolean' &&
    typeof state.reply === 'string' &&
    (state.buildGoal === undefined || typeof state.buildGoal === 'string')
  );
}

function validVersion(value: unknown): value is WorkspaceVersion {
  if (!value || typeof value !== 'object') return false;
  const version = value as Record<string, unknown>;
  return (
    typeof version.id === 'string' &&
    typeof version.createdAt === 'string' &&
    typeof version.reason === 'string' &&
    validState(version.state)
  );
}

function validWorkspace(value: unknown): value is Workspace {
  if (!value || typeof value !== 'object') return false;
  const workspace = value as Record<string, unknown>;
  return (
    typeof workspace.id === 'string' &&
    typeof workspace.name === 'string' &&
    typeof workspace.createdAt === 'string' &&
    typeof workspace.updatedAt === 'string' &&
    Array.isArray(workspace.versions) &&
    workspace.versions.every(validVersion)
  );
}

export function loadWorkspaceStore(): {
  store: WorkspaceStore;
  notice: string;
} {
  const storage = safeStorage();
  if (!storage) {
    return {
      store: emptyStore(),
      notice:
        'This browser is blocking local storage, so versions will not survive a refresh.',
    };
  }

  let raw: string | null;
  try {
    raw = storage.getItem(WORKSPACE_KEY);
  } catch {
    return {
      store: emptyStore(),
      notice:
        'This browser is blocking local storage, so versions will not survive a refresh.',
    };
  }
  if (!raw) return { store: emptyStore(), notice: '' };

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') throw new Error('Not an object');
    const value = parsed as Record<string, unknown>;
    if (
      value.schema !== 1 ||
      !Array.isArray(value.workspaces) ||
      !value.workspaces.every(validWorkspace)
    ) {
      throw new Error('Unexpected workspace shape');
    }
    const workspaces = value.workspaces.slice(0, MAX_WORKSPACES);
    const activeId =
      typeof value.activeId === 'string' &&
      workspaces.some((workspace) => workspace.id === value.activeId)
        ? value.activeId
        : (workspaces[0]?.id ?? null);
    return { store: { schema: 1, activeId, workspaces }, notice: '' };
  } catch {
    storage.removeItem(WORKSPACE_KEY);
    return {
      store: emptyStore(),
      notice:
        'A damaged saved workspace was cleared. Nothing else was touched.',
    };
  }
}

function pruneStore(store: WorkspaceStore): WorkspaceStore {
  const workspaces = [...store.workspaces]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_WORKSPACES)
    .map((workspace) => ({
      ...workspace,
      versions: [...workspace.versions]
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .slice(-MAX_VERSIONS),
    }));

  const activeId = workspaces.some(
    (workspace) => workspace.id === store.activeId,
  )
    ? store.activeId
    : (workspaces[0]?.id ?? null);

  return { schema: 1, activeId, workspaces };
}

export function saveWorkspaceStore(store: WorkspaceStore): boolean {
  const storage = safeStorage();
  if (!storage) return false;

  let next = pruneStore(store);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      storage.setItem(WORKSPACE_KEY, JSON.stringify(next));
      return true;
    } catch {
      next = {
        ...next,
        workspaces: next.workspaces.map((workspace) => ({
          ...workspace,
          versions: workspace.versions.slice(-Math.max(5, 15 - attempt * 5)),
        })),
      };
    }
  }
  return false;
}

export function createWorkspace(
  store: WorkspaceStore,
  name: string,
  state: WorkspaceState,
  reason = 'Workspace created',
): { store: WorkspaceStore; workspace: Workspace } {
  const now = new Date().toISOString();
  const workspace: Workspace = {
    id: newId('workspace'),
    name: name.trim() || 'Untitled project',
    createdAt: now,
    updatedAt: now,
    versions: [
      {
        id: newId('version'),
        createdAt: now,
        reason,
        state,
      },
    ],
  };

  return {
    store: pruneStore({
      schema: 1,
      activeId: workspace.id,
      workspaces: [workspace, ...store.workspaces],
    }),
    workspace,
  };
}

export function renameWorkspace(
  store: WorkspaceStore,
  workspaceId: string,
  name: string,
): WorkspaceStore {
  return {
    ...store,
    workspaces: store.workspaces.map((workspace) =>
      workspace.id === workspaceId
        ? { ...workspace, name: name.trim() || workspace.name }
        : workspace,
    ),
  };
}

export function setActiveWorkspace(
  store: WorkspaceStore,
  workspaceId: string,
): WorkspaceStore {
  return {
    ...store,
    activeId: store.workspaces.some((workspace) => workspace.id === workspaceId)
      ? workspaceId
      : store.activeId,
  };
}

function sameContent(left: WorkspaceState, right: WorkspaceState): boolean {
  return (
    left.brief === right.brief &&
    left.showSourceQuotes === right.showSourceQuotes &&
    left.reply === right.reply &&
    (left.buildGoal ?? '') === (right.buildGoal ?? '') &&
    JSON.stringify(left.sources) === JSON.stringify(right.sources) &&
    JSON.stringify(left.analysis) === JSON.stringify(right.analysis) &&
    JSON.stringify(left.checklist) === JSON.stringify(right.checklist) &&
    JSON.stringify(left.questions) === JSON.stringify(right.questions)
  );
}

/**
 * Append a version, skipping a save when nothing changed. Typing that produces
 * the same kind of edit within 30 seconds updates one version instead of
 * creating a version per keystroke.
 */
export function appendVersion(
  store: WorkspaceStore,
  workspaceId: string,
  state: WorkspaceState,
  reason: string,
): { store: WorkspaceStore; version: WorkspaceVersion | null } {
  let appended: WorkspaceVersion | null = null;
  const now = new Date().toISOString();

  const workspaces = store.workspaces.map((workspace) => {
    if (workspace.id !== workspaceId) return workspace;
    const last = workspace.versions[workspace.versions.length - 1];
    if (last && sameContent(last.state, state)) return workspace;

    const coalesce =
      last !== undefined &&
      last.reason === reason &&
      Date.now() - new Date(last.createdAt).getTime() < COALESCE_MS;

    appended = {
      id: coalesce ? last.id : newId('version'),
      createdAt: now,
      reason,
      state,
    };

    return {
      ...workspace,
      updatedAt: now,
      versions: (coalesce
        ? [...workspace.versions.slice(0, -1), appended]
        : [...workspace.versions, appended]
      ).slice(-MAX_VERSIONS),
    };
  });

  return {
    store: pruneStore({
      ...store,
      workspaces,
      activeId: store.activeId ?? workspaceId,
    }),
    version: appended,
  };
}

export function activeWorkspace(store: WorkspaceStore): Workspace | null {
  return (
    store.workspaces.find((workspace) => workspace.id === store.activeId) ??
    store.workspaces[0] ??
    null
  );
}

export function latestVersion(
  workspace: Workspace | null,
): WorkspaceVersion | null {
  return workspace?.versions[workspace.versions.length - 1] ?? null;
}

export function eraseWorkspace(
  store: WorkspaceStore,
  workspaceId: string,
): WorkspaceStore {
  const workspaces = store.workspaces.filter(
    (workspace) => workspace.id !== workspaceId,
  );
  return {
    schema: 1,
    activeId: workspaces[0]?.id ?? null,
    workspaces,
  };
}

export function readSavedTheme(): ThemePreference | null {
  const storage = safeStorage();
  if (!storage) return null;
  try {
    const value = storage.getItem(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

export function writeSavedTheme(theme: ThemePreference | null): void {
  const storage = safeStorage();
  if (!storage) return;
  try {
    if (theme) {
      storage.setItem(THEME_KEY, theme);
    } else {
      storage.removeItem(THEME_KEY);
    }
  } catch {
    // Ignore blocked storage; the in-tab theme override still applies.
  }
}

export function eraseAllWorkspaces(): void {
  try {
    const storage = safeStorage();
    storage?.removeItem(WORKSPACE_KEY);
    storage?.removeItem(THEME_KEY);
  } catch {
    // A blocked store is already empty from this app's point of view.
  }
}

export function restoredState(version: WorkspaceVersion): WorkspaceState {
  return version.state;
}

export function usableVersionState(version: WorkspaceVersion): WorkspaceState {
  const state = version.state;
  if (!state.analysis) {
    return { ...state, checklist: [], questions: [], brief: '' };
  }
  return state;
}

export function versionSummary(version: WorkspaceVersion): string {
  const state = version.state;
  if (!state.analysis) return 'No analysis yet';
  return `${state.sources.length} source${state.sources.length === 1 ? '' : 's'} · ${state.analysis.items.length} items · ${state.checklist.length} checks`;
}
