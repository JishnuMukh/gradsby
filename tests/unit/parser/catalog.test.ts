import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAudit, readCourseReply } from '../../../src/core/parser';
import {
  buildRule,
  describeRule,
  type PrereqRule,
  type Standing,
  settleRule,
} from '../../../src/core/parser/prereq-rule';
import { courseReply, NO_COURSE, REPLIES } from '../../fixtures/course-replies';

const NOW = new Date('2026-12-25T12:00:00Z');
const FIXTURE = readFileSync('tests/fixtures/requirement-table.html', 'utf8');

function ruleOf(text: string): PrereqRule {
  const rule = readCourseReply(courseReply('XX 900', 'Test', '3', text), 'XX 900')?.prerequisites;
  if (!rule || rule === 'unreadable') throw new Error(`No rule in "${text}"`);
  return rule;
}

/** `taken` and `planned` list codes. Every other code is absent. */
function settle(text: string, taken: string[], planned: string[], unsure: string[] = []) {
  const standing = (code: string): Standing =>
    taken.includes(code)
      ? 'taken'
      : planned.includes(code)
        ? 'planned'
        : unsure.includes(code)
          ? 'unsure'
          : 'absent';
  const { met, links, missing, choices, conditions } = settleRule(ruleOf(text), standing);
  return {
    met,
    links: links.map((link) => link.code),
    missing: missing.map(describeRule),
    choices: choices.map((choice) => describeRule(choice.rule)),
    conditions,
  };
}

const QUIET = { met: false, links: [], missing: [], choices: [], conditions: [] };

describe('prerequisite rules', () => {
  it('links the one option that is in the plan', () => {
    expect(settle('AA 100 / O BB 100', [], ['BB 100'])).toEqual({ ...QUIET, links: ['BB 100'] });
  });

  it('asks for nothing when one option is taken', () => {
    expect(settle('AA 100 / O BB 100', ['AA 100'], ['BB 100'])).toEqual({ ...QUIET, met: true });
  });

  it('reports a part the audit cannot meet, and still links the rest', () => {
    expect(settle('( AA 100 / O BB 100 ) / A CC 100', [], ['CC 100'])).toEqual({
      ...QUIET,
      links: ['CC 100'],
      missing: ['AA 100 or BB 100'],
    });
  });

  it('leaves a real choice to the student', () => {
    expect(settle('AA 100 / O BB 100', [], ['AA 100', 'BB 100'])).toEqual({
      ...QUIET,
      choices: ['AA 100 or BB 100'],
    });
  });

  it('settles a choice when another part already requires one of its options', () => {
    expect(settle('( AA 100 / O BB 100 ) / A BB 100', [], ['AA 100', 'BB 100']).choices).toEqual(
      [],
    );
  });

  it('never links half of an option', () => {
    expect(settle('( AA 100 / A BB 100 ) / O CC 100', [], ['AA 100'])).toEqual({
      ...QUIET,
      missing: ['(AA 100 and BB 100) or CC 100'],
    });
  });

  it('keeps milestones apart from courses', () => {
    expect(settle('@GER200 / A AA 100', ['AA 100'], [])).toEqual({
      ...QUIET,
      conditions: ['GER200'],
    });
    expect(settle('@PLACED / O AA 100', [], ['AA 100']).links).toEqual(['AA 100']);
  });

  it('does not call a course missing while its grade is an open question', () => {
    expect(settle('AA 100 / O BB 100', [], [], ['AA 100'])).toEqual(QUIET);
  });

  it('binds "and" tighter than "or" without brackets', () => {
    expect(describeRule(ruleOf('AA 1 / O BB 2 / A CC 3'))).toBe('AA 1 or (BB 2 and CC 3)');
  });

  it('shortens a long list', () => {
    const many = Array.from({ length: 9 }, (_, n) => `${n ? 'O ' : ''}AA 10${n}`).join(' / ');
    expect(describeRule(ruleOf(many))).toBe('AA 100, AA 101, AA 102, AA 103, AA 104 or 4 others');
  });

  it.each([
    [[{ connector: '', open: '(', close: '' }]],
    [[{ connector: '', open: '', close: ')' }]],
    [
      [
        { connector: '', open: '', close: '' },
        { connector: '', open: '', close: '' },
      ],
    ],
  ])('refuses rows that do not form a rule', (rows) => {
    const rule: PrereqRule = { kind: 'course', code: 'AA 1', sameTerm: false };
    expect(buildRule(rows.map((row) => ({ ...row, rule })))).toBeNull();
  });
});

