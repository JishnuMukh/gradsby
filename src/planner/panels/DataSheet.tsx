import { useState } from 'react';
import { costsToCsv, planToIcs, serializeWorkspace } from '../../core/export';
import type { PlannerView } from '../derive';
import { SCENARIO_NAMES } from '../format';
import { type PlannerState, toWorkspace } from '../state';
import type { ThemeChoice } from '../theme';
import { Button, Segmented } from '../ui/controls';
import { Sheet, SheetSection } from '../ui/Sheet';
import { ImportFile, PasteCourses } from './ImportForms';

interface DataSheetProps {
  open: boolean;
  state: PlannerState;
  view: PlannerView;
  theme: ThemeChoice;
  onTheme: (theme: ThemeChoice) => void;
  onLoad: (state: PlannerState, warnings: string[]) => void;
  onWipe: () => Promise<void>;
  onClose: () => void;
}

const THEMES = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function DataSheet(props: DataSheetProps) {
  const { open, state, view, theme, onTheme, onLoad, onWipe, onClose } = props;
  const [confirming, setConfirming] = useState(false);

  function exportCsv() {
    const rows = view.scenarios.map(({ scenario, cost }) => ({
      label: SCENARIO_NAMES[scenario.id],
      cost,
    }));
    download('ledgerpath-costs.csv', 'text/csv', costsToCsv(rows));
  }

  return (
    <Sheet title="Data and settings" open={open} onClose={onClose}>
      <SheetSection title="Export">
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() =>
              download(
                'ledgerpath.json',
                'application/json',
                serializeWorkspace(toWorkspace(state)),
              )
            }
          >
            Export JSON
          </Button>
          <Button onClick={exportCsv}>Export cost CSV</Button>
          <Button
            onClick={() =>
              download(
                'ledgerpath.ics',
                'text/calendar',
                planToIcs(state.audit, view.active.scenario, new Date()),
              )
            }
          >
            Export .ics
          </Button>
        </div>
        <p className="mt-2 text-[12px] text-ink-2">
          Calendar dates are approximate. Use your registrar’s calendar for deadlines.
        </p>
      </SheetSection>
      <SheetSection title="Import">
        <p className="mb-2">This replaces the audit and plan you have open.</p>
        <ImportFile onLoad={onLoad} />
      </SheetSection>
      <SheetSection title="Paste courses">
        <PasteCourses onLoad={onLoad} />
      </SheetSection>
      <SheetSection title="Appearance">
        <Segmented label="Theme" value={theme} options={THEMES} onChange={onTheme} />
      </SheetSection>
      <SheetSection title="Privacy">
        <p>
          Your audit, plan and rates are stored in this browser and are never sent anywhere. Your
          name, student ID and GPA are not saved.
        </p>
        {confirming ? (
          <div className="mt-3 border border-stop bg-stop-wash p-3">
            <p>Delete the saved audit, plan, rates and settings? This cannot be undone.</p>
            <div className="mt-2 flex gap-2">
              <Button variant="danger" onClick={() => void onWipe()}>
                Delete local data
              </Button>
              <Button onClick={() => setConfirming(false)}>Keep it</Button>
            </div>
          </div>
        ) : (
          <Button className="mt-3" variant="danger" onClick={() => setConfirming(true)}>
            Clear local data
          </Button>
        )}
        <p className="mt-4 text-[12px] text-ink-2">
          Not affiliated with Ellucian or any university.
        </p>
      </SheetSection>
    </Sheet>
  );
}
