import {
  compareTerms,
  type DegreeAudit,
  type PlanScenario,
  type Term,
  type TermAllocation,
  termLabel,
} from '../schema';
import { analyzeRemaining } from './analyze';
import { buildGraph, linked, type RemainingGraph } from './graph';
import { creditText, cycleMessage, joinWords } from './reasons';
import { toUnits } from './select';
import type { PlanIssue } from './types';

type Placements = Map<string, Term>;

function cycleIssues(graph: RemainingGraph): PlanIssue[] {
  return analyzeRemaining(graph).cycles.map((ids) => ({
    kind: 'cycle',
    courseId: ids[0] ?? null,
    relatedId: ids[1] ?? null,
    term: null,
    message: cycleMessage(ids.map((id) => graph.courses.get(id)?.code ?? id)),
  }));
}

function orderIssues(graph: RemainingGraph, placed: Placements): PlanIssue[] {
  const issues: PlanIssue[] = [];
  for (const [courseId, term] of placed) {
    const code = graph.courses.get(courseId)?.code ?? courseId;
    const check = (relatedId: string, kind: 'prerequisite-order' | 'corequisite-order') => {
      if (relatedId === courseId) return;
      const neededTerm = placed.get(relatedId);
      const needed = graph.courses.get(relatedId)?.code ?? relatedId;
      const issue = { kind, courseId, relatedId, term };
      const strict = kind === 'prerequisite-order';
      if (!neededTerm) {
        issues.push({ ...issue, message: `${code} needs ${needed}, which is not in the plan.` });
      } else if (compareTerms(neededTerm, term) >= (strict ? 0 : 1)) {
        const when = strict ? 'an earlier term' : 'the same term or earlier';
        issues.push({ ...issue, message: `${code} needs ${needed} in ${when}.` });
      }
    };
    for (const id of linked(graph.prereqs, courseId)) check(id, 'prerequisite-order');
    for (const id of linked(graph.coreqs, courseId)) check(id, 'corequisite-order');
  }
  return issues;
}

function seasonIssues(graph: RemainingGraph, placed: Placements): PlanIssue[] {
  return [...placed].flatMap(([courseId, term]) => {
    const course = graph.courses.get(courseId);
    if (!course || course.offered.includes(term.season)) return [];
    const message = `${course.code} runs in ${joinWords(course.offered)}, not ${termLabel(term)}.`;
    return [{ kind: 'not-offered', courseId, relatedId: null, term, message }];
  });
}

function creditIssue(
  { term, courseIds }: TermAllocation,
  graph: RemainingGraph,
  { constraints }: PlanScenario,
): PlanIssue[] {
  const credits = courseIds.reduce((sum, id) => sum + (graph.courses.get(id)?.credits ?? 0), 0);
  const summer = term.season === 'Summer';
  const summerOff = summer && !constraints.allowSummer;
  const limit = summer ? constraints.maxSummerCredits : constraints.maxCreditsPerTerm;
  if (toUnits(credits) <= (summerOff ? 0 : toUnits(limit))) return [];
  const problem = summerOff ? 'but summer terms are off' : `over the limit of ${limit}`;
  return [
    {
      kind: 'over-credit-limit',
      courseId: null,
      relatedId: null,
      term,
      message: `${termLabel(term)} has ${creditText(credits)}, ${problem}.`,
    },
  ];
}

export function validatePlan(audit: DegreeAudit, scenario: PlanScenario): PlanIssue[] {
  const graph = buildGraph(audit);
  const placed: Placements = new Map();
  for (const { term, courseIds } of scenario.terms) {
    for (const id of courseIds) if (graph.courses.has(id) && !placed.has(id)) placed.set(id, term);
  }
  const reasons = new Map(scenario.unplaced.map((entry) => [entry.courseId, entry.reason]));
  const unplaced = [...graph.courses.values()]
    .filter((course) => !placed.has(course.id))
    .map(
      (course): PlanIssue => ({
        kind: 'unplaced',
        courseId: course.id,
        relatedId: null,
        term: null,
        message: reasons.get(course.id) ?? `${course.code} is not in any term.`,
      }),
    );

  return [
    ...cycleIssues(graph),
    ...orderIssues(graph, placed),
    ...seasonIssues(graph, placed),
    ...scenario.terms.flatMap((allocation) => creditIssue(allocation, graph, scenario)),
    ...unplaced,
  ];
}
