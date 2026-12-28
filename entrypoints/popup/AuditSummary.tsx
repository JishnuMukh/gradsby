import { auditName, creditsLeft, type DegreeAudit, remainingCourses } from '../../src/core/schema';
import { plural } from '../../src/planner/format';

const savedDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

/** Each part of the bar matches the swatch beside its row, and the rows carry the numbers. */
function creditParts(audit: DegreeAudit) {
  return [
    { label: 'Earned', credits: audit.creditsEarned, fill: 'bg-ink' },
    { label: 'In progress', credits: audit.creditsInProgress, fill: 'bg-rule-strong' },
    { label: 'Left to take', credits: creditsLeft(audit), fill: 'bg-sheet' },
  ];
}

export function AuditSummary({ audit }: { audit: DegreeAudit }) {
  const parts = creditParts(audit);
  const courses = remainingCourses(audit).length;
  return (
    <section aria-label="Saved audit">
      <h2
        title={auditName(audit)}
        className="line-clamp-3 break-words font-bold font-display text-[17px] leading-tight tracking-tight"
      >
        {auditName(audit)}
      </h2>
      {audit.schoolName ? (
        <p className="mt-0.5 break-words text-ink-2">{audit.schoolName}</p>
      ) : null}
      <div aria-hidden="true" className="mt-4 flex h-2.5 border border-ink">
        {parts.map((part) => (
          <span key={part.label} className={part.fill} style={{ flex: `${part.credits} 0 0` }} />
        ))}
      </div>
      <table className="mt-2 w-full border-collapse">
        <caption className="sr-only">Credits toward the degree</caption>
        <tbody>
          {parts.map((part) => (
            <tr key={part.label} className="border-rule border-b">
              <th scope="row" className="py-1.5 text-left font-normal">
                <span
                  aria-hidden="true"
                  className={`mr-2 inline-block size-2.5 border border-ink align-[-1px] ${part.fill}`}
                />
                {part.label}
              </th>
              <td className="figure py-1.5 text-right">{part.credits} cr</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[12px] text-ink-2">
        {plural(courses, 'course')} to plan.{' '}
        {audit.source === 'manual' ? 'Courses pasted' : 'Audit read'}{' '}
        <span className="whitespace-nowrap">{savedDate.format(new Date(audit.createdAt))}</span>.
      </p>
    </section>
  );
}
