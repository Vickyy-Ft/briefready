import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test('paste-to-copy flow works end to end', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: 'Paste one client request' }),
  ).toBeVisible();
  await expect(
    page.getByText('Your request is processed in this session and not stored.'),
  ).toBeVisible();
  await expect(page.getByLabel('AI assist')).not.toBeChecked();

  await page.getByRole('button', { name: 'Try example' }).click();
  await expect(
    page.getByRole('textbox', { name: 'Client request' }),
  ).toHaveValue('Build a modern website quickly');

  await page.getByRole('button', { name: 'Analyse' }).click();
  await expect(
    page.getByText('1 Confirmed, 2 Unclear, 8 Missing'),
  ).toBeVisible();
  await expect(page.locator('button.quote-mark')).toHaveCount(3);

  await page.getByRole('button', { name: 'Unclear 2' }).click();
  await expect(page.getByText(/2 items shown/)).toBeVisible();
  await page.getByRole('button', { name: /Unclear quote: modern/ }).click();
  await expect(page.locator('li[data-selected="true"]')).toHaveCount(1);

  await page.getByRole('tab', { name: 'Brief' }).click();
  const brief = page.getByLabel('Brief (editable Markdown)');
  await expect(brief).toContainText('# Project brief (draft)');

  await brief.fill('# Edited brief\n\nBudget: To be confirmed');
  const editedBrief = await brief.inputValue();
  await page.getByRole('button', { name: 'Copy brief' }).click();
  await expect(page.getByText('Copied.', { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        navigator.clipboard
          .readText()
          .then((text) => text.replace(/\r\n/g, '\n')),
      ),
    )
    .toBe(editedBrief);

  await page.getByRole('button', { name: 'Reset to generated' }).click();
  await expect(brief).toContainText('# Project brief (draft)');

  await page.getByRole('tab', { name: 'Checklist' }).click();
  const checklistRows = page.getByLabel(/Checklist item \d+/);
  const rowCount = await checklistRows.count();
  expect(rowCount).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Add row' }).click();
  await expect(checklistRows).toHaveCount(rowCount + 1);

  await page.getByRole('tab', { name: 'Questions' }).click();
  const questions = page.getByLabel(/Question \d+ text/);
  await expect(questions).toHaveCount(8);
  await page.getByRole('button', { name: 'Show 2 more' }).click();
  await expect(questions).toHaveCount(10);

  await page
    .getByLabel("Paste the client's reply")
    .fill('The deadline is 15 March 2027. Budget is ₹40,000.');
  await page.getByRole('button', { name: 'Update brief' }).click();
  await expect(page.getByRole('tab', { name: 'Brief' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByLabel('Brief (editable Markdown)')).toContainText(
    '15 March',
  );

  await page.getByRole('tab', { name: 'Review' }).click();
  await expect(
    page.getByRole('region', { name: 'Request and client reply' }),
  ).toBeVisible();
  await expect(
    page.getByText('Updated from client reply').first(),
  ).toBeVisible();

  await page.locator('summary').filter({ hasText: 'Export' }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Brief (.md)' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('briefready-brief.md');
});

test('offers examples and exposes decision coverage', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Bakery store' }).click();
  await expect(
    page.getByRole('textbox', { name: 'Client request' }),
  ).toHaveValue(/online store/);

  await page.getByRole('button', { name: 'Analyse' }).click();
  await expect(page.getByText('2 of 10 settled')).toBeVisible();
  await expect(page.getByText('2 settled')).toBeVisible();

  await page.getByRole('button', { name: 'Open questions' }).click();
  await expect(page.getByRole('tab', { name: 'Questions' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await page.getByRole('button', { name: 'Detailed brief' }).click();
  await page.getByRole('button', { name: 'Analyse' }).click();
  await expect(page.getByText('10 of 10 settled')).toBeVisible();
  await expect(
    page.getByText(
      'Every tracked decision is settled. No client questions are needed.',
    ),
  ).toBeVisible();
});

test('supports a keyboard-only analyse and tab flow', async ({ page }) => {
  await page.goto('/');

  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('textbox', { name: 'Client request' }),
  ).toBeFocused();

  await page.keyboard.type('Build a modern website quickly');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Analyse' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    page.getByText('1 Confirmed, 2 Unclear, 8 Missing'),
  ).toBeVisible();

  for (let index = 0; index < 40; index += 1) {
    const reviewFocused = await page
      .getByRole('tab', { name: 'Review' })
      .evaluate((element) => element === document.activeElement);
    if (reviewFocused) break;
    await page.keyboard.press('Tab');
  }
  await expect(page.getByRole('tab', { name: 'Review' })).toBeFocused();

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Brief' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'Questions' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('has no automatically detectable WCAG 2.2 AA violations', async ({
  page,
}) => {
  await page.goto('/');

  const scan = async () => {
    const results = await new AxeBuilder({ page })
      .withTags(WCAG_TAGS)
      .analyze();
    return results.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target),
    }));
  };

  expect(await scan()).toEqual([]);

  await page.getByRole('button', { name: 'Try example' }).click();
  await page.getByRole('button', { name: 'Analyse' }).click();
  await expect(
    page.getByText('1 Confirmed, 2 Unclear, 8 Missing'),
  ).toBeVisible();

  expect(await scan()).toEqual([]);

  await page.getByRole('tab', { name: 'Questions' }).click();
  await page.getByRole('button', { name: 'Show 2 more' }).click();

  expect(await scan()).toEqual([]);
});
