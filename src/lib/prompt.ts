import { isItemConflicted } from '../engine/conflictState';
import { DECISION_BY_KEY } from '../engine/decisions';
import type { ChecklistRow, Item, Question } from '../engine/types';
import { getDecisionCoverage, type CoverageStatus } from './coverage';

export const MAX_BUILD_GOAL_LENGTH = 1_000;

export interface AgentPromptInput {
  projectName: string;
  goal: string;
  items: Item[];
  checklist: ChecklistRow[];
  questions: Question[];
}

const CATEGORY_GROUPS: Array<{ category: Item['category']; heading: string }> =
  [
    { category: 'deliverable', heading: 'Deliverables' },
    { category: 'feature', heading: 'Features' },
    { category: 'quantity', heading: 'Scope and quantities' },
    { category: 'platform', heading: 'Platform' },
    { category: 'constraint', heading: 'Constraints' },
    { category: 'date', heading: 'Dates and milestones' },
    { category: 'responsibility', heading: 'Responsibilities' },
    { category: 'budget', heading: 'Budget' },
    { category: 'decision', heading: 'Agreed decisions' },
  ];

const COVERAGE_LABEL: Record<CoverageStatus, string> = {
  settled: 'settled',
  unclear: 'needs detail',
  missing: 'missing',
};

function trimQuote(item: Item): string {
  return item.reviewedText ?? item.quote?.text.trim() ?? '';
}

function sourceSuffix(item: Item): string {
  if (item.reviewedText)
    return ' (user verified, original evidence: "' + item.quote?.text + '")';
  if (!item.sourceId || !item.sourceLabel) return '';
  return ` (source: ${item.sourceLabel})`;
}

function confirmedItems(items: Item[]): Item[] {
  return items.filter(
    (item) =>
      item.label === 'confirmed' &&
      item.quote !== null &&
      !isItemConflicted(item, items),
  );
}

function requirementLines(items: Item[]): string[] {
  const seen = new Set<string>();
  const lines: string[] = [];
  let index = 0;

  for (const group of CATEGORY_GROUPS) {
    const groupItems = items.filter((item) => item.category === group.category);
    if (groupItems.length === 0) continue;

    const entries: string[] = [];
    for (const item of groupItems) {
      const text = trimQuote(item);
      if (text.length === 0 || seen.has(text)) continue;
      seen.add(text);
      index += 1;
      entries.push(
        `- R${index} [${group.heading}] "${text}"${sourceSuffix(item)}`,
      );
    }

    if (entries.length > 0) {
      lines.push(`### ${group.heading}`, ...entries, '');
    }
  }

  return lines;
}

function checklistLines(rows: ChecklistRow[]): string[] {
  const visible = rows.filter((row) => row.text.trim().length > 0);
  if (visible.length === 0) return ['No checklist rows were added.'];

  return visible.map((row) => {
    const text = row.text.trim();
    return row.confirmed
      ? `- [ ] ${text} — confirmed by the client`
      : `- [ ] ${text} — unresolved; do not implement without an answer`;
  });
}

function conflictSides(item: Item): Array<{ label: string; text: string }> {
  const sides = item.quote
    ? [{ label: item.sourceLabel ?? 'client request', text: item.quote.text }]
    : [];

  if (item.relatedSourceQuotes) {
    for (const entry of item.relatedSourceQuotes) {
      sides.push({
        label: entry.sourceLabel,
        text: entry.quote.text,
      });
    }
  } else {
    for (const quote of item.relatedQuotes ?? []) {
      sides.push({
        label: item.sourceLabel ?? 'client request',
        text: quote.text,
      });
    }
  }

  return sides;
}

