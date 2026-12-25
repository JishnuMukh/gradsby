import { ReactFlowProvider } from '@xyflow/react';
import { type Dispatch, useMemo, useState } from 'react';
import { sampleTuition } from '../core/sample';
import { compareTerms, creditsLeft, nextTerm, type Term, termRange } from '../core/schema';
import { derivePlanner, earliestFinish, type PlannerView } from './derive';
import { CostLedger } from './ledger/CostLedger';
import { EstimateNote, Notices } from './ledger/Notices';
import { PlanChecks } from './ledger/PlanChecks';
import { Legend } from './map/Legend';
import { type MapMode, PlanMap } from './map/PlanMap';
import { AidSheet } from './panels/AidSheet';
import { CostSheet } from './panels/CostSheet';
import { CourseInspector } from './panels/CourseInspector';
import { DataSheet } from './panels/DataSheet';
import { PlanToolbar } from './panels/PlanToolbar';
import { ScenarioStrip } from './panels/ScenarioStrip';
import { activeScenario, type PlannerAction, type PlannerState } from './state';
import type { ThemeChoice } from './theme';
import { Button } from './ui/controls';

type SheetName = 'costs' | 'aid' | 'data';

interface WorkbenchProps {
  state: PlannerState;
  dispatch: Dispatch<PlannerAction>;
  warnings: string[];
  onDismissWarnings: () => void;
  savedAuditName: string | null;
  onOpenSample: () => void;
  onOpenSaved: () => void;
  theme: ThemeChoice;
  onTheme: (theme: ThemeChoice) => void;
  onLoad: (state: PlannerState, warnings: string[]) => void;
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
        className="h-8 min-w-0 max-w-[46ch] truncate rounded-md border border-rule-strong bg-sheet px-2 font-medium"
        value={isSample ? 'sample' : 'saved'}
        onChange={(event) => (event.target.value === 'sample' ? onOpenSample() : onOpenSaved())}
      >
        <option value="sample">Sample Data — 120 cr B.S. Computer Science</option>
        {savedAuditName !== null || !isSample ? (
          <option value="saved">{isSample ? savedAuditName : state.audit.program}</option>
        ) : null}
      </select>
    </label>
  );
}

function CreditSummary({ state }: { state: PlannerState }) {
  const { creditsEarned, creditsInProgress } = state.audit;
  return (
    <p className="whitespace-nowrap text-ink-2">
      <span className="figure text-ink">{creditsEarned}</span> earned,{' '}
      <span className="figure text-ink">{creditsInProgress}</span> in progress,{' '}
      <span className="figure font-semibold text-ink">{creditsLeft(state.audit)}</span> left
    </p>
  );
}

function termChoices(state: PlannerState, view: PlannerView): Term[] {
  const finish = view.active.cost.lastTerm ?? state.audit.startTerm;
  const last = compareTerms(finish, state.audit.startTerm) < 0 ? state.audit.startTerm : finish;
  return termRange(state.audit.startTerm, nextTerm(nextTerm(last, false), false), true);
}

function Banner({ children, onDismiss }: { children: React.ReactNode; onDismiss?: () => void }) {
  return (
    <div className="flex items-start justify-between gap-4 border-warn border-b bg-warn-wash px-4 py-2">
      <div>{children}</div>
      {onDismiss ? (
        <Button variant="quiet" className="h-6" onClick={onDismiss}>
          Dismiss
        </Button>
      ) : null}
    </div>
  );
}

