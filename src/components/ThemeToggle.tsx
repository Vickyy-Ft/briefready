import { useEffect, useState } from 'react';
import {
  applyTheme,
  readSavedTheme,
  resolveTheme,
  saveTheme,
  type ThemeMode,
} from '../lib/theme';

/** Day-sky illustration (amber-rimmed bright sun behind a crisp white cloud). */
function DayScene({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 40 32"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none absolute right-[4px] top-1/2 h-7 w-9 -translate-y-1/2 transition-all duration-300 ease-out ${
        active ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
      }`}
    >
      {/* Sunbeams */}
      <g fill="#A85806">
        <polygon points="24,1.5 22.3,5 25.7,5" />
        <polygon points="24,20.5 22.3,17 25.7,17" />
        <polygon points="14.5,11 18,9.3 18,12.7" />
        <polygon points="33.5,11 30,9.3 30,12.7" />
        <polygon points="17.3,4.3 20.6,5.8 18.8,7.6" />
        <polygon points="30.7,4.3 29.2,7.6 27.4,5.8" />
        <polygon points="17.3,17.7 18.8,14.4 20.6,16.2" />
        <polygon points="30.7,17.7 27.4,16.2 29.2,14.4" />
      </g>
      {/* Sun disc */}
      <circle
        cx="24"
        cy="11"
        r="5.4"
        fill="#FFF3B0"
        stroke="#B86208"
        strokeWidth="1"
      />
      {/* Cloud silhouette */}
      <path
        d="M8.5 26.5h15.2a4.6 4.6 0 0 0 .4-9.18 6.4 6.4 0 0 0-12.2-1.85A5.3 5.3 0 0 0 8.5 26.5Z"
        fill="#FFFFFF"
        stroke="#C47B16"
        strokeWidth="0.7"
        strokeLinejoin="round"
      />
      <path
        d="M8.6 26.1h15a4.2 4.2 0 0 0 4.2-2.9c-1 .7-2.4 1.1-3.9 1.1H8.6c-1.7 0-3.1-.5-4.1-1.4a4.9 4.9 0 0 0 4.1 3.2Z"
        fill="#FDE8BC"
      />
    </svg>
  );
}

/** Night-sky illustration (pale crescent moon with four-point stars). */
function NightScene({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 40 32"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none absolute left-[4px] top-1/2 h-7 w-9 -translate-y-1/2 transition-all duration-300 ease-out ${
        active ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
      }`}
    >
      {/* Crescent moon */}
      <path
        d="M19.23 8.06A9 9 0 1 0 19.23 23.94A8 8 0 0 1 19.23 8.06Z"
        fill="#FFF078"
      />
      {/* Four-point stars */}
      <path
        d="M23.5 11.8 24.4 14.9 27.5 15.8 24.4 16.7 23.5 19.8 22.6 16.7 19.5 15.8 22.6 14.9 23.5 11.8Z"
        fill="#FFFFFF"
      />
      <path
        d="M19.8 3.2 20.3 5 22.1 5.5 20.3 6 19.8 7.8 19.3 6 17.5 5.5 19.3 5 19.8 3.2Z"
        fill="#F8FAFC"
      />
      <path
        d="M30.5 9.8 31 11.4 32.6 11.9 31 12.4 30.5 14 30 12.4 28.4 11.9 30 11.4 30.5 9.8Z"
        fill="#F8FAFC"
      />
      <path
        d="M21 24.2 21.5 25.9 23.2 26.4 21.5 26.9 21 28.6 20.5 26.9 18.8 26.4 20.5 25.9 21 24.2Z"
        fill="#F8FAFC"
      />
    </svg>
  );
}

/** Top-right sky/night pill switch between Sentinel light and dark themes. */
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

  const isDark = theme === 'dark';
  const next: ThemeMode = isDark ? 'light' : 'dark';
  const label = isDark ? 'Light theme' : 'Dark theme';

  return (
    <button
      type="button"
      className="group relative inline-flex h-11 w-[84px] shrink-0 cursor-pointer items-center rounded-full border-[1.5px] border-[#6E7685] bg-[#F8FAFC] p-[3px] shadow-[0_2px_4px_rgba(17,19,24,0.16)] transition-transform duration-150 hover:border-ink active:scale-[0.98]"
      aria-label={label}
      aria-pressed={isDark}
      title={`Switch to ${next} theme`}
      onClick={() => {
        saveTheme(next);
        setTheme(next);
        window.dispatchEvent(new Event('briefready:theme-change'));
      }}
    >
      <span
        aria-hidden="true"
        className={`relative block h-full w-full overflow-hidden rounded-full transition-colors duration-300 ease-out ${
          isDark
            ? 'bg-gradient-to-b from-[#162C44] via-[#1E3B5C] to-[#2C537D] shadow-[inset_0_2px_5px_rgba(10,18,30,0.52)]'
            : 'bg-gradient-to-b from-[#EBA62D] to-[#F6C868] shadow-[inset_0_2px_4px_rgba(120,66,8,0.22)]'
        }`}
      >
        <DayScene active={!isDark} />
        <NightScene active={isDark} />
        <span
          className={`absolute left-0 top-1/2 block h-[31px] w-[31px] -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_30%_30%,#ffffff_0%,#f1f4f8_65%,#d7dfe9_100%)] shadow-[0_2px_5px_rgba(10,18,36,0.35),inset_0_-1px_2px_rgba(136,149,168,0.45)] transition-transform duration-300 ease-out ${
            isDark ? 'translate-x-[42px]' : 'translate-x-[2px]'
          }`}
        />
      </span>
    </button>
  );
}
