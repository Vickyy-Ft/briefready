import { useState } from 'react';
import { copyText } from '../lib/clipboard';

type Variant = 'primary' | 'secondary' | 'ghost';

const VARIANT_CLASS: Record<Variant, string> = {
  primary: 'btn btn-primary',
  secondary: 'btn btn-secondary',
  ghost: 'btn btn-ghost',
};

interface CopyButtonProps {
  text: string;
  label: string;
  variant?: Variant;
  className?: string;
  disabled?: boolean;
}

/**
 * Copy with a visible aria-live confirmation. If the Clipboard API and the
 * legacy path both fail, the message tells the user to copy manually.
 */
export function CopyButton({
  text,
  label,
  variant = 'secondary',
  className = '',
  disabled = false,
}: CopyButtonProps) {
  const [message, setMessage] = useState('');

  async function handleCopy(): Promise<void> {
    const copied = await copyText(text);
    setMessage(
      copied ? 'Copied.' : 'Copy failed. Select the text and copy it manually.',
    );
  }

  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <button
        type="button"
        className={VARIANT_CLASS[variant]}
        disabled={disabled}
        onClick={() => {
          void handleCopy();
        }}
      >
        {label}
      </button>
      <span
        className="text-xs font-medium text-muted"
        role="status"
        aria-live="polite"
      >
        {message}
      </span>
    </span>
  );
}
