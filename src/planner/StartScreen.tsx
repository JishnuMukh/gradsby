import { useMemo, useState } from 'react';
import { creditsLeft, type DegreeAudit } from '../core/schema';
import { derivePlanner } from './derive';
import { PlansLedger } from './ledger/CostLedger';
import { EstimateNote } from './ledger/Notices';
import { ImportFile, PasteCourses } from './panels/ImportForms';
import { type PlannerState, sampleState } from './state';
import { Button } from './ui/controls';
import { Wordmark } from './ui/Wordmark';

interface StartScreenProps {
  savedAuditName: string | null;
  onOpenSample: () => void;
  onOpenSaved: () => void;
  onOpenFile: (state: PlannerState) => void;
  onOpenCourses: (audit: DegreeAudit) => void;
}

const STEPS = [
  'Sign in to Degree Works and open your audit.',
  'Click the Leeway icon in the Chrome toolbar.',
  'Choose Read this audit, then Open planner.',
];

/** The same table the planner shows, so the figures here are always ones it really produces. */
function SampleComparison() {
  const { state, view } = useMemo(() => {
    const sample = sampleState();
    return { state: sample, view: derivePlanner(sample) };
  }, []);
  return (
    <section
      aria-labelledby="sample-title"
      className="self-start border border-rule-strong bg-sheet p-5"
    >
      <h2 id="sample-title" className="font-bold font-display text-[15px]">
        One sample student, four ways to finish
      </h2>
      <p className="mt-1 mb-3 text-ink-2">
        Computer Science, <span className="figure">{creditsLeft(state.audit)}</span> credits left,
        with a Pell Grant and a scholarship.
      </p>
      <PlansLedger
        scenarios={view.scenarios}
        activeId={view.active.scenario.id}
        showEarnings={false}
      />
      <div className="mt-3">
        <EstimateNote />
      </div>
    </section>
  );
}

export function StartScreen(props: StartScreenProps) {
  const { savedAuditName, onOpenSample, onOpenSaved, onOpenFile, onOpenCourses } = props;
  const [pasting, setPasting] = useState(false);
  return (
    <div className="mx-auto max-w-[1040px] px-6 py-8">
      <header>
        <Wordmark />
      </header>
      <main className="mt-14 grid gap-x-16 gap-y-12 wide:grid-cols-2">
        <div>
          <h2 className="text-balance font-bold font-display text-[32px] leading-[1.15] tracking-tight">
            See what each graduation date costs
          </h2>
          <p className="mt-4 text-[15px]">
            Leeway reads the courses you have left, puts them in an order that respects
            prerequisites, and prices every term.
          </p>
          <div className="mt-6 flex flex-wrap items-start gap-2">
            {savedAuditName ? (
              <Button variant="primary" onClick={onOpenSaved}>
                Open {savedAuditName}
              </Button>
            ) : null}
            <Button variant={savedAuditName ? 'plain' : 'primary'} onClick={onOpenSample}>
              Open sample audit
            </Button>
            {pasting ? null : <Button onClick={() => setPasting(true)}>Paste courses</Button>}
            <ImportFile replaces={savedAuditName} onOpen={onOpenFile} />
          </div>
          {pasting ? (
            <div className="mt-6">
              <PasteCourses replaces={savedAuditName} onOpen={onOpenCourses} />
            </div>
          ) : null}
          <h2 className="mt-10 font-bold font-display text-[15px]">Use your own audit</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            {STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="mt-3 text-ink-2">
            Your audit is read and stored on this device. Nothing is sent anywhere.
          </p>
        </div>
        <SampleComparison />
      </main>
      <footer className="mt-14 border-rule border-t pt-4 text-[12px] text-ink-2">
        Not affiliated with Ellucian or any university.
      </footer>
    </div>
  );
}
