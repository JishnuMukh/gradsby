import type { Course, DegreeAudit } from '../schema';
import {
  buildGraph,
  compareCourses,
  incomingLinks,
  linked,
  type RemainingGraph,
  type Unit,
  type UnitLink,
} from './graph';
import type { CourseGraphInfo, GraphAnalysis } from './types';

const MIN_BOTTLENECK_UNLOCKS = 2;

function compareUnits(a: Unit, b: Unit): number {
  const [first, second] = [a.courses[0], b.courses[0]];
  return first && second ? compareCourses(first, second) : 0;
}

/** Kahn's algorithm over units. Grouping loops into units first guarantees it terminates. */
function sortUnits(units: Unit[], incoming: Map<Unit, UnitLink[]>): Unit[] {
  const waiting = [...units].sort(compareUnits);
  const done = new Set<Unit>();
  const order: Unit[] = [];
  while (waiting.length > 0) {
    const ready = waiting.findIndex((unit) =>
      (incoming.get(unit) ?? []).every((from) => done.has(from.unit)),
    );
    const [unit] = waiting.splice(Math.max(ready, 0), 1);
    if (!unit) break;
    done.add(unit);
    order.push(unit);
  }
  return order;
}

interface UnitMetrics {
  depth: Map<Unit, number>;
  chain: Map<Unit, number>;
  descendants: Map<Unit, Set<Unit>>;
  longest: number;
}

function measure(order: Unit[], incoming: Map<Unit, UnitLink[]>): UnitMetrics {
  const depth = new Map<Unit, number>();
  const chain = new Map<Unit, number>(order.map((unit) => [unit, 1]));
  const descendants = new Map<Unit, Set<Unit>>(order.map((unit) => [unit, new Set()]));

  for (const unit of order) {
    const starts = (incoming.get(unit) ?? []).map((from) => (depth.get(from.unit) ?? 0) + from.gap);
    depth.set(unit, Math.max(0, ...starts));
  }
  for (const unit of [...order].reverse()) {
    for (const from of incoming.get(unit) ?? []) {
      const length = (chain.get(unit) ?? 1) + from.gap;
      chain.set(from.unit, Math.max(chain.get(from.unit) ?? 1, length));
      const reach = descendants.get(from.unit);
      reach?.add(unit);
      for (const later of descendants.get(unit) ?? []) reach?.add(later);
    }
  }
  return { depth, chain, descendants, longest: Math.max(0, ...chain.values()) };
}

function findCriticalPath(graph: RemainingGraph, info: Map<string, CourseGraphInfo>): string[] {
  const rank = (a: Course, b: Course) =>
    (info.get(b.id)?.unlocksCount ?? 0) - (info.get(a.id)?.unlocksCount ?? 0) ||
    compareCourses(a, b);
  const visited = new Set<string>();

  const walk = (id: string): string[] | null => {
    visited.add(id);
    const current = info.get(id);
    if (!current) return null;
    if (current.chainLength === 1) return [id];
    const nextCourses = linked(graph.dependents, id)
      .flatMap((to) => graph.courses.get(to) ?? [])
      .sort((a, b) => (info.get(b.id)?.depth ?? 0) - (info.get(a.id)?.depth ?? 0) || rank(a, b));
    for (const { id: to } of nextCourses) {
      const next = info.get(to);
      if (!next || visited.has(to) || next.slackTerms !== 0) continue;
      const sameUnit = graph.unitOf.get(to) === graph.unitOf.get(id);
      const gap = !sameUnit && linked(graph.prereqs, to).includes(id) ? 1 : 0;
      if (next.depth !== current.depth + gap) continue;
      const rest = walk(to);
      if (rest) return [id, ...rest];
    }
    return null;
  };

  const starts = [...graph.courses.values()]
    .filter(({ id }) => info.get(id)?.depth === 0 && info.get(id)?.slackTerms === 0)
    .sort(rank);
  for (const { id } of starts) {
    const path = visited.has(id) ? null : walk(id);
    if (path) return path;
  }
  return [];
}

export function analyzeRemaining(graph: RemainingGraph): GraphAnalysis {
  const incoming = new Map(graph.units.map((unit) => [unit, incomingLinks(graph, unit)]));
  const order = sortUnits(graph.units, incoming);
  const { depth, chain, descendants, longest } = measure(order, incoming);
  const info = new Map<string, CourseGraphInfo>();

  for (const unit of order) {
    const unitDepth = depth.get(unit) ?? 0;
    const chainLength = chain.get(unit) ?? 1;
    const slackTerms = longest - unitDepth - chainLength;
    const unlocksCount = [...(descendants.get(unit) ?? [])].reduce(
      (sum, later) => sum + later.courses.length,
      0,
    );
    for (const { id } of unit.courses) {
      info.set(id, {
        unlocksCount,
        directUnlocks: linked(graph.dependents, id).filter((to) => graph.unitOf.get(to) !== unit),
        prerequisites: [...linked(graph.prereqs, id)],
        corequisites: [...linked(graph.coreqs, id)],
        depth: unitDepth,
        chainLength,
        slackTerms,
        // Zero slack means a one-term slip lengthens the whole chain. Requiring two or more
        // unlocks leaves out the last links, where a slip delays little besides the course itself.
        bottleneck: slackTerms === 0 && unlocksCount >= MIN_BOTTLENECK_UNLOCKS,
      });
    }
  }

  const ids = (unit: Unit) => unit.courses.map((course) => course.id);
  const cyclic = order.filter((unit) => unit.cyclic);
  return {
    order: [...order.filter((unit) => !unit.cyclic), ...cyclic].flatMap(ids),
    cycles: cyclic.map(ids),
    info: Object.fromEntries(info),
    criticalPath: findCriticalPath(graph, info),
  };
}

export function analyzeGraph(audit: DegreeAudit): GraphAnalysis {
  return analyzeRemaining(buildGraph(audit));
}
