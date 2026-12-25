import { readFileSync } from 'node:fs';
import type { BrowserContext, Page } from '@playwright/test';
import { CAMPUS_ORIGIN, expect, test } from './extension';

const FIXTURE = readFileSync('tests/fixtures/sample-degreeworks.html', 'utf8');
const PERSONAL = ['Testerson', 'faye.testerson@example.edu'];

/** Serves the synthetic audit from memory, so no request leaves the machine. */
async function openCampusPage(context: BrowserContext, body: string): Promise<Page> {
  await context.route(`${CAMPUS_ORIGIN}/**`, (route) =>
    route.fulfill({ contentType: 'text/html', body }),
  );
  const page = await context.newPage();
  await page.goto(`${CAMPUS_ORIGIN}/worksheets/WEB31`);
  return page;
}

test('reads an audit page and opens it in the planner without personal details', async ({
  context,
  extensionId,
  problems,
}) => {
  const campus = await openCampusPage(context, FIXTURE);
  const opened = context.waitForEvent('page');
  await campus.getByRole('button', { name: 'Open in LedgerPath' }).click();
  const planner = await opened;
  await expect(planner).toHaveURL(`chrome-extension://${extensionId}/planner.html`);
  await expect(planner.getByRole('radio', { name: /Standard/ })).toBeChecked();
  await expect(planner.getByText('These costs use sample rates.')).toBeVisible();

  const gaps = planner.getByRole('region', { name: 'Missing information' });
  await expect(gaps).toContainText('23 credits your degree needs have no course');
  await gaps.getByRole('button', { name: 'Add electives' }).click();
  await expect(gaps).not.toContainText('credits your degree needs');

  const stored = await planner.evaluate(async () =>
    JSON.stringify(await chrome.storage.local.get()),
  );
  expect(stored).toContain('degree-works');
  for (const value of PERSONAL) expect(stored).not.toContain(value);
  expect(problems).toEqual([]);
});

test('stays off campus pages that are not audits', async ({ context }) => {
  const page = await openCampusPage(context, '<main><h1>Library hours</h1></main>');
  await page.waitForTimeout(1000);
  await expect(page.locator('#ledgerpath-launcher')).toHaveCount(0);
});

test('popup shows the empty state and opens the sample', async ({
  context,
  extensionId,
  problems,
}) => {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  const opened = context.waitForEvent('page');
  await popup.getByRole('button', { name: 'Try sample audit' }).click();
  await expect(await opened).toHaveURL(/planner\.html\?source=sample$/);
  expect(problems).toEqual([]);
});

test('clearing local data empties storage and returns to the start screen', async ({
  context,
  extensionId,
}) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/planner.html`);
  await page.getByRole('button', { name: 'Paste courses' }).click();
  await page.getByRole('textbox').fill('CS 101\nCS 102 | Second | 3 | needs CS 101');
  await page.getByRole('button', { name: 'Plan these courses' }).click();
  await expect(page.getByRole('radio', { name: /Standard/ })).toBeChecked();
  await page.reload();
  await expect(page.getByRole('radio', { name: /Standard/ })).toBeChecked();

  await page.getByRole('button', { name: 'Data and settings' }).click();
  await page.getByRole('button', { name: 'Clear local data' }).click();
  await page.getByRole('button', { name: 'Delete local data' }).click();
  await expect(page.getByRole('button', { name: 'Open sample audit' })).toBeVisible();
  expect(await page.evaluate(() => chrome.storage.local.get())).toEqual({});
});
