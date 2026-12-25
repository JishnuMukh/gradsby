import type { ContentScriptContext } from '#imports';
import { findAdapter, parseAudit } from '../../src/core/parser';
import { carryOverEdits } from '../../src/core/schema';
import {
  isOwnSender,
  LauncherStatusSchema,
  type Message,
  parseMessage,
  type ReadAuditReply,
} from '../../src/platform/messages';
import { auditItem, readValid } from '../../src/platform/storage';
import { createLauncher, HOST_ID, type Launcher, placeLauncher } from './launcher';

const SETTLE_MS = 400;

async function readAndSave(): Promise<ReadAuditReply> {
  const result = parseAudit(document, new Date());
  if (!result.ok) return { ok: false, errors: result.errors };
  try {
    await auditItem.setValue(carryOverEdits(await readValid.audit(), result.audit));
  } catch (error) {
    console.error('LedgerPath could not save the audit', error);
    return {
      ok: false,
      errors: ['The audit was read but could not be saved. Reload the page and try again.'],
    };
  }
  return { ok: true, warnings: result.warnings };
}

async function openFromPage(launcher: Launcher): Promise<void> {
  launcher.setBusy(true);
  launcher.showStatus('');
  try {
    const reply = await readAndSave();
    if (!reply.ok) {
      launcher.showStatus(reply.errors.join(' '));
      return;
    }
    await browser.runtime.sendMessage({ type: 'open-planner' } satisfies Message);
  } catch (error) {
    console.error('LedgerPath could not open the planner', error);
    launcher.showStatus('LedgerPath was updated. Reload this page, then try again.');
  } finally {
    launcher.setBusy(false);
  }
}

async function launcherEnabled(): Promise<boolean> {
  const reply: unknown = await browser.runtime.sendMessage({
    type: 'launcher-status',
  } satisfies Message);
  const parsed = LauncherStatusSchema.safeParse(reply);
  return parsed.success && parsed.data.enabled;
}

function mountLauncher(ctx: ContentScriptContext): void {
  const launcher = createLauncher({
    onOpen: () => void openFromPage(launcher),
    onDismiss: () => {
      observer.disconnect();
      launcher.host.remove();
    },
  });
  let scheduled = false;

  // The dashboard replaces its content when a student switches degree or view.
  const refresh = (): void => {
    scheduled = false;
    if (findAdapter(document)) placeLauncher(launcher.host);
    else launcher.host.remove();
  };
  // Throttled, not reset on every change, so a page that never goes quiet still gets checked.
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    ctx.setTimeout(refresh, SETTLE_MS);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  ctx.onInvalidated(() => {
    observer.disconnect();
    launcher.host.remove();
  });
  refresh();
}

export default defineContentScript({
  matches: ['https://*.edu/*'],
  registration: 'runtime',
  noScriptStartedPostMessage: true,
  async main(ctx) {
    // A second injection invalidates the first context. This clears what a stale one left behind.
    document.getElementById(HOST_ID)?.remove();

    const onMessage = (
      raw: unknown,
      sender: { id?: string },
      sendResponse: (reply: ReadAuditReply) => void,
    ): boolean => {
      if (!isOwnSender(sender, browser.runtime.id)) return false;
      if (parseMessage(raw)?.type !== 'read-audit') return false;
      void readAndSave().then(sendResponse);
      return true;
    };
    browser.runtime.onMessage.addListener(onMessage);
    ctx.onInvalidated(() => browser.runtime?.onMessage?.removeListener(onMessage));

    if ((await launcherEnabled()) && ctx.isValid) mountLauncher(ctx);
  },
});
