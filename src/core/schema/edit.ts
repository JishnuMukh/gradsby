import {
  type Course,
  type CourseStatus,
  type DegreeAudit,
  ELECTIVE_BLOCK,
  type UnclearCourse,
  withElectives,
} from './audit';

const ADDED_BLOCK = 'added-courses';

type CreditsRead = NonNullable<DegreeAudit['creditsRead']>;

export function creditsWith(courses: readonly Course[], ...statuses: CourseStatus[]): number {
  const total = courses
    .filter((course) => statuses.includes(course.status))
    .reduce((sum, course) => sum + course.credits, 0);
  return Math.round(total * 100) / 100;
}

/** Fills the gap again after an edit. Electives the student changed or finished are left alone. */
export function refillElectives(audit: DegreeAudit): DegreeAudit {
  const isFiller = (course: Course) =>
    course.blockId === ELECTIVE_BLOCK &&
    course.byStudent === 'added' &&
    course.status === 'remaining';
  if (!audit.courses.some(isFiller)) return audit;
  return withElectives({ ...audit, courses: audit.courses.filter((course) => !isFiller(course)) });
}

/**
 * Applies edited courses and moves the credit totals by the same amount. Totals are adjusted, not
 * recounted, because an audit can count credit it does not list course by course.
 */
function withCourses(audit: DegreeAudit, courses: Course[]): DegreeAudit {
  const shift = (total: number, ...statuses: CourseStatus[]) =>
    Math.max(
      0,
      total + creditsWith(courses, ...statuses) - creditsWith(audit.courses, ...statuses),
    );
  const creditsEarned = shift(audit.creditsEarned, 'completed', 'transfer');
  const creditsInProgress = shift(audit.creditsInProgress, 'in-progress');
  return {
    ...audit,
    courses,
    creditsEarned,
    creditsInProgress,
    ...(audit.totalIsSum
      ? { creditsRequired: creditsEarned + creditsInProgress + creditsWith(courses, 'remaining') }
      : {}),
  };
}

export type CourseCorrection = Partial<Pick<Course, 'credits' | 'offered' | 'status'>>;

export function correctCourse(
  audit: DegreeAudit,
  courseId: string,
  patch: CourseCorrection,
): DegreeAudit {
  const answer = audit.unclear?.find((entry) => entry.id === courseId && entry.passed);
  if (answer && patch.status !== undefined && patch.status !== 'completed') {
    // The student is taking back "Passed", so the course is now one they put on the list.
    const courses = audit.courses.map((course): Course => {
      if (course.id !== courseId) return course;
      const { asRead: _, termTaken: __, ...rest } = course;
      return { ...rest, ...patch, byStudent: 'added' };
    });
    return refillElectives(settle(audit, answer, false, courses));
  }
  const courses = audit.courses.map((course): Course => {
    if (course.id !== courseId) return course;
    const byStudent =
      course.byStudent === 'added' && course.blockId !== ELECTIVE_BLOCK ? 'added' : 'changed';
    if (byStudent === 'added') return { ...course, ...patch, byStudent };
    const { status, credits, termTaken } = course;
    const asRead = course.asRead ?? { status, credits, ...(termTaken ? { termTaken } : {}) };
    return { ...course, ...patch, byStudent, asRead };
  });
  return refillElectives(withCourses(audit, courses));
}

/**
 * "Credits applied" includes in-progress work on most audits and leaves it out on some. The reading
 * closest to the credits known to be passed is used.
 */
export function earnedCredits(
  { applied, inProgress }: Pick<CreditsRead, 'applied' | 'inProgress'>,
  passed: number,
): number {
  if (applied === undefined) return passed;
  const without = Math.max(0, applied - inProgress);
  return Math.abs(applied - passed) < Math.abs(without - passed) ? applied : without;
}

