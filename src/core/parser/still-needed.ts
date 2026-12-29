import { type CourseSpec, describeOptions, findCodes, parseCourseSpec } from './codes';

export interface NeededItem {
  /** Set when the audit names one specific course. */
  code: string | null;
  /** Text for a placeholder, for example `CS 310, CS 320 or CS 330`. */
  description: string;
  /** Shared subject of the options, when there is one. */
  subject: string | null;
  credits: number;
  starred: boolean;
}

export type NeededReading =
  | {
      kind: 'items';
      items: NeededItem[];
      assumedCredits: boolean;
      /** The text gave no amount, so the requirement's name did. */
      amountFromLabel?: true;
    }
  /** `See Major in Biology section` points at another block and adds nothing itself. */
  | { kind: 'reference' }
  /** A residency or course-level minimum, which other required courses normally meet. */
  | { kind: 'minimum'; text: string }
  /** The degree's own total. The requirements listed below it are what fill it. */
  | { kind: 'degree-total' }
  | { kind: 'unreadable' };

const DEFAULT_CREDITS = 3;
/** One slot larger than this is rarely a single course, so it is split. */
const LARGEST_SLOT = 5;
const MAX_SLOTS = 40;
const AMOUNT = '(\\d{1,3}(?:\\.\\d+)?)\\s+(class(?:es)?|courses?|credits?|hours?|units?)';
const CLAUSE = new RegExp(
  `${AMOUNT}\\s+(?:in|from)\\s+(.+?)(?=[\\s(,;]+(?:(?:and|or)\\s+\\(?\\s*)?${AMOUNT}\\s|$)`,
  'gi',
);
const BARE = /(\d{1,3}(?:\.\d+)?)\s+(?:more\s+)?(class(?:es)?|courses?|credits?|hours?|units?)\b/i;
const MORE =
  /\b(?:need(?:s|ed)?\s+(?:another\s+)?)?(\d{1,3}(?:\.\d+)?)\s+more\s+(class(?:es)?|courses?|credits?|hours?|units?)\b/i;
const MINIMUM_WORDS =
  /\bresiden(?:t|ce|cy)\b|DWRESIDENT|\b(?:\d{3,4}|upper|lower)[\s-]*(?:division|level)\b/i;
/** `Any 3 credit course` gives the size of each course, not how much is needed. */
const EACH_COURSE = /\b\d{1,2}(?:\.\d+)?[\s-]+(?:credits?|hours?|units?)[\s-]+(?:class|course)/i;
const TOTAL_STATED = /\b(\d{2,3})\s+(?:credits|hours|units)\s+(?:are|is)\s+required\b/i;
/** Smaller totals belong to one requirement, such as 12 credits of free electives. */
const SMALLEST_DEGREE = 30;
const CHOOSE = /\bchoose\s+(?:from\s+)?(\d{1,2})\s+of\s+the\s+following\b/i;

/** Splits 9 credits into 3 + 3 + 3 and 7 into 4 + 3, so each piece fits a term. */
export function splitCredits(total: number): number[] {
  if (total <= LARGEST_SLOT) return [total];
  const count = Math.min(MAX_SLOTS, Math.max(2, Math.round(total / DEFAULT_CREDITS)));
  const base = Math.floor(total / count);
  const extra = total - base * count;
  return Array.from({ length: count }, (_, index) =>
    index < Math.floor(extra) ? base + 1 : index === count - 1 ? base + (extra % 1) : base,
  );
}

function sharedSubject(spec: CourseSpec): string | null {
  const subjects = new Set(spec.options.map((option) => option.subject));
  const [only] = subjects;
  return subjects.size === 1 && only !== '@' ? (only ?? null) : null;
}

function placeholders(spec: CourseSpec, sizes: readonly number[]): NeededItem[] {
  const description = describeOptions(spec);
  const subject = sharedSubject(spec);
  return sizes.map((credits) => ({ code: null, description, subject, credits, starred: false }));
}

function itemsFor(amount: number, byCredits: boolean, spec: CourseSpec): NeededItem[] {
  const count = Math.min(MAX_SLOTS, Math.max(1, Math.round(amount)));
  const allSpecific = spec.options.length > 0 && spec.options.every((option) => option.specific);
  const takeAll =
    spec.options.length === 1 ||
    spec.joiner === 'and' ||
    (!byCredits && spec.options.length === count);
  if (allSpecific && takeAll && !spec.attribute) {
    const each = byCredits ? amount / spec.options.length : DEFAULT_CREDITS;
    return spec.options.map((option) => ({
      code: option.code,
      description: '',
      subject: option.subject,
      credits: Math.min(30, each),
      starred: option.starred,
    }));
  }
  return placeholders(
    spec,
    byCredits ? splitCredits(amount) : Array.from({ length: count }, () => DEFAULT_CREDITS),
  );
}

