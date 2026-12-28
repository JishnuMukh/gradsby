import { auditName, creditsLeft, type DegreeAudit } from '../../src/core/schema';

const savedDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

/** The degree as one trip: covered, under way and still ahead, each as long as its credits. */
function CreditRoute({ earned, inProgress }: { earned: string; inProgress: string }) {
  return (
    <div aria-hidden="true" className="mt-4 flex h-3.5 items-center">
      <span className="h-[5px] rounded-full bg-ink" style={{ width: earned }} />
      <span className="border-ink border-t-[5px] border-dotted" style={{ width: inProgress }} />
      <span className="h-0.5 flex-1 bg-ink" />
      <span className="size-3.5 rounded-full bg-accent" />
    </div>
  );
}

export function AuditSummary({ audit }: { audit: DegreeAudit }) {
  const parts = [
    { label: 'Earned', credits: audit.creditsEarned, align: 'text-left' },
    { label: 'In progress', credits: audit.creditsInProgress, align: 'text-center' },
    { label: 'Left to take', credits: creditsLeft(audit), align: 'text-right' },
  ];
  const total = parts.reduce((sum, part) => sum + part.credits, 0);
  // An audit that lists no credits still gets a route, all of it ahead.
  const share = (credits: number) => `${total > 0 ? (credits / total) * 100 : 0}%`;
  return (
    <section aria-label="Saved audit">
      <h2
        title={auditName(audit)}
        className="line-clamp-2 text-balance break-words font-bold font-display text-[17px] leading-tight tracking-tight"
      >
        {auditName(audit)}
      </h2>
      <p className="mt-1 line-clamp-2 break-words text-[12px] text-ink-2">
        {audit.schoolName ? `${audit.schoolName}. ` : null}
        {audit.source === 'manual' ? 'Courses pasted' : 'Audit read'}{' '}
        <span className="whitespace-nowrap">{savedDate.format(new Date(audit.createdAt))}</span>.
      </p>
      <CreditRoute
        earned={share(audit.creditsEarned)}
        inProgress={share(audit.creditsInProgress)}
      />
      <table className="mt-1.5 w-full table-fixed border-collapse">
        <caption className="sr-only">Credits toward the degree</caption>
        <thead>
          <tr>
            {parts.map((part) => (
              <th
                key={part.label}
                scope="col"
                className={`p-0 font-normal text-[12px] text-ink-2 ${part.align}`}
              >
                {part.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {parts.map((part) => (
              <td
                key={part.label}
                className={`p-0 font-bold font-display text-[19px] leading-tight tracking-tight ${part.align}`}
              >
                {part.credits} cr
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </section>
  );
}
