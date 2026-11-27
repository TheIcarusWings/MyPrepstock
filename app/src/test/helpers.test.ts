// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, STORES_V3 } from '../data/schema';
import { createFakeClock } from './fakeClock';
import { makeDb } from './makeDb';

describe('test helpers', () => {
  it('makeDb opens a fake-indexeddb database with every store of the current version', async () => {
    const db = makeDb();
    await db.open();
    expect(db.verno).toBe(SCHEMA_VERSION);
    expect(db.tables.map((t) => t.name).sort()).toEqual(Object.keys(STORES_V3).sort());
    await db.table('meta').put({ key: 'deviceId', value: 'x' });
    expect(await db.table('meta').get('deviceId')).toEqual({ key: 'deviceId', value: 'x' });
    db.close();
  });

  it('two makeDb() calls are independent databases', async () => {
    const a = makeDb();
    const b = makeDb();
    await a.table('meta').put({ key: 'k', value: 1 });
    expect(await b.table('meta').get('k')).toBeUndefined();
    a.close();
    b.close();
  });

  it('fakeClock is deterministic and advances', () => {
    const clock = createFakeClock('2026-11-24T09:00:00.000Z');
    expect(clock.today()).toBe('2026-11-24');
    clock.advance(24 * 3600 * 1000);
    expect(clock.today()).toBe('2026-11-25');
    expect(clock.now()).toBe('2026-11-25T09:00:00.000Z');
    clock.set('2027-01-01T00:00:00.000Z');
    expect(clock.today()).toBe('2027-01-01');
  });
});
