import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

/**
 * Node 22 exposes an unavailable experimental localStorage that can shadow the
 * jsdom implementation. Provide a deterministic in-memory Storage for tests.
 */
class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, String(value));
  }
}

for (const name of ['localStorage', 'sessionStorage'] as const) {
  const current = Object.getOwnPropertyDescriptor(window, name);
  if (!current?.value) {
    Object.defineProperty(window, name, {
      configurable: true,
      value: new MemoryStorage(),
    });
  }
}

afterEach(() => {
  cleanup();
  if (typeof document !== 'undefined') {
    delete document.documentElement.dataset.theme;
  }
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.clear();
    window.sessionStorage?.clear();
  } catch {
    // Some suites run without a browser storage implementation.
  }
});

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn();
}

if (!window.matchMedia) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}
