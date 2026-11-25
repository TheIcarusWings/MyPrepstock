// SPDX-License-Identifier: GPL-3.0-only
// Start-up step 2 of docs/architecture.md 11.4: open the database (§6.2 guards), configure the data
// layer, seed if new (§6.1) and prune the change log (§7.3). The App start-up gate maps the
// non-ok outcomes to E12 / E13 / E15.
import type { Clock } from './clock';
import { pruneChangeLog } from './changeLog';
import { configureData } from './context';
import { createDb, openDatabase, type OpenOptions, type OpenResult, type PrepDb } from './db';
import type { IdGenerator } from './ids';
import { seedIfNew, type SeedOptions } from './seed';

export interface StartDataOptions extends OpenOptions {
  db?: PrepDb;
  clock?: Clock;
  newId?: IdGenerator;
  seed?: SeedOptions;
}

export type StartDataResult = OpenResult | { status: 'ok'; db: PrepDb; upgradedFrom: number | null; created: boolean; seeded: boolean };

export async function startData(options: StartDataOptions = {}): Promise<StartDataResult> {
  const db = options.db ?? createDb();
  const opened = await openDatabase(db, options);
  if (opened.status !== 'ok') return opened;
  configureData({ db, clock: options.clock, newId: options.newId });
  const seeded = await seedIfNew(options.seed);
  await pruneChangeLog();
  return { ...opened, seeded };
}
