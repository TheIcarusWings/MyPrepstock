// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  compareDates,
  daysBetween,
  daysInMonth,
  formatLocalDate,
  isLeapYear,
  isLocalDate,
  isYearMonth,
  lastDayOfMonth,
  parseLocalDate,
  parseYearMonth,
  toYearMonth,
} from '../../../src/domain/dates';

describe('§5.2 dates', () => {
  it('daysBetween 2026-11-24 → 2026-11-28 is 4', () => {
    expect(daysBetween('2026-11-24', '2026-11-28')).toBe(4);
  });
  it('daysBetween 2026-11-24 → 2026-10-31 is -24', () => {
    expect(daysBetween('2026-11-24', '2026-10-31')).toBe(-24);
  });
  it('addMonths 2026-06-12 + 6 = 2026-12-12', () => {
    expect(addMonths('2026-06-12', 6)).toBe('2026-12-12');
  });
  it('addMonths 2026-08-31 + 6 clamps to 2027-02-28', () => {
    expect(addMonths('2026-08-31', 6)).toBe('2027-02-28');
  });
  it('lastDayOfMonth 2027-11 = 2027-11-30', () => {
    expect(lastDayOfMonth('2027-11')).toBe('2027-11-30');
  });
  it('lastDayOfMonth 2028-02 = 2028-02-29 (leap year)', () => {
    expect(lastDayOfMonth('2028-02')).toBe('2028-02-29');
  });
  it('addMonths handles negatives and year wrap', () => {
    expect(addMonths('2026-01-31', -2)).toBe('2025-11-30');
    expect(addMonths('2026-11-24', 14)).toBe('2028-01-24');
    expect(addMonths('2024-02-29', 12)).toBe('2025-02-28');
  });
  it('addDays crosses month, year and leap boundaries', () => {
    expect(addDays('2026-11-24', 7)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('2026-11-24', 0)).toBe('2026-11-24');
  });
  it('daysBetween across a leap year and a century', () => {
    expect(daysBetween('2027-12-31', '2028-12-31')).toBe(366);
    expect(daysBetween('2099-02-28', '2099-03-01')).toBe(1);
    expect(daysBetween('2100-02-28', '2100-03-01')).toBe(1);
    expect(daysBetween('2000-02-28', '2000-03-01')).toBe(2);
  });
  it('leap years follow the Gregorian rule', () => {
    expect([1900, 2000, 2024, 2026, 2100].map(isLeapYear)).toEqual([false, true, true, false, false]);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 1)).toBe(31);
  });
  it('parses and validates strictly', () => {
    expect(parseLocalDate('2026-11-24')).toEqual({ y: 2026, m: 11, d: 24 });
    for (const bad of ['2026-02-30', '2026-13-01', '2026-00-10', '2026-11-00', '2026-1-1', '26-11-24', '2026-11-24T10:00', '']) {
      expect(parseLocalDate(bad)).toBeNull();
      expect(isLocalDate(bad)).toBe(false);
    }
    expect(isLocalDate('2028-02-29')).toBe(true);
    expect(parseYearMonth('2027-11')).toEqual({ y: 2027, m: 11 });
    expect(parseYearMonth('2027-13')).toBeNull();
    expect(parseYearMonth('2027-00')).toBeNull();
    expect(parseYearMonth('2027-1')).toBeNull();
    expect(isYearMonth('2027-11')).toBe(true);
    expect(isYearMonth('nope')).toBe(false);
  });
  it('throws a RangeError on invalid input to arithmetic', () => {
    expect(() => daysBetween('bad', '2026-11-24')).toThrow(RangeError);
    expect(() => addDays('2026-02-30', 1)).toThrow(RangeError);
    expect(() => lastDayOfMonth('2026-13')).toThrow(RangeError);
    expect(() => toYearMonth('x')).toThrow(RangeError);
  });
  it('formats, converts and compares', () => {
    expect(formatLocalDate(5, 3, 9)).toBe('0005-03-09');
    expect(toYearMonth('2027-11-15')).toBe('2027-11');
    expect(compareDates('2026-01-01', '2026-01-02')).toBe(-1);
    expect(compareDates('2026-01-02', '2026-01-02')).toBe(0);
    expect(compareDates('2026-01-03', '2026-01-02')).toBe(1);
  });
});
