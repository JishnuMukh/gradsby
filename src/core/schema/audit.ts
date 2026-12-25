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
});
export type Course = z.infer<typeof CourseSchema>;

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

export const DegreeAuditSchema = z.object({
  schemaVersion: z.literal(AUDIT_SCHEMA_VERSION),
  id: z.string().min(1),
  source: z.enum(['sample', 'degree-works', 'import', 'manual']),
  schoolName: z.string().max(200),
  program: z.string().max(200),
  creditsRequired: z.number().min(0).max(400),
  creditsEarned: z.number().min(0).max(400),
  creditsInProgress: z.number().min(0).max(100),
  blocks: z.array(RequirementBlockSchema),
  courses: z.array(CourseSchema).max(400),
  edges: z.array(PrereqEdgeSchema).max(2000),
  /** First term that still needs to be planned. In-progress courses finish before it. */
  startTerm: TermSchema,
  createdAt: z.iso.datetime(),
});
export type DegreeAudit = z.infer<typeof DegreeAuditSchema>;

export function remainingCourses(audit: DegreeAudit): Course[] {
  return audit.courses.filter((course) => course.status === 'remaining');
}

export function creditsLeft(audit: DegreeAudit): number {
  return Math.max(0, audit.creditsRequired - audit.creditsEarned - audit.creditsInProgress);
}

/**
 * Credits the degree still needs that no listed course accounts for. Audits often leave free
 * electives out, and a plan without them costs less than the degree will.
 */
export function unlistedCredits(audit: DegreeAudit): number {
  const listed = remainingCourses(audit).reduce((sum, course) => sum + course.credits, 0);
  return Math.max(0, creditsLeft(audit) - listed);
}

const ELECTIVE_CREDITS = 3;
const ELECTIVE_BLOCK = 'unlisted-electives';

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
    });
  }
  if (added.length === 0) return audit;
  const blocks = audit.blocks.some((block) => block.id === ELECTIVE_BLOCK)
    ? audit.blocks
    : [...audit.blocks, { id: ELECTIVE_BLOCK, title: 'Electives added in LedgerPath' }];
  return { ...audit, blocks, courses: [...audit.courses, ...added] };
}
