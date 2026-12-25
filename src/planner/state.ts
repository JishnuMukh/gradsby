import { buildCustomScenario, buildPresetScenarios, moveCourse } from '../core/dag';
import { defaultAid, sampleAudit, sampleTuition } from '../core/sample';
import {
  type AidProfile,
  type Course,
  compareTerms,
  type DegreeAudit,
  type PlanConstraints,
  type PlanScenario,
  type PrereqEdge,
  remainingCourses,
  type ScenarioPreset,
  type Term,
  type TuitionProfile,
  termKey,
  type Workspace,
  withElectives,
} from '../core/schema';

interface PlanSnapshot {
  custom: PlanScenario | null;
  activeId: ScenarioPreset;
}

export interface PlannerState extends PlanSnapshot {
  audit: DegreeAudit;
  tuition: TuitionProfile;
  aid: AidProfile;
  selectedId: string | null;
  history: PlanSnapshot[];
}

export type PlannerAction =
  | { type: 'load'; state: PlannerState }
  | { type: 'activate'; id: ScenarioPreset }
  | { type: 'select'; courseId: string | null }
  | { type: 'move'; courseId: string; term: Term | null }
  | { type: 'constrain'; constraints: PlanConstraints }
  | { type: 'toggle-community-college'; courseId: string }
  | { type: 'edit-course'; courseId: string; patch: Partial<Pick<Course, 'credits' | 'offered'>> }
  | { type: 'add-prerequisite'; from: string; to: string }
  | { type: 'remove-prerequisite'; edge: PrereqEdge }
  | { type: 'add-electives' }
  | { type: 'set-tuition'; tuition: TuitionProfile }
  | { type: 'set-aid'; aid: AidProfile }
  | { type: 'undo' }
  | { type: 'reset-plan' };

const HISTORY_LIMIT = 50;

/** A real audit starts with no grants, so the plan never counts money the student has not entered. */
const NO_GRANTS: AidProfile = {
  ...defaultAid,
  pell: { ...defaultAid.pell, enabled: false },
  scholarships: [],
};
export const DEFAULT_SUMMER_CREDITS = 9;

/** A saved plan is stale once its courses are finished or its first term has passed. */
function stillFits(audit: DegreeAudit, plan: PlanScenario): boolean {
  const placed = [
    ...plan.terms.flatMap((entry) => entry.courseIds),
    ...plan.unplaced.map((entry) => entry.courseId),
  ].sort();
  const remaining = remainingCourses(audit)
    .map((course) => course.id)
    .sort();
  const started = plan.terms.some((entry) => compareTerms(entry.term, audit.startTerm) < 0);
  return !started && placed.join('\n') === remaining.join('\n');
}

export function initialState(
  audit: DegreeAudit,
  saved: {
    tuition?: TuitionProfile | null;
    aid?: AidProfile | null;
    custom?: PlanScenario | null;
  } = {},
): PlannerState {
  const custom = saved.custom && stillFits(audit, saved.custom) ? saved.custom : null;
  return {
    audit,
    tuition: saved.tuition ?? sampleTuition,
    aid: saved.aid ?? (audit.source === 'sample' ? defaultAid : NO_GRANTS),
    custom,
    activeId: custom ? 'custom' : 'standard',
    selectedId: null,
    history: [],
  };
}

export function sampleState(): PlannerState {
  return initialState(sampleAudit);
}

export function stateFromWorkspace(workspace: Workspace): PlannerState {
  return initialState(workspace.audit, workspace);
}

export function toWorkspace(state: PlannerState): Workspace {
  return {
    format: 'ledgerpath-workspace',
    version: 1,
    audit: state.audit,
    tuition: state.tuition,
    aid: state.aid,
    custom: state.custom,
  };
}

export function activeScenario(state: PlannerState): PlanScenario {
  if (state.activeId === 'custom' && state.custom) return state.custom;
  const presets = buildPresetScenarios(state.audit);
  const match = presets.find((scenario) => scenario.id === state.activeId) ?? presets[0];
  if (!match) throw new Error('The solver returned no preset plans.');
  return match;
}

