/** Date the figures below were last checked. See docs/AID_RESEARCH.md for the full notes. */
export const AID_RULES_AS_OF = '2026-12-25';

const HANDBOOK = 'https://fsapartners.ed.gov/knowledge-center/fsa-handbook/2026-2027';

export const AID_SOURCES = {
  pellAmounts:
    'https://fsapartners.ed.gov/knowledge-center/library/dear-colleague-letters/2026-01-30/2026-27-federal-pell-grant-maximum-and-minimum-award-amounts',
  pellCalculation: `${HANDBOOK}/vol7/ch2-calculating-pell-grants`,
  pellIntensity: `${HANDBOOK}/vol7/ch3-pell-grant-enrollment-intensity-and-cost-attendance`,
  loanEligibility: `${HANDBOOK}/vol8/ch1-student-and-parent-eligibility-direct-loans`,
  loanLimits: `${HANDBOOK}/vol8/ch4-annual-aggregate-and-lifetime-loan-limits`,
  loanProration: `${HANDBOOK}/vol8/ch5-standard-loan-proration`,
  loanReductionFaq:
    'https://fsapartners.ed.gov/sites/default/files/2026-08/FAQReducingAnnualLoanLimitsLessthanFullTimeEnrollment.pdf',
  loanReductionRule: 'https://www.govinfo.gov/content/pkg/FR-2026-05-01/html/2026-08556.htm',
} as const;

/**
 * 2026-27 amounts (AID_SOURCES.pellAmounts). Later years are not published, so every planned
 * year uses these figures unchanged.
 */
export const PELL_MAXIMUM = 7395;
export const PELL_MINIMUM = 740;
/** An SAI at or above this is ineligible, except under the Special Rule. */
export const PELL_INELIGIBLE_SAI = 14_790;

export type YearLevel = 'year1' | 'year2' | 'year3plus';
export type DependencyStatus = 'dependent' | 'independent';

export interface LoanLimitPreset {
  subsidizedAnnual: number;
  unsubsidizedAnnual: number;
}

/**
 * Undergraduate annual limits, AID_SOURCES.loanLimits tables 1A and 1B. The tables give a
 * subsidized maximum and a combined total. The unsubsidized figure is the difference.
 * Held constant for later years, as with Pell.
 */
export const LOAN_LIMIT_PRESETS: Record<YearLevel, Record<DependencyStatus, LoanLimitPreset>> = {
  year1: {
    dependent: { subsidizedAnnual: 3500, unsubsidizedAnnual: 2000 },
    independent: { subsidizedAnnual: 3500, unsubsidizedAnnual: 6000 },
  },
  year2: {
    dependent: { subsidizedAnnual: 4500, unsubsidizedAnnual: 2000 },
    independent: { subsidizedAnnual: 4500, unsubsidizedAnnual: 6000 },
  },
  year3plus: {
    dependent: { subsidizedAnnual: 5500, unsubsidizedAnnual: 2000 },
    independent: { subsidizedAnnual: 5500, unsubsidizedAnnual: 7000 },
  },
};
