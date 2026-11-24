// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — LocalDate arithmetic (architecture.md §5.2). Pure: no clock, no Date object.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import type { LocalDate, YearMonth } from './types';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;

export interface DateParts {
  y: number;
  m: number;
  d: number;
}

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  if (m === 2) return isLeapYear(y) ? 29 : 28;
  return m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31;
}

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

export function formatLocalDate(y: number, m: number, d: number): LocalDate {
  return `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;
}

/** Parses a strict `YYYY-MM-DD` calendar date; `null` when malformed or not a real day. */
export function parseLocalDate(s: string): DateParts | null {
  const match = DATE_RE.exec(s);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

export function isLocalDate(s: string): boolean {
  return parseLocalDate(s) !== null;
}

/** Parses a strict `YYYY-MM` month. */
export function parseYearMonth(s: string): { y: number; m: number } | null {
  const match = MONTH_RE.exec(s);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  if (m < 1 || m > 12) return null;
  return { y, m };
}

export function isYearMonth(s: string): boolean {
  return parseYearMonth(s) !== null;
}

function mustParse(s: LocalDate): DateParts {
  const parts = parseLocalDate(s);
  if (!parts) throw new RangeError(`Invalid LocalDate: ${s}`);
  return parts;
}

/** Days since 1970-01-01 in the proleptic Gregorian calendar (civil-from-days algorithm). */
function toDayNumber(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function fromDayNumber(z0: number): LocalDate {
  const z = z0 + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return formatLocalDate(y, m, d);
}

/** Whole days from `a` to `b`. `daysBetween('2026-11-24', '2026-11-28') === 4`. */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  const pa = mustParse(a);
  const pb = mustParse(b);
  return toDayNumber(pb.y, pb.m, pb.d) - toDayNumber(pa.y, pa.m, pa.d);
}

export function addDays(date: LocalDate, n: number): LocalDate {
  const p = mustParse(date);
  return fromDayNumber(toDayNumber(p.y, p.m, p.d) + n);
}

/** Same day number in the target month, clamped to its last day. */
export function addMonths(date: LocalDate, n: number): LocalDate {
  const p = mustParse(date);
  const index = p.y * 12 + (p.m - 1) + n;
  const y = Math.floor(index / 12);
  const m = index - y * 12 + 1;
  return formatLocalDate(y, m, Math.min(p.d, daysInMonth(y, m)));
}

/** `lastDayOfMonth('2027-11') === '2027-11-30'`. */
export function lastDayOfMonth(month: YearMonth): LocalDate {
  const p = parseYearMonth(month);
  if (!p) throw new RangeError(`Invalid YearMonth: ${month}`);
  return formatLocalDate(p.y, p.m, daysInMonth(p.y, p.m));
}

export function toYearMonth(date: LocalDate): YearMonth {
  const p = mustParse(date);
  return `${pad(p.y, 4)}-${pad(p.m, 2)}`;
}

/** Negative when `a` is before `b`, 0 when equal, positive when after. */
export function compareDates(a: LocalDate, b: LocalDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
