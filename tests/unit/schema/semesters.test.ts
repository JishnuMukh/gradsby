import { describe, expect, it } from 'vitest';
import {
  addCourse,
  type Course,
  carryOverEdits,
  correctCourse,
  creditsLeft,
  type DegreeAudit,
  remainingCourses,
  removeCourse,
  withElectives,
} from '../../../src/core/schema';

/** Small seeded generator, so a failure can be repeated from its seed. */
function randomFrom(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((state / 2_147_483_648) * below);
  };
}

const REQUIRED = 120;

/** What a school would report for a student who has finished `earned` credits. */
function report(earned: number, needed: readonly string[]): DegreeAudit {
  return {
    schemaVersion: 1,
    id: `read-${earned}`,
    source: 'degree-works',
    schoolName: '',
    program: '',
    creditsRequired: REQUIRED,
    creditsEarned: earned,
    creditsInProgress: 0,
    creditsRead: {
      listed: earned,
      inProgress: 0,
      unlisted: REQUIRED - earned - 3 * needed.length,
    },
    blocks: [],
    courses: needed.map(
      (id): Course => ({
        id,
        code: id,
        title: '',
        credits: 3,
        status: 'remaining',
        offered: ['Spring', 'Summer', 'Fall'],
        blockId: 'major',
        placeholder: false,
      }),
    ),
    edges: [],
    startTerm: { year: 2027, season: 'Spring' },
    createdAt: '2026-12-26T00:00:00.000Z',
  };
}

describe('a student who marks progress between reads', () => {
  it('ends each term with the credits the school reports, whatever was marked before', () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const random = randomFrom(seed);
      let needed = ['CS 1', 'CS 2', 'CS 3', 'CS 4', 'CS 5', 'CS 6'];
      let earned = 60 + 3 * random(8);
      let audit = withElectives(report(earned, needed));
      for (let term = 0; term < 4; term += 1) {
        for (let edit = random(5); edit > 0; edit -= 1) {
          const list = remainingCourses(audit);
          const pick = list[random(list.length)];
          if (!pick) break;
          const status = random(2) === 0 ? 'in-progress' : 'completed';
          audit = correctCourse(audit, pick.id, { status });
        }
        // The student passes everything marked, and the school then counts each of those credits.
        const passed = audit.courses.filter((course) => course.status !== 'remaining');
        earned += passed.length * 3;
        needed = needed.filter((id) => !passed.some((course) => course.id === id));
        const next = report(earned, needed);
        audit = carryOverEdits(audit, next);
        expect(creditsLeft(audit), `seed ${seed}, term ${term}`).toBe(creditsLeft(next));
      }
    }
  });
});

describe('adding and removing', () => {
  it('returns to the same totals when a course is added and taken out again', () => {
    const start = withElectives(report(90, ['CS 1', 'CS 2']));
    const added = addCourse(start, { code: 'ART 101', title: '', credits: 3 });
    const back = removeCourse(added, 'ART 101');
    expect(creditsLeft(back)).toBe(creditsLeft(start));
    expect(remainingCourses(back)).toHaveLength(remainingCourses(start).length);
  });
});
