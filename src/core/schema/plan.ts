import { z } from 'zod';
import { DegreeAuditSchema } from './audit';
import { AidProfileSchema, TuitionProfileSchema } from './finance';
import { TermSchema } from './term';

export const ScenarioPresetSchema = z.enum([
  'standard',
  'early-overload',
  'early-summer',
  'extended',
  'custom',
]);
export type ScenarioPreset = z.infer<typeof ScenarioPresetSchema>;

export const TermAllocationSchema = z.object({
  term: TermSchema,
  courseIds: z.array(z.string()),
});
export type TermAllocation = z.infer<typeof TermAllocationSchema>;

export const PlanConstraintsSchema = z.object({
  /** Null packs as early as the credit cap allows. */
  targetTerm: TermSchema.nullable(),
  maxCreditsPerTerm: z.number().min(1).max(30),
  allowSummer: z.boolean(),
  maxSummerCredits: z.number().min(0).max(18),
});
export type PlanConstraints = z.infer<typeof PlanConstraintsSchema>;

export const PlanScenarioSchema = z.object({
  id: ScenarioPresetSchema,
  constraints: PlanConstraintsSchema,
  /** Chronological. Empty terms may appear between planned ones. */
  terms: z.array(TermAllocationSchema),
  /** Courses the packer could not place under the constraints. */
  unplaced: z.array(z.object({ courseId: z.string(), reason: z.string() })),
  /** Summer courses taken at a community college and transferred in. */
  communityCollegeIds: z.array(z.string()),
});
export type PlanScenario = z.infer<typeof PlanScenarioSchema>;

/** Everything a user can export and restore. */
export const WorkspaceSchema = z.object({
  format: z.literal('ledgerpath-workspace'),
  version: z.literal(1),
  audit: DegreeAuditSchema,
  tuition: TuitionProfileSchema,
  aid: AidProfileSchema,
  custom: PlanScenarioSchema.nullable(),
});
export type Workspace = z.infer<typeof WorkspaceSchema>;
