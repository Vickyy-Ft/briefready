import { render, screen, within } from '@testing-library/react';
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

  it('shows only the legend entries that apply to the current result', () => {
    const { rerender } = render(
      <SourceText
        input={input}
        items={[items[0]!]}
        selectedId={null}
        onSelect={() => undefined}
      />,
    );

    let legend = screen.getByRole('group', { name: 'Highlight legend' });
    expect(within(legend).getByText('Confirmed')).toBeInTheDocument();
    expect(within(legend).queryByText('Unclear')).not.toBeInTheDocument();
    expect(
      within(legend).queryByText('Also cited by a conflict'),
    ).not.toBeInTheDocument();

    rerender(
      <SourceText
        input={input}
        items={[items[1]!]}
        selectedId={null}
        onSelect={() => undefined}
      />,
    );

    legend = screen.getByRole('group', { name: 'Highlight legend' });
    expect(within(legend).queryByText('Confirmed')).not.toBeInTheDocument();
    expect(within(legend).getByText('Unclear')).toBeInTheDocument();
  });

  it('shows the conflict legend only when a conflict item exists', () => {
    const conflictInput = 'Build a website. No login.';
    const websiteStart = conflictInput.indexOf('website');
    const noLoginStart = conflictInput.indexOf('No login');
    const conflictItem: Item = {
      id: 'conflict',
      label: 'unclear',
      category: 'conflict',
      title: 'Conflict',
      quote: {
        text: 'website',
        start: websiteStart,
        end: websiteStart + 'website'.length,
      },
      relatedQuotes: [
        {
          text: 'No login',
          start: noLoginStart,
          end: noLoginStart + 'No login'.length,
        },
      ],
      reason: 'The request conflicts with itself.',
      source: 'rules',
      origin: 'request',
    };

    const { rerender } = render(
      <SourceText
        input={conflictInput}
        items={[conflictItem]}
        selectedId={null}
        onSelect={() => undefined}
      />,
    );

    const legend = screen.getByRole('group', { name: 'Highlight legend' });
    expect(
      within(legend).getByText('Also cited by a conflict'),
    ).toBeInTheDocument();
    expect(within(legend).queryByText('Confirmed')).not.toBeInTheDocument();
    expect(within(legend).getByText('Unclear')).toBeInTheDocument();

    rerender(
      <SourceText
        input={conflictInput}
        items={[]}
        selectedId={null}
        onSelect={() => undefined}
      />,
    );

    expect(
      screen.queryByRole('group', { name: 'Highlight legend' }),
    ).not.toBeInTheDocument();
  });
});
