import type { ContentScriptContext } from '#imports';
import { findAdapter, parseAudit } from '../../src/core/parser';
import { carryOverEdits, remainingCourses, replacesOtherWork } from '../../src/core/schema';
import {
  isOwnSender,
  LauncherStatusSchema,
  type Message,
  parseMessage,
  type ReadAuditReply,
} from '../../src/platform/messages';
import { auditItem, readValid } from '../../src/platform/storage';
import { createLauncher, HOST_ID, type Launcher, placeLauncher } from './launcher';
import { lookUpCourses } from './lookup';

const SETTLE_MS = 400;

async function readAndSave(
  replace: boolean,
  onLookUp: (count: number) => void = () => undefined,
): Promise<ReadAuditReply> {
  const now = new Date();
  // A copy, because a student can switch to another degree while the lookup runs.
  const page = document.cloneNode(true) as Document;
  const first = parseAudit(page, now);
  if (!first.ok) return { status: 'failed', errors: first.errors };
  try {
    const saved = await readValid.audit();
    if (!replace && replacesOtherWork(saved, first.audit)) return { status: 'replaces' };
    const codes = remainingCourses(first.audit)
      .filter((course) => !course.placeholder)
      .map((course) => course.id);
    if (codes.length > 0) onLookUp(codes.length);
    // Read again with the answers, so credits, totals and warnings all follow from them.
    const again = codes.length > 0 ? parseAudit(page, now, await lookUpCourses(codes)) : first;
    const { audit, warnings } = again.ok ? again : first;
    // The planner may have saved a change while the lookup ran.
    const latest = await readValid.audit();
    if (!replace && replacesOtherWork(latest, audit)) return { status: 'replaces' };
    await auditItem.setValue(carryOverEdits(latest, audit));
    return { status: 'saved', warnings };
  } catch (error) {
    console.error('Gradsby could not save the audit', error);
    return {
      status: 'failed',
      errors: ['The audit was read but could not be saved. Reload the page and try again.'],
    };
  }
}

async function openFromPage(launcher: Launcher, replace: boolean): Promise<void> {
  launcher.setBusy(true);
  launcher.showStatus('');
  try {
    const reply = await readAndSave(replace, (count) =>
      launcher.showStatus(`Looking up ${count} ${count === 1 ? 'course' : 'courses'}`),
    );
    if (reply.status === 'replaces') {
      launcher.askToReplace();
      return;
    }
    if (reply.status === 'failed') {
      launcher.showStatus(reply.errors.join(' '));
      return;
    }
    launcher.showStatus('');
    await browser.runtime.sendMessage({ type: 'open-planner' } satisfies Message);
  } catch (error) {
    console.error('Gradsby could not open the planner', error);
    launcher.showStatus('Gradsby was updated. Reload this page, then try again.');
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
    onOpen: () => void openFromPage(launcher, false),
    onReplace: () => void openFromPage(launcher, true),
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
      const message = parseMessage(raw);
      if (message?.type !== 'read-audit') return false;
      void readAndSave(message.replace).then(sendResponse);
      return true;
    };
    browser.runtime.onMessage.addListener(onMessage);
    ctx.onInvalidated(() => browser.runtime?.onMessage?.removeListener(onMessage));

    if ((await launcherEnabled()) && ctx.isValid) mountLauncher(ctx);
  },
});
