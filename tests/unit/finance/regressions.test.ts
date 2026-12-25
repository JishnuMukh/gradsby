import { describe, expect, it } from 'vitest';
import { compareToBaseline, computeLoanYear, computeScenarioCost } from '../../../src/core/finance';
import type { DegreeAudit, PlanScenario } from '../../../src/core/schema';
import { LOANS, makePlan, TUITION } from './builders';

const SPRING_START = { startTerm: { year: 2027, season: 'Spring' } } as const;

function loansOf(audit: DegreeAudit, scenario: PlanScenario) {
  return computeScenarioCost(audit, scenario, TUITION, LOANS).years[0]?.loans;
}

function withUnplaced(scenario: PlanScenario): PlanScenario {
  return { ...scenario, unplaced: [{ courseId: 'missing', reason: 'No room.' }] };
}

describe('defects found in the independent math review', () => {
  it('counts a graded Fall before a final Spring', () => {
    const { audit, scenario } = makePlan({ '2027-Spring': [3, 3] }, SPRING_START);
    const template = audit.courses[0];
    if (!template) throw new Error('The plan has no course.');
    const graded: DegreeAudit = {
      ...audit,
      courses: [
        ...audit.courses,
        {
          ...template,
          id: 'done',
          credits: 12,
          status: 'completed',
          termTaken: { year: 2026, season: 'Fall' },
        },
      ],
    };
    expect(loansOf(graded, scenario)).toMatchObject({
      rule: 'less-than-full-time',
      subsidizedLimit: 4125,
      unsubsidizedLimit: 1500,
    });
  });

  it('does not treat a plan with unplaced courses as graduating', () => {
    const { audit, scenario } = makePlan({ '2027-Fall': [3, 3, 3, 3, 3] });
    expect(loansOf(audit, withUnplaced(scenario))).toMatchObject({
      rule: 'single-term',
      subsidizedLimit: 2750,
      unsubsidizedLimit: 1000,
    });
  });

  it('refuses to compare an incomplete plan in either position', () => {
    const { audit, scenario } = makePlan({ '2027-Fall': [12] });
    const full = computeScenarioCost(audit, scenario, TUITION, LOANS);
    const partial = computeScenarioCost(audit, withUnplaced(scenario), TUITION, LOANS);
    expect(compareToBaseline(partial, full, LOANS)).toBeNull();
    expect(compareToBaseline(full, partial, LOANS)).toBeNull();
    expect(compareToBaseline(full, full, LOANS)?.netDelta).toBe(0);
  });

  it('divides a final period by 24 even when full-time is 15', () => {
    const loans = computeLoanYear({
      academicYear: 2028,
      terms: [{ term: { year: 2028, season: 'Fall' }, credits: 6 }],
      priorFallCredits: 0,
      isFinalYear: true,
      fullTimeCreditsPerTerm: 15,
      subsidizedAnnual: 5500,
      unsubsidizedAnnual: 2000,
    });
    expect(loans).toMatchObject({ subsidizedLimit: 1375, unsubsidizedLimit: 500 });
  });
});
