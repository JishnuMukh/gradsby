import { useEffect, useId, useState } from 'react';
import { parseSchoolIndex, type SchoolIndex, tuitionFromSchool } from '../../core/finance';
import {
  PRICE_FIELDS,
  type PriceField,
  samplePrices,
  type TuitionProfile,
} from '../../core/schema';
import { Button, NumberField, Segmented } from '../ui/controls';
import { Sheet, SheetSection } from '../ui/Sheet';

interface CostSheetProps {
  open: boolean;
  tuition: TuitionProfile;
  onChange: (tuition: TuitionProfile) => void;
  onClose: () => void;
}

interface FieldSpec {
  key: PriceField;
  label: string;
  hint?: string;
}

const OTHER_TUITION_FIELDS: FieldSpec[] = [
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

  if (!index || index.schools.length === 0) return null;
  const match = index.schools.find((school) => school.name === query);

  return (
    <SheetSection title="Start from a school">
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
        {index.schools.map((school) => (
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
            onChange({
              ...tuitionFromSchool(match, residency, tuition),
              feesPerTerm: 0,
              confirmed: confirm(tuition, ['flatRatePerTerm', 'belowBandPerCredit', 'feesPerTerm']),
            });
          }}
        >
          Use these rates
        </Button>
      </div>
      <p className="mt-2 text-[12px] text-ink-2">
        {index.note} Published tuition includes required fees, so fees per term is set to $0.
      </p>
    </SheetSection>
  );
}

function confirm(tuition: TuitionProfile, fields: readonly PriceField[]): string[] {
  return [...new Set([...(tuition.confirmed ?? []), ...fields])];
}

export function CostSheet({ open, tuition, onChange, onClose }: CostSheetProps) {
  const samples = samplePrices(tuition);
  const fields = (specs: FieldSpec[]) =>
    specs.map((spec) => (
      <NumberField
        key={spec.key}
        label={spec.label}
        hint={[spec.hint, samples.includes(spec.key) ? 'Sample price' : '']
          .filter(Boolean)
          .join('. ')}
        prefix="$"
        value={tuition[spec.key]}
        onCommit={(value) =>
          onChange({
            ...tuition,
            label: 'Your rates',
            [spec.key]: value,
            confirmed: confirm(tuition, [spec.key]),
          })
        }
      />
    ));

  return (
    <Sheet title="Costs" open={open} onClose={onClose}>
      <SchoolLookup tuition={tuition} onChange={onChange} />
      <SheetSection title="Tuition">
        <p className="mb-2 text-ink-2">
          Many schools charge one flat rate for a full-time load. Look for tuition and fees on your
          bursar or student accounts page.
        </p>
        <NumberField
          label="Flat rate starts at"
          suffix="cr"
          min={1}
          max={tuition.bandMaxCredits}
          value={tuition.bandMinCredits}
          onCommit={(bandMinCredits) =>
            onChange({ ...tuition, label: 'Your rates', bandMinCredits })
          }
        />
        <NumberField
          label="Flat rate ends at"
          suffix="cr"
          min={tuition.bandMinCredits}
          max={30}
          value={tuition.bandMaxCredits}
          onCommit={(bandMaxCredits) =>
            onChange({ ...tuition, label: 'Your rates', bandMaxCredits })
          }
        />
        {fields([
          { key: 'flatRatePerTerm', label: 'Flat rate per term', hint: 'Fall or Spring' },
          {
            key: 'belowBandPerCredit',
            label: `Per credit, under ${tuition.bandMinCredits} credits`,
          },
          {
            key: 'overloadPerCredit',
            label: `Per extra credit, over ${tuition.bandMaxCredits}`,
          },
          ...OTHER_TUITION_FIELDS,
        ])}
      </SheetSection>
      <SheetSection title="Fees, living, books">{fields(LIVING_FIELDS)}</SheetSection>
      {samples.length > 0 ? (
        <SheetSection title="Sample prices">
          <p className="mb-2">
            <span className="figure">{samples.length}</span> of{' '}
            <span className="figure">{PRICE_FIELDS.length}</span> prices above are still made-up
            samples.
          </p>
          <Button onClick={() => onChange({ ...tuition, confirmed: [...PRICE_FIELDS] })}>
            They match my school
          </Button>
        </SheetSection>
      ) : null}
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
