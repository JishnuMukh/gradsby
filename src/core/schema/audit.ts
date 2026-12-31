import { z } from 'zod';
import { SeasonSchema, TermSchema } from './term';

export const AUDIT_SCHEMA_VERSION = 1;

export const CourseStatusSchema = z.enum(['completed', 'transfer', 'in-progress', 'remaining']);
export type CourseStatus = z.infer<typeof CourseStatusSchema>;

export const CourseSchema = z.object({
  /** Unique within an audit. Normalized course code, or a slug for placeholders. */
  id: z.string().min(1).max(80),
  /** Display code such as `CS 201`, or `GEN ED` for a placeholder. */
  code: z.string().min(1).max(40),
  title: z.string().max(200),
  credits: z.number().min(0).max(30),
  status: CourseStatusSchema,
  /** Terms in which the course runs. An audit rarely states this, so all three is the default. */
  offered: z.array(SeasonSchema).min(1),
  blockId: z.string(),
  /** True for "choose one from" requirements with no specific course picked yet. */
  placeholder: z.boolean().default(false),
  grade: z.string().max(8).optional(),
  termTaken: TermSchema.optional(),
  /** Set when the student added or corrected the course, so a later read keeps their version. */
  byStudent: z.enum(['added', 'changed']).optional(),
  /** What the audit said before the student's correction. A correction lasts until this changes. */
  asRead: z
    .object({
      status: CourseStatusSchema,
      credits: z.number(),
      termTaken: TermSchema.optional(),
    })
    .optional(),
});
export type Course = z.infer<typeof CourseSchema>;

/** A course on the audit with no usable grade. Only the student knows whether it was passed. */
export const UnclearCourseSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().max(200),
  credits: z.number().min(0).max(30),
  blockId: z.string(),
  termTaken: TermSchema.optional(),
  /** The student's answer. Missing until they give one. */
  passed: z.boolean().optional(),
});
export type UnclearCourse = z.infer<typeof UnclearCourseSchema>;

/** Far above any degree, so edits can never save an audit that would not load again. */
const MOST_CREDITS = 2000;

export const RequirementBlockSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  creditsRequired: z.number().min(0).optional(),
  creditsApplied: z.number().min(0).optional(),
});
export type RequirementBlock = z.infer<typeof RequirementBlockSchema>;

export const PrereqEdgeSchema = z.object({
  /** Course that must come first (or alongside, for a corequisite). */
  from: z.string(),
  to: z.string(),
  kind: z.enum(['prereq', 'coreq']),
  /** Degree Works rarely lists prerequisites, so every edge records who asserted it. */
  source: z.enum(['audit', 'user', 'sample']),
});
export type PrereqEdge = z.infer<typeof PrereqEdgeSchema>;

export function edgeKey({ from, to }: Pick<PrereqEdge, 'from' | 'to'>): string {
  return `${from}>${to}`;
}

