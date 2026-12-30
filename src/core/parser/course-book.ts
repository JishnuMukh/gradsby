import {
  type Course,
  type CourseStatus,
  compareTerms,
  type PrereqEdge,
  type RequirementBlock,
  SeasonSchema,
  type Term,
  termIndex,
  type UnclearCourse,
} from '../schema';
import type { Catalog, CourseDetails } from './catalog';
import type { CourseRow } from './course-row';
import { describeRule, type Standing, settleRule } from './prereq-rule';
import { type PrereqClause, resolveEdges } from './prereqs';
import type { NeededItem } from './still-needed';
import { termAt } from './terms';
import { plural, shorten, slug, uniqueId, withoutCapitals } from './text';

const RANK: Record<CourseStatus, number> = {
  completed: 3,
  transfer: 3,
  'in-progress': 2,
  remaining: 1,
};
const DEFAULT_CREDITS = 3;
/** A longer name is cut off where a course card shows its code. */
const LONGEST_CARD_LABEL = 16;
const PERSONAL_HEADING = /\b[A-Z]?\d{6,}\b|@[\w-]+\.|\b(?:audit|worksheet|report)\s+for\b/i;

function laterTerm(a: Term | undefined, b: Term | undefined): Term | undefined {
  if (!a || !b) return a ?? b;
  return compareTerms(a, b) >= 0 ? a : b;
}

interface OpenBlock extends RequirementBlock {
  /** Loose text under the heading, searched for credit totals at the end. */
  notes: string[];
}

/** Accumulates one audit. Every method tolerates partial data and records a warning instead. */
export class CourseBook {
  readonly courses = new Map<string, Course>();
  readonly blocks: OpenBlock[] = [];
  readonly warnings = new Set<string>();
  /** Warnings the planner raises again as checks. Only the popup needs them in words. */
  readonly raisedByPlanner = new Set<string>();
  /** Prerequisites the plan cannot meet as it stands. These come before every other warning. */
  private readonly gaps = new Set<string>();
  readonly titles = new Map<string, string>();
  private readonly unclear = new Map<string, UnclearCourse>();
  private readonly edges: PrereqEdge[] = [];
  private readonly slots = new Set<string>();
  private assumedCredits = 0;
  private malformedRows = 0;
  private ambiguousPrereqs = 0;
  private readonly starred = new Set<string>();

  constructor(
    private readonly redact: (text: string) => string,
    private readonly now: Date,
    private readonly catalog?: Catalog,
  ) {}

  get block(): OpenBlock {
    const current = this.blocks.at(-1);
    return current ?? this.openBlock('Degree requirements');
  }

  openBlock(rawTitle: string): OpenBlock {
    // A heading that also held an ID or an email is a student line, not a requirement.
    const redacted = this.redact(rawTitle);
    const personal = PERSONAL_HEADING.test(rawTitle);
    const title = (personal ? '' : redacted).slice(0, 160) || 'Requirements';
    const taken = new Set(this.blocks.map((block) => block.id));
    const block: OpenBlock = { id: uniqueId(slug(title), taken), title, notes: [] };
    this.blocks.push(block);
    return block;
  }

  addTaken(row: CourseRow): string | null {
    if (row.status === 'not-earned') return null;
    const status = this.settledStatus(row);
    if (row.credits === null) {
      this.warnings.add(
        `${row.code} had no readable credit value, so ${DEFAULT_CREDITS} credits were assumed.`,
      );
    }
    const course = {
      id: row.code,
      title: this.redact(row.title) || (this.titles.get(row.code) ?? ''),
      credits: row.credits ?? DEFAULT_CREDITS,
      blockId: this.block.id,
      ...(row.term ? { termTaken: row.term } : {}),
    };
    if (!status) {
      this.unclear.set(row.code, course);
      return null;
    }
    this.put({
      ...course,
      code: row.code,
      status,
      offered: [...SeasonSchema.options],
      placeholder: false,
    });
    return row.code;
  }

  /**
   * Null when only the student can say. A course with no usable grade is under way if its term has
   * not ended. Grades can post late, so one marked in progress gets one term more.
   */
  private settledStatus(row: CourseRow): CourseStatus | null {
    if (row.status !== 'unclear' && row.status !== 'in-progress') {
      return row.status === 'not-earned' ? null : row.status;
    }
    if (!row.term) return row.status === 'in-progress' ? 'in-progress' : null;
    const age = termIndex(termAt(this.now)) - termIndex(row.term);
    return age <= (row.status === 'in-progress' ? 1 : 0) ? 'in-progress' : null;
  }

