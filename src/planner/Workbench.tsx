import { ReactFlowProvider } from '@xyflow/react';
import { type Dispatch, useMemo, useRef, useState } from 'react';
import { termAt } from '../core/parser';
import {
  auditName,
  compareTerms,
  creditsLeft,
  type DegreeAudit,
  nextTerm,
  remainingCourses,
  type Term,
  termRange,
} from '../core/schema';
import { derivePlanner, earliestFinish, type PlannerView } from './derive';
import { CostLedger } from './ledger/CostLedger';
import { EstimateNote, Notices } from './ledger/Notices';
import { PlanChecks } from './ledger/PlanChecks';
import { Legend } from './map/Legend';
import { type MapMode, PlanMap } from './map/PlanMap';
import { NothingLeft } from './NothingLeft';
import { AddCourse } from './panels/AddCourse';
import { AidSheet } from './panels/AidSheet';
import { CHANGE_BAR_ID, ChangeBar } from './panels/ChangeBar';
import { CostSheet } from './panels/CostSheet';
import { CourseInspector } from './panels/CourseInspector';
import { DataSheet } from './panels/DataSheet';
import { PlanToolbar } from './panels/PlanToolbar';
import { ScenarioStrip } from './panels/ScenarioStrip';
import { TakenCourses } from './panels/TakenCourses';
import { activeScenario, type PlannerAction, type PlannerState } from './state';
import type { ThemeChoice } from './theme';
import { Button } from './ui/controls';
import { Wordmark } from './ui/Wordmark';
import { useWideWindow } from './useWideWindow';

type SheetName = 'costs' | 'aid' | 'data';

interface WorkbenchProps {
  state: PlannerState;
  dispatch: Dispatch<PlannerAction>;
  saveFailed: boolean;
  savedAuditName: string | null;
  onOpenSample: () => void;
  onOpenSaved: () => void;
  theme: ThemeChoice;
  onTheme: (theme: ThemeChoice) => void;
  onOpenFile: (state: PlannerState) => void;
  onOpenCourses: (audit: DegreeAudit) => void;
  onWipe: () => Promise<void>;
}

function AuditSwitcher(
  props: Pick<WorkbenchProps, 'state' | 'savedAuditName' | 'onOpenSample' | 'onOpenSaved'>,
) {
  const { state, savedAuditName, onOpenSample, onOpenSaved } = props;
  const isSample = state.audit.source === 'sample';
  return (
    <label className="flex min-w-0 items-center gap-2">
      <span className="sr-only">Audit</span>
      <select
        className="h-9 min-w-0 max-w-[46ch] truncate rounded-md bg-sheet px-2.5 font-semibold text-ink shadow-float"
        value={isSample ? 'sample' : 'saved'}
        onChange={(event) => (event.target.value === 'sample' ? onOpenSample() : onOpenSaved())}
      >
        <option value="sample">Sample Data — 120 cr B.S. Computer Science</option>
        {savedAuditName !== null || !isSample ? (
          <option value="saved">{isSample ? savedAuditName : auditName(state.audit)}</option>
        ) : null}
      </select>
    </label>
  );
}

function CreditSummary({ state }: { state: PlannerState }) {
  const { creditsEarned, creditsInProgress } = state.audit;
  return (
    <p className="whitespace-nowrap rounded-md bg-deck px-2.5 py-1 text-foam-2">
      <span className="figure text-foam">{creditsEarned}</span> earned,{' '}
      <span className="figure text-foam">{creditsInProgress}</span> in progress,{' '}
      <span className="figure font-semibold text-foam">{creditsLeft(state.audit)}</span> left
    </p>
  );
}

function termChoices(state: PlannerState, view: PlannerView): Term[] {
  const finish = view.active.cost.lastTerm ?? state.audit.startTerm;
  const last = compareTerms(finish, state.audit.startTerm) < 0 ? state.audit.startTerm : finish;
  return termRange(state.audit.startTerm, nextTerm(nextTerm(last, false), false), true);
}

/** Terms a plan can begin in: the one under way now, and enough later ones to cover time off. */
function startChoices(start: Term, currentTerm: Term): Term[] {
  const first = compareTerms(start, currentTerm) < 0 ? start : currentTerm;
  let last = currentTerm;
  for (let count = 0; count < 6; count += 1) last = nextTerm(last, false);
  return termRange(first, compareTerms(start, last) > 0 ? start : last, true);
}

const NOTES_SHOWN = 2;

