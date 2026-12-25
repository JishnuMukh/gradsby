import { z } from 'zod';
import type { DegreeAudit, PlanScenario, Workspace } from '../schema';
import { DegreeAuditSchema, WorkspaceSchema } from '../schema';

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
const MAX_ERRORS_SHOWN = 8;

export type WorkspaceResult = { ok: true; workspace: Workspace } | { ok: false; errors: string[] };

export type ImportResult =
  | { kind: 'workspace'; workspace: Workspace }
  | { kind: 'audit'; audit: DegreeAudit }
  | { kind: 'error'; errors: string[] };

type JsonResult = { ok: true; value: unknown } | { ok: false; errors: string[] };

export function serializeWorkspace(workspace: Workspace): string {
  return `${JSON.stringify(workspace, null, 2)}\n`;
}

export function parseWorkspace(text: string): WorkspaceResult {
  const json = readJson(text);
  return json.ok ? validateWorkspace(json.value) : json;
}

/** Accepts a full workspace or a bare degree audit. */
export function parseImport(text: string): ImportResult {
  const json = readJson(text);
  if (!json.ok) return { kind: 'error', errors: json.errors };

  if (hasKey(json.value, 'format')) {
    const result = validateWorkspace(json.value);
    return result.ok
      ? { kind: 'workspace', workspace: result.workspace }
      : { kind: 'error', errors: result.errors };
  }
  if (hasKey(json.value, 'schemaVersion')) {
    const audit = DegreeAuditSchema.safeParse(json.value);
    return audit.success
      ? { kind: 'audit', audit: audit.data }
      : { kind: 'error', errors: describeIssues(audit.error) };
  }
  return { kind: 'error', errors: ['This is not a LedgerPath workspace or degree audit file.'] };
}

function readJson(text: string): JsonResult {
  // A UTF-8 encoding is never shorter than the string, so the cheap check runs first.
  if (text.length > MAX_IMPORT_BYTES || new TextEncoder().encode(text).length > MAX_IMPORT_BYTES) {
    return { ok: false, errors: ['The file is larger than 2 MB.'] };
  }
  try {
    const value: unknown = JSON.parse(text);
    return { ok: true, value };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, errors: [`The file is not valid JSON: ${detail}`] };
  }
}

function validateWorkspace(value: unknown): WorkspaceResult {
  const parsed = WorkspaceSchema.safeParse(value);
  if (!parsed.success) return { ok: false, errors: describeIssues(parsed.error) };
  const { audit, custom } = parsed.data;
  const errors = custom ? unknownCourseErrors(audit, custom) : [];
  return errors.length > 0
    ? { ok: false, errors: limitErrors(errors) }
    : { ok: true, workspace: parsed.data };
}

function unknownCourseErrors(audit: DegreeAudit, scenario: PlanScenario): string[] {
  const known = new Set(audit.courses.map((course) => course.id));
  const referenced = new Set([
    ...scenario.terms.flatMap((entry) => entry.courseIds),
    ...scenario.unplaced.map((entry) => entry.courseId),
    ...scenario.communityCollegeIds,
  ]);
  return [...referenced]
    .filter((id) => !known.has(id))
    .map((id) => `The custom plan uses course "${id}", which is not in the audit.`);
}

function hasKey(value: unknown, key: string): boolean {
  return typeof value === 'object' && value !== null && Object.hasOwn(value, key);
}

function describeIssues(error: z.ZodError): string[] {
  return limitErrors(
    error.issues.map((issue) => {
      const path = z.core.toDotPath(issue.path);
      return path ? `${path}: ${issue.message}` : issue.message;
    }),
  );
}

function limitErrors(errors: string[]): string[] {
  const hidden = errors.length - MAX_ERRORS_SHOWN;
  if (hidden <= 0) return errors;
  return [...errors.slice(0, MAX_ERRORS_SHOWN), `${hidden} more problems not shown.`];
}
