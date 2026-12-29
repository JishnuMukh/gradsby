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

export function creditTotal(
  notes: readonly string[],
  word: 'required' | 'applied',
): number | undefined {
  const text = notes.join(' ');
  const labelled = new RegExp(
    `\\b(?:credits|hours|units)\\s+${word}\\s*:?\\s*(\\d{1,3}(?:\\.\\d+)?)`,
    'i',
  );
  const sentence = /\b(\d{1,3}(?:\.\d+)?)\s+(?:credits|hours|units)\s+(?:are|is)\s+required\b/i;
  const match = labelled.exec(text) ?? (word === 'required' ? sentence.exec(text) : null);
  return match ? Number(match[1]) : undefined;
}

type Draft = Omit<DegreeAudit, 'schemaVersion' | 'id' | 'startTerm' | 'createdAt' | 'notes'>;

const MAX_NOTES = 60;
const MAX_NOTE_LENGTH = 600;

export function finishAudit(
  draft: Draft,
  now: Date,
  warnings: string[],
  notes: string[] = warnings,
): ParseResult {
  const inProgress = draft.courses.flatMap((course) =>
    course.status === 'in-progress' && course.termTaken ? [course.termTaken] : [],
  );
  const parsed = DegreeAuditSchema.safeParse({
    ...draft,
    ...(notes.length > 0
      ? { notes: notes.slice(0, MAX_NOTES).map((note) => note.slice(0, MAX_NOTE_LENGTH)) }
      : {}),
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
