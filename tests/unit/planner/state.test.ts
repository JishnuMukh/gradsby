import { describe, expect, it } from 'vitest';
import { validatePlan } from '../../../src/core/dag';
import { sampleAudit } from '../../../src/core/sample';
import { groupNotices } from '../../../src/planner/ledger/groupNotices';
import {
  activeScenario,
  initialState,
  plannerReducer,
  sampleState,
  stateFromWorkspace,
  toWorkspace,
} from '../../../src/planner/state';

const SPRING_2028 = { year: 2028, season: 'Spring' } as const;
const SUMMER_2027 = { year: 2027, season: 'Summer' } as const;

describe('plannerReducer', () => {
  it('turns a preset into a custom plan on the first move, and undo restores the preset', () => {
    const moved = plannerReducer(sampleState(), {
      type: 'move',
      courseId: 'STAT 301',
      term: SPRING_2028,
    });
    expect(moved.activeId).toBe('custom');
    const undone = plannerReducer(moved, { type: 'undo' });
    expect(undone.activeId).toBe('standard');
    expect(undone.custom).toBeNull();
  });

  it('allows summers once a course is moved into one', () => {
    const moved = plannerReducer(sampleState(), {
      type: 'move',
      courseId: 'STAT 301',
      term: SUMMER_2027,
    });
    const plan = activeScenario(moved);
    expect(plan.constraints.allowSummer).toBe(true);
    expect(validatePlan(moved.audit, plan).map((issue) => issue.kind)).not.toContain(
      'over-credit-limit',
    );
  });

  it('can undo discarding a custom plan', () => {
    const moved = plannerReducer(sampleState(), {
      type: 'move',
      courseId: 'STAT 301',
      term: SPRING_2028,
    });
    const discarded = plannerReducer(moved, { type: 'reset-plan' });
    expect(discarded.custom).toBeNull();
    expect(plannerReducer(discarded, { type: 'undo' }).custom).toEqual(moved.custom);
  });

  it('ignores a prerequisite from a course to itself, and a duplicate', () => {
    const state = sampleState();
    const add = { type: 'add-prerequisite', from: 'STAT 301', to: 'CS 445' } as const;
    const once = plannerReducer(state, add);
    expect(once.audit.edges).toHaveLength(state.audit.edges.length + 1);
    expect(plannerReducer(once, add)).toBe(once);
    expect(plannerReducer(state, { ...add, from: 'CS 445' })).toBe(state);
  });
});

describe('initialState', () => {
  it('counts no grants for a real audit until the student enters them', () => {
    const { aid } = initialState({ ...sampleAudit, source: 'degree-works' });
    expect(aid.pell.enabled).toBe(false);
    expect(aid.scholarships).toEqual([]);
  });
});

describe('saved plans', () => {
  const moved = plannerReducer(sampleState(), {
    type: 'move',
    courseId: 'STAT 301',
    term: SPRING_2028,
  });

  it('survive a round trip', () => {
    expect(stateFromWorkspace(toWorkspace(moved)).custom).toEqual(moved.custom);
  });

  it('are dropped when a planned course has since been finished', () => {
    const courses = sampleAudit.courses.map((course) =>
      course.id === 'CS 201' ? { ...course, status: 'completed' as const } : course,
    );
    const next = initialState({ ...sampleAudit, courses }, { custom: moved.custom });
    expect(next.custom).toBeNull();
    expect(next.activeId).toBe('standard');
  });
});

describe('groupNotices', () => {
  it('collapses repeats and keeps a single notice as written', () => {
    const notice = { academicYear: 2027, term: null, amountLost: 600 };
    const groups = groupNotices([
      { ...notice, kind: 'pell-reduced', message: 'First.' },
      { ...notice, kind: 'pell-reduced', message: 'Second.' },
      { ...notice, kind: 'loan-reduced', message: 'Loan.' },
    ]);
    expect(groups).toEqual([
      {
        kind: 'pell-reduced',
        summary: 'Pell is reduced in 2 terms, $1,200 less in all.',
        details: ['First.', 'Second.'],
      },
      { kind: 'loan-reduced', summary: 'Loan.', details: [] },
    ]);
  });
});
