import { useId } from 'react';
import type { AidProfile, Scholarship } from '../../core/schema';
import { Button, CheckField, NumberField } from '../ui/controls';
import { Sheet, SheetSection } from '../ui/Sheet';

type LoanBasis = 'dependent' | 'independent' | 'fixed';

const LOAN_BASES: { value: LoanBasis; label: string }[] = [
  { value: 'dependent', label: 'Dependent student' },
  { value: 'independent', label: 'Independent student' },
  { value: 'fixed', label: 'Amounts I enter' },
];

interface AidSheetProps {
  open: boolean;
  aid: AidProfile;
  creditsEarned: number;
  onChange: (aid: AidProfile) => void;
  onClose: () => void;
}

interface ScholarshipEditorProps {
  scholarship: Scholarship;
  onChange: (scholarship: Scholarship) => void;
  onRemove: () => void;
}

function ScholarshipEditor({ scholarship, onChange, onRemove }: ScholarshipEditorProps) {
  const nameId = useId();
  return (
    <div className="border-rule border-b py-2 last:border-b-0">
      <div className="flex items-center gap-2">
        <label htmlFor={nameId} className="sr-only">
          Scholarship name
        </label>
        <input
          id={nameId}
          maxLength={120}
          className="h-8 min-w-0 flex-1 rounded-md border border-rule-strong bg-sheet px-2"
          value={scholarship.name}
          onChange={(event) => onChange({ ...scholarship, name: event.target.value })}
        />
        <Button variant="quiet" aria-label={`Remove ${scholarship.name}`} onClick={onRemove}>
          Remove
        </Button>
      </div>
      <NumberField
        label="Amount per term"
        prefix="$"
        value={scholarship.amountPerTerm}
        onCommit={(amountPerTerm) => onChange({ ...scholarship, amountPerTerm })}
      />
      <NumberField
        label="Terms left"
        hint="Fall and Spring only"
        max={20}
        value={scholarship.termsRemaining}
        onCommit={(value) => onChange({ ...scholarship, termsRemaining: Math.round(value) })}
      />
      <CheckField
        label="Requires full-time enrollment"
        checked={scholarship.requiresFullTime}
        onChange={(requiresFullTime) => onChange({ ...scholarship, requiresFullTime })}
      />
    </div>
  );
}

function LoanAmounts({ aid, onChange }: Pick<AidSheetProps, 'aid' | 'onChange'>) {
  return (
    <>
      <NumberField
        label="Subsidized limit per year"
        prefix="$"
        value={aid.loans.subsidizedAnnual}
        onCommit={(subsidizedAnnual) =>
          onChange({ ...aid, loans: { ...aid.loans, subsidizedAnnual } })
        }
      />
      <NumberField
        label="Unsubsidized limit per year"
        prefix="$"
        value={aid.loans.unsubsidizedAnnual}
        onCommit={(unsubsidizedAnnual) =>
          onChange({ ...aid, loans: { ...aid.loans, unsubsidizedAnnual } })
        }
      />
    </>
  );
}

