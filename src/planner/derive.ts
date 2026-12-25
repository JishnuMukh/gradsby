import {
  analyzeGraph,
  buildCustomScenario,
  buildPresetScenarios,
  finalTerm,
  type GraphAnalysis,
  type PlanIssue,
  validatePlan,
} from '../core/dag';
import {
  type CostComparison,
  compareToBaseline,
  computeScenarioCost,
  type ScenarioCost,
} from '../core/finance';
import type { DegreeAudit, PlanScenario, Term } from '../core/schema';
import type { PlannerState } from './state';

export interface ScenarioView {
  scenario: PlanScenario;
  cost: ScenarioCost;
  comparison: CostComparison | null;
  issues: PlanIssue[];
}

export interface PlannerView {
  analysis: GraphAnalysis;
  scenarios: ScenarioView[];
  active: ScenarioView;
}

export function derivePlanner(state: PlannerState): PlannerView {
  const { audit, tuition, aid, custom, activeId } = state;
  const plans = [...buildPresetScenarios(audit), ...(custom ? [custom] : [])];
  const costs = plans.map((plan) => computeScenarioCost(audit, plan, tuition, aid));
  const baseline = costs[0];
  if (!baseline) throw new Error('The solver returned no preset plans.');

  const scenarios = plans.flatMap((scenario, index) => {
    const cost = costs[index];
    if (!cost) return [];
    return [
      {
        scenario,
        cost,
        comparison: compareToBaseline(cost, baseline, aid),
        issues: validatePlan(audit, scenario),
      },
    ];
  });
  const active = scenarios.find((view) => view.scenario.id === activeId) ?? scenarios[0];
  if (!active) throw new Error('No plan is available.');
  return { analysis: analyzeGraph(audit), scenarios, active };
}

/** The first finish date the solver can reach under a plan's limits, for a date that fails. */
export function earliestFinish(audit: DegreeAudit, scenario: PlanScenario): Term | null {
  const open = buildCustomScenario(audit, { ...scenario.constraints, targetTerm: null });
  return open.unplaced.length === 0 ? finalTerm(open) : null;
}
