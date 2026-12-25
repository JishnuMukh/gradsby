import { describe, expect, it } from 'vitest';
import { analyzeGraph } from '../../../src/core/dag';
import { coreq, course, makeAudit, prereq } from './helpers';

const abc = [course('A'), course('B'), course('C')];

describe('analyzeGraph', () => {
  it('handles an audit with nothing remaining', () => {
    expect(analyzeGraph(makeAudit([course('A', { status: 'completed' })]))).toEqual({
      order: [],
      cycles: [],
      info: {},
      criticalPath: [],
    });
  });

  it('measures a chain with a side branch', () => {
    const audit = makeAudit(
      [...abc, course('D'), course('E')],
      [prereq('A', 'B'), prereq('B', 'C'), prereq('A', 'D')],
    );
    const { order, info, criticalPath } = analyzeGraph(audit);
    expect(order).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(criticalPath).toEqual(['A', 'B', 'C']);
    expect(info.A).toMatchObject({ unlocksCount: 3, depth: 0, chainLength: 3, slackTerms: 0 });
    expect(info.A?.directUnlocks).toEqual(['B', 'D']);
    expect(info.C).toMatchObject({ depth: 2, chainLength: 1, slackTerms: 0 });
    expect(info.D).toMatchObject({ depth: 1, chainLength: 1, slackTerms: 1 });
    expect(info.E).toMatchObject({ depth: 0, chainLength: 1, slackTerms: 2 });
  });

  it('flags bottlenecks only with zero slack and two or more unlocks', () => {
    const audit = makeAudit(
      [...abc, course('X'), course('Y'), course('Z')],
      [prereq('A', 'B'), prereq('B', 'C'), prereq('X', 'Y'), prereq('X', 'Z')],
    );
    const { info } = analyzeGraph(audit);
    const flagged = Object.keys(info).filter((id) => info[id]?.bottleneck);
    expect(flagged).toEqual(['A']);
    expect(info.X).toMatchObject({ unlocksCount: 2, slackTerms: 1 });
  });

  it('counts a shared descendant once', () => {
    const audit = makeAudit(
      [...abc, course('D')],
      [prereq('A', 'B'), prereq('A', 'C'), prereq('B', 'D'), prereq('C', 'D')],
    );
    expect(analyzeGraph(audit).info.A?.unlocksCount).toBe(3);
  });

  it.each(['completed', 'transfer', 'in-progress'] as const)(
    'ignores %s prerequisites',
    (status) => {
      const audit = makeAudit([course('A', { status }), course('B')], [prereq('A', 'B')]);
      const { order, info } = analyzeGraph(audit);
      expect(order).toEqual(['B']);
      expect(info.B).toMatchObject({ prerequisites: [], depth: 0 });
    },
  );

  it('ignores unknown ids and duplicate edges', () => {
    const audit = makeAudit(abc, [
      prereq('GHOST', 'A'),
      prereq('A', 'GHOST'),
      prereq('A', 'B'),
      prereq('A', 'B'),
    ]);
    const { info, cycles } = analyzeGraph(audit);
    expect(cycles).toEqual([]);
    expect(info.A?.prerequisites).toEqual([]);
    expect(info.A?.directUnlocks).toEqual(['B']);
    expect(info.B?.prerequisites).toEqual(['A']);
  });

  it('reports a cycle, lists it last and still analyses the rest', () => {
    const audit = makeAudit(
      [...abc, course('D')],
      [prereq('A', 'B'), prereq('B', 'A'), prereq('B', 'C')],
    );
    const { cycles, order, info } = analyzeGraph(audit);
    expect(cycles).toEqual([['A', 'B']]);
    expect(order).toEqual(['C', 'D', 'A', 'B']);
    expect(info.C?.depth).toBe(1);
  });

  it('reports separate cycles separately, including a self-loop', () => {
    const audit = makeAudit(
      [...abc, course('D')],
      [prereq('A', 'B'), prereq('B', 'A'), prereq('C', 'C')],
    );
    expect(analyzeGraph(audit).cycles).toEqual([['A', 'B'], ['C']]);
  });

  it('treats a corequisite loop as one legal step', () => {
    const audit = makeAudit(abc, [coreq('A', 'B'), coreq('B', 'A'), prereq('A', 'C')]);
    const { cycles, info, criticalPath } = analyzeGraph(audit);
    expect(cycles).toEqual([]);
    expect(info.A).toMatchObject({ depth: 0, chainLength: 2, unlocksCount: 1 });
    expect(info.B).toMatchObject({ depth: 0, chainLength: 2 });
    expect(info.C?.depth).toBe(1);
    expect(criticalPath).toEqual(['A', 'C']);
  });

  it('adds no depth for a one-way corequisite', () => {
    const { info } = analyzeGraph(makeAudit(abc, [coreq('A', 'B'), prereq('B', 'C')]));
    expect(info.B).toMatchObject({ depth: 0, corequisites: ['A'], prerequisites: [] });
    expect(info.C?.depth).toBe(1);
    expect(info.A?.chainLength).toBe(2);
  });

  it('reports a loop that mixes a corequisite with a prerequisite', () => {
    const audit = makeAudit(abc, [coreq('A', 'B'), prereq('B', 'A')]);
    expect(analyzeGraph(audit).cycles).toEqual([['A', 'B']]);
  });

  it('ignores a course listed as its own corequisite', () => {
    const { cycles, info } = analyzeGraph(makeAudit(abc, [coreq('A', 'A')]));
    expect(cycles).toEqual([]);
    expect(info.A?.corequisites).toEqual([]);
  });

  it('does not depend on input order', () => {
    const edges = [prereq('A', 'C'), prereq('B', 'C')];
    const forward = analyzeGraph(makeAudit(abc, edges));
    const backward = analyzeGraph(makeAudit([...abc].reverse(), [...edges].reverse()));
    expect(backward.order).toEqual(forward.order);
    expect(backward.criticalPath).toEqual(forward.criticalPath);
  });
});