export function AidSheet({ open, aid, creditsEarned, onChange, onClose }: AidSheetProps) {
  const basisId = useId();
  const basis: LoanBasis = aid.loans.byProgress ?? 'fixed';

  function setBasis(next: LoanBasis) {
    const { byProgress: _, ...loans } = aid.loans;
    onChange({ ...aid, loans: next === 'fixed' ? loans : { ...loans, byProgress: next } });
  }

  function setScholarship(index: number, next: Scholarship | null) {
    const scholarships = aid.scholarships.flatMap((entry, position) => {
      if (position !== index) return [entry];
      return next ? [next] : [];
    });
    onChange({ ...aid, scholarships });
  }

  return (
    <Sheet title="Aid and pay" open={open} onClose={onClose}>
      <SheetSection title="Enrollment">
        <NumberField
          label="Full-time credits per term"
          hint="Set by your school. Undergraduate rules only, so at least 12."
          min={12}
          max={30}
          value={aid.fullTimeCreditsPerTerm}
          onCommit={(fullTimeCreditsPerTerm) => onChange({ ...aid, fullTimeCreditsPerTerm })}
        />
      </SheetSection>
      <SheetSection title="Pell Grant">
        <CheckField
          label="Include a Pell Grant"
          checked={aid.pell.enabled}
          onChange={(enabled) => onChange({ ...aid, pell: { ...aid.pell, enabled } })}
        />
        {aid.pell.enabled ? (
          <NumberField
            label="Student Aid Index"
            hint="On your FAFSA Submission Summary"
            min={-1500}
            max={999_999}
            value={aid.pell.studentAidIndex}
            onCommit={(value) =>
              onChange({ ...aid, pell: { ...aid.pell, studentAidIndex: Math.round(value) } })
            }
          />
        ) : null}
      </SheetSection>
      <SheetSection title="Federal Direct Loans">
        <CheckField
          label="Check loan limits"
          checked={aid.loans.enabled}
          onChange={(enabled) => onChange({ ...aid, loans: { ...aid.loans, enabled } })}
        />
        {aid.loans.enabled ? (
          <>
            <label htmlFor={basisId}>Yearly limits for</label>
            <select
              id={basisId}
              className="mt-1 h-8 w-full rounded-md border border-rule-strong bg-sheet px-1.5"
              value={basis}
              onChange={(event) => {
                const next = LOAN_BASES.find((option) => option.value === event.target.value);
                if (next) setBasis(next.value);
              }}
            >
              {LOAN_BASES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {basis === 'fixed' ? (
              <LoanAmounts aid={aid} onChange={onChange} />
            ) : (
              <p className="mt-2 text-[12px] text-ink-2">
                Your FAFSA shows which you are. Limits rise at 30 and 60 credits earned, and you
                have {creditsEarned} now. Your school may use other cut-offs.
              </p>
            )}
            <p className="mt-2 text-[12px] text-ink-2">
              Loans are debt, so they never lower the cost shown.
            </p>
          </>
        ) : null}
      </SheetSection>
      <SheetSection title="Scholarships and grants">
        {aid.scholarships.map((scholarship, index) => (
          <ScholarshipEditor
            key={scholarship.id}
            scholarship={scholarship}
            onChange={(next) => setScholarship(index, next)}
            onRemove={() => setScholarship(index, null)}
          />
        ))}
        <Button
          className="mt-2"
          disabled={aid.scholarships.length >= 20}
          onClick={() =>
            onChange({
              ...aid,
              scholarships: [
                ...aid.scholarships,
                {
                  id: crypto.randomUUID(),
                  name: 'New scholarship',
                  amountPerTerm: 1000,
                  requiresFullTime: true,
                  termsRemaining: 8,
                },
              ],
            })
          }
        >
          Add scholarship
        </Button>
      </SheetSection>
      <SheetSection title="Pay after graduation">
        <CheckField
          label="Count pay from finishing earlier"
          checked={aid.opportunity.enabled}
          onChange={(enabled) => onChange({ ...aid, opportunity: { ...aid.opportunity, enabled } })}
        />
        {aid.opportunity.enabled ? (
          <>
            <NumberField
              label="Expected salary"
              prefix="$"
              value={aid.opportunity.annualSalary}
              onCommit={(annualSalary) =>
                onChange({ ...aid, opportunity: { ...aid.opportunity, annualSalary } })
              }
            />
            <NumberField
              label="Share lost to tax"
              suffix="%"
              max={70}
              value={aid.opportunity.taxPct}
              onCommit={(taxPct) =>
                onChange({ ...aid, opportunity: { ...aid.opportunity, taxPct } })
              }
            />
            <p className="text-[12px] text-ink-2">
              See the result under All plans in the cost table. Assumes a job starts at graduation.
            </p>
          </>
        ) : null}
      </SheetSection>
    </Sheet>
  );
}
