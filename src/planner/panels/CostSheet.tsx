import { useEffect, useId, useState } from 'react';
import { parseSchoolIndex, type SchoolIndex, tuitionFromSchool } from '../../core/finance';
import type { TuitionProfile } from '../../core/schema';
import { Button, NumberField, Segmented } from '../ui/controls';
import { Sheet, SheetSection } from '../ui/Sheet';

interface CostSheetProps {
  open: boolean;
  tuition: TuitionProfile;
  onChange: (tuition: TuitionProfile) => void;
  onClose: () => void;
}

type MoneyKey = {
  [K in keyof TuitionProfile]: TuitionProfile[K] extends number ? K : never;
}[keyof TuitionProfile];

interface FieldSpec {
  key: MoneyKey;
  label: string;
  hint?: string;
}

const TUITION_FIELDS: FieldSpec[] = [
  { key: 'flatRatePerTerm', label: 'Flat rate per term', hint: 'Fall or Spring, inside the band' },
  { key: 'belowBandPerCredit', label: 'Per credit, below the band' },
  { key: 'overloadPerCredit', label: 'Per credit, above the band' },
  { key: 'summerPerCredit', label: 'Per credit, summer' },
  { key: 'communityCollegePerCredit', label: 'Per credit, community college' },
];
const LIVING_FIELDS: FieldSpec[] = [
  { key: 'feesPerTerm', label: 'Fees per term' },
  { key: 'summerFees', label: 'Fees, summer' },
  { key: 'housingPerTerm', label: 'Housing and food per term' },
  { key: 'summerHousing', label: 'Housing and food, summer' },
  { key: 'booksPerTerm', label: 'Books per term' },
];
const RESIDENCY = [
  { value: 'in-state', label: 'In state' },
  { value: 'out-of-state', label: 'Out of state' },
] as const;

function SchoolLookup({ tuition, onChange }: Pick<CostSheetProps, 'tuition' | 'onChange'>) {
  const listId = useId();
  const [index, setIndex] = useState<SchoolIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [residency, setResidency] = useState<'in-state' | 'out-of-state'>('in-state');

  useEffect(() => {
    let live = true;
    fetch('/data/schools-tuition.json')
      .then((response) => response.json())
      .then((json: unknown) => {
        if (live) setIndex(parseSchoolIndex(json));
      })
      .catch((error: unknown) => {
        console.error('School list could not be read', error);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, []);

  if (failed) return <p>The school list could not be read. Enter your rates below.</p>;
  const match = index?.schools.find((school) => school.name === query) ?? null;

  return (
    <div>
      <label className="block" htmlFor={`${listId}-input`}>
        School
      </label>
      <input
        id={`${listId}-input`}
        list={listId}
        className="mt-1 h-8 w-full rounded-md border border-rule-strong bg-sheet px-2"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <datalist id={listId}>
        {index?.schools.map((school) => (
          <option key={school.id} value={school.name} />
        ))}
      </datalist>
      <div className="mt-2 flex items-center justify-between gap-2">
        <Segmented
          label="Residency"
          value={residency}
          options={RESIDENCY}
          onChange={setResidency}
        />
        <Button
          disabled={!match}
          onClick={() => {
            if (!match) return;
            // Published tuition already includes required fees, so a separate fee would count twice.
            onChange({ ...tuitionFromSchool(match, residency, tuition), feesPerTerm: 0 });
          }}
        >
          Use these rates
        </Button>
      </div>
      {index ? (
        <p className="mt-2 text-[12px] text-ink-2">
          {index.note} Published tuition includes required fees, so fees per term is set to $0.
        </p>
      ) : null}
    </div>
  );
}

export function CostSheet({ open, tuition, onChange, onClose }: CostSheetProps) {
  const fields = (specs: FieldSpec[]) =>
    specs.map((spec) => (
      <NumberField
        key={spec.key}
        label={spec.label}
        hint={spec.hint}
        prefix="$"
        value={tuition[spec.key]}
        onCommit={(value) => onChange({ ...tuition, label: 'Your rates', [spec.key]: value })}
      />
    ));

  return (
    <Sheet title="Costs" open={open} onClose={onClose}>
      <SheetSection title="Start from a school">
        <SchoolLookup tuition={tuition} onChange={onChange} />
      </SheetSection>
      <SheetSection title="Tuition">
        {fields(TUITION_FIELDS)}
        <NumberField
          label="Band starts at"
          suffix="cr"
          min={1}
          max={tuition.bandMaxCredits}
          value={tuition.bandMinCredits}
          onCommit={(bandMinCredits) =>
            onChange({ ...tuition, label: 'Your rates', bandMinCredits })
          }
        />
        <NumberField
          label="Band ends at"
          suffix="cr"
          min={tuition.bandMinCredits}
          max={30}
          value={tuition.bandMaxCredits}
          onCommit={(bandMaxCredits) =>
            onChange({ ...tuition, label: 'Your rates', bandMaxCredits })
          }
        />
      </SheetSection>
      <SheetSection title="Fees, living, books">{fields(LIVING_FIELDS)}</SheetSection>
      <SheetSection title="Price increases">
        <NumberField
          label="Increase each academic year"
          suffix="%"
          max={25}
          step={0.5}
          value={tuition.annualInflationPct}
          onCommit={(annualInflationPct) =>
            onChange({ ...tuition, label: 'Your rates', annualInflationPct })
          }
        />
      </SheetSection>
    </Sheet>
  );
}
