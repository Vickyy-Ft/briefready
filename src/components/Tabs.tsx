import { useRef } from 'react';
import type { KeyboardEvent } from 'react';

export type TabKey = 'review' | 'brief' | 'checklist' | 'questions' | 'prompt';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'review', label: 'Review' },
  { key: 'brief', label: 'Brief' },
  { key: 'checklist', label: 'Checklist' },
  { key: 'questions', label: 'Questions' },
  { key: 'prompt', label: 'Prompt' },
];

interface TabsProps {
  active: TabKey;
  onChange: (tab: TabKey) => void;
}

export function Tabs({ active, onChange }: TabsProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function focusTab(index: number): void {
    const tab = TABS[index];
    if (!tab) return;
    onChange(tab.key);
    refs.current[index]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const currentIndex = TABS.findIndex((tab) => tab.key === active);
    const index = currentIndex === -1 ? 0 : currentIndex;

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusTab((index + 1) % TABS.length);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusTab((index - 1 + TABS.length) % TABS.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusTab(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusTab(TABS.length - 1);
    }
  }

  return (
    <div
      className="flex flex-wrap border-b border-line"
      role="tablist"
      aria-label="Results views"
      onKeyDown={handleKeyDown}
    >
      {TABS.map((tab, index) => {
        const selected = active === tab.key;
        return (
          <button
            key={tab.key}
            ref={(element) => {
              refs.current[index] = element;
            }}
            id={`tab-${tab.key}`}
            type="button"
            role="tab"
            className={tab.key === 'prompt' ? 'tab ml-auto text-muted' : 'tab'}
            title={tab.key === 'prompt' ? 'Optional developer tool' : undefined}
            aria-selected={selected}
            aria-controls={selected ? `panel-${tab.key}` : undefined}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.key)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
