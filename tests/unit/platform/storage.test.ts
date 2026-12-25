import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storage } from '#imports';
import { parsePastedCourses } from '../../../src/core/parser';
import {
  auditItem,
  customScenarioItem,
  readValid,
  themeItem,
  wipeLocalData,
} from '../../../src/platform/storage';

function sampleAudit() {
  const result = parsePastedCourses('CS 101\nCS 201 | needs CS 101', new Date('2026-12-25'));
  if (!result.ok) throw new Error('fixture failed');
  return result.audit;
}

describe('storage', () => {
  beforeEach(() => fakeBrowser.reset());

  it('starts empty with a system theme', async () => {
    expect(await readValid.audit()).toBeNull();
    expect(await readValid.tuition()).toBeNull();
    expect(await readValid.aid()).toBeNull();
    expect(await readValid.customScenario()).toBeNull();
    expect(await readValid.theme()).toBe('system');
  });

  it('round-trips an audit', async () => {
    const audit = sampleAudit();
    await auditItem.setValue(audit);
    expect(await readValid.audit()).toEqual(audit);
  });

  it('returns null for corrupt values instead of throwing', async () => {
    await storage.setItem('local:audit', { schemaVersion: 1, courses: 'nope' });
    await storage.setItem('local:customScenario', 7);
    await storage.setItem('local:theme', 'sepia');
    expect(await readValid.audit()).toBeNull();
    expect(await readValid.customScenario()).toBeNull();
    expect(await readValid.theme()).toBe('system');
  });

  it('wipes everything', async () => {
    await auditItem.setValue(sampleAudit());
    await themeItem.setValue('dark');
    await customScenarioItem.setValue(null);
    await wipeLocalData();
    expect(await fakeBrowser.storage.local.get(null)).toEqual({});
  });
});
