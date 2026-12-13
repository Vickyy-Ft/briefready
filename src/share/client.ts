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

export interface CreatedShare {
  token: string;
  manageKey: string;
  expiresAt: string;
}

export interface ManagedLink {
  token: string;
  manageKey: string;
  projectTitle: string;
  createdAt: string;
  expiresAt: string;
  workspaceId?: string;
}

const LINKS_KEY = 'briefready.shares.v1';
const MAX_LINKS = 12;
const REQUEST_TIMEOUT_MS = 12_000;

export class ShareApiError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
    this.name = 'ShareApiError';
  }
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function validLink(value: unknown): value is ManagedLink {
  if (!value || typeof value !== 'object') return false;
  const link = value as Record<string, unknown>;
  return (
    typeof link.token === 'string' &&
    typeof link.manageKey === 'string' &&
    typeof link.projectTitle === 'string' &&
    typeof link.createdAt === 'string' &&
    typeof link.expiresAt === 'string'
  );
}

export function loadManagedLinks(): ManagedLink[] {
  const store = storage();
  if (!store) return [];
  try {
    const parsed: unknown = JSON.parse(store.getItem(LINKS_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(validLink).slice(0, MAX_LINKS);
  } catch {
    return [];
  }
}

export function saveManagedLinks(links: ManagedLink[]): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(LINKS_KEY, JSON.stringify(links.slice(0, MAX_LINKS)));
  } catch {
    // A full or blocked localStorage should never break the brief.
  }
}

export function rememberManagedLink(link: ManagedLink): ManagedLink[] {
  const links = loadManagedLinks().filter(
    (entry) => entry.token !== link.token,
  );
  const next = [link, ...links].slice(0, MAX_LINKS);
  saveManagedLinks(next);
  return next;
}

export function forgetManagedLink(token: string): ManagedLink[] {
  const next = loadManagedLinks().filter((entry) => entry.token !== token);
  saveManagedLinks(next);
  return next;
}

export function clearManagedLinks(): void {
  try {
    storage()?.removeItem(LINKS_KEY);
  } catch {
    // The caller still clears its in-memory links.
  }
}

export function linksForWorkspace(workspaceId: string | null): ManagedLink[] {
  const links = loadManagedLinks();
  if (!workspaceId) return links;
  return links.filter(
    (link) =>
      link.workspaceId === undefined || link.workspaceId === workspaceId,
  );
}

export function forgetLinksForWorkspace(workspaceId: string): ManagedLink[] {
  const removed = loadManagedLinks().filter(
    (link) => link.workspaceId === workspaceId,
  );
  const next = loadManagedLinks().filter(
    (link) => link.workspaceId !== workspaceId,
  );
  saveManagedLinks(next);
  return removed;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  acceptedStatuses: number[] = [],
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(path, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
    const text = await response.text();
    let body: unknown = null;
    try {
      body = text ? (JSON.parse(text) as unknown) : null;
    } catch {
      body = null;
    }

    // A terminal share arrives as a normal body with 410. An error body with
    // the same status is still a failure and must explain itself in the form.
    const accepted =
      acceptedStatuses.includes(response.status) &&
      !(body && typeof body === 'object' && 'error' in body);

    if (!response.ok && !accepted) {
      const message =
        body &&
        typeof body === 'object' &&
        'error' in body &&
        body.error &&
        typeof body.error === 'object' &&
        'message' in body.error &&
        typeof body.error.message === 'string'
          ? body.error.message
          : `The client link service returned ${response.status}.`;
      throw new ShareApiError(message, response.status);
    }

    return body as T;
  } catch (caught) {
    if (caught instanceof ShareApiError) throw caught;
    if (
      controller.signal.aborted ||
      (caught instanceof DOMException && caught.name === 'AbortError')
    ) {
      throw new ShareApiError(
        'The client link service took too long to answer. Try again.',
      );
    }
    throw new ShareApiError(
      'The client link service could not be reached. Check your connection and try again.',
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export async function createClientLink(input: {
  projectTitle: string;
  message: string;
  expiresInDays: 1 | 3 | 7;
  questions: ShareQuestion[];
}): Promise<CreatedShare> {
  return requestJson<CreatedShare>('/api/shares', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchClientShare(token: string): Promise<PublicShare> {
  return requestJson<PublicShare>(
    `/api/share/${encodeURIComponent(token)}`,
    {},
    [410],
  );
}

export async function submitClientAnswers(
  token: string,
  input: { clientName: string; answers: ShareAnswer[] },
): Promise<PublicShare> {
  return requestJson<PublicShare>(
    `/api/share/${encodeURIComponent(token)}/replies`,
    { method: 'POST', body: JSON.stringify(input) },
    [410],
  );
}

export async function fetchManagedShare(
  link: ManagedLink,
): Promise<ManagedShare> {
  return requestJson<ManagedShare>(
    `/api/share/${encodeURIComponent(link.token)}/manage`,
    { headers: { Authorization: `Bearer ${link.manageKey}` } },
  );
}

export async function revokeManagedLink(
  link: ManagedLink,
): Promise<PublicShare> {
  return requestJson<PublicShare>(
    `/api/share/${encodeURIComponent(link.token)}/revoke`,
    {
      method: 'POST',
      body: JSON.stringify({ manageKey: link.manageKey }),
    },
  );
}

export function portalLink(token: string): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#/portal/${token}`;
}

export function readPortalToken(hash: string): string | null {
  const match = hash.match(
    /^#\/portal\/([A-Za-z0-9_-]{24,80})\/?(?:\?[^#]*)?$/,
  );
  return match?.[1] ?? null;
}

export function responseAsClientReply(share: ManagedShare): string {
  // Import only what the client actually wrote. Question text and question ids
  // stay in the portal as metadata: echoing either into the reply would let a
  // non-answer such as "No, not sure yet" pick up a keyword and settle a
  // decision.
  const lines = share.response?.answers
    .map((answer, index) => `${index + 1}. ${answer.answer}`)
    .join('\n\n');

  return [
    `Answers submitted through the BriefReady client link${share.response?.clientName ? ` by ${share.response.clientName}` : ''}:`,
    '',
    lines || 'No answers were submitted.',
  ].join('\n');
}
