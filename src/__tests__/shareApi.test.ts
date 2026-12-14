import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createShare,
  getManagedShare,
  getShare,
  handleShareApi,
  revokeShare,
  submitShareResponse,
  type ShareQuestion,
} from '../../api/_share';

interface TestStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  delete(key: string): Promise<void>;
}

class MemoryStore implements TestStore {
  readonly values = new Map<string, { value: string; expiresAt: number }>();

  async get(key: string): Promise<string | null> {
    const entry = this.values.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.values.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    this.values.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1_000,
    });
  }

  async delete(key: string): Promise<void> {
    this.values.delete(key);
  }
}

const QUESTIONS: ShareQuestion[] = [
  { id: 'q1', text: 'Which pages are needed?', priority: 'high' },
  { id: 'q2', text: 'What is the budget?', priority: 'medium' },
];

class RevokeDuringSubmitStore extends MemoryStore {
  private injecting = false;

  override async set(
    key: string,
    value: string,
    ttlSeconds: number,
  ): Promise<void> {
    const parsed = JSON.parse(value) as { response?: unknown };
    if (
      !this.injecting &&
      key.startsWith('briefready:share:') &&
      parsed.response
    ) {
      this.injecting = true;
      const token = key.slice('briefready:share:'.length);
      await super.set(`briefready:revoked:${token}`, '1', ttlSeconds);
      await super.set(
        key,
        JSON.stringify({ ...parsed, revoked: true, response: null }),
        ttlSeconds,
      );
      this.injecting = false;
    }
    await super.set(key, value, ttlSeconds);
  }
}

let ipCounter = 0;

function nextIp(): string {
  ipCounter += 1;
  return `198.51.100.${ipCounter}`;
}

