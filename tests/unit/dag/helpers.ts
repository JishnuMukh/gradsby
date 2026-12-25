import type {
  Course,
  DegreeAudit,
  PlanConstraints,
  PrereqEdge,
  Term,
} from '../../../src/core/schema';

export const spring = (year: number): Term => ({ year, season: 'Spring' });
export const summer = (year: number): Term => ({ year, season: 'Summer' });
export const fall = (year: number): Term => ({ year, season: 'Fall' });

export function course(id: string, overrides: Partial<Course> = {}): Course {
  return {
    id,
    code: id,
    title: id,
    credits: 3,
    status: 'remaining',
    offered: ['Spring', 'Summer', 'Fall'],
    blockId: 'major',
    placeholder: false,
    ...overrides,
  };
}

export function prereq(from: string, to: string): PrereqEdge {
  return { from, to, kind: 'prereq', source: 'user' };
}

export function coreq(from: string, to: string): PrereqEdge {
  return { from, to, kind: 'coreq', source: 'user' };
}

export function makeAudit(courses: Course[], edges: PrereqEdge[] = []): DegreeAudit {
  return {
    schemaVersion: 1,
    id: 'test',
    source: 'manual',
    schoolName: 'Test',
    program: 'Test',
    creditsRequired: 120,
    creditsEarned: 0,
    creditsInProgress: 0,
    blocks: [{ id: 'major', title: 'Major' }],
    courses,
    edges,
    startTerm: spring(2027),
    createdAt: '2026-12-01T00:00:00.000Z',
  };
}

export function limits(overrides: Partial<PlanConstraints> = {}): PlanConstraints {
  return {
    targetTerm: null,
    maxCreditsPerTerm: 15,
    allowSummer: false,
    maxSummerCredits: 9,
    ...overrides,
  };
}

/** `count` independent three-credit courses. */
export function many(count: number, overrides: Partial<Course> = {}): Course[] {
  return Array.from({ length: count }, (_, index) => course(`GE ${index + 1}`, overrides));
}

export function creditsByTerm(audit: DegreeAudit, terms: { courseIds: string[] }[]): number[] {
  const credits = new Map(audit.courses.map((entry) => [entry.id, entry.credits]));
  return terms.map((term) => term.courseIds.reduce((sum, id) => sum + (credits.get(id) ?? 0), 0));
}
