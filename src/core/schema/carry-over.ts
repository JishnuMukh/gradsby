import type { DegreeAudit } from './audit';

/**
 * Keeps what a student added by hand when a newer audit replaces a saved one. Degree Works does not
 * hold this information, so a fresh read would otherwise erase it.
 */
export function carryOverEdits(previous: DegreeAudit | null, next: DegreeAudit): DegreeAudit {
  if (!previous || previous.source === 'sample') return next;
  const known = new Set(next.courses.map((course) => course.id));
  const present = new Set(next.edges.map((edge) => `${edge.from}>${edge.to}`));
  const added = previous.edges.filter(
    (edge) =>
      edge.source === 'user' &&
      known.has(edge.from) &&
      known.has(edge.to) &&
      !present.has(`${edge.from}>${edge.to}`),
  );
  const offered = new Map(previous.courses.map((course) => [course.id, course.offered]));
  return {
    ...next,
    edges: [...next.edges, ...added],
    courses: next.courses.map((course) => ({
      ...course,
      // An audit without term data lists all three, so a shorter list is the better information.
      offered:
        course.offered.length === 3 ? (offered.get(course.id) ?? course.offered) : course.offered,
    })),
  };
}
