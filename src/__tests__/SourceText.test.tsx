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
    quote: {
      text: 'modern website',
      start: modernStart,
      end: websiteStart + 7,
    },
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
      name: /Confirmed quote in Original request: modern/i,
    });
    const nested = screen.getByRole('button', {
      name: /Unclear quote in Original request: website/i,
    });

    await user.click(nested);
    expect(onSelect).toHaveBeenCalledWith('nested');

    await user.click(outer);
    expect(onSelect).toHaveBeenCalledWith('long');
    expect(screen.getByText(/2 quotes/)).toBeInTheDocument();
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

  it('labels quotes by their own source and keeps both sides visible', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const email = 'Budget is ₹80,000 for the bakery site.';
    const call = 'Budget is ₹1,20,000 for the bakery site.';
    const emailBudgetStart = email.indexOf('₹80,000');
    const callBudgetStart = call.indexOf('₹1,20,000');

    const conflict: Item = {
      id: 'cross-conflict-budget-email',
      label: 'unclear',
      category: 'conflict',
      decisionKey: 'budget',
      title: 'Budget conflict',
      quote: {
        text: '₹1,20,000',
        start: callBudgetStart,
        end: callBudgetStart + '₹1,20,000'.length,
      },
      sourceId: 'call',
      sourceLabel: 'Discovery call',
      relatedSourceQuotes: [
        {
          quote: {
            text: '₹80,000',
            start: emailBudgetStart,
            end: emailBudgetStart + '₹80,000'.length,
          },
          sourceId: 'email',
          sourceLabel: 'Client email',
        },
      ],
      reason: 'The two sources disagree.',
      source: 'rules',
      origin: 'request',
    };

    render(
      <SourceText
        sources={[
          {
            id: 'email',
            label: 'Client email',
            kind: 'email',
            text: email,
          },
          {
            id: 'call',
            label: 'Discovery call',
            kind: 'call',
            text: call,
          },
        ]}
        items={[conflict]}
        selectedId={null}
        onSelect={onSelect}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Sources and quotes' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/2 sources/)).toBeInTheDocument();
    expect(
      screen.getByRole('article', { name: 'Source: Client email' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('article', { name: 'Source: Discovery call' }),
    ).toBeInTheDocument();

    const emailQuote = screen.getByRole('button', {
      name: /Unclear quote \(also cited\) in Client email: ₹80,000/,
    });
    const callQuote = screen.getByRole('button', {
      name: /Unclear quote in Discovery call: ₹1,20,000/,
    });
    expect(emailQuote).toHaveAttribute('data-related', 'true');
    expect(callQuote).toHaveAttribute('data-related', 'false');

    await user.click(emailQuote);
    expect(onSelect).toHaveBeenCalledWith(conflict.id);
  });

  it('keeps a scroll anchor for a conflict that repeats a confirmed range', () => {
    const text = 'Budget is ₹1,20,000 for the site.';
    const start = text.indexOf('₹1,20,000');
    const quote = {
      text: '₹1,20,000',
      start,
      end: start + '₹1,20,000'.length,
    };
    const source = {
      id: 'call',
      label: 'Discovery call',
      kind: 'call' as const,
      text,
    };
    const confirmed: Item = {
      id: 'confirmed-budget',
      label: 'confirmed',
      category: 'budget',
      decisionKey: 'budget',
      title: 'Budget',
      quote,
      sourceId: 'call',
      sourceLabel: 'Discovery call',
      reason: 'The request gives a budget figure.',
      source: 'rules',
      origin: 'request',
    };
    const conflict: Item = {
      id: 'cross-conflict-budget',
      label: 'unclear',
      category: 'conflict',
      decisionKey: 'budget',
      title: 'Budget conflict',
      quote,
      sourceId: 'call',
      sourceLabel: 'Discovery call',
      reason: 'The two sources disagree.',
      source: 'rules',
      origin: 'request',
    };

    render(
      <SourceText
        sources={[source]}
        items={[confirmed, conflict]}
        selectedId={null}
        onSelect={() => undefined}
      />,
    );

    expect(document.getElementById('source-confirmed-budget')).not.toBeNull();
    expect(
      document.getElementById('source-cross-conflict-budget'),
    ).not.toBeNull();
  });

  it('uses the request-and-reply heading for a reply source pair', () => {
    const requestText = 'Build a website.';
    const replyText = 'Budget is ₹40,000.';
    render(
      <SourceText
        sources={[
          {
            id: 'request',
            label: 'Client request',
            kind: 'email',
            text: requestText,
          },
          {
            id: 'reply',
            label: 'Client reply',
            kind: 'reply',
            text: replyText,
          },
        ]}
        items={[]}
        selectedId={null}
        onSelect={() => undefined}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Request and client reply' }),
    ).toBeInTheDocument();
    expect(screen.getByText('2 sources · 0 quotes')).toBeInTheDocument();
    expect(
      screen.getByRole('article', { name: 'Source: Client reply' }),
    ).toBeInTheDocument();
  });
});
