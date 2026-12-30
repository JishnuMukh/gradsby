import {
  buildCustomScenario,
  buildPresetScenarios,
  moveCourse,
  refitPlan,
  validatePlan,
} from '../core/dag';
import { defaultAid, sampleAudit, sampleTuition } from '../core/sample';
import {
  type AidProfile,
  addCourse,
  answerUnclear,
  type Course,
  type CourseCorrection,
  correctCourse,
  type DegreeAudit,
  edgeKey,
  type PlanConstraints,
  type PlanScenario,
  type PrereqEdge,
  removeCourse,
  type ScenarioPreset,
  type Term,
  type TuitionProfile,
  termKey,
  termLabel,
  type Workspace,
  withElectives,
} from '../core/schema';

/** Everything Undo brings back. Prices and aid are not part of a plan, so they stay as they are. */
interface PlanSnapshot {
  audit: DegreeAudit;
  custom: PlanScenario | null;
  activeId: ScenarioPreset;
}

export interface PlannerState extends PlanSnapshot {
  tuition: TuitionProfile;
  aid: AidProfile;
  selectedId: string | null;
  history: PlanSnapshot[];
  /** What the last action did, in words. Shown under the map and read out by screen readers. */
  status: string;
  /** Names the field being typed in, so one number is one undo step and not one per key. */
  typing: string | null;
}

export type PlannerAction =
  | { type: 'load'; state: PlannerState }
  | { type: 'activate'; id: ScenarioPreset }
  | { type: 'select'; courseId: string | null }
  | { type: 'move'; courseId: string; term: Term | null }
  | { type: 'constrain'; constraints: PlanConstraints }
  | { type: 'toggle-community-college'; courseId: string }
  | { type: 'correct-course'; courseId: string; patch: CourseCorrection }
  | { type: 'remove-course'; courseId: string }
  | { type: 'add-course'; course: Pick<Course, 'code' | 'title' | 'credits'> }
  | { type: 'answer-unclear'; courseIds: string[]; passed: boolean }
  | { type: 'set-start'; term: Term }
  | { type: 'dismiss-notes' }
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

