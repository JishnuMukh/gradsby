import { z } from 'zod';

const money = z.number().min(0).max(1_000_000);

export const TuitionProfileSchema = z.object({
  label: z.string().max(200),
  /** One charge covering any Fall or Spring load inside the band. */
  flatRatePerTerm: money,
  bandMinCredits: z.number().min(1).max(30),
  bandMaxCredits: z.number().min(1).max(30),
  belowBandPerCredit: money,
  overloadPerCredit: money,
  summerPerCredit: money,
  communityCollegePerCredit: money,
  feesPerTerm: money,
  summerFees: money,
  housingPerTerm: money,
  summerHousing: money,
  booksPerTerm: money,
  /** Whole percent applied once per academic year after the one the plan starts in. */
  annualInflationPct: z.number().min(0).max(25),
  /** Prices the student entered or accepted. Every other one is still a sample figure. */
  confirmed: z.array(z.string()).optional(),
});
export type TuitionProfile = z.infer<typeof TuitionProfileSchema>;

export const PRICE_FIELDS = [
  'flatRatePerTerm',
  'belowBandPerCredit',
  'overloadPerCredit',
  'summerPerCredit',
  'communityCollegePerCredit',
  'feesPerTerm',
  'summerFees',
  'housingPerTerm',
  'summerHousing',
  'booksPerTerm',
] as const satisfies readonly (keyof TuitionProfile)[];
export type PriceField = (typeof PRICE_FIELDS)[number];

export function samplePrices(tuition: TuitionProfile): PriceField[] {
  return PRICE_FIELDS.filter((field) => !tuition.confirmed?.includes(field));
}

export const ScholarshipSchema = z.object({
  id: z.string().min(1),
  name: z.string().max(120),
  /** Paid each Fall and Spring term. */
  amountPerTerm: money,
  requiresFullTime: z.boolean(),
  /** Fall and Spring terms of eligibility left, counted from the first planned term. */
  termsRemaining: z.number().int().min(0).max(20),
});
export type Scholarship = z.infer<typeof ScholarshipSchema>;

export const AidProfileSchema = z.object({
  /**
   * Credits the school counts as full-time in one Fall or Spring term. Twelve is the federal floor
   * for undergraduates. Graduate aid follows other rules and is not modeled.
   */
  fullTimeCreditsPerTerm: z.number().min(1).max(30),
  pell: z.object({
    enabled: z.boolean(),
    studentAidIndex: z.number().int().min(-1500).max(999_999),
  }),
  loans: z.object({
    enabled: z.boolean(),
    /** Full annual limits before any less-than-full-time reduction. */
    subsidizedAnnual: money,
    unsubsidizedAnnual: money,
    /**
     * When set, each academic year uses the federal limit for the credits earned by then, and the two
     * amounts above are ignored.
     */
    byProgress: z.enum(['dependent', 'independent']).optional(),
  }),
  scholarships: z.array(ScholarshipSchema).max(20),
  opportunity: z.object({
    enabled: z.boolean(),
    annualSalary: money,
    /** Share of salary lost to tax, as a whole percent. Zero compares gross pay. */
    taxPct: z.number().min(0).max(70),
  }),
  /** True once the student has looked at these settings, so assumptions stop being flagged. */
  reviewed: z.boolean().optional(),
});
export type AidProfile = z.infer<typeof AidProfileSchema>;
