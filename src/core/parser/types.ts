import type { DegreeAudit } from '../schema';
import type { Catalog } from './catalog';

export type ParseResult =
  { ok: true; audit: DegreeAudit; warnings: string[] } | { ok: false; errors: string[] };

export interface AuditAdapter {
  id: string;
  label: string;
  canParse(doc: Document): boolean;
  /** `catalog` holds what the school answered about courses found by an earlier parse. */
  parse(doc: Document, now: Date, catalog?: Catalog): ParseResult;
}
