import type { Term } from '../schema';

export type AidNoticeKind =
  | 'pell-reduced'
  | 'pell-ineligible'
  | 'pell-minimum-check'
  | 'loan-reduced'
  | 'loan-final-period'
  | 'loan-below-half-time'
  | 'scholarship-full-time'
  | 'scholarship-exhausted';

export interface AidNotice {
  kind: AidNoticeKind;
  term: Term | null;
  academicYear: number;
  message: string;
  /** Dollars lost against a full-time load, when it can be computed. */
  amountLost: number | null;
}

export interface TermCost {
  term: Term;
  /** Credits billed by the home institution. Community college credits are separate. */
  credits: number;
  communityCollegeCredits: number;
  tuition: number;
  overload: number;
  communityCollege: number;
  fees: number;
  housing: number;
  books: number;
  gross: number;
  scholarships: number;
  pell: number;
  /** Gross minus scholarships and Pell. Loans are debt, so they never reduce this. */
  net: number;
}

/**
 * `less-than-full-time`: 34 CFR 685.203(m), rounded whole percent of the annual limit.
 * `single-term`: one term attended in a non-final year, applied to half the annual limit.
 * `final-period`: graduating after one term of the academic year. Replaces the rules above.
 */
export type LoanRule = 'full-time' | 'less-than-full-time' | 'single-term' | 'final-period';

export interface LoanYear {
  academicYear: number;
  rule: LoanRule;
  /** Fall and Spring credits counted, including any in-progress Fall term before the plan. */
  credits: number;
  /** Share of the full annual limit that remains, 0 to 100. */
  limitPct: number;
  subsidizedLimit: number;
  unsubsidizedLimit: number;
  subsidizedFull: number;
  unsubsidizedFull: number;
  /** Terms below half-time, in which no Direct Loan money can be paid out. */
  termsBelowHalfTime: Term[];
}

export interface YearCost {
  academicYear: number;
  credits: number;
  gross: number;
  scholarships: number;
  pell: number;
  net: number;
  loans: LoanYear | null;
}

export interface ScenarioCost {
  terms: TermCost[];
  years: YearCost[];
  gross: number;
  scholarships: number;
  pell: number;
  net: number;
  notices: AidNotice[];
  lastTerm: Term | null;
  /** False while courses are unplaced. The totals then cover only part of the degree. */
  complete: boolean;
}

export interface CostComparison {
  /** Scenario net minus baseline net. Negative means cheaper. */
  netDelta: number;
  /** Positive when the scenario finishes before the baseline. */
  monthsEarlier: number;
  /** Pay earned (or forgone, when negative) from finishing earlier. Zero when turned off. */
  earnings: number;
  /** netDelta minus earnings. Negative means the scenario leaves the student better off. */
  combinedDelta: number;
}
