import { useState } from 'react';
import type { CostComparison, ScenarioCost } from '../../core/finance';
import { academicYearLabel, type ScenarioPreset, termKey, termLabel } from '../../core/schema';
import type { ScenarioView } from '../derive';
import { finishLabel, money, SCENARIO_NAMES, signedMoney } from '../format';
import { Segmented } from '../ui/controls';

type LedgerView = 'term' | 'year' | 'plans';

const VIEWS = [
  { value: 'term', label: 'Per term' },
  { value: 'year', label: 'Per year' },
  { value: 'plans', label: 'All plans' },
] as const;

interface LedgerRow {
  key: string;
  label: string;
  cells: string[];
}

interface LedgerTableProps {
  caption: string;
  columns: string[];
  rows: LedgerRow[];
  total?: LedgerRow;
  emphasized?: string;
  /** The column a student reads first. */
  keyColumn: string;
}

function LedgerTable({ caption, columns, rows, total, emphasized, keyColumn }: LedgerTableProps) {
  const [first, ...rest] = columns;
  // Keeps text off the edge of the tinted row.
  const inset = emphasized ? '[&_tr>:first-child]:pl-2 [&_tr>:last-child]:pr-2' : '';
  return (
    <table className={`w-full border-collapse text-[12px] ${inset}`}>
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="border-rule-strong border-b text-ink-2">
          <th scope="col" className="py-1.5 pr-2 text-left font-medium">
            {first}
          </th>
          {rest.map((column) => (
            <th
              key={column}
              scope="col"
              className={`py-1.5 pl-2 text-right font-medium ${column === keyColumn ? 'text-ink' : ''}`}
            >
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.key}
            className={`border-rule border-b ${row.key === emphasized ? 'bg-well font-semibold' : ''}`}
          >
            <th scope="row" className="whitespace-nowrap py-1.5 pr-2 text-left font-medium">
              {row.label}
            </th>
            {row.cells.map((cell, index) => (
              <td
                key={rest[index]}
                className={`figure whitespace-nowrap py-1.5 pl-2 text-right ${rest[index] === keyColumn ? 'font-semibold' : ''}`}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      {total ? (
        <tfoot>
          <tr className="border-ink border-t-2 font-semibold">
            <th scope="row" className="py-2 pr-2 text-left">
              {total.label}
            </th>
            {total.cells.map((cell, index) => (
              <td key={rest[index]} className="figure whitespace-nowrap py-2 pl-2 text-right">
                {cell}
              </td>
            ))}
          </tr>
        </tfoot>
      ) : null}
    </table>
  );
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function TermLedger({ cost }: { cost: ScenarioCost }) {
  const billed = cost.terms.filter(
    (entry) => entry.credits + entry.communityCollegeCredits > 0 || entry.gross > 0,
  );
  const rows = billed.map((entry) => ({
    key: termKey(entry.term),
    label: termLabel(entry.term),
    cells: [
      String(entry.credits + entry.communityCollegeCredits),
      money(entry.tuition + entry.overload + entry.communityCollege + entry.fees),
      money(entry.housing + entry.books),
      money(-(entry.scholarships + entry.pell)),
      money(entry.net),
    ],
  }));
  const total = {
    key: 'total',
    label: 'Total',
    cells: [
      String(sum(cost.terms.map((entry) => entry.credits + entry.communityCollegeCredits))),
      money(sum(cost.terms.map((e) => e.tuition + e.overload + e.communityCollege + e.fees))),
      money(sum(cost.terms.map((entry) => entry.housing + entry.books))),
      money(-(cost.scholarships + cost.pell)),
      money(cost.net),
    ],
  };
  return (
    <LedgerTable
      keyColumn="You pay"
      caption="Cost of each term"
      columns={['Term', 'Cr', 'Tuition, fees', 'Living, books', 'Grants', 'You pay']}
      rows={rows}
      total={total}
    />
  );
}

function YearLedger({ cost }: { cost: ScenarioCost }) {
  const rows = cost.years.map((year) => ({
    key: String(year.academicYear),
    label: academicYearLabel(year.academicYear),
    cells: [
      String(year.credits),
      money(year.gross),
      money(-(year.scholarships + year.pell)),
      money(year.net),
      year.loans ? money(year.loans.subsidizedLimit + year.loans.unsubsidizedLimit) : 'Off',
    ],
  }));
  return (
    <LedgerTable
      keyColumn="You pay"
      caption="Cost and federal loan limit for each academic year"
      columns={['Year', 'Cr', 'Cost', 'Grants', 'You pay', 'Loan limit']}
      rows={rows}
      total={{
        key: 'total',
        label: 'Total',
        cells: [
          String(sum(cost.years.map((year) => year.credits))),
          money(cost.gross),
          money(-(cost.scholarships + cost.pell)),
          money(cost.net),
          '',
        ],
      }}
    />
  );
}

interface PlansLedgerProps {
  scenarios: ScenarioView[];
  activeId: ScenarioPreset;
  showEarnings: boolean;
}

function comparisonCell(
  id: ScenarioPreset,
  cost: ScenarioCost,
  comparison: CostComparison | null,
): string {
  if (!cost.complete) return 'Incomplete';
  if (id === 'standard') return 'Baseline';
  return comparison ? signedMoney(comparison.netDelta) : 'No baseline';
}

export function PlansLedger({ scenarios, activeId, showEarnings }: PlansLedgerProps) {
  const rows = scenarios.map(({ scenario, cost, comparison }) => ({
    key: scenario.id,
    label: SCENARIO_NAMES[scenario.id],
    cells: [
      finishLabel(cost.lastTerm),
      money(cost.net),
      comparisonCell(scenario.id, cost, comparison),
      ...(showEarnings
        ? [comparison?.earnings, comparison?.combinedDelta].map((value) =>
            value === undefined ? '' : signedMoney(value),
          )
        : []),
    ],
  }));
  const columns = ['Plan', 'Finish', 'You pay', 'vs. standard'];
  return (
    <LedgerTable
      keyColumn="You pay"
      caption="All plans compared with the standard plan"
      columns={showEarnings ? [...columns, 'Pay earned', 'After pay'] : columns}
      rows={rows}
      emphasized={activeId}
    />
  );
}

interface CostLedgerProps {
  scenarios: ScenarioView[];
  active: ScenarioView;
  showEarnings: boolean;
}

export function CostLedger({ scenarios, active, showEarnings }: CostLedgerProps) {
  const [view, setView] = useState<LedgerView>('term');
  return (
    <section aria-labelledby="ledger-title">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="ledger-title" className="font-bold font-display text-[19px] tracking-tight">
          Cost of this plan
        </h2>
        <Segmented label="Ledger view" value={view} options={VIEWS} onChange={setView} />
      </div>
      <div className="overflow-x-auto">
        {view === 'term' ? <TermLedger cost={active.cost} /> : null}
        {view === 'year' ? <YearLedger cost={active.cost} /> : null}
        {view === 'plans' ? (
          <PlansLedger
            scenarios={scenarios}
            activeId={active.scenario.id}
            showEarnings={showEarnings}
          />
        ) : null}
      </div>
    </section>
  );
}