export function Workbench(props: WorkbenchProps) {
  const { state, dispatch, warnings, onDismissWarnings } = props;
  const [mode, setMode] = useState<MapMode>('term');
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const view = useMemo(() => derivePlanner(state), [state]);
  const { audit, aid, tuition, selectedId } = state;
  const scenario = activeScenario(state);
  const selected = audit.courses.find((course) => course.id === selectedId) ?? null;
  const usesSampleRates = audit.source !== 'sample' && tuition.label === sampleTuition.label;

  return (
    <div className="flex h-dvh min-w-[1080px] flex-col">
      <header className="flex h-12 shrink-0 items-center gap-4 border-rule border-b px-4">
        <h1 className="whitespace-nowrap font-extrabold font-display text-[16px] tracking-tight">
          LedgerPath
        </h1>
        <AuditSwitcher {...props} />
        <CreditSummary state={state} />
        <nav aria-label="Settings" className="ml-auto flex gap-2">
          <Button onClick={() => setSheet('costs')}>Edit costs</Button>
          <Button onClick={() => setSheet('aid')}>Edit aid</Button>
          <Button onClick={() => setSheet('data')}>Data and settings</Button>
        </nav>
      </header>
      {warnings.length > 0 ? (
        <Banner onDismiss={onDismissWarnings}>
          <ul>
            {warnings.slice(0, 5).map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
            {warnings.length > 5 ? <li>{warnings.length - 5} more lines need a check.</li> : null}
          </ul>
        </Banner>
      ) : null}
      <ScenarioStrip
        scenarios={view.scenarios}
        activeId={view.active.scenario.id}
        fullTimeCredits={aid.fullTimeCreditsPerTerm}
        onActivate={(id) => dispatch({ type: 'activate', id })}
      />
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(400px,440px)]">
        <main className="flex min-h-0 flex-col border-rule-strong border-r">
          <PlanToolbar
            scenario={scenario}
            lastTerm={view.active.cost.lastTerm}
            startTerm={audit.startTerm}
            bandMaxCredits={tuition.bandMaxCredits}
            mode={mode}
            canUndo={state.history.length > 0}
            canReset={state.custom !== null}
            onMode={setMode}
            onConstrain={(constraints) => dispatch({ type: 'constrain', constraints })}
            onUndo={() => dispatch({ type: 'undo' })}
            onReset={() => dispatch({ type: 'reset-plan' })}
          />
          <div className="min-h-0 flex-1">
            <ReactFlowProvider>
              <PlanMap
                audit={audit}
                scenario={scenario}
                cost={view.active.cost}
                issues={view.active.issues}
                analysis={view.analysis}
                mode={mode}
                selectedId={selectedId}
                fullTimeCredits={aid.fullTimeCreditsPerTerm}
                onSelect={(courseId) => dispatch({ type: 'select', courseId })}
                onMove={(courseId, term) => dispatch({ type: 'move', courseId, term })}
                onConnect={(from, to) => dispatch({ type: 'add-prerequisite', from, to })}
              />
            </ReactFlowProvider>
          </div>
          <Legend />
        </main>
        <aside aria-label="Course and cost details" className="space-y-4 overflow-y-auto px-4 py-3">
          {selected ? (
            <CourseInspector
              key={selected.id}
              audit={audit}
              course={selected}
              info={view.analysis.info[selected.id] ?? null}
              scenario={scenario}
              termChoices={termChoices(state, view)}
              onClose={() => dispatch({ type: 'select', courseId: null })}
              onMove={(term) => dispatch({ type: 'move', courseId: selected.id, term })}
              onEditOffered={(offered) =>
                dispatch({ type: 'edit-course', courseId: selected.id, patch: { offered } })
              }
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
            usesSampleRates={usesSampleRates}
            checksLoans={aid.loans.enabled}
            onEditCosts={() => setSheet('costs')}
            onAddElectives={() => dispatch({ type: 'add-electives' })}
          />
          <Notices
            scenario={scenario}
            issues={view.active.issues}
            notices={view.active.cost.notices}
            earliest={view.active.cost.complete ? null : earliestFinish(audit, scenario)}
            onUseEarliest={(targetTerm) =>
              dispatch({ type: 'constrain', constraints: { ...scenario.constraints, targetTerm } })
            }
          />
          <CostLedger
            scenarios={view.scenarios}
            active={view.active}
            showEarnings={aid.opportunity.enabled}
          />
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
        onChange={(next) => dispatch({ type: 'set-aid', aid: next })}
        onClose={() => setSheet(null)}
      />
      <DataSheet
        open={sheet === 'data'}
        state={state}
        view={view}
        theme={props.theme}
        onTheme={props.onTheme}
        onLoad={(next, notes) => {
          setSheet(null);
          props.onLoad(next, notes);
        }}
        onWipe={props.onWipe}
        onClose={() => setSheet(null)}
      />
    </div>
  );
}