function withPlan(state: PlannerState, custom: PlanScenario): PlannerState {
  const snapshot: PlanSnapshot = { custom: state.custom, activeId: state.activeId };
  return {
    ...state,
    custom,
    activeId: 'custom',
    history: [...state.history, snapshot].slice(-HISTORY_LIMIT),
  };
}

/** Dropping a course into a summer is a decision to use summers, so the limits follow. */
export function moveInPlan(
  scenario: PlanScenario,
  courseId: string,
  term: Term | null,
): PlanScenario {
  const moved = moveCourse(scenario, courseId, term);
  if (term?.season !== 'Summer' || moved.constraints.allowSummer) return moved;
  return {
    ...moved,
    constraints: {
      ...moved.constraints,
      allowSummer: true,
      maxSummerCredits: Math.max(DEFAULT_SUMMER_CREDITS, moved.constraints.maxSummerCredits),
    },
  };
}

function toggleCommunityCollege(state: PlannerState, courseId: string): PlannerState {
  const base = activeScenario(state);
  const ids = base.communityCollegeIds;
  return withPlan(state, {
    ...base,
    id: 'custom',
    communityCollegeIds: ids.includes(courseId)
      ? ids.filter((id) => id !== courseId)
      : [...ids, courseId],
  });
}

function sameEdge(a: PrereqEdge, b: PrereqEdge): boolean {
  return a.from === b.from && a.to === b.to && a.kind === b.kind;
}

function addPrerequisite(state: PlannerState, from: string, to: string): PlannerState {
  const edge: PrereqEdge = { from, to, kind: 'prereq', source: 'user' };
  if (from === to || state.audit.edges.some((existing) => sameEdge(existing, edge))) return state;
  return { ...state, audit: { ...state.audit, edges: [...state.audit.edges, edge] } };
}

export function plannerReducer(state: PlannerState, action: PlannerAction): PlannerState {
  switch (action.type) {
    case 'load':
      return action.state;
    case 'activate':
      return { ...state, activeId: action.id };
    case 'select':
      return { ...state, selectedId: action.courseId };
    case 'move':
      return withPlan(state, moveInPlan(activeScenario(state), action.courseId, action.term));
    case 'constrain':
      return withPlan(
        state,
        buildCustomScenario(
          state.audit,
          action.constraints,
          activeScenario(state).communityCollegeIds,
        ),
      );
    case 'toggle-community-college':
      return toggleCommunityCollege(state, action.courseId);
    case 'edit-course':
      return {
        ...state,
        audit: {
          ...state.audit,
          courses: state.audit.courses.map((course) =>
            course.id === action.courseId ? { ...course, ...action.patch } : course,
          ),
        },
      };
    case 'add-prerequisite':
      return addPrerequisite(state, action.from, action.to);
    case 'remove-prerequisite':
      return {
        ...state,
        audit: {
          ...state.audit,
          edges: state.audit.edges.filter((edge) => !sameEdge(edge, action.edge)),
        },
      };
    case 'add-electives':
      // A custom plan has no place for the new courses, so planning restarts from the presets.
      return {
        ...state,
        audit: withElectives(state.audit),
        custom: null,
        activeId: state.activeId === 'custom' ? 'standard' : state.activeId,
        history: [],
      };
    case 'set-tuition':
      return { ...state, tuition: action.tuition };
    case 'set-aid':
      return { ...state, aid: action.aid };
    case 'undo': {
      const previous = state.history.at(-1);
      return previous ? { ...state, ...previous, history: state.history.slice(0, -1) } : state;
    }
    case 'reset-plan':
      return {
        ...state,
        custom: null,
        activeId: 'standard',
        history: [...state.history, { custom: state.custom, activeId: state.activeId }].slice(
          -HISTORY_LIMIT,
        ),
      };
  }
}

export function termOfCourse(scenario: PlanScenario, courseId: string): Term | null {
  return scenario.terms.find((entry) => entry.courseIds.includes(courseId))?.term ?? null;
}

export function sameTerm(a: Term | null, b: Term | null): boolean {
  return a && b ? termKey(a) === termKey(b) : a === b;
}
