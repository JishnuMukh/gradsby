import { describe, expect, it } from 'vitest';
import { validatePlan } from '../../../src/core/dag';
import { parsePastedCourses } from '../../../src/core/parser';
import { sampleAudit } from '../../../src/core/sample';
import { creditsLeft } from '../../../src/core/schema';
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

describe('correcting an audit', () => {
  const real = initialState({ ...sampleAudit, source: 'degree-works' });
  const credits = (state: typeof real) => ({
    earned: state.audit.creditsEarned,
    left: creditsLeft(state.audit),
  });

  it('moves credits to earned when a course is already done, and undo moves them back', () => {
    const done = plannerReducer(real, {
      type: 'correct-course',
      courseId: 'STAT 301',
      patch: { status: 'completed' },
    });
    const size = real.audit.courses.find((course) => course.id === 'STAT 301')?.credits ?? 0;
    expect(credits(done).earned).toBe(credits(real).earned + size);
    expect(credits(done).left).toBe(credits(real).left - size);
    expect(plannerReducer(done, { type: 'undo' }).audit).toBe(real.audit);
  });

  it('keeps a hand-made plan when a course is removed, and removes its prerequisites', () => {
    const moved = plannerReducer(real, { type: 'move', courseId: 'STAT 301', term: SPRING_2028 });
    const removed = plannerReducer(moved, { type: 'remove-course', courseId: 'CS 350' });
    expect(removed.activeId).toBe('custom');
    expect(JSON.stringify(removed.custom)).not.toContain('CS 350');
    expect(removed.audit.edges.some((edge) => edge.to === 'CS 350')).toBe(false);
  });

  it('places an added course without breaking a rule', () => {
    const moved = plannerReducer(real, { type: 'move', courseId: 'STAT 301', term: SPRING_2028 });
    const before = validatePlan(moved.audit, activeScenario(moved)).length;
    const added = plannerReducer(moved, {
      type: 'add-course',
      course: { code: 'ART 101', title: '', credits: 3 },
    });
    expect(validatePlan(added.audit, activeScenario(added)).length).toBeLessThanOrEqual(before);
    expect(JSON.stringify(added.custom?.terms)).toContain('ART 101');
  });

  it('never plans a course before a later start term', () => {
    const moved = plannerReducer(real, { type: 'move', courseId: 'STAT 301', term: SPRING_2028 });
    const later = plannerReducer(moved, {
      type: 'set-start',
      term: { year: 2027, season: 'Fall' },
    });
    const first = activeScenario(later).terms.find((entry) => entry.courseIds.length > 0);
    expect(first?.term).toEqual({ year: 2027, season: 'Fall' });
  });

  it('moves what depends on a course that a later start pushed back', () => {
    const pasted = parsePastedCourses(
      'AA 101\nAA 201 | needs AA 101\nAA 301 | needs AA 201\nAA 401 | needs AA 301',
      new Date('2026-12-26'),
    );
    if (!pasted.ok) throw new Error('fixture failed');
    const start = initialState(pasted.audit);
    const custom = plannerReducer(start, {
      type: 'constrain',
      constraints: activeScenario(start).constraints,
    });
    const later = plannerReducer(custom, {
      type: 'set-start',
      term: { year: 2027, season: 'Fall' },
    });
    expect(later.activeId).toBe('custom');
    expect(validatePlan(later.audit, activeScenario(later))).toEqual([]);
  });

  it('undoes a typed number in one step', () => {
    const type = (state: typeof real, credits: number) =>
      plannerReducer(state, { type: 'correct-course', courseId: 'STAT 301', patch: { credits } });
    const typed = type(type(real, 1), 12);
    expect(plannerReducer(typed, { type: 'undo' }).audit).toBe(real.audit);
  });

  it('does not bring dismissed notes back with undo', () => {
    const noted = initialState({ ...real.audit, notes: ['Check this.'] });
    const moved = plannerReducer(noted, { type: 'move', courseId: 'STAT 301', term: SPRING_2028 });
    const undone = plannerReducer(plannerReducer(moved, { type: 'dismiss-notes' }), {
      type: 'undo',
    });
    expect(undone.audit.notes).toBeUndefined();
  });

  it('says where a moved course went and what is wrong with it', () => {
    const moved = plannerReducer(real, {
      type: 'move',
      courseId: 'CS 350',
      term: { year: 2027, season: 'Spring' },
    });
    expect(moved.status).toContain('CS 350 moved to Spring 2027. CS 350 needs CS 201');
  });

  it('says when an earlier custom plan was replaced', () => {
    const custom = plannerReducer(real, { type: 'move', courseId: 'STAT 301', term: SPRING_2028 });
    const back = plannerReducer(custom, { type: 'activate', id: 'standard' });
    const again = plannerReducer(back, { type: 'move', courseId: 'STAT 301', term: SUMMER_2027 });
    expect(again.status).toContain('replaced your earlier custom plan');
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

  it('keep their other courses when one has since been finished', () => {
    const courses = sampleAudit.courses.map((course) =>
      course.id === 'CS 201' ? { ...course, status: 'completed' as const } : course,
    );
    const next = initialState({ ...sampleAudit, courses }, { custom: moved.custom });
    expect(next.activeId).toBe('custom');
    const placed = next.custom?.terms.flatMap((entry) => entry.courseIds) ?? [];
    expect(placed).not.toContain('CS 201');
    expect(next.custom?.terms.find((entry) => entry.courseIds.includes('STAT 301'))?.term).toEqual(
      SPRING_2028,
    );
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
