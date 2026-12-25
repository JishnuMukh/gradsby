import { describe, expect, it } from 'vitest';
import { planToIcs } from '../../../src/core/export';
import { makePlan } from '../finance/builders';

const NOW = new Date('2026-12-25T09:08:07.000Z');
const { audit, scenario } = makePlan({ '2027-Fall': [3], '2028-Spring': [], '2028-Summer': [3] });

function unfold(ics: string): string[] {
  return ics.replaceAll('\r\n ', '').split('\r\n');
}

describe('planToIcs', () => {
  it('writes one reminder per planned term and a graduation milestone', () => {
    const lines = unfold(planToIcs(audit, scenario, NOW));
    expect(lines.filter((line) => line.startsWith('DTSTART'))).toEqual([
      'DTSTART;VALUE=DATE:20270401',
      'DTSTART;VALUE=DATE:20280315',
      'DTSTART;VALUE=DATE:20280815',
    ]);
    expect(lines.filter((line) => line.startsWith('DTSTAMP'))).toEqual(
      Array(3).fill('DTSTAMP:20261225T090807Z'),
    );
    expect(lines).toContain(
      "SUMMARY:Planned graduation\\, Aug 2028 (approximate\\, check the registrar's calendar)",
    );
  });

  it('puts the registration for a Spring term in the previous year', () => {
    const spring = makePlan({ '2028-Spring': [3] });
    expect(planToIcs(spring.audit, spring.scenario, NOW)).toContain('DTSTART;VALUE=DATE:20271101');
  });

  it('tells the reader to check the registrar in every event', () => {
    const lines = unfold(planToIcs(audit, scenario, NOW));
    for (const field of ['SUMMARY:', 'DESCRIPTION:']) {
      const matches = lines.filter((line) => line.startsWith(field));
      expect(matches).toHaveLength(3);
      expect(matches.every((line) => /check the registrar's calendar/i.test(line))).toBe(true);
    }
  });

  it('keeps UIDs unique and stable between exports', () => {
    const uids = (now: Date): string[] =>
      unfold(planToIcs(audit, scenario, now)).filter((line) => line.startsWith('UID:'));
    expect(uids(NOW)).toEqual(uids(new Date('2027-06-01T00:00:00.000Z')));
    expect(new Set(uids(NOW)).size).toBe(3);
  });

  it('escapes text and folds at 75 octets without splitting characters', () => {
    const title = `Datos, señales; ${'日本語🎓'.repeat(12)}\\fin\r\nBEGIN:VEVENT`;
    const courses = audit.courses.map((course) => ({ ...course, title }));
    const ics = planToIcs({ ...audit, courses }, scenario, NOW);
    const physical = ics.split('\r\n');
    expect(physical.every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
    expect(ics).not.toContain('\uFFFD');
    expect(ics.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
    expect(unfold(ics).filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(3);
    expect(unfold(ics).join('\n')).toContain(
      `Datos\\, señales\\; ${'日本語🎓'.repeat(12)}\\\\fin\\nBEGIN:VEVENT`,
    );
  });

  it('notes courses the plan could not place', () => {
    const partial = { ...scenario, unplaced: [{ courseId: '2027-Fall-0', reason: 'cycle' }] };
    expect(unfold(planToIcs(audit, partial, NOW)).join('\n')).toContain(
      'Courses not placed in this plan yet: 1',
    );
  });

  it('writes an empty calendar for an empty plan', () => {
    const empty = makePlan({});
    expect(planToIcs(empty.audit, empty.scenario, NOW)).not.toContain('VEVENT');
  });
});
