import type { AidProfile, Term } from '../schema';
import { LOAN_LIMIT_PRESETS, type LoanLimitPreset } from './constants';
import { roundHalfUp, sumCredits } from './money';
import type { LoanRule, LoanYear } from './types';

/**
 * Final-period proration divides by the 24 credits that define an undergraduate academic year
 * (AID_SOURCES.loanProration), whatever load the school calls full-time.
 */
const ACADEMIC_YEAR_CREDITS = 24;

/** Thirty credits a year is the usual cut. The aid rules leave the exact one to each school. */
const CREDITS_PER_YEAR_LEVEL = 30;

export function annualLoanLimits(
  loans: AidProfile['loans'],
  creditsEarnedByThen: number,
): LoanLimitPreset {
  if (!loans.byProgress) return loans;
  const level =
    creditsEarnedByThen < CREDITS_PER_YEAR_LEVEL
      ? 'year1'
      : creditsEarnedByThen < CREDITS_PER_YEAR_LEVEL * 2
        ? 'year2'
        : 'year3plus';
  return LOAN_LIMIT_PRESETS[level][loans.byProgress];
}

export interface LoanYearInput {
  academicYear: number;
  /** Planned Fall and Spring terms of this academic year. Zero-credit terms are ignored. */
  terms: readonly { term: Term; credits: number }[];
  /** Credits from a Fall term already under way when the plan starts in Spring, else zero. */
  priorFallCredits: number;
  /** True when the student graduates in this academic year. */
  isFinalYear: boolean;
  fullTimeCreditsPerTerm: number;
  subsidizedAnnual: number;
  unsubsidizedAnnual: number;
}

/**
 * Annual Direct Loan limits after enrollment reductions (AID_SOURCES.loanLimits, loanProration,
 * loanReductionFaq). Returns null when no Fall or Spring term is planned. Summer is excluded:
 * the sources do not settle how an optional summer trailer counts.
 *
 * Limits are what the year allows, not what is paid. A term listed in `termsBelowHalfTime` can
 * receive no loan money even though the limit is above zero.
 */
export function computeLoanYear(input: LoanYearInput): LoanYear | null {
  const attended = input.terms.filter((entry) => entry.credits > 0);
  if (attended.length === 0) return null;

  const credits = sumCredits([input.priorFallCredits, ...attended.map((entry) => entry.credits)]);
  const termsAttended = attended.length + (input.priorFallCredits > 0 ? 1 : 0);
  const { rule, limitPct } = applyRule(
    termsAttended,
    credits,
    input.isFinalYear,
    input.fullTimeCreditsPerTerm,
  );
  const reduce = (annual: number): number =>
    Math.min(annual, roundHalfUp((annual * limitPct) / 100));

  return {
    academicYear: input.academicYear,
    rule,
    credits,
    limitPct,
    subsidizedLimit: reduce(input.subsidizedAnnual),
    unsubsidizedLimit: reduce(input.unsubsidizedAnnual),
    subsidizedFull: input.subsidizedAnnual,
    unsubsidizedFull: input.unsubsidizedAnnual,
    termsBelowHalfTime: attended
      .filter((entry) => entry.credits < input.fullTimeCreditsPerTerm / 2)
      .map((entry) => entry.term),
  };
}

function applyRule(
  termsAttended: number,
  credits: number,
  isFinalYear: boolean,
  fullTimePerTerm: number,
): { rule: LoanRule; limitPct: number } {
  const fullTimeYear = fullTimePerTerm * 2;
  if (termsAttended === 1) {
    if (isFinalYear) {
      return {
        rule: 'final-period',
        limitPct: Math.min(100, (credits * 100) / ACADEMIC_YEAR_CREDITS),
      };
    }
    return { rule: 'single-term', limitPct: wholePercent(credits, fullTimePerTerm) / 2 };
  }
  const limitPct = wholePercent(credits, fullTimeYear);
  return { rule: limitPct === 100 ? 'full-time' : 'less-than-full-time', limitPct };
}

function wholePercent(credits: number, fullTime: number): number {
  return Math.min(100, roundHalfUp((credits * 100) / fullTime));
}
