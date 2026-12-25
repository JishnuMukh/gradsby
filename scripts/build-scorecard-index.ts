import { writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import { type School, SchoolIndexSchema, SchoolSchema } from '../src/core/finance/schools.ts';

const ENDPOINT = 'https://api.data.gov/ed/collegescorecard/v1/schools';
const OUTPUT = new URL('../public/data/schools-tuition.json', import.meta.url);
const PER_PAGE = 100;
const MAX_ATTEMPTS = 6;
const FIELDS = [
  'id',
  'school.name',
  'school.state',
  'latest.cost.tuition.in_state',
  'latest.cost.tuition.out_of_state',
];

const PageSchema = z.object({
  metadata: z.object({ total: z.number().int().min(0) }),
  results: z.array(
    z.object({
      id: z.number(),
      'school.name': z.string(),
      'school.state': z.string(),
      'latest.cost.tuition.in_state': z.number().nullish(),
      'latest.cost.tuition.out_of_state': z.number().nullish(),
    }),
  ),
});
type Page = z.infer<typeof PageSchema>;

async function fetchPage(page: number, apiKey: string): Promise<Page> {
  const url = new URL(ENDPOINT);
  url.search = new URLSearchParams({
    'school.operating': '1',
    fields: FIELDS.join(','),
    sort: 'id',
    per_page: String(PER_PAGE),
    page: String(page),
  }).toString();

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    // The header keeps the key out of URLs and logs: https://api.data.gov/docs/developer-manual/
    // Redirects are refused because fetch would forward the header to another host.
    const response = await fetch(url, { headers: { 'X-Api-Key': apiKey }, redirect: 'error' });
    if (response.ok) return PageSchema.parse(await response.json());
    if (response.status !== 429 && response.status < 500) {
      throw new Error(`Page ${page} failed with HTTP ${response.status}.`);
    }
    if (attempt < MAX_ATTEMPTS) {
      const retryAfter = Number(response.headers.get('retry-after'));
      const seconds = retryAfter > 0 ? retryAfter : 2 ** attempt;
      console.warn(`Page ${page}: HTTP ${response.status}, retrying in ${seconds} s.`);
      await sleep(seconds * 1000);
    }
  }
  throw new Error(
    `Page ${page} still failing after ${MAX_ATTEMPTS} attempts. The hourly quota may be used up.`,
  );
}

/** Null when Scorecard has no tuition for the school, which is common for certificate programs. */
function toSchool(result: Page['results'][number]): School | null {
  const parsed = SchoolSchema.safeParse({
    id: result.id,
    name: result['school.name'],
    state: result['school.state'],
    inState: result['latest.cost.tuition.in_state'],
    outOfState: result['latest.cost.tuition.out_of_state'],
  });
  return parsed.success ? parsed.data : null;
}

async function main(): Promise<void> {
  const apiKey = process.env.SCORECARD_API_KEY;
  if (!apiKey) {
    throw new Error('Set SCORECARD_API_KEY. Free keys: https://api.data.gov/signup/');
  }

  const results: Page['results'] = [];
  let total = Number.POSITIVE_INFINITY;
  for (let page = 0; page * PER_PAGE < total; page += 1) {
    const data = await fetchPage(page, apiKey);
    total = data.metadata.total;
    results.push(...data.results);
  }
  if (results.length < total) {
    throw new Error(`Expected ${total} schools but received ${results.length}.`);
  }

  const schools = results
    .map(toSchool)
    .filter((school) => school !== null)
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const index = SchoolIndexSchema.parse({
    generatedAt: new Date().toISOString(),
    source: 'U.S. Department of Education College Scorecard, https://collegescorecard.ed.gov/data/',
    note: 'Annual tuition and required fees from the latest Scorecard release, which lags the current year. Confirm with the school.',
    schools,
  });
  await writeFile(OUTPUT, `${JSON.stringify(index)}\n`);
  console.log(`Wrote ${schools.length} schools, skipped ${results.length - schools.length}.`);
}

await main();
