import { useEffect, useReducer, useRef, useState } from 'react';
import { auditName, type DegreeAudit } from '../core/schema';
import { loadSavedState, saveState, saveTheme, watchOtherTabs, wipeLocalData } from './persistence';
import { StartScreen } from './StartScreen';
import {
  initialState,
  type PlannerAction,
  type PlannerState,
  plannerReducer,
  sampleState,
} from './state';
import { type ThemeChoice, useAppliedTheme } from './theme';
import { Workbench } from './Workbench';

type AppState = PlannerState | null;
type AppAction = PlannerAction | { type: 'close' };

function appReducer(state: AppState, action: AppAction): AppState {
  if (action.type === 'close') return null;
  if (action.type === 'load') return action.state;
  return state ? plannerReducer(state, action) : null;
}

/** Reloading should show the same thing, so the address follows what is open. */
function showSourceInAddress(isSample: boolean) {
  const url = new URL(location.href);
  if (isSample) url.searchParams.set('source', 'sample');
  else url.searchParams.delete('source');
  if (url.href !== location.href) history.replaceState(null, '', url);
}

interface AppProps {
  initial: PlannerState | null;
  initialTheme: ThemeChoice;
  savedAuditName: string | null;
}

export function App({ initial, initialTheme, savedAuditName }: AppProps) {
  const [state, dispatch] = useReducer(appReducer, initial);
  const [theme, setTheme] = useState(initialTheme);
  const [savedName, setSavedName] = useState(savedAuditName);
  const [saveFailed, setSaveFailed] = useState(false);
  /** The state as last read from storage. Writing it back would undo a newer change elsewhere. */
  const unchanged = useRef(initial);
  useAppliedTheme(theme);

  const isSample = state?.audit.source === 'sample';
  useEffect(() => showSourceInAddress(isSample), [isSample]);

  const { audit, tuition, aid, custom } = state ?? {};
  // biome-ignore lint/correctness/useExhaustiveDependencies: selecting a course is not worth a write
  useEffect(() => {
    if (!state || isSample) return;
    const stored = unchanged.current;
    if (
      stored?.audit === audit &&
      stored?.tuition === tuition &&
      stored?.aid === aid &&
      stored?.custom === custom
    ) {
      return;
    }
    unchanged.current = null;
    setSavedName(auditName(state.audit));
    saveState(state).then(
      () => setSaveFailed(false),
      (error: unknown) => {
        console.error('Plan could not be saved', error);
        setSaveFailed(true);
      },
    );
  }, [audit, tuition, aid, custom, isSample]);

  useEffect(
    () =>
      watchOtherTabs(() => {
        void loadSavedState().then((saved) => {
          setSavedName(saved ? auditName(saved.audit) : null);
          if (isSample) return;
          unchanged.current = saved;
          dispatch(saved ? { type: 'load', state: saved } : { type: 'close' });
        });
      }),
    [isSample],
  );

  function openFile(next: PlannerState) {
    unchanged.current = null;
    dispatch({ type: 'load', state: next });
  }

  /** Prices and aid belong to the student, not to one list of courses, so a paste keeps them. */
  async function openCourses(pasted: DegreeAudit) {
    const saved = await loadSavedState();
    openFile(initialState(pasted, { tuition: saved?.tuition, aid: saved?.aid }));
  }

  async function openSaved() {
    const saved = await loadSavedState();
    if (!saved) return;
    unchanged.current = saved;
    dispatch({ type: 'load', state: saved });
  }

  async function wipe() {
    // Closing first stops the save effect from writing the plan back after the wipe.
    dispatch({ type: 'close' });
    setSavedName(null);
    setTheme('system');
    await wipeLocalData();
  }

  const loaders = {
    savedAuditName: savedName,
    onOpenFile: openFile,
    onOpenCourses: (pasted: DegreeAudit) => void openCourses(pasted),
    onOpenSample: () => dispatch({ type: 'load', state: sampleState() }),
  };
  if (!state) return <StartScreen {...loaders} onOpenSaved={() => void openSaved()} />;
  return (
    <Workbench
      {...loaders}
      state={state}
      dispatch={dispatch}
      saveFailed={saveFailed}
      onOpenSaved={() => void openSaved()}
      theme={theme}
      onTheme={(next) => {
        setTheme(next);
        void saveTheme(next);
      }}
      onWipe={wipe}
    />
  );
}
