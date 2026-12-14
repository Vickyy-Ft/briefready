import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyze, analyzeWithReply } from '../../engine';
import { MAX_REPLY_LENGTH } from '../../lib/limits';
import {
  clearManagedLinks,
  createClientLink,
  fetchClientShare,
  fetchManagedShare,
  forgetLinksForWorkspace,
  forgetManagedLink,
  linksForWorkspace,
  loadManagedLinks,
  portalLink,
  readPortalToken,
  rememberManagedLink,
  responseAsClientReply,
  revokeManagedLink,
  saveManagedLinks,
  ShareApiError,
  submitClientAnswers,
  type ManagedLink,
  type ManagedShare,
} from '../client';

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
  message: 'A few questions',
  createdAt: '2026-01-01T00:00:00.000Z',
  expiresAt: '2026-01-08T00:00:00.000Z',
  status: 'active',
  questions: [
    { id: 'q1', text: 'Which pages?', priority: 'high' },
    { id: 'q2', text: 'What budget?', priority: 'medium' },
  ],
  response: {
    clientName: 'Asha',
    submittedAt: '2026-01-02T10:00:00.000Z',
    answers: [
      { questionId: 'q1', answer: 'Home and contact.' },
      { questionId: 'q2', answer: '₹40,000.' },
    ],
  },
  responseCount: 2,
};

function jsonResponse(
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

describe('managed links', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns no links when storage is empty or damaged', () => {
    expect(loadManagedLinks()).toEqual([]);

    window.localStorage.setItem('briefready.shares.v1', '{not json');
    expect(loadManagedLinks()).toEqual([]);

    window.localStorage.setItem('briefready.shares.v1', JSON.stringify({}));
    expect(loadManagedLinks()).toEqual([]);
  });

  it('filters entries that do not have every management field', () => {
    window.localStorage.setItem(
      'briefready.shares.v1',
      JSON.stringify([
        LINK,
        { token: 'missing-fields' },
        { ...LINK, token: 'other-token' },
      ]),
    );

    expect(loadManagedLinks().map((link) => link.token)).toEqual([
      LINK.token,
      'other-token',
    ]);
  });

  it('caps the local list at twelve links', () => {
    const links = Array.from({ length: 15 }, (_, index) => ({
      ...LINK,
      token: `token-${index}`,
    }));
    saveManagedLinks(links);
    expect(loadManagedLinks()).toHaveLength(12);
  });

  it('remembers, forgets and scopes links', () => {
    rememberManagedLink(LINK);
    rememberManagedLink({
      ...LINK,
      token: 'second-token',
      workspaceId: 'workspace-b',
    });

    expect(loadManagedLinks()).toHaveLength(2);
    expect(linksForWorkspace('workspace-a').map((link) => link.token)).toEqual([
      LINK.token,
    ]);
    expect(linksForWorkspace('workspace-b')).toHaveLength(1);
    expect(linksForWorkspace(null)).toHaveLength(2);

    expect(forgetManagedLink(LINK.token).map((link) => link.token)).toEqual([
      'second-token',
    ]);

    rememberManagedLink(LINK);
    expect(
      forgetLinksForWorkspace('workspace-a').map((link) => link.token),
    ).toEqual([LINK.token]);
    expect(loadManagedLinks().map((link) => link.token)).toEqual([
      'second-token',
    ]);

    clearManagedLinks();
    expect(loadManagedLinks()).toEqual([]);
  });

  it('replaces an existing link instead of duplicating its token', () => {
    rememberManagedLink(LINK);
    rememberManagedLink({ ...LINK, projectTitle: 'Updated title' });

    const links = loadManagedLinks();
    expect(links).toHaveLength(1);
    expect(links[0]?.projectTitle).toBe('Updated title');
  });

  it('survives a blocked local storage', () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('blocked');
      },
    });

    try {
      expect(loadManagedLinks()).toEqual([]);
      expect(() => saveManagedLinks([LINK])).not.toThrow();
      expect(() => clearManagedLinks()).not.toThrow();
      expect(() => rememberManagedLink(LINK)).not.toThrow();
    } finally {
      if (descriptor) Object.defineProperty(window, 'localStorage', descriptor);
    }
  });
});

