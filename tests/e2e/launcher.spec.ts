import { readFileSync } from 'node:fs';
import type { BrowserContext, Page } from '@playwright/test';
import { NO_COURSE, REPLIES } from '../fixtures/course-replies';
import { CAMPUS_ORIGIN, expect, test } from './extension';

const FIXTURE = readFileSync('tests/fixtures/sample-degreeworks.html', 'utf8');
const TABLE_FIXTURE = readFileSync('tests/fixtures/requirement-table.html', 'utf8');
const PERSONAL = ['Testerson', 'faye.testerson@example.edu'];

/** Serves the synthetic audit from memory, so no request leaves the machine. */
async function openCampusPage(context: BrowserContext, body: string): Promise<Page> {
  await context.route(`${CAMPUS_ORIGIN}/**`, (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname !== '/api/course-link') {
      return route.fulfill({ contentType: 'text/html', body });
    }
    const code = `${searchParams.get('discipline')} ${searchParams.get('number')}`;
    return route.fulfill({ json: REPLIES[code] ?? NO_COURSE });
  });
  // Registration finishes after install. A page opened sooner never gets the button.
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await expect
    .poll(() =>
      worker.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).length),
    )
    .toBe(1);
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
  await campus.getByRole('button', { name: 'Open in Gradsby' }).click();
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

test('sits below a heading that shares its line with page icons, and reads that audit', async ({
  context,
  problems,
}) => {
  const campus = await openCampusPage(
    context,
    TABLE_FIXTURE.replace(
      '<h1>Worksheets</h1>',
      '<div style="display:flex"><h1 style="flex:1">Worksheets</h1><div><button>Print</button></div></div>',
    ),
  );
  const button = campus.getByRole('button', { name: 'Open in Gradsby' });
  const heading = await campus.getByRole('heading', { name: 'Worksheets' }).boundingBox();
  const place = await button.boundingBox();
  expect(place?.y).toBeGreaterThanOrEqual((heading?.y ?? 0) + (heading?.height ?? 0));
  expect(place?.x).toBeLessThan(60);

  // The page keeps changing after it loads. The button must stay one button, in one place.
  await campus.evaluate(() => document.querySelector('main')?.append('Updated'));
  await campus.waitForTimeout(700);
  await expect(button).toHaveCount(1);
  expect(await button.boundingBox()).toEqual(place);

  const opened = context.waitForEvent('page');
  await button.click();
  const planner = await opened;
  await expect(planner.getByText('10 earned, 9 in progress, 41 left')).toBeVisible();
  await expect(planner.locator('.react-flow__node-course', { hasText: 'MAPS 310' })).toContainText(
    'Coastal Mapping',
  );
  expect(problems).toEqual([]);
});

test('looks up the courses still needed, only after a click and only at the same site', async ({
  context,
  problems,
}) => {
  const campus = await openCampusPage(context, TABLE_FIXTURE);
  const asked: string[] = [];
  context.on('request', (request) => {
    if (request.url().startsWith('http')) asked.push(request.url());
  });
  const button = campus.getByRole('button', { name: 'Open in Gradsby' });
  await campus.waitForTimeout(700);
  expect(asked).toEqual([]);

  const opened = context.waitForEvent('page');
  await button.click();
  const planner = await opened;
  const card = (code: string) => planner.locator(`.react-flow__node-course[data-id="${code}"]`);
  await expect(card('MAPS 310')).toContainText('4 cr');
  await expect(card('MAPS 220')).toContainText('1 cr');
  await expect(planner.getByText('MAPS 220 needs MAPS 120 or MAPS 121')).toBeVisible();
  await card('MAPS 310').click();
  await expect(planner.getByText('MAPS 220 (from Degree Works)')).toBeVisible();

  // A prerequisite the student removed must not return with the next read.
  await planner.getByRole('button', { name: 'Remove prerequisite MAPS 220' }).click();
  await planner.waitForTimeout(800);
  await campus.bringToFront();
  await button.click();
  await expect(button).toBeEnabled();
  await expect.poll(() => asked.length).toBe(8);
  await card('MAPS 310').click();
  await expect(planner.getByText('None recorded.')).toBeVisible();

  const link = `${CAMPUS_ORIGIN}/api/course-link?discipline=`;
  expect([...new Set(asked)].sort()).toEqual([
    `${link}MAPS&number=220`,
    `${link}MAPS&number=310`,
    `${link}MAPS&number=330`,
    `${link}STAT&number=230`,
  ]);
  expect(problems).toEqual([]);
});

