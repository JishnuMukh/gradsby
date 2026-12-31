import {
  type Course,
  type DegreeAudit,
  nextTerm,
  type PlanConstraints,
  type PlanScenario,
  type Term,
  type TermAllocation,
  termRange,
} from '../schema';
import { analyzeRemaining } from './analyze';
import { buildGraph, compareCourses, incomingLinks, type RemainingGraph, type Unit } from './graph';
import { unplacedReason } from './reasons';
import {
  balanceFinalTerm,
  type PackContext,
  type Schedule,
  schedule,
  scoreSchedule,
  termLimit,
  toAllocations,
} from './schedule';
import { PICK_STRATEGIES } from './select';

const HORIZON_TERMS = 24;

export interface PackedPlan {
  terms: TermAllocation[];
  unplaced: PlanScenario['unplaced'];
}

function planningTerms(start: Term, constraints: PlanConstraints): Term[] {
  const summers = constraints.allowSummer && constraints.maxSummerCredits > 0;
  if (constraints.targetTerm) return termRange(start, constraints.targetTerm, summers);
  const terms: Term[] = [];
  let term = start.season === 'Summer' && !summers ? nextTerm(start, summers) : start;
  while (terms.length < HORIZON_TERMS) {
    terms.push(term);
    term = nextTerm(term, summers);
  }
  return terms;
}

/** First digit of the course number, so 4 for both `CS 491` and `MATH 4100`. */
function courseLevel({ code, title, placeholder }: Course): number | null {
  const digit = /\s[A-Z]?(\d)\d{2}/.exec(placeholder ? `${code} ${title}` : ` ${code}`)?.[1];
  return digit ? Number(digit) : null;
}

/**
 * Where each course falls between the start and the end of a degree when nothing else decides.
 * Lower-numbered courses come first, and choices of any level are spread between them. It only
 * breaks ties. It never stands in for a prerequisite.
 */
function usualOrder(units: readonly Unit[]): Map<Unit, number> {
  const leads = units
    .flatMap((unit) => (unit.courses[0] ? [{ unit, lead: unit.courses[0] }] : []))
    .map((entry) => ({ ...entry, level: courseLevel(entry.lead) }))
    .sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || compareCourses(a.lead, b.lead));
  const levelled = leads.filter((entry) => entry.level !== null);
  const open = leads.filter((entry) => entry.level === null);
  return new Map(
    [levelled, open].flatMap((group) =>
      group.map(({ unit }, index) => [unit, (index + 0.5) / group.length] as const),
    ),
  );
}

function prioritise(graph: RemainingGraph): Unit[] {
  const { info } = analyzeRemaining(graph);
  const order = usualOrder(graph.units);
  const rank = (unit: Unit) => {
    const lead = unit.courses[0];
    const details = lead ? info[lead.id] : undefined;
    return { lead, chain: details?.chainLength ?? 0, unlocks: details?.unlocksCount ?? 0 };
  };
  return graph.units
    .map((unit) => ({ unit, ...rank(unit) }))
    .sort(
      (a, b) =>
        b.chain - a.chain ||
        b.unlocks - a.unlocks ||
        a.unit.seasons.length - b.unit.seasons.length ||
        (order.get(a.unit) ?? 0) - (order.get(b.unit) ?? 0) ||
        (a.lead && b.lead ? compareCourses(a.lead, b.lead) : 0),
    )
    .map(({ unit }) => unit);
}

/**
 * Leaves out units no credit cap could ever place, along with everything behind them. Otherwise
 * one course with a loop would make every target look impossible and unbalance the rest.
 */
function schedulable(graph: RemainingGraph, terms: Term[], constraints: PlanConstraints): Unit[] {
  const blocked = new Set(
    graph.units.filter((unit) => {
      const fits = terms.some(
        (term) =>
          unit.seasons.includes(term.season) &&
          unit.credits <= termLimit(term, constraints.maxCreditsPerTerm, constraints),
      );
      return unit.cyclic || !fits;
    }),
  );
  for (let before = -1; before !== blocked.size; ) {
    before = blocked.size;
    for (const unit of graph.units) {
      if (incomingLinks(graph, unit).some((link) => blocked.has(link.unit))) blocked.add(unit);
    }
  }
  return prioritise(graph).filter((unit) => !blocked.has(unit));
}

function compareScores(a: number[], b: number[]): number {
  for (const [index, value] of a.entries()) {
    const difference = value - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

function bestSchedule(ctx: PackContext, terms: Term[], cap: number): Schedule {
  const [first, ...others] = PICK_STRATEGIES.map((strategy) => {
    const plan = balanceFinalTerm(ctx, schedule(ctx, terms, cap, strategy), cap);
    return { plan, score: scoreSchedule(ctx, plan) };
  });
  if (!first) return { slots: [], position: new Map() };
  return others.reduce(
    (best, next) => (compareScores(next.score, best.score) < 0 ? next : best),
    first,
  ).plan;
}

function lightestSchedule(ctx: PackContext, terms: Term[]): Schedule {
  const max = ctx.constraints.maxCreditsPerTerm;
  for (let cap = 1; cap < max; cap += 1) {
    const plan = bestSchedule(ctx, terms, cap);
    if (plan.position.size === ctx.queue.length) return plan;
  }
  return bestSchedule(ctx, terms, max);
}

export function packPlan(audit: DegreeAudit, constraints: PlanConstraints): PackedPlan {
  const graph = buildGraph(audit);
  const terms = planningTerms(audit.startTerm, constraints);
  const ctx: PackContext = { graph, constraints, queue: schedulable(graph, terms, constraints) };
  const plan = constraints.targetTerm
    ? lightestSchedule(ctx, terms)
    : bestSchedule(ctx, terms, constraints.maxCreditsPerTerm);

  const unplaced = prioritise(graph)
    .filter((unit) => !plan.position.has(unit))
    .flatMap((unit) =>
      unit.courses.map((course) => ({
        courseId: course.id,
        reason: unplacedReason(unit, course.code, { graph, constraints, terms, plan }),
      })),
    );
  return { terms: toAllocations(plan), unplaced };
}