export function initialState(
  audit: DegreeAudit,
  saved: {
    tuition?: TuitionProfile | null;
    aid?: AidProfile | null;
    custom?: PlanScenario | null;
  } = {},
): PlannerState {
  const custom = saved.custom ? refitPlan(audit, saved.custom) : null;
  return {
    audit,
    tuition: saved.tuition ?? sampleTuition,
    aid: saved.aid ?? (audit.source === 'sample' ? defaultAid : NO_GRANTS),
    custom,
    activeId: custom ? 'custom' : 'standard',
    selectedId: null,
    history: [],
    status: '',
    typing: null,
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
    format: 'gradsby-workspace',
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
  const replaced = state.custom !== null && state.activeId !== 'custom';
  return {
    ...remember(state),
    custom,
    activeId: 'custom',
    status: replaced ? 'This replaced your earlier custom plan. Undo brings it back.' : '',
  };
}

function remember(state: PlannerState): PlannerState {
  const { audit, custom, activeId } = state;
  return {
    ...state,
    history: [...state.history, { audit, custom, activeId }].slice(-HISTORY_LIMIT),
    typing: null,
  };
}

/** Changing the audit rebuilds the presets. A hand-made plan is kept and fitted to the change. */
function withAudit(
  state: PlannerState,
  audit: DegreeAudit,
  status: string,
  typing: string | null = null,
): PlannerState {
  if (audit === state.audit) return state;
  return {
    ...(typing !== null && typing === state.typing ? state : remember(state)),
    typing,
    audit,
    custom: state.custom ? refitPlan(audit, state.custom) : null,
    selectedId: audit.courses.some((course) => course.id === state.selectedId)
      ? state.selectedId
      : null,
    status,
  };
}

function codeOf(state: PlannerState, courseId: string): string {
  return state.audit.courses.find((course) => course.id === courseId)?.code ?? courseId;
}

function moveStatus(state: PlannerState, courseId: string, term: Term | null): string {
  const code = codeOf(state, courseId);
  if (!term) return `${code} is not in any term.`;
  const problem = validatePlan(state.audit, activeScenario(state)).find(
    (issue) => issue.courseId === courseId,
  );
  return [`${code} moved to ${termLabel(term)}.`, problem?.message, state.status]
    .filter(Boolean)
    .join(' ');
}

function correctionStatus(code: string, patch: CourseCorrection): string {
  if (patch.status === 'remaining') return `${code} is back in the plan.`;
  if (patch.status) return `${code} counts as taken.`;
  return `${code} updated.`;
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
  const removedEdges = state.audit.removedEdges?.filter((key) => key !== edgeKey(edge));
  return withAudit(
    state,
    {
      ...state.audit,
      edges: [...state.audit.edges, edge],
      ...(removedEdges ? { removedEdges } : {}),
    },
    `${codeOf(state, to)} now needs ${codeOf(state, from)}.`,
  );
}

export function plannerReducer(state: PlannerState, action: PlannerAction): PlannerState {
  switch (action.type) {
    case 'load':
      return action.state;
    case 'activate':
      return { ...state, activeId: action.id, status: '' };
    case 'select':
      return { ...state, selectedId: action.courseId, typing: null };
    case 'move': {
      const plan = moveInPlan(activeScenario(state), action.courseId, action.term);
      const moved = withPlan(state, plan);
      return { ...moved, status: moveStatus(moved, action.courseId, action.term) };
    }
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
    case 'correct-course':
      return withAudit(
        state,
        correctCourse(state.audit, action.courseId, action.patch),
        correctionStatus(codeOf(state, action.courseId), action.patch),
        action.patch.credits === undefined ? null : `credits of ${action.courseId}`,
      );
    case 'remove-course':
      return withAudit(
        state,
        removeCourse(state.audit, action.courseId),
        `${codeOf(state, action.courseId)} removed. Undo brings it back.`,
      );
    case 'add-course':
      return withAudit(
        state,
        addCourse(state.audit, action.course),
        `${action.course.code} added.`,
      );
    case 'answer-unclear':
      return withAudit(
        state,
        action.courseIds.reduce(
          (audit, courseId) => answerUnclear(audit, courseId, action.passed),
          state.audit,
        ),
        `${action.courseIds.length > 3 ? `${action.courseIds.length} courses` : action.courseIds.join(', ')}: ${action.passed ? 'counted as taken' : 'not counted'}.`,
      );
    case 'set-start':
      return withAudit(
        state,
        { ...state.audit, startTerm: action.term, startChosen: true },
        `Planning starts in ${termLabel(action.term)}.`,
      );
    case 'dismiss-notes': {
      const withoutNotes = ({ notes: _, ...audit }: DegreeAudit): DegreeAudit => audit;
      return {
        ...state,
        audit: withoutNotes(state.audit),
        history: state.history.map((past) => ({ ...past, audit: withoutNotes(past.audit) })),
      };
    }
    case 'add-prerequisite':
      return addPrerequisite(state, action.from, action.to);
    case 'remove-prerequisite':
      return withAudit(
        state,
        {
          ...state.audit,
          edges: state.audit.edges.filter((edge) => !sameEdge(edge, action.edge)),
          removedEdges: [...new Set([...(state.audit.removedEdges ?? []), edgeKey(action.edge)])],
        },
        `${codeOf(state, action.edge.to)} no longer needs ${codeOf(state, action.edge.from)}.`,
      );
    case 'add-electives':
      return withAudit(state, withElectives(state.audit), 'Electives added.');
    case 'set-tuition':
      return { ...state, tuition: action.tuition };
    case 'set-aid':
      return { ...state, aid: action.aid };
    case 'undo': {
      const previous = state.history.at(-1);
      if (!previous) return state;
      return {
        ...state,
        ...previous,
        history: state.history.slice(0, -1),
        typing: null,
        status: 'Last change undone.',
      };
    }
    case 'reset-plan':
      return {
        ...remember(state),
        custom: null,
        activeId: 'standard',
        status: 'Custom plan discarded. Undo brings it back.',
      };
  }
}

export function termOfCourse(scenario: PlanScenario, courseId: string): Term | null {
  return scenario.terms.find((entry) => entry.courseIds.includes(courseId))?.term ?? null;
}

export function sameTerm(a: Term | null, b: Term | null): boolean {
  return a && b ? termKey(a) === termKey(b) : a === b;
}