describe('portal helpers', () => {
  it('builds a hash link on the current origin and path', () => {
    expect(portalLink(LINK.token)).toBe(
      `${window.location.origin}${window.location.pathname}#/portal/${LINK.token}`,
    );
  });

  it('only accepts well-formed portal hashes', () => {
    expect(readPortalToken(`#/portal/${LINK.token}`)).toBe(LINK.token);
    expect(readPortalToken(`#/portal/${LINK.token}/`)).toBe(LINK.token);
    expect(readPortalToken(`#/portal/${LINK.token}?from=email`)).toBe(
      LINK.token,
    );
    expect(readPortalToken('#/portal/short')).toBeNull();
    expect(readPortalToken('#/portal/not a token')).toBeNull();
    expect(readPortalToken('#/portal/')).toBeNull();
    expect(readPortalToken('')).toBeNull();
    expect(readPortalToken(`#/portal/${'a'.repeat(81)}`)).toBeNull();
  });

  it('formats only the client answers, without echoing question wording', () => {
    const reply = responseAsClientReply(SHARE);
    expect(reply).toContain(
      'Answers submitted through the BriefReady client link by Asha:',
    );
    expect(reply).toContain('1. Home and contact.');
    expect(reply).toContain('2. ₹40,000.');
    expect(reply).not.toContain('Which pages?');
    expect(reply).not.toContain('What budget?');
  });

  it('handles a response with no answers or unknown question ids', () => {
    expect(
      responseAsClientReply({
        ...SHARE,
        response: { clientName: '', submittedAt: '', answers: [] },
      }),
    ).toContain('No answers were submitted.');

    expect(
      responseAsClientReply({
        ...SHARE,
        response: {
          clientName: '',
          submittedAt: '',
          answers: [{ questionId: 'removed', answer: 'Old answer' }],
        },
      }),
    ).toContain('1. Old answer');
  });

  it('does not turn unsure answers into confirmed decisions', () => {
    const original =
      'Build a modern website quickly for our bakery. We have photos.';
    const before = analyze(original);
    const share: ManagedShare = {
      ...SHARE,
      questions: before.questions.map((question) => ({
        id: question.id,
        text: question.text,
        priority: question.priority,
      })),
      response: {
        clientName: 'Asha',
        submittedAt: '2026-01-02T10:00:00.000Z',
        answers: before.questions.map((question) => ({
          questionId: question.id,
          answer: 'No, we are not sure yet.',
        })),
      },
    };

    const after = analyzeWithReply(original, responseAsClientReply(share));
    expect(after.stats.confirmed).toBe(before.stats.confirmed);
    expect(after.items.filter((item) => item.label === 'confirmed')).toEqual(
      before.items.filter((item) => item.label === 'confirmed'),
    );
  });

  it('keeps a maximum client link reply under the import limit', () => {
    const reply = responseAsClientReply({
      ...SHARE,
      response: {
        clientName: '😀'.repeat(40),
        submittedAt: '2026-01-02T10:00:00.000Z',
        answers: Array.from({ length: 12 }, (_, index) => ({
          questionId: `q${index}`,
          answer: '😀'.repeat(300),
        })),
      },
    });

    expect(reply.length).toBeLessThanOrEqual(MAX_REPLY_LENGTH);
  });

  it('formats a missing response as no answers', () => {
    expect(responseAsClientReply({ ...SHARE, response: null })).toContain(
      'No answers were submitted.',
    );
  });
});

