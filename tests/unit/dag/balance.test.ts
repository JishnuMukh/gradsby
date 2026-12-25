import { expect, it } from 'vitest';
import { packPlan } from '../../../src/core/dag';
import {
  type Course,
  type DegreeAudit,
  unlistedCredits,
  withElectives,
} from '../../../src/core/schema';

function auditOf(courseCount: number, creditsRequired = courseCount * 3): DegreeAudit {
  return {
    schemaVersion: 1,
    id: 'balance',
    source: 'manual',
    schoolName: '',
    program: '',
    creditsRequired,
    creditsEarned: 0,
    creditsInProgress: 0,
    blocks: [],
    courses: Array.from(
      { length: courseCount },
      (_, index): Course => ({
        id: `C ${index}`,
        code: `C ${index}`,
        title: '',
        credits: 3,
        status: 'remaining',
        offered: ['Spring', 'Summer', 'Fall'],
        blockId: 'b',
        placeholder: false,
      }),
    ),
    edges: [],
    startTerm: { year: 2027, season: 'Fall' },
    createdAt: '2026-12-25T00:00:00.000Z',
  };
}

it('keeps every term full-time when 48 credits fit in four terms', () => {
  const plan = packPlan(auditOf(16), {
    targetTerm: null,
    maxCreditsPerTerm: 15,
    allowSummer: false,
    maxSummerCredits: 0,
  });
  expect(plan.terms.map((entry) => entry.courseIds.length * 3)).toEqual([12, 12, 12, 12]);
});

it('fills the gap between listed courses and the degree total with electives', () => {
  const filled = withElectives(auditOf(4, 20));
  expect(unlistedCredits(auditOf(4, 20))).toBe(8);
  expect(filled.courses.slice(4).map((course) => course.credits)).toEqual([3, 3, 2]);
  expect(unlistedCredits(filled)).toBe(0);
  expect(withElectives(filled)).toBe(filled);
});
