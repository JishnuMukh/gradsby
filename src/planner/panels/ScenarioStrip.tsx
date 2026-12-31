import { useId } from 'react';
import type { ScenarioPreset, Term } from '../../core/schema';
import type { ScenarioView } from '../derive';
import { finishLabel, money, plural, SCENARIO_NAMES, signedMoney } from '../format';
import { type PlanRoute, planRoutes } from '../routes';

interface ScenarioStripProps {
  scenarios: ScenarioView[];
  activeId: ScenarioPreset;
  startTerm: Term;
  onActivate: (id: ScenarioPreset) => void;
}

const FULL_LOAD = 21;

/** One stop per term on a time scale all plans share. Bigger stops carry more credits. */
function RouteLine({ route, active }: { route: PlanRoute; active: boolean }) {
  const line = active ? 'bg-ink' : 'bg-foam';
  return (
    <span aria-hidden="true" className="relative mx-1.5 mt-3 mb-1 block h-3">
      <span className={`absolute inset-x-0 top-1/2 h-px -translate-y-1/2 opacity-25 ${line}`} />
      <span
        className={`absolute left-0 top-1/2 h-[2px] -translate-y-1/2 ${line}`}
        style={{ width: `${route.end * 100}%` }}
      />
      {route.stops.map((stop, index) => {
        const size = 5 + (Math.min(stop.credits, FULL_LOAD) / FULL_LOAD) * 5;
        const last = index === route.stops.length - 1;
        return (
          <span
            key={stop.key}
            className={`absolute top-1/2 -translate-1/2 rounded-full ${last ? 'size-3 border-2 border-foam bg-accent' : stop.summer ? `border-2 ${active ? 'border-ink bg-sheet' : 'border-foam bg-deck-strong'}` : line}`}
            style={{ left: `${stop.at * 100}%`, ...(last ? {} : { width: size, height: size }) }}
          />
        );
      })}
    </span>
  );
}

function deltaText(view: ScenarioView): string {
  if (!view.cost.complete) return `${plural(view.scenario.unplaced.length, 'course')} not placed`;
  if (view.scenario.id === 'standard') return 'Baseline';
  if (!view.comparison) return 'Standard is incomplete';
  if (Math.round(view.comparison.netDelta) === 0) return 'Same cost as standard';
  return `${signedMoney(view.comparison.netDelta)} vs.\u00a0standard`;
}

/** The solver may find no faster plan. Saying so stops "Early" from reading as a promise. */
function finishText(view: ScenarioView, standard: ScenarioView | undefined): string {
  const finish = finishLabel(view.cost.lastTerm);
  const early = view.scenario.id === 'early-overload' || view.scenario.id === 'early-summer';
  const same = standard && finish === finishLabel(standard.cost.lastTerm);
  return early && same && view.cost.complete ? `${finish}, no earlier` : finish;
}

function deltaTone(view: ScenarioView, active: boolean): string {
  if (!view.cost.complete) return active ? 'text-stop' : 'text-foam-stop';
  const delta = view.comparison?.netDelta ?? 0;
  if (delta < 0) return active ? 'text-gain' : 'text-foam-gain';
  if (delta > 0) return active ? 'text-warn' : 'text-foam-warn';
  return active ? 'text-ink-2' : 'text-foam-2';
}

const TILE = 'row-span-4 rounded-lg px-3 pt-3 pb-2.5 wide:px-4';

export function ScenarioStrip(props: ScenarioStripProps) {
  const { scenarios, activeId, startTerm, onActivate } = props;
  const name = useId();
  const standard = scenarios.find((view) => view.scenario.id === 'standard');
  const routes = planRoutes(scenarios, startTerm);
  return (
    <fieldset className="px-3 wide:px-5">
      <legend className="sr-only">Plan to show</legend>
      {/* Shared rows keep every price on one line when a longer name wraps. */}
      <div className="grid grid-cols-5 grid-rows-[auto_auto_auto_auto] gap-x-2 wide:gap-x-3">
        {scenarios.map((view, index) => {
          const active = view.scenario.id === activeId;
          const problems = view.cost.complete ? view.issues.length : 0;
          const route = routes[index];
          return (
            <label
              key={view.scenario.id}
              title="One stop per term. Bigger stops carry more credits, and summers are hollow."
              className={`${TILE} grid cursor-pointer grid-rows-subgrid transition-colors duration-150 has-focus-visible:outline-3 has-focus-visible:outline-foam has-focus-visible:outline-offset-2 ${active ? 'panel ring-3 ring-accent' : 'bg-deck-strong text-foam hover:ring-2 hover:ring-foam-2'}`}
            >
              <input
                type="radio"
                name={name}
                className="sr-only"
                checked={active}
                onChange={() => onActivate(view.scenario.id)}
              />
              <span className="min-w-0">
                <span className="block font-bold font-display text-[15px] leading-tight">
                  {SCENARIO_NAMES[view.scenario.id]}
                </span>
                <span
                  className={`figure block text-[13px] ${active ? 'text-ink-2' : 'text-foam-2'}`}
                >
                  {finishText(view, standard)}
                  {problems > 0 ? (
                    <span className={active ? 'text-stop' : 'text-foam-stop'}>
                      , {plural(problems, 'problem')}
                    </span>
                  ) : null}
                </span>
              </span>
              <span className="mt-1 block font-bold font-display text-[24px] leading-tight tracking-tight wide:text-[28px]">
                {money(view.cost.net)}
              </span>
              <span className={`figure block font-medium text-[12px] ${deltaTone(view, active)}`}>
                {deltaText(view)}
              </span>
              {route ? <RouteLine route={route} active={active} /> : null}
            </label>
          );
        })}
        {scenarios.some((view) => view.scenario.id === 'custom') ? null : (
          <div className={`${TILE} bg-deck-strong text-foam-2`}>
            <span className="mb-1 block font-bold font-display text-[15px] text-foam leading-tight">
              Custom
            </span>
            <span className="block max-w-[26ch] text-[13px]">
              Drag a course or change the finish date to start one.
            </span>
          </div>
        )}
      </div>
    </fieldset>
  );
}
