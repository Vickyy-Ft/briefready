import { DECISION_BY_KEY } from '../engine/decisions';
import type { Category, DecisionKey, Item } from '../engine/types';
import { aiResponseSchema, type AiItem } from './schema';

export interface AiClientOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  endpoint?: string;
}

const CATEGORY_MAP: Record<string, Category> = {
  deliverable: 'deliverable',
  deliverables: 'deliverable',
  feature: 'feature',
  features: 'feature',
  constraint: 'constraint',
  constraints: 'constraint',
  date: 'date',
  deadline: 'date',
  timeline: 'date',
  responsibility: 'responsibility',
  responsibilities: 'responsibility',
  budget: 'budget',
  platform: 'platform',
  technology: 'platform',
  tech: 'platform',
  quantity: 'quantity',
  decision: 'decision',
  conflict: 'conflict',
  design: 'constraint',
  branding: 'constraint',
  hosting: 'constraint',
  content: 'responsibility',
};

const CATEGORY_DECISION: Partial<Record<Category, DecisionKey>> = {
  feature: 'features',
  date: 'deadline',
  budget: 'budget',
  platform: 'platform_tech',
};

function decisionKeyFor(
  category: Category,
  quote: string,
  rawCategory: string,
): DecisionKey | undefined {
  const raw = rawCategory.trim().toLowerCase();
  if (raw === 'design' || raw === 'branding') return 'design_branding';
  if (raw === 'hosting' || raw === 'maintenance') return 'hosting_maintenance';
  if (raw === 'content') return 'content_provider';
  if (
    category === 'responsibility' &&
    /content|text|copy|photos?|images?|videos?/i.test(quote)
  ) {
    return 'content_provider';
  }
  if (category === 'constraint' && /design|logo|brand|figma/i.test(quote)) {
    return 'design_branding';
  }
  if (
    category === 'constraint' &&
    /hosting|domain|maintenance|support/i.test(quote)
  ) {
    return 'hosting_maintenance';
  }
  if (category === 'quantity') {
    if (/page|screen|section/i.test(quote)) return 'pages_screens';
    if (/revision|round/i.test(quote)) return 'revisions';
  }
  return CATEGORY_DECISION[category];
}

const CATEGORY_TITLE: Record<Category, string> = {
  deliverable: 'Deliverable',
  feature: 'Feature',
  constraint: 'Constraint',
  date: 'Deadline',
  responsibility: 'Responsibility',
  budget: 'Budget',
  platform: 'Platform',
  quantity: 'Quantity',
  decision: 'Decision',
  conflict: 'Conflict',
};

function toCategory(value: string): Category {
  return CATEGORY_MAP[value.trim().toLowerCase()] ?? 'constraint';
}

function toItem(input: string, ai: AiItem, index: number): Item | null {
  const start = input.indexOf(ai.quote);
  if (start === -1) return null;

  const end = start + ai.quote.length;
  if (input.slice(start, end) !== ai.quote) return null;

  const category = toCategory(ai.category);
  const decisionKey = decisionKeyFor(category, ai.quote, ai.category);
  const decision = decisionKey ? DECISION_BY_KEY[decisionKey] : undefined;

  return {
    id: `ai-${index}-${start}-${end}`,
    label: ai.label,
    category,
    ...(decisionKey ? { decisionKey } : {}),
    title: CATEGORY_TITLE[category],
    quote: { text: ai.quote, start, end },
    reason: ai.reason,
    source: 'ai',
    origin: 'request',
    priority: decision?.priority ?? 'medium',
    ...(ai.label === 'unclear'
      ? {
          suggestedQuestion:
            decision?.question ?? 'Could you confirm this detail?',
        }
      : {}),
  };
}

/**
 * Ask the optional same-origin function for suggestions. The caller must keep
 * the rules result if this throws. Every returned quote is located with an
 * exact indexOf; anything that cannot be located is dropped.
 */
export async function fetchAiItems(
  request: string,
  options: AiClientOptions = {},
): Promise<Item[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const endpoint = options.endpoint ?? '/api/analyze';
  const timeoutMs = options.timeoutMs ?? 20_000;
  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(new Error('AI request timed out'));
    }, timeoutMs);
  });

  try {
    const requestWork = (async () => {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`AI request failed with status ${response.status}`);
      }

      const payload: unknown = await response.json();
      return aiResponseSchema.parse(payload);
    })();

    const parsed = await Promise.race([requestWork, timeout]);

    return parsed.items
      .map((item, index) => toItem(request, item, index))
      .filter((item): item is Item => item !== null);
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}
