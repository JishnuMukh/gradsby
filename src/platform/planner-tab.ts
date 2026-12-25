import { browser } from '#imports';

export interface PlannerQuery {
  source?: 'sample';
}

export function plannerUrl(query: PlannerQuery = {}): string {
  const url = new URL(browser.runtime.getURL('/planner.html'));
  if (query.source) url.searchParams.set('source', query.source);
  return url.href;
}

/** `runtime.getContexts` finds extension pages without the `tabs` permission. */
async function findPlanner() {
  const base = plannerUrl();
  const contexts = await browser.runtime.getContexts({ contextTypes: ['TAB'] });
  return contexts.find((context) => context.tabId >= 0 && context.documentUrl?.startsWith(base));
}

/**
 * Focuses the open planner tab, or opens one. The planner loads saved data once at startup, so
 * pass `reload` after changing it. Otherwise the open tab would save its older copy back.
 */
export async function openPlanner(
  query: PlannerQuery = {},
  { reload = false }: { reload?: boolean } = {},
): Promise<void> {
  const url = plannerUrl(query);
  const open = await findPlanner();
  if (!open) {
    await browser.tabs.create({ url });
    return;
  }
  const sameView = open.documentUrl?.split('#')[0] === url;
  await browser.tabs.update(open.tabId, { active: true, ...(sameView ? {} : { url }) });
  if (sameView && reload) await browser.tabs.reload(open.tabId);
  if (open.windowId >= 0) await browser.windows.update(open.windowId, { focused: true });
}

/** Makes an open planner drop its in-memory copy after saved data changed elsewhere. */
export async function reloadOpenPlanner(): Promise<void> {
  const open = await findPlanner();
  if (open) await browser.tabs.reload(open.tabId);
}
