// SPDX-License-Identifier: GPL-3.0-only
// The words of the Export & import screen that depend on data: name lists, the conflict reason, the
// import button, the error message (E8) and the "n days ago" of the last backup line.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { daysBetween } from '../../../domain/dates';
import type { ImportPreview, IsoInstant, LocalDate } from '../../../domain/types';
import { formatList } from '../../../i18n/format';
import type { ImportError, ImportErrorDetail } from '../../../services/exportImport/types';

/** `t` bound to the exportImport namespace; keys are checked by the parity and screen tests. */
export type T = (key: string, options?: Record<string, unknown>) => string;

const LISTED = 3;

/** "Velas, Manta térmica, Sal 1 kg" and "… and 2 more". */
export function nameList(t: T, names: readonly string[]): string {
  const shown = formatList(names.slice(0, LISTED), 'enumeration');
  return names.length > LISTED ? t('preview.more', { names: shown, count: names.length - LISTED }) : shown;
}

export function conflictReason(t: T, conflicts: ImportPreview['conflicts']): string {
  const reasons = new Set(conflicts.map((c) => c.reason));
  const only = reasons.size === 1 ? [...reasons][0] : undefined;
  return t(only ? `preview.reason.${only}` : 'preview.reason.mixed');
}

export type ImportButton = { label: string; disabled: boolean };

/** "Import 3 new and 2 updated", or "Nothing to import" (disabled); restore mode has its own label. */
export function importButton(t: T, preview: ImportPreview): ImportButton {
  if (preview.restoresSettings) return { label: t('preview.button.restore'), disabled: false };
  const added = preview.added.length;
  const updated = preview.conflicts.length;
  if (added > 0 && updated > 0) return { label: t('preview.button.both', { added, updated }), disabled: false };
  if (added > 0) return { label: t('preview.button.added', { added }), disabled: false };
  if (updated > 0) return { label: t('preview.button.updated', { updated }), disabled: false };
  return { label: t('preview.button.nothing'), disabled: true };
}

const PROBLEM_KEY = {
  date: 'error.invalidDate',
  number: 'error.invalidNumber',
  missing: 'error.invalidMissing',
  reference: 'error.invalidReference',
  other: 'error.invalidOther',
} as const satisfies Record<ImportErrorDetail['problem'], string>;

const TABLES = new Set([
  'household', 'pets', 'settings', 'categories', 'locations', 'products', 'batches', 'stockEvents', 'kitReviews', 'csv',
]);

/** E8: what is wrong with the file, down to the first row when there is one (§10.5.4). */
export function importErrorText(t: T, error: ImportError, detail?: ImportErrorDetail): string {
  if (error === 'invalid' && detail) {
    const table = TABLES.has(detail.table) ? t(`table.${detail.table}`) : detail.table;
    if (detail.field === null) return t('error.invalidRow', { row: detail.row, table });
    return t(PROBLEM_KEY[detail.problem], { row: detail.row, table, field: detail.field });
  }
  return t(`error.${error}`);
}

/** The local calendar date of an instant. */
export function localDateOf(instant: IsoInstant): LocalDate {
  const d = new Date(instant);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Whole days since the last backup, never negative. */
export function daysSince(instant: IsoInstant, today: LocalDate): number {
  return Math.max(0, daysBetween(localDateOf(instant), today));
}
