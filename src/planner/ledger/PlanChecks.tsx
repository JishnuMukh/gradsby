import { type ReactNode, useRef } from 'react';
import { priorFallCredits } from '../../core/finance';
import {
  type AidProfile,
  compareTerms,
  type DegreeAudit,
  PRICE_FIELDS,
  remainingCourses,
  samplePrices,
  surplusCredits,
  type Term,
  type TuitionProfile,
  termLabel,
  unlistedCredits,
} from '../../core/schema';
import { plural } from '../format';
import { Button } from '../ui/controls';

interface PlanChecksProps {
  audit: DegreeAudit;
  tuition: TuitionProfile;
  aid: AidProfile;
  /** The term under way today. */
  currentTerm: Term;
  /** First term a student can still register for. */
  openTerm: Term;
  onEditCosts: () => void;
  onEditAid: () => void;
  onAddElectives: () => void;
  onStart: (term: Term) => void;
  onAnswer: (courseIds: string[], passed: boolean) => void;
}

interface Check {
  key: string;
  text: ReactNode;
  /** `subject` tells apart buttons that share a label, for anyone who cannot see the row. */
  actions?: { label: string; subject?: string; run: () => void }[];
  /** Shown only when opened, under this label. */
  more?: { label: string; checks: Check[]; focusNext: boolean };
}

function lacksPrerequisites(audit: DegreeAudit): boolean {
  const remaining = new Set(remainingCourses(audit).map((course) => course.id));
  return !audit.edges.some((edge) => remaining.has(edge.from) && remaining.has(edge.to));
}

/** An audit can lose or gain a credit to rounding, so only a whole credit is worth raising. */
const SMALLEST_SURPLUS = 1;

const SEPARATE_QUESTIONS = 3;

/** One question per course, until there are so many that the audit must use grades unknown here. */
function gradeChecks(audit: DegreeAudit, onAnswer: PlanChecksProps['onAnswer']): Check[] {
  const open = (audit.unclear ?? []).filter((course) => course.passed === undefined);
  const many = open.length > SEPARATE_QUESTIONS;
  const questions = open.map(({ id, termTaken }) => {
    const term = termTaken ? ` in ${termLabel(termTaken)}` : '';
    return {
      key: `unclear-${id}`,
      text: many
        ? `${id}${term}`
        : `The audit has no grade Leeway can read for ${id}${term}. Did you pass it?`,
      actions: [
        { label: 'Passed', subject: id, run: () => onAnswer([id], true) },
        { label: 'Not passed', subject: id, run: () => onAnswer([id], false) },
      ],
    };
  });
  if (!many) return questions;
  const all: Check = {
    key: 'unclear-all',
    text: `${open.length} courses have no grade Leeway can read. If you passed all of them, answer once.`,
    actions: [
      {
        label: 'Passed all',
        run: () =>
          onAnswer(
            open.map((course) => course.id),
            true,
          ),
      },
    ],
    more: {
      label: 'Answer one by one',
      checks: questions,
      // One answer fewer and this list gives way to separate questions, with no next row to focus.
      focusNext: open.length > SEPARATE_QUESTIONS + 1,
    },
  };
  return [all];
}

function auditChecks(props: PlanChecksProps): Check[] {
  const { audit, currentTerm, openTerm, onAddElectives, onStart, onAnswer } = props;
  const checks = gradeChecks(audit, onAnswer);
  if (audit.source !== 'sample' && compareTerms(audit.startTerm, currentTerm) < 0) {
    checks.push({
      key: 'started',
      text: `This plan starts in ${termLabel(audit.startTerm)}, which is over. Read your audit again, or move the start.`,
      actions: [{ label: `Start in ${termLabel(openTerm)}`, run: () => onStart(openTerm) }],
    });
  }
  const surplus = surplusCredits(audit);
  if (surplus >= SMALLEST_SURPLUS) {
    checks.push({
      key: 'surplus',
      text: (
        <>
          The courses in this plan add up to <span className="figure">{surplus}</span> more credits
          than your degree needs, so this plan may be too long and cost too much. Some courses carry
          fewer credits than Leeway assumed, and one course can meet two requirements. Select a
          course to correct its credits, or choose Not needed.
        </>
      ),
    });
  }
  const missing = unlistedCredits(audit);
  if (missing > 0) {
    checks.push({
      key: 'missing',
      text: (
        <>
          <span className="figure">{missing}</span> credits your degree needs have no course, so the
          cost is too low.
        </>
      ),
      actions: [{ label: 'Add electives', run: onAddElectives }],
    });
  }
  return checks;
}

