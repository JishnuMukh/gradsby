import { PELL_INELIGIBLE_SAI, PELL_MAXIMUM, PELL_MINIMUM } from './constants';
import { roundHalfUp, toCents } from './money';

export type PellStatus = 'eligible' | 'minimum-check' | 'ineligible';

/** Maximum minus SAI, before rounding (AID_SOURCES.pellCalculation). */
function unroundedAward(sai: number): number {
  return Math.min(PELL_MAXIMUM, PELL_MAXIMUM - sai);
}

/** `minimum-check` awards depend on Minimum Pell criteria the app does not collect. */
export function pellStatus(sai: number): PellStatus {
  if (sai >= PELL_INELIGIBLE_SAI) return 'ineligible';
  // The handbook compares before rounding, so $739 does not round up into eligibility.
  return unroundedAward(sai) < PELL_MINIMUM ? 'minimum-check' : 'eligible';
}

/** Full-time award for one year. Zero unless the student qualifies without a further check. */
export function scheduledPell(sai: number): number {
  return pellStatus(sai) === 'eligible' ? roundHalfUp(unroundedAward(sai) / 5) * 5 : 0;
}

/** Whole percent of full-time enrollment, 0 to 100 (AID_SOURCES.pellIntensity). */
export function pellIntensity(credits: number, fullTimeCredits: number): number {
  return Math.min(100, roundHalfUp((credits * 100) / fullTimeCredits));
}

/** Award for one Fall or Spring term. Kept in cents so two full terms equal the yearly award. */
export function termPell(scheduledAward: number, credits: number, fullTimeCredits: number): number {
  return toCents((scheduledAward * pellIntensity(credits, fullTimeCredits)) / 200);
}
