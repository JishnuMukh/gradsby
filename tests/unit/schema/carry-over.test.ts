import { describe, expect, it } from 'vitest';
import { parseAudit } from '../../../src/core/parser';
import { sampleAudit } from '../../../src/core/sample';
import {
  addCourse,
  answerUnclear,
  carryOverEdits,
  correctCourse,
  creditsLeft,
  creditsWith,
  type DegreeAudit,
  DegreeAuditSchema,
  type PrereqEdge,
  removeCourse,
  replacesOtherWork,
  surplusCredits,
  unlistedCredits,
  withElectives,
} from '../../../src/core/schema';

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
    const waived = { ...saved, removedEdges: [`${edge.from}>${edge.to}`] };
    expect(carryOverEdits(waived, next)).toMatchObject({
      edges: [],
      removedEdges: waived.removedEdges,
    });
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

  it('keeps courses the student added, removed or marked done', () => {
    const added = addCourse(saved, { code: 'ART 101', title: 'Drawing', credits: 3 });
    const removed = removeCourse(added, 'CS 445');
    const edited = correctCourse(removed, 'STAT 301', { status: 'completed' });
    const merged = carryOverEdits(edited, saved);
    const ids = merged.courses.map((course) => course.id);
    expect(ids).toContain('ART 101');
    expect(ids).not.toContain('CS 445');
    expect(merged.courses.find((course) => course.id === 'STAT 301')?.status).toBe('completed');
    expect(merged.creditsEarned).toBe(edited.creditsEarned);
  });

  it('counts electives again instead of dropping them', () => {
    const needsMore = { ...saved, creditsRequired: saved.creditsRequired + 9 };
    const filled = withElectives(needsMore);
    const merged = carryOverEdits(filled, { ...needsMore, creditsEarned: saved.creditsEarned + 3 });
    expect(unlistedCredits(merged)).toBe(0);
    expect(surplusCredits(merged)).toBe(0);
  });

  it('keeps a later start the student chose', () => {
    const startTerm = { year: 2027, season: 'Fall' } as const;
    expect(carryOverEdits({ ...saved, startTerm, startChosen: true }, saved).startTerm).toEqual(
      startTerm,
    );
    expect(carryOverEdits({ ...saved, startTerm }, saved).startTerm).toEqual(saved.startTerm);
  });

  it('ignores the sample', () => {
    expect(carryOverEdits(sampleAudit, saved)).toBe(saved);
    expect(carryOverEdits(null, saved)).toBe(saved);
  });
});

describe('overlapping requirements', () => {
  it('measures credits listed beyond what the degree needs', () => {
    expect(surplusCredits(saved)).toBe(0);
    expect(surplusCredits({ ...saved, creditsRequired: saved.creditsRequired - 12 })).toBe(12);
  });

  it('drops to zero as the extra courses are taken out', () => {
    const size = saved.courses.find((course) => course.id === 'CS 445')?.credits ?? 0;
    const audit = { ...saved, creditsRequired: saved.creditsRequired - size };
    expect(surplusCredits(removeCourse(audit, 'CS 445'))).toBe(0);
  });
});

describe('from one term to the next', () => {
  const read = (earned: number, inProgress = 0): DegreeAudit => {
    const creditsRequired = saved.creditsRequired + 9;
    const unlisted =
      creditsRequired - earned - inProgress - creditsWith(saved.courses, 'remaining');
    return {
      ...saved,
      creditsRequired,
      creditsEarned: earned,
      creditsInProgress: inProgress,
      creditsRead: { listed: earned, inProgress, unlisted },
    };
  };
  const before = withElectives(read(51, 15));

  it('does not count an elective twice once the audit counts the real course', () => {
    const taking = correctCourse(before, 'elective-1', { status: 'in-progress' });
    const next = read(54, 15);
    expect(creditsLeft(carryOverEdits(taking, next))).toBe(creditsLeft(next));
  });

  it('keeps a taken elective while the audit still says the same', () => {
    const taking = correctCourse(before, 'elective-1', { status: 'in-progress' });
    expect(creditsLeft(carryOverEdits(taking, read(51, 15)))).toBe(creditsLeft(taking));
  });

  it('keeps a taken course the student set back to needed, until its reading changes', () => {
    const base = read(51, 15);
    const taken = base.courses.find((course) => course.status === 'completed');
    if (!taken) throw new Error('fixture has no finished course');
    const corrected = correctCourse(base, taken.id, { status: 'remaining' });
    const same = carryOverEdits(corrected, base);
    expect(same.courses.find((course) => course.id === taken.id)?.status).toBe('remaining');
    expect(same.creditsEarned).toBe(corrected.creditsEarned);

    const retaking = {
      ...base,
      courses: base.courses.map((course) =>
        course.id === taken.id ? { ...course, status: 'in-progress' as const } : course,
      ),
    };
    const newer = carryOverEdits(corrected, retaking);
    expect(newer.courses.find((course) => course.id === taken.id)?.status).toBe('in-progress');
    expect(newer.notes?.join(' ')).toContain('your correction was replaced');
  });
});

