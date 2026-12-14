import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { del, get, put } from '@vercel/blob';
import { z } from 'zod';

/**
 * Self-contained share API used by both the Vercel functions and the Vite
 * development middleware. Only browser-safe fields are ever returned by the
 * public endpoints: the internal brief, source text and review items never
 * enter this store.
 */

export type SharePriority = 'high' | 'medium' | 'low';

export interface ShareQuestion {
  id: string;
  text: string;
  priority: SharePriority;
}

export interface ShareAnswer {
  questionId: string;
  answer: string;
}

export interface ShareResponse {
  clientName: string;
  answers: ShareAnswer[];
  submittedAt: string;
}

export interface ShareRecord {
  schema: 1;
  token: string;
  projectTitle: string;
  message: string;
  createdAt: string;
  expiresAt: string;
  revoked: boolean;
  manageHash: string;
  questions: ShareQuestion[];
  response: ShareResponse | null;
}

export interface PublicShare {
  token: string;
  projectTitle: string;
  message: string;
  createdAt: string;
  expiresAt: string;
  status: 'active' | 'expired' | 'revoked';
  questions: ShareQuestion[];
  response: ShareResponse | null;
}

export interface ManagedShare extends PublicShare {
  responseCount: number;
}

interface StoredValue {
  value: string;
  expiresAt: number;
}

export interface ShareStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  delete(key: string): Promise<void>;
}

const SHARE_PREFIX = 'briefready:share:';
// A revocation tombstone survives a slower submit that still holds the old
// active record. Without it, that submit could resurrect a withdrawn link.
const REVOKE_PREFIX = 'briefready:revoked:';
const MAX_TTL_SECONDS = 7 * 24 * 60 * 60;
const DEFAULT_RATE_WINDOW_MS = 60_000;
const DEFAULT_RATE_LIMIT = 30;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{24,80}$/;
const PRIORITIES = ['high', 'medium', 'low'] as const;

const questionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  text: z.string().trim().min(1).max(300),
  priority: z.enum(PRIORITIES),
});

const createSchema = z
  .object({
    projectTitle: z.string().trim().min(1).max(120),
    message: z.string().trim().max(400).default(''),
    expiresInDays: z.union([z.literal(1), z.literal(3), z.literal(7)]),
    questions: z.array(questionSchema).min(1).max(12),
  })
  .superRefine((value, context) => {
    const seen = new Set<string>();
    for (const [index, question] of value.questions.entries()) {
      if (seen.has(question.id)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['questions', index, 'id'],
          message: 'Question ids must be unique.',
        });
      }
      seen.add(question.id);
    }
  });

const replySchema = z.object({
  clientName: z.string().trim().max(80).default(''),
  answers: z
    .array(
      z.object({
        questionId: z.string().trim().min(1).max(80),
        answer: z.string().trim().max(600),
      }),
    )
    .min(1)
    .max(12),
});

// Every schema-valid submission must fit, including 12 answers of 600
// characters and 12 questions of 300 characters in three-byte scripts such as
// Devanagari. That worst case is about 36,000 bytes; this leaves headroom.
const MAX_RECORD_BYTES = 64_000;

function recordBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

function sizeError(message: string): z.ZodError {
  return new z.ZodError([
    {
      code: z.ZodIssueCode.custom,
      path: ['questions'],
      message,
    },
  ]);
}

const revokeSchema = z.object({
  manageKey: z.string().min(20).max(200),
});

class MemoryStore implements ShareStore {
  private readonly values = new Map<string, StoredValue>();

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

class KvdbStore implements ShareStore {
  private readonly base: string;
  private readonly headers: Record<string, string>;

  constructor(bucket: string, secret: string) {
    this.base = `https://kvdb.io/${encodeURIComponent(bucket)}`;
    this.headers = secret ? { Authorization: `Bearer ${secret}` } : {};
  }

  private keyUrl(key: string): string {
    return `${this.base}/${encodeURIComponent(key)}`;
  }

