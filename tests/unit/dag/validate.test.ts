import { describe, expect, it } from 'vitest';
import { validatePlan } from '../../../src/core/dag';
import type { PlanScenario, TermAllocation } from '../../../src/core/schema';
import { coreq, course, fall, limits, makeAudit, many, prereq, spring, summer } from './helpers';

function plan(terms: TermAllocation[], overrides: Partial<PlanScenario> = {}): PlanScenario {
  return {
    id: 'custom',
    constraints: limits(),
    terms,
    unplaced: [],
    communityCollegeIds: [],
    ...overrides,
  };
}

const pair = [course('CS 201'), course('CS 350')];
const chain = makeAudit(pair, [prereq('CS 201', 'CS 350')]);

describe('validatePlan', () => {
  it('accepts a valid plan', () => {
    const scenario = plan([
      { term: spring(2027), courseIds: ['CS 201'] },
      { term: fall(2027), courseIds: ['CS 350'] },
    ]);
    expect(validatePlan(chain, scenario)).toEqual([]);
  });

  it.each([
    ['the same term', [{ term: spring(2027), courseIds: ['CS 201', 'CS 350'] }]],
    [
      'a later term',
      [
        { term: spring(2027), courseIds: ['CS 350'] },
        { term: fall(2027), courseIds: ['CS 201'] },
      ],
    ],
  ])('flags a prerequisite in %s', (_, terms) => {
    expect(validatePlan(chain, plan(terms))).toEqual([
      {
        kind: 'prerequisite-order',
        courseId: 'CS 350',
        relatedId: 'CS 201',
        term: spring(2027),
        message: 'CS 350 needs CS 201 in an earlier term.',
      },
    ]);
  });

  it('flags a prerequisite missing from the plan and keeps the stored reason', () => {
    const scenario = plan([{ term: spring(2027), courseIds: ['CS 350'] }], {
      unplaced: [{ courseId: 'CS 201', reason: 'Stored reason.' }],
    });
    expect(validatePlan(chain, scenario).map(({ kind, message }) => [kind, message])).toEqual([
      ['prerequisite-order', 'CS 350 needs CS 201, which is not in the plan.'],
      ['unplaced', 'Stored reason.'],
    ]);
  });

  it('allows a corequisite in the same or an earlier term, not a later one', () => {
    const audit = makeAudit([course('LEC'), course('LAB')], [coreq('LEC', 'LAB')]);
    const together = plan([{ term: spring(2027), courseIds: ['LAB', 'LEC'] }]);
    const late = plan([
      { term: spring(2027), courseIds: ['LAB'] },
      { term: fall(2027), courseIds: ['LEC'] },
    ]);
    expect(validatePlan(audit, together)).toEqual([]);
    expect(validatePlan(audit, late)).toMatchObject([
      {
        kind: 'corequisite-order',
        courseId: 'LAB',
        relatedId: 'LEC',
        message: 'LAB needs LEC in the same term or earlier.',
      },
    ]);
  });

  it('flags a split corequisite loop once', () => {
    const audit = makeAudit(pair, [coreq('CS 201', 'CS 350'), coreq('CS 350', 'CS 201')]);
    const scenario = plan([
      { term: spring(2027), courseIds: ['CS 201'] },
      { term: fall(2027), courseIds: ['CS 350'] },
    ]);
    expect(validatePlan(audit, scenario)).toHaveLength(1);
  });

  it('flags a season the course does not run in', () => {
    const audit = makeAudit([course('A', { offered: ['Spring', 'Fall'] })]);
    const scenario = plan([{ term: summer(2027), courseIds: ['A'] }], {
      constraints: limits({ allowSummer: true }),
    });
    expect(validatePlan(audit, scenario)).toMatchObject([
      {
        kind: 'not-offered',
        courseId: 'A',
        message: 'A runs in Spring and Fall, not Summer 2027.',
      },
    ]);
  });

  it('flags loads over the regular and Summer limits', () => {
    const audit = makeAudit(many(10));
    const ids = audit.courses.map((entry) => entry.id);
    const scenario = plan(
      [
        { term: spring(2027), courseIds: ids.slice(0, 6) },
        { term: summer(2027), courseIds: ids.slice(6) },
      ],
      { constraints: limits({ allowSummer: true }) },
    );
    expect(validatePlan(audit, scenario).map(({ kind, message }) => [kind, message])).toEqual([
      ['over-credit-limit', 'Spring 2027 has 18 credits, over the limit of 15.'],
      ['over-credit-limit', 'Summer 2027 has 12 credits, over the limit of 9.'],
    ]);
  });

  it('flags Summer courses while summers are off', () => {
    const scenario = plan([{ term: summer(2027), courseIds: ['A'] }]);
    expect(validatePlan(makeAudit([course('A')]), scenario)[0]?.message).toBe(
      'Summer 2027 has 3 credits, but summer terms are off.',
    );
  });

  it('reports loops and unplaced courses', () => {
    const audit = makeAudit(pair, [prereq('CS 201', 'CS 350'), prereq('CS 350', 'CS 201')]);
    const issues = validatePlan(audit, plan([]));
    expect(issues.map((issue) => issue.kind)).toEqual(['cycle', 'unplaced', 'unplaced']);
    expect(issues[0]).toMatchObject({ courseId: 'CS 201', relatedId: 'CS 350' });
    expect(issues[1]?.message).toBe('CS 201 is not in any term.');
  });

  it('ignores ids the audit does not know', () => {
    const scenario = plan([{ term: spring(2027), courseIds: ['GHOST'] }]);
    expect(validatePlan(makeAudit([]), scenario)).toEqual([]);
  });
});
