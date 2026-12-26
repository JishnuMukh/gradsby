import { useState } from 'react';
import { costsToCsv, planToIcs, serializeWorkspace } from '../../core/export';
import type { DegreeAudit } from '../../core/schema';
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
  savedAuditName: string | null;
  onOpenFile: (state: PlannerState) => void;
  onOpenCourses: (audit: DegreeAudit) => void;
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
  const { open, state, view, theme, onTheme, onWipe, onClose } = props;
  const { savedAuditName, onOpenFile, onOpenCourses } = props;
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
      <SheetSection title="Save a copy">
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
            Save plan
          </Button>
          <Button onClick={exportCsv}>Save costs as CSV</Button>
          <Button
            onClick={() =>
              download(
                'ledgerpath.ics',
                'text/calendar',
                planToIcs(state.audit, view.active.scenario, new Date()),
              )
            }
          >
            Save calendar
          </Button>
        </div>
        <p className="mt-2 text-[12px] text-ink-2">
          Calendar dates are approximate. Use your registrar’s calendar for deadlines.
        </p>
      </SheetSection>
      <SheetSection title="Open a saved plan">
        <ImportFile replaces={savedAuditName} onOpen={onOpenFile} />
      </SheetSection>
      <SheetSection title="Paste courses">
        <PasteCourses replaces={savedAuditName} onOpen={onOpenCourses} />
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
          Not affiliated with Ellucian or any university.{' '}
          <a className="underline" href="/licenses.txt" target="_blank" rel="noreferrer">
            Open source licenses
          </a>
        </p>
      </SheetSection>
    </Sheet>
  );
}
