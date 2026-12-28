import { useId } from 'react';
import type { ScenarioCost } from '../../core/finance';
import type { ScenarioPreset } from '../../core/schema';
import type { ScenarioView } from '../derive';
import { finishLabel, money, plural, SCENARIO_NAMES, signedMoney } from '../format';

interface ScenarioStripProps {
  scenarios: ScenarioView[];
  activeId: ScenarioPreset;
  fullTimeCredits: number;
  onActivate: (id: ScenarioPreset) => void;
}

const BAR_SCALE = 1.35;

/** One bar per term, as tall as its credits. The rule marks full-time. */
function LoadProfile({ cost, fullTimeCredits }: { cost: ScenarioCost; fullTimeCredits: number }) {
  const loads = cost.terms.map((term) => ({
    key: `${term.term.year}${term.term.season}`,
    summer: term.term.season === 'Summer',
    credits: term.credits + term.communityCollegeCredits,
  }));
  const height = 21 * BAR_SCALE;
  return (
    <svg
      aria-hidden="true"
      width={loads.length * 9}
      height={height}
      className="hidden shrink-0 overflow-visible wide:block"
    >
      {loads.map((load, index) => (
        <rect
          key={load.key}
          x={index * 9}
          y={height - load.credits * BAR_SCALE}
          width={6}
          height={load.credits * BAR_SCALE}
          fill={load.summer ? 'none' : 'currentColor'}
          stroke="currentColor"
          strokeWidth={load.summer ? 1 : 0}
        />
      ))}
      <line
        x1={-3}
        x2={loads.length * 9}
        y1={height - fullTimeCredits * BAR_SCALE}
        y2={height - fullTimeCredits * BAR_SCALE}
        stroke="var(--warn)"
        strokeWidth={1}
      />
    </svg>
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

function deltaTone(view: ScenarioView): string {
  if (!view.cost.complete) return 'text-stop';
  const delta = view.comparison?.netDelta ?? 0;
  if (delta < 0) return 'text-gain';
  return delta > 0 ? 'text-warn' : 'text-ink-2';
}

export function ScenarioStrip(props: ScenarioStripProps) {
  const { scenarios, activeId, fullTimeCredits, onActivate } = props;
  const name = useId();
  const standard = scenarios.find((view) => view.scenario.id === 'standard');
  return (
    <fieldset className="border-rule-strong border-b bg-sheet">
      <legend className="sr-only">Plan to show</legend>
      {/* Shared rows keep every price on one line when a longer name wraps. */}
      <div className="grid grid-cols-5 grid-rows-[auto_auto_auto]">
        {scenarios.map((view) => {
          const active = view.scenario.id === activeId;
          const problems = view.cost.complete ? view.issues.length : 0;
          return (
            <label
              key={view.scenario.id}
              title="Each bar is one term's credits. The line marks full-time."
              className={`relative row-span-3 grid cursor-pointer grid-rows-subgrid border-rule border-r px-3 pt-2.5 pb-3 last:border-r-0 wide:px-4 has-focus-visible:outline-2 has-focus-visible:outline-ink has-focus-visible:-outline-offset-3 ${active ? 'bg-paper' : 'hover:bg-well'}`}
            >
              <input
                type="radio"
                name={name}
                className="sr-only"
                checked={active}
                onChange={() => onActivate(view.scenario.id)}
              />
              <span
                className={`absolute inset-x-0 -bottom-px h-[3px] ${active ? 'bg-ink' : 'bg-transparent'}`}
              />
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-bold font-display text-[14px] leading-tight">
                    {SCENARIO_NAMES[view.scenario.id]}
                  </span>
                  <span className="figure block text-[12px] text-ink-2">
                    {finishText(view, standard)}
                    {problems > 0 ? (
                      <span className="text-stop">, {plural(problems, 'problem')}</span>
                    ) : null}
                  </span>
                </span>
                <LoadProfile cost={view.cost} fullTimeCredits={fullTimeCredits} />
              </span>
              <span className="figure mt-1 block font-semibold text-[19px] tracking-tight">
                {money(view.cost.net)}
              </span>
              <span className={`figure block text-[12px] ${deltaTone(view)}`}>
                {deltaText(view)}
              </span>
            </label>
          );
        })}
        {scenarios.some((view) => view.scenario.id === 'custom') ? null : (
          <div className="row-span-3 px-3 pt-2.5 pb-3 text-ink-2 wide:px-4">
            <span className="mb-0.5 block font-bold font-display text-[14px] leading-tight">
              Custom
            </span>
            <span className="block max-w-[26ch] text-[12px]">
              Drag a course or change the finish date to start one.
            </span>
          </div>
        )}
      </div>
    </fieldset>
  );
}
