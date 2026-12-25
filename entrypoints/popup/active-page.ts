import { eduOrigin, isLauncherEnabled } from '../../src/platform/launcher';

export interface ActivePage {
  tabId: number;
  /** Set only on https .edu pages, where the on-page button can be offered. */
  edu: { origin: string; host: string } | null;
  looksLikeAudit: boolean;
  launcherEnabled: boolean;
}

const AUDIT_URL = /degree-?works|\/(?:worksheets?|responsivedashboard|dashboard)\b/i;

/** Null when the active tab is one the extension cannot read, such as a browser settings page. */
export async function getActivePage(): Promise<ActivePage | null> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined || !tab.url || !/^https?:/.test(tab.url)) return null;
  const origin = eduOrigin(tab.url);
  return {
    tabId: tab.id,
    edu: origin ? { origin, host: new URL(tab.url).hostname } : null,
    looksLikeAudit: AUDIT_URL.test(tab.url),
    launcherEnabled: await isLauncherEnabled(tab.url),
  };
}
