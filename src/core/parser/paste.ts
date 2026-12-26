import { type Course, type PrereqEdge, type Season, SeasonSchema } from '../schema';
import { finishAudit, sumCredits } from './build-audit';
import { normalizeCode, parseCourseSpec, typedCode } from './codes';
import { resolveEdges } from './prereqs';
import { parseSeasons } from './terms';
import { clean } from './text';
import type { ParseResult } from './types';

const DEFAULT_CREDITS = 3;
const MAX_LINES = 200;
const BLOCK_ID = 'pasted-courses';
const NEEDS = /^(?:needs?|requires?|after|pre-?req(?:uisite)?s?)\b\s*:?\s*/i;
const WITH = /^(?:with|co-?req(?:uisite)?s?)\b\s*:?\s*/i;
const SEASONS_ONLY = /^(?:(?:spring|summer|fall|autumn|winter|and|or|only)[\s,/&]*)+$/i;
const CREDITS = /^(\d{1,2}(?:\.\d+)?)\s*(?:cr|credits?|hours?|units?)?\.?$/i;

interface Line {
  course: Course;
  edges: PrereqEdge[];
  warnings: string[];
}

/** Turns `CS 201 Data Structures` into a code and a title when no separator was typed. */
function splitFields(text: string): string[] {
  const fields = text.split(/\s*[|\t]\s*/).map(clean);
  const [first = '', ...rest] = fields;
  if (typedCode(first)) return fields;
  const comma = first.indexOf(',');
  const beforeComma = comma > 0 ? typedCode(first.slice(0, comma)) : null;
  if (beforeComma) return [beforeComma, ...splitAtCommas(first.slice(comma + 1)), ...rest];
  const lead =
    /^([A-Za-z&]{1,8}(?:\s[A-Za-z&]{1,3})?[\s-]?\d[0-9A-Za-z]{1,6})(?:\s*[,:–-]\s*|\s+)(.+)$/.exec(
      first,
    );
  if (!lead?.[1] || !lead[2]) return fields;
  return [lead[1], ...(rest.length > 0 ? [lead[2]] : splitAtCommas(lead[2])), ...rest];
}

/** Reads `Reading, Writing, 3, needs CS 101, CS 102`, where a comma can also belong to a field. */
function splitAtCommas(text: string): string[] {
  const fields: string[] = [];
  let inList = false;
  for (const part of text.split(',').map(clean)) {
    const startsList = NEEDS.test(part) || WITH.test(part);
    const standsAlone = startsList || CREDITS.test(part) || SEASONS_ONLY.test(part);
    const continues: boolean = inList ? typedCode(part) !== null : !standsAlone;
    if (fields.length > 0 && continues && !standsAlone) {
      const joinTo = inList ? fields.length - 1 : 0;
      fields[joinTo] = `${fields[joinTo]}, ${part}`;
    } else fields.push(part);
    inList = startsList || (inList && continues);
  }
  return fields;
}

function readLine(text: string, number: number): Line | string {
  const [first = '', ...rest] = splitFields(text);
  const code = typedCode(first);
  if (!code)
    return `Line ${number}: no course code such as CS 201 at the start, so it was skipped.`;

  const warnings: string[] = [];
  const edges: PrereqEdge[] = [];
  let title = '';
  let credits: number | null = null;
  let offered: Season[] = [];

  const addEdges = (list: string, kind: PrereqEdge['kind']): void => {
    // Taken out first, because `15-122` would otherwise read as number 15 of the subject before it.
    const unusual = list
      .split(/\s*[,;]\s*|\s+(?:and|or)\s+/i)
      .map((part) => (normalizeCode(part) ? null : typedCode(part)))
      .filter((part) => part !== null);
    const rest = unusual.reduce((text, part) => text.replace(part, ''), list.toUpperCase());
    const spec = parseCourseSpec(rest);
    const specific = spec.options.filter((option) => option.specific).map(({ code }) => code);
    const needed = [...unusual, ...specific];
    if (spec.joiner === 'or' && unusual.length + spec.options.length > 1) {
      warnings.push(`Line ${number}: "or" between prerequisites is read as needing all of them.`);
    }
    if (needed.length === 0)
      warnings.push(`Line ${number}: no course codes in the prerequisite list.`);
    for (const from of needed) {
      edges.push({ from, to: code, kind, source: 'user' });
    }
  };

  for (const field of rest) {
    const creditMatch = CREDITS.exec(field);
    if (field === '') continue;
    if (NEEDS.test(field)) addEdges(field.replace(NEEDS, ''), 'prereq');
    else if (WITH.test(field)) addEdges(field.replace(WITH, ''), 'coreq');
    else if (creditMatch && credits === null) credits = Number(creditMatch[1]);
    else if (SEASONS_ONLY.test(field)) offered = [...new Set([...offered, ...parseSeasons(field)])];
    else if (title === '') title = field.slice(0, 200);
    else
      warnings.push(`Line ${number}: "${field.slice(0, 40)}" was not understood and was ignored.`);
  }
  if (credits !== null && credits > 30) {
    warnings.push(
      `Line ${number}: ${credits} credits is too many for one course, so ${DEFAULT_CREDITS} was used.`,
    );
    credits = null;
  }

  return {
    course: {
      id: code,
      code,
      title,
      credits: credits ?? DEFAULT_CREDITS,
      status: 'remaining',
      offered: offered.length > 0 ? offered : [...SeasonSchema.options],
      blockId: BLOCK_ID,
      placeholder: false,
    },
    edges,
    warnings,
  };
}

/**
 * Reads one course per line: `CS 201 | Data Structures | 4 | needs CS 101, MATH 120 | Fall`.
 * Only the code is required. Fields after it may come in any order.
 */
export function parsePastedCourses(text: string, now: Date, creditsEarned = 0): ParseResult {
  const warnings: string[] = [];
  const courses = new Map<string, Course>();
  const edges: PrereqEdge[] = [];
  const lines = text.split(/\r?\n/);

  for (const [index, raw] of lines.entries()) {
    if (raw.trim() === '') continue;
    if (courses.size >= MAX_LINES) {
      warnings.push(`Only the first ${MAX_LINES} courses were read.`);
      break;
    }
    const line = readLine(raw.trim(), index + 1);
    if (typeof line === 'string') {
      warnings.push(line);
      continue;
    }
    warnings.push(...line.warnings);
    if (courses.has(line.course.id)) {
      warnings.push(
        `Line ${index + 1}: ${line.course.code} was already listed, so it was skipped.`,
      );
      continue;
    }
    courses.set(line.course.id, line.course);
    edges.push(...line.edges);
  }

  if (courses.size === 0) {
    return {
      ok: false,
      errors: ['No courses were found. Start each line with a code such as CS 201.', ...warnings],
    };
  }

  const resolved = resolveEdges(edges, (id) => courses.has(id));
  for (const edge of resolved.dropped) {
    warnings.push(
      edge.from === edge.to
        ? `${edge.to} cannot be its own prerequisite.`
        : `${edge.to} needs ${edge.from}, which is not in the list. It is treated as already taken.`,
    );
  }
  const list = [...courses.values()];
  const total = sumCredits(list, 'remaining');
  return finishAudit(
    {
      source: 'manual',
      schoolName: '',
      program: '',
      creditsRequired: creditsEarned + total,
      creditsEarned,
      creditsInProgress: 0,
      blocks: [{ id: BLOCK_ID, title: 'Pasted courses', creditsRequired: total }],
      courses: list,
      edges: resolved.edges,
      totalIsSum: true,
    },
    now,
    warnings,
  );
}
