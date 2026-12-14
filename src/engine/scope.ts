import { isItemConflicted } from './conflictState';
import type { Analysis, DecisionKey, Item } from './types';

export type ScopeChangeKind =
  | 'added'
  | 'conflicted'
  | 'removed'
  | 'answered'
  | 'agreed';

export interface ScopeChangeEntry {
  id: string;
  kind: ScopeChangeKind;
  title: string;
  detail: string;
  beforeText?: string;
  afterText?: string;
  decisionKey?: DecisionKey;
  suggestedAction: string;
}

export interface ScopeChangeReport {
  summary: {
    agreed: number;
    added: number;
    conflicted: number;
    removed: number;
    answered: number;
  };
  entries: ScopeChangeEntry[];
  hasChanges: boolean;
}

function itemText(item: Item): string {
  return (item.reviewedText ?? item.quote?.text ?? item.title).trim();
}

function itemKey(item: Item): string {
  return `${item.category}|${item.decisionKey ?? ''}|${itemText(item).toLowerCase()}`;
}

function isConfirmedScope(item: Item, items: Item[]): boolean {
  return (
    item.label === 'confirmed' &&
    item.quote !== null &&
    !isItemConflicted(item, items)
  );
}

function conflictSides(item: Item): string[] {
  const sides = [
    item.quote?.text ?? '',
    ...(item.relatedSourceQuotes?.map((entry) => entry.quote.text) ??
      item.relatedQuotes?.map((quote) => quote.text) ??
      []),
  ]
    .map((text) => text.trim())
    .filter(Boolean);
  return Array.from(new Set(sides));
}

function conflictSignature(item: Item): string {
  return `${item.decisionKey ?? item.title}|${conflictSides(item)
    .map((side) => side.toLowerCase())
    .sort()
    .join('||')}`;
}

/**
 * Compare a baseline analysis against an updated analysis (e.g., after a new
 * client message) and classify agreed, added, conflicted, removed, and answered
 * requirements so the user can preview before applying.
 */
