import { useEffect, useState } from 'react';
import {
  applyTheme,
  readSavedTheme,
  resolveTheme,
  saveTheme,
  type ThemeMode,
} from '../lib/theme';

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
      className="btn btn-secondary px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em]"
      aria-pressed={theme === 'dark'}
      title={`Switch to ${next} theme`}
      onClick={() => {
        saveTheme(next);
        setTheme(next);
        window.dispatchEvent(new Event('briefready:theme-change'));
      }}
    >
      <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
      <span>{label}</span>
    </button>
  );
}
