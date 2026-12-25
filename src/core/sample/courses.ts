import type { Course, CourseStatus, PrereqEdge, Season, Term } from '../schema';

const ANY: Season[] = ['Spring', 'Summer', 'Fall'];
const FALL_SPRING: Season[] = ['Spring', 'Fall'];
const IN_PROGRESS_TERM: Term = { year: 2026, season: 'Fall' };

function past(
  status: Exclude<CourseStatus, 'remaining'>,
  blockId: string,
  code: string,
  title: string,
  credits: number,
  grade?: string,
): Course {
  return {
    id: code,
    code,
    title,
    credits,
    status,
    offered: ANY,
    blockId,
    placeholder: false,
    ...(grade ? { grade } : {}),
    ...(status === 'in-progress' ? { termTaken: IN_PROGRESS_TERM } : {}),
  };
}

function remaining(
  blockId: string,
  code: string,
  title: string,
  credits: number,
  offered: Season[],
): Course {
  return {
    id: code,
    code,
    title,
    credits,
    status: 'remaining',
    offered,
    blockId,
    placeholder: false,
  };
}

function genEd(id: string, title: string): Course {
  return { ...remaining('gen-ed', 'GEN ED', title, 3, ANY), id, placeholder: true };
}

export const sampleCourses: Course[] = [
  past('transfer', 'writing', 'ENGL 101', 'College Writing I', 3, 'TR'),
  past('transfer', 'writing', 'ENGL 102', 'College Writing II', 3, 'TR'),
  past('transfer', 'gen-ed', 'HIST 110', 'World History to 1500', 3, 'TR'),
  past('transfer', 'gen-ed', 'PSYC 101', 'Introduction to Psychology', 3, 'TR'),
  past('transfer', 'language', 'SPAN 101', 'Elementary Spanish I', 4, 'TR'),
  past('completed', 'cs-core', 'CS 101', 'Introduction to Programming', 4, 'A-'),
  past('completed', 'cs-core', 'CS 102', 'Object-Oriented Programming', 4, 'B+'),
  past('completed', 'math', 'MATH 151', 'Calculus I', 4, 'B'),
  past('completed', 'math', 'MATH 152', 'Calculus II', 4, 'B-'),
  past('completed', 'science', 'PHYS 211', 'Physics I: Mechanics', 4, 'B'),
  past('completed', 'science', 'PHYS 211L', 'Physics I Laboratory', 1, 'A'),
  past('completed', 'science', 'BIOL 105', 'Human Biology', 3, 'B+'),
  past('completed', 'writing', 'COMM 110', 'Public Speaking', 3, 'A'),
  past('completed', 'gen-ed', 'PHIL 120', 'Critical Reasoning', 3, 'A-'),
  past('completed', 'gen-ed', 'ECON 101', 'Principles of Microeconomics', 3, 'B'),
  past('completed', 'gen-ed', 'UNIV 100', 'First-Year Seminar', 2, 'A'),
  past('in-progress', 'cs-core', 'CS 220', 'Systems Programming', 3),
  past('in-progress', 'math', 'MATH 220', 'Discrete Mathematics', 3),
  past('in-progress', 'math', 'MATH 240', 'Linear Algebra', 3),
  past('in-progress', 'gen-ed', 'PHIL 210', 'Ethics of Technology', 3),
  past('in-progress', 'gen-ed', 'SOC 101', 'Introduction to Sociology', 3),

  remaining('cs-core', 'CS 201', 'Data Structures', 3, FALL_SPRING),
  remaining('cs-core', 'CS 210', 'Computer Organization', 3, FALL_SPRING),
  remaining('cs-core', 'CS 330', 'Operating Systems', 3, ['Fall']),
  remaining('cs-core', 'CS 350', 'Algorithms', 3, FALL_SPRING),
  remaining('cs-core', 'CS 360', 'Software Engineering', 3, FALL_SPRING),
  remaining('cs-electives', 'CS 340', 'Database Systems', 3, FALL_SPRING),
  remaining('cs-electives', 'CS 445', 'Distributed Data Systems', 3, FALL_SPRING),
  remaining('cs-electives', 'CS 470', 'Machine Learning', 3, ['Spring']),
  remaining('cs-electives', 'CS 480', 'Theory of Computation', 3, ['Spring']),
  remaining('capstone', 'CS 490', 'Senior Capstone Project', 3, FALL_SPRING),
  remaining('math', 'STAT 301', 'Probability and Statistics', 3, FALL_SPRING),
  remaining('science', 'PHYS 212', 'Physics II: Electricity and Magnetism', 4, ANY),
  remaining('science', 'PHYS 212L', 'Physics II Laboratory', 1, ANY),
  remaining('language', 'SPAN 102', 'Elementary Spanish II', 4, ANY),
  remaining('writing', 'ENGL 301', 'Technical Writing', 3, ANY),
  genEd('gen-ed-arts', 'Fine Arts: choose one course'),
  genEd('gen-ed-global', 'Global Perspectives: choose one course'),
  genEd('gen-ed-humanities', 'Humanities: choose one course'),
];

function edge(from: string, to: string, kind: PrereqEdge['kind'] = 'prereq'): PrereqEdge {
  return { from, to, kind, source: 'sample' };
}

export const sampleEdges: PrereqEdge[] = [
  edge('CS 101', 'CS 102'),
  edge('MATH 151', 'MATH 152'),
  edge('PHYS 211', 'PHYS 211L', 'coreq'),
  edge('CS 102', 'CS 201'),
  edge('CS 102', 'CS 210'),
  edge('CS 220', 'CS 330'),
  edge('MATH 220', 'CS 350'),
  edge('MATH 240', 'CS 470'),
  edge('MATH 152', 'STAT 301'),
  edge('PHYS 211', 'PHYS 212'),
  edge('SPAN 101', 'SPAN 102'),
  edge('ENGL 102', 'ENGL 301'),

  edge('CS 201', 'CS 330'),
  edge('CS 201', 'CS 340'),
  edge('CS 201', 'CS 350'),
  edge('CS 201', 'CS 360'),
  edge('CS 210', 'CS 330'),
  edge('CS 210', 'CS 445'),
  edge('CS 340', 'CS 445'),
  edge('CS 350', 'CS 470'),
  edge('CS 350', 'CS 480'),
  edge('CS 350', 'CS 490'),
  edge('CS 360', 'CS 490'),
  edge('STAT 301', 'CS 470'),
  edge('PHYS 212', 'PHYS 212L', 'coreq'),
];
