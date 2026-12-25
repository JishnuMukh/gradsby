import { compareTerms, nextTerm, type Season, type Term, TermSchema } from '../schema';

const SEASON_WORDS: Record<string, Season> = {
  spring: 'Spring',
  // The schema has no winter season. A January session belongs to the spring that follows it.
  winter: 'Spring',
  summer: 'Summer',
  fall: 'Fall',
  autumn: 'Fall',
};

const SEASON = '(spring|summer|fall|autumn|winter)';
const SEASON_FIRST = new RegExp(
  `\\b${SEASON}(?:\\s+(?:semester|quarter|term|session))?\\s+(\\d{4})\\b`,
  'i',
);
const YEAR_FIRST = new RegExp(`\\b(\\d{4})\\s+${SEASON}\\b`, 'i');

export function parseTerm(text: string): Term | null {
  const seasonFirst = SEASON_FIRST.exec(text);
  const yearFirst = seasonFirst ? null : YEAR_FIRST.exec(text);
  const word = seasonFirst?.[1] ?? yearFirst?.[2];
  const year = seasonFirst?.[2] ?? yearFirst?.[1];
  if (!word || !year) return null;
  const parsed = TermSchema.safeParse({
    year: Number(year),
    season: SEASON_WORDS[word.toLowerCase()],
  });
  return parsed.success ? parsed.data : null;
}

export function parseSeasons(text: string): Season[] {
  const found = new Set<Season>();
  for (const word of text.toLowerCase().match(/[a-z]+/g) ?? []) {
    const season = SEASON_WORDS[word];
    if (season) found.add(season);
  }
  return [...found];
}

export function termAt(now: Date): Term {
  const month = now.getMonth();
  const season: Season = month < 5 ? 'Spring' : month < 8 ? 'Summer' : 'Fall';
  return { year: now.getFullYear(), season };
}

/**
 * First Fall or Spring still open for planning. An old audit can list in-progress terms that
 * have since ended, so the result is never earlier than the term after today.
 */
export function firstOpenTerm(inProgress: readonly Term[], now: Date): Term {
  const latest = [termAt(now), ...inProgress].reduce((a, b) => (compareTerms(a, b) >= 0 ? a : b));
  return nextTerm(latest, false);
}
