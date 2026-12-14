import { describe, expect, it } from 'vitest';
import { analyze, analyzeWithReply } from '../analyze';
import { detectScopeChanges } from '../scope';

describe('detectScopeChanges', () => {
  it('detects agreed, new, and answered requirements from a client reply', () => {
    const original = 'Build a 5-page website.';
    const reply =
      'Can you also add an admin dashboard? Budget is ₹50,000.';
    const baseline = analyze(original);
    const updated = analyzeWithReply(original, reply);

    const report = detectScopeChanges(baseline, updated);

    expect(report.hasChanges).toBe(true);
    expect(report.summary.agreed).toBeGreaterThanOrEqual(2);
    expect(report.summary.added).toBeGreaterThanOrEqual(1);
    expect(report.summary.answered).toBeGreaterThanOrEqual(1);
    expect(
      report.entries.some(
        (entry) =>
          entry.kind === 'added' &&
          entry.afterText?.toLowerCase().includes('dashboard'),
      ),
    ).toBe(true);
    expect(
      report.entries.some(
        (entry) =>
          entry.kind === 'answered' && entry.decisionKey === 'budget',
      ),
    ).toBe(true);
  });

  it('detects conflicting scope changes between original and reply', () => {
    const original = 'The website will have 5 pages.';
    const reply = 'Actually make it 8 pages.';
    const baseline = analyze(original);
    const updated = analyzeWithReply(original, reply);

    const report = detectScopeChanges(baseline, updated);

    expect(report.hasChanges).toBe(true);
    expect(report.summary.conflicted).toBeGreaterThanOrEqual(1);
    expect(
      report.entries.some(
        (entry) =>
          entry.kind === 'conflicted' &&
          entry.decisionKey === 'pages_screens',
      ),
    ).toBe(true);
  });

  it('detects removed requirements when superseded by exclusions', () => {
    const original = 'Build a website with login and online payments.';
    const reply = 'No login or online payments.';
    const baseline = analyze(original);
    const updated = analyzeWithReply(original, reply);

    const report = detectScopeChanges(baseline, updated);

    expect(report.hasChanges).toBe(true);
    expect(report.summary.removed).toBeGreaterThanOrEqual(1);
    expect(
      report.entries.some(
        (entry) =>
          entry.kind === 'removed' &&
          entry.beforeText?.toLowerCase().includes('login'),
      ),
    ).toBe(true);
  });
});