export const DegreeAuditSchema = z.object({
  schemaVersion: z.literal(AUDIT_SCHEMA_VERSION),
  id: z.string().min(1),
  source: z.enum(['sample', 'degree-works', 'import', 'manual']),
  schoolName: z.string().max(200),
  program: z.string().max(200),
  creditsRequired: z.number().min(0).max(MOST_CREDITS),
  creditsEarned: z.number().min(0).max(MOST_CREDITS),
  creditsInProgress: z.number().min(0).max(MOST_CREDITS),
  /** Credits as the audit gave them, kept apart from the student's corrections. */
  creditsRead: z
    .object({
      /** Sum of the courses listed as passed. */
      listed: z.number(),
      inProgress: z.number(),
      /** The audit's own "credits applied", which may or may not include work in progress. */
      applied: z.number().optional(),
      /** Credits required that no listed course or requirement accounts for. */
      unlisted: z.number(),
      /** Open credits for each requirement that leaves the course to the student. */
      choices: z.record(z.string(), z.number()).optional(),
    })
    .optional(),
  blocks: z.array(RequirementBlockSchema),
  courses: z.array(CourseSchema).max(400),
  edges: z.array(PrereqEdgeSchema).max(2000),
  /** First term that still needs to be planned. In-progress courses finish before it. */
  startTerm: TermSchema,
  createdAt: z.iso.datetime(),
  /** True when nothing states the degree total, so it is always the sum of the listed courses. */
  totalIsSum: z.boolean().optional(),
  /** True when the student chose `startTerm`, so a later read does not pull it earlier. */
  startChosen: z.boolean().optional(),
  unclear: z.array(UnclearCourseSchema).max(400).optional(),
  /** What the reader was unsure of. Kept with the audit so every way of opening it shows them. */
  notes: z.array(z.string().max(600)).max(60).optional(),
  /** Courses the student said the degree does not need. A later read leaves them out again. */
  removedIds: z.array(z.string()).max(400).optional(),
  /** Prerequisites the student removed, from `edgeKey`. A later read leaves them out again. */
  removedEdges: z.array(z.string()).max(2000).optional(),
});
export type DegreeAudit = z.infer<typeof DegreeAuditSchema>;

/** The same for every open choice under one requirement. `(2 of 3)` is only a position. */
export function requirementOf({ blockId, code, title }: Course): string {
  return [blockId, code, title.replace(/ \(\d+ of \d+\)$/, '')].join('|');
}

export function remainingCourses(audit: DegreeAudit): Course[] {
  return audit.courses.filter((course) => course.status === 'remaining');
}

export function creditsLeft(audit: DegreeAudit): number {
  return Math.max(0, audit.creditsRequired - audit.creditsEarned - audit.creditsInProgress);
}

export function auditName(audit: DegreeAudit): string {
  return audit.program || 'Your courses';
}

function listedCredits(audit: DegreeAudit): number {
  return remainingCourses(audit).reduce((sum, course) => sum + course.credits, 0);
}

/**
 * Credits listed beyond what the degree still needs. One course can meet two requirements, and an
 * audit then asks for it twice. A plan that keeps both runs longer and costs more than the degree.
 */
export function surplusCredits(audit: DegreeAudit): number {
  return Math.max(0, listedCredits(audit) - creditsLeft(audit));
}

/**
 * Credits the degree still needs that no listed course accounts for. Audits often leave free
 * electives out, and a plan without them costs less than the degree will.
 */
export function unlistedCredits(audit: DegreeAudit): number {
  return Math.max(0, creditsLeft(audit) - listedCredits(audit));
}

const ELECTIVE_CREDITS = 3;
export const ELECTIVE_BLOCK = 'unlisted-electives';

/** Adds placeholder electives until the listed courses reach the degree total. */
export function withElectives(audit: DegreeAudit): DegreeAudit {
  const taken = new Set(audit.courses.map((course) => course.id));
  const added: Course[] = [];
  let number = 1;
  for (let left = unlistedCredits(audit); left > 0; left -= ELECTIVE_CREDITS) {
    while (taken.has(`elective-${number}`)) number += 1;
    const id = `elective-${number}`;
    taken.add(id);
    added.push({
      id,
      code: 'ELECTIVE',
      title: 'Any course',
      credits: Math.min(left, ELECTIVE_CREDITS),
      status: 'remaining',
      offered: ['Spring', 'Summer', 'Fall'],
      blockId: ELECTIVE_BLOCK,
      placeholder: true,
      byStudent: 'added',
    });
  }
  if (added.length === 0) return audit;
  const blocks = audit.blocks.some((block) => block.id === ELECTIVE_BLOCK)
    ? audit.blocks
    : [...audit.blocks, { id: ELECTIVE_BLOCK, title: 'Electives added in Gradsby' }];
  return { ...audit, blocks, courses: [...audit.courses, ...added] };
}
