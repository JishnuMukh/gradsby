import { useEffect, useState } from 'react';
import { auditName, type DegreeAudit, remainingCourses } from '../../src/core/schema';
import { plural } from '../../src/planner/format';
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
  'Click the Gradsby icon on that page.',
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
    // Chrome cuts a popup off at 600px. The panel scrolls before that happens.
    <main className="flex max-h-[600px] w-[360px] flex-col bg-(image:--scene-popup) bg-[length:360px_600px] bg-sea">
      <div className="on-scene shrink-0 px-4 pt-3.5">
        <Wordmark />
        {audit ? (
          <p className="mt-3 mb-4 font-bold font-display text-[28px] leading-none tracking-[-0.035em]">
            {plural(remainingCourses(audit).length, 'course')} to plan
          </p>
        ) : (
          <h2 className="mt-3.5 mb-5 max-w-[210px] font-bold font-display text-[29px] leading-none tracking-[-0.035em]">
            See what each graduation date costs
          </h2>
        )}
      </div>

      <div className="panel relative mx-3 min-h-0 overflow-y-auto p-4">
        {audit ? (
          <AuditSummary audit={audit} />
        ) : (
          <NextStep onAudit={page?.looksLikeAudit === true} />
        )}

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
              className={
                action.name === primary
                  ? 'h-11 basis-full text-[15px] disabled:cursor-progress disabled:opacity-100'
                  : 'flex-1'
              }
              disabled={busy}
              onClick={() => void action.run()}
            >
              {action.label}
            </Button>
          ))}
        </div>

        {page?.edu ? <LauncherToggle edu={page.edu} enabled={page.launcherEnabled} /> : null}
      </div>

      <div className="on-scene mt-3 shrink-0 bg-deck-strong px-4 pt-1.5 pb-3">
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
        <p role="status" className="mt-1 font-semibold empty:hidden">
          {notice}
        </p>
        <footer className="mt-1 text-[12px] text-foam-2">
          Not affiliated with Ellucian or any university. Your audit and plan stay on this device.
        </footer>
      </div>
    </main>
  );
}

function NextStep({ onAudit }: { onAudit: boolean }) {
  if (onAudit) {
    return (
      <>
        <p className="text-[15px]">This page looks like a degree audit. Read it to start a plan.</p>
        <p className="mt-2 text-ink-2">
          Gradsby also asks Degree Works for the credits and prerequisites of courses you still
          need.
        </p>
      </>
    );
  }
  return (
    <ol>
      {STEPS.map((step, index) => (
        <li key={step} className="group relative flex gap-3 pb-3 last:pb-0">
          <span
            aria-hidden="true"
            className="absolute top-6 bottom-0 left-[11px] w-0.5 bg-ink group-last:hidden"
          />
          <span
            aria-hidden="true"
            className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ink font-bold font-display text-[13px] text-sheet group-last:bg-accent group-last:text-accent-ink"
          >
            {index + 1}
          </span>
          <span className="pt-0.5">{step}</span>
        </li>
      ))}
    </ol>
  );
}

function ReadResult({ reply }: { reply: ReadAuditReply }) {
  if (reply.status === 'replaces') return null;
  if (reply.status === 'failed') {
    return (
      <p className="mt-3 rounded-md bg-stop-wash px-3 py-2 text-stop">{reply.errors.join(' ')}</p>
    );
  }
  if (reply.warnings.length === 0)
    return <p className="mt-3 font-semibold text-gain">Audit saved.</p>;
  return (
    <details className="mt-3 rounded-md bg-warn-wash px-3 py-2 text-warn">
      <summary className="font-semibold">
        Audit saved. <span className="figure">{reply.warnings.length}</span>{' '}
        {reply.warnings.length === 1 ? 'note' : 'notes'} to check
      </summary>
      <ul className="mt-2 max-h-24 list-disc space-y-1 overflow-y-auto pl-4">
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
      console.error('Gradsby could not change site access', error);
      setFailed(true);
    }
  }

  return (
    <div className="mt-3.5 -mb-1.5 border-rule border-t pt-2">
      <CheckField
        checked={on}
        onChange={(next) => void change(next)}
        label={
          <>
            Always show the Gradsby button on{' '}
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
    <div>
      {confirming ? (
        <fieldset className="pt-1.5 pb-1">
          <legend className="font-semibold">
            Delete the saved audit, costs and plan from this device?
          </legend>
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
        // These buttons sit on the picture, so they take its text and hover colours.
        <div className="-mx-3.5 flex justify-between [--ink:var(--foam)] [--rule:var(--deck-strong)] [--well:var(--deck)]">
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
