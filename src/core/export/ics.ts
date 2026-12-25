import type { DegreeAudit, PlanScenario, Season, Term } from '../schema';
import { graduationLabel, termKey, termLabel } from '../schema';

const MAX_LINE_OCTETS = 75;
const CHECK_REGISTRAR = "Approximate date. Check the registrar's calendar.";

interface MonthDay {
  /** Added to the term's own year. */
  yearOffset: number;
  month: number;
  day: number;
}

/** Typical registration openings. Actual dates vary by school and class standing. */
const REGISTRATION: Record<Season, MonthDay> = {
  Spring: { yearOffset: -1, month: 11, day: 1 },
  Summer: { yearOffset: 0, month: 3, day: 15 },
  Fall: { yearOffset: 0, month: 4, day: 1 },
};

const GRADUATION: Record<Season, MonthDay> = {
  Spring: { yearOffset: 0, month: 5, day: 15 },
  Summer: { yearOffset: 0, month: 8, day: 15 },
  Fall: { yearOffset: 0, month: 12, day: 15 },
};

/** RFC 5545 calendar with a registration reminder per term and a graduation milestone. */
export function planToIcs(audit: DegreeAudit, scenario: PlanScenario, now: Date): string {
  const stamp = `${now.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
  const uidPrefix = `${audit.id}-${scenario.id}`.replace(/[^A-Za-z0-9-]/g, '_');
  const event = (uid: string, date: string, summary: string, description: string): string[] => [
    'BEGIN:VEVENT',
    `UID:${uidPrefix}-${uid}@ledgerpath`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${date}`,
    `SUMMARY:${escapeText(`${summary} (approximate, check the registrar's calendar)`)}`,
    `DESCRIPTION:${escapeText(`${CHECK_REGISTRAR}\n${description}`)}`,
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
  ];

  const planned = scenario.terms.filter((entry) => entry.courseIds.length > 0);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LedgerPath//Degree Plan//EN',
    'CALSCALE:GREGORIAN',
    ...planned.flatMap(({ term, courseIds }) =>
      event(
        `${termKey(term)}-registration`,
        dateFor(term, REGISTRATION),
        `Register for ${termLabel(term)}`,
        courseList(audit, scenario, term, courseIds),
      ),
    ),
  ];
  const last = planned.at(-1)?.term;
  if (last) {
    const missing = scenario.unplaced.length;
    lines.push(
      ...event(
        'graduation',
        dateFor(last, GRADUATION),
        `Planned graduation, ${graduationLabel(last)}`,
        missing === 0
          ? audit.program
          : `${audit.program}\nCourses not placed in this plan yet: ${missing}`,
      ),
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map((line) => `${foldLine(line)}\r\n`).join('');
}

function courseList(
  audit: DegreeAudit,
  scenario: PlanScenario,
  term: Term,
  courseIds: readonly string[],
): string {
  return courseIds
    .map((id) => {
      const course = audit.courses.find((candidate) => candidate.id === id);
      const isAway = term.season === 'Summer' && scenario.communityCollegeIds.includes(id);
      const name = course ? `${course.code} ${course.title} (${course.credits} cr)` : id;
      return isAway ? `${name}, community college` : name;
    })
    .join('\n');
}

function dateFor(term: Term, dates: Record<Season, MonthDay>): string {
  const { yearOffset, month, day } = dates[term.season];
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${term.year + yearOffset}${pad(month)}${pad(day)}`;
}

/** RFC 5545 section 3.3.11. Other control characters are not allowed in TEXT values. */
function escapeText(text: string): string {
  return text
    .replace(/[\\;,]/g, (character) => `\\${character}`)
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/\p{Cc}/gu, ' ');
}

/** RFC 5545 section 3.1. Splits between code points, never inside a UTF-8 sequence. */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  let folded = '';
  let octets = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (octets + size > MAX_LINE_OCTETS) {
      folded += '\r\n ';
      octets = 1;
    }
    folded += character;
    octets += size;
  }
  return folded;
}
