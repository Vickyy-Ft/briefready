import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const out = 'docs/screenshots';
const base = 'http://127.0.0.1:5175';

await mkdir(out, { recursive: true });

let browser;
try {
  browser = await chromium.launch();
} catch {
  browser = await chromium.launch({ channel: 'msedge' });
}

async function open(
  colorScheme = 'light',
  viewport = { width: 1440, height: 1100 },
) {
  const context = await browser.newContext({ viewport, colorScheme });
  const page = await context.newPage();
  await page.goto(base);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
}

try {
  {
    const { context, page } = await open('light');
    await page.getByRole('button', { name: 'Conflicting sources' }).click();
    await settle(page);
    await page.screenshot({ path: `${out}/intake-light.png` });

    await page.getByRole('button', { name: 'Analyse' }).click();
    const card = page
      .locator('li')
      .filter({ hasText: 'Budget conflict' })
      .first();
    await card.waitFor();
    await card.getByRole('button', { name: 'Show quote in source' }).click();
    await card.scrollIntoViewIfNeeded();
    await settle(page);
    await page.screenshot({ path: `${out}/conflict-review-light.png` });
    await context.close();
  }

  {
    const { context, page } = await open('dark');
    await page.getByRole('button', { name: 'Bakery store' }).click();
    await page.getByRole('button', { name: 'Analyse' }).click();
    await page.getByText('2 of 10 settled').waitFor();
    await page.getByRole('button', { name: 'History' }).click();
    await page
      .getByRole('heading', { name: 'Saved in this browser only' })
      .waitFor();
    await page
      .locator('summary')
      .filter({ hasText: 'Show diff from previous version' })
      .first()
      .click();
    await settle(page);
    await page
      .locator('#workspace-drawer')
      .screenshot({ path: `${out}/workspace-history-dark.png` });
    await context.close();
  }

  {
    const { context, page } = await open('light');
    await page.getByRole('button', { name: 'Try example' }).click();
    await page.getByRole('button', { name: 'Analyse' }).click();
    await page.getByRole('tab', { name: 'Questions' }).click();
    await page
      .getByLabel('Project name the client sees')
      .fill('Website clarification');
    await page.getByRole('button', { name: 'Create client link' }).click();
    await page.getByText(/Link created · expires/).waitFor();
    const portalUrl = await page.locator('p.link-created').first().innerText();

    const portal = await context.newPage();
    await portal.setViewportSize({ width: 900, height: 1100 });
    await portal.goto(portalUrl);
    await portal
      .getByRole('heading', { name: /A few details before/ })
      .waitFor();
    await settle(portal);
    await portal.screenshot({
      path: `${out}/client-portal.png`,
      fullPage: true,
    });
    await context.close();
  }

  {
    const { context, page } = await open('light');
    await page.getByRole('button', { name: 'Conflicting sources' }).click();
    await page.getByRole('button', { name: 'Analyse' }).click();
    await page.getByRole('tab', { name: 'Prompt' }).click();
    await page
      .getByLabel('What do you want to build?')
      .fill(
        'Build the confirmed site and leave the budget and deadline to the client.',
      );
    await page
      .getByRole('heading', { name: 'Turn the brief into a coding task' })
      .scrollIntoViewIfNeeded();
    await settle(page);
    await page.screenshot({ path: `${out}/coding-agent-prompt-light.png` });
    await context.close();
  }

  {
    const { context, page } = await open('light');
    await page.getByRole('button', { name: 'Try example' }).click();
    await page.getByRole('button', { name: 'Analyse' }).click();
    await page.getByRole('tab', { name: 'Brief' }).click();
    await page.getByLabel('Brief (editable Markdown)').waitFor();
    await settle(page);
    await page.screenshot({ path: `${out}/brief-light.png` });
    await context.close();
  }

  {
    const { context, page } = await open('dark');
    await page.getByRole('button', { name: 'Try example' }).click();
    await page.getByRole('button', { name: 'Analyse' }).click();
    await page.getByRole('tab', { name: 'Questions' }).click();
    await page.getByLabel(/Question 1 text/).waitFor();
    await settle(page);
    await page.screenshot({ path: `${out}/questions-dark.png` });
    await context.close();
  }

  {
    const { context, page } = await open('light', { width: 390, height: 844 });
    await page.getByRole('button', { name: 'Try example' }).click();
    await page.getByRole('button', { name: 'Analyse' }).click();
    await page.getByText('1 Confirmed, 2 Unclear, 8 Missing').waitFor();
    await page.locator('#source-panel').scrollIntoViewIfNeeded();
    await settle(page);
    await page.screenshot({ path: `${out}/mobile-layout.png` });
    await context.close();
  }
} finally {
  await browser.close();
}

console.log('Screenshots captured in', out);