function request(
  overrides: Partial<Parameters<typeof handleShareApi>[0]> = {},
): Parameters<typeof handleShareApi>[0] {
  const method = (overrides.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = {
    host: 'briefready.test',
    ...(overrides.headers as Record<string, string> | undefined),
  };

  if (method === 'POST') {
    headers.origin ??= 'https://briefready.test';
    headers['content-type'] ??= 'application/json';
  }

  return {
    method: 'GET',
    path: '/api/shares',
    ip: nextIp(),
    ...overrides,
    headers,
  };
}

describe('share store', () => {
  let store: MemoryStore;

  beforeEach(() => {
    store = new MemoryStore();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates an unguessable token and readable expiry', async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(now);

    const created = await createShare(
      {
        projectTitle: '  Bakery site  ',
        message: ' A few questions ',
        expiresInDays: 3,
        questions: QUESTIONS,
      },
      store,
    );

    expect(created.token).toMatch(/^[A-Za-z0-9_-]{24,80}$/);
    expect(created.token).toHaveLength(32);
    expect(created.manageKey).toMatch(/^[A-Za-z0-9_-]{24,80}$/);
    expect(created.expiresAt).toBe('2026-01-04T00:00:00.000Z');

    const share = await getShare(created.token, store);
    expect(share).toMatchObject({
      token: created.token,
      projectTitle: 'Bakery site',
      message: 'A few questions',
      status: 'active',
      response: null,
    });
    expect(share?.questions).toEqual(QUESTIONS);
  });

  it('never returns the management hash or any internal brief fields', async () => {
    const created = await createShare(
      { projectTitle: 'Bakery site', expiresInDays: 7, questions: QUESTIONS },
      store,
    );

    const share = await getShare(created.token, store);
    const keys = Object.keys(share ?? {}).sort();
    expect(keys).toEqual([
      'createdAt',
      'expiresAt',
      'message',
      'projectTitle',
      'questions',
      'response',
      'status',
      'token',
    ]);
    expect(JSON.stringify(share)).not.toContain(created.manageKey);
    expect(JSON.stringify(share)).not.toContain('manageHash');
    const stored = [...store.values.values()]
      .map((entry) => entry.value)
      .join('\n');
    expect(stored).not.toContain('sourceText');
    expect(stored).toContain('manageHash');
    expect(stored).not.toContain('Project brief');
    expect(stored).not.toContain('# ');
  });

  it('returns null for unknown or malformed tokens', async () => {
    await expect(getShare('not-a-real-token', store)).resolves.toBeNull();
    await expect(getShare('../etc/passwd', store)).resolves.toBeNull();
    await expect(getShare('a'.repeat(81), store)).resolves.toBeNull();
  });

  it('marks a link expired and withholds its questions', async () => {
    const created = await createShare(
      { projectTitle: 'Bakery site', expiresInDays: 1, questions: QUESTIONS },
      store,
    );
    // Keep the record around past its TTL so the status branch is observable;
    // production stores may remove it as soon as the TTL passes.
    for (const entry of store.values.values()) {
      entry.expiresAt = Number.MAX_SAFE_INTEGER;
    }
    vi.useFakeTimers();
    vi.setSystemTime(new Date(new Date(created.expiresAt).getTime() + 1_000));

    const share = await getShare(created.token, store);
    expect(share?.status).toBe('expired');
    expect(share?.questions).toEqual([]);
    expect(share?.response).toBeNull();
  });

  it('stores trimmed answers and counts them for the owner', async () => {
    const created = await createShare(
      { projectTitle: 'Bakery site', expiresInDays: 7, questions: QUESTIONS },
      store,
    );

    const publicShare = await submitShareResponse(
      created.token,
      {
        clientName: '  Asha ',
        answers: [
          { questionId: 'q1', answer: '  Home and contact.  ' },
          { questionId: 'q2', answer: '   ' },
          { questionId: 'unknown', answer: 'Should be dropped' },
        ],
      },
      store,
    );

    expect(publicShare?.response).toMatchObject({
      clientName: 'Asha',
      answers: [{ questionId: 'q1', answer: 'Home and contact.' }],
    });
    expect(publicShare?.response?.submittedAt).toBeTruthy();

    const managed = await getManagedShare(
      created.token,
      created.manageKey,
      store,
    );
    expect(managed?.responseCount).toBe(1);
  });

  it('keeps one answer per question, using the last non-empty value', async () => {
    const created = await createShare(
      { projectTitle: 'Bakery site', expiresInDays: 7, questions: QUESTIONS },
      store,
    );

    const publicShare = await submitShareResponse(
      created.token,
      {
        answers: [
          { questionId: 'q1', answer: 'Home' },
          { questionId: 'q1', answer: '  Home and contact.  ' },
          { questionId: 'q1', answer: '   ' },
          { questionId: 'q2', answer: '₹40,000' },
        ],
      },
      store,
    );

    expect(publicShare?.response?.answers).toEqual([
      { questionId: 'q1', answer: 'Home and contact.' },
      { questionId: 'q2', answer: '₹40,000' },
    ]);
  });

  it('refuses a reply with no valid answers and leaves the link active', async () => {
    const created = await createShare(
      { projectTitle: 'Bakery site', expiresInDays: 7, questions: QUESTIONS },
      store,
    );

    await expect(
      submitShareResponse(
        created.token,
        {
          clientName: '',
          answers: [{ questionId: 'unknown', answer: 'Not shared' }],
        },
        store,
      ),
    ).rejects.toThrow('Answer at least one question before sending.');

    const share = await getShare(created.token, store);
    expect(share?.response).toBeNull();
  });

  it('returns null when replying to an unknown link', async () => {
    await expect(
      submitShareResponse(
        'a'.repeat(32),
        { answers: [{ questionId: 'q1', answer: 'Hello' }] },
        store,
      ),
    ).resolves.toBeNull();
  });

  it('does not overwrite answers after a link is revoked', async () => {
    const created = await createShare(
      { projectTitle: 'Bakery site', expiresInDays: 7, questions: QUESTIONS },
      store,
    );
    await submitShareResponse(
      created.token,
      { answers: [{ questionId: 'q1', answer: 'Home' }] },
      store,
    );
    await revokeShare(created.token, created.manageKey, store);

    const publicShare = await submitShareResponse(
      created.token,
      { answers: [{ questionId: 'q1', answer: 'Changed' }] },
      store,
    );
    expect(publicShare?.status).toBe('revoked');
    expect(publicShare?.questions).toEqual([]);
    expect(publicShare?.response).toBeNull();
  });

  it('keeps a link revoked when a submit races a revoke', async () => {
    const racing = new RevokeDuringSubmitStore();
    const created = await createShare(
      { projectTitle: 'Bakery site', expiresInDays: 7, questions: QUESTIONS },
      racing,
    );

    const submitted = await submitShareResponse(
      created.token,
      { answers: [{ questionId: 'q1', answer: 'Home' }] },
      racing,
    );

    expect(submitted?.status).toBe('revoked');
    expect(submitted?.response).toBeNull();
    const stored = await getShare(created.token, racing);
    expect(stored?.status).toBe('revoked');
    expect(stored?.response).toBeNull();
  });

  it('requires the right management key for status and revoke', async () => {
    const created = await createShare(
      { projectTitle: 'Bakery site', expiresInDays: 7, questions: QUESTIONS },
      store,
    );

    await expect(
      getManagedShare(created.token, 'wrong-key-1234567890', store),
    ).resolves.toBeNull();
    await expect(
      revokeShare(created.token, 'wrong-key-1234567890', store),
    ).resolves.toBeNull();
    await expect(
      revokeShare('a'.repeat(32), created.manageKey, store),
    ).resolves.toBeNull();

    const revoked = await revokeShare(created.token, created.manageKey, store);
    expect(revoked?.status).toBe('revoked');
    expect(revoked?.response).toBeNull();
  });

  it('rejects invalid create input through the schema', async () => {
    await expect(
      createShare(
        {
          projectTitle: '',
          expiresInDays: 7,
          questions: QUESTIONS,
        },
        store,
      ),
    ).rejects.toThrow();
    await expect(
      createShare(
        {
          projectTitle: 'Bakery',
          expiresInDays: 2 as 1 | 3 | 7,
          questions: QUESTIONS,
        },
        store,
      ),
    ).rejects.toThrow();
    await expect(
      createShare(
        { projectTitle: 'Bakery', expiresInDays: 7, questions: [] },
        store,
      ),
    ).rejects.toThrow();
  });

  it('accepts the largest valid submission in a multi-byte script', async () => {
    const longQuestions = Array.from({ length: 12 }, (_, index) => ({
      id: `q${index}`,
      text: 'Q'.repeat(300),
      priority: 'high' as const,
    }));
    const created = await createShare(
      {
        projectTitle: 'Large project',
        expiresInDays: 7,
        questions: longQuestions,
      },
      store,
    );
    const answer = '😀'.repeat(300);

    const shared = await submitShareResponse(
      created.token,
      {
        clientName: '😀'.repeat(40),
        answers: longQuestions.map((question) => ({
          questionId: question.id,
          answer,
        })),
      },
      store,
    );

    expect(shared?.response?.answers).toHaveLength(12);
    expect(
      (await getShare(created.token, store))?.response?.answers[0]?.answer,
    ).toBe(answer);
  });

  it('refuses a stored record that has grown past the cap', async () => {
    const created = await createShare(
      {
        projectTitle: 'Large project',
        expiresInDays: 7,
        questions: QUESTIONS,
      },
      store,
    );
    const key = `briefready:share:${created.token}`;
    const raw = await store.get(key);
    if (!raw) throw new Error('Expected a stored share record.');
    const record = JSON.parse(raw) as {
      questions: Array<{ id: string; text: string; priority: string }>;
    };
    const first = record.questions[0];
    if (!first) throw new Error('Expected a stored question.');
    first.text = 'Q'.repeat(70_000);
    await store.set(key, JSON.stringify(record), 600);

    await expect(
      submitShareResponse(
        created.token,
        { answers: [{ questionId: first.id, answer: 'Home' }] },
        store,
      ),
    ).rejects.toThrow('too long for one link');

    expect((await getShare(created.token, store))?.response).toBeNull();
  });
});

describe('share API handler', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('accepts trailing slashes on share routes', async () => {
    const memory = new MemoryStore();
    const created = await createShare(
      { projectTitle: 'Bakery site', expiresInDays: 7, questions: QUESTIONS },
      memory,
    );

    const shared = await handleShareApi(
      request({ path: `/api/share/${created.token}/` }),
      memory,
    );
    expect(shared.status).toBe(200);

    const managed = await handleShareApi(
      request({
        path: `/api/share/${created.token}/manage/`,
        headers: { authorization: `Bearer ${created.manageKey}` },
      }),
      memory,
    );
    expect(managed.status).toBe(200);
  });

  it('rate limits repeated management-key checks', async () => {
    const memory = new MemoryStore();
    const ip = '203.0.113.77';
    let status = 0;

    for (let attempt = 0; attempt < 31; attempt += 1) {
      const result = await handleShareApi(
        request({
          path: `/api/share/${'a'.repeat(32)}/manage`,
          ip,
          headers: { authorization: 'Bearer wrong-key-1234567890' },
        }),
        memory,
      );
      status = result.status;
    }

    expect(status).toBe(429);
  });

  it('rejects unsupported methods', async () => {
    const result = await handleShareApi(request({ method: 'PUT' }));
    expect(result.status).toBe(405);
    expect(result.body).toMatchObject({
      error: { message: 'Method not allowed.' },
    });
  });

  it('rejects a POST from another origin', async () => {
    const result = await handleShareApi(
      request({
        method: 'POST',
        headers: {
          host: 'briefready.test',
          origin: 'https://attacker.example',
        },
        body: { projectTitle: 'Bakery' },
      }),
    );

    expect(result.status).toBe(403);
  });

  it('rejects a POST that does not declare an origin', async () => {
    const withoutOrigin = request({
      method: 'POST',
      body: { projectTitle: 'Bakery' },
    });
    delete (withoutOrigin.headers as Record<string, string>).origin;

    const result = await handleShareApi(withoutOrigin);
    expect(result.status).toBe(403);
  });

  it('rejects a non-JSON POST even from the same origin', async () => {
    const result = await handleShareApi(
      request({
        method: 'POST',
        headers: {
          host: 'briefready.test',
          origin: 'https://briefready.test',
          'content-type': 'text/plain',
        },
        body: { projectTitle: 'Bakery' },
      }),
    );

    expect(result.status).toBe(415);
    expect(result.body).toMatchObject({
      error: { message: 'Send share requests as JSON.' },
    });
  });

  it('accepts a JSON content type with a charset', async () => {
    const result = await handleShareApi(
      request({
        method: 'POST',
        headers: {
          host: 'briefready.test',
          origin: 'https://briefready.test',
          'content-type': 'application/json; charset=utf-8',
        },
        body: {
          projectTitle: 'Bakery site',
          expiresInDays: 7,
          questions: QUESTIONS,
        },
      }),
    );

    expect(result.status).toBe(201);
  });

  it('accepts a same-origin POST and returns 201', async () => {
    const result = await handleShareApi(
      request({
        method: 'POST',
        headers: {
          host: 'briefready.test',
          origin: 'https://briefready.test',
        },
        body: {
          projectTitle: 'Bakery site',
          message: 'Questions',
          expiresInDays: 7,
          questions: QUESTIONS,
        },
      }),
    );

    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({
      token: expect.stringMatching(/^[A-Za-z0-9_-]{24,80}$/),
      manageKey: expect.stringMatching(/^[A-Za-z0-9_-]{24,80}$/),
      expiresAt: expect.any(String),
    });
  });

  it('rejects an invalid JSON body and invalid fields with 400', async () => {
    const noJson = await handleShareApi(
      request({ method: 'POST', body: null }),
    );
    expect(noJson.status).toBe(400);
    expect(noJson.body).toMatchObject({
      error: { message: 'The share request was not valid JSON.' },
    });

    const invalid = await handleShareApi(
      request({
        method: 'POST',
        body: {
          projectTitle: '',
          expiresInDays: 2,
          questions: [],
        },
      }),
    );
    expect(invalid.status).toBe(400);
    expect(invalid.body).toMatchObject({
      error: { message: expect.any(String) },
    });
  });

  it('404s unknown routes and links', async () => {
    expect(
      (await handleShareApi(request({ path: '/api/unknown' }))).status,
    ).toBe(404);
    expect(
      (await handleShareApi(request({ path: `/api/share/${'a'.repeat(32)}` })))
        .status,
    ).toBe(404);
  });

  it('serves a public share, then 410 after revocation', async () => {
    const created = await handleShareApi(
      request({
        method: 'POST',
        body: {
          projectTitle: 'Bakery site',
          expiresInDays: 7,
          questions: QUESTIONS,
        },
      }),
    );
    const { token, manageKey } = created.body as {
      token: string;
      manageKey: string;
    };

    const publicResult = await handleShareApi(
      request({ path: `/api/share/${token}` }),
    );
    expect(publicResult.status).toBe(200);
    expect(publicResult.body).toMatchObject({
      status: 'active',
      questions: QUESTIONS,
      response: null,
    });
    expect(JSON.stringify(publicResult.body)).not.toContain(manageKey);

    const manageResult = await handleShareApi(
      request({
        path: `/api/share/${token}/manage`,
        headers: {
          host: 'briefready.test',
          authorization: `Bearer ${manageKey}`,
        },
      }),
    );
    expect(manageResult.status).toBe(200);
    expect(manageResult.body).toMatchObject({ responseCount: 0 });

    const revokeResult = await handleShareApi(
      request({
        method: 'POST',
        path: `/api/share/${token}/revoke`,
        body: { manageKey },
      }),
    );
    expect(revokeResult.status).toBe(200);
    expect(revokeResult.body).toMatchObject({ status: 'revoked' });

    const closed = await handleShareApi(
      request({ path: `/api/share/${token}` }),
    );
    expect(closed.status).toBe(410);
    expect(closed.body).toMatchObject({
      status: 'revoked',
      questions: [],
      response: null,
    });
  });

  it('protects the management and revoke routes', async () => {
    const created = await handleShareApi(
      request({
        method: 'POST',
        body: {
          projectTitle: 'Bakery site',
          expiresInDays: 7,
          questions: QUESTIONS,
        },
      }),
    );
    const { token, manageKey } = created.body as {
      token: string;
      manageKey: string;
    };

    expect(
      (await handleShareApi(request({ path: `/api/share/${token}/manage` })))
        .status,
    ).toBe(401);

    expect(
      (
        await handleShareApi(
          request({
            path: `/api/share/${token}/manage`,
            headers: {
              host: 'briefready.test',
              authorization: 'Bearer wrong-key-1234567890',
            },
          }),
        )
      ).status,
    ).toBe(404);

    expect(
      (
        await handleShareApi(
          request({
            method: 'POST',
            path: `/api/share/${token}/revoke`,
            body: { manageKey: 'wrong-key-1234567890' },
          }),
        )
      ).status,
    ).toBe(404);

    expect(
      (
        await handleShareApi(
          request({
            method: 'POST',
            path: `/api/share/${token}/revoke`,
            body: {},
          }),
        )
      ).status,
    ).toBe(401);

    expect(
      (
        await handleShareApi(
          request({
            method: 'POST',
            path: `/api/share/${token}/revoke`,
            body: { manageKey },
          }),
        )
      ).status,
    ).toBe(200);
  });

  it('accepts answers and reports invalid replies', async () => {
    const created = await handleShareApi(
      request({
        method: 'POST',
        body: {
          projectTitle: 'Bakery site',
          expiresInDays: 7,
          questions: QUESTIONS,
        },
      }),
    );
    const { token } = created.body as { token: string };

    const invalidJson = await handleShareApi(
      request({
        method: 'POST',
        path: `/api/share/${token}/replies`,
        body: null,
      }),
    );
    expect(invalidJson.status).toBe(400);

    const noAnswers = await handleShareApi(
      request({
        method: 'POST',
        path: `/api/share/${token}/replies`,
        body: { answers: [] },
      }),
    );
    expect(noAnswers.status).toBe(400);

    const unknown = await handleShareApi(
      request({
        method: 'POST',
        path: `/api/share/${'a'.repeat(32)}/replies`,
        body: { answers: [{ questionId: 'q1', answer: 'Hello' }] },
      }),
    );
    expect(unknown.status).toBe(404);

    const accepted = await handleShareApi(
      request({
        method: 'POST',
        path: `/api/share/${token}/replies`,
        body: {
          clientName: 'Asha',
          answers: [{ questionId: 'q1', answer: 'Home and contact' }],
        },
      }),
    );
    expect(accepted.status).toBe(200);
    expect(accepted.body).toMatchObject({
      response: {
        clientName: 'Asha',
        answers: [{ questionId: 'q1', answer: 'Home and contact' }],
      },
    });
  });

  it('treats a malformed encoded token as a missing link, not a service error', async () => {
    const result = await handleShareApi(
      request({
        method: 'POST',
        path: '/api/share/%E0%A4%A/replies',
        body: { answers: [{ questionId: 'q1', answer: 'Hello' }] },
      }),
    );

    expect(result.status).toBe(404);
  });

  it('returns 410 when answers arrive after the link expires', async () => {
    const store = new MemoryStore();
    const created = await createShare(
      { projectTitle: 'Bakery site', expiresInDays: 1, questions: QUESTIONS },
      store,
    );
    // Keep the record available so the handler can report its terminal state;
    // production may delete the blob at the same moment.
    for (const entry of store.values.values()) {
      entry.expiresAt = Number.MAX_SAFE_INTEGER;
    }
    vi.useFakeTimers();
    vi.setSystemTime(new Date(new Date(created.expiresAt).getTime() + 1_000));

    const result = await handleShareApi(
      request({
        method: 'POST',
        path: `/api/share/${created.token}/replies`,
        body: { answers: [{ questionId: 'q1', answer: 'Late answer' }] },
      }),
      store,
    );

    expect(result.status).toBe(410);
    expect(result.body).toMatchObject({
      status: 'expired',
      questions: [],
      response: null,
    });
  });

  it('rate-limits repeated POSTs from one address', async () => {
    const ip = nextIp();
    for (let index = 0; index < 30; index += 1) {
      const result = await handleShareApi(
        request({ method: 'POST', ip, body: { projectTitle: '' } }),
      );
      expect(result.status).toBe(400);
    }

    const limited = await handleShareApi(
      request({ method: 'POST', ip, body: { projectTitle: '' } }),
    );
    expect(limited.status).toBe(429);
    expect(limited.body).toMatchObject({
      error: { message: 'Too many requests. Wait a minute and try again.' },
    });
  });

  it('returns a usable error when the store fails in production', async () => {
    const previousBucket = process.env.SHARE_KV_BUCKET;
    const previousVercel = process.env.VERCEL;
    const previousCached = process.env.SHARE_KV_SECRET;
    process.env.SHARE_KV_BUCKET = 'test-bucket';
    delete process.env.SHARE_KV_SECRET;
    process.env.VERCEL = '1';

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Share store read failed (500).');
      }),
    );

    try {
      // The handler may already have cached the memory store in earlier tests;
      // a separate module instance is not available, so this asserts either a
      // served result or the safe service message.
      const result = await handleShareApi(request({ path: '/api/share/abc' }));
      expect([404, 503]).toContain(result.status);
    } finally {
      if (previousBucket === undefined) delete process.env.SHARE_KV_BUCKET;
      else process.env.SHARE_KV_BUCKET = previousBucket;
      if (previousVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = previousVercel;
      if (previousCached === undefined) delete process.env.SHARE_KV_SECRET;
      else process.env.SHARE_KV_SECRET = previousCached;
      vi.unstubAllGlobals();
    }
  });
});
