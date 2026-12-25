import {
  AUDIT_SCHEMA_VERSION,
  type Course,
  type CourseStatus,
  type DegreeAudit,
  DegreeAuditSchema,
} from '../schema';
import { firstOpenTerm } from './terms';
import type { ParseResult } from './types';

export function sumCredits(courses: Iterable<Course>, ...statuses: CourseStatus[]): number {
  let total = 0;
  for (const course of courses) if (statuses.includes(course.status)) total += course.credits;
  return Math.round(total * 100) / 100;
}

type Draft = Omit<DegreeAudit, 'schemaVersion' | 'id' | 'startTerm' | 'createdAt'>;

export function finishAudit(draft: Draft, now: Date, warnings: string[]): ParseResult {
  const inProgress = draft.courses.flatMap((course) =>
    course.status === 'in-progress' && course.termTaken ? [course.termTaken] : [],
  );
  const parsed = DegreeAuditSchema.safeParse({
    ...draft,
    schemaVersion: AUDIT_SCHEMA_VERSION,
    id: `${draft.source}-${now.getTime()}`,
    startTerm: firstOpenTerm(inProgress, now),
    createdAt: now.toISOString(),
  });
  if (parsed.success) return { ok: true, audit: parsed.data, warnings };
  // Paths only. Messages could quote page text back.
  const fields = new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? 'audit')));
  return {
    ok: false,
    errors: [`The audit was read, but these parts were not usable: ${[...fields].join(', ')}.`],
  };
}
