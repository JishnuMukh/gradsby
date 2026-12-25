import {
  type Course,
  type CourseStatus,
  type PrereqEdge,
  type RequirementBlock,
  SeasonSchema,
} from '../schema';
import type { CourseRow } from './course-row';
import { type PrereqClause, resolveEdges } from './prereqs';
import type { NeededItem } from './still-needed';
import { plural, slug, uniqueId } from './text';

const RANK: Record<CourseStatus, number> = {
  completed: 3,
  transfer: 3,
  'in-progress': 2,
  remaining: 1,
};
const DEFAULT_CREDITS = 3;

interface OpenBlock extends RequirementBlock {
  /** Loose text under the heading, searched for credit totals at the end. */
  notes: string[];
}

/** Accumulates one audit. Every method tolerates partial data and records a warning instead. */
export class CourseBook {
  readonly courses = new Map<string, Course>();
  readonly blocks: OpenBlock[] = [];
  readonly warnings = new Set<string>();
  readonly titles = new Map<string, string>();
  private readonly edges: PrereqEdge[] = [];
  private readonly slots = new Set<string>();
  private assumedCredits = 0;
  private malformedRows = 0;
  private ambiguousPrereqs = 0;
  private readonly starred = new Set<string>();

  constructor(private readonly redact: (text: string) => string) {}

  get block(): OpenBlock {
    const current = this.blocks.at(-1);
    return current ?? this.openBlock('Degree requirements');
  }

  openBlock(rawTitle: string): OpenBlock {
    const title = this.redact(rawTitle).slice(0, 160) || 'Requirements';
    const taken = new Set(this.blocks.map((block) => block.id));
    const block: OpenBlock = { id: uniqueId(slug(title), taken), title, notes: [] };
    this.blocks.push(block);
    return block;
  }

  addTaken(row: CourseRow): string | null {
    if (row.status === 'not-earned') return null;
    if (row.credits === null) {
      this.warnings.add(
        `${row.code} had no readable credit value, so ${DEFAULT_CREDITS} credits were assumed.`,
      );
    }
    this.put({
      id: row.code,
      code: row.code,
      title: this.redact(row.title) || (this.titles.get(row.code) ?? ''),
      credits: row.credits ?? DEFAULT_CREDITS,
      status: row.status,
      offered: [...SeasonSchema.options],
      blockId: this.block.id,
      placeholder: false,
      ...(row.term ? { termTaken: row.term } : {}),
    });
    return row.code;
  }

  markTransfer(id: string): void {
    const course = this.courses.get(id);
    if (course?.status === 'completed') course.status = 'transfer';
  }

  addNeeded(items: readonly NeededItem[], label: string, assumedCredits: boolean): string | null {
    const cleanLabel = this.redact(label).slice(0, 80);
    const signature = `${cleanLabel}|${items.map((item) => item.code ?? item.description).join('|')}`;
    if (this.slots.has(signature)) return null;
    this.slots.add(signature);
    if (assumedCredits) this.assumedCredits += items.length;
    let lastId: string | null = null;
    items.forEach((item, index) => {
      lastId = item.code
        ? this.addNeededCourse(item.code, item)
        : this.addPlaceholder(
            item,
            cleanLabel,
            items.length > 1 ? `${index + 1} of ${items.length}` : null,
          );
    });
    return lastId;
  }

  private addNeededCourse(code: string, item: NeededItem): string {
    if (item.starred) this.starred.add(code);
    this.put({
      id: code,
      code,
      title: this.redact(this.titles.get(code) ?? ''),
      credits: item.credits,
      status: 'remaining',
      offered: [...SeasonSchema.options],
      blockId: this.block.id,
      placeholder: false,
    });
    return code;
  }

  private addPlaceholder(item: NeededItem, label: string, position: string | null): string {
    const id = uniqueId(`choose-${slug(label || item.description)}`, this.courses);
    const code = item.subject
      ? `${item.subject} elective`
      : label.length > 0 && label.length <= 24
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
    this.courses.set(course.id, {
      ...winner,
      title: existing.title || course.title,
      blockId: existing.blockId,
      status:
        existing.status === 'transfer' && winner.status === 'completed'
          ? 'transfer'
          : winner.status,
    });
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

  finishEdges(): PrereqEdge[] {
    const { edges } = resolveEdges(this.edges, (id) => this.courses.has(id));
    if (edges.length === 0) {
      this.warnings.add('This audit does not list prerequisites. You can add them in the planner.');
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
        `The audit gives no credit value for ${plural(this.assumedCredits, 'remaining class', 'remaining classes')}, so ${DEFAULT_CREDITS} credits each were assumed.`,
      );
    }
    return [...this.warnings];
  }
}
