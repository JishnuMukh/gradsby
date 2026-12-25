import { describe, expect, it } from 'vitest';
import {
  MAX_IMPORT_BYTES,
  parseImport,
  parseWorkspace,
  serializeWorkspace,
} from '../../../src/core/export';
import type { Workspace } from '../../../src/core/schema';
import { makePlan, NO_AID, TUITION } from '../finance/builders';

const { audit, scenario } = makePlan({ '2027-Fall': [3, 3] });
const workspace: Workspace = {
  format: 'ledgerpath-workspace',
  version: 1,
  audit,
  tuition: TUITION,
  aid: NO_AID,
  custom: scenario,
};

function errorsOf(text: string): string[] {
  const result = parseWorkspace(text);
  return result.ok ? [] : result.errors;
}

describe('parseWorkspace', () => {
  it('round-trips a workspace', () => {
    expect(parseWorkspace(serializeWorkspace(workspace))).toEqual({ ok: true, workspace });
    const withoutPlan = { ...workspace, custom: null };
    expect(parseWorkspace(serializeWorkspace(withoutPlan))).toEqual({
      ok: true,
      workspace: withoutPlan,
    });
  });

  it('names the field that failed', () => {
    const broken = { ...workspace, tuition: { ...TUITION, flatRatePerTerm: 'free' } };
    const errors = errorsOf(JSON.stringify(broken));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^tuition\.flatRatePerTerm: .*expected number/);
  });

  it('limits how many errors it lists', () => {
    const errors = errorsOf(JSON.stringify({ ...workspace, tuition: {} }));
    expect(errors).toHaveLength(9);
    expect(errors[8]).toMatch(/more problems not shown/);
  });

  it('rejects invalid JSON', () => {
    expect(errorsOf('{')[0]).toMatch(/^The file is not valid JSON/);
  });

  it('measures the size limit in bytes', () => {
    const tooLarge = ['The file is larger than 2 MB.'];
    expect(errorsOf(' '.repeat(MAX_IMPORT_BYTES + 1))).toEqual(tooLarge);
    expect(errorsOf('é'.repeat(MAX_IMPORT_BYTES / 2 + 1))).toEqual(tooLarge);
  });

  it('rejects a plan that uses unknown courses', () => {
    const custom = {
      ...scenario,
      terms: [{ term: { year: 2027, season: 'Fall' }, courseIds: ['ghost'] }],
      unplaced: [{ courseId: 'lost', reason: 'cycle' }],
      communityCollegeIds: ['away'],
    };
    expect(errorsOf(JSON.stringify({ ...workspace, custom }))).toEqual(
      ['ghost', 'lost', 'away'].map(
        (id) => `The custom plan uses course "${id}", which is not in the audit.`,
      ),
    );
  });
});

describe('parseImport', () => {
  it('recognizes a workspace and a bare audit', () => {
    expect(parseImport(serializeWorkspace(workspace))).toEqual({ kind: 'workspace', workspace });
    expect(parseImport(JSON.stringify(audit))).toEqual({ kind: 'audit', audit });
  });

  it('reports errors for anything else', () => {
    for (const text of ['null', '[]', '{}', '"text"']) {
      expect(parseImport(text)).toEqual({
        kind: 'error',
        errors: ['This is not a LedgerPath workspace or degree audit file.'],
      });
    }
    expect(parseImport(JSON.stringify({ ...audit, program: 5 }))).toMatchObject({
      kind: 'error',
      errors: [expect.stringMatching(/^program: /)],
    });
  });
});
