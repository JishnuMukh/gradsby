import type { Term } from '../schema';
import { academicYearLabel, academicYearStart, termLabel } from '../schema';
import { PELL_INELIGIBLE_SAI, PELL_MINIMUM } from './constants';
import { formatCredits, formatDollars, formatNumber, toCents } from './money';
import { pellIntensity, pellStatus, termPell } from './pell';
import type { AidNotice, LoanRule, LoanYear } from './types';

/** One notice for the whole plan when the SAI alone rules out counting any Pell. */
export function pellEligibilityNotice(sai: number, firstTerm: Term): AidNotice | null {
  const status = pellStatus(sai);
  if (status === 'eligible') return null;
  const base = { term: null, academicYear: academicYearStart(firstTerm), amountLost: null };
  if (status === 'ineligible') {
    return {
      ...base,
      kind: 'pell-ineligible',
      message: `An SAI of ${formatNumber(sai)} is at or above the ${formatNumber(PELL_INELIGIBLE_SAI)} cutoff. No Pell is counted.`,
    };
  }
  return {
    ...base,
    kind: 'pell-minimum-check',
    message: `An SAI of ${formatNumber(sai)} gives a calculated Pell award under ${formatDollars(PELL_MINIMUM)}. You may still qualify for the minimum award. The plan counts $0 until your aid office confirms.`,
  };
}

export function pellReducedNotice(
  term: Term,
  credits: number,
  scheduledAward: number,
  fullTimeCredits: number,
): AidNotice | null {
  const intensity = pellIntensity(credits, fullTimeCredits);
  if (scheduledAward === 0 || intensity === 100) return null;
  const amountLost = toCents(
    termPell(scheduledAward, fullTimeCredits, fullTimeCredits) -
      termPell(scheduledAward, credits, fullTimeCredits),
  );
  return {
    kind: 'pell-reduced',
    term,
    academicYear: academicYearStart(term),
    message: `${termLabel(term)} is ${formatCredits(credits)}. Pell drops to ${intensity}% of the full-time amount, ${formatDollars(amountLost)} less.`,
    amountLost,
  };
}

const LOAN_LEAD: Record<LoanRule, (year: string) => string> = {
  'full-time': (year) => `Loan limit for ${year} is`,
  'less-than-full-time': (year) => `Loan limit for ${year} falls to`,
  'single-term': (year) => `Only one term is attended in ${year}. The loan limit falls to`,
  'final-period': (year) =>
    `Graduating after one term of ${year} prorates that year's loan limit to`,
};

export function loanNotices(loans: LoanYear, attendedTerms: readonly Term[]): AidNotice[] {
  const { academicYear, rule, subsidizedLimit, unsubsidizedLimit } = loans;
  const full = loans.subsidizedFull + loans.unsubsidizedFull;
  if (full === 0) return [];

  const notices: AidNotice[] = [];
  const amountLost = toCents(full - subsidizedLimit - unsubsidizedLimit);
  if (amountLost > 0) {
    const isFinal = rule === 'final-period';
    notices.push({
      kind: isFinal ? 'loan-final-period' : 'loan-reduced',
      term: isFinal ? (attendedTerms[0] ?? null) : null,
      academicYear,
      message: `${LOAN_LEAD[rule](academicYearLabel(academicYear))} ${formatNumber(loans.limitPct)}%: ${formatDollars(subsidizedLimit)} subsidized, ${formatDollars(unsubsidizedLimit)} unsubsidized.`,
      amountLost,
    });
  }
  for (const term of loans.termsBelowHalfTime) {
    notices.push({
      kind: 'loan-below-half-time',
      term,
      academicYear,
      message: `${termLabel(term)} is below half-time. No Direct Loan money can be paid out that term.`,
      // Schools split a reduced annual limit between terms differently, so no figure is certain.
      amountLost: null,
    });
  }
  return notices;
}
