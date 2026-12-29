import {
  type Course,
  type DegreeAudit,
  ELECTIVE_BLOCK,
  edgeKey,
  requirementOf,
  type UnclearCourse,
} from './audit';
import { answerUnclear, creditsWith, refillElectives } from './edit';
import { compareTerms, termKey } from './term';

const isTaken = (status: Course['status']): boolean =>
  status === 'completed' || status === 'transfer';

type Reading = Pick<Course, 'status' | 'credits' | 'termTaken'>;

function sameCredit(a: Reading, b: Reading): boolean {
  const sameStatus = a.status === b.status || (isTaken(a.status) && isTaken(b.status));
  return sameStatus && a.credits === b.credits;
}

/**
 * A correction answers one reading of the audit. A new status, credit value or term means the audit
 * is newer. The term matters because a course passed on a second try still reads as completed.
 */
function isOutdated(read: Course, { asRead }: Course): boolean {
  if (!asRead) return false;
  const term = (reading: Reading) => (reading.termTaken ? termKey(reading.termTaken) : '');
  return !sameCredit(read, asRead) || term(read) !== term(asRead);
}

function keepCorrections(read: Course, saved: Course | undefined): Course {
  if (!saved) return read;
  // An audit without term data lists all three, so a shorter list is the better information.
  const offered = read.offered.length === 3 ? saved.offered : read.offered;
  const { credits, status, byStudent, asRead } = saved;
  if (byStudent !== 'changed' || !asRead || isOutdated(read, saved)) return { ...read, offered };
  return { ...read, offered, credits, status, byStudent, asRead };
}

const isMarked = (course: Course): boolean => course.placeholder && course.status !== 'remaining';

function creditsAsRead(courses: readonly Course[]): number {
  return courses.reduce((sum, course) => sum + (course.asRead?.credits ?? course.credits), 0);
}

/**
 * Each credit the audit has newly counted settles one that the student had marked. A leftover smaller
 * than half a course comes from uneven credits, not from another course.
 */
function stillUncounted(marks: readonly Course[], counted: number): Course[] {
  let left = Math.round(counted * 100) / 100;
  return marks.filter((mark) => {
    const credits = creditsAsRead([mark]);
    if (left <= 0 || left < credits / 2) return true;
    left -= credits;
    return false;
  });
}

/**
 * An open choice has no lasting identity: after one is met, the next takes its id. So marks follow
 * the requirement, and last until its open credits go down.
 */
function carryMarks(
  previous: DegreeAudit,
  next: DegreeAudit,
  slots: readonly Course[],
): Map<string, Course> {
  const carried = new Map<string, Course>();
  for (const requirement of new Set(slots.map(requirementOf))) {
    const inRequirement = (course: Course) =>
      course.placeholder && requirementOf(course) === requirement;
    const now = slots.filter(inRequirement);
    const before = previous.courses.filter(inRequirement);
    // The audit's own figures, because a choice marked Not needed is missing from the courses.
    const open = previous.creditsRead?.choices?.[requirement] ?? creditsAsRead(before);
    const counted = open - creditsAsRead(next.courses.filter(inRequirement));
    for (const mark of stillUncounted(before.filter(isMarked), counted)) {
      const free = now.filter((slot) => !carried.has(slot.id));
      const slot = free.find((course) => course.id === mark.id) ?? free[0];
      if (slot) carried.set(slot.id, mark);
    }
  }
  return carried;
}

/** Marked electives stand for credits the audit does not list, so they last until those go down. */
function carryElectives(previous: DegreeAudit, next: DegreeAudit): Set<Course> {
  const electives = previous.courses.filter((course) => course.blockId === ELECTIVE_BLOCK);
  const open = electives.filter((course) => !isMarked(course));
  if (!previous.creditsRead || !next.creditsRead) return new Set(open);
  const counted = previous.creditsRead.unlisted - next.creditsRead.unlisted;
  return new Set([...open, ...stillUncounted(electives.filter(isMarked), counted)]);
}

function replacedNotes(previous: DegreeAudit, read: ReadonlyMap<string, Course>): string[] {
  return previous.courses.flatMap((saved) => {
    const now = read.get(saved.id);
    if (!now || !saved.asRead || saved.placeholder || !isOutdated(now, saved)) return [];
    if (sameCredit(saved, saved.asRead) || sameCredit(now, saved)) return [];
    return [`The newer audit shows ${saved.code} differently, so your correction was replaced.`];
  });
}

