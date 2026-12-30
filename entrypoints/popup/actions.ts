import { serializeWorkspace } from '../../src/core/export';
import { injectReader } from '../../src/platform/launcher';
import {
  type Message,
  type ReadAuditReply,
  ReadAuditReplySchema,
} from '../../src/platform/messages';
import { reloadOpenPlanner } from '../../src/platform/planner-tab';
import { readValid, wipeLocalData } from '../../src/platform/storage';

/** The content script parses in the page, so the page's text never reaches the popup. */
export async function readAudit(tabId: number, replace: boolean): Promise<ReadAuditReply> {
  try {
    await injectReader(tabId);
    const reply: unknown = await browser.tabs.sendMessage(tabId, {
      type: 'read-audit',
      replace,
    } satisfies Message);
    const parsed = ReadAuditReplySchema.parse(reply);
    if (parsed.status === 'saved') await reloadOpenPlanner();
    return parsed;
  } catch (error) {
    console.error('Gradsby could not read the page', error);
    return {
      status: 'failed',
      errors: ['Chrome did not allow reading this page. Reload it, then try again.'],
    };
  }
}

/** Both shapes can be imported in the planner. A bare audit is used until costs are saved. */
export async function exportData(): Promise<boolean> {
  const [audit, tuition, aid, custom] = await Promise.all([
    readValid.audit(),
    readValid.tuition(),
    readValid.aid(),
    readValid.customScenario(),
  ]);
  if (!audit) return false;
  const text =
    tuition && aid
      ? serializeWorkspace({
          format: 'gradsby-workspace',
          version: 1,
          audit,
          tuition,
          aid,
          custom,
        })
      : `${JSON.stringify(audit, null, 2)}\n`;
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `gradsby-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  // Revoking in the same task can cancel the download.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

export async function clearData(): Promise<void> {
  await wipeLocalData();
  await reloadOpenPlanner();
}
