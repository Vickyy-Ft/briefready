import { useRef, useState } from 'react';
import {
  analyze,
  generateBrief,
  type Analysis,
  type ChecklistRow,
  type Question,
} from './engine';
import { BriefEditor } from './components/BriefEditor';
import { ChecklistEditor } from './components/ChecklistEditor';
import { EXAMPLE_REQUEST, InputPanel } from './components/InputPanel';
import { PrivacyNote } from './components/PrivacyNote';
import { QuestionsEditor } from './components/QuestionsEditor';
import { ReviewList } from './components/ReviewList';
import { SourceText } from './components/SourceText';
import { SummaryBar, type ReviewFilter } from './components/SummaryBar';
import { Tabs, type TabKey } from './components/Tabs';

const MAX_LENGTH = 6_000;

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
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const generatedBrief = analysis
    ? generateBrief(analysis.items, { showSourceQuotes })
    : '';

  function clearResults(): void {
    setAnalysis(null);
    setBrief('');
    setChecklist([]);
    setQuestions([]);
    setShowSourceQuotes(false);
    setFilter('all');
    setActiveTab('review');
    setSelectedId(null);
  }

  function handleAnalyse(): void {
    if (input.trim().length === 0) {
      setInputError('Paste a client request before analysing.');
      textareaRef.current?.focus();
      return;
    }

    if (input.length > MAX_LENGTH) {
      setInputError(
        `The request is too long. Keep it to ${MAX_LENGTH.toLocaleString(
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
    setFilter('all');
    setSelectedId(null);
    setActiveTab('review');
    setInputError('');
    setAnalysisVersion((version) => version + 1);
  }

  function handleTryExample(): void {
    setInput(EXAMPLE_REQUEST);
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

  function handleToggleSourceQuotes(value: boolean): void {
    setShowSourceQuotes(value);
    if (analysis) {
      setBrief(generateBrief(analysis.items, { showSourceQuotes: value }));
    }
  }

  return (
    <div className="min-h-screen">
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
          />

          {analysis ? (
            <div id="results" className="grid gap-5">
              <SummaryBar
                analysis={analysis}
                filter={filter}
                onFilter={setFilter}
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
                        onBriefChange={setBrief}
                        onToggleSourceQuotes={handleToggleSourceQuotes}
                        onReset={() => setBrief(generatedBrief)}
                      />
                    ) : null}

                    {activeTab === 'checklist' ? (
                      <ChecklistEditor
                        rows={checklist}
                        onChange={setChecklist}
                      />
                    ) : null}

                    {activeTab === 'questions' ? (
                      <QuestionsEditor
                        questions={questions}
                        onChange={setQuestions}
                        resetKey={analysisVersion}
                      />
                    ) : null}
                  </div>
                </div>
              </div>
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
                  Edit the brief, checklist and questions before you copy them.
                </p>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