function moneyChecks({ audit, tuition, aid, onEditCosts, onEditAid }: PlanChecksProps): Check[] {
  const checks: Check[] = [];
  if (audit.source !== 'sample') {
    const samples = samplePrices(tuition).length;
    if (samples > 0) {
      checks.push({
        key: 'prices',
        text:
          samples === PRICE_FIELDS.length
            ? 'These costs use sample rates.'
            : `${plural(samples, 'price')} still ${samples === 1 ? 'uses a sample rate' : 'use sample rates'}.`,
        actions: [{ label: 'Enter your rates', run: onEditCosts }],
      });
    }
    if (!aid.reviewed) {
      checks.push({
        key: 'aid',
        text: 'No grants are counted yet, and loan limits assume a dependent student.',
        actions: [{ label: 'Enter your aid', run: onEditAid }],
      });
    }
  }
  if (aid.loans.enabled && audit.startTerm.season === 'Spring' && priorFallCredits(audit) === 0) {
    checks.push({
      key: 'fall',
      text: `No Fall ${audit.startTerm.year - 1} courses are listed, so the loan limit for that year assumes you were not enrolled.`,
    });
  }
  return checks;
}

function catalogChecks({ audit }: PlanChecksProps): Check[] {
  if (audit.source === 'sample') return [];
  const checks: Check[] = [];
  if (lacksPrerequisites(audit)) {
    checks.push({
      key: 'prerequisites',
      text: 'No prerequisites link your remaining courses. Degree Works rarely lists them. Select a course to add its prerequisites, or drag from the edge of one course to another.',
    });
  }
  if (remainingCourses(audit).every((course) => course.offered.length === 3)) {
    checks.push({
      key: 'offered',
      text: 'Every course is assumed to run in Fall, Spring and Summer. Check your catalog, then select a course to change when it is offered.',
    });
  }
  return checks;
}

function CheckRow({ check, focusNext = false }: { check: Check; focusNext?: boolean }) {
  const { text, actions = [], more } = check;
  const row = useRef<HTMLLIElement>(null);
  return (
    <li ref={row}>
      <div className="flex items-center justify-between gap-3">
        <span>{text}</span>
        {actions.length > 0 ? (
          <span className="flex shrink-0 gap-2">
            {actions.map((action) => (
              <Button
                key={action.label}
                aria-label={action.subject ? `${action.label}, ${action.subject}` : undefined}
                onClick={() => {
                  action.run();
                  if (!focusNext) return;
                  const next =
                    row.current?.nextElementSibling ?? row.current?.previousElementSibling;
                  next?.querySelector('button')?.focus();
                }}
              >
                {action.label}
              </Button>
            ))}
          </span>
        ) : null}
      </div>
      {more ? (
        <details className="mt-1">
          <summary className="w-fit cursor-pointer">{more.label}</summary>
          <ul className="mt-1 max-h-64 space-y-2 overflow-y-auto">
            {more.checks.map((question) => (
              <CheckRow key={question.key} check={question} focusNext={more.focusNext} />
            ))}
          </ul>
        </details>
      ) : null}
    </li>
  );
}

/** Gaps in an audit that make the plan or its cost look better, or worse, than it is. */
export function PlanChecks(props: PlanChecksProps) {
  // With nothing left to plan, prices and prerequisites no longer matter. The audit still does.
  const planned = remainingCourses(props.audit).length > 0;
  const checks = [
    ...auditChecks(props),
    ...(planned ? [...moneyChecks(props), ...catalogChecks(props)] : []),
  ];
  if (checks.length === 0) return null;
  return (
    <section aria-label="Missing information" className="rounded-md bg-well px-4 py-3">
      <h2 className="font-bold font-display text-[15px]">Check before you rely on this plan</h2>
      <ul className="mt-1 space-y-2">
        {checks.map((check) => (
          <CheckRow key={check.key} check={check} />
        ))}
      </ul>
    </section>
  );
}
