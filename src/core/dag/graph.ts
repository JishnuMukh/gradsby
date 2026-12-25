import { type Course, type DegreeAudit, remainingCourses, type Season } from '../schema';

/**
 * Courses that have to share a term: one course, or several joined by a corequisite loop.
 * A cyclic unit holds a prerequisite loop instead and can never be scheduled.
 */
export interface Unit {
  courses: Course[];
  cyclic: boolean;
  credits: number;
  /** Seasons in which every member runs. */
  seasons: Season[];
}

export interface RemainingGraph {
  courses: Map<string, Course>;
  prereqs: Map<string, string[]>;
  coreqs: Map<string, string[]>;
  /** Courses that name this one as a prerequisite or corequisite. */
  dependents: Map<string, string[]>;
  units: Unit[];
  unitOf: Map<string, Unit>;
}

export function compareCourses(a: Course, b: Course): number {
  return (
    a.code.localeCompare(b.code, 'en', { numeric: true }) ||
    a.id.localeCompare(b.id, 'en', { numeric: true })
  );
}

export function linked(map: Map<string, string[]>, id: string): string[] {
  return map.get(id) ?? [];
}

function link(map: Map<string, string[]>, key: string, value: string): void {
  const list = map.get(key);
  if (!list) map.set(key, [value]);
  else if (!list.includes(value)) list.push(value);
}

/** Tarjan's algorithm. Every course lands in exactly one component. */
function stronglyConnected(ids: string[], next: Map<string, string[]>): string[][] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const components: string[][] = [];

  const visit = (id: string): number => {
    const own = index.size;
    index.set(id, own);
    stack.push(id);
    onStack.add(id);
    let lowest = own;
    for (const to of linked(next, id)) {
      const seen = index.get(to);
      if (seen === undefined) lowest = Math.min(lowest, visit(to));
      else if (onStack.has(to)) lowest = Math.min(lowest, low.get(to) ?? seen, seen);
    }
    low.set(id, lowest);
    if (lowest === own) {
      const component = stack.splice(stack.indexOf(id));
      for (const member of component) onStack.delete(member);
      components.push(component);
    }
    return lowest;
  };

  for (const id of ids) if (!index.has(id)) visit(id);
  return components;
}

export function buildGraph(audit: DegreeAudit): RemainingGraph {
  const courses = new Map(remainingCourses(audit).map((course) => [course.id, course]));
  const prereqs = new Map<string, string[]>();
  const coreqs = new Map<string, string[]>();
  const dependents = new Map<string, string[]>();

  for (const { from, to, kind } of audit.edges) {
    if (!courses.has(from) || !courses.has(to)) continue;
    if (kind === 'coreq' && from === to) continue;
    link(kind === 'prereq' ? prereqs : coreqs, to, from);
    link(dependents, from, to);
  }

  const unitOf = new Map<string, Unit>();
  const units = stronglyConnected([...courses.keys()], dependents).map((ids) => {
    const members = [...courses.values()]
      .filter((course) => ids.includes(course.id))
      .sort(compareCourses);
    const unit: Unit = {
      courses: members,
      // Corequisites alone may loop. One prerequisite inside the loop makes it impossible.
      cyclic: ids.some((id) => linked(prereqs, id).some((from) => ids.includes(from))),
      credits: members.reduce((sum, course) => sum + course.credits, 0),
      seasons: (members[0]?.offered ?? []).filter((season) =>
        members.every((course) => course.offered.includes(season)),
      ),
    };
    for (const id of ids) unitOf.set(id, unit);
    return unit;
  });

  return { courses, prereqs, coreqs, dependents, units, unitOf };
}

export interface UnitLink {
  unit: Unit;
  /** Terms the link forces between the two units. */
  gap: 0 | 1;
}

/** Links from other units into this one. */
export function incomingLinks(graph: RemainingGraph, unit: Unit): UnitLink[] {
  const links: UnitLink[] = [];
  const collect = (map: Map<string, string[]>, gap: 0 | 1) => {
    for (const course of unit.courses) {
      for (const from of linked(map, course.id)) {
        const source = graph.unitOf.get(from);
        if (source && source !== unit) links.push({ unit: source, gap });
      }
    }
  };
  collect(graph.prereqs, 1);
  collect(graph.coreqs, 0);
  return links;
}
