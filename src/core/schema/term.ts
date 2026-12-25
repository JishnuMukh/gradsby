import { z } from 'zod';

export const SeasonSchema = z.enum(['Spring', 'Summer', 'Fall']);
export type Season = z.infer<typeof SeasonSchema>;

export const TermSchema = z.object({
  year: z.number().int().min(1990).max(2100),
  season: SeasonSchema,
});
export type Term = z.infer<typeof TermSchema>;

const SEASON_INDEX: Record<Season, number> = { Spring: 0, Summer: 1, Fall: 2 };
const SEASONS: readonly Season[] = ['Spring', 'Summer', 'Fall'];
const END_MONTH: Record<Season, number> = { Spring: 5, Summer: 8, Fall: 12 };
const MONTH_NAME: Record<Season, string> = { Spring: 'May', Summer: 'Aug', Fall: 'Dec' };

/** Position on a continuous timeline of three terms per calendar year. */
export function termIndex(term: Term): number {
  return term.year * 3 + SEASON_INDEX[term.season];
}

export function termFromIndex(index: number): Term {
  const season = SEASONS[((index % 3) + 3) % 3] ?? 'Spring';
  return { year: Math.floor(index / 3), season };
}

export function compareTerms(a: Term, b: Term): number {
  return termIndex(a) - termIndex(b);
}

/** Stable string key, for example `2027-Fall`. */
export function termKey(term: Term): string {
  return `${term.year}-${term.season}`;
}

export function termFromKey(key: string): Term {
  const [year, season] = key.split('-');
  return TermSchema.parse({ year: Number(year), season });
}

export function termLabel(term: Term): string {
  return `${term.season} ${term.year}`;
}

/** Month a student finishing in this term graduates, for example `May 2028`. */
export function graduationLabel(term: Term): string {
  return `${MONTH_NAME[term.season]} ${term.year}`;
}

export function nextTerm(term: Term, includeSummer: boolean): Term {
  const next = termFromIndex(termIndex(term) + 1);
  return next.season === 'Summer' && !includeSummer ? nextTerm(next, includeSummer) : next;
}

/** Inclusive range. Summer terms are dropped unless requested. */
export function termRange(start: Term, end: Term, includeSummer: boolean): Term[] {
  const terms: Term[] = [];
  for (let i = termIndex(start); i <= termIndex(end); i += 1) {
    const term = termFromIndex(i);
    if (includeSummer || term.season !== 'Summer') terms.push(term);
  }
  return terms;
}

/**
 * Calendar year in which the academic year containing this term began.
 * Summer is treated as a trailer to the preceding Fall and Spring.
 */
export function academicYearStart(term: Term): number {
  return term.season === 'Fall' ? term.year : term.year - 1;
}

export function academicYearLabel(startYear: number): string {
  return `${startYear}–${String((startYear + 1) % 100).padStart(2, '0')}`;
}

/** Months between the end of two terms. Positive when `later` ends after `earlier`. */
export function monthsBetweenTermEnds(earlier: Term, later: Term): number {
  return (later.year - earlier.year) * 12 + (END_MONTH[later.season] - END_MONTH[earlier.season]);
}
