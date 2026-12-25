import type { AidNotice, AidNoticeKind } from '../../core/finance';
import { money, plural } from '../format';

export interface NoticeGroup {
  kind: AidNoticeKind;
  summary: string;
  /** Empty when the summary already says everything. */
  details: string[];
}

const SUMMARY: Record<AidNoticeKind, (count: number) => string> = {
  'pell-reduced': (count) => `Pell is reduced in ${plural(count, 'term')}`,
  'pell-ineligible': () => 'No Pell Grant at this Student Aid Index',
  'pell-minimum-check': () => 'Ask about the minimum Pell Grant',
  'loan-reduced': (count) => `Federal loan limits fall in ${plural(count, 'year')}`,
  'loan-final-period': () => 'The last year has a prorated loan limit',
  'loan-below-half-time': (count) => `No federal loan payment in ${plural(count, 'term')}`,
  'scholarship-full-time': (count) => `A full-time scholarship is lost in ${plural(count, 'term')}`,
  'scholarship-exhausted': (count) => `Scholarships run out before ${plural(count, 'term')}`,
};

/** A long part-time plan repeats the same warning every term, so repeats collapse to one line. */
export function groupNotices(notices: AidNotice[]): NoticeGroup[] {
  const byKind = Map.groupBy(notices, (notice) => notice.kind);
  return [...byKind].map(([kind, entries]) => {
    const messages = entries.map((entry) => entry.message);
    if (messages.length === 1) return { kind, summary: messages[0] ?? '', details: [] };
    const lost = entries.reduce((sum, entry) => sum + (entry.amountLost ?? 0), 0);
    const suffix = lost > 0 && kind !== 'loan-reduced' ? `, ${money(lost)} less in all.` : '.';
    return { kind, summary: `${SUMMARY[kind](entries.length)}${suffix}`, details: messages };
  });
}
