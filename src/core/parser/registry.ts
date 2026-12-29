import type { Catalog } from './catalog';
import { responsiveDashboardAdapter } from './responsive-dashboard';
import type { AuditAdapter, ParseResult } from './types';

/** Checked in order. Put school-specific adapters before the general one. */
export const adapters: readonly AuditAdapter[] = [responsiveDashboardAdapter];

export function findAdapter(doc: Document): AuditAdapter | null {
  return adapters.find((adapter) => adapter.canParse(doc)) ?? null;
}

export function parseAudit(doc: Document, now: Date, catalog?: Catalog): ParseResult {
  const adapter = findAdapter(doc);
  if (!adapter) {
    return {
      ok: false,
      errors: ['This page does not look like a Degree Works audit.'],
    };
  }
  try {
    return adapter.parse(doc, now, catalog);
  } catch (error) {
    // The message may quote the page, so only the error type is reported.
    const type = error instanceof Error ? error.name : 'unknown error';
    return { ok: false, errors: [`The audit layout could not be read (${type}).`] };
  }
}
