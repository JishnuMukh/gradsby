import { z } from 'zod';
import { browser, storage, type WxtStorageItem } from '#imports';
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
/** Names the planner tab behind the last write, so a tab can tell its own changes from others. */
const writerItem = storage.defineItem<string | null>('local:writer', { fallback: null });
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

interface SavedWork {
  audit: DegreeAudit;
  tuition: TuitionProfile;
  aid: AidProfile;
  custom: PlanScenario | null;
}

let writes = 0;

/** Saves everything in one write, so another tab never sees half of a change. */
export async function saveWork(work: SavedWork, writer: string): Promise<void> {
  writes += 1;
  await storage.setItems([
    { item: auditItem, value: work.audit },
    { item: tuitionItem, value: work.tuition },
    { item: aidItem, value: work.aid },
    { item: customScenarioItem, value: work.custom },
    // The count makes every write differ, since Chrome reports only values that changed.
    { item: writerItem, value: `${writer}:${writes}` },
  ]);
}

/** Calls back when saved work changes anywhere but in the planner tab named `writer`. */
export function watchWork(writer: string, onChange: () => void): () => void {
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string): void => {
    if (area !== 'local') return;
    const by = changes.writer?.newValue;
    if (typeof by === 'string' && by.startsWith(`${writer}:`)) return;
    if (['audit', 'tuition', 'aid', 'customScenario'].some((key) => key in changes)) onChange();
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

/** Clears the whole local area, including version markers and anything left by older releases. */
export async function wipeLocalData(): Promise<void> {
  await storage.clear('local');
}
