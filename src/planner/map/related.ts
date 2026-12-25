import type { PrereqEdge } from '../../core/schema';

function walk(start: string, neighbors: (id: string) => string[]): Set<string> {
  const seen = new Set([start]);
  const queue = [start];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const next of neighbors(id)) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

/** The course itself, everything it depends on, and everything that depends on it. */
export function relatedCourses(courseId: string, edges: PrereqEdge[]): Set<string> {
  const upstream = walk(courseId, (id) => edges.filter((e) => e.to === id).map((e) => e.from));
  const downstream = walk(courseId, (id) => edges.filter((e) => e.from === id).map((e) => e.to));
  return new Set([...upstream, ...downstream]);
}