function AuditNotes({ notes, onDismiss }: { notes: string[]; onDismiss: () => void }) {
  const hidden = notes.slice(NOTES_SHOWN);
  return (
    <section
      aria-label="Notes from reading your courses"
      className="panel mx-3 flex max-h-48 shrink-0 items-start justify-between gap-4 overflow-y-auto bg-warn-wash px-4 py-2.5 wide:mx-5"
    >
      <div>
        <ul>
          {notes.slice(0, NOTES_SHOWN).map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
        {hidden.length > 0 ? (
          <details>
            <summary>{hidden.length} more to check</summary>
            <ul>
              {hidden.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
      <Button variant="quiet" className="h-6" onClick={onDismiss}>
        Dismiss
      </Button>
    </section>
  );
}

function focusCard(courseId: string) {
  const card = `.react-flow__node-course[data-id="${CSS.escape(courseId)}"]`;
  const target = document.querySelector<HTMLElement>(card);
  if (target) target.focus();
  else focusChanges();
}

/** A control that vanishes would drop focus to the page. The change bar is always there. */
function focusChanges() {
  document.getElementById(CHANGE_BAR_ID)?.focus();
}

export function Workbench(props: WorkbenchProps) {
  const { state, dispatch } = props;
  const [mode, setMode] = useState<MapMode>('term');
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [adding, setAdding] = useState(false);
  const [byKeyboard, setByKeyboard] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const wide = useWideWindow();
  const view = useMemo(() => derivePlanner(state), [state]);
  const { audit, aid, tuition, selectedId } = state;
  const scenario = activeScenario(state);
  const selected = audit.courses.find((course) => course.id === selectedId) ?? null;
  const currentTerm = termAt(new Date());
  const done = remainingCourses(audit).length === 0;

  function select(courseId: string | null, byKeyboard = false) {
    setAdding(false);
    setByKeyboard(byKeyboard);
    dispatch({ type: 'select', courseId });
  }

  /** For buttons that vanish once their problem is settled. */
  function dispatchFromCheck(action: PlannerAction) {
    focusChanges();
    dispatch(action);
  }

  function closeAdding() {
    setAdding(false);
    addButton.current?.focus();
  }

  function closeDetails() {
    if (selectedId) focusCard(selectedId);
    select(null);
  }

  return (
    <div className="on-scene isolate bg-sea flex min-h-dvh min-w-[600px] flex-col gap-3 pb-3 wide:h-dvh wide:pb-5">
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 bg-(image:--scene-planner) bg-cover bg-left wide:bg-center"
      />
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 px-3 pt-3 wide:px-5">
        <Wordmark />
        <AuditSwitcher {...props} />
        <CreditSummary state={state} />
        <nav aria-label="Edit this plan" className="ml-auto flex gap-2">
          <Button
            ref={addButton}
            variant="float"
            onClick={() => {
              select(null);
              setAdding(true);
            }}
          >
            Add course
          </Button>
          <Button variant="float" onClick={() => setSheet('costs')}>
            Edit costs
          </Button>
          <Button variant="float" onClick={() => setSheet('aid')}>
            Edit aid
          </Button>
          <Button variant="float" onClick={() => setSheet('data')}>
            Data and settings
          </Button>
        </nav>
      </header>
      {props.saveFailed ? (
        <p role="alert" className="panel mx-3 bg-stop-wash px-4 py-2.5 wide:mx-5">
          Changes could not be saved in this browser. Open Data and settings, then Save plan, to
          keep them.
        </p>
      ) : null}
      {audit.notes?.length ? (
        <AuditNotes
          notes={audit.notes}
          onDismiss={() => dispatchFromCheck({ type: 'dismiss-notes' })}
        />
      ) : null}
      {done ? null : (
        <ScenarioStrip
          scenarios={view.scenarios}
          activeId={view.active.scenario.id}
          startTerm={audit.startTerm}
          onActivate={(id) => dispatch({ type: 'activate', id })}
        />
      )}
      <div className="min-h-0 flex-1 space-y-3 px-3 wide:grid wide:grid-cols-[minmax(0,1fr)_420px] roomy:grid-cols-[minmax(0,1fr)_468px] wide:gap-4 wide:space-y-0 wide:px-5">
        <main className="flex min-h-0 flex-col gap-3">
          {done ? null : (
            <PlanToolbar
              scenario={scenario}
              lastTerm={view.active.cost.lastTerm}
              startTerm={audit.startTerm}
              startChoices={startChoices(audit.startTerm, currentTerm)}
              onStart={(term) => dispatch({ type: 'set-start', term })}
              bandMaxCredits={tuition.bandMaxCredits}
              mode={mode}
              onMode={setMode}
              onConstrain={(constraints) => dispatch({ type: 'constrain', constraints })}
            />
          )}
          {done ? (
            <NothingLeft
              audit={audit}
              onAddElectives={() => dispatchFromCheck({ type: 'add-electives' })}
            />
          ) : (
            <div className="-mx-3 h-[560px] overflow-clip wide:mr-0 wide:-ml-5 wide:h-auto wide:min-h-0 wide:flex-1">
              <ReactFlowProvider>
                <PlanMap
                  audit={audit}
                  scenario={scenario}
                  cost={view.active.cost}
                  issues={view.active.issues}
                  analysis={view.analysis}
                  mode={mode}
                  scrollsWithWheel={wide}
                  selectedId={selectedId}
                  fullTimeCredits={aid.fullTimeCreditsPerTerm}
                  onSelect={select}
                  onMove={(courseId, term) => dispatch({ type: 'move', courseId, term })}
                  onConnect={(from, to) => dispatch({ type: 'add-prerequisite', from, to })}
                />
              </ReactFlowProvider>
            </div>
          )}
          <div className="rounded-lg bg-deck-strong">
            <ChangeBar
              status={state.status}
              canUndo={state.history.length > 0}
              canReset={state.custom !== null}
              onUndo={() => dispatch({ type: 'undo' })}
              onReset={() => dispatch({ type: 'reset-plan' })}
            />
            {done ? null : <Legend />}
          </div>
        </main>
        <aside
          aria-label="Course and cost details"
          className="panel space-y-5 p-5 wide:max-h-full wide:self-start wide:overflow-y-auto"
        >
          {adding ? (
            <AddCourse
              audit={audit}
              onAdd={(course) => {
                closeAdding();
                dispatch({ type: 'add-course', course });
              }}
              onClose={closeAdding}
            />
          ) : null}
          {selected ? (
            <CourseInspector
              key={selected.id}
              audit={audit}
              course={selected}
              info={view.analysis.info[selected.id] ?? null}
              scenario={scenario}
              termChoices={termChoices(state, view)}
              takeFocus={byKeyboard || !wide}
              onClose={closeDetails}
              onMove={(term) => dispatch({ type: 'move', courseId: selected.id, term })}
              onCorrect={(patch) =>
                dispatch({ type: 'correct-course', courseId: selected.id, patch })
              }
              onRemove={() => {
                focusChanges();
                dispatch({ type: 'remove-course', courseId: selected.id });
              }}
              onToggleCommunityCollege={() =>
                dispatch({ type: 'toggle-community-college', courseId: selected.id })
              }
              onAddPrerequisite={(from) =>
                dispatch({ type: 'add-prerequisite', from, to: selected.id })
              }
              onRemovePrerequisite={(edge) => dispatch({ type: 'remove-prerequisite', edge })}
            />
          ) : null}
          <PlanChecks
            audit={audit}
            tuition={tuition}
            aid={aid}
            currentTerm={currentTerm}
            openTerm={nextTerm(currentTerm, false)}
            onEditCosts={() => setSheet('costs')}
            onEditAid={() => setSheet('aid')}
            onAnswer={(courseIds, passed) =>
              dispatchFromCheck({ type: 'answer-unclear', courseIds, passed })
            }
            onStart={(term) => dispatchFromCheck({ type: 'set-start', term })}
            onAddElectives={() => dispatchFromCheck({ type: 'add-electives' })}
          />
          {done ? null : (
            <>
              <Notices
                scenario={scenario}
                issues={view.active.issues}
                notices={view.active.cost.notices}
                earliest={view.active.cost.complete ? null : earliestFinish(audit, scenario)}
                onUseEarliest={(targetTerm) =>
                  dispatchFromCheck({
                    type: 'constrain',
                    constraints: { ...scenario.constraints, targetTerm },
                  })
                }
              />
              <CostLedger
                scenarios={view.scenarios}
                active={view.active}
                showEarnings={aid.opportunity.enabled}
              />
            </>
          )}
          <TakenCourses audit={audit} onSelect={(courseId) => select(courseId, true)} />
          <EstimateNote />
        </aside>
      </div>
      <CostSheet
        open={sheet === 'costs'}
        tuition={tuition}
        onChange={(next) => dispatch({ type: 'set-tuition', tuition: next })}
        onClose={() => setSheet(null)}
      />
      <AidSheet
        open={sheet === 'aid'}
        aid={aid}
        creditsEarned={audit.creditsEarned}
        onChange={(next) => dispatch({ type: 'set-aid', aid: next })}
        onClose={() => {
          setSheet(null);
          if (!aid.reviewed) dispatch({ type: 'set-aid', aid: { ...aid, reviewed: true } });
        }}
      />
      <DataSheet
        open={sheet === 'data'}
        state={state}
        view={view}
        theme={props.theme}
        onTheme={props.onTheme}
        savedAuditName={props.savedAuditName}
        onOpenFile={(next) => {
          setSheet(null);
          props.onOpenFile(next);
        }}
        onOpenCourses={(courses) => {
          setSheet(null);
          props.onOpenCourses(courses);
        }}
        onWipe={props.onWipe}
        onClose={() => setSheet(null)}
      />
    </div>
  );
}