export function detectScopeChanges(
  baseline: Analysis,
  updated: Analysis,
): ScopeChangeReport {
  const entries: ScopeChangeEntry[] = [];
  const baseConfirmed = baseline.items.filter((item) =>
    isConfirmedScope(item, baseline.items),
  );
  const nextConfirmed = updated.items.filter((item) =>
    isConfirmedScope(item, updated.items),
  );

  const baseConfirmedKeys = new Set(baseConfirmed.map(itemKey));
  const nextConfirmedKeys = new Set(nextConfirmed.map(itemKey));
  const baseConflictSigs = new Set(
    baseline.items
      .filter((item) => item.category === 'conflict')
      .map(conflictSignature),
  );

  const conflictedDecisions = new Set<DecisionKey>();
  const overriddenPriorIds = new Set<string>();
  const overriddenNextKeys = new Set<string>();

  // 1. Conflicting requirements introduced or changed by the new message.
  for (const item of updated.items) {
    if (item.category !== 'conflict') continue;
    if (item.decisionKey) conflictedDecisions.add(item.decisionKey);
    if (baseConflictSigs.has(conflictSignature(item))) continue;

    const sides = conflictSides(item);
    entries.push({
      id: `conflict:${item.id}`,
      kind: 'conflicted',
      title: item.title,
      detail: item.reason,
      beforeText: sides[0],
      afterText: sides[1] ?? sides[0],
      decisionKey: item.decisionKey,
      suggestedAction:
        'Confirm with the client which option applies before updating the brief.',
    });
  }

  // Also detect when a reply replaces a previously agreed scalar decision value
  // (for example "5 pages" -> "8 pages").
  for (const prior of baseConfirmed) {
    if (!prior.decisionKey || nextConfirmedKeys.has(itemKey(prior))) continue;
    const replacement = nextConfirmed.find(
      (candidate) =>
        candidate.decisionKey === prior.decisionKey &&
        !baseConfirmedKeys.has(itemKey(candidate)) &&
        candidate.origin === 'reply',
    );
    if (!replacement) continue;
    overriddenPriorIds.add(prior.id);
    overriddenNextKeys.add(itemKey(replacement));
    entries.push({
      id: `override:${prior.id}:${replacement.id}`,
      kind: 'conflicted',
      title: `${prior.title} changed`,
      detail: 'The latest message proposes a different value from the original agreement.',
      beforeText: itemText(prior),
      afterText: itemText(replacement),
      decisionKey: prior.decisionKey,
      suggestedAction:
        'Confirm whether the new value replaces the original requirement before updating the brief.',
    });
  }

  // 2. Answers to previously missing or unclear questions.
  const answeredKeys = new Set<string>();
  const baseOpen = baseline.items.filter(
    (item) =>
      (item.label === 'missing' || item.label === 'unclear') &&
      item.category !== 'conflict',
  );
  for (const open of baseOpen) {
    const match = nextConfirmed.find(
      (candidate) =>
        !overriddenNextKeys.has(itemKey(candidate)) &&
        ((open.decisionKey !== undefined &&
          candidate.decisionKey === open.decisionKey) ||
          (open.decisionKey === undefined &&
            candidate.category === open.category &&
            candidate.title === open.title &&
            candidate.origin === 'reply')),
    );
    if (!match) continue;
    if (answeredKeys.has(itemKey(match))) continue;
    answeredKeys.add(itemKey(match));

    entries.push({
      id: `answered:${open.id}:${match.id}`,
      kind: 'answered',
      title: `${open.title} answered`,
      detail: `Previously ${open.label}; now confirmed from the new client message.`,
      beforeText: open.quote?.text ?? 'To be confirmed',
      afterText: itemText(match),
      decisionKey: open.decisionKey ?? match.decisionKey,
      suggestedAction: 'Review the confirmed answer and apply it to the brief.',
    });
  }

  // 3. New confirmed or unclear requirements added by the new message.
  const newUnclearFromReply = updated.items.filter(
    (item) =>
      item.label === 'unclear' &&
      item.category !== 'conflict' &&
      item.origin === 'reply' &&
      !baseline.items.some((prior) => itemKey(prior) === itemKey(item)),
  );
  for (const item of nextConfirmed) {
    const key = itemKey(item);
    if (
      baseConfirmedKeys.has(key) ||
      answeredKeys.has(key) ||
      overriddenNextKeys.has(key)
    ) {
      continue;
    }
    entries.push({
      id: `added:${item.id}`,
      kind: 'added',
      title: item.title,
      detail: 'New confirmed requirement in the latest message.',
      afterText: itemText(item),
      decisionKey: item.decisionKey,
      suggestedAction:
        'Review and approve this additional requirement before updating the project brief.',
    });
  }
  for (const item of newUnclearFromReply) {
    entries.push({
      id: `added-unclear:${item.id}`,
      kind: 'added',
      title: `${item.title} (needs detail)`,
      detail: item.reason,
      afterText: itemText(item),
      decisionKey: item.decisionKey,
      suggestedAction:
        'Clarify this new request with the client before locking scope.',
    });
  }

  // 4. Previously agreed requirements that were removed or excluded.
  const exclusions = updated.items.filter(
    (item) => item.label === 'confirmed' && item.title.endsWith(' excluded'),
  );
  const removedPriorIds = new Set<string>();
  for (const prior of baseConfirmed) {
    if (overriddenPriorIds.has(prior.id)) continue;
    const exclusion = exclusions.find((excl) =>
      excl.quote?.text
        .toLowerCase()
        .includes(itemText(prior).toLowerCase()),
    );
    const stillConfirmed = nextConfirmedKeys.has(itemKey(prior));
    if (stillConfirmed && !exclusion) continue;
    if (
      !exclusion &&
      prior.decisionKey &&
      conflictedDecisions.has(prior.decisionKey)
    ) {
      continue;
    }
    removedPriorIds.add(prior.id);
    entries.push({
      id: `removed:${prior.id}`,
      kind: 'removed',
      title: prior.title,
      detail: exclusion
        ? 'Marked as excluded in the latest message.'
        : 'No longer confirmed in the updated scope.',
      beforeText: itemText(prior),
      afterText: exclusion ? itemText(exclusion) : undefined,
      decisionKey: prior.decisionKey,
      suggestedAction:
        'Confirm whether this agreed item should be removed or moved to Out of scope.',
    });
  }

  // 5. Already agreed requirements that stayed confirmed.
  for (const prior of baseConfirmed) {
    if (!nextConfirmedKeys.has(itemKey(prior)) || removedPriorIds.has(prior.id)) {
      continue;
    }
    entries.push({
      id: `agreed:${prior.id}`,
      kind: 'agreed',
      title: prior.title,
      detail: 'Unchanged from the original agreement.',
      beforeText: itemText(prior),
      decisionKey: prior.decisionKey,
      suggestedAction: 'Keep in the brief.',
    });
  }

  const summary = {
    agreed: entries.filter((entry) => entry.kind === 'agreed').length,
    added: entries.filter((entry) => entry.kind === 'added').length,
    conflicted: entries.filter((entry) => entry.kind === 'conflicted').length,
    removed: entries.filter((entry) => entry.kind === 'removed').length,
    answered: entries.filter((entry) => entry.kind === 'answered').length,
  };

  return {
    summary,
    entries,
    hasChanges:
      summary.added +
        summary.conflicted +
        summary.removed +
        summary.answered >
      0,
  };
}
