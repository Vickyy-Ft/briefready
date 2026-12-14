import type { WorkspaceState } from './storage';

export interface DiffLine {
  type: 'same' | 'add' | 'remove';
  text: string;
  beforeLine?: number;
  afterLine?: number;
}

const MAX_DIFF_LINES = 260;

function splitLines(value: string): string[] {
  if (value.length === 0) return [];
  return value.replace(/\r\n?/g, '\n').split('\n');
}

/**
 * A small, dependency-free line diff. Long documents fall back to a compact
 * prefix/suffix diff so the main thread never spends time on a huge matrix.
 */
export function diffLines(before: string, after: string): DiffLine[] {
  const left = splitLines(before);
  const right = splitLines(after);

  if (left.length > MAX_DIFF_LINES || right.length > MAX_DIFF_LINES) {
    const output: DiffLine[] = [];
    let prefix = 0;
    while (
      prefix < left.length &&
      prefix < right.length &&
      left[prefix] === right[prefix]
    ) {
      prefix += 1;
    }
    let suffix = 0;
    while (
      suffix < left.length - prefix &&
      suffix < right.length - prefix &&
      left[left.length - 1 - suffix] === right[right.length - 1 - suffix]
    ) {
      suffix += 1;
    }
    output.push(
      ...left.slice(0, prefix).map((text, index) => ({
        type: 'same' as const,
        text,
        beforeLine: index + 1,
        afterLine: index + 1,
      })),
      ...left.slice(prefix, left.length - suffix).map((text, index) => ({
        type: 'remove' as const,
        text,
        beforeLine: prefix + index + 1,
      })),
      ...right.slice(prefix, right.length - suffix).map((text, index) => ({
        type: 'add' as const,
        text,
        afterLine: prefix + index + 1,
      })),
      ...left.slice(left.length - suffix).map((text, index) => ({
        type: 'same' as const,
        text,
        beforeLine: left.length - suffix + index + 1,
        afterLine: right.length - suffix + index + 1,
      })),
    );
    return output;
  }

  const rows = left.length + 1;
  const columns = right.length + 1;
  const table: number[][] = Array.from({ length: rows }, () =>
    Array<number>(columns).fill(0),
  );

  for (let i = left.length - 1; i >= 0; i -= 1) {
    const row = table[i] as number[];
    const next = table[i + 1] as number[];
    for (let j = right.length - 1; j >= 0; j -= 1) {
      row[j] =
        left[i] === right[j]
          ? (next[j + 1] ?? 0) + 1
          : Math.max(next[j] ?? 0, row[j + 1] ?? 0);
    }
  }

  const output: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      output.push({
        type: 'same',
        text: left[i] as string,
        beforeLine: i + 1,
        afterLine: j + 1,
      });
      i += 1;
      j += 1;
    } else if ((table[i + 1]?.[j] ?? 0) >= (table[i]?.[j + 1] ?? 0)) {
      output.push({
        type: 'remove',
        text: left[i] as string,
        beforeLine: i + 1,
      });
      i += 1;
    } else {
      output.push({
        type: 'add',
        text: right[j] as string,
        afterLine: j + 1,
      });
      j += 1;
    }
  }
  while (i < left.length) {
    output.push({
      type: 'remove',
      text: left[i] as string,
      beforeLine: i + 1,
    });
    i += 1;
  }
  while (j < right.length) {
    output.push({
      type: 'add',
      text: right[j] as string,
      afterLine: j + 1,
    });
    j += 1;
  }

  return output;
}

export interface ChangeSummary {
  identical: boolean;
  briefAdded: number;
  briefRemoved: number;
  confirmedDelta: number;
  unclearDelta: number;
  missingDelta: number;
  questionDelta: number;
  checklistDelta: number;
  sourcesAdded: string[];
  sourcesRemoved: string[];
  conflictsDelta: number;
}

function labels(state: WorkspaceState) {
  return state.analysis?.stats ?? { confirmed: 0, unclear: 0, missing: 0 };
}

export function summarizeChange(
  before: WorkspaceState,
  after: WorkspaceState,
): ChangeSummary {
  const diff = diffLines(before.brief, after.brief);
  const beforeLabels = labels(before);
  const afterLabels = labels(after);
  const beforeSources = new Set(before.sources.map((source) => source.label));
  const afterSources = new Set(after.sources.map((source) => source.label));
  const beforeConflicts =
    before.analysis?.items.filter((item) => item.category === 'conflict')
      .length ?? 0;
  const afterConflicts =
    after.analysis?.items.filter((item) => item.category === 'conflict')
      .length ?? 0;

  return {
    identical:
      before.brief === after.brief &&
      JSON.stringify(before.analysis) === JSON.stringify(after.analysis) &&
      JSON.stringify(before.checklist) === JSON.stringify(after.checklist) &&
      JSON.stringify(before.questions) === JSON.stringify(after.questions) &&
      (before.buildGoal ?? '') === (after.buildGoal ?? '') &&
      JSON.stringify(before.sources) === JSON.stringify(after.sources),
    briefAdded: diff.filter((line) => line.type === 'add').length,
    briefRemoved: diff.filter((line) => line.type === 'remove').length,
    confirmedDelta: afterLabels.confirmed - beforeLabels.confirmed,
    unclearDelta: afterLabels.unclear - beforeLabels.unclear,
    missingDelta: afterLabels.missing - beforeLabels.missing,
    questionDelta: after.questions.length - before.questions.length,
    checklistDelta:
      after.checklist.filter((row) => row.done).length -
      before.checklist.filter((row) => row.done).length,
    sourcesAdded: [...afterSources].filter(
      (label) => !beforeSources.has(label),
    ),
    sourcesRemoved: [...beforeSources].filter(
      (label) => !afterSources.has(label),
    ),
    conflictsDelta: afterConflicts - beforeConflicts,
  };
}

export function formatRelativeTime(value: string, now = Date.now()): string {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return value;
  const seconds = Math.max(0, Math.round((now - time) / 1_000));
  if (seconds < 45) return 'just now';
  if (seconds < 3_600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.round(seconds / 3_600)} hr ago`;
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}
