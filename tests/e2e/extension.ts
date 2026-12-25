import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { type BrowserContext, test as base, chromium, type Page } from '@playwright/test';

const BUILD = path.resolve('.output/chrome-mv3');
export const CAMPUS_ORIGIN = 'https://degreeworks.example.edu';

/**
 * Automation cannot answer Chrome's permission prompt, so the test copy of the build already has access
 * to one made-up campus. The shipped manifest is untouched.
 */
function testBuild(): string {
  const directory = mkdtempSync(path.join(tmpdir(), 'ledgerpath-e2e-'));
  cpSync(BUILD, directory, { recursive: true });
  const file = path.join(directory, 'manifest.json');
  const manifest: object = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify({ ...manifest, host_permissions: [`${CAMPUS_ORIGIN}/*`] }));
  return directory;
}

interface ExtensionFixtures {
  context: BrowserContext;
  extensionId: string;
  problems: string[];
  planner: Page;
}

export const test = base.extend<ExtensionFixtures>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured argument
  context: async ({}, use) => {
    const build = testBuild();
    const context = await chromium.launchPersistentContext('', {
      // CHROMIUM_PATH lets an already installed Chromium stand in for Playwright's own download.
      ...(process.env.CHROMIUM_PATH
        ? { executablePath: process.env.CHROMIUM_PATH, headless: true }
        : { channel: 'chromium' }),
      viewport: { width: 1280, height: 800 },
      args: [`--disable-extensions-except=${build}`, `--load-extension=${build}`],
    });
    await use(context);
    await context.close();
    rmSync(build, { recursive: true, force: true });
  },
  extensionId: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    await use(new URL(worker.url()).host);
  },
  problems: async ({ context }, use) => {
    const problems: string[] = [];
    context.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text());
    });
    context.on('weberror', (error) => problems.push(String(error.error())));
    await use(problems);
  },
  planner: async ({ context, extensionId, problems }, use) => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/planner.html?source=sample`);
    await page.getByRole('heading', { name: 'LedgerPath' }).waitFor();
    await use(page);
    if (problems.length > 0) throw new Error(`Console problems:\n${problems.join('\n')}`);
  },
});

export { expect } from '@playwright/test';
