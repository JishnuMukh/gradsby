import { useState } from 'react';
import { ImportFile, PasteCourses } from './panels/ImportForms';
import type { PlannerState } from './state';
import { Button } from './ui/controls';

interface StartScreenProps {
  onSample: () => void;
  onLoad: (state: PlannerState, warnings: string[]) => void;
}

export function StartScreen({ onSample, onLoad }: StartScreenProps) {
  const [pasting, setPasting] = useState(false);
  return (
    <main className="mx-auto max-w-[620px] px-6 py-16">
      <h1 className="font-bold font-display text-[28px] leading-tight">
        See what each graduation date costs
      </h1>
      <p className="mt-3 text-[15px]">
        LedgerPath reads the courses you have left, puts them in an order that respects
        prerequisites, and prices every term.
      </p>
      <div className="mt-6 flex flex-wrap items-start gap-2">
        <Button variant="primary" onClick={onSample}>
          Open sample audit
        </Button>
        <ImportFile onLoad={onLoad} />
        {pasting ? null : <Button onClick={() => setPasting(true)}>Paste courses</Button>}
      </div>
      {pasting ? (
        <div className="mt-6">
          <PasteCourses onLoad={onLoad} />
        </div>
      ) : null}
      <section className="mt-10 border-rule border-t pt-5">
        <h2 className="font-bold font-display text-[15px]">Use your own audit</h2>
        <p className="mt-1">
          Open your audit in Degree Works, click the LedgerPath icon in the toolbar, then choose{' '}
          <strong>Read this audit</strong>. The page is read on this device and nothing is sent.
        </p>
      </section>
      <p className="mt-10 text-[12px] text-ink-2">
        Not affiliated with Ellucian or any university.
      </p>
    </main>
  );
}
