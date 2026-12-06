import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SourceText } from '../components/SourceText';
import type { Item } from '../engine';

const input = 'Build a modern website quickly';
const modernStart = input.indexOf('modern');
const websiteStart = input.indexOf('website');

const items: Item[] = [
  {
    id: 'long',
    label: 'confirmed',
    category: 'deliverable',
    title: 'Website',
    quote: { text: 'modern website', start: modernStart, end: websiteStart + 7 },
    reason: 'reason',
    source: 'rules',
    origin: 'request',
  },
  {
    id: 'nested',
    label: 'unclear',
    category: 'feature',
    title: 'Feature',
    quote: { text: 'website', start: websiteStart, end: websiteStart + 7 },
    reason: 'reason',
    source: 'rules',
    origin: 'request',
  },
];

describe('SourceText', () => {
  it('keeps a nested quote selectable inside a longer quote', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(
      <SourceText
        input={input}
        items={items}
        selectedId={null}
        onSelect={onSelect}
      />,
    );

    const outer = screen.getByRole('button', {
      name: /Confirmed quote: modern/i,
    });
    const nested = screen.getByRole('button', {
      name: /Unclear quote: website/i,
    });

    await user.click(nested);
    expect(onSelect).toHaveBeenCalledWith('nested');

    await user.click(outer);
    expect(onSelect).toHaveBeenCalledWith('long');
    expect(screen.getByText(/2 highlighted quotes/)).toBeInTheDocument();
  });
});
