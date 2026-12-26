import { readValid, saveWork, themeItem, watchWork, wipeLocalData } from '../platform/storage';
import { initialState, type PlannerState } from './state';
import type { ThemeChoice } from './theme';

const TAB_ID = crypto.randomUUID();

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
  const { audit, tuition, aid, custom } = state;
  await saveWork({ audit, tuition, aid, custom }, TAB_ID);
}

export function watchOtherTabs(onChange: () => void): () => void {
  return watchWork(TAB_ID, onChange);
}

export async function loadTheme(): Promise<ThemeChoice> {
  return themeItem.getValue();
}

export async function saveTheme(theme: ThemeChoice): Promise<void> {
  await themeItem.setValue(theme);
}

export { wipeLocalData };
