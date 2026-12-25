import { describe, expect, it } from 'vitest';
import { analyzeGraph, buildPresetScenarios, finalTerm, validatePlan } from '../../../src/core/dag';
import { defaultAid, sampleAudit, sampleTuition } from '../../../src/core/sample';
import {
  AidProfileSchema,
  type CourseStatus,
  DegreeAuditSchema,
  remainingCourses,
  TuitionProfileSchema,
} from '../../../src/core/schema';
import { creditsByTerm, fall, spring } from './helpers';

function creditsWith(...statuses: CourseStatus[]): number {
  return sampleAudit.courses
    .filter((entry) => statuses.includes(entry.status))
    .reduce((sum, entry) => sum + entry.credits, 0);
}

describe('sample data', () => {
  it('matches the schemas', () => {
    expect(DegreeAuditSchema.parse(sampleAudit)).toEqual(sampleAudit);
    expect(TuitionProfileSchema.parse(sampleTuition)).toEqual(sampleTuition);
    expect(AidProfileSchema.parse(defaultAid)).toEqual(defaultAid);
  });

  it('reconciles every credit', () => {
    expect(creditsWith('completed', 'transfer')).toBe(sampleAudit.creditsEarned);
    expect(creditsWith('in-progress')).toBe(sampleAudit.creditsInProgress);
    expect(creditsWith('remaining')).toBe(54);
    expect(creditsWith('completed', 'transfer', 'in-progress', 'remaining')).toBe(120);
    const required = sampleAudit.blocks.map((block) => block.creditsRequired ?? 0);
    const applied = sampleAudit.blocks.map((block) => block.creditsApplied ?? 0);
    expect(required.reduce((a, b) => a + b, 0)).toBe(120);
    expect(applied.reduce((a, b) => a + b, 0)).toBe(66);
  });

  it('has unique ids, known blocks and known edge ends', () => {
    const ids = new Set(sampleAudit.courses.map((entry) => entry.id));
    const blocks = new Set(sampleAudit.blocks.map((block) => block.id));
    expect(ids.size).toBe(sampleAudit.courses.length);
    expect(sampleAudit.courses.every((entry) => blocks.has(entry.blockId))).toBe(true);
    expect(sampleAudit.edges.every(({ from, to }) => ids.has(from) && ids.has(to))).toBe(true);
  });

  it('has an interesting graph with exactly two bottlenecks', () => {
    const remaining = new Set(remainingCourses(sampleAudit).map((entry) => entry.id));
    const live = sampleAudit.edges.filter(
      ({ from, to }) => remaining.has(from) && remaining.has(to),
    );
    expect(remaining.size).toBe(18);
    expect(live).toHaveLength(13);
    const { info, cycles } = analyzeGraph(sampleAudit);
    expect(cycles).toEqual([]);
    expect(Object.keys(info).filter((id) => info[id]?.bottleneck)).toEqual(['CS 201', 'CS 350']);
  });

  it('gives each preset a clean plan with its own finish', () => {
    const presets = buildPresetScenarios(sampleAudit);
    for (const plan of presets) {
      expect(validatePlan(sampleAudit, plan)).toEqual([]);
      expect(plan.unplaced).toEqual([]);
    }
    expect(presets.map(finalTerm)).toEqual([fall(2028), spring(2028), spring(2028), fall(2029)]);
    expect(presets.map((plan) => creditsByTerm(sampleAudit, plan.terms))).toEqual([
      [14, 15, 12, 13],
      [18, 18, 18],
      [15, 9, 15, 15],
      [9, 9, 9, 9, 9, 9],
    ]);
  });
});
