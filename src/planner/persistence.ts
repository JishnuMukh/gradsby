import {
  aidItem,
  auditItem,
  customScenarioItem,
  readValid,
  themeItem,
  tuitionItem,
  wipeLocalData,
} from '../platform/storage';
import { initialState, type PlannerState } from './state';
import type { ThemeChoice } from './theme';

export async function loadSavedState(): Promise<PlannerState | null> {
  const [audit, tuition, aid, custom] = await Promise.all([
    readValid.audit(),
    readValid.tuition(),
    readValid.aid(),
    readValid.customScenario(),
  ]);
  return audit ? initialState(audit, { tuition, aid, custom }) : null;
}

/** The sample stays in memory so trying it never overwrites a saved audit. */
export async function saveState(state: PlannerState): Promise<void> {
  if (state.audit.source === 'sample') return;
  await Promise.all([
    auditItem.setValue(state.audit),
    tuitionItem.setValue(state.tuition),
    aidItem.setValue(state.aid),
    customScenarioItem.setValue(state.custom),
  ]);
}

export async function loadTheme(): Promise<ThemeChoice> {
  return themeItem.getValue();
}

export async function saveTheme(theme: ThemeChoice): Promise<void> {
  await themeItem.setValue(theme);
}

export { wipeLocalData };
