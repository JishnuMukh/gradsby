import type { DegreeAudit } from '../../core/schema';
import { Button } from '../ui/controls';

interface TakenCoursesProps {
  audit: DegreeAudit;
  onSelect: (courseId: string) => void;
}

/** The map leaves out taken courses that nothing depends on, so a misread one is corrected here. */
export function TakenCourses({ audit, onSelect }: TakenCoursesProps) {
  const taken = audit.courses.filter((course) => course.status !== 'remaining');
  if (taken.length === 0) return null;
  return (
    <details>
      <summary>
        Courses counted as taken or in progress (<span className="figure">{taken.length}</span>)
      </summary>
      <ul className="mt-1">
        {taken.map((course) => (
          <li
            key={course.id}
            className="flex items-center justify-between gap-3 border-rule border-b"
          >
            <span className="min-w-0 truncate">
              <span className="figure">{course.code}</span>{' '}
              <span className="text-ink-2">
                {course.status === 'in-progress' ? 'in progress' : course.title}
              </span>
            </span>
            <Button
              variant="quiet"
              aria-label={`Correct ${course.code}`}
              onClick={() => onSelect(course.id)}
            >
              Correct
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}
