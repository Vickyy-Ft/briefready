import { useRef, useState } from 'react';
import {
  analyze,
  analyzeWithReply,
  generateBrief,
  type Analysis,
  type ChecklistRow,
  type Question,
} from './engine';
import { fetchAiItems } from './ai/client';
import { mergeWithAi } from './ai/merge';
import { BriefEditor } from './components/BriefEditor';
import { ChecklistEditor } from './components/ChecklistEditor';
import { ClientReplyBox } from './components/ClientReplyBox';
import { DecisionCoverage } from './components/DecisionCoverage';
import { InputPanel } from './components/InputPanel';
import { ExportMenu } from './components/ExportMenu';
import { PrivacyNote } from './components/PrivacyNote';
import { PrintSheet } from './components/PrintSheet';
import { QuestionsEditor } from './components/QuestionsEditor';
import { ReviewList } from './components/ReviewList';
import { SourceText } from './components/SourceText';
import { SummaryBar, type ReviewFilter } from './components/SummaryBar';
import { Tabs, type TabKey } from './components/Tabs';
import { MAX_REQUEST_LENGTH } from './lib/limits';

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

export default function App() {
  const [input, setInput] = useState('');
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [brief, setBrief] = useState('');
  const [checklist, setChecklist] = useState<ChecklistRow[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [showSourceQuotes, setShowSourceQuotes] = useState(false);
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [activeTab, setActiveTab] = useState<TabKey>('review');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inputError, setInputError] = useState('');
  const [analysisVersion, setAnalysisVersion] = useState(0);
  const [reply, setReply] = useState('');
  const [replyError, setReplyError] = useState('');
  const [replyStatus, setReplyStatus] = useState('');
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

  const generatedBrief = analysis
    ? generateBrief(analysis.items, { showSourceQuotes })
    : '';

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

  function clearResults(): void {
    aiTokenRef.current += 1;
    setAnalysis(null);
    setBrief('');
    setChecklist([]);
    setQuestions([]);
    setShowSourceQuotes(false);
    setFilter('all');
    setActiveTab('review');
    setSelectedId(null);
    setReply('');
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
      const keptBriefEdits = briefEditedRef.current;
      const keptChecklistEdits = checklistEditedRef.current;
      const keptQuestionEdits = questionsEditedRef.current;

      setAnalysis(merged);
      if (!keptBriefEdits) {
        setBrief(
          generateBrief(merged.items, { showSourceQuotes: sourceQuotes }),
        );
      }
      if (!keptChecklistEdits) setChecklist(merged.checklist);
      if (!keptQuestionEdits) setQuestions(merged.questions);
      const addedSuggestions = merged.items.some(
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
    if (input.trim().length === 0) {
      setInputError('Paste a client request before analysing.');
      textareaRef.current?.focus();
      return;
    }

    if (input.length > MAX_REQUEST_LENGTH) {
      setInputError(
        `The request is too long. Keep it to ${MAX_REQUEST_LENGTH.toLocaleString(
          'en-GB',
        )} characters or fewer.`,
      );
      textareaRef.current?.focus();
      return;
    }

    const result = analyze(input);
    setAnalysis(result);
    setBrief(generateBrief(result.items, { showSourceQuotes }));
    setChecklist(result.checklist);
    setQuestions(result.questions);
    markBriefEdited(false);
    markChecklistEdited(false);
    markQuestionsEdited(false);
    setFilter('all');
    setSelectedId(null);
    setActiveTab('review');
    setInputError('');
    setAnalysisVersion((version) => version + 1);
    setReply('');
    setReplyError('');
    setReplyStatus('');

    const token = aiTokenRef.current + 1;
    aiTokenRef.current = token;
    if (aiEnabled) {
      void runAiAssist(result, input, token, showSourceQuotes);
    } else {
      setAiBusy(false);
      setAiMessage('');
    }
  }

  function handleTryExample(request: string): void {
    setInput(request);
    setInputError('');
    clearResults();
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  }

  function handleClear(): void {
    setInput('');
    setInputError('');
    clearResults();
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  }

  function handleInputChange(value: string): void {
    setInput(value);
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

  function handleUpdateFromReply(): void {
    if (!analysis) return;

    aiTokenRef.current += 1;
    setAiBusy(false);
    setAiMessage('');

    if (reply.trim().length === 0) {
      setReplyError('Paste the client reply before updating.');
      return;
    }

    if (reply.length > MAX_REQUEST_LENGTH) {
      setReplyError(
        `The reply is too long. Keep it to ${MAX_REQUEST_LENGTH.toLocaleString(
          'en-GB',
        )} characters or fewer.`,
      );
      return;
    }

    const updated = analyzeWithReply(input, reply);
    const keptEdits =
      briefEditedRef.current ||
      checklistEditedRef.current ||
      questionsEditedRef.current;

    setAnalysis(updated);
    if (!briefEditedRef.current) {
      setBrief(generateBrief(updated.items, { showSourceQuotes }));
    }
    if (!checklistEditedRef.current) setChecklist(updated.checklist);
    if (!questionsEditedRef.current) setQuestions(updated.questions);
    setFilter('all');
    setSelectedId(null);
    setActiveTab('brief');
    setAnalysisVersion((version) => version + 1);
    setReplyError('');
    setReplyStatus(
      keptEdits
        ? 'Review updated from the client reply. Your edited outputs were kept; use Reset to generated to apply the new details.'
        : 'Brief updated from the client reply.',
    );
  }

  return (
    <>
      <div className="app-shell min-h-screen">
        <a className="skip-link" href="#main">
          Skip to content
        </a>

        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="font-display text-2xl font-semibold tracking-tight text-ink">
                BriefReady
              </p>
              <p className="mt-1 text-sm text-muted">
                A draft brief before you quote.
              </p>
            </div>
            <PrivacyNote />
          </div>
        </header>

        <main id="main" className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6">
          <div className="grid gap-6">
            <InputPanel
              value={input}
              onChange={handleInputChange}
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
                    />
                  }
                />

                <DecisionCoverage
                  analysis={analysis}
                  questions={questions}
                  onShowQuestions={showQuestions}
                />

                <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                  <SourceText
                    input={analysis.input}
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
                        <ReviewList
                          items={analysis.items}
                          filter={filter}
                          selectedId={selectedId}
                          onSelect={selectFromReview}
                        />
                      ) : null}

                      {activeTab === 'brief' ? (
                        <BriefEditor
                          brief={brief}
                          generatedBrief={generatedBrief}
                          showSourceQuotes={showSourceQuotes}
                          edited={briefEdited}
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
                        <QuestionsEditor
                          questions={questions}
                          generatedQuestions={analysis.questions}
                          edited={questionsEdited}
                          onChange={handleQuestionsChange}
                          onReset={resetQuestions}
                          resetKey={analysisVersion}
                        />
                      ) : null}
                    </div>
                  </div>
                </div>

                <ClientReplyBox
                  value={reply}
                  onChange={handleReplyChange}
                  onUpdate={handleUpdateFromReply}
                  error={replyError}
                  status={replyStatus}
                />
              </div>
            ) : (
              <section
                className="grid gap-3 text-sm text-muted sm:grid-cols-3"
                aria-label="How BriefReady works"
              >
                <div className="panel p-4">
                  <p className="font-semibold text-ink">1. Paste the request</p>
                  <p className="mt-1">
                    Use the client&apos;s own words, including the vague ones.
                  </p>
                </div>
                <div className="panel p-4">
                  <p className="font-semibold text-ink">2. Review the split</p>
                  <p className="mt-1">
                    See what is Confirmed, what is Unclear and what is Missing.
                  </p>
                </div>
                <div className="panel p-4">
                  <p className="font-semibold text-ink">
                    3. Send better questions
                  </p>
                  <p className="mt-1">
                    Edit the brief, checklist and questions before you copy
                    them.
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