  async get(key: string): Promise<string | null> {
    const response = await fetch(this.keyUrl(key), {
      headers: this.headers,
      signal: AbortSignal.timeout(8_000),
    });
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new Error(`Share store read failed (${response.status}).`);
    }
    return response.text();
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    const ttl = Math.min(MAX_TTL_SECONDS, Math.max(60, Math.ceil(ttlSeconds)));
    const response = await fetch(`${this.keyUrl(key)}?ttl=${ttl}`, {
      method: 'PUT',
      headers: { ...this.headers, 'Content-Type': 'application/json' },
      body: value,
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      throw new Error(`Share store write failed (${response.status}).`);
    }
  }

  async delete(key: string): Promise<void> {
    const response = await fetch(this.keyUrl(key), {
      method: 'DELETE',
      headers: this.headers,
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok && response.status !== 404) {
      throw new Error(`Share store delete failed (${response.status}).`);
    }
  }
}

/**
 * Vercel Blob keeps the same public API contract as KVdb: one small JSON record
 * per token. Records are private, overwrite in place and carry a TTL so Blob
 * deletes them after expiry. The explicit record fields still govern expiry, so
 * a link stops working even if storage deletion is delayed.
 */
export class BlobStore implements ShareStore {
  private pathname(key: string): string {
    const name = key.startsWith(SHARE_PREFIX)
      ? key.slice(SHARE_PREFIX.length)
      : key;
    return `shares/${name}.json`;
  }

  async get(key: string): Promise<string | null> {
    const result = await get(this.pathname(key), {
      access: 'private',
      useCache: false,
      abortSignal: AbortSignal.timeout(8_000),
    });
    if (!result) return null;
    return new Response(result.stream).text();
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    const ttlDays = Math.min(7, Math.max(1, Math.ceil(ttlSeconds / 86_400)));
    await put(this.pathname(key), value, {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
      cacheControlMaxAge: 60,
      ttlDays,
      abortSignal: AbortSignal.timeout(8_000),
    });
  }

