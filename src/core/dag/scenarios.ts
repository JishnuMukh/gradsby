import {
  compareTerms,
  type DegreeAudit,
  nextTerm,
  type PlanConstraints,
  type PlanScenario,
  type ScenarioPreset,
  type Term,
  termIndex,
} from '../schema';
import { analyzeGraph } from './analyze';
import { packPlan } from './pack';
import { validatePlan } from './validate';

export interface PresetOptions {
  standardMaxCredits?: number;
  overloadMaxCredits?: number;
  /** Fall and Spring cap in the early-summer preset. */
  summerPlanMaxCredits?: number;
  maxSummerCredits?: number;
  extendedMaxCredits?: number;
}

function buildScenario(
  audit: DegreeAudit,
  id: ScenarioPreset,
  constraints: PlanConstraints,
  communityCollegeIds: string[] = [],
): PlanScenario {
  return { id, constraints, ...packPlan(audit, constraints), communityCollegeIds };
}

export function buildPresetScenarios(
  audit: DegreeAudit,
  options: PresetOptions = {},
): PlanScenario[] {
  const maxSummerCredits = options.maxSummerCredits ?? 9;
  const preset = (id: ScenarioPreset, maxCreditsPerTerm: number, allowSummer = false) =>
    buildScenario(audit, id, {
      targetTerm: null,
      maxCreditsPerTerm,
      allowSummer,
      maxSummerCredits,
    });
  return [
    preset('standard', options.standardMaxCredits ?? 15),
    preset('early-overload', options.overloadMaxCredits ?? 18),
    preset('early-summer', options.summerPlanMaxCredits ?? 15, true),
    preset('extended', options.extendedMaxCredits ?? 9),
  ];
}

/** Community college picks survive only while the new plan still puts them in a Summer term. */
export function buildCustomScenario(
  audit: DegreeAudit,
  constraints: PlanConstraints,
  communityCollegeIds: string[] = [],
): PlanScenario {
  const scenario = buildScenario(audit, 'custom', constraints);
  const inSummer = new Set(
    scenario.terms.filter(({ term }) => term.season === 'Summer').flatMap((t) => t.courseIds),
  );
  return { ...scenario, communityCollegeIds: communityCollegeIds.filter((id) => inSummer.has(id)) };
}

export function moveCourse(
  scenario: PlanScenario,
  courseId: string,
  term: Term | null,
): PlanScenario {
  const target = term ? termIndex(term) : null;
  const terms = scenario.terms.map((allocation) => ({
    term: allocation.term,
    courseIds:
      termIndex(allocation.term) === target
        ? [...allocation.courseIds]
        : allocation.courseIds.filter((id) => id !== courseId),
  }));

  if (term) {
    const existing = terms.find((allocation) => termIndex(allocation.term) === target);
    if (!existing) terms.push({ term, courseIds: [courseId] });
    else if (!existing.courseIds.includes(courseId)) existing.courseIds.push(courseId);
    terms.sort((a, b) => compareTerms(a.term, b.term));
  }
  while (terms.at(-1)?.courseIds.length === 0) terms.pop();

  const unplaced = scenario.unplaced.filter((entry) => !term || entry.courseId !== courseId);
  if (!term && !unplaced.some((entry) => entry.courseId === courseId)) {
    unplaced.push({ courseId, reason: 'Taken out of the plan by hand.' });
  }

  return {
    ...scenario,
    id: 'custom',
    terms,
    unplaced,
    communityCollegeIds: scenario.communityCollegeIds.filter(
      (id) => id !== courseId || term?.season === 'Summer',
    ),
  };
}

/** Terms past the plan's end to search before a course is left unplaced. */
const SPARE_TERMS = 6;

/** The plan with one course in the first term, from `from` on, where nothing is wrong with it. */
function placeCourse(
  audit: DegreeAudit,
  plan: PlanScenario,
  courseId: string,
  from: Term,
): PlanScenario | null {
  const summers = plan.constraints.allowSummer;
  let term = from.season === 'Summer' && !summers ? nextTerm(from, summers) : from;
  const last = finalTerm(plan) ?? term;
  for (let spare = SPARE_TERMS; spare > 0; term = nextTerm(term, summers)) {
    if (compareTerms(term, last) > 0) spare -= 1;
    const trial = moveCourse(plan, courseId, term);
    const fits = validatePlan(audit, trial).every(
      (issue) =>
        issue.kind === 'unplaced' ||
        (issue.courseId !== courseId &&
          !(
            issue.kind === 'over-credit-limit' &&
            issue.term &&
            compareTerms(issue.term, term) === 0
          )),
    );
    if (fits) return { ...trial, id: plan.id };
  }
  return null;
}

/**
 * Fits a hand-made plan to an audit that has changed since. Courses keep their terms. New ones, and
 * any left in a term that has passed, go in the first term that breaks no rule. A course that needs
 * one of those moves later too when it has to.
 */
export function refitPlan(audit: DegreeAudit, scenario: PlanScenario): PlanScenario {
  const { order } = analyzeGraph(audit);
  const remaining = new Set(order);
  const terms = scenario.terms
    .filter((entry) => compareTerms(entry.term, audit.startTerm) >= 0)
    .map((entry) => ({ ...entry, courseIds: entry.courseIds.filter((id) => remaining.has(id)) }));
  while (terms.at(-1)?.courseIds.length === 0) terms.pop();
  const unplaced = scenario.unplaced.filter((entry) => remaining.has(entry.courseId));
  const termOf = new Map(terms.flatMap((entry) => entry.courseIds.map((id) => [id, entry.term])));
  const leftOut = new Set(unplaced.map((entry) => entry.courseId));
  const moved = new Set<string>();
  let plan: PlanScenario = {
    ...scenario,
    terms,
    unplaced,
    communityCollegeIds: scenario.communityCollegeIds.filter((id) => remaining.has(id)),
  };

  for (const id of order) {
    if (leftOut.has(id)) continue;
    const term = termOf.get(id);
    if (term) {
      const followsMoved = audit.edges.some((edge) => edge.to === id && moved.has(edge.from));
      const outOfOrder = (candidate: PlanScenario) =>
        validatePlan(audit, candidate).some(
          (issue) => issue.courseId === id && issue.kind.endsWith('-order'),
        );
      if (!followsMoved || !outOfOrder(plan)) continue;
    }
    moved.add(id);
    const base = term ? moveCourse(plan, id, null) : plan;
    const placed = placeCourse(audit, { ...base, id: scenario.id }, id, term ?? audit.startTerm);
    if (placed) plan = placed;
    // A course that already had a term keeps it, so the problem shows where the student put it.
    else if (!term) {
      const reason = `${codeOf(audit, id)} was added and fits no term yet.`;
      plan = { ...plan, unplaced: [...plan.unplaced, { courseId: id, reason }] };
    }
  }
  return plan;
}

function codeOf(audit: DegreeAudit, id: string): string {
  return audit.courses.find((course) => course.id === id)?.code ?? id;
}

export function finalTerm(scenario: PlanScenario): Term | null {
  return scenario.terms
    .filter((allocation) => allocation.courseIds.length > 0)
    .reduce<Term | null>(
      (last, { term }) => (last && compareTerms(last, term) >= 0 ? last : term),
      null,
    );
}
