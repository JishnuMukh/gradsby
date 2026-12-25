import { describe, expect, it } from 'vitest';
import {
  type AidNoticeKind,
  computeScenarioCost,
  type ScenarioCost,
} from '../../../src/core/finance';
import type { AidProfile, Scholarship } from '../../../src/core/schema';
import { LOANS, makePlan, NO_AID, type PlanShape, TUITION } from './builders';

const MERIT: Scholarship = {
  id: 'merit',
  name: 'Merit Award',
  amountPerTerm: 1000,
  requiresFullTime: true,
  termsRemaining: 8,
};

function price(shape: PlanShape, aid: AidProfile): ScenarioCost {
  const { audit, scenario } = makePlan(shape);
  return computeScenarioCost(audit, scenario, TUITION, aid);
}

function kinds(cost: ScenarioCost): AidNoticeKind[] {
  return cost.notices.map((notice) => notice.kind);
}

function withPell(studentAidIndex: number): AidProfile {
  return { ...NO_AID, pell: { enabled: true, studentAidIndex } };
}

describe('aid notices', () => {
  it('raises Pell, loan and scholarship notices for a light final semester', () => {
    const aid = { ...LOANS, pell: { enabled: true, studentAidIndex: 2500 }, scholarships: [MERIT] };
    const cost = price({ '2028-Fall': [12], '2029-Spring': [6] }, aid);
    const spring = { year: 2029, season: 'Spring' };
    expect(cost.notices).toEqual([
      {
        kind: 'scholarship-full-time',
        term: spring,
        academicYear: 2028,
        message:
          'Spring 2029 is 6 credits. Merit Award requires 12 credits, so $1,000 is forfeited.',
        amountLost: 1000,
      },
      {
        kind: 'pell-reduced',
        term: spring,
        academicYear: 2028,
        message:
          'Spring 2029 is 6 credits. Pell drops to 50% of the full-time amount, $1,224 less.',
        amountLost: 1223.75,
      },
      {
        kind: 'loan-reduced',
        term: null,
        academicYear: 2028,
        message: 'Loan limit for 2028–29 falls to 75%: $4,125 subsidized, $1,500 unsubsidized.',
        amountLost: 1875,
      },
    ]);
  });

  it('flags a final period and a term below half-time', () => {
    const cost = price({ '2028-Fall': [3] }, LOANS);
    expect(kinds(cost)).toEqual(['loan-final-period', 'loan-below-half-time']);
    expect(cost.notices[0]?.message).toBe(
      "Graduating after one term of 2028–29 prorates that year's loan limit to 12.5%: $688 subsidized, $250 unsubsidized.",
    );
  });

  it('raises no notice for a full-time plan or an empty term', () => {
    const aid = { ...LOANS, pell: { enabled: true, studentAidIndex: 0 }, scholarships: [MERIT] };
    expect(price({ '2027-Fall': [12], '2028-Spring': [12] }, aid).notices).toEqual([]);
    const gap = price(
      { '2027-Fall': [12], '2028-Spring': [], '2028-Fall': [12], '2029-Spring': [12] },
      aid,
    );
    expect(kinds(gap)).toEqual(['loan-reduced']);
  });

  it.each([
    [14_789, 'pell-minimum-check'],
    [14_790, 'pell-ineligible'],
  ])('explains why SAI %i counts no Pell', (sai, kind) => {
    const cost = price({ '2027-Fall': [12], '2028-Spring': [6] }, withPell(sai));
    expect(cost.pell).toBe(0);
    expect(kinds(cost)).toEqual([kind]);
  });
});

describe('aid amounts', () => {
  it('pays Pell in Fall and Spring but not Summer', () => {
    const cost = price(
      { '2027-Fall': [12], '2028-Spring': [12], '2028-Summer': [12] },
      withPell(-1500),
    );
    expect(cost.terms.map((term) => term.pell)).toEqual([3697.5, 3697.5, 0]);
    expect(cost.years[0]?.pell).toBe(7395);
  });

  it('never lets loans change the net cost', () => {
    const shape = { '2027-Fall': [6] };
    expect(price(shape, LOANS).net).toBe(price(shape, NO_AID).net);
  });

  it('caps aid at the gross, Pell first', () => {
    const { audit, scenario } = makePlan({ '2027-Fall': [12] });
    const tuition = { ...TUITION, flatRatePerTerm: 4000, housingPerTerm: 0 };
    const aid = { ...withPell(0), scholarships: [MERIT] };
    expect(computeScenarioCost(audit, scenario, tuition, aid).terms[0]).toMatchObject({
      gross: 4000,
      pell: 3697.5,
      scholarships: 302.5,
      net: 0,
    });
  });

  it('spends eligibility on attended terms, forfeited ones included, but not gaps', () => {
    const shape = {
      '2027-Fall': [12],
      '2028-Spring': [],
      '2028-Summer': [12],
      '2028-Fall': [6],
      '2029-Spring': [12],
      '2029-Fall': [12],
      '2030-Spring': [12],
    };
    const cost = price(shape, { ...NO_AID, scholarships: [{ ...MERIT, termsRemaining: 3 }] });
    expect(cost.terms.map((term) => term.scholarships)).toEqual([1000, 0, 0, 0, 1000, 0, 0]);
    expect(kinds(cost)).toEqual(['scholarship-full-time', 'scholarship-exhausted']);
    expect(cost.notices[1]?.term).toEqual({ year: 2029, season: 'Fall' });
  });

  it('pays a scholarship without a full-time rule in a light term', () => {
    const aid = { ...NO_AID, scholarships: [{ ...MERIT, requiresFullTime: false }] };
    const cost = price({ '2027-Fall': [6] }, aid);
    expect(cost.scholarships).toBe(1000);
    expect(cost.notices).toEqual([]);
  });
});
