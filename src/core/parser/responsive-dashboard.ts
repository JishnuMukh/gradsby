import { type Course, earnedCredits, requirementOf } from '../schema';
import { finishAudit, sumCredits } from './build-audit';
import { normalizeCode } from './codes';
import { CourseBook } from './course-book';
import { DashboardReader } from './dashboard-reader';
import { createRedactor } from './redact';
import { clean, textOf } from './text';
import type { AuditAdapter, ParseResult } from './types';
import { walkAudit } from './walk';

function creditTotal(notes: readonly string[], word: 'required' | 'applied'): number | undefined {
  const text = notes.join(' ');
  const labelled = new RegExp(
    `\\b(?:credits|hours|units)\\s+${word}\\s*:?\\s*(\\d{1,3}(?:\\.\\d+)?)`,
    'i',
  );
  const sentence = /\b(\d{1,3}(?:\.\d+)?)\s+(?:credits|hours|units)\s+(?:are|is)\s+required\b/i;
  const match = labelled.exec(text) ?? (word === 'required' ? sentence.exec(text) : null);
  return match ? Number(match[1]) : undefined;
}

function schoolName(doc: Document): string {
  for (const image of doc.querySelectorAll('img[alt]')) {
    const alt = clean((image.getAttribute('alt') ?? '').replace(/\blogo\b/gi, ''));
    if (/\b(?:university|college|institute)\b/i.test(alt) && alt.length <= 120) return alt;
  }
  const host = doc.location?.hostname ?? '';
  return host.endsWith('.edu') ? host.split('.').slice(-2).join('.') : '';
}

/** Built from requirement headings only, never from the student header. */
function programName(titles: readonly string[]): string {
  const degree = titles.find((title) =>
    /\b(?:bachelor|associate|master|doctor|degree)\b/i.test(title),
  );
  const major = titles.find((title) => /^major\b/i.test(title));
  const parts = [...new Set([degree, major].filter((part) => part !== undefined))];
  // Any other first heading could be the student's name, so it is never used.
  return parts.join(', ').slice(0, 200);
}

function linkTitles(doc: Document, book: CourseBook): void {
  for (const link of doc.querySelectorAll('a[title],button[title]')) {
    const code = normalizeCode(textOf(link));
    const title = clean(link.getAttribute('title') ?? '');
    const isAction = /^(?:open|view|show|click|course (?:info|link|details))/i.test(title);
    if (code && title && !isAction && !title.includes(code))
      book.titles.set(code, title.slice(0, 160));
  }
}

const QUARTERS =
  /\bwinter\s+(?:quarter\s+|term\s+)?\d{4}\b|\b\d{4}\s+winter\b|\bquarter\s+(?:hours|credits|units)\b/i;

function parse(doc: Document, now: Date): ParseResult {
  const redact = createRedactor(doc);
  const book = new CourseBook(redact, now);
  linkTitles(doc, book);
  new DashboardReader(book).read(walkAudit(doc.body));

  const courses = [...book.courses.values()];
  if (courses.length === 0 && !book.hasUnclear) {
    return {
      ok: false,
      errors: [
        'No courses were found on this page. Open the Worksheets tab, wait for the audit to load, then try again.',
      ],
    };
  }

  const used = new Set(courses.map((course) => course.blockId));
  const blocks = book.blocks
    .map(({ notes, ...block }) => ({
      ...block,
      creditsRequired: creditTotal(notes, 'required'),
      creditsApplied: creditTotal(notes, 'applied'),
    }))
    .filter((block) => used.has(block.id) || block.creditsRequired !== undefined);

  const taken = sumCredits(courses, 'completed', 'transfer');
  const inProgress = sumCredits(courses, 'in-progress');
  const remaining = sumCredits(courses, 'remaining');
  // The degree block comes first and carries the largest total.
  const totals = blocks.reduce<(typeof blocks)[number] | undefined>(
    (best, block) => ((block.creditsRequired ?? 0) > (best?.creditsRequired ?? 0) ? block : best),
    undefined,
  );
  const applied = totals?.creditsApplied;
  const earned = earnedCredits({ applied, inProgress }, taken);
  if (QUARTERS.test(textOf(doc.body))) {
    book.warnings.add(
      'This audit lists winter or quarter terms. LedgerPath plans semesters, so its dates and costs will be wrong for a school on quarters.',
    );
  }
  const edges = book.finishEdges();
  const required = totals?.creditsRequired;
  const unlisted =
    required === undefined
      ? 0
      : Math.round((required - earned - inProgress - remaining) * 100) / 100;
  if (required === undefined) {
    book.warnings.add(
      'The audit shows no total credits required, so the total was added up from its courses.',
    );
  } else if (unlisted >= 1) {
    book.addForPopup(
      `${unlisted} credits toward the ${required} required are not tied to a listed requirement. They are probably free electives.`,
    );
  }

  const unclear = book.finishUnclear();
  const warnings = book.finishWarnings();
  return finishAudit(
    {
      source: 'degree-works',
      schoolName: redact(schoolName(doc)),
      program: programName(blocks.map((block) => block.title)),
      creditsRequired: required ?? earned + inProgress + remaining,
      creditsEarned: earned,
      creditsInProgress: inProgress,
      creditsRead: {
        listed: taken,
        inProgress,
        unlisted,
        choices: openChoices(courses),
        ...(applied === undefined ? {} : { applied }),
      },
      blocks,
      courses,
      edges,
      ...(unclear.length > 0 ? { unclear } : {}),
      ...(required === undefined ? { totalIsSum: true } : {}),
    },
    now,
    warnings,
    warnings.filter((warning) => !book.raisedByPlanner.has(warning)),
  );
}

function openChoices(courses: readonly Course[]): Record<string, number> {
  const open: Record<string, number> = {};
  for (const course of courses.filter((entry) => entry.placeholder)) {
    const requirement = requirementOf(course);
    open[requirement] = (open[requirement] ?? 0) + course.credits;
  }
  return open;
}

function canParse(doc: Document): boolean {
  const text = doc.body?.textContent ?? '';
  const signals = [
    /still needed\s*:/i,
    /degree\s?works/i,
    /credits\s+(?:required|applied)/i,
    /requirement is complete|unmet conditions for this set/i,
    /course[\s:]*title[\s:]*grade[\s:]*credits/i,
  ];
  return signals.filter((signal) => signal.test(text)).length >= 2;
}

export const responsiveDashboardAdapter: AuditAdapter = {
  id: 'responsive-dashboard',
  label: 'Degree Works Responsive Dashboard',
  canParse,
  parse,
};
