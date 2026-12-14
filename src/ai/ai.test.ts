import { describe, expect, it, vi } from 'vitest';
import { analyze } from '../engine/analyze';
import { fetchAiItems } from './client';
import { mergeWithAi } from './merge';

function response(payload: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => payload,
  } as unknown as Response;
}

function mockFetch(result: Promise<Response> | Response) {
  return vi.fn(() => Promise.resolve(result));
}

function asFetch(mock: ReturnType<typeof mockFetch>): typeof fetch {
  return mock as unknown as typeof fetch;
}

describe('fetchAiItems', () => {
  it('posts the request to the same-origin endpoint and keeps exact quotes', async () => {
    const input = 'Build a website.';
    const fetchMock = mockFetch(
      response({
        items: [
          {
            label: 'confirmed',
            category: 'deliverable',
            quote: 'website',
            reason: 'The client names the deliverable.',
          },
        ],
      }),
    );

    const items = await fetchAiItems(input, { fetchImpl: asFetch(fetchMock) });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe('/api/analyze');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ request: input });

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      label: 'confirmed',
      category: 'deliverable',
      source: 'ai',
      origin: 'request',
    });
    expect(items[0]?.quote).toEqual({ text: 'website', start: 8, end: 15 });
  });

  it('maps repeated quotes in order and rejects partial words', async () => {
    const input = 'Login page. Login page. Build an application.';
    const fetchMock = mockFetch(
      response({
        items: [
          {
            label: 'confirmed',
            category: 'feature',
            quote: 'Login page',
            reason: 'First mention.',
          },
          {
            label: 'confirmed',
            category: 'feature',
            quote: 'Login page',
            reason: 'Second mention.',
          },
          {
            label: 'confirmed',
            category: 'deliverable',
            quote: 'app',
            reason: 'Only appears inside "application".',
          },
        ],
      }),
    );

    const items = await fetchAiItems(input, { fetchImpl: asFetch(fetchMock) });

    expect(items.map((item) => item.quote?.start)).toEqual([0, 12]);
    expect(items.map((item) => item.quote?.text)).toEqual([
      'Login page',
      'Login page',
    ]);
  });

  it('drops a quote that is not present exactly in the request', async () => {
    const fetchMock = mockFetch(
      response({
        items: [
          {
            label: 'confirmed',
            category: 'deliverable',
            quote: 'website',
            reason: 'Named by the client.',
          },
          {
            label: 'confirmed',
            category: 'feature',
            quote: 'mobile app',
            reason: 'Not actually in the request.',
          },
        ],
      }),
    );

    const items = await fetchAiItems('Build a website.', {
      fetchImpl: asFetch(fetchMock),
    });

    expect(items).toHaveLength(1);
    expect(items[0]?.quote?.text).toBe('website');
  });

  it('rejects invalid JSON', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('Unexpected token');
        },
      } as unknown as Response),
    );

    await expect(
      fetchAiItems('Build a website.', {
        fetchImpl: fetchMock as unknown as typeof fetch,
      }),
    ).rejects.toThrow(SyntaxError);
  });

  it('rejects a response that does not match the schema', async () => {
    const fetchMock = mockFetch(
      response({
        items: [
          {
            label: 'missing',
            category: 'budget',
            quote: 'website',
            reason: '',
          },
        ],
      }),
    );

    await expect(
      fetchAiItems('Build a website.', { fetchImpl: asFetch(fetchMock) }),
    ).rejects.toThrow();
  });

  it('rejects a non-OK response', async () => {
    const fetchMock = mockFetch({
      ok: false,
      status: 429,
      json: async () => ({}),
    } as Response);

    await expect(
      fetchAiItems('Build a website.', { fetchImpl: asFetch(fetchMock) }),
    ).rejects.toThrow('status 429');
  });

  it('rejects when the request times out', async () => {
    const fetchMock = vi.fn(
      () => new Promise<Response>(() => undefined),
    ) as unknown as typeof fetch;

    await expect(
      fetchAiItems('Build a website.', { fetchImpl: fetchMock, timeoutMs: 10 }),
    ).rejects.toThrow('timed out');
  });
});