  async delete(key: string): Promise<void> {
    try {
      await del(this.pathname(key), {
        abortSignal: AbortSignal.timeout(8_000),
      });
    } catch (caught) {
      // Deleting an already-expired blob must not break a request.
      if (caught instanceof Error && /not found|404/i.test(caught.message)) {
        return;
      }
      throw caught;
    }
  }
}

let cachedStore: ShareStore | null = null;

function memoryStore(): ShareStore {
  const holder = globalThis as typeof globalThis & {
    __briefReadyShareMemory?: ShareStore;
  };
  holder.__briefReadyShareMemory ??= new MemoryStore();
  return holder.__briefReadyShareMemory;
}

function getStore(): ShareStore {
  if (cachedStore) return cachedStore;

  // KVdb remains supported for existing self-hosted deployments.
  const bucket = process.env.SHARE_KV_BUCKET?.trim();
  if (bucket) {
    cachedStore = new KvdbStore(bucket, process.env.SHARE_KV_SECRET ?? '');
    return cachedStore;
  }

  // On Vercel, use the connected private Blob store. BLOB_STORE_ID is injected
  // by `vercel storage connect`; the SDK authenticates with Vercel OIDC or the
  // optional BLOB_READ_WRITE_TOKEN. Local Vite development keeps using memory
  // so tests and `npm run dev` never write to the production store.
  const blobConfigured = Boolean(
    process.env.BLOB_STORE_ID?.trim() ||
    process.env.BLOB_READ_WRITE_TOKEN?.trim(),
  );
  if (process.env.VERCEL === '1' && blobConfigured) {
    cachedStore = new BlobStore();
    return cachedStore;
  }

  if (process.env.VERCEL === '1') {
    throw new Error(
      'Share store is not configured. Connect a Vercel Blob store (BLOB_STORE_ID) or set SHARE_KV_BUCKET.',
    );
  }

  cachedStore = memoryStore();
  return cachedStore;
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function hashesMatch(left: string, right: string): boolean {
  const a = Buffer.from(left, 'hex');
  const b = Buffer.from(right, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

function token(): string {
  return randomBytes(24).toString('base64url');
}

function manageKey(): string {
  return randomBytes(24).toString('base64url');
}

function jsonParse<T>(value: unknown): T | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return null;
    }
  }
  if (typeof value === 'object') return value as T;
  return null;
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string {
  const value = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

function sameOrigin(
  headers: Record<string, string | string[] | undefined>,
): boolean {
  const origin = headerValue(headers, 'origin');
  // A browser POST always sends Origin. Without one we cannot tell who sent
  // the request, so fail closed instead of treating it as same-origin.
  if (!origin) return false;
  const host = headerValue(headers, 'host');
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function isJsonRequest(
  headers: Record<string, string | string[] | undefined>,
): boolean {
  const contentType = headerValue(headers, 'content-type')
    .split(';')[0]
    ?.trim()
    .toLowerCase();
  return contentType === 'application/json';
}

const rateLimit = new Map<string, number[]>();

function isRateLimited(ip: string, limit = DEFAULT_RATE_LIMIT): boolean {
  const now = Date.now();
  const recent = (rateLimit.get(ip) ?? []).filter(
    (time) => now - time < DEFAULT_RATE_WINDOW_MS,
  );
  if (recent.length >= limit) {
    rateLimit.set(ip, recent);
    return true;
  }
  recent.push(now);
  rateLimit.set(ip, recent);
  if (rateLimit.size > 2_000) {
    for (const [key, times] of rateLimit) {
      if (times.every((time) => now - time >= DEFAULT_RATE_WINDOW_MS)) {
        rateLimit.delete(key);
      }
    }
  }
  return false;
}

function statusOf(record: ShareRecord, now = Date.now()) {
  if (record.revoked) return 'revoked' as const;
  if (new Date(record.expiresAt).getTime() <= now) return 'expired' as const;
  return 'active' as const;
}

function publicRecord(record: ShareRecord): PublicShare {
  const status = statusOf(record);
  return {
    token: record.token,
    projectTitle: record.projectTitle,
    message: record.message,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    status,
    questions: status === 'active' ? record.questions : [],
    response: status === 'active' ? record.response : null,
  };
}

function ttlFor(expiresAt: string): number {
  return Math.min(
    MAX_TTL_SECONDS,
    Math.max(
      60,
      Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1_000),
    ),
  );
}

async function readRecord(
  store: ShareStore,
  shareToken: string,
): Promise<ShareRecord | null> {
  if (!TOKEN_PATTERN.test(shareToken)) return null;
  const raw = await store.get(`${SHARE_PREFIX}${shareToken}`);
  if (!raw) return null;
  const record = jsonParse<ShareRecord>(raw);
  if (!record || record.schema !== 1) return null;

  const revoked = await store.get(`${REVOKE_PREFIX}${shareToken}`);
  if (revoked !== null) {
    record.revoked = true;
    record.response = null;
  }
  return record;
}

export interface CreateShareInput {
  projectTitle: string;
  message?: string;
  expiresInDays: 1 | 3 | 7;
  questions: ShareQuestion[];
}

export async function createShare(
  input: CreateShareInput,
  store: ShareStore = getStore(),
): Promise<{ token: string; manageKey: string; expiresAt: string }> {
  const parsed = createSchema.parse(input);
  const now = Date.now();
  const shareToken = token();
  const manage = manageKey();
  const expiresAt = new Date(
    now + parsed.expiresInDays * 86_400_000,
  ).toISOString();
  const record: ShareRecord = {
    schema: 1,
    token: shareToken,
    projectTitle: parsed.projectTitle,
    message: parsed.message,
    createdAt: new Date(now).toISOString(),
    expiresAt,
    revoked: false,
    manageHash: hash(manage),
    questions: parsed.questions,
    response: null,
  };
  if (recordBytes(record) > MAX_RECORD_BYTES) {
    throw sizeError(
      'These questions are too long to share. Shorten them or select fewer.',
    );
  }
  await store.set(
    `${SHARE_PREFIX}${shareToken}`,
    JSON.stringify(record),
    parsed.expiresInDays * 86_400,
  );
  return { token: shareToken, manageKey: manage, expiresAt };
}

export async function getShare(
  shareToken: string,
  store: ShareStore = getStore(),
): Promise<PublicShare | null> {
  const record = await readRecord(store, shareToken);
  return record ? publicRecord(record) : null;
}

export async function submitShareResponse(
  shareToken: string,
  input: { clientName?: string; answers: ShareAnswer[] },
  store: ShareStore = getStore(),
): Promise<PublicShare | null> {
  const parsed = replySchema.parse(input);
  const record = await readRecord(store, shareToken);
  if (!record) return null;
  if (statusOf(record) !== 'active') return publicRecord(record);

  const validIds = new Set(record.questions.map((question) => question.id));
  // One answer per question. If a client sends the same question twice, keep
  // the last non-empty answer rather than storing a duplicate record.
  const byQuestion = new Map<string, string>();
  for (const answer of parsed.answers) {
    if (!validIds.has(answer.questionId)) continue;
    const value = answer.answer.trim();
    if (value.length === 0) continue;
    byQuestion.set(answer.questionId, value);
  }
  const answers = [...byQuestion].map(([questionId, answer]) => ({
    questionId,
    answer,
  }));

  if (answers.length === 0) {
    throw new z.ZodError([
      {
        code: z.ZodIssueCode.custom,
        path: ['answers'],
        message: 'Answer at least one question before sending.',
      },
    ]);
  }

  const response = {
    clientName: parsed.clientName,
    answers,
    submittedAt: new Date().toISOString(),
  };
  const key = `${SHARE_PREFIX}${shareToken}`;

  // A revoke may have landed while the answers were validated. Re-read before
  // writing, then read again after writing because another request can still
  // interleave. The tombstone makes a late revoke win even if this write
  // replaced its record.
  const latest = await readRecord(store, shareToken);
  if (!latest) return null;
  if (statusOf(latest) !== 'active') return publicRecord(latest);

  latest.response = response;
  if (recordBytes(latest) > MAX_RECORD_BYTES) {
    throw new z.ZodError([
      {
        code: z.ZodIssueCode.custom,
        path: ['answers'],
        message:
          'These answers are too long for one link. Shorten them, or ask the sender for separate links.',
      },
    ]);
  }
  await store.set(key, JSON.stringify(latest), ttlFor(latest.expiresAt));

  const after = await readRecord(store, shareToken);
  if (!after) return null;
  if (statusOf(after) !== 'active') {
    after.revoked = true;
    after.response = null;
    await store.set(key, JSON.stringify(after), ttlFor(after.expiresAt));
    return publicRecord(after);
  }
  return publicRecord(after);
}

export async function getManagedShare(
  shareToken: string,
  manage: string,
  store: ShareStore = getStore(),
): Promise<ManagedShare | null> {
  const record = await readRecord(store, shareToken);
  if (!record) return null;
  if (!hashesMatch(record.manageHash, hash(manage))) return null;
  const publicValue = publicRecord(record);
  return {
    ...publicValue,
    responseCount: record.response?.answers.length ?? 0,
  };
}

export async function revokeShare(
  shareToken: string,
  manage: string,
  store: ShareStore = getStore(),
): Promise<PublicShare | null> {
  const record = await readRecord(store, shareToken);
  if (!record) return null;
  if (!hashesMatch(record.manageHash, hash(manage))) return null;

  const ttl = ttlFor(record.expiresAt);
  // Write the tombstone first: if the record write fails or races with a
  // submit, every later read still sees the link as revoked.
  await store.set(`${REVOKE_PREFIX}${shareToken}`, '1', ttl);

  record.revoked = true;
  record.response = null;
  await store.set(`${SHARE_PREFIX}${shareToken}`, JSON.stringify(record), ttl);
  return publicRecord(record);
}

export interface ShareApiRequest {
  method: string;
  path: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  ip?: string;
}

export interface ShareApiResult {
  status: number;
  body: unknown;
}

function error(status: number, message: string): ShareApiResult {
  return { status, body: { error: { message } } };
}

/**
 * One handler for every share endpoint, so the Vercel functions and the local
 * Vite middleware cannot drift apart.
 */
export async function handleShareApi(
  request: ShareApiRequest,
  store?: ShareStore,
): Promise<ShareApiResult> {
  const pathname =
    (request.path.split('?')[0] ?? '').replace(/\/+$/u, '') || '/';
  const method = request.method.toUpperCase();

  if (method !== 'GET' && method !== 'POST') {
    return error(405, 'Method not allowed.');
  }
  if (method === 'POST' && !sameOrigin(request.headers)) {
    return error(403, 'This request must come from BriefReady itself.');
  }
  if (method === 'POST' && !isJsonRequest(request.headers)) {
    return error(415, 'Send share requests as JSON.');
  }

  const ip = request.ip || 'unknown';
  const manageRead = method === 'GET' && pathname.endsWith('/manage');
  if ((method === 'POST' || manageRead) && isRateLimited(ip)) {
    return error(429, 'Too many requests. Wait a minute and try again.');
  }

  try {
    const activeStore = store ?? getStore();

    if (pathname === '/api/shares' && method === 'POST') {
      const parsed = jsonParse<CreateShareInput>(request.body);
      if (!parsed) return error(400, 'The share request was not valid JSON.');
      const result = await createShare(parsed, activeStore);
      return { status: 201, body: result };
    }

    const match = pathname.match(
      /^\/api\/share\/([^/]+)(?:\/(manage|replies|revoke))?$/,
    );
    if (!match) return error(404, 'Not found.');

    let shareToken: string;
    try {
      shareToken = decodeURIComponent(match[1] ?? '');
    } catch {
      return error(404, 'Not found.');
    }
    const action = match[2];

    if (!action && method === 'GET') {
      const share = await getShare(shareToken, activeStore);
      if (!share) return error(404, 'This client link does not exist.');
      return { status: share.status === 'active' ? 200 : 410, body: share };
    }

    if (action === 'manage' && method === 'GET') {
      const manage = headerValue(request.headers, 'authorization').replace(
        /^Bearer\s+/i,
        '',
      );
      if (!manage) return error(401, 'A management key is required.');
      const share = await getManagedShare(shareToken, manage, activeStore);
      if (!share)
        return error(404, 'This link does not exist or the key is wrong.');
      return { status: 200, body: share };
    }

    if (action === 'replies' && method === 'POST') {
      const parsed = jsonParse<{ clientName?: string; answers: ShareAnswer[] }>(
        request.body,
      );
      if (!parsed) return error(400, 'The reply was not valid JSON.');
      const share = await submitShareResponse(shareToken, parsed, activeStore);
      if (!share) return error(404, 'This client link does not exist.');
      return { status: share.status === 'active' ? 200 : 410, body: share };
    }

    if (action === 'revoke' && method === 'POST') {
      const parsed = jsonParse<{ manageKey?: string }>(request.body);
      const manage = revokeSchema.safeParse(parsed);
      if (!manage.success) return error(401, 'A management key is required.');
      const share = await revokeShare(
        shareToken,
        manage.data.manageKey,
        activeStore,
      );
      if (!share)
        return error(404, 'This link does not exist or the key is wrong.');
      return { status: 200, body: share };
    }

    return error(404, 'Not found.');
  } catch (caught) {
    if (caught instanceof z.ZodError) {
      const message = caught.issues[0]?.message ?? 'The request was not valid.';
      return error(400, message);
    }
    const message =
      caught instanceof Error ? caught.message : 'Share service unavailable.';
    return {
      status: 503,
      body: {
        error: {
          message:
            message.includes('SHARE_KV_') || message.includes('Share store')
              ? 'Share links are not available right now. The brief itself still works.'
              : 'Share links are not available right now. Try again shortly.',
        },
      },
    };
  }
}
