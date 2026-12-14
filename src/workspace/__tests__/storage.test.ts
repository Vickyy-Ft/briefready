import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  Analysis,
  ChecklistRow,
  Question,
  SourceInput,
} from '../../engine';
import {
  activeWorkspace,
  appendVersion,
  createWorkspace,
  emptyState,
  emptyStore,
  eraseAllWorkspaces,
  eraseWorkspace,
  latestVersion,
  loadWorkspaceStore,
  newId,
  renameWorkspace,
  restoredState,
  saveWorkspaceStore,
  setActiveWorkspace,
  usableVersionState,
  versionSummary,
  WORKSPACE_KEY,
  type Workspace,
  type WorkspaceState,
  type WorkspaceStore,
} from '../storage';

const SOURCE: SourceInput = {
  id: 'email',
  label: 'Client email',
  kind: 'email',
  text: 'Build a five-page website for a bakery.',
};

const ANALYSIS = {
  input: SOURCE.text,
  items: [],
  questions: [],
  brief: '# Project brief (draft)',
  checklist: [],
  stats: { confirmed: 1, unclear: 2, missing: 8 },
  sources: [SOURCE],
} as unknown as Analysis;

const QUESTION: Question = {
  id: 'q1',
  text: 'Which pages are needed?',
  priority: 'high',
  itemId: 'item-1',
  include: true,
};

const CHECK: ChecklistRow = {
  id: 'c1',
  text: 'Confirm the page list',
  done: true,
  confirmed: true,
};

function state(overrides: Partial<WorkspaceState> = {}): WorkspaceState {
  return {
    sources: [SOURCE],
    analysis: ANALYSIS,
    brief: '# Project brief (draft)',
    checklist: [CHECK],
    questions: [QUESTION],
    showSourceQuotes: true,
    reply: '',
    buildGoal: '',
    ...overrides,
  };
}

function workspace(overrides: Partial<Workspace> = {}): Workspace {
  return {
    id: 'workspace-a',
    name: 'Bakery site',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    versions: [
      {
        id: 'version-a',
        createdAt: '2026-01-01T00:00:00.000Z',
        reason: 'Workspace created',
        state: state(),
      },
    ],
    ...overrides,
  };
}

function storeWith(
  workspaces: Workspace[],
  activeId: string | null = null,
): WorkspaceStore {
  return { schema: 1, activeId, workspaces };
}

const originalLocalStorage = Object.getOwnPropertyDescriptor(
  window,
  'localStorage',
);

function restoreLocalStorage(): void {
  if (originalLocalStorage) {
    Object.defineProperty(window, 'localStorage', originalLocalStorage);
  }
}

function blockLocalStorage(): void {
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('Storage is blocked');
    },
  });
}

