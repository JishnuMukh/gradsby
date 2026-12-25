import type { DegreeAudit } from '../schema';

export type ParseResult =
  { ok: true; audit: DegreeAudit; warnings: string[] } | { ok: false; errors: string[] };

export interface AuditAdapter {
  id: string;
  label: string;
  canParse(doc: Document): boolean;
  parse(doc: Document, now: Date): ParseResult;
}
