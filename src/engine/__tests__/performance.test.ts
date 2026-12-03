import { describe, expect, it } from 'vitest';
import { analyze } from '../analyze';
import { FIXTURES, LONG_REQUEST } from '../fixtures';

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted[middle] ?? Number.POSITIVE_INFINITY;
}

function time(input: string): number {
  const start = performance.now();
  analyze(input);
  return performance.now() - start;
}

describe('performance', () => {
  it('analyses a 6,000-character request in under 50 ms', () => {
    expect(LONG_REQUEST).toHaveLength(6_000);

    for (let index = 0; index < 5; index += 1) {
      analyze(LONG_REQUEST);
    }

    const samples = Array.from({ length: 15 }, () => time(LONG_REQUEST));
    const measured = median(samples);

    expect(
      measured,
      `median ${measured.toFixed(2)} ms; samples: ${samples
        .map((sample) => sample.toFixed(2))
        .join(', ')}`,
    ).toBeLessThan(50);
  });

  it('analyses a dense 6,000-character request in under 50 ms', () => {
    const sentence =
      'We need a modern, clean, simple website with login, payments, search, booking, chat, analytics, a blog, an admin panel, a contact form and notifications. ASAP. Budget is ₹40,000 by 15 January. Pages: Home, About, Contact. I will send the copy. Two revisions. Done when the owner signs off. Hosting included. WordPress. ';
    const input = sentence
      .repeat(Math.ceil(6_000 / sentence.length))
      .slice(0, 6_000);
    expect(input).toHaveLength(6_000);

    for (let index = 0; index < 5; index += 1) {
      analyze(input);
    }

    const samples = Array.from({ length: 15 }, () => time(input));
    const measured = median(samples);

    expect(
      measured,
      `median ${measured.toFixed(2)} ms; samples: ${samples
        .map((sample) => sample.toFixed(2))
        .join(', ')}`,
    ).toBeLessThan(50);
  });

  it('stays fast for the longest fixture in the suite', () => {
    const longest = FIXTURES.reduce((current, fixture) =>
      fixture.text.length > current.text.length ? fixture : current,
    );
    expect(longest.text.length).toBeGreaterThan(0);
    expect(time(longest.text)).toBeLessThan(50);
  });
});
