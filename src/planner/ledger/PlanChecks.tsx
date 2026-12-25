import { priorFallCredits } from '../../core/finance';
import { type DegreeAudit, unlistedCredits } from '../../core/schema';
import { Button } from '../ui/controls';

interface PlanChecksProps {
  audit: DegreeAudit;
  usesSampleRates: boolean;
  checksLoans: boolean;
  onEditCosts: () => void;
  onAddElectives: () => void;
}

function lacksPrerequisites(audit: DegreeAudit): boolean {
  const remaining = new Set(
    audit.courses.filter((course) => course.status === 'remaining').map((course) => course.id),
  );
  return !audit.edges.some((edge) => remaining.has(edge.from) && remaining.has(edge.to));
}

/** Gaps in an imported audit that make the plan or its cost look better than it is. */
export function PlanChecks(props: PlanChecksProps) {
  const { audit, usesSampleRates, checksLoans, onEditCosts, onAddElectives } = props;
  const missing = unlistedCredits(audit);
  const noPrerequisites = audit.source !== 'sample' && lacksPrerequisites(audit);
  const unknownFall =
    checksLoans && audit.startTerm.season === 'Spring' && priorFallCredits(audit) === 0;
  if (!usesSampleRates && missing === 0 && !noPrerequisites && !unknownFall) return null;
  return (
    <section aria-label="Missing information" className="border border-rule-strong px-3 py-2.5">
      <h2 className="font-bold font-display text-[13px]">Missing from this plan</h2>
      <ul className="mt-1 space-y-2">
        {usesSampleRates ? (
          <li className="flex items-center justify-between gap-3">
            <span>These costs use sample rates. No grants are counted until you add them.</span>
            <Button onClick={onEditCosts}>Enter your rates</Button>
          </li>
        ) : null}
        {missing > 0 ? (
          <li className="flex items-center justify-between gap-3">
            <span>
              <span className="figure">{missing}</span> credits your degree needs have no course, so
              the cost is too low.
            </span>
            <Button onClick={onAddElectives}>Add electives</Button>
          </li>
        ) : null}
        {unknownFall ? (
          <li>
            No Fall {audit.startTerm.year - 1} courses are listed, so the loan limit for that year
            assumes you were not enrolled.
          </li>
        ) : null}
        {noPrerequisites ? (
          <li>
            No prerequisites link your remaining courses. Degree Works rarely lists them. Select a
            course to add its prerequisites, or drag from the edge of one course to another.
          </li>
        ) : null}
      </ul>
    </section>
  );
}
