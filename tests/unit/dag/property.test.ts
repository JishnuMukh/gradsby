import { describe, expect, it } from 'vitest';
import { buildCustomScenario, finalTerm, validatePlan } from '../../../src/core/dag';
import type { DegreeAudit, PrereqEdge, Season } from '../../../src/core/schema';
import { coreq, course, limits, makeAudit, prereq } from './helpers';

const RUNS = 150;

/** Mulberry32: small, seedable and stable across platforms. */
function randomSource(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const SEASON_SETS: Season[][] = [
  ['Spring', 'Summer', 'Fall'],
  ['Spring', 'Fall'],
  ['Spring', 'Fall'],
  ['Fall'],
  ['Spring'],
  ['Summer'],
];

function randomAudit(random: () => number, allowLoops: boolean): DegreeAudit {
  const count = 1 + Math.floor(random() * 22);
  const courses = Array.from({ length: count }, (_, index) =>
    course(`C ${index}`, {
      credits: 1 + Math.floor(random() * 5),
      offered: SEASON_SETS[Math.floor(random() * SEASON_SETS.length)] ?? ['Fall'],
    }),
  );
  const edges: PrereqEdge[] = [];
  for (let to = 1; to < count; to += 1) {
    const from = Math.floor(random() * to);
    const roll = random();
    if (roll < 0.5) edges.push(prereq(`C ${from}`, `C ${to}`));
    else if (roll < 0.65) edges.push(coreq(`C ${from}`, `C ${to}`));
    if (roll > 0.55 && roll < 0.65) edges.push(coreq(`C ${to}`, `C ${from}`));
    if (allowLoops && random() < 0.08) edges.push(prereq(`C ${to}`, `C ${from}`));
  }
  return makeAudit(courses, edges);
}

describe('packed plans on random audits', () => {
  it.each([false, true])('never break a rule (prerequisite loops: %s)', (allowLoops) => {
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const random = randomSource(seed);
      const audit = randomAudit(random, allowLoops);
      const constraints = limits({
        maxCreditsPerTerm: 5 + Math.floor(random() * 14),
        allowSummer: random() < 0.5,
      });
      const free = buildCustomScenario(audit, constraints);
      const end = finalTerm(free);
      const targets = end ? [end, { ...end, year: end.year - 1 }] : [];
      const plans = [
        free,
        ...targets.map((targetTerm) => buildCustomScenario(audit, { ...constraints, targetTerm })),
      ];

      for (const plan of plans) {
        const broken = validatePlan(audit, plan).filter(
          ({ kind }) => kind !== 'unplaced' && kind !== 'cycle',
        );
        expect(broken, `seed ${seed}`).toEqual([]);
        const ids = [
          ...plan.terms.flatMap((term) => term.courseIds),
          ...plan.unplaced.map((entry) => entry.courseId),
        ];
        expect(ids.sort(), `seed ${seed}`).toEqual(audit.courses.map((c) => c.id).sort());
        expect(plan.terms.at(-1)?.courseIds, `seed ${seed}`).not.toEqual([]);
      }
      // A target equal to the natural finish must be reachable.
      expect(plans[1]?.unplaced.length ?? 0, `seed ${seed}`).toBe(end ? free.unplaced.length : 0);
      expect(buildCustomScenario(audit, constraints)).toEqual(free);
    }
  });
});
