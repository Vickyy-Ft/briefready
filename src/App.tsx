import { useCallback, useEffect, useRef, useState } from 'react';
import {
  analyzeWithReply,
  analyzeSources,
  collectBriefProvenance,
  detectScopeChanges,
  generateBrief,
  normalizeSources,
  MAX_SOURCE_LENGTH,
  MAX_SOURCES,
  MAX_TOTAL_SOURCE_LENGTH,
  type Analysis,
  type ChecklistRow,
  type Question,
  type ScopeChangeReport,
  type SourceInput,
} from './engine';
import { reviewAnalysis, reviewKey, type ReviewChanges } from './engine/review';
import { PROJECT_CATEGORIES } from './engine/decisions';
import { getDecisionCoverage } from './lib/coverage';
import { fetchAiItems } from './ai/client';
import { mergeWithAi } from './ai/merge';
import { BriefEditor } from './components/BriefEditor';
import { BuildPrompt } from './components/BuildPrompt';
import { ChecklistEditor } from './components/ChecklistEditor';
import { ClientReplyBox } from './components/ClientReplyBox';
import { DecisionCoverage } from './components/DecisionCoverage';
import { ExportMenu } from './components/ExportMenu';
import { InputPanel } from './components/InputPanel';
import { PrivacyNote } from './components/PrivacyNote';
import { PrintSheet } from './components/PrintSheet';
import { QuestionsEditor } from './components/QuestionsEditor';
import { ReviewList } from './components/ReviewList';
import { ScopeChangePanel } from './components/ScopeChangePanel';
import { ShareManager } from './components/ShareManager';
import { SourceText } from './components/SourceText';
import { SummaryBar, type ReviewFilter } from './components/SummaryBar';
import { Tabs, type TabKey } from './components/Tabs';
import { ThemeToggle } from './components/ThemeToggle';
import { WorkspaceBar } from './components/WorkspaceBar';
import { saveTheme } from './lib/theme';
import type { ExampleRequest } from './components/examples';
import { MAX_REPLY_LENGTH } from './lib/limits';
import {
  clearManagedLinks,
  forgetLinksForWorkspace,
  loadManagedLinks,
  revokeManagedLink,
} from './share/client';
import {
  activeWorkspace,
  appendVersion,
  createWorkspace,
  emptyState,
  emptyStore,
  eraseAllWorkspaces,
  eraseWorkspace,
  latestVersion,
  loadWorkspaceStore,
  renameWorkspace,
  saveWorkspaceStore,
  setActiveWorkspace,
  type WorkspaceState,
  type WorkspaceStore,
} from './workspace/storage';
import { formatRelativeTime } from './workspace/diff';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function scrollToElement(id: string): void {
  window.setTimeout(() => {
    document.getElementById(id)?.scrollIntoView({
      block: 'center',
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }, 0);
}

function blankSource(): SourceInput {
  return {
    id: 'source-request',
    label: 'Client request',
    kind: 'email',
    text: '',
  };
}

function nameFromSources(sources: SourceInput[]): string {
  const text =
    sources
      .map((source) => source.text.trim())
      .find((value) => value.length > 0) ?? '';
  const line =
    text
      .split(/\r?\n/)
      .find((value) => value.trim().length > 0)
      ?.replace(/\s+/g, ' ')
      .trim() ?? '';
  if (!line) return 'Untitled project';
  return line.length > 52 ? `${line.slice(0, 49).trimEnd()}…` : line;
}

type LatestState = WorkspaceState;

export default function App() {
  const [boot] = useState(() => {
    const loaded = loadWorkspaceStore();
    const active = activeWorkspace(loaded.store);
    const version = latestVersion(active);
    return {
      loaded,
      state: version?.state ?? emptyState(),
    };
  });

  const [workspaceStore, setWorkspaceStore] = useState<WorkspaceStore>(
    boot.loaded.store,
  );
  const [workspaceNotice, setWorkspaceNotice] = useState(boot.loaded.notice);
  const [saveNotice, setSaveNotice] = useState('');

  const [sources, setSources] = useState<SourceInput[]>(() =>
    boot.state.sources.length > 0 ? boot.state.sources : [blankSource()],
  );
  const [analysis, setAnalysis] = useState<Analysis | null>(
    boot.state.analysis,
  );
  const [brief, setBrief] = useState(boot.state.brief);
  const [checklist, setChecklist] = useState<ChecklistRow[]>(
    boot.state.checklist,
  );
  const [questions, setQuestions] = useState<Question[]>(boot.state.questions);
  const [showSourceQuotes, setShowSourceQuotes] = useState(
    boot.state.showSourceQuotes,
  );
  const [reply, setReply] = useState(boot.state.reply);
  const [buildGoal, setBuildGoal] = useState(boot.state.buildGoal ?? '');
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [activeTab, setActiveTab] = useState<TabKey>('review');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inputError, setInputError] = useState('');
  const [sourcesDirty, setSourcesDirty] = useState(false);
  const [analysisVersion, setAnalysisVersion] = useState(0);
  const [replyError, setReplyError] = useState('');
  const [category, setCategory] = useState('Automatic');
  const [replyStatus, setReplyStatus] = useState('');
  const [scopePreview, setScopePreview] = useState<{
    replyText: string;
    report: ScopeChangeReport;
  } | null>(null);
  const [lastScopeUpdate, setLastScopeUpdate] = useState<{
    report: ScopeChangeReport;
    previous: LatestState;
  } | null>(null);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiMessage, setAiMessage] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [briefEdited, setBriefEdited] = useState(false);
  const [checklistEdited, setChecklistEdited] = useState(false);
  const [questionsEdited, setQuestionsEdited] = useState(false);

  const aiTokenRef = useRef(0);
  const briefEditedRef = useRef(false);
  const checklistEditedRef = useRef(false);
  const questionsEditedRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const proposedNameRef = useRef('');
  const workspaceStoreRef = useRef(workspaceStore);
  const latestRef = useRef<LatestState>({
    sources,
    analysis,
    brief,
    checklist,
    questions,
    showSourceQuotes,
    reply,
    buildGoal,
  });
  latestRef.current = {
    sources,
    analysis,
    brief,
    checklist,
    questions,
    showSourceQuotes,
    reply,
    buildGoal,
  };

  const active = activeWorkspace(workspaceStore);

  const generatedBrief = analysis
    ? generateBrief(analysis.items, { showSourceQuotes })
    : '';
  const provenance = analysis
    ? collectBriefProvenance(analysis.items, {
        briefEdited,
        currentBrief: brief,
        generatedBrief,
      })
    : [];

  function markBriefEdited(value: boolean): void {
    briefEditedRef.current = value;
    setBriefEdited(value);
  }

  function markChecklistEdited(value: boolean): void {
    checklistEditedRef.current = value;
    setChecklistEdited(value);
  }

  function markQuestionsEdited(value: boolean): void {
    questionsEditedRef.current = value;
    setQuestionsEdited(value);
  }

  const persistStore = useCallback((next: WorkspaceStore): void => {
    workspaceStoreRef.current = next;
    setWorkspaceStore(next);
    if (!saveWorkspaceStore(next)) {
      setWorkspaceNotice(
        'This browser could not save the latest version. Your current work is still on screen.',
      );
    }
  }, []);

  const recordSnapshot = useCallback(
    (state: WorkspaceState, reason: string): boolean => {
      const currentStore = workspaceStoreRef.current;
      const current = activeWorkspace(currentStore);

      if (!current) {
        const created = createWorkspace(
          currentStore,
          proposedNameRef.current || nameFromSources(state.sources),
          state,
          reason,
        );
        proposedNameRef.current = '';
        persistStore(created.store);
        return true;
      }

      proposedNameRef.current = '';
      const result = appendVersion(currentStore, current.id, state, reason);
      if (!result.version) return false;
      persistStore(result.store);
      return true;
    },
    [persistStore],
  );

  const applyWorkspaceState = useCallback((state: WorkspaceState): void => {
    aiTokenRef.current += 1;
    const nextSources =
      state.sources.length > 0 ? state.sources : [blankSource()];
    setAiBusy(false);
    setAiMessage('');
    setSources(nextSources);
    setCategory(
      state.analysis?.items.find((item) => item.projectCategory)
        ?.projectCategory ?? 'Automatic',
    );
    setAnalysis(state.analysis);
    setBrief(state.brief);
    setChecklist(state.checklist);
    setQuestions(state.questions);
    setShowSourceQuotes(state.showSourceQuotes);
    setReply(state.reply);
    setBuildGoal(state.buildGoal ?? '');
    setFilter('all');
    setSelectedId(null);
    setActiveTab('review');
    setInputError('');
    setSourcesDirty(false);
    setReplyError('');
    setReplyStatus('');
    setScopePreview(null);
    setLastScopeUpdate(null);
    setAnalysisVersion((version) => version + 1);

    const generated =
      state.analysis !== null
        ? generateBrief(state.analysis.items, {
            showSourceQuotes: state.showSourceQuotes,
          })
        : '';
    briefEditedRef.current =
      state.analysis !== null && state.brief !== generated;
    setBriefEdited(briefEditedRef.current);
    checklistEditedRef.current =
      state.analysis !== null &&
      JSON.stringify(state.checklist) !==
        JSON.stringify(state.analysis.checklist);
    setChecklistEdited(checklistEditedRef.current);
    questionsEditedRef.current =
      state.analysis !== null &&
      JSON.stringify(state.questions) !==
        JSON.stringify(state.analysis.questions);
    setQuestionsEdited(questionsEditedRef.current);

    latestRef.current = {
      sources: nextSources,
      analysis: state.analysis,
      brief: state.brief,
      checklist: state.checklist,
      questions: state.questions,
      showSourceQuotes: state.showSourceQuotes,
      reply: state.reply,
      buildGoal: state.buildGoal ?? '',
    };
  }, []);

  function resetOutputs(): void {
    aiTokenRef.current += 1;
    setCategory('Automatic');
    setAnalysis(null);
    setBrief('');
    setChecklist([]);
    setQuestions([]);
    setShowSourceQuotes(false);
    setFilter('all');
    setActiveTab('review');
    setSelectedId(null);
    setReply('');
    setBuildGoal('');
    setReplyError('');
    setReplyStatus('');
    setAiBusy(false);
    setAiMessage('');
    markBriefEdited(false);
    markChecklistEdited(false);
    markQuestionsEdited(false);
  }

  async function runAiAssist(
    rules: Analysis,
    source: string,
    token: number,
    sourceQuotes: boolean,
  ): Promise<void> {
    setAiBusy(true);
    setAiMessage('AI assist is analysing the request...');

    try {
      const aiItems = await fetchAiItems(source);
      if (aiTokenRef.current !== token) return;

      const merged = mergeWithAi(rules, aiItems, source);
      const withSources: Analysis = { ...merged, sources: rules.sources };
      const live = latestRef.current;
      const keptBriefEdits = briefEditedRef.current;
      const keptChecklistEdits = checklistEditedRef.current;
      const keptQuestionEdits = questionsEditedRef.current;

      const nextBrief = keptBriefEdits
        ? live.brief
        : generateBrief(withSources.items, {
            showSourceQuotes: sourceQuotes,
          });
      const nextChecklist = keptChecklistEdits
        ? live.checklist
        : withSources.checklist;
      const nextQuestions = keptQuestionEdits
        ? live.questions
        : withSources.questions;

      setAnalysis(withSources);
      setBrief(nextBrief);
      setChecklist(nextChecklist);
      setQuestions(nextQuestions);

      const addedSuggestions = withSources.items.some(
        (item) => item.source === 'ai',
      );
      const keptEdits =
        keptBriefEdits || keptChecklistEdits || keptQuestionEdits;
      setAiMessage(
        addedSuggestions
          ? `AI assist added suggestions. They are marked AI-suggested in the review.${
              keptEdits
                ? ' Your edited outputs were kept; use Reset to generated to apply them.'
                : ''
            }`
          : 'AI assist found no extra details. The rules-only result is shown.',
      );

      recordSnapshot(
        {
          sources: live.sources,
          analysis: withSources,
          brief: nextBrief,
          checklist: nextChecklist,
          questions: nextQuestions,
          showSourceQuotes: live.showSourceQuotes,
          reply: live.reply,
          buildGoal: live.buildGoal ?? '',
        },
        'AI suggestions added',
      );
    } catch {
      if (aiTokenRef.current !== token) return;
      setAiMessage('AI assist was unavailable. Showing the rules-only result.');
    } finally {
      if (aiTokenRef.current === token) setAiBusy(false);
    }
  }

  function handleAiToggle(value: boolean): void {
    aiTokenRef.current += 1;
    setAiEnabled(value);
    setAiBusy(false);
    setAiMessage('');
  }

  function handleAnalyse(): void {
    if (sources.every((source) => source.text.trim().length === 0)) {
      setInputError('Paste a client request before analysing.');
      textareaRef.current?.focus();
      return;
    }

    const overLimit = sources.find(
      (source) => source.text.length > MAX_SOURCE_LENGTH,
    );
    if (overLimit) {
      setInputError(
        `The request is too long. Keep each source to ${MAX_SOURCE_LENGTH.toLocaleString(
          'en-GB',
        )} characters or fewer.`,
      );
      textareaRef.current?.focus();
      return;
    }

    const total = sources.reduce((sum, source) => sum + source.text.length, 0);
    if (total > MAX_TOTAL_SOURCE_LENGTH) {
      setInputError(
        `All sources together are too long. Keep them under ${MAX_TOTAL_SOURCE_LENGTH.toLocaleString(
          'en-GB',
        )} characters.`,
      );
      textareaRef.current?.focus();
      return;
    }

    const normalized = normalizeSources(sources);
    if (normalized.length === 0) {
      setInputError('Paste a client request before analysing.');
      textareaRef.current?.focus();
      return;
    }

    let result = analyzeSources(normalized, {
      showSourceQuotes,
      projectCategory: category === 'Automatic' ? undefined : category,
    });
    if (analysis?.reviewChanges)
      result = reviewAnalysis(result, analysis.reviewChanges, showSourceQuotes);
    const generated = generateBrief(result.items, { showSourceQuotes });
    const keptEdits =
      briefEditedRef.current ||
      checklistEditedRef.current ||
      questionsEditedRef.current;
    const nextBrief = briefEditedRef.current ? brief : generated;
    const nextChecklist = checklistEditedRef.current
      ? checklist
      : result.checklist;
    const nextQuestions = questionsEditedRef.current
      ? questions
      : result.questions;

    setSources(normalized);
    setSourcesDirty(false);
    setAnalysis(result);
    setBrief(nextBrief);
    setChecklist(nextChecklist);
    setQuestions(nextQuestions);
    if (!keptEdits) {
      markBriefEdited(false);
      markChecklistEdited(false);
      markQuestionsEdited(false);
    }
    setFilter('all');
    setSelectedId(null);
    setActiveTab('review');
    setInputError('');
    setAnalysisVersion((version) => version + 1);
    setReply('');
    setReplyError('');
    setReplyStatus('');
    setSaveNotice('');

    const token = aiTokenRef.current + 1;
    aiTokenRef.current = token;
    if (aiEnabled && normalized.length === 1) {
      void runAiAssist(
        result,
        normalized[0]?.text ?? '',
        token,
        showSourceQuotes,
      );
    } else if (aiEnabled) {
      setAiBusy(false);
      setAiMessage(
        'AI assist works on one source at a time. The rules engine read every source; contradictions remain visible.',
      );
    } else {
      setAiBusy(false);
      setAiMessage('');
    }

    recordSnapshot(
      {
        sources: normalized,
        analysis: result,
        brief: nextBrief,
        checklist: nextChecklist,
        questions: nextQuestions,
        showSourceQuotes,
        reply: '',
        buildGoal,
      },
      active ? 'Analysis updated' : 'Workspace created',
    );
  }

  function handleTryExample(example: ExampleRequest): void {
    proposedNameRef.current = example.label;
    const nextSources: SourceInput[] = example.sources
      ? example.sources.map((source) => ({ ...source }))
      : [
          {
            ...blankSource(),
            text: example.request ?? '',
          },
        ];
    setSources(nextSources);
    setInputError('');
    setSourcesDirty(false);
    resetOutputs();
    latestRef.current = {
      sources: nextSources,
      analysis: null,
      brief: '',
      checklist: [],
      questions: [],
      showSourceQuotes: false,
      reply: '',
      buildGoal: '',
    };
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  }

  function handleClear(): void {
    proposedNameRef.current = '';
    const nextSources = [blankSource()];
    setSources(nextSources);
    setInputError('');
    setSourcesDirty(false);
    resetOutputs();
    latestRef.current = {
      sources: nextSources,
      analysis: null,
      brief: '',
      checklist: [],
      questions: [],
      showSourceQuotes: false,
      reply: '',
      buildGoal: '',
    };
    if (activeWorkspace(workspaceStoreRef.current)) {
      recordSnapshot(
        {
          sources: nextSources,
          analysis: null,
          brief: '',
          checklist: [],
          questions: [],
          showSourceQuotes: false,
          reply: '',
          buildGoal: '',
        },
        'Workspace cleared',
      );
    }
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  }

  function handleSourcesChange(next: SourceInput[]): void {
    setSources(next);
    setSourcesDirty(Boolean(analysis));
    if (inputError) setInputError('');
  }

  function selectFromReview(id: string): void {
    setSelectedId(id);
    const target = document.getElementById(`source-${id}`)
      ? `source-${id}`
      : 'source-panel';
    scrollToElement(target);
  }

  function selectFromSource(id: string): void {
    setFilter('all');
    setActiveTab('review');
    setSelectedId(id);
    scrollToElement(`item-${id}`);
  }

  function showQuestions(): void {
    setActiveTab('questions');
    scrollToElement('tab-questions');
  }

  function handleToggleSourceQuotes(value: boolean): void {
    setShowSourceQuotes(value);
    if (analysis && !briefEditedRef.current) {
      setBrief(generateBrief(analysis.items, { showSourceQuotes: value }));
    }
  }

  function handleReplyChange(value: string): void {
    setReply(value);
    if (replyError) setReplyError('');
    if (replyStatus) setReplyStatus('');
  }

  function handleBuildGoalChange(value: string): void {
    setBuildGoal(value);
  }

  function handleBriefChange(value: string): void {
    setBrief(value);
    markBriefEdited(true);
  }

  function resetBrief(): void {
    setBrief(generatedBrief);
    markBriefEdited(false);
  }

  function handleChecklistChange(rows: ChecklistRow[]): void {
    setChecklist(rows);
    markChecklistEdited(true);
  }

  function resetChecklist(): void {
    if (!analysis) return;
    setChecklist(analysis.checklist);
    markChecklistEdited(false);
  }

  function handleQuestionsChange(next: Question[]): void {
    setQuestions(next);
    markQuestionsEdited(true);
  }

  function resetQuestions(): void {
    if (!analysis) return;
    setQuestions(analysis.questions);
    markQuestionsEdited(false);
  }

  function updateVerification(changes: ReviewChanges) {
    if (!analysis) return;
    aiTokenRef.current++;
    setAiBusy(false);
    const next = reviewAnalysis(analysis, changes, showSourceQuotes);
    const state = {
      ...latestRef.current,
      analysis: next,
      brief: briefEditedRef.current ? brief : next.brief,
      checklist: checklistEditedRef.current ? checklist : next.checklist,
      questions: questionsEditedRef.current ? questions : next.questions,
    };
    setAnalysis(next);
    setBrief(state.brief);
    setChecklist(state.checklist);
    setQuestions(state.questions);
    recordSnapshot(state, 'Requirement verified');
  }

  function computeReplyAnalysis(
    replyText: string,
  ):
    | { error: string }
    | { updated: Analysis; nextSources: SourceInput[]; rounds: NonNullable<Analysis['replyRounds']> } {
    if (!analysis) {
      return { error: 'Analyse a request before applying a client reply.' };
    }

    if (replyText.trim().length === 0) {
      return { error: 'Paste the client reply before updating.' };
    }

    if (replyText.length > MAX_REPLY_LENGTH) {
      return {
        error: `The reply is too long. Keep it to ${MAX_REPLY_LENGTH.toLocaleString(
          'en-GB',
        )} characters or fewer.`,
      };
    }

    let updated: Analysis;
    let nextSources = sources;
    const filledSources = sources.filter(
      (source) => source.text.trim().length > 0,
    );

    const rounds = analysis.replyRounds ?? [];
    const profile = analysis.items.find(
      (item) => item.projectCategory,
    )?.projectCategory;
    if (filledSources.length === 1 && rounds.length === 0) {
      updated = analyzeWithReply(
        filledSources[0]?.text ?? analysis.input,
        replyText,
        { showSourceQuotes, projectCategory: profile },
      );
    } else {
      const baselineSources = [...filledSources];
      if (rounds.length === 1 && filledSources.length === 1) {
        baselineSources.push({
          id: 'reply-round-1',
          kind: 'reply',
          label: 'Client reply 1',
          text: rounds[0]!.text,
        });
      }
      if (
        replyText.length > MAX_SOURCE_LENGTH ||
        baselineSources.some((source) => source.text.length > MAX_SOURCE_LENGTH)
      ) {
        return {
          error:
            'Each source in a multi-round review must fit within 6,000 characters. Shorten the reply or start a new workspace.',
        };
      }
      if (
        baselineSources.length >= MAX_SOURCES ||
        baselineSources.reduce(
          (sum, source) => sum + source.text.length,
          replyText.length,
        ) > MAX_TOTAL_SOURCE_LENGTH
      ) {
        return {
          error:
            'This reply would exceed the workspace source limit. Save this version and start a new workspace.',
        };
      }
      const replySource: SourceInput = {
        id: crypto.randomUUID(),
        label: 'Client reply ' + (rounds.length + 1),
        kind: 'reply',
        text: replyText,
      };
      nextSources = [...baselineSources, replySource];
      updated = analyzeSources(nextSources, {
        showSourceQuotes,
        projectCategory: profile,
      });
      nextSources = updated.sources ?? nextSources;
    }

    if (analysis.reviewChanges) {
      updated = reviewAnalysis(
        updated,
        analysis.reviewChanges,
        showSourceQuotes,
      );
    }
    return { updated, nextSources, rounds };
  }

  function handlePreviewScopeChanges(): void {
    if (!analysis) return;
    const computed = computeReplyAnalysis(reply);
    if ('error' in computed) {
      setReplyError(computed.error);
      return;
    }
    setReplyError('');
    setScopePreview({
      replyText: reply,
      report: detectScopeChanges(analysis, computed.updated),
    });
  }

  function applyClientReply(replyText: string): string {
    if (!analysis) {
      return 'Analyse a request before applying a client reply.';
    }

    aiTokenRef.current += 1;
    setAiBusy(false);
    setAiMessage('');

    const computed = computeReplyAnalysis(replyText);
    if ('error' in computed) {
      setReplyError(computed.error);
      return computed.error;
    }

    const { updated, nextSources, rounds } = computed;
    const previousSnapshot: LatestState = {
      ...latestRef.current,
      sources: latestRef.current.sources.map((source) => ({ ...source })),
    };
    const scopeReport = detectScopeChanges(analysis, updated);
    const before = getDecisionCoverage(analysis.items);
    const after = getDecisionCoverage(updated.items);
    const percent = (rows: typeof before) =>
      Math.round(
        (100 * rows.filter((row) => row.status === 'settled').length) /
          rows.length,
      );
    updated.replyRounds = [
      ...rounds,
      {
        text: replyText,
        appliedAt: new Date().toISOString(),
        before: percent(before),
        after: percent(after),
        changes: after.flatMap((row) => {
          const prior = before.find((entry) => entry.key === row.key);
          const value = (result: Analysis, status: string) =>
            result.items
              .filter(
                (item) =>
                  item.decisionKey === row.key &&
                  item.quote &&
                  (status === 'settled'
                    ? item.label === 'confirmed'
                    : item.label === 'unclear'),
              )
              .map((item) => item.reviewedText ?? item.quote!.text)
              .join(' / ') || status;
          const previous = value(analysis, prior?.status ?? 'missing');
          const current = value(updated, row.status);
          return previous !== current
            ? [row.label + ' · ' + previous + ' → ' + current]
            : [];
        }),
      },
    ];
    const keptEdits =
      briefEditedRef.current ||
      checklistEditedRef.current ||
      questionsEditedRef.current;
    const nextBrief = briefEditedRef.current
      ? brief
      : generateBrief(updated.items, { showSourceQuotes });
    const nextChecklist = checklistEditedRef.current
      ? checklist
      : updated.checklist;
    const nextQuestions = questionsEditedRef.current
      ? questions
      : updated.questions;

    setSources(nextSources);
    setSourcesDirty(false);
    setAnalysis(updated);
    setBrief(nextBrief);
    setChecklist(nextChecklist);
    setQuestions(nextQuestions);
    setReply(replyText);
    setFilter('all');
    setSelectedId(null);
    setActiveTab('brief');
    setAnalysisVersion((version) => version + 1);
    setScopePreview(null);
    setLastScopeUpdate({ report: scopeReport, previous: previousSnapshot });
    setReplyError('');
    setReplyStatus(
      keptEdits
        ? 'Review updated from the client reply. Your edited outputs were kept; use Reset to generated to apply the new details.'
        : 'Brief updated from the client reply.',
    );

    recordSnapshot(
      {
        sources: nextSources,
        analysis: updated,
        brief: nextBrief,
        checklist: nextChecklist,
        questions: nextQuestions,
        showSourceQuotes,
        reply: replyText,
        buildGoal,
      },
      'Client reply applied',
    );
    return '';
  }

  function handleUpdateFromReply(): void {
    applyClientReply(reply);
  }

  function handleUndoScopeUpdate(): void {
    if (!lastScopeUpdate) return;
    const { previous } = lastScopeUpdate;
    applyWorkspaceState(previous);
    recordSnapshot(previous, 'Undid scope update');
    setReplyStatus('Scope update undone. Previous brief restored.');
  }

  function handleManualSave(): void {
    const live = latestRef.current;
    const saved = recordSnapshot({ ...live }, 'Manual save');
    setSaveNotice(
      saved
        ? `Version saved locally · ${formatRelativeTime(new Date().toISOString())}.`
        : 'No changes since the last saved version.',
    );
  }

  function saveCurrentDraft(): void {
    const live = latestRef.current;
    if (
      !live.analysis &&
      live.sources.every((source) => source.text.trim().length === 0)
    ) {
      return;
    }
    // Flush a draft that is still inside the debounce window before replacing
    // the workspace, so switching or creating one cannot lose it.
    recordSnapshot({ ...live }, 'Draft edited');
  }

  function handleRestore(versionId: string): void {
    const current = activeWorkspace(workspaceStoreRef.current);
    const version = current?.versions.find((entry) => entry.id === versionId);
    if (!version) return;
    saveCurrentDraft();
    applyWorkspaceState(version.state);
    recordSnapshot(
      version.state,
      `Restored version from ${formatRelativeTime(version.createdAt)}`,
    );
    setSaveNotice('Version restored. A restore point was saved in history.');
  }

  function handleOpenWorkspace(workspaceId: string): void {
    const current = activeWorkspace(workspaceStoreRef.current);
    if (current?.id !== workspaceId) saveCurrentDraft();
    const next = setActiveWorkspace(workspaceStoreRef.current, workspaceId);
    persistStore(next);
    const workspace = next.workspaces.find((entry) => entry.id === workspaceId);
    const version = latestVersion(workspace ?? null);
    applyWorkspaceState(version?.state ?? emptyState());
    setSaveNotice('Workspace opened from this browser.');
    setWorkspaceNotice('');
  }

  function handleRename(name: string): void {
    const current = activeWorkspace(workspaceStoreRef.current);
    if (!current) return;
    const next = renameWorkspace(workspaceStoreRef.current, current.id, name);
    persistStore(next);
    setSaveNotice('Workspace renamed.');
  }

  function handleNewWorkspace(): void {
    saveCurrentDraft();
    const state: WorkspaceState = {
      ...emptyState(),
      sources: [blankSource()],
    };
    const created = createWorkspace(
      workspaceStoreRef.current,
      'Untitled project',
      state,
      'Workspace created',
    );
    persistStore(created.store);
    applyWorkspaceState(state);
    setSaveNotice('New workspace created in this browser.');
    setWorkspaceNotice('');
  }

  function handleErase(): void {
    const current = activeWorkspace(workspaceStoreRef.current);
    if (!current) return;
    for (const link of forgetLinksForWorkspace(current.id)) {
      void revokeManagedLink(link).catch(() => undefined);
    }
    const next = eraseWorkspace(workspaceStoreRef.current, current.id);
    persistStore(next);
    const nextActive = activeWorkspace(next);
    applyWorkspaceState(latestVersion(nextActive)?.state ?? emptyState());
    setSaveNotice('Workspace erased from this browser.');
    setWorkspaceNotice('');
  }

  function handleEraseAll(): void {
    for (const link of loadManagedLinks()) {
      void revokeManagedLink(link).catch(() => undefined);
    }
    clearManagedLinks();
    eraseAllWorkspaces();
    saveTheme(null);
    window.dispatchEvent(new Event('briefready:theme-change'));
    workspaceStoreRef.current = emptyStore();
    setWorkspaceStore(emptyStore());
    applyWorkspaceState(emptyState());
    setSaveNotice('All local workspaces and saved link keys erased.');
    setWorkspaceNotice('');
  }

  useEffect(() => {
    if (
      !latestRef.current.analysis &&
      latestRef.current.sources.every(
        (source) => source.text.trim().length === 0,
      )
    ) {
      return;
    }

    let pending = true;
    // A timer scheduled for one workspace must never write its draft into a
    // workspace the user opened in the meantime.
    const workspaceId = workspaceStoreRef.current.activeId;

    const saveDraft = (): void => {
      pending = false;
      if (workspaceStoreRef.current.activeId !== workspaceId) return;
      const live = latestRef.current;
      if (
        !live.analysis &&
        live.sources.every((source) => source.text.trim().length === 0)
      ) {
        return;
      }
      recordSnapshot({ ...live }, 'Draft edited');
    };

    const timer = window.setTimeout(saveDraft, 1_500);

    // Closing or hiding the tab inside the debounce window must not lose the
    // latest draft. pagehide covers mobile and bfcache; beforeunload covers
    // desktop closes where it still fires.
    const flush = (): void => {
      if (!pending) return;
      window.clearTimeout(timer);
      saveDraft();
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
    };
  }, [
    sources,
    analysis,
    brief,
    checklist,
    questions,
    showSourceQuotes,
    reply,
    buildGoal,
    recordSnapshot,
  ]);

  return (
    <>
      <div className="app-shell min-h-screen">
        <a className="skip-link" href="#main">
          Skip to content
        </a>

        <header className="sticky top-0 z-30 border-b-[1.5px] border-ink bg-paper/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <img
                src="/briefready-logo.jpg"
                alt=""
                aria-hidden="true"
                width={44}
                height={44}
                className="h-11 w-11 rounded-[6px] border-[1.5px] border-ink bg-paper-2 object-cover"
              />
              <div>
                <p className="font-sans text-xl font-semibold leading-none tracking-[-0.03em] text-ink">
                  BriefReady
                </p>
                <p className="eyebrow mt-1.5">A draft brief before you quote</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge badge-neutral">
                Local-first · no account
              </span>
              <PrivacyNote />
              <ThemeToggle />
            </div>
          </div>
        </header>

        {active ? (
          <WorkspaceBar
            store={workspaceStore}
            active={active}
            notice={workspaceNotice}
            saveNotice={saveNotice}
            onOpen={handleOpenWorkspace}
            onNew={handleNewWorkspace}
            onSave={handleManualSave}
            onRestore={handleRestore}
            onRename={handleRename}
            onErase={handleErase}
            onEraseAll={handleEraseAll}
            onDismissNotice={() => setWorkspaceNotice('')}
          />
        ) : null}

        {!active && saveNotice ? (
          <p
            className="mx-auto max-w-7xl px-4 pt-3 font-mono text-[10px] uppercase tracking-[0.1em] text-pass sm:px-6"
            role="status"
            aria-live="polite"
          >
            {saveNotice}
          </p>
        ) : null}

        {!active && workspaceNotice ? (
          <div role="alert" className="mx-auto max-w-7xl px-4 pt-3 sm:px-6">
            <div className="rounded-[8px] border-[1.5px] border-mark bg-mark-tint p-2.5 text-xs leading-5 text-mark-text">
              <p>{workspaceNotice}</p>
              <button
                type="button"
                className="mt-1 font-semibold underline"
                onClick={() => setWorkspaceNotice('')}
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        <main id="main" className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6">
          <div className="grid gap-6">
            <details className="panel-quiet px-4 py-2.5 text-sm text-ink-2">
              <summary className="cursor-pointer font-medium text-ink">
                Project category
              </summary>
              <label className="mt-2 block text-xs font-medium text-ink-2">
                Use for the next analysis
                <select
                  className="input mt-1 max-w-xs text-sm"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  {PROJECT_CATEGORIES.map((value) => (
                    <option key={value} value={value}>
                      {value === 'Website' ? 'Website development' : value}
                    </option>
                  ))}
                </select>
              </label>
            </details>
            <InputPanel
              sources={sources}
              onChange={handleSourcesChange}
              onAnalyse={handleAnalyse}
              onTryExample={handleTryExample}
              onClear={handleClear}
              error={inputError}
              textareaRef={textareaRef}
              aiEnabled={aiEnabled}
              onAiToggle={handleAiToggle}
              aiMessage={aiMessage}
              aiBusy={aiBusy}
            />

            {analysis && sourcesDirty ? (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-panel border-[1.5px] border-warn bg-highlight-tint px-4 py-3"
              >
                <p className="text-sm leading-6 text-warn">
                  Source text has changed. Analyse again to refresh the brief,
                  checklist and questions. Your current edits stay on screen.
                </p>
                <button
                  type="button"
                  className="btn btn-secondary min-h-9 px-3 py-1.5 text-xs"
                  onClick={handleAnalyse}
                >
                  Analyse again
                </button>
              </div>
            ) : null}

            {analysis ? (
              <div id="results" className="grid gap-5">
                <SummaryBar
                  analysis={analysis}
                  filter={filter}
                  onFilter={setFilter}
                  actions={
                    <ExportMenu
                      brief={brief}
                      checklist={checklist}
                      questions={questions}
                      provenance={provenance}
                    />
                  }
                />

                {analysis.replyRounds?.length ? (
                  <section className="panel p-4 sm:p-5">
                    <h2 className="text-base font-semibold text-ink">
                      Client clarification rounds
                    </h2>
                    <div className="mt-2 space-y-2">
                      {analysis.replyRounds.map((round, index) => (
                        <details
                          key={`${index}-${round.appliedAt}`}
                          className="rounded-[6px] border border-hairline bg-paper-2 px-3 py-2 text-sm"
                        >
                          <summary className="cursor-pointer font-medium text-ink">
                            Round {index + 1} · Decision coverage{' '}
                            {round.before}% → {round.after}%
                          </summary>
                          <p className="mt-1 font-mono text-[11px] text-ink-2">
                            {new Date(round.appliedAt).toLocaleString()}
                          </p>
                          <blockquote className="mt-2 whitespace-pre-wrap border-l-2 border-ink pl-3 text-sm text-ink">
                            {round.text}
                          </blockquote>
                          {round.changes.length > 0 ? (
                            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-ink-2">
                              {round.changes.map((change) => (
                                <li key={change}>{change}</li>
                              ))}
                            </ul>
                          ) : null}
                        </details>
                      ))}
                    </div>
                  </section>
                ) : null}
                <DecisionCoverage
                  analysis={analysis}
                  questions={questions}
                  onShowQuestions={showQuestions}
                />

                <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                  <SourceText
                    input={analysis.input}
                    sources={analysis.sources}
                    items={analysis.items}
                    selectedId={selectedId}
                    onSelect={selectFromSource}
                  />

                  <div className="min-w-0">
                    <Tabs active={activeTab} onChange={setActiveTab} />

                    <div
                      id={`panel-${activeTab}`}
                      role="tabpanel"
                      aria-labelledby={`tab-${activeTab}`}
                      tabIndex={0}
                      className="pt-5"
                    >
                      {activeTab === 'review' ? (
                        <>
                          {Object.keys(analysis.reviewChanges ?? {}).length >
                          0 ? (
                            <div className="mb-3 flex flex-wrap gap-2">
                              {Object.entries(analysis.reviewChanges ?? {}).map(
                                ([key, change]) => (
                                  <button
                                    type="button"
                                    className="btn btn-secondary min-h-9 px-3 py-1.5 text-xs"
                                    key={key}
                                    onClick={() => {
                                      const restored = {
                                        ...analysis.reviewChanges,
                                      };
                                      delete restored[key];
                                      updateVerification(restored);
                                    }}
                                  >
                                    Undo verification · {change.text}
                                  </button>
                                ),
                              )}
                            </div>
                          ) : null}
                          <ReviewList
                            onReview={(id, status, text) => {
                              const original = (
                                analysis.originalItems ?? analysis.items
                              ).find((item) => item.id === id);
                              if (original)
                                updateVerification({
                                  ...analysis.reviewChanges,
                                  [reviewKey(original)]: { status, text },
                                });
                            }}
                            items={analysis.items}
                            filter={filter}
                            selectedId={selectedId}
                            onSelect={selectFromReview}
                          />
                        </>
                      ) : null}

                      {activeTab === 'brief' ? (
                        <BriefEditor
                          brief={brief}
                          generatedBrief={generatedBrief}
                          showSourceQuotes={showSourceQuotes}
                          edited={briefEdited}
                          provenance={provenance}
                          onBriefChange={handleBriefChange}
                          onToggleSourceQuotes={handleToggleSourceQuotes}
                          onReset={resetBrief}
                        />
                      ) : null}

                      {activeTab === 'checklist' ? (
                        <ChecklistEditor
                          rows={checklist}
                          generatedRows={analysis.checklist}
                          edited={checklistEdited}
                          onChange={handleChecklistChange}
                          onReset={resetChecklist}
                        />
                      ) : null}

                      {activeTab === 'questions' ? (
                        <>
                          <QuestionsEditor
                            questions={questions}
                            generatedQuestions={analysis.questions}
                            edited={questionsEdited}
                            onChange={handleQuestionsChange}
                            onReset={resetQuestions}
                            resetKey={analysisVersion}
                          />
                          <ShareManager
                            questions={questions}
                            projectTitle={active?.name ?? 'Client project'}
                            workspaceId={active?.id ?? null}
                            onApplyReply={applyClientReply}
                          />
                        </>
                      ) : null}

                      {activeTab === 'prompt' ? (
                        <BuildPrompt
                          goal={buildGoal}
                          onGoalChange={handleBuildGoalChange}
                          projectName={active?.name ?? 'Client project'}
                          items={analysis.items}
                          checklist={checklist}
                          questions={questions}
                        />
                      ) : null}
                    </div>
                  </div>
                </div>

                {scopePreview ? (
                  <ScopeChangePanel
                    mode="preview"
                    report={scopePreview.report}
                    canUndo={false}
                    onApply={() => applyClientReply(scopePreview.replyText)}
                    onDismiss={() => setScopePreview(null)}
                  />
                ) : lastScopeUpdate ? (
                  <ScopeChangePanel
                    mode="applied"
                    report={lastScopeUpdate.report}
                    canUndo
                    onUndo={handleUndoScopeUpdate}
                  />
                ) : null}

                <ClientReplyBox
                  value={reply}
                  onChange={(value) => {
                    handleReplyChange(value);
                    if (scopePreview) setScopePreview(null);
                  }}
                  onUpdate={handleUpdateFromReply}
                  onPreview={handlePreviewScopeChanges}
                  error={replyError}
                  status={replyStatus}
                />
              </div>
            ) : (
              <section
                className="grid gap-3 sm:grid-cols-3"
                aria-label="How BriefReady works"
              >
                <div className="panel p-4">
                  <p className="eyebrow">01 / Capture</p>
                  <p className="mt-2 font-semibold text-ink">
                    Add every source
                  </p>
                  <p className="mt-1 text-sm leading-6 text-ink-2">
                    Paste the email, call notes or WhatsApp message in the
                    client&apos;s own words. Add more than one if they disagree.
                  </p>
                </div>
                <div className="panel p-4">
                  <p className="eyebrow">02 / Split</p>
                  <p className="mt-2 font-semibold text-ink">
                    See what is known
                  </p>
                  <p className="mt-1 text-sm leading-6 text-ink-2">
                    Confirmed, Unclear and Missing stay separate. Contradictions
                    show both sides, with sources.
                  </p>
                </div>
                <div className="panel p-4">
                  <p className="eyebrow">03 / Send</p>
                  <p className="mt-2 font-semibold text-ink">
                    Ask better questions
                  </p>
                  <p className="mt-1 text-sm leading-6 text-ink-2">
                    Edit the brief and checklist, then share only the questions
                    through an expiring client link.
                  </p>
                </div>
              </section>
            )}
          </div>
        </main>
      </div>
      {analysis ? (
        <PrintSheet brief={brief} checklist={checklist} questions={questions} />
      ) : null}
    </>
  );
}
