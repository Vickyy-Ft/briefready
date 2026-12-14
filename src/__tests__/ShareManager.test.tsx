import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShareManager } from '../components/ShareManager';
import type { Question } from '../engine';
import {
  createClientLink,
  fetchManagedShare,
  rememberManagedLink,
  revokeManagedLink,
  type ManagedLink,
  type ManagedShare,
} from '../share/client';

vi.mock('../share/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../share/client')>();
  return {
    ...actual,
    createClientLink: vi.fn(),
    fetchManagedShare: vi.fn(),
    revokeManagedLink: vi.fn(),
  };
});

const createClientLinkMock = vi.mocked(createClientLink);
const fetchManagedShareMock = vi.mocked(fetchManagedShare);
const revokeManagedLinkMock = vi.mocked(revokeManagedLink);

const QUESTIONS: Question[] = [
  {
    id: 'q1',
    text: 'Which pages are needed?',
    priority: 'high',
    itemId: 'item-1',
    include: true,
  },
  {
    id: 'q2',
    text: 'What is the budget?',
    priority: 'medium',
    itemId: 'item-2',
    include: true,
  },
  {
    id: 'q3',
    text: 'This question is excluded',
    priority: 'low',
    itemId: 'item-3',
    include: false,
  },
];

const LINK: ManagedLink = {
  token: 'abcdefghijklmnopqrstuvwx',
  manageKey: 'manage-key-1234567890',
  projectTitle: 'Bakery site',
  createdAt: '2026-01-01T00:00:00.000Z',
  expiresAt: '2026-01-08T00:00:00.000Z',
  workspaceId: 'workspace-a',
};

const SHARE: ManagedShare = {
  token: LINK.token,
  projectTitle: 'Bakery site',
  message: '',
  createdAt: LINK.createdAt,
  expiresAt: LINK.expiresAt,
  status: 'active',
  questions: [
    { id: 'q1', text: 'Which pages are needed?', priority: 'high' },
    { id: 'q2', text: 'What is the budget?', priority: 'medium' },
  ],
  response: {
    clientName: 'Asha',
    submittedAt: '2026-01-02T10:00:00.000Z',
    answers: [{ questionId: 'q1', answer: 'Home and contact.' }],
  },
  responseCount: 1,
};

function renderManager(
  overrides: Partial<ComponentProps<typeof ShareManager>> = {},
) {
  const onApplyReply = vi.fn<(reply: string) => string>(() => '');
  render(
    <ShareManager
      questions={QUESTIONS}
      projectTitle="Bakery site"
      workspaceId="workspace-a"
      onApplyReply={onApplyReply}
      {...overrides}
    />,
  );
  return { onApplyReply };
}