/** `12 Credits in @ 3@ or 4@` limits the level of courses, not which ones. `@ @` is a free elective. */
function isMinimum(spec: CourseSpec): boolean {
  if (spec.options.length === 0 || spec.options.some((option) => option.subject !== '@')) {
    return false;
  }
  if (spec.attribute) return /resident/i.test(spec.attribute);
  return spec.options.every((option) => /^@ \d/.test(option.code));
}

const isCredits = (unit: string): boolean => /^(?:credit|hour|unit)/i.test(unit);

export interface NeedContext {
  /** Required and applied credits printed for the block. */
  required?: number | undefined;
  applied?: number | undefined;
  /** From a requirement named `General electives (21 credits)`. */
  labelCredits?: number | undefined;
}

function isDegreeTotal(text: string, { required, applied }: NeedContext): boolean {
  const more = MORE.exec(text);
  if (!more || !isCredits(more[2] ?? '')) return false;
  if (Number(TOTAL_STATED.exec(text)?.[1] ?? 0) >= SMALLEST_DEGREE) return true;
  return (
    required !== undefined &&
    applied !== undefined &&
    required >= SMALLEST_DEGREE &&
    Math.abs(required - applied - Number(more[1])) < 0.01
  );
}

/** Reads the text after "Still needed:", such as `3 Credits in COMP 5970 or 5130 or 4@`. */
export function readStillNeeded(raw: string, context: NeedContext = {}): NeededReading {
  const text = raw.replace(/^.*?still needed\s*:?\s*/i, '').trim();
  const clauses = [...text.matchAll(CLAUSE)].map((match) => ({
    amount: Number(match[1]),
    byCredits: isCredits(match[2] ?? ''),
    spec: parseCourseSpec(match[3] ?? ''),
  }));
  if (clauses.length > 0 && clauses.every((clause) => isMinimum(clause.spec))) {
    return { kind: 'minimum', text };
  }
  const choose = CHOOSE.exec(text);
  const [first] = clauses;

  if (
    first &&
    (choose ||
      (clauses.length > 1 && /\)?\s+or\s+\(?\s*\d+\s+(?:class|credit|hour|unit)/i.test(text)))
  ) {
    const merged: CourseSpec = {
      options: clauses.flatMap((clause) => clause.spec.options),
      joiner: 'or',
      attribute: null,
      except: null,
    };
    const count = Math.max(1, Number(choose?.[1] ?? 1));
    const credits = first.byCredits ? Math.min(30, first.amount) : DEFAULT_CREDITS;
    return {
      kind: 'items',
      items: placeholders(
        merged,
        Array.from({ length: count }, () => credits),
      ),
      assumedCredits: !first.byCredits,
    };
  }
  if (first) {
    return {
      kind: 'items',
      items: clauses.flatMap((clause) => itemsFor(clause.amount, clause.byCredits, clause.spec)),
      assumedCredits: clauses.some((clause) => !clause.byCredits),
    };
  }
  if (/^see\b/i.test(text)) return { kind: 'reference' };

  const named = text.replace(/\bexcept\b.*$/i, '');
  const spec: CourseSpec = { ...parseCourseSpec(findCodes(named).join(' or ')), joiner: 'or' };
  if (spec.options.length === 0 && MINIMUM_WORDS.test(text)) return { kind: 'minimum', text };
  if (spec.options.length === 0 && isDegreeTotal(text, context)) return { kind: 'degree-total' };
  // "You have taken 90 credits and need 30 more credits" asks for 30.
  const bare = MORE.exec(text) ?? BARE.exec(text);
  const amountMissing = !MORE.test(text) && (!bare || EACH_COURSE.test(text));
  if (amountMissing && spec.options.length === 0 && context.labelCredits) {
    return {
      kind: 'items',
      items: itemsFor(context.labelCredits, true, spec),
      assumedCredits: false,
      amountFromLabel: true,
    };
  }
  if (!bare && spec.options.length === 0) return { kind: 'unreadable' };
  const byCredits = isCredits(bare?.[2] ?? 'class');
  return {
    kind: 'items',
    items: itemsFor(Number(bare?.[1] ?? 1), byCredits, spec),
    assumedCredits: !byCredits,
  };
}
