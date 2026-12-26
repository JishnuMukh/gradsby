import type { CourseStatus, Term } from '../schema';
import { isPrintedCode, normalizeCellCode } from './codes';
import { parseTerm } from './terms';
import { clean } from './text';

export type Column = 'code' | 'title' | 'grade' | 'credits' | 'term' | 'other';

export interface CourseRow {
  code: string;
  title: string;
  /** Null when the cell was missing or unreadable. */
  credits: number | null;
  status: Exclude<CourseStatus, 'remaining'> | 'not-earned' | 'unclear';
  term: Term | null;
}

export type RowReading =
  { kind: 'course'; row: CourseRow } | { kind: 'malformed' } | { kind: 'none' };

const HEADERS: Record<string, Column> = {
  course: 'code',
  title: 'title',
  grade: 'grade',
  credits: 'credits',
  credit: 'credits',
  hours: 'credits',
  units: 'credits',
  term: 'term',
  semester: 'term',
};
const INLINE_LABEL = /^(course|title|grade|credits?|hours|units|term|semester|repeated)\b\s*:?\s*/i;
const CREDITS = /^(\()?\s*(\d{1,2}(?:\.\d+)?)\s*\)?$/;
const IN_PROGRESS = /^(?:IP|IPR|PR|RG|\*?REGD?|PRE-?REG|ENR|CURR?|--?|—)$/i;
/** Only grades known to earn credit count. Anything else is reported, never assumed. */
const PASSED = /^(?:[A-D][+-]?|P|S|CR|PS|HP|H)[*#]?$/i;
const TRANSFER = /^(?:T|TR|TRF|TCR|TP|T[A-D][+-]?|TR[A-D]|AP|CLEP)$/i;
const NOT_EARNED = /^(?:F|FN|WF|WU|WP|WX|W|NC|NCR|NP|U|UN|I|INC|AU)$/i;
const TITLE_MAX = 160;

/** Returns the column order when a row is a course table header, otherwise null. */
export function readHeader(cells: readonly string[]): Column[] | null {
  const columns = cells.map((cell) => HEADERS[clean(cell).toLowerCase()] ?? 'other');
  const known = columns.filter((column) => column !== 'other').length;
  return columns.includes('code') && known >= 3 ? columns : null;
}

function byInlineLabel(cells: readonly string[]): Map<Column, string> | null {
  const first = cells.find((cell) => cell !== '');
  if (!first || !/^course\b\s*:?\s*\S/i.test(first)) return null;
  const fields = new Map<Column, string>();
  for (const cell of cells) {
    const label = INLINE_LABEL.exec(cell)?.[0] ?? '';
    const column = HEADERS[label.replace(/[:\s]/g, '').toLowerCase()];
    if (column) fields.set(column, cell.slice(label.length));
  }
  return fields.has('code') && fields.size >= 3 ? fields : null;
}

function byColumns(
  cells: readonly string[],
  columns: readonly Column[],
): Map<Column, string> | null {
  if (cells.length < 3 || cells.length > columns.length) return null;
  return new Map(cells.map((cell, index) => [columns[index] ?? 'other', cell]));
}

/** For rows with an extra leading cell or no header: finds the code, then works outward. */
function byPosition(cells: readonly string[]): Map<Column, string> | null {
  const start = cells.findIndex(isPrintedCode);
  if (start === -1) return null;
  const rest = cells.slice(start + 1);
  const termAt = rest.findIndex((cell) => parseTerm(cell) !== null);
  const beforeTerm = termAt === -1 ? rest : rest.slice(0, termAt);
  const creditsAt = beforeTerm.findLastIndex((cell) => CREDITS.test(cell));
  if (termAt === -1 && creditsAt === -1) return null;
  const fields = new Map<Column, string>([
    ['code', cells[start] ?? ''],
    ['title', rest[0] ?? ''],
    ['term', rest[termAt] ?? ''],
    ['credits', beforeTerm[creditsAt] ?? ''],
  ]);
  const gradeAt = creditsAt === -1 ? beforeTerm.length - 1 : creditsAt - 1;
  if (gradeAt > 0) fields.set('grade', beforeTerm[gradeAt] ?? '');
  return fields;
}

function toRow(fields: Map<Column, string>): RowReading {
  const field = (column: Column): string => clean(fields.get(column) ?? '');
  const credits = CREDITS.exec(field('credits'));
  const term = parseTerm(field('term'));
  const code = normalizeCellCode(field('code'));
  if (!code) return credits || term ? { kind: 'malformed' } : { kind: 'none' };
  const grade = field('grade');
  // Degree Works puts parentheses around credits that have not been earned yet.
  const failed = NOT_EARNED.test(grade);
  const inProgress = !failed && (IN_PROGRESS.test(grade) || credits?.[1] === '(');
  return {
    kind: 'course',
    row: {
      code,
      title: field('title').slice(0, TITLE_MAX),
      credits: credits ? Number(credits[2]) : null,
      status: inProgress
        ? 'in-progress'
        : TRANSFER.test(grade)
          ? 'transfer'
          : failed
            ? 'not-earned'
            : PASSED.test(grade)
              ? 'completed'
              : 'unclear',
      term,
    },
  };
}

export function readCourseRow(
  cells: readonly string[],
  columns: readonly Column[] | null,
): RowReading {
  const labelled = byInlineLabel(cells);
  if (labelled) return toRow(labelled);
  const placed = columns && byColumns(cells, columns);
  const reading: RowReading = placed ? toRow(placed) : { kind: 'none' };
  if (reading.kind === 'course') return reading;
  const positional = byPosition(cells);
  return positional ? toRow(positional) : reading;
}
