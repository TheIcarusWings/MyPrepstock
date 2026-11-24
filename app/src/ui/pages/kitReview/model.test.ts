// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import { ROUTES } from '../../../routes';
import {
  checkRoute,
  minutesLeft,
  nextAfterDone,
  parseCheck,
  progressFraction,
  sections,
  type KitFacts,
} from './model';

const facts = (over: Partial<KitFacts> = {}): KitFacts => ({
  batchesByLocation: new Map(),
  dates: { expired: 0, soon: 0, soonDays: 7, later: 0, laterDays: 30 },
  water: null,
  lightPower: [],
  essentials: { met: 0, total: 0, missing: [] },
  waterCategoryId: 'cat_water',
  lightPowerCategoryId: 'cat_light_power',
  ...over,
});

const IDS = ['loc:a', 'loc:b', 'dates', 'waterRefill', 'lightPower', 'essentials'];

describe('kit review model', () => {
  it('reads check ids and ignores unknown ones', () => {
    expect(parseCheck('loc:abc')).toEqual({ id: 'loc:abc', kind: 'loc', locationId: 'abc' });
    expect(parseCheck('dates')).toEqual({ id: 'dates', kind: 'dates' });
    expect(parseCheck('somethingNew')).toBeNull();
  });

  it('groups the checks under the three headings of the artboard, in the frozen order', () => {
    expect(sections([...IDS, 'somethingNew']).map((s) => [s.id, s.checks.map((c) => c.id)])).toEqual([
      ['places', ['loc:a', 'loc:b']],
      ['dates', ['dates']],
      ['supplies', ['waterRefill', 'lightPower', 'essentials']],
    ]);
  });

  it('omits the heading of a group with no checks (no places left)', () => {
    expect(sections(['dates', 'essentials']).map((s) => s.id)).toEqual(['dates', 'supplies']);
  });

  it('estimates two minutes a check still to do: 3 of 8 done is about 10 minutes left', () => {
    expect(minutesLeft(3, 8)).toBe(10);
    expect(minutesLeft(8, 8)).toBe(0);
    expect(progressFraction(3, 8)).toBe(0.375);
    expect(progressFraction(0, 0)).toBe(0);
  });

  it('the next review is the interval after the day it is marked done: 24 Nov 2026 -> 24 May 2027', () => {
    expect(nextAfterDone('2026-11-24', { kitReviewIntervalMonths: 6 })).toBe('2027-05-24');
    expect(nextAfterDone('2026-08-31', { kitReviewIntervalMonths: 6 })).toBe('2027-02-28');
  });

  it('each check leads to its filtered list', () => {
    const known = new Set(['a']);
    const route = (id: string, f = facts()) => checkRoute(parseCheck(id)!, f, known);
    expect(route('loc:a')).toBe(`${ROUTES.inventory}?location=a`);
    expect(route('loc:gone')).toBeNull();
    expect(route('dates')).toBe(ROUTES.expiring);
    expect(route('waterRefill')).toBe(`${ROUTES.inventory}?category=cat_water`);
    expect(route('lightPower')).toBe(`${ROUTES.inventory}?category=cat_light_power`);
    expect(route('essentials')).toBe(`${ROUTES.inventory}?view=checklist`);
    expect(route('lightPower', facts({ lightPowerCategoryId: null }))).toBeNull();
  });
});