  get hasUnclear(): boolean {
    return this.unclear.size > 0;
  }

  /** Leaves out a course that another row shows as taken. */
  finishUnclear(): UnclearCourse[] {
    const open = [...this.unclear.values()].filter(
      ({ id }) => (this.courses.get(id)?.status ?? 'remaining') === 'remaining',
    );
    for (const { id } of open) {
      this.addForPopup(
        `${id} has no grade Gradsby can read. The planner asks whether you passed it.`,
      );
    }
    return open;
  }

  markTransfer(id: string): void {
    const course = this.courses.get(id);
    if (course?.status === 'completed') course.status = 'transfer';
  }

  /** `courseName` is what the audit calls a requirement that one course meets. */
  addNeeded(
    items: readonly NeededItem[],
    label: string,
    assumedCredits: boolean,
    courseName = '',
  ): string | null {
    const cleanLabel = withoutCapitals(this.redact(label)).slice(0, 80);
    const signature = `${cleanLabel}|${items.map((item) => item.code ?? item.description).join('|')}`;
    if (this.slots.has(signature)) return null;
    this.slots.add(signature);
    if (assumedCredits) {
      this.assumedCredits += items.filter(
        ({ code }) => (this.details(code)?.credits ?? null) === null,
      ).length;
    }
    let lastId: string | null = null;
    items.forEach((item, index) => {
      lastId = item.code
        ? this.addNeededCourse(item.code, item, items.length === 1 ? courseName : '')
        : this.addPlaceholder(
            item,
            cleanLabel,
            items.length > 1 ? `${index + 1} of ${items.length}` : null,
          );
    });
    return lastId;
  }

  private addNeededCourse(code: string, item: NeededItem, name: string): string {
    if (item.starred) this.starred.add(code);
    const details = this.details(code);
    this.put({
      id: code,
      code,
      title: this.redact(this.titles.get(code) ?? (details?.title || name)),
      credits: details?.credits ?? item.credits,
      status: 'remaining',
      offered: [...SeasonSchema.options],
      blockId: this.block.id,
      placeholder: false,
    });
    return code;
  }

  private details(code: string | null): CourseDetails | undefined {
    return code === null ? undefined : this.catalog?.courses.get(code);
  }

  private addPlaceholder(item: NeededItem, label: string, position: string | null): string {
    const id = uniqueId(`choose-${slug(label || item.description)}`, this.courses);
    const code = item.subject
      ? `${item.subject} elective`
      : label.length > 0 && label.length <= LONGEST_CARD_LABEL
        ? label
        : 'Elective';
    const options = this.redact(item.description);
    const title = label && label !== code ? `${label}: ${options}` : options;
    this.courses.set(id, {
      id,
      code,
      title: (position ? `${title} (${position})` : title).slice(0, 200),
      credits: item.credits,
      status: 'remaining',
      offered: [...SeasonSchema.options],
      blockId: this.block.id,
      placeholder: true,
    });
    return id;
  }

  /** A course can satisfy several blocks. The first block keeps it and the stronger status wins. */
  private put(course: Course): void {
    const existing = this.courses.get(course.id);
    if (!existing) {
      this.courses.set(course.id, course);
      return;
    }
    const takenAndNeeded =
      (RANK[existing.status] === 3 && course.status === 'remaining') ||
      (existing.status === 'remaining' && RANK[course.status] === 3);
    if (takenAndNeeded) {
      this.warnings.add(
        `${course.code} is listed both as taken and as still needed. Check whether it has to be repeated.`,
      );
    }
    const winner = RANK[course.status] > RANK[existing.status] ? course : existing;
    // The latest attempt is kept, so a repeated course can be told from its first try.
    const termTaken = laterTerm(existing.termTaken, course.termTaken);
    this.courses.set(course.id, {
      ...winner,
      title: winner.title || existing.title || course.title,
      blockId: existing.blockId,
      ...(termTaken ? { termTaken } : {}),
      status:
        existing.status === 'transfer' && winner.status === 'completed'
          ? 'transfer'
          : winner.status,
    });
  }

  noteLabelCredits(label: string, credits: number): void {
    this.warnings.add(
      `${withoutCapitals(this.redact(label)).slice(0, 80)}: the audit names ${credits} credits without saying how many are left, so all ${credits} are in the plan. If you have taken some of them, choose Not needed on the extras.`,
    );
  }

