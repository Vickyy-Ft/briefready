/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: 'rgb(var(--paper) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        raised: 'rgb(var(--raised) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        brand: 'rgb(var(--brand) / <alpha-value>)',
        'brand-strong': 'rgb(var(--brand-strong) / <alpha-value>)',
        'brand-text': 'rgb(var(--brand-text) / <alpha-value>)',
        'on-brand': 'rgb(var(--on-brand) / <alpha-value>)',
        focus: 'rgb(var(--focus) / <alpha-value>)',
        confirmed: 'rgb(var(--confirmed) / <alpha-value>)',
        'confirmed-soft': 'rgb(var(--confirmed-soft) / <alpha-value>)',
        unclear: 'rgb(var(--unclear) / <alpha-value>)',
        'unclear-soft': 'rgb(var(--unclear-soft) / <alpha-value>)',
        missing: 'rgb(var(--missing) / <alpha-value>)',
        'missing-soft': 'rgb(var(--missing-soft) / <alpha-value>)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
      },
      fontFamily: {
        display: ['Georgia', 'Cambria', '"Times New Roman"', 'serif'],
        sans: [
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
      },
      boxShadow: {
        sheet: '0 1px 0 0 rgb(var(--line) / 1)',
      },
    },
  },
  plugins: [],
};
