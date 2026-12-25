import { z } from 'zod';
import type { TuitionProfile } from '../schema';
// The explicit extension lets scripts/build-scorecard-index.ts load this file in plain Node.
import { toCents } from './money.ts';

const annualTuition = z.number().min(0).max(1_000_000);

export const SchoolSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1).max(180),
  state: z.string().length(2),
  /** Annual tuition and required fees for a full-time undergraduate. */
  inState: annualTuition,
  outOfState: annualTuition,
});
export type School = z.infer<typeof SchoolSchema>;

export const SchoolIndexSchema = z.object({
  generatedAt: z.iso.datetime(),
  source: z.string(),
  note: z.string(),
  schools: z.array(SchoolSchema),
});
export type SchoolIndex = z.infer<typeof SchoolIndexSchema>;

export type Residency = 'in-state' | 'out-of-state';

/** Throws a ZodError when the data does not match. */
export function parseSchoolIndex(json: unknown): SchoolIndex {
  return SchoolIndexSchema.parse(json);
}

/** Splits annual tuition over two terms, and over 24 credits for loads below the flat band. */
export function tuitionFromSchool(
  school: School,
  residency: Residency,
  base: TuitionProfile,
): TuitionProfile {
  const annual = residency === 'in-state' ? school.inState : school.outOfState;
  return {
    ...base,
    label: `${school.name} (${residency})`,
    flatRatePerTerm: toCents(annual / 2),
    belowBandPerCredit: toCents(annual / 24),
  };
}
