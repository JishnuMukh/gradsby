import { useEffect, useReducer, useState } from 'react';
import { loadSavedState, saveState, saveTheme, wipeLocalData } from './persistence';
import { StartScreen } from './StartScreen';
import { type PlannerAction, type PlannerState, plannerReducer, sampleState } from './state';
import { type ThemeChoice, useAppliedTheme } from './theme';
import { Workbench } from './Workbench';

type AppState = PlannerState | null;
type AppAction = PlannerAction | { type: 'close' };

function appReducer(state: AppState, action: AppAction): AppState {
  if (action.type === 'close') return null;
  if (action.type === 'load') return action.state;
  return state ? plannerReducer(state, action) : null;
}

interface AppProps {
  initial: PlannerState | null;
  initialTheme: ThemeChoice;
  savedAuditName: string | null;
}

export function App({ initial, initialTheme, savedAuditName }: AppProps) {
  const [state, dispatch] = useReducer(appReducer, initial);
  const [theme, setTheme] = useState(initialTheme);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [savedName, setSavedName] = useState(savedAuditName);
  const [saveFailed, setSaveFailed] = useState(false);
  useAppliedTheme(theme);

  useEffect(() => {
    if (!state || state.audit.source === 'sample') return;
    setSavedName(state.audit.program);
    saveState(state).then(
      () => setSaveFailed(false),
      (error: unknown) => {
        console.error('Plan could not be saved', error);
        setSaveFailed(true);
      },
    );
  }, [state]);

  function load(next: PlannerState, notes: string[]) {
    setWarnings(notes);
    dispatch({ type: 'load', state: next });
  }

  async function openSaved() {
    const saved = await loadSavedState();
    if (saved) load(saved, []);
  }

  async function wipe() {
    // Closing first stops the save effect from writing the plan back after the wipe.
    dispatch({ type: 'close' });
    setSavedName(null);
    setTheme('system');
    await wipeLocalData();
  }

  if (!state) {
    return <StartScreen onSample={() => load(sampleState(), [])} onLoad={load} />;
  }
  return (
    <Workbench
      state={state}
      dispatch={dispatch}
      warnings={
        saveFailed
          ? ['Changes could not be saved in this browser. Export JSON to keep them.', ...warnings]
          : warnings
      }
      onDismissWarnings={() => {
        setWarnings([]);
        setSaveFailed(false);
      }}
      savedAuditName={savedName}
      onOpenSample={() => load(sampleState(), [])}
      onOpenSaved={() => void openSaved()}
      theme={theme}
      onTheme={(next) => {
        setTheme(next);
        void saveTheme(next);
      }}
      onLoad={load}
      onWipe={wipe}
    />
  );
}
