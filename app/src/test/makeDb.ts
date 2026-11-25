// SPDX-License-Identifier: GPL-3.0-only
// A throw-away Dexie database on fake-indexeddb with the version 1 stores, for data-layer tests.
// T4 replaces the body with `new DbClass(name)` from data/db.ts once that exists.
import Dexie from 'dexie';
import { STORES_V1 } from '../data/schema';

let counter = 0;

export function makeDb(): Dexie {
  counter += 1;
  const db = new Dexie(`myprepstock-test-${counter}-${Date.now()}`);
  db.version(1).stores(STORES_V1);
  return db;
}
