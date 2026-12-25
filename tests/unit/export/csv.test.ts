import { describe, expect, it } from 'vitest';
import { costsToCsv } from '../../../src/core/export';
import { computeScenarioCost } from '../../../src/core/finance';
import { makePlan, NO_AID, TUITION } from '../finance/builders';

const { audit, scenario } = makePlan({ '2027-Fall': [19], '2028-Spring': [12.5] });
const cost = computeScenarioCost(audit, scenario, TUITION, NO_AID);

describe('costsToCsv', () => {
  it('writes term rows and a total with CRLF endings', () => {
    expect(costsToCsv([{ label: 'Standard', cost }]).split('\r\n')).toEqual([
      'Scenario,Term,Credits,Community college credits,Tuition,Overload,Community college,Fees,Housing,Books,Gross,Scholarships,Pell,Net',
      'Standard,Fall 2027,19,0,6000.00,500.00,0.00,0.00,6000.00,0.00,12500.00,0.00,0.00,12500.00',
      'Standard,Spring 2028,12.5,0,6000.00,0.00,0.00,0.00,6000.00,0.00,12000.00,0.00,0.00,12000.00',
      'Standard,Total,31.5,0,12000.00,500.00,0.00,0.00,12000.00,0.00,24500.00,0.00,0.00,24500.00',
      '',
    ]);
  });

  it('quotes separators, quotes and line breaks', () => {
    expect(costsToCsv([{ label: 'A, "B"\nC', cost }])).toContain('\r\n"A, ""B""\nC",Fall 2027,');
  });

  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\t=1'])('neutralizes the formula %j', (label) => {
    expect(costsToCsv([{ label, cost }])).toContain(`\r\n'${label},Fall 2027,`);
  });
});
