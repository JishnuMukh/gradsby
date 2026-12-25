import type { Term, TuitionProfile } from '../schema';
import { sumMoney, toCents } from './money';
import type { TermCost } from './types';

export type TermCharges = Omit<TermCost, 'scholarships' | 'pell' | 'net'>;

export interface TermLoad {
  term: Term;
  /** Home-institution credits. */
  credits: number;
  communityCollegeCredits: number;
}

/**
 * Charges for one term before aid. A term with no home credits costs nothing at home, housing
 * included: a student who skips a Fall or Spring is assumed to give up campus housing.
 * Books apply to Fall and Spring only, because the profile has no summer books figure.
 */
export function chargeTerm(
  load: TermLoad,
  tuition: TuitionProfile,
  inflationFactor: number,
): TermCharges {
  const { term, credits, communityCollegeCredits } = load;
  const isSummer = term.season === 'Summer';
  const attends = credits > 0;
  const price = (amount: number): number => toCents(amount * inflationFactor);
  const whenAttending = (summer: number, regular: number): number =>
    attends ? price(isSummer ? summer : regular) : 0;

  const overloadCredits = isSummer ? 0 : Math.max(0, credits - tuition.bandMaxCredits);
  const lines = {
    tuition: price(baseTuition(credits, isSummer, tuition)),
    overload: price(overloadCredits * tuition.overloadPerCredit),
    communityCollege: price(communityCollegeCredits * tuition.communityCollegePerCredit),
    fees: whenAttending(tuition.summerFees, tuition.feesPerTerm),
    housing: whenAttending(tuition.summerHousing, tuition.housingPerTerm),
    books: whenAttending(0, tuition.booksPerTerm),
  };
  return {
    term,
    credits,
    communityCollegeCredits,
    ...lines,
    gross: sumMoney(Object.values(lines)),
  };
}

function baseTuition(credits: number, isSummer: boolean, tuition: TuitionProfile): number {
  if (isSummer) return credits * tuition.summerPerCredit;
  if (credits < tuition.bandMinCredits) return credits * tuition.belowBandPerCredit;
  return tuition.flatRatePerTerm;
}
