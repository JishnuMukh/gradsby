import { describe, expect, it } from 'vitest';
import { packPlan } from '../../../src/core/dag';
import { termLabel } from '../../../src/core/schema';
import {
  coreq,
  course,
  creditsByTerm,
  fall,
  limits,
  makeAudit,
  many,
  prereq,
  spring,
  summer,
} from './helpers';

const labels = (plan: ReturnType<typeof packPlan>) => plan.terms.map(({ term }) => termLabel(term));

describe('packPlan', () => {
  it('returns no terms when nothing remains', () => {
    expect(packPlan(makeAudit([]), limits())).toEqual({ terms: [], unplaced: [] });
  });

  it('puts a chain in consecutive terms and skips Summer', () => {
    const audit = makeAudit([course('A'), course('B')], [prereq('A', 'B')]);
    expect(packPlan(audit, limits()).terms).toEqual([
      { term: spring(2027), courseIds: ['A'] },
      { term: fall(2027), courseIds: ['B'] },
    ]);
  });

  it('caps Summer separately', () => {
    const audit = makeAudit(many(10));
    const plan = packPlan(audit, limits({ allowSummer: true, maxSummerCredits: 6 }));
    expect(labels(plan)).toEqual(['Spring 2027', 'Summer 2027', 'Fall 2027']);
    expect(creditsByTerm(audit, plan.terms)[1]).toBe(6);
  });

  it('runs lower-numbered courses first and spreads open electives when nothing else decides', () => {
    const elective = (id: string) => course(id, { code: 'Elective', placeholder: true });
    const audit = makeAudit([
      ...['e1', 'e2', 'e3'].map(elective),
      ...['AB 480', 'ZZ 101', 'MM 390', 'CC 210', 'DD 350', 'AB 220'].map((id) => course(id)),
    ]);
    const plan = packPlan(audit, limits({ maxCreditsPerTerm: 9 }));
    expect(plan.terms.map(({ courseIds }) => [...courseIds].sort())).toEqual([
      ['AB 220', 'ZZ 101', 'e1'],
      ['CC 210', 'DD 350', 'e2'],
      ['AB 480', 'MM 390', 'e3'],
    ]);
  });

  it('waits for the offered season, keeping the empty term between', () => {
    const audit = makeAudit([course('A', { offered: ['Fall'] })]);
    expect(packPlan(audit, limits()).terms).toEqual([
      { term: spring(2027), courseIds: [] },
      { term: fall(2027), courseIds: ['A'] },
    ]);
  });

  it('starts in Fall when the start term is a Summer that is turned off', () => {
    const audit = { ...makeAudit([course('A')]), startTerm: summer(2027) };
    expect(labels(packPlan(audit, limits()))).toEqual(['Fall 2027']);
  });

  it('keeps a corequisite loop together, even across different seasons', () => {
    const audit = makeAudit(
      [course('LEC'), course('LAB', { credits: 1, offered: ['Fall'] })],
      [coreq('LEC', 'LAB'), coreq('LAB', 'LEC')],
    );
    expect(packPlan(audit, limits()).terms.at(-1)).toEqual({
      term: fall(2027),
      courseIds: ['LAB', 'LEC'],
    });
  });

  it('places a one-way lab beside its lecture', () => {
    const audit = makeAudit(
      [...many(8), course('LEC'), course('LAB', { credits: 1 })],
      [coreq('LEC', 'LAB')],
    );
    const { terms } = packPlan(audit, limits());
    const home = terms.find((term) => term.courseIds.includes('LEC'));
    expect(home?.courseIds).toContain('LAB');
  });

  it('evens out a short final term without adding a term', () => {
    const audit = makeAudit(many(8));
    const plan = packPlan(audit, limits());
    expect(creditsByTerm(audit, plan.terms)).toEqual([12, 12]);
  });

  it('uses the lightest uniform load that meets the target', () => {
    const audit = makeAudit(many(12));
    const plan = packPlan(audit, limits({ targetTerm: fall(2028), maxCreditsPerTerm: 18 }));
    expect(creditsByTerm(audit, plan.terms)).toEqual([9, 9, 9, 9]);
    expect(plan.unplaced).toEqual([]);
  });

  it('packs to the cap and explains the overflow when the target is too soon', () => {
    const audit = makeAudit(many(12));
    const plan = packPlan(audit, limits({ targetTerm: fall(2027) }));
    expect(creditsByTerm(audit, plan.terms)).toEqual([15, 15]);
    expect(plan.unplaced).toHaveLength(2);
    expect(plan.unplaced[0]?.reason).toMatch(
      /^No room for GE \d+ by Fall 2027 at 15 credits per term\.$/,
    );
  });

  it('names the prerequisite that lands too late', () => {
    const audit = makeAudit([course('CS 350'), course('CS 490')], [prereq('CS 350', 'CS 490')]);
    expect(packPlan(audit, limits({ targetTerm: spring(2027) })).unplaced).toEqual([
      { courseId: 'CS 490', reason: 'CS 490 needs CS 350 first, which lands in Spring 2027.' },
    ]);
  });

  it('explains a target before the first planned term', () => {
    const plan = packPlan(makeAudit([course('A')]), limits({ targetTerm: fall(2026) }));
    expect(plan.terms).toEqual([]);
    expect(plan.unplaced[0]?.reason).toBe('No terms are open for A by the target term.');
  });

  it('explains season and size dead ends, and still places everything else', () => {
    const audit = makeAudit(
      [
        course('SUM', { offered: ['Summer'] }),
        course('BIG', { credits: 16 }),
        course('NEXT'),
        course('L1', { offered: ['Fall'] }),
        course('L2', { offered: ['Spring'] }),
        course('OK'),
      ],
      [prereq('BIG', 'NEXT'), coreq('L1', 'L2'), coreq('L2', 'L1')],
    );
    const plan = packPlan(audit, limits());
    expect(plan.terms).toEqual([{ term: spring(2027), courseIds: ['OK'] }]);
    expect(
      Object.fromEntries(plan.unplaced.map((entry) => [entry.courseId, entry.reason])),
    ).toEqual({
      SUM: 'SUM runs only in Summer, and summer terms are off.',
      BIG: 'BIG is 16 credits, over the limit of 15 per term.',
      NEXT: 'NEXT needs BIG first, which has no term in this plan.',
      L1: 'L1 and L2 share a term and have no season in common.',
      L2: 'L1 and L2 share a term and have no season in common.',
    });
  });

  it('leaves loops and everything behind them unplaced', () => {
    const audit = makeAudit(
      [course('A'), course('B'), course('C'), course('S'), course('OK')],
      [prereq('A', 'B'), prereq('B', 'A'), prereq('B', 'C'), prereq('S', 'S')],
    );
    const plan = packPlan(audit, limits());
    expect(plan.terms.flatMap((term) => term.courseIds)).toEqual(['OK']);
    expect(plan.unplaced.map((entry) => entry.courseId).sort()).toEqual(['A', 'B', 'C', 'S']);
    expect(plan.unplaced.find((entry) => entry.courseId === 'S')?.reason).toBe(
      'S lists itself as a prerequisite.',
    );
  });

  it('adds fractional credits without drift', () => {
    const audit = makeAudit(many(10, { credits: 0.1 }));
    expect(packPlan(audit, limits({ maxCreditsPerTerm: 1 })).terms).toHaveLength(1);
  });

  it('stops at the planning horizon', () => {
    const plan = packPlan(makeAudit(many(30)), limits({ maxCreditsPerTerm: 3 }));
    expect(plan.terms).toHaveLength(24);
    expect(plan.unplaced).toHaveLength(6);
  });
});
