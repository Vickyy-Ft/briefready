import type { DecisionKey, Item } from './types';

/**
 * Decisions with an unresolved contradiction. A conflict always wins over a
 * confirmed value: showing one side as a fact would report the disagreement as
 * settled.
 */
export function conflictedDecisionKeys(items: Item[]): Set<DecisionKey> {
  const keys = new Set<DecisionKey>();

  for (const item of items) {
    if (item.label !== 'unclear' || item.category !== 'conflict') continue;
    if (item.decisionKey) keys.add(item.decisionKey);
  }

  return keys;
}
