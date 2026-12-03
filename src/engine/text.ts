import type { Quote } from './types';

export interface TextMatch {
  start: number;
  end: number;
  text: string;
}

const MAX_QUOTE_LENGTH = 120;
const SENTENCE_END = /[.!?\n]/;
const CLAUSE_END = /[,;:]/;
const WHITESPACE = /\s/;

/** Run a regex over the input without mutating the input or the caller's regex. */
export function findAll(input: string, pattern: RegExp): TextMatch[] {
  const flags = Array.from(new Set(`${pattern.flags}g`.split(''))).join('');
  const regex = new RegExp(pattern.source, flags);
  const matches: TextMatch[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match[0].length === 0) {
      regex.lastIndex += 1;
      continue;
    }
    matches.push({
      start: match.index,
      end: match.index + match[0].length,
      text: match[0],
    });
  }

  return matches;
}

export function rangesOverlap(
  a: { start: number; end: number },
  b: { start: number; end: number },
): boolean {
  return a.start < b.end && b.start < a.end;
}

export function trimRange(
  input: string,
  start: number,
  end: number,
): { start: number; end: number } {
  let nextStart = start;
  let nextEnd = end;

  while (nextStart < nextEnd && WHITESPACE.test(input[nextStart] ?? '')) {
    nextStart += 1;
  }
  while (nextEnd > nextStart && WHITESPACE.test(input[nextEnd - 1] ?? '')) {
    nextEnd -= 1;
  }

  return { start: nextStart, end: nextEnd };
}

function sentenceBounds(
  input: string,
  start: number,
  end: number,
): { start: number; end: number } {
  let sentenceStart = start;
  let sentenceEnd = end;

  while (sentenceStart > 0) {
    const previous = input[sentenceStart - 1] ?? '';
    if (SENTENCE_END.test(previous)) break;
    sentenceStart -= 1;
  }
  while (sentenceEnd < input.length) {
    const current = input[sentenceEnd] ?? '';
    if (SENTENCE_END.test(current)) break;
    sentenceEnd += 1;
  }

  return trimRange(input, sentenceStart, sentenceEnd);
}

function clauseBounds(
  input: string,
  sentenceStart: number,
  sentenceEnd: number,
  start: number,
  end: number,
): { start: number; end: number } {
  let clauseStart = start;
  let clauseEnd = end;

  while (clauseStart > sentenceStart) {
    const previous = input[clauseStart - 1] ?? '';
    if (CLAUSE_END.test(previous)) break;
    clauseStart -= 1;
  }
  while (clauseEnd < sentenceEnd) {
    const current = input[clauseEnd] ?? '';
    if (CLAUSE_END.test(current)) break;
    clauseEnd += 1;
  }

  return trimRange(input, clauseStart, clauseEnd);
}

function shrinkToLength(
  input: string,
  sentenceStart: number,
  sentenceEnd: number,
  matchStart: number,
  matchEnd: number,
  maxLength: number,
): { start: number; end: number } {
  const matchLength = Math.max(1, matchEnd - matchStart);
  let start = Math.max(
    sentenceStart,
    matchStart - Math.floor((maxLength - matchLength) / 2),
  );
  let end = Math.min(sentenceEnd, start + maxLength);

  if (end < matchEnd) {
    end = Math.min(sentenceEnd, matchEnd);
    start = Math.max(sentenceStart, end - maxLength);
  }

  // Never cut through a word at either edge, and never cut the match itself.
  while (start < matchStart && !WHITESPACE.test(input[start - 1] ?? '')) {
    start += 1;
  }
  while (end > matchEnd && !WHITESPACE.test(input[end] ?? '')) {
    end -= 1;
  }

  return trimRange(input, start, end);
}

/**
 * Build a quote from a match. The default is the matched phrase itself, which
 * is usually the smallest truthful quote. Use mode "clause" for fragments that
 * only make sense with their surrounding clause (roles, acceptance language).
 * Long quotes fall back to a clause, then a 120-character window. Offsets
 * always address the original input.
 */
export function makeQuote(
  input: string,
  matchStart: number,
  matchEnd: number,
  maxLength = MAX_QUOTE_LENGTH,
  mode: 'phrase' | 'clause' = 'phrase',
): Quote {
  const match = trimRange(input, matchStart, matchEnd);
  const sentence = sentenceBounds(input, match.start, match.end);

  if (mode === 'phrase' && match.end - match.start <= maxLength) {
    return {
      text: input.slice(match.start, match.end),
      start: match.start,
      end: match.end,
    };
  }

  if (sentence.end - sentence.start <= maxLength) {
    return {
      text: input.slice(sentence.start, sentence.end),
      start: sentence.start,
      end: sentence.end,
    };
  }

  const clause = clauseBounds(
    input,
    sentence.start,
    sentence.end,
    match.start,
    match.end,
  );

  if (clause.end - clause.start <= maxLength) {
    return {
      text: input.slice(clause.start, clause.end),
      start: clause.start,
      end: clause.end,
    };
  }

  const window = shrinkToLength(
    input,
    sentence.start,
    sentence.end,
    match.start,
    match.end,
    maxLength,
  );

  return {
    text: input.slice(window.start, window.end),
    start: window.start,
    end: window.end,
  };
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function overlapLength(
  a: { start: number; end: number },
  b: { start: number; end: number },
): number {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
}

export function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const output: T[] = [];

  for (const item of items) {
    const value = key(item);
    if (seen.has(value)) continue;
    seen.add(value);
    output.push(item);
  }

  return output;
}
