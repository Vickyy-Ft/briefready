import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test('paste-to-copy flow works end to end', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: 'What did the client ask for?' }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Analysis runs locally and drafts are saved in this browser.',
    ),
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
  await page
    .getByRole('button', { name: /Unclear quote in Client request: modern/ })
    .click();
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
  await expect(questions).toHaveCount(3);
  await page.getByRole('button', { name: 'Show 7 more' }).click();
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

test('attributes quotes to sources and shows both sides of a contradiction', async ({
  page,
}) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Conflicting sources' }).click();
  await expect(page.getByLabel('Client email text')).toHaveValue(
    /5-page website/,
  );
  await expect(page.getByLabel('Discovery call text')).toHaveValue(
    /8-page site/,
  );

  await page.getByRole('button', { name: 'Analyse' }).click();

  await expect(
    page.getByRole('heading', { name: 'Sources and quotes' }),
  ).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Source: Client email' }),
  ).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Source: Discovery call' }),
  ).toBeVisible();

  const card = page
    .locator('li')
    .filter({ hasText: 'Budget conflict' })
    .first();
  await expect(card).toContainText('The other side');
  await expect(card).toContainText('Client email');
  await expect(card).toContainText('Discovery call');
  await expect(card).toContainText('₹80,000');
  await expect(card).toContainText('₹1,20,000');
  await expect(card).toContainText('Contradiction');

  await card.getByRole('button', { name: 'Show quote in source' }).click();
  await expect(page.locator('li[data-selected="true"]')).toContainText(
    'Budget conflict',
  );
});

test('keeps a workspace across a refresh and erases it on request', async ({
  page,
}) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Bakery store' }).click();
  await page.getByRole('button', { name: 'Analyse' }).click();
  await expect(page.getByText('2 of 10 settled')).toBeVisible();
  await expect(page.getByText(/1 version · saved/)).toBeVisible();

  await page.reload();

  await expect(page.getByText('2 of 10 settled')).toBeVisible();
  await expect(page.getByText(/1 version · saved/)).toBeVisible();
  await expect(
    page.getByRole('textbox', { name: 'Client request' }),
  ).toHaveValue(/online store/);
  await expect(page.getByRole('button', { name: 'History' })).toBeVisible();

  await page.getByRole('button', { name: 'History' }).click();
  await page.getByRole('button', { name: /Erase everything/ }).click();
  await expect(
    page.getByRole('alertdialog', { name: 'Confirm erase' }),
  ).toContainText('Erase every local workspace');

  await page.getByRole('button', { name: 'Yes, erase permanently' }).click();

  await expect(page.getByRole('button', { name: 'History' })).not.toBeVisible();
  await expect(page.getByText('2 of 10 settled')).not.toBeVisible();
  await expect(
    page.getByText(/All local workspaces and saved link keys erased/),
  ).toBeVisible();
  await expect(
    page.getByRole('textbox', { name: 'Client request' }),
  ).toHaveValue('');
});

