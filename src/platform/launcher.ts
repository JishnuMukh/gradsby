import { browser } from '#imports';

const SCRIPT_ID = 'ledgerpath-launcher';
export const CONTENT_SCRIPT = '/content-scripts/degreeworks.js';
/** Chrome's own settings can grant `https://*.edu/*` at once, so a leading wildcard counts too. */
const EDU_ORIGIN = /^https:\/\/(?:\*\.)?(?:[a-z0-9-]+\.)*edu\/\*$/i;

/** Match pattern for one site, or null when the page is not an https .edu page. */
export function eduOrigin(url: string | undefined): string | null {
  if (!url || !URL.canParse(url)) return null;
  const { protocol, hostname } = new URL(url);
  const origin = `https://${hostname}/*`;
  return protocol === 'https:' && EDU_ORIGIN.test(origin) ? origin : null;
}

export async function grantedOrigins(): Promise<string[]> {
  const { origins = [] } = await browser.permissions.getAll();
  return origins.filter((origin) => EDU_ORIGIN.test(origin));
}

export async function isLauncherEnabled(url: string | undefined): Promise<boolean> {
  const origin = eduOrigin(url);
  return origin !== null && browser.permissions.contains({ origins: [origin] });
}

async function register(): Promise<void> {
  const matches = await grantedOrigins();
  const existing = await browser.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] });
  if (existing.length > 0) await browser.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
  if (matches.length === 0) return;
  await browser.scripting.registerContentScripts([
    { id: SCRIPT_ID, js: [CONTENT_SCRIPT], matches, runAt: 'document_idle' },
  ]);
}

let queue: Promise<void> = Promise.resolve();

/** Install, startup and permission events can overlap, so registrations run one at a time. */
export function syncLauncher(): Promise<void> {
  queue = queue
    .then(register)
    .catch((error: unknown) => console.error('LedgerPath could not register its button', error));
  return queue;
}

export async function injectReader(tabId: number): Promise<void> {
  await browser.scripting.executeScript({ target: { tabId }, files: [CONTENT_SCRIPT] });
}

/** Shows the button at once on tabs already open at a site the user just allowed. */
export async function injectIntoOpenTabs(origins: readonly string[]): Promise<void> {
  const patterns = origins.filter((origin) => EDU_ORIGIN.test(origin));
  if (patterns.length === 0) return;
  const tabs = await browser.tabs.query({ url: patterns });
  const results = await Promise.allSettled(
    tabs.flatMap((tab) => (tab.id === undefined ? [] : [injectReader(tab.id)])),
  );
  for (const result of results) {
    if (result.status === 'rejected') console.warn('LedgerPath skipped a tab', result.reason);
  }
}
