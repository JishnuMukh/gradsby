import type { ScenarioCost, TermCost } from '../finance/types';
import { termLabel } from '../schema';

export interface CostRow {
  label: string;
  cost: ScenarioCost;
}

type NumericKey = Exclude<keyof TermCost, 'term'>;

const COLUMNS: readonly { key: NumericKey; header: string; decimals?: number }[] = [
  { key: 'credits', header: 'Credits' },
  { key: 'communityCollegeCredits', header: 'Community college credits' },
  { key: 'tuition', header: 'Tuition', decimals: 2 },
  { key: 'overload', header: 'Overload', decimals: 2 },
  { key: 'communityCollege', header: 'Community college', decimals: 2 },
  { key: 'fees', header: 'Fees', decimals: 2 },
  { key: 'housing', header: 'Housing', decimals: 2 },
  { key: 'books', header: 'Books', decimals: 2 },
  { key: 'gross', header: 'Gross', decimals: 2 },
  { key: 'scholarships', header: 'Scholarships', decimals: 2 },
  { key: 'pell', header: 'Pell', decimals: 2 },
  { key: 'net', header: 'Net', decimals: 2 },
];

/** One row per term and a total row per scenario, in RFC 4180 format. */
export function costsToCsv(rows: CostRow[]): string {
  const header = ['Scenario', 'Term', ...COLUMNS.map((column) => column.header)].map(textCell);
  const body = rows.flatMap(({ label, cost }) => [
    ...cost.terms.map((term) => [
      textCell(label),
      textCell(termLabel(term.term)),
      ...COLUMNS.map(({ key, decimals }) => numberCell(term[key], decimals)),
    ]),
    [
      textCell(label),
      'Total',
      ...COLUMNS.map(({ key, decimals }) =>
        numberCell(
          cost.terms.reduce((sum, term) => sum + term[key], 0),
          decimals,
        ),
      ),
    ],
  ]);
  return [header, ...body].map((cells) => `${cells.join(',')}\r\n`).join('');
}

function numberCell(value: number, decimals: number | undefined): string {
  return decimals === undefined ? String(Number(value.toFixed(3))) : value.toFixed(decimals);
}

/**
 * A leading apostrophe stops spreadsheets from running text as a formula.
 * See https://owasp.org/www-community/attacks/CSV_Injection
 */
function textCell(value: string): string {
  const safe = /^[=+\-@\t\r\n]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
