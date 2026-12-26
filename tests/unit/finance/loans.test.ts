import { describe, expect, it } from 'vitest';
import {
  annualLoanLimits,
  computeLoanYear,
  computeScenarioCost,
  LOAN_LIMIT_PRESETS,
  type LoanYear,
  type LoanYearInput,
} from '../../../src/core/finance';
import type { Term } from '../../../src/core/schema';
import { LOANS, makePlan, type PlanShape, TUITION } from './builders';

const FALL: Term = { year: 2028, season: 'Fall' };
const SPRING: Term = { year: 2029, season: 'Spring' };

function year(
  fall: number,
  spring: number,
  overrides: Partial<LoanYearInput> = {},
): LoanYear | null {
  return computeLoanYear({
    academicYear: 2028,
    terms: [
      { term: FALL, credits: fall },
      { term: SPRING, credits: spring },
    ],
    priorFallCredits: 0,
    isFinalYear: false,
    fullTimeCreditsPerTerm: 12,
    subsidizedAnnual: 5500,
    unsubsidizedAnnual: 2000,
    ...overrides,
  });
}

describe('computeLoanYear', () => {
  it('matches the federal 21-credit example', () => {
    expect(year(9, 12, { subsidizedAnnual: 3500 })).toMatchObject({
      rule: 'less-than-full-time',
      credits: 21,
      limitPct: 88,
      subsidizedLimit: 3080,
      unsubsidizedLimit: 1760,
    });
  });

  it('keeps the full limit at 24 credits', () => {
    const full = {
      rule: 'full-time',
      limitPct: 100,
      subsidizedLimit: 5500,
      unsubsidizedLimit: 2000,
    };
    expect(year(12, 12)).toMatchObject(full);
    expect(year(18, 6)).toMatchObject(full);
    expect(year(18, 18)).toMatchObject(full);
  });

  it('applies the less-than-full-time rule to a light final term after a Fall', () => {
    expect(year(12, 6, { isFinalYear: true })).toMatchObject({
      rule: 'less-than-full-time',
      limitPct: 75,
      subsidizedLimit: 4125,
      unsubsidizedLimit: 1500,
    });
  });

  it('prorates a one-term final period', () => {
    const expected = {
      rule: 'final-period',
      limitPct: 25,
      subsidizedLimit: 1375,
      unsubsidizedLimit: 500,
    };
    expect(year(6, 0, { isFinalYear: true })).toMatchObject(expected);
    expect(year(0, 6, { isFinalYear: true })).toMatchObject(expected);
  });

  it('leaves the final-period percent unrounded and rounds dollars', () => {
    const result = year(7, 0, { isFinalYear: true });
    expect(result?.limitPct).toBeCloseTo(29.1667, 4);
    expect(result).toMatchObject({ subsidizedLimit: 1604, unsubsidizedLimit: 583 });
  });

  it('halves the limit for one term in a non-final year', () => {
    expect(year(12, 0)).toMatchObject({
      rule: 'single-term',
      limitPct: 50,
      subsidizedLimit: 2750,
      unsubsidizedLimit: 1000,
    });
    // 7 of 12 credits is 58.33%, which rounds to 58% before the halved limit is applied.
    expect(year(7, 0)).toMatchObject({
      limitPct: 29,
      subsidizedLimit: 1595,
      unsubsidizedLimit: 580,
    });
  });

  it('counts a Fall already in progress', () => {
    expect(year(0, 6, { isFinalYear: true, priorFallCredits: 12 })).toMatchObject({
      rule: 'less-than-full-time',
      credits: 18,
      limitPct: 75,
    });
  });

  it('uses the configured full-time load', () => {
    expect(year(9, 9, { fullTimeCreditsPerTerm: 9 })).toMatchObject({ rule: 'full-time' });
  });

  it('lists attended terms below half-time only', () => {
    expect(year(5, 6)?.termsBelowHalfTime).toEqual([FALL]);
    expect(year(12, 0)?.termsBelowHalfTime).toEqual([]);
  });

  it('returns null when neither regular term is attended', () => {
    expect(year(0, 0)).toBeNull();
  });
});

describe('loan rules within a plan', () => {
  function loansFor(shape: PlanShape, creditsInProgress = 0): (LoanYear | null)[] {
    const { audit, scenario } = makePlan(shape, { creditsInProgress });
    return computeScenarioCost(audit, scenario, TUITION, LOANS).years.map((entry) => entry.loans);
  }

  it('uses the final period only in the last academic year', () => {
    const [first, last] = loansFor({ '2027-Spring': [12], '2027-Fall': [6] });
    expect(first?.rule).toBe('single-term');
    expect(last?.rule).toBe('final-period');
  });

  it('counts in-progress credits as the Fall of a Spring start', () => {
    expect(loansFor({ '2027-Spring': [6] }, 12)[0]).toMatchObject({ limitPct: 75, credits: 18 });
    expect(loansFor({ '2027-Spring': [6] })[0]).toMatchObject({ rule: 'final-period' });
  });

  it('does not count in-progress credits toward a Fall start', () => {
    expect(loansFor({ '2027-Fall': [6] }, 12)[0]).toMatchObject({
      rule: 'final-period',
      credits: 6,
    });
  });

  it('ignores trailing empty terms when finding the final year', () => {
    const [final, empty] = loansFor({ '2027-Fall': [6], '2028-Spring': [], '2028-Fall': [] });
    expect(final?.rule).toBe('final-period');
    expect(empty).toBeNull();
  });

  it('has no loan year for a summer alone', () => {
    expect(loansFor({ '2027-Summer': [6] })).toEqual([null]);
  });
});

it('presets add up to the published combined limits', () => {
  const totals = Object.values(LOAN_LIMIT_PRESETS).flatMap(({ dependent, independent }) =>
    [dependent, independent].map((entry) => entry.subsidizedAnnual + entry.unsubsidizedAnnual),
  );
  expect(totals).toEqual([5500, 9500, 6500, 10_500, 7500, 12_500]);
});

describe('limits that follow credits earned', () => {
  const loans = { ...LOANS.loans, byProgress: 'dependent' } as const;

  it.each([
    [0, 3500],
    [29.5, 3500],
    [30, 4500],
    [59, 4500],
    [60, 5500],
  ])('uses the right year at %s credits', (credits, subsidizedAnnual) => {
    expect(annualLoanLimits(loans, credits)).toEqual({
      subsidizedAnnual,
      unsubsidizedAnnual: 2000,
    });
  });

  it('uses the entered amounts when no status is chosen', () => {
    expect(annualLoanLimits({ ...LOANS.loans, subsidizedAnnual: 1234 }, 0).subsidizedAnnual).toBe(
      1234,
    );
  });

  it('raises the limit as a plan passes 30 and 60 credits', () => {
    const { audit, scenario } = makePlan({
      '2027-Fall': [15],
      '2028-Spring': [15],
      '2028-Fall': [15],
      '2029-Spring': [15],
      '2029-Fall': [15],
      '2030-Spring': [15],
    });
    const cost = computeScenarioCost({ ...audit, creditsEarned: 0 }, scenario, TUITION, {
      ...LOANS,
      loans,
    });
    expect(cost.years.map((entry) => entry.loans?.subsidizedLimit)).toEqual([3500, 4500, 5500]);
  });
});
