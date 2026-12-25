import { describe, expect, it } from 'vitest';
import index from '../../../public/data/schools-tuition.json';
import { parseSchoolIndex, tuitionFromSchool } from '../../../src/core/finance';
import { TUITION } from './builders';

describe('school index', () => {
  it('ships only sample schools', () => {
    const { schools, note } = parseSchoolIndex(index);
    expect(schools).toHaveLength(5);
    expect(schools.every((school) => school.name.startsWith('Sample '))).toBe(true);
    expect(note).toMatch(/fictional/);
  });

  it('rejects malformed data', () => {
    expect(() => parseSchoolIndex({ ...index, schools: [{ id: 1, name: 'Sample' }] })).toThrow();
  });

  it('derives term and per-credit prices and keeps the other fields', () => {
    const school = { id: 1, name: 'Sample U', state: 'ZZ', inState: 10_000, outOfState: 24_000 };
    expect(tuitionFromSchool(school, 'in-state', TUITION)).toEqual({
      ...TUITION,
      label: 'Sample U (in-state)',
      flatRatePerTerm: 5000,
      belowBandPerCredit: 416.67,
    });
    expect(tuitionFromSchool(school, 'out-of-state', TUITION).flatRatePerTerm).toBe(12_000);
  });
});
