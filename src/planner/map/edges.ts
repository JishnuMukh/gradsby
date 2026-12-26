import { type Edge, MarkerType } from '@xyflow/react';
import type { GraphAnalysis, PlanIssue } from '../../core/dag';
import type { MapColumn, MapCourses } from './layout';

export function buildEdges(
  courses: MapCourses,
  analysis: GraphAnalysis,
  issues: PlanIssue[],
  related: Set<string> | null,
): Edge[] {
  const blocked = new Set(
    issues
      .filter((issue) => issue.relatedId !== null)
      .map((issue) => `${issue.relatedId}>${issue.courseId}`),
  );
  const chain = analysis.criticalPath;
  const critical = new Set(chain.slice(1).map((id, index) => `${chain[index]}>${id}`));
  return courses.edges.map((edge) => {
    const pair = `${edge.from}>${edge.to}`;
    const isBlocked = blocked.has(pair);
    const isCritical = critical.has(pair);
    const color = isBlocked ? 'var(--stop)' : isCritical ? 'var(--ink)' : 'var(--rule-strong)';
    const faded = related !== null && !(related.has(edge.from) && related.has(edge.to));
    return {
      id: `${pair}:${edge.kind}`,
      source: edge.from,
      target: edge.to,
      label: isBlocked ? 'Out of order' : undefined,
      labelStyle: { fill: 'var(--stop)', fontSize: 11, fontWeight: 600 },
      labelBgStyle: { fill: 'var(--paper)' },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      style: {
        stroke: color,
        strokeWidth: isBlocked || isCritical ? 2 : 1,
        strokeDasharray: isBlocked ? '6 4' : edge.kind === 'coreq' ? '2 3' : undefined,
        opacity: faded ? 0.12 : 1,
      },
    };
  });
}

/**
 * In the term view the columns already show that a finished course comes first and that a corequisite
 * shares its term. Those lines stay hidden until a course they belong to is selected.
 */
export function isSettled(edge: Edge, columns: MapColumn[], related: Set<string> | null): boolean {
  if (edge.label) return false;
  if (related?.has(edge.source) && related.has(edge.target)) return false;
  const from = columns.find((column) => column.courseIds.includes(edge.source));
  return from?.kind === 'before' || (from?.courseIds.includes(edge.target) ?? false);
}
