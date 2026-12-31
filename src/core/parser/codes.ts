import { clean } from './text';

/** Courses taken through a partner school can post as `R512 201`, with digits in the subject. */
export const SUBJECT = '(?:[A-Z]\\d{3}(?=\\s)|[A-Z][A-Z&]{0,7}(?:\\s[A-Z&]{1,3})?)';
const NUMBER = '[A-Z]?\\d[0-9A-Z]{0,6}';
const SEASON_SUBJECT = /^(?:SPRING|SUMMER|FALL|AUTUMN|WINTER)$/;
const EXACT = new RegExp(`^(${SUBJECT})[\\s-]*(${NUMBER})\\*?$`);
const ANYWHERE = new RegExp(`\\b(${SUBJECT})[\\s-]+(\\d[0-9A-Z]{1,6})\\b`, 'g');
/** Transfer credit often posts under a placeholder number such as `HIST 1XX` or `ARTS ELEC`. */
const TRANSFER_CODE = /^([A-Z][A-Z&]{1,7}) ([0-9A-Z*.@-]{2,7})$/;
const TOKEN = new RegExp(
  `^(?:(${SUBJECT}|@)\\s+)?([A-Z]?\\d[0-9A-Z@]*(?::[A-Z]?\\d[0-9A-Z]*)?|@)(\\*)?(?=$|[\\s(–-])`,
);

export interface CourseOption {
  /** Display form with the subject filled in, for example `CS 3@` or `MATH 2000:2999`. */
  code: string;
  subject: string;
  /** False for `@` wildcards and number ranges. */
  specific: boolean;
  /** Degree Works marks courses that have prerequisites with an asterisk. */
  starred: boolean;
}

export interface CourseSpec {
  options: CourseOption[];
  joiner: 'or' | 'and';
  attribute: string | null;
  except: string | null;
}

export function normalizeCode(text: string): string | null {
  const match = EXACT.exec(clean(text).toUpperCase());
  // `Fall 2026` has the same shape as a course code.
  if (!match?.[1] || SEASON_SUBJECT.test(match[1])) return null;
  return `${match[1]} ${match[2]}`;
}

const LOOSE_NUMBER = '[A-Z]?\\d+[A-Z]{0,2}';
/** Some schools write `15-213`, `6.0001` or `CIS*2020`. Every part needs a digit, so `101-Intro` is out. */
const UNUSUAL = new RegExp(
  `^(?:([A-Z&]{1,8})[.*-]${LOOSE_NUMBER}|${LOOSE_NUMBER}[.*-]${LOOSE_NUMBER})(?:[.*-]${LOOSE_NUMBER})*$`,
);
const YEARS = /^(?:19|20)\d\d-(?:19|20)?\d\d$/;

/** Accepts more than `normalizeCode`. Only for text a person typed as a code. */
export function typedCode(text: string): string | null {
  const code = clean(text).toUpperCase();
  const usual = normalizeCode(code);
  if (usual || code.length > 20 || YEARS.test(code)) return usual;
  const match = UNUSUAL.exec(code);
  return match && !SEASON_SUBJECT.test(match[1] ?? '') ? code : null;
}

/** Audits print codes in capitals, which separates `CS 101` from `Area 2`. */
export function isPrintedCode(text: string): boolean {
  return text === text.toUpperCase() && normalizeCode(text) !== null;
}

/** Looser than `normalizeCode`. Only for a cell already known to be the course column. */
export function normalizeCellCode(text: string): string | null {
  const cell = clean(text);
  if (cell !== cell.toUpperCase()) return null;
  return normalizeCode(cell) ?? (TRANSFER_CODE.test(cell) ? cell : null);
}

export function findCodes(text: string): string[] {
  const codes = [...text.matchAll(ANYWHERE)].map((match) => `${match[1]} ${match[2]}`);
  return [...new Set(codes)];
}

/**
 * Reads `MATH 2630 or 2637 or STAT 3@ Except STAT 3010`. A bare number inherits the subject
 * before it, which is how Degree Works shortens lists.
 */
export function parseCourseSpec(text: string): CourseSpec {
  const attribute =
    /\bwith\s+(?:attributes?\s*=?\s*)?(.+?)(?=\s+except\b|$)/i.exec(text)?.[1] ?? null;
  const body = text.replace(/\s+except\b.*$/i, '').replace(/\s+with\s.*$/i, '');
  const options = new Map<string, CourseOption>();
  let subject: string | null = null;
  for (const raw of body.split(/\s+(?:or|and)\s+|\s*[,;]\s*(?:(?:or|and)\s+)?/i)) {
    const match = TOKEN.exec(clean(raw.replace(/^[(\s]+|[)\s.]+$/g, '')));
    if (!match) continue;
    subject = match[1] ?? subject;
    const number = match[2];
    if (!subject || !number) continue;
    const code = `${subject} ${number}`;
    options.set(code, {
      code,
      subject,
      specific: !/[@:]/.test(code),
      starred: match[3] === '*',
    });
  }
  return {
    options: [...options.values()],
    joiner: /\sor\s/i.test(body) ? 'or' : 'and',
    attribute: attribute ? clean(attribute) : null,
    except: /\bexcept\s+(.+)$/i.exec(text)?.[1]?.trim() ?? null,
  };
}

/** Some requirements accept hundreds of courses. The audit has the full list. */
const MOST_NAMED = 8;
const NAMED_OF_MANY = 4;

export function describeOptions(spec: CourseSpec): string {
  const total = spec.options.length;
  const named = total > MOST_NAMED ? spec.options.slice(0, NAMED_OF_MANY) : spec.options;
  const codes = named.map(({ code }) =>
    code === '@ @' ? 'Any course' : code.replace(/^@ /, 'Any '),
  );
  if (named.length < total) codes.push(`${total - named.length} others listed in the audit`);
  const last = codes.pop();
  const list = codes.length > 0 ? `${codes.join(', ')} or ${last}` : (last ?? 'Any course');
  const attribute = spec.attribute ? ` with attribute ${spec.attribute}` : '';
  return `${list}${attribute}${spec.except ? ` except ${spec.except}` : ''}`;
}
