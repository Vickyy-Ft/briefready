import {
  THEME_KEY,
  readSavedTheme,
  writeSavedTheme,
  type ThemePreference,
} from '../workspace/storage';

export { THEME_KEY, readSavedTheme };
export type ThemeMode = ThemePreference;

export function systemTheme(): ThemeMode {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

export function resolveTheme(saved = readSavedTheme()): ThemeMode {
  return saved ?? systemTheme();
}

export function applyTheme(theme: ThemeMode | null): void {
  if (typeof document === 'undefined') return;
  if (theme) {
    document.documentElement.dataset.theme = theme;
  } else {
    delete document.documentElement.dataset.theme;
  }
}

export function saveTheme(theme: ThemeMode | null): void {
  applyTheme(theme);
  writeSavedTheme(theme);
}
