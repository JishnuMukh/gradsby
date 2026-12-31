import { z } from 'zod';
import { normalizeCode } from './codes';
import { buildRule, type PrereqRule, type RuleRow } from './prereq-rule';
import { clean } from './text';

/** What the school says about one course a student still needs. */
export interface CourseDetails {
  title: string;
  /** Null when the course can be taken for a range of credits. */
  credits: number | null;
  /** Null when the course has none. */
  prerequisites: PrereqRule | 'unreadable' | null;
}

export interface Catalog {
  courses: ReadonlyMap<string, CourseDetails>;
  /** Courses that were asked about without a usable answer. */
  missed: readonly string[];
}

const text = z
  .union([z.string(), z.number()])
  .nullish()
  .transform((value) => clean(String(value ?? '')));

const RowSchema = z.object({
  connector: text,
  leftParenthesis: text,
  rightParenthesis: text,
  subjectCodePrerequisite: text,
  courseNumberPrerequisite: text,
  /** Spelled this way by Degree Works. */
  tescCode: text,
  concurrencyIndicator: text,
});

const ReplySchema = z.object({
  courseInformation: z.object({
    courses: z.array(
      z.object({
        subjectCode: text,
        courseNumber: text,
        title: text,
        creditHourLow: text,
        creditHourHigh: text,
        prerequisites: z.array(RowSchema).nullish(),
      }),
    ),
  }),
});

function toRuleRow(row: z.infer<typeof RowSchema>): RuleRow | null {
  const code = normalizeCode(`${row.subjectCodePrerequisite} ${row.courseNumberPrerequisite}`);
  const rule: PrereqRule | null = code
    ? { kind: 'course', code, sameTerm: /^Y/i.test(row.concurrencyIndicator) }
    : row.tescCode
      ? { kind: 'condition', name: row.tescCode.slice(0, 20) }
      : null;
  if (!rule) return null;
  return { connector: row.connector, open: row.leftParenthesis, rule, close: row.rightParenthesis };
}

function readPrerequisites(
  rows: readonly z.infer<typeof RowSchema>[],
): CourseDetails['prerequisites'] {
  if (rows.length === 0) return null;
  const readable = rows.map(toRuleRow).filter((row) => row !== null);
  // Leaving a row out would change what the rule means.
  return (readable.length === rows.length && buildRule(readable)) || 'unreadable';
}

function readCredits(low: string, high: string): number | null {
  const credits = Number(low);
  const isRange = high !== '' && Number(high) !== 0 && Number(high) !== credits;
  return low === '' || isRange || !(credits >= 0 && credits <= 30) ? null : credits;
}

/** Reads the reply Degree Works gives its own page when a student clicks a course. */
export function readCourseReply(reply: unknown, code: string): CourseDetails | null {
  const parsed = ReplySchema.safeParse(reply);
  if (!parsed.success) return null;
  const matches = parsed.data.courseInformation.courses
    .filter((course) => normalizeCode(`${course.subjectCode} ${course.courseNumber}`) === code)
    .map(
      (course): CourseDetails => ({
        title: course.title.slice(0, 160),
        credits: readCredits(course.creditHourLow, course.creditHourHigh),
        prerequisites: readPrerequisites(course.prerequisites ?? []),
      }),
    );
  const [first, ...others] = matches;
  // Two different versions of a course leave no way to tell which one applies.
  if (!first || others.some((other) => JSON.stringify(other) !== JSON.stringify(first)))
    return null;
  return first;
}
