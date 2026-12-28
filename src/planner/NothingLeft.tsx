import { type DegreeAudit, unlistedCredits } from '../core/schema';
import { Button } from './ui/controls';

interface NothingLeftProps {
  audit: DegreeAudit;
  onAddElectives: () => void;
}

/** Stands in for the plans when no course is left, since there is nothing to schedule or price. */
export function NothingLeft({ audit, onAddElectives }: NothingLeftProps) {
  const missing = unlistedCredits(audit);
  return (
    <section aria-labelledby="nothing-left" className="panel m-auto max-w-[60ch] px-10 py-9">
      <h2 id="nothing-left" className="font-bold font-display text-[30px] tracking-tight">
        No courses left to plan
      </h2>
      {missing > 0 ? (
        <>
          <p className="mt-2">
            Your degree still needs <span className="figure">{missing}</span> credits, but the audit
            names no course for them.
          </p>
          <Button className="mt-4" variant="primary" onClick={onAddElectives}>
            Add electives
          </Button>
        </>
      ) : (
        <p className="mt-2">
          Every course in this audit is finished or in progress. Ask your advisor to confirm that
          you can graduate. If a course is missing, choose Add course.
        </p>
      )}
    </section>
  );
}
