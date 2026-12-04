import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from './clipboard';

const originalClipboard = Object.getOwnPropertyDescriptor(
  navigator,
  'clipboard',
);
const originalExecCommand = Object.getOwnPropertyDescriptor(
  document,
  'execCommand',
);

function setClipboard(value: unknown): void {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value,
  });
}

function setExecCommand(value: unknown): void {
  Object.defineProperty(document, 'execCommand', {
    configurable: true,
    value,
  });
}

afterEach(() => {
  if (originalClipboard) {
    Object.defineProperty(navigator, 'clipboard', originalClipboard);
  } else {
    setClipboard(undefined);
  }
  if (originalExecCommand) {
    Object.defineProperty(document, 'execCommand', originalExecCommand);
  } else {
    setExecCommand(undefined);
  }
  vi.restoreAllMocks();
});

describe('copyText', () => {
  it('uses the Clipboard API when it succeeds', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });

    await expect(copyText('hello')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');
  });

  it('falls back to execCommand when the Clipboard API rejects', async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('denied')) });
    const execCommand = vi.fn(() => true);
    setExecCommand(execCommand);

    await expect(copyText('fallback text')).resolves.toBe(true);
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea.clipboard-fallback')).toBeNull();
  });

  it('falls back when the Clipboard API is unavailable', async () => {
    setClipboard(undefined);
    setExecCommand(vi.fn(() => true));

    await expect(copyText('legacy text')).resolves.toBe(true);
  });

  it('returns false when both clipboard paths fail', async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('denied')) });
    setExecCommand(vi.fn(() => false));

    await expect(copyText('cannot copy')).resolves.toBe(false);
    expect(document.querySelector('textarea.clipboard-fallback')).toBeNull();
  });

  it('returns false when execCommand throws', async () => {
    setClipboard(undefined);
    setExecCommand(
      vi.fn(() => {
        throw new Error('not supported');
      }),
    );

    await expect(copyText('cannot copy')).resolves.toBe(false);
  });
});