describe('corrections against a real page', () => {
  const NOW = new Date(2026, 11, 26);
  const readPage = (body: string, applied: number): DegreeAudit => {
    const html = `<main><p>Degree Works</p><h2>Bachelor of Science</h2><p>Credits required: 120</p>
      <p>Credits applied: ${applied}</p>${body}</main>`;
    const result = parseAudit(new DOMParser().parseFromString(html, 'text/html'), NOW);
    if (!result.ok) throw new Error(result.errors.join(' '));
    return result.audit;
  };
  const row = (code: string, grade: string, term: string) =>
    `<table><tr><td>${code}</td><td>Course</td><td>${grade}</td><td>3</td><td>${term}</td></tr></table>`;
  const humanities = (credits: number) =>
    `<p>Humanities</p><p>Still needed:</p><p>${credits} Credits in ARTH 1@ or HIST 1@</p>`;

  it('does not count an open choice twice once the real course is on the audit', () => {
    const first = readPage(humanities(9), 90);
    const slot = first.courses.find((course) => course.placeholder);
    const marked = correctCourse(first, slot?.id ?? '', { status: 'in-progress' });
    expect(creditsLeft(marked)).toBe(27);
    expect(creditsLeft(carryOverEdits(marked, first))).toBe(27);

    const next = readPage(`${row('HIST 101', 'A', 'Fall 2026')}${humanities(6)}`, 93);
    const merged = carryOverEdits(marked, next);
    expect([merged.creditsEarned, merged.creditsInProgress, creditsLeft(merged)]).toEqual([
      93, 0, 27,
    ]);
  });

  it.each([
    ['alone', row('CS 101', 'B', 'Fall 2026')],
    ['beside the first try', row('CS 101', 'D', 'Fall 2025') + row('CS 101', 'B', 'Fall 2026')],
  ])('drops a correction once a retake is listed %s', (_, retake) => {
    const first = readPage(row('CS 101', 'D', 'Fall 2025') + humanities(9), 93);
    const corrected = correctCourse(first, 'CS 101', { status: 'remaining' });
    expect(creditsLeft(carryOverEdits(corrected, first))).toBe(30);

    const merged = carryOverEdits(corrected, readPage(retake + humanities(9), 93));
    expect(merged.courses.find((course) => course.id === 'CS 101')?.status).toBe('completed');
    expect(creditsLeft(merged)).toBe(27);
    expect(merged.notes?.join(' ')).toContain('your correction was replaced');
  });

  it('keeps a mark when only an unrelated course is newly counted', () => {
    const open = `${humanities(9)}<p>Core</p><p>Still needed:</p><p>1 Class in CS 301</p>`;
    const first = readPage(open, 90);
    const slot = first.courses.find((course) => course.placeholder);
    const marked = correctCourse(first, slot?.id ?? '', { status: 'completed' });
    const next = readPage(row('CS 301', 'IP', 'Spring 2027') + humanities(9), 93);
    const merged = carryOverEdits(marked, next);
    expect([merged.creditsEarned, merged.creditsInProgress, creditsLeft(merged)]).toEqual([
      93, 3, 24,
    ]);
  });

  it('settles a mark when another choice in the requirement was marked Not needed', () => {
    const first = readPage(humanities(9), 90);
    const [one, , three] = first.courses.filter((course) => course.placeholder);
    const edited = correctCourse(removeCourse(first, three?.id ?? ''), one?.id ?? '', {
      status: 'in-progress',
    });
    const next = readPage(row('HIST 101', 'B', 'Fall 2026') + humanities(6), 93);
    const merged = carryOverEdits(edited, next);
    expect([merged.creditsEarned, merged.creditsInProgress, creditsLeft(merged)]).toEqual([
      93, 0, 27,
    ]);
  });

  it('settles one mark, not two, when a 4-credit course meets part of a requirement', () => {
    const first = readPage(humanities(12), 90);
    const marked = first.courses
      .filter((course) => course.placeholder)
      .slice(0, 2)
      .reduce((audit, slot) => correctCourse(audit, slot.id, { status: 'in-progress' }), first);
    const four = row('HIST 101', 'B', 'Fall 2026').replace('<td>3</td>', '<td>4</td>');
    const merged = carryOverEdits(marked, readPage(four + humanities(8), 94));
    expect(merged.creditsInProgress).toBe(3);
  });

  it('settles a mark when one course is swapped for another and the totals stay the same', () => {
    const first = readPage(row('CS 200', 'IP', 'Fall 2026') + humanities(9), 93);
    const slot = first.courses.find((course) => course.placeholder);
    const marked = correctCourse(first, slot?.id ?? '', { status: 'in-progress' });
    const next = readPage(row('ARTH 101', 'IP', 'Fall 2026') + humanities(6), 93);
    expect(creditsLeft(carryOverEdits(marked, next))).toBe(creditsLeft(next));
  });

  it('says nothing about a correction when only the terms offered were changed', () => {
    const first = readPage('<p>Core</p><p>Still needed:</p><p>1 Class in CS 301</p>', 90);
    const edited = correctCourse(first, 'CS 301', { offered: ['Fall'] });
    const next = readPage(row('CS 301', 'IP', 'Spring 2027'), 93);
    expect(carryOverEdits(edited, next).notes?.join(' ') ?? '').not.toContain('correction');
  });
});

