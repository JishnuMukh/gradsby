import { useMemo, useState } from 'react';
import { creditsLeft, type DegreeAudit } from '../core/schema';
import { derivePlanner } from './derive';
import { PlansLedger } from './ledger/CostLedger';
import { EstimateNote } from './ledger/Notices';
import { ImportFile, PasteCourses } from './panels/ImportForms';
import { StartRoutes } from './StartRoutes';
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
  'Click the Gradsby icon in the Chrome toolbar.',
  'Choose Read this audit, then Open planner.',
];

/** The same table the planner shows, so the figures here are always ones it really produces. */
function SampleComparison() {
  const { state, view } = useMemo(() => {
    const sample = sampleState();
    return { state: sample, view: derivePlanner(sample) };
  }, []);
  return (
    <section aria-labelledby="sample-title" className="panel self-start p-6">
      <h2 id="sample-title" className="font-bold font-display text-[19px] tracking-tight">
        One sample student, four ways to finish
      </h2>
      <p className="mt-1 mb-4 text-ink-2">
        Computer Science, <span className="figure">{creditsLeft(state.audit)}</span> credits left,
        with a Pell Grant and a scholarship.
      </p>
      <PlansLedger
        scenarios={view.scenarios}
        activeId={view.active.scenario.id}
        showEarnings={false}
      />
      <div className="mt-4">
        <EstimateNote />
      </div>
    </section>
  );
}

const LARGE = 'h-12 px-5 text-[16px]';

export function StartScreen(props: StartScreenProps) {
  const { savedAuditName, onOpenSample, onOpenSaved, onOpenFile, onOpenCourses } = props;
  const [pasting, setPasting] = useState(false);
  return (
    <div className="on-scene bg-sea">
      <div className="relative isolate overflow-clip pb-12 chart:min-h-[max(100dvh,680px)]">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-20 bg-(image:--scene-start) bg-[length:auto_150%] bg-top-left wide:bg-cover"
        />
        <header className="px-6 pt-6 wide:px-16">
          <Wordmark />
        </header>
        <main className="max-w-[620px] px-6 pt-[clamp(28px,8vh,84px)] wide:max-w-none wide:px-16">
          <h2 className="max-w-[9.5em] text-balance font-bold font-display text-[clamp(44px,5.3vw,92px)] leading-[0.98] tracking-[-0.04em]">
            See what each graduation date costs
          </h2>
          <p className="mt-6 max-w-[40ch] font-medium text-[clamp(16px,1.3vw,21px)] leading-normal">
            Gradsby reads the courses you have left, puts them in an order that respects
            prerequisites, and prices every term.
          </p>
          <div className="mt-8 flex max-w-[600px] flex-wrap items-start gap-2.5">
            {savedAuditName ? (
              <Button variant="primary" className={LARGE} onClick={onOpenSaved}>
                Open {savedAuditName}
              </Button>
            ) : null}
            <Button
              variant={savedAuditName ? 'float' : 'primary'}
              className={LARGE}
              onClick={onOpenSample}
            >
              Open sample audit
            </Button>
            {pasting ? null : (
              <Button variant="float" className={LARGE} onClick={() => setPasting(true)}>
                Paste courses
              </Button>
            )}
            <ImportFile
              replaces={savedAuditName}
              onOpen={onOpenFile}
              className={`${LARGE} border-transparent shadow-float`}
            />
          </div>
          {pasting ? (
            <div className="panel mt-4 max-w-[560px] p-5">
              <PasteCourses replaces={savedAuditName} onOpen={onOpenCourses} />
            </div>
          ) : null}
        </main>
        {/* Pasting needs the room, and the plans of a sample student no longer matter then. */}
        {pasting ? null : <StartRoutes />}
      </div>
      <div className="mx-auto grid max-w-[1312px] gap-x-20 gap-y-12 px-6 py-20 wide:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] wide:px-0">
        <section aria-labelledby="own-audit">
          <h2
            id="own-audit"
            className="font-bold font-display text-[40px] leading-tight tracking-[-0.03em]"
          >
            Use your own audit
          </h2>
          <ol className="mt-6 list-decimal space-y-3 pl-6 text-[17px]">
            {STEPS.map((step) => (
              <li key={step} className="pl-1">
                {step}
              </li>
            ))}
          </ol>
          <p className="mt-6 max-w-[46ch] text-[15px] text-foam-2">
            Your audit is stored on this device. Only course codes are sent, to your own school’s
            Degree Works site, to look up credits and prerequisites.
          </p>
        </section>
        <SampleComparison />
      </div>
      <footer className="px-6 pb-10 text-[12px] text-foam-2 wide:px-16">
        Not affiliated with Ellucian or any university.
      </footer>
    </div>
  );
}
