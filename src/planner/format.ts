import { graduationLabel, type ScenarioPreset, type Term } from '../core/schema';

const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

export function money(value: number): string {
  // Adding 0 turns a negated zero back into a plain one, which would otherwise print as −$0.
  return dollars.format(Math.round(value) + 0).replace('-', '−');
}

export function signedMoney(value: number): string {
  const rounded = Math.round(value);
  if (rounded === 0) return '$0';
  return rounded > 0 ? `+${dollars.format(rounded)}` : money(rounded);
}

export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export function finishLabel(term: Term | null): string {
  return term ? graduationLabel(term) : 'No finish date';
}

export const SCENARIO_NAMES: Record<ScenarioPreset, string> = {
  standard: 'Standard',
  'early-overload': 'Early, heavier terms',
  'early-summer': 'Early, with summers',
  extended: 'Extended',
  custom: 'Custom',
};
