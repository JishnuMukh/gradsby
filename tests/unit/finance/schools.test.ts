import { describe, expect, it } from 'vitest';
import index from '../../../public/data/schools-tuition.json';
import { parseSchoolIndex, tuitionFromSchool } from '../../../src/core/finance';
import { TUITION } from './builders';

describe('school index', () => {
  it('never ships invented schools', () => {
    const { schools } = parseSchoolIndex(index);
    expect(schools.filter((school) => /sample|example/i.test(school.name))).toEqual([]);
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
