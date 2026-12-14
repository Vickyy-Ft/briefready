import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import {
  activeWorkspace,
  latestVersion,
  loadWorkspaceStore,
  WORKSPACE_KEY,
} from '../workspace/storage';

const EXAMPLE = 'Build a modern website quickly';

function analyseExample(): void {
  fireEvent.change(screen.getByLabelText('Client request'), {
    target: { value: EXAMPLE },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Analyse' }));
}

function setupUser(): {
  user: ReturnType<typeof userEvent.setup>;
  writeText: ReturnType<typeof vi.fn>;
} {
  const user = userEvent.setup();
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
  return { user, writeText };
}

describe('BriefReady app', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows an inline error for an empty request', async () => {
    const { user } = setupUser();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Analyse' }));

    expect(
      screen.getByText('Paste a client request before analysing.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Paste a client request before analysing.',
    );
  });

  it('rejects a whitespace-only request without analysing it', async () => {
    const { user } = setupUser();
    render(<App />);

    fireEvent.change(screen.getByLabelText('Client request'), {
      target: { value: '   \n\t  ' },
    });
    await user.click(screen.getByRole('button', { name: 'Analyse' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Paste a client request before analysing.',
    );
    expect(
      screen.queryByRole('tab', { name: 'Review' }),
    ).not.toBeInTheDocument();
  });

  it('shows the BriefReady logo in the header', () => {
    render(<App />);

    const logo = document.querySelector('img[src="/briefready-logo.jpg"]');
    expect(logo).toHaveAttribute('width', '44');
    expect(logo).toHaveAttribute('height', '44');
    expect(logo).toHaveAttribute('aria-hidden', 'true');
  });

  it('loads the example, analyses it and shows the expected counts', async () => {
    const { user } = setupUser();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Try example' }));
    expect(screen.getByLabelText('Client request')).toHaveValue(EXAMPLE);

    await user.click(screen.getByRole('button', { name: 'Analyse' }));

    expect(
      screen.getByText('1 Confirmed, 2 Unclear, 8 Missing'),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Review' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(
      screen.getByRole('region', { name: 'Client request' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/modern/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/quickly/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Show quote in source').length).toBeGreaterThan(
      0,
    );
  });

  it('shows decision-specific missing text with a No quote tag', () => {
    render(<App />);
    analyseExample();

    expect(
      screen.getByText('Not stated: which pages or screens are needed.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Not stated: what the product must do.'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('No quote').length).toBeGreaterThan(0);
    expect(
      screen.queryByText('No quote. The request does not answer this point.'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('The request does not say this.'),
    ).not.toBeInTheDocument();
  });

  it('loads another example and shows changing decision coverage', async () => {
    const { user } = setupUser();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Bakery store' }));
    expect(
      (screen.getByLabelText('Client request') as HTMLTextAreaElement).value,
    ).toContain('online store');
    await user.click(screen.getByRole('button', { name: 'Analyse' }));

    expect(screen.getByText('2 of 10 settled')).toBeInTheDocument();
    expect(screen.getByText('2 settled')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Detailed brief' }));
    await user.click(screen.getByRole('button', { name: 'Analyse' }));

    expect(screen.getByText('10 of 10 settled')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Every tracked decision is settled. No client questions are needed.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Open questions' }),
    ).not.toBeInTheDocument();
  });

  it('opens the questions tab from the decision coverage panel', async () => {
    const { user } = setupUser();
    render(<App />);
    analyseExample();

    expect(screen.getByText('0 of 10 settled')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open questions' }));

    expect(screen.getByRole('tab', { name: 'Questions' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('filters the review and links a source highlight to its card', async () => {
    const { user } = setupUser();
    render(<App />);
    analyseExample();

    await user.click(screen.getByRole('button', { name: 'Unclear 2' }));
    expect(screen.getByText(/2 items shown/)).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', {
        name: /Confirmed quote in Client request: website/i,
      }),
    );

    const card = screen.getByText('Website').closest('li');
    expect(card).toHaveAttribute('data-selected', 'true');
  });

  it('edits the brief, copies it and resets to the generated version', async () => {
    const { user, writeText } = setupUser();
    render(<App />);
    analyseExample();

    await user.click(screen.getByRole('tab', { name: 'Brief' }));
    const editor = screen.getByLabelText('Brief (editable Markdown)');
    const generated = (editor as HTMLTextAreaElement).value;
    expect(generated).toContain('# Project brief (draft)');

    fireEvent.change(editor, { target: { value: 'My edited brief.' } });
    expect(editor).toHaveValue('My edited brief.');

    await user.click(screen.getByRole('button', { name: 'Copy brief' }));
    expect(writeText).toHaveBeenCalledWith('My edited brief.');
    expect(screen.getByText('Copied.')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Reset to generated' }),
    );
    expect(editor).toHaveValue(generated);
  });

  it('regenerates the brief when source quotes are toggled', async () => {
    const { user } = setupUser();
    render(<App />);
    analyseExample();

    await user.click(screen.getByRole('tab', { name: 'Brief' }));
    const editor = screen.getByLabelText(
      'Brief (editable Markdown)',
    ) as HTMLTextAreaElement;
    expect(editor.value).not.toContain('(from request:');

    await user.click(screen.getByLabelText('Show source quotes'));
    expect(editor.value).toContain('(from request:');

    await user.click(screen.getByLabelText('Show source quotes'));
    expect(editor.value).not.toContain('(from request:');
  });

  it('preserves an edited brief when source quotes are toggled', async () => {
    const { user } = setupUser();
    render(<App />);
    analyseExample();

    await user.click(screen.getByRole('tab', { name: 'Brief' }));
    const editor = screen.getByLabelText(
      'Brief (editable Markdown)',
    ) as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: 'My edited brief.' } });

    await user.click(screen.getByLabelText('Show source quotes'));
    expect(editor.value).toBe('My edited brief.');
    expect(
      screen.getByText(/Your edits are kept when the request changes/),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Reset to generated' }),
    );
    expect(editor.value).toContain('(from request:');
  });

  it('rejects an over-limit request without truncating it', async () => {
    const { user } = setupUser();
    render(<App />);

    const request = screen.getByLabelText('Client request');
    const long = 'a'.repeat(6_001);
    fireEvent.change(request, { target: { value: long } });

    expect(request).toHaveValue(long);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'You are 1 character over the limit.',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Nothing was cut off.');

    await user.click(screen.getByRole('button', { name: 'Analyse' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The request is too long.',
    );
  });

  it('keeps edited checklist and question state when a reply updates the review', async () => {
    const { user } = setupUser();
    render(<App />);
    analyseExample();

    await user.click(screen.getByRole('tab', { name: 'Checklist' }));
    fireEvent.change(screen.getByLabelText('Checklist item 1'), {
      target: { value: 'My checklist row' },
    });
    await user.click(screen.getAllByLabelText('Done')[0] as HTMLElement);

    await user.click(screen.getByRole('tab', { name: 'Questions' }));
    const question = screen.getAllByLabelText(
      /Question \d+ text/,
    )[0] as HTMLTextAreaElement;
    fireEvent.change(question, { target: { value: 'My question?' } });

    const reply = screen.getByLabelText("Paste the client's reply");
    fireEvent.change(reply, {
      target: {
        value:
          'The deadline is 15 March 2027. Budget is ₹40,000. Pages: Home, About, Contact. We will send the photos.',
      },
    });
    await user.click(screen.getByRole('button', { name: 'Update brief' }));

    expect(
      screen.getByText(/Your edited outputs were kept/),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Checklist' }));
    expect(screen.getByLabelText('Checklist item 1')).toHaveValue(
      'My checklist row',
    );
    expect(screen.getAllByLabelText('Done')[0]).toBeChecked();

    await user.click(screen.getByRole('tab', { name: 'Questions' }));
    expect(screen.getAllByLabelText(/Question \d+ text/)[0]).toHaveValue(
      'My question?',
    );
  });

  it('edits, adds, deletes and copies checklist rows', async () => {
    const { user, writeText } = setupUser();
    render(<App />);
    analyseExample();

    await user.click(screen.getByRole('tab', { name: 'Checklist' }));

    const firstItem = screen.getByLabelText('Checklist item 1');
    fireEvent.change(firstItem, { target: { value: 'Edited checklist row' } });

    await user.click(screen.getByRole('button', { name: 'Add row' }));
    expect(screen.getAllByLabelText(/Checklist item \d+/)).toHaveLength(12);

    await user.click(screen.getByRole('button', { name: 'Copy as Markdown' }));
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining('Edited checklist row'),
    );

    await user.click(
      screen.getByRole('button', { name: 'Delete checklist item 12' }),
    );
    expect(screen.getAllByLabelText(/Checklist item \d+/)).toHaveLength(11);
  });

  it('shows three questions first, then the rest, and copies top or selected messages', async () => {
    const { user, writeText } = setupUser();
    render(<App />);
    analyseExample();

    await user.click(screen.getByRole('tab', { name: 'Questions' }));

    expect(screen.getAllByLabelText(/Question \d+ text/)).toHaveLength(3);
    expect(
      screen.getByRole('button', { name: 'Show 7 more' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show 7 more' }));
    expect(screen.getAllByLabelText(/Question \d+ text/)).toHaveLength(10);

    await user.click(
      screen.getByRole('button', { name: 'Copy top questions' }),
    );
    const topCall = writeText.mock.calls.at(-1)?.[0] as string;
    expect(topCall).toContain('1.');
    expect(topCall).toContain('3.');
    expect(topCall).not.toContain('4.');

    await user.click(
      screen.getByRole('button', { name: 'Copy selected as message' }),
    );
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining('You wrote "modern"'),
    );

    const firstQuestion = screen.getAllByLabelText(
      /Question \d+ text/,
    )[0] as HTMLTextAreaElement;
    const firstQuestionText = firstQuestion.value;
    fireEvent.change(firstQuestion, {
      target: { value: 'a'.repeat(305) },
    });
    expect(
      screen.getByText(
        /Over the 300-character limit for client links\. Shorten this question before sharing\./,
      ),
    ).toBeInTheDocument();
    fireEvent.change(firstQuestion, {
      target: { value: firstQuestionText },
    });
    const include = screen.getAllByLabelText('Include in the message')[0];
    if (!include) throw new Error('No include control found.');
    await user.click(include);

    await user.click(
      screen.getByRole('button', { name: 'Copy selected as message' }),
    );
    const lastCall = writeText.mock.calls.at(-1);
    expect(lastCall?.[0]).not.toContain(firstQuestionText);
  });

  it('updates the brief and badges items from a client reply', async () => {
    const { user } = setupUser();
    render(<App />);
    analyseExample();

    const reply = screen.getByLabelText("Paste the client's reply");
    fireEvent.change(reply, {
      target: {
        value:
          'The deadline is 15 March 2027. Budget is ₹40,000. Pages: Home, About, Contact. We will send the photos.',
      },
    });
    await user.click(screen.getByRole('button', { name: 'Update brief' }));

    expect(screen.getByRole('tab', { name: 'Brief' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const updatedBrief = screen.getByLabelText(
      'Brief (editable Markdown)',
    ) as HTMLTextAreaElement;
    expect(updatedBrief.value).toContain('15 March');
    expect(
      screen.getByText('Brief updated from the client reply.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Review' }));
    expect(
      screen.getAllByText('Updated from client reply').length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryByRole('button', { name: /Unclear quote: quickly/i }),
    ).not.toBeInTheDocument();
  });

  it('shows an inline error for an empty client reply', async () => {
    const { user } = setupUser();
    render(<App />);
    analyseExample();

    await user.click(screen.getByRole('button', { name: 'Update brief' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Paste the client reply before updating.',
    );
  });

  it('downloads an export and opens the print dialog', async () => {
    const { user } = setupUser();
    const createObjectURL = vi.fn(() => 'blob:briefready');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURL,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const printSpy = vi
      .spyOn(window, 'print')
      .mockImplementation(() => undefined);

    render(<App />);
    analyseExample();

    fireEvent.click(screen.getByText('Export'));
    expect(
      screen.getByRole('button', { name: 'Everything (.md)' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Brief (.md)' }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:briefready');

    fireEvent.click(screen.getByText('Export'));
    await user.click(
      screen.getByRole('button', { name: 'Print / Save as PDF' }),
    );
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it('shows a manual-copy fallback when both clipboard paths fail', async () => {
    const { user } = setupUser();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn(() => false),
    });

    render(<App />);
    analyseExample();
    await user.click(screen.getByRole('tab', { name: 'Brief' }));
    await user.click(screen.getByRole('button', { name: 'Copy brief' }));

    expect(
      await screen.findByText(
        'Copy failed. Select the text and copy it manually.',
      ),
    ).toBeInTheDocument();
  });

  it('keeps AI assist off by default and shows the exact notice', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { user } = setupUser();
    render(<App />);

    expect(screen.getByLabelText('AI assist')).not.toBeChecked();
    expect(
      screen.getByText(
        'Your request text will be sent to an AI provider for analysis. Leave this off to keep everything in your browser.',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try example' }));
    await user.click(screen.getByRole('button', { name: 'Analyse' }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      screen.getByText('1 Confirmed, 2 Unclear, 8 Missing'),
    ).toBeInTheDocument();
  });

  it('changes the privacy line when AI assist is toggled', async () => {
    const { user } = setupUser();
    render(<App />);

    expect(
      screen.getByText(
        /Analysis runs locally and drafts are saved in this browser\./,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        'AI assist is on: your text is sent to an AI provider to be analysed.',
      ),
    ).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('AI assist'));

    expect(
      screen.getByText(
        /AI assist is on: your text is sent to an AI provider to be analysed\./,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        /Analysis runs locally and drafts are saved in this browser\./,
      ),
    ).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('AI assist'));

    expect(
      screen.getByText(
        /Analysis runs locally and drafts are saved in this browser\./,
      ),
    ).toBeInTheDocument();
  });

  it('merges AI suggestions when assist is enabled', async () => {
    const fetchMock = vi.fn(async () => {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          items: [
            {
              label: 'confirmed',
              category: 'deliverable',
              quote: 'bakery',
              reason: 'The client names the business.',
            },
          ],
        }),
      } as Response;
    });
    vi.stubGlobal('fetch', fetchMock);
    const { user } = setupUser();
    render(<App />);

    fireEvent.change(screen.getByLabelText('Client request'), {
      target: { value: 'Build a website for a bakery.' },
    });
    await user.click(screen.getByLabelText('AI assist'));
    expect(screen.getByLabelText('AI assist')).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Analyse' }));

    expect(
      await screen.findByText(/AI assist added suggestions/),
    ).toBeInTheDocument();
    expect(screen.getByText('AI-suggested')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/analyze',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('announces the AI loading state while the request is in flight', async () => {
    let resolveFetch!: (value: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve;
          }),
      ),
    );
    const { user } = setupUser();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Try example' }));
    await user.click(screen.getByLabelText('AI assist'));
    await user.click(screen.getByRole('button', { name: 'Analyse' }));

    const loading = await screen.findByText(
      'AI assist is analysing the request...',
    );
    expect(loading).toHaveAttribute('aria-busy', 'true');

    resolveFetch({
      ok: true,
      status: 200,
      json: async () => ({ items: [] }),
    } as Response);

    expect(
      await screen.findByText(/AI assist found no extra details/),
    ).toBeInTheDocument();
  });

  it('falls back to the rules result when AI assist fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Network down');
      }),
    );
    const { user } = setupUser();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Try example' }));
    await user.click(screen.getByLabelText('AI assist'));
    await user.click(screen.getByRole('button', { name: 'Analyse' }));

    const failure = await screen.findByText(
      'AI assist was unavailable. Showing the rules-only result.',
    );
    expect(failure).toHaveAttribute('role', 'status');
    expect(
      screen.getByText('1 Confirmed, 2 Unclear, 8 Missing'),
    ).toBeInTheDocument();
    expect(screen.queryByText('AI-suggested')).not.toBeInTheDocument();
  });

  it('supports arrow-key tab navigation', async () => {
    const { user } = setupUser();
    render(<App />);
    analyseExample();

    const review = screen.getByRole('tab', { name: 'Review' });
    review.focus();
    await user.keyboard('{ArrowRight}');

    expect(screen.getByRole('tab', { name: 'Brief' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tab', { name: 'Brief' })).toHaveFocus();

    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Prompt' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('clears the request and all results', async () => {
    const { user } = setupUser();
    render(<App />);
    analyseExample();

    await user.click(screen.getByRole('button', { name: 'Clear' }));

    expect(screen.getByLabelText('Client request')).toHaveValue('');
    expect(
      screen.queryByText('1 Confirmed, 2 Unclear, 8 Missing'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('tab', { name: 'Review' }),
    ).not.toBeInTheDocument();
  });

  it('keeps text as plain content, not markup', async () => {
    render(<App />);
    const markup = 'Build a website <img src=x onerror="alert(1)">';
    fireEvent.change(screen.getByLabelText('Client request'), {
      target: { value: markup },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Analyse' }));

    const sourcePanel = screen.getByRole('region', {
      name: 'Client request',
    });
    expect(sourcePanel.querySelector('img')).toBeNull();
    expect(sourcePanel.textContent).toContain(markup);
    expect(document.querySelector('main img')).toBeNull();

    const card = screen.getByText('Website').closest('li');
    expect(card).not.toBeNull();
    expect(within(card as HTMLElement).queryByRole('img')).toBeNull();
  });

  it('analyses labelled sources and shows both sides of a contradiction', async () => {
    const { user } = setupUser();
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Conflicting sources' }),
    );

    expect(
      (screen.getByLabelText('Client email text') as HTMLTextAreaElement).value,
    ).toContain('5-page website');
    expect(
      (screen.getByLabelText('Discovery call text') as HTMLTextAreaElement)
        .value,
    ).toContain('8-page site');

    await user.click(screen.getByRole('button', { name: 'Analyse' }));

    expect(screen.getByText('Budget conflict')).toBeInTheDocument();
    expect(
      screen.getByRole('article', { name: 'Source: Client email' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('article', { name: 'Source: Discovery call' }),
    ).toBeInTheDocument();

    const card = screen.getByText('Budget conflict').closest('li');
    expect(card).not.toBeNull();
    expect(
      within(card as HTMLElement).getByText('The other side'),
    ).toBeInTheDocument();
    expect(
      within(card as HTMLElement).getByText('Client email'),
    ).toBeInTheDocument();
    expect(
      within(card as HTMLElement).getByText('Discovery call'),
    ).toBeInTheDocument();
    expect(
      within(card as HTMLElement).getByText('Contradiction'),
    ).toBeInTheDocument();
  });

  it('warns that source text changed and re-analyses on request', async () => {
    const { user } = setupUser();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Try example' }));
    await user.click(screen.getByRole('button', { name: 'Analyse' }));

    fireEvent.change(screen.getByRole('textbox', { name: 'Client request' }), {
      target: {
        value: 'Build a modern website quickly. Budget is ₹50,000.',
      },
    });

    expect(
      screen.getByText(/Source text has changed\. Analyse again/),
    ).toBeInTheDocument();
    const notice = screen
      .getByText(/Source text has changed\. Analyse again/)
      .closest('[role="status"]');
    expect(notice).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Analyse again' }));

    expect(
      screen.queryByText(/Source text has changed\. Analyse again/),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Confirmed, \d+ Unclear/)).toBeInTheDocument();
  });

  it('keeps edited outputs when re-analysing changed source text', async () => {
    const { user } = setupUser();
    render(<App />);
    analyseExample();

    await user.click(screen.getByRole('tab', { name: 'Brief' }));
    fireEvent.change(screen.getByLabelText('Brief (editable Markdown)'), {
      target: { value: '# My edited brief' },
    });

    fireEvent.change(screen.getByRole('textbox', { name: 'Client request' }), {
      target: {
        value: 'Build a modern website quickly. Budget is ₹50,000.',
      },
    });
    await user.click(screen.getByRole('button', { name: 'Analyse again' }));

    await user.click(screen.getByRole('tab', { name: 'Brief' }));
    expect(screen.getByLabelText('Brief (editable Markdown)')).toHaveValue(
      '# My edited brief',
    );
    expect(
      screen.getByRole('button', { name: 'Reset to generated' }),
    ).toBeInTheDocument();
  });

  it('builds and copies a coding-agent prompt from the reviewed brief', async () => {
    const { user, writeText } = setupUser();
    render(<App />);
    analyseExample();

    await user.click(screen.getByRole('tab', { name: 'Prompt' }));
    expect(screen.getByRole('button', { name: 'Copy prompt' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Download prompt (.md)' }),
    ).toBeDisabled();

    fireEvent.change(screen.getByLabelText('What do you want to build?'), {
      target: { value: 'Build the confirmed website only.' },
    });

    const preview = screen.getByLabelText('Generated coding-agent prompt');
    expect(preview).toHaveTextContent('## Build goal');
    expect(preview).toHaveTextContent('Build the confirmed website only.');
    expect(preview).toHaveTextContent('## Confirmed requirements');
    expect(preview).toHaveTextContent('Do not invent requirements');

    await user.click(screen.getByRole('button', { name: 'Copy prompt' }));
    expect(writeText).toHaveBeenCalledWith(preview.textContent);
    expect(screen.getByText('Copied.')).toBeInTheDocument();
  });

  it('downloads the coding-agent prompt as Markdown', async () => {
    const { user } = setupUser();
    const createObjectURL = vi.fn(() => 'blob:prompt');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURL,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    render(<App />);
    analyseExample();
    await user.click(screen.getByRole('tab', { name: 'Prompt' }));
    fireEvent.change(screen.getByLabelText('What do you want to build?'), {
      target: { value: 'Build the confirmed website only.' },
    });
    await user.click(
      screen.getByRole('button', { name: 'Download prompt (.md)' }),
    );

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:prompt');
    expect(screen.getByText(/Prompt downloaded\./)).toBeInTheDocument();
  });

  it('keeps the build goal in the workspace after a refresh', async () => {
    const first = render(<App />);
    fireEvent.change(screen.getByLabelText('Client request'), {
      target: { value: EXAMPLE },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Analyse' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Prompt' }));
    fireEvent.change(screen.getByLabelText('What do you want to build?'), {
      target: { value: 'Build only the confirmed pages.' },
    });
    fireEvent(window, new Event('pagehide'));

    first.unmount();
    render(<App />);

    expect(
      screen.getByText('1 Confirmed, 2 Unclear, 8 Missing'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Prompt' }));
    expect(screen.getByLabelText('What do you want to build?')).toHaveValue(
      'Build only the confirmed pages.',
    );
    expect(
      screen.getByLabelText('Generated coding-agent prompt'),
    ).toHaveTextContent('Build only the confirmed pages.');
  });

  it('shows a damaged-store notice even before a workspace exists', () => {
    window.localStorage.setItem(WORKSPACE_KEY, '{not json');

    render(<App />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('damaged saved workspace was cleared');
    fireEvent.click(within(alert).getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('restores the brief and workspace history after a refresh', async () => {
    const first = render(<App />);
    fireEvent.change(screen.getByLabelText('Client request'), {
      target: { value: EXAMPLE },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Analyse' }));
    expect(
      screen.getByText('1 Confirmed, 2 Unclear, 8 Missing'),
    ).toBeInTheDocument();

    first.unmount();
    render(<App />);

    expect(
      screen.getByText('1 Confirmed, 2 Unclear, 8 Missing'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
    expect(screen.getByText(/1 version · saved/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Client request' })).toHaveValue(
      EXAMPLE,
    );
  });

  it('flushes a pending draft when the page is hidden', async () => {
    const { user } = setupUser();
    render(<App />);
    analyseExample();

    await user.click(screen.getByRole('tab', { name: 'Brief' }));
    fireEvent.change(screen.getByLabelText('Brief (editable Markdown)'), {
      target: { value: '# Edited just before closing' },
    });

    fireEvent(window, new Event('pagehide'));

    const loaded = loadWorkspaceStore();
    const latest = latestVersion(activeWorkspace(loaded.store));
    expect(latest?.state.brief).toContain('Edited just before closing');
  });

  it('keeps a pending draft when switching workspaces immediately', async () => {
    const { user } = setupUser();
    render(<App />);
    analyseExample();

    await user.click(screen.getByRole('tab', { name: 'Brief' }));
    fireEvent.change(screen.getByLabelText('Brief (editable Markdown)'), {
      target: { value: '# Edited just before switching' },
    });

    await user.click(screen.getByRole('button', { name: 'History' }));
    await user.click(screen.getByRole('button', { name: 'New workspace' }));
    await user.click(screen.getByRole('button', { name: 'Open' }));
    await user.click(screen.getByRole('tab', { name: 'Brief' }));

    expect(screen.getByLabelText('Brief (editable Markdown)')).toHaveValue(
      '# Edited just before switching',
    );
  });

  it('restores an earlier version from workspace history', async () => {
    const { user } = setupUser();
    render(<App />);

    fireEvent.change(screen.getByLabelText('Client request'), {
      target: { value: EXAMPLE },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Analyse' }));

    await user.click(screen.getByRole('tab', { name: 'Brief' }));
    const brief = screen.getByLabelText('Brief (editable Markdown)');
    fireEvent.change(brief, {
      target: { value: '# Edited brief\n\nBudget: To be confirmed' },
    });
    await user.click(screen.getByRole('button', { name: 'Save version' }));
    expect(screen.getByText(/Version saved locally/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'History' }));
    const original = screen.getByText('Workspace created').closest('li');
    expect(original).not.toBeNull();
    await user.click(
      within(original as HTMLElement).getByRole('button', {
        name: /^Restore /,
      }),
    );

    expect(screen.getByText(/Version restored\./)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Brief' }));
    expect(
      (
        screen.getByLabelText(
          'Brief (editable Markdown)',
        ) as HTMLTextAreaElement
      ).value,
    ).toMatch(/# Project brief \(draft\)/);
  });

  it('erases every local workspace only after confirmation', async () => {
    const { user } = setupUser();
    render(<App />);

    fireEvent.change(screen.getByLabelText('Client request'), {
      target: { value: EXAMPLE },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Analyse' }));

    await user.click(screen.getByRole('button', { name: 'History' }));
    await user.click(screen.getByRole('button', { name: /Erase everything/ }));

    const dialog = screen.getByRole('alertdialog', { name: 'Confirm erase' });
    expect(
      within(dialog).getByText(/Erase every local workspace/),
    ).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole('button', { name: 'Yes, erase permanently' }),
    );

    expect(
      screen.queryByRole('button', { name: 'History' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('1 Confirmed, 2 Unclear, 8 Missing'),
    ).not.toBeInTheDocument();
    expect(window.localStorage.length).toBe(0);
    expect(
      screen.getByText(/All local workspaces and saved link keys erased/),
    ).toBeInTheDocument();
  });

  it('toggles light and dark themes from the header button and persists the choice', async () => {
    const { user } = setupUser();
    const first = render(<App />);

    const toggle = screen.getByRole('button', { name: 'Dark theme' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggle);

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem('briefready.theme.v1')).toBe('dark');
    expect(
      screen.getByRole('button', { name: 'Light theme' }),
    ).toHaveAttribute('aria-pressed', 'true');

    first.unmount();
    render(<App />);

    expect(
      screen.getByRole('button', { name: 'Light theme' }),
    ).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Light theme' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem('briefready.theme.v1')).toBe('light');
  });

  it('previews scope changes before applying and allows undo, plus shows verification and provenance', async () => {
    const { user } = setupUser();
    render(<App />);

    await user.type(
      screen.getByLabelText('Client request'),
      'The website will have 5 pages.',
    );
    await user.click(screen.getByRole('button', { name: 'Analyse' }));

    expect(screen.getByLabelText('Brief verification')).toHaveTextContent(
      /Exact quotes? verified/,
    );

    await user.click(screen.getByRole('tab', { name: 'Brief' }));
    expect(screen.getByLabelText('Requirement provenance')).toBeInTheDocument();

    await user.type(
      screen.getByLabelText("Paste the client's reply"),
      'Can you also add an admin dashboard?',
    );
    await user.click(
      screen.getByRole('button', { name: 'Preview scope changes' }),
    );

    expect(
      screen.getByRole('heading', {
        name: /New scope detected — preview before applying/,
      }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Apply scope changes' }),
    );
    expect(
      screen.getByRole('heading', { name: 'Scope changes applied' }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Undo scope update' }),
    );
    expect(
      screen.getByText('Scope update undone. Previous brief restored.'),
    ).toBeInTheDocument();
  });
});
