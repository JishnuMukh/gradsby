import { describe, expect, it } from 'vitest';
import {
  buildCustomScenario,
  buildPresetScenarios,
  finalTerm,
  moveCourse,
} from '../../../src/core/dag';
import { type PlanScenario, PlanScenarioSchema } from '../../../src/core/schema';
import { course, fall, limits, makeAudit, many, spring, summer } from './helpers';

const base: PlanScenario = {
  id: 'standard',
  constraints: limits(),
  terms: [
    { term: spring(2027), courseIds: ['A', 'B'] },
    { term: summer(2027), courseIds: ['C'] },
    { term: spring(2028), courseIds: ['D'] },
  ],
  unplaced: [{ courseId: 'E', reason: 'No room.' }],
  communityCollegeIds: ['C'],
};

describe('moveCourse', () => {
  it('never mutates its input', () => {
    const before = structuredClone(base);
    moveCourse(base, 'A', spring(2028));
    moveCourse(base, 'C', null);
    moveCourse(base, 'E', fall(2027));
    moveCourse(base, 'A', spring(2027)).terms[0]?.courseIds.push('X');
    expect(base).toEqual(before);
  });

  it('creates a missing term in chronological order', () => {
    const moved = moveCourse(base, 'A', fall(2027));
    expect(moved.id).toBe('custom');
    expect(moved.terms).toEqual([
      { term: spring(2027), courseIds: ['B'] },
      { term: summer(2027), courseIds: ['C'] },
      { term: fall(2027), courseIds: ['A'] },
      { term: spring(2028), courseIds: ['D'] },
    ]);
  });

  it('keeps the position when dropped on the same term', () => {
    expect(moveCourse(base, 'A', spring(2027)).terms).toEqual(base.terms);
  });

  it('places an unplaced course and clears its reason', () => {
    const moved = moveCourse(base, 'E', spring(2028));
    expect(moved.terms.at(-1)?.courseIds).toEqual(['D', 'E']);
    expect(moved.unplaced).toEqual([]);
  });

  it('unplaces with null once and drops the empty last term', () => {
    const moved = moveCourse(moveCourse(base, 'D', null), 'D', null);
    expect(moved.terms).toHaveLength(2);
    expect(moved.unplaced.map((entry) => entry.courseId)).toEqual(['E', 'D']);
  });

  it('keeps the community college flag only within Summer', () => {
    expect(moveCourse(base, 'C', summer(2028)).communityCollegeIds).toEqual(['C']);
    expect(moveCourse(base, 'C', fall(2027)).communityCollegeIds).toEqual([]);
    expect(moveCourse(base, 'C', null).communityCollegeIds).toEqual([]);
    expect(moveCourse(base, 'A', fall(2027)).communityCollegeIds).toEqual(['C']);
  });
});

describe('finalTerm', () => {
  it('skips empty terms', () => {
    const terms = [...base.terms, { term: fall(2028), courseIds: [] }];
    expect(finalTerm({ ...base, terms })).toEqual(spring(2028));
    expect(finalTerm({ ...base, terms: [] })).toBeNull();
  });
});

describe('scenario builders', () => {
  it('applies preset caps and overrides', () => {
    const audit = makeAudit(many(4));
    const caps = (plans: PlanScenario[]) => plans.map((plan) => plan.constraints.maxCreditsPerTerm);
    const presets = buildPresetScenarios(audit);
    expect(presets.map((plan) => plan.id)).toEqual([
      'standard',
      'early-overload',
      'early-summer',
      'extended',
    ]);
    expect(caps(presets)).toEqual([15, 18, 15, 9]);
    expect(presets.map((plan) => plan.constraints.allowSummer)).toEqual([
      false,
      false,
      true,
      false,
    ]);
    expect(presets.every((plan) => PlanScenarioSchema.safeParse(plan).success)).toBe(true);
    const custom = buildPresetScenarios(audit, { overloadMaxCredits: 21, maxSummerCredits: 6 });
    expect(caps(custom)).toEqual([15, 21, 15, 9]);
    expect(custom[2]?.constraints.maxSummerCredits).toBe(6);
  });

  it('keeps community college picks only for Summer courses', () => {
    const audit = makeAudit([
      course('A', { offered: ['Summer'] }),
      course('B', { offered: ['Fall'] }),
    ]);
    const scenario = buildCustomScenario(audit, limits({ allowSummer: true }), ['A', 'B', 'GHOST']);
    expect(scenario.id).toBe('custom');
    expect(scenario.communityCollegeIds).toEqual(['A']);
  });
});
