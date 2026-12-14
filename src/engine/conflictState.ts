import type { DecisionKey, Item, Quote } from './types';

/**
 * Decisions where a conflict invalidates the whole decision. Feature and design
 * decisions are additive: a dispute about one subject must not hide every other
 * confirmed sibling.
 */
const SUBJECT_SCOPED_DECISIONS = new Set<DecisionKey>([
  'features',
  'design_branding',
]);

const AUTH_TITLES = new Set([
  'login',
  'sign-up',
  'authentication',
  'user accounts',
]);

const PAYMENT_TITLES = new Set([
  'payments',
  'upi',
  'card payments',
  'checkout',
  'stripe',
  'razorpay',
  'paypal',
]);

const DESIGN_TITLES = new Set(['logo', 'branding']);

function bareTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/\s+excluded$/u, '')
    .trim();
}

/**
 * The subject family for a short title, used to scope additive decisions.
 * "Payments excluded" and "Card payments" both belong to the payment family.
 */
export function titleFamily(title: string): string | null {
  const normalized = bareTitle(title);
  if (AUTH_TITLES.has(normalized)) return 'authentication';
  if (PAYMENT_TITLES.has(normalized)) return 'payments';
  if (DESIGN_TITLES.has(normalized)) return 'design';
  return null;
}

export function itemFamily(item: Item): string | null {
  return titleFamily(item.title);
}

/**
 * Read the family from a conflict id or title. Conflict ids carry the polarity
 * family even when the visible title is the generic "Conflict".
 */
export function conflictFamily(item: Item): string | null {
  if (item.category !== 'conflict') return null;
  const id = item.id.toLowerCase();
  if (/polarity-authentication\b/u.test(id)) return 'authentication';
  if (/polarity-payments\b/u.test(id)) return 'payments';
  if (/polarity-(?:logo|branding)\b/u.test(id)) return 'design';

  const text = `${item.title} ${item.reason}`.toLowerCase();
  if (/\b(?:login|sign[-\s]?up|authentication|user accounts?)\b/u.test(text)) {
    return 'authentication';
  }
  if (
    /\b(?:payments?|upi|card payments?|checkout|stripe|razorpay|paypal)\b/u.test(
      text,
    )
  ) {
    return 'payments';
  }
  if (/\b(?:logo|branding)\b/u.test(text)) return 'design';
  return null;
}

function overlaps(a: Quote, b: Quote): boolean {
  return a.start < b.end && b.start < a.end;
}

function conflictQuotes(item: Item): Quote[] {
  return [
    ...(item.quote ? [item.quote] : []),
    ...(item.relatedQuotes ?? []),
    ...(item.relatedSourceQuotes ?? []).map((entry) => entry.quote),
  ];
}

/**
 * True when this confirmed item is directly contradicted by an unresolved
 * conflict. Scalar decisions keep their decision-wide rule; additive decisions
 * only hide the disputed subject.
 */
export function isItemConflicted(item: Item, items: Item[]): boolean {
  if (item.category === 'conflict') return false;

  return items.some((candidate) => {
    if (candidate.label !== 'unclear' || candidate.category !== 'conflict') {
      return false;
    }

    const family = conflictFamily(candidate);
    const ownFamily = itemFamily(item);

    // Items without a decision key are only hidden when they belong to the
    // disputed feature family, for example "Payments excluded".
    if (!item.decisionKey) {
      return ownFamily !== null && family === ownFamily;
    }

    if (candidate.decisionKey !== item.decisionKey) return false;
    if (!SUBJECT_SCOPED_DECISIONS.has(item.decisionKey)) return true;

    if (family && ownFamily) return family === ownFamily;

    // Offsets are relative to one source, so only compare quotes that come
    // from the same source. Cross-source subjects are matched by family above.
    if (
      item.sourceId &&
      candidate.sourceId &&
      item.sourceId !== candidate.sourceId
    ) {
      return false;
    }

    // A conflict without a known family still hides any item whose quote it
    // actually cites.
    if (!item.quote) return false;
    return conflictQuotes(candidate).some((quote) =>
      overlaps(quote, item.quote!),
    );
  });
}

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
