import {
  BARE_APP_PLATFORM_MISSING_TEXT,
  BARE_APP_PLATFORM_QUESTION,
  DECISION_BY_KEY,
  applicableDecisions,
} from './decisions';
import type { DecisionKey, Item } from './types';

/**
 * Add one Missing item for every decision the request never settles. If an
 * Unclear item already links to a decision, that item represents the gap and
 * no duplicate Missing item or question is created. Existing Missing items are
 * removed when a later pass (AI merge or client reply) settles them.
 */
export function resolveDecisions(items: Item[], projectCategory?: string): Item[] {
  const settled = new Set<DecisionKey>();
  const linked = new Set<DecisionKey>();

  for (const item of items) {
    if (!item.decisionKey) continue;
    if (item.label === 'confirmed') {
      const definition = DECISION_BY_KEY[item.decisionKey];
      if (definition.settles(item)) settled.add(item.decisionKey);
    }
    if (item.label === 'unclear') linked.add(item.decisionKey);
  }

  const decisions = applicableDecisions(items,projectCategory);
  const kept = items.filter((item) => {
    if (item.label !== 'missing' || !item.decisionKey) return true;
    return decisions.some(d=>d.key === item.decisionKey) && !settled.has(item.decisionKey) && !linked.has(item.decisionKey);
  });

  const existingMissing = new Set(
    kept
      .filter((item) => item.label === 'missing' && item.decisionKey)
      .map((item) => item.decisionKey),
  );

  const output = [...kept];
  const logoExcluded = kept.some(
    (item) =>
      item.label === 'confirmed' &&
      item.category === 'constraint' &&
      /logo/i.test(item.title) &&
      /exclud/i.test(item.title),
  );
  const bareApp = kept.some(
    (item) =>
      item.label === 'confirmed' &&
      item.category === 'deliverable' &&
      /^(?:app|application)$/i.test(item.quote?.text.trim() ?? ''),
  );

  for (const decision of decisions) {
    if (settled.has(decision.key)) continue;
    if (linked.has(decision.key)) continue;
    if (existingMissing.has(decision.key)) continue;

    const suggestedQuestion =
      decision.key === 'platform_tech' && bareApp
        ? BARE_APP_PLATFORM_QUESTION
        : decision.key === 'design_branding' && logoExcluded
          ? 'You ruled out a logo. What brand colours, fonts or visual references should be used, and is design included?'
          : decision.question;
    const reason =
      decision.key === 'platform_tech' && bareApp
        ? BARE_APP_PLATFORM_MISSING_TEXT
        : decision.missingText;

    output.push({
      ...(projectCategory ? {projectCategory} : {}),
      id: `missing-${decision.key}`,
      label: 'missing',
      category: 'decision',
      decisionKey: decision.key,
      title: decision.label,
      quote: null,
      reason,
      source: 'rules',
      origin: 'request',
      suggestedQuestion,
      priority: decision.priority,
    });
  }

  return output;
}