test('still opens the plan when the site does not give course details', async ({ context }) => {
  const campus = await openCampusPage(context, FIXTURE);
  let asked = 0;
  await context.route(`${CAMPUS_ORIGIN}/api/**`, (route) => {
    asked += 1;
    return route.fulfill({ status: 404, body: 'Not found' });
  });
  const opened = context.waitForEvent('page');
  await campus.getByRole('button', { name: 'Open in Gradsby' }).click();
  const planner = await opened;
  await expect(planner.getByRole('radio', { name: /Standard/ })).toBeChecked();
  await expect(planner.getByRole('region', { name: 'Notes from reading' })).toContainText(
    'more to check',
  );
  // One try for each request that was already under way, then no more.
  expect(asked).toBeLessThanOrEqual(8);
});

test('pasting asks before replacing a saved audit, and keeps the prices', async ({
  context,
  extensionId,
}) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/planner.html`);
  await page.getByRole('button', { name: 'Paste courses' }).click();
  await page.getByRole('textbox').fill('CS 101');
  await page.getByRole('button', { name: 'Plan these courses' }).click();
  await page.getByRole('button', { name: 'Edit costs' }).click();
  await page.getByLabel(/Housing and food per term/).fill('4321');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Data and settings' }).click();
  await page.getByRole('textbox').fill('CS 102');
  await page.getByRole('button', { name: 'Plan these courses' }).click();
  await expect(page.getByText('This replaces the courses and plan you have saved')).toBeVisible();
  await page.getByRole('button', { name: 'Replace it' }).click();
  await expect(page.locator('.react-flow__node-course[data-id="CS 102"]')).toBeVisible();
  await page.getByRole('button', { name: 'Edit costs' }).click();
  await expect(page.getByLabel(/Housing and food per term/)).toHaveValue('4321');
});

test('two open planners stay the same, and deleting in one empties both', async ({
  context,
  extensionId,
}) => {
  const url = `chrome-extension://${extensionId}/planner.html`;
  const first = await context.newPage();
  await first.goto(url);
  await first.getByRole('button', { name: 'Paste courses' }).click();
  await first.getByRole('textbox').fill('CS 101\nCS 102');
  await first.getByRole('button', { name: 'Plan these courses' }).click();
  const second = await context.newPage();
  await second.goto(url);
  await second.locator('.react-flow__node-course[data-id="CS 101"]').click();
  await second.getByRole('button', { name: 'Not needed' }).click();
  await expect(first.locator('.react-flow__node-course[data-id="CS 101"]')).toHaveCount(0);

  await second.getByRole('button', { name: 'Data and settings' }).click();
  await second.getByRole('button', { name: 'Clear local data' }).click();
  await second.getByRole('button', { name: 'Delete local data' }).click();
  await expect(first.getByRole('button', { name: 'Open sample audit' })).toBeVisible();
  expect(await first.evaluate(() => chrome.storage.local.get())).toEqual({});
});

test('asks about a grade it cannot read, and remembers the answer after another read', async ({
  context,
  extensionId,
}) => {
  const row = (code: string, grade: string) =>
    `<tr><td>${code}</td><td>Course</td><td>${grade}</td><td>3</td><td>Fall 2024</td></tr>`;
  const campus = await openCampusPage(
    context,
    `<main><p>Degree Works</p><h2>Bachelor of Science</h2><p>Credits required: 120</p>
     <p>Credits applied: 93</p><table>${row('CS 101', 'A')}${row('STAT 200', '4.0')}</table>
     <p>Still needed:</p><p>1 Class in CS 301</p></main>`,
  );
  const opened = context.waitForEvent('page');
  await campus.getByRole('button', { name: 'Open in Gradsby' }).click();
  const planner = await opened;
  await expect(planner).toHaveURL(`chrome-extension://${extensionId}/planner.html`);
  await expect(planner.getByText('for STAT 200 in Fall 2024. Did you pass it?')).toBeVisible();
  await planner.getByRole('button', { name: 'Passed, STAT 200', exact: true }).click();
  await expect(planner.getByText('STAT 200: counted as taken.')).toBeVisible();
  await expect(planner.getByRole('banner')).toContainText('93 earned');
  await expect(planner.getByRole('region', { name: 'Last change' })).toBeFocused();

  await campus.bringToFront();
  await campus.getByRole('button', { name: 'Open in Gradsby' }).click();
  await expect(planner.getByRole('radio', { name: /Standard/ })).toBeChecked();
  await expect(planner.getByText('Did you pass it?')).toHaveCount(0);
  await expect(planner.getByRole('banner')).toContainText('93 earned');
});

