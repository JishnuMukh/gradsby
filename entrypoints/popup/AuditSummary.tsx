import { creditsLeft, type DegreeAudit, remainingCourses } from '../../src/core/schema';

const readDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

export function AuditSummary({ audit }: { audit: DegreeAudit }) {
  const remaining = remainingCourses(audit);
  const rows = [
    ['Credits earned', audit.creditsEarned],
    ['Credits in progress', audit.creditsInProgress],
    ['Credits left', creditsLeft(audit)],
    ['Courses listed for them', remaining.length],
  ] as const;
  return (
    <section aria-label="Saved audit">
      <h2 className="font-medium">{audit.program || 'Saved courses'}</h2>
      {audit.schoolName ? <p className="text-ink-2">{audit.schoolName}</p> : null}
      <dl className="mt-3 border-rule border-t">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between border-rule border-b py-1.5">
            <dt>{label}</dt>
            <dd className="figure">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[12px] text-ink-2">
        Last read <span className="figure">{readDate.format(new Date(audit.createdAt))}</span>
      </p>
    </section>
  );
}
