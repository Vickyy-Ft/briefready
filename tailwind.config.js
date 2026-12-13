/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Sentinel palette, exposed as semantic tokens.
        canvas: 'rgb(var(--canvas) / <alpha-value>)',
        paper: 'rgb(var(--paper) / <alpha-value>)',
        'paper-2': 'rgb(var(--paper-2) / <alpha-value>)',
        rail: 'rgb(var(--rail) / <alpha-value>)',
        'rail-edge': 'rgb(var(--rail-edge) / <alpha-value>)',
        'rail-hover': 'rgb(var(--rail-hover) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        'ink-2': 'rgb(var(--ink-2) / <alpha-value>)',
        'ink-3': 'rgb(var(--ink-3) / <alpha-value>)',
        'ink-faint': 'rgb(var(--ink-faint) / <alpha-value>)',
        muted: 'rgb(var(--ink-2) / <alpha-value>)',
        line: 'rgb(var(--hairline) / <alpha-value>)',
        hairline: 'rgb(var(--hairline) / <alpha-value>)',
        'hairline-strong': 'rgb(var(--hairline-strong) / <alpha-value>)',
        mark: 'rgb(var(--mark) / <alpha-value>)',
        'mark-text': 'rgb(var(--mark-text) / <alpha-value>)',
        'mark-tint': 'rgb(var(--mark-tint) / <alpha-value>)',
        highlight: 'rgb(var(--highlight) / <alpha-value>)',
        'highlight-tint': 'rgb(var(--highlight-tint) / <alpha-value>)',
        pass: 'rgb(var(--pass) / <alpha-value>)',
        'pass-graphic': 'rgb(var(--pass-graphic) / <alpha-value>)',
        'pass-tint': 'rgb(var(--pass-tint) / <alpha-value>)',
        warn: 'rgb(var(--warn) / <alpha-value>)',

        // Existing semantic names kept so every component inherits the theme.
        surface: 'rgb(var(--paper) / <alpha-value>)',
        raised: 'rgb(var(--paper-2) / <alpha-value>)',
        brand: 'rgb(var(--ink) / <alpha-value>)',
        'brand-strong': 'rgb(var(--ink-2) / <alpha-value>)',
        'brand-text': 'rgb(var(--ink) / <alpha-value>)',
        'on-brand': 'rgb(var(--paper) / <alpha-value>)',
        focus: 'rgb(var(--focus) / <alpha-value>)',
        confirmed: 'rgb(var(--pass) / <alpha-value>)',
        'confirmed-soft': 'rgb(var(--pass-tint) / <alpha-value>)',
        unclear: 'rgb(var(--warn) / <alpha-value>)',
        'unclear-soft': 'rgb(var(--highlight-tint) / <alpha-value>)',
        missing: 'rgb(var(--ink-3) / <alpha-value>)',
        'missing-soft': 'rgb(var(--rail) / <alpha-value>)',
        danger: 'rgb(var(--mark) / <alpha-value>)',
      },
      fontFamily: {
        sans: [
          'Inter',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
        display: ['"Source Serif 4"', 'Georgia', 'Cambria', 'serif'],
        serif: ['"Source Serif 4"', 'Georgia', 'Cambria', 'serif'],
        mono: [
          '"IBM Plex Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Consolas',
          'monospace',
        ],
      },
      borderRadius: {
        panel: '10px',
      },
      boxShadow: {
        sheet: '0 1px 0 0 rgb(var(--hairline) / 1)',
      },
      backgroundImage: {
        'graph-paper':
          'linear-gradient(to right, rgb(var(--grid-line) / 1) 1px, transparent 1px), linear-gradient(to bottom, rgb(var(--grid-line) / 1) 1px, transparent 1px), linear-gradient(to right, rgb(var(--grid-line-strong) / 1) 1px, transparent 1px), linear-gradient(to bottom, rgb(var(--grid-line-strong) / 1) 1px, transparent 1px)',
      },
      backgroundSize: {
        'graph-paper': '24px 24px, 24px 24px, 120px 120px, 120px 120px',
      },
    },
  },
  plugins: [],
};
