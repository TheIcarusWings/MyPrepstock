// SPDX-License-Identifier: GPL-3.0-only
// Where repositories, operations and queries find the database, the clock and the id generator
// (docs/architecture.md 3.3: "all three take the database from getDb()"). The app configures it
// once at start-up; tests configure a fake-indexeddb database, a fake clock and a counter for ids.
import type { Clock } from './clock';
import { systemClock } from './clock';
import type { PrepDb } from './db';
import type { IdGenerator } from './ids';
import { newId as uuidV7 } from './ids';

export interface DataContext {
  db: PrepDb;
  clock: Clock;
  newId: IdGenerator;
}

let current: DataContext | null = null;

export function configureData(ctx: {
  db: PrepDb;
  clock?: Clock;
  newId?: IdGenerator;
}): DataContext {
  current = { db: ctx.db, clock: ctx.clock ?? systemClock, newId: ctx.newId ?? uuidV7 };
  return current;
}

export function dataContext(): DataContext {
  if (!current) throw new Error('Data layer used before configureData()');
  return current;
}

export const getDb = (): PrepDb => dataContext().db;
export const getClock = (): Clock => dataContext().clock;
export const nextId = (): string => dataContext().newId();
