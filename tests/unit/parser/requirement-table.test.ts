import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAudit } from '../../../src/core/parser';
import { unlistedCredits } from '../../../src/core/schema';

const NOW = new Date('2026-12-25T12:00:00Z');
const FIXTURE = readFileSync('tests/fixtures/requirement-table.html', 'utf8');

function read(html: string) {
  const result = parseAudit(new DOMParser().parseFromString(html, 'text/html'), NOW);
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result;
}

describe('requirements laid out as table rows', () => {
  const { audit, warnings } = read(FIXTURE);
  const course = (id: string) => audit.courses.find((entry) => entry.id === id);
  const titled = (text: string) => audit.courses.filter((entry) => entry.title.includes(text));

  it('reads the degree total without adding courses for it', () => {
    expect(audit).toMatchObject({
      program: 'Bachelor of Arts, Major in Cartography',
      creditsRequired: 60,
      creditsEarned: 10,
      creditsInProgress: 9,
    });
    expect(audit.courses.filter((entry) => entry.blockId.startsWith('bachelor'))).toEqual([]);
    // 41 still needed, less the 39 that the requirements below account for.
    expect(unlistedCredits(audit)).toBe(2);
  });

  it('keeps transfer credit posted under a subject that holds digits', () => {
    expect(course('R512 201')).toMatchObject({ status: 'transfer', credits: 3 });
  });

  it('reads past such a subject in a long list, and says how many choices there are', () => {
    const [choice] = titled('Humanities 300-Level Class');
    expect(choice?.title).toBe(
      'Humanities 300-Level Class: GEOG 301, GEOG 302, GEOG 303, GEOG 304 or 8 others listed in the audit',
    );
  });

  it('takes the credits of an elective requirement from its name', () => {
    const electives = titled('General Electives');
    expect(electives).toHaveLength(7);
    expect(electives[0]).toMatchObject({ code: 'Elective', credits: 3, placeholder: true });
    expect(warnings.join(' ')).toContain('General Electives: the audit names 21 credits');
  });

  it('names a required course after its requirement, unless two courses share it', () => {
    expect(course('MAPS 310')?.title).toBe('Coastal Mapping');
    expect(course('MAPS 330')?.title).toBe('');
    expect(course('STAT 230')?.title).toBe('');
    expect(course('MAPS 201')?.title).toBe('Projections');
  });

  it('quotes a minimum without cutting a word', () => {
    expect(warnings.join(' ')).toContain('must be taken in residence');
    expect(warnings.join(' ')).toContain('no extra course was added');
    expect(warnings.join(' ')).not.toContain('no readable course code');
  });

  it('keeps nothing personal', () => {
    expect(JSON.stringify(audit)).not.toMatch(/Testerson|Faye|000000000|3\.99/);
  });
});

it('still adds free electives when their own block asks for more credits', () => {
  const { audit } = read(
    `<main><p>Degree Works</p><h2>Bachelor of Arts</h2><p>Credits required: 120</p>
     <h2>Free electives</h2><p>Credits required: 12</p><p>Credits applied: 3</p>
     <p>Still needed:</p><p>You still need 9 more credits</p></main>`,
  );
  expect(audit.courses.map((entry) => entry.credits)).toEqual([3, 3, 3]);
});
