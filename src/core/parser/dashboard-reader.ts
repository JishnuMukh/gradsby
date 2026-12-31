import { creditTotal } from './build-audit';
import { findCodes, isPrintedCode, SUBJECT } from './codes';
import type { CourseBook } from './course-book';
import { type Column, readCourseRow, readHeader } from './course-row';
import { readPrereqClauses } from './prereqs';
import { readStillNeeded } from './still-needed';
import { parseTerm } from './terms';
import { clean } from './text';
import { type AuditEvent, walkChildren } from './walk';

const STATUS =
  /\s*\b(?:requirement is complete|when the in-progress classes|nearly complete|not complete|incomplete|in[- ]progress|complete)\b.*$/i;
const IGNORED_BLOCK =
  /^(?:legend|disclaimer|notes?\b|exceptions?\b|insufficient|other courses|not counted|over the limit)/i;
const NOT_A_LABEL =
  /^(?:unmet conditions|minimum|satisfied by|credits?|catalog year|gpa|course|title|grade|term|repeated|\*|\(|\d)|prereq|coreq/i;
const NEED_CONTINUES = new RegExp(
  `^(?:\\(?\\s*\\d|or\\b|and\\b|choose\\b|see\\b|except\\b|with\\b|in\\b|@|${SUBJECT}\\s*\\d)`,
  'i',
);
const STILL_NEEDED = /still needed\s*:?/i;
const NEEDED_CELL = /^still needed\s*:?$/i;
const LABEL_CREDITS = /\s*\(\s*(\d{1,2}(?:\.\d+)?)\s*(?:credits?|cr|hours?|units?)\.?\s*\)/i;
const LONGEST_NEED = 10_000;
const COLUMN_WORD = /^(?:course|title|grade|credits?|term|repeated)\s*:?$/i;

/** Turns the page's reading-order events into courses, blocks and edges on a `CourseBook`. */
export class DashboardReader {
  private ignoring = false;
  private columns: Column[] | null = null;
  private label = '';
  /** False once a requirement has used the label, so a second course does not take it as a name. */
  private labelIsNew = false;
  private need: string[] | null = null;
  /** Recent loose text, for layouts that print a course as five separate elements. */
  private recent: string[] = [];
  private lastCourse: string | null = null;

  constructor(private readonly book: CourseBook) {}

  read(events: Iterable<AuditEvent>): void {
    for (const event of events) {
      if (event.kind === 'heading') this.onHeading(event.text);
      else if (this.ignoring) continue;
      else if (event.kind === 'text') this.onText(event.text);
      else if (event.kind === 'row') this.onRow(event.cells, event.element);
      else this.flushNeed();
    }
    this.flushNeed();
  }

  private onHeading(text: string): void {
    this.flushNeed();
    this.recent = [];
    const title = clean(text.replace(STATUS, '')) || clean(text);
    this.clearLabel();
    this.ignoring = IGNORED_BLOCK.test(title);
    if (!this.ignoring) this.book.openBlock(title);
  }

  private onRow(cells: string[], element: Element): void {
    const header = readHeader(cells);
    if (header) {
      this.columns = header;
      return;
    }
    const reading = readCourseRow(cells, this.columns);
    if (reading.kind === 'course') {
      this.lastCourse = this.book.addTaken(reading.row);
      this.readPrereqs(cells.join(' | '));
    } else if (reading.kind === 'malformed') {
      this.book.addMalformedRow();
    } else if (!this.readNeededRow(cells)) {
      this.read(walkChildren(element));
    }
  }

  /** Three cells: the requirement, "Still needed:", then everything that would meet it. */
  private readNeededRow(cells: readonly string[]): boolean {
    const at = cells.findIndex((cell) => NEEDED_CELL.test(cell));
    const text = clean(cells.slice(at + 1).join(' '));
    if (at === -1 || !text) return false;
    if (at > 0) {
      this.clearLabel();
      this.setLabel(cells[at - 1] ?? '');
    }
    this.need = [text];
    this.flushNeed();
    this.readPrereqs(text);
    return true;
  }

  private clearLabel(): void {
    this.label = '';
    this.labelIsNew = false;
  }

  private onText(text: string): void {
    this.readPrereqs(text);
    const at = text.search(STILL_NEEDED);
    if (at >= 0) {
      this.flushNeed();
      if (at > 0) this.setLabel(text.slice(0, at));
      this.need = [text.slice(at).replace(STILL_NEEDED, '')];
      return;
    }
    if (this.need) {
      const isFirst = this.need.every((part) => clean(part) === '');
      if (isFirst || (NEED_CONTINUES.test(text) && parseTerm(text) === null)) {
        this.need.push(text);
        return;
      }
      this.flushNeed();
    }
    if (/^satisfied by\b/i.test(text) && this.lastCourse) this.book.markTransfer(this.lastCourse);
    if (this.readLooseCourse(text)) return;
    this.book.block.notes.push(text);
    this.setLabel(text);
  }

  private readLooseCourse(text: string): boolean {
    if (COLUMN_WORD.test(text)) return true;
    this.recent = [...this.recent, text].slice(-5);
    if (parseTerm(text) === null) return false;
    const start = this.recent.findLastIndex(isPrintedCode);
    if (start === -1) return false;
    const reading = readCourseRow(this.recent.slice(start), null);
    if (reading.kind !== 'course') return false;
    this.lastCourse = this.book.addTaken(reading.row);
    this.recent = [];
    return true;
  }

  private setLabel(text: string): void {
    const label = clean(text.replace(STATUS, ''));
    if (!label || label.length > 120 || NOT_A_LABEL.test(label) || isPrintedCode(label)) return;
    this.label = label;
    this.labelIsNew = true;
  }

  private flushNeed(): void {
    if (!this.need) return;
    const text = clean(this.need.join(' '));
    this.need = null;
    if (!text) return;
    const { notes } = this.book.block;
    const labelCredits = LABEL_CREDITS.exec(this.label)?.[1];
    const reading = readStillNeeded(text.slice(0, LONGEST_NEED), {
      required: creditTotal(notes, 'required'),
      applied: creditTotal(notes, 'applied'),
      labelCredits: labelCredits ? Number(labelCredits) : undefined,
    });
    if (reading.kind === 'degree-total') {
      // Some audits state the degree total only here.
      notes.push(text);
      return;
    }
    if (reading.kind === 'reference') return;
    if (reading.kind === 'minimum') {
      this.book.addMinimum(this.label || this.book.block.title, reading.text);
      return;
    }
    if (reading.kind === 'unreadable') {
      this.book.warnings.add(
        `A requirement under "${this.book.block.title}" could not be read. If it needs a course, choose Add course in the planner.`,
      );
      return;
    }
    const label = clean(this.label.replace(LABEL_CREDITS, ''));
    if (reading.amountFromLabel) this.book.noteLabelCredits(label, Number(labelCredits));
    const id = this.book.addNeeded(
      reading.items,
      label || this.book.block.title,
      reading.assumedCredits,
      this.labelIsNew ? label : '',
    );
    this.labelIsNew = false;
    if (id) this.lastCourse = id;
  }

  /** "CS 301 Prerequisite: CS 201" names its own target. Otherwise it follows the last course. */
  private readPrereqs(text: string): void {
    const clauses = readPrereqClauses(text);
    if (clauses.length === 0) return;
    this.flushNeed();
    const before = text.slice(0, text.search(/\b(?:pre|co)-?req/i));
    const target = findCodes(before).at(-1) ?? this.lastCourse;
    if (target) this.book.addPrereqs(target, clauses);
  }
}
