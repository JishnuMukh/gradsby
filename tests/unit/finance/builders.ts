import type {
  AidProfile,
  Course,
  DegreeAudit,
  PlanScenario,
  Term,
  TuitionProfile,
} from '../../../src/core/schema';
import { termFromKey } from '../../../src/core/schema';

/** Term key mapped to the credits of each course in it, for example `{ '2027-Fall': [3, 3] }`. */
export type PlanShape = Record<string, number[]>;

export const TUITION: TuitionProfile = {
  label: 'Test',
  flatRatePerTerm: 6000,
  bandMinCredits: 12,
  bandMaxCredits: 18,
  belowBandPerCredit: 500,
  overloadPerCredit: 500,
  summerPerCredit: 500,
  communityCollegePerCredit: 150,
  feesPerTerm: 0,
  summerFees: 0,
  housingPerTerm: 6000,
  summerHousing: 0,
  booksPerTerm: 0,
  annualInflationPct: 0,
};

export const NO_AID: AidProfile = {
  fullTimeCreditsPerTerm: 12,
  pell: { enabled: false, studentAidIndex: 0 },
  loans: { enabled: false, subsidizedAnnual: 5500, unsubsidizedAnnual: 2000 },
  scholarships: [],
  opportunity: { enabled: false, annualSalary: 0, taxPct: 0 },
};

export const LOANS: AidProfile = { ...NO_AID, loans: { ...NO_AID.loans, enabled: true } };

function courseId(key: string, index: number): string {
  return `${key}-${index}`;
}

export function makePlan(
  shape: PlanShape,
  options: { creditsInProgress?: number; startTerm?: Term; communityCollegeIds?: string[] } = {},
): { audit: DegreeAudit; scenario: PlanScenario } {
  const keys = Object.keys(shape);
  const courses = keys.flatMap((key) =>
    (shape[key] ?? []).map(
      (credits, index): Course => ({
        id: courseId(key, index),
        code: `CS ${index}`,
        title: `Course ${index}`,
        credits,
        status: 'remaining',
        offered: ['Spring', 'Summer', 'Fall'],
        blockId: 'major',
        placeholder: false,
      }),
    ),
  );
  return {
    audit: {
      schemaVersion: 1,
      id: 'audit-1',
      source: 'manual',
      schoolName: 'Sample Public University',
      program: 'BS Computer Science',
      creditsRequired: 120,
      creditsEarned: 60,
      creditsInProgress: options.creditsInProgress ?? 0,
      blocks: [],
      courses,
      edges: [],
      startTerm: options.startTerm ?? termFromKey(keys[0] ?? '2027-Fall'),
      createdAt: '2026-12-25T00:00:00.000Z',
    },
    scenario: {
      id: 'custom',
      constraints: {
        targetTerm: null,
        maxCreditsPerTerm: 18,
        allowSummer: true,
        maxSummerCredits: 9,
      },
      terms: keys.map((key) => ({
        term: termFromKey(key),
        courseIds: (shape[key] ?? []).map((_, index) => courseId(key, index)),
      })),
      unplaced: [],
      communityCollegeIds: options.communityCollegeIds ?? [],
    },
  };
}
