import type { AidProfile } from '../schema';
import { monthsBetweenTermEnds } from '../schema';
import { toCents } from './money';
import type { CostComparison, ScenarioCost } from './types';

/** Null unless both plans place every course, since a partial plan always looks cheaper. */
export function compareToBaseline(
  cost: ScenarioCost,
  baseline: ScenarioCost,
  aid: AidProfile,
): CostComparison | null {
  if (!cost.complete || !baseline.complete) return null;
  // Totals are shown in whole dollars, so the difference is taken from the same figures.
  const netDelta = Math.round(cost.net) - Math.round(baseline.net);
  const monthsEarlier =
    cost.lastTerm && baseline.lastTerm
      ? monthsBetweenTermEnds(cost.lastTerm, baseline.lastTerm)
      : 0;
  const { enabled, annualSalary, taxPct } = aid.opportunity;
  const earnings = enabled
    ? toCents((monthsEarlier * annualSalary * (100 - taxPct)) / (12 * 100))
    : 0;
  return { netDelta, monthsEarlier, earnings, combinedDelta: toCents(netDelta - earnings) };
}