/** Until every question is answered, a stated total is read as if no unclear course was passed. */
function earnedAfterAnswers({ creditsRead, unclear = [] }: DegreeAudit): number {
  const { listed, inProgress, applied } = creditsRead ?? { listed: 0, inProgress: 0 };
  const settled = applied === undefined || unclear.every((entry) => entry.passed !== undefined);
  const passed = settled ? unclear.filter((entry) => entry.passed) : [];
  return earnedCredits(
    { applied, inProgress },
    passed.reduce((sum, entry) => sum + entry.credits, listed),
  );
}

/** Stores an answer. Its credit follows from the audit's totals, not from adding the course. */
function settle(
  audit: DegreeAudit,
  entry: UnclearCourse,
  passed: boolean,
  courses: Course[],
): DegreeAudit {
  const next = {
    ...withCourses(audit, courses),
    unclear: audit.unclear?.map((other) => (other === entry ? { ...entry, passed } : other)),
  };
  const change = earnedAfterAnswers(next) - earnedAfterAnswers(audit);
  const countedByCourse = (passed ? entry.credits : 0) - (entry.passed ? entry.credits : 0);
  const listed = audit.courses.find((course) => course.id === entry.id);
  const wasNeeded = passed && listed?.status === 'remaining' && listed.byStudent !== 'added';
  const read = audit.creditsRead;
  return {
    ...next,
    creditsEarned: Math.max(0, next.creditsEarned + change - countedByCourse),
    ...(read
      ? {
          creditsRead: {
            ...read,
            unlisted: read.unlisted - change + (wasNeeded ? listed.credits : 0),
          },
        }
      : {}),
  };
}

/** Records whether the student passed a course whose grade could not be read. */
export function answerUnclear(audit: DegreeAudit, courseId: string, passed: boolean): DegreeAudit {
  const entry = audit.unclear?.find((course) => course.id === courseId);
  if (!entry) return audit;
  if (!passed) return refillElectives(settle(audit, entry, false, audit.courses));
  const { id, title, credits, blockId, termTaken } = entry;
  const course: Course = {
    id,
    code: id,
    title,
    credits,
    status: 'completed',
    offered: ['Spring', 'Summer', 'Fall'],
    blockId,
    placeholder: false,
    ...(termTaken ? { termTaken } : {}),
  };
  const others = audit.courses.filter((other) => other.id !== courseId);
  return refillElectives(settle(audit, entry, true, [...others, course]));
}

export function removeCourse(audit: DegreeAudit, courseId: string): DegreeAudit {
  const course = audit.courses.find((entry) => entry.id === courseId);
  if (!course) return audit;
  const trimmed: DegreeAudit = {
    ...withCourses(
      audit,
      audit.courses.filter((entry) => entry.id !== courseId),
    ),
    edges: audit.edges.filter((edge) => edge.from !== courseId && edge.to !== courseId),
  };
  // Refilling here would put back the elective that was just taken out.
  if (course.blockId === ELECTIVE_BLOCK) return trimmed;
  return refillElectives(
    course.byStudent === 'added'
      ? trimmed
      : { ...trimmed, removedIds: [...new Set([...(audit.removedIds ?? []), courseId])] },
  );
}

export function addCourse(
  audit: DegreeAudit,
  entry: Pick<Course, 'code' | 'title' | 'credits'>,
): DegreeAudit {
  if (audit.courses.some((course) => course.id === entry.code)) return audit;
  const course: Course = {
    ...entry,
    id: entry.code,
    status: 'remaining',
    offered: ['Spring', 'Summer', 'Fall'],
    blockId: ADDED_BLOCK,
    placeholder: false,
    byStudent: 'added',
  };
  const blocks = audit.blocks.some((block) => block.id === ADDED_BLOCK)
    ? audit.blocks
    : [...audit.blocks, { id: ADDED_BLOCK, title: 'Courses you added' }];
  const removedIds = audit.removedIds?.filter((id) => id !== entry.code);
  return refillElectives({
    ...withCourses(audit, [...audit.courses, course]),
    blocks,
    ...(removedIds ? { removedIds } : {}),
  });
}
