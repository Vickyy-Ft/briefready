import { analyze, compareItems } from './analyze';
import { generateBrief } from './brief';
import { buildChecklist } from './checklist';
import { settlesDecision } from './decisions';
import {
  findPolarityMentions,
  pageListCount,
  parseNumber,
  type PolarityMention,
} from './extract';
import { buildQuestions } from './questions';
import { resolveDecisions } from './resolve';
import { verifyQuote } from './verify';
import type {
  Analysis,
  BriefOptions,
  DecisionKey,
  Item,
  Quote,
  SourceInput,
  SourceKind,
  SourceQuote,
} from './types';

export const MAX_SOURCES = 5;
export const MAX_SOURCE_LENGTH = 6_000;
export const MAX_TOTAL_SOURCE_LENGTH = 18_000;

const SOURCE_KINDS: SourceKind[] = [
  'email',
  'call',
  'whatsapp',
  'document',
  'reply',
  'other',
];

function cleanText(value: string): string {
  return value.replace(/\r\n?/g, '\n');
}

/**
 * Keep source ids stable, drop blank documents and make duplicate labels
 * distinguishable without touching the writer's words.
 */
export function normalizeSources(sources: SourceInput[]): SourceInput[] {
  const seenIds = new Set<string>();
  const usedLabels = new Set<string>();
  const output: SourceInput[] = [];

  for (const [index, source] of sources.entries()) {
    const text = cleanText(source.text);
    if (text.trim().length === 0) continue;
    if (output.length >= MAX_SOURCES) break;

    const id = source.id?.trim() || `source-${index + 1}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const baseLabel = source.label.trim() || `Source ${index + 1}`;
    let label = baseLabel.slice(0, 80);
    let suffix = 2;
    while (usedLabels.has(label.toLowerCase())) {
      label = `${baseLabel.slice(0, 74)} (${suffix})`;
      suffix += 1;
    }
    usedLabels.add(label.toLowerCase());

    output.push({
      id,
      label,
      kind: SOURCE_KINDS.includes(source.kind) ? source.kind : 'other',
      text: text.slice(0, MAX_SOURCE_LENGTH),
    });
  }

  return output;
}

function annotateItem(item: Item, source: SourceInput): Item {
  return {
    ...item,
    id: `${source.id}:${item.id}`,
    sourceId: source.id,
    sourceLabel: source.label,
    relatedSourceQuotes:
      item.relatedQuotes && item.relatedQuotes.length > 0
        ? item.relatedQuotes.map((quote) => ({
            quote,
            sourceId: source.id,
            sourceLabel: source.label,
          }))
        : undefined,
  };
}

export interface SourceItems {
  source: SourceInput;
  items: Item[];
}

function sourceMap(sources: SourceInput[]): Map<string, SourceInput> {
  return new Map(sources.map((source) => [source.id, source]));
}

function verifyRelated(
  item: Item,
  sources: Map<string, SourceInput>,
): Item | null {
  const source = item.sourceId ? sources.get(item.sourceId) : undefined;
  if (!source) return item;

  const relatedSourceQuotes: SourceQuote[] = [];
  for (const entry of item.relatedSourceQuotes ?? []) {
    const relatedSource = sources.get(entry.sourceId);
    if (!relatedSource) continue;
    if (!verifyQuote(relatedSource.text, entry.quote)) continue;
    relatedSourceQuotes.push({
      ...entry,
      sourceLabel: relatedSource.label,
    });
  }

  const relatedQuotes = relatedSourceQuotes.map((entry) => entry.quote);
  return {
    ...item,
    relatedSourceQuotes:
      relatedSourceQuotes.length > 0 ? relatedSourceQuotes : undefined,
    relatedQuotes:
      item.relatedQuotes === undefined
        ? undefined
        : relatedSourceQuotes.length > 0
          ? relatedQuotes
          : [],
  };
}

function canonicalMoney(text: string): number | null {
  const match = text.match(
    /([\d][\d,]*(?:\.\d+)?)\s*(thousand|thousands|lakhs?|lacs?|crores?|cr|million|millions|mn|k|m)?\b/i,
  );
  if (!match) return null;
  const raw = Number((match[1] ?? '').replace(/,/g, ''));
  if (!Number.isFinite(raw)) return null;
  const scale = (match[2] ?? '').toLowerCase();
  const multiplier =
    scale.startsWith('lakh') || scale.startsWith('lac')
      ? 100_000
      : scale.startsWith('crore') || scale === 'cr'
        ? 10_000_000
        : scale.startsWith('million') || scale === 'mn'
          ? 1_000_000
          : scale.startsWith('thousand') || scale === 'k'
            ? 1_000
            : scale === 'm'
              ? 1_000_000
              : 1;
  return raw * multiplier;
}

const MONTHS: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sep: 8,
  sept: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

function canonicalDate(text: string): string | null {
  const monthMatch = text.match(
    /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept?|october|oct|november|nov|december|dec)\b/i,
  );
  if (!monthMatch) return null;
  const month = MONTHS[(monthMatch[1] ?? '').toLowerCase()];
  if (month === undefined) return null;

  const after = text.slice((monthMatch.index ?? 0) + monthMatch[1].length);
  const before = text.slice(0, monthMatch.index ?? 0);
  const dayMatch =
    before.match(/(\d{1,2})(?:st|nd|rd|th)?\s*$/) ??
    after.match(/^\s*(\d{1,2})(?:st|nd|rd|th)?\b/);
  const yearMatch = text.match(/\b(20\d{2})\b/);
  return `${month}|${dayMatch?.[1] ?? ''}|${yearMatch?.[1] ?? ''}`;
}

function numericValue(item: Item): number | null {
  if (!item.quote) return null;
  if (item.title === 'Page list') return pageListCount(item.quote.text);
  if (item.category === 'budget') return canonicalMoney(item.quote.text);
  return parseNumber(item.quote.text);
}

interface ConflictPair {
  key: DecisionKey;
  label: string;
  reason: string;
  question: string;
}

function pairFor(
  key: DecisionKey,
  left: Item,
  right: Item,
): ConflictPair | null {
  const leftSource = left.sourceLabel ?? 'Source A';
  const rightSource = right.sourceLabel ?? 'Source B';
  const label =
    key === 'budget'
      ? 'Budget'
      : key === 'deadline'
        ? 'Deadline'
        : key === 'pages_screens'
          ? 'Pages and screens'
          : key === 'platform_tech'
            ? 'Platform'
            : 'Revisions';

  if (key === 'platform_tech') {
    if (left.title.toLowerCase() === right.title.toLowerCase()) return null;
    return {
      key,
      label,
      reason: `${leftSource} names ${left.title}, while ${rightSource} names ${right.title}. Those are different platforms.`,
      question: `Which platform is correct: ${left.title} (${leftSource}) or ${right.title} (${rightSource})?`,
    };
  }

  if (key === 'deadline') {
    const leftDate = left.quote ? canonicalDate(left.quote.text) : null;
    const rightDate = right.quote ? canonicalDate(right.quote.text) : null;
    if (!leftDate || !rightDate || leftDate === rightDate) return null;
    return {
      key,
      label,
      reason: `${leftSource} gives one deadline, while ${rightSource} gives a different one.`,
      question: `Which deadline is correct: "${left.quote?.text ?? ''}" (${leftSource}) or "${right.quote?.text ?? ''}" (${rightSource})?`,
    };
  }

  const leftValue = numericValue(left);
  const rightValue = numericValue(right);
  if (
    leftValue === null ||
    rightValue === null ||
    leftValue <= 0 ||
    rightValue <= 0 ||
    leftValue === rightValue
  ) {
    return null;
  }

  if (key === 'pages_screens' && leftValue === rightValue) return null;

  return {
    key,
    label,
    reason: `${leftSource} says "${left.quote?.text ?? ''}", while ${rightSource} says "${right.quote?.text ?? ''}". Those values do not match.`,
    question: `Which is correct: "${left.quote?.text ?? ''}" (${leftSource}) or "${right.quote?.text ?? ''}" (${rightSource})?`,
  };
}

function conflictItem(
  pair: ConflictPair,
  primary: Item,
  others: Item[],
  index: number,
): Item | null {
  const quote = primary.quote;
  if (!quote || !primary.sourceId || !primary.sourceLabel) return null;
  const related = others.filter(
    (item) => item.quote && item.sourceId && item.sourceLabel,
  );

  return {
    id: `cross-conflict-${pair.key}-${primary.sourceId}-${quote.start}-${index}`,
    label: 'unclear',
    category: 'conflict',
    decisionKey: pair.key,
    title: `${pair.label} conflict`,
    quote,
    sourceId: primary.sourceId,
    sourceLabel: primary.sourceLabel,
    relatedQuotes: related
      .map((item) => item.quote)
      .filter((value): value is Quote => value !== null),
    relatedSourceQuotes: related.map((item) => ({
      quote: item.quote as Quote,
      sourceId: item.sourceId as string,
      sourceLabel: item.sourceLabel as string,
    })),
    reason: pair.reason,
    source: 'rules',
    origin: 'request',
    priority: 'high',
    suggestedQuestion: pair.question,
  };
}

const FEATURE_SUBJECTS = new Set([
  'login',
  'sign-up',
  'authentication',
  'user accounts',
  'payments',
  'upi',
  'card payments',
]);

function subjectFamily(subject: string): string {
  const lower = subject.toLowerCase();
  if (lower === 'login' || lower === 'sign-up' || lower === 'authentication' || lower === 'user accounts') {
    return 'authentication';
  }
  if (lower === 'payments' || lower === 'upi' || lower === 'card payments') {
    return 'payments';
  }
  return lower;
}

function subjectLabel(family: string): string {
  if (family === 'authentication') return 'login or user accounts';
  if (family === 'payments') return 'online payments';
  return family;
}

function decisionForSubject(family: string): DecisionKey | undefined {
  if (family === 'authentication' || family === 'payments') return 'features';
  if (family === 'logo' || family === 'branding') return 'design_branding';
  if (
    family === 'wordpress' ||
    family === 'shopify' ||
    family === 'wix' ||
    family === 'webflow' ||
    family === 'react' ||
    family === 'react native' ||
    family === 'next.js' ||
    family === 'woocommerce' ||
    family === 'squarespace'
  ) {
    return 'platform_tech';
  }
  if (FEATURE_SUBJECTS.has(family)) return 'features';
  return undefined;
}

interface PolarityBySource {
  source: SourceInput;
  mentions: PolarityMention[];
}

function crossPolarityConflicts(
  sources: SourceInput[],
  startIndex: number,
): Item[] {
  const bySource: PolarityBySource[] = sources.map((source) => ({
    source,
    mentions: findPolarityMentions(source.text),
  }));
  const conflicts: Item[] = [];
  const emitted = new Set<string>();

  for (let left = 0; left < bySource.length; left += 1) {
    for (let right = left + 1; right < bySource.length; right += 1) {
      const a = bySource[left];
      const b = bySource[right];
      if (!a || !b) continue;

      const families = new Map<
        string,
        { a: PolarityMention[]; b: PolarityMention[] }
      >();
      for (const mention of a.mentions) {
        const family = subjectFamily(mention.subject);
        const entry = families.get(family) ?? { a: [], b: [] };
        entry.a.push(mention);
        families.set(family, entry);
      }
      for (const mention of b.mentions) {
        const family = subjectFamily(mention.subject);
        const entry = families.get(family) ?? { a: [], b: [] };
        entry.b.push(mention);
        families.set(family, entry);
      }

      for (const [family, pair] of families) {
        const aPositive = pair.a.find((mention) => mention.polarity === 'positive');
        const aNegative = pair.a.find((mention) => mention.polarity === 'negative');
        const bPositive = pair.b.find((mention) => mention.polarity === 'positive');
        const bNegative = pair.b.find((mention) => mention.polarity === 'negative');

        const positive = aPositive && bNegative ? aPositive : bPositive && aNegative ? bPositive : null;
        const negative = aPositive && bNegative ? bNegative : bPositive && aNegative ? aNegative : null;
        if (!positive || !negative) continue;

        const key = `${family}|${a.source.id}|${b.source.id}`;
        if (emitted.has(key)) continue;
        emitted.add(key);

        const primarySource = aPositive ? a.source : b.source;
        const relatedSource = aPositive ? b.source : a.source;
        const label = subjectLabel(family);
        const reason = `${a.source.label} asks for ${label}, while ${b.source.label} rules it out. Both cannot be true.`;
        conflicts.push({
          id: `cross-polarity-${family.replace(/[^a-z0-9]+/gi, '-')}-${startIndex + conflicts.length}`,
          label: 'unclear',
          category: 'conflict',
          decisionKey: decisionForSubject(family),
          title: `${label.charAt(0).toUpperCase()}${label.slice(1)} conflict`,
          quote: negative.quote,
          sourceId: relatedSource.id,
          sourceLabel: relatedSource.label,
          relatedQuotes: [positive.quote],
          relatedSourceQuotes: [
            {
              quote: positive.quote,
              sourceId: primarySource.id,
              sourceLabel: primarySource.label,
            },
          ],
          reason,
          source: 'rules',
          origin: 'request',
          priority: 'high',
          suggestedQuestion: `Which is correct for ${label}: include it (${primarySource.label}) or leave it out (${relatedSource.label})?`,
        });
      }
    }
  }

  return conflicts;
}

/**
 * Cross-source values are compared only where the engine can read a concrete
 * value. Anything less certain stays a question rather than a guessed conflict.
 */
export function detectCrossSourceConflicts(
  sourceItems: SourceItems[],
): Item[] {
  const conflicts: Item[] = [];
  const decisions: DecisionKey[] = [
    'budget',
    'deadline',
    'pages_screens',
    'platform_tech',
    'revisions',
  ];

  for (const key of decisions) {
    const candidates = sourceItems
      .flatMap((entry) => entry.items)
      .filter(
        (item) =>
          item.label === 'confirmed' &&
          item.decisionKey === key &&
          item.quote !== null,
      );

    if (candidates.length < 2) continue;

    const bySource = new Map<string, Item[]>();
    for (const item of candidates) {
      if (!item.sourceId) continue;
      const list = bySource.get(item.sourceId) ?? [];
      list.push(item);
      bySource.set(item.sourceId, list);
    }
    if (bySource.size < 2) continue;

    const values = [...bySource.entries()].map(([sourceId, items]) => {
      const source = sourceItems.find((entry) => entry.source.id === sourceId)?.source;
      return { sourceId, source, item: items[0] as Item };
    });

    for (let left = 0; left < values.length; left += 1) {
      for (let right = left + 1; right < values.length; right += 1) {
        const a = values[left];
        const b = values[right];
        if (!a?.source || !b?.source) continue;

        const pair = pairFor(key, a.item, b.item);
        if (!pair) continue;
        const item = conflictItem(pair, b.item, [a.item], conflicts.length);
        if (item) conflicts.push(item);
      }
    }
  }

  const polarity = crossPolarityConflicts(
    sourceItems.map((entry) => entry.source),
    conflicts.length,
  );

  return [...conflicts, ...polarity];
}

function applyReplySupersession(
  items: Item[],
  sources: SourceInput[],
): Item[] {
  const replySource = [...sources]
    .reverse()
    .find((source) => source.kind === 'reply' && source.text.trim().length > 0);
  if (!replySource) return items;

  const resolved = new Set<DecisionKey>();
  for (const item of items) {
    if (
      item.sourceId === replySource.id &&
      item.label === 'confirmed' &&
      item.decisionKey &&
      settlesDecision(item, item.decisionKey)
    ) {
      resolved.add(item.decisionKey);
    }
  }
  if (resolved.size === 0) return items;

  return items
    .filter((item) => {
      if (!item.decisionKey || !resolved.has(item.decisionKey)) return true;
      if (item.category === 'conflict') {
        // A cross-source contradiction is settled by the reply. A
        // contradiction inside the reply itself remains visible.
        if (item.id.startsWith('cross-')) return false;
        return item.sourceId === replySource.id;
      }
      if (item.sourceId === replySource.id) return true;
      if (item.label === 'confirmed') return false;
      if (item.label === 'unclear') return false;
      return true;
    })
    .map((item) =>
      item.sourceId === replySource.id && item.label === 'confirmed'
        ? { ...item, resolvedByReply: true }
        : item,
    );
}

/**
 * Build one analysis from several labelled sources. Every quote is verified
 * against its own source, and contradictions keep both sides instead of
 * choosing a winner.
 */
export function analyzeSources(
  rawSources: SourceInput[],
  options: BriefOptions = {},
): Analysis {
  const sources = normalizeSources(rawSources);

  if (sources.length === 0) {
    const empty: Analysis = {
      input: '',
      items: [],
      questions: [],
      brief: generateBrief([], options),
      checklist: buildChecklist([]),
      stats: { confirmed: 0, unclear: 0, missing: 0 },
      sources: [],
    };
    return empty;
  }

  if (sources.length === 1) {
    const source = sources[0] as SourceInput;
    const single = analyze(source.text, options);
    return { ...single, sources: [source] };
  }

  const perSource: SourceItems[] = sources.map((source) => {
    const result = analyze(source.text);
    return {
      source,
      items: result.items
        .filter((item) => item.label !== 'missing')
        .map((item) => annotateItem(item, source)),
    };
  });

  const crossConflicts = detectCrossSourceConflicts(perSource);
  const combined = applyReplySupersession(
    [...perSource.flatMap((entry) => entry.items), ...crossConflicts],
    sources,
  );

  const sourceById = sourceMap(sources);
  const verified = combined
    .filter((item) => {
      if (item.label === 'missing') return true;
      if (!item.sourceId) return false;
      const source = sourceById.get(item.sourceId);
      if (!source || !item.quote) return false;
      return verifyQuote(source.text, item.quote);
    })
    .map((item) => verifyRelated(item, sourceById))
    .filter((item): item is Item => item !== null);

  const resolved = resolveDecisions(verified);
  const sorted = [...resolved].sort(compareItems);
  const questions = buildQuestions(sorted);
  const brief = generateBrief(sorted, {
    ...options,
    multiSource: true,
  });
  const checklist = buildChecklist(sorted);
  const stats = sorted.reduce(
    (counts, item) => {
      counts[item.label] += 1;
      return counts;
    },
    { confirmed: 0, unclear: 0, missing: 0 },
  );

  return {
    input: sources[0]?.text ?? '',
    sources,
    items: sorted,
    questions,
    brief,
    checklist,
    stats,
  };
}

export function sourceLabelMap(sources: SourceInput[]): Map<string, string> {
  return new Map(sources.map((source) => [source.id, source.label]));
}

export function sourceKindLabel(kind: SourceKind): string {
  const labels: Record<SourceKind, string> = {
    email: 'Email',
    call: 'Call notes',
    whatsapp: 'WhatsApp',
    document: 'Document',
    reply: 'Client reply',
    other: 'Other',
  };
  return labels[kind];
}