describe('credit totals with unreadable grades', () => {
  const NOW = new Date(2026, 11, 26);
  const taken = (code: string, grade: string, term: string) =>
    `<tr><td>${code}</td><td>Course</td><td>${grade}</td><td>3</td><td>${term}</td></tr>`;
  const many = (count: number, subject: string, grade: string, term: string) =>
    Array.from({ length: count }, (_, index) => taken(`${subject} ${101 + index}`, grade, term));

  const cases = [0, 1, 2, 3, 4].flatMap((unclear) =>
    [0, 1, 2, 3, 5].flatMap((current) =>
      [true, false].flatMap((passed) =>
        [true, false].map((includesCurrent) => ({ unclear, current, passed, includesCurrent })),
      ),
    ),
  );

  it.each(cases)(
    'ends at the truth for $unclear unreadable, $current current, passed $passed, current included $includesCurrent',
    ({ unclear, current, passed, includesCurrent }) => {
      const earned = 87 + (passed ? unclear * 3 : 0);
      const applied = earned + (includesCurrent ? current * 3 : 0);
      const rows = [
        ...many(29, 'CS', 'A', 'Fall 2024'),
        ...many(unclear, 'HIST', 'WD', 'Fall 2025'),
        ...many(current, 'ART', 'IP', 'Fall 2026'),
      ];
      const html = `<main><p>Degree Works</p><h2>Bachelor of Science</h2>
        <p>Credits required: 120</p><p>Credits applied: ${applied}</p>
        <table>${rows.join('')}</table></main>`;
      const result = parseAudit(new DOMParser().parseFromString(html, 'text/html'), NOW);
      if (!result.ok) throw new Error(result.errors.join(' '));
      const answer = (audit: DegreeAudit) =>
        (audit.unclear ?? []).reduce((next, { id }) => answerUnclear(next, id, passed), audit);
      const answered = answer(result.audit);
      expect([answered.creditsEarned, answered.creditsInProgress]).toEqual([earned, current * 3]);
      const again = carryOverEdits(answered, result.audit);
      expect(again.creditsEarned).toBe(earned);
      expect(again.creditsRead).toEqual(answered.creditsRead);
    },
  );
});

