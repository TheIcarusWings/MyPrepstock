// SPDX-License-Identifier: GPL-3.0-only
// An inventory row with several dates (docs/design/label-check.md §6.4; canvas artboard 64):
// "3 dates · first Mar 2028" with a stacked-pack icon, on the phone row and in the desktop table's
// expiry column. One date keeps today's text. The badge and the sort stay on the earliest date.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import i18n from '../../../i18n';
import { formatDate } from '../../../i18n/format';
import { dateByPrecision } from '../item/format';
import type { InventoryRow } from './model';

type T = (key: string, options?: Record<string, unknown>) => string;
const t: T = (key, options) =>
  (i18n.t as unknown as (k: string, o?: Record<string, unknown>) => string)(key, { ns: 'inventory', ...options });

/** "Mar 2028" (month answer), "15 Nov 2028" (exact day), or the refill-by date. */
export function firstDateText(row: Pick<InventoryRow, 'due' | 'batches'>): string {
  const due = row.due;
  if (!due || due.dueDate === null) return '';
  if (due.kind === 'refill') return formatDate(due.dueDate);
  const batch = row.batches.find((b) => b.expiryDate === due.dueDate);
  return batch ? dateByPrecision(due.dueDate, batch.expiryPrecision) : formatDate(due.dueDate);
}

/** "3 dates · first Mar 2028". */
export function datesText(row: Pick<InventoryRow, 'due' | 'batches' | 'dates'>): string {
  return `${t('row.dates', { count: row.dates })} · ${t('row.first', { date: firstDateText(row) })}`;
}

/** The stacked-pack icon before "3 dates". */
export function DatesIcon() {
  return (
    <svg className="mp-inv-dates-ic" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24">
      <path d="M4 9h16v10H4zM6 5h12M8 2h8" />
    </svg>
  );
}
