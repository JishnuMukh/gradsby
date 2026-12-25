import { injectIntoOpenTabs, isLauncherEnabled, syncLauncher } from '../src/platform/launcher';
import { isOwnSender, type LauncherStatus, parseMessage } from '../src/platform/messages';
import { openPlanner } from '../src/platform/planner-tab';

// Listeners are registered in the first tick. Chrome drops events for ones added later.
export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => void syncLauncher());
  browser.runtime.onStartup.addListener(() => void syncLauncher());
  browser.permissions.onRemoved.addListener(() => void syncLauncher());
  browser.permissions.onAdded.addListener(({ origins = [] }) => {
    void syncLauncher().then(() => injectIntoOpenTabs(origins));
  });

  browser.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
    if (!isOwnSender(sender, browser.runtime.id)) return false;
    const message = parseMessage(raw);
    if (message?.type === 'open-planner') {
      // Sent right after an audit was saved, so an open planner has to load it.
      openPlanner({}, { reload: true }).then(
        () => sendResponse({ opened: true }),
        (error: unknown) => {
          console.error('LedgerPath could not open the planner', error);
          sendResponse({ opened: false });
        },
      );
      return true;
    }
    if (message?.type === 'launcher-status') {
      isLauncherEnabled(sender.url).then(
        (enabled) => sendResponse({ enabled } satisfies LauncherStatus),
        () => sendResponse({ enabled: false } satisfies LauncherStatus),
      );
      return true;
    }
    return false;
  });
});