describe('courses with an unreadable grade', () => {
  const withUnclear = (stated: boolean): DegreeAudit => ({
    ...saved,
    creditsRead: {
      listed: saved.creditsEarned,
      inProgress: 0,
      unlisted: 0,
      ...(stated ? { applied: saved.creditsEarned } : {}),
    },
    unclear: [{ id: 'HIST 7', title: 'History', credits: 3, blockId: 'gen-ed' }],
  });

  it.each([true, false])('takes back "Passed" for good, with a stated total %s', (stated) => {
    const audit = withUnclear(stated);
    const passed = answerUnclear(audit, 'HIST 7', true);
    const needed = correctCourse(passed, 'HIST 7', { status: 'remaining' });
    expect(needed.creditsEarned).toBe(audit.creditsEarned);
    const again = carryOverEdits(needed, audit);
    expect(again.creditsEarned).toBe(audit.creditsEarned);
    expect(again.courses.find((course) => course.id === 'HIST 7')?.status).toBe('remaining');
  });

  it('keeps a course the student added after answering "Not passed"', () => {
    const failed = answerUnclear(withUnclear(true), 'HIST 7', false);
    const added = addCourse(failed, { code: 'HIST 7', title: '', credits: 3 });
    const again = carryOverEdits(added, withUnclear(true));
    expect(again.courses.find((course) => course.id === 'HIST 7')?.status).toBe('remaining');
  });

  it('asks again about a later attempt', () => {
    const audit = withUnclear(true);
    const later: DegreeAudit = {
      ...audit,
      unclear: audit.unclear?.map((entry) => ({
        ...entry,
        termTaken: { year: 2026, season: 'Fall' as const },
      })),
    };
    const again = carryOverEdits(answerUnclear(audit, 'HIST 7', false), later);
    expect(again.unclear?.[0]?.passed).toBeUndefined();
  });

  it('adds no credit when the audit total already counts the course', () => {
    const audit = withUnclear(true);
    const passed = answerUnclear(audit, 'HIST 7', true);
    expect(passed.creditsEarned).toBe(audit.creditsEarned);
    expect(passed.courses.find((course) => course.id === 'HIST 7')?.status).toBe('completed');
  });

  it('adds the credit when the total was only added up from courses', () => {
    const audit = withUnclear(false);
    expect(answerUnclear(audit, 'HIST 7', true).creditsEarned).toBe(audit.creditsEarned + 3);
  });

  it('remembers either answer after the next read', () => {
    for (const passed of [true, false]) {
      const audit = withUnclear(true);
      const again = carryOverEdits(answerUnclear(audit, 'HIST 7', passed), audit);
      expect(again.unclear?.[0]?.passed).toBe(passed);
      expect(again.creditsEarned).toBe(audit.creditsEarned);
      expect(again.courses.some((course) => course.id === 'HIST 7')).toBe(passed);
    }
  });
});

it('can always load what an edit saved', () => {
  const large = { ...saved, creditsRequired: 399, creditsEarned: 300, totalIsSum: true };
  const edited = addCourse(large, { code: 'ART 101', title: '', credits: 30 });
  expect(DegreeAuditSchema.safeParse(edited).success).toBe(true);
});

describe('replacesOtherWork', () => {
  const pasted: DegreeAudit = { ...saved, source: 'manual', program: '', schoolName: '' };

  it('is false for a newer read of the same degree, which keeps the edits', () => {
    expect(replacesOtherWork(saved, { ...saved, creditsEarned: 90 })).toBe(false);
  });

  it('is false when nothing but the sample was open', () => {
    expect(replacesOtherWork(null, saved)).toBe(false);
    expect(replacesOtherWork(sampleAudit, saved)).toBe(false);
  });

  it('is true for pasted courses, another degree and another school', () => {
    expect(replacesOtherWork(pasted, saved)).toBe(true);
    expect(replacesOtherWork({ ...saved, program: 'B.A. History' }, saved)).toBe(true);
    expect(replacesOtherWork({ ...saved, schoolName: 'Another College' }, saved)).toBe(true);
  });
});