function unresolvedLines(items: Item[], questions: Question[]): string[] {
  const lines: string[] = [];
  const seenQuestions = new Set<string>();

  const coverage = getDecisionCoverage(items).filter(
    (row) => row.status !== 'settled',
  );

  if (coverage.length > 0) {
    lines.push('### Open decisions');
    for (const row of coverage) {
      const status = COVERAGE_LABEL[row.status];
      const question = items.find(item => item.decisionKey === row.key && item.label === "missing")?.suggestedQuestion ?? DECISION_BY_KEY[row.key].question;
      seenQuestions.add(question.toLowerCase());
      lines.push(`- ${row.label} (${status}): ${question}`);
    }
    lines.push('');
  }

  const conflicts = items.filter(
    (item) => item.label === 'unclear' && item.category === 'conflict',
  );

  if (conflicts.length > 0) {
    lines.push('### Conflicts');
    for (const item of conflicts) {
      const sides = conflictSides(item);
      const detail =
        sides.length > 0
          ? sides
              .map((side) => `"${side.text.trim()}" (${side.label})`)
              .join(' vs ')
          : item.title;
      lines.push(
        `- ${detail}. ${item.reason} Ask the human which side is correct.`,
      );
    }
    lines.push('');
  }

  const openQuestions = questions.filter(
    (question) => question.text.trim().length > 0,
  );

  if (openQuestions.length > 0) {
    const missing = openQuestions.filter(
      (question) => !seenQuestions.has(question.text.trim().toLowerCase()),
    );

    if (missing.length > 0) {
      lines.push('### Questions the human still needs to answer');
      for (const question of missing) {
        const priority = question.priority[0]?.toUpperCase() ?? '';
        lines.push(
          `- [${priority}${question.priority.slice(1)}] ${question.text.trim()}`,
        );
      }
      lines.push('');
    }
  }

  if (lines.length === 0) {
    return [
      'None. Every tracked decision is settled in the request. Still ask before adding anything that is not in the confirmed requirements.',
    ];
  }

  return lines;
}

/**
 * Build a deterministic coding-agent prompt from verified brief data. The
 * prompt never treats Unclear, Missing or conflicted items as requirements and
 * never adds a requirement the client did not state.
 */
export function buildAgentPrompt(input: AgentPromptInput): string {
  const projectName = input.projectName.trim() || 'Client project';
  const goal = input.goal.trim().slice(0, MAX_BUILD_GOAL_LENGTH);
  const confirmed = confirmedItems(input.items);
  const requirementBody = requirementLines(confirmed);

  return [
    `# Coding task: ${projectName}`,
    '',
    'This prompt was prepared locally by BriefReady from the reviewed brief. A coding agent can use it in OpenCode, Antigravity or any other assistant. It is not generated by an external AI service.',
    '',
    '## Build goal',
    goal.length > 0
      ? goal
      : 'Not specified. Ask the human what to build before writing any code.',
    '',
    '## Rules for this build',
    '- Implement only the requirements listed under "Confirmed requirements".',
    '- Do not invent requirements, features, pages, content, dates, budgets, prices, integrations, technology choices or data collection.',
    '- Do not treat "Unresolved" items, conflicts or open questions as requirements. If a decision is needed, stop and ask the human instead of guessing.',
    '- If the build goal conflicts with a confirmed requirement, stop and ask which one takes priority.',
    '- Keep the implementation minimal. Do not add analytics, tracking, authentication, payments, external APIs or new dependencies unless a confirmed requirement names them.',
    '- Before coding, reply with a short plan that maps each requirement ID (R1, R2, ...) to the work you will do.',
    '- When you finish, list which requirement IDs are satisfied and which unresolved items remain.',
    '',
    '## Confirmed requirements',
    ...(requirementBody.length > 0
      ? requirementBody
      : [
          'No confirmed requirements yet. Do not build anything until the client answers the open questions.',
          '',
        ]),
    '## Acceptance checklist',
    ...checklistLines(input.checklist),
    '',
    '## Unresolved — do not guess',
    ...unresolvedLines(input.items, input.questions),
    '',
    '## Before you start',
    '1. Restate the build goal and the confirmed requirement IDs you will implement.',
    '2. List any requirement that is ambiguous or missing. Ask about it instead of filling the gap.',
    '3. If nothing blocks the work, implement only the confirmed requirements and add a short verification note.',
    '',
    '---',
    'Prepared locally by BriefReady. The client brief, source text and share links were not sent anywhere to produce this prompt.',
    '',
  ].join('\n');
}
