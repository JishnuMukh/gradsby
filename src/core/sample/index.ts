import {
  type AidProfile,
  AUDIT_SCHEMA_VERSION,
  type Course,
  type DegreeAudit,
  type RequirementBlock,
  type TuitionProfile,
} from '../schema';
import { sampleCourses, sampleEdges } from './courses';

const BLOCK_TITLES: Record<string, string> = {
  'cs-core': 'Computer Science Core',
  'cs-electives': 'Computer Science Electives',
  capstone: 'Senior Capstone',
  math: 'Mathematics and Statistics',
  science: 'Natural Science',
  writing: 'Writing and Communication',
  language: 'World Language',
  'gen-ed': 'General Education',
};

function sumCredits(courses: Course[]): number {
  return courses.reduce((sum, course) => sum + course.credits, 0);
}

const blocks: RequirementBlock[] = Object.entries(BLOCK_TITLES).map(([id, title]) => {
  const courses = sampleCourses.filter((course) => course.blockId === id);
  return {
    id,
    title,
    creditsRequired: sumCredits(courses),
    // Degree audits count in-progress work as applied.
    creditsApplied: sumCredits(courses.filter((course) => course.status !== 'remaining')),
  };
});

export const sampleAudit: DegreeAudit = {
  schemaVersion: AUDIT_SCHEMA_VERSION,
  id: 'sample-bscs',
  source: 'sample',
  schoolName: 'Sample University',
  program: 'Sample Data — 120 cr B.S. Computer Science',
  creditsRequired: 120,
  creditsEarned: 51,
  creditsInProgress: 15,
  blocks,
  courses: sampleCourses,
  edges: sampleEdges,
  startTerm: { year: 2027, season: 'Spring' },
  createdAt: '2026-12-01T00:00:00.000Z',
};

/** Round, made-up figures in the range of a public in-state university. */
export const sampleTuition: TuitionProfile = {
  label: 'Sample rates (edit these)',
  flatRatePerTerm: 5600,
  bandMinCredits: 12,
  bandMaxCredits: 18,
  belowBandPerCredit: 470,
  overloadPerCredit: 470,
  summerPerCredit: 440,
  communityCollegePerCredit: 160,
  feesPerTerm: 780,
  summerFees: 220,
  housingPerTerm: 5400,
  summerHousing: 2100,
  booksPerTerm: 450,
  annualInflationPct: 3,
};

export const defaultAid: AidProfile = {
  fullTimeCreditsPerTerm: 12,
  pell: { enabled: true, studentAidIndex: 2500 },
  loans: {
    enabled: true,
    subsidizedAnnual: 5500,
    unsubsidizedAnnual: 2000,
    byProgress: 'dependent',
  },
  scholarships: [
    {
      id: 'sample-merit',
      name: 'Sample merit scholarship',
      amountPerTerm: 1500,
      requiresFullTime: true,
      termsRemaining: 4,
    },
  ],
  opportunity: { enabled: false, annualSalary: 70000, taxPct: 22 },
};