describe('workspace storage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    restoreLocalStorage();
    vi.restoreAllMocks();
  });

  it('returns an empty store when nothing has been saved', () => {
    expect(loadWorkspaceStore()).toEqual({
      store: emptyStore(),
      notice: '',
    });
    expect(emptyState().analysis).toBeNull();
    expect(emptyState().sources).toEqual([]);
    expect(emptyState().buildGoal).toBe('');
  });

  it('round-trips a valid workspace without losing its latest version', () => {
    const saved = storeWith([workspace()], 'workspace-a');
    expect(saveWorkspaceStore(saved)).toBe(true);

    const loaded = loadWorkspaceStore();
    expect(loaded.notice).toBe('');
    expect(loaded.store.workspaces).toHaveLength(1);
    expect(loaded.store.activeId).toBe('workspace-a');
    expect(loaded.store.workspaces[0]?.versions[0]?.state.checklist).toEqual([
      CHECK,
    ]);
  });

  it('loads a workspace saved before the build goal existed', () => {
    const legacy = workspace();
    const legacyState = legacy.versions[0]?.state as Partial<WorkspaceState>;
    delete legacyState.buildGoal;
    window.localStorage.setItem(
      WORKSPACE_KEY,
      JSON.stringify(storeWith([legacy], 'workspace-a')),
    );

    const loaded = loadWorkspaceStore();
    expect(loaded.notice).toBe('');
    expect(
      loaded.store.workspaces[0]?.versions[0]?.state.buildGoal,
    ).toBeUndefined();
  });

  it('rejects a workspace whose build goal is not text', () => {
    const broken = workspace();
    (
      broken.versions[0]!.state as unknown as Record<string, unknown>
    ).buildGoal = 42;
    window.localStorage.setItem(
      WORKSPACE_KEY,
      JSON.stringify(storeWith([broken], 'workspace-a')),
    );

    const loaded = loadWorkspaceStore();
    expect(loaded.store.workspaces).toEqual([]);
    expect(loaded.notice).toContain('damaged saved workspace');
  });

  it('falls back to the newest remaining workspace when the active id is missing', () => {
    const saved = storeWith([workspace()], 'missing-workspace');
    expect(saveWorkspaceStore(saved)).toBe(true);

    expect(loadWorkspaceStore().store.activeId).toBe('workspace-a');
  });

  it('keeps at most five workspaces and thirty versions when saving', () => {
    const workspaces = Array.from({ length: 8 }, (_, index) =>
      workspace({
        id: `workspace-${index}`,
        name: `Workspace ${index}`,
        updatedAt: `2026-01-0${index + 1}T00:00:00.000Z`,
        versions: Array.from({ length: 35 }, (_, versionIndex) => ({
          id: `version-${index}-${versionIndex}`,
          createdAt: `2026-01-01T00:${String(versionIndex).padStart(2, '0')}:00.000Z`,
          reason: `Edit ${versionIndex}`,
          state: state(),
        })),
      }),
    );

    expect(saveWorkspaceStore(storeWith(workspaces))).toBe(true);

    const loaded = loadWorkspaceStore();
    expect(loaded.store.workspaces).toHaveLength(5);
    expect(loaded.store.workspaces[0]?.id).toBe('workspace-7');
    expect(loaded.store.workspaces[0]?.versions).toHaveLength(30);
    expect(loaded.store.workspaces[0]?.versions[0]?.id).toBe('version-7-5');
    expect(loaded.store.workspaces[0]?.versions[29]?.id).toBe('version-7-34');
    expect(loaded.store.activeId).toBe('workspace-7');
  });

  it('clears a damaged saved store and explains what happened', () => {
    window.localStorage.setItem(WORKSPACE_KEY, '{damaged json');

    const loaded = loadWorkspaceStore();
    expect(loaded.store).toEqual(emptyStore());
    expect(loaded.notice).toContain('damaged saved workspace was cleared');
    expect(window.localStorage.getItem(WORKSPACE_KEY)).toBeNull();
  });

  it('rejects a store with an unexpected schema without throwing', () => {
    window.localStorage.setItem(
      WORKSPACE_KEY,
      JSON.stringify({ schema: 2, workspaces: [] }),
    );

    const loaded = loadWorkspaceStore();
    expect(loaded.store.workspaces).toEqual([]);
    expect(loaded.notice).toContain('damaged saved workspace');
  });

  it('reports blocked storage instead of crashing', () => {
    blockLocalStorage();

    const loaded = loadWorkspaceStore();
    expect(loaded.store).toEqual(emptyStore());
    expect(loaded.notice).toContain('blocking local storage');
    expect(saveWorkspaceStore(emptyStore())).toBe(false);
    expect(() => eraseAllWorkspaces()).not.toThrow();
  });

  it('reports a failed read as blocked storage', () => {
    vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
      throw new Error('Read failed');
    });

    const loaded = loadWorkspaceStore();
    expect(loaded.store).toEqual(emptyStore());
    expect(loaded.notice).toContain('blocking local storage');
  });

  it('retries with fewer versions when the browser quota is full', () => {
    const setItem = vi.spyOn(window.localStorage, 'setItem');
    setItem
      .mockImplementationOnce(() => {
        throw new Error('Quota exceeded');
      })
      .mockImplementationOnce(() => {
        throw new Error('Quota exceeded');
      });

    const longHistory = workspace({
      versions: Array.from({ length: 20 }, (_, index) => ({
        id: `version-${index}`,
        createdAt: `2026-01-01T00:${String(index).padStart(2, '0')}:00.000Z`,
        reason: `Edit ${index}`,
        state: state(),
      })),
    });

    expect(saveWorkspaceStore(storeWith([longHistory]))).toBe(true);
    expect(setItem).toHaveBeenCalledTimes(3);

    const written = JSON.parse(
      window.localStorage.getItem(WORKSPACE_KEY) ?? '{}',
    ) as WorkspaceStore;
    expect(written.workspaces[0]?.versions).toHaveLength(10);
  });

  it('gives up after three failed writes and leaves the screen untouched', () => {
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('Quota exceeded');
    });

    expect(saveWorkspaceStore(storeWith([workspace()]))).toBe(false);
  });

  it('creates a workspace with a trimmed name and first version', () => {
    const created = createWorkspace(emptyStore(), '  Bakery site  ', state());

    expect(created.workspace.name).toBe('Bakery site');
    expect(created.workspace.versions).toHaveLength(1);
    expect(created.workspace.versions[0]?.reason).toBe('Workspace created');
    expect(created.store.activeId).toBe(created.workspace.id);
    expect(created.store.workspaces[0]).toEqual(created.workspace);
  });

  it('uses a fallback name for a blank workspace name', () => {
    const created = createWorkspace(emptyStore(), '   ', state());
    expect(created.workspace.name).toBe('Untitled project');
  });

  it('renames and activates only a workspace that exists', () => {
    const store = storeWith([workspace()], 'workspace-a');

    expect(
      renameWorkspace(store, 'workspace-a', '  New name ').workspaces[0]?.name,
    ).toBe('New name');
    expect(
      renameWorkspace(store, 'workspace-a', '  ').workspaces[0]?.name,
    ).toBe('Bakery site');
    expect(renameWorkspace(store, 'unknown', 'Nope').workspaces[0]?.name).toBe(
      'Bakery site',
    );
    expect(setActiveWorkspace(store, 'workspace-a').activeId).toBe(
      'workspace-a',
    );
    expect(setActiveWorkspace(store, 'unknown').activeId).toBe('workspace-a');
  });

  it('appends a version, skips duplicates and coalesces rapid edits', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-02T10:00:00.000Z'));
    try {
      const created = createWorkspace(emptyStore(), 'Bakery', state());
      const workspaceId = created.workspace.id;
      const original = created.store;

      const duplicate = appendVersion(
        original,
        workspaceId,
        state(),
        'Draft edited',
      );
      expect(duplicate.version).toBeNull();
      expect(duplicate.store.workspaces[0]?.versions).toHaveLength(1);

      const changed = appendVersion(
        original,
        workspaceId,
        state({ brief: '# Project brief (edited)' }),
        'Draft edited',
      );
      expect(changed.version).not.toBeNull();
      expect(changed.store.workspaces[0]?.versions).toHaveLength(2);
      expect(changed.store.workspaces[0]?.updatedAt).toBe(
        '2026-01-02T10:00:00.000Z',
      );

      const goalChanged = appendVersion(
        original,
        workspaceId,
        state({ buildGoal: 'Build the confirmed pages.' }),
        'Draft edited',
      );
      expect(goalChanged.version).not.toBeNull();
      expect(
        goalChanged.store.workspaces[0]?.versions[1]?.state.buildGoal,
      ).toBe('Build the confirmed pages.');

      vi.setSystemTime(new Date('2026-01-02T10:00:20.000Z'));
      const coalesced = appendVersion(
        changed.store,
        workspaceId,
        state({ brief: '# Project brief (edited again)' }),
        'Draft edited',
      );
      expect(coalesced.store.workspaces[0]?.versions).toHaveLength(2);
      expect(coalesced.version?.id).toBe(changed.version?.id);
      expect(coalesced.store.workspaces[0]?.versions[1]?.state.brief).toBe(
        '# Project brief (edited again)',
      );

      vi.setSystemTime(new Date('2026-01-02T10:01:31.000Z'));
      const separate = appendVersion(
        coalesced.store,
        workspaceId,
        state({ brief: '# Project brief (third edit)' }),
        'Draft edited',
      );
      expect(separate.store.workspaces[0]?.versions).toHaveLength(3);

      const otherReason = appendVersion(
        separate.store,
        workspaceId,
        state({ brief: '# Project brief (manual save)' }),
        'Manual save',
      );
      expect(otherReason.store.workspaces[0]?.versions).toHaveLength(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores an append for an unknown workspace', () => {
    const store = storeWith([workspace()]);
    const result = appendVersion(store, 'unknown', state(), 'Draft edited');
    expect(result.version).toBeNull();
    expect(result.store.workspaces).toEqual(store.workspaces);
  });

  it('keeps only the newest thirty versions after appending', () => {
    const versions = Array.from({ length: 30 }, (_, index) => ({
      id: `version-${index}`,
      createdAt: `2026-01-01T00:${String(index).padStart(2, '0')}:00.000Z`,
      reason: 'Edit',
      state: state({ brief: `Brief ${index}` }),
    }));
    const store = storeWith([workspace({ versions })]);
    const result = appendVersion(
      store,
      'workspace-a',
      state({ brief: 'Brief 31' }),
      'Manual save',
    );

    expect(result.store.workspaces[0]?.versions).toHaveLength(30);
    expect(result.store.workspaces[0]?.versions[29]?.state.brief).toBe(
      'Brief 31',
    );
    expect(result.store.workspaces[0]?.versions[0]?.id).toBe('version-1');
  });

  it('finds the active and latest workspace values', () => {
    const older = workspace({
      id: 'older',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    const newer = workspace({
      id: 'newer',
      updatedAt: '2026-01-02T00:00:00.000Z',
    });
    const store = storeWith([older, newer], 'newer');

    expect(activeWorkspace(store)?.id).toBe('newer');
    expect(latestVersion(newer)?.id).toBe('version-a');
    expect(activeWorkspace(emptyStore())).toBeNull();
    expect(latestVersion(null)).toBeNull();
    expect(activeWorkspace(storeWith([older], 'missing'))?.id).toBe('older');
  });

  it('erases one workspace and every workspace on request', () => {
    const first = workspace({ id: 'first' });
    const second = workspace({ id: 'second' });
    const store = storeWith([first, second], 'first');

    const afterErase = eraseWorkspace(store, 'first');
    expect(afterErase.workspaces.map((entry) => entry.id)).toEqual(['second']);
    expect(afterErase.activeId).toBe('second');

    expect(eraseWorkspace(storeWith([first], 'first'), 'first')).toEqual(
      emptyStore(),
    );

    saveWorkspaceStore(store);
    eraseAllWorkspaces();
    expect(window.localStorage.getItem(WORKSPACE_KEY)).toBeNull();
  });

  it('restores a stored state and strips unusable outputs', () => {
    const version = workspace().versions[0]!;
    expect(restoredState(version)).toBe(version.state);

    const unanalysed = {
      ...version.state,
      analysis: null,
      brief: 'stale brief',
      checklist: [CHECK],
      questions: [QUESTION],
    };
    const usable = usableVersionState({ ...version, state: unanalysed });
    expect(usable.brief).toBe('');
    expect(usable.checklist).toEqual([]);
    expect(usable.questions).toEqual([]);
    expect(usableVersionState(version)).toEqual(version.state);
  });

  it('summarises a version for the history list', () => {
    expect(versionSummary(workspace().versions[0]!)).toBe(
      '1 source · 0 items · 1 checks',
    );

    const empty = {
      ...workspace().versions[0]!,
      state: { ...state(), analysis: null },
    };
    expect(versionSummary(empty)).toBe('No analysis yet');
  });

  it('creates unique ids with the requested prefix', () => {
    const first = newId('workspace');
    const second = newId('workspace');
    expect(first.startsWith('workspace-')).toBe(true);
    expect(second.startsWith('workspace-')).toBe(true);
    expect(first).not.toBe(second);
  });
});