  addMinimum(label: string, text: string): void {
    // The sentences after the first only repeat how far along the student is.
    const rule = this.redact(text).split(/\.\s/)[0] ?? '';
    this.warnings.add(
      `${withoutCapitals(this.redact(label)).slice(0, 80)}: check that your plan meets "${shorten(rule, 120)}". Required courses usually do, so no extra course was added.`,
    );
  }

  addMalformedRow(): void {
    this.malformedRows += 1;
  }

  addPrereqs(to: string, clauses: readonly PrereqClause[]): void {
    for (const clause of clauses) {
      if (clause.ambiguous) this.ambiguousPrereqs += 1;
      else {
        for (const from of clause.codes) {
          this.edges.push({ from, to, kind: clause.kind, source: 'audit' });
        }
      }
    }
  }

  addForPopup(warning: string): void {
    this.warnings.add(warning);
    this.raisedByPlanner.add(warning);
  }

  private standing(code: string): Standing {
    const status = this.courses.get(code)?.status;
    if (status === 'remaining') return 'planned';
    if (status) return 'taken';
    return this.unclear.has(code) ? 'unsure' : 'absent';
  }

  /** Turns the school's prerequisite rules into edges, and says what the plan cannot meet. */
  private linkCatalog(): void {
    const conditional: string[] = [];
    const unreadable: string[] = [];
    for (const course of this.courses.values()) {
      const rule = course.status === 'remaining' && this.details(course.id)?.prerequisites;
      if (!rule) continue;
      if (rule === 'unreadable') {
        unreadable.push(course.code);
        continue;
      }
      const outcome = settleRule(rule, (code) => this.standing(code));
      for (const { code, sameTerm } of outcome.links) {
        const kind = sameTerm ? 'coreq' : 'prereq';
        this.edges.push({ from: code, to: course.id, kind, source: 'audit' });
      }
      for (const missing of outcome.missing) {
        this.gaps.add(
          `${course.code} needs ${shorten(describeRule(missing), 300)}, which your audit does not show. Ask your advisor how you will meet it.`,
        );
      }
      for (const { rule: choice } of outcome.choices) {
        this.gaps.add(
          `${course.code} needs ${shorten(describeRule(choice), 300)}, and your plan has more than one of them. Add the one you will use as its prerequisite.`,
        );
      }
      if (outcome.conditions.length > 0) conditional.push(course.code);
    }
    if (conditional.length > 0) {
      this.warnings.add(
        `${shorten(conditional.join(', '), 200)}: Degree Works also lists a placement or milestone rule that Gradsby cannot check. Look it up in your catalog.`,
      );
    }
    if (unreadable.length > 0) {
      this.warnings.add(
        `The prerequisites of ${shorten(unreadable.join(', '), 200)} could not be read.`,
      );
    }
    const missed = this.catalog?.missed ?? [];
    if (missed.length > 0) {
      const all = this.catalog?.courses.size === 0;
      this.warnings.add(
        all
          ? 'Degree Works did not give course details. Credits are assumed, and prerequisites may be missing. Reload the audit page and read it again, or add them yourself.'
          : `Degree Works gave no details for ${shorten(missed.join(', '), 200)}, so check their credits and prerequisites.`,
      );
    }
  }

  finishEdges(): PrereqEdge[] {
    this.linkCatalog();
    const { edges } = resolveEdges(this.edges, (id) => this.courses.has(id));
    if (edges.length === 0) {
      this.addForPopup('This audit does not list prerequisites. You can add them in the planner.');
    }
    const explained = new Set(edges.map((edge) => edge.to));
    const unnamed = [...this.starred].filter((id) => !explained.has(id)).length;
    if (unnamed > 0) {
      this.warnings.add(
        `The audit marks ${plural(unnamed, 'remaining course')} as having prerequisites without naming them.`,
      );
    }
    if (this.ambiguousPrereqs > 0) {
      this.warnings.add(
        `${plural(this.ambiguousPrereqs, 'either-or prerequisite')} could not be added automatically.`,
      );
    }
    return edges;
  }

  finishWarnings(): string[] {
    if (this.malformedRows > 0) {
      this.warnings.add(
        `${plural(this.malformedRows, 'course row')} had no readable course code and ${this.malformedRows === 1 ? 'was' : 'were'} skipped.`,
      );
    }
    if (this.assumedCredits > 0) {
      this.warnings.add(
        `The audit gives no credit value for ${plural(this.assumedCredits, 'remaining class', 'remaining classes')}, so ${DEFAULT_CREDITS} credits ${this.assumedCredits === 1 ? 'were' : 'each were'} assumed.`,
      );
    }
    return [...this.gaps, ...this.warnings];
  }
}
