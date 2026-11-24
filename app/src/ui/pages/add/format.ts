// SPDX-License-Identifier: GPL-3.0-only
// Text helpers of the add flow: dates in the forms of docs/architecture.md 5.2 rule 4 and 9.5, and the
// text of the Saved rows (8.6 saved lines, 8.8, 9.7).
import i18n from '../../../i18n';
import { formatDate, formatMonth, formatNumber } from '../../../i18n/format';
import { lastDayOfMonth, toYearMonth } from '../../../domain/dates';
import type { Batch, ExpiryAnswer, LocalDate } from '../../../domain/types';

type T = (key: string, options?: Record<string, unknown>) => string;
const t: T = (key, options) =>
  (i18n.t as unknown as (k: string, o?: Record<string, unknown>) => string)(key, {
    ns: 'add',
    ...options,
  });

/** "24 Nov" (the year is dropped for the current year: the chip "Filled 24 Nov"). */
export function dayMonth(date: LocalDate, today: LocalDate): string {
  const text = formatDate(date);
  return date.slice(0, 4) === today.slice(0, 4) ? text.replace(/\s+\d{4}$/, '') : text;
}

/** The expiry chip: "Nov 2027", "15 Nov 2027", "No expiry", "Filled 24 Nov". */
export function expiryLabel(expiry: ExpiryAnswer, today: LocalDate): string {
  switch (expiry.type) {
    case 'month':
      return formatMonth(expiry.month);
    case 'day':
      return formatDate(expiry.date);
    case 'none':
      return t('chips.noExpiry');
    case 'filled':
      return t('chips.filled', { date: dayMonth(expiry.date, today) });
  }
}

/** "30 Nov 2027" for a month answer (a month means its last day, 5.2 rule 4), or the exact day. */
export function expiryDate(expiry: ExpiryAnswer): LocalDate | null {
  if (expiry.type === 'month') return lastDayOfMonth(expiry.month);
  if (expiry.type === 'day') return expiry.date;
  return null;
}

const isLastDayOfMonth = (date: LocalDate): boolean => lastDayOfMonth(toYearMonth(date)) === date;

/** How a saved batch's date reads in "(Nov 2027)" and "New batch · Garage · 15 Nov 2027". */
export function batchDateLabel(batch: Pick<Batch, 'expiryDate' | 'filledOn'>, today: LocalDate): string {
  if (batch.filledOn !== null) return t('saved.batch.filledDate', { date: dayMonth(batch.filledOn, today) });
  if (batch.expiryDate === null) return t('chips.noExpiry');
  return isLastDayOfMonth(batch.expiryDate)
    ? formatMonth(toYearMonth(batch.expiryDate))
    : formatDate(batch.expiryDate);
}

export const litres = (ml: number): string => formatNumber(ml / 1000, { maximumFractionDigits: 1 });
