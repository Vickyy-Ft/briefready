import { useEffect, useState } from 'react';
import {
  applyTheme,
  readSavedTheme,
  resolveTheme,
  saveTheme,
  type ThemeMode,
} from '../lib/theme';

/** Inline sun or moon glyph scaled to match standard `.btn` typography. */
function ThemeIcon({ mode }: { mode: ThemeMode }) {
  if (mode === 'dark') {
    return (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-4 w-4 shrink-0"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>
    );
  }

  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-4 w-4 shrink-0"
    >
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

/** Top-right button that switches between Sentinel light and dark themes. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeMode>(() => resolveTheme());

  useEffect(() => {
    const saved = readSavedTheme();
    applyTheme(saved);
    setTheme(resolveTheme(saved));

    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = (): void => {
      if (!readSavedTheme()) {
        setTheme(media.matches ? 'dark' : 'light');
      }
    };
    const onThemeReset = (): void => {
      const current = readSavedTheme();
      applyTheme(current);
      setTheme(resolveTheme(current));
    };

    media.addEventListener?.('change', onSystemChange);
    window.addEventListener('briefready:theme-change', onThemeReset);
    return () => {
      media.removeEventListener?.('change', onSystemChange);
      window.removeEventListener('briefready:theme-change', onThemeReset);
    };
  }, []);

  const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
  const label = theme === 'dark' ? 'Light theme' : 'Dark theme';

  return (
    <button
      type="button"
      className="btn btn-secondary shrink-0 px-3.5 py-2 shadow-[0_2px_0_rgb(var(--ink))] active:translate-y-[1px] active:shadow-none"
      aria-pressed={theme === 'dark'}
      title={`Switch to ${next} theme`}
      onClick={() => {
        saveTheme(next);
        setTheme(next);
        window.dispatchEvent(new Event('briefready:theme-change'));
      }}
    >
      <ThemeIcon mode={theme} />
      <span>{label}</span>
    </button>
  );
}
