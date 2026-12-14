import { applicableDecisions } from '../engine/decisions';
import { conflictedDecisionKeys, settlesDecision, type Item } from '../engine';
import type { DecisionKey } from '../engine';

export type CoverageStatus = 'settled' | 'unclear' | 'missing';

export interface DecisionCoverageRow {
  key: DecisionKey;
  label: string;
  status: CoverageStatus;
}

/**
 * Derive the state of each tracked decision from the verified items. A decision
 * is settled only by a Confirmed item, never by an Unclear or Missing one.
 */
export function getDecisionCoverage(items: Item[]): DecisionCoverageRow[] {
  const conflicted = conflictedDecisionKeys(items);

  return applicableDecisions(items).map((decision) => {
    if (conflicted.has(decision.key)) {
      return { key: decision.key, label: decision.label, status: 'unclear' };
    }

    const settled = items.some(
      (item) =>
        item.label === 'confirmed' && settlesDecision(item, decision.key),
    );
    if (settled) {
      return { key: decision.key, label: decision.label, status: 'settled' };
    }

    const linked = items.some(
      (item) => item.label === 'unclear' && item.decisionKey === decision.key,
    );
    return {
      key: decision.key,
      label: decision.label,
      status: linked ? 'unclear' : 'missing',
    };
  });
}
