import type { Scholarship, Term } from '../schema';
import { academicYearStart, termKey, termLabel } from '../schema';
import { formatCredits, formatDollars, sumMoney } from './money';
import type { AidNotice } from './types';

export interface ScholarshipTerm {
  term: Term;
  credits: number;
}

export interface ScholarshipResult {
  /** Amount paid per term, keyed by `termKey`. */
  paid: Map<string, number>;
  notices: AidNotice[];
}

/**
 * Walks attended Fall and Spring terms in order. Each one uses a term of eligibility, including
 * a term forfeited for being under full-time: awards are usually granted for a fixed number of
 * semesters, and this is the cautious reading. Gap terms use none.
 */
export function applyScholarships(
  scholarships: readonly Scholarship[],
  terms: readonly ScholarshipTerm[],
  fullTimeCredits: number,
): ScholarshipResult {
  const paid = new Map<string, number>();
  const notices: AidNotice[] = [];

  terms.forEach(({ term, credits }, position) => {
    const academicYear = academicYearStart(term);
    const amounts: number[] = [];
    for (const { name, amountPerTerm, requiresFullTime, termsRemaining } of scholarships) {
      if (amountPerTerm === 0 || position > termsRemaining) continue;
      if (position === termsRemaining) {
        notices.push({
          kind: 'scholarship-exhausted',
          term,
          academicYear,
          message: `${name} has no terms of eligibility left by ${termLabel(term)}. ${formatDollars(amountPerTerm)} a term is not counted from then on.`,
          amountLost: null,
        });
      } else if (requiresFullTime && credits < fullTimeCredits) {
        notices.push({
          kind: 'scholarship-full-time',
          term,
          academicYear,
          message: `${termLabel(term)} is ${formatCredits(credits)}. ${name} requires ${formatCredits(fullTimeCredits)}, so ${formatDollars(amountPerTerm)} is forfeited.`,
          amountLost: amountPerTerm,
        });
      } else {
        amounts.push(amountPerTerm);
      }
    }
    paid.set(termKey(term), sumMoney(amounts));
  });

  return { paid, notices };
}
