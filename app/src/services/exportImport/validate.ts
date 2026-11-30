// SPDX-License-Identifier: GPL-3.0-only
// Reading a JSON backup (docs/architecture.md 10.5.4, I1): the envelope and version checks, control
// characters stripped from every string, the JSON Schema, then the shared row checks of
// services/backup/validateFile.ts (domain invariants, references inside the file). A file is accepted
// or rejected as a whole; the first problem is reported with its row.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { SCHEMA_VERSION } from '../../data/schema';
import { EXPORT_FORMAT, type ExportFileV1 } from '../../domain/types';
import { parseBackupObject } from '../backup/validateFile';
import { validateSchema, type SchemaIssue } from './jsonSchema';
import { EXPORT_SCHEMA } from './schema';
import type { ImportError, ImportErrorDetail } from './types';

export type ParsedBackup =
  | { ok: true; file: ExportFileV1; fromSchemaVersion: number }
  | { ok: false; error: ImportError; detail?: ImportErrorDetail };

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Strips control characters (keeping tab, line feed and carriage return) from every string, in place. */
export function stripControlCharacters(value: unknown): unknown {
  if (typeof value === 'string') return value.replace(CONTROL, '');
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) value[i] = stripControlCharacters(value[i]);
  } else if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, unknown>;
    for (const key of Object.keys(obj)) obj[key] = stripControlCharacters(obj[key]);
  }
  return value;
}

function detailOf(issue: SchemaIssue): ImportErrorDetail | undefined {
  const [root, table, index, field] = issue.path;
  if (root !== 'data' || typeof table !== 'string' || typeof index !== 'number') return undefined;
  const def = issue.def ?? '';
  const problem: ImportErrorDetail['problem'] =
    issue.keyword === 'required'
      ? 'missing'
      : /^(LocalDate|Instant)/.test(def)
        ? 'date'
        : issue.keyword === 'minimum' || issue.keyword === 'maximum'
          ? 'number'
          : 'other';
  return {
    table,
    row: index + 1,
    field: typeof field === 'string' ? field : null,
    problem,
  };
}

/** "invalid: row 14 of batches: Invalid expiryDate: LocalDate" and friends, from validateFile.ts. */
function detailOfMessage(message: string): ImportErrorDetail | undefined {
  const m = /^invalid: row (\d+) of (\w+)(?: \(duplicate id\))?(?:: (.*))?$/.exec(message);
  if (!m) return undefined;
  const rest = m[3] ?? '';
  const field = /^Invalid ([\w.[\]]+)/.exec(rest)?.[1] ?? null;
  const problem: ImportErrorDetail['problem'] = /missing/.test(rest)
    ? 'reference'
    : /LocalDate/.test(rest)
      ? 'date'
      : /^Invalid [\w.[\]]+: (integer|range)/.test(rest)
        ? 'number'
        : 'other';
  return { table: m[2] as string, row: Number(m[1]), field, problem };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseJsonBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'invalid' };
  }
  if (!isObj(raw) || raw.format !== EXPORT_FORMAT) return { ok: false, error: 'notMyPrepstock' };
  const { formatVersion, schemaVersion } = raw;
  if (typeof formatVersion === 'number' && formatVersion > 1) return { ok: false, error: 'newerVersion' };
  if (typeof schemaVersion === 'number' && schemaVersion > SCHEMA_VERSION) return { ok: false, error: 'newerVersion' };

  stripControlCharacters(raw);
  // Rows of the current version are checked against the schema before anything reads them.
  if (formatVersion === 1 && schemaVersion === SCHEMA_VERSION) {
    const issue = validateSchema(EXPORT_SCHEMA, raw);
    if (issue) return { ok: false, error: 'invalid', detail: detailOf(issue) };
  }
  const parsed = parseBackupObject(raw);
  if (!parsed.ok) {
    if (parsed.error === 'notMyPrepstock') return { ok: false, error: 'notMyPrepstock' };
    if (parsed.error === 'newerVersion') return { ok: false, error: 'newerVersion' };
    return { ok: false, error: 'invalid', detail: detailOfMessage(parsed.error) };
  }
  // Older files were lifted to the current rows: they must now match the current schema too.
  if (schemaVersion !== SCHEMA_VERSION) {
    const issue = validateSchema(EXPORT_SCHEMA, parsed.file);
    if (issue) return { ok: false, error: 'invalid', detail: detailOf(issue) };
  }
  return { ok: true, file: parsed.file, fromSchemaVersion: parsed.fromSchemaVersion };
}
