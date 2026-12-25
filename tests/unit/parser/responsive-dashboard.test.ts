import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAudit } from '../../../src/core/parser';
import { type DegreeAudit, DegreeAuditSchema } from '../../../src/core/schema';

const NOW = new Date('2026-12-25T12:00:00Z');
const FIXTURE = readFileSync('tests/fixtures/sample-degreeworks.html', 'utf8');

function toDoc(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

function parseOk(html: string): { audit: DegreeAudit; warnings: string[] } {
  const result = parseAudit(toDoc(html), NOW);
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result;
}

/** Minimal page around one block, with the two signals `canParse` looks for. */
function page(body: string): string {
  return `<main><p>Ellucian Degree Works</p><h2>Major in Testing</h2><p>Credits required: 30</p>${body}</main>`;
}

const needed = (text: string, label = 'Choice') =>
  page(`<div><p>${label}</p><div>Still needed:</div><div>${text}</div></div>`);

describe('sample audit', () => {
  const { audit, warnings } = parseOk(FIXTURE);
  const course = (id: string) => audit.courses.find((entry) => entry.id === id);

  it('returns a schema-valid audit with header totals', () => {
    expect(DegreeAuditSchema.safeParse(audit).success).toBe(true);
    expect(audit).toMatchObject({
      source: 'degree-works',
      schoolName: 'Example State University',
      program: 'Bachelor of Science in Computer Science, Major in Computer Science',
      creditsRequired: 120,
      creditsInProgress: 6,
      creditsEarned: 54,
    });
  });

  it('tells completed, transfer and in-progress courses apart', () => {
    expect(course('CS 101')).toMatchObject({
      status: 'completed',
      credits: 4,
      title: 'Introduction to Programming',
      termTaken: { year: 2024, season: 'Fall' },
    });
    expect(course('MATH 120')?.status).toBe('transfer');
    expect(course('ENGL 101')?.status).toBe('transfer');
    expect(course('CS 220')).toMatchObject({ status: 'in-progress', credits: 3 });
    expect(course('CS 230')?.status).toBe('in-progress');
  });

  it('starts planning after the last registered term', () => {
    expect(audit.startTerm).toEqual({ year: 2027, season: 'Fall' });
  });

  it('reads specific remaining courses', () => {
    expect(course('CS 310')).toMatchObject({ status: 'remaining', placeholder: false, credits: 3 });
    expect(course('CS 330')?.credits).toBe(4);
    expect(course('CS 490')?.status).toBe('remaining');
    expect(course('CS 491')?.status).toBe('remaining');
  });

  it('turns lists, wildcards, ranges and attributes into placeholders', () => {
    const titles = audit.courses.filter((entry) => entry.placeholder).map((entry) => entry.title);
    expect(titles).toContain('CS 340, CS 345 or MATH 361');
    expect(titles).toContain('Upper-level electives: CS 4@ except CS 499 (3 of 3)');
    expect(titles).toContain('Statistics: STAT 2000:2999');
    expect(titles).toContain('Any course with attribute HUM (1 of 2)');
  });

  it('lists a course shared by two blocks once', () => {
    expect(audit.courses.filter((entry) => entry.id === 'CS 230')).toHaveLength(1);
    expect(course('CS 230')?.blockId).toBe('major-in-computer-science');
  });

  it('leaves out failed attempts', () => {
    expect(course('PHYS 150')).toBeUndefined();
  });

  it('continues past malformed rows and says so', () => {
    expect(course('CS 240')).toMatchObject({ status: 'completed', credits: 3 });
    const text = warnings.join('\n');
    expect(text).toContain('CS 240 had no readable credit value');
    expect(text).toContain('1 course row had no readable course code');
    expect(text).toContain('A requirement under "General Education" could not be read');
  });

  it('records only prerequisites the page states', () => {
    expect(audit.edges).toEqual([
      { from: 'CS 201', to: 'CS 310', kind: 'prereq', source: 'audit' },
      { from: 'CS 230', to: 'CS 310', kind: 'prereq', source: 'audit' },
    ]);
  });

  it('keeps nothing personal in the audit or the warnings', () => {
    const output = JSON.stringify({ audit, warnings });
    const secrets = [
      'Testerson',
      'Faye',
      'Placeholder, Avery',
      'Avery',
      '000000000',
      '3.99',
      '@example',
    ];
    for (const secret of secrets) {
      expect(FIXTURE).toContain(secret);
      expect(output).not.toContain(secret);
    }
    expect(audit.courses.every((entry) => entry.grade === undefined)).toBe(true);
  });
});

describe('personal data outside the header card', () => {
  it('strips a name that leaks into a heading', () => {
    const { audit } = parseOk(
      `<main><p>Degree Works</p><div><p>Testerson, Faye</p><p>Name</p></div>
       <h2>Degree for Faye Testerson 900000001 faye@example.edu GPA 3.99</h2><p>Credits required: 30</p>
       <p>Still needed:</p><p>1 Class in CS 101</p></main>`,
    );
    expect(audit.blocks[0]?.title).toBe('Degree for');
    expect(JSON.stringify(audit)).not.toMatch(/Faye|900000001|example\.edu|3\.99/);
  });
});

describe('still needed text', () => {
  const remaining = (text: string) =>
    parseOk(needed(text)).audit.courses.map((entry) => [
      entry.code,
      entry.credits,
      entry.placeholder,
    ]);

  it.each([
    ['3 Credits in COMP 5700', [['COMP 5700', 3, false]]],
    ['1 Class in UNIV 4AA0', [['UNIV 4AA0', 3, false]]],
    ['1 Class in C S 311', [['C S 311', 3, false]]],
    ['3 Credits in COMP 5970 or 5130', [['COMP elective', 3, true]]],
    ['4 Credits in @ @', [['Choice', 4, true]]],
    ['3 more credits needed', [['Choice', 3, true]]],
    [
      '1 Class in CS 1@ and 1 Class in MATH 200',
      [
        ['CS elective', 3, true],
        ['MATH 200', 3, false],
      ],
    ],
    [
      'Choose from 1 of the following: 1 Class in CS 1 or 1 Class in CS 2',
      [['CS elective', 3, true]],
    ],
  ])('%s', (text, expected) => {
    expect(remaining(text)).toEqual(expected);
  });

  it('splits a large credit requirement without losing credits', () => {
    const credits = remaining('10 Credits in HIST 3@').map(([, value]) => Number(value));
    expect(credits.reduce((sum, value) => sum + value, 0)).toBe(10);
    expect(Math.max(...credits)).toBeLessThanOrEqual(5);
  });

  it('ignores a pointer to another block', () => {
    const result = parseAudit(toDoc(needed('See Major in Biology section')), NOW);
    expect(result.ok).toBe(false);
  });
});

describe('layout tolerance', () => {
  it('reads course rows built from ARIA roles', () => {
    const cells = ['CS 101', 'Intro', 'A', '3', 'Fall 2024'];
    const { audit } = parseOk(
      page(
        `<div role="row">${cells.map((cell) => `<div role="cell">${cell}</div>`).join('')}</div>`,
      ),
    );
    expect(audit.courses[0]).toMatchObject({ id: 'CS 101', status: 'completed', credits: 3 });
  });

  it('reads course rows with no table semantics at all', () => {
    const cells = ['CS 101', 'Intro', '--', '(3)', 'Fall 2026'];
    const { audit, warnings } = parseOk(
      page(`<div>${cells.map((cell) => `<div>${cell}</div>`).join('')}</div>`),
    );
    expect(audit.courses[0]).toMatchObject({ id: 'CS 101', status: 'in-progress', title: 'Intro' });
    expect(warnings.join(' ')).toContain('does not list prerequisites');
  });

  it('warns when a course is both taken and still needed', () => {
    const { warnings } = parseOk(
      page(`<table><tr><td>CS 101</td><td>Intro</td><td>D</td><td>3</td><td>Fall 2024</td></tr></table>
        <p>Still needed:</p><p>1 Class in CS 101</p>`),
    );
    expect(warnings.join(' ')).toContain('CS 101 is listed both as taken and as still needed');
  });

  it('does not count a stale in-progress term as the future', () => {
    const { audit } = parseOk(
      page(
        '<table><tr><td>CS 101</td><td>Intro</td><td>IP</td><td>(3)</td><td>Fall 2024</td></tr></table>',
      ),
    );
    expect(audit.startTerm).toEqual({ year: 2027, season: 'Spring' });
  });
});

describe('pages that are not audits', () => {
  it.each([
    ['an empty page', ''],
    ['an unrelated page', '<main><h1>Course catalog</h1><p>CS 101 Intro</p></main>'],
    [
      'an audit shell still loading',
      '<main><p>Degree Works</p><p>Credits required: 120</p></main>',
    ],
  ])('reports an error for %s', (_, html) => {
    const result = parseAudit(toDoc(html), NOW);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toBeTruthy();
  });

  it('survives truncated markup at any point', () => {
    for (let end = 0; end < FIXTURE.length; end += 1511) {
      expect(() => parseAudit(toDoc(FIXTURE.slice(0, end)), NOW)).not.toThrow();
    }
  });
});
