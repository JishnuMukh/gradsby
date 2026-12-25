import type { Term } from '../schema';

export interface CourseGraphInfo {
  /** Remaining courses that directly or transitively need this one. */
  unlocksCount: number;
  directUnlocks: string[];
  /** Remaining prerequisites of this course. Satisfied ones are excluded. */
  prerequisites: string[];
  corequisites: string[];
  /** Earliest zero-based term position allowed by prerequisites alone. */
  depth: number;
  /** Courses in the longest chain that starts here, including this one. */
  chainLength: number;
  /** Terms this course can slip without lengthening the longest chain. */
  slackTerms: number;
  bottleneck: boolean;
}

export interface GraphAnalysis {
  /** Topological order of remaining courses. Courses in a cycle come last. */
  order: string[];
  /** Each entry lists the courses in one prerequisite loop. */
  cycles: string[][];
  info: Record<string, CourseGraphInfo>;
  /** One longest chain, first course to last. */
  criticalPath: string[];
}

export type PlanIssueKind =
  | 'prerequisite-order'
  | 'corequisite-order'
  | 'not-offered'
  | 'over-credit-limit'
  | 'unplaced'
  | 'cycle';

export interface PlanIssue {
  kind: PlanIssueKind;
  courseId: string | null;
  /** The other course involved, for prerequisite and corequisite issues. */
  relatedId: string | null;
  term: Term | null;
  message: string;
}
