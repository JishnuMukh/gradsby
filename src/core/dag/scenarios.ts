import {
  compareTerms,
  type DegreeAudit,
  type PlanConstraints,
  type PlanScenario,
  type ScenarioPreset,
  type Term,
  termIndex,
} from '../schema';
import { packPlan } from './pack';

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

export function finalTerm(scenario: PlanScenario): Term | null {
  return scenario.terms
    .filter((allocation) => allocation.courseIds.length > 0)
    .reduce<Term | null>(
      (last, { term }) => (last && compareTerms(last, term) >= 0 ? last : term),
      null,
    );
}
