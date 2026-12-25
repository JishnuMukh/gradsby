/** Absorbs binary drift, so a product such as 1.005 * 100 still counts as a half. */
const DRIFT = 1e-7;

export function roundHalfUp(value: number): number {
  return Math.floor(value + 0.5 + DRIFT);
}

/** Rounds to whole cents. Adding zero turns negative zero into zero. */
export function toCents(value: number): number {
  return roundHalfUp(value * 100) / 100 + 0;
}

/** Adds amounts as integer cents, so a total always equals the sum of its lines. */
export function sumMoney(amounts: readonly number[]): number {
  return amounts.reduce((total, amount) => total + roundHalfUp(amount * 100), 0) / 100;
}

/** Adds credits, which may be fractional, without floating-point residue. */
export function sumCredits(credits: readonly number[]): number {
  return roundHalfUp(credits.reduce((total, credit) => total + credit, 0) * 1000) / 1000;
}

const WHOLE_DOLLARS = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const UP_TO_TWO_DECIMALS = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

export function formatDollars(amount: number): string {
  return `$${WHOLE_DOLLARS.format(roundHalfUp(amount))}`;
}

export function formatNumber(value: number): string {
  return UP_TO_TWO_DECIMALS.format(value);
}

export function formatCredits(credits: number): string {
  return `${formatNumber(credits)} ${credits === 1 ? 'credit' : 'credits'}`;
}