describe('mergeWithAi', () => {
  it('adds suggestions without removing or relabelling rules items', async () => {
    const input = 'Build a website for a bakery.';
    const rules = analyze(input);
    const fetchMock = mockFetch(
      response({
        items: [
          {
            label: 'confirmed',
            category: 'deliverable',
            quote: 'bakery',
            reason: 'The client names the business.',
          },
        ],
      }),
    );
    const aiItems = await fetchAiItems(input, {
      fetchImpl: asFetch(fetchMock),
    });

    const merged = mergeWithAi(rules, aiItems, input);
    const ruleIds = new Set(rules.items.map((item) => item.id));

    for (const id of ruleIds) {
      expect(merged.items.some((item) => item.id === id)).toBe(true);
    }
    const added = merged.items.filter((item) => item.source === 'ai');
    expect(added).toHaveLength(1);
    expect(added[0]?.quote?.text).toBe('bakery');
  });

  it('drops an AI item that repeats a rules quote exactly', () => {
    const input = 'Build a website.';
    const rules = analyze(input);
    const aiItems = [
      {
        id: 'ai-0-6-13',
        label: 'unclear' as const,
        category: 'deliverable' as const,
        title: 'Deliverable',
        quote: { text: 'website', start: 6, end: 13 },
        reason: 'A cautious reading of the same quote.',
        source: 'ai' as const,
        origin: 'request' as const,
        priority: 'medium' as const,
      },
    ];

    const merged = mergeWithAi(rules, aiItems, input);

    expect(merged.items.some((item) => item.source === 'ai')).toBe(false);
    expect(
      merged.items.find((item) => item.quote?.text === 'website')?.label,
    ).toBe('confirmed');
  });

  it('keeps the new part of an AI quote that overlaps rules evidence', () => {
    const input = 'Build a website with login and SMS alerts.';
    const rules = analyze(input);
    const start = input.indexOf('login and SMS alerts');
    const aiItems = [
      {
        id: 'ai-0',
        label: 'confirmed' as const,
        category: 'feature' as const,
        decisionKey: 'features' as const,
        title: 'Feature',
        quote: {
          text: 'login and SMS alerts',
          start,
          end: start + 'login and SMS alerts'.length,
        },
        reason: 'The client lists two features.',
        source: 'ai' as const,
        origin: 'request' as const,
        priority: 'high' as const,
      },
    ];

    const merged = mergeWithAi(rules, aiItems, input);
    const added = merged.items.filter((item) => item.source === 'ai');

    expect(added).toHaveLength(1);
    expect(added[0]?.quote?.text).toBe('SMS alerts');
    expect(
      merged.brief,
      'the rules-confirmed login item must remain in the brief',
    ).toContain('"login"');
  });

  it('keeps both sides when rules evidence sits inside an AI quote', () => {
    const input = 'Build a website with SMS alerts and login and email alerts.';
    const rules = analyze(input);
    const start = input.indexOf('SMS alerts and login and email alerts');
    const aiItems = [
      {
        id: 'ai-0',
        label: 'confirmed' as const,
        category: 'feature' as const,
        decisionKey: 'features' as const,
        title: 'Feature',
        quote: {
          text: 'SMS alerts and login and email alerts',
          start,
          end: start + 'SMS alerts and login and email alerts'.length,
        },
        reason: 'The client lists three features.',
        source: 'ai' as const,
        origin: 'request' as const,
        priority: 'high' as const,
      },
    ];

    const merged = mergeWithAi(rules, aiItems, input);
    const added = merged.items.filter((item) => item.source === 'ai');

    expect(added.map((item) => item.quote?.text)).toEqual([
      'SMS alerts',
      'email alerts',
    ]);
  });

  it('never lets AI settle a tracked decision on its own', () => {
    const input = 'Build a website. Perhaps a loyalty programme.';
    const rules = analyze(input);
    const start = input.indexOf('a loyalty programme');
    const aiItems = [
      {
        id: 'ai-0',
        label: 'confirmed' as const,
        category: 'feature' as const,
        decisionKey: 'features' as const,
        title: 'Feature',
        quote: {
          text: 'a loyalty programme',
          start,
          end: start + 'a loyalty programme'.length,
        },
        reason: 'The client mentions a loyalty programme.',
        source: 'ai' as const,
        origin: 'request' as const,
        priority: 'high' as const,
      },
    ];

    const merged = mergeWithAi(rules, aiItems, input);
    const added = merged.items.find((item) => item.source === 'ai');

    expect(added?.label).toBe('unclear');
    expect(added?.suggestedQuestion).toBeTruthy();
    const settledBrief = merged.brief.split('## Needs clarification')[0] ?? '';
    expect(settledBrief).not.toMatch(/loyalty/i);
  });

  it('keeps hedged AI wording Unclear even without a decision', () => {
    const input = 'Build a website. Perhaps a loyalty programme.';
    const rules = analyze(input);
    const start = input.indexOf('Perhaps a loyalty programme');
    const aiItems = [
      {
        id: 'ai-0',
        label: 'confirmed' as const,
        category: 'deliverable' as const,
        title: 'Deliverable',
        quote: {
          text: 'Perhaps a loyalty programme',
          start,
          end: start + 'Perhaps a loyalty programme'.length,
        },
        reason: 'The client may want this.',
        source: 'ai' as const,
        origin: 'request' as const,
        priority: 'medium' as const,
      },
    ];

    const merged = mergeWithAi(rules, aiItems, input);
    const added = merged.items.find((item) => item.source === 'ai');

    expect(added?.label).toBe('unclear');
  });

  it('keeps negated AI wording Unclear', () => {
    const input = 'Build a website. No loyalty programme.';
    const rules = analyze(input);
    const start = input.indexOf('No loyalty programme');
    const aiItems = [
      {
        id: 'ai-0',
        label: 'confirmed' as const,
        category: 'feature' as const,
        title: 'Feature',
        quote: {
          text: 'No loyalty programme',
          start,
          end: start + 'No loyalty programme'.length,
        },
        reason: 'The client does not want a loyalty programme.',
        source: 'ai' as const,
        origin: 'request' as const,
        priority: 'medium' as const,
      },
    ];

    const merged = mergeWithAi(rules, aiItems, input);
    const added = merged.items.find((item) => item.source === 'ai');

    expect(added?.label).toBe('unclear');
  });

  it('demotes a conflict-labelled AI confirmation', () => {
    const input =
      'Build a website. The brief and call disagree about the budget.';
    const rules = analyze(input);
    const start = input.indexOf('The brief and call disagree');
    const aiItems = [
      {
        id: 'ai-0',
        label: 'confirmed' as const,
        category: 'conflict' as const,
        title: 'Conflict',
        quote: {
          text: 'The brief and call disagree about the budget',
          start,
          end: start + 'The brief and call disagree about the budget'.length,
        },
        reason: 'The model thinks the sources disagree.',
        source: 'ai' as const,
        origin: 'request' as const,
        priority: 'high' as const,
      },
    ];

    const merged = mergeWithAi(rules, aiItems, input);
    const added = merged.items.find((item) => item.source === 'ai');

    expect(added?.label).toBe('unclear');
    expect(added?.category).toBe('conflict');
  });

  it('drops a generic prefix left over after a rules overlap', () => {
    const input = 'Build a website.';
    const rules = analyze(input);
    const aiItems = [
      {
        id: 'ai-0',
        label: 'confirmed' as const,
        category: 'deliverable' as const,
        title: 'Website',
        quote: { text: 'Build a website', start: 0, end: 15 },
        reason: 'The client asks for a website.',
        source: 'ai' as const,
        origin: 'request' as const,
        priority: 'high' as const,
      },
    ];

    const merged = mergeWithAi(rules, aiItems, input);

    expect(merged.items.some((item) => item.source === 'ai')).toBe(false);
    expect(
      merged.items.find((item) => item.quote?.text === 'website')?.label,
    ).toBe('confirmed');
  });
});
