import { useEffect, useState } from 'react';
import { auditName, type DegreeAudit } from '../../src/core/schema';
import { useAppliedTheme } from '../../src/planner/theme';
import { Button, CheckField } from '../../src/planner/ui/controls';
import { ReplaceCheck } from '../../src/planner/ui/ReplaceCheck';
import { Wordmark } from '../../src/planner/ui/Wordmark';
import type { ReadAuditReply } from '../../src/platform/messages';
import { openPlanner, type PlannerQuery } from '../../src/platform/planner-tab';
import { readValid, type ThemePreference } from '../../src/platform/storage';
import { AuditSummary } from './AuditSummary';
import { clearData, exportData, readAudit } from './actions';
import type { ActivePage } from './active-page';

interface AppProps {
  initialAudit: DegreeAudit | null;
  page: ActivePage | null;
  theme: ThemePreference;
}

type Primary = 'read' | 'open' | 'sample';

const STEPS = [
  'Sign in to Degree Works and open your audit.',
  'Click the Leeway icon on that page.',
  'Choose Read this audit.',
];

export function App({ initialAudit, page, theme }: AppProps) {
  useAppliedTheme(theme);
  const [audit, setAudit] = useState(initialAudit);
  const [reply, setReply] = useState<ReadAuditReply | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const justRead = reply?.status === 'saved';
  const asking = reply?.status === 'replaces';
  const primary: Primary =
    page && !justRead && (page.looksLikeAudit || (page.edu && !audit))
      ? 'read'
      : audit
        ? 'open'
        : 'sample';

  async function read(tabId: number, replace = false) {
    setBusy(true);
    setNotice('');
    setReply(await readAudit(tabId, replace));
    setAudit(await readValid.audit());
    setBusy(false);
  }

  async function open(query?: PlannerQuery) {
    await openPlanner(query);
    window.close();
  }

  const available: { name: Primary; label: string; run: () => Promise<void> }[] = [
    ...(page
      ? [
          {
            name: 'read' as const,
            label: busy ? 'Reading' : 'Read this audit',
            run: () => read(page.tabId),
          },
        ]
      : []),
    ...(audit ? [{ name: 'open' as const, label: 'Open planner', run: () => open() }] : []),
    { name: 'sample', label: 'Try sample audit', run: () => open({ source: 'sample' }) },
  ];
  // The main action comes first for the eye and for the Tab key.
  const actions = available.sort((a, b) => Number(b.name === primary) - Number(a.name === primary));

  return (
    <main className="w-[340px] px-4 pb-4">
      <header className="-mx-4 border-rule border-b px-4 py-3">
        <Wordmark />
      </header>
      <div className="mt-4">
        {audit ? (
          <AuditSummary audit={audit} />
        ) : (
          <Welcome onAudit={page?.looksLikeAudit === true} />
        )}
      </div>

      <div aria-live="polite">{reply ? <ReadResult reply={reply} /> : null}</div>
      {asking && audit && page ? (
        <ReplaceCheck
          name={auditName(audit)}
          note="Your prices and aid settings stay."
          onReplace={() => void read(page.tabId, true)}
          onKeep={() => setReply(null)}
        />
      ) : null}

      <div className={asking ? 'hidden' : 'mt-4 flex flex-wrap gap-2'}>
        {actions.map((action) => (
          <Button
            key={action.name}
            variant={action.name === primary ? 'primary' : 'plain'}
            className={action.name === primary ? 'basis-full' : 'flex-1'}
            disabled={busy}
            onClick={() => void action.run()}
          >
            {action.label}
          </Button>
        ))}
      </div>

      {page?.edu ? <LauncherToggle edu={page.edu} enabled={page.launcherEnabled} /> : null}

      {audit ? (
        <DataControls
          onExport={async () => {
            setNotice((await exportData()) ? 'Exported.' : 'There is no saved audit to export.');
          }}
          onClear={async () => {
            await clearData();
            setAudit(null);
            setReply(null);
            setNotice('Local data cleared.');
          }}
        />
      ) : null}
      <p role="status" className="mt-2 text-[12px] text-ink-2 empty:hidden">
        {notice}
      </p>

      <footer className="mt-2 border-rule border-t pt-3 text-[12px] text-ink-2">
        Not affiliated with Ellucian or any university. Data stays on this device.
      </footer>
    </main>
  );
}

function Welcome({ onAudit }: { onAudit: boolean }) {
  return (
    <section>
      <h2 className="text-balance font-bold font-display text-[20px] leading-tight tracking-tight">
        See what each graduation date costs
      </h2>
      {onAudit ? (
        <p className="mt-2">This page looks like a degree audit. Read it to start a plan.</p>
      ) : (
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          {STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
    </section>
  );
}

function ReadResult({ reply }: { reply: ReadAuditReply }) {
  if (reply.status === 'replaces') return null;
  if (reply.status === 'failed') {
    return (
      <p className="mt-3 border border-stop bg-stop-wash p-2 text-stop">{reply.errors.join(' ')}</p>
    );
  }
  if (reply.warnings.length === 0) return <p className="mt-3 text-gain">Audit saved.</p>;
  return (
    <details className="mt-3 border border-warn bg-warn-wash p-2 text-warn">
      <summary>
        Audit saved. <span className="figure">{reply.warnings.length}</span>{' '}
        {reply.warnings.length === 1 ? 'note' : 'notes'} to check
      </summary>
      <ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-4">
        {reply.warnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    </details>
  );
}

function LauncherToggle({
  edu,
  enabled,
}: {
  edu: { origin: string; host: string };
  enabled: boolean;
}) {
  const [on, setOn] = useState(enabled);
  const [failed, setFailed] = useState(false);
  useEffect(() => setOn(enabled), [enabled]);

  async function change(next: boolean) {
    const permission = { origins: [edu.origin] };
    setFailed(false);
    try {
      // Chrome only shows the prompt when the request is the first thing a click does.
      const done = next
        ? await browser.permissions.request(permission)
        : await browser.permissions.remove(permission);
      if (done) setOn(next);
      else if (!next) setFailed(true);
    } catch (error) {
      console.error('Leeway could not change site access', error);
      setFailed(true);
    }
  }

  return (
    <div className="mt-3 border-rule border-t pt-1">
      <CheckField
        checked={on}
        onChange={(next) => void change(next)}
        label={
          <>
            Always show the Leeway button on{' '}
            <span className="figure block break-all">{edu.host}</span>
          </>
        }
      />
      {failed ? (
        <p className="text-[12px] text-stop">
          Site access could not be changed here. Use the extension's settings in Chrome.
        </p>
      ) : null}
    </div>
  );
}

function DataControls({
  onExport,
  onClear,
}: {
  onExport: () => Promise<void>;
  onClear: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="mt-2 border-rule border-t pt-2">
      {confirming ? (
        <fieldset>
          <legend>Delete the saved audit, costs and plan from this device?</legend>
          <div className="mt-2 flex gap-2">
            <Button variant="danger" onClick={() => void onClear()}>
              Delete data
            </Button>
            <Button autoFocus onClick={() => setConfirming(false)}>
              Keep data
            </Button>
          </div>
        </fieldset>
      ) : (
        <div className="-mx-3 flex justify-between">
          <Button variant="quiet" onClick={() => void onExport()}>
            Export data
          </Button>
          <Button variant="quiet" onClick={() => setConfirming(true)}>
            Clear local data
          </Button>
        </div>
      )}
    </div>
  );
}
