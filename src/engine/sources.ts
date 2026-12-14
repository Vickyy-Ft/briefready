import { analyze, compareItems } from './analyze';
import { generateBrief } from './brief';
import { buildChecklist } from './checklist';
import { conflictFamily, itemFamily, titleFamily } from './conflictState';
import { settlesDecision } from './decisions';
import {
  findPolarityMentions,
  pageListCount,
  parseNumberRange,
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

interface MoneyRange {
  min: number;
  max: number;
  currency: string | null;
}

interface ComparableValue {
  min: number;
  max: number;
  currency?: string | null;
}

function scaleMultiplier(scale: string): number {
  if (scale.startsWith('lakh') || scale.startsWith('lac')) return 100_000;
  if (scale.startsWith('crore') || scale === 'cr') return 10_000_000;
  if (scale.startsWith('million') || scale === 'mn') return 1_000_000;
  if (scale.startsWith('thousand') || scale === 'k') return 1_000;
  if (scale === 'm') return 1_000_000;
  return 1;
}

function currencyOf(text: string): string | null {
  const match = text.match(
    /₹|Rs\.?|INR|USD|EUR|GBP|\$|€|£|rupees?|dollars?|euros?|pounds?/i,
  );
  if (!match) return null;
  const token = match[0].toLowerCase();
  if (token === '₹' || token.startsWith('rs') || token === 'inr') return 'INR';
  if (token === '$' || token === 'usd' || token.startsWith('dollar')) {
    return 'USD';
  }
  if (token === '€' || token === 'eur' || token.startsWith('euro'))
    return 'EUR';
  if (token === '£' || token === 'gbp' || token.startsWith('pound'))
    return 'GBP';
  return token.toUpperCase();
}

function canonicalMoney(text: string): MoneyRange | null {
  const matches = [
    ...text.matchAll(
      /(\d[\d,]*(?:\.\d+)?)\s*(thousand|thousands|lakhs?|lacs?|crores?|cr|million|millions|mn|k|m)?\b/gi,
    ),
  ];
  if (matches.length === 0) return null;

  const amounts = matches
    .map((match) => ({
      raw: Number((match[1] ?? '').replace(/,/g, '')),
      scale: (match[2] ?? '').toLowerCase(),
    }))
    .filter((entry) => Number.isFinite(entry.raw));
  if (amounts.length === 0) return null;

  // Shorthand such as "80-100k" applies the one stated scale to both sides.
  // A large bare amount in "₹500 to ₹2k" keeps its own value instead of
  // inheriting the k suffix and becoming 500,000.
  const scaled = amounts.filter((entry) => entry.scale.length > 0);
  const sharedScale = scaled.length === 1 ? (scaled[0]?.scale ?? '') : '';
  const sharedScaleBase = scaleMultiplier(sharedScale);

  const values = amounts.map((entry) => {
    const inherits =
      sharedScale &&
      entry.raw > 0 &&
      entry.raw < Math.max(100, sharedScaleBase / 10);
    const scale = entry.scale || (inherits ? sharedScale : '');
    return entry.raw * scaleMultiplier(scale);
  });

  return {
    min: Math.min(...values),
    max: Math.max(...values),
    currency: currencyOf(text),
  };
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

interface DateValue {
  month: number | null;
  day: number | null;
  year: number | null;
  /** A weekday or festival name when no calendar date can be resolved. */
  label?: string;
  /** The other reading of an ambiguous numeric date such as 04/05. */
  alternate?: DateValue;
}

const WEEKDAYS = /\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/iu;
const FESTIVALS =
  /\b(?:Diwali|Holi|Eid|Christmas|New\s+Year(?:'s|’s)?(?:\s+Day|\s+Eve)?|Dussehra|Navratri|Onam|Pongal|Baisakhi|Raksha\s+Bandhan)\b/iu;

function normalizeYear(value: string | undefined): number | null {
  if (!value) return null;
  const year = Number(value);
  if (!Number.isFinite(year)) return null;
  return value.length === 2 ? 2_000 + year : year;
}

/**
 * Read day/month order from the numbers themselves. 03/15 can only be
 * month/day; 15/03 can only be day/month; 04/05 is ambiguous and keeps both
 * readings so an equivalent written date does not raise a false conflict.
 */
function numericDate(
  first: number,
  second: number,
  year: number | null,
): DateValue {
  if (first > 12) {
    return { day: first, month: second - 1, year };
  }
  if (second > 12) {
    return { day: second, month: first - 1, year };
  }
  return {
    day: first,
    month: second - 1,
    year,
    alternate: { day: second, month: first - 1, year },
  };
}

function canonicalDate(text: string): DateValue | null {
  const iso = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    return {
      year: Number(iso[1]),
      month: Number(iso[2]) - 1,
      day: Number(iso[3]),
    };
  }

  const numeric = text.match(/\b(\d{1,2})([/.])(\d{1,2})(?:[/.](\d{2,4}))?\b/);
  if (numeric) {
    const first = Number(numeric[1]);
    const second = Number(numeric[3]);
    const year = normalizeYear(numeric[4]);
    return numericDate(first, second, year);
  }

  const dashedYear = text.match(/\b(\d{1,2})-(\d{1,2})-(\d{2,4})\b/);
  if (dashedYear) {
    return numericDate(
      Number(dashedYear[1]),
      Number(dashedYear[2]),
      normalizeYear(dashedYear[3]),
    );
  }

  const weekday = text.match(WEEKDAYS);
  if (weekday) {
    return {
      month: null,
      day: null,
      year: null,
      label: weekday[0].toLowerCase(),
    };
  }

  const festival = text.match(FESTIVALS);
  if (festival) {
    return {
      month: null,
      day: null,
      year: null,
      label: festival[0].toLowerCase().replace(/\s+/gu, ' '),
    };
  }

  const dashedDayMonth = text.match(
    /\b(?:1[3-9]|2\d|3[01])-(?:0?[1-9]|1[0-2])\b/,
  );
  if (dashedDayMonth) {
    const [day, month] = dashedDayMonth[0].split('-').map(Number);
    return { day: day ?? null, month: (month ?? 1) - 1, year: null };
  }

  const dashedMonthDay = text.match(
    /\b(?:0?[1-9]|1[0-2])-(?:1[3-9]|2\d|3[01])\b/,
  );
  if (dashedMonthDay) {
    const [month, day] = dashedMonthDay[0].split('-').map(Number);
    return { day: day ?? null, month: (month ?? 1) - 1, year: null };
  }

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
  return {
    month,
    day: dayMatch ? Number(dayMatch[1]) : null,
    year: normalizeYear(yearMatch?.[1]),
  };
}

function sameDate(left: DateValue, right: DateValue): boolean {
  if (left.label || right.label) {
    return left.label !== undefined && left.label === right.label;
  }
  if (left.month !== right.month) return false;
  if (left.day !== null && right.day !== null && left.day !== right.day) {
    return false;
  }
  if (left.year !== null && right.year !== null && left.year !== right.year) {
    return false;
  }
  return true;
}

function datesConflict(left: DateValue, right: DateValue): boolean {
  const leftReadings = [left, ...(left.alternate ? [left.alternate] : [])];
  const rightReadings = [right, ...(right.alternate ? [right.alternate] : [])];
  return !leftReadings.some((a) => rightReadings.some((b) => sameDate(a, b)));
}

function numericValue(item: Item): ComparableValue | null {
  if (!item.quote) return null;
  const text = item.quote.text;

  if (item.title === 'Page list') {
    const count = pageListCount(text);
    return count > 0 ? { min: count, max: count } : null;
  }
  if (/\b(?:single|one)[-\s]page\b/i.test(text)) {
    return { min: 1, max: 1 };
  }
  if (item.category === 'budget') {
    return canonicalMoney(text);
  }

  return parseNumberRange(text);
}

function valuesConflict(
  left: ComparableValue,
  right: ComparableValue,
): boolean {
  if (left.max <= 0 || right.max <= 0) return false;
  if (left.min > right.max || right.min > left.max) return true;
  if (left.currency && right.currency && left.currency !== right.currency) {
    return true;
  }
  return false;
}

interface ConflictPair {
  key: DecisionKey;
  label: string;
  reason: string;
  question: string;
}

function platformFamily(title: string): string {
  const name = title.toLowerCase();
  if (
    /^(?:wordpress|shopify|wix|webflow|squarespace|woocommerce|magento)$/u.test(
      name,
    )
  ) {
    return 'cms';
  }
  if (
    /^(?:react|react native|next\.js|vue|angular|flutter|typescript|javascript)$/u.test(
      name,
    )
  ) {
    return 'frontend';
  }
  if (/^(?:node\.js|node|python|php|laravel|django)$/u.test(name)) {
    return 'backend';
  }
  if (/^(?:aws|vercel|firebase|supabase)$/u.test(name)) return 'hosting';
  return 'other';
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
    // React and Vercel, or WordPress and PHP, often form one stack. Only
    // alternatives in the same layer contradict each other.
    if (platformFamily(left.title) !== platformFamily(right.title)) return null;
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
    if (!leftDate || !rightDate || !datesConflict(leftDate, rightDate)) {
      return null;
    }
    return {
      key,
      label,
      reason: `${leftSource} gives one deadline, while ${rightSource} gives a different one.`,
      question: `Which deadline is correct: "${left.quote?.text ?? ''}" (${leftSource}) or "${right.quote?.text ?? ''}" (${rightSource})?`,
    };
  }

  const leftValue = numericValue(left);
  const rightValue = numericValue(right);
  if (!leftValue || !rightValue || !valuesConflict(leftValue, rightValue)) {
    return null;
  }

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
  if (
    lower === 'login' ||
    lower === 'sign-up' ||
    lower === 'authentication' ||
    lower === 'user accounts'
  ) {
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
        const aPositive = pair.a.find(
          (mention) => mention.polarity === 'positive',
        );
        const aNegative = pair.a.find(
          (mention) => mention.polarity === 'negative',
        );
        const bPositive = pair.b.find(
          (mention) => mention.polarity === 'positive',
        );
        const bNegative = pair.b.find(
          (mention) => mention.polarity === 'negative',
        );

        const positive =
          aPositive && bNegative
            ? aPositive
            : bPositive && aNegative
              ? bPositive
              : null;
        const negative =
          aPositive && bNegative
            ? bNegative
            : bPositive && aNegative
              ? aNegative
              : null;
        if (!positive || !negative) continue;

        const key = `${family}|${a.source.id}|${b.source.id}`;
        if (emitted.has(key)) continue;
        emitted.add(key);

        const primarySource = aPositive ? a.source : b.source;
        const relatedSource = aPositive ? b.source : a.source;
        const label = subjectLabel(family);
        const reason = `${primarySource.label} asks for ${label}, while ${relatedSource.label} rules it out. Both cannot be true.`;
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
export function detectCrossSourceConflicts(sourceItems: SourceItems[]): Item[] {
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

    const values = [...bySource.entries()]
      .map(([sourceId, items]) => {
        const source = sourceItems.find(
          (entry) => entry.source.id === sourceId,
        )?.source;
        return { sourceId, source, items };
      })
      .filter(
        (
          entry,
        ): entry is { sourceId: string; source: SourceInput; items: Item[] } =>
          entry.source !== undefined,
      );

    for (let left = 0; left < values.length; left += 1) {
      for (let right = left + 1; right < values.length; right += 1) {
        const a = values[left];
        const b = values[right];
        if (!a || !b) continue;

        // Compare every stated value, not just the first item per source.
        // A source can carry a page count and a page list, or several
        // conflicting budget lines.
        let found: { left: Item; right: Item; pair: ConflictPair } | null =
          null;
        for (const leftItem of a.items) {
          for (const rightItem of b.items) {
            const pair = pairFor(key, leftItem, rightItem);
            if (!pair) continue;
            found = { left: leftItem, right: rightItem, pair };
            break;
          }
          if (found) break;
        }
        if (!found) continue;

        const item = conflictItem(
          found.pair,
          found.right,
          [found.left],
          conflicts.length,
        );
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

/**
 * Decisions where the latest reply replaces an older value. Additive decisions
 * such as Features are deliberately excluded: answering "include login" must
 * not erase a separate question about payments.
 */
const REPLY_SUPERSEDING_DECISIONS = new Set<DecisionKey>([
  'budget',
  'deadline',
  'pages_screens',
  'platform_tech',
  'revisions',
]);

function subjectKey(item: Item): string {
  return `${item.category}|${item.title.toLowerCase()}`;
}

function applyReplySupersession(items: Item[], sources: SourceInput[]): Item[] {
  const replySource = [...sources]
    .reverse()
    .find((source) => source.kind === 'reply' && source.text.trim().length > 0);
  if (!replySource) return items;

  const resolved = new Set<DecisionKey>();
  const answeredSubjects = new Set<string>();
  const answeredFamilies = new Set<string>();

  // Negated answers such as "No online payments" are exclusions without a
  // decisionKey, so read the reply text itself to learn which subject it covers.
  for (const mention of findPolarityMentions(replySource.text)) {
    const family = titleFamily(mention.subject);
    if (family) answeredFamilies.add(family);
  }

  for (const item of items) {
    if (item.sourceId !== replySource.id || item.label !== 'confirmed') {
      continue;
    }

    if (item.decisionKey && settlesDecision(item, item.decisionKey)) {
      if (REPLY_SUPERSEDING_DECISIONS.has(item.decisionKey)) {
        resolved.add(item.decisionKey);
      } else {
        answeredSubjects.add(subjectKey(item));
      }
    }

    const family = itemFamily(item);
    if (family) answeredFamilies.add(family);
  }

  return items
    .filter((item) => {
      const settledConflict =
        item.category === 'conflict' &&
        item.id.startsWith('cross-') &&
        item.decisionKey !== undefined &&
        resolved.has(item.decisionKey);

      // A reply settles an older cross-source contradiction even when the
      // conflict record is attributed to the reply's own quote. A
      // contradiction inside the reply itself (no cross- prefix) stays.
      if (settledConflict) return false;

      // A conflict about a feature family is answered when the reply names that
      // family, either positively or by ruling it out. A cross-source conflict
      // can be attributed to the reply's own quote; a contradiction inside the
      // reply itself still stays.
      if (item.category === 'conflict' && item.label === 'unclear') {
        const family = conflictFamily(item);
        if (
          family &&
          answeredFamilies.has(family) &&
          (item.sourceId !== replySource.id || item.id.startsWith('cross-'))
        ) {
          return false;
        }
      }

      if (item.sourceId === replySource.id) return true;

      // Remove the one unresolved subject the reply answered. Other open
      // questions, even under the same decision, stay visible.
      if (item.label === 'unclear' && answeredSubjects.has(subjectKey(item))) {
        return false;
      }

      if (
        (item.label === 'confirmed' || item.label === 'unclear') &&
        itemFamily(item) !== null &&
        answeredFamilies.has(itemFamily(item) as string)
      ) {
        return false;
      }

      if (!item.decisionKey || !resolved.has(item.decisionKey)) return true;
      if (item.label === 'confirmed' || item.label === 'unclear') return false;
      return true;
    })
    .map((item) =>
      item.sourceId === replySource.id &&
      item.label === 'confirmed' &&
      item.decisionKey &&
      settlesDecision(item, item.decisionKey)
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
