import { z } from 'zod';
import { storage, type WxtStorageItem } from '#imports';
import {
  type AidProfile,
  AidProfileSchema,
  type DegreeAudit,
  DegreeAuditSchema,
  type PlanScenario,
  PlanScenarioSchema,
  type TuitionProfile,
  TuitionProfileSchema,
} from '../core/schema';

export const ThemePreferenceSchema = z.enum(['system', 'light', 'dark']);
export type ThemePreference = z.infer<typeof ThemePreferenceSchema>;

/** Every key holds data from this device only. Bump `version` and add a migration on shape changes. */
export const auditItem = storage.defineItem<DegreeAudit | null>('local:audit', {
  fallback: null,
  version: 1,
});
export const tuitionItem = storage.defineItem<TuitionProfile | null>('local:tuition', {
  fallback: null,
  version: 1,
});
export const aidItem = storage.defineItem<AidProfile | null>('local:aid', {
  fallback: null,
  version: 1,
});
export const customScenarioItem = storage.defineItem<PlanScenario | null>('local:customScenario', {
  fallback: null,
  version: 1,
});
export const themeItem = storage.defineItem<ThemePreference>('local:theme', {
  fallback: 'system',
  version: 1,
});

/** Returns null for a missing value and for one that no longer matches its schema. */
export async function readValidItem<T>(
  item: Pick<WxtStorageItem<T | null, Record<string, unknown>>, 'getValue'>,
  schema: z.ZodType<T>,
): Promise<T | null> {
  const parsed = schema.safeParse(await item.getValue());
  return parsed.success ? parsed.data : null;
}

export const readValid = {
  audit: () => readValidItem(auditItem, DegreeAuditSchema),
  tuition: () => readValidItem(tuitionItem, TuitionProfileSchema),
  aid: () => readValidItem(aidItem, AidProfileSchema),
  customScenario: () => readValidItem(customScenarioItem, PlanScenarioSchema),
  theme: async (): Promise<ThemePreference> =>
    ThemePreferenceSchema.catch('system').parse(await themeItem.getValue()),
};

/** Clears the whole local area, including version markers and anything left by older releases. */
export async function wipeLocalData(): Promise<void> {
  await storage.clear('local');
}
