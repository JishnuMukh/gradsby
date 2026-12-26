import type { PrereqEdge } from '../schema';
import { parseCourseSpec } from './codes';

type Kind = PrereqEdge['kind'];

export interface PrereqClause {
  kind: Kind;
  codes: string[];
  /** An either-or list cannot be stored as edges without inventing a requirement. */
  ambiguous: boolean;
}

const CLAUSE = /\b(pre|co)-?req(?:uisite)?s?\s*:\s*(.+?)(?=\s*(?:\b(?:pre|co)-?req|[.;|]|$))/gi;

/** "C or better in CS 201" names one course. The "or" belongs to the grade. */
const GRADE_RULE =
  /\b(?:(?:a\s+)?(?:minimum\s+)?grade\s+of\s+)?[A-D][+-]?\s+or\s+(?:better|higher|above)(?:\s+(?:in|for)\b)?|\bminimum\s+grade\s+of\s+[A-D][+-]?(?:\s+(?:in|for)\b)?|\bwith\s+(?=[,;)]|$)/gi;

/** Only explicit `Prerequisite:` or `Corequisite:` statements count. */
export function readPrereqClauses(text: string): PrereqClause[] {
  return [...text.matchAll(CLAUSE)].map((match) => {
    const spec = parseCourseSpec((match[2] ?? '').replace(GRADE_RULE, ' ').trim());
    return {
      kind: match[1]?.toLowerCase() === 'co' ? 'coreq' : 'prereq',
      codes: spec.options.filter((option) => option.specific).map((option) => option.code),
      ambiguous: spec.joiner === 'or' && spec.options.length > 1,
    };
  });
}

/** Keeps edges whose two ends exist, once each, and drops a course requiring itself. */
export function resolveEdges(
  edges: readonly PrereqEdge[],
  hasCourse: (id: string) => boolean,
): { edges: PrereqEdge[]; dropped: PrereqEdge[] } {
  const kept = new Map<string, PrereqEdge>();
  const dropped: PrereqEdge[] = [];
  for (const edge of edges) {
    if (edge.from === edge.to || !hasCourse(edge.from) || !hasCourse(edge.to)) dropped.push(edge);
    else kept.set(`${edge.from}>${edge.to}`, edge);
  }
  return { edges: [...kept.values()], dropped };
}
