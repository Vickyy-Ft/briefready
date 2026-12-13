import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const blob = vi.hoisted(() => ({
  put: vi.fn(),
  get: vi.fn(),
  del: vi.fn(),
}));

vi.mock('@vercel/blob', () => blob);

import { BlobStore } from '../../api/_share';

const TOKEN = 'briefready:share:abcDEF1234567890abcDEF12';

function stream(text: string): ReadableStream<Uint8Array> {
  return new Response(text).body as ReadableStream<Uint8Array>;
}

describe('BlobStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('writes a private overwriteable JSON record with a bounded TTL', async () => {
    blob.put.mockResolvedValue({});
    const store = new BlobStore();

    await store.set(TOKEN, '{"schema":1}', 7 * 86_400);

    expect(blob.put).toHaveBeenCalledWith(
      'shares/abcDEF1234567890abcDEF12.json',
      '{"schema":1}',
      expect.objectContaining({
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'application/json',
        ttlDays: 7,
      }),
    );
    const options = blob.put.mock.calls[0]?.[2] as { ttlDays: number };
    expect(options.ttlDays).toBeGreaterThanOrEqual(1);
    expect(options.ttlDays).toBeLessThanOrEqual(7);
  });

  it('rounds a short remaining TTL up to one day and never exceeds seven', async () => {
    blob.put.mockResolvedValue({});
    const store = new BlobStore();

    await store.set(TOKEN, '{}', 60);
    await store.set(TOKEN, '{}', 30 * 86_400);

    expect(blob.put.mock.calls[0]?.[2]).toMatchObject({ ttlDays: 1 });
    expect(blob.put.mock.calls[1]?.[2]).toMatchObject({ ttlDays: 7 });
  });

  it('reads a record without the cached copy', async () => {
    blob.get.mockResolvedValue({
      statusCode: 200,
      stream: stream('{"ok":true}'),
    });
    const store = new BlobStore();

    await expect(store.get(TOKEN)).resolves.toBe('{"ok":true}');
    expect(blob.get).toHaveBeenCalledWith(
      'shares/abcDEF1234567890abcDEF12.json',
      expect.objectContaining({ access: 'private', useCache: false }),
    );
  });

  it('returns null when the record does not exist', async () => {
    blob.get.mockResolvedValue(null);
    const store = new BlobStore();

    await expect(store.get(TOKEN)).resolves.toBeNull();
  });

  it('deletes a record and tolerates an already-missing blob', async () => {
    blob.del.mockResolvedValue(undefined);
    const store = new BlobStore();

    await store.delete(TOKEN);
    expect(blob.del).toHaveBeenCalledWith(
      'shares/abcDEF1234567890abcDEF12.json',
      expect.objectContaining({ abortSignal: expect.anything() }),
    );

    blob.del.mockRejectedValueOnce(new Error('Blob not found (404).'));
    await expect(store.delete(TOKEN)).resolves.toBeUndefined();

    blob.del.mockRejectedValueOnce(new Error('Blob service unavailable.'));
    await expect(store.delete(TOKEN)).rejects.toThrow(
      'Blob service unavailable.',
    );
  });
});

describe('share store selection', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('fails closed on Vercel when no store is configured', async () => {
    vi.resetModules();
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('BLOB_STORE_ID', '');
    vi.stubEnv('BLOB_READ_WRITE_TOKEN', '');
    vi.stubEnv('SHARE_KV_BUCKET', '');

    const isolated = await import('../../api/_share');
    const result = await isolated.handleShareApi({
      method: 'POST',
      path: '/api/shares',
      headers: {
        host: 'briefready.test',
        origin: 'https://briefready.test',
        'content-type': 'application/json',
      },
      ip: '203.0.113.7',
      body: {
        projectTitle: 'Bakery site',
        expiresInDays: 1,
        questions: [{ id: 'q1', text: 'Budget?', priority: 'high' }],
      },
    });

    expect(result).toEqual({
      status: 503,
      body: {
        error: {
          message:
            'Share links are not available right now. The brief itself still works.',
        },
      },
    });
    expect(blob.put).not.toHaveBeenCalled();
  });

  it('uses the connected Vercel Blob store in production', async () => {
    vi.resetModules();
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('BLOB_STORE_ID', 'store_test');
    blob.put.mockResolvedValue({});

    const isolated = await import('../../api/_share');
    const result = await isolated.handleShareApi({
      method: 'POST',
      path: '/api/shares',
      headers: {
        host: 'briefready.test',
        origin: 'https://briefready.test',
        'content-type': 'application/json',
      },
      ip: '203.0.113.8',
      body: {
        projectTitle: 'Bakery site',
        expiresInDays: 3,
        questions: [{ id: 'q1', text: 'Budget?', priority: 'high' }],
      },
    });

    expect(result.status).toBe(201);
    expect(blob.put).toHaveBeenCalledWith(
      expect.stringMatching(/^shares\/[A-Za-z0-9_-]{24,80}\.json$/),
      expect.stringContaining('"projectTitle":"Bakery site"'),
      expect.objectContaining({ access: 'private', ttlDays: 3 }),
    );
  });
});