describe('share API client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('creates a link with a JSON body and no cache', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(
        {
          token: LINK.token,
          manageKey: LINK.manageKey,
          expiresAt: LINK.expiresAt,
        },
        201,
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      createClientLink({
        projectTitle: 'Bakery site',
        message: 'Questions',
        expiresInDays: 7,
        questions: [{ id: 'q1', text: 'Which pages?', priority: 'high' }],
      }),
    ).resolves.toMatchObject({
      token: LINK.token,
      manageKey: LINK.manageKey,
    });

    const [path, options] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(path).toBe('/api/shares');
    expect(options.method).toBe('POST');
    expect(options.headers).toMatchObject({
      'Content-Type': 'application/json',
    });
    expect(options.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(options.body))).toEqual({
      projectTitle: 'Bakery site',
      message: 'Questions',
      expiresInDays: 7,
      questions: [{ id: 'q1', text: 'Which pages?', priority: 'high' }],
    });
  });

  it('accepts an expired public share as a normal answer', async () => {
    const expired = {
      ...SHARE,
      status: 'expired',
      questions: [],
      response: null,
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(expired, 410)),
    );

    await expect(fetchClientShare(LINK.token)).resolves.toMatchObject({
      status: 'expired',
    });
  });

  it('accepts an expired result when submitting answers', async () => {
    const expired = {
      ...SHARE,
      status: 'expired',
      questions: [],
      response: null,
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(expired, 410)),
    );

    await expect(
      submitClientAnswers(LINK.token, {
        clientName: 'Asha',
        answers: [{ questionId: 'q1', answer: 'Home' }],
      }),
    ).resolves.toMatchObject({ status: 'expired' });
  });

  it('submits answers and manages a link with its bearer key', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(SHARE))
      .mockResolvedValueOnce(jsonResponse(SHARE));
    vi.stubGlobal('fetch', fetchMock);

    await submitClientAnswers(LINK.token, {
      clientName: 'Asha',
      answers: [{ questionId: 'q1', answer: 'Home' }],
    });
    await fetchManagedShare(LINK);

    const [firstPath, firstOptions] = fetchMock.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(firstPath).toBe(`/api/share/${LINK.token}/replies`);
    expect(firstOptions.method).toBe('POST');

    const [secondPath, secondOptions] = fetchMock.mock.calls[1] as [
      string,
      RequestInit,
    ];
    expect(secondPath).toBe(`/api/share/${LINK.token}/manage`);
    expect(secondOptions.headers).toMatchObject({
      Authorization: `Bearer ${LINK.manageKey}`,
    });
  });

  it('revokes a link and sends its management key', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ ...SHARE, status: 'revoked' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await revokeManagedLink(LINK);

    const [path, options] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(path).toBe(`/api/share/${LINK.token}/revoke`);
    expect(JSON.parse(String(options.body))).toEqual({
      manageKey: LINK.manageKey,
    });
  });

  it('uses the server error message when a request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(
          { error: { message: 'This client link does not exist.' } },
          404,
        ),
      ),
    );

    await expect(fetchClientShare('unknown-token')).rejects.toThrow(
      'This client link does not exist.',
    );
  });

  it('falls back to a readable message when the error body is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 503,
        text: async () => '<html>Bad gateway</html>',
      })),
    );

    await expect(fetchClientShare(LINK.token)).rejects.toBeInstanceOf(
      ShareApiError,
    );
    await expect(fetchClientShare(LINK.token)).rejects.toThrow(
      'The client link service returned 503.',
    );
  });

  it('explains a network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Network down');
      }),
    );

    await expect(fetchClientShare(LINK.token)).rejects.toThrow(
      'The client link service could not be reached.',
    );
  });

  it('aborts a request that takes too long', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_path: string, options: RequestInit) =>
          new Promise((_resolve, reject) => {
            options.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          }),
      ),
    );

    const pending = fetchClientShare(LINK.token).catch((error: Error) => error);
    await vi.advanceTimersByTimeAsync(12_001);

    await expect(pending).resolves.toBeInstanceOf(ShareApiError);
    await expect(pending).resolves.toHaveProperty(
      'message',
      'The client link service took too long to answer. Try again.',
    );
  });

  it('handles an empty response body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, status: 200, text: async () => '' })),
    );

    await expect(fetchClientShare(LINK.token)).resolves.toBeNull();
  });
});
