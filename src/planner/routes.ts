import { compareTerms, type Term, termIndex } from '../core/schema';
import type { ScenarioView } from './derive';

interface Stop {
  key: string;
  /** Position along the shared time scale, from 0 at the start to 1 at the latest finish. */
  at: number;
  credits: number;
  summer: boolean;
}

export interface PlanRoute {
  end: number;
  stops: Stop[];
}

function sailing(view: ScenarioView) {
  return view.cost.terms.filter((entry) => entry.credits + entry.communityCollegeCredits > 0);
}

/** Puts every plan on one time scale, so a longer line always means a later graduation. */
export function planRoutes(scenarios: ScenarioView[], start: Term): PlanRoute[] {
  const first = termIndex(start) - 1;
  const latest = scenarios
    .flatMap((view) => (view.cost.lastTerm ? [termIndex(view.cost.lastTerm)] : []))
    .reduce((most, index) => Math.max(most, index), first + 1);
  const place = (term: Term) => (termIndex(term) - first) / (latest - first);
  return scenarios.map((view) => ({
    end: view.cost.lastTerm ? place(view.cost.lastTerm) : 0,
    stops: sailing(view).map((entry) => ({
      key: `${entry.term.year}${entry.term.season}`,
      at: place(entry.term),
      credits: entry.credits + entry.communityCollegeCredits,
      summer: entry.term.season === 'Summer',
    })),
  }));
}

/** Earliest finish first, then cheapest. A plan with no finish date has nowhere to land. */
export function byFinish(scenarios: ScenarioView[]): ScenarioView[] {
  return scenarios
    .filter((view) => view.cost.lastTerm !== null && view.cost.complete)
    .sort((a, b) => {
      const [left, right] = [a.cost.lastTerm, b.cost.lastTerm];
      const order = left && right ? compareTerms(left, right) : 0;
      return order || a.cost.net - b.cost.net;
    });
}