/** An answer is about one attempt, so a later attempt at the course is asked about again. */
function repeatAnswers(previous: DegreeAudit, next: DegreeAudit): DegreeAudit {
  const term = (entry: UnclearCourse) => (entry.termTaken ? termKey(entry.termTaken) : '');
  return (previous.unclear ?? []).reduce((audit, answer) => {
    const again = audit.unclear?.find((entry) => entry.id === answer.id);
    if (answer.passed === undefined || !again || term(again) !== term(answer)) return audit;
    return answerUnclear(audit, answer.id, answer.passed);
  }, next);
}

/**
 * True when saving `latest` would drop a plan for something else: pasted courses, another degree or
 * another school. A newer read of the same degree keeps the student's work, so it is not a replacement.
 */
export function replacesOtherWork(saved: DegreeAudit | null, latest: DegreeAudit): boolean {
  if (!saved || saved.source === 'sample') return false;
  return (
    saved.source !== latest.source ||
    saved.program !== latest.program ||
    saved.schoolName !== latest.schoolName
  );
}

/**
 * Keeps what a student added or corrected when a newer audit replaces a saved one. Degree Works does
 * not hold this information, so a fresh read would otherwise erase it.
 */
export function carryOverEdits(previous: DegreeAudit | null, latest: DegreeAudit): DegreeAudit {
  if (!previous || previous.source === 'sample') return latest;
  const next = repeatAnswers(previous, latest);
  const saved = new Map(previous.courses.map((course) => [course.id, course]));
  const removed = new Set(previous.removedIds);
  const read = new Map(next.courses.map((course) => [course.id, course]));
  const electives = carryElectives(previous, next);
  const needed = next.courses.filter(
    (course) => course.status !== 'remaining' || !removed.has(course.id),
  );
  const marks = carryMarks(
    previous,
    next,
    needed.filter((course) => course.placeholder),
  );
  const kept = needed.map((course) => {
    const before = saved.get(course.id);
    return keepCorrections(
      course,
      marks.get(course.id) ?? (before && isMarked(before) ? undefined : before),
    );
  });
  const added = previous.courses.filter(
    (course) =>
      !read.has(course.id) &&
      (course.blockId === ELECTIVE_BLOCK ? electives.has(course) : course.byStudent === 'added'),
  );
  const courses = [...kept, ...added];

  const known = new Set(courses.map((course) => course.id));
  const removedEdges = new Set(previous.removedEdges);
  const present = new Set(next.edges.map(edgeKey));
  const bothKnown = (edge: DegreeAudit['edges'][number]) =>
    known.has(edge.from) && known.has(edge.to);
  const usedBlocks = new Set(added.map((course) => course.blockId));
  const nextBlocks = new Set(next.blocks.map((block) => block.id));
  const keepsStart = previous.startChosen && compareTerms(previous.startTerm, next.startTerm) > 0;
  const shift = (...statuses: Course['status'][]) =>
    creditsWith(courses, ...statuses) - creditsWith(next.courses, ...statuses);
  const creditsEarned = Math.max(0, next.creditsEarned + shift('completed', 'transfer'));
  const creditsInProgress = Math.max(0, next.creditsInProgress + shift('in-progress'));
  const notes = [...replacedNotes(previous, read), ...(next.notes ?? [])];

  // Electives are counted again, since the new audit may need more or fewer of them.
  return refillElectives({
    ...next,
    creditsEarned,
    creditsInProgress,
    ...(next.totalIsSum
      ? { creditsRequired: creditsEarned + creditsInProgress + creditsWith(courses, 'remaining') }
      : {}),
    blocks: [
      ...next.blocks,
      ...previous.blocks.filter((block) => usedBlocks.has(block.id) && !nextBlocks.has(block.id)),
    ],
    courses,
    edges: [
      ...next.edges.filter((edge) => bothKnown(edge) && !removedEdges.has(edgeKey(edge))),
      ...previous.edges.filter(
        (edge) => edge.source === 'user' && bothKnown(edge) && !present.has(edgeKey(edge)),
      ),
    ],
    ...(keepsStart ? { startTerm: previous.startTerm, startChosen: true } : {}),
    ...(removed.size > 0 ? { removedIds: [...removed] } : {}),
    ...(removedEdges.size > 0 ? { removedEdges: [...removedEdges] } : {}),
    ...(notes.length > 0 ? { notes: notes.slice(0, 60) } : {}),
  });
}
