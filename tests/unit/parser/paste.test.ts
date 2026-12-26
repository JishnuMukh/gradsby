import { describe, expect, it } from 'vitest';
import { parsePastedCourses } from '../../../src/core/parser';

const NOW = new Date('2026-12-25T12:00:00Z');

function parseOk(text: string) {
  const result = parsePastedCourses(text, NOW);
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result;
}

describe('parsePastedCourses', () => {
  it('reads every field and records the user as the source of prerequisites', () => {
    const { audit, warnings } = parseOk(
      'CS 101\nMATH 120\nCS 201 | Data Structures | 4 | needs CS 101, MATH 120 | Fall',
    );
    expect(audit.courses[2]).toMatchObject({
      id: 'CS 201',
      title: 'Data Structures',
      credits: 4,
      offered: ['Fall'],
      status: 'remaining',
    });
    expect(audit.edges).toEqual([
      { from: 'CS 101', to: 'CS 201', kind: 'prereq', source: 'user' },
      { from: 'MATH 120', to: 'CS 201', kind: 'prereq', source: 'user' },
    ]);
    expect(warnings).toEqual([]);
    expect(audit.source).toBe('manual');
    expect(audit.startTerm).toEqual({ year: 2027, season: 'Spring' });
  });

  it('needs only a code and assumes three credits in any season', () => {
    const { audit } = parseOk('cs201');
    expect(audit.courses[0]).toMatchObject({
      id: 'CS 201',
      credits: 3,
      offered: ['Spring', 'Summer', 'Fall'],
    });
    expect(audit.creditsRequired).toBe(3);
  });

  it('accepts tabs, reordered fields, corequisites and unseparated titles', () => {
    const { audit } = parseOk(
      'PHYS 201\tFall, Spring\t4 credits\tPhysics I\nPHYS 201L | with PHYS 201 | 1\nCS 330 Operating Systems',
    );
    expect(audit.courses[0]).toMatchObject({
      title: 'Physics I',
      credits: 4,
      offered: ['Fall', 'Spring'],
    });
    expect(audit.edges).toEqual([
      { from: 'PHYS 201', to: 'PHYS 201L', kind: 'coreq', source: 'user' },
    ]);
    expect(audit.courses[2]).toMatchObject({ id: 'CS 330', title: 'Operating Systems' });
  });

  it('warns by line number and keeps going', () => {
    const { audit, warnings } = parseOk(
      'Data Structures\nCS 201 | Data | 99\nCS 201\nCS 301 | needs CS 201, CS 999\nCS 302 | needs CS 302',
    );
    expect(audit.courses.map((course) => course.id)).toEqual(['CS 201', 'CS 301', 'CS 302']);
    expect(audit.edges).toHaveLength(1);
    const text = warnings.join('\n');
    expect(text).toContain('Line 1: no course code');
    expect(text).toContain('Line 2: 99 credits');
    expect(text).toContain('Line 3: CS 201 was already listed');
    expect(text).toContain('CS 301 needs CS 999, which is not in the list');
    expect(text).toContain('CS 302 cannot be its own prerequisite');
  });

  it('fails plainly when nothing is readable', () => {
    expect(parsePastedCourses('\n  \n', NOW).ok).toBe(false);
    expect(parsePastedCourses('hello', NOW).ok).toBe(false);
  });
});

describe('commas between fields', () => {
  const read = (line: string) => {
    const result = parsePastedCourses(`${line}\nCS 100\nCS 110`, new Date('2026-12-25'));
    if (!result.ok) throw new Error(result.errors.join(' '));
    const { audit } = result;
    const course = audit.courses[0];
    return {
      title: course?.title,
      credits: course?.credits,
      offered: course?.offered,
      needs: audit.edges.map((edge) => edge.from),
    };
  };

  it('reads credits after a comma', () => {
    expect(read('CS 201, Data Structures, 4')).toMatchObject({
      title: 'Data Structures',
      credits: 4,
    });
  });

  it('keeps commas that belong to a title or a prerequisite list', () => {
    expect(read('CS 201, Reading, Writing, 4, needs CS 100, CS 110, Fall')).toEqual({
      title: 'Reading, Writing',
      credits: 4,
      offered: ['Fall'],
      needs: ['CS 100', 'CS 110'],
    });
  });

  it('adds up terms listed one by one', () => {
    expect(read('CS 201, Intro, 3, Fall, Spring').offered).toEqual(['Fall', 'Spring']);
  });

  it.each([
    ['15-213, Systems, 12', 'Systems', 12],
    ['6.0001 | Python | 6', 'Python', 6],
    ['MATH 1, Calculus, 4', 'Calculus', 4],
  ])('accepts the code in "%s"', (line, title, credits) => {
    expect(read(line)).toMatchObject({ title, credits });
  });

  it('reads unusual codes in a prerequisite list', () => {
    const result = parsePastedCourses(
      '15-122\nCS 100\n15-213 | Systems | 12 | needs CS 100, 15-122',
      new Date('2026-12-25'),
    );
    if (!result.ok) throw new Error(result.errors.join(' '));
    expect(result.audit.edges.map((edge) => edge.from).sort()).toEqual(['15-122', 'CS 100']);
    expect(result.warnings).toEqual([]);
  });

  it('does not take a title or a year heading for part of a code', () => {
    expect(read('CS 201-Intro')).toMatchObject({ title: 'Intro' });
    for (const heading of ['2026-2027', '2026-27', 'Fall-2026', 'Spring 2027', '3-D Design']) {
      const result = parsePastedCourses(`${heading}\nCS 100`, new Date('2026-12-25'));
      if (!result.ok) throw new Error(result.errors.join(' '));
      expect(result.audit.courses.map((course) => course.id)).toEqual(['CS 100']);
      expect(result.warnings).toHaveLength(1);
    }
  });
});
