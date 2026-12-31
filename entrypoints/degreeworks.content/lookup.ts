import { type Catalog, type CourseDetails, readCourseReply } from '../../src/core/parser';

const AT_ONCE = 4;
const MOST_COURSES = 60;
const TIMEOUT_MS = 8000;

/** Degree Works serves its pages and course details under one path, which differs by school. */
function courseUrl(page: Location, code: string): URL | null {
  const root = /^(.*)\/worksheets?\b/i.exec(page.pathname)?.[1];
  if (root === undefined) return null;
  const split = code.lastIndexOf(' ');
  const url = new URL(`${root}/api/course-link`, page.origin);
  url.searchParams.set('discipline', code.slice(0, split));
  url.searchParams.set('number', code.slice(split + 1));
  return url;
}

async function askAbout(url: URL): Promise<unknown> {
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    credentials: 'same-origin',
    // An expired sign-in redirects to a login page on another site. Nothing should follow it there.
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Course details answered ${response.status}`);
  return response.json();
}

/**
 * Asks the student's own Degree Works site what it shows when they click a course. Runs only after
 * they choose to read the audit, and sends nothing but the course code.
 */
export async function lookUpCourses(codes: readonly string[]): Promise<Catalog> {
  const courses = new Map<string, CourseDetails>();
  const queue = codes.slice(0, MOST_COURSES);
  let failures = 0;

  async function work(): Promise<void> {
    for (let code = queue.shift(); code !== undefined; code = queue.shift()) {
      // A site that fails every first try does not offer this, so the rest are not asked.
      if (failures >= AT_ONCE && courses.size === 0) return;
      const url = courseUrl(window.location, code);
      if (!url) return;
      try {
        const details = readCourseReply(await askAbout(url), code);
        if (details) courses.set(code, details);
      } catch (error) {
        failures += 1;
        console.warn(`Gradsby could not look up ${code}`, error);
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return { courses, missed: codes.filter((code) => !courses.has(code)) };
}
