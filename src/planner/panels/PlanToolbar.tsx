import {
  compareTerms,
  type PlanConstraints,
  type PlanScenario,
  type Term,
  termFromIndex,
  termFromKey,
  termIndex,
  termKey,
  termLabel,
} from '../../core/schema';
import { finishLabel } from '../format';
import type { MapMode } from '../map/PlanMap';
import { DEFAULT_SUMMER_CREDITS } from '../state';
import { CheckField, Segmented } from '../ui/controls';

interface PlanToolbarProps {
  scenario: PlanScenario;
  lastTerm: Term | null;
  startTerm: Term;
  startChoices: Term[];
  bandMaxCredits: number;
  mode: MapMode;
  onMode: (mode: MapMode) => void;
  onConstrain: (constraints: PlanConstraints) => void;
  onStart: (term: Term) => void;
}

const MODES = [
  { value: 'term', label: 'By term' },
  { value: 'prerequisite', label: 'By prerequisite' },
] as const;
const CREDIT_CAPS = [6, 9, 12, 15, 16, 17, 18, 19, 20, 21];

function stepTerm(term: Term, direction: 1 | -1, allowSummer: boolean): Term {
  const next = termFromIndex(termIndex(term) + direction);
  return next.season === 'Summer' && !allowSummer ? stepTerm(next, direction, allowSummer) : next;
}

export function PlanToolbar(props: PlanToolbarProps) {
  const { scenario, lastTerm, startTerm, bandMaxCredits, mode } = props;
  const { startChoices, onMode, onConstrain, onStart } = props;
  const cap = scenario.constraints.maxCreditsPerTerm;
  const allowSummer = scenario.constraints.allowSummer;
  const { targetTerm } = scenario.constraints;
  // A course dragged past the target moves the real finish, and that is the date to show.
  const ranOver = targetTerm && lastTerm && compareTerms(lastTerm, targetTerm) > 0;
  const finish = (ranOver ? lastTerm : targetTerm) ?? lastTerm ?? startTerm;
  const earlier = stepTerm(finish, -1, allowSummer);

  function constrain(patch: Partial<PlanConstraints>) {
    const summer = patch.allowSummer ?? allowSummer;
    onConstrain({
      targetTerm: finish,
      // A preset's own cap would block an earlier date, so a new custom plan gets the full band.
      maxCreditsPerTerm: scenario.id === 'custom' ? cap : Math.max(cap, bandMaxCredits),
      allowSummer: summer,
      maxSummerCredits: summer
        ? Math.max(DEFAULT_SUMMER_CREDITS, scenario.constraints.maxSummerCredits)
        : 0,
      ...patch,
    });
  }

  return (
    <div className="panel flex flex-wrap items-center gap-x-2.5 gap-y-2 p-2 text-[12px] roomy:gap-x-4 roomy:text-[13px]">
      <Segmented label="Map layout" value={mode} options={MODES} onChange={onMode} />
      <label className="flex items-center gap-1.5 roomy:gap-2">
        Start
        <select
          className="h-9 rounded-md border border-rule-strong bg-sheet px-2"
          value={termKey(startTerm)}
          onChange={(event) => onStart(termFromKey(event.target.value))}
        >
          {startChoices.map((term) => (
            <option key={termKey(term)} value={termKey(term)}>
              {termLabel(term)}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="flex items-center gap-1.5 roomy:gap-2">
        <legend className="sr-only">Graduation date</legend>
        <span className="font-semibold">Graduate by</span>
        <span className="flex h-9 items-stretch overflow-clip rounded-md bg-ink text-sheet">
          <button
            type="button"
            className="w-7 text-[17px] roomy:w-8 hover:bg-sheet/20 focus-visible:-outline-offset-4 focus-visible:outline-accent disabled:opacity-45"
            aria-label={`Graduate by ${finishLabel(earlier)}, one term earlier`}
            disabled={compareTerms(earlier, startTerm) < 0}
            onClick={() => constrain({ targetTerm: earlier })}
          >
            −
          </button>
          <output className="figure flex w-[84px] items-center justify-center font-bold font-display text-[17px]">
            {finishLabel(finish)}
          </output>
          <button
            type="button"
            className="w-7 text-[17px] roomy:w-8 hover:bg-sheet/20 focus-visible:-outline-offset-4 focus-visible:outline-accent"
            aria-label="One term later"
            onClick={() => constrain({ targetTerm: stepTerm(finish, 1, allowSummer) })}
          >
            +
          </button>
        </span>
      </fieldset>
      <label className="flex items-center gap-1.5 roomy:gap-2">
        Credit limit
        <select
          className="figure h-9 rounded-md border border-rule-strong bg-sheet px-2"
          value={cap}
          onChange={(event) => constrain({ maxCreditsPerTerm: Number(event.target.value) })}
        >
          {[...new Set([...CREDIT_CAPS, cap])]
            .sort((a, b) => a - b)
            .map((credits) => (
              <option key={credits} value={credits}>
                {credits}
              </option>
            ))}
        </select>
      </label>
      <CheckField
        label="Summers"
        checked={allowSummer}
        onChange={(checked) => constrain({ allowSummer: checked })}
      />
    </div>
  );
}
