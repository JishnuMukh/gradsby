import type { PlanIssue } from '../../core/dag';
import { AID_RULES_AS_OF, type AidNotice } from '../../core/finance';
import { graduationLabel, type PlanScenario, type Term } from '../../core/schema';
import { Button } from '../ui/controls';
import { groupNotices } from './groupNotices';

interface NoticesProps {
  scenario: PlanScenario;
  issues: PlanIssue[];
  notices: AidNotice[];
  earliest: Term | null;
  onUseEarliest: (term: Term) => void;
}

function IssueList(props: Omit<NoticesProps, 'notices'>) {
  const { scenario, issues, earliest, onUseEarliest } = props;
  const messages = [
    ...issues.filter((issue) => issue.kind !== 'unplaced').map((issue) => issue.message),
    ...scenario.unplaced.map((entry) => entry.reason),
  ];
  if (messages.length === 0) return null;
  return (
    <section aria-label="Schedule problems" className="border border-stop bg-stop-wash px-3 py-2.5">
      <h3 className="font-bold font-display text-[13px] text-stop">Fix before you register</h3>
      <ul className="mt-1 space-y-1">
        {[...new Set(messages)].map((message) => (
          <li key={message}>{message}</li>
        ))}
      </ul>
      {earliest ? (
        <p className="mt-2 flex items-center justify-between gap-3">
          <span>
            The earliest finish found with these limits is{' '}
            <span className="figure">{graduationLabel(earliest)}</span>.
          </span>
          <Button onClick={() => onUseEarliest(earliest)}>Use that date</Button>
        </p>
      ) : null}
    </section>
  );
}

function AidList({ notices }: { notices: AidNotice[] }) {
  if (notices.length === 0) return null;
  return (
    <section
      aria-label="Financial aid effects"
      className="border border-warn bg-warn-wash px-3 py-2.5"
    >
      <h3 className="font-bold font-display text-[13px] text-warn">Financial aid effects</h3>
      <ul className="mt-1 space-y-1.5">
        {groupNotices(notices).map((group) => (
          <li key={group.kind}>
            {group.details.length === 0 ? (
              group.summary
            ) : (
              <details>
                <summary>{group.summary}</summary>
                <ul className="mt-1 mb-2 space-y-1 pl-4 text-[12px]">
                  {group.details.map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Notices({ notices, ...schedule }: NoticesProps) {
  return (
    <div className="space-y-3 empty:hidden" aria-live="polite">
      <IssueList {...schedule} />
      <AidList notices={notices} />
    </div>
  );
}

export function EstimateNote() {
  return (
    <p className="text-[12px] text-ink-2">
      Estimate only. Federal figures are for 2026–27, checked {AID_RULES_AS_OF}, and are held flat
      for later years. Confirm with your financial aid office.
    </p>
  );
}