test('stays off campus pages that are not audits', async ({ context }) => {
  const page = await openCampusPage(context, '<main><h1>Library hours</h1></main>');
  await page.waitForTimeout(1000);
  await expect(page.locator('#gradsby-launcher')).toHaveCount(0);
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

async function pasteCourses(context: BrowserContext, extensionId: string): Promise<void> {
  const planner = await context.newPage();
  await planner.goto(`chrome-extension://${extensionId}/planner.html`);
  await planner.getByRole('button', { name: 'Paste courses' }).click();
  await planner.getByRole('textbox').fill('CS 101\nCS 102');
  await planner.getByRole('button', { name: 'Plan these courses' }).click();
  await expect(planner.getByRole('radio', { name: /Standard/ })).toBeChecked();
  await expect.poll(() => savedSource(context)).toBe('manual');
}

/** Read in the worker, because an open planner reloads itself when saved work changes. */
const savedSource = (context: BrowserContext) =>
  context.serviceWorkers()[0]?.evaluate(async () => {
    const { audit } = await chrome.storage.local.get<{ audit?: { source: string } }>('audit');
    return audit?.source;
  });

test('a script on the campus page cannot press the button', async ({ context, extensionId }) => {
  await pasteCourses(context, extensionId);
  const campus = await openCampusPage(context, FIXTURE);
  await expect(campus.getByRole('button', { name: 'Open in Gradsby' })).toBeVisible();
  const pages = context.pages().length;
  await campus.evaluate(() => {
    const root = document.getElementById('gradsby-launcher')?.shadowRoot;
    for (const button of root?.querySelectorAll('button') ?? []) button.click();
  });
  await campus.waitForTimeout(1000);
  expect(await savedSource(context)).toBe('manual');
  expect(context.pages()).toHaveLength(pages);
  await expect(campus.getByRole('button', { name: 'Open in Gradsby' })).toBeVisible();
});

test('the page button asks before replacing a different plan', async ({ context, extensionId }) => {
  await pasteCourses(context, extensionId);
  const campus = await openCampusPage(context, FIXTURE);
  const open = campus.getByRole('button', { name: 'Open in Gradsby' });
  await open.click();
  await expect(campus.getByText('This replaces the courses and plan you have saved')).toBeVisible();
  await expect(campus.getByRole('button', { name: 'Keep it' })).toBeFocused();
  await campus.keyboard.press('Enter');
  await expect(open).toBeFocused();
  expect(await savedSource(context)).toBe('manual');

  await open.click();
  await campus.getByRole('button', { name: 'Replace it' }).click();
  await expect.poll(() => savedSource(context)).toBe('degree-works');
  await expect(campus.getByText('This replaces the courses')).toHaveCount(0);
});

test('the popup asks before replacing a different plan', async ({ context, extensionId }) => {
  await pasteCourses(context, extensionId);
  await openCampusPage(context, FIXTURE);
  const popup = await context.newPage();
  // The popup is a tab here, so it is told that the campus tab is the one in front.
  await popup.addInitScript((origin) => {
    const query = chrome.tabs.query.bind(chrome.tabs);
    const front = async () => (await query({})).filter((tab) => tab.url?.startsWith(origin));
    Object.assign(chrome.tabs, { query: front });
  }, CAMPUS_ORIGIN);
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(popup.getByText(/Courses pasted/)).toBeVisible();
  const read = popup.getByRole('button', { name: 'Read this audit' });
  await read.click();
  await expect(popup.getByRole('alert')).toContainText('(Your courses)');
  await popup.getByRole('button', { name: 'Keep it' }).click();
  await expect(read).toBeVisible();
  expect(await savedSource(context)).toBe('manual');

  await read.click();
  await popup.getByRole('button', { name: 'Replace it' }).click();
  await expect(popup.getByText(/Audit saved/)).toBeVisible();
  expect(await savedSource(context)).toBe('degree-works');
});