describe('course replies', () => {
  it('reads a course, and leaves a credit range open', () => {
    expect(readCourseReply(courseReply('AA 100', 'Topics', '1.5'), 'AA 100')).toEqual({
      title: 'Topics',
      credits: 1.5,
      prerequisites: null,
    });
    expect(readCourseReply(courseReply('AA 100', 'Topics', '1', '', '4'), 'AA 100')?.credits).toBe(
      null,
    );
  });

  it.each([
    null,
    'Sign in',
    { courseInformation: null },
    NO_COURSE,
    courseReply('AA 101', 'Another course', '3'),
  ])('ignores a reply that is not about the course', (reply) => {
    expect(readCourseReply(reply, 'AA 100')).toBeNull();
  });

  it('marks a rule with an unknown part as unreadable instead of dropping the part', () => {
    const reply = courseReply('AA 100', 'Topics', '3', 'BB 100');
    reply.courseInformation.courses[0]?.prerequisites.push({ connector: 'A' });
    expect(readCourseReply(reply, 'AA 100')?.prerequisites).toBe('unreadable');
  });
});

describe('an audit read with course details', () => {
  const courses = new Map(
    Object.entries(REPLIES).flatMap(([code, reply]) => {
      const details = readCourseReply(reply, code);
      return details ? [[code, details] as const] : [];
    }),
  );
  const result = parseAudit(new DOMParser().parseFromString(FIXTURE, 'text/html'), NOW, {
    courses,
    missed: ['STAT 230'],
  });
  if (!result.ok) throw new Error(result.errors.join(' '));
  const { audit, warnings } = result;
  const course = (id: string) => audit.courses.find((entry) => entry.id === id);

  it('uses the real credits and title, and counts them in the totals', () => {
    expect(course('MAPS 310')).toMatchObject({ title: 'Coastal Mapping I', credits: 4 });
    expect(course('MAPS 220')).toMatchObject({ credits: 1 });
    // 41 still needed, less 3 + 4 + 1 + 3 + 3 + 3 + 21.
    expect(audit.creditsRead?.unlisted).toBe(3);
    // Left to assume: one course with no answer, and two open choices.
    expect(warnings.join(' ')).toContain('no credit value for 3 remaining classes');
  });

  it('links prerequisites that are in the plan', () => {
    expect(audit.edges).toEqual([
      { from: 'MAPS 220', to: 'MAPS 310', kind: 'prereq', source: 'audit' },
      { from: 'STAT 230', to: 'MAPS 330', kind: 'coreq', source: 'audit' },
    ]);
  });

  it('puts what the plan cannot meet first, then what it could not check', () => {
    expect(audit.notes?.[0]).toBe(
      'MAPS 220 needs MAPS 120 or MAPS 121, which your audit does not show. Ask your advisor how you will meet it.',
    );
    expect(warnings.join(' ')).toContain(
      'MAPS 330: Degree Works also lists a placement or milestone',
    );
    expect(warnings.join(' ')).toContain('no details for STAT 230');
  });
});

describe('a long audit', () => {
  it('keeps every note short enough to save', () => {
    const long = Array.from(
      { length: 9 },
      (_, n) => `${n ? 'O ' : ''}( LONGSUBJ 10${n}A / A OTHERSUB 20${n}B )`,
    ).join(' / ');
    const courses = new Map(
      ['MAPS 310', 'MAPS 220', 'MAPS 330'].flatMap((code) => {
        const details = readCourseReply(courseReply(code, 'T'.repeat(500), '3', long), code);
        return details ? [[code, details] as const] : [];
      }),
    );
    const doc = new DOMParser().parseFromString(FIXTURE, 'text/html');
    expect(parseAudit(doc, NOW, { courses, missed: [] }).ok).toBe(true);
  });
});