test('shares only questions and applies the client answers', async ({
  page,
  context,
}) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'Try example' }).click();
  await page.getByRole('button', { name: 'Analyse' }).click();
  await page.getByRole('tab', { name: 'Questions' }).click();

  await expect(
    page.getByRole('heading', { name: 'Share the questions, not the brief' }),
  ).toBeVisible();
  await page
    .getByLabel('Project name the client sees')
    .fill('Bakery clarification');
  await page.getByRole('button', { name: 'Create client link' }).click();

  await expect(page.getByText(/Link created · expires/)).toBeVisible();
  const portalUrl = await page.locator('p.link-created').first().innerText();
  expect(portalUrl).toContain('#/portal/');

  const portal = await context.newPage();
  await portal.goto(portalUrl);

  await expect(
    portal.getByRole('heading', { name: /A few details before/ }),
  ).toBeVisible();
  await expect(
    portal.getByText('Project · Bakery clarification'),
  ).toBeVisible();
  await expect(portal.getByText('Build a modern website quickly')).toHaveCount(
    0,
  );
  await expect(portal.getByText('Project brief')).toHaveCount(0);

  await portal
    .locator('textarea')
    .first()
    .fill('The launch date is 20 December 2026.');
  await portal.getByLabel('Your name (optional)').fill('Asha');
  await portal.getByRole('button', { name: 'Send answers' }).click();

  await expect(
    portal.getByText('Thank you. The sender can now see your answers.'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Refresh responses' }).click();
  await expect(page.getByText('1 answered')).toBeVisible();
  await expect(
    page.getByText('The launch date is 20 December 2026.'),
  ).toBeVisible();

  await page
    .getByRole('button', { name: 'Apply answers to the brief' })
    .click();

  await expect(page.getByRole('tab', { name: 'Brief' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByLabel("Paste the client's reply")).toHaveValue(
    /Answers submitted through the BriefReady client link by Asha/,
  );

  await page.getByRole('tab', { name: 'Questions' }).click();
  await page.getByRole('button', { name: 'Revoke' }).click();
  await expect(
    page.getByRole('alertdialog', { name: 'Confirm revoke' }),
  ).toContainText('Withdraw this link?');
  await page.getByRole('button', { name: 'Yes, withdraw link' }).click();
  await expect(page.getByText('The client link was withdrawn.')).toBeVisible();

  await portal.reload();
  await expect(
    portal.getByRole('heading', { name: 'This link was withdrawn.' }),
  ).toBeVisible();
});

test('supports a keyboard-only analyse and tab flow', async ({ page }) => {
  await page.goto('/');

  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused();

  const request = page.getByRole('textbox', { name: 'Client request' });
  await request.focus();
  await page.keyboard.type('Build a modern website quickly');
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', { name: 'Add another source' }),
  ).toBeFocused();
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
  await expect(page.getByRole('tab', { name: 'Prompt' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('turns the reviewed brief into a copyable and downloadable prompt', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');

  await page.getByRole('button', { name: 'Conflicting sources' }).click();
  await page.getByRole('button', { name: 'Analyse' }).click();
  await page.getByRole('tab', { name: 'Prompt' }).click();

  const copy = page.getByRole('button', { name: 'Copy prompt' });
  await expect(copy).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Download prompt (.md)' }),
  ).toBeDisabled();

  const goal = 'Build the confirmed site without choosing a budget.';
  await page.getByLabel('What do you want to build?').fill(goal);
  const preview = page.getByLabel('Generated coding-agent prompt');
  await expect(preview).toContainText('## Build goal');
  await expect(preview).toContainText(goal);
  await expect(preview).toContainText('Budget (needs detail)');
  await expect(preview).toContainText('Ask the human which side is correct.');

  const promptText = (await preview.textContent()) ?? '';
  const confirmed = promptText.slice(
    promptText.indexOf('## Confirmed requirements'),
    promptText.indexOf('## Acceptance checklist'),
  );
  expect(confirmed.length).toBeGreaterThan(0);
  expect(confirmed).not.toContain('₹80,000');
  expect(confirmed).not.toContain('₹1,20,000');

  await copy.click();
  await expect(page.getByText('Copied.', { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        navigator.clipboard
          .readText()
          .then((text) => text.replace(/\r\n/g, '\n')),
      ),
    )
    .toBe(promptText.replace(/\r\n/g, '\n'));

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download prompt (.md)' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('briefready-coding-prompt.md');

  await page.reload();
  await page.getByRole('tab', { name: 'Prompt' }).click();
  await expect(page.getByLabel('What do you want to build?')).toHaveValue(goal);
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
  await page.getByRole('button', { name: 'Show 7 more' }).click();

  expect(await scan()).toEqual([]);

  await page.getByRole('tab', { name: 'Prompt' }).click();
  await page
    .getByLabel('What do you want to build?')
    .fill('Build the confirmed website.');

  expect(await scan()).toEqual([]);

  await page.getByRole('button', { name: 'Dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await scan()).toEqual([]);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('reviews a creative brief and compares two clarification rounds', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox',{name:'Client request'}).fill('Build a logo for my bakery.');
  await page.getByRole('button',{name:'Analyse'}).click();
  await expect(page.getByLabel('Decision statuses')).not.toContainText('Hosting and maintenance');
  const budget = page.locator('li.item-card').filter({has:page.getByRole('heading',{name:'Budget',exact:true})});
  await budget.getByText('Verify requirement').click();
  await budget.getByLabel('Review status').selectOption('confirmed');
  await budget.getByLabel('Requirement or reason').fill('The owner approved ₹50,000.');
  await budget.getByRole('button',{name:'Save verification'}).click();
  await expect(page.getByText('User confirmed',{exact:true})).toBeVisible();
  await page.getByRole('tab',{name:'Brief',exact:true}).click();
  await expect(page.getByLabel('Brief (editable Markdown)')).toHaveValue(/approved ₹50,000/);
  for(const reply of ['Deadline is 15 March 2027.','Two revisions.']){
    await page.getByRole('tab',{name:'Questions'}).click();
    await page.getByLabel("Paste the client's reply").fill(reply);
    await page.getByRole('button',{name:'Update brief'}).click();
  }
  await expect(page.getByText(/Round 2 · Decision coverage/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Round 1 · Decision coverage/)).toBeVisible();
});
