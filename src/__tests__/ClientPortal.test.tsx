import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientPortal } from '../components/ClientPortal';
import type { PublicShare } from '../share/client';

const TOKEN = 'abcdefghijklmnopqrstuvwx';

const SHARE: PublicShare = {
  token: TOKEN,
  projectTitle: 'Bakery site',
  message: 'These are the points we need to confirm.',
  createdAt: '2026-01-01T00:00:00.000Z',
  expiresAt: '2026-01-08T00:00:00.000Z',
  status: 'active',
  questions: [
    { id: 'q1', text: 'Which pages are needed?', priority: 'high' },
    { id: 'q2', text: 'What is the budget?', priority: 'medium' },
  ],
  response: null,
};

function response(
  body: unknown,
  status = 200,
): {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
} {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  };
}

function mockFetch(...responses: Array<ReturnType<typeof response> | Error>) {
  const mock = vi.fn();
  for (const value of responses) {
    if (value instanceof Error) mock.mockRejectedValueOnce(value);
    else mock.mockResolvedValueOnce(value);
  }
  vi.stubGlobal('fetch', mock);
  return mock;
}

describe('ClientPortal', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads only the shared questions and project title', async () => {
    mockFetch(response(SHARE));
    render(<ClientPortal token={TOKEN} />);

    expect(screen.getByText('Loading client link')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', {
        name: /A few details before we start/i,
      }),
    ).toBeInTheDocument();
    const logo = document.querySelector('img[src="/briefready-logo.jpg"]');
    expect(logo).toHaveAttribute('width', '40');
    expect(logo).toHaveAttribute('height', '40');
    expect(logo).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('Project · Bakery site')).toBeInTheDocument();
    expect(
      screen.getByText('These are the points we need to confirm.'),
    ).toBeInTheDocument();
    expect(screen.getByText('2 questions')).toBeInTheDocument();
    expect(screen.getByText('Which pages are needed?')).toBeInTheDocument();
    expect(screen.getByText('What is the budget?')).toBeInTheDocument();
    expect(screen.getByText('0 of 2 answered')).toBeInTheDocument();
    expect(
      screen.getByText(/No account, brief or internal source text is shared/),
    ).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      `/api/share/${TOKEN}`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('shows a loading failure and retries on request', async () => {
    const user = userEvent.setup();
    mockFetch(new Error('Network down'), response(SHARE));

    render(<ClientPortal token={TOKEN} />);

    expect(
      await screen.findByText('This link did not load.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/could not be reached. Check your connection/),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByText('Which pages are needed?'),
    ).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('explains an expired link without showing the questions', async () => {
    mockFetch(response({ ...SHARE, status: 'expired', questions: [] }, 410));
    render(<ClientPortal token={TOKEN} />);

    expect(
      await screen.findByRole('heading', { name: 'This link has expired.' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/The questions are no longer available/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Which pages are needed?'),
    ).not.toBeInTheDocument();
  });

  it('explains a withdrawn link without showing the questions', async () => {
    mockFetch(response({ ...SHARE, status: 'revoked', questions: [] }, 410));
    render(<ClientPortal token={TOKEN} />);

    expect(
      await screen.findByRole('heading', { name: 'This link was withdrawn.' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Send answers' }),
    ).not.toBeInTheDocument();
  });

  it('requires at least one answer before sending', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(response(SHARE));
    render(<ClientPortal token={TOKEN} />);

    await screen.findByText('Which pages are needed?');
    await user.click(screen.getByRole('button', { name: 'Send answers' }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Answer at least one question before sending.',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends only answered questions and confirms receipt', async () => {
    const user = userEvent.setup();
    const answered: PublicShare = {
      ...SHARE,
      response: {
        clientName: 'Asha',
        submittedAt: '2026-01-02T10:00:00.000Z',
        answers: [{ questionId: 'q1', answer: 'Home and contact.' }],
      },
    };
    const fetchMock = mockFetch(response(SHARE), response(answered));

    render(<ClientPortal token={TOKEN} />);
    await screen.findByText('Which pages are needed?');

    await user.type(
      screen.getByLabelText(/Which pages are needed/),
      'Home and contact.',
    );
    await user.type(screen.getByLabelText(/Your name/), 'Asha');
    expect(screen.getByText('1 of 2 answered')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Send answers' }));

    expect(
      await screen.findByRole('heading', {
        name: 'Thank you. The sender can now see your answers.',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('No answer given.')).toBeInTheDocument();

    const [, options] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(String(options.body))).toEqual({
      clientName: 'Asha',
      answers: [{ questionId: 'q1', answer: 'Home and contact.' }],
    });
    expect(window.scrollTo).toHaveBeenCalled();
  });

  it('keeps the form and shows a server error when sending fails', async () => {
    const user = userEvent.setup();
    mockFetch(
      response(SHARE),
      response({ error: { message: 'This link was just withdrawn.' } }, 410),
    );

    render(<ClientPortal token={TOKEN} />);
    await screen.findByText('Which pages are needed?');
    await user.type(
      screen.getByLabelText(/Which pages are needed/),
      'Home and contact.',
    );
    await user.click(screen.getByRole('button', { name: 'Send answers' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This link was just withdrawn.',
    );
    expect(
      screen.getByRole('button', { name: 'Send answers' }),
    ).toBeInTheDocument();
  });

  it('shows an existing response and allows editing it', async () => {
    const user = userEvent.setup();
    const answered: PublicShare = {
      ...SHARE,
      response: {
        clientName: 'Asha',
        submittedAt: '2026-01-02T10:00:00.000Z',
        answers: [
          { questionId: 'q1', answer: 'Home and contact.' },
          { questionId: 'q2', answer: '₹40,000.' },
        ],
      },
    };
    mockFetch(response(answered));

    render(<ClientPortal token={TOKEN} />);

    expect(
      await screen.findByText(
        'Thank you. The sender can now see your answers.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Home and contact.')).toBeInTheDocument();
    expect(screen.getByText('₹40,000.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Update answers' }));

    expect(
      screen.getByRole('button', { name: 'Send answers' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Which pages are needed/)).toHaveValue(
      'Home and contact.',
    );
    expect(screen.getByLabelText(/What is the budget/)).toHaveValue('₹40,000.');
    expect(screen.getByLabelText(/Your name/)).toHaveValue('Asha');
  });

  it('counts only non-whitespace answers', async () => {
    const user = userEvent.setup();
    mockFetch(response(SHARE));

    render(<ClientPortal token={TOKEN} />);
    await screen.findByText('Which pages are needed?');

    await user.type(screen.getByLabelText(/Which pages are needed/), '   ');
    expect(screen.getByText('0 of 2 answered')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Which pages are needed/), 'Home');
    expect(screen.getByText('1 of 2 answered')).toBeInTheDocument();
  });

  it('toggles the theme from the portal header', async () => {
    const user = userEvent.setup();
    mockFetch(response(SHARE));

    render(<ClientPortal token={TOKEN} />);
    const toggle = screen.getByRole('button', { name: 'Dark theme' });
    await user.click(toggle);

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(
      screen.getByRole('button', { name: 'Light theme' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });
});
