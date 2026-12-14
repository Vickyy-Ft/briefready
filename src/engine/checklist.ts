import { conflictedDecisionKeys, isItemConflicted } from './conflictState';
import { applicableDecisions } from './decisions';
import type { ChecklistRow, Item } from './types';

/**
 * Deliverables, features and stated quantities become confirmed rows. Every
 * decision that is not settled becomes a "<Decision>: To be confirmed" row.
 */
export function buildChecklist(items: Item[]): ChecklistRow[] {
  const rows: ChecklistRow[] = [];
  const conflicted = conflictedDecisionKeys(items);
  const confirmed = items.filter(
    (item) =>
      item.label === 'confirmed' &&
      item.quote !== null &&
      !isItemConflicted(item, items) &&
      (item.category === 'deliverable' ||
        item.category === 'feature' ||
        item.category === 'quantity'),
  );

  for (const item of confirmed) {
    rows.push({
      id: `check-${item.id}`,
      text: item.reviewedText ?? item.quote?.text ?? '',
      done: false,
      confirmed: true,
      ...(item.sourceLabel && item.sourceId
        ? { sourceLabel: item.sourceLabel }
        : {}),
    });
  }

  for (const decision of applicableDecisions(items)) {
    if (conflicted.has(decision.key)) {
      rows.push({
        id: `check-decision-${decision.key}`,
        text: `${decision.label}: To be confirmed`,
        done: false,
        confirmed: false,
      });
      continue;
    }

    const settled = items.some(
      (item) => item.decisionKey === decision.key && decision.settles(item),
    );
    if (settled) continue;

    rows.push({
      id: `check-decision-${decision.key}`,
      text: `${decision.label}: To be confirmed`,
      done: false,
      confirmed: false,
    });
  }

  return rows;
}
