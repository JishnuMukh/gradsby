import { Graph, layout as runDagre } from '@dagrejs/dagre';
import type { GraphAnalysis } from '../../core/dag';
import {
  type Course,
  compareTerms,
  type DegreeAudit,
  nextTerm,
  type PlanScenario,
  type PrereqEdge,
  type Term,
  termKey,
  termRange,
} from '../../core/schema';

export const NODE_WIDTH = 158;
export const NODE_HEIGHT = 68;
export const HEADER_HEIGHT = 74;
const NODE_GAP = 10;
const COLUMN_PADDING = 6;
const COLUMN_GAP = 20;
const EMPTY_SUMMER_WIDTH = 34;
const SPARE_WIDTH = 92;
const FULL_WIDTH = NODE_WIDTH + COLUMN_PADDING * 2;

export type ColumnKind = 'before' | 'term' | 'unplaced';

export interface MapColumn {
  key: string;
  kind: ColumnKind;
  term: Term | null;
  courseIds: string[];
  x: number;
  width: number;
  height: number;
}

export interface MapPosition {
  x: number;
  y: number;
}

export interface MapLayout {
  columns: MapColumn[];
  positions: Map<string, MapPosition>;
  width: number;
  height: number;
}

export interface MapCourses {
  /** Finished or in-progress courses that a remaining course depends on. */
  satisfied: Course[];
  remaining: Course[];
  edges: PrereqEdge[];
}

export function mapCourses(audit: DegreeAudit): MapCourses {
  const byId = new Map(audit.courses.map((course) => [course.id, course]));
  const edges = audit.edges.filter(
    (edge) => byId.get(edge.to)?.status === 'remaining' && byId.has(edge.from),
  );
  const sources = new Set(edges.map((edge) => edge.from));
  return {
    satisfied: audit.courses.filter(
      (course) => course.status !== 'remaining' && sources.has(course.id),
    ),
    remaining: audit.courses.filter((course) => course.status === 'remaining'),
    edges,
  };
}

function plannedTerms(audit: DegreeAudit, scenario: PlanScenario): Term[] {
  const used = scenario.terms.filter((entry) => entry.courseIds.length > 0);
  const last = used.reduce(
    (latest, entry) => (compareTerms(entry.term, latest) > 0 ? entry.term : latest),
    audit.startTerm,
  );
  // One spare Fall or Spring column gives a place to drag work later than the current finish.
  return termRange(audit.startTerm, nextTerm(last, false), true);
}

/** Orders each column by the average row of its prerequisites, which keeps edges from crossing. */
function orderByPrerequisites(columns: string[][], edges: PrereqEdge[]): string[][] {
  const row = new Map<string, number>();
  return columns.map((ids) => {
    const weight = (id: string): number => {
      const rows = edges
        .filter((edge) => edge.to === id)
        .map((edge) => row.get(edge.from))
        .filter((value) => value !== undefined);
      return rows.length > 0 ? rows.reduce((sum, value) => sum + value, 0) / rows.length : 99;
    };
    const sorted = [...ids].sort((a, b) => weight(a) - weight(b) || a.localeCompare(b));
    sorted.forEach((id, index) => {
      row.set(id, index);
    });
    return sorted;
  });
}

export function layoutByTerm(
  audit: DegreeAudit,
  scenario: PlanScenario,
  courses: MapCourses,
): MapLayout {
  const allocated = new Map(
    scenario.terms.map((entry) => [termKey(entry.term), entry.courseIds] as const),
  );
  const drafts: Pick<MapColumn, 'key' | 'kind' | 'term' | 'courseIds'>[] = [];
  if (courses.satisfied.length > 0) {
    const courseIds = courses.satisfied.map((course) => course.id);
    drafts.push({ key: 'before', kind: 'before', term: null, courseIds });
  }
  for (const term of plannedTerms(audit, scenario)) {
    const key = termKey(term);
    drafts.push({ key, kind: 'term', term, courseIds: allocated.get(key) ?? [] });
  }
  if (scenario.unplaced.length > 0) {
    const courseIds = scenario.unplaced.map((entry) => entry.courseId);
    drafts.push({ key: 'unplaced', kind: 'unplaced', term: null, courseIds });
  }

  const ordered = orderByPrerequisites(
    drafts.map((draft) => draft.courseIds),
    courses.edges,
  );
  const tallest = Math.max(5, ...ordered.map((ids) => ids.length));
  const height = HEADER_HEIGHT + tallest * (NODE_HEIGHT + NODE_GAP) + COLUMN_PADDING;

  const positions = new Map<string, MapPosition>();
  let x = 0;
  const columns = drafts.map((draft, index): MapColumn => {
    const courseIds = ordered[index] ?? [];
    const empty = draft.kind === 'term' && courseIds.length === 0;
    const emptyWidth = draft.term?.season === 'Summer' ? EMPTY_SUMMER_WIDTH : SPARE_WIDTH;
    const width = empty ? emptyWidth : FULL_WIDTH;
    courseIds.forEach((id, position) => {
      positions.set(id, {
        x: x + COLUMN_PADDING,
        y: HEADER_HEIGHT + position * (NODE_HEIGHT + NODE_GAP),
      });
    });
    const column = { ...draft, courseIds, x, width, height };
    x += width + COLUMN_GAP;
    return column;
  });
  return { columns, positions, width: x - COLUMN_GAP, height };
}

export function layoutByPrerequisite(courses: MapCourses, analysis: GraphAnalysis): MapLayout {
  const all = [...courses.satisfied, ...courses.remaining];
  const linked = new Set(courses.edges.flatMap((edge) => [edge.from, edge.to]));
  const positions = new Map<string, MapPosition>();

  const graph = new Graph();
  graph.setGraph({ rankdir: 'LR', nodesep: 14, ranksep: 72 });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const course of all) {
    if (linked.has(course.id)) {
      graph.setNode(course.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
    }
  }
  const onCriticalPath = new Set(analysis.criticalPath);
  for (const edge of courses.edges) {
    const critical = onCriticalPath.has(edge.from) && onCriticalPath.has(edge.to);
    graph.setEdge(edge.from, edge.to, { weight: critical ? 6 : 1 });
  }
  runDagre(graph);

  let bottom = 0;
  for (const id of graph.nodes()) {
    const node = graph.node(id);
    if (node?.x === undefined || node.y === undefined) continue;
    positions.set(id, { x: node.x - NODE_WIDTH / 2, y: node.y - NODE_HEIGHT / 2 });
    bottom = Math.max(bottom, node.y + NODE_HEIGHT / 2);
  }

  const loose = all.filter((course) => !linked.has(course.id));
  loose.forEach((course, index) => {
    positions.set(course.id, {
      x: (index % 5) * (NODE_WIDTH + 20),
      y: bottom + 44 + Math.floor(index / 5) * (NODE_HEIGHT + NODE_GAP),
    });
  });
  const corners = [...positions.values()];
  return {
    columns: [],
    positions,
    width: Math.max(0, ...corners.map((corner) => corner.x + NODE_WIDTH)),
    height: Math.max(0, ...corners.map((corner) => corner.y + NODE_HEIGHT)),
  };
}

/** Column under a horizontal position. Gaps belong to whichever column is nearer. */
export function columnAt(columns: MapColumn[], x: number): MapColumn | null {
  const droppable = columns.filter((column) => column.kind !== 'before');
  const distance = (column: MapColumn) => Math.max(column.x - x, 0, x - (column.x + column.width));
  return droppable.reduce<MapColumn | null>(
    (best, column) => (best === null || distance(column) < distance(best) ? column : best),
    null,
  );
}
