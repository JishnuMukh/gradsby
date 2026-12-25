import { describe, expect, it } from 'vitest';
import {
  compareToBaseline,
  computeScenarioCost,
  type ScenarioCost,
} from '../../../src/core/finance';
import type { TuitionProfile } from '../../../src/core/schema';
import { makePlan, NO_AID, type PlanShape, TUITION } from './builders';

function price(shape: PlanShape, tuition: Partial<TuitionProfile> = {}): ScenarioCost {
  const { audit, scenario } = makePlan(shape);
  return computeScenarioCost(audit, scenario, { ...TUITION, ...tuition }, NO_AID);
}

describe('computeScenarioCost', () => {
  it('prices the early plan exactly $9,000 below the standard plan', () => {
    const standard = price({
      '2027-Fall': [15],
      '2028-Spring': [15],
      '2028-Fall': [15],
      '2029-Spring': [15],
    });
    const early = price({
      '2027-Fall': [18],
      '2028-Spring': [18],
      '2028-Summer': [6],
      '2028-Fall': [18],
    });
    expect(standard.net).toBe(48_000);
    expect(early.net).toBe(39_000);
    expect(compareToBaseline(early, standard, NO_AID)).toEqual({
      netDelta: -9000,
      monthsEarlier: 5,
      earnings: 0,
      combinedDelta: -9000,
    });
  });

  it.each([
    [11, 5500, 0],
    [12, 6000, 0],
    [18, 6000, 0],
    [19, 6000, 500],
  ])('bills %i credits as $%i tuition and $%i overload', (credits, tuition, overload) => {
    expect(price({ '2027-Fall': [credits] }).terms[0]).toMatchObject({ tuition, overload });
  });

  it('compounds inflation once per academic year on every cost line', () => {
    const cost = price(
      { '2027-Fall': [12], '2028-Spring': [12], '2028-Fall': [12], '2030-Spring': [12] },
      { annualInflationPct: 10, feesPerTerm: 100, booksPerTerm: 200 },
    );
    expect(cost.terms.map((term) => term.tuition)).toEqual([6000, 6000, 6600, 7260]);
    expect(cost.terms[3]).toMatchObject({ fees: 121, housing: 7260, books: 242, gross: 14_883 });
  });

  it('anchors prices to the audit start, even when the plan begins later', () => {
    const { audit, scenario } = makePlan(
      { '2028-Fall': [12] },
      { startTerm: { year: 2027, season: 'Fall' } },
    );
    const cost = computeScenarioCost(
      audit,
      scenario,
      { ...TUITION, annualInflationPct: 10 },
      NO_AID,
    );
    expect(cost.terms[0]?.tuition).toBe(6600);
  });

  it('bills community college courses separately in summer only', () => {
    const shape = { '2028-Spring': [12], '2028-Summer': [3, 4] };
    const { audit, scenario } = makePlan(shape, {
      communityCollegeIds: ['2028-Spring-0', '2028-Summer-0'],
    });
    const tuition = { ...TUITION, summerFees: 90, summerHousing: 800, booksPerTerm: 50 };
    const cost = computeScenarioCost(audit, scenario, tuition, NO_AID);
    expect(cost.terms[0]).toMatchObject({ credits: 12, communityCollegeCredits: 0, tuition: 6000 });
    expect(cost.terms[1]).toMatchObject({
      credits: 4,
      communityCollegeCredits: 3,
      tuition: 2000,
      communityCollege: 450,
      fees: 90,
      housing: 800,
      books: 0,
    });
  });

  it('charges no home fees or housing for a summer spent only at a community college', () => {
    const { audit, scenario } = makePlan(
      { '2028-Summer': [3] },
      { communityCollegeIds: ['2028-Summer-0'] },
    );
    const tuition = { ...TUITION, summerFees: 90, summerHousing: 800 };
    const cost = computeScenarioCost(audit, scenario, tuition, NO_AID);
    expect(cost.net).toBe(450);
    expect(cost.lastTerm).toEqual({ year: 2028, season: 'Summer' });
  });

  it('charges nothing for an empty term, housing included', () => {
    const cost = price({
      '2027-Fall': [12],
      '2028-Spring': [],
      '2028-Fall': [12],
      '2029-Spring': [],
    });
    expect(cost.terms[1]).toMatchObject({ credits: 0, housing: 0, gross: 0, net: 0 });
    expect(cost.net).toBe(24_000);
    expect(cost.lastTerm).toEqual({ year: 2028, season: 'Fall' });
  });

  it('handles a plan with no courses', () => {
    const empty = price({});
    expect(empty).toEqual({
      complete: true,
      terms: [],
      years: [],
      gross: 0,
      scholarships: 0,
      pell: 0,
      net: 0,
      notices: [],
      lastTerm: null,
    });
    expect(compareToBaseline(empty, price({ '2027-Fall': [12] }), NO_AID)?.monthsEarlier).toBe(0);
  });

  it('makes totals equal the sum of the lines shown', () => {
    const cost = price(
      { '2027-Fall': [7.5], '2028-Spring': [19], '2028-Fall': [13], '2029-Spring': [11] },
      {
        annualInflationPct: 3.7,
        belowBandPerCredit: 333.33,
        feesPerTerm: 417.19,
        booksPerTerm: 61.07,
      },
    );
    const cents = (values: number[]): number =>
      values.reduce((total, value) => total + Math.round(value * 100), 0);
    const lines = cost.terms.flatMap((term) => [
      term.tuition,
      term.overload,
      term.communityCollege,
      term.fees,
      term.housing,
      term.books,
    ]);
    expect(cents(lines)).toBe(cents([cost.gross]));
    expect(cents(cost.years.map((year) => year.net))).toBe(cents([cost.net]));
  });
});

describe('compareToBaseline', () => {
  const later = price({ '2027-Fall': [12], '2028-Spring': [12] });
  const sooner = price({ '2027-Fall': [12] });
  const aid = { ...NO_AID, opportunity: { enabled: true, annualSalary: 60_000, taxPct: 20 } };

  it('counts pay earned by finishing earlier, after tax', () => {
    expect(compareToBaseline(sooner, later, aid)).toEqual({
      netDelta: -12_000,
      monthsEarlier: 5,
      earnings: 20_000,
      combinedDelta: -32_000,
    });
  });

  it('counts pay forgone by finishing later', () => {
    expect(compareToBaseline(later, sooner, aid)).toMatchObject({
      monthsEarlier: -5,
      earnings: -20_000,
      combinedDelta: 32_000,
    });
  });
});