describe('ShareManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchManagedShareMock.mockResolvedValue({
      ...SHARE,
      response: null,
      responseCount: 0,
    });
  });

  it('shows an empty state and disables creation without questions', async () => {
    const user = userEvent.setup();
    renderManager({ questions: [] });

    expect(screen.getByText(/No client links yet/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'New client link' }));

    expect(
      screen.getByText(
        'Include at least one question in the Questions tab first.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Create client link' }),
    ).toBeDisabled();
  });

  it('creates a link with the selected questions and stores its key locally', async () => {
    const user = userEvent.setup();
    createClientLinkMock.mockResolvedValue({
      token: LINK.token,
      manageKey: LINK.manageKey,
      expiresAt: LINK.expiresAt,
    });
    renderManager();

    expect(screen.getByText(/2 of 2 selected/)).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Create client link' }),
    );

    await waitFor(() => {
      expect(createClientLinkMock).toHaveBeenCalledWith({
        projectTitle: 'Bakery site',
        message: '',
        expiresInDays: 7,
        questions: [
          { id: 'q1', text: 'Which pages are needed?', priority: 'high' },
          { id: 'q2', text: 'What is the budget?', priority: 'medium' },
        ],
      });
    });

    expect(
      await screen.findByText(/Link created · expires/),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/abcdefghijklmnopqrstuvwx/).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/Anyone with the active link/)).toBeInTheDocument();

    const stored = JSON.parse(
      window.localStorage.getItem('briefready.shares.v1') ?? '[]',
    ) as ManagedLink[];
    expect(stored[0]).toMatchObject({
      token: LINK.token,
      manageKey: LINK.manageKey,
      workspaceId: 'workspace-a',
    });
  });

  it('sends only ticked questions and a short message', async () => {
    const user = userEvent.setup();
    createClientLinkMock.mockResolvedValue({
      token: LINK.token,
      manageKey: LINK.manageKey,
      expiresAt: LINK.expiresAt,
    });
    renderManager();

    await user.click(
      screen.getByRole('checkbox', { name: /What is the budget/ }),
    );
    await user.type(
      screen.getByLabelText(/Short message/),
      'Please confirm before we quote.',
    );
    await user.selectOptions(screen.getByLabelText('Link expiry'), '3');
    await user.click(
      screen.getByRole('button', { name: 'Create client link' }),
    );

    await waitFor(() => {
      expect(createClientLinkMock).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Please confirm before we quote.',
          expiresInDays: 3,
          questions: [
            { id: 'q1', text: 'Which pages are needed?', priority: 'high' },
          ],
        }),
      );
    });
  });

  it('validates a missing project name and an empty selection', async () => {
    const user = userEvent.setup();
    renderManager();

    await user.clear(screen.getByLabelText(/Project name/));
    await user.click(
      screen.getByRole('button', { name: 'Create client link' }),
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Give the client link a project name.',
    );
    expect(createClientLinkMock).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Project name/), 'Bakery site');
    for (const checkbox of screen.getAllByRole('checkbox')) {
      await user.click(checkbox);
    }
    await user.click(
      screen.getByRole('button', { name: 'Create client link' }),
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Include at least one question before creating a link.',
    );
    expect(createClientLinkMock).not.toHaveBeenCalled();
  });

  it('shows a creation failure and keeps the form usable', async () => {
    const user = userEvent.setup();
    createClientLinkMock.mockRejectedValue(
      new Error('Share links are not available right now.'),
    );
    renderManager();

    await user.click(
      screen.getByRole('button', { name: 'Create client link' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Share links are not available right now.',
    );
    expect(
      screen.getByRole('button', { name: 'Create client link' }),
    ).toBeEnabled();
  });

  it('warns and blocks link creation when a selected question exceeds 300 characters', async () => {
    const user = userEvent.setup();
    const longQuestion = `Please confirm ${'x'.repeat(305)}`;
    renderManager({
      questions: [
        {
          id: 'q-long',
          text: longQuestion,
          priority: 'high',
          itemId: 'item-long',
          include: true,
        },
      ],
    });

    expect(
      screen.getByText(`(${longQuestion.length}/300)`),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Create client link' }),
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Shorten selected questions to 300 characters each in the Questions tab.',
    );
    expect(createClientLinkMock).not.toHaveBeenCalled();
  });

  it('lists saved links with their status and collected answers', async () => {
    rememberManagedLink(LINK);
    fetchManagedShareMock.mockResolvedValue(SHARE);
    renderManager();

    expect(await screen.findByText('active')).toBeInTheDocument();
    expect(screen.getByText(/1 answered/)).toBeInTheDocument();
    expect(screen.getByText('Home and contact.')).toBeInTheDocument();
  });

  it('applies collected answers through the supplied callback', async () => {
    const user = userEvent.setup();
    rememberManagedLink(LINK);
    fetchManagedShareMock.mockResolvedValue(SHARE);
    const { onApplyReply } = renderManager();

    expect(await screen.findByText('Home and contact.')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Apply answers to the brief' }),
    );

    expect(onApplyReply).toHaveBeenCalledTimes(1);
    expect(onApplyReply.mock.calls[0]?.[0]).toContain(
      'Answers submitted through the BriefReady client link by Asha:',
    );
    expect(onApplyReply.mock.calls[0]?.[0]).toContain('1. Home and contact.');
    expect(onApplyReply.mock.calls[0]?.[0]).not.toContain(
      'Which pages are needed?',
    );
    expect(
      screen.getByText(/Client answers added to the client reply/),
    ).toBeInTheDocument();
  });

  it('shows an apply error instead of a false success', async () => {
    const user = userEvent.setup();
    rememberManagedLink(LINK);
    fetchManagedShareMock.mockResolvedValue(SHARE);
    renderManager({
      onApplyReply: () => 'Analyse a request before applying a client reply.',
    });

    expect(await screen.findByText('Home and contact.')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Apply answers to the brief' }),
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Analyse a request before applying a client reply.',
    );
    expect(
      screen.queryByText(/Client answers added to the client reply/),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(
      screen.queryByText('Analyse a request before applying a client reply.'),
    ).not.toBeInTheDocument();
  });

  it('refreshes status and can surface a link-check failure', async () => {
    const user = userEvent.setup();
    rememberManagedLink(LINK);
    fetchManagedShareMock
      .mockRejectedValueOnce(new Error('The service is unavailable.'))
      .mockResolvedValueOnce(SHARE);
    renderManager();

    expect(
      await screen.findByText('The service is unavailable.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('active')).toBeInTheDocument();
    expect(
      screen.queryByText('The service is unavailable.'),
    ).not.toBeInTheDocument();
  });

  it('withdraws a link only after confirmation', async () => {
    const user = userEvent.setup();
    rememberManagedLink(LINK);
    fetchManagedShareMock
      .mockResolvedValueOnce({
        ...SHARE,
        response: null,
        responseCount: 0,
      })
      .mockResolvedValue({
        ...SHARE,
        status: 'revoked',
        questions: [],
        response: null,
        responseCount: 0,
      });
    revokeManagedLinkMock.mockResolvedValue({
      ...SHARE,
      status: 'revoked',
      questions: [],
      response: null,
    });
    renderManager();

    expect(await screen.findByText('active')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Revoke' }));

    const dialog = screen.getByRole('alertdialog', { name: 'Confirm revoke' });
    expect(
      within(dialog).getByText(/Withdraw this link\?/),
    ).toBeInTheDocument();
    expect(revokeManagedLinkMock).not.toHaveBeenCalled();

    await user.click(
      within(dialog).getByRole('button', { name: 'Yes, withdraw link' }),
    );

    await waitFor(() => {
      expect(revokeManagedLinkMock).toHaveBeenCalledWith(
        expect.objectContaining({ token: LINK.token }),
      );
    });
    expect(
      await screen.findByText('The client link was withdrawn.'),
    ).toBeInTheDocument();
    expect(screen.getByText('revoked')).toBeInTheDocument();
  });

  it('cancels a revoke without calling the service', async () => {
    const user = userEvent.setup();
    rememberManagedLink(LINK);
    renderManager();

    expect(await screen.findByText('active')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Revoke' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(
      screen.queryByRole('alertdialog', { name: 'Confirm revoke' }),
    ).not.toBeInTheDocument();
    expect(revokeManagedLinkMock).not.toHaveBeenCalled();
  });

  it('forgets only the local management key', async () => {
    const user = userEvent.setup();
    rememberManagedLink(LINK);
    renderManager();

    expect(await screen.findByText('active')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Forget key' }));

    expect(screen.getByText(/No client links yet/)).toBeInTheDocument();
    expect(
      JSON.parse(window.localStorage.getItem('briefready.shares.v1') ?? '[]'),
    ).toEqual([]);
    expect(revokeManagedLinkMock).not.toHaveBeenCalled();
  });

  it('scopes saved links to the current workspace', async () => {
    rememberManagedLink(LINK);
    rememberManagedLink({
      ...LINK,
      token: 'other-workspace-token',
      workspaceId: 'workspace-b',
    });
    fetchManagedShareMock.mockResolvedValue({
      ...SHARE,
      response: null,
      responseCount: 0,
    });

    renderManager();

    expect(await screen.findByText('active')).toBeInTheDocument();
    expect(screen.queryByText(/other-workspace-token/)).not.toBeInTheDocument();
  });
});
