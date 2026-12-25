import { describe, expect, it } from 'vitest';
import { sampleAudit } from '../../../src/core/sample';
import { carryOverEdits, type DegreeAudit, type PrereqEdge } from '../../../src/core/schema';

const saved: DegreeAudit = { ...sampleAudit, source: 'degree-works', edges: [] };
const edge: PrereqEdge = { from: 'CS 201', to: 'CS 445', kind: 'prereq', source: 'user' };

describe('carryOverEdits', () => {
  it('keeps prerequisites the student added', () => {
    expect(carryOverEdits({ ...saved, edges: [edge] }, saved).edges).toEqual([edge]);
  });

  it('drops an added prerequisite when its course left the audit', () => {
    const next = { ...saved, courses: saved.courses.filter((course) => course.id !== 'CS 445') };
    expect(carryOverEdits({ ...saved, edges: [edge] }, next).edges).toEqual([]);
  });

  it('does not duplicate an edge the new audit already has', () => {
    const next = { ...saved, edges: [{ ...edge, source: 'audit' as const }] };
    expect(carryOverEdits({ ...saved, edges: [edge] }, next).edges).toEqual(next.edges);
  });

  it('keeps offered terms the student narrowed', () => {
    const everyTerm = saved.courses.map((course) => ({
      ...course,
      offered: ['Spring', 'Summer', 'Fall'] as DegreeAudit['courses'][number]['offered'],
    }));
    const merged = carryOverEdits(saved, { ...saved, courses: everyTerm });
    expect(merged.courses.find((course) => course.id === 'CS 330')?.offered).toEqual(['Fall']);
  });

  it('ignores the sample', () => {
    expect(carryOverEdits(sampleAudit, saved)).toBe(saved);
    expect(carryOverEdits(null, saved)).toBe(saved);
  });
});
